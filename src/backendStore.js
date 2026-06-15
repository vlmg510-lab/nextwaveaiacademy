import { seedData } from "./backendData.js";

export function createBackendStore(initialData = seedData) {
  const state = structuredClone(initialData);

  return {
    listProducts: () => state.products,
    findProduct: (id) => state.products.find((item) => item.id === id),
    searchProducts: (query) => search(state.products, query, ["id", "name", "type", "status", "description", "billing"]),

    listCourses: () => state.courses,
    findCourse: (id) => state.courses.find((item) => item.id === id || item.slug === id),
    searchCourses: (query) => search(state.courses, query, ["id", "title", "slug", "topic", "level", "status", "description"]),

    listCustomers: () => state.customers,
    findCustomer: (id) => state.customers.find((item) => item.id === id),
    searchCustomers: (query) => search(state.customers, query, ["id", "name", "email", "status", "tags"]),

    listOrders: () => state.orders,
    findOrder: (id) => state.orders.find((item) => item.id === id),
    ordersByCustomer: (customerId) => state.orders.filter((item) => item.customer_id === customerId),
    searchOrders: (query) => search(state.orders, query, ["id", "customer_id", "product_id", "status", "payment_provider"]),

    listEnrollments: () => state.enrollments,
    findEnrollment: (id) => state.enrollments.find((item) => item.id === id),
    enrollmentsByCustomer: (customerId) => state.enrollments.filter((item) => item.customer_id === customerId),

    listLeads: () => state.leads,
    findLead: (id) => state.leads.find((item) => item.id === id),
    searchLeads: (query) => search(state.leads, query, ["id", "name", "email", "source", "status", "interest", "notes"]),
    createLead: (input) => {
      const lead = withTimestamps({
        id: input.id || `lead_${crypto.randomUUID()}`,
        name: input.name || "",
        email: input.email,
        source: input.source || "api",
        status: input.status || "new",
        interest: input.interest || "",
        notes: input.notes || ""
      });
      state.leads.push(lead);
      return lead;
    },

    listFollowUpTasks: () => state.followUpTasks,
    createFollowUpTask: (input) => {
      const task = withTimestamps({
        id: input.id || `task_${crypto.randomUUID()}`,
        customer_id: input.customer_id || null,
        lead_id: input.lead_id || null,
        title: input.title,
        notes: input.notes || "",
        priority: input.priority || "medium",
        status: input.status || "open",
        due_date: input.due_date,
        assigned_to: input.assigned_to || ""
      });
      state.followUpTasks.push(task);
      return task;
    },
    updateFollowUpTask: (id, input) => {
      const task = state.followUpTasks.find((item) => item.id === id);
      if (!task) return null;
      Object.assign(task, {
        ...input,
        updated_at: new Date().toISOString()
      });
      return task;
    },

    customerSummary: (customerId) => {
      const customer = state.customers.find((item) => item.id === customerId);
      if (!customer) return null;
      const orders = state.orders.filter((item) => item.customer_id === customerId);
      const enrollments = state.enrollments.filter((item) => item.customer_id === customerId);
      return {
        customer,
        orders,
        enrollments,
        activity: buildActivity(customer, orders, enrollments)
      };
    }
  };
}

function search(items, query, fields) {
  const normalized = String(query || "").toLowerCase();
  if (!normalized) return items;

  return items.filter((item) => fields.some((field) => {
    const value = item[field];
    if (Array.isArray(value)) return value.some((part) => String(part).toLowerCase().includes(normalized));
    return String(value || "").toLowerCase().includes(normalized);
  }));
}

function withTimestamps(item) {
  const timestamp = new Date().toISOString();
  return {
    ...item,
    created_at: timestamp,
    updated_at: timestamp
  };
}

function buildActivity(customer, orders, enrollments) {
  return [
    {
      id: `activity_${customer.id}_orders`,
      type: "orders",
      description: `${orders.length} order(s) on file.`,
      occurred_at: customer.updated_at
    },
    {
      id: `activity_${customer.id}_enrollments`,
      type: "enrollments",
      description: `${enrollments.length} enrollment(s) on file.`,
      occurred_at: customer.updated_at
    }
  ];
}
