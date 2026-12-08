---
name: feature-acceptance-review
description: "Standardized end-to-end feature acceptance workflow with automated per-feature screen recording (MP4) and screenshots (PNG) across Web, Desktop Native (macOS/Linux/Windows), Mobile (iOS/Android), and CLI/API apps, delivered via a local auto-saving interactive HTML review board. Use whenever finishing feature development, preparing a deliverable for user sign-off, generating an acceptance checklist/table with UI/operation recordings, or when the user says '验收完了' / '按验收反馈修改' to ingest saved review feedback and close the fix-and-reverify loop."
---

# Feature Acceptance Review

Deliver verifiable, one-stop human acceptance for every developed feature instead of scattered screenshots or text-only self-reports. Every user-facing feature—whether **Web, Desktop Native, Mobile (iOS/Android), CLI, or Backend API**—produces a real automated operation recording (`.mp4`) and crisp final-state screenshot (`.png`), presented in a local auto-saving HTML review board where the user marks each item (`符合预期` / `不符合预期` / `需调整`) and writes issue notes that persist directly to `acceptance/acceptance-feedback.json`.

## Core Rules

1. **Cover all surfaces with automated video + screenshot evidence.** Never treat Desktop, Mobile, CLI, or API features as "text-only". Every feature in `acceptance-plan.json` must record a real `.mp4` and `.png` using the matching surface recipe in `references/platform-capture.md`.
2. **Drive the real artifact, not mocks.** Exercise real UI clicks/keystrokes, native windows, simulators/emulators, or live CLI/HTTP commands. Do not claim UI verification from unit tests alone.
3. **Never silently skip failing or blocked captures.** If an OS permission (such as macOS Screen Recording / Accessibility) or missing simulator blocks recording, report the exact blocker honestly instead of faking media.
4. **Preserve user feedback across rounds.** Incremental re-recording archives prior failed/adjust notes into `history` and resets only the re-recorded items to `pending`, keeping already-passed items intact.

## Workflow Overview

Determine which phase applies:

- **Phase A — Build Evidence & Deliver Review Board**: Use after finishing implementation, when preparing features for acceptance, or after fixing feedback items for re-verification.
- **Phase B — Read Saved Feedback & Fix Loop**: Use when the user says "验收完了", "按反馈改", "看看我勾了什么", or asks to address acceptance issues.

---

## Phase A: Build Evidence & Deliver Review Board

Read `references/schema.md` for exact JSON schemas and `references/platform-capture.md` for non-web surface setup before running capture scripts.

### Step 1: Author `acceptance/acceptance-plan.json`

Create `<project>/acceptance/acceptance-plan.json` enumerating every user-facing feature to verify:
- Assign sequential IDs (`F-01`, `F-02`, ...), `category`, `surface` (`web` | `desktop` | `mobile-ios` | `mobile-android` | `cli` | `api`), `title`, `requirement`, `preconditions`, `steps`, and `expected`.
- Cover primary happy paths, keyboard/interaction shortcuts, error states and recovery, persistence/state management, and edge cases—not just one convenient path.
- Include deterministic `actions` + `asserts` for `web` features, or `capture` recipes (`driverCommand` / `commands`) for `desktop`, `mobile-ios`, `mobile-android`, `cli`, and `api` features.

### Step 2: Start the Target App & Record Automated Evidence

Let `<skill>` denote the directory containing this `SKILL.md`.

1. **Start the application under test** (e.g., local web dev server, built desktop app, booted iOS Simulator / Android Emulator, or local API server) and confirm readiness.
2. **Record Web features (`surface: "web"`):**
   ```bash
   node "<skill>/scripts/record_web_evidence.mjs" \
     --plan "<project>/acceptance/acceptance-plan.json" \
     --out "<project>/acceptance" \
     --base-url "http://127.0.0.1:<port>"
   ```
   - Zero npm dependencies (uses Node >= 22 native CDP + local Chrome/Chromium + `ffmpeg`).
   - Adds a subtle step badge and animated cursor/click ripple during video recording, then hides the overlay for a clean final `.png` screenshot.
3. **Record Desktop / Mobile / CLI / API features (`surface: "desktop" | "mobile-ios" | "mobile-android" | "cli" | "api"`):**
   ```bash
   node "<skill>/scripts/record_native_evidence.mjs" \
     --plan "<project>/acceptance/acceptance-plan.json" \
     --out "<project>/acceptance"
   ```
   - Desktop: wraps `driverCommand` with OS screen recording (`screencapture -v` on macOS, `x11grab` on Linux, `gdigrab` on Windows) + screenshot + H.264 MP4 transcode.
   - Mobile: wraps `driverCommand` with `xcrun simctl io recordVideo/screenshot` (iOS) or `adb shell screenrecord/screencap` (Android).
   - CLI / API: executes real commands, checks exit codes and output assertions, and renders an animated terminal replay MP4 + terminal screenshot PNG alongside raw transcripts.
4. **Incremental re-verification (Round 2+):** Pass `--only F-03,F-05` to re-record only fixed and impacted features. Both scripts automatically bump `round`, merge into `acceptance-evidence.json`, and archive previous failed comments into `acceptance-feedback.json` history.
5. **Tear down temporary test servers** if the app under test is no longer needed, while preserving `<project>/acceptance/media/` and all JSON files.

### Step 3: Launch the Local Auto-Saving HTML Review Board

Start `acceptance_server.mjs` as a background resident service (`service: true` in `exec`) and verify `/api/health`:

```bash
node "<skill>/scripts/acceptance_server.mjs" \
  --dir "<project>/acceptance" \
  --port 4321
```

Wait for `ACCEPTANCE_BOARD_URL=http://127.0.0.1:4321` and verify `curl -sS http://127.0.0.1:4321/api/health`. The server:
- Serves the interactive table with HTTP `Range` (`206`) video streaming so MP4 seeking works smoothly.
- Auto-saves every user verdict click and note edit via `POST /api/feedback` atomically to:
  - `<project>/acceptance/acceptance-feedback.json` (machine-readable source of truth)
  - `<project>/acceptance/acceptance-feedback.md` (human-readable summary)
- Also refreshes `<project>/acceptance/acceptance-report.html` as an offline fallback snapshot.

### Step 4: Hand Off to the User

Present:
1. The clickable local board URL (`http://127.0.0.1:<port>`) and a concise summary table of recorded features and automated assertion status.
2. The exact feedback file path (`<project>/acceptance/acceptance-feedback.json`).
3. Clear instruction: open the board, watch each feature's video/screenshot, mark `符合预期` / `不符合预期` / `需调整`, fill in any issue descriptions, and simply reply **「验收完了」** when finished.

---

## Phase B: Read Saved Feedback & Close the Fix Loop

When the user says "验收完了" / "按验收反馈修改" (or similar):

1. **Read `<project>/acceptance/acceptance-feedback.json`** directly.
2. **Summarize all items** grouped by `fail`, `adjust`, `pending`, and `pass`. Quote each `fail` / `adjust` item's exact `id`, `title`, and user `comment`.
3. **If no `fail` or `adjust` items exist** (and no `pending` items remain), report acceptance complete and optionally stop the board service if requested.
4. **If `fail` or `adjust` items exist:**
   - Fix each reported issue in the codebase and run the project's test suite.
   - Re-record **only** the fixed and directly affected features using `--only <id1,id2>` (do not waste time re-recording untouched passed features unless regression risk warrants it).
   - Ensure the board server is still running (or restart it if needed) and verify the updated round loads cleanly via `/api/state`.
   - Notify the user to refresh the board (highlighting the「本轮重录」filter) and re-verify only the fixed items.
