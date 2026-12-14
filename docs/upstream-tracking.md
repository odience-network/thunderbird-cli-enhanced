# Upstream & forks tracking

State for the weekly upstream & forks scan (ODIAA-2402, scope set by the board on ODIAA-2338).
Each run reads this file first, so nothing gets triaged twice, and updates it in that week's PR.

Rules: read-only on upstream and forks (no PRs, issues, comments or reactions there). Never
copy fork code. Reimplement from the idea and credit it ("idea from `<owner>/<repo>` `<sha>`").
Low-risk fixes (bugs, compatibility, docs) become PRs here. New features, access-policy or
security changes, and anything under `extension/` become backlog issues. Extension changes are
batched into one add-on version and one ATN manual review.

## Watermark

Last run: **2026-12-14** (ODIAA-3144). Previous: 2026-12-07 (ODIAA-3077), 2026-11-30 (ODIAA-3001), 2026-11-23 (ODIAA-2938), 2026-11-16 (ODIAA-2850), 2026-11-09 (ODIAA-2762), 2026-11-02 (ODIAA-2682), 2026-10-26 (ODIAA-2614), 2026-10-19 (ODIAA-2541), 2026-10-12 (ODIAA-2491), 2026-10-05 (ODIAA-2402, first run).

Upstream `vitalio-sh/thunderbird-cli` `main`: **`ee7a0a1`** (2026-12-03). Before that `ac19bd4` (2026-11-12) and `465613d` (our baseline).
Other upstream heads: `fix/1.1.1` `27b8c70` and `integrate/open-prs` `c5e5d02` (both merged into `main`).
The Dependabot PRs #31–#35, #37, #39 and #41 and the fork PRs #26, #27, #38 and #40 were merged or closed on 2026-11-12.
PRs #50, #51, #54, #55 and #56 were merged and #57/#58 (Dependabot) closed on 2026-12-03; issues #52 and #53 closed. r3vs PRs #59 and #60 were closed unmerged on 2026-12-06 (head fork deleted). No open upstream PRs or issues as of 2026-12-07. On 2026-12-14 reinhardullrich opened PRs #61–#64 (all open); `main` unchanged at `ee7a0a1`.
Latest upstream release: `v1.3.0` (2026-12-03, add-on 2.3.0). Before that: `v1.2.0` (2026-11-12, add-on 2.2.0) and `v1.1.1` (same day, add-on 2.1.1).

Thunderbird: release 161.0, beta 162.0b4, ESR 153.8.0esr. Our
`strict_max_version` is `156.*` (see ODIAA-2403). webext-experiments `calendar/`: latest commit `b094c85` (2026-11-20); our pin is still `b7f7cb3`. No new `calendar/` commit as of 2026-12-14.

Forks (19), last-seen head per branch with commits ahead of upstream `main`:

| Fork | Branch | Ahead | Last-seen SHA |
|---|---|---|---|
| bfg1981 | main | 6 | `35239e1` |
| bfg1981 | feat/reply-recipient-control | 2 | `3980c82` |
| bfg1981 | feat/reply-threading-identity-quoting | 1 | `56f9118` |
| bfg1981 | feat/security-dependency-updates | 1 | `eb742b6` |
| bfg1981 | fix/1.1.1 | 6 | `27b8c70` (= upstream PR #26) |
| broadaxe | main | 8 | `c37c772` |
| broadaxe | bridge-auth-hardening | 2 | `41ed108` |
| ph-fritsch | fix/reply-identity-and-sort-pagination | 1 | `e399149` |
| DreatNU-oss | meu | 52 | `66fe35e` |
| inrainbws | main | 11 | `dfaadd1` |
| jctots | fix/bridge-auth-token | 1 | `ba56442` |
| le-dawg | main | 3 | `d6c7a1c` (rebased on upstream `main` 2026-12-04; was `777d58a`) |
| reinhardullrich | main | 13 | `baf6109` (was `8cf32b9`) |
| reinhardullrich | fix/upstream-mail-edge-cases | 1 | `d6acafe` (= upstream PR #61) |
| reinhardullrich | feat/upstream-reply-controls | 2 | `32f822e` (= upstream PR #62) |
| reinhardullrich | feat/upstream-mailbox-write-block | 2 | `3d39dfe` (= upstream PR #63) |
| reinhardullrich | feat/upstream-bridge-pairing | 2 | `03abf2e` (= upstream PR #64) |
| reinhardullrich | fix/reply-quoted-images | 3 | `612b9a0` (merged upstream as PR #50) |
| reinhardullrich | feat/optional-inline-forwarding | 7 | `0221513` (merged upstream as PR #51) |
| detrax | fix/search-newest-first | 1 | `5fa4b47` (merged upstream as PR #54) |
| dboeckenhoff | main | 10 | `9dca29e` |
| dboeckenhoff | feat/reply-cc | 9 | `9828747` |
| dboeckenhoff | feat/compose-attachments | 7 | `8b203ad` |
| dboeckenhoff | feat/send-draft | 11 | `e354ce4` |
| dboeckenhoff | fix/bridge-auth | 12 | `b398772` (= `feat/send-draft` + 1) |
| marcreynolds | security/bridge-hardening | 2 | `43b5c17` |
| KaiSingL | main | 30 | `0925f04` (was `0b3a5d7`) |
| helios57 | hardening | 16 | `75c6a6c` (first 6 = upstream PR #26) |
| helios57 | main | 18 | `97dfe94` |
| helios57 | feat/drafts-and-attachments | 17 | `ba1fe9a` (= `main` minus `97dfe94`) |
| FernDragonborn | personal-build-1.1 | 4 | `0e6499e` (same changes as `harden-bridge-paths`) |

No unique commits: mikepage, FernDragonborn `main` and `harden-bridge-paths` (`2a5d110`, merged upstream as PR #38), stutiredboy (new
2026-10-20, `main` = upstream `465613d`), spenserhale (`main` = upstream `ac19bd4`; first listed 2026-12-07), Kppro and nump-ia (first listed 2026-12-14; `main` = upstream `ee7a0a1`, other nump-ia branches = upstream branches), and the `main` of ph-fritsch, DreatNU-oss, jctots and marcreynolds. Dependabot branches on forks are
ignored, because our own `npm audit` covers dependencies.

Our repo `odience-network/thunderbird-cli-enhanced`: no issues and no forks as of 2026-12-14 (only our own PRs; #41 still open).
PRs #36–#40 were merged into `main` on 2026-11-09 with board approval (ODIAA-2762); no tag or release.

## Triage ledger

Decision values: adopted PR #N, backlog ODIAA-N, rejected (reason), already in main, deferred.

### Seeded from docs/PLAN.md §3/§5 (fork integration, ODIAA-2304)

| Source | Ref | Summary | Decision |
|---|---|---|---|
| jctots | `ba56442` | Enforce `TB_AUTH_TOKEN` on bridge HTTP | already in main (upstream PR #25) |
| bfg1981 | `56f9118` | Preserve reply identity and quoted body | adopted PR #1 |
| bfg1981 | `eb742b6` | Dependency security updates | already in main (newer versions) |
| bfg1981 | `3980c82` | Native reply recipient control (`recipient-control.js`) | deferred: feature touching `extension/`, next extension batch |
| dboeckenhoff | `0a6c974` and 4 others | `--account` filter on `/recent`, accountId in `collectMessages` | already in main |
| inrainbws | `6349728`, `5b55c3e` | Auto-append history on reply/forward; angle-bracket thread fix | adopted PR #3 (hand-adapted) |
| reinhardullrich | `dace9b9` | Filter before limit, accurate `hasMore` | adopted PR #2 |
| reinhardullrich | `b5b7714` | Remove delete capabilities | adopted PR #4, modified: gated by `delete`/`folderDelete` (default off) |
| reinhardullrich | `93178cb` | Configurable access policy | adopted ODIAA-2311 (classification logic only) |
| reinhardullrich | `0b169db` | CLI-only install consolidation | deferred |
| reinhardullrich | `720ff9b` | Bridge hardening and mail-status | deferred: check overlap with PR #25 browser defense |
| reinhardullrich | `db5ca49` | Calendar versions for private builds (docs) | rejected: covered by `docs/decisions/calendar-backend.md` |
| reinhardullrich | `879d596` | Keep fork development on main (docs) | rejected: fork-internal process |
| le-dawg | `9058023`, `260f99a`, `8241c7a`, `b944a49` and others | IPC queue, folder-info cache, energy audit, live smoke tests | adopted ODIAA-2312 / PR #8 (partly); rest rejected as duplicate, see PLAN.md §3 |
| KaiSingL | 28 commits | Setup scripts, search, `tb edit`, `--keep-unread`, output v2, auto-start, reload | adopted PRs #9–#17, #19 (see PLAN.md §3) |
| KaiSingL | `4d0d0e9` | README repositioning (AI-agent-first → CLI-first) | deferred: product-positioning call |

### 2026-10-05

| Source | Ref | Summary | Decision |
|---|---|---|---|
| upstream | issue #30 | MCP `from` needs an identity ID, but no MCP tool lists them | adopted (this PR): `from` accepts an identity's email address |
| upstream | issue #29 | `tb reply --html` ignored (CLI and add-on force plain text) | backlog ODIAA-2403 (extension batch) |
| upstream | issue #15, PR #26 `7fb07cf` | List truncated before sorting | backlog ODIAA-2403: our unread/flagged branch still truncates first; TB 148+ unfiltered path is fine |
| upstream | issue #28 | Timestamps appear to be UTC | rejected: ISO 8601 with `Z` is explicit UTC; `--output-version 2` renders local time (`--utc` opt-out) |
| upstream | issue #18 | Per-account allowlist | backlog ODIAA-2406 (access-policy feature) |
| upstream | issue #22, PR #26 `67723c2` | New WS connection takes over the live extension slot | backlog ODIAA-2404 (bridge security; our `bridge.js` is affected) |
| upstream | PR #26 `dd95a6a` | Full-text index search; timeouts carry `TIMEOUT` | already in main (fullText, PR #14); `TIMEOUT` code check folded into ODIAA-2403 |
| upstream | PR #26 `e7312f3` | Tag writes in MCP `email_mark` | backlog ODIAA-2405 |
| upstream | PR #26 `a520ebf` | Stop claiming the XPI is Mozilla-signed | rejected: our 2.1.0 XPI is ATN-signed and 2.4.0 is documented as pending review |
| upstream | PR #27 | reinhardullrich fixes + access-control proposal | already in main (same commits as reinhardullrich `main`, above) |
| DreatNU-oss | `651d9f1` | Attachment download escapes the output folder | adopted PR #36 (`tb attachment-download --all` path sanitising) |
| DreatNU-oss | `6281fbb` | `setsid` missing on macOS | rejected: we spawn the bridge with Node `detached`, no `setsid` |
| DreatNU-oss | `08bc171`, `bf0f9dd`, `2510fd7` | Remove send/delete; bridge token + CORS; dependency alerts | already in main (`send`/`delete` switches, bridge auth, `npm audit` clean) |
| DreatNU-oss | 11 others | Portuguese docs, personal mailbox triage rules and schedules | rejected: personal deployment, not product |
| dboeckenhoff | `b784183` | Compose `--attach` files, repeated `--header` | backlog ODIAA-2407 |
| ph-fritsch | `e399149` | Reply identity, quoted body, sorted-list pagination | already in main (PR #1, PR #14); unread/flagged sort in ODIAA-2403 |
| broadaxe | `636235a`, `41ed108` | Bearer auth, no CORS, WS origin check | already in main (stricter: timing-safe auth, CORS allowlist, Host check) |
| marcreynolds | `43b5c17`, `dc4fa05` | Bridge transport hardening | already in main (PR #25 browser defense and bridge auth) |
| Thunderbird | 157.0.1 release | Above our `strict_max_version` `156.*` | backlog ODIAA-2403 (extension batch, top item) |

### 2026-10-12

| Source | Ref | Summary | Decision |
|---|---|---|---|
| upstream | `main`, releases, issues, PRs | No change since 2026-10-05 (`main` `465613d`, last activity 2026-09-29) | nothing new |
| upstream | PR #26 `dd95a6a` (`TIMEOUT` part) | Bridge timeouts come back as 500 with no code | adopted PR #38 (bridge-only, so moved out of ODIAA-2403) |
| broadaxe | `1b07d17`…`e895b20` (6 commits) | Teams notifications, `fedtest.yml` workflow, `decode_jwt.sh` | rejected: personal CI, not product |
| Thunderbird | 158.0b5 | 158 release due about 2026-10-27; ODIAA-2403 should target `158.*` or later | backlog ODIAA-2403 (comment added) |
| static9/thunderbird-mcp | idea | Reply/forward quoting that Gmail collapses | deferred: `extension/` change, consider with the #29 reply work in ODIAA-2403 |
| emercons/thundersend-mcp | idea | Compose-only server (least privilege) | already in main (access switches; `contactsWrite`, `calendarWrite`, `tasksWrite`, `delete`, `folderDelete` default off) |

### 2026-10-19

| Source | Ref | Summary | Decision |
|---|---|---|---|
| upstream | `main`, releases, issues #1–#30 | No change since 2026-10-12 (`main` `465613d`) | nothing new |
| upstream | PR #31 `0467f53` (Dependabot) | `proxy-addr` 2.0.8, critical CVE (GHSA-jqcg-44mw-7w3h); our lockfile had 2.0.7 | adopted PR #39 (`npm audit fix`, which also clears 4 other findings in our tree) |
| broadaxe | `fc59337`, `c37c772` | `federated-send` and Adaptive Card workflows | rejected: personal CI, not product |
| other forks | — | No push since 2026-10-12 | nothing new |
| Thunderbird | 158.0 release, ESR 153.5.0esr | 158 shipped; ESR 140 is no longer listed | backlog ODIAA-2403 (comment: target `158.*` or later) |

### 2026-10-26

| Source | Ref | Summary | Decision |
|---|---|---|---|
| upstream | `main`, releases, issues | No change since 2026-10-19 (`main` `465613d`) | nothing new |
| upstream | PR #32 `ca02f56` (Dependabot) | `@modelcontextprotocol/sdk` 1.29.0 → 1.32.0 | already covered: PR #39 moves our lockfile to 1.32.1 |
| `npm audit` | new advisories | `sanitize-html` XSS bypasses (direct dependency; sanitises note HTML), `body-parser` (high), `fast-uri`, `hono` | adopted PR #39 (second lockfile refresh, `8f06b14`) |
| stutiredboy | `main` | New fork (2026-10-20), no commits ahead | nothing new |
| other forks | — | No push since 2026-10-19 | nothing new |
| TKasperczyk/thunderbird-mcp | v0.9.3, GHSA-85q9-f237-654v | Attachment reads followed `X-Mozilla-External-Attachment-URL` to local files or URLs | backlog ODIAA-2615 (live check; fix goes in the ODIAA-2403 batch) |
| Thunderbird | 158.0.1, ESR 153.5.1esr | Point releases; webext-experiments `calendar/` still `b7f7cb3` | backlog ODIAA-2403 (target `158.*` or later, unchanged) |

### 2026-11-02

| Source | Ref | Summary | Decision |
|---|---|---|---|
| upstream | `main`, releases, issues | No change since 2026-10-26 (`main` `465613d`) | nothing new |
| upstream | PRs #33–#35 (Dependabot) | `fast-uri` 3.1.9, `body-parser` 2.4.0, `ip-address` 10.7.5 | already covered: PR #39 has `fast-uri` 3.1.9 and `body-parser` 2.4.0; `ip-address` 10.7.4 has no open advisory |
| `npm audit` | GHSA-rmxm-3fg6-px4f | `@hono/node-server` (moderate, transitive via the MCP SDK) | adopted PR #39 (third lockfile refresh, `bd27d42`) |
| helios57 | `7c4661a` (part) | In-flight requests wait for the full timeout when the extension disconnects | adopted PR #38 (`6d39a1b`) |
| helios57 | `7c4661a` (part) | Request body cap; bridge reads its token from `config.json` | backlog ODIAA-2404 (comment) |
| helios57 | `7c4661a` (part) | Bridge-level `read`/`draft`/`organize`/`full` policy | rejected: our add-on enforces 16 finer switches; a second coarse policy would duplicate it |
| helios57 | `75c6a6c` | `Connection: keep-alive` so Windows `Connection: close` clients don't get a reset mid-response | deferred: not reproduced; noted on ODIAA-2404 for a Windows check |
| helios57 | `ff7d4ef` | Newest-first date-sliced search; native sorted `messages.list` | backlog ODIAA-2403 (comment, item 3) |
| helios57 | `d4746e5` | MCP `email_identities`/`email_recent`, tool annotations, HTML as text, download to file | backlog ODIAA-2683 |
| helios57 | `bb7791b`, `99ba773`, `7ba1962` | Partial search results within the time budget; cancel abandoned work | backlog ODIAA-2684 (extension batch) |
| helios57 | `bb8d2f2` | Collapse Gmail per-label copies of one message | backlog ODIAA-2685 (extension batch) |
| helios57 | `185481a` | Windows PowerShell setup, German guide | deferred: Windows setup script is a candidate; German guide rejected (we have no translated docs to keep in step) |
| helios57 | `7fb07cf`…`27b8c70` | Same commits as upstream PR #26 | already triaged (2026-10-05) |
| other forks | — | No push since 2026-10-26 | nothing new |
| Thunderbird | 159.0 release, ESR 153.6.0esr | Above our `strict_max_version` `156.*`; webext-experiments `calendar/` still `b7f7cb3` | backlog ODIAA-2403 (comment: target `159.*` or later) |

### 2026-11-09

| Source | Ref | Summary | Decision |
|---|---|---|---|
| upstream | `main`, releases | No change since 2026-11-02 (`main` `465613d`, release `v1.1.0`) | nothing new |
| upstream | PR #37 `65c2690` (Dependabot) | `zod` 4.3.6 → 4.6.7 | already covered: PR #39's lockfile has `zod` 4.6.7; `npm audit` clean |
| upstream | issue #36 | commonpost/thunderbird-mcp offers upstream a collaboration; says Thunderbird plans to stop running Experiment add-ons on Release | no action (read-only on upstream). The Experiment claim is unverified (developer.thunderbird.net says nothing); flagged on ODIAA-2403 because our calendar and tasks use Experiment APIs |
| FernDragonborn | `ac402d3` (upstream PR #38) | IDs from the model are spliced into bridge paths; `1/../../compose` reaches another route | adopted PR #40 (`pathId()` + central path check in the CLI and MCP clients) |
| FernDragonborn | `ebbf03f` (upstream PR #38) | `attachment-download --all` escapes `--output-dir` | already covered: PR #36 |
| FernDragonborn | `285b130` (upstream PR #38) | One WebSocket client per slot (409); body cap; cap on `X-TB-Timeout`; status from an error code | slot and body cap: backlog ODIAA-2404; `X-TB-Timeout` cap added to ODIAA-2404 (comment); error codes: PR #38 |
| FernDragonborn | `e942f70` (upstream PR #38) | SECURITY.md describes unbuilt defences as shipped; SKILL.md promises `junk_score`/`spf`/`dkim` | already in main (status banner and Status column in SECURITY.md; our SKILL.md doesn't promise those fields) |
| helios57 | `ba1fe9a`, `97dfe94` (part) | `messages.delete(ids, false)` follows the account setting and can delete for good; move to Trash explicitly | backlog ODIAA-2403 (comment; our `delete` switch is off by default) |
| helios57 | `ba1fe9a`, `97dfe94` (part) | Attach local files (base64, 20 MB cap); refuse to send with attachments if the add-on is too old to handle them | backlog ODIAA-2407 (comment) |
| helios57 | `ba1fe9a` (part) | Edit saved drafts | already in main (`tb edit`) |
| helios57 | `ba1fe9a`, `97dfe94` (part) | Windows `start-bridge.ps1` restart fixes | deferred (with the 2026-11-02 Windows setup item) |
| other forks | — | No push since 2026-11-02 | nothing new |
| Thunderbird | 160.0b5 | Release still 159.0, ESR 153.6.0esr; webext-experiments `calendar/` still `b7f7cb3` | backlog ODIAA-2403 (target `159.*` or later, unchanged) |

### 2026-11-16

| Source | Ref | Summary | Decision |
|---|---|---|---|
| upstream | `72c1dcf`, `bb52c01` (merged PRs #26, #38) | Same commits as PR #26 and FernDragonborn's PR #38 | already triaged (2026-10-05, 2026-11-09) |
| upstream | `04892ce`…`1c27a44`, `d1b85aa`, `28d2d04` (Dependabot) | `proxy-addr`, MCP SDK, `fast-uri`, `ip-address`, `body-parser`, `zod`, `@hono/node-server` 2.1.8, `hono` 4.13.18 | adopted (this PR): lockfile refresh to `hono` 4.13.18 and `@hono/node-server` 2.1.8 (7 moderate advisories); the rest already covered by PR #39 |
| upstream | `a0ae9f8` (bridge part) | Bridge decoded each body chunk separately (split UTF-8 characters); an aborted upload crashed the bridge | adopted (this PR) |
| upstream | `a0ae9f8` (CLI/MCP part), issue #53 | `--max-body`/`maxBody` cut only the text part, not HTML or raw | adopted (this PR) |
| upstream | `a0ae9f8` (CLI/MCP part) | Exit non-zero on HTTP-200 error payloads; Ajv argument checks in MCP; reject unknown bridge flags | deferred: check against ours next run (proportionate scope) |
| upstream | `a0ae9f8` (extension part) | Native tag/size query, thread continuation pages, `/sync` error, folder counts, body validation, reply quotation | backlog ODIAA-2403 (comment) |
| upstream | `66e7513` (issues #30, #28) | Identity by address; `dateLocal`; identities in `/stats` | identity: already in main (PR #37); `dateLocal`: backlog ODIAA-2403 (comment) |
| upstream | `d1735ae` (issue #23) | Attachments only from one user folder, by file name | backlog ODIAA-2407 (comment: adopt the model) |
| upstream | `4bbc831` (issue #18) | Per-account allowlist on an add-on options page | backlog ODIAA-2406 (comment) |
| upstream | `7fd19d4` | Direct send off by default, user opt-in in add-on options | backlog ODIAA-2851 (our `send` defaults on) |
| upstream | `ac19bd4`, `f47ab73` | Stored (uncompressed) XPI entries for byte-identical rebuilds | backlog ODIAA-2403 (comment: with the next XPI build) |
| upstream | issue #52 | `from` needs a full address; domain or part matches nothing | backlog ODIAA-2403 (comment; ours has the same split) |
| upstream | issue #36 | Closed | nothing new |
| reinhardullrich | `63d298d`, `247ffeb` (upstream PR #50) | Keep native reply quotation and inline images | backlog ODIAA-2403 (comment, with #29) |
| reinhardullrich | `4a08c03` (upstream PR #51) | Optional inline forwarding | deferred: new feature under `extension/` |
| reinhardullrich | `8cf32b9` | Search defaults, client errors, path validation, local dates | already covered: same ground as upstream `a0ae9f8`/`66e7513`, triaged above |
| dboeckenhoff | `8b203ad`, `3d55b5e` | Fork-only version numbers; merge of `b784183` | rejected: fork-internal (`b784183` already triaged) |
| other forks | — | No push since 2026-11-09 | nothing new |
| Thunderbird | 160.0 release, ESR 153.7.0esr | webext-experiments `calendar/` still `b7f7cb3` | backlog ODIAA-2403 (target `160.*` or later) |

### 2026-11-23

| Source | Ref | Summary | Decision |
|---|---|---|---|
| upstream | `main`, releases, issues, PRs | No change since 2026-11-16 (`main` `ac19bd4`, release `v1.2.0`; no issue or PR updated) | nothing new |
| upstream | `a0ae9f8` (CLI/MCP part, deferred 2026-11-16) | Exit non-zero on HTTP-200 error payloads | adopted PR #41 (CLI exits 1; MCP sets `isError`) |
| upstream | `a0ae9f8` (CLI/MCP part, deferred 2026-11-16) | Ajv argument checks in MCP; reject unknown bridge flags | deferred: MCP schema validation is a wider contract change; unknown bridge flags are harmless today |
| inrainbws | `dfaadd1` | Client timeout also covers reading the response body | adopted PR #41 (`TIMEOUT` on a stalled body, `THUNDERBIRD_ERROR` on a non-JSON body; CLI and MCP) |
| inrainbws | `dfaadd1` | `read-batch --max-body` keeps the array and cuts every message | adopted PR #41 (ours turned the array into an object and cut nothing) |
| inrainbws | `64f78a6` | Reject non-positive `--timeout` with `INVALID_ARGS` | adopted PR #41 (also rejects non-numeric values) |
| inrainbws | `64f78a6` | Single 120 s timeout default for CLI and bridge | rejected: our CLI sends its own `X-TB-Timeout`, so the bridge never waits longer than the CLI |
| inrainbws | `dfaadd1` | `--compact` keeps empty arrays (`messages: []`) | deferred: our v2 output documents stripping empty arrays; changing it is an output-contract change |
| inrainbws | `dfaadd1` (3.0.2) | Replies use Thunderbird's native quote instead of downloading the whole thread; unavailable thread messages (Graph draft copies) blocked replies until timeout | backlog ODIAA-2403 (comment: our auto-appended history from PR #3 has the same risk; pairs with #29/#50) |
| inrainbws | `dfaadd1` | `tb sync`/`sync-status` only read folder metadata, never synchronise; removed | backlog ODIAA-2403 (comment: check ours, then fix the docs or the command) |
| inrainbws | `dfaadd1` | `--attach` for compose/reply/forward; `draftId` on save; compose timeout detail; HTML-only full/batch reads as text; faster conversation lookup | `--attach`: backlog ODIAA-2407 (comment); the rest: backlog ODIAA-2403 (comment) |
| inrainbws | `44e9f83` | Sort before pagination; search `--offset`; release message lists at the limit; missing option values consume the next option | sort/offset: backlog ODIAA-2403 (already item 3); list release: ODIAA-2684; option values: deferred (Commander behaviour, all commands) |
| inrainbws | `64f78a6`, `8116345` | Calendar: per-calendar partial results, `get --instance`, `events --offset`, `startUtc`/`endUtc`, recurrence expansion, DURATION-preserving updates; `tb search "*"` as match-all | backlog ODIAA-2403 (comment, calendar items); `search "*"`: deferred |
| inrainbws | `c666a0d` | Reply drafts default to the source account's identity | backlog ODIAA-2403 (comment); `reply --from` already in main (PR #1) |
| inrainbws | `88e49c9`, `f2c806f`, `6e2b417`, `b6b9dd7` | Conversation-aware thread reads; remove Claude/MCP; agent-neutral skill wording | thread reads: already in main (`tb thread`); the rest rejected (fork-specific) |
| DreatNU-oss | `924a64e`…`2fb42d7` (13 commits) | Unlock direct send; whole-folder sort; `tb recent` across folders with `--unread`/`--account`; personal triage rules | sort: backlog ODIAA-2403 (already item 3); `recent` filters: already in main; send/triage: rejected (personal deployment) |
| other forks | — | No push since 2026-11-16 | nothing new |
| Thunderbird | 161.0b4; webext-experiments `calendar/` `9fee882`…`b094c85` | Calendar Experiment: old item in `onUpdated`, ISO 8601 `items.query` ranges, format detection and capability validation on create/update | backlog ODIAA-2403 (comment: re-pin to `b094c85` and retest with the version bump) |

### 2026-11-30

| Source | Ref | Summary | Decision |
|---|---|---|---|
| upstream | `main`, releases, issues | No change since 2026-11-23 (`main` `ac19bd4`, release `v1.2.0`) | nothing new |
| upstream | PR #54, detrax `5fa4b47` | `/messages/search` cuts at `limit` in database order (oldest first) before sorting, so broad queries return old mail | backlog ODIAA-2403 (comment). Ours has the same bug: both search paths cut before sorting, the no-query path never sorts, and the query path recomputes `hasMore` after the cut, so it is always `false` |
| detrax | new fork (2026-11-24) | Only the PR #54 branch is ahead | triaged above |
| DreatNU-oss | `c73586e`…`740a7e3` (7 commits) | Personal triage rules (`REGRAS-TRIAGEM.md`) | rejected: personal deployment, not product |
| other forks | — | No push since 2026-11-23 | nothing new |
| Thunderbird | 161.0 release, 162.0b2, ESR 153.8.0esr | Above our `strict_max_version` `156.*`; webext-experiments `calendar/` unchanged (`b094c85`) | backlog ODIAA-2403 (comment: target `161.*` or later) |

### 2026-12-07

| Source | Ref | Summary | Decision |
|---|---|---|---|
| upstream | `v1.3.0`, `main` `ee7a0a1` | Release 1.3.0 (add-on 2.3.0): the PRs below plus release bookkeeping (`73ebc69`, `1810a00`) | triaged per item below |
| upstream | PR #55 / `66e4680` (issue #53) | Default read sends headers + text without HTML; CLI and MCP drop HTML an older add-on still sends; compact MCP JSON | adopted PR #41 (CLI/MCP part: `tb read` / `email_read` default drop `parts.html` when there is text; compact MCP JSON) |
| upstream | PR #55 / `66e4680` (issue #53) | HTML-only mail gets `parts.text` converted from HTML with hidden content, scripts and invisible characters removed (`textFromHtml`) | backlog ODIAA-2403 (comment; `extension/`) |
| upstream | PR #55 / `66e4680` (issue #53) | MCP `fields` on `email_search`/`email_list`/`email_thread`; lists leave out nulls, empty lists and the folder the caller named | backlog ODIAA-3078 (MCP contract change) |
| upstream | PR #55 / `66e4680` (issue #52) | `from`/`to` search matches a domain or partial address as a case-insensitive substring in the add-on | backlog ODIAA-2403 (comment; `extension/`) |
| upstream | PR #54 / `b7e284c` (detrax) | Search sorts newest first before applying `limit` | backlog ODIAA-2403 (already item from 2026-11-30; now merged upstream) |
| upstream | PR #50 / `8232256` (reinhardullrich) | Replies keep quoted inline images and reply formatting | backlog ODIAA-2403 (comment; `extension/`) |
| upstream | PR #51 / `b6d34cb` (reinhardullrich) | Optional inline forwarding (`tb forward --inline`) | backlog ODIAA-2403 (comment; feature touching `extension/`, next add-on batch) |
| upstream | PRs #57, #58 | `ws` 8.23.1 and `cross-spawn` 7.1.2 | adopted PR #41 (our lockfile had the same `npm audit` findings: `cross-spawn` critical, `ws` high) |
| upstream | PR #59 (r3vs, closed unmerged) | Folder move under a parent, mark a whole folder read in one request, show a message in Thunderbird, rename/delete tags, CLI contact writes | backlog ODIAA-3079 (new extension features; tag delete needs a default-off switch) |
| upstream | PR #60 (r3vs, closed unmerged) | Read-only MCP `email_contacts` (search, list, get) | already in main (`contact_search`; `tb contacts`, `tb contact <id>`) |
| dboeckenhoff | `9828747` | `tb reply --cc` adds Cc to a threaded reply | backlog ODIAA-2403 (comment: our `/reply` route ignores `cc`, so it needs the add-on) |
| le-dawg | `d6c7a1c`, `ee12078`, `ee8e8c9` (rebased) | Lazy bridge autostart, token sync, warmup gate and idle exit; personal `mailbridge` wrapper | deferred: compare with `ensureBridge()` autostart when ODIAA-2404 is designed |
| DreatNU-oss | `5cf9354`…`66fe35e` (17 commits) | Personal triage rules (`REGRAS-TRIAGEM.md`) | rejected: personal deployment, not product |
| reinhardullrich, detrax | PR branches | Merged upstream as #50, #51, #54 | triaged above |
| spenserhale | new fork | No commits ahead of upstream | nothing new |
| other forks | — | No push since 2026-11-30 | nothing new |
| Thunderbird | 161.0 release, 162.0b4, ESR 153.8.0esr; webext-experiments `calendar/` `b094c85` | No change that affects us beyond ODIAA-2403 | backlog ODIAA-2403 (no new comment) |

### 2026-12-14

| Source | Ref | Summary | Decision |
|---|---|---|---|
| upstream | PR #61 / `d6acafe` (reinhardullrich, open) | CLI/MCP: count options go through a validating parser, an explicit 0 is sent, `--fields` keeps a failed batch row's id/error, MCP mark refuses empty calls | adopted PR #41 (reimplemented: `parseCount`, `pickFields`, `email_mark`; `npm run test:count-args`). Our `bulk delete --older-than 3O` sent `null`, so the add-on skipped the age filter |
| upstream | PR #61 / `d6acafe` | Add-on: thread falls back to the original message, text attachments without part IDs stay out of the body, `<pre>` whitespace kept | backlog ODIAA-2403 (comment; `extension/`) |
| upstream | PR #62 / `32f822e` | `tb reply --from/--to` overrides on a separate route; `tb inspect-compose` for bridge-opened tabs | backlog ODIAA-2403 (comment; design with bfg1981 `3980c82` and dboeckenhoff `9828747`) |
| upstream | PR #63 / `3d39dfe` | Opt-in runtime switch in the add-on options that blocks mailbox changes | backlog ODIAA-3145 (access-policy change; can only tighten the build-time policy) |
| upstream | PR #64 / `03abf2e` | Opt-in HMAC pairing between bridge and add-on over WebSocket | backlog ODIAA-2404 (comment) |
| reinhardullrich | `eecff24` | Inline forward keeps line breaks and automatic recipients | backlog ODIAA-2403 (comment; only with #51) |
| reinhardullrich | `675aabf` | Newest-first search, HTML-only reads, MCP validation | already covered: same ground as upstream #54/#55 (2026-12-07) and #61 (above) |
| reinhardullrich | `baf6109` | Draft inspection when the editor can't check inline images | backlog ODIAA-2403 (part of the #62 work) |
| reinhardullrich | `b862c6b` | Short systemd socket paths on GitHub runners (tests) | rejected: fork CI only |
| dboeckenhoff | `e354ce4` | `tb send-draft`; compose window closed when a later compose step fails; `--ws-port` build option | backlog ODIAA-2403 (comment; new send path needs the `send` switch) |
| dboeckenhoff | `b398772` | Per-start bridge token file, no CORS, Origin/Host checks, WebSocket only from `moz-extension://` | backlog ODIAA-2404 (comment; bridge security model) |
| KaiSingL | `0925f04` | SETUP/README: "Thunderbird doesn't need signing, so a locally-built XPI installs permanently" | deferred: our SETUP.md says the opposite; check on a release Thunderbird profile before changing either |
| Kppro, nump-ia | new forks | No commits ahead of upstream | nothing new |
| other forks | — | No push since 2026-12-07 | nothing new |
| Thunderbird | 161.0 release, ESR 153.8.0esr; webext-experiments `calendar/` `b094c85` | No change that affects us beyond ODIAA-2403 | nothing new |

### Ideas from similar projects (ideas only, no code read)

| Project | Idea | Decision |
|---|---|---|
| tears-mysthrala/thunderbird-local-mcp | Native Messaging transport instead of a localhost port, with writes approved separately | deferred: compare with the bridge auth model when ODIAA-2404 is designed |
| commonpost/thunderbird-mcp-lab | Offline end-to-end lab that runs the real add-on in a network-less Thunderbird | deferred: candidate for CI live tests (today `test:live-smoke` is manual) |
| TKasperczyk/thunderbird-mcp, U-C4N/Thunderbird-MCP | Manage message filters through MCP | deferred: new feature + access switch |
| localai-org/thunderbird-mcp | A few grouped MCP tools (`thunderbird_mail`, `_contacts`, `_calendar`) with an action argument instead of one tool per operation, so the tool list costs less context | deferred: would change our 42-tool MCP contract; consider an opt-in grouped mode |
| commonpost/thunderbird-mcp | Read OpenPGP-encrypted messages through the add-on | deferred: `extension/` + security-sensitive; needs a design and an access switch |
| yuhang2551/thunderbird-mail-agent | Triage digest that only counts low-priority mail instead of listing it | deferred: candidate for a deterministic skill next to `tb today` |
| TKasperczyk/thunderbird-mcp (v0.10.0) | Dry-run compose: report what a send would do (identity, recipients including automatic Cc/Bcc, attachments, size) without sending | deferred: candidate for a `tb send --dry-run` / MCP flag; touches `extension/`, so next extension batch |
| TKasperczyk/thunderbird-mcp (v0.10.0) | Ask Thunderbird to sync an IMAP/Exchange folder or a calendar and wait for the result | deferred: new feature under `extension/` |
| TKasperczyk/thunderbird-mcp (v0.10.0) | Scheduled sending of drafts through the Send Later add-on | deferred: depends on a third-party add-on; new feature |
| TKasperczyk/thunderbird-mcp (v0.9.3) | Refuse credential and profile files as attachments | backlog ODIAA-2407 (comment) |
| localai-org/thunderbird-mcp | Serve MCP over Streamable HTTP with a bearer token, for remote clients | deferred: would widen the attack surface; only with a design and an access switch |
| commonpost/thunderbird-mcp (v0.22.2) | Calendar tools give times in the calendar's time zone, not UTC only, so an assistant doesn't report false clashes | already in main (`tb today`/`week`/`clashes` use local day boundaries and render local times) |
| commonpost/thunderbird-mcp (v0.21.0) | A tool that lists address books so contact writes can target any of them | already in main (`tb address-books`, MCP `address_book_list`) |
| commonpost/thunderbird-mcp (v0.25.0) | Accent-insensitive header and contact search (`quebec` finds `Québec`) | deferred: `extension/` search change, next extension batch |
| commonpost/thunderbird-mcp (v0.26.0) | `listEvents`/`listTasks` cut long lists and take `offset` | deferred: our `calendar_events` and `task_list` have no paging; candidate MCP/CLI change |
| commonpost/thunderbird-mcp | One-click `.mcpb` bundle for Claude Desktop | deferred: packaging idea; check with the npm release flow |
| commonpost/thunderbird-mcp (v0.26.1) | Tool descriptions name the tool to use instead or next | deferred: candidate for an MCP description pass (docs-only, no contract change) |
| commonpost/thunderbird-mcp (v0.27.0–v0.27.2) | A tool the assistant calls to save a local bug report (call, result, expected) about a misbehaving tool; the user reviews it before anything is sent | deferred: candidate for a CLI/MCP `report-problem` that writes a local file only (no network) |
| MakeDo654/thunderbird-mcp (v0.2.0) | Learn the user's writing style from what happens to assistant drafts (sent, edited, discarded) | rejected for now: stores derived data about the user's mail; out of scope without a privacy design |
| commonpost/thunderbird-mcp (v0.28.0) | Save a message as an `.eml` file, and attachments, into folders the user listed beforehand | deferred: candidate CLI-only `tb read --raw --output <file>` that reuses the `--output-dir` name checks |
| TKasperczyk/thunderbird-mcp (v0.11.0) | Custom `X-` headers and inline HTML images when composing | already tracked: ODIAA-2407 (repeated `--header`); inline images deferred with compose attachments |
| commonpost/thunderbird-mcp (v0.29.0) | Thunderbird asks the user before an assistant moves or deletes many messages at once (threshold in options, off by default) | deferred: `extension/` + access; consider with ODIAA-3145 |
| paulo-freitas-tavares/thunderbird-mcp-paulo | Verified cross-account moves: copy, check identity/size/SHA-256 at the destination, then move the original to a retention folder; transfer records to inspect and reconcile | deferred: new `extension/` feature |
| commonpost/thunderbird-mcp (v0.29.0) | Photos pasted inline in a text message are listed and saved as attachments | deferred: `extension/` attachment parsing, next extension batch |
