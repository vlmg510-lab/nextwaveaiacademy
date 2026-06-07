# NextWave AI Academy MCP Server

Production-ready Model Context Protocol server for connecting the NextWave AI Academy website data to ChatGPT as a custom connector.

The server exposes a single HTTPS-compatible MCP endpoint:

```text
POST /mcp
```

It is implemented with zero runtime dependencies and can run as a Node server, a Vercel function, or a Cloudflare Worker.

## Tools

The connector exposes these MCP tools:

- `search_customers`
- `search_leads`
- `search_orders`
- `search_products`
- `search_course_modules`
- `create_follow_up_task`
- `generate_customer_summary`

All tools validate input and return clean structured JSON through MCP `structuredContent`.

## Environment Variables

Copy `.env.example` to `.env` for local development and set real values in your deployment provider.

```bash
MCP_API_KEY=replace_with_a_long_random_token
NEXTWAVE_API_BASE_URL=https://your-nextwave-api.example.com
NEXTWAVE_API_KEY=replace_with_your_internal_nextwave_api_key
PORT=3000
HOST=0.0.0.0
NODE_ENV=production
LOG_LEVEL=info
ALLOWED_ORIGINS=https://chatgpt.com,https://chat.openai.com
```

Do not commit real credentials.

`MCP_API_KEY` protects the `/mcp` endpoint. Clients must send either:

```http
Authorization: Bearer <MCP_API_KEY>
```

or:

```http
x-api-key: <MCP_API_KEY>
```

`NEXTWAVE_API_BASE_URL` and `NEXTWAVE_API_KEY` are used by the MCP tools to call your existing NextWave AI Academy backend.

Expected backend routes:

```text
GET  /customers/search
GET  /leads/search
GET  /orders/search
GET  /products/search
GET  /course-modules/search
POST /follow-up-tasks
GET  /customers/:customerId/summary
```

## Local Setup

This project uses only built-in Node APIs.

```bash
cp .env.example .env
# Edit .env with local development values.
npm run dev
```

Health check:

```bash
curl http://localhost:3000/health
```

List MCP tools:

```bash
curl http://localhost:3000/mcp \
  -H "authorization: Bearer $MCP_API_KEY" \
  -H "content-type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

Call a tool:

```bash
curl http://localhost:3000/mcp \
  -H "authorization: Bearer $MCP_API_KEY" \
  -H "content-type: application/json" \
  -d '{
    "jsonrpc": "2.0",
    "id": 2,
    "method": "tools/call",
    "params": {
      "name": "search_customers",
      "arguments": {
        "query": "ada@example.com",
        "limit": 10
      }
    }
  }'
```

## Tests

Run the built-in test script:

```bash
npm test
```

The tests cover health checks, authentication, tool discovery, input validation, and structured tool output.

## MCP Inspector

Install and run MCP Inspector:

```bash
npx @modelcontextprotocol/inspector
```

In the Inspector UI:

1. Choose a Streamable HTTP or HTTP MCP server connection.
2. Set the URL to `http://localhost:3000/mcp`.
3. Add an auth header: `Authorization: Bearer <your MCP_API_KEY>`.
4. Connect.
5. Run `tools/list`.
6. Test `search_customers` with:

```json
{
  "query": "test@example.com",
  "limit": 10
}
```

For deployed testing, replace the URL with your HTTPS deployment URL, for example:

```text
https://your-domain.example.com/mcp
```

## Connect to ChatGPT

After deploying the server to an HTTPS URL:

1. Open ChatGPT.
2. Go to **Settings -> Connectors -> Create**.
3. Choose a custom MCP connector.
4. Enter your deployed MCP endpoint:

```text
https://your-domain.example.com/mcp
```

5. Configure authentication with your `MCP_API_KEY`.
6. Save the connector.
7. Test by asking ChatGPT to search customers, leads, orders, products, or course modules.

## Deployment

### Render or Railway

Use the standard Node service flow.

Build command:

```bash
npm test
```

Start command:

```bash
npm start
```

Set environment variables in the provider dashboard:

- `MCP_API_KEY`
- `NEXTWAVE_API_BASE_URL`
- `NEXTWAVE_API_KEY`
- `NODE_ENV=production`
- `LOG_LEVEL=info`
- `ALLOWED_ORIGINS=https://chatgpt.com,https://chat.openai.com`

The deployed MCP URL will be:

```text
https://your-render-or-railway-domain/mcp
```

### Vercel

The project includes `api/mcp.js` and `vercel.json`.

Deploy with:

```bash
vercel
```

Set the same environment variables in Vercel Project Settings. Vercel routes `/mcp` and `/health` to the serverless function.

### Cloudflare Workers

Copy `wrangler.toml.example` to `wrangler.toml`, then set secrets:

```bash
wrangler secret put MCP_API_KEY
wrangler secret put NEXTWAVE_API_KEY
wrangler secret put NEXTWAVE_API_BASE_URL
```

Deploy:

```bash
wrangler deploy
```

Your Worker URL should expose:

```text
https://your-worker.your-subdomain.workers.dev/mcp
```

## Security Notes

- Use HTTPS in production.
- Generate a long random `MCP_API_KEY`.
- Store secrets only in deployment environment variables.
- Rotate keys if they are exposed.
- Keep `ALLOWED_ORIGINS` restricted to expected clients.
- Put your NextWave backend behind its own authentication and authorization checks.

## Logging and Errors

Logs are emitted as JSON with request duration, MCP method, tool name, and error metadata. Tool input errors return JSON-RPC `-32602`. Upstream NextWave API failures return JSON-RPC `-32001`. HTTP authentication and routing failures return standard JSON error responses.
