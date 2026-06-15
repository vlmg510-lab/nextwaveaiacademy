import { loadConfig } from "./config.js";
import { createLogger } from "./logger.js";
import { createNextwaveClient } from "./nextwaveClient.js";
import { createToolRouter, toolDefinitions, chatgptDevNoAuthToolDefinitions, chatgptDevNoAuthToolNames } from "./tools.js";
import { HttpError, ToolInputError, UpstreamError } from "./errors.js";
import {
  assertOAuthReady,
  assertToolPermission,
  authenticateRequest,
  buildAuthorizationServerMetadata,
  buildProtectedResourceMetadata,
  isDevNoAuthAllowed,
  isOAuthConfigured
} from "./auth.js";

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
          nextwave_api_configured: Boolean(config.nextwaveApiBaseUrl && config.nextwaveApiKey),
          oauth_configured: isOAuthConfigured(config),
          dev_no_auth_enabled: isDevNoAuthAllowed(config)
        }, 200, corsHeaders);
      }

      if (url.pathname === "/.well-known/oauth-protected-resource") {
        return jsonResponse(buildProtectedResourceMetadata(config, request.url), 200, corsHeaders);
      }

      if (url.pathname === "/.well-known/oauth-authorization-server") {
        return jsonResponse(buildAuthorizationServerMetadata(config), 200, corsHeaders);
      }

      if (url.pathname !== "/mcp") {
        throw new HttpError(404, "not_found", "Route not found.");
      }

      if (request.method !== "POST") {
        throw new HttpError(405, "method_not_allowed", "Use POST for the /mcp endpoint.");
      }

      const rpcRequest = await parseJson(request);
      assertOAuthReady(config);
      const auth = await authenticateRequest(request, config, logger, fetchImpl);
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
        error: serializeError(error),
        route: safeRoute(request.url)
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

        enforceToolAuthentication(name, args, auth, config);
        if (auth.authenticated) {
          assertToolPermission(name, auth);
        }

        logger.info("Calling MCP tool", {
          tool: name,
          auth_mode: auth.mode,
          subject_hash: hashIdentifier(auth.subject)
        });
        const structuredContent = await toolRouter.callTool(name, args, {
          demoOnly: !auth.authenticated && isDevNoAuthAllowed(config)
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

function enforceHttpAuthentication(rpcRequest, auth, config) {
  if (auth.authenticated) return;

  if (isDevNoAuthAllowed(config) && isChatgptDevNoAuthHandshake(rpcRequest)) {
    return;
  }

  if (isDevNoAuthAllowed(config) && rpcRequest?.method === "tools/call") {
    return;
  }

  throw new HttpError(401, "unauthorized", "Valid OAuth bearer token is required.");
}

function enforceToolAuthentication(toolName, args, auth, config) {
  if (auth.authenticated) return;

  if (isDevNoAuthAllowed(config) && toolName === "generate_customer_summary") {
    if (args?.customer_id === "demo_customer_001") return;
    throw new HttpError(401, "tool_requires_oauth", "generate_customer_summary requires OAuth authentication for non-demo customers.");
  }

  if (isDevNoAuthAllowed(config) && chatgptDevNoAuthToolNames.has(toolName)) {
    return;
  }

  if (toolName === "create_follow_up_task") {
    throw new HttpError(401, "write_tool_requires_oauth", "create_follow_up_task requires OAuth authentication.");
  }

  throw new HttpError(401, "tool_requires_oauth", `${toolName} requires OAuth authentication.`);
}

function isChatgptDevNoAuthHandshake(rpcRequest) {
  return [
    "initialize",
    "notifications/initialized",
    "tools/list"
  ].includes(rpcRequest?.method);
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
    "access-control-allow-methods": "GET, POST, OPTIONS",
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

  const headers = { ...corsHeaders };
  if (status === 401) {
    const resource = config.publicBaseUrl || new URL(request.url).origin;
    headers["www-authenticate"] = `Bearer resource_metadata="${resource}/.well-known/oauth-protected-resource"`;
  }

  return jsonResponse({ error: { code, message, details: error.details } }, status, headers);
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
    details: sanitizeLogValue(error.details)
  };
}

function safeRoute(url) {
  try {
    return new URL(url).pathname;
  } catch {
    return "unknown";
  }
}

function hashIdentifier(value) {
  if (!value) return null;
  let hash = 0;
  for (const char of String(value)) {
    hash = ((hash << 5) - hash + char.charCodeAt(0)) | 0;
  }
  return `h${Math.abs(hash)}`;
}

function sanitizeLogValue(value) {
  if (!value || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(sanitizeLogValue);

  const redacted = {};
  for (const [key, item] of Object.entries(value)) {
    if (/token|secret|key|authorization|email|customer|order|lead/i.test(key)) {
      redacted[key] = "[redacted]";
    } else {
      redacted[key] = sanitizeLogValue(item);
    }
  }
  return redacted;
}
