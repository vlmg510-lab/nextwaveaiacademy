import { loadConfig } from "./config.js";
import { createLogger } from "./logger.js";
import { createNextwaveClient } from "./nextwaveClient.js";
import { createToolRouter, toolDefinitions, chatgptDevNoAuthToolDefinitions, chatgptDevNoAuthToolNames } from "./tools.js";
import { HttpError, ToolInputError, UpstreamError } from "./errors.js";

const SERVER_INFO = {
  name: "nextwave-ai-academy-mcp",
  version: "1.0.0"
};

export function createMcpHandler({ env = process.env, fetchImpl = fetch } = {}) {
  const config = loadConfig(env);
  const logger = createLogger(config);
  const client = createNextwaveClient(config, logger, fetchImpl);
  const toolRouter = createToolRouter(client);

  return async function handleRequest(request) {
    const requestId = crypto.randomUUID();
    const startedAt = Date.now();

    try {
      const url = new URL(request.url);
      const corsHeaders = buildCorsHeaders(request, config);

      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: corsHeaders });
      }

      if (url.pathname === "/health") {
        return jsonResponse({
          ok: true,
          server: SERVER_INFO,
          nextwave_api_configured: Boolean(config.nextwaveApiBaseUrl && config.nextwaveApiKey)
        }, 200, corsHeaders);
      }

      if (url.pathname !== "/mcp") {
        throw new HttpError(404, "not_found", "Route not found.");
      }

      if (request.method !== "POST") {
        throw new HttpError(405, "method_not_allowed", "Use POST for the /mcp endpoint.");
      }

      const rpcRequest = await parseJson(request);
      const auth = getAuthentication(request, config);
      enforceHttpAuthentication(rpcRequest, auth, config);
      const rpcResponse = await handleRpc(rpcRequest, toolRouter, logger, auth, config);

      logger.info("MCP request handled", {
        request_id: requestId,
        method: rpcRequest.method,
        duration_ms: Date.now() - startedAt
      });

      return jsonResponse(rpcResponse, 200, corsHeaders);
    } catch (error) {
      logger.error("MCP request failed", {
        request_id: requestId,
        duration_ms: Date.now() - startedAt,
        error: serializeError(error)
      });

      return errorResponse(error, request, config);
    }
  };
}

async function handleRpc(rpcRequest, toolRouter, logger, auth, config) {
  if (!rpcRequest || rpcRequest.jsonrpc !== "2.0" || typeof rpcRequest.method !== "string") {
    return rpcError(rpcRequest?.id ?? null, -32600, "Invalid JSON-RPC request.");
  }

  try {
    switch (rpcRequest.method) {
      case "initialize":
        return rpcResult(rpcRequest.id, {
          protocolVersion: rpcRequest.params?.protocolVersion || "2025-06-18",
          capabilities: {
            tools: {}
          },
          serverInfo: SERVER_INFO
        });
      case "notifications/initialized":
        return rpcResult(rpcRequest.id ?? null, {});
      case "tools/list":
        return rpcResult(rpcRequest.id, {
          tools: auth.authenticated ? toolDefinitions : chatgptDevNoAuthToolDefinitions
        });
      case "tools/call": {
        const name = rpcRequest.params?.name;
        const args = rpcRequest.params?.arguments || {};
        if (typeof name !== "string") {
          return rpcError(rpcRequest.id, -32602, "Tool name is required.");
        }

        enforceToolAuthentication(name, auth, config);

        logger.info("Calling MCP tool", { tool: name });
        const structuredContent = await toolRouter.callTool(name, args, {
          demoOnly: !auth.authenticated && config.allowChatgptDevNoAuth
        });

        return rpcResult(rpcRequest.id, {
          content: [
            {
              type: "text",
              text: JSON.stringify(structuredContent, null, 2)
            }
          ],
          structuredContent
        });
      }
      default:
        return rpcError(rpcRequest.id, -32601, `Method not found: ${rpcRequest.method}`);
    }
  } catch (error) {
    if (error instanceof ToolInputError) {
      return rpcError(rpcRequest.id, -32602, error.message, error.details);
    }

    if (error instanceof UpstreamError) {
      return rpcError(rpcRequest.id, -32001, error.message, error.details);
    }

    if (error instanceof HttpError) {
      return rpcError(rpcRequest.id, -32003, error.message, {
        code: error.code,
        status: error.status,
        ...error.details
      });
    }

    return rpcError(rpcRequest.id, -32603, "Internal server error.");
  }
}

function getAuthentication(request, config) {
  const authorization = request.headers.get("authorization") || "";
  const apiKeyHeader = request.headers.get("x-api-key") || "";
  const bearer = authorization.toLowerCase().startsWith("bearer ")
    ? authorization.slice(7).trim()
    : "";

  return {
    authenticated: Boolean(config.mcpApiKey) && timingSafeEqual(bearer || apiKeyHeader, config.mcpApiKey),
    usedApiKeyHeader: Boolean(apiKeyHeader),
    usedBearer: Boolean(bearer)
  };
}

function enforceHttpAuthentication(rpcRequest, auth, config) {
  if (auth.authenticated) return;

  if (!config.mcpApiKey) {
    throw new HttpError(500, "missing_mcp_api_key", "MCP_API_KEY is not configured.");
  }

  if (config.allowChatgptDevNoAuth && isChatgptDevNoAuthHandshake(rpcRequest)) {
    return;
  }

  if (config.allowChatgptDevNoAuth && rpcRequest?.method === "tools/call") {
    return;
  }

  throw new HttpError(401, "unauthorized", "Invalid or missing MCP API key.");
}

function enforceToolAuthentication(toolName, auth, config) {
  if (auth.authenticated) return;

  if (config.allowChatgptDevNoAuth && chatgptDevNoAuthToolNames.has(toolName)) {
    return;
  }

  if (toolName === "create_follow_up_task") {
    throw new HttpError(401, "write_tool_requires_api_key", "create_follow_up_task requires x-api-key authentication.");
  }

  throw new HttpError(401, "tool_requires_api_key", `${toolName} requires x-api-key authentication.`);
}

function isChatgptDevNoAuthHandshake(rpcRequest) {
  return [
    "initialize",
    "notifications/initialized",
    "tools/list"
  ].includes(rpcRequest?.method);
}

function requireAuthentication(request, config) {
  const auth = getAuthentication(request, config);

  if (!auth.authenticated) {
    throw new HttpError(401, "unauthorized", "Invalid or missing MCP API key.");
  }
}

function timingSafeEqual(a, b) {
  const left = new TextEncoder().encode(a);
  const right = new TextEncoder().encode(b);
  if (left.length !== right.length) return false;

  let diff = 0;
  for (let index = 0; index < left.length; index += 1) {
    diff |= left[index] ^ right[index];
  }
  return diff === 0;
}

async function parseJson(request) {
  try {
    return await request.json();
  } catch {
    throw new HttpError(400, "invalid_json", "Request body must be valid JSON.");
  }
}

function buildCorsHeaders(request, config) {
  const origin = request.headers.get("origin") || "";
  const allowOrigin = config.allowedOrigins.includes(origin) ? origin : config.allowedOrigins[0] || "*";

  return {
    "access-control-allow-origin": allowOrigin,
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "authorization, content-type, x-api-key",
    "access-control-max-age": "86400",
    "vary": "origin"
  };
}

function jsonResponse(payload, status = 200, headers = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      ...headers
    }
  });
}

function errorResponse(error, request, config) {
  const corsHeaders = buildCorsHeaders(request, config);
  const status = error instanceof HttpError ? error.status : 500;
  const code = error instanceof HttpError ? error.code : "internal_error";
  const message = error instanceof HttpError ? error.message : "Internal server error.";

  return jsonResponse({ error: { code, message, details: error.details } }, status, corsHeaders);
}

function rpcResult(id, result) {
  return {
    jsonrpc: "2.0",
    id,
    result
  };
}

function rpcError(id, code, message, data = undefined) {
  return {
    jsonrpc: "2.0",
    id,
    error: {
      code,
      message,
      data
    }
  };
}

function serializeError(error) {
  const isDevelopment = globalThis.process?.env?.NODE_ENV === "development";

  return {
    name: error.name,
    message: error.message,
    stack: isDevelopment ? error.stack : undefined,
    details: error.details
  };
}
