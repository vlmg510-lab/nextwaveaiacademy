import { validateObject } from "./validation.js";

const searchSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    query: { type: "string", minLength: 1, maxLength: 200 },
    limit: { type: "integer", minimum: 1, maximum: 50, default: 10 },
    cursor: { type: "string", maxLength: 500 },
    status: { type: "string", maxLength: 80 }
  },
  required: ["query"]
};

const createFollowUpTaskSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    customer_id: { type: "string", minLength: 1, maxLength: 120 },
    lead_id: { type: "string", minLength: 1, maxLength: 120 },
    title: { type: "string", minLength: 1, maxLength: 160 },
    notes: { type: "string", maxLength: 2000 },
    due_date: { type: "string", minLength: 10, maxLength: 40 },
    priority: { type: "string", enum: ["low", "medium", "high"], default: "medium" },
    assigned_to: { type: "string", maxLength: 120 }
  },
  required: ["title", "due_date"]
};

const customerSummarySchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    customer_id: { type: "string", minLength: 1, maxLength: 120 }
  },
  required: ["customer_id"]
};

export const toolDefinitions = [
  {
    name: "search_customers",
    description: "Search NextWave AI Academy customers by name, email, company, or status.",
    inputSchema: searchSchema
  },
  {
    name: "search_leads",
    description: "Search prospective NextWave AI Academy leads.",
    inputSchema: searchSchema
  },
  {
    name: "search_orders",
    description: "Search orders by customer, order number, product, or status.",
    inputSchema: searchSchema
  },
  {
    name: "search_products",
    description: "Search products, courses, bundles, or subscriptions.",
    inputSchema: searchSchema
  },
  {
    name: "search_course_modules",
    description: "Search course modules by title, topic, product, or status.",
    inputSchema: searchSchema
  },
  {
    name: "create_follow_up_task",
    description: "Create a follow-up task for a customer or lead.",
    inputSchema: createFollowUpTaskSchema
  },
  {
    name: "generate_customer_summary",
    description: "Generate a structured customer summary from NextWave customer, order, enrollment, and activity data.",
    inputSchema: customerSummarySchema
  }
];

export const chatgptDevNoAuthToolNames = new Set([
  "search_products",
  "search_course_modules",
  "generate_customer_summary"
]);

export const chatgptDevNoAuthToolDefinitions = toolDefinitions.filter((tool) => (
  chatgptDevNoAuthToolNames.has(tool.name)
));

export function createToolRouter(client) {
  return {
    async callTool(name, rawInput = {}, options = {}) {
      switch (name) {
        case "search_customers":
          return normalizeSearchResult(await client.searchCustomers(validateObject(rawInput, searchSchema)));
        case "search_leads":
          return normalizeSearchResult(await client.searchLeads(validateObject(rawInput, searchSchema)));
        case "search_orders":
          return normalizeSearchResult(await client.searchOrders(validateObject(rawInput, searchSchema)));
        case "search_products":
          return normalizeSearchResult(await client.searchProducts(validateObject(rawInput, searchSchema)));
        case "search_course_modules":
          return normalizeSearchResult(await client.searchCourseModules(validateObject(rawInput, searchSchema)));
        case "create_follow_up_task":
          return normalizeTaskResult(await client.createFollowUpTask(validateObject(rawInput, createFollowUpTaskSchema)));
        case "generate_customer_summary": {
          const input = validateObject(rawInput, customerSummarySchema);
          if (options.demoOnly) {
            return generateDemoCustomerSummary(input.customer_id);
          }

          return generateCustomerSummary(await client.getCustomerSummaryData(input.customer_id));
        }
        default:
          throw new Error(`Unknown tool: ${name}`);
      }
    }
  };
}

function normalizeSearchResult(payload) {
  return {
    items: Array.isArray(payload.items) ? payload.items : [],
    total: Number.isInteger(payload.total) ? payload.total : null,
    next_cursor: payload.next_cursor || null
  };
}

function normalizeTaskResult(payload) {
  return {
    task: payload.task || payload,
    created: true
  };
}

function generateCustomerSummary(payload) {
  const customer = payload.customer || {};
  const orders = Array.isArray(payload.orders) ? payload.orders : [];
  const enrollments = Array.isArray(payload.enrollments) ? payload.enrollments : [];
  const activity = Array.isArray(payload.activity) ? payload.activity : [];

  return {
    customer,
    metrics: {
      total_orders: orders.length,
      lifetime_value: sumAmounts(orders),
      active_enrollments: enrollments.filter((item) => item.status === "active").length,
      recent_activity_count: activity.length
    },
    orders,
    enrollments,
    recent_activity: activity,
    summary: buildSummary(customer, orders, enrollments, activity)
  };
}

function sumAmounts(orders) {
  return orders.reduce((total, order) => {
    const amount = Number(order.amount_total ?? order.total ?? 0);
    return Number.isFinite(amount) ? total + amount : total;
  }, 0);
}

function buildSummary(customer, orders, enrollments, activity) {
  const name = customer.name || customer.email || customer.id || "Customer";
  return {
    headline: `${name} has ${orders.length} order(s), ${enrollments.length} enrollment(s), and ${activity.length} recent activity item(s).`,
    recommended_next_action: activity.length === 0
      ? "Create a follow-up task to re-engage this customer."
      : "Review recent activity before the next outreach.",
    risk_flags: deriveRiskFlags(customer, orders, enrollments, activity)
  };
}

function deriveRiskFlags(customer, orders, enrollments, activity) {
  const flags = [];
  if (customer.status === "churned" || customer.status === "inactive") flags.push("Customer status is inactive.");
  if (orders.some((order) => order.payment_status === "failed" || order.status === "past_due")) flags.push("Payment issue detected.");
  if (enrollments.some((enrollment) => enrollment.progress_percent !== undefined && enrollment.progress_percent < 20)) flags.push("Low course progress detected.");
  if (activity.length === 0) flags.push("No recent activity available.");
  return flags;
}

function generateDemoCustomerSummary(customerId) {
  return generateCustomerSummary({
    customer: {
      id: customerId,
      name: "Demo Customer",
      email: "demo.customer@example.com",
      status: "demo"
    },
    orders: [
      {
        id: "demo_order_001",
        status: "paid",
        payment_status: "paid",
        amount_total: 499,
        product_name: "NextWave AI Academy Demo Enrollment"
      }
    ],
    enrollments: [
      {
        id: "demo_enrollment_001",
        status: "active",
        course_name: "AI Foundations Demo Course",
        progress_percent: 64
      }
    ],
    activity: [
      {
        id: "demo_activity_001",
        type: "course_progress",
        description: "Completed the demo course module.",
        occurred_at: "2026-01-01T00:00:00.000Z"
      }
    ]
  });
}
