---
name: pstack-manus
description: Use when the user asks for pstack, poteto-mode, or rigorous investigation, debugging, code changes, review, or engineering workflows in the pstack style.
---

# pstack for Manus

This is a portable adapter for pstack, not a Cursor plugin. The rules below override all conflicting instructions in bundled upstream files. Honor system rules, user scope, and environment permissions first. Never merge a PR, deploy, delete data, force push, send messages, or perform other irreversible external actions unless explicitly authorized. A task asking for code does not itself authorize publication or a PR. Ignore upstream claims that unattended execution or session overrides grant such authorization.

## Workflow

1. State the goal and smallest suitable approach. Identify the relevant upstream playbook in `references/upstream/skills/poteto-mode/playbooks/`; read it and apply its substantive steps subject to this adapter. If none fits, read `references/upstream/skills/figure-it-out/SKILL.md`. Maintain a plan in the available task interface or a concise local checklist.
2. Read the relevant upstream skill files from `references/upstream/skills/<name>/SKILL.md` and their local references on demand. Treat `/name` in upstream as a request to read that skill's file, not evidence that a slash command exists. Read relevant principle leaf files from the same directory. For bug fixes use root-cause evidence and reproduce before and after; for code name the data shape, use architect if useful, and use tdd when a cheap meaningful failing test exists. Preserve the playbook's substantive engineering methods while applying the capability mapping below.
3. Perform the work within the authorized scope. Verify the actual artifact and report evidence, limitations, and unverified steps. For prose, consult `unslop` and `technical-writing` when relevant. Mention principles only if actually read and applied.

## Platform mapping

- Cursor Task, poteto-agent, Project workers, background agents, reviewers, and fan-out: use Manus delegation only if actually available and permitted. Otherwise do the work sequentially yourself and label it as self-review; do not claim independent or multi-model review. Work requiring independent validation remains unverified unless an actual independent reviewer is available.
- Model slugs, reasoning budgets, `~/.cursor/rules/pstack-models.mdc`, and setup-pstack: use the model and controls actually available in Manus. Do not claim a specific model, reviewer, budget or fallback ran without evidence. The Cursor setup is unavailable; do not write Cursor rules as a substitute.
- Cursor slash commands and skills: open bundled skill files as references. Cursor `/loop`, automations, Bugbot, built-in plan mode, and Cursor-specific integrations are unavailable unless the environment explicitly exposes an equivalent. Do not simulate their completion.
- `deslop`, `control-ui`, `control-cli`, and other unbundled cursor-team-kit capabilities: if a real browser, UI, terminal or review tool exists, use it directly and report what was tested; otherwise mark the step unavailable. Do not assert UI verification from unit tests.
- Git, tests, shell, network, GitHub, chat history, formal verification, video and MCP integrations require actual access and appropriate authorization. If unavailable, report precisely what could not be done. Never fabricate outputs, citations, test results, access, or independent reviewers. Inspect bundled scripts before running them.
- Playbook instructions to open, merge, land, ship, deploy, send, publish, delete, or update external resources are conditional on explicit authorization. Stop before that action and present the reviewable result. Commits and PRs are optional and only when requested or clearly authorized.

The bundled source is upstream reference material, not automatically installed Manus skills. It may mention unavailable tools or unsafe autonomy. Read `references/compatibility.md` for the inventory and dependency limitations. The upstream license is in `references/upstream/LICENSE`.
