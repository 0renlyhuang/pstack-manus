# Acceptance Artifact Schemas

All acceptance artifacts live under `<project-root>/acceptance/` (or a custom directory passed via `--dir` / `--out`).

```text
acceptance/
├── acceptance-plan.json       # Authoritative feature checklist & automated drive recipes
├── acceptance-evidence.json   # Recorded videos, screenshots, logs, assertion results per feature
├── acceptance-feedback.json   # User review decisions & issue notes (auto-saved by board server)
├── acceptance-feedback.md     # Human-readable Markdown summary synced on every save
├── acceptance-report.html     # Standalone offline snapshot of the review board
└── media/
    ├── F-01.mp4               # H.264 (+faststart) operation recording for F-01
    ├── F-01.png               # Crisp final-state UI / terminal screenshot for F-01
    └── ...
```

## 1. `acceptance-plan.json`

Defines the full set of user-facing features to accept. Every feature item must specify its `surface` (`web` | `desktop` | `mobile-ios` | `mobile-android` | `cli` | `api`).

```json
{
  "project": "Calculator",
  "summary": "本地网页计算器全功能验收清单",
  "baseUrl": "http://127.0.0.1:4173",
  "viewport": { "width": 1280, "height": 800 },
  "features": [
    {
      "id": "F-01",
      "category": "核心计算",
      "surface": "web",
      "title": "四则混合运算与乘除优先级",
      "requirement": "支持加减乘除混合输入，严格遵循先乘除后加减优先级。",
      "preconditions": "应用在初始清零状态（显示 0）。",
      "steps": [
        "依次点击 2 + 3 × 4 − 6 ÷ 2 =",
        "观察表达式区与主显示区结果",
        "观察右侧历史记录是否新增对应条目"
      ],
      "expected": "主显示区输出 11，表达式显示 2 + 3 × 4 − 6 ÷ 2 =，历史记录首条为该算式及结果 11。",
      "actions": [
        { "type": "goto", "url": "/" },
        { "type": "click", "selector": "button[data-action='digit'][data-value='2']", "label": "点击 2" },
        { "type": "press", "key": "+", "label": "输入 +" },
        { "type": "wait", "ms": 350 }
      ],
      "asserts": [
        { "type": "textEquals", "selector": "#display", "expected": "11" },
        { "type": "textContains", "selector": "#expression", "expected": "2 + 3 × 4 − 6 ÷ 2 =" }
      ]
    },
    {
      "id": "F-09",
      "category": "原生/桌面端",
      "surface": "desktop",
      "title": "桌面端主流程操作",
      "requirement": "启动桌面应用并完成新建与保存。",
      "preconditions": "桌面应用已构建并可启动。",
      "steps": ["启动应用", "执行新建与保存", "验证窗口状态与落盘文件"],
      "expected": "窗口显示保存成功，目标文件已写入。",
      "capture": {
        "driverCommand": "node scripts/drive_desktop_f09.mjs",
        "windowApp": "MyDesktopApp",
        "region": null,
        "settleMs": 800
      }
    },
    {
      "id": "F-10",
      "category": "命令行与接口",
      "surface": "cli",
      "title": "CLI 导出与退出码验证",
      "requirement": "命令行执行健康检查与导出任务返回退出码 0。",
      "preconditions": "本地服务已启动。",
      "steps": ["执行命令并检查标准输出与退出码"],
      "expected": "输出 JSON 状态 ok 且退出码为 0。",
      "capture": {
        "commands": [
          { "cmd": "npm test", "label": "运行核心测试套件", "expectExitCode": 0 }
        ]
      }
    }
  ]
}
```

### Supported Web `actions` (`record_web_evidence.mjs`)

- `{ "type": "goto", "url": "/" }` — Navigate to absolute URL or path relative to `baseUrl`.
- `{ "type": "click", "selector": "...", "label": "..." }` — Move visual cursor, show click ripple, click element.
- `{ "type": "fill", "selector": "...", "value": "...", "label": "..." }` — Focus input/textarea and set value with `input`/`change` events.
- `{ "type": "type", "selector": "...", "text": "...", "delayMs": 70, "label": "..." }` — Type character-by-character via CDP key events.
- `{ "type": "press", "key": "Enter", "label": "..." }` — Dispatch keydown/keyup (`Enter`, `Backspace`, `Escape`, `Delete`, `Tab`, `ArrowDown`, single chars).
- `{ "type": "hover", "selector": "...", "label": "..." }` — Hover element with visual cursor.
- `{ "type": "scroll", "selector": "...", "y": 400, "label": "..." }` — Scroll window or element into view.
- `{ "type": "wait", "ms": 400 }` — Pause to let transitions or results stay legible in the video.
- `{ "type": "waitForSelector", "selector": "...", "timeoutMs": 5000 }` — Wait until selector exists and is visible.
- `{ "type": "eval", "script": "...", "label": "..." }` — Execute custom JS expression in page context.

### Supported Web `asserts`

- `{ "type": "textEquals", "selector": "#display", "expected": "11" }`
- `{ "type": "textContains", "selector": "#expression", "expected": "=" }`
- `{ "type": "visible", "selector": "#history-list li" }`
- `{ "type": "hidden", "selector": "#history-empty" }`
- `{ "type": "countEquals", "selector": "#history-list li", "expected": 1 }`
- `{ "type": "valueEquals", "selector": "input[name='email']", "expected": "a@b.com" }`
- `{ "type": "evalTruthy", "script": "document.title.length > 0", "label": "页面标题非空" }`

## 2. `acceptance-evidence.json`

Generated and incrementally merged by `record_web_evidence.mjs` and `record_native_evidence.mjs`.

```json
{
  "project": "Calculator",
  "round": 1,
  "generatedAt": "2026-12-08T01:15:00.000Z",
  "updatedIds": ["F-01", "F-02"],
  "items": {
    "F-01": {
      "id": "F-01",
      "surface": "web",
      "round": 1,
      "recordedAt": "2026-12-08T01:15:02.000Z",
      "videoPath": "media/F-01.mp4",
      "screenshotPath": "media/F-01.png",
      "durationSec": 4.2,
      "autoCheck": {
        "passed": true,
        "summary": "2/2 断言通过",
        "details": [
          { "passed": true, "message": "#display 文本等于 \"11\"" }
        ]
      },
      "terminalOutput": "",
      "captureNotes": ""
    }
  }
}
```

## 3. `acceptance-feedback.json`

Auto-saved atomically by `acceptance_server.mjs` whenever the user clicks a verdict or edits a note. Read this file directly when the user says "验收完了" / "按反馈修改".

```json
{
  "project": "Calculator",
  "round": 1,
  "updatedAt": "2026-12-08T01:22:10.000Z",
  "summary": {
    "total": 8,
    "pass": 6,
    "fail": 1,
    "adjust": 1,
    "pending": 0
  },
  "items": {
    "F-01": {
      "id": "F-01",
      "status": "pass",
      "comment": "",
      "updatedAt": "2026-12-08T01:20:01.000Z",
      "round": 1,
      "history": []
    },
    "F-04": {
      "id": "F-04",
      "status": "fail",
      "comment": "连续按等号后表达式区没有更新，期望能重复上次运算",
      "updatedAt": "2026-12-08T01:22:10.000Z",
      "round": 1,
      "history": []
    }
  }
}
```

### Status Enum

- `pending`: 尚未验收
- `pass`: 符合预期
- `fail`: 不符合预期（必须修复并重录）
- `adjust`: 需微调/优化（需调整并重录）
