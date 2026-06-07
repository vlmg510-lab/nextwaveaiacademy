import { createMcpHandler } from "../src/mcpHandler.js";

const handler = createMcpHandler();

export default async function vercelHandler(request, response) {
  const protocol = request.headers["x-forwarded-proto"] || "https";
  const host = request.headers.host;
  const url = `${protocol}://${host}${request.url}`;
  const chunks = [];

  for await (const chunk of request) {
    chunks.push(chunk);
  }

  const fetchRequest = new Request(url, {
    method: request.method,
    headers: request.headers,
    body: chunks.length > 0 ? Buffer.concat(chunks) : undefined
  });

  const fetchResponse = await handler(fetchRequest);
  response.status(fetchResponse.status);

  for (const [key, value] of fetchResponse.headers.entries()) {
    response.setHeader(key, value);
  }

  response.send(Buffer.from(await fetchResponse.arrayBuffer()));
}
