#!/usr/bin/env node
/**
 * Count options and partial-failure output (cli/src/cli.js, cli/src/client.js, mcp/src/tools.js).
 * - --limit/--offset/--hours/--days/--older-than/--size-* must be whole numbers >= 0. A typo used to
 *   become null in the request, and the add-on then skipped that filter (bulk delete --older-than).
 * - An explicit 0 is sent, not dropped.
 * - --fields keeps id/error/code on a failed batch row instead of printing {}.
 * - MCP email_mark refuses an empty ID list or a call with no flag change.
 * Idea from vitalio-sh/thunderbird-cli#61 (d6acafe, reinhardullrich), reimplemented.
 */

import http from "node:http";
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { tools } from "../mcp/src/tools.js";

const CLI = join(dirname(fileURLToPath(import.meta.url)), "..", "cli", "src", "cli.js");

let passed = 0, failed = 0;
function test(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) { passed++; console.log(`  \x1b[32m✓\x1b[0m ${name}`); }
  else {
    failed++;
    console.log(`  \x1b[31m✗\x1b[0m ${name}`);
    console.log(`    expected: ${JSON.stringify(expected)}`);
    console.log(`    actual:   ${JSON.stringify(actual)}`);
  }
}

// Stub bridge: records each POST body and answers /messages/fetch with one good and one failed row.
const requests = [];
const server = http.createServer((req, res) => {
  let raw = "";
  req.on("data", (c) => { raw += c; });
  req.on("end", () => {
    if (req.method === "POST") requests.push({ path: req.url, body: JSON.parse(raw || "{}") });
    const reply = req.url === "/messages/fetch"
      ? [{ id: 1, subject: "ok", author: "a@b" }, { id: 2, error: "Message not found", code: "NOT_FOUND" }]
      : req.url === "/bridge/status" ? { ok: true } : { messages: [], success: true };
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(reply));
  });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
const home = mkdtempSync(join(tmpdir(), "tb-count-args-"));

function tb(...args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [CLI, ...args], {
      env: { ...process.env, HOME: home, TB_BRIDGE_HOST: "127.0.0.1", TB_BRIDGE_PORT: String(port), TB_AUTH_TOKEN: "test" },
    });
    let out = "", err = "";
    child.stdout.on("data", (c) => { out += c; });
    child.stderr.on("data", (c) => { err += c; });
    child.on("close", (status) => resolve({ status, out, err }));
  });
}

async function rejected(args) {
  const before = requests.length;
  const r = await tb(...args);
  let code;
  try { code = JSON.parse(r.err).code; } catch { code = r.err.trim(); }
  return { status: r.status, code, sent: requests.length - before };
}

async function sent(args) {
  const before = requests.length;
  const r = await tb(...args);
  return { status: r.status, body: requests.slice(before).at(-1)?.body };
}

console.log("\ncli: invalid counts are refused before any request");
const BAD = { status: 1, code: "INVALID_ARGS", sent: 0 };
test("bulk delete --older-than 3O", await rejected(["bulk", "delete", "F", "--older-than", "3O", "--confirm"]), BAD);
test("bulk tag --older-than -1", await rejected(["bulk", "tag", "F", "$label1", "--older-than", "-1"]), BAD);
test("bulk move --older-than x", await rejected(["bulk", "move", "F", "G", "--older-than", "x"]), BAD);
test("search --limit ten", await rejected(["search", "q", "--limit", "ten"]), BAD);
test("search --size-min 1.5", await rejected(["search", "q", "--size-min", "1.5"]), BAD);
test("list --offset abc", await rejected(["list", "F", "--offset", "abc"]), BAD);
test("recent --hours 2h", await rejected(["recent", "--hours", "2h"]), BAD);
test("contacts-search --limit ''", await rejected(["contacts-search", "x", "--limit", ""]), BAD);

console.log("\ncli: valid counts, including 0, are sent as numbers");
test("bulk delete --older-than 30", (await sent(["bulk", "delete", "F", "--older-than", "30", "--confirm"])).body?.olderThan, 30);
test("list --offset 0 is sent", (await sent(["list", "F", "--offset", "0"])).body, { folderId: "F", limit: 25, offset: 0 });
test("contacts-search --limit 0 is sent", (await sent(["contacts-search", "x", "--limit", "0"])).body, { query: "x", limit: 0 });
test("search --size-min 0 --limit 5", (await sent(["search", "q", "--size-min", "0", "--limit", "5"])).body,
  { query: "q", limit: 5, sizeMin: 0 });
test("recent defaults still apply", (await sent(["recent"])).body, { hours: 24, limit: 50 });

console.log("\ncli: --fields on a partial failure");
const fetched = await tb("fetch", "--folder", "F", "--fields", "subject");
test("failed row keeps id, error and code", JSON.parse(fetched.out).data,
  [{ subject: "ok" }, { id: 2, error: "Message not found", code: "NOT_FOUND" }]);

server.close();

console.log("\nmcp: email_mark");
const mark = tools.find((t) => t.name === "email_mark");
const calls = [];
const stubApi = async (method, path, body) => { calls.push(body); return { success: true }; };
async function codeOf(args) {
  try { return { ok: await mark.handler(args, stubApi) }; } catch (err) { return { code: err.code }; }
}
test("schema requires at least one ID", mark.inputSchema.properties.messageIds.minItems, 1);
test("no flag change is refused", await codeOf({ messageIds: [1] }), { code: "INVALID_ARGS" });
test("empty ID list is refused", await codeOf({ messageIds: [], read: true }), { code: "INVALID_ARGS" });
test("nothing reached the bridge", calls, []);
test("explicit false is a change", await codeOf({ messageIds: [1, 2], flagged: false }), { ok: { success: true, updated: 2 } });
test("false flag is sent", calls, [{ messageId: 1, flagged: false }, { messageId: 2, flagged: false }]);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
