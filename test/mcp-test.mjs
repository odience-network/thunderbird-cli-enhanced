#!/usr/bin/env node

/**
 * MCP server integration test
 *
 * Spawns a mock bridge + the MCP server, sends MCP JSON-RPC requests via stdio,
 * and verifies every tool returns correct results.
 */

import { createServer } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { randomUUID, randomUUID as uuid } from "crypto";
import { spawn } from "child_process";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";

// skill_today/skill_week render dates/times using the local Date getters (see lib/skills.js),
// so pin TZ for deterministic assertions regardless of the machine running the suite.
process.env.TZ = "UTC";

const __dirname = dirname(fileURLToPath(import.meta.url));
const MCP_SERVER = join(__dirname, "../mcp/src/server.js");
const STUB_FASTER_WHISPER = join(__dirname, "fixtures/stub-faster-whisper.mjs");
const PORT = 19800;
const WS_PORT = 19801;

let passed = 0,
  failed = 0;
const failures = [];

// ─── Mock bridge handler ───────────────────────────────────────────

function handle({ method, path, body }) {
  if (path === "/health") return { status: "ok", version: "2.0.0", thunderbird: true };
  if (path === "/calendars" && method === "GET")
    return [{ id: "cal1", type: "storage", name: "Home", url: "moz-storage-calendar://cal1", readOnly: false, enabled: true, color: "#3366CC" }];
  if (path === "/calendar/events/list")
    return [
      { id: "ev1", calendarId: "cal1", title: "Standup", start: "2026-01-15T10:00:00Z", end: "2026-01-15T10:30:00Z", allDay: false, status: "CONFIRMED", transparency: "OPAQUE" },
    ];
  if (path === "/calendar/events/create")
    return { id: "ev2", calendarId: body?.calendarId, title: body?.title, start: body?.start, end: body?.end };
  if (path === "/calendar/events/update")
    return { id: body?.id, calendarId: body?.calendarId, title: body?.title };
  if (path === "/calendar/events/delete") return { id: body?.id, calendarId: body?.calendarId };
  if (path === "/calendar/clashes")
    return {
      clashes: [
        {
          start: "2026-01-15T10:00:00Z",
          end: "2026-01-15T11:00:00Z",
          events: [
            { id: "ev1", title: "Standup" },
            { id: "ev3", title: "Overlap" },
          ],
        },
      ],
    };
  if (path === "/accounts" && method === "GET")
    return [
      {
        id: "acct1",
        name: "Test",
        type: "imap",
        identities: [{ id: "id1", email: "t@t.com", name: "T" }],
        rootFolder: { id: "rf", name: "" },
      },
    ];
  if (path?.match(/^\/accounts\/[^/]+\/folders$/))
    return [
      {
        id: "f1",
        name: "Inbox",
        path: "/Inbox",
        type: "inbox",
        unreadMessageCount: 5,
        totalMessageCount: 50,
        depth: 0,
      },
    ];
  if (path === "/folders/info")
    return {
      id: body?.folderId,
      name: "Inbox",
      type: "inbox",
      unreadMessageCount: 5,
      totalMessageCount: 50,
    };
  if (path === "/messages/search")
    return {
      messages: [
        {
          id: 1,
          subject: "Test",
          author: "a@b.com",
          date: "2026-04-01",
          read: false,
          flagged: false,
          junk: false,
          size: 100,
          tags: [],
        },
      ],
      total: 1,
      offset: 0,
      hasMore: false,
      _body: body,
    };
  if (path === "/messages/list")
    return {
      messages: [
        {
          id: 1,
          subject: "Test",
          author: "a@b.com",
          date: "2026-04-01",
          read: false,
          flagged: false,
          junk: false,
          size: 100,
          tags: [],
        },
      ],
      total: 1,
    };
  if (path?.match(/^\/messages\/\d+$/) && method === "GET")
    return {
      id: 1,
      subject: "Test",
      author: "a@b.com",
      date: "2026-04-01",
      parts: { text: "Hello world body text", html: "<p>Hello world body text</p>", attachments: [] },
    };
  if (path?.match(/\/raw$/)) return { raw: "From: a@b.com\nSubject: Test\n\nBody" };
  if (path?.match(/\/headers$/)) return { id: 1, subject: "Test", author: "a@b.com" };
  if (path?.match(/\/full$/))
    return { id: 1, subject: "Test", author: "a@b.com", date: "2026-04-01", parts: { text: "Hello", html: "<p>Hi</p>", attachments: [] } };
  if (path?.match(/\/check-download$/))
    return { id: 1, downloadState: "full", size: 100, hasBody: true };
  if (path?.match(/\/thread$/)) return { thread: [{ id: 1, subject: "Test" }], count: 1 };
  if (path?.match(/\/attachments$/))
    return [{ name: "f.pdf", contentType: "application/pdf", partName: "1.2", size: 5000 }];
  if (path?.match(/\/attachment$/) && method === "POST")
    return { name: "f.pdf", size: 5000, contentType: "application/pdf", data: "SGVsbG8=" };
  if (path === "/messages/move") return { success: true, moved: (body?.messageIds || []).length };
  if (path === "/messages/delete") return { success: true, deleted: (body?.messageIds || []).length };
  if (path === "/messages/archive") return { success: true, archived: (body?.messageIds || []).length };
  if (path === "/messages/update") return { success: true };
  if (path === "/compose")
    return { success: true, action: body?.send ? "sent" : body?.open ? "draft_opened" : "draft_saved" };
  if (path === "/compose/edit") {
    if (!body?.messageId) return { error: "messageId is required" };
    const action = body?.send ? "sent" : body?.open ? "draft_opened" : "draft_saved";
    return {
      success: true,
      action,
      messageId: body?.send ? undefined : body.messageId + 1000,
      previousMessageId: body.messageId,
    };
  }
  if (path === "/identities" && method === "GET")
    return [
      { id: "id1", email: "me@example.com", name: "Me", accountId: "acct1" },
      { id: "id2", email: "Work@Example.org", name: "Me (work)", accountId: "acct2" },
    ];
  if (path === "/reply") return {
    success: true,
    action: body?.send ? "sent" : "draft_saved",
    identityId: body?.identityId,
  };
  if (path === "/forward") return { success: true, action: body?.send ? "sent" : "draft_saved" };
  if (path === "/stats")
    return { totalAccounts: 1, totalUnread: 5, totalMessages: 100, accounts: [] };
  if (path === "/sync") return { success: true, synced: body?.all ? "all" : body?.folderId };
  if (path === "/contacts/search") {
    // "a@b.com" (the mock message sender) is treated as not-yet-a-contact, for the
    // email_to_contact dedupe test; every other query matches the fixture contact.
    if (body?.query === "a@b.com") return [];
    return [{ id: "c1", name: "John", email: "j@e.com", emails: ["j@e.com"], book: "P", bookId: "ab1" }];
  }
  if (path === "/contacts/create") return { id: "c2", book: "P", bookId: "ab1", properties: body?.properties || {} };
  if (path === "/contacts/update") return { id: body?.id, properties: body?.properties || {} };
  if (path === "/addressbooks" && method === "GET") return [{ id: "ab1", name: "Personal" }];
  if (path === "/tasks/create")
    return { id: "t1", calendarId: body?.calendarId, title: body?.title, description: body?.description, source: body?.source };
  if (path?.match(/\/event-draft$/) && method === "POST")
    return {
      title: "Test",
      description: "Hello",
      start: "2026-01-02T15:00:00.000Z",
      end: "2026-01-02T16:00:00.000Z",
      allDay: false,
      location: "Somewhere",
      needsReview: false,
    };
  if (path?.match(/\/action-items$/) && method === "POST")
    return { items: [{ text: "Please review the attached doc", checked: false, dueHint: null }], markdown: "- [ ] Please review the attached doc" };
  return { error: `Not found: ${method} ${path}` };
}

// ─── Bridge servers ────────────────────────────────────────────────

async function startBridge() {
  return new Promise((resolve) => {
    const pending = new Map();
    let extSock = null;
    const wss = new WebSocketServer({ host: "127.0.0.1", port: WS_PORT });
    wss.on("connection", (ws) => {
      extSock = ws;
      ws.on("message", (d) => {
        const m = JSON.parse(d.toString());
        const p = pending.get(m.id);
        if (p) {
          pending.delete(m.id);
          clearTimeout(p.timer);
          p.resolve(m.result);
        }
      });
    });
    const httpServer = createServer(async (req, res) => {
      res.setHeader("Content-Type", "application/json");
      if (req.url === "/bridge/status") {
        res.writeHead(200);
        res.end(JSON.stringify({ bridge: "running", extension: "connected" }));
        return;
      }
      // Bridge-local event feed, mirroring bridge.js's /bridge/events — not routed to
      // the mock extension. Answers a "note-save-requested" wait immediately.
      if (req.url.startsWith("/bridge/events")) {
        const url = new URL(req.url, "http://127.0.0.1");
        if (url.searchParams.get("wait") === "note-save-requested") {
          res.writeHead(200);
          res.end(JSON.stringify({
            event: {
              name: "note-save-requested",
              receivedAt: Date.now(),
              data: { subject: "Lunch Friday", author: "a@b.com", date: "2026-04-01", body: "Let's grab lunch.", messageId: 5 },
            },
          }));
          return;
        }
        res.writeHead(200);
        res.end(JSON.stringify({ events: [] }));
        return;
      }
      let b = "";
      for await (const c of req) b += c;
      let pb = null;
      if (b.trim())
        try {
          pb = JSON.parse(b);
        } catch {}
      try {
        const result = await new Promise((resolve, reject) => {
          if (!extSock || extSock.readyState !== 1) {
            reject(new Error("no ext"));
            return;
          }
          const id = uuid();
          const timer = setTimeout(() => {
            pending.delete(id);
            reject(new Error("timeout"));
          }, 5000);
          pending.set(id, { resolve, reject, timer });
          extSock.send(JSON.stringify({ id, method: req.method, path: req.url, body: pb }));
        });
        res.writeHead(200);
        res.end(JSON.stringify(result));
      } catch (e) {
        res.writeHead(500);
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    httpServer.listen(PORT, "127.0.0.1", () => {
      const mock = new WebSocket(`ws://127.0.0.1:${WS_PORT}`);
      mock.on("open", () => resolve({ httpServer, wss, mock }));
      mock.on("message", (d) => {
        const r = JSON.parse(d.toString());
        mock.send(JSON.stringify({ id: r.id, result: handle(r) }));
      });
    });
  });
}

// ─── MCP client (over stdio) ───────────────────────────────────────

class McpClient {
  constructor(serverPath, env) {
    this.proc = spawn("node", [serverPath], {
      stdio: ["pipe", "pipe", "inherit"],
      env: { ...process.env, ...env },
    });
    this.buffer = "";
    this.pending = new Map();
    this.nextId = 1;
    this.proc.stdout.on("data", (chunk) => {
      this.buffer += chunk.toString();
      let idx;
      while ((idx = this.buffer.indexOf("\n")) >= 0) {
        const line = this.buffer.slice(0, idx).trim();
        this.buffer = this.buffer.slice(idx + 1);
        if (!line) continue;
        try {
          const msg = JSON.parse(line);
          if (msg.id !== undefined && this.pending.has(msg.id)) {
            const p = this.pending.get(msg.id);
            this.pending.delete(msg.id);
            p.resolve(msg);
          }
        } catch {}
      }
    });
  }

  send(method, params) {
    const id = this.nextId++;
    const msg = { jsonrpc: "2.0", id, method, params };
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Timeout: ${method}`));
      }, 10000);
      this.pending.set(id, {
        resolve: (m) => {
          clearTimeout(timer);
          resolve(m);
        },
      });
      this.proc.stdin.write(JSON.stringify(msg) + "\n");
    });
  }

  notify(method, params) {
    this.proc.stdin.write(
      JSON.stringify({ jsonrpc: "2.0", method, params }) + "\n"
    );
  }

  async initialize() {
    await this.send("initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "test", version: "1.0" },
    });
    this.notify("notifications/initialized");
  }

  async listTools() {
    const r = await this.send("tools/list", {});
    return r.result?.tools || [];
  }

  async listResources() {
    const r = await this.send("resources/list", {});
    return r.result?.resources || [];
  }

  async readResource(uri) {
    const r = await this.send("resources/read", { uri });
    return r.result?.contents || [];
  }

  async callTool(name, args) {
    const r = await this.send("tools/call", { name, arguments: args });
    if (r.result?.content?.[0]?.text) {
      try {
        return JSON.parse(r.result.content[0].text);
      } catch {
        return r.result.content[0].text;
      }
    }
    return r.result;
  }

  close() {
    this.proc.kill();
  }
}

// ─── Test runner ───────────────────────────────────────────────────

function test(name, result, check) {
  if (check(result)) {
    passed++;
    console.log(`  \x1b[32m✓\x1b[0m ${name}`);
  } else {
    failed++;
    failures.push({ name, result });
    console.log(`  \x1b[31m✗\x1b[0m ${name}`);
    console.log(`    ${JSON.stringify(result).slice(0, 200)}`);
  }
}

const servers = await startBridge();
await new Promise((r) => setTimeout(r, 300));

const notesDir = mkdtempSync(join(tmpdir(), "tb-mcp-notes-test-"));
const audioDir = mkdtempSync(join(tmpdir(), "tb-mcp-audio-test-"));
const audioFile = join(audioDir, "memo.wav");
writeFileSync(audioFile, "fake audio bytes");

const client = new McpClient(MCP_SERVER, {
  TB_BRIDGE_HOST: "127.0.0.1",
  TB_BRIDGE_PORT: String(PORT),
  TB_NOTES_DIR: notesDir,
  TB_FASTER_WHISPER_BIN: STUB_FASTER_WHISPER,
  STUB_TRANSCRIPT: "Hello from the transcription stub\n",
});

console.log("\n\x1b[1m=== thunderbird-cli MCP Server Tests ===\x1b[0m\n");

await client.initialize();

console.log("\x1b[1mProtocol\x1b[0m");
const toolList = await client.listTools();
test("tools/list returns 42 tools", toolList, (r) => Array.isArray(r) && r.length === 42);
test("each tool has name+description+inputSchema", toolList, (r) =>
  r.every((t) => t.name && t.description && t.inputSchema)
);

console.log("\n\x1b[1mTools\x1b[0m");

test("calendar_list", await client.callTool("calendar_list", {}), (r) => Array.isArray(r) && r[0]?.id === "cal1");
test("email_stats", await client.callTool("email_stats", {}), (r) => r.totalAccounts === 1);
test(
  "email_stats with accountId",
  await client.callTool("email_stats", { accountId: "acct1" }),
  (r) => r.totalAccounts !== undefined
);
test(
  "email_stats includeFolders",
  await client.callTool("email_stats", { includeFolders: true }),
  (r) => r.totalAccounts !== undefined
);

test(
  "email_search basic",
  await client.callTool("email_search", { query: "test" }),
  (r) => r.messages?.length >= 0
);
test(
  "email_search with filters",
  await client.callTool("email_search", {
    query: "test",
    unread: true,
    since: "7d",
    limit: 5,
  }),
  (r) => r.messages !== undefined
);
test(
  "email_search with filters and no query",
  await client.callTool("email_search", { subject: "invoice", unread: true, limit: 5 }),
  (r) => r.messages !== undefined && !("query" in r._body) && r._body.subject === "invoice"
);
test(
  "email_search without query or filters returns INVALID_ARGS",
  await client.callTool("email_search", {}),
  (r) => r.code === "INVALID_ARGS"
);
test(
  "email_search with whitespace-only query and no filters returns INVALID_ARGS",
  await client.callTool("email_search", { query: "   ", includeJunk: true }),
  (r) => r.code === "INVALID_ARGS"
);

test(
  "email_list",
  await client.callTool("email_list", { folderId: "f1" }),
  (r) => r.messages !== undefined
);
test(
  "email_list with sort",
  await client.callTool("email_list", { folderId: "f1", sort: "date", sortOrder: "desc" }),
  (r) => r.messages !== undefined
);

test(
  "email_read default",
  await client.callTool("email_read", { messageId: 1 }),
  (r) => r.id === 1 && r.parts?.text && !("html" in r.parts)
);
test(
  "email_read headers",
  await client.callTool("email_read", { messageId: 1, mode: "headers" }),
  (r) => r.id === 1
);
test(
  "email_read full",
  await client.callTool("email_read", { messageId: 1, mode: "full" }),
  (r) => r.parts?.html !== undefined
);
test(
  "email_read raw",
  await client.callTool("email_read", { messageId: 1, mode: "raw" }),
  (r) => r.raw
);
test(
  "email_read with maxBody",
  await client.callTool("email_read", { messageId: 1, maxBody: 5 }),
  (r) => r.parts?.textTruncated === true
);
test(
  "email_read full with maxBody truncates HTML too",
  await client.callTool("email_read", { messageId: 1, mode: "full", maxBody: 3 }),
  (r) => r.parts?.htmlTruncated === true && r.parts.html.startsWith("<p>\n")
);
test(
  "email_read raw with maxBody",
  await client.callTool("email_read", { messageId: 1, mode: "raw", maxBody: 4 }),
  (r) => r.rawTruncated === true && r.raw.startsWith("From\n")
);

test(
  "email_thread",
  await client.callTool("email_thread", { messageId: 1 }),
  (r) => r.thread !== undefined
);

test(
  "email_compose draft (default)",
  await client.callTool("email_compose", { to: "a@b.com", body: "Hi" }),
  (r) => r.success && r.action === "draft_saved"
);
test(
  "email_compose send",
  await client.callTool("email_compose", { to: "a@b.com", body: "Hi", mode: "send" }),
  (r) => r.action === "sent"
);
test(
  "email_compose open",
  await client.callTool("email_compose", { to: "a@b.com", body: "Hi", mode: "open" }),
  (r) => r.action === "draft_opened"
);

test(
  "email_reply",
  await client.callTool("email_reply", { messageId: 1, body: "Thanks" }),
  (r) => r.success
);
test(
  "email_reply --send",
  await client.callTool("email_reply", { messageId: 1, body: "Thanks", mode: "send" }),
  (r) => r.action === "sent"
);
test(
  "email_reply explicit identity",
  await client.callTool("email_reply", { messageId: 1, body: "Thanks", from: "id1" }),
  (r) => r.identityId === "id1"
);
test(
  "email_reply from email address resolves to identity ID",
  await client.callTool("email_reply", { messageId: 1, body: "Thanks", from: "work@example.org" }),
  (r) => r.identityId === "id2"
);
test(
  "email_reply from unknown address returns error without replying",
  await client.callTool("email_reply", { messageId: 1, body: "Thanks", from: "nobody@example.com" }),
  (r) => /No Thunderbird identity has the address nobody@example.com/.test(r.error) && /me@example.com/.test(r.error)
);

test(
  "email_forward",
  await client.callTool("email_forward", { messageId: 1, to: "c@d.com", body: "FYI" }),
  (r) => r.success
);

test(
  "email_edit draft",
  await client.callTool("email_edit", { messageId: 10, body: "Revised" }),
  (r) => r.success && r.action === "draft_saved" && r.messageId === 1010 && r.previousMessageId === 10
);
test(
  "email_edit send",
  await client.callTool("email_edit", { messageId: 10, subject: "Go", mode: "send" }),
  (r) => r.action === "sent" && r.previousMessageId === 10
);
test(
  "HTTP-200 { error } payload is flagged isError",
  (await client.send("tools/call", { name: "email_edit", arguments: { messageId: 0, body: "x" } })).result,
  (r) => r.isError === true && JSON.parse(r.content[0].text).error === "messageId is required"
);
test(
  "a successful result is not flagged isError",
  (await client.send("tools/call", { name: "email_stats", arguments: {} })).result,
  (r) => r.isError === undefined
);

test(
  "email_mark read",
  await client.callTool("email_mark", { messageIds: [1], read: true }),
  (r) => r.success
);
test(
  "email_mark batch flagged",
  await client.callTool("email_mark", { messageIds: [1, 2, 3], flagged: true }),
  (r) => r.updated === 3
);

test(
  "email_archive operation=archive",
  await client.callTool("email_archive", { messageIds: [1], operation: "archive" }),
  (r) => r.success
);
test(
  "email_archive operation=move",
  await client.callTool("email_archive", {
    messageIds: [1],
    operation: "move",
    destinationFolderId: "f2",
  }),
  (r) => r.success
);
test(
  "email_archive operation=delete",
  await client.callTool("email_archive", { messageIds: [1], operation: "delete" }),
  (r) => r.success
);
test(
  "email_archive permanent delete without confirm",
  await client.callTool("email_archive", {
    messageIds: [1],
    operation: "delete",
    permanent: true,
  }),
  (r) => r.error?.includes("confirm")
);

test(
  "email_attachments list",
  await client.callTool("email_attachments", { messageId: 1, operation: "list" }),
  (r) => Array.isArray(r) && r.length > 0
);
test(
  "email_attachments download",
  await client.callTool("email_attachments", {
    messageId: 1,
    operation: "download",
    partName: "1.2",
  }),
  (r) => r.data
);

test(
  "email_folders list",
  await client.callTool("email_folders", { operation: "list", accountId: "acct1" }),
  (r) => Array.isArray(r)
);
test(
  "email_folders all",
  await client.callTool("email_folders", { operation: "all" }),
  (r) => Array.isArray(r)
);
test(
  "email_folders info",
  await client.callTool("email_folders", { operation: "info", folderId: "f1" }),
  (r) => r.name
);
test(
  "email_folders sync",
  await client.callTool("email_folders", { operation: "sync" }),
  (r) => r.success
);

test(
  "contact_search",
  await client.callTool("contact_search", { query: "john" }),
  (r) => Array.isArray(r) && r[0].bookId === "ab1"
);
test(
  "contact_create",
  await client.callTool("contact_create", { book: "ab1", displayName: "Jane" }),
  (r) => r.id === "c2" && r.properties.DisplayName === "Jane"
);
test(
  "contact_create requires book",
  await client.callTool("contact_create", { displayName: "Jane" }),
  (r) => r.error === "book required"
);
test(
  "contact_update",
  await client.callTool("contact_update", { contactId: "c1", lastName: "Doe" }),
  (r) => r.id === "c1" && r.properties.LastName === "Doe"
);
test(
  "contact_update requires contactId",
  await client.callTool("contact_update", { lastName: "Doe" }),
  (r) => r.error === "contactId required"
);

console.log("\n\x1b[1mCalendar\x1b[0m");
test(
  "calendar_events",
  await client.callTool("calendar_events", { start: "2026-01-15T00:00:00Z", end: "2026-01-16T00:00:00Z" }),
  (r) => Array.isArray(r) && r[0]?.id === "ev1"
);
test(
  "calendar_events requires start and end",
  await client.callTool("calendar_events", { start: "2026-01-15T00:00:00Z" }),
  (r) => r.error === "start and end required"
);
test(
  "calendar_event_create",
  await client.callTool("calendar_event_create", { calendarId: "cal1", title: "Sync", start: "2026-01-15T10:00:00Z", end: "2026-01-15T11:00:00Z" }),
  (r) => r.id === "ev2" && r.title === "Sync"
);
test(
  "calendar_event_create requires title/start/end",
  await client.callTool("calendar_event_create", { calendarId: "cal1" }),
  (r) => r.error === "title, start, and end required"
);
test(
  "calendar_event_update",
  await client.callTool("calendar_event_update", { calendarId: "cal1", eventId: "ev1", title: "Renamed" }),
  (r) => r.id === "ev1" && r.title === "Renamed"
);
test(
  "calendar_event_update requires at least one property",
  await client.callTool("calendar_event_update", { calendarId: "cal1", eventId: "ev1" }),
  (r) => r.error === "at least one event property required"
);
test(
  "calendar_event_delete",
  await client.callTool("calendar_event_delete", { calendarId: "cal1", eventId: "ev1" }),
  (r) => r.id === "ev1" && r.calendarId === "cal1"
);
test(
  "calendar_clashes",
  await client.callTool("calendar_clashes", { start: "2026-01-15T00:00:00Z", end: "2026-01-16T00:00:00Z" }),
  (r) => Array.isArray(r.clashes) && r.clashes[0]?.events?.length === 2
);

console.log("\n\x1b[1mDeterministic skills\x1b[0m");
// The MCP server subprocess picks up TZ=UTC from its env at spawn, but mutating
// process.env.TZ mid-process here isn't reliably honored by this process's own Date
// getters — so derive today's date from toISOString(), which is always UTC regardless.
const todayStr = new Date().toISOString().slice(0, 10);
test(
  "skill_today returns pre-formatted markdown",
  await client.callTool("skill_today", {}),
  (r) => typeof r === "string" && r.startsWith(`# Today — ${todayStr}\n`) && r.includes("Standup") && r.includes("5 unread") && r.includes("1 flagged")
);
test(
  // The mock's fixed event (2026-01-15) falls outside any 7-day window from "today", so this
  // exercises the "no events this week" path rather than the event-rendering path (already
  // covered exhaustively by test/skills.test.mjs's fixed-date snapshots).
  "skill_week returns pre-formatted markdown",
  await client.callTool("skill_week", {}),
  (r) => typeof r === "string" && r.startsWith(`# Week of ${todayStr}\n`) && r.includes("7 of 7 days free")
);
test(
  "skill_clashes returns pre-formatted markdown",
  await client.callTool("skill_clashes", {}),
  (r) => typeof r === "string" && r.startsWith("# Clashes — ") && r.includes("Standup") && r.includes("Overlap")
);
test(
  "skill_from returns pre-formatted markdown",
  await client.callTool("skill_from", { address: "a@b.com" }),
  (r) => typeof r === "string" && r.startsWith("# Mail from a@b.com (1 message, 1 thread)\n") && r.includes("Test")
);
test(
  "skill_from requires address",
  await client.callTool("skill_from", {}),
  (r) => r.error === "address required"
);

console.log("\n\x1b[1mNotes\x1b[0m");
test(
  "note_list starts empty",
  await client.callTool("note_list", {}),
  (r) => Array.isArray(r) && r.length === 0
);
test(
  "note_save creates a note",
  await client.callTool("note_save", { name: "meeting-notes", body: "Hello **world**", title: "Meeting Notes" }),
  (r) => r.name === "meeting-notes" && r.title === "Meeting Notes"
);
test(
  "note_read returns saved body",
  await client.callTool("note_read", { name: "meeting-notes" }),
  (r) => r.body === "Hello **world**" && r.title === "Meeting Notes"
);
test(
  "note_read on missing note errors NOT_FOUND",
  await client.callTool("note_read", { name: "does-not-exist" }),
  (r) => r.code === "NOT_FOUND"
);
test(
  "note_list now has one entry",
  await client.callTool("note_list", {}),
  (r) => Array.isArray(r) && r.length === 1
);
test(
  "note_append adds to an existing note",
  await client.callTool("note_append", { name: "meeting-notes", body: "More text" }),
  (r) => r.created === false
);
test(
  "note_append-created note is readable",
  await client.callTool("note_read", { name: "meeting-notes" }),
  (r) => r.body === "Hello **world**\n\nMore text"
);
test(
  "note_transcribe transcribes audio via a stubbed local engine and saves it as a note",
  await client.callTool("note_transcribe", { audioFile }),
  (r) => r.engine === "faster-whisper" && r.transcript === "Hello from the transcription stub" && r.name === "memo"
);
test(
  "note_transcribe records source and engine in the saved note's front matter",
  await client.callTool("note_read", { name: "memo" }),
  (r) => r.source === "voice-memo:memo.wav" && r.engine === "faster-whisper" && r.body === "Hello from the transcription stub"
);
test(
  "note_transcribe errors on a missing audio file",
  await client.callTool("note_transcribe", { audioFile: join(audioDir, "missing.wav") }),
  (r) => r.code === "NOT_FOUND"
);
test(
  "note_to_draft renders Markdown to a sanitized HTML draft",
  await client.callTool("note_to_draft", { name: "meeting-notes", to: "a@b.com" }),
  (r) => r.success === true && r.action === "draft_saved"
);
test(
  "note_to_draft mode=open opens the compose window",
  await client.callTool("note_to_draft", { name: "meeting-notes", to: "a@b.com", mode: "open" }),
  (r) => r.success === true && r.action === "draft_opened"
);

console.log("\n\x1b[1mFast actions\x1b[0m");
test(
  "address_book_list",
  await client.callTool("address_book_list", {}),
  (r) => Array.isArray(r) && r[0]?.id === "ab1"
);
test(
  "email_to_note saves a note from a message",
  await client.callTool("email_to_note", { messageId: "1" }),
  (r) => r.name === "test" && r.title === "Test"
);
test(
  "email_to_task creates a task from action-item extraction",
  await client.callTool("email_to_task", { messageId: "1", calendarId: "cal1" }),
  (r) => r.calendarId === "cal1" && r.title === "Please review the attached doc" && r.source === "1"
);
test(
  "email_to_event creates a calendar event from the parsed draft",
  await client.callTool("email_to_event", { messageId: "1", calendarId: "cal1" }),
  (r) => r.id === "ev2" && r.calendarId === "cal1" && r.title === "Test" && r.needsReview === false
);
test(
  "email_to_contact adds the sender as a new contact when not already present",
  await client.callTool("email_to_contact", { messageId: "1", book: "ab1" }),
  (r) => r.deduped === false && r.properties?.PrimaryEmail === "a@b.com"
);
test(
  "email_to_contact requires messageId and book",
  await client.callTool("email_to_contact", { messageId: "1" }),
  (r) => typeof r.error === "string"
);
test(
  "notes_listen_once saves the pushed note",
  await client.callTool("notes_listen_once", { timeoutMs: 5000 }),
  (r) => r.name === "lunch-friday" && r.title === "Lunch Friday"
);

const resourceList = await client.listResources();
test(
  "resources/list includes the notes workspace",
  resourceList,
  (r) => Array.isArray(r) && r.some((res) => res.uri === `note://${encodeURIComponent("meeting-notes")}`)
);
const resourceRead = await client.readResource(`note://${encodeURIComponent("meeting-notes")}`);
test(
  "resources/read returns the note's Markdown body",
  resourceRead,
  (r) => Array.isArray(r) && r[0]?.mimeType === "text/markdown" && r[0]?.text === "Hello **world**\n\nMore text"
);

console.log("\n\x1b[1mError handling\x1b[0m");
const unknownTool = await client.callTool("nonexistent_tool", {});
test("unknown tool returns error", unknownTool, (r) => r.error?.includes("Unknown tool"));

console.log("\n\x1b[1mConcurrency\x1b[0m");
const concurrencyEnv = {
  TB_BRIDGE_HOST: "127.0.0.1",
  TB_BRIDGE_PORT: String(PORT),
};
const clientA = new McpClient(MCP_SERVER, concurrencyEnv);
const clientB = new McpClient(MCP_SERVER, concurrencyEnv);
await clientA.initialize();
await clientB.initialize();
const toolsA = await clientA.listTools();
const toolsB = await clientB.listTools();
test(
  "concurrent MCP server instances initialize and list tools",
  { toolsACount: toolsA.length, toolsBCount: toolsB.length },
  (r) => r.toolsACount === 42 && r.toolsBCount === 42
);
clientA.close();
clientB.close();

// Summary
console.log(`\n\x1b[1m${"─".repeat(40)}\x1b[0m`);
console.log(
  `\x1b[1m${passed} passed, ${failed} failed, ${passed + failed} total\x1b[0m\n`
);
if (failures.length > 0) {
  console.log("\x1b[31mFailures:\x1b[0m");
  for (const f of failures) {
    console.log(`  ${f.name}: ${JSON.stringify(f.result).slice(0, 200)}`);
  }
}

client.close();
servers.mock.close();
servers.wss.close();
servers.httpServer.close();
rmSync(notesDir, { recursive: true, force: true });
rmSync(audioDir, { recursive: true, force: true });
process.exit(failed > 0 ? 1 : 0);
