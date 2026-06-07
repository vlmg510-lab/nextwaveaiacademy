import test from "node:test";
import assert from "node:assert/strict";
import { createMcpHandler } from "../src/mcpHandler.js";

const env = {
  MCP_API_KEY: "test-secret",
  NEXTWAVE_API_BASE_URL: "https://nextwave.test",
  NEXTWAVE_API_KEY: "nextwave-secret",
  LOG_LEVEL: "error"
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

function postRpc(handler, body) {
  return handler(new Request("http://localhost/mcp", {
    method: "POST",
    headers: {
      "authorization": "Bearer test-secret",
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
