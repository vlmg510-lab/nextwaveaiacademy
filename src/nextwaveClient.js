import { UpstreamError } from "./errors.js";
import { demoCourseModules, demoProducts, getDemoCustomerSummaryData, searchDemoCollection } from "./demoData.js";

export function createNextwaveClient(config, logger, fetchImpl = fetch) {
  const isConfigured = Boolean(config.nextwaveApiBaseUrl && config.nextwaveApiKey);

  async function request(method, path, { query, body } = {}) {
    ensureConfigured(config);

    const url = new URL(`${config.nextwaveApiBaseUrl}${path}`);
    for (const [key, value] of Object.entries(query || {})) {
      if (value !== undefined && value !== null && value !== "") {
        url.searchParams.set(key, String(value));
      }
    }

    const response = await fetchImpl(url, {
      method,
      headers: {
        "accept": "application/json",
        "content-type": "application/json",
        "authorization": `Bearer ${config.nextwaveApiKey}`
      },
      body: body ? JSON.stringify(body) : undefined
    });

    const text = await response.text();
    let payload = null;
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch {
        payload = { raw: text };
      }
    }

    if (!response.ok) {
      logger.warn("NextWave API request failed", {
        status: response.status,
        path,
        method
      });

      throw new UpstreamError("NextWave API request failed.", {
        status: response.status,
        path,
        upstream_error: payload?.error?.code || payload?.code || "request_failed"
      });
    }

    return payload || {};
  }

  return {
    searchCustomers: (input) => request("GET", "/customers/search", { query: input }),
    searchLeads: (input) => request("GET", "/leads/search", { query: input }),
    searchOrders: (input) => request("GET", "/orders/search", { query: input }),
    searchProducts: (input) => {
      if (!isConfigured) {
        logger.info("Using demo product data because NextWave API is not configured");
        return searchDemoCollection(demoProducts, input, ["id", "name", "type", "description", "billing"]);
      }

      return request("GET", "/products/search", { query: input });
    },
    searchCourseModules: (input) => {
      if (!isConfigured) {
        logger.info("Using demo course module data because NextWave API is not configured");
        return searchDemoCollection(demoCourseModules, input, ["id", "title", "level", "description", "status"]);
      }

      return request("GET", "/course-modules/search", { query: input });
    },
    createFollowUpTask: (input) => request("POST", "/follow-up-tasks", { body: input }),
    getCustomerSummaryData: (customerId) => {
      if (!isConfigured) {
        logger.info("Using demo customer summary data because NextWave API is not configured");
        return getDemoCustomerSummaryData(customerId);
      }

      return request("GET", `/customers/${encodeURIComponent(customerId)}/summary`);
    }
  };
}

function ensureConfigured(config) {
  if (!config.nextwaveApiBaseUrl || !config.nextwaveApiKey) {
    throw new UpstreamError("NextWave API is not configured.", {
      requiredEnvironmentVariables: ["NEXTWAVE_API_BASE_URL", "NEXTWAVE_API_KEY"]
    });
  }
}
