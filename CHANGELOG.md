# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed
- MCP `email_compose`, `email_reply`, `email_forward`, `email_edit` and `note_to_draft` now accept the sender identity's email address in `from` as well as its identity ID. No MCP tool lists identity IDs, so agents passed the address and got `Identity not found`. The address is resolved through `GET /identities`. An unknown address returns an error listing the known addresses instead of silently using the default identity. Idea from vitalio-sh/thunderbird-cli#30.
- The bridge now names every forwarded failure: a request the extension didn't answer in time returns HTTP 504 `TIMEOUT` (it used to be a 500 with no code, which clients reported as `THUNDERBIRD_ERROR`), a missing extension returns 503 `EXTENSION_DISCONNECTED`, and an extension error without its own code returns 500 `THUNDERBIRD_ERROR`. Agents can now tell "timed out, outcome unknown" apart from a real Thunderbird error. Idea from vitalio-sh/thunderbird-cli#26 / dd95a6a, reimplemented.
- Requests in flight when the extension disconnects (Thunderbird quit, reloaded the add-on, or stopped answering the heartbeat) now fail at once with 503 `EXTENSION_DISCONNECTED` instead of waiting for the full timeout (120 s by default). As with `TIMEOUT`, the outcome of such a request is unknown. Idea from helios57/thunderbird-cli 7c4661a, reimplemented.
- The bridge decodes a request body once, after all of it has arrived. It used to decode each chunk separately, so a non-ASCII character (for example `ü` or an emoji in a long draft) whose bytes fell on a chunk boundary arrived as `��`. Idea from vitalio-sh/thunderbird-cli `a0ae9f8` (reimplemented).
- A client that disconnects in the middle of uploading a request body no longer ends the bridge process. The rejection escaped the request handler as an unhandled promise rejection; the bridge now answers 400 `INVALID_ARGS` if it still can and carries on. Idea from vitalio-sh/thunderbird-cli `a0ae9f8` (reimplemented).
- `--max-body` and MCP `email_read`'s `maxBody` now also cut the HTML part (`mode: "full"`) and the RFC822 source (`mode: "raw"`), flagged with `htmlTruncated` / `rawTruncated`. They used to cut only the text part, so an HTML newsletter still came back whole. Idea from vitalio-sh/thunderbird-cli#53 and `a0ae9f8` (reimplemented).
- `tb` now exits 1 when the bridge answers HTTP 200 with an `{ error }` payload (for example `tb edit` on a message that isn't a draft). It printed the `ok: false` envelope but exited 0, so scripts that check the exit code saw success. The MCP server flags the same results with `isError: true`. Idea from vitalio-sh/thunderbird-cli `a0ae9f8` (reimplemented).
- A response body that stalls past `--timeout` now fails with `TIMEOUT`, and a response that isn't JSON (for example a proxy's HTML error page) fails with `THUNDERBIRD_ERROR`. Both used to surface as `UNKNOWN` with a raw parser or abort message. Applies to the CLI and the MCP server. Idea from inrainbws/thunderbird-cli `dfaadd1` (reimplemented).
- `--timeout` rejects zero, negative and non-numeric values with `INVALID_ARGS`. `0` and `abc` silently fell back to 30 s, `30s` became 30 ms, and a negative value crashed with a `RangeError`. Idea from inrainbws/thunderbird-cli `64f78a6` (reimplemented).
- `tb read-batch --max-body` returned the message array as an object keyed `"0"`, `"1"`, … and cut nothing. It now keeps the array and cuts every message. Idea from inrainbws/thunderbird-cli `dfaadd1` (reimplemented).
- `tb read` and MCP `email_read` (default mode) return headers and text, as documented. The add-on also sends the HTML part, so every plain read carried the body twice; it is now dropped when the message has a text part. HTML-only mail keeps its HTML, and `--full` / `mode: "full"` are unchanged. MCP tool results are also sent as compact JSON (no indentation). Covered by `npm run test:read-default`. Idea from vitalio-sh/thunderbird-cli#55 / `66e4680` (reimplemented).
- Count options (`--limit`, `--offset`, `--hours`, `--days`, `--older-than`, `--size-min`, `--size-max`) must be whole numbers of 0 or more; anything else fails with `INVALID_ARGS` before a request is sent. A typo such as `--older-than 3O` used to reach the add-on as `null`, which it read as "no filter", so `tb bulk delete F --older-than 3O --confirm` would ignore the age limit. An explicit `0` (for example `--offset 0` or `contacts-search --limit 0`) is now sent instead of dropped. `--fields` keeps `id`, `error` and `code` on a failed batch row, which used to print as `{}`. MCP `email_mark` refuses an empty `messageIds` list or a call with no `read`/`flagged`/`junk` change instead of reporting success. Covered by `npm run test:count-args`. Idea from vitalio-sh/thunderbird-cli#61 / `d6acafe` (reinhardullrich; reimplemented).

### Security
- Refresh the lockfile to clear every `npm audit` finding. These are transitive dependencies of `@modelcontextprotocol/sdk` (1.29.0 → 1.32.1, GHSA-6qxp-vccf-f47h) and `sanitize-html`: `proxy-addr` 2.0.8 (critical, GHSA-jqcg-44mw-7w3h), `ip-address` 10.7.4 (GHSA-j6r3-76f7-8jcv, GHSA-h3mg-xc3c-68pw), `fast-uri` 3.1.8 (GHSA-hrr3-gc8f-f4qj) and `source-map-js` 1.2.2 (GHSA-68fv-2mgg-jv7q). Only `package-lock.json` changes; the `package.json` ranges stay as they are. (Upstream has the same `proxy-addr` bump open as vitalio-sh/thunderbird-cli#31.)
- Refresh it again for advisories published since: `sanitize-html` 2.18.1 (XSS bypasses GHSA-374f-7chj-9948, GHSA-x3q4-9hxx-gx8m, GHSA-cv27-6wvh-8x7j; it sanitises note HTML), `body-parser` 2.4.0 (high, GHSA-27r3-jxmh-p828), `fast-uri` 3.1.9 (GHSA-w74x-v6f9-j3xg, GHSA-xhq7-xmqj-769h, GHSA-wjr9-j795-jxcr, GHSA-333x-w4r6-6crp) and `hono` 4.13.14 (GHSA-5r4p-p66f-jhc7). Again only `package-lock.json` changes.
- And once more for `@hono/node-server` 2.1.5 (moderate, GHSA-rmxm-3fg6-px4f: `serveStatic` decoded the path twice). It is a transitive dependency of `@modelcontextprotocol/sdk`, whose range (`^1.19.9 || ^2.0.5`) allows 2.x; `tb-mcp` does not serve static files.
- And for `hono` 4.13.18 (moderate: GHSA-4m76-xfj5-7975, GHSA-h7mg-cq63-vhpq, GHSA-3gg2-335m-rxc6, GHSA-46wx-v44x-9hh2, GHSA-4h7h-rv7c-7m2v) and `@hono/node-server` 2.1.8 (moderate: GHSA-qv5m-9pm6-hqp3, GHSA-jpvv-r467-5p4w). Both are transitive dependencies of `@modelcontextprotocol/sdk`; only `package-lock.json` changes.
- And for `cross-spawn` 7.1.2 (critical on Windows: GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh, GHSA-w3gc-668g-rf8f) and `ws` 8.23.1 (high: GHSA-37g9-w4hg-h9qr). Only `package-lock.json` changes. (Upstream merged the same bumps as vitalio-sh/thunderbird-cli#57 and #58.)
- `tb attachment-download --all` now strips directory parts and unsafe characters from attachment names before writing, so a crafted name such as `../../.bashrc` can no longer write outside `--output-dir`. Unnamed attachments are saved as `attachment-<partName>`. Idea from DreatNU-oss/thunderbird-cli `651d9f1` (reimplemented, not copied).
- The CLI and MCP server check every message, account and contact ID before putting it into a bridge request path. An ID such as `1/../../compose` (for example from a prompt-injected model) used to be resolved by `fetch()` into a different bridge route; it now fails with `INVALID_ARGS` and nothing is sent. `api()` also rejects any path with `.`/`..` segments or backslashes, including percent-encoded ones. Covered by `npm run test:path-ids`. Idea from FernDragonborn/thunderbird-cli `ac402d3` (vitalio-sh/thunderbird-cli#38; reimplemented, not copied).

### Docs
- `docs/upstream-tracking.md`: watermark and triage ledger for the weekly upstream & forks scan (ODIAA-2402).

## [1.3.0] — 2026-09-28

Needs add-on 2.4.0 for the calendar, task and Fast Actions commands. Until ATN finishes its manual review of 2.4.0 (required for Experiment APIs), this release attaches the signed 2.1.0 XPI plus an unsigned 2.4.0 build. The email, contacts and notes commands work with either.

### Security
- New `calendarWrite` and `tasksWrite` access switches, both default `false` and failing closed, gate every calendar-event and task write. See [docs/ACCESS-CONTROL.md](docs/ACCESS-CONTROL.md).

### Added
- Calendars and events: `tb calendar list|events|create|update|delete|clashes` and MCP `calendar_list`/`calendar_events`/`calendar_event_create`/`calendar_event_update`/`calendar_event_delete`/`calendar_clashes`, backed by vendored `calendar_calendars` and events-only `calendar_items` Experiment APIs (see [docs/decisions/calendar-backend.md](docs/decisions/calendar-backend.md)). Clash detection across calendars is a pure function (`extension/src/calendar-clash.js`). Writes are gated by `calendarWrite`. (ODIAA-2328)
- Tasks: `tb tasks list|create|update` and MCP `task_list`/`task_create`/`task_update` through a vendored `calendar_tasks` Experiment API, with writes gated by `tasksWrite`. `tb action-items <messageId>` (MCP `email_action_items`) turns an email body into a Markdown checklist with a deterministic (no LLM) extractor. (ODIAA-2329)
- Deterministic skills: `tb today`/`week`/`clashes`/`from` and MCP `skill_today`/`skill_week`/`skill_clashes`/`skill_from` render compact Markdown from existing read-only endpoints; CLI and MCP output are byte-identical. (ODIAA-2332)
- Fast Actions: one-click Email → Note / Task / Event / Contact (`tb email-to-note`/`email-to-task`/`email-to-event`/`email-to-contact`, matching MCP tools, and context-menu items in Thunderbird's message list/display). "Save to Notes" hands the message to a waiting `tb notes listen` / MCP `notes_listen_once`, and `tb address-books` / MCP `address_book_list` lists the address books `email-to-contact` can write to. `email-to-event` uses a new deterministic (no LLM) date/time/location parser (`extension/src/email-event-parse.js`) and falls back to a tentative draft event when it can't detect one. `email-to-contact` dedupes by sender email. Two new ungated routes (`GET /addressbooks`, `POST /messages/:id/event-draft`); no new access switch — writes are gated by the existing `tasksWrite`/`calendarWrite`/`contactsWrite` switches. (ODIAA-2333)
- **`tb notes transcribe <audioFile>`** / MCP `note_transcribe` — voice memo transcription into
  Notes. Local-first: at runtime it detects a locally-installed speech-to-text engine —
  [whisper.cpp](https://github.com/ggml-org/whisper.cpp) (`whisper-cli` on PATH, or
  `TB_WHISPER_CPP_BIN`; needs a model via `--model`/`TB_WHISPER_CPP_MODEL`) or
  [faster-whisper](https://github.com/SYSTRAN/faster-whisper)'s `whisper-ctranslate2` CLI wrapper
  (on PATH, or `TB_FASTER_WHISPER_BIN`) — and shells out to it; no audio or text ever leaves the
  machine, and no API key is read. Absence of either engine is a clean `NO_ENGINE` error with
  install hints, not a stack trace. The transcript is saved as a note with the source audio
  filename and engine used recorded in front matter (`source`, `engine`). No cloud STT provider
  is implemented — that's a separate vendor/stack decision requiring its own sign-off before any
  network path ships (see the ODIAA-2331 PR for the option A vs B trade-off). Tested against a
  stubbed engine (`test/fixtures/stub-*.mjs`). (ODIAA-2331)

### Changed
- Extension 2.4.0 declares `strict_max_version: "156.*"`. ATN requires a max version for any add-on with Experiment APIs, so each new Thunderbird major needs a manifest bump and re-signing. Signing also waits for ATN's manual review.
- Release and sign-xpi workflows build on Node 22 (was Node 20, past end of life). The package still declares `engines.node >= 18`.

## [1.2.1] — 2026-09-27

### Changed
- npm releases are published with trusted publishing (OIDC) and provenance; the release workflow no longer reads an `NPM_TOKEN` secret. No code changes: the CLI, bridge and MCP server are identical to 1.2.0, and the attached add-on is still the signed 2.1.0 XPI (ID `thunderbird-cli-enhanced@odience.net`).

## [1.2.0] — 2026-09-27

First release of the fork on npm as `@odience-network/thunderbird-cli-enhanced`.

### Security
- Message and folder deletion are now **disabled by default** by a build-time add-on access policy (`delete`, `folderDelete`, both `false`). Delete routes return `FORBIDDEN` before any side effect, and the `messagesDelete` permission is only requested when `delete` is enabled. Re-enable with `npm run build:xpi -- --access-config access.local.json` — see [docs/ACCESS-CONTROL.md](docs/ACCESS-CONTROL.md). `GET /access` reports the loaded policy. Moving to Trash is unaffected.
- The build-time access policy now covers every write/send route, not just deletion: `downloadAttachments`, `compose`, `send`, `move`, `copy`, `archive`, `mark`, `tag`, `tagCreate`, `folderCreate`, `folderRename` (all default `true`, unchanged behavior for existing installs), alongside the existing `delete`/`folderDelete` (default `false`). A route with no policy classification is refused (deny-by-default) instead of silently allowed. New `tb access` command and bridge `FORBIDDEN` → HTTP 403 mapping. See [docs/ACCESS-CONTROL.md](docs/ACCESS-CONTROL.md).

### Changed
- MCP registry metadata moves to the fork's namespace: `server.json` and `package.json` `mcpName` are `io.github.odience-network/thunderbird-cli-enhanced`, and the npm identifier is `@odience-network/thunderbird-cli-enhanced`. The Dockerfile installs the scoped package.
- The extension's add-on ID is now `thunderbird-cli-enhanced@odience.net` (was `thunderbird-ai@extension`,
  which belongs to the upstream author's addons.thunderbird.net account and can't be signed by this fork).
  Thunderbird treats it as a separate add-on: remove the old "Thunderbird AI Bridge" before installing.
- The extension is renamed "Thunderbird CLI Enhanced" (was "Thunderbird AI Bridge"), and `npm run build:xpi`
  now writes `dist/thunderbird-cli-enhanced-<version>.xpi`. The signed 2.1.0 XPI predates the rename.
- `tb delete` (to trash) and `tb archive` now mark messages read by default before refiling,
  preventing unread clutter in Trash/Archive. Use `--keep-unread` (CLI) / `keepUnread` (MCP
  `email_archive`) to preserve the old behavior.

### Added
- **npm package `@odience-network/thunderbird-cli-enhanced`** — one package with all three commands (`tb`, `tb-bridge`, `tb-mcp`): `npm i -g @odience-network/thunderbird-cli-enhanced`, or `npx -y -p @odience-network/thunderbird-cli-enhanced tb-mcp` in an MCP client config. The `cli/`, `bridge/` and `mcp/` workspaces are now `private` so nothing is published under upstream's unscoped names. The release workflow publishes it on `v*` tags after the tests, with npm provenance (see [docs/RELEASING.md](docs/RELEASING.md)). Migrating from upstream's `thunderbird-cli*` packages: uninstall them first, they install the same command names ([docs/SETUP.md](docs/SETUP.md#migrating-from-upstream-thunderbird-cli)).
- `tb-bridge --help` / `--version` and `tb-mcp --help` / `--version`.
- `npm run test:pack` (also in CI) checks the `npm pack` file list (no tests, extension sources, XPIs, `node_modules` or secrets), that the workspaces stay private, and that versions and MCP registry names agree; `npm run test:pack-smoke` installs the packed tarball into a temp prefix and runs all three bins, including an MCP `initialize` + `tools/list`.
- **Notes** — a local Markdown workspace, independent of any Thunderbird account or mailbox. Plain
  `.md` files (optional `---` front matter for title/created/source) live in `notesDir`
  (config key or `TB_NOTES_DIR`, default `~/.config/thunderbird-cli/notes`); filenames are
  checked against a charset allowlist and re-verified for path-traversal containment. `tb notes
  list|read|save|append|delete|search|to-draft`, matching MCP tools `note_list`/`note_read`
  ("Use as Context")/`note_save`/`note_append` ("Save to Notes")/`note_to_draft`, and notes are
  also exposed as MCP resources (`note://<name>`, `text/markdown`). `note_to_draft`/`tb notes
  to-draft` renders a note's Markdown to sanitized HTML and opens it via the same `/compose`
  route as `email_compose` — gated by the same `compose` access-policy switch, never a `send`
  mode. Rendering uses [`marked`](https://www.npmjs.com/package/marked) (small, zero-dependency,
  actively maintained) and sanitizes with
  [`sanitize-html`](https://www.npmjs.com/package/sanitize-html) (parser-driven, not regex-based)
  before the HTML ever reaches an email draft.
- `--from <identityId>` on `tb forward` (`from` on MCP `email_forward`); `--from` on reply/forward may now name an identity from any account (unknown identities are still rejected).
- `--subject <text>` on `tb reply` (`subject` on MCP `email_reply`).
- `npm run test:draft` — draft-routing regression suite (identity resolution, cross-account `--from`, Gmail dual-drafts warning, unconfirmed-save errors, reply subject/quote/HTML handling), also part of `test:extension`.
- **`tb edit <messageId>`** — edit an existing draft in place (to/cc/bcc/subject/body/from/priority) with `--draft`/`--open`/`--send` modes
- **`email_edit` MCP tool** — same capability for agents; returns `messageId` + `previousMessageId` (IMAP may reassign draft IDs on save)
- Extension route `POST /compose/edit` using `compose.beginNew` + `setComposeDetails` + `saveMessage`, gated by the same `compose`/`send` access policy switches as `POST /compose` (see [docs/ACCESS-CONTROL.md](docs/ACCESS-CONTROL.md))
- **`tb extension-reload`** — reloads the Thunderbird extension and waits for it to reconnect. The extension sends an `extension-ready` beacon event on every connect, buffered and long-pollable via the new `GET /bridge/events` endpoint. Extension route `POST /extension/reload` is ungated (`UNGATED_POST`, no mail-data access, comparable to `/sync`); `/bridge/events` is bridge-local like `/bridge/status` and needs no access-control classification.
- **`--output-version 2`** (or `TB_OUTPUT_VERSION=2`), opt-in: table on a TTY and compact JSON when piped,
  no `{ok, data}` envelope, nulls stripped, short field presets for `search`/`list`/`recent`, local-time
  dates. `--envelope`, `--verbose`, `--fields full`, `--utc` and `--pretty` restore the v1 pieces. The v1
  envelope stays the default.
- Extension icons and a toolbar connection-status indicator.
- `--keep-unread` on `tb delete` and `tb archive` (`keepUnread` on MCP `email_archive`) — keep
  the unread state instead of marking read before refiling.
- `tb reply` / `tb forward` and MCP `email_reply` / `email_forward` now append the earlier
  thread (resolved the same way as `tb thread`, oldest first, quoted `>` style) below the body.
  On by default; opt out with `--no-history` / `includeHistory: false`.
- Signed-release pipeline: `npm run sign:xpi` signs the built XPI through the
  addons.thunderbird.net API and saves it to `dist/releases/`; the `sign-xpi` workflow runs
  build → lint → test → sign → commit when the extension version changes on `main`.
  `npm run verify` (build, `node --check` + addons-linter, all test suites) is the local
  equivalent, wired as an opt-in pre-push hook via `git config core.hooksPath .githooks`.
  ATN approves files rather than embedding a `META-INF/` signature, so `sign:xpi` waits for
  ATN approval and checks the download against ATN's published sha256.

### Fixed
- `tb-bridge` run through a symlink (the bin of an `npm i -g` / `npm link` install) exited silently without starting: the run-directly check compared the symlink path with the module's real path. It now resolves symlinks first.
- **`tb forward` (and `/compose` without `--from`) could file the draft into the wrong account.** Forward composed without an `identityId`, so Thunderbird fell back to the global default identity and filed the draft into *that* account's Drafts. Forward now resolves the identity from the source message's account, the same way reply already did.
- `compose`/`reply`/`forward` in draft mode now **confirm the draft was written** and error instead of reporting `draft_saved` when Thunderbird returns no saved message. The response carries the draft's `messageId` and the `folder` it landed in.
- A draft filed outside the account's real drafts folder — e.g. a Gmail account's bare `/Drafts` instead of `/[Gmail]/Drafts` — is reported with a `warning` naming both folders. It is deliberately **not** relocated: moving between a Gmail account's two drafts folders aborts server-side (NS error 0x80550021) and renumbers the message. Placement is judged against the *composing identity's* account, so a deliberate cross-account `--from` does not raise a false warning.
- `tb reply` into an HTML compose window no longer drops the reply text (it was written to `plainTextBody`, which HTML windows ignore); it is now inserted above the generated HTML quote. A generated subject missing its `Re:` prefix gets one, never doubled.
- Search tag and size filters are applied by Thunderbird before the result limit, so
  matching messages beyond the first unfiltered batch are not missed.
- Limited message collection checks for an additional matching message before reporting
  `hasMore`, including when truncating within the final page, and releases unfinished
  message lists.
- `tb reply` / `email_reply` now preserve Thunderbird's native reply relationship and
  generated quotation/signature instead of replacing the whole compose body with plain text.
  When the identity doesn't quote by default, a deterministic plain-text quotation is added.
- Reply identity is inferred from the original message's account and addressed recipients,
  with explicit override via `tb reply --from <identityId>` / MCP `email_reply.from`.
- Reply results expose `identityId`, `type`, `relatedMessageId`, and `quotedOriginal` for
  verification.
- `tb attachment-download` infers a file extension from the attachment's content type when
  saving without an explicit output filename, instead of writing an extensionless file.
- `tb search` / `email_search` with a plain query (no `subject`/`from` filter) now searches
  across message body, subject, and author with OR semantics, instead of body only.
- `tb search` / `email_search` with an empty or omitted query and at least one other filter
  no longer errors.
- `tb compose` / `tb reply` / `tb forward` `--to`/`--cc`/`--bcc` now split comma-separated
  addresses into separate recipients instead of putting them all in one recipient field.
- **`tb list` on large folders** — server-side sort via `messages.list({ sortType, sortOrder })` (TB 148+); was fetching all pages to sort in JS (timeout on 50k messages → 1.3s)
- **`tb list --unread` / `--flagged`** — now uses `messages.query({ unread: true })` for server-side filtering (was iterating all pages client-side: 20s → 0.5s on 50k messages)
- **`tb search` general query** — replaced 3-parallel-query OR (body+subject+author) with single `fullText` query; ~33% faster and far less resource-intensive
- **Search latency** — reduced `autoPaginationTimeout` from 1000ms default to 200ms on all `messages.query()` calls, cutting ~800ms per low-result query
- **`tb list` default sort** — now defaults to date-descending (was unsorted ascending)
- `npm run lint` and `npm run sign:xpi` looked for the pre-rename `dist/thunderbird-cli-<version>.xpi`,
  so lint failed after a clean build and the `sign-xpi` workflow failed on the rename commit.
- `npm run build:diagrams` finds archify in `.agents/skills/` too, where `npx skills experimental_install`
  restores it.

### Documentation
- Docs now describe this fork (`odience-network/thunderbird-cli-enhanced`): repointed badges, links and clone URLs; install from source via `setup.sh` / `setup.ps1` (the upstream npm packages don't carry fork changes); README "Why this fork" table and Acknowledgements for upstream and each integrated fork.
- Five [archify](https://github.com/tt-a1i/archify) diagrams in `docs/diagrams/` (architecture, search sequence, access control, release workflow, roadmap), each as JSON IR, interactive HTML and light/dark PNG; rebuilt with `npm run build:diagrams` (see CONTRIBUTING.md).
- `npm run test:docs` (also in CI): every `tb` command and flag from `tb --help` must be in `docs/COMMANDS.md`, README/COMMANDS examples may only use real commands and flags, and every diagram must have its HTML and PNGs.
- Counts corrected to 41 CLI commands (including `extension-reload`) and 13 MCP tools; missing flags added to `docs/COMMANDS.md` (`thread --headers`, `compose --header`, `reply --html`, `bulk` filters and `-l`, `contacts-search`).
- SECURITY.md marks which defenses are enforced and which are design only; the companion skill no longer claims `email_read` returns junk scores, SPF/DKIM or contact status, or that hidden HTML is stripped.

## [1.1.0] — 2026-09-14

npm packages `thunderbird-cli`, `thunderbird-cli-bridge`, `thunderbird-cli-mcp` 1.1.0; Thunderbird extension 2.1.0.

### Security
- Bridge rejects requests from web pages in the user's browser: HTTP `Origin` outside `TB_BRIDGE_CORS_ORIGINS`, non-local `Host` headers (DNS rebinding; extend with `TB_BRIDGE_ALLOWED_HOSTS`), and WebSocket handshakes from web origins that could take over the extension slot. Previously a page could blindly `POST /compose` with `send: true`.
- Optional `TB_AUTH_TOKEN` enforcement on the bridge HTTP listener (#21).
- Dependencies patched for all open Dependabot alerts: ws 8.21.3, adm-zip 0.6.1, hono 4.13.7, @hono/node-server 1.19.17, fast-uri 3.1.7, qs 6.16.0, body-parser 2.3.0, ip-address 10.7.0, express-rate-limit 8.7.0.

### Fixed
- `tb thread` returned an empty thread: headers are now parsed from the raw message and Message-IDs queried without angle brackets (#4). Replies matched only by subject are labelled `threadMatch: "subject"`.
- `tb recent --account` and `--unread` were ignored by the extension (#4).

### Changed
- Extension reconnects with backoff (3s → 15s cap) and immediately on return from idle; bridge drops unresponsive extension sockets via ping/pong (#20). Extension now requests the `idle` permission.
- `read-batch`, bulk tag/fetch, folder fetch and thread lookups run with bounded parallelism; attachment base64 encoding is chunked (#20).
- MCP `email_search` accepts filters without a text query (#20).
- `tb health` / `GET /health` reports the loaded extension's real version instead of a fixed "2.0.0".
- Bridge explains a port already in use at startup instead of crashing.

## [1.0.2] — 2026-04-18

### Added
- `server.json` at repo root, enabling submission to the Official MCP Registry (`io.github.vitalio-sh/thunderbird-cli`).
- `mcpName` field in `mcp/package.json` — required by the MCP Registry to match an npm package to a server entry.

### Changed
- npm `keywords` expanded from 6–7 per package to the full 18-item discovery set per DISTRIBUTION-PLAN §2.2 (adds `mcp-server`, `anthropic`, `email-client`, `smtp`, `ai-agent`, `ai-tools`, `agentic`, `automation`, `localhost`, `privacy`).

### No runtime changes
Metadata-only release. No code changes since 1.0.1.

## [1.0.1] — 2026-04-08

### Fixed
- **Bridge timeout was hardcoded at 30s**, causing SMTP send operations to fail silently when delivery took longer (typical for Migadu, Protonmail, and other providers with strict outbound checks).
- Bridge now defaults to **120 seconds** and is fully configurable.

### Added
- `TB_BRIDGE_TIMEOUT` environment variable on the bridge daemon (default: 120000 ms)
- `X-TB-Timeout` HTTP header for per-request override
- CLI and MCP HTTP clients now propagate their `--timeout` value to the bridge via the new header
- `defaultTimeoutMs` field in `/bridge/status` response (so clients can introspect)
- Automated GitHub Release workflow (attaches signed XPI to version tags) — added in 1.0.0 dev cycle
- `npm run build:xpi` build script for cross-platform XPI packaging — added in 1.0.0 dev cycle
- Demo GIF recording instructions in `assets/README.md` — added in 1.0.0 dev cycle

## [1.0.0] — 2026-04-08

Initial public release. First stable version after live-testing against 22 real Thunderbird accounts with 249,000+ messages.

### Added

**Thunderbird WebExtension**
- Pure WebExtension 2.0, no Experiment APIs
- Compatible with Thunderbird 128+ (ESR through latest)
- 43 route handlers using `messenger.*` APIs
- Auto-reconnect WebSocket client (3s retry)
- Signed and approved on addons.thunderbird.net for self-distribution

**Bridge daemon (`bridge/`)**
- Stateless HTTP↔WebSocket proxy
- HTTP server on `127.0.0.1:7700`
- WebSocket server on `127.0.0.1:7701`
- Request/response correlation via UUIDs
- 30-second default timeout, configurable

**CLI (`cli/`) — 38 commands** (39 as of Unreleased: +`edit`)
- **Connection:** `health`, `bridge-status`
- **Accounts:** `accounts`, `account`, `identities`
- **Folders:** `folders` (with `--all`), `folder-info`, `folder-create`, `folder-rename`, `folder-delete`
- **Stats:** `stats` (with `--folders`)
- **Search:** `search` with 15 filter options (`--from`, `--to`, `--subject`, `--unread`, `--flagged`, `--tag`, `--since`/`--until` with relative dates, `--has-attachment`, `--size-min`/`--size-max`, `--include-junk`)
- **List:** `list` with `--sort`, `--sort-order`, `--offset`, `--unread`, `--flagged`
- **Read:** `read` with 5 modes (default, `--headers`, `--full`, `--raw`, `--body-only`, `--check-download`), `read-batch`, `thread`
- **Recent:** `recent` with `--hours`, `--account`, `--unread`
- **Actions:** `move`, `copy`, `delete` (with `--permanent --confirm`), `archive`, `mark` (batch)
- **Tags:** `tags`, `tag` (add/remove), `tag-create`
- **Compose:** `compose`, `reply`, `forward` — all with `--draft`/`--open`/`--send` modes, `--body-file`, `--html`, `--from`, `--priority`
- **Attachments:** `attachments` (list), `attachment-download` (single + `--all`)
- **Fetch/sync:** `fetch`, `download-status`, `sync`, `sync-status`
- **Contacts:** `contacts`, `contacts-search`, `contact`
- **Bulk:** `mark-read`, `move`, `delete`, `tag`, `fetch` — all with filters (`--older-than`, `--from`, `--subject`)

**Output system**
- Standard JSON envelope: `{ok: true, data: ...}` / `{ok: false, error: ..., code: ...}`
- Global `--fields <csv>` for field selection (token optimization)
- Global `--compact` to strip null values
- Global `--max-body <chars>` for body truncation
- Global `--timeout <ms>` for request timeout
- Formats: `json` (default, pretty), `compact`, `table`

**MCP server (`mcp/`) — 12 tools for Claude Desktop** (13 as of Unreleased: +`email_edit`)
- `email_stats`, `email_search`, `email_list`, `email_read`, `email_thread`
- `email_compose`, `email_reply`, `email_forward` (all default to draft)
- `email_mark`, `email_archive`, `email_attachments`, `email_folders`
- Stdio transport via `@modelcontextprotocol/sdk`
- Safe defaults — destructive operations gated behind explicit flags
- Reuses CLI HTTP client, no code duplication

**Security**
- All traffic localhost-only (`127.0.0.1`)
- No credentials leave the machine — Thunderbird handles all IMAP/SMTP
- `--confirm` required for permanent delete, folder delete, bulk delete
- Search excludes junk by default
- Prompt injection defenses documented in `SECURITY.md`

**Testing**
- 46 CLI/bridge integration tests (mock bridge + extension, in-process)
- 34 MCP server integration tests (spawns server, sends JSON-RPC over stdio)
- 80 total tests, all passing
- Live-tested against 22 accounts, 249,203 messages, 86,825 unread
- GitHub Actions CI on Node 20 and 22

**Documentation**
- `README.md` — project overview, quick start, full command reference
- `docs/SETUP.md` — installation guide (signed XPI + temporary add-on paths)
- `docs/CLAUDE.md` — AI agent usage guide with security rules
- `mcp/README.md` — Claude Desktop integration guide
- `SPEC.md` — full technical specification
- `SECURITY.md` — threat model, 8 CLI defenses, 7 agent patterns
- `CONTRIBUTING.md` — dev guide, code style, PR process
- `ROADMAP.md` — release roadmap and decision log *(in `/workspace/docs/`)*
- Issue templates (bug report, feature request)
