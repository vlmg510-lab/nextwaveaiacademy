import test from "node:test";
import assert from "node:assert/strict";
import { createMcpHandler } from "../src/mcpHandler.js";

const env = {
  MCP_API_KEY: "test-secret",
  NEXTWAVE_API_BASE_URL: "https://nextwave.test",
  NEXTWAVE_API_KEY: "nextwave-secret",
  LOG_LEVEL: "error"
};

const devNoAuthEnv = {
  ...env,
  ALLOW_CHATGPT_DEV_NO_AUTH: "true"
};

const devNoAuthWithoutApiEnv = {
  MCP_API_KEY: "test-secret",
  LOG_LEVEL: "error",
  ALLOW_CHATGPT_DEV_NO_AUTH: "true"
};

test("health endpoint does not require authentication", async () => {
  const handler = createMcpHandler({ env, fetchImpl: mockFetch({ items: [] }) });
  const response = await handler(new Request("http://localhost/health"));
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.nextwave_api_configured, true);
});

test("mcp endpoint rejects unauthenticated requests", async () => {
  const handler = createMcpHandler({ env, fetchImpl: mockFetch({ items: [] }) });
  const response = await handler(new Request("http://localhost/mcp", {
    method: "POST",
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" })
  }));
  const body = await response.json();

  assert.equal(response.status, 401);
  assert.equal(body.error.code, "unauthorized");
});

test("tools/list returns all expected tools", async () => {
  const handler = createMcpHandler({ env, fetchImpl: mockFetch({ items: [] }) });
  const response = await postRpc(handler, { jsonrpc: "2.0", id: 1, method: "tools/list" });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(body.result.tools.map((tool) => tool.name), [
    "search_customers",
    "search_leads",
    "search_orders",
    "search_products",
    "search_course_modules",
    "create_follow_up_task",
    "generate_customer_summary"
  ]);
});

test("tools/list works with no auth when ALLOW_CHATGPT_DEV_NO_AUTH=true", async () => {
  const handler = createMcpHandler({ env: devNoAuthEnv, fetchImpl: mockFetch({ items: [] }) });
  const response = await postRpc(handler, { jsonrpc: "2.0", id: 10, method: "tools/list" }, {});
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(body.result.tools.map((tool) => tool.name), [
    "search_products",
    "search_course_modules",
    "generate_customer_summary"
  ]);
});

test("tools/list works with x-api-key", async () => {
  const handler = createMcpHandler({ env: devNoAuthEnv, fetchImpl: mockFetch({ items: [] }) });
  const response = await postRpc(handler, { jsonrpc: "2.0", id: 11, method: "tools/list" }, {
    "x-api-key": "test-secret"
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.ok(body.result.tools.some((tool) => tool.name === "create_follow_up_task"));
});

test("create_follow_up_task fails without x-api-key in no-auth dev mode", async () => {
  const handler = createMcpHandler({ env: devNoAuthEnv, fetchImpl: mockFetch({ task: { id: "task_123" } }) });
  const response = await postRpc(handler, {
    jsonrpc: "2.0",
    id: 12,
    method: "tools/call",
    params: {
      name: "create_follow_up_task",
      arguments: {
        title: "Call customer",
        due_date: "2026-06-08",
        priority: "medium"
      }
    }
  }, {});
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.error.code, -32003);
  assert.equal(body.error.data.code, "write_tool_requires_api_key");
});

test("generate_customer_summary uses demo data without auth in no-auth dev mode", async () => {
  const handler = createMcpHandler({
    env: devNoAuthEnv,
    fetchImpl: async () => {
      throw new Error("fetch should not be called for no-auth demo summaries");
    }
  });
  const response = await postRpc(handler, {
    jsonrpc: "2.0",
    id: 13,
    method: "tools/call",
    params: {
      name: "generate_customer_summary",
      arguments: {
        customer_id: "demo_customer"
      }
    }
  }, {});
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.result.structuredContent.customer.id, "demo_customer");
  assert.equal(body.result.structuredContent.customer.status, "demo");
});

test("search_products returns demo products when NextWave API is not configured", async () => {
  const handler = createMcpHandler({
    env: devNoAuthWithoutApiEnv,
    fetchImpl: async () => {
      throw new Error("fetch should not be called for demo product search");
    }
  });
  const response = await postRpc(handler, {
    jsonrpc: "2.0",
    id: 14,
    method: "tools/call",
    params: {
      name: "search_products",
      arguments: {
        query: "starter",
        limit: 10
      }
    }
  }, {});
  const body = await response.json();
  const names = body.result.structuredContent.items.map((item) => item.name);

  assert.equal(response.status, 200);
  assert.deepEqual(names, [
    "Starter Pack"
  ]);
  assert.equal(body.result.structuredContent.total, 1);
});

test("search_course_modules returns demo modules when NextWave API is not configured", async () => {
  const handler = createMcpHandler({
    env: devNoAuthWithoutApiEnv,
    fetchImpl: async () => {
      throw new Error("fetch should not be called for demo module search");
    }
  });
  const response = await postRpc(handler, {
    jsonrpc: "2.0",
    id: 15,
    method: "tools/call",
    params: {
      name: "search_course_modules",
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

test("generate_customer_summary uses demo data when NextWave API is not configured", async () => {
  const handler = createMcpHandler({
    env: {
      MCP_API_KEY: "test-secret",
      LOG_LEVEL: "error"
    },
    fetchImpl: async () => {
      throw new Error("fetch should not be called for demo summary without API credentials");
    }
  });
  const response = await postRpc(handler, {
    jsonrpc: "2.0",
    id: 16,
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
  const handler = createMcpHandler({ env, fetchImpl: mockFetch({ items: [] }) });
  const response = await postRpc(handler, {
    jsonrpc: "2.0",
    id: 2,
    method: "tools/call",
    params: {
      name: "search_customers",
      arguments: { limit: 10 }
    }
  });
  const body = await response.json();

  assert.equal(body.error.code, -32602);
  assert.match(body.error.message, /query is required/);
});

test("search_customers returns structured JSON from upstream data", async () => {
  const handler = createMcpHandler({
    env,
    fetchImpl: mockFetch({
      items: [{ id: "cus_123", name: "Ada Lovelace", email: "ada@example.com" }],
      total: 1,
      next_cursor: null
    })
  });

  const response = await postRpc(handler, {
    jsonrpc: "2.0",
    id: 3,
    method: "tools/call",
    params: {
      name: "search_customers",
      arguments: { query: "Ada", limit: 5 }
    }
  });
  const body = await response.json();

  assert.equal(body.result.structuredContent.items[0].id, "cus_123");
  assert.equal(body.result.structuredContent.total, 1);
});

function postRpc(handler, body, headers = {
  "authorization": "Bearer test-secret"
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

function mockFetch(payload, status = 200) {
  return async () => new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" }
  });
}
