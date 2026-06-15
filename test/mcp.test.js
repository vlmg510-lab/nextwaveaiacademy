import test from "node:test";
import assert from "node:assert/strict";
import { createMcpHandler } from "../src/mcpHandler.js";

const env = {
  NODE_ENV: "production",
  PUBLIC_BASE_URL: "https://nextwaveaiacademy.onrender.com",
  OAUTH_ISSUER: "https://auth.nextwave.test",
  OAUTH_AUDIENCE: "nextwave-ai-academy-mcp",
  OAUTH_INTROSPECTION_URL: "https://auth.nextwave.test/oauth/introspect",
  OAUTH_CLIENT_ID: "nextwave-chatgpt",
  OAUTH_CLIENT_SECRET: "oauth-client-secret",
  NEXTWAVE_API_BASE_URL: "https://nextwave.test",
  NEXTWAVE_API_KEY: "nextwave-secret",
  LOG_LEVEL: "error"
};

const devNoAuthEnv = {
  NODE_ENV: "development",
  MCP_API_KEY: "test-secret",
  LOG_LEVEL: "error",
  ALLOW_CHATGPT_DEV_NO_AUTH: "true"
};

test("health endpoint reports OAuth and API configuration without authentication", async () => {
  const handler = createMcpHandler({ env, fetchImpl: mockOAuthFetch({ items: [] }) });
  const response = await handler(new Request("http://localhost/health"));
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.nextwave_api_configured, true);
  assert.equal(body.oauth_configured, true);
});

test("OAuth protected resource discovery is public", async () => {
  const handler = createMcpHandler({ env, fetchImpl: mockOAuthFetch({ items: [] }) });
  const response = await handler(new Request("http://localhost/.well-known/oauth-protected-resource"));
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.resource, "https://nextwaveaiacademy.onrender.com");
  assert.deepEqual(body.authorization_servers, ["https://auth.nextwave.test"]);
  assert.ok(body.scopes_supported.includes("read_products"));
  assert.ok(body.scopes_supported.includes("write_follow_up_tasks"));
});

test("OAuth authorization server discovery is public", async () => {
  const handler = createMcpHandler({ env, fetchImpl: mockOAuthFetch({ items: [] }) });
  const response = await handler(new Request("http://localhost/.well-known/oauth-authorization-server"));
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.issuer, "https://auth.nextwave.test");
  assert.equal(body.introspection_endpoint, "https://auth.nextwave.test/oauth/introspect");
});

test("mcp endpoint rejects unauthenticated production requests", async () => {
  const handler = createMcpHandler({ env, fetchImpl: mockOAuthFetch({ items: [] }) });
  const response = await handler(new Request("http://localhost/mcp", {
    method: "POST",
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" })
  }));
  const body = await response.json();

  assert.equal(response.status, 401);
  assert.equal(body.error.code, "unauthorized");
  assert.match(response.headers.get("www-authenticate"), /oauth-protected-resource/);
});

test("tools/list returns production tools with valid OAuth", async () => {
  const handler = createMcpHandler({ env, fetchImpl: mockOAuthFetch({ items: [] }) });
  const response = await postRpc(handler, { jsonrpc: "2.0", id: 1, method: "tools/list" });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(body.result.tools.map((tool) => tool.name), [
    "read_customers",
    "search_customers",
    "search_leads",
    "read_orders",
    "search_orders",
    "read_products",
    "search_products",
    "read_courses",
    "search_course_modules",
    "create_follow_up_task",
    "generate_customer_summary"
  ]);
});

test("read_products works with the read_products OAuth scope", async () => {
  const handler = createMcpHandler({
    env,
    fetchImpl: mockOAuthFetch({
      items: [{ id: "starter-pack", name: "Starter Pack" }],
      total: 1
    }, {
      scope: "read_products",
      roles: []
    })
  });

  const response = await postRpc(handler, {
    jsonrpc: "2.0",
    id: 2,
    method: "tools/call",
    params: {
      name: "read_products",
      arguments: { query: "starter", limit: 5 }
    }
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.result.structuredContent.items[0].id, "starter-pack");
});

test("read_orders is rejected when OAuth token lacks permission", async () => {
  const handler = createMcpHandler({
    env,
    fetchImpl: mockOAuthFetch({ items: [] }, {
      scope: "read_products",
      roles: []
    })
  });

  const response = await postRpc(handler, {
    jsonrpc: "2.0",
    id: 3,
    method: "tools/call",
    params: {
      name: "read_orders",
      arguments: { query: "starter", limit: 5 }
    }
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.error.code, -32003);
  assert.equal(body.error.data.code, "insufficient_permissions");
  assert.deepEqual(body.error.data.required_scopes, ["read_orders"]);
});

test("create_follow_up_task requires write_follow_up_tasks permission", async () => {
  const handler = createMcpHandler({
    env,
    fetchImpl: mockOAuthFetch({ task: { id: "task_123" } }, {
      scope: "read_customers",
      roles: []
    })
  });

  const response = await postRpc(handler, {
    jsonrpc: "2.0",
    id: 4,
    method: "tools/call",
    params: {
      name: "create_follow_up_task",
      arguments: {
        title: "Call customer",
        due_date: "2026-06-14",
        priority: "medium"
      }
    }
  });
  const body = await response.json();

  assert.equal(body.error.data.code, "insufficient_permissions");
  assert.deepEqual(body.error.data.required_scopes, ["write_follow_up_tasks"]);
});

test("create_follow_up_task succeeds with write permission", async () => {
  const handler = createMcpHandler({
    env,
    fetchImpl: mockOAuthFetch({ task: { id: "task_123" } }, {
      scope: "write_follow_up_tasks",
      roles: []
    })
  });

  const response = await postRpc(handler, {
    jsonrpc: "2.0",
    id: 5,
    method: "tools/call",
    params: {
      name: "create_follow_up_task",
      arguments: {
        title: "Call customer",
        due_date: "2026-06-14",
        priority: "medium"
      }
    }
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.result.structuredContent.task.id, "task_123");
});

test("tools/list works with no auth only when ALLOW_CHATGPT_DEV_NO_AUTH=true", async () => {
  const handler = createMcpHandler({ env: devNoAuthEnv, fetchImpl: mockOAuthFetch({ items: [] }) });
  const response = await postRpc(handler, { jsonrpc: "2.0", id: 10, method: "tools/list" }, {});
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(body.result.tools.map((tool) => tool.name), [
    "read_products",
    "search_products",
    "read_courses",
    "search_course_modules",
    "generate_customer_summary",
  ]);
});

test("ALLOW_CHATGPT_DEV_NO_AUTH is ignored in production", async () => {
  const handler = createMcpHandler({
    env: {
      ...env,
      ALLOW_CHATGPT_DEV_NO_AUTH: "true"
    },
    fetchImpl: mockOAuthFetch({ items: [] })
  });
  const response = await postRpc(handler, { jsonrpc: "2.0", id: 10, method: "tools/list" }, {});
  const body = await response.json();

  assert.equal(response.status, 401);
  assert.equal(body.error.code, "unauthorized");
});

test("customer and write tools are blocked in no-auth dev mode", async () => {
  const handler = createMcpHandler({ env: devNoAuthEnv, fetchImpl: mockOAuthFetch({ items: [] }) });
  const response = await postRpc(handler, {
    jsonrpc: "2.0",
    id: 11,
    method: "tools/call",
    params: {
      name: "read_customers",
      arguments: { query: "demo", limit: 10 }
    }
  }, {});
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.error.data.code, "tool_requires_oauth");
});

test("search_products returns demo products when real API credentials are missing", async () => {
  const handler = createMcpHandler({
    env: {
      NODE_ENV: "development",
      MCP_API_KEY: "test-secret",
      LOG_LEVEL: "error",
      ALLOW_CHATGPT_DEV_NO_AUTH: "true"
    },
    fetchImpl: async () => {
      throw new Error("fetch should not be called for demo product search");
    }
  });
  const response = await postRpc(handler, {
    jsonrpc: "2.0",
    id: 12,
    method: "tools/call",
    params: {
      name: "read_products",
      arguments: {
        query: "starter",
        limit: 10
      }
    }
  }, {});
  const body = await response.json();
  const names = body.result.structuredContent.items.map((item) => item.name);

  assert.equal(response.status, 200);
  assert.deepEqual(names, ["Starter Pack"]);
  assert.equal(body.result.structuredContent.source, undefined);
});

test("search_course_modules returns demo modules when real API credentials are missing", async () => {
  const handler = createMcpHandler({
    env: {
      NODE_ENV: "development",
      MCP_API_KEY: "test-secret",
      LOG_LEVEL: "error",
      ALLOW_CHATGPT_DEV_NO_AUTH: "true"
    },
    fetchImpl: async () => {
      throw new Error("fetch should not be called for demo module search");
    }
  });
  const response = await postRpc(handler, {
    jsonrpc: "2.0",
    id: 13,
    method: "tools/call",
    params: {
      name: "read_courses",
      arguments: {
        query: "creator",
        limit: 10
      }
    }
  }, {});
  const body = await response.json();
  const titles = body.result.structuredContent.items.map((item) => item.title);

  assert.equal(response.status, 200);
  assert.ok(titles.includes("Prompt Engineering for Creators"));
});

test("demo_customer_001 summary works in dev no-auth mode", async () => {
  const handler = createMcpHandler({
    env: devNoAuthEnv,
    fetchImpl: async () => {
      throw new Error("fetch should not be called for demo customer summary");
    }
  });
  const response = await postRpc(handler, {
    jsonrpc: "2.0",
    id: 14,
    method: "tools/call",
    params: {
      name: "generate_customer_summary",
      arguments: {
        customer_id: "demo_customer_001"
      }
    }
  }, {});
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.result.structuredContent.customer.id, "demo_customer_001");
  assert.equal(body.result.structuredContent.customer.status, "demo");
});

test("non-demo customer summary fails without OAuth in dev no-auth mode", async () => {
  const handler = createMcpHandler({ env: devNoAuthEnv, fetchImpl: mockOAuthFetch({}) });
  const response = await postRpc(handler, {
    jsonrpc: "2.0",
    id: 15,
    method: "tools/call",
    params: {
      name: "generate_customer_summary",
      arguments: {
        customer_id: "real_customer_123"
      }
    }
  }, {});
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.error.data.code, "tool_requires_oauth");
});

test("production still requires OAuth for demo customer summary", async () => {
  const handler = createMcpHandler({
    env: {
      ...env,
      ALLOW_CHATGPT_DEV_NO_AUTH: "true"
    },
    fetchImpl: mockOAuthFetch({})
  });
  const response = await postRpc(handler, {
    jsonrpc: "2.0",
    id: 16,
    method: "tools/call",
    params: {
      name: "generate_customer_summary",
      arguments: {
        customer_id: "demo_customer_001"
      }
    }
  }, {});
  const body = await response.json();

  assert.equal(response.status, 401);
  assert.equal(body.error.code, "unauthorized");
});

test("generate_customer_summary uses fallback demo data only when authenticated and API credentials are missing", async () => {
  const handler = createMcpHandler({
    env: {
      ...env,
      NEXTWAVE_API_BASE_URL: "",
      NEXTWAVE_API_KEY: ""
    },
    fetchImpl: mockOAuthFetch({}, {
      scope: "read_customers read_orders read_enrollments",
      roles: []
    })
  });
  const response = await postRpc(handler, {
    jsonrpc: "2.0",
    id: 14,
    method: "tools/call",
    params: {
      name: "generate_customer_summary",
      arguments: {
        customer_id: "pre_api_customer"
      }
    }
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.result.structuredContent.customer.id, "pre_api_customer");
  assert.equal(body.result.structuredContent.customer.status, "demo");
});

test("tools/call validates input", async () => {
  const handler = createMcpHandler({ env, fetchImpl: mockOAuthFetch({ items: [] }) });
  const response = await postRpc(handler, {
    jsonrpc: "2.0",
    id: 15,
    method: "tools/call",
    params: {
      name: "read_products",
      arguments: { limit: 10 }
    }
  });
  const body = await response.json();

  assert.equal(body.error.code, -32602);
  assert.match(body.error.message, /query is required/);
});
test("production logs do not leak secrets or customer data", async () => {
  const messages = [];
  const originalWarn = console.warn;
  console.warn = (line) => messages.push(line);

  try {
    const handler = createMcpHandler({
      env: {
        ...env,
        LOG_LEVEL: "warn"
      },
      fetchImpl: mockOAuthFetch({
        error: {
          code: "upstream_failed",
          email: "customer@example.com",
          secret: "nextwave-secret"
        }
      }, {
        apiStatus: 500
      })
    });

    await postRpc(handler, {
      jsonrpc: "2.0",
      id: 17,
      method: "tools/call",
      params: {
        name: "read_customers",
        arguments: { query: "customer@example.com", limit: 10 }
      }
    });
  } finally {
    console.warn = originalWarn;
  }

  const logOutput = messages.join("\n");
  assert.doesNotMatch(logOutput, /nextwave-secret/);
  assert.doesNotMatch(logOutput, /customer@example.com/);
  assert.doesNotMatch(logOutput, /oauth-client-secret/);
  assert.doesNotMatch(logOutput, /oauth-token/);
});

function postRpc(handler, body, headers = {
  "authorization": "Bearer oauth-token"
}) {
  return handler(new Request("http://localhost/mcp", {
    method: "POST",
    headers: {
      ...headers,
      "content-type": "application/json"
    },
    body: JSON.stringify(body)
  }));
}

function mockOAuthFetch(apiPayload, options = {}) {
  const tokenPayload = {
    active: true,
    iss: "https://auth.nextwave.test",
    aud: "nextwave-ai-academy-mcp",
    sub: "user_123",
    scope: options.scope ?? "read_products read_courses read_customers read_orders read_leads read_enrollments write_follow_up_tasks",
    roles: options.roles ?? ["admin"]
  };

  return async (url) => {
    const href = String(url);

    if (href === "https://auth.nextwave.test/oauth/introspect") {
      return new Response(JSON.stringify(options.tokenPayload || tokenPayload), {
        status: options.introspectionStatus || 200,
        headers: { "content-type": "application/json" }
      });
    }

    return new Response(JSON.stringify(apiPayload), {
      status: options.apiStatus || 200,
      headers: { "content-type": "application/json" }
    });
  };
}
