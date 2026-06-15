export function loadConfig(env = process.env) {
  const port = Number.parseInt(env.PORT || "3000", 10);
  const nodeEnv = env.NODE_ENV || "development";

  return {
    mcpApiKey: env.MCP_API_KEY || "",
    nextwaveApiBaseUrl: trimTrailingSlash(env.NEXTWAVE_API_BASE_URL || ""),
    nextwaveApiKey: env.NEXTWAVE_API_KEY || "",
    port: Number.isFinite(port) ? port : 3000,
    host: env.HOST || "0.0.0.0",
    nodeEnv,
    logLevel: env.LOG_LEVEL || "info",
    allowChatgptDevNoAuth: env.ALLOW_CHATGPT_DEV_NO_AUTH === "true",
    allowedOrigins: parseCsv(env.ALLOWED_ORIGINS || "https://chatgpt.com,https://chat.openai.com"),
    publicBaseUrl: trimTrailingSlash(env.PUBLIC_BASE_URL || env.NEXT_PUBLIC_APP_URL || ""),
    oauthIssuer: trimTrailingSlash(env.OAUTH_ISSUER || ""),
    oauthAudience: env.OAUTH_AUDIENCE || "",
    oauthIntrospectionUrl: env.OAUTH_INTROSPECTION_URL || "",
    oauthClientId: env.OAUTH_CLIENT_ID || "",
    oauthClientSecret: env.OAUTH_CLIENT_SECRET || "",
    oauthAuthorizationUrl: env.OAUTH_AUTHORIZATION_URL || "",
    oauthTokenUrl: env.OAUTH_TOKEN_URL || "",
    oauthScopesSupported: parseCsv(env.OAUTH_SCOPES_SUPPORTED || [
      "read_products",
      "read_courses",
      "read_customers",
      "read_orders",
      "read_leads",
      "read_enrollments",
      "write_follow_up_tasks"
    ].join(",")),
    oauthRolesClaim: env.OAUTH_ROLES_CLAIM || "roles",
    oauthScopesClaim: env.OAUTH_SCOPES_CLAIM || "scope",
    isProduction: nodeEnv === "production"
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
