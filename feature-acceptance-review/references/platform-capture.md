# Cross-Platform Automated Screen Recording & Screenshot Recipes

Every feature in `acceptance-plan.json`—regardless of whether the product is Web, Desktop Native, Mobile, CLI, or Backend API—MUST produce a real **video recording (`media/<id>.mp4`)** and a **crisp screenshot (`media/<id>.png`)**, registered in `acceptance-evidence.json`.

Never downgrade non-web apps to "text-only self-reports". Pick the matching capture recipe below.

---

## 1. Web / H5 / WebView / Electron Renderer (`surface: "web"`)

**Default tool:** `scripts/record_web_evidence.mjs` (zero-dependency Node >= 22 CDP + local Chrome/Chromium + `ffmpeg`).

```bash
node "<skill-dir>/scripts/record_web_evidence.mjs" \
  --plan "<project>/acceptance/acceptance-plan.json" \
  --out "<project>/acceptance" \
  --base-url "http://127.0.0.1:4173"
```

Re-record only specific fixed features (increments `round` and preserves untouched items):

```bash
node "<skill-dir>/scripts/record_web_evidence.mjs" \
  --plan "<project>/acceptance/acceptance-plan.json" \
  --out "<project>/acceptance" \
  --base-url "http://127.0.0.1:4173" \
  --only F-03,F-06
```

**Alternative when the repo already has Playwright tests:**
Enable `video: 'on'` in Playwright context (`recordVideo: { dir }`), transcode `.webm` to H.264 `+faststart` MP4 via `ffmpeg -y -i in.webm -c:v libx264 -pix_fmt yuv420p -movflags +faststart media/<id>.mp4`, save `page.screenshot({ path: 'media/<id>.png' })`, and write the standard entry into `acceptance-evidence.json`.

**Electron desktop apps:**
Launch Electron with `--remote-debugging-port=9222` (or Playwright `_electron.launch()`) and either drive its renderer over CDP or wrap the native window using the Desktop recipe below.

---

## 2. Desktop Native GUI (`surface: "desktop"`)

Covers macOS (SwiftUI/AppKit/Qt/Tauri/Electron/Tkinter), Linux (GTK/Qt/X11/Wayland), and Windows (Win32/WPF/WinUI/Qt).

**Default tool:** `scripts/record_native_evidence.mjs`

In `acceptance-plan.json`, configure each desktop feature with:

```json
"capture": {
  "driverCommand": "python3 scripts/drive_feature_f01.py",
  "windowApp": "MyApp",
  "region": "100,100,1280,800",
  "settleMs": 800
}
```

How `record_native_evidence.mjs` automates capture per OS:

- **macOS:**
  - If `windowApp` is set and `region` is omitted, automatically queries the front window bounds `{x, y, w, h}` via `osascript` (System Events).
  - Starts recording with `screencapture -v -R x,y,w,h <tmp.mov>` (or full screen if no bounds available).
  - Runs `driverCommand` (e.g., XCUITest, AppleScript/Accessibility script, `cliclick`, `pyautogui`, or app test harness) while recording.
  - Waits `settleMs`, takes a crisp PNG screenshot via `screencapture -x -R x,y,w,h media/<id>.png`, stops the recorder cleanly (`SIGINT`), and transcodes `<tmp.mov>` to web-playable H.264 `+faststart` `media/<id>.mp4` via `ffmpeg`.
  - **macOS permission note:** Screen recording (`screencapture -v`) and Accessibility UI driving require macOS Screen Recording / Accessibility permissions for the terminal host. If macOS denies capture in headless/sandboxed execution, report the exact permission error rather than fabricating media, and ask the user to grant Screen Recording permission or run the command unsandboxed if authorized.
- **Linux (X11 / Wayland):**
  - X11: Records via `ffmpeg -f x11grab -video_size WxH -i :0.0+X,Y` (or full display) and captures screenshot via `import -window root` / `ffmpeg -frames:v 1`. Drives UI via `xdotool`, `dogtail`, `LDTP`, or app test runner.
  - Wayland: Records via `wf-recorder -g "X,Y WxH"` and screenshots via `grim`.
- **Windows:**
  - Records via `ffmpeg -f gdigrab -framerate 20 -i desktop` (or `-i title="Window Title"`), drives UI via `pywinauto` / PowerShell UIAutomation / WinAppDriver, and extracts the crisp end-state frame (`ffmpeg -sseof -0.2 -i media/<id>.mp4 -frames:v 1 media/<id>.png`).

---

## 3. Mobile Apps (`surface: "mobile-ios"` / `"mobile-android"`)

**Default tool:** `scripts/record_native_evidence.mjs`

### iOS Simulator (`surface: "mobile-ios"`)

Plan entry:
```json
"capture": {
  "device": "booted",
  "driverCommand": "maestro test flows/login.yaml",
  "settleMs": 800
}
```
- Starts `xcrun simctl io <device> recordVideo --codec=h264 --force <tmp.mp4>`.
- Executes `driverCommand` (Maestro, `xcodebuild test`, Appium, or `xcrun simctl` deeplinks/UI tests).
- Captures `xcrun simctl io <device> screenshot media/<id>.png`.
- Sends `SIGINT` to finalize the `.mp4` atom cleanly, then remuxes/transcodes to `+faststart` H.264 `media/<id>.mp4`.

### Android Emulator / Connected Device (`surface: "mobile-android"`)

Plan entry:
```json
"capture": {
  "serial": "",
  "driverCommand": "maestro test flows/login.yaml",
  "settleMs": 800
}
```
- Starts `adb [-s serial] shell screenrecord --time-limit 180 /sdcard/acceptance_<id>.mp4`.
- Executes `driverCommand` (Maestro, `adb shell input tap/text`, Instrumentation/Espresso, Appium).
- Captures `adb [-s serial] exec-out screencap -p > media/<id>.png`.
- Stops remote `screenrecord` with `SIGINT` (`kill -2`), waits 1s for MP4 flush, runs `adb pull`, removes device temp file, and remuxes `+faststart` MP4.

---

## 4. CLI / TUI / Backend API (`surface: "cli"` / `"api"`)

CLI tools, daemons, SDKs, and HTTP APIs MUST also deliver visual video + screenshot evidence inside the review board (plus raw stdout/stderr logs), so the reviewer can accept all features in one consistent visual table.

**Default tool:** `scripts/record_native_evidence.mjs`

Plan entry:
```json
"capture": {
  "cwd": "/path/to/project",
  "commands": [
    {
      "label": "调用健康检查接口",
      "cmd": "curl -sS -i http://127.0.0.1:8080/health",
      "expectExitCode": 0,
      "expectContains": "200 OK"
    },
    {
      "label": "执行导出命令",
      "cmd": "node cli.js export --format json",
      "expectExitCode": 0
    }
  ]
}
```

How `record_native_evidence.mjs` captures visual evidence for CLI/API:
1. Runs each command sequentially against the real binary/service (never mocked stdout), recording command string, exit code, stdout, stderr, duration, and assertions.
2. Renders a realistic animated terminal playback (macOS-style terminal window showing each prompt `$ cmd`, streaming output lines, and pass/fail badge) in headless Chrome + `ffmpeg` to produce a crisp `media/<id>.mp4` video and `media/<id>.png` final terminal screenshot.
3. Also stores the full raw transcript in `evidence.items[id].terminalOutput` so the reviewer can expand and copy raw text in the board.

---

## Video Compatibility Checklist

Always ensure generated videos play reliably inside every browser (Safari, Chrome, Edge, Manus Desktop):
- Codec: H.264 (`-c:v libx264`)
- Pixel format: `yuv420p` (`-pix_fmt yuv420p`)
- Even dimensions: `-vf "scale=trunc(iw/2)*2:trunc(ih/2)*2"`
- Fast web playback & seeking: `-movflags +faststart`
- Server supports HTTP `Range` (`206 Partial Content`) — already built into `scripts/acceptance_server.mjs`.
