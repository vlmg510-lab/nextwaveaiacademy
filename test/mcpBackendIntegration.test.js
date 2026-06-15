import test from "node:test";
import assert from "node:assert/strict";
import { createBackendApiHandler } from "../src/backendApiHandler.js";
import { createBackendStore } from "../src/backendStore.js";
import { createMcpHandler } from "../src/mcpHandler.js";

const oauthEnv = {
  NODE_ENV: "production",
  PUBLIC_BASE_URL: "https://nextwaveaiacademy.onrender.com",
  OAUTH_ISSUER: "https://auth.nextwave.test",
  OAUTH_AUDIENCE: "nextwave-ai-academy-mcp",
  OAUTH_INTROSPECTION_URL: "https://auth.nextwave.test/oauth/introspect",
  OAUTH_CLIENT_ID: "nextwave-chatgpt",
  OAUTH_CLIENT_SECRET: "oauth-client-secret",
  NEXTWAVE_API_BASE_URL: "https://backend.nextwave.test",
  NEXTWAVE_API_KEY: "test-backend-key",
  LOG_LEVEL: "error"
};

test("MCP calls the real backend when NEXTWAVE_API_BASE_URL and NEXTWAVE_API_KEY are set", async () => {
  const backend = createBackendApiHandler({
    env: oauthEnv,
    store: createBackendStore()
  });
  const handler = createMcpHandler({
    env: oauthEnv,
    fetchImpl: createMcpFetch(backend)
  });

  const response = await postRpc(handler, {
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: {
      name: "read_products",
      arguments: { query: "Starter", limit: 10 }
    }
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.result.structuredContent.items[0].id, "starter-pack");
});

test("MCP customer summary is loaded from the real backend", async () => {
  const backend = createBackendApiHandler({
    env: oauthEnv,
    store: createBackendStore()
  });
  const handler = createMcpHandler({
    env: oauthEnv,
    fetchImpl: createMcpFetch(backend)
  });

  const response = await postRpc(handler, {
    jsonrpc: "2.0",
    id: 2,
    method: "tools/call",
    params: {
      name: "generate_customer_summary",
      arguments: { customer_id: "demo_customer_001" }
    }
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.result.structuredContent.customer.id, "demo_customer_001");
  assert.equal(body.result.structuredContent.orders.length, 2);
  assert.equal(body.result.structuredContent.enrollments.length, 2);
});

test("MCP falls back to demo data when real API env vars are missing", async () => {
  const handler = createMcpHandler({
    env: {
      NODE_ENV: "development",
      MCP_API_KEY: "test-secret",
      LOG_LEVEL: "error",
      ALLOW_CHATGPT_DEV_NO_AUTH: "true"
    },
    fetchImpl: async () => {
      throw new Error("fetch should not be called when backend env vars are missing");
    }
  });

  const response = await postRpc(handler, {
    jsonrpc: "2.0",
    id: 3,
    method: "tools/call",
    params: {
      name: "read_courses",
      arguments: { query: "creator", limit: 10 }
    }
  }, {});
  const body = await response.json();
  const titles = body.result.structuredContent.items.map((item) => item.title);

  assert.equal(response.status, 200);
  assert.ok(titles.includes("Prompt Engineering for Creators"));
});

function createMcpFetch(backend) {
  return async (url, init = {}) => {
    const href = String(url);
    if (href === "https://auth.nextwave.test/oauth/introspect") {
      return new Response(JSON.stringify({
        active: true,
        iss: "https://auth.nextwave.test",
        aud: "nextwave-ai-academy-mcp",
        sub: "user_123",
        scope: "read_products read_courses read_customers read_orders read_enrollments",
        roles: []
      }), {
        headers: { "content-type": "application/json" }
      });
    }

    if (href.startsWith("https://backend.nextwave.test/api/")) {
      return backend(new Request(href, init));
    }

    throw new Error(`Unexpected fetch URL: ${href}`);
  };
}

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
