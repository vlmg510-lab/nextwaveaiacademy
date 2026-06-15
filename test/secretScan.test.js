import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const filesToScan = [
  ".env.example",
  "README.md",
  "src/backendApiHandler.js",
  "src/backendData.js",
  "src/backendStore.js",
  "src/nextwaveClient.js",
  "test/backendApi.test.js",
  "test/mcpBackendIntegration.test.js"
];

const secretPatterns = [
  /sk_live_[A-Za-z0-9]+/,
  /sk_test_[A-Za-z0-9]+/,
  /ghp_[A-Za-z0-9_]+/,
  /github_pat_[A-Za-z0-9_]+/,
  /AIza[0-9A-Za-z_-]{20,}/,
  /xox[baprs]-[0-9A-Za-z-]+/,
  /NEXTWAVE_API_KEY=(?!replace_with_)[A-Za-z0-9._-]{20,}/,
  /OAUTH_CLIENT_SECRET=(?!replace_with_)[A-Za-z0-9._-]{20,}/,
  /MCP_API_KEY=(?!replace_with_)[A-Za-z0-9._-]{20,}/
];

test("secret scan passes for backend API files", () => {
  const findings = [];

  for (const file of filesToScan) {
    const content = readFileSync(file, "utf8");
    for (const pattern of secretPatterns) {
      if (pattern.test(content)) findings.push(`${file}: ${pattern}`);
    }
  }

  assert.deepEqual(findings, []);
});
