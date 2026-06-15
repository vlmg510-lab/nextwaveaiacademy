import test from "node:test";
import assert from "node:assert/strict";
import { createBackendApiHandler } from "../src/backendApiHandler.js";
import { createBackendStore } from "../src/backendStore.js";

const env = {
  NEXTWAVE_API_KEY: "test-backend-key",
  LOG_LEVEL: "error"
};

test("API health route is public", async () => {
  const handler = createTestHandler();
  const response = await handler(new Request("http://localhost/api/health"));
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.service, "nextwave-backend-api");
});

test("API key is required on protected routes", async () => {
  const handler = createTestHandler();
  const response = await handler(new Request("http://localhost/api/products"));
  const body = await response.json();

  assert.equal(response.status, 401);
  assert.equal(body.error.code, "unauthorized");
});

test("product search returns seeded products", async () => {
  const handler = createTestHandler();
  const response = await apiGet(handler, "/api/products/search?q=starter");
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.total, 1);
  assert.equal(body.items[0].id, "starter-pack");
  assert.equal(body.items[0].price, 29);
});

test("course module search returns seeded modules", async () => {
  const handler = createTestHandler();
  const response = await apiGet(handler, "/api/courses/search?q=Gemini");
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.items[0].id, "gemini-omni-masterclass");
  assert.equal(body.items[0].title, "Gemini Omni Masterclass");
});

test("customer summary includes customer, orders, enrollments, and activity", async () => {
  const handler = createTestHandler();
  const response = await apiGet(handler, "/api/customers/demo_customer_001/summary");
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.customer.id, "demo_customer_001");
  assert.equal(body.orders.length, 2);
  assert.equal(body.enrollments.length, 2);
  assert.equal(body.activity.length, 2);
});

test("orders by customer returns seeded orders", async () => {
  const handler = createTestHandler();
  const response = await apiGet(handler, "/api/customers/demo_customer_001/orders");
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.items.length, 2);
  assert.equal(body.items[0].customer_id, "demo_customer_001");
});

test("enrollments by customer returns seeded enrollments", async () => {
  const handler = createTestHandler();
  const response = await apiGet(handler, "/api/customers/demo_customer_001/enrollments");
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.items.length, 2);
  assert.equal(body.items[0].customer_id, "demo_customer_001");
});

test("lead creation stores a new lead", async () => {
  const handler = createTestHandler();
  const response = await apiPost(handler, "/api/leads", {
    name: "New Lead",
    email: "new.lead@example.com",
    source: "test",
    interest: "Pro Pack"
  });
  const body = await response.json();

  assert.equal(response.status, 201);
  assert.equal(body.lead.email, "new.lead@example.com");

  const listResponse = await apiGet(handler, "/api/leads/search?q=new.lead");
  const listBody = await listResponse.json();
  assert.equal(listBody.items[0].email, "new.lead@example.com");
});

test("follow-up task creation stores a new task", async () => {
  const handler = createTestHandler();
  const response = await apiPost(handler, "/api/follow-up-tasks", {
    customer_id: "demo_customer_001",
    title: "Check implementation progress",
    due_date: "2026-06-20",
    priority: "high"
  });
  const body = await response.json();

  assert.equal(response.status, 201);
  assert.equal(body.task.customer_id, "demo_customer_001");
  assert.equal(body.task.status, "open");

  const listResponse = await apiGet(handler, "/api/follow-up-tasks");
  const listBody = await listResponse.json();
  assert.equal(listBody.items.length, 1);
});

function createTestHandler() {
  return createBackendApiHandler({
    env,
    store: createBackendStore()
  });
}

function apiGet(handler, path) {
  return handler(new Request(`http://localhost${path}`, {
    headers: { "x-api-key": env.NEXTWAVE_API_KEY }
  }));
}

function apiPost(handler, path, body) {
  return handler(new Request(`http://localhost${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": env.NEXTWAVE_API_KEY
    },
    body: JSON.stringify(body)
  }));
}
