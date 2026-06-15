import http from "node:http";
import { loadEnvFile } from "./loadEnvFile.js";
import { createMcpHandler } from "./mcpHandler.js";
import { createBackendApiHandler } from "./backendApiHandler.js";
import { loadConfig } from "./config.js";
import { createLogger } from "./logger.js";

loadEnvFile();

const config = loadConfig();
const logger = createLogger(config);
const handleMcpRequest = createMcpHandler();
const handleBackendRequest = createBackendApiHandler({ logger });

const server = http.createServer(async (incoming, outgoing) => {
  const url = `http://${incoming.headers.host || "localhost"}${incoming.url || "/"}`;
  const chunks = [];

  for await (const chunk of incoming) {
    chunks.push(chunk);
  }

  const request = new Request(url, {
    method: incoming.method,
    headers: incoming.headers,
    body: chunks.length > 0 ? Buffer.concat(chunks) : undefined
  });

  const requestUrl = new URL(url);
  const response = requestUrl.pathname.startsWith("/api/")
    ? await handleBackendRequest(request)
    : await handleMcpRequest(request);

  outgoing.writeHead(response.status, Object.fromEntries(response.headers.entries()));
  outgoing.end(Buffer.from(await response.arrayBuffer()));
});

server.on("error", (error) => {
  logger.error("NextWave AI Academy MCP server failed to start", {
    error: {
      name: error.name,
      message: error.message,
      code: error.code
    }
  });
  process.exitCode = 1;
});

server.listen(config.port, config.host, () => {
  logger.info("NextWave AI Academy MCP server listening", {
    host: config.host,
    port: config.port,
    endpoint: `http://localhost:${config.port}/mcp`,
    api: `http://localhost:${config.port}/api/health`
  });
});
