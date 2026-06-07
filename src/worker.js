import { createMcpHandler } from "./mcpHandler.js";

export default {
  async fetch(request, env) {
    return createMcpHandler({ env })(request);
  }
};
