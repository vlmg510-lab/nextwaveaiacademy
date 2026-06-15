import { HttpError } from "./errors.js";

export const TOOL_PERMISSIONS = {
  read_products: { scopes: ["read_products"], roles: ["admin", "support", "catalog"] },
  search_products: { scopes: ["read_products"], roles: ["admin", "support", "catalog"] },
  read_courses: { scopes: ["read_courses"], roles: ["admin", "support", "instructor"] },
  search_course_modules: { scopes: ["read_courses"], roles: ["admin", "support", "instructor"] },
  read_customers: { scopes: ["read_customers"], roles: ["admin", "support"] },
  search_customers: { scopes: ["read_customers"], roles: ["admin", "support"] },
  search_leads: { scopes: ["read_leads"], roles: ["admin", "sales", "support"] },
  read_orders: { scopes: ["read_orders"], roles: ["admin", "finance", "support"] },
  search_orders: { scopes: ["read_orders"], roles: ["admin", "finance", "support"] },
  generate_customer_summary: {
    scopes: ["read_customers", "read_orders", "read_enrollments"],
    roles: ["admin", "support"]
  },
  create_follow_up_task: {
    scopes: ["write_follow_up_tasks"],
    roles: ["admin", "sales", "support"]
  }
};

export async function authenticateRequest(request, config, logger, fetchImpl = fetch) {
  const authorization = request.headers.get("authorization") || "";
  const apiKeyHeader = request.headers.get("x-api-key") || "";
  const bearer = authorization.toLowerCase().startsWith("bearer ")
    ? authorization.slice(7).trim()
    : "";

  if (bearer && isOAuthConfigured(config)) {
    return authenticateOAuthToken(bearer, config, logger, fetchImpl);
  }

  if (isDevApiKeyAllowed(config) && config.mcpApiKey && timingSafeEqual(bearer || apiKeyHeader, config.mcpApiKey)) {
    return {
      authenticated: true,
      mode: "dev_api_key",
      subject: "local-dev",
      scopes: new Set(config.oauthScopesSupported),
      roles: new Set(["admin"]),
      usedApiKeyHeader: Boolean(apiKeyHeader),
      usedBearer: Boolean(bearer)
    };
  }

  return {
    authenticated: false,
    mode: "none",
    subject: null,
    scopes: new Set(),
    roles: new Set(),
    usedApiKeyHeader: Boolean(apiKeyHeader),
    usedBearer: Boolean(bearer)
  };
}

export function isOAuthConfigured(config) {
  return Boolean(config.oauthIssuer && config.oauthIntrospectionUrl && config.oauthClientId && config.oauthClientSecret);
}

export function isDevApiKeyAllowed(config) {
  return !config.isProduction;
}

export function isDevNoAuthAllowed(config) {
  return !config.isProduction && config.allowChatgptDevNoAuth;
}

export function assertOAuthReady(config) {
  if (config.isProduction && !isOAuthConfigured(config)) {
    throw new HttpError(500, "oauth_not_configured", "OAuth is required in production.");
  }
}

export function assertToolPermission(toolName, auth) {
  const permission = TOOL_PERMISSIONS[toolName];
  if (!permission) return;

  if (permission.scopes.length === 0 && permission.roles.length === 0) return;

  const hasScope = permission.scopes.every((scope) => auth.scopes.has(scope));
  const hasRole = permission.roles.length === 0 || permission.roles.some((role) => auth.roles.has(role));

  if (!hasScope && !hasRole) {
    throw new HttpError(403, "insufficient_permissions", `${toolName} requires additional OAuth permissions.`, {
      required_scopes: permission.scopes,
      required_roles: permission.roles
    });
  }
}

export function buildProtectedResourceMetadata(config, requestUrl) {
  const resource = config.publicBaseUrl || new URL(requestUrl).origin;

  return {
    resource,
    authorization_servers: [config.oauthIssuer].filter(Boolean),
    scopes_supported: config.oauthScopesSupported,
    bearer_methods_supported: ["header"],
    resource_documentation: `${resource}/health`
  };
}

export function buildAuthorizationServerMetadata(config) {
  return {
    issuer: config.oauthIssuer,
    authorization_endpoint: config.oauthAuthorizationUrl,
    token_endpoint: config.oauthTokenUrl,
    introspection_endpoint: config.oauthIntrospectionUrl,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    token_endpoint_auth_methods_supported: ["client_secret_basic"],
    scopes_supported: config.oauthScopesSupported
  };
}

async function authenticateOAuthToken(token, config, logger, fetchImpl) {
  const response = await fetchImpl(config.oauthIntrospectionUrl, {
    method: "POST",
    headers: {
      "accept": "application/json",
      "content-type": "application/x-www-form-urlencoded",
      "authorization": `Basic ${btoa(`${config.oauthClientId}:${config.oauthClientSecret}`)}`
    },
    body: new URLSearchParams({ token }).toString()
  });

  let payload = {};
  try {
    payload = await response.json();
  } catch {
    payload = {};
  }

  if (!response.ok) {
    logger.warn("OAuth introspection failed", {
      status: response.status,
      issuer: config.oauthIssuer
    });
    throw new HttpError(401, "oauth_introspection_failed", "OAuth token could not be verified.");
  }

  if (payload.active !== true) {
    throw new HttpError(401, "invalid_oauth_token", "OAuth token is inactive or invalid.");
  }

  if (config.oauthIssuer && payload.iss && payload.iss !== config.oauthIssuer) {
    throw new HttpError(401, "invalid_oauth_issuer", "OAuth token issuer is not trusted.");
  }

  if (config.oauthAudience && !audienceMatches(payload.aud, config.oauthAudience)) {
    throw new HttpError(401, "invalid_oauth_audience", "OAuth token audience is not allowed.");
  }

  return {
    authenticated: true,
    mode: "oauth",
    subject: payload.sub || null,
    clientId: payload.client_id || payload.azp || null,
    scopes: new Set(parseClaimList(payload[config.oauthScopesClaim] || payload.scope || "")),
    roles: new Set(parseClaimList(payload[config.oauthRolesClaim] || payload.roles || [])),
    usedApiKeyHeader: false,
    usedBearer: true
  };
}

function audienceMatches(actual, expected) {
  if (Array.isArray(actual)) return actual.includes(expected);
  return actual === expected;
}

function parseClaimList(value) {
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  if (typeof value === "string") return value.split(/[,\s]+/).map((item) => item.trim()).filter(Boolean);
  return [];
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
