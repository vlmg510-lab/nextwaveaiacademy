export function loadConfig(env = process.env) {
  const port = Number.parseInt(env.PORT || "3000", 10);

  return {
    mcpApiKey: env.MCP_API_KEY || "",
    nextwaveApiBaseUrl: trimTrailingSlash(env.NEXTWAVE_API_BASE_URL || ""),
    nextwaveApiKey: env.NEXTWAVE_API_KEY || "",
    port: Number.isFinite(port) ? port : 3000,
    host: env.HOST || "0.0.0.0",
    nodeEnv: env.NODE_ENV || "development",
    logLevel: env.LOG_LEVEL || "info",
    allowChatgptDevNoAuth: env.ALLOW_CHATGPT_DEV_NO_AUTH === "true",
    allowedOrigins: parseCsv(env.ALLOWED_ORIGINS || "https://chatgpt.com,https://chat.openai.com")
  };
}

function parseCsv(value) {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function trimTrailingSlash(value) {
  return value.replace(/\/+$/, "");
}
