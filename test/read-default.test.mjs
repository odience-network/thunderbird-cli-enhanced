#!/usr/bin/env node
/**
 * Default read returns headers + text (cli/src/client.js and mcp/src/client.js).
 * The add-on also sends parts.html; a plain read drops it when there is a text part,
 * keeps it for HTML-only mail, and --full / mode "full" still return it.
 * Idea from vitalio-sh/thunderbird-cli#55 (66e4680), reimplemented.
 */

import * as cliClient from "../cli/src/client.js";
import * as mcpClient from "../mcp/src/client.js";
import { tools } from "../mcp/src/tools.js";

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

const both = { id: 1, subject: "S", parts: { text: "Hello", html: "<p>Hello</p>", attachments: [] } };
const htmlOnly = { id: 2, parts: { text: "", html: "<p>Only</p>", attachments: [] } };
const blankText = { id: 3, parts: { text: "  \n", html: "<p>Only</p>" } };

for (const [label, { withoutHtmlPart }] of [["cli", cliClient], ["mcp", mcpClient]]) {
  console.log(`\n${label}: withoutHtmlPart`);
  test("drops html when there is text", withoutHtmlPart(both),
    { id: 1, subject: "S", parts: { text: "Hello", attachments: [] } });
  test("does not mutate its input", both.parts.html, "<p>Hello</p>");
  test("keeps html for HTML-only mail", withoutHtmlPart(htmlOnly), htmlOnly);
  test("keeps html when the text part is blank", withoutHtmlPart(blankText), blankText);
  test("leaves a message without parts alone", withoutHtmlPart({ id: 4 }), { id: 4 });
  test("passes null through", withoutHtmlPart(null), null);
  test("passes an error result through", withoutHtmlPart({ error: "Message not found" }), { error: "Message not found" });
}

console.log("\nmcp: email_read");
const byName = Object.fromEntries(tools.map((t) => [t.name, t]));
const stubApi = async () => structuredClone(both);
test("default mode drops html", (await byName.email_read.handler({ messageId: 1 }, stubApi)).parts,
  { text: "Hello", attachments: [] });
test("full mode keeps html", (await byName.email_read.handler({ messageId: 1, mode: "full" }, stubApi)).parts.html,
  "<p>Hello</p>");
test("HTML-only mail keeps html in default mode",
  (await byName.email_read.handler({ messageId: 2 }, async () => structuredClone(htmlOnly))).parts.html, "<p>Only</p>");

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
