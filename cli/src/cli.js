#!/usr/bin/env node

/**
 * tb — Thunderbird AI CLI
 *
 * AI-agent-friendly CLI for managing email via Thunderbird.
 * All output is JSON by default.
 */

import { createRequire } from "module";
import { Command } from "commander";
import { api, output, outputError, getConfig, parseRelativeDate, pathId, safeFileName, withoutHtmlPart } from "./client.js";
import { basename, extname } from "path";
import {
  listNotes,
  readNote,
  saveNote,
  appendNote,
  deleteNote,
  searchNotes,
  renderNoteHtml,
} from "./notes.js";
import { transcribeAudio } from "./stt.js";
import {
  startOfDay,
  addDays,
  renderToday,
  renderWeek,
  renderClashes,
  groupMessagesIntoThreads,
  renderFrom,
} from "../../lib/skills.js";

const MIME_TO_EXT = {
  "application/pdf": ".pdf",
  "application/zip": ".zip",
  "application/gzip": ".gz",
  "application/x-tar": ".tar",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": ".pptx",
  "application/msword": ".doc",
  "application/vnd.ms-excel": ".xls",
  "application/vnd.ms-powerpoint": ".ppt",
  "application/rtf": ".rtf",
  "application/json": ".json",
  "application/xml": ".xml",
  "text/plain": ".txt",
  "text/html": ".html",
  "text/csv": ".csv",
  "text/xml": ".xml",
  "text/calendar": ".ics",
  "text/markdown": ".md",
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/gif": ".gif",
  "image/webp": ".webp",
  "image/bmp": ".bmp",
  "image/svg+xml": ".svg",
  "image/tiff": ".tiff",
  "audio/mpeg": ".mp3",
  "audio/wav": ".wav",
  "audio/ogg": ".ogg",
  "video/mp4": ".mp4",
  "video/webm": ".webm",
  "video/quicktime": ".mov",
};

function mimeToExt(contentType) {
  if (!contentType) return "";
  const ct = contentType.toLowerCase().split(";")[0].trim();
  return MIME_TO_EXT[ct] || "";
}

const { version } = createRequire(import.meta.url)("../package.json");

const program = new Command();

program
  .name("tb")
  .description("AI-agent email management via Thunderbird")
  .version(version)
  .option("-f, --format <type>", "output format: json, compact, table (default: json; with --output-version 2, table when TTY / json when piped)")
  .option("--fields <preset>", "comma-separated fields, or (with --output-version 2) 'short'/'full' preset")
  .option("--compact", "strip null values and minimize output (default behavior, no-op, under --output-version 2)")
  .option("--max-body <chars>", "truncate message bodies to N characters")
  .option("--timeout <ms>", "request timeout in milliseconds", "30000")
  .option("--output-version <n>", "output format version: 1 (default, {ok,data} envelope) or 2 (opt-in — see docs/CLAUDE.md). Also settable via TB_OUTPUT_VERSION env var.")
  .option("--verbose", "(--output-version 2 only) include null values and empty arrays in output")
  .option("--envelope", "(--output-version 2 only) wrap output in {ok, data} envelope")
  .option("--pretty", "(--output-version 2 only) pretty-print JSON output with indentation")
  .option("--utc", "(--output-version 2 only) display dates in UTC instead of local time");

// ─── Helpers ──────────────────────────────────────────────────────────

// Fields presets, only resolved when --output-version 2 is active.
const FIELD_PRESETS = {
  short: ["id", "author", "subject", "date", "read", "flagged", "tags"],
  full: null, // null means all fields
};

// Output format v2 ("Default output (v2)" in docs/CLAUDE.md) is opt-in only —
// via --output-version 2 or TB_OUTPUT_VERSION=2 — per CLI-UX decision on
// ODIAA-2324: the fork's original chain hard-flipped the default, which would
// break every script/agent parsing today's {ok,data} envelope.
function resolveOutputVersion(globalOpts) {
  return globalOpts.outputVersion || process.env.TB_OUTPUT_VERSION || "1";
}

function isV2(globalOpts) {
  return resolveOutputVersion(globalOpts) === "2";
}

function getFormat(globalOpts) {
  if (globalOpts.format) return globalOpts.format;
  if (isV2(globalOpts)) return process.stdout.isTTY ? "table" : "json";
  return "json";
}

function getOutputOpts(globalOpts, defaultFieldsPreset) {
  const opts = {};
  const v2 = isV2(globalOpts);
  opts.outputVersion = v2 ? 2 : 1;

  if (globalOpts.fields) {
    const f = globalOpts.fields.trim();
    if (v2 && f in FIELD_PRESETS) {
      opts.fields = FIELD_PRESETS[f];
    } else {
      opts.fields = f.split(",").map(s => s.trim());
    }
  } else if (v2 && defaultFieldsPreset) {
    opts.fields = FIELD_PRESETS[defaultFieldsPreset];
  }

  if (v2) {
    if (globalOpts.verbose) opts.verbose = true;
    if (globalOpts.envelope) opts.envelope = true;
    if (globalOpts.pretty) opts.pretty = true;
    if (globalOpts.utc) opts.utc = true;
  } else if (globalOpts.compact) {
    opts.compact = true;
  }

  if (globalOpts.maxBody) opts.maxBody = parseInt(globalOpts.maxBody);
  return opts;
}

function getTimeout(globalOpts) {
  if (globalOpts.timeout === undefined) return 30000;
  const ms = Number(globalOpts.timeout);
  if (!Number.isInteger(ms) || ms <= 0) {
    throw Object.assign(new Error(`--timeout must be a positive number of milliseconds, got "${globalOpts.timeout}"`), {
      code: "INVALID_ARGS",
    });
  }
  return ms;
}

function run(fn) {
  return async (...args) => {
    try {
      await fn(...args);
    } catch (err) {
      const g = program.opts();
      outputError(err, getFormat(g), { outputVersion: isV2(g) ? 2 : 1 });
    }
  };
}

// Count options (--limit, --offset, --hours, --days, --older-than, --size-*) take a whole
// number >= 0. parseInt("3O") is NaN, which JSON.stringify sends as null, and the add-on treats
// null as "not given": `tb bulk delete F --older-than 3O --confirm` would drop the age filter.
function parseCount(value, flag) {
  const text = String(value).trim();
  if (!/^\d+$/.test(text)) {
    throw Object.assign(new Error(`${flag} must be a whole number >= 0, got "${value}"`), { code: "INVALID_ARGS" });
  }
  return Number(text);
}

function parseIds(str) {
  return str.split(",").map(id => parseInt(id.trim()));
}

// /calendar/events/list and /calendar/clashes return { error } (not a thrown error) when the
// calendar Experiment API hasn't loaded — see docs/decisions/calendar-backend.md.
function calendarErrorOf(result) {
  return !Array.isArray(result) && result?.error ? result.error : null;
}

// Deterministic skill commands (ODIAA-2332) print compact Markdown by default — that's the
// point of a zero-parsing "skill" — but still honor an explicit --format for scripting, going
// through the normal v1/v2 JSON envelope machinery in that case.
function outputSkill(globalOpts, structuredData, markdown) {
  if (globalOpts.format) {
    output(structuredData, getFormat(globalOpts), getOutputOpts(globalOpts));
  } else {
    process.stdout.write(markdown);
  }
}

// ─── Health ───────────────────────────────────────────────────────────

program
  .command("health")
  .description("Check if Thunderbird bridge is running")
  .action(run(async () => {
    const g = program.opts();
    const data = await api("GET", "/health", null, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

// ─── Access Policy ──────────────────────────────────────────────────────

program
  .command("access")
  .description("Show the access policy enforced by the installed Thunderbird add-on")
  .action(run(async () => {
    const g = program.opts();
    const data = await api("GET", "/access", null, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

// ─── Calendar (ODIAA-2327 listing spike + ODIAA-2328 events/clashes) ───

function eventPropertiesFromOpts(opts) {
  const properties = {};
  if (opts.title) properties.title = opts.title;
  if (opts.start) properties.start = opts.start;
  if (opts.end) properties.end = opts.end;
  if (opts.allDay) properties.allDay = true;
  if (opts.location) properties.location = opts.location;
  if (opts.description) properties.description = opts.description;
  return properties;
}

const calendar = program.command("calendar").description("Calendars and calendar events");

calendar
  .command("list")
  .description("List calendars registered in Thunderbird")
  .action(run(async () => {
    const g = program.opts();
    const data = await api("GET", "/calendars", null, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

calendar
  .command("events")
  .description("List events in a date range")
  .requiredOption("--start <date>", "range start (ISO date/time)")
  .requiredOption("--end <date>", "range end (ISO date/time)")
  .option("--calendar <calendarId>", "limit to one calendar")
  .action(run(async (opts) => {
    const g = program.opts();
    const body = { start: opts.start, end: opts.end };
    if (opts.calendar) body.calendarId = opts.calendar;
    const data = await api("POST", "/calendar/events/list", body, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

calendar
  .command("create")
  .description("Create a calendar event (needs calendarWrite)")
  .requiredOption("--calendar <calendarId>", "target calendar")
  .requiredOption("--title <title>", "event title")
  .requiredOption("--start <date>", "start (ISO date/time, or YYYY-MM-DD with --all-day)")
  .requiredOption("--end <date>", "end (ISO date/time, or YYYY-MM-DD with --all-day)")
  .option("--all-day", "all-day event")
  .option("--location <location>", "location")
  .option("--description <description>", "description")
  .action(run(async (opts) => {
    const g = program.opts();
    const fmt = getFormat(g);
    const outOpts = getOutputOpts(g);
    const properties = eventPropertiesFromOpts(opts);
    const data = await api("POST", "/calendar/events/create", { calendarId: opts.calendar, ...properties }, getTimeout(g));
    output(data, fmt, outOpts);
  }));

calendar
  .command("update <eventId>")
  .description("Update a calendar event (needs calendarWrite)")
  .requiredOption("--calendar <calendarId>", "calendar the event belongs to")
  .option("--title <title>", "event title")
  .option("--start <date>", "start (ISO date/time, or YYYY-MM-DD with --all-day)")
  .option("--end <date>", "end (ISO date/time, or YYYY-MM-DD with --all-day)")
  .option("--all-day", "all-day event")
  .option("--location <location>", "location")
  .option("--description <description>", "description")
  .action(run(async (eventId, opts) => {
    const g = program.opts();
    const fmt = getFormat(g);
    const outOpts = getOutputOpts(g);
    const properties = eventPropertiesFromOpts(opts);
    if (Object.keys(properties).length === 0) {
      outputError({ message: "Provide at least one event property to update", code: "INVALID_ARGS" }, fmt, outOpts);
      return;
    }
    const data = await api("POST", "/calendar/events/update", { calendarId: opts.calendar, id: eventId, ...properties }, getTimeout(g));
    output(data, fmt, outOpts);
  }));

calendar
  .command("delete <eventId>")
  .description("Delete a calendar event (needs calendarWrite)")
  .requiredOption("--calendar <calendarId>", "calendar the event belongs to")
  .action(run(async (eventId, opts) => {
    const g = program.opts();
    const data = await api("POST", "/calendar/events/delete", { calendarId: opts.calendar, id: eventId }, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

calendar
  .command("clashes")
  .description("Detect overlapping events across calendars")
  .requiredOption("--start <date>", "range start (ISO date/time)")
  .requiredOption("--end <date>", "range end (ISO date/time)")
  .action(run(async (opts) => {
    const g = program.opts();
    const data = await api("POST", "/calendar/clashes", { start: opts.start, end: opts.end }, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

// ─── Deterministic skills (ODIAA-2332) ─────────────────────────────────
// Zero-LLM-reasoning shortcuts: compose existing read-only endpoints, print compact Markdown.

program
  .command("today")
  .description("Today's calendar events plus unread/flagged mail counts (compact Markdown)")
  .action(run(async () => {
    const g = program.opts();
    const date = startOfDay(new Date());
    const end = addDays(date, 1);
    const [eventsResult, stats, flaggedResult] = await Promise.all([
      api("POST", "/calendar/events/list", { start: date.toISOString(), end: end.toISOString() }, getTimeout(g)),
      api("GET", "/stats", null, getTimeout(g)),
      api("POST", "/messages/search", { flagged: true, limit: 200 }, getTimeout(g)),
    ]);
    const calendarError = calendarErrorOf(eventsResult);
    const flagged = flaggedResult?.messages
      ? { count: flaggedResult.messages.length, hasMore: !!flaggedResult.hasMore }
      : null;
    const markdown = renderToday({
      date, calendarError, flagged,
      events: calendarError ? [] : eventsResult,
      unreadTotal: stats?.totalUnread,
    });
    outputSkill(g, { date: date.toISOString(), events: eventsResult, unreadTotal: stats?.totalUnread, flagged }, markdown);
  }));

program
  .command("week")
  .description("Calendar events for the next 7 days, grouped by day (compact Markdown)")
  .action(run(async () => {
    const g = program.opts();
    const start = startOfDay(new Date());
    const end = addDays(start, 7);
    const eventsResult = await api("POST", "/calendar/events/list", { start: start.toISOString(), end: end.toISOString() }, getTimeout(g));
    const calendarError = calendarErrorOf(eventsResult);
    const markdown = renderWeek({ start, numDays: 7, calendarError, events: calendarError ? [] : eventsResult });
    outputSkill(g, { start: start.toISOString(), end: end.toISOString(), events: eventsResult }, markdown);
  }));

program
  .command("clashes")
  .description("Overlapping events across all calendars in the next N days (compact Markdown)")
  .option("--days <n>", "look ahead this many days", "7")
  .action(run(async (opts) => {
    const g = program.opts();
    const days = parseCount(opts.days, "--days");
    const start = startOfDay(new Date());
    const end = addDays(start, days);
    const result = await api("POST", "/calendar/clashes", { start: start.toISOString(), end: end.toISOString() }, getTimeout(g));
    const calendarError = calendarErrorOf(result);
    const markdown = renderClashes({ start, end, calendarError, clashes: result?.clashes });
    outputSkill(g, result, markdown);
  }));

program
  .command("from <address>")
  .description("Recent mail from a sender address or domain, grouped into threads (compact Markdown)")
  .option("-l, --limit <n>", "max messages to consider", "50")
  .action(run(async (address, opts) => {
    const g = program.opts();
    const limit = parseCount(opts.limit, "--limit");
    const result = await api("POST", "/messages/search", { fromAddress: address, limit }, getTimeout(g));
    const threads = groupMessagesIntoThreads(result?.messages);
    const markdown = renderFrom({ address, threads, hasMore: !!result?.hasMore });
    outputSkill(g, result, markdown);
  }));

// ─── Bridge Status ────────────────────────────────────────────────────

program
  .command("bridge-status")
  .description("Get bridge status (works without extension)")
  .action(run(async () => {
    const g = program.opts();
    const data = await api("GET", "/bridge/status", null, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

// ─── Accounts ─────────────────────────────────────────────────────────

program
  .command("accounts")
  .description("List all email accounts")
  .action(run(async () => {
    const g = program.opts();
    const data = await api("GET", "/accounts", null, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

program
  .command("account <accountId>")
  .description("Get account details")
  .action(run(async (accountId) => {
    const g = program.opts();
    const data = await api("GET", `/accounts/${pathId(accountId, "accountId")}`, null, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

// ─── Identities ───────────────────────────────────────────────────────

program
  .command("identities")
  .description("List all identities")
  .action(run(async () => {
    const g = program.opts();
    const data = await api("GET", "/identities", null, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

// ─── Folders ──────────────────────────────────────────────────────────

program
  .command("folders [accountId]")
  .description("List folders for an account")
  .option("--all", "list folders across all accounts")
  .action(run(async (accountId, opts) => {
    const g = program.opts();
    const fmt = getFormat(g);
    const outOpts = getOutputOpts(g);
    const timeout = getTimeout(g);

    if (opts.all) {
      const accounts = await api("GET", "/accounts", null, timeout);
      const allFolders = [];
      for (const acct of accounts) {
        const folders = await api("GET", `/accounts/${pathId(acct.id, "accountId")}/folders`, null, timeout);
        for (const f of folders) allFolders.push({ ...f, accountId: acct.id });
      }
      output(allFolders, fmt, outOpts);
    } else {
      if (!accountId) {
        outputError({ message: "Provide accountId or use --all", code: "INVALID_ARGS" }, fmt, outOpts);
        return;
      }
      const data = await api("GET", `/accounts/${pathId(accountId, "accountId")}/folders`, null, timeout);
      output(data, fmt, outOpts);
    }
  }));

// ─── Folder Info ──────────────────────────────────────────────────────

program
  .command("folder-info <folderId>")
  .description("Get folder details")
  .action(run(async (folderId) => {
    const g = program.opts();
    const data = await api("POST", "/folders/info", { folderId }, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

// ─── Folder Create ────────────────────────────────────────────────────

program
  .command("folder-create <parentFolderId> <name>")
  .description("Create a subfolder")
  .action(run(async (parentFolderId, name) => {
    const g = program.opts();
    const data = await api("POST", "/folders/create", { parentFolderId, name }, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

// ─── Folder Rename ────────────────────────────────────────────────────

program
  .command("folder-rename <folderId> <newName>")
  .description("Rename a folder")
  .action(run(async (folderId, newName) => {
    const g = program.opts();
    const data = await api("POST", "/folders/rename", { folderId, newName }, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

// ─── Folder Delete ────────────────────────────────────────────────────

program
  .command("folder-delete <folderId>")
  .description("Delete a folder; needs add-on access policy folderDelete=true")
  .option("--confirm", "required to confirm deletion")
  .action(run(async (folderId, opts) => {
    const g = program.opts();
    const fmt = getFormat(g);
    if (!opts.confirm) {
      outputError({ message: "Use --confirm to delete", code: "INVALID_ARGS" }, fmt, { outputVersion: isV2(g) ? 2 : 1 });
      return;
    }
    const data = await api("POST", "/folders/delete", { folderId }, getTimeout(g));
    output(data, fmt, getOutputOpts(g));
  }));

// ─── Stats ────────────────────────────────────────────────────────────

program
  .command("stats [accountId]")
  .description("Overview of all accounts (unread counts, totals)")
  .option("--folders", "include per-folder breakdown")
  .action(run(async (accountId, opts) => {
    const g = program.opts();
    const timeout = getTimeout(g);

    if (accountId || opts.folders) {
      const body = {};
      if (accountId) body.accountId = accountId;
      if (opts.folders) body.folders = true;
      const data = await api("POST", "/stats", body, timeout);
      output(data, getFormat(g), getOutputOpts(g));
    } else {
      const data = await api("GET", "/stats", null, timeout);
      output(data, getFormat(g), getOutputOpts(g));
    }
  }));

// ─── Search ───────────────────────────────────────────────────────────

program
  .command("search [query]")
  .description("Search messages across all accounts")
  .option("-a, --account <id>", "limit to specific account")
  .option("--folder <id>", "limit to specific folder")
  .option("--from <address>", "filter by sender")
  .option("--to <address>", "filter by recipient")
  .option("--subject <text>", "filter by subject")
  .option("--unread", "unread only")
  .option("--flagged", "flagged only")
  .option("--tag <tag>", "filter by tag")
  .option("--since <date>", "from date (ISO or relative: 7d, 2w, 3m, today, yesterday)")
  .option("--until <date>", "to date (ISO or relative)")
  .option("--has-attachment", "only messages with attachments")
  .option("--size-min <bytes>", "minimum message size")
  .option("--size-max <bytes>", "maximum message size")
  .option("--include-junk", "include junk/spam messages")
  .option("-l, --limit <n>", "max results", "25")
  .action(run(async (query, opts) => {
    const g = program.opts();
    const body = {
      query,
      limit: parseCount(opts.limit, "--limit"),
    };
    if (opts.account) body.accountId = opts.account;
    if (opts.folder) body.folderId = opts.folder;
    if (opts.from) body.fromAddress = opts.from;
    if (opts.to) body.toAddress = opts.to;
    if (opts.subject) body.subject = opts.subject;
    if (opts.unread) body.unreadOnly = true;
    if (opts.flagged) body.flagged = true;
    if (opts.tag) body.tag = opts.tag;
    if (opts.since) body.fromDate = parseRelativeDate(opts.since);
    if (opts.until) body.toDate = parseRelativeDate(opts.until);
    if (opts.hasAttachment) body.hasAttachment = true;
    if (opts.sizeMin !== undefined) body.sizeMin = parseCount(opts.sizeMin, "--size-min");
    if (opts.sizeMax !== undefined) body.sizeMax = parseCount(opts.sizeMax, "--size-max");
    if (opts.includeJunk) body.includeJunk = true;

    const data = await api("POST", "/messages/search", body, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g, "short"));
  }));

// ─── List Messages ────────────────────────────────────────────────────

program
  .command("list <folderId>")
  .description("List messages in a folder")
  .option("--unread", "unread only")
  .option("--flagged", "flagged only")
  .option("--offset <n>", "skip first N messages")
  .option("--sort <field>", "sort by: date|from|subject|size")
  .option("--sort-order <dir>", "sort direction: asc|desc")
  .option("-l, --limit <n>", "max results", "25")
  .action(run(async (folderId, opts) => {
    const g = program.opts();
    const body = {
      folderId,
      limit: parseCount(opts.limit, "--limit"),
    };
    if (opts.unread) body.unreadOnly = true;
    if (opts.flagged) body.flagged = true;
    if (opts.offset !== undefined) body.offset = parseCount(opts.offset, "--offset");
    if (opts.sort) body.sort = opts.sort;
    if (opts.sortOrder) body.sortOrder = opts.sortOrder;

    const data = await api("POST", "/messages/list", body, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g, "short"));
  }));

// ─── Read Message ─────────────────────────────────────────────────────

program
  .command("read <messageId>")
  .description("Read a full message")
  .option("--raw", "get raw RFC822")
  .option("--headers", "headers only")
  .option("--full", "include HTML body")
  .option("--body-only", "just text body, no JSON wrapper")
  .option("--check-download", "check download state")
  .action(run(async (messageId, opts) => {
    const g = program.opts();
    const timeout = getTimeout(g);
    const outOpts = getOutputOpts(g);

    if (opts.raw) {
      const data = await api("GET", `/messages/${pathId(messageId, "messageId")}/raw`, null, timeout);
      output(data, getFormat(g), outOpts);
    } else if (opts.headers) {
      const data = await api("GET", `/messages/${pathId(messageId, "messageId")}/headers`, null, timeout);
      output(data, getFormat(g), outOpts);
    } else if (opts.full) {
      const data = await api("GET", `/messages/${pathId(messageId, "messageId")}/full`, null, timeout);
      output(data, getFormat(g), outOpts);
    } else if (opts.checkDownload) {
      const data = await api("GET", `/messages/${pathId(messageId, "messageId")}/check-download`, null, timeout);
      output(data, getFormat(g), outOpts);
    } else if (opts.bodyOnly) {
      const data = await api("GET", `/messages/${pathId(messageId, "messageId")}`, null, timeout);
      output(data.parts?.text || data.body || "", getFormat(g), { ...outOpts, raw: true });
    } else {
      const data = await api("GET", `/messages/${pathId(messageId, "messageId")}`, null, timeout);
      output(withoutHtmlPart(data), getFormat(g), outOpts);
    }
  }));

// ─── Read Batch ───────────────────────────────────────────────────────

program
  .command("read-batch <messageIds>")
  .description("Read multiple messages at once (comma-separated IDs)")
  .action(run(async (messageIds) => {
    const g = program.opts();
    const ids = parseIds(messageIds);
    const data = await api("POST", "/messages/read-batch", { messageIds: ids }, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

// ─── Thread ───────────────────────────────────────────────────────────

program
  .command("thread <messageId>")
  .description("Get full conversation thread for a message")
  .option("--headers", "headers only for each message")
  .action(run(async (messageId) => {
    const g = program.opts();
    const data = await api("GET", `/messages/${pathId(messageId, "messageId")}/thread`, null, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

// ─── Recent ───────────────────────────────────────────────────────────

program
  .command("recent")
  .description("Recent messages across all accounts")
  .option("--hours <n>", "hours to look back", "24")
  .option("--unread", "unread only")
  .option("--account <id>", "limit to specific account")
  .option("-l, --limit <n>", "max results", "50")
  .action(run(async (opts) => {
    const g = program.opts();
    const body = {
      hours: parseCount(opts.hours, "--hours"),
      limit: parseCount(opts.limit, "--limit"),
    };
    if (opts.unread) body.unreadOnly = true;
    if (opts.account) body.accountId = opts.account;

    const data = await api("POST", "/recent", body, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g, "short"));
  }));

// ─── Move ─────────────────────────────────────────────────────────────

program
  .command("move <messageIds> <folderId>")
  .description("Move message(s) to folder (comma-separated IDs)")
  .action(run(async (messageIds, folderId) => {
    const g = program.opts();
    const ids = parseIds(messageIds);
    const data = await api("POST", "/messages/move", {
      messageIds: ids,
      destinationFolderId: folderId,
    }, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

// ─── Copy ─────────────────────────────────────────────────────────────

program
  .command("copy <messageIds> <folderId>")
  .description("Copy message(s) to folder (comma-separated IDs)")
  .action(run(async (messageIds, folderId) => {
    const g = program.opts();
    const ids = parseIds(messageIds);
    const data = await api("POST", "/messages/copy", {
      messageIds: ids,
      destinationFolderId: folderId,
    }, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

// ─── Delete ───────────────────────────────────────────────────────────

program
  .command("delete <messageIds>")
  .description("Delete message(s) (to trash, marked read by default); needs add-on access policy delete=true")
  .option("--permanent", "permanently delete (skip trash)")
  .option("--confirm", "required for permanent delete")
  .option("--keep-unread", "do not mark read before trashing")
  .action(run(async (messageIds, opts) => {
    const g = program.opts();
    const fmt = getFormat(g);
    if (opts.permanent && !opts.confirm) {
      outputError({ message: "Use --confirm for permanent delete", code: "INVALID_ARGS" }, fmt, { outputVersion: isV2(g) ? 2 : 1 });
      return;
    }
    const ids = parseIds(messageIds);
    const data = await api("POST", "/messages/delete", {
      messageIds: ids,
      permanent: opts.permanent || false,
      keepUnread: opts.keepUnread || false,
    }, getTimeout(g));
    output(data, fmt, getOutputOpts(g));
  }));

// ─── Archive ──────────────────────────────────────────────────────────

program
  .command("archive <messageIds>")
  .description("Archive message(s) (marked read by default, comma-separated IDs)")
  .option("--keep-unread", "do not mark read before archiving")
  .action(run(async (messageIds, opts) => {
    const g = program.opts();
    const ids = parseIds(messageIds);
    const data = await api("POST", "/messages/archive", {
      messageIds: ids,
      keepUnread: opts.keepUnread || false,
    }, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

// ─── Mark ─────────────────────────────────────────────────────────────

program
  .command("mark <messageIds>")
  .description("Update message flags (comma-separated IDs for batch)")
  .option("--read", "mark as read")
  .option("--unread", "mark as unread")
  .option("--flagged", "flag message")
  .option("--unflagged", "remove flag")
  .option("--junk", "mark as junk")
  .option("--not-junk", "mark as not junk")
  .action(run(async (messageIds, opts) => {
    const g = program.opts();
    const ids = parseIds(messageIds);
    const timeout = getTimeout(g);

    const flags = {};
    if (opts.read) flags.read = true;
    if (opts.unread) flags.read = false;
    if (opts.flagged) flags.flagged = true;
    if (opts.unflagged) flags.flagged = false;
    if (opts.junk) flags.junk = true;
    if (opts.notJunk) flags.junk = false;

    if (ids.length === 1) {
      const data = await api("POST", "/messages/update", { messageId: ids[0], ...flags }, timeout);
      output(data, getFormat(g), getOutputOpts(g));
    } else {
      const results = [];
      for (const id of ids) {
        const data = await api("POST", "/messages/update", { messageId: id, ...flags }, timeout);
        results.push(data);
      }
      output(results, getFormat(g), getOutputOpts(g));
    }
  }));

// ─── Tags ─────────────────────────────────────────────────────────────

program
  .command("tags")
  .description("List available tags")
  .action(run(async () => {
    const g = program.opts();
    const data = await api("GET", "/tags", null, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

// ─── Tag ──────────────────────────────────────────────────────────────

program
  .command("tag <messageId> <tag>")
  .description("Add/remove tag on a message")
  .option("--remove", "remove tag instead of adding")
  .action(run(async (messageId, tag, opts) => {
    const g = program.opts();
    const timeout = getTimeout(g);

    const msg = await api("GET", `/messages/${pathId(messageId, "messageId")}`, null, timeout);
    let tags = msg.tags || [];
    if (opts.remove) {
      tags = tags.filter(t => t !== tag);
    } else {
      if (!tags.includes(tag)) tags.push(tag);
    }
    const data = await api("POST", "/messages/update", {
      messageId: parseInt(messageId),
      tags,
    }, timeout);
    output(data, getFormat(g), getOutputOpts(g));
  }));

// ─── Tag Create ───────────────────────────────────────────────────────

program
  .command("tag-create <key> <label> <color>")
  .description("Create a new tag")
  .action(run(async (key, label, color) => {
    const g = program.opts();
    const data = await api("POST", "/tags/create", { key, tag: label, color }, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

// ─── Compose ──────────────────────────────────────────────────────────

program
  .command("compose")
  .description("Compose a new message")
  .requiredOption("--to <address>", "recipient(s), comma-separated")
  .option("--cc <address>", "CC recipient(s)")
  .option("--bcc <address>", "BCC recipient(s)")
  .option("--subject <text>", "subject line")
  .option("--body <text>", "message body")
  .option("--body-file <path>", "read body from file")
  .option("--html", "body is HTML")
  .option("--from <identityId>", "send from specific identity")
  .option("--priority <level>", "priority: highest|high|normal|low|lowest")
  .option("--header <key:value>", "custom header")
  .option("--draft", "save as draft (default)")
  .option("--open", "open compose window")
  .option("--send", "send immediately")
  .action(run(async (opts) => {
    const g = program.opts();
    let body = opts.body || "";
    if (opts.bodyFile) {
      const { readFileSync } = await import("fs");
      body = readFileSync(opts.bodyFile, "utf-8");
    }

    const payload = {
      to: opts.to,
      subject: opts.subject || "",
      body,
      isHTML: opts.html || false,
    };
    if (opts.cc) payload.cc = opts.cc;
    if (opts.bcc) payload.bcc = opts.bcc;
    if (opts.from) payload.identityId = opts.from;
    if (opts.priority) payload.priority = opts.priority;
    if (opts.header) payload.header = opts.header;

    // Mode: send, open, or draft (default)
    if (opts.send) {
      payload.send = true;
    } else if (opts.open) {
      payload.open = true;
    } else {
      payload.draft = true;
    }

    const data = await api("POST", "/compose", payload, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

// ─── Reply ────────────────────────────────────────────────────────────

program
  .command("reply <messageId>")
  .description("Reply to a message")
  .option("--body <text>", "reply text")
  .option("--body-file <path>", "read reply from file")
  .option("--all", "reply to all")
  .option("--html", "body is HTML")
  .option("--subject <text>", "override the subject (default: Thunderbird's, Re:-prefixed)")
  .option("--from <identityId>", "reply from a specific identity (default: inferred from the message account)")
  .option("--draft", "save as draft (default)")
  .option("--open", "open compose window")
  .option("--send", "send immediately")
  .option("--no-history", "don't append the earlier thread as quoted conversation history")
  .action(run(async (messageId, opts) => {
    const g = program.opts();
    let body = opts.body || "";
    if (opts.bodyFile) {
      const { readFileSync } = await import("fs");
      body = readFileSync(opts.bodyFile, "utf-8");
    }

    const payload = {
      messageId: parseInt(messageId),
      body,
      replyAll: opts.all || false,
      includeHistory: opts.history,
    };
    if (opts.from) payload.identityId = opts.from;
    if (opts.subject) payload.subject = opts.subject;

    if (opts.send) {
      payload.send = true;
    } else if (opts.open) {
      payload.open = true;
    } else {
      payload.draft = true;
    }

    const data = await api("POST", "/reply", payload, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

// ─── Forward ──────────────────────────────────────────────────────────

program
  .command("forward <messageId>")
  .description("Forward a message")
  .requiredOption("--to <address>", "forward to")
  .option("--body <text>", "additional text")
  .option("--from <identityId>", "forward from a specific identity (default: inferred from the message account)")
  .option("--draft", "save as draft (default)")
  .option("--open", "open compose window")
  .option("--send", "send immediately")
  .option("--no-history", "don't append the earlier thread as quoted conversation history")
  .action(run(async (messageId, opts) => {
    const g = program.opts();
    const payload = {
      messageId: parseInt(messageId),
      to: opts.to,
      body: opts.body || "",
      includeHistory: opts.history,
    };
    if (opts.from) payload.identityId = opts.from;

    if (opts.send) {
      payload.send = true;
    } else if (opts.open) {
      payload.open = true;
    } else {
      payload.draft = true;
    }

    const data = await api("POST", "/forward", payload, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

// ─── Edit draft ───────────────────────────────────────────────────────

program
  .command("edit <messageId>")
  .description("Edit an existing draft message")
  .option("--to <address>", "recipient(s), comma-separated")
  .option("--cc <address>", "CC recipient(s)")
  .option("--bcc <address>", "BCC recipient(s)")
  .option("--subject <text>", "subject line")
  .option("--body <text>", "message body")
  .option("--body-file <path>", "read body from file")
  .option("--html", "body is HTML")
  .option("--from <identityId>", "send from specific identity")
  .option("--priority <level>", "priority: highest|high|normal|low|lowest")
  .option("--draft", "save as draft (default)")
  .option("--open", "open compose window")
  .option("--send", "send immediately")
  .action(run(async (messageId, opts) => {
    const g = program.opts();
    const fmt = getFormat(g);

    let body = opts.body;
    if (opts.bodyFile) {
      const { readFileSync } = await import("fs");
      body = readFileSync(opts.bodyFile, "utf-8");
    }

    const hasFieldChange = opts.to !== undefined || opts.cc !== undefined
      || opts.bcc !== undefined || opts.subject !== undefined
      || body !== undefined || opts.from !== undefined
      || opts.priority !== undefined;

    if (!hasFieldChange && !opts.open && !opts.send) {
      outputError({
        message: "Provide at least one field to change (--to, --subject, --body, …), or use --open",
        code: "INVALID_ARGS",
      }, fmt, { outputVersion: isV2(g) ? 2 : 1 });
      return;
    }

    const payload = { messageId: parseInt(messageId) };
    if (opts.to !== undefined) payload.to = opts.to;
    if (opts.cc !== undefined) payload.cc = opts.cc;
    if (opts.bcc !== undefined) payload.bcc = opts.bcc;
    if (opts.subject !== undefined) payload.subject = opts.subject;
    if (body !== undefined) {
      payload.body = body;
      payload.isHTML = opts.html || false;
    }
    if (opts.from) payload.identityId = opts.from;
    if (opts.priority) payload.priority = opts.priority;

    if (opts.send) {
      payload.send = true;
    } else if (opts.open) {
      payload.open = true;
    } else {
      payload.draft = true;
    }

    const data = await api("POST", "/compose/edit", payload, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

// ─── Attachments ──────────────────────────────────────────────────────

program
  .command("attachments <messageId>")
  .description("List attachments for a message")
  .action(run(async (messageId) => {
    const g = program.opts();
    const data = await api("GET", `/messages/${pathId(messageId, "messageId")}/attachments`, null, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

// ─── Attachment Download ──────────────────────────────────────────────

program
  .command("attachment-download <messageId> [partName]")
  .description("Download attachment(s) from a message")
  .option("--output <path>", "file path to write")
  .option("--all", "download all attachments")
  .option("--output-dir <dir>", "directory for --all downloads")
  .action(run(async (messageId, partName, opts) => {
    const g = program.opts();
    const timeout = getTimeout(g);
    const { writeFileSync, mkdirSync } = await import("fs");
    const { join } = await import("path");

    if (opts.all) {
      const attachments = await api("GET", `/messages/${pathId(messageId, "messageId")}/attachments`, null, timeout);
      const dir = opts.outputDir || ".";
      mkdirSync(dir, { recursive: true });
      const results = [];
      for (const att of attachments) {
        const data = await api("POST", `/messages/${pathId(messageId, "messageId")}/attachment`, { partName: att.partName }, timeout);
        let fileName = safeFileName(data.name || att.name, `attachment-${att.partName}`);
        if (!extname(fileName)) {
          fileName += mimeToExt(data.contentType || att.contentType);
        }
        const filePath = join(dir, fileName);
        writeFileSync(filePath, Buffer.from(data.data, "base64"));
        results.push({ partName: att.partName, name: fileName, path: filePath });
      }
      output(results, getFormat(g), getOutputOpts(g));
    } else {
      if (!partName) {
        outputError({ message: "Provide partName or use --all", code: "INVALID_ARGS" }, getFormat(g), { outputVersion: isV2(g) ? 2 : 1 });
        return;
      }
      const data = await api("POST", `/messages/${pathId(messageId, "messageId")}/attachment`, { partName }, timeout);
      if (opts.output) {
        let outPath = opts.output;
        if (!extname(outPath)) {
          outPath += mimeToExt(data.contentType);
        }
        writeFileSync(outPath, Buffer.from(data.data, "base64"));
        output({ saved: outPath, size: data.size }, getFormat(g), getOutputOpts(g));
      } else {
        output(data, getFormat(g), getOutputOpts(g));
      }
    }
  }));

// ─── Fetch ────────────────────────────────────────────────────────────

program
  .command("fetch [messageId]")
  .description("Fetch message content from server")
  .option("--folder <folderId>", "fetch messages in folder")
  .option("-l, --limit <n>", "limit for folder fetch")
  .action(run(async (messageId, opts) => {
    const g = program.opts();
    const body = {};
    if (messageId) {
      body.messageId = parseInt(messageId);
    } else if (opts.folder) {
      body.folderId = opts.folder;
      if (opts.limit !== undefined) body.limit = parseCount(opts.limit, "--limit");
    }
    const data = await api("POST", "/messages/fetch", body, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

// ─── Download Status ──────────────────────────────────────────────────

program
  .command("download-status <messageId>")
  .description("Check download status of a message")
  .action(run(async (messageId) => {
    const g = program.opts();
    const data = await api("GET", `/messages/${pathId(messageId, "messageId")}/download-status`, null, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

// ─── Contacts ─────────────────────────────────────────────────────────

function contactPropertiesFromOpts(opts) {
  const properties = {};
  if (opts.displayName) properties.DisplayName = opts.displayName;
  if (opts.email) properties.PrimaryEmail = opts.email;
  if (opts.secondEmail) properties.SecondEmail = opts.secondEmail;
  if (opts.firstName) properties.FirstName = opts.firstName;
  if (opts.lastName) properties.LastName = opts.lastName;
  if (opts.phone) properties.WorkPhone = opts.phone;
  if (opts.org) properties.Company = opts.org;
  return properties;
}

const contacts = program
  .command("contacts")
  .description("List address book contacts")
  .option("--book <bookId>", "limit to specific address book")
  .option("-l, --limit <n>", "max results")
  .action(run(async (opts) => {
    const g = program.opts();
    if (opts.book || opts.limit) {
      const body = {};
      if (opts.book) body.book = opts.book;
      if (opts.limit !== undefined) body.limit = parseCount(opts.limit, "--limit");
      const data = await api("POST", "/contacts/search", body, getTimeout(g));
      output(data, getFormat(g), getOutputOpts(g));
    } else {
      const data = await api("GET", "/contacts", null, getTimeout(g));
      output(data, getFormat(g), getOutputOpts(g));
    }
  }));

contacts
  .command("create")
  .description("Create a contact in an address book")
  .requiredOption("--book <bookId>", "target address book, by id or name")
  .option("--display-name <name>", "display name")
  .option("--email <email>", "primary email")
  .option("--second-email <email>", "secondary email")
  .option("--first-name <name>", "first name")
  .option("--last-name <name>", "last name")
  .option("--phone <phone>", "work phone")
  .option("--org <org>", "organization/company")
  .action(run(async (opts) => {
    const g = program.opts();
    const fmt = getFormat(g);
    const outOpts = getOutputOpts(g);
    const properties = contactPropertiesFromOpts(opts);
    if (Object.keys(properties).length === 0) {
      outputError({ message: "Provide at least one contact property", code: "INVALID_ARGS" }, fmt, outOpts);
      return;
    }
    const data = await api("POST", "/contacts/create", { book: opts.book, properties }, getTimeout(g));
    output(data, fmt, outOpts);
  }));

contacts
  .command("update <contactId>")
  .description("Update a contact's properties")
  .option("--display-name <name>", "display name")
  .option("--email <email>", "primary email")
  .option("--second-email <email>", "secondary email")
  .option("--first-name <name>", "first name")
  .option("--last-name <name>", "last name")
  .option("--phone <phone>", "work phone")
  .option("--org <org>", "organization/company")
  .action(run(async (contactId, opts) => {
    const g = program.opts();
    const fmt = getFormat(g);
    const outOpts = getOutputOpts(g);
    const properties = contactPropertiesFromOpts(opts);
    if (Object.keys(properties).length === 0) {
      outputError({ message: "Provide at least one contact property", code: "INVALID_ARGS" }, fmt, outOpts);
      return;
    }
    const data = await api("POST", "/contacts/update", { id: contactId, properties }, getTimeout(g));
    output(data, fmt, outOpts);
  }));

// ─── Contacts Search ─────────────────────────────────────────────────

program
  .command("contacts-search <query>")
  .description("Search contacts")
  .option("--book <bookId>", "limit to specific address book")
  .option("-l, --limit <n>", "max results")
  .action(run(async (query, opts) => {
    const g = program.opts();
    const body = { query };
    if (opts.book) body.book = opts.book;
    if (opts.limit !== undefined) body.limit = parseCount(opts.limit, "--limit");
    const data = await api("POST", "/contacts/search", body, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

// ─── Contact ──────────────────────────────────────────────────────────

program
  .command("contact <contactId>")
  .description("Get contact details")
  .action(run(async (contactId) => {
    const g = program.opts();
    const data = await api("GET", `/contacts/${pathId(contactId, "contactId")}`, null, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

// ─── Sync ─────────────────────────────────────────────────────────────

program
  .command("sync [folderId]")
  .description("Trigger folder sync")
  .option("--all", "sync all folders")
  .action(run(async (folderId, opts) => {
    const g = program.opts();
    const body = {};
    if (opts.all) {
      body.all = true;
    } else if (folderId) {
      body.folderId = folderId;
    }
    const data = await api("POST", "/sync", body, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

// ─── Sync Status ──────────────────────────────────────────────────────

program
  .command("sync-status <folderId>")
  .description("Check sync status of a folder")
  .action(run(async (folderId) => {
    const g = program.opts();
    const data = await api("POST", "/sync/status", { folderId }, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

// ─── Extension Reload ─────────────────────────────────────────────────

program
  .command("extension-reload")
  .description("Reload the Thunderbird extension (waits for reconnection)")
  .option("--no-wait", "reload without waiting for reconnection")
  .action(run(async (opts) => {
    const g = program.opts();
    const fmt = getFormat(g);
    const timeout = getTimeout(g);

    const reloadResult = await api("POST", "/extension/reload", {}, timeout);

    if (!opts.wait) {
      output(reloadResult, fmt, getOutputOpts(g));
      return;
    }

    // 1s buffer guards against clock skew between the CLI and bridge processes.
    const since = Date.now() - 1000;
    try {
      const eventResp = await api(
        "GET",
        `/bridge/events?wait=extension-ready&since=${since}&timeout=${timeout}`,
        null,
        timeout + 5000
      );
      output({
        ...reloadResult,
        reconnected: true,
        readyAt: eventResp.event?.receivedAt,
      }, fmt, getOutputOpts(g));
    } catch (err) {
      if (err.code !== "EVENT_TIMEOUT" && err.code !== "TIMEOUT") throw err;
      // Fallback: the beacon can be missed (e.g. bridge restarted mid-wait); check whether
      // the extension reconnected anyway before giving up.
      const status = await api("GET", "/bridge/status", null, 5000).catch(() => null);
      if (status?.extension === "connected") {
        output({
          ...reloadResult,
          reconnected: "likely",
          warning: "Beacon not received, but extension is connected",
        }, fmt, getOutputOpts(g));
        return;
      }
      outputError({
        message: `Extension did not reconnect within ${timeout}ms`,
        code: "RECONNECT_TIMEOUT",
      }, fmt, { outputVersion: isV2(g) ? 2 : 1 });
    }
  }));

// ─── Bulk Operations ─────────────────────────────────────────────────

const bulk = program.command("bulk").description("Bulk operations");

bulk
  .command("mark-read <folderId>")
  .description("Mark all messages in folder as read")
  .option("-l, --limit <n>", "batch size", "100")
  .action(run(async (folderId, opts) => {
    const g = program.opts();
    const timeout = getTimeout(g);
    const list = await api("POST", "/messages/list", {
      folderId,
      limit: parseCount(opts.limit, "--limit"),
      unreadOnly: true,
    }, timeout);

    const messages = list.messages || list;
    let marked = 0;
    for (const msg of messages) {
      await api("POST", "/messages/update", { messageId: msg.id, read: true }, timeout);
      marked++;
    }
    output({ success: true, marked }, getFormat(g), getOutputOpts(g));
  }));

bulk
  .command("move <fromFolderId> <toFolderId>")
  .description("Move messages between folders")
  .option("--older-than <days>", "only messages older than N days")
  .option("--from <address>", "filter by sender")
  .option("--subject <pattern>", "filter by subject")
  .option("-l, --limit <n>", "batch size", "100")
  .action(run(async (fromFolderId, toFolderId, opts) => {
    const g = program.opts();
    const timeout = getTimeout(g);
    const olderThan = opts.olderThan === undefined ? undefined : parseCount(opts.olderThan, "--older-than");
    const list = await api("POST", "/messages/list", {
      folderId: fromFolderId,
      limit: parseCount(opts.limit, "--limit"),
    }, timeout);

    let toMove = list.messages || list;
    if (olderThan !== undefined) {
      const cutoff = new Date(Date.now() - olderThan * 86400000);
      toMove = toMove.filter(m => new Date(m.date) < cutoff);
    }
    if (opts.from) {
      const addr = opts.from.toLowerCase();
      toMove = toMove.filter(m => (m.author || "").toLowerCase().includes(addr));
    }
    if (opts.subject) {
      const pat = new RegExp(opts.subject, "i");
      toMove = toMove.filter(m => pat.test(m.subject || ""));
    }

    if (toMove.length > 0) {
      const ids = toMove.map(m => m.id);
      await api("POST", "/messages/move", {
        messageIds: ids,
        destinationFolderId: toFolderId,
      }, timeout);
    }

    output({ success: true, moved: toMove.length }, getFormat(g), getOutputOpts(g));
  }));

bulk
  .command("delete <folderId>")
  .description("Bulk delete messages in folder; needs add-on access policy delete=true")
  .option("--older-than <days>", "only messages older than N days")
  .option("--from <address>", "filter by sender")
  .option("--subject <pattern>", "filter by subject")
  .option("--confirm", "required to confirm deletion")
  .option("-l, --limit <n>", "batch size", "100")
  .action(run(async (folderId, opts) => {
    const g = program.opts();
    const fmt = getFormat(g);
    if (!opts.confirm) {
      outputError({ message: "Use --confirm for bulk delete", code: "INVALID_ARGS" }, fmt, { outputVersion: isV2(g) ? 2 : 1 });
      return;
    }
    const timeout = getTimeout(g);
    const body = { folderId };
    if (opts.olderThan !== undefined) body.olderThan = parseCount(opts.olderThan, "--older-than");
    if (opts.from) body.from = opts.from;
    if (opts.subject) body.subject = opts.subject;
    if (opts.limit !== undefined) body.limit = parseCount(opts.limit, "--limit");

    const data = await api("POST", "/bulk/delete", body, timeout);
    output(data, fmt, getOutputOpts(g));
  }));

bulk
  .command("tag <folderId> <tagKey>")
  .description("Bulk tag messages in folder")
  .option("--older-than <days>", "only messages older than N days")
  .option("--from <address>", "filter by sender")
  .option("--subject <pattern>", "filter by subject")
  .option("-l, --limit <n>", "batch size", "100")
  .action(run(async (folderId, tagKey, opts) => {
    const g = program.opts();
    const timeout = getTimeout(g);
    const body = { folderId, tagKey };
    if (opts.olderThan !== undefined) body.olderThan = parseCount(opts.olderThan, "--older-than");
    if (opts.from) body.from = opts.from;
    if (opts.subject) body.subject = opts.subject;
    if (opts.limit !== undefined) body.limit = parseCount(opts.limit, "--limit");

    const data = await api("POST", "/bulk/tag", body, timeout);
    output(data, getFormat(g), getOutputOpts(g));
  }));

bulk
  .command("fetch <folderId>")
  .description("Bulk fetch messages in folder")
  .option("-l, --limit <n>", "batch size")
  .action(run(async (folderId, opts) => {
    const g = program.opts();
    const body = { folderId };
    if (opts.limit !== undefined) body.limit = parseCount(opts.limit, "--limit");
    const data = await api("POST", "/bulk/fetch", body, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

// ─── Notes ──────────────────────────────────────────────────────────────

const notes = program.command("notes").description("Local Markdown notes workspace");

notes
  .command("list")
  .description("List notes")
  .action(run(async () => {
    const g = program.opts();
    output(listNotes(), getFormat(g), getOutputOpts(g));
  }));

notes
  .command("read <name>")
  .description("Read a note")
  .action(run(async (name) => {
    const g = program.opts();
    output(readNote(name), getFormat(g), getOutputOpts(g));
  }));

notes
  .command("save <name>")
  .description("Save a note (overwrites if it already exists)")
  .option("--body <text>", "note body (Markdown)")
  .option("--body-file <path>", "read body from file")
  .option("--title <text>", "note title (defaults to name)")
  .option("--source <messageId>", "source email message ID this note came from")
  .action(run(async (name, opts) => {
    let body = opts.body || "";
    if (opts.bodyFile) {
      const { readFileSync } = await import("fs");
      body = readFileSync(opts.bodyFile, "utf-8");
    }
    const g = program.opts();
    output(saveNote(name, body, { title: opts.title, source: opts.source }), getFormat(g), getOutputOpts(g));
  }));

notes
  .command("append <name>")
  .description("Append to a note (creates it if it doesn't exist)")
  .option("--body <text>", "text to append (Markdown)")
  .option("--body-file <path>", "read text from file")
  .option("--title <text>", "note title (only applied when creating)")
  .option("--source <messageId>", "source email message ID this note came from")
  .action(run(async (name, opts) => {
    let body = opts.body || "";
    if (opts.bodyFile) {
      const { readFileSync } = await import("fs");
      body = readFileSync(opts.bodyFile, "utf-8");
    }
    const g = program.opts();
    output(appendNote(name, body, { title: opts.title, source: opts.source }), getFormat(g), getOutputOpts(g));
  }));

notes
  .command("delete <name>")
  .description("Delete a note")
  .option("--confirm", "required to confirm deletion")
  .action(run(async (name, opts) => {
    const g = program.opts();
    const fmt = getFormat(g);
    if (!opts.confirm) {
      outputError({ message: "Use --confirm to delete a note", code: "INVALID_ARGS" }, fmt, { outputVersion: isV2(g) ? 2 : 1 });
      return;
    }
    output(deleteNote(name), fmt, getOutputOpts(g));
  }));

notes
  .command("search <query>")
  .description("Search note titles and bodies")
  .action(run(async (query) => {
    const g = program.opts();
    output(searchNotes(query), getFormat(g), getOutputOpts(g));
  }));

notes
  .command("transcribe <audioFile>")
  .description(
    "Transcribe a local audio file to text with a local speech-to-text engine and save it as a note " +
      "(no audio ever leaves this machine)"
  )
  .option("--engine <id>", "STT engine to use: whisper-cpp or faster-whisper (default: auto-detect)")
  .option("--model <path>", "model file path (required for whisper.cpp; optional override for faster-whisper)")
  .option("--language <code>", "spoken language hint, e.g. en")
  .option("--save-as <name>", "note name to save as (defaults to the audio file's base name)")
  .option("--title <text>", "note title (defaults to the note name)")
  .option("--append", "append to an existing note instead of overwriting")
  .action(run(async (audioFile, opts) => {
    const g = program.opts();
    const { text, engine } = transcribeAudio(audioFile, {
      engine: opts.engine,
      model: opts.model,
      language: opts.language,
    });
    const name = opts.saveAs || basename(audioFile, extname(audioFile));
    const source = `voice-memo:${basename(audioFile)}`;
    const result = opts.append
      ? appendNote(name, text, { title: opts.title, source, engine })
      : saveNote(name, text, { title: opts.title, source, engine });
    output({ ...result, engine, transcript: text }, getFormat(g), getOutputOpts(g));
  }));

notes
  .command("to-draft <name>")
  .description("Render a note to an HTML email draft (never sends)")
  .requiredOption("--to <address>", "recipient(s), comma-separated")
  .option("--cc <address>", "CC recipient(s)")
  .option("--bcc <address>", "BCC recipient(s)")
  .option("--subject <text>", "subject line (defaults to the note's title)")
  .option("--from <identityId>", "send from specific identity")
  .option("--open", "open compose window instead of saving silently")
  .action(run(async (name, opts) => {
    const g = program.opts();
    const note = readNote(name);
    const payload = {
      to: opts.to,
      subject: opts.subject || note.title,
      body: renderNoteHtml(note.body),
      isHTML: true,
    };
    if (opts.cc) payload.cc = opts.cc;
    if (opts.bcc) payload.bcc = opts.bcc;
    if (opts.from) payload.identityId = opts.from;
    if (opts.open) payload.open = true;
    else payload.draft = true;

    const data = await api("POST", "/compose", payload, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

// ─── Tasks (ODIAA-2329, VTODO through the calendar_tasks Experiment API) ────

function taskPropertiesFromOpts(opts) {
  const properties = {};
  if (opts.title) properties.title = opts.title;
  if (opts.due) properties.due = opts.due;
  if (opts.allDay) properties.allDay = true;
  if (opts.priority !== undefined) properties.priority = parseInt(opts.priority, 10);
  if (opts.description) properties.description = opts.description;
  if (opts.source) properties.source = opts.source;
  return properties;
}

const tasks = program.command("tasks").description("Calendar tasks (VTODO)");

tasks
  .command("list")
  .description("List tasks, filtered by calendar/completion")
  .option("--calendar <calendarId>", "limit to one calendar")
  .option("--completed", "only completed tasks")
  .option("--pending", "only pending (not completed) tasks")
  .action(run(async (opts) => {
    const g = program.opts();
    const body = {};
    if (opts.calendar) body.calendarId = opts.calendar;
    if (opts.completed) body.completed = true;
    else if (opts.pending) body.completed = false;
    const data = await api("POST", "/tasks/list", body, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

tasks
  .command("create")
  .description("Create a task (requires tasksWrite access)")
  .requiredOption("--calendar <calendarId>", "target calendar")
  .requiredOption("--title <title>", "task title")
  .option("--due <date>", "due date (ISO date/time, or YYYY-MM-DD with --all-day)")
  .option("--all-day", "all-day due date")
  .option("--priority <n>", "priority 0-9 (1-4 high, 5 normal, 6-9 low)")
  .option("--description <description>", "description")
  .option("--source <messageId>", "message id this task was created from")
  .action(run(async (opts) => {
    const g = program.opts();
    const properties = taskPropertiesFromOpts(opts);
    const data = await api("POST", "/tasks/create", { calendarId: opts.calendar, ...properties }, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

tasks
  .command("update <taskId>")
  .description("Update a task's fields (tasksWrite required)")
  .requiredOption("--calendar <calendarId>", "calendar the task belongs to")
  .option("--title <title>", "task title")
  .option("--due <date>", "due date (ISO date/time, or YYYY-MM-DD with --all-day)")
  .option("--all-day", "all-day due date")
  .option("--priority <n>", "priority 0-9 (1-4 high, 5 normal, 6-9 low)")
  .option("--description <description>", "description")
  .option("--source <messageId>", "message id this task was created from")
  .option("--completed", "mark completed")
  .option("--pending", "mark not completed")
  .action(run(async (taskId, opts) => {
    const g = program.opts();
    const fmt = getFormat(g);
    const outOpts = getOutputOpts(g);
    const properties = taskPropertiesFromOpts(opts);
    if (opts.completed) properties.completed = true;
    else if (opts.pending) properties.completed = false;
    if (Object.keys(properties).length === 0) {
      outputError({ message: "Provide at least one task property to update", code: "INVALID_ARGS" }, fmt, outOpts);
      return;
    }
    const data = await api("POST", "/tasks/update", { calendarId: opts.calendar, id: taskId, ...properties }, getTimeout(g));
    output(data, fmt, outOpts);
  }));

// ─── Action items (ODIAA-2329, deterministic extraction from an email body) ─

program
  .command("action-items <messageId>")
  .description("Extract candidate action items from a message body as a Markdown checklist (deterministic, no LLM)")
  .action(run(async (messageId) => {
    const g = program.opts();
    const data = await api("POST", `/messages/${pathId(messageId, "messageId")}/action-items`, {}, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

// ─── Fast Actions (ODIAA-2333, one-click Email→Note/Task/Event/Contact) ─────

function slugify(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

// Parses a WebExtension "author" header (e.g. `"Jane Doe" <jane@x.com>`) into name/email.
function parseSenderAuthor(author) {
  const str = String(author || "");
  const m = str.match(/^\s*"?([^"<]*)"?\s*<([^>]+)>\s*$/);
  if (m) return { name: m[1].trim() || null, email: m[2].trim() };
  const emailOnly = str.match(/[^\s<>]+@[^\s<>]+/);
  return { name: null, email: emailOnly ? emailOnly[0] : null };
}

program
  .command("address-books")
  .description("List address books")
  .action(run(async () => {
    const g = program.opts();
    const data = await api("GET", "/addressbooks", null, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

program
  .command("email-to-note <messageId>")
  .description("Save an email to the local notes workspace")
  .option("--name <name>", "note name (defaults to a slug of the subject)")
  .option("--append", "append to an existing note instead of overwriting")
  .action(run(async (messageId, opts) => {
    const g = program.opts();
    const msg = await api("GET", `/messages/${pathId(messageId, "messageId")}/full`, null, getTimeout(g));
    const name = opts.name || slugify(msg.subject) || `message-${messageId}`;
    const body = [
      `**From:** ${msg.author || "unknown"}`,
      `**Date:** ${msg.date || "unknown"}`,
      "",
      msg.parts?.text || msg.parts?.html || "(no body)",
    ].join("\n");
    const result = opts.append
      ? appendNote(name, body, { title: msg.subject, source: String(messageId) })
      : saveNote(name, body, { title: msg.subject, source: String(messageId) });
    output(result, getFormat(g), getOutputOpts(g));
  }));

program
  .command("email-to-task <messageId>")
  .description("Create a task from an email, using action-item extraction (requires tasksWrite)")
  .requiredOption("--calendar <calendarId>", "target calendar")
  .option("--due <date>", "due date (ISO date/time, or YYYY-MM-DD with --all-day)")
  .option("--all-day", "all-day due date")
  .option("--priority <n>", "priority 0-9 (1-4 high, 5 normal, 6-9 low)")
  .action(run(async (messageId, opts) => {
    const g = program.opts();
    const msg = await api("GET", `/messages/${pathId(messageId, "messageId")}/full`, null, getTimeout(g));
    const extracted = await api("POST", `/messages/${pathId(messageId, "messageId")}/action-items`, {}, getTimeout(g));
    const properties = {
      title: extracted.items?.[0]?.text || msg.subject || `Task from message ${messageId}`,
      source: String(messageId),
    };
    if (extracted.markdown) properties.description = extracted.markdown;
    if (opts.due) properties.due = opts.due;
    if (opts.allDay) properties.allDay = true;
    if (opts.priority !== undefined) properties.priority = parseInt(opts.priority, 10);
    const data = await api("POST", "/tasks/create", { calendarId: opts.calendar, ...properties }, getTimeout(g));
    output(data, getFormat(g), getOutputOpts(g));
  }));

program
  .command("email-to-event <messageId>")
  .description("Create a calendar event from an email via deterministic date/time/location parsing (requires calendarWrite)")
  .requiredOption("--calendar <calendarId>", "target calendar")
  .action(run(async (messageId, opts) => {
    const g = program.opts();
    const draft = await api("POST", `/messages/${pathId(messageId, "messageId")}/event-draft`, {}, getTimeout(g));
    const properties = {
      title: draft.title,
      description: draft.description,
      start: draft.start,
      end: draft.end,
      allDay: draft.allDay,
      // No date/time was detected — flagged as tentative so the user reviews it before it's treated as confirmed.
      status: draft.needsReview ? "TENTATIVE" : "CONFIRMED",
    };
    if (draft.location) properties.location = draft.location;
    const data = await api("POST", "/calendar/events/create", { calendarId: opts.calendar, ...properties }, getTimeout(g));
    output({ ...data, needsReview: draft.needsReview }, getFormat(g), getOutputOpts(g));
  }));

program
  .command("email-to-contact <messageId>")
  .description("Add an email's sender as a contact, deduped by email address (requires contactsWrite)")
  .requiredOption("--book <bookId>", "target address book, by id or name")
  .action(run(async (messageId, opts) => {
    const g = program.opts();
    const fmt = getFormat(g);
    const outOpts = getOutputOpts(g);
    const msg = await api("GET", `/messages/${pathId(messageId, "messageId")}/full`, null, getTimeout(g));
    const { name, email } = parseSenderAuthor(msg.author);
    if (!email) {
      outputError({ message: "Could not extract a sender email address from this message", code: "INVALID_ARGS" }, fmt, outOpts);
      return;
    }
    const existing = await api("POST", "/contacts/search", { query: email, book: opts.book }, getTimeout(g));
    if (existing.length > 0) {
      output({ ...existing[0], deduped: true }, fmt, outOpts);
      return;
    }
    const properties = { PrimaryEmail: email };
    if (name) properties.DisplayName = name;
    const data = await api("POST", "/contacts/create", { book: opts.book, properties }, getTimeout(g));
    output({ ...data, deduped: false }, fmt, outOpts);
  }));

notes
  .command("listen")
  .description("Wait for a 'Save to Notes' click, save the note")
  .option("--timeout <ms>", "how long to wait for a pending request", "120000")
  .option("--name <name>", "note name (defaults to a slug of the subject)")
  .option("--append", "append to an existing note instead of overwriting")
  .action(run(async (opts) => {
    const g = program.opts();
    const fmt = getFormat(g);
    const outOpts = getOutputOpts(g);
    const timeout = parseInt(opts.timeout) || 120000;
    // 1s buffer guards against clock skew between the CLI and bridge processes.
    const since = Date.now() - 1000;
    let eventResp;
    try {
      eventResp = await api(
        "GET",
        `/bridge/events?wait=note-save-requested&since=${since}&timeout=${timeout}`,
        null,
        timeout + 5000
      );
    } catch (err) {
      if (err.code !== "EVENT_TIMEOUT" && err.code !== "TIMEOUT") throw err;
      outputError({ message: "No 'Save to Notes' request received before the timeout", code: "TIMEOUT" }, fmt, outOpts);
      return;
    }
    const payload = eventResp.event?.data || {};
    const name = opts.name || slugify(payload.subject) || `message-${payload.messageId || "unknown"}`;
    const body = [
      `**From:** ${payload.author || "unknown"}`,
      `**Date:** ${payload.date || "unknown"}`,
      "",
      payload.body || "(no body)",
    ].join("\n");
    const noteOpts = { title: payload.subject, source: payload.messageId ? String(payload.messageId) : undefined };
    const result = opts.append ? appendNote(name, body, noteOpts) : saveNote(name, body, noteOpts);
    output(result, fmt, outOpts);
  }));

// ─── Parse & Run ──────────────────────────────────────────────────────

program.parseAsync(process.argv).catch(err => {
  const g = program.opts();
  outputError(err, getFormat(g), { outputVersion: isV2(g) ? 2 : 1 });
});
