# NextWave AI Academy MCP Server

Production-ready Model Context Protocol server for connecting the NextWave AI Academy website data to ChatGPT as a custom connector.

The server exposes a single HTTPS-compatible MCP endpoint:

```text
POST /mcp
```

It is implemented with zero runtime dependencies and can run as a Node server, a Vercel function, or a Cloudflare Worker.

## Tools

The connector exposes these MCP tools:

- `read_products`
- `read_courses`
- `read_customers`
- `read_orders`
- `search_customers`
- `search_leads`
- `search_orders`
- `search_products`
- `search_course_modules`
- `create_follow_up_task`
- `generate_customer_summary`

All tools validate input and return clean structured JSON through MCP `structuredContent`.

Production tool access is protected by OAuth bearer tokens and role/scope checks. Customer, lead, order, enrollment, and write-action tools are never available through No Auth mode.

## Environment Variables

Copy `.env.example` to `.env` for local development and set real values in your deployment provider.

```bash
MCP_API_KEY=replace_with_a_long_random_token
NEXTWAVE_API_BASE_URL=https://your-nextwave-api.example.com
NEXTWAVE_API_KEY=replace_with_openssl_rand_hex_32
PUBLIC_BASE_URL=https://nextwaveaiacademy.onrender.com
OAUTH_ISSUER=https://your-oauth-provider.example.com
OAUTH_AUDIENCE=nextwave-ai-academy-mcp
OAUTH_INTROSPECTION_URL=https://your-oauth-provider.example.com/oauth/introspect
OAUTH_CLIENT_ID=replace_with_chatgpt_oauth_client_id
OAUTH_CLIENT_SECRET=replace_with_chatgpt_oauth_client_secret
OAUTH_AUTHORIZATION_URL=https://your-oauth-provider.example.com/oauth/authorize
OAUTH_TOKEN_URL=https://your-oauth-provider.example.com/oauth/token
OAUTH_SCOPES_SUPPORTED=read_products,read_courses,read_customers,read_orders,read_leads,read_enrollments,write_follow_up_tasks
OAUTH_ROLES_CLAIM=roles
OAUTH_SCOPES_CLAIM=scope
PORT=3000
HOST=0.0.0.0
NODE_ENV=production
LOG_LEVEL=info
ALLOWED_ORIGINS=https://chatgpt.com,https://chat.openai.com
ALLOW_CHATGPT_DEV_NO_AUTH=false
```

Do not commit real credentials.

## Production OAuth Authentication

In production, ChatGPT should authenticate with OAuth and send:

```http
Authorization: Bearer <oauth_access_token>
```

The MCP server validates that access token through `OAUTH_INTROSPECTION_URL`, then checks scopes and roles before allowing protected tools.

OAuth discovery endpoints:

```text
GET /.well-known/oauth-protected-resource
GET /.well-known/oauth-authorization-server
```

Required production OAuth environment variables:

```text
PUBLIC_BASE_URL
OAUTH_ISSUER
OAUTH_AUDIENCE
OAUTH_INTROSPECTION_URL
OAUTH_CLIENT_ID
OAUTH_CLIENT_SECRET
OAUTH_AUTHORIZATION_URL
OAUTH_TOKEN_URL
```

Required permissions:

| Tool | Required scope | Accepted roles |
| --- | --- | --- |
| `read_products`, `search_products` | `read_products` | `admin`, `support`, `catalog` |
| `read_courses`, `search_course_modules` | `read_courses` | `admin`, `support`, `instructor` |
| `read_customers`, `search_customers` | `read_customers` | `admin`, `support` |
| `read_orders`, `search_orders` | `read_orders` | `admin`, `finance`, `support` |
| `search_leads` | `read_leads` | `admin`, `sales`, `support` |
| `generate_customer_summary` | `read_customers`, `read_orders`, `read_enrollments` | `admin`, `support` |
| `create_follow_up_task` | `write_follow_up_tasks` | `admin`, `sales`, `support` |

`MCP_API_KEY` is retained for local development and MCP Inspector testing only. Do not use API-key mode as the ChatGPT production authentication path.

`NEXTWAVE_API_BASE_URL` and `NEXTWAVE_API_KEY` are used by the MCP tools to call your NextWave AI Academy backend. If either value is missing, only the documented demo fallback paths can use local demo data.

## NextWave Backend API

This server now includes the real backend API that the MCP connector can call for business data. It uses a JSON-style store with seed data for products, courses, customers, orders, leads, enrollments, and follow-up tasks, with the data access isolated so it can later move to Postgres or Supabase.

Public route:

```text
GET /api/health
```

Protected routes require:

```http
x-api-key: <NEXTWAVE_API_KEY>
```

Backend routes:

```text
GET   /api/products
GET   /api/products/search?q=starter
GET   /api/products/:id
GET   /api/courses
GET   /api/courses/search?q=prompt
GET   /api/courses/:id
GET   /api/courses/:id/modules
GET   /api/customers
GET   /api/customers/search?q=demo
GET   /api/customers/:id
GET   /api/customers/:id/summary
GET   /api/orders
GET   /api/orders/:id
GET   /api/customers/:id/orders
GET   /api/enrollments
GET   /api/enrollments/:id
GET   /api/customers/:id/enrollments
GET   /api/leads
GET   /api/leads/search?q=starter
GET   /api/leads/:id
POST  /api/leads
GET   /api/follow-up-tasks
POST  /api/follow-up-tasks
PATCH /api/follow-up-tasks/:id
```

Run locally:

```bash
cp .env.example .env
openssl rand -hex 32
# Put the generated value in NEXTWAVE_API_KEY.
npm run dev
```

Example curl checks:

```bash
curl http://localhost:3000/api/health

curl "http://localhost:3000/api/products/search?q=starter" \
  -H "x-api-key: $NEXTWAVE_API_KEY"

curl http://localhost:3000/api/customers/demo_customer_001/summary \
  -H "x-api-key: $NEXTWAVE_API_KEY"

curl -X POST http://localhost:3000/api/leads \
  -H "x-api-key: $NEXTWAVE_API_KEY" \
  -H "content-type: application/json" \
  -d '{"name":"Test Lead","email":"lead@example.com","source":"curl","interest":"Starter Pack"}'
```

MCP backend connection:

```bash
NEXTWAVE_API_BASE_URL=https://your-render-service.onrender.com
NEXTWAVE_API_KEY=<same value used by the backend API>
```

When those variables are present, MCP tools call:

```text
GET /api/products/search?q=
GET /api/courses/search?q=
GET /api/customers/:id/summary
POST /api/follow-up-tasks
```

When either variable is missing, the MCP server keeps using the safe demo fallback for demo-enabled product/course reads and customer summaries.

For ChatGPT Developer Mode no-auth connector testing, set:

```bash
ALLOW_CHATGPT_DEV_NO_AUTH=true
```

When enabled in development, unauthenticated requests can initialize the connector, list only safe tools, call `read_products`, call `search_products`, call `read_courses`, and call `search_course_modules`.

No Auth mode is only for local/dev testing. It should not be enabled for a production ChatGPT connector.

If `NEXTWAVE_API_BASE_URL` and `NEXTWAVE_API_KEY` are not configured yet, the server falls back to local demo data for `read_products`, `search_products`, `read_courses`, `search_course_modules`, and authenticated `generate_customer_summary`. This keeps ChatGPT connector testing useful before the real NextWave backend is connected. Customer, order, lead, enrollment, and write-action tools remain OAuth-protected.

Expected backend routes:

```text
GET  /api/customers/search
GET  /api/leads/search
GET  /api/orders/search
GET  /api/products/search
GET  /api/courses/search
POST /api/follow-up-tasks
GET  /api/customers/:customerId/summary
```

## Local Setup

This project uses only built-in Node APIs. Node 20 or newer is required.

```bash
cp .env.example .env
# Edit .env with local development values.
npm run dev
```

Exact local commands:

```bash
npm run dev
npm start
npm run start:prod
```

`npm run dev` starts the local watch server. `npm start` starts the server normally. `npm run start:prod` starts the server with `NODE_ENV=production`.

Health check:

```bash
curl http://localhost:3000/health
```

List MCP tools:

```bash
curl http://localhost:3000/mcp \
  -H "authorization: Bearer $OAUTH_ACCESS_TOKEN" \
  -H "content-type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

Call a tool:

```bash
curl http://localhost:3000/mcp \
  -H "authorization: Bearer $OAUTH_ACCESS_TOKEN" \
  -H "content-type: application/json" \
  -d '{
    "jsonrpc": "2.0",
    "id": 2,
    "method": "tools/call",
    "params": {
      "name": "read_customers",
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

The tests cover OAuth discovery, protected tool access, unauthorized rejection, permission checks, real API fallback behavior, input validation, structured tool output, and log redaction.

## MCP Inspector

Install and run MCP Inspector:

```bash
npx @modelcontextprotocol/inspector
```

In the Inspector UI:

1. Choose a Streamable HTTP or HTTP MCP server connection.
2. Set the URL to `http://localhost:3000/mcp`.
3. For local API-key testing only, add an auth header: `Authorization: Bearer <your MCP_API_KEY>`.
4. Connect.
5. Run `tools/list`.
6. Test `read_customers` with:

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
4. For production, set **Authentication** to **OAuth**.
5. Configure the OAuth authorization URL, token URL, client id, client secret, and scopes from your OAuth provider.
6. Enter your deployed MCP endpoint:

```text
https://nextwaveaiacademy.onrender.com/mcp
```

7. Save the connector.
8. Test by asking ChatGPT to search products or course modules.

For production authenticated use, configure the connector with OAuth. The connector should receive an access token from your OAuth provider and send it as `Authorization: Bearer <oauth_access_token>`.

For local Developer Mode testing only, you may set `ALLOW_CHATGPT_DEV_NO_AUTH=true` and configure ChatGPT with **Authentication: No Auth**. Do not use No Auth mode for production connectors.

## Deployment

### Render

Create a new Web Service from this repository.

Render settings:

- Runtime: `Node`
- Build command: `npm test`
- Start command: `npm start`
- Health check path: `/health`

Set environment variables in the Render dashboard:

- `NEXTWAVE_API_BASE_URL`
- `NEXTWAVE_API_KEY`
- `PUBLIC_BASE_URL=https://your-render-service.onrender.com`
- `OAUTH_ISSUER`
- `OAUTH_AUDIENCE=nextwave-ai-academy-mcp`
- `OAUTH_INTROSPECTION_URL`
- `OAUTH_CLIENT_ID`
- `OAUTH_CLIENT_SECRET`
- `OAUTH_AUTHORIZATION_URL`
- `OAUTH_TOKEN_URL`
- `OAUTH_SCOPES_SUPPORTED=read_products,read_courses,read_customers,read_orders,read_leads,read_enrollments,write_follow_up_tasks`
- `OAUTH_ROLES_CLAIM=roles`
- `OAUTH_SCOPES_CLAIM=scope`
- `NODE_ENV=production`
- `LOG_LEVEL=info`
- `ALLOWED_ORIGINS=https://chatgpt.com,https://chat.openai.com`
- `ALLOW_CHATGPT_DEV_NO_AUTH=false`

Optional local/dev only:

- `MCP_API_KEY`
- `ALLOW_CHATGPT_DEV_NO_AUTH=true` for local ChatGPT Developer Mode No Auth testing

Render injects `PORT`; keep `HOST=0.0.0.0` if you set it manually.

Production deploy command from your machine:

```bash
render deploy
```

If you deploy through the Render dashboard instead, connect the repo and click **Manual Deploy**.

The public MCP URL format is:

```text
https://your-render-service.onrender.com/mcp
```

### Railway

Create a new Railway project from this repository.

Railway settings:

- Build command: `npm test`
- Start command: `npm start`
- Health check path: `/health`

Set environment variables in Railway:

- `NEXTWAVE_API_BASE_URL`
- `NEXTWAVE_API_KEY`
- `PUBLIC_BASE_URL`
- `OAUTH_ISSUER`
- `OAUTH_AUDIENCE`
- `OAUTH_INTROSPECTION_URL`
- `OAUTH_CLIENT_ID`
- `OAUTH_CLIENT_SECRET`
- `OAUTH_AUTHORIZATION_URL`
- `OAUTH_TOKEN_URL`
- `NODE_ENV=production`
- `LOG_LEVEL=info`
- `ALLOWED_ORIGINS=https://chatgpt.com,https://chat.openai.com`
- `ALLOW_CHATGPT_DEV_NO_AUTH=false`

Railway injects `PORT`; keep `HOST=0.0.0.0` if you set it manually.

Production deploy command from your machine:

```bash
railway up
```

The public MCP URL format is:

```text
https://your-railway-domain.up.railway.app/mcp
```

### Vercel

The project includes `api/mcp.js` and `vercel.json`.

Set environment variables in Vercel Project Settings:

- `NEXTWAVE_API_BASE_URL`
- `NEXTWAVE_API_KEY`
- `PUBLIC_BASE_URL`
- `OAUTH_ISSUER`
- `OAUTH_AUDIENCE`
- `OAUTH_INTROSPECTION_URL`
- `OAUTH_CLIENT_ID`
- `OAUTH_CLIENT_SECRET`
- `OAUTH_AUTHORIZATION_URL`
- `OAUTH_TOKEN_URL`
- `NODE_ENV=production`
- `LOG_LEVEL=info`
- `ALLOWED_ORIGINS=https://chatgpt.com,https://chat.openai.com`
- `ALLOW_CHATGPT_DEV_NO_AUTH=false`

Production deploy command from your machine:

```bash
vercel --prod
```

Vercel routes `/mcp` and `/health` to the serverless function. The public MCP URL format is:

```text
https://your-vercel-project.vercel.app/mcp
```

### Cloudflare Workers

Copy `wrangler.toml.example` to `wrangler.toml`, then set secrets:

```bash
wrangler secret put NEXTWAVE_API_BASE_URL
wrangler secret put NEXTWAVE_API_KEY
wrangler secret put PUBLIC_BASE_URL
wrangler secret put OAUTH_ISSUER
wrangler secret put OAUTH_AUDIENCE
wrangler secret put OAUTH_INTROSPECTION_URL
wrangler secret put OAUTH_CLIENT_ID
wrangler secret put OAUTH_CLIENT_SECRET
wrangler secret put OAUTH_AUTHORIZATION_URL
wrangler secret put OAUTH_TOKEN_URL
```

Deploy:

```bash
wrangler deploy
```

Your Worker URL should expose:

```text
https://your-worker.your-subdomain.workers.dev/mcp
```

## HTTPS for `/mcp`

ChatGPT custom connectors require a public HTTPS URL. Render, Railway, Vercel, and Cloudflare Workers all provide managed HTTPS domains by default.

For a custom domain:

1. Add the domain in your deployment provider.
2. Point DNS records to the provider as instructed.
3. Wait for the provider-managed TLS certificate to become active.
4. Confirm these URLs return valid responses:

```bash
curl https://your-domain.example.com/health
curl https://your-domain.example.com/mcp \
  -H "authorization: Bearer $OAUTH_ACCESS_TOKEN" \
  -H "content-type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

The `/health` endpoint should return:

```json
{
  "ok": true,
  "server": {
    "name": "nextwave-ai-academy-mcp",
    "version": "1.0.0"
  },
  "nextwave_api_configured": true,
  "oauth_configured": true,
  "dev_no_auth_enabled": false
}
```

## Security Notes

- Use HTTPS in production.
- Use OAuth for production ChatGPT connectors.
- Keep `MCP_API_KEY` limited to local development and MCP Inspector testing.
- Store secrets only in deployment environment variables.
- Rotate keys if they are exposed.
- Keep `ALLOWED_ORIGINS` restricted to expected clients.
- Put your NextWave backend behind its own authentication and authorization checks.
- Keep `ALLOW_CHATGPT_DEV_NO_AUTH=false` in production.

## Logging and Errors

Logs are emitted as JSON with request duration, MCP method, tool name, auth mode, subject hash, and sanitized error metadata. Tool input errors return JSON-RPC `-32602`. Upstream NextWave API failures return JSON-RPC `-32001`. HTTP authentication and routing failures return standard JSON error responses. Logs redact tokens, secrets, API keys, emails, and customer/order/lead identifiers.
