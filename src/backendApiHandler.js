import { loadConfig } from "./config.js";
import { createLogger } from "./logger.js";
import { createBackendStore } from "./backendStore.js";

const defaultStore = createBackendStore();

export function createBackendApiHandler({ env = process.env, logger, store = defaultStore } = {}) {
  const config = loadConfig(env);
  const apiLogger = logger || createLogger(config);

  return async function handleBackendRequest(request) {
    const startedAt = Date.now();
    const url = new URL(request.url);

    try {
      if (!url.pathname.startsWith("/api/")) {
        return json({ error: { code: "not_found", message: "Route not found." } }, 404);
      }

      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204 });
      }

      if (url.pathname === "/api/health") {
        return json({
          ok: true,
          service: "nextwave-backend-api",
          status: "healthy",
          timestamp: new Date().toISOString()
        });
      }

      enforceApiKey(request, config);

      const response = await routeRequest(request, url, store);
      apiLogger.info("NextWave API request handled", {
        method: request.method,
        route: url.pathname,
        status: response.status,
        duration_ms: Date.now() - startedAt
      });
      return response;
    } catch (error) {
      const status = error.status || 500;
      apiLogger.warn("NextWave API request failed", {
        method: request.method,
        route: url.pathname,
        status,
        error: {
          code: error.code || "internal_error",
          message: error.message
        },
        duration_ms: Date.now() - startedAt
      });
      return json({
        error: {
          code: error.code || "internal_error",
          message: status === 500 ? "Internal server error." : error.message
        }
      }, status);
    }
  };
}

async function routeRequest(request, url, store) {
  const path = trimSlashes(url.pathname).split("/");
  const q = url.searchParams.get("q") || url.searchParams.get("query") || "";

  if (request.method === "GET" && url.pathname === "/api/products") return jsonList(store.listProducts());
  if (request.method === "GET" && url.pathname === "/api/products/search") return jsonList(store.searchProducts(q));
  if (request.method === "GET" && path[1] === "products" && path[2]) return jsonItem(store.findProduct(path[2]), "product_not_found");

  if (request.method === "GET" && url.pathname === "/api/courses") return jsonList(store.listCourses());
  if (request.method === "GET" && url.pathname === "/api/courses/search") return jsonList(store.searchCourses(q));
  if (request.method === "GET" && path[1] === "courses" && path[2] && path[3] === "modules") {
    const course = store.findCourse(path[2]);
    if (!course) throw httpError(404, "course_not_found", "Course not found.");
    return json({ items: course.lessons, total: course.lessons.length, next_cursor: null });
  }
  if (request.method === "GET" && path[1] === "courses" && path[2]) return jsonItem(store.findCourse(path[2]), "course_not_found");

  if (request.method === "GET" && url.pathname === "/api/customers") return jsonList(store.listCustomers());
  if (request.method === "GET" && url.pathname === "/api/customers/search") return jsonList(store.searchCustomers(q));
  if (request.method === "GET" && path[1] === "customers" && path[2] && path[3] === "summary") {
    return jsonItem(store.customerSummary(path[2]), "customer_not_found");
  }
  if (request.method === "GET" && path[1] === "customers" && path[2] && path[3] === "orders") return jsonList(store.ordersByCustomer(path[2]));
  if (request.method === "GET" && path[1] === "customers" && path[2] && path[3] === "enrollments") return jsonList(store.enrollmentsByCustomer(path[2]));
  if (request.method === "GET" && path[1] === "customers" && path[2]) return jsonItem(store.findCustomer(path[2]), "customer_not_found");

  if (request.method === "GET" && url.pathname === "/api/orders") return jsonList(store.listOrders());
  if (request.method === "GET" && url.pathname === "/api/orders/search") return jsonList(store.searchOrders(q));
  if (request.method === "GET" && path[1] === "orders" && path[2]) return jsonItem(store.findOrder(path[2]), "order_not_found");

  if (request.method === "GET" && url.pathname === "/api/enrollments") return jsonList(store.listEnrollments());
  if (request.method === "GET" && path[1] === "enrollments" && path[2]) return jsonItem(store.findEnrollment(path[2]), "enrollment_not_found");

  if (request.method === "GET" && url.pathname === "/api/leads") return jsonList(store.listLeads());
  if (request.method === "GET" && url.pathname === "/api/leads/search") return jsonList(store.searchLeads(q));
  if (request.method === "POST" && url.pathname === "/api/leads") return json({ lead: store.createLead(validateLead(await parseBody(request))) }, 201);
  if (request.method === "GET" && path[1] === "leads" && path[2]) return jsonItem(store.findLead(path[2]), "lead_not_found");

  if (request.method === "GET" && url.pathname === "/api/follow-up-tasks") return jsonList(store.listFollowUpTasks());
  if (request.method === "POST" && url.pathname === "/api/follow-up-tasks") {
    return json({ task: store.createFollowUpTask(validateTask(await parseBody(request))) }, 201);
  }
  if (request.method === "PATCH" && path[1] === "follow-up-tasks" && path[2]) {
    return jsonItem(store.updateFollowUpTask(path[2], validateTaskPatch(await parseBody(request))), "task_not_found");
  }

  throw httpError(404, "not_found", "Route not found.");
}

function enforceApiKey(request, config) {
  if (!config.nextwaveApiKey) throw httpError(500, "api_key_not_configured", "NEXTWAVE_API_KEY is not configured.");

  const provided = request.headers.get("x-api-key") || "";
  if (!timingSafeEqual(provided, config.nextwaveApiKey)) {
    throw httpError(401, "unauthorized", "Missing or invalid API key.");
  }
}

function validateLead(input) {
  if (!input.email || typeof input.email !== "string") throw httpError(400, "invalid_lead", "Lead email is required.");
  return input;
}

function validateTask(input) {
  if (!input.title || typeof input.title !== "string") throw httpError(400, "invalid_task", "Task title is required.");
  if (!input.due_date || typeof input.due_date !== "string") throw httpError(400, "invalid_task", "Task due_date is required.");
  return input;
}

function validateTaskPatch(input) {
  return input && typeof input === "object" ? input : {};
}

async function parseBody(request) {
  try {
    return await request.json();
  } catch {
    throw httpError(400, "invalid_json", "Request body must be valid JSON.");
  }
}

function jsonList(items) {
  return json({ items, total: items.length, next_cursor: null });
}

function jsonItem(item, code) {
  if (!item) throw httpError(404, code, "Resource not found.");
  return json(item);
}

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" }
  });
}

function httpError(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

function trimSlashes(value) {
  return value.replace(/^\/+|\/+$/g, "");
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
