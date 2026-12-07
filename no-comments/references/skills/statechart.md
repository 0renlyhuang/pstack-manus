# Consolidated upstream files: statechart

Original paths below are labels, not paths in this package.


---

## Original file: skills/statechart/SKILL.md

---
name: statechart
description: "Check a TLA+ model with TLC or a Lean 4 proof and draw it as Mermaid. Report shortest bug paths for TLA+, and plain-English lemma graphs, proof trees, gaps, failing steps, native code, and custom axioms for Lean 4. Use for /statechart."
disable-model-invocation: true
---

# Statechart

Draw how a TLA+ system moves between states or how a Lean 4 proof works, in the operator's words.

## Run

`scripts/statechart` runs `scripts/statechart.ts` with Node 22.18 to 22.x, Node 23.6 or later, Bun 1.1.5 or later, or Deno 2.0 or later. On native Windows, run `node --disable-warning=ExperimentalWarning <skill dir>/scripts/statechart.ts` with Node 22.18 to 22.x, or Node 23.6 or later. The first positional argument picks TLA+ or Lean 4 mode. `--out DIR` must be new or empty in both modes.

### TLA+ models

Work in a scratch folder outside the repo, write a TLA+ spec and its config, and run:

```sh
<skill dir>/scripts/statechart SPEC.tla [--config FILE] [--view FILE] [--out DIR]
```

The first TLA+ run installs TLC and Java with mise and needs network access. `--tactics` applies only to `.lean` files and exits 2 on `.tla` inputs.

### Lean 4 proofs

Run against a `.lean` file pinned to Lean `v4.34.1`, or a standalone `.lean` file with no `lean-toolchain`:

```sh
<skill dir>/scripts/statechart FILE.lean THEOREM [--view FILE] [--tactics] [--out DIR]
```

- `THEOREM` takes a full declaration name or a unique dotted suffix in `FILE.lean`. Unsafe declarations and non-theorem definitions exit 2.
- Point `--out` at a scratch folder outside the repo so charts stay out of your checkout. Without `--out`, output goes to `<short-theorem>-proof` beside `FILE.lean`.
- `--view FILE` applies a plain-English view module to `lemmas.mmd` and `proof.mmd`.
- `--tactics` shows raw Lean tactic lines inside `proof.mmd` boxes.
- `--config` applies only to TLA+ specs and exits 2 on `.lean` inputs.
- Toolchain lookup checks `LEAN_SYSROOT`, then `lean` and `lake` on `PATH` from the package root, then a pinned `mise` `http:lean` install for `v4.34.1`. Every resolved binary must report `v4.34.1`. Any other pin or version exits 2.
- Runs on a Lake package call `lake setup-file` in place. `lake setup-file` writes the gitignored `.lake/` folder and may create `lake-manifest.json` when the package has none. Copy the Lake package into a temporary folder first so `.lake/` stays out of your checkout.

## TLA+ workflow

### Write the spec

- Write each rule the operator agrees to as an `INVARIANT`. A rule can check a screen, a result, a stored value, or a message. Add any variable a rule needs, and never weaken a rule to make it hold.
- Write `Next` as a disjunction of actions, such as `YouPressPlay \/ YouPressStop`. Otherwise TLC names every step `Next`.
- A state with no step out breaks `NoDeadlock`, even when it is a valid end state. If an `INVARIANT` or `PROPERTY` already uses `NoDeadlock`, the rule name is `CHECK_DEADLOCK`. Add a no-op end-state action to `Next`, such as `Done == phase \in {"paid", "failed"} /\ UNCHANGED vars`, and label it in `step()`.

### Pick the TLA+ chart

Put the operator's state labels, arrow labels, phases, colors, and title in a `--view FILE` module. Its `state(vars)` export picks the chart shape:

- A string draws a flat chart: `export const state = (v) => (v.paid ? "Paid" : "Paying");`
- An array draws parent states: `export const state = (v) => v.main.split(".");`
- An object draws one parallel region per key: `export const state = (v) => ({ Playback: v.playback, Volume: v.volume });`

Label states with what the operator sees or cares about, such as "Paying" or "Lease held, write pending", without variable names. In `vars`, a TLA+ sequence is an object keyed from 1, so `v.pc[1]` is `pc[1]`. A set is an array.

Export `step(action, from, to)` to label arrows from the TLC action name and the before and after `vars`. Write what the operator sees happen, such as "you press play" or "the connect fails", without code or TLA+ action names. Give two actions the same label when they produce the same chart transition so they share one arrow.

When a step requires a condition, append it in brackets in the operator's words, such as `you press play [while the file loads]`. In a regions chart, omit brackets for other regions. The command adds other-region conditions automatically, such as `[when Offline]`, and custom brackets overwrite them. When an unlabeled value decides the target state, name the outcome in the label, such as "the roster read fails".

The view can also export three optional properties:

- `group(vars)` returns a phase name. A chart state gets no color when its model states belong to different groups.
- `colors` maps each group name to `blue`, `orange`, `purple`, `yellow`, `teal`, `tan`, or `pink`.
- `title` sets the chart heading.

Make `state()`, `group()`, and `step()` depend only on their arguments. The command calls `state()` and `group()` at most once per model state, calls `step()` at most once per step, and reuses those answers for both the chart and `report.md`.

The chart omits steps that stay inside one state label. Split a label when the operator must see such a step.

Aim for 20 arrows or fewer. First coarsen `state()` labels. Merge values that behave alike, and drop details the operator does not need, such as an in-flight call whose return changes nothing. Keep every bug-path state and every mark. Never turn a `breaks` state into `mayBreak` or merge states that break different rules. If the chart is still too busy, return `null` from `step()` for unneeded steps, such as a universal reset or a duplicate arrow. When you hide steps, follow four rules:

- Keep every chart state reachable by arrows from a start state.
- Keep at least one outgoing arrow from every chart state that can step in the model.
- Hide all steps behind an arrow, or none of them, so you do not narrow its condition.
- List the hidden steps in the hand-off.

### Read the TLA+ report

- A state gets `breaks` when every model state behind it breaks a rule, and `mayBreak` when only some do. The Legend lists broken rules per mark and merges multiple rules onto one mark, so state in the hand-off which state breaks which rule. In a regions chart, a state gets a mark when every combination of region states that includes it can break a rule. When a combination can break a rule and none of its states has a mark, every state in that combination gets a mark.
- TLC explores past broken states, so the chart includes post-bug states and an unbounded model can run forever. Keep constants small or add a `CONSTRAINT`.
- With `VIEW` or `SYMMETRY`, TLC collapses equivalent states into one representative. An arrow can point to that representative instead of the state the step reached, and `report.md` notes when it does.
- TLC checks rules on states past a `CONSTRAINT` or `ACTION_CONSTRAINT`, but does not explore them or check them for deadlock. The chart draws a past-bound state only when a shortest bug path ends there, and `report.md` gives that path. TLC also checks rules after steps excluded by `ACTION_CONSTRAINT`, even when another path reaches the next state. The chart draws an excluded step only when a shortest bug path ends with it.
- The command runs TLC with one worker on the config as written. When a rule breaks, it drops that rule and reruns TLC until no rule breaks. Reruns after the first break stop at 100,000 distinct states. If a rerun hits that cap or stops on an error, `report.md` lists skipped rules under "Rules not checked" and the chart leaves them unmarked. Those rules may hold or break. Remove broken rules from the config or shrink the model to check them. Because the cap module changes TLC's variable order, a `PROPERTY` rerun can return a different counterexample.
- `tlc.out` holds TLC's output on the config as written. When the chart omits a broken rule's bug path, `tlc-RULE.out` holds the output of the run that found it. When Java runs with `-XX:+UseParallelGC` and TLC repeats its first warning, `tlc.out` records that warning once because TLC omits the duplicate from `-tool` output.

## Lean 4 workflow

One run elaborates `FILE.lean` once and writes up to four files into `--out`:

- `lemmas.mmd` draws the theorem dependency `flowchart TD`, capped at 60 nodes. Each lemma leads with its docstring summary, clipped on word or clause boundaries, above its short name, and the legend notes `Arrows mean uses`. Solid edges cross compiler auxiliaries only. Dotted `via def` edges cross user definitions, opaques, or inductives. Thick edges trace shortest unproven paths.
- `proof.mmd` draws the proof tree `flowchart TD` when the theorem has tactic steps, capped at 40 blocks. Boxes omit type and binder preambles and strip repeated parent prefixes like `mp.` from nested splits. They translate the standard Lean case tags `mp`, `mpr`, `inl`, `inr`, `zero`, `succ`, `nil`, `cons`, `true`, and `false` into plain English. Without `--tactics`, boxes omit raw tactic scripts and show claims, new local assumptions, invoked lemmas, and outcomes: `Proven`, `Unproven gap (sorry)`, `Failing step`, `Open goal`, or `Depends on unproven gap`.
- `report.md` lists the audit verdict, shortest unproven paths, full axiom list, untruncated hypotheses, goals, and tactic scripts per block, lemma statements, and Lean diagnostics scoped to the target theorem.
- `facts.json` stores `format: 1` JSON from `scripts/lean/Extract.lean`.

### Write a Lean 4 view

Put plain-English titles, claim summaries, group names, and branch descriptions in a `--view FILE` module:

- `title` is a string or `{ lemmas?: string, proof?: string }`.
- `lemma(info)` returns a plain-English string, `{ label, group?, hide? }`, `null` to hide a clean supporting lemma, or `undefined`.
- `group(info)` returns a plain-English subgraph title to replace raw module names, `null`, or `undefined`.
- `branch(info)` returns a plain-English string or `{ label, detail? }` for a proof-tree node. `info` carries stable `id` values like `"root"` and `"root.0"`, plus `goal`, `newHyps`, `tactics`, `lemmas`, `status`, `caseTag`, `rawCaseTag`, `depth`, `isRoot`, `isLeaf`, and `times`. When `times > 1` folds branches with different goals, `info.goal` is `""` and `info.newHyps` is empty.
- `caseLabel(tag, info)` returns a plain-English edge label for a split branch, or `undefined`.

The compiler enforces three soundness rules:

- A view can never hide the target theorem, any node with `sorry` or a failing step, any custom axiom, any native computation node, or any lemma that depends on an unproven gap or axiom. If a view tries to hide one, the command exits 2.
- A view can never change trust classes or turn an unproven branch green. Status classes, red or amber shapes, thick edges, and trust badges always come from Lean facts.
- When a view hides a clean supporting lemma, the compiler bridges transitive dependency edges across it, preserves all axioms so `checkAxioms` still agrees with `Lean.collectAxioms`, and records the hidden count in the chart legend and `report.md`.

### Exit codes and trust boundary

- Exit `0` means a closed proof that uses at most `propext`, `Classical.choice`, and `Quot.sound`.
- Exit `1` means an audit finding: `sorry`, a failing step in the target theorem, an open goal, unchecked native code such as `native_decide` or `Lean.ofReduceBool`, or a custom axiom.
- Exit `2` means invalid arguments, a bad `--view` export or soundness violation, an unsupported Lean pin, a `module`-header file, a missing or ambiguous theorem, or a `checkAxioms` or `checkTree` invariant failure.
- Exit `130` or `143` means `SIGINT` or `SIGTERM` stopped the run, killed the worker process group, and wrote nothing.

Tactic extraction elaborates package code, so Lean charts explain proofs and do not replace a standalone build or axiom verification gate.

## Show the chart

Show `chart.mmd` for TLA+, or `lemmas.mmd` first with `proof.mmd` as an optional drill-down for Lean 4, as `mermaid` code blocks.

For TLA+, the chart budget is 500 states counted by TLC on the config as written. Above 500 states, the command draws only bug paths and writes no `chart.mmd` when no rule breaks. It still checks each rule, and `report.md` gives the state count and each bug path. Shrink the model to draw the whole graph.

Render charts with Pele per `references/render.md` when the operator asks for an image or a chart is too large to read as text. Do not use another renderer unless the operator asks for it.

## Hand off

Give the operator each chart, its Mermaid text, and the command to regenerate the files into a new `--out` folder.

- For TLA+, add one line per bug with the rule, the operator's sentence for that rule, and the numbered path from `report.md`. State what the model leaves out and any steps hidden by `--view`.
- For Lean 4, lead with the plain-English lemma chart `lemmas.mmd` and include `proof.mmd` as an optional drill-down. List each unproven path and the exit verdict from `report.md`, and note any supporting lemmas hidden by `--view`.

When a TLA+ model describes code, replay each bug path against the real code as a test or live repro, one step per action. If a bug does not occur, treat the model as wrong until you prove otherwise.



---

## Original file: skills/statechart/references/render.md

# Render a chart

Install the npm package `pele@1.9.0` once outside the repo. Use Pele to render each `.mmd` file you show, and write each SVG beside its `.mmd` file with the same base name. Give each SVG to the operator. See the [Pele API](https://pele.run/api). Pass `{ limit: 1_000_000, outputLimit: 8_000_000, maxEdges: 10_000 }` to `render`, because Pele's defaults are too small for a 500-state chart. When Pele throws a `PeleError`, show the operator the Mermaid text and the error.

## Colors

Pele ignores Mermaid `theme` and `themeVariables`. Set `--pele-*` CSS variables on `.pele`, as listed in the [Pele theming reference](https://pele.run/theming).

For TLA+ `stateDiagram-v2` charts, each state gets its group color class, such as `class sN teal`. Bad states get `breaks` or `mayBreak`, shortest bug paths get `bugPath`, and states repeated forever by a `PROPERTY` counterexample get `repeats`. Only `breaks` and `mayBreak` have `classDef` lines in the `.mmd` file.

For Lean 4 `flowchart TD` charts, `lemmas.mmd` and `proof.mmd` emit `classDef` and `class` lines for `target`, `goalRoot`, `subRoot`, `termRoot`, `closed`, `sorry`, `error`, `open`, `axiom`, `native`, `restsOn`, `doubtPath`, `folded`, `stub`, and `note`. Flowchart nodes render as `rect`, `polygon`, or `circle`, so the CSS rules below match all three.

Pele writes `classDef` colors as inline `style` attributes, which take precedence over normal CSS rules. The mark rules below use `!important` so dark mode overrides those inline colors, and come after group colors so marks show over them. Put this `<style>` block first inside the root `<svg>` element so the SVG is valid XML and follows the viewer's light or dark theme.

```css
.pele {
  --pele-bg: #ffffff;
  --pele-fg: #1c1c1c;
  --pele-muted: #656565;
  --pele-line: #808080;
  --pele-surface: #fcfcfc;
  --pele-surface-alt: #f1f1f1;
  --pele-border: #c9c9c9;
}
.pele .blue rect { fill: #c3e0ff; }
.pele .orange rect { fill: #f0d3bf; }
.pele .purple rect { fill: #e3d5ff; }
.pele .yellow rect { fill: #f0dcbf; }
.pele .teal rect { fill: #bfe3df; }
.pele .tan rect { fill: #e5d9ce; }
.pele .pink rect { fill: #ffcbe6; }
.pele .breaks rect {
  fill: #ffecee !important;
  stroke: #e72e3b !important;
  stroke-width: 2.5px !important;
}
.pele .breaks text {
  fill: #cd2834 !important;
}
.pele .mayBreak rect {
  fill: #fff3e6 !important;
  stroke: #e8730c !important;
  stroke-width: 2.5px !important;
}
.pele .mayBreak text {
  fill: #b85a06 !important;
}
.pele .bugPath rect {
  stroke: #1680f3 !important;
  stroke-width: 2.5px !important;
}
.pele .repeats rect {
  stroke: #9b35d6 !important;
  stroke-width: 2.5px !important;
  stroke-dasharray: 6 3;
}
.pele .target rect, .pele .target polygon, .pele .target circle {
  fill: #e8f2ff !important;
  stroke: #1680f3 !important;
  stroke-width: 2.5px !important;
}
.pele .target text { fill: #0d4ea6 !important; }
.pele .goalRoot rect, .pele .goalRoot polygon, .pele .goalRoot circle {
  fill: #e8f2ff !important;
  stroke: #1680f3 !important;
  stroke-width: 2px !important;
}
.pele .goalRoot text { fill: #0d4ea6 !important; }
.pele .subRoot rect, .pele .subRoot polygon, .pele .subRoot circle {
  fill: #eef2ff !important;
  stroke: #6366f1 !important;
  stroke-width: 2px !important;
}
.pele .subRoot text { fill: #3730a3 !important; }
.pele .termRoot rect, .pele .termRoot polygon, .pele .termRoot circle {
  fill: #f0fdfa !important;
  stroke: #0d9488 !important;
  stroke-width: 2px !important;
}
.pele .termRoot text { fill: #115e59 !important; }
.pele .closed rect, .pele .closed polygon, .pele .closed circle {
  fill: #e9f7ef !important;
  stroke: #229954 !important;
  stroke-width: 1.5px !important;
}
.pele .closed text { fill: #145a32 !important; }
.pele .folded rect, .pele .folded polygon, .pele .folded circle {
  fill: #f3ecff !important;
  stroke: #8b5cf6 !important;
  stroke-width: 1.5px !important;
}
.pele .folded text { fill: #5b21b6 !important; }
.pele .stub rect, .pele .stub polygon, .pele .stub circle {
  fill: #f4f4f5 !important;
  stroke: #71717a !important;
  stroke-width: 1.5px !important;
  stroke-dasharray: 5 3;
}
.pele .stub text { fill: #52525b !important; }
.pele .note rect, .pele .note polygon, .pele .note circle {
  fill: #fafafa !important;
  stroke: #d4d4d8 !important;
  stroke-width: 1px !important;
}
.pele .note text { fill: #52525b !important; }
.pele .doubtPath rect, .pele .doubtPath polygon, .pele .doubtPath circle {
  stroke: #e72e3b !important;
  stroke-width: 2.5px !important;
}
.pele .open rect, .pele .open polygon, .pele .open circle,
.pele .axiom rect, .pele .axiom polygon, .pele .axiom circle,
.pele .restsOn rect, .pele .restsOn polygon, .pele .restsOn circle {
  fill: #fff3e6 !important;
  stroke: #e8730c !important;
  stroke-width: 2.5px !important;
}
.pele .open text, .pele .axiom text, .pele .restsOn text {
  fill: #b85a06 !important;
}
.pele .sorry rect, .pele .sorry polygon, .pele .sorry circle,
.pele .error rect, .pele .error polygon, .pele .error circle,
.pele .native rect, .pele .native polygon, .pele .native circle {
  fill: #ffecee !important;
  stroke: #e72e3b !important;
  stroke-width: 2.5px !important;
}
.pele .sorry text, .pele .error text, .pele .native text {
  fill: #cd2834 !important;
}
@media (prefers-color-scheme: dark) {
  .pele {
    --pele-bg: #1f1f1f;
    --pele-fg: #f5f5f5;
    --pele-muted: #acacac;
    --pele-line: #939393;
    --pele-surface: #121212;
    --pele-surface-alt: #2c2c2c;
    --pele-border: #4e4e4e;
  }
  .pele .blue rect { fill: #1b3857; }
  .pele .orange rect { fill: #573117; }
  .pele .purple rect { fill: #3c2e57; }
  .pele .yellow rect { fill: #573d17; }
  .pele .teal rect { fill: #174641; }
  .pele .tan rect { fill: #3d3127; }
  .pele .pink rect { fill: #57233e; }
  .pele .breaks rect {
    fill: #2e2021 !important;
    stroke: #cf2b35 !important;
  }
  .pele .breaks text {
    fill: #ff6463 !important;
  }
  .pele .mayBreak rect {
    fill: #2e2619 !important;
    stroke: #d0700f !important;
  }
  .pele .mayBreak text {
    fill: #ffa257 !important;
  }
  .pele .bugPath rect {
    stroke: #116dd2 !important;
  }
  .pele .repeats rect {
    stroke: #9a3fcf !important;
  }
  .pele .target rect, .pele .target polygon, .pele .target circle {
    fill: #172d47 !important;
    stroke: #4c9aff !important;
  }
  .pele .target text { fill: #9cc9ff !important; }
  .pele .goalRoot rect, .pele .goalRoot polygon, .pele .goalRoot circle {
    fill: #172d47 !important;
    stroke: #4c9aff !important;
  }
  .pele .goalRoot text { fill: #9cc9ff !important; }
  .pele .subRoot rect, .pele .subRoot polygon, .pele .subRoot circle {
    fill: #1e1b4b !important;
    stroke: #818cf8 !important;
  }
  .pele .subRoot text { fill: #c7d2fe !important; }
  .pele .termRoot rect, .pele .termRoot polygon, .pele .termRoot circle {
    fill: #134e4a !important;
    stroke: #2dd4bf !important;
  }
  .pele .termRoot text { fill: #99f6e4 !important; }
  .pele .closed rect, .pele .closed polygon, .pele .closed circle {
    fill: #153323 !important;
    stroke: #34d399 !important;
  }
  .pele .closed text { fill: #86efac !important; }
  .pele .folded rect, .pele .folded polygon, .pele .folded circle {
    fill: #2c1f4a !important;
    stroke: #a78bfa !important;
  }
  .pele .folded text { fill: #ddd6fe !important; }
  .pele .stub rect, .pele .stub polygon, .pele .stub circle {
    fill: #27272a !important;
    stroke: #a1a1aa !important;
  }
  .pele .stub text { fill: #d4d4d8 !important; }
  .pele .note rect, .pele .note polygon, .pele .note circle {
    fill: #262626 !important;
    stroke: #52525b !important;
  }
  .pele .note text { fill: #d4d4d8 !important; }
  .pele .doubtPath rect, .pele .doubtPath polygon, .pele .doubtPath circle {
    stroke: #cf2b35 !important;
  }
  .pele .open rect, .pele .open polygon, .pele .open circle,
  .pele .axiom rect, .pele .axiom polygon, .pele .axiom circle,
  .pele .restsOn rect, .pele .restsOn polygon, .pele .restsOn circle {
    fill: #2e2619 !important;
    stroke: #d0700f !important;
  }
  .pele .open text, .pele .axiom text, .pele .restsOn text {
    fill: #ffa257 !important;
  }
  .pele .sorry rect, .pele .sorry polygon, .pele .sorry circle,
  .pele .error rect, .pele .error polygon, .pele .error circle,
  .pele .native rect, .pele .native polygon, .pele .native circle {
    fill: #2e2021 !important;
    stroke: #cf2b35 !important;
  }
  .pele .sorry text, .pele .error text, .pele .native text {
    fill: #ff6463 !important;
  }
}
```



---

## Original file: skills/statechart/scripts/backends/cfg.ts

import { CHART_STATES, type ConfigSection, RERUN_STATES, type Spec } from "../ir.ts";

export function configText(sections: ConfigSection[], extra: string[]) {
  const lines: string[] = [];
  for (const s of sections) lines.push(`${s.key} ${s.tokens.join(" ")}`);
  lines.push(...extra);
  return lines.join("\n");
}

export const boundRun = (module: string) =>
  [
    `---- MODULE ChartBound ----`,
    `EXTENDS ${module}`,
    `ChartTLC == INSTANCE TLC`,
    `ChartNaturals == INSTANCE Naturals`,
    `ChartBound == ChartNaturals!<(ChartTLC!TLCGet("distinct"), ${RERUN_STATES})`,
    `====`,
  ].join("\n");

export function chartRun({ module, variables, invariants }: Spec, tag: string) {
  const every: string[] = [];
  for (const name of invariants) every.push(`(IF ~${name} THEN {"${name}"} ELSE {}) \\cup `);
  return [
    `---- MODULE ChartRun ----`,
    `EXTENDS ${module}`,
    `ChartTLC == INSTANCE TLC`,
    `ChartNaturals == INSTANCE Naturals`,
    `ChartBudget == ChartNaturals!<=(ChartTLC!TLCGet("distinct"), ${CHART_STATES})`,
    `ChartBroken == ${every.join("")}{}`,
    `ChartMark == ChartBroken = {} \\/ ChartTLC!PrintT(<<"${tag}", <<${variables.join(", ")}>>, ChartBroken>>)`,
    `====`,
  ].join("\n");
}



---

## Original file: skills/statechart/scripts/backends/mermaid.ts

import { append, byText, type Chart, type ChartState, type Region, tupleKey } from "../ir.ts";

const BLANK = /\p{White_Space}/u;
const SAFE = /^[\p{L}\p{N} !'()+,\-./=?[\]"_|@{}:\\^%<>]$/u;
const HAZARD =
  /:(?=:|$|\S*#)|\\(?=n)|%(?=%)|<(?=[\p{L}/!?])|_(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])_/giu;
const DIRECTION = /(direction)\s+(?=LR|RL|TB|BT)/gi;
const DOUBLE_BRACKET = /\[(?=\[)/g;
const C4 = /C4(?=Container|Component|Dynamic|Deployment)/g;
const UNDRAWN = /[\0\x80-\x9f]/;
const REWRITTEN = ["ﬂ°", "¶ß"];
const MARKER = /(?<=marker-end=)"/g;
const firstOf = new Map<number, number>();
for (const pair of REWRITTEN) {
  const [first, second] = [...pair].map((c) => c.codePointAt(0) ?? 0);
  firstOf.set(second, first);
}
const KEPT = 0;
const BLANKED = 1;
const DROPPED = 2;
const CODED = 3;
const JOINS = 4;
const kindOf = (n: number) => {
  const c = String.fromCodePoint(n);
  const kind =
    c === " "
      ? KEPT
      : BLANK.test(c)
        ? BLANKED
        : UNDRAWN.test(c)
          ? DROPPED
          : SAFE.test(c)
            ? KEPT
            : CODED;
  return firstOf.has(n) ? kind | JOINS : kind;
};
const ASCII = Uint8Array.from({ length: 128 }, (_, n) => kindOf(n));
const wide = new Map<number, number>();
const kindAt = (n: number) => {
  if (n < 128) return ASCII[n];
  let kind = wide.get(n);
  if (kind === undefined) wide.set(n, (kind = kindOf(n)));
  return kind;
};
const encode = (s: string, ref: (n: number) => string) => {
  let out = "";
  let run = 0;
  let last = -1;
  for (let i = 0; i < s.length;) {
    let n = s.charCodeAt(i);
    let width = 1;
    if (n >= 0xd800 && n <= 0xdfff) {
      const low = s.charCodeAt(i + 1);
      if (n <= 0xdbff && low >= 0xdc00 && low <= 0xdfff) {
        n = 0x10000 + ((n - 0xd800) << 10) + (low - 0xdc00);
        width = 2;
      } else n = 0xfffd;
    }
    let kind = kindAt(n);
    if (kind === DROPPED) {
      out += s.slice(run, i);
      run = i + width;
    } else {
      const joined = kind >= JOINS && firstOf.get(n) === last;
      kind &= ~JOINS;
      if (joined || kind !== KEPT) {
        out += s.slice(run, i);
        if (joined) out += ref(0x2060);
        if (kind === KEPT) run = i;
        else {
          out += kind === BLANKED ? " " : ref(n);
          run = i + width;
        }
      }
      last = n;
    }
    i += width;
  }
  return out + s.slice(run);
};
const code = (s: string, ref: (n: number) => string) =>
  encode(s, ref)
    .replace(MARKER, `${ref(0x2060)}"`)
    .replace(HAZARD, (c) => ref(c.charCodeAt(0)));
const esc = (s: string, quoted = false) => {
  const plain = code(s, (n) => `#${n};`);
  const out = quoted ? plain.replaceAll('"', "#34;") : plain;
  if (!out.trim()) return "#32;";
  const turned = out.replace(DIRECTION, "$1#32;");
  const opened = turned.includes("[[") ? turned.replace(DOUBLE_BRACKET, "#91;") : turned;
  return opened.includes("C4") ? opened.replace(C4, "C#52;") : opened;
};

const or = (names: Iterable<string>) => [...names].sort(byText).join(" or ");

type Edge = { from: string[]; start: boolean; to: string[]; label: string | undefined };

const within = (parent: string[], path: string[]) =>
  path.length >= parent.length && parent.every((p, i) => path[i] === p);
const wayIn = (e: Edge) => tupleKey([e.start, e.from]);

export function drawnEdges(r: Region): Edge[] {
  let out: Edge[] = [];
  for (const s of r.states)
    if (s.start) out.push({ from: [], start: true, to: s.path, label: undefined });
  for (const s of r.steps)
    out.push({
      from: s.from,
      start: false,
      to: s.to,
      label: s.label + (s.when ? ` [${s.when}]` : ""),
    });
  const parents = new Map<string, string[]>();
  for (const s of r.states)
    for (let i = 1; i < s.path.length; i++) {
      const prefix = s.path.slice(0, i);
      parents.set(tupleKey(prefix), prefix);
    }
  for (const parent of [...parents.values()].sort((a, b) => a.length - b.length)) {
    const into = out.filter(
      (e) => e.to.length > parent.length && within(parent, e.to) && !within(parent, e.from),
    );
    if (!into.length || into.some((e) => wayIn(e) !== wayIn(into[0]))) continue;
    const one = into.length === 1;
    const at = out.indexOf(into[0]);
    out = out.filter((e) => !into.includes(e));
    out.splice(
      at,
      0,
      { ...into[0], to: parent, label: one ? into[0].label : undefined },
      ...into.map((e) => ({
        from: parent,
        start: true,
        to: e.to,
        label: one ? undefined : e.label,
      })),
    );
  }
  return out;
}

const MARK_STYLES = {
  breaks: "fill:#ffecee,stroke:#e72e3b,stroke-width:2.5px,color:#cd2834",
  mayBreak: "fill:#fff3e6,stroke:#e8730c,stroke-width:2.5px,color:#b85a06",
};

export function mermaidLines(chart: Chart) {
  let next = 0;
  const marks: string[] = [];
  const used = new Set<string>();
  const rules = { breaks: new Set<string>(), mayBreak: new Set<string>() };
  const region = (r: Region) => {
    const out: string[] = [];
    const topIds = new Map<string, string>();
    const nestedIds = new Map<string, string>();
    const id = (path: string[]) => {
      const top = path.length === 1;
      const named = top ? topIds : nestedIds;
      const k = top ? path[0] : tupleKey(path);
      let s = named.get(k);
      if (s === undefined) named.set(k, (s = `s${next++}`));
      return s;
    };
    const known = new Map<string[], string>();
    const idOf = (path: string[]) => {
      let s = known.get(path);
      if (s === undefined) known.set(path, (s = id(path)));
      return s;
    };
    const drawn = drawnEdges(r);
    const line = (e: Edge, indent: string) =>
      `${indent}${e.start ? "[*]" : idOf(e.from)} --> ${idOf(e.to)}${e.label === undefined ? "" : `: ${esc(e.label)}`}`;
    const tree = (prefix: string[], indent: string, below: ChartState[]) => {
      const heads = new Map<string, ChartState[]>();
      for (const s of below) append(heads, s.path[prefix.length], s);
      for (const [head, under] of heads) {
        const path = [...prefix, head];
        let leaf: ChartState | undefined;
        const inner: ChartState[] = [];
        for (const s of under)
          if (s.path.length > path.length) inner.push(s);
          else leaf = s;
        if (inner.length) {
          out.push(`${indent}state "${esc(head, true)}" as ${id(path)} {`);
          tree(path, indent + "  ", inner);
          const key = tupleKey(path);
          for (const e of drawn)
            if (e.start && tupleKey(e.from) === key) out.push(line(e, `${indent}  `));
          out.push(`${indent}}`);
        } else if (leaf) {
          const sid = idOf(leaf.path);
          out.push(`${indent}${sid}: ${esc(head)}`);
          let mark: "breaks" | "mayBreak" | undefined =
            leaf.breaks.length && !leaf.works ? "mayBreak" : undefined;
          if (mark) for (const b of leaf.breaks) if (b.always) mark = "breaks";
          if (mark) for (const b of leaf.breaks) rules[mark].add(b.rule.name);
          const trail = [leaf.lead && "bugPath", leaf.repeats && "repeats"];
          const color = leaf.group === undefined ? undefined : chart.colors[String(leaf.group)];
          for (const cls of [color, mark, ...trail])
            if (cls) {
              used.add(cls);
              marks.push(`  class ${sid} ${cls}`);
            }
        }
      }
    };
    tree([], "  ", r.states);
    for (const e of drawn) if (!e.start || !e.from.length) out.push(line(e, "  "));
    return out;
  };
  let body: string[];
  if (chart.regions.length > 1) {
    body = [`  state "At the same time" as all {`];
    for (const [i, r] of chart.regions.entries()) {
      if (i) body.push("    --");
      body.push(`    state "${esc(r.name, true)}" as r${i} {`);
      for (const line of region(r)) body.push(`    ${line}`);
      body.push("    }");
    }
    body.push("  }");
  } else body = region(chart.regions[0]);
  const legend: string[][] = [];
  for (const entry of [
    ...Object.entries(chart.colors),
    [`Breaks ${or(rules.breaks)}`, "breaks"],
    [`Breaks ${or(rules.mayBreak)} in some cases`, "mayBreak"],
    [`Path to the ${or(chart.paths)} bug`, "bugPath"],
    [`Repeats forever, so ${or(chart.loops)} breaks`, "repeats"],
  ])
    if (used.has(entry[1])) legend.push(entry);
  const lines: string[] = [];
  const title = chart.title && code(chart.title, (n) => `ﬂ°°${n}¶ß`).replaceAll("<", "ﬂ°°60¶ß");
  if (title) lines.push("---", `title: ${JSON.stringify(title)}`, "---");
  lines.push("stateDiagram-v2");
  if (chart.regions.length > 1) lines.push("  direction LR");
  if (legend.length) {
    lines.push(`  state "Legend" as legend {`);
    for (const [i, [text]] of legend.entries()) lines.push(`    lg${i}: ${esc(text)}`);
    lines.push("  }");
    for (const [i, [, cls]] of legend.entries()) lines.push(`  class lg${i} ${cls}`);
  }
  for (const line of body) lines.push(line);
  for (const [cls, style] of Object.entries(MARK_STYLES))
    if (used.has(cls)) lines.push(`  classDef ${cls} ${style}`);
  for (const line of marks) lines.push(line);
  return lines;
}

export const mermaid = (chart: Chart) => mermaidLines(chart).join("\n");



---

## Original file: skills/statechart/scripts/backends/plain-text.ts

import { EC, LEVEL, type Message, PART, type Part } from "../ir.ts";

const PREFIX: { [level: number]: string } = {
  [LEVEL.ERROR]: "Error: ",
  [LEVEL.TLCBUG]: "TLC Bug: ",
  [LEVEL.WARNING]: "Warning: ",
  [LEVEL.STATE]: "State ",
};
const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;

const pad = (n: number) => String(n).padStart(2, "0");

export function runtime(ms: number) {
  const t = new Date(ms > DAY ? ms - DAY : ms);
  const [hh, mm, ss] = [t.getUTCHours(), t.getUTCMinutes(), t.getUTCSeconds()].map(pad);
  if (ms > DAY)
    return `${Math.floor((t.getTime() - Date.UTC(t.getUTCFullYear(), 0, 1)) / DAY) + 1}d ${hh}h`;
  if (ms > HOUR) return `${hh}h ${mm}min`;
  if (ms > MINUTE) return `${mm}min ${ss}s`;
  return `${ss}s`;
}

const firstLine = ({ code, level }: Message, line: string) => {
  if (code === EC.TLC_BACK_TO_STATE)
    return line.replace(/^(\d+): Back to state: /, "Back to state $1: ");
  if (code === EC.TLC_FINISHED)
    return line.replace(
      /^Finished in (\d+)ms/,
      (_, ms: string) => `Finished in ${runtime(Number(ms))}`,
    );
  return (PREFIX[level] ?? "") + line;
};

const render = (m: Message): string =>
  (m.beforeMarker ?? "") +
  firstLine(m, m.body.map((part) => (typeof part === "string" ? part : render(part))).join("\n"));

function* printed(parts: Iterable<Part>): Generator<string> {
  let warned = false;
  let progress: Message | undefined;
  for (const part of parts) {
    if (progress?.body.length && (typeof part === "string" || part.code !== EC.TLC_STATS))
      yield render(progress);
    progress = undefined;
    if (typeof part === "string") {
      yield part;
      continue;
    }
    if (part.code === EC.TLC_SANY_START || part.code === EC.TLC_SANY_END) continue;
    if (part.code === EC.TLC_PROGRESS_STATS) progress = part;
    else if (part.body.length) yield render(part);
    if (part.level === LEVEL.WARNING && !warned) {
      yield "(Use the -nowarning option to disable this warning.)";
      warned = true;
    }
  }
  if (progress?.body.length) yield render(progress);
}

export function* plainText(parts: Iterable<Part>): Generator<string> {
  let chunk = "";
  for (const line of printed(parts)) {
    chunk += `${line}\n`;
    if (chunk.length >= PART) {
      yield chunk;
      chunk = "";
    }
  }
  if (chunk) yield chunk;
}



---

## Original file: skills/statechart/scripts/backends/report.ts

import {
  type Bug,
  CHART_STATES,
  type Chart,
  type Graph,
  hasSection,
  list,
  must,
  type Property,
  RERUN_STATES,
  ruleKey,
  type Spec,
  type Stop,
  type Story,
  type Verdict,
} from "../ir.ts";

const stepsOf = (story: Story) => {
  const path: { step?: string; state: string }[] = [];
  for (const { step, state } of story) {
    const parts: string[] = [];
    for (const [name, names] of Object.entries(state))
      parts.push((name ? `${name} ` : "") + names.join(" / "));
    path.push({ step, state: parts.join(", ") });
  }
  return path;
};

const forever = (loop: { state: string }[], stutters: boolean | undefined) => {
  const quoted = new Set<string>();
  for (const p of loop) quoted.add(`"${p.state}"`);
  const runs = [...quoted];
  if (stutters) return `The run stops in ${runs[0]} forever.`;
  return runs.length === 1
    ? `The run stays in ${runs[0]} forever.`
    : `The run loops through ${list(runs)} forever.`;
};

const fenced = (text: string) => ["```", text, "```"].join("\n");

export function report(
  {
    spec,
    graph,
    paths,
    rules,
    properties,
    stop,
    drawing,
    states,
  }: {
    spec: Spec;
    graph: Graph;
    paths: Bug[] | undefined;
    rules: Verdict[];
    properties: Property[];
    stop: Stop | undefined;
    drawing: { status: number | null } | undefined;
    states: { distinct: number; initial: number; complete: boolean; cut: boolean };
  },
  found: Bug[],
  chart: Chart | undefined,
  stories: Map<Bug, Story>,
) {
  let size = 0;
  let arrows = 0;
  for (const r of chart?.regions ?? []) {
    size += r.states.length;
    arrows += r.steps.length;
  }
  let past = 0;
  let pastSteps = 0;
  let excluded = 0;
  for (const s of graph.states.values()) {
    if (s.excluded) excluded++;
    else if (s.past) past++;
  }
  for (const t of graph.steps) if (must(graph.states, t.to).past) pastSteps++;
  const includes = (n: number) =>
    chart ? `, and the chart includes ${n === 1 ? "it" : "them"}` : "";
  const out = [
    `# ${spec.module}`,
    "",
    paths
      ? `TLC reached ${states.complete && !states.cut && states.distinct > CHART_STATES ? `${states.distinct.toLocaleString("en-US")} states, more than` : "more states than"} the chart budget of ${CHART_STATES}, so ${chart ? `the chart draws only the bug paths: ${size} states and ${arrows} arrows` : "the command wrote no chart.mmd"}.`
      : `TLC reached ${graph.states.size - past - excluded} states and ${graph.steps.length - pastSteps} steps. The chart draws ${size} states and ${arrows} arrows.`,
  ];
  if (drawing)
    out.push(
      `TLC stopped the drawing run with exit ${drawing.status}, so the chart draws only the states that it reached before it stopped.`,
    );
  if (!paths && !drawing && graph.states.size === past + excluded)
    out.push(
      states.initial
        ? "Every initial state is outside the constraints, so TLC explores none of them."
        : "TLC found no state that satisfies Init, so no state can break a rule.",
    );
  if (past)
    out.push(
      `${past === 1 ? "1 state outside the constraints ends" : `${past} states outside the constraints each end`} a rule's path${includes(past)}. TLC checks the rules in a state outside the constraints, but it does not explore past it.`,
    );
  if (excluded)
    out.push(
      `${excluded === 1 ? "1 step that the constraints exclude ends" : `${excluded} steps that the constraints exclude each end`} a rule's path${includes(excluded)}. TLC checks the rules after such a step, but it does not take the step.`,
    );
  if (chart?.inside)
    out.push(`The chart does not draw ${chart.inside} steps that stay in one chart state.`);
  if (chart?.quiet)
    out.push(`The view hides ${chart.quiet} steps, so the chart does not draw them.`);
  for (const { rule, outcome } of rules)
    if (
      !paths &&
      rule.kind === "deadlock" &&
      outcome === "broken" &&
      (drawing || hasSection(spec, "CONSTRAINT", "ACTION_CONSTRAINT"))
    )
      out.push(
        drawing
          ? "The chart marks only the deadlock that TLC reports, because the drawing run stopped before it reached every state."
          : "The chart marks only the deadlock that TLC reports. Under a CONSTRAINT or an ACTION_CONSTRAINT, a state with no step in the chart can still have steps that the constraints leave out, and TLC does not count it as a deadlock.",
      );
  if (chart?.lie) out.push(`${chart.lie} So the chart draws parent states in place of regions.`);
  out.push(...(chart?.notes ?? []));
  const merged: string[] = [];
  for (const k of ["VIEW", "SYMMETRY"]) if (hasSection(spec, k)) merged.push(k);
  if (chart && merged.length)
    out.push(
      `With ${list(merged)}, TLC keeps one representative for each group of states that it counts as the same. An arrow can lead to the representative rather than to the state that the step reaches.`,
    );
  for (const bug of found) {
    const steps = `${bug.path.length} step${bug.path.length === 1 ? "" : "s"}`;
    out.push("", `## ${bug.rule.name} breaks`);
    out.push(
      bug.rule.kind === "property"
        ? `TLC's counterexample is in tlc-${bug.rule.name}.out. It has ${steps}:`
        : `The shortest path has ${steps}:`,
    );
    const path = stepsOf(must(stories, bug));
    for (const [i, p] of path.entries()) out.push(`${i}. ${p.step ? `${p.step}: ` : ""}${p.state}`);
    if (bug.loop !== undefined) out.push(forever(path.slice(bug.loop), bug.stutters));
  }
  const drawn = new Set<string>();
  for (const b of found) drawn.add(ruleKey(b.rule));
  const holds: string[] = [];
  const unchecked: string[] = [];
  for (const { rule, outcome, messages } of [...rules, ...properties]) {
    if (outcome === "holds") holds.push(rule.name);
    else if (outcome === "not checked") unchecked.push(rule.name);
    else if (messages && !drawn.has(ruleKey(rule)))
      out.push(
        "",
        `## ${rule.name} breaks`,
        `TLC found a counterexample. It is in tlc-${rule.name}.out.`,
      );
  }
  if (holds.length) out.push("", "## Rules that hold", holds.join(", "));
  if (unchecked.length) out.push("", "## Rules not checked", unchecked.join(", "));
  if (unchecked.length && states.cut)
    out.push(
      `After the first break, each TLC run stops at ${RERUN_STATES.toLocaleString("en-US")} distinct states. A run reached that bound before it checked ${unchecked.length === 1 ? "this rule" : "these rules"} in every state.`,
    );
  if (stop)
    out.push(
      ...(unchecked.length
        ? [
            `TLC stopped with exit ${stop.status} before it checked ${unchecked.length === 1 ? "this rule" : "these rules"}:`,
          ]
        : ["", "## TLC stopped", `TLC stopped with exit ${stop.status}:`]),
      fenced(stop.message),
    );
  for (const p of properties)
    if (p.outcome === "holds" && p.initialOnly)
      out.push(
        `TLC checked ${p.rule.name} only in the initial states, because it has no [], <>, or ~>. List it as an INVARIANT to check every state.`,
      );
  return out.join("\n");
}



---

## Original file: skills/statechart/scripts/frontends/config.ts

import { CHECK_DEADLOCK, type Config } from "../ir.ts";

type ListField = "invariants" | "properties" | "constraints" | "actionConstraints";
type Section = {
  key: string;
  plural?: string;
  field?:
    | ListField
    | "checkDeadlock"
    | "init"
    | "next"
    | "spec"
    | "view"
    | "symmetry"
    | "type"
    | "typeConstraint";
  undefinedNoun?: string;
};
const isListField = (field: Section["field"]): field is ListField =>
  field === "invariants" ||
  field === "properties" ||
  field === "constraints" ||
  field === "actionConstraints";

const SECTIONS = new Map<string, Section>();
for (const section of [
  { key: "CONSTANT", plural: "CONSTANTS" },
  { key: CHECK_DEADLOCK, field: "checkDeadlock" },
  { key: "INIT", field: "init", undefinedNoun: "initial predicate" },
  { key: "NEXT", field: "next", undefinedNoun: "next state action" },
  { key: "SPECIFICATION", field: "spec", undefinedNoun: "name" },
  { key: "VIEW", field: "view", undefinedNoun: "view function" },
  { key: "SYMMETRY", field: "symmetry", undefinedNoun: "symmetry function" },
  { key: "TYPE", field: "type" },
  { key: "TYPE_CONSTRAINT", field: "typeConstraint" },
  { key: "INVARIANT", plural: "INVARIANTS", field: "invariants", undefinedNoun: "invariant" },
  { key: "PROPERTY", plural: "PROPERTIES", field: "properties", undefinedNoun: "property" },
  { key: "CONSTRAINT", plural: "CONSTRAINTS", field: "constraints", undefinedNoun: "constraint" },
  {
    key: "ACTION_CONSTRAINT",
    plural: "ACTION_CONSTRAINTS",
    field: "actionConstraints",
    undefinedNoun: "action constraint",
  },
] satisfies Section[]) {
  SECTIONS.set(section.key, section);
  if (section.plural) SECTIONS.set(section.plural, section);
}
export const NAME = /^\w*[A-Za-z]\w*$/;
const WORD = /\w+/y;
const CONFIG_HOLDS =
  "A config can hold only names, numbers, strings, comments, and the symbols { } ( ) [ ] , = ! <-.";
const shown = (c: string) => {
  const code = c.codePointAt(0) ?? 0;
  const hex = `U+${code.toString(16).toUpperCase().padStart(4, "0")}`;
  if (code < 0x20 || code === 0x7f) return hex;
  return code < 0x7f ? `"${c}"` : `"${c}" (${hex})`;
};

type Token = { image: string; line: number };

function tokenizeConfig(text: string, cannot: (line: number, words: string) => Error) {
  if (text.startsWith("\uFEFF"))
    throw cannot(1, "The file starts with a byte order mark. Save it as UTF-8 without one.");
  const tokens: Token[] = [];
  let line = 1;
  let last = 1;
  let i = 0;
  const skip = (to: number) => {
    for (; i < to; i++) {
      last = line;
      if (text[i] === "\n" || (text[i] === "\r" && text[i + 1] !== "\n")) line++;
    }
  };
  const push = (image: string) => {
    tokens.push({ image, line });
    skip(i + image.length);
  };
  while (i < text.length) {
    const c = text[i];
    const two = text.slice(i, i + 2);
    const start = line;
    if (c === " " || c === "\t" || c === "\n" || c === "\r") skip(i + 1);
    else if (two === "\\*") {
      const end = text.slice(i).search(/[\n\r]/);
      skip(end < 0 ? text.length : i + end);
    } else if (two === "(*") {
      const marks = /\(\*|\*\)/g;
      let depth = 0;
      do {
        marks.lastIndex = i;
        const m = marks.exec(text);
        if (!m) throw cannot(start, "A comment starts here and does not end.");
        depth += m[0] === "(*" ? 1 : -1;
        skip(m.index + 2);
      } while (depth);
    } else if (c === '"') {
      let j = i + 1;
      while (text[j] !== '"') {
        const ch = text[j];
        if (ch === undefined) throw cannot(start, "A string starts here and does not end.");
        if (ch === "\n" || ch === "\r")
          throw cannot(
            start,
            "A string starts here and does not end on its line. Write \\n for a line break in a string.",
          );
        if (ch === "\0") throw cannot(start, "A string has the character U+0000.");
        if (ch === "\\" && text[j + 1] !== undefined && !'"\\ntrf'.includes(text[j + 1]))
          throw cannot(
            start,
            `A string has a backslash before ${shown(text[j + 1])}. A string can use only the escapes \\" \\\\ \\n \\t \\r \\f.`,
          );
        j += ch === "\\" ? 2 : 1;
      }
      push(text.slice(i, j + 1));
    } else if (/\w/.test(c)) {
      WORD.lastIndex = i;
      const word = WORD.exec(text)?.[0] ?? c;
      if (/^[WS]F_/.test(word))
        throw cannot(
          start,
          `TLC reads ${word.slice(0, 3)} at the start of a word as a TLA+ keyword, so it cannot read ${word} as a name.`,
        );
      if (!/[A-Za-z]/.test(word) && word !== "_") {
        if (/\D/.test(word))
          throw cannot(
            start,
            `TLC splits ${word} into ${word.match(/\d+|_/g)?.join(" ")}, because a name needs a letter.`,
          );
        if (Number(word) > 2147483647)
          throw cannot(start, `TLC cannot read a number above 2147483647, such as ${word}.`);
      }
      push(word);
    } else if (two === "<-") push(two);
    else if (["[]", "]_", "==", "=<", "!!"].includes(two))
      throw cannot(start, `TLC reads ${two} as one TLA+ symbol, and a config cannot hold it.`);
    else if ("{}()[],=!".includes(c)) push(c);
    else {
      const ch = String.fromCodePoint(text.codePointAt(i) ?? 0);
      const where = ch > "\x7f" ? " outside a string" : "";
      throw cannot(start, `It cannot read the character ${shown(ch)}${where}. ${CONFIG_HOLDS}`);
    }
  }
  return { tokens, end: last };
}

export function readConfig({ file, text }: { file: string; text: string }): Config {
  const refuse = (line: number, words: string) =>
    new Error(`TLC refuses the config ${file} at line ${line}. ${words}`);
  const cannot = (line: number, words: string) =>
    new Error(`The command cannot read the config ${file} at line ${line}. ${words}`);
  const { tokens, end } = tokenizeConfig(text, cannot);
  const eof: Token = { image: "", line: end };
  let at = 0;
  const next = () => tokens[at++] ?? eof;
  let deferred: Error | undefined;
  const defer = (error: Error) => (deferred ??= error);
  const defined = (t: Token, undefinedNoun: string | undefined) => {
    if (!NAME.test(t.image))
      defer(
        refuse(
          t.line,
          `The ${undefinedNoun} ${t.image} specified in the configuration file is not defined in the specification.`,
        ),
      );
  };
  const name = (t: Token, what: string) => {
    if (SECTIONS.has(t.image))
      defer(cannot(t.line, `TLC would read the keyword ${t.image} as ${what}.`));
    else if (!NAME.test(t.image))
      defer(cannot(t.line, `TLC would read ${t.image} as ${what}, and it is not a name.`));
  };
  const value = (t: Token): void => {
    if (t === eof) throw refuse(t.line, "It was expecting a value, but did not find it.");
    if (t.image === "{") {
      t = next();
      if (t.image === "}") return;
      value(t);
      while ((t = next()).image === ",") value(next());
      if (t.image !== "}") throw refuse(t.line, "It was expecting }, but did not find it.");
    } else if (SECTIONS.has(t.image))
      defer(cannot(t.line, `TLC would read the keyword ${t.image} as a value.`));
    else if (!NAME.test(t.image) && !/^(\d+|".*")$/.test(t.image))
      defer(
        cannot(
          t.line,
          `TLC would read ${t.image} as a value. A value is a name, a number, a string, or a set in braces.`,
        ),
      );
  };
  const constant = (t: Token, loc: number) => {
    name(t, "a constant name");
    for (t = next(); t.image === "!"; t = next()) name((t = next()), "a constant name");
    if (t.image === "<-") {
      t = next();
      if (t.image === "[") {
        t = next();
        if (t === eof) throw refuse(t.line, "Expected an identifier after <-[.");
        name(t, "a module name");
        t = next();
        if (t.image !== "]") throw refuse(t.line, "It was expecting ], but did not find it.");
        t = next();
        if (t === eof) throw refuse(t.line, "Expected an identifier after <-[mod].");
      } else if (t === eof) throw refuse(t.line, "Expected an identifier after <-.");
      name(t, "the name after <-");
      return;
    }
    if (t.image === "(") {
      value(next());
      while ((t = next()).image === ",") value(next());
      if (t.image !== ")")
        throw refuse(
          loc,
          "TLC gives no reason here. An operator's arguments are one or more values in ( ), with commas between them.",
        );
      t = next();
    }
    if (t.image !== "=") throw refuse(t.line, "It was expecting = or <-, but did not find it.");
    t = next();
    if (t.image === "[") {
      t = next();
      if (t === eof) throw refuse(t.line, "Expected an identifier after =[.");
      name(t, "a module name");
      t = next();
      if (t.image !== "]") throw refuse(t.line, "It was expecting ], but did not find it.");
      t = next();
    }
    value(t);
  };
  const config: Config = {
    sections: [],
    invariants: [],
    properties: [],
    constraints: [],
    actionConstraints: [],
  };
  for (let t = next(); t !== eof;) {
    const keyword = t;
    const section = SECTIONS.get(keyword.image);
    if (!section) throw refuse(t.line, "It was expecting a keyword, but did not find it.");
    const { key, field, undefinedNoun } = section;
    const begin = at;
    if (field === undefined) {
      for (t = next(); t !== eof && !SECTIONS.has(t.image); t = next()) constant(t, keyword.line);
    } else if (isListField(field)) {
      for (t = next(); t !== eof && !SECTIONS.has(t.image); t = next()) {
        config[field].push(t.image);
        defined(t, undefinedNoun);
      }
    } else {
      t = next();
      if (t === eof)
        throw refuse(
          keyword.line,
          `The keyword ${keyword.image} was not followed by an identifier.`,
        );
      if (field === "checkDeadlock" && t.image !== "TRUE" && t.image !== "FALSE")
        throw refuse(t.line, "It was expecting TRUE or FALSE, but did not find it.");
      if (config[field] !== undefined)
        throw refuse(keyword.line, `The keyword ${keyword.image} appeared twice.`);
      if (field === "checkDeadlock") config[field] = t.image === "TRUE";
      else {
        config[field] = t.image;
        if (SECTIONS.has(t.image))
          defer(cannot(t.line, `TLC would read the keyword ${t.image} as the name after ${key}.`));
        else if (undefinedNoun) defined(t, undefinedNoun);
      }
      t = next();
    }
    const images: string[] = [];
    for (let k = begin; k < (t === eof ? tokens.length : at - 1); k++) images.push(tokens[k].image);
    config.sections.push({ key, line: keyword.line, tokens: images });
  }
  if (deferred) throw deferred;
  return config;
}



---

## Original file: skills/statechart/scripts/frontends/dot.ts

import { type Graph, type State, type Step, type Value, type Vars } from "../ir.ts";
import { parseValue } from "./value.ts";

const unescapeDot = (s: string) => {
  let i = s.indexOf("\\");
  if (i === -1) return s;
  let out = "";
  let from = 0;
  for (; i !== -1 && i + 1 < s.length; i = s.indexOf("\\", i)) {
    const c = s[i + 1];
    if (c === "\n" || c === "\r" || c === "\u2028" || c === "\u2029") {
      i++;
      continue;
    }
    out += s.slice(from, i) + (c === "n" ? "\n" : c);
    i += 2;
    from = i;
  }
  return out + s.slice(from);
};

export const parseState = (label: string, parsed = new Map<string, [string, Value]>()): Vars => {
  const pairs: [string, Value][] = [];
  for (const part of (label.startsWith("/\\ ") ? label.slice(3) : label).split("\n/\\ ")) {
    let pair = parsed.get(part);
    if (!pair) {
      const [, name, value] = /^(\w+)\s*=\s*([\s\S]*)$/.exec(part) ?? [];
      if (!name) throw new Error(`cannot read the TLC state line "${part}"`);
      parsed.set(part, (pair = [name, parseValue(value)]));
    }
    pairs.push(pair);
  }
  return Object.fromEntries(pairs);
};

export type Lines = string | Iterable<string>;

export const splitLines = (text: string) =>
  (text.endsWith("\r") ? text.slice(0, -1) : text).split(/\r?\n/);

export const linesOf = (input: Lines) => (typeof input === "string" ? splitLines(input) : input);

export function parseDot(input: Lines): Graph {
  const states = new Map<string, State>();
  const steps = new Map<string, Step>();
  const parsed = new Map<string, [string, Value]>();
  const owned = new Map<string, string>();
  const own = (s: string) => {
    let copy = owned.get(s);
    if (copy === undefined) owned.set((copy = String(JSON.parse(JSON.stringify(s)))), copy);
    return copy;
  };
  for (const line of linesOf(input)) {
    const edge = /^(-?\d+) -> (-?\d+) \[label="([^"]*)"/.exec(line);
    if (edge) {
      steps.set(edge.slice(1).join(" "), {
        from: own(edge[1]),
        to: own(edge[2]),
        action: own(edge[3]),
      });
      continue;
    }
    const node = /^(-?\d+) \[label="((?:[^"\\]|\\.)*)"(,style = filled)?/.exec(line);
    if (node)
      states.set(own(node[1]), {
        vars: parseState(unescapeDot(node[2]), parsed),
        start: !!node[3],
        breaks: [],
      });
  }
  for (const loose of steps.values())
    if (!states.has(loose.from) || !states.has(loose.to))
      throw new Error(
        `The TLC graph dump has a step ${loose.action} to or from a state that it does not list.`,
      );
  return { states, steps: [...steps.values()] };
}



---

## Original file: skills/statechart/scripts/frontends/marks.ts

import { EC, type Mark, memo, type Part, type TraceState, type Value } from "../ir.ts";
import { actionOf, messageState } from "./messages.ts";
import { BRACKET, isSpace, parseValue, tokenEnd, unreadable } from "./value.ts";

const markTexts = (chunk: string, top: number[], inner: number[]) => {
  if (top.length !== 2) return undefined;
  const [a, b] = top;
  const open = chunk.indexOf("<<", a);
  const close = chunk.lastIndexOf(">>", b);
  const end = chunk.trimEnd().length - 2;
  if (open < 0 || chunk.slice(a + 1, open).trim() || chunk.slice(close + 2, b).trim())
    return undefined;
  if (!chunk.startsWith(">>", end)) return undefined;
  const cuts = [open + 1];
  for (const k of inner) if (k > open && k < close) cuts.push(k);
  cuts.push(close);
  const texts: string[] = [];
  for (let k = 1; k < cuts.length; k++) texts.push(chunk.slice(cuts[k - 1] + 1, cuts[k]));
  return { values: texts, rules: chunk.slice(b + 1, end) };
};

const ruleNames = (v: Value) => {
  if (typeof v !== "object" || v.kind !== "set") return undefined;
  const names: string[] = [];
  for (const m of v.members) {
    if (typeof m !== "string") return undefined;
    names.push(m);
  }
  return names;
};

export function* readMarks(messages: Iterable<Part>, tag: string): Generator<Mark> {
  const read = memo(parseValue);
  const start = `"${tag}",`;
  let chunk = "";
  let depth = 0;
  let top: number[] = [];
  let inner: number[] = [];
  for (const line of messages) {
    if (typeof line !== "string") continue;
    if (!chunk) {
      if (!line.startsWith("<<") || !line.slice(2).trimStart().startsWith(start)) continue;
      depth = 0;
      top = [];
      inner = [];
    }
    const base = chunk.length;
    chunk += line + "\n";
    let i = 0;
    let last = 0;
    while (i < line.length) {
      const c = line.charCodeAt(i);
      if (isSpace(c)) {
        i++;
        continue;
      }
      const j = tokenEnd(line, i);
      if (j === -1) throw unreadable(line + "\n", last);
      if (c === 44 && depth === 1) top.push(base + i);
      else if (c === 44 && depth === 2) inner.push(base + i);
      depth += BRACKET[c];
      i = last = j;
    }
    if (depth > 0) continue;
    const texts = markTexts(chunk, top, inner);
    const values: Value[] = [];
    if (texts) for (const v of texts.values) values.push(read(v));
    const broken = texts && ruleNames(read(texts.rules));
    if (!broken)
      throw new Error(`TLC printed a mark that the command cannot read:\n${chunk.slice(0, 2000)}`);
    chunk = "";
    yield { values, broken };
  }
  if (chunk)
    throw new Error(
      `TLC's output ends inside a marked state, so the command cannot tell which rules it breaks:\n${chunk.slice(0, 2000)}`,
    );
}

export function readCounterexample(messages: Iterable<Part>) {
  const trace: TraceState[] = [];
  for (const m of messages) {
    if (typeof m === "string") continue;
    const action = m.code === EC.TLC_STATE_PRINT2 ? actionOf(m) : undefined;
    if (action !== undefined) trace.push({ action, vars: messageState(m) });
    else if (
      m.code === EC.TLC_INVARIANT_VIOLATED_INITIAL ||
      m.code === EC.TLC_PROPERTY_VIOLATED_INITIAL
    )
      trace.push({ action: "", vars: messageState(m) });
  }
  return trace;
}



---

## Original file: skills/statechart/scripts/frontends/messages.ts

import type { Message, Part } from "../ir.ts";
import { linesOf, parseState } from "./dot.ts";

const START = /@!@!@STARTMSG (\d+):(\d+) @!@!@$/;
const END = /^@!@!@ENDMSG \d+ @!@!@$/;

const isCutMarker = (lastLine: string) => lastLine.startsWith("@!@!@");

function cutMessage(open: Message[]) {
  for (let i = open.length - 1; i > 0 && !open[i].body.length; i--) open[i - 1].body.pop();
  return open[0]?.body.length ? open[0] : undefined;
}

export function* readMessages(tlcOut: string | Iterable<string>): Generator<Part> {
  const lines = linesOf(tlcOut)[Symbol.iterator]();
  const open: Message[] = [];
  try {
    for (let next = lines.next(); !next.done;) {
      const line = next.value;
      next = lines.next();
      if (next.done && (!line || isCutMarker(line))) break;
      const start = START.exec(line);
      if (start) {
        const message: Message = { code: Number(start[1]), level: Number(start[2]), body: [] };
        if (start.index) message.beforeMarker = line.slice(0, start.index);
        open.at(-1)?.body.push(message);
        open.push(message);
      } else if (END.test(line)) {
        const done = open.pop();
        if (done && !open.length) yield done;
      } else if (open.length) open[open.length - 1].body.push(line);
      else yield line;
    }
  } finally {
    lines.return?.();
  }
  const cut = cutMessage(open);
  if (cut) yield cut;
}

export const textOf = ({ body }: Message) =>
  body.filter((part) => typeof part === "string").join("\n");

export const actionOf = (m: Message) =>
  /^\d+: (?:Back to state: )?<([^\s>]+)/.exec(textOf(m))?.[1];

export const messageState = (m: Message) => {
  const lines = textOf(m).split("\n");
  const body: string[] = [];
  for (let i = 1; i < lines.length && lines[i].trim(); i++) body.push(lines[i]);
  return parseState(body.join("\n"));
};



---

## Original file: skills/statechart/scripts/frontends/spec.ts

import type { Config, ConfigSection, Spec } from "../ir.ts";
import { NAME } from "./config.ts";

export type Checks = Pick<Spec, "invariants" | "properties" | "deadlock" | "written">;

export function readChecks({ configFile, config }: { configFile: string; config: Config }): Checks {
  const refuse = (words: string) => new Error(`TLC refuses the config ${configFile}. ${words}`);
  if (config.spec && (config.init || config.next))
    throw refuse("The configuration file cannot specify both INIT/NEXT and SPECIFICATION fields.");
  if (!config.spec && !config.init)
    throw refuse("The configuration file did not specify the initial state predicate.");
  const written: ConfigSection[] = [];
  for (const s of config.sections)
    if (!["INVARIANT", "PROPERTY", "CHECK_DEADLOCK"].includes(s.key)) written.push(s);
  return {
    invariants: config.invariants,
    properties: config.properties,
    deadlock: config.checkDeadlock !== false,
    written,
  };
}

type XmlNode = { tag: string; text: string; children: XmlNode[] };

const ENTITIES: { [name: string]: string } = { amp: "&", apos: "'", gt: ">", lt: "<", quot: '"' };

const decode = (text: string) =>
  text.replace(/&(#x?)?(\w+);/g, (_, number: string | undefined, name: string) =>
    number
      ? String.fromCodePoint(Number.parseInt(name, number === "#x" ? 16 : 10))
      : ENTITIES[name],
  );

function parseXml(xml: string) {
  const document: XmlNode = { tag: "", text: "", children: [] };
  const open = [document];
  for (const [, close, tag, empty, text] of xml.matchAll(
    /<(\/?)([^\s/>?!]+)[^>]*?(\/?)>|<[?!][^>]*>|([^<]+)/g,
  )) {
    const parent = open[open.length - 1];
    if (text !== undefined) parent.text += decode(text);
    else if (close) open.pop();
    else if (tag) {
      const node: XmlNode = { tag, text: "", children: [] };
      parent.children.push(node);
      if (!empty) open.push(node);
    }
  }
  return document;
}

const child = (node: XmlNode | undefined, tag: string) => node?.children.find((c) => c.tag === tag);
const textOf = (node: XmlNode | undefined, tag: string) => child(node, tag)?.text ?? "";

export type Sany = {
  variables: string[];
  definitions: Map<string, XmlNode>;
};

const VARIABLE_KIND = "3";

export function readSany(xml: string): Sany {
  const modules = child(parseXml(xml), "modules");
  const symbols = new Map<string, XmlNode>();
  for (const entry of child(modules, "context")?.children ?? [])
    symbols.set(textOf(entry, "UID"), entry.children[1]);
  const root = textOf(modules, "RootModule");
  let module: XmlNode | undefined;
  for (const node of symbols.values())
    if (node.tag === "ModuleNode" && textOf(node, "uniquename") === root) module = node;
  const definitions = new Map<string, XmlNode>();
  const variables: { uid: number; name: string }[] = [];
  for (const ref of module?.children ?? []) {
    if (ref.tag !== "OpDeclNodeRef" && ref.tag !== "UserDefinedOpKindRef") continue;
    const uid = textOf(ref, "UID");
    const node = symbols.get(uid);
    if (!node) continue;
    const name = textOf(node, "uniquename");
    definitions.set(name, node);
    if (node.tag === "OpDeclNode" && textOf(node, "kind") === VARIABLE_KIND)
      variables.push({ uid: Number(uid), name });
  }
  variables.sort((a, b) => a.uid - b.uid);
  return { variables: variables.map((v) => v.name), definitions };
}

export function readSpec({
  module,
  sany,
  checks,
}: {
  module: string;
  sany: Sany;
  checks: Checks;
}): Spec {
  return { module, variables: sany.variables, ...checks };
}

const STATE_LEVEL = 1;

export function initialOnlyProperties({ definitions }: Sany, { written, properties }: Spec) {
  const replaced = new Map<string, string>();
  for (const s of written)
    if (s.key === "CONSTANT")
      for (let i = 1; i + 1 < s.tokens.length; i++)
        if (s.tokens[i] === "<-" && NAME.test(s.tokens[i + 1]))
          replaced.set(s.tokens[i - 1], s.tokens[i + 1]);
  const names = new Set<string>();
  for (const name of properties) {
    const definition = definitions.get(replaced.get(name) ?? name);
    if (definition && Number(textOf(definition, "level")) <= STATE_LEVEL) names.add(name);
  }
  return names;
}



---

## Original file: skills/statechart/scripts/frontends/trace.ts

import { EC, type Part, type Trace } from "../ir.ts";
import { actionOf, messageState, textOf } from "./messages.ts";

export function readTrace(messages: Iterable<Part>): Trace {
  const seq: Trace["seq"] = [];
  for (const m of messages) {
    if (typeof m === "string") continue;
    if (m.code === EC.TLC_STATE_PRINT3) return { seq, loop: seq.length - 1 };
    const back = m.code === EC.TLC_BACK_TO_STATE && /^(\d+): Back to state: /.exec(textOf(m));
    if (back) {
      const loop = Number(back[1]) - 1;
      seq.push({ action: actionOf(m) ?? "", vars: seq[loop]?.vars });
      return { seq, loop };
    }
    const action = m.code === EC.TLC_STATE_PRINT2 ? actionOf(m) : undefined;
    if (action !== undefined) seq.push({ action, vars: messageState(m) });
    else if (
      m.code === EC.TLC_INVARIANT_VIOLATED_INITIAL ||
      m.code === EC.TLC_PROPERTY_VIOLATED_INITIAL
    )
      seq.push({ action: "", vars: messageState(m) });
  }
  return { seq, loop: undefined };
}



---

## Original file: skills/statechart/scripts/frontends/value.ts

import type { Value } from "../ir.ts";

export const BRACKET = new Int8Array(128);
for (const c of "<{[(") BRACKET[c.charCodeAt(0)] = 1;
for (const c of ">}])") BRACKET[c.charCodeAt(0)] = -1;
const PUNCT = new Map([
  [60, "<<"],
  [62, ">>"],
  [124, "|->"],
  [58, ":>"],
  [64, "@@"],
  [46, ".."],
]);
const SPACE = /\s/;
export const isSpace = (c: number) =>
  c === 32 || (c >= 9 && c <= 13) || (c > 127 && SPACE.test(String.fromCharCode(c)));
const isDigit = (c: number) => c >= 48 && c <= 57;
const isWord = (c: number) =>
  isDigit(c) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95;
const isLineEnd = (c: number) => c === 10 || c === 13 || c === 0x2028 || c === 0x2029;

export const tokenEnd = (s: string, i: number) => {
  const c = s.charCodeAt(i);
  if (c === 34) {
    for (let j = i + 1; j < s.length; j++) {
      const d = s.charCodeAt(j);
      if (d === 34) return j + 1;
      if (d === 92 && (++j >= s.length || isLineEnd(s.charCodeAt(j)))) return -1;
    }
    return -1;
  }
  const punct = PUNCT.get(c);
  if (punct) return s.startsWith(punct, i) ? i + punct.length : -1;
  if (BRACKET[c] || c === 44) return i + 1;
  let j = i + 1;
  if (c === 45 || isDigit(c)) {
    while (isDigit(s.charCodeAt(j))) j++;
    return c === 45 && j === i + 1 ? -1 : j;
  }
  if (!isWord(c)) return -1;
  while (isWord(s.charCodeAt(j))) j++;
  return j;
};

export const unreadable = (text: string, pos: number) =>
  new Error(`cannot read TLA+ value at "${text.slice(pos, pos + 20)}"`);

const INT = /^-?\d+$/;
const NAME = /^\w*[A-Za-z]\w*$/;
const UNESCAPED: { [c: string]: string } = {
  '"': '"',
  "\\": "\\",
  n: "\n",
  t: "\t",
  r: "\r",
  f: "\f",
};

const models = new Map<string, Value>();
const model = (name: string) => {
  let v = models.get(name);
  if (v === undefined) models.set(name, (v = { kind: "model", name }));
  return v;
};

export function parseValue(text: string): Value {
  const tokens: string[] = [];
  const starts: number[] = [];
  for (let pos = 0; ;) {
    while (pos < text.length && isSpace(text.charCodeAt(pos))) pos++;
    if (pos === text.length) break;
    const end = tokenEnd(text, pos);
    if (end === -1) throw unreadable(text, pos);
    tokens.push(text.slice(pos, end));
    starts.push(pos);
    pos = end;
  }
  let i = 0;
  const fail = (): never => {
    throw unreadable(text, i < starts.length ? starts[Math.max(i - 1, 0)] : text.length);
  };
  const next = () => (i < tokens.length ? tokens[i++] : fail());
  const eat = (t: string) => {
    if (next() !== t) fail();
  };
  const items = <T>(close: string, item: () => T) => {
    const out: T[] = [];
    if (tokens[i] === close) {
      i++;
      return out;
    }
    for (;;) {
      out.push(item());
      const t = next();
      if (t === close) return out;
      if (t !== ",") fail();
    }
  };
  const string = (t: string) => {
    let s = "";
    for (let j = 1, from = 1; ;) {
      const k = t.indexOf("\\", j);
      if (k === -1 || k >= t.length - 1) return s + t.slice(from, -1);
      const c = UNESCAPED[t[k + 1]];
      if (c === undefined) fail();
      s += t.slice(from, k) + c;
      j = from = k + 2;
    }
  };
  const value = (): Value => {
    const t = next();
    switch (t) {
      case "TRUE":
        return true;
      case "FALSE":
        return false;
      case "{":
        return { kind: "set", members: items("}", value) };
      case "<<": {
        const values = items(">>", value);
        const keys: Value[] = [];
        for (let k = 1; k <= values.length; k++) keys.push(k);
        return { kind: "function", printedAs: "tuple", keys, values };
      }
      case "[": {
        const keys: Value[] = [];
        const values: Value[] = [];
        items("]", () => {
          const name = next();
          if (!NAME.test(name)) fail();
          eat("|->");
          keys.push(name);
          values.push(value());
        });
        return { kind: "function", printedAs: "record", keys, values };
      }
      case "(": {
        const keys: Value[] = [];
        const values: Value[] = [];
        do {
          keys.push(value());
          eat(":>");
          values.push(value());
        } while (next() === "@@");
        if (tokens[i - 1] !== ")") fail();
        return { kind: "function", printedAs: "pairs", keys, values };
      }
    }
    if (t.charCodeAt(0) === 34) return string(t);
    if (INT.test(t)) {
      if (tokens[i] !== "..") return Number(t);
      i++;
      const hi = next();
      if (!INT.test(hi)) fail();
      return { kind: "interval", lo: Number(t), hi: Number(hi) };
    }
    if (NAME.test(t)) return model(t);
    return fail();
  };
  const out = value();
  if (i < tokens.length) {
    i++;
    fail();
  }
  return out;
}



---

## Original file: skills/statechart/scripts/frontends/verdict.ts

import { EC, type Part } from "../ir.ts";
import { textOf } from "./messages.ts";

export type Break =
  | { kind: "deadlock" }
  | { kind: "temporal" }
  | { kind: "invariant" | "property"; name: string };

const NAMED = new Map<number, ["invariant" | "property", RegExp]>([
  [EC.TLC_INVARIANT_VIOLATED_INITIAL, ["invariant", /^Invariant (.+) is violated by the initial/]],
  [EC.TLC_INVARIANT_VIOLATED_BEHAVIOR, ["invariant", /^Invariant (.+) is violated\.$/m]],
  [EC.TLC_PROPERTY_VIOLATED_INITIAL, ["property", /^Property (.+) is violated by the initial/]],
  [EC.TLC_ACTION_PROPERTY_VIOLATED_BEHAVIOR, ["property", /^Action property (.+) is violated\.$/m]],
]);

const DISTINCT = new Map<number, RegExp>([
  [EC.TLC_INIT_GENERATED1, /(\d+) distinct states? generated/],
  [EC.TLC_INIT_GENERATED2, /with (\d+) of them distinct/],
  [EC.TLC_STATS, /(\d+) distinct states found/],
]);

export function readVerdict(messages: Iterable<Part>) {
  let broke: Break | undefined;
  let distinct = 0;
  let initial = 0;
  for (const m of messages) {
    if (typeof m === "string") continue;
    const count = DISTINCT.get(m.code)?.exec(textOf(m));
    if (count) distinct = Math.max(distinct, Number(count[1]));
    if (m.code === EC.TLC_INIT_GENERATED1 || m.code === EC.TLC_INIT_GENERATED2)
      initial = Number(/(\d+) (?:distinct )?states? generated/.exec(textOf(m))?.[1] ?? 0);
    if (broke) continue;
    if (m.code === EC.TLC_DEADLOCK_REACHED) broke = { kind: "deadlock" };
    else if (m.code === EC.TLC_TEMPORAL_PROPERTY_VIOLATED) broke = { kind: "temporal" };
    const named = NAMED.get(m.code);
    const name = named?.[1].exec(textOf(m))?.[1];
    if (named && name) broke = { kind: named[0], name };
  }
  return { broke, distinct, initial };
}



---

## Original file: skills/statechart/scripts/frontends/view.ts

import { type CheckedView, checked, list, type Value, type Vars } from "../ir.ts";

type Json = boolean | number | string | Json[] | { [key: string]: Json };

const projected = new WeakMap<object, Json>();

export const json = (v: Value): Json => {
  if (typeof v !== "object") return v;
  if (v.kind === "model") return v.name;
  let j = projected.get(v);
  if (j === undefined) {
    if (v.kind === "interval") {
      const members: Json[] = [];
      for (let k = v.lo; k <= v.hi; k++) members.push(k);
      j = members;
    } else if (v.kind === "set") {
      const members: Json[] = [];
      for (const m of v.members) members.push(json(m));
      j = members;
    } else {
      const fields: [string, Json][] = [];
      for (let i = 0; i < v.keys.length; i++) {
        const k = json(v.keys[i]);
        fields.push([typeof k === "object" ? JSON.stringify(k) : String(k), json(v.values[i])]);
      }
      j = Object.fromEntries(fields);
    }
    projected.set(v, j);
  }
  return j;
};

const projectedVars = new WeakMap<Vars, { [name: string]: Json }>();

const jsonVars = (vars: Vars) => {
  let j = projectedVars.get(vars);
  if (j === undefined) {
    const fields: [string, Json][] = [];
    for (const [name, v] of Object.entries(vars)) fields.push([name, json(v)]);
    j = Object.fromEntries(fields);
    projectedVars.set(vars, j);
  }
  return j;
};

const THEME_COLORS = ["blue", "orange", "purple", "yellow", "teal", "tan", "pink"];

const isFunction = (v: unknown): v is (...args: unknown[]) => unknown => typeof v === "function";

const isPlainObject = (v: unknown): v is { [key: string]: unknown } => {
  if (typeof v !== "object" || v === null) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
};

const isString = (v: unknown) => typeof v === "string";

const VIEW_EXPORTS = ["state", "step", "group", "colors", "title"];

type Inspect = (value: unknown, options: { breakLength: number }) => string;

export function checkView(
  view: { readonly [name: string]: unknown },
  inspect: Inspect,
): CheckedView {
  const literal = (v: unknown) =>
    typeof v === "string" ? JSON.stringify(v) : inspect(v, { breakLength: Infinity });
  const extra: string[] = [];
  for (const name of Object.keys(view)) if (!VIEW_EXPORTS.includes(name)) extra.push(name);
  if (extra.length)
    throw new Error(
      `The view exports ${list(extra)}, which the command does not read. Export only ${list(VIEW_EXPORTS)}.`,
    );
  const wrong: string[] = [];
  const pick = <T>(name: string, kind: string, fits: (v: unknown) => v is T) => {
    const v = view[name];
    if (v === undefined || fits(v)) return v;
    wrong.push(`${name} must be ${kind}`);
    return undefined;
  };
  const state = pick("state", "a function", isFunction);
  const step = pick("step", "a function", isFunction);
  const group = pick("group", "a function", isFunction);
  const exported = pick("colors", "a plain object", isPlainObject);
  const title = pick("title", "a string", isString);
  if (wrong.length) throw new Error(`The view's ${list(wrong)}.`);
  if (group !== undefined && exported === undefined)
    throw new Error("The view exports group() but no colors. Give each group a color in colors.");
  const colors: { [group: string]: string } = Object.create(null);
  const bad: string[] = [];
  for (const [name, color] of Object.entries(exported ?? {})) {
    if (typeof color === "string" && THEME_COLORS.includes(color)) colors[name] = color;
    else bad.push(`${JSON.stringify(name)} the color ${literal(color)}`);
  }
  if (bad.length)
    throw new Error(
      `The view's colors give ${list(bad)}. Give each group ${list(THEME_COLORS, "or")}.`,
    );
  const named =
    group &&
    ((vars: Vars) => {
      const g = group(jsonVars(vars));
      if (g !== undefined && !Object.hasOwn(colors, typeof g === "symbol" ? g : String(g)))
        throw new Error(
          `The view's group() returned ${literal(g)}, which colors does not name. Give each group a color in colors.`,
        );
      return g;
    });
  return {
    state: state && ((vars: Vars) => state(jsonVars(vars))),
    step:
      step &&
      ((action: string, from: Vars, to: Vars) => step(action, jsonVars(from), jsonVars(to))),
    group: named,
    colors,
    title,
    [checked]: true,
  };
}



---

## Original file: skills/statechart/scripts/ir.ts

export type Value =
  | boolean
  | number
  | string
  | { kind: "model"; name: string }
  | { kind: "set"; members: Value[] }
  | { kind: "interval"; lo: number; hi: number }
  | { kind: "function"; printedAs: "tuple" | "record" | "pairs"; keys: Value[]; values: Value[] };

export type Vars = { [name: string]: Value };

export type Rule = { kind: "invariant" | "deadlock" | "property"; name: string };

type StateBase = { vars: Vars; start: boolean; breaks: Rule[] };

export type PastState = StateBase & { ends: Rule[]; past: true; excluded: boolean };

export type State =
  | (StateBase & { ends?: Rule[]; past?: undefined; excluded?: undefined })
  | PastState;

export type Step = { from: string; to: string; action: string };

export type Graph = { states: Map<string, State>; steps: Step[] };

export type PathStep = { action: string; state: string; step: Step };

export type Output = Iterable<Uint8Array>;

export type Lasso = {
  start: string;
  path: PathStep[];
  loop: number | undefined;
  stutters: boolean;
};

export type Mark = { values: Value[]; broken: string[] };

export type Past = Map<string, Set<Rule>>;

export type TraceState = { action: string; vars: Vars };

export type Trace = {
  seq: { action: string; vars: Vars | undefined }[];
  loop: number | undefined;
};

export type Find<Id> = (values: Value[]) => Id | undefined;

export type Bug = {
  rule: Rule;
  start: string;
  path: PathStep[];
  loop?: number;
  stutters?: boolean;
};

export type ConfigSection = { key: string; line: number; tokens: string[] };

export type Config = {
  sections: ConfigSection[];
  invariants: string[];
  properties: string[];
  constraints: string[];
  actionConstraints: string[];
  checkDeadlock?: boolean;
  init?: string;
  next?: string;
  spec?: string;
  view?: string;
  symmetry?: string;
  type?: string;
  typeConstraint?: string;
};

export type Spec = {
  module: string;
  variables: string[];
  invariants: string[];
  properties: string[];
  deadlock: boolean;
  written: ConfigSection[];
};

export type Message = { code: number; level: number; body: Part[]; beforeMarker?: string };

export type Line = string;

export type Part = Line | Message;

export const EC = {
  TLC_INVARIANT_VIOLATED_INITIAL: 2107,
  TLC_PROPERTY_VIOLATED_INITIAL: 2108,
  TLC_INVARIANT_VIOLATED_BEHAVIOR: 2110,
  TLC_ACTION_PROPERTY_VIOLATED_BEHAVIOR: 2112,
  TLC_DEADLOCK_REACHED: 2114,
  TLC_TEMPORAL_PROPERTY_VIOLATED: 2116,
  TLC_BACK_TO_STATE: 2122,
  TLC_FINISHED: 2186,
  TLC_INIT_GENERATED1: 2190,
  TLC_INIT_GENERATED2: 2191,
  TLC_STATS: 2199,
  TLC_PROGRESS_STATS: 2200,
  TLC_STATE_PRINT2: 2217,
  TLC_STATE_PRINT3: 2218,
  TLC_SANY_END: 2219,
  TLC_SANY_START: 2220,
} as const;

export const LEVEL = { NONE: 0, ERROR: 1, TLCBUG: 2, WARNING: 3, STATE: 4 } as const;

export type Outcome = "broken" | "holds" | "not checked";

export type Verdict = {
  rule: Rule;
  outcome: Outcome;
  messages: Iterable<Part> | undefined;
};

export type Property = Verdict & { bug: Lasso | undefined; initialOnly: boolean };

export type Stop = { status: number | null; message: string };

export type CheckResult = {
  spec: Spec & { folder: string };
  graph: Graph;
  paths: Bug[] | undefined;
  rules: Verdict[];
  properties: Property[];
  exit: 0 | 1 | 2;
  stop: Stop | undefined;
  drawing: { status: number | null } | undefined;
  states: { distinct: number; initial: number; complete: boolean; cut: boolean };
  messages: Iterable<Part>;
};

export const RERUN_STATES = 100_000;

export const CHART_STATES = 500;

export type View = {
  state?: (vars: Vars) => unknown;
  step?: (action: string, from: Vars, to: Vars) => unknown;
  group?: (vars: Vars) => unknown;
  colors?: { [group: string]: string };
  title?: string;
};

export const checked = Symbol("checked");

export type CheckedView = View & { readonly [checked]: true };

export type Shape = { [region: string]: string[] };

export type Walk = {
  ids: string[];
  states: State[];
  index: Map<string, number>;
  nameOf: string[];
  nameRank: Int32Array;
  from: Int32Array;
  to: Int32Array;
  action: Int32Array;
  depth: Int32Array;
  via: Int32Array;
  reached: Int32Array;
  starts: number[];
};

export type Hidden = null;

export type Answers = {
  names: string[];
  shapes: Shape[];
  labels: (string | Hidden)[];
  group: (i: number) => unknown;
};

export type Labels = Answers & {
  drawnLabels: string[];
  keys: string[][];
  kinds: Int32Array[];
  sizes: number[];
  sorted: Int32Array;
  pathStepIndex: Map<Step, number>;
  pathSteps: Uint8Array;
  together: Set<string>;
  notes: string[];
};

export type Story = { step?: string; state: Shape }[];

export type ChartState = {
  path: string[];
  start: boolean;
  members: number[];
  works: boolean;
  lead: boolean;
  repeats: boolean;
  breaks: { rule: Rule; always: boolean }[];
  group: unknown;
};

export type Condition =
  | { kind: "and" | "or"; otherKeys: Set<string>[] }
  | { kind: "tuples"; otherTuples: Set<string> };

export type Arrow = {
  from: string;
  to: string;
  label: string;
  condition: Condition;
  when?: string;
};

export type ChartStep = {
  from: string[];
  to: string[];
  label: string;
  when: string | undefined;
};

export type Region = {
  name: string;
  states: ChartState[];
  steps: ChartStep[];
  arrows: Arrow[];
};

export type Chart = {
  title: string | undefined;
  regions: Region[];
  notes: string[];
  inside: number;
  quiet: number;
  colors: { [group: string]: string };
  paths: string[];
  loops: string[];
  lie?: string;
};

export const isRecord = (v: unknown): v is { [key: string]: unknown } =>
  typeof v === "object" && v !== null && !Array.isArray(v);

export const isStrings = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((s) => typeof s === "string");

export const PART = 1 << 24;

export const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export const list = (items: string[], and = "and") =>
  items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} ${and} ${items.at(-1)}`;

const ESCAPES: { [c: string]: string } = {
  '"': '\\"',
  "\\": "\\\\",
  "\n": "\\n",
  "\t": "\\t",
  "\r": "\\r",
  "\f": "\\f",
};
const quote = (s: string) => `"${s.replace(/["\\\n\t\r\f]/g, (c) => ESCAPES[c])}"`;

const joined = (items: Value[], sep: string) => {
  let s = "";
  for (let i = 0; i < items.length; i++) s += (i ? sep : "") + show(items[i]);
  return s;
};

export const show = (v: Value): string => {
  switch (typeof v) {
    case "boolean":
      return v ? "TRUE" : "FALSE";
    case "number":
      return String(v);
    case "string":
      return quote(v);
  }
  switch (v.kind) {
    case "model":
      return v.name;
    case "interval":
      return `${v.lo}..${v.hi}`;
    case "set":
      return `{${joined(v.members, ", ")}}`;
    case "function": {
      if (v.printedAs === "tuple") return `<<${joined(v.values, ", ")}>>`;
      const record = v.printedAs === "record";
      let s = record ? "[" : "(";
      for (let i = 0; i < v.keys.length; i++)
        s += record
          ? `${i ? ", " : ""}${String(v.keys[i])} |-> ${show(v.values[i])}`
          : `${i ? " @@ " : ""}${show(v.keys[i])} :> ${show(v.values[i])}`;
      return s + (record ? "]" : ")");
    }
  }
};

export const must = <K, V>(map: ReadonlyMap<K, V>, key: K): V => {
  const value = map.get(key);
  if (value === undefined) throw new Error(`The chart lost track of ${JSON.stringify(key)}.`);
  return value;
};

export const append = <K, V>(groups: Map<K, V[]>, key: K, item: V) => {
  const group = groups.get(key);
  if (group) group.push(item);
  else groups.set(key, [item]);
};

export const seqOf = (bug: Bug, index: ReadonlyMap<string, number>) => {
  const seq = [must(index, bug.start)];
  for (const p of bug.path) seq.push(must(index, p.state));
  return seq;
};

export const loopOf = (bug: Bug, index: ReadonlyMap<string, number>) =>
  new Set(bug.loop === undefined ? [] : seqOf(bug, index).slice(bug.loop));

export const defaultState = (vars: Vars) => {
  const entries = Object.entries(vars);
  if (entries.length === 1) return show(entries[0][1]);
  const parts: string[] = [];
  for (const [k, v] of entries) parts.push(`${k}=${show(v)}`);
  return parts.join(" ");
};

export const stateText = (vars: Vars) => {
  const parts: string[] = [];
  for (const [k, v] of Object.entries(vars)) parts.push(`${k} = ${show(v)}`);
  return parts.join(" /\\ ");
};

export const count = (n: number) => {
  const items = new Int32Array(n);
  for (let i = 0; i < n; i++) items[i] = i;
  return items;
};

export const sortBy = (items: Int32Array, keys: Int32Array[]) => {
  for (let k = keys.length - 1; k >= 0; k--) {
    const key = keys[k];
    let size = 0;
    for (let p = 0; p < items.length; p++) if (key[items[p]] >= size) size = key[items[p]] + 1;
    const start = new Int32Array(size + 1);
    for (let p = 0; p < items.length; p++) start[key[items[p]] + 1]++;
    for (let v = 0; v < size; v++) start[v + 1] += start[v];
    const sorted = new Int32Array(items.length);
    for (let p = 0; p < items.length; p++) sorted[start[key[items[p]]]++] = items[p];
    items = sorted;
  }
  return items;
};

export const tupleKey = (parts: unknown[]) => JSON.stringify(parts);
export const unkey = (k: string) => {
  const parts: unknown = JSON.parse(k);
  if (!isStrings(parts)) throw new Error(`The chart cannot read the key ${k}.`);
  return parts;
};

export function holds(condition: Condition, others: string[]) {
  switch (condition.kind) {
    case "and":
      for (let j = 0; j < others.length; j++)
        if (!condition.otherKeys[j].has(others[j])) return false;
      return true;
    case "or":
      for (let j = 0; j < others.length; j++)
        if (condition.otherKeys[j].has(others[j])) return true;
      return false;
    case "tuples":
      return condition.otherTuples.has(tupleKey(others));
  }
}

export const ruleKey = (rule: Rule) => tupleKey([rule.kind, rule.name]);

export const hasRule = (rules: Rule[], rule: Rule) => {
  for (const r of rules) if (r.kind === rule.kind && r.name === rule.name) return true;
  return false;
};

const ascending = (keys: string[]) => {
  for (let i = 1; i < keys.length; i++) if (keys[i - 1] > keys[i]) return false;
  return true;
};

const span = (lo: number, hi: number) => (hi > lo ? `${lo}..${hi}` : String(lo));

const setKey = (members: Value[]) => {
  const ints: number[] = [];
  let others: string[] = [];
  for (const m of members)
    if (typeof m === "number") ints.push(m);
    else others.push(key(m));
  for (let i = 1; i < ints.length; i++)
    if (ints[i - 1] >= ints[i]) {
      ints.sort((a, b) => a - b);
      break;
    }
  if (!ascending(others)) others = others.sort(byText);
  let s = "{";
  for (let i = 0; i < ints.length;) {
    let j = i;
    while (j + 1 < ints.length && ints[j + 1] - ints[j] <= 1) j++;
    s += `${s.length > 1 ? "," : ""}${span(ints[i], ints[j])}`;
    i = j + 1;
  }
  for (let i = 0; i < others.length; i++)
    if (!i || others[i] !== others[i - 1]) s += (s.length > 1 ? "," : "") + others[i];
  return s + "}";
};

const functionKey = ({ keys, values }: { keys: Value[]; values: Value[] }) => {
  const order: number[] = [];
  const keyTexts: string[] = [];
  let ints = 0;
  for (let i = 0; i < keys.length; i++) {
    order.push(i);
    keyTexts.push(key(keys[i]));
    if (typeof keys[i] === "number") ints++;
  }
  const rank = (i: number) => (typeof keys[i] === "number" ? (keys[i] as number) : Infinity);
  order.sort((a, b) => rank(a) - rank(b) || byText(keyTexts[a], keyTexts[b]) || a - b);
  let tuple = ints === keys.length;
  for (let i = 0; tuple && i < order.length; i++) tuple = keys[order[i]] === i + 1;
  let s = tuple ? "<<" : "(";
  for (let i = 0, kept = 0; i < order.length; i++) {
    const k = order[i];
    if (i && keyTexts[k] === keyTexts[order[i - 1]]) continue;
    const v = key(values[k]);
    s += tuple ? `${kept++ ? "," : ""}${v}` : `${kept++ ? "@@" : ""}${keyTexts[k]}:>${v}`;
  }
  return s + (tuple ? ">>" : ")");
};

const keys = new WeakMap<object, string>();

export const key = (v: Value): string => {
  switch (typeof v) {
    case "boolean":
      return v ? "TRUE" : "FALSE";
    case "number":
      return String(v);
    case "string":
      return JSON.stringify(v);
  }
  if (v.kind === "model") return v.name;
  let k = keys.get(v);
  if (k === undefined) {
    k =
      v.kind === "interval"
        ? `{${v.lo > v.hi ? "" : span(v.lo, v.hi)}}`
        : v.kind === "set"
          ? setKey(v.members)
          : functionKey(v);
    keys.set(v, k);
  }
  return k;
};

export const stateKey = (values: Value[]) => {
  let k = "";
  for (let i = 0; i < values.length; i++) k += (i ? "," : "") + key(values[i]);
  return k;
};

export const memo = <K, V>(make: (k: K) => V, limit = 1 << 16) => {
  const cache = new Map<K, V>();
  return (k: K) => {
    let v = cache.get(k);
    if (v === undefined) {
      if (cache.size >= limit) cache.clear();
      cache.set(k, (v = make(k)));
    }
    return v;
  };
};

export const valuesOf = (vars: Vars, names: string[]) => {
  const values: Value[] = [];
  for (const n of names) values.push(vars[n]);
  return values;
};

export const findTrace = <Id>(
  counterexample: TraceState[],
  names: string[],
  rule: Rule,
  find: Find<Id>,
) => {
  const trace: (TraceState & { values: Value[]; id: Id | undefined })[] = [];
  for (const { action, vars } of counterexample) {
    const values = valuesOf(vars, names);
    trace.push({ action, vars, values, id: find(values) });
  }
  const end = trace.length - 1;
  if (end < 0) throw new Error(`TLC's trace for ${rule.name} has no states.`);
  for (let i = 0; i < end; i++)
    if (trace[i].id === undefined)
      throw new Error(
        `TLC's trace for ${rule.name} has a state before its last that the dump does not list.`,
      );
  return trace;
};

export const findLoop = <Id>({ seq, loop }: Trace, names: string[], find: Find<Id>) => {
  const found: { action: string; id: Id | undefined }[] = [];
  for (const { action, vars } of seq)
    found.push({ action, id: vars && find(valuesOf(vars, names)) });
  return { seq: found, loop };
};

export const pastState = (
  vars: Vars,
  start: boolean,
  marked: Iterable<Rule>,
  excluded: boolean,
): PastState => {
  const breaks: Rule[] = [];
  for (const r of marked) if (!hasRule(breaks, r)) breaks.push(r);
  return { vars, start, breaks, ends: [], past: true, excluded };
};

export const CHECK_DEADLOCK = "CHECK_DEADLOCK";

const deadlockRule = ({ invariants, properties }: Spec): Rule => ({
  kind: "deadlock",
  name:
    invariants.includes("NoDeadlock") || properties.includes("NoDeadlock")
      ? CHECK_DEADLOCK
      : "NoDeadlock",
});

export const hasSection = ({ written }: Spec, ...keys: string[]) => {
  for (const s of written) if (keys.includes(s.key)) return true;
  return false;
};

export const stateRules = (spec: Spec) => {
  const rules: Rule[] = [];
  for (const name of spec.invariants) rules.push({ kind: "invariant", name });
  if (spec.deadlock) rules.push(deadlockRule(spec));
  return rules;
};



---

## Original file: skills/statechart/scripts/janitor.ts

import fs from "node:fs";
import { finished } from "node:stream/promises";
import { killGroup } from "./kill.ts";

const [pid, ...dirs] = process.argv.slice(2);

let input = "";
process.stdin.setEncoding("utf8").on("data", (chunk: string) => (input += chunk));
await finished(process.stdin).catch(() => {});
const running = !input.includes("exited");
const groupOutlivesWorker = process.platform !== "win32";
if (running || groupOutlivesWorker) await killGroup(Number(pid));
for (const dir of dirs) fs.rmSync(dir, { recursive: true, force: true });



---

## Original file: skills/statechart/scripts/kill.ts

import { spawn } from "node:child_process";

export const killGroup = (pid: number) =>
  new Promise<void>((resolve) => {
    if (process.platform === "win32") {
      spawn("taskkill", ["/pid", String(pid), "/t", "/f"], { stdio: "ignore" })
        .on("error", () => resolve())
        .on("exit", () => resolve());
      return;
    }
    try {
      process.kill(-pid, "SIGKILL");
    } catch {}
    resolve();
  });



---

## Original file: skills/statechart/scripts/lean/Extract.lean

import Lean

open Lean Elab

private def kindStr : ConstantInfo → String
  | .axiomInfo _ => "axiom"
  | .defnInfo _ => "def"
  | .thmInfo _ => "theorem"
  | .opaqueInfo _ => "opaque"
  | .quotInfo _ => "quot"
  | .inductInfo _ => "inductive"
  | .ctorInfo _ => "constructor"
  | .recInfo _ => "recursor"

private structure SorryHit where
  synthetic : Bool
  at? : Option (Nat × Nat)

private structure ScanState where
  visited : Std.HashSet Expr := {}
  uses : NameSet := {}
  sorries : Array SorryHit := #[]

private partial def scanExprAux (e : Expr) : StateM ScanState Unit := do
  if (← get).visited.contains e then return
  modify fun s => { s with visited := s.visited.insert e }
  if e.isAppOf ``sorryAx then
    modify fun s => { s with uses := s.uses.insert ``sorryAx }
    let args := e.getAppArgs
    let syn := if args.size ≥ 2 then args[1]!.isConstOf ``Bool.true else false
    if let some view := Meta.isLabeledSorry? e then
      let at? := view.module?.map fun loc => (loc.range.pos.line, loc.range.pos.column)
      modify fun s => { s with sorries := s.sorries.push { synthetic := syn, at? } }
      if args.size ≥ 1 then
        match args[0]! with
        | .forallE _ _ body _ => scanExprAux body
        | ty => scanExprAux ty
      for i in [3:args.size] do
        scanExprAux args[i]!
    else
      modify fun s => { s with sorries := s.sorries.push { synthetic := syn, at? := none } }
      if args.size ≥ 1 then
        scanExprAux args[0]!
      for i in [2:args.size] do
        scanExprAux args[i]!
    return
  match e with
  | .const c _ =>
    if c == ``sorryAx then
      modify fun s => {
        s with
        uses := s.uses.insert ``sorryAx
        sorries := s.sorries.push { synthetic := false, at? := none }
      }
    else
      modify fun s => { s with uses := s.uses.insert c }
  | .app f a =>
    scanExprAux f
    scanExprAux a
  | .lam _ d b _ =>
    scanExprAux d
    scanExprAux b
  | .forallE _ d b _ =>
    scanExprAux d
    scanExprAux b
  | .letE _ t v b _ =>
    scanExprAux t
    scanExprAux v
    scanExprAux b
  | .mdata _ b =>
    scanExprAux b
  | .proj typeName _ b =>
    modify fun s => { s with uses := s.uses.insert typeName }
    scanExprAux b
  | _ => pure ()

private def scanConstant (ci : ConstantInfo) : NameSet × Array SorryHit :=
  let m : StateM ScanState Unit := do
    scanExprAux ci.type
    if let some v := ci.value? (allowOpaque := true) then
      scanExprAux v
    match ci with
    | .inductInfo i =>
      for c in i.ctors do
        modify fun s => { s with uses := s.uses.insert c }
    | .ctorInfo c =>
      modify fun s => { s with uses := s.uses.insert c.induct }
    | .recInfo r =>
      for n in r.all do
        modify fun s => { s with uses := s.uses.insert n }
    | _ => pure ()
  let (_, st) := m.run {}
  (st.uses, st.sorries)

private def isCompilerGeneratedThm (env : Environment) (n : Name) : CoreM Bool := do
  let u := privateToUserName n
  if u.hasMacroScopes then return true
  if isReservedName env u then return true
  if isAuxRecursor env n then return true
  if isNoConfusion env n then return true
  if Meta.isMatcherCore env n then return true
  if ← Lean.isProjectionFn n then return true
  if let .str parent s := u then
    if env.isConstructor parent && s ∈ ["injEq", "inj", "sizeOf_spec", "elim", "noConfusion"] then
      return true
    if let some (.inductInfo _) := env.find? parent then
      if s.startsWith "brecOn_" || s.startsWith "below_" then return true
      if s ∈ [casesOnSuffix, recOnSuffix, brecOnSuffix, belowSuffix,
          "ndrec", "ndrecOn", "noConfusionType", "noConfusion", "ofNat", "toCtorIdx", "ctorIdx",
          "ctorElim", "ctorElimType"] then
        return true
  return false

private def isAuxOrGenerated (env : Environment) (n : Name) : CoreM Bool := do
  let u := privateToUserName n
  if u.isInternalDetail then return true
  if ← isAutoDeclOrPrivate_Internal u then return true
  if isAuxRecursor env n then return true
  if isNoConfusion env n then return true
  if Meta.isMatcherCore env n then return true
  if ← Lean.isProjectionFn n then return true
  return false

private def classifyDecl (env : Environment) (target : Name) (n : Name) (ci : ConstantInfo)
    : CoreM (Bool × Bool) := do
  if ci matches .axiomInfo _ then
    return (true, false)
  if ci matches .ctorInfo _ | .recInfo _ | .quotInfo _ then
    return (false, false)
  let ranges ← findDeclarationRanges? n
  if n == target then
    return (true, false)
  if ranges.isNone then
    return (false, false)
  match ci with
  | .thmInfo _ =>
    if ← isCompilerGeneratedThm env n then
      return (false, false)
    return (true, false)
  | .defnInfo _ | .opaqueInfo _ | .inductInfo _ =>
    if ← isAuxOrGenerated env n then
      return (false, false)
    return (false, true)
  | _ => return (false, false)

private def ppType (env : Environment) (e : Expr) : IO String := do
  try
    let fmt ← ((PrettyPrinter.ppExpr e : MetaM Format).run' : CoreM Format).toIO'
      { fileName := "<statechart>", fileMap := default } { env }
    return fmt.pretty 80
  catch _ =>
    return toString e

private def spanToJson (sLine sCol eLine eCol : Nat) : Json :=
  Json.mkObj [
    ("line", toJson sLine),
    ("column", toJson sCol),
    ("endLine", toJson eLine),
    ("endColumn", toJson eCol)
  ]

private def placeToJson (line col : Nat) : Json :=
  Json.mkObj [("line", toJson line), ("column", toJson col)]

private def resolveTarget (env : Environment) (query : String) : CoreM (Except String Name) := do
  let localDecls := env.constants.foldStage2 (fun acc n ci => acc.push (n, ci)) #[]
  let mut exact : Array Name := #[]
  let mut suffix : Array Name := #[]
  let mut candidates : Array String := #[]
  for (n, ci) in localDecls do
    let u := privateToUserName n
    let fullStr := n.toString
    let userStr := u.toString
    if fullStr == query || userStr == query then
      exact := exact.push n
    let isCandidate ←
      if ci matches .thmInfo _ then
        let ranges ← findDeclarationRanges? n
        pure (ranges.isSome && !(← isCompilerGeneratedThm env n))
      else if ci matches .axiomInfo _ then
        pure true
      else
        pure false
    if isCandidate then
      candidates := candidates.push userStr
      if userStr.endsWith ("." ++ query) then
        suffix := suffix.push n
  if exact.size == 1 then
    return .ok exact[0]!
  if exact.size > 1 then
    let shown := exact.toList.map Name.toString |>.mergeSort (· < ·)
    return .error s!"ambiguous theorem name '{query}': {", ".intercalate shown}"
  if suffix.size == 1 then
    return .ok suffix[0]!
  if suffix.size > 1 then
    let shown := suffix.toList.map (fun n => (privateToUserName n).toString) |>.mergeSort (· < ·)
    return .error s!"ambiguous theorem name '{query}': {", ".intercalate shown}"
  let sorted := candidates.toList.eraseDups.mergeSort (· < ·)
  let preview := if sorted.isEmpty then "(none)" else ", ".intercalate (sorted.take 20)
  return .error s!"theorem '{query}' not found. Candidates: {preview}"

private def rangeContained (outer inner : Syntax.Range) : Bool :=
  outer.start.byteIdx ≤ inner.start.byteIdx && inner.stop.byteIdx ≤ outer.stop.byteIdx

private def inAnyRange (ranges : Array Syntax.Range) (r : Syntax.Range) : Bool :=
  ranges.any (fun outer => rangeContained outer r)

private partial def unwrapParenTerm (stx : Syntax) : Syntax :=
  if stx.getKind == ``Lean.Parser.Term.paren && stx.getNumArgs == 3 then
    let inner := stx.getArg 1
    if inner.getKind == ``Lean.Parser.Term.byTactic
        || inner.getKind == ``Lean.Parser.Term.structInst
        || inner.getKind == ``Lean.Parser.Term.paren then
      unwrapParenTerm inner
    else
      stx
  else
    stx

private partial def extractStructFieldEntries (stx : Syntax)
    (acc : Array (List Name × Option Syntax) := #[]) : Array (List Name × Option Syntax) :=
  let kind := stx.getKind
  if kind == ``Lean.Parser.Term.structInstField then
    let path : List Name :=
      if stx.getNumArgs > 0 then
        let lval := stx.getArg 0
        if lval.getKind == ``Lean.Parser.Term.structInstLVal && lval.getNumArgs >= 2
            && (lval.getArg 1).getNumArgs == 0 then
          match lval.getArg 0 with
          | .ident _ _ fn _ => fn.eraseMacroScopes.components
          | _ => []
        else
          []
      else
        []
    let nested? : Option Syntax :=
      if stx.getNumArgs > 1 then
        (stx.getArg 1).getArgs.foldl (init := none) fun found arg =>
          match found with
          | some s => some s
          | none =>
            if arg.getKind == ``Lean.Parser.Term.structInstFieldDef && arg.getNumArgs > 0 then
              let rhs := unwrapParenTerm (arg.getArg (arg.getNumArgs - 1))
              if rhs.getKind == ``Lean.Parser.Term.structInst && rhs.getNumArgs >= 4 then
                some (rhs.getArg 2)
              else
                none
            else
              none
      else
        none
    acc.push (path, nested?)
  else if kind == ``Lean.Parser.Term.structInstFields || kind == `null then
    stx.getArgs.foldl (init := acc) fun a arg => extractStructFieldEntries arg a
  else
    acc

private def projectFieldType (sName : Name) (dummy : Expr) (f : Name) : MetaM (Option Expr) := do
  try
    let proj ← Meta.mkProjection dummy f
    return some (← Meta.inferType proj)
  catch _ =>
    let env ← getEnv
    match findField? env sName f with
    | none => return none
    | some parentStruct =>
      match getPathToBaseStructure? env parentStruct sName with
      | none => return none
      | some basePath =>
        try
          let mut cur := dummy
          for projFn in basePath do
            cur ← Meta.mkAppM projFn #[cur]
          let proj ← Meta.mkProjection cur f
          return some (← Meta.inferType proj)
        catch _ =>
          return none

private partial def hasMissingStructFields (expectedType : Expr)
    (entries : Array (List Name × Option Syntax)) : MetaM Bool := do
  Meta.forallTelescopeReducing expectedType fun _ ret => do
    let ret ← Meta.whnf ret
    let some sName := ret.getAppFn.constName? | return false
    let env ← getEnv
    if !isStructure env sName then return false
    let allFields := getStructureFieldsFlattened env sName (includeSubobjectFields := false)
    let dummy ← Meta.mkFreshExprMVar ret
    let mut covered : NameSet := {}
    let mut dottedGroups : Std.HashMap Name (Array (List Name × Option Syntax)) := {}
    let markField (cov : NameSet) (f : Name) : NameSet :=
      match isSubobjectField? env sName f with
      | some parentStruct =>
        (getStructureFieldsFlattened env parentStruct (includeSubobjectFields := false)).foldl
          (init := cov) fun acc pf => acc.insert pf
      | none => cov.insert f
    for (path, nested?) in entries do
      match path with
      | [f] =>
        if let some nestedFieldsStx := nested? then
          match ← projectFieldType sName dummy f with
          | some ft =>
            if ← hasMissingStructFields ft (extractStructFieldEntries nestedFieldsStx) then
              return true
          | none => return true
        covered := markField covered f
      | f :: rest =>
        let prev := dottedGroups.getD f #[]
        dottedGroups := dottedGroups.insert f (prev.push (rest, nested?))
      | [] => return true
    for (f, subEntries) in dottedGroups.toArray do
      match ← projectFieldType sName dummy f with
      | some ft =>
        if ← hasMissingStructFields ft subEntries then
          return true
        covered := markField covered f
      | none => return true
    return allFields.any (!covered.contains ·)

mutual
private partial def collectTermBodyParts (rhs : Syntax) (exactByAcc : Array Syntax.Range)
    (hasTermPart : Bool) : Array Syntax.Range × Bool :=
  let t := unwrapParenTerm rhs
  if t.getKind == ``Lean.Parser.Term.byTactic then
    match t.getRange? (canonicalOnly := true) with
    | some r => (exactByAcc.push r, hasTermPart)
    | none => (exactByAcc, true)
  else if t.getKind == ``Lean.Parser.Term.structInst && t.getNumArgs >= 4 then
    let hasWith := (t.getArg 1).getNumArgs > 0
    let ellipsisNode := t.getArg 3
    let hasEllipsis := ellipsisNode.getNumArgs > 0 && (ellipsisNode.getArg 0).getNumArgs > 0
    collectStructInstFields (t.getArg 2) exactByAcc (hasTermPart || hasWith || hasEllipsis)
  else
    (exactByAcc, true)

private partial def collectStructInstFields (stx : Syntax) (exactByAcc : Array Syntax.Range)
    (hasTermPart : Bool) : Array Syntax.Range × Bool :=
  let kind := stx.getKind
  if kind == ``Lean.Parser.Term.structInstField then
    let init : Bool × Array Syntax.Range × Bool := (false, exactByAcc, hasTermPart)
    let (handled, acc, termFlag) :=
      if stx.getNumArgs > 1 then
        (stx.getArg 1).getArgs.foldl (init := init) fun (h, a, tp) arg =>
          let ak := arg.getKind
          if ak == ``Lean.Parser.Term.structInstFieldDef && arg.getNumArgs > 0 then
            let (a', tp') := collectTermBodyParts (arg.getArg (arg.getNumArgs - 1)) a tp
            (true, a', tp')
          else if ak == ``Lean.Parser.Term.structInstFieldEqns then
            let (a', tp', _) := collectMatchAltParts arg a tp #[]
            (true, a', tp')
          else
            (h, a, tp)
      else
        init
    if handled then (acc, termFlag) else (acc, true)
  else if kind == ``Lean.Parser.Term.structInstFields || kind == `null then
    stx.getArgs.foldl (init := (exactByAcc, hasTermPart)) fun (a, tp) arg =>
      collectStructInstFields arg a tp
  else if !stx.isAtom then
    (exactByAcc, true)
  else
    (exactByAcc, hasTermPart)

private partial def collectMatchAltParts (stx : Syntax) (exactByAcc : Array Syntax.Range)
    (hasTermPart : Bool) (structRoots : Array Syntax)
    : Array Syntax.Range × Bool × Array Syntax :=
  let kind := stx.getKind
  if kind == ``Lean.Parser.Term.matchAlt then
    let numArgs := stx.getNumArgs
    if numArgs > 0 then
      let rhs := unwrapParenTerm (stx.getArg (numArgs - 1))
      let (a', tp') := collectTermBodyParts rhs exactByAcc hasTermPart
      let sr' :=
        if rhs.getKind == ``Lean.Parser.Term.structInst && rhs.getNumArgs >= 4 then
          structRoots.push (rhs.getArg 2)
        else
          structRoots
      (a', tp', sr')
    else
      (exactByAcc, true, structRoots)
  else if kind == ``Lean.Parser.Term.match || kind == ``Lean.Parser.Term.byTactic then
    (exactByAcc, hasTermPart, structRoots)
  else
    stx.getArgs.foldl (init := (exactByAcc, hasTermPart, structRoots)) fun (a, tp, sr) arg =>
      collectMatchAltParts arg a tp sr
end

private partial def collectBodySpans (targetRange : Syntax.Range) (stx : Syntax)
    (bodyAcc termAcc exactByAcc : Array Syntax.Range) (hasTermPart : Bool)
    (structRoots : Array Syntax)
    : Array Syntax.Range × Array Syntax.Range × Array Syntax.Range × Bool × Array Syntax :=
  let kind := stx.getKind
  if kind == ``Lean.Parser.Term.whereDecls then
    (bodyAcc, termAcc, exactByAcc, hasTermPart, structRoots)
  else
    let (bodyAcc, termAcc, exactByAcc, hasTermPart, structRoots) :=
      match stx.getRange? (canonicalOnly := true) with
      | some r =>
        if rangeContained targetRange r then
          if kind == ``Lean.Parser.Command.declValSimple then
            let (exactByAcc, hasTermPart, structRoots) :=
              if stx.getNumArgs > 1 then
                let rhs := unwrapParenTerm (stx.getArg 1)
                if rhs.getKind == ``Lean.Parser.Term.byTactic then
                  let (e', tp') := collectTermBodyParts rhs exactByAcc hasTermPart
                  (e', tp', structRoots)
                else if rhs.getKind == ``Lean.Parser.Term.structInst && rhs.getNumArgs >= 4 then
                  let (e', tp') := collectTermBodyParts rhs exactByAcc hasTermPart
                  (e', tp', structRoots.push (rhs.getArg 2))
                else
                  (exactByAcc, hasTermPart, structRoots)
              else
                (exactByAcc, hasTermPart, structRoots)
            (bodyAcc.push r, termAcc, exactByAcc, hasTermPart, structRoots)
          else if kind == ``Lean.Parser.Command.declValEqns then
            let (e', tp', sr') := collectMatchAltParts stx exactByAcc hasTermPart structRoots
            (bodyAcc.push r, termAcc, e', tp', sr')
          else if kind == ``Lean.Parser.Command.whereStructInst then
            let (e', tp', sr') :=
              if stx.getNumArgs > 1 then
                let fieldsStx := stx.getArg 1
                let (e', tp') := collectStructInstFields fieldsStx exactByAcc hasTermPart
                (e', tp', structRoots.push fieldsStx)
              else
                (exactByAcc, hasTermPart, structRoots)
            (bodyAcc.push r, termAcc, e', tp', sr')
          else if kind == ``Lean.Parser.Termination.decreasingBy then
            (bodyAcc, termAcc.push r, exactByAcc, hasTermPart, structRoots)
          else
            (bodyAcc, termAcc, exactByAcc, hasTermPart, structRoots)
        else
          (bodyAcc, termAcc, exactByAcc, hasTermPart, structRoots)
      | none => (bodyAcc, termAcc, exactByAcc, hasTermPart, structRoots)
    stx.getArgs.foldl
      (init := (bodyAcc, termAcc, exactByAcc, hasTermPart, structRoots))
      fun (b, t, e, tp, sr) arg => collectBodySpans targetRange arg b t e tp sr

private def isIdentChar (c : Char) : Bool :=
  c.isAlphanum || c == '_' || c == '\'' || c == '.'

private def listStartsWith (needle haystack : List Char) : Bool :=
  match needle, haystack with
  | [], _ => true
  | _ :: _, [] => false
  | n :: ns, h :: hs => n == h && listStartsWith ns hs

private def containsNameWord (haystack needle : String) : Bool :=
  if needle.isEmpty then false
  else
    let n := needle.toList
    let nLen := n.length
    let rec go (prevIdent : Bool) (rem : List Char) : Bool :=
      match rem with
      | [] => false
      | c :: cs =>
        if !prevIdent && listStartsWith n rem then
          match rem.drop nLen with
          | [] => true
          | next :: _ => if !isIdentChar next then true else go (isIdentChar c) cs
        else
          go (isIdentChar c) cs
    go false haystack.toList

private partial def findMutualRange (targetRange : Syntax.Range) (stx : Syntax)
    : Option Syntax.Range :=
  let here? :=
    if stx.getKind == ``Lean.Parser.Command.mutual then
      match stx.getRange? (canonicalOnly := true) with
      | some r => if rangeContained r targetRange then some r else none
      | none => none
    else none
  match here? with
  | some r => some r
  | none =>
    stx.getArgs.foldl (init := none) fun acc arg =>
      match acc with
      | some r => some r
      | none => findMutualRange targetRange arg

private structure RawRoot where
  goal : MVarId
  whereKind : String
  ctx : ContextInfo
  mctxBefore : MetavarContext
  mctxAfter : MetavarContext

private structure RawEvent where
  ti : TacticInfo
  ctx : ContextInfo
  range : Syntax.Range
  names : Array Name
  children : Array RawEvent
  rootMCtxAfter : MetavarContext

private def normalizeSpace (s : String) : String :=
  let parts := s.split Char.isWhitespace |>.toList.map (·.toString) |>.filter (!·.isEmpty)
  " ".intercalate parts

private def sliceInput (input : String) (sPos ePos : String.Pos.Raw) : String :=
  if sPos.byteIdx ≤ ePos.byteIdx && ePos.byteIdx ≤ input.utf8ByteSize then
    String.Pos.Raw.extract input sPos ePos
  else
    ""

private def elideStepText (input : String) (fileMap : FileMap) (range : Syntax.Range)
    (children : Array RawEvent) : String :=
  let startLine := (fileMap.toPosition range.start).line
  let endLine := (fileMap.toPosition range.stop).line
  let full := sliceInput input range.start range.stop
  if startLine == endLine then
    normalizeSpace full
  else
    let earliest? := children.foldl (init := none) fun acc ch =>
      if ch.range.start.byteIdx > range.start.byteIdx then
        match acc with
        | none => some ch.range.start
        | some p => some (if ch.range.start.byteIdx < p.byteIdx then ch.range.start else p)
      else acc
    match earliest? with
    | some cStart =>
      let prefixText := sliceInput input range.start cStart
      let lines := prefixText.splitOn "\n" |>.map (·.trimAscii.toString) |>.filter (!·.isEmpty)
      let trimmed :=
        match lines with
        | [] => normalizeSpace (full.splitOn "\n" |>.headD full)
        | first :: _ =>
          let clean :=
            if first.endsWith "|" then first.dropEnd 1 |>.trimAscii.toString
            else if first.endsWith "·" then first.dropEnd 1 |>.trimAscii.toString
            else first
          if clean.isEmpty then normalizeSpace (full.splitOn "\n" |>.headD full)
          else normalizeSpace clean
      trimmed
    | none => normalizeSpace full

private def isAssignedOrDelayed (mctx : MetavarContext) (m : MVarId) : Bool :=
  mctx.eAssignment.contains m || mctx.dAssignment.contains m

private structure ReachState where
  visitedExpr : Std.HashSet Expr := {}
  visitedMVar : Std.HashSet MVarId := {}
  found : Array MVarId := #[]

private partial def reachExpr (mctx : MetavarContext) (goalSet : Std.HashSet MVarId)
    (start : MVarId) (e : Expr) : StateM ReachState Unit := do
  if (← get).visitedExpr.contains e then return
  modify fun s => { s with visitedExpr := s.visitedExpr.insert e }
  match e with
  | .mvar m =>
    if m == start || (← get).visitedMVar.contains m then return
    modify fun s => { s with visitedMVar := s.visitedMVar.insert m }
    if goalSet.contains m then
      modify fun s => { s with found := s.found.push m }
      return
    if let some val := mctx.eAssignment.find? m then
      reachExpr mctx goalSet start val
    else if let some d := mctx.dAssignment.find? m then
      reachExpr mctx goalSet start (mkMVar d.mvarIdPending)
  | .app f a =>
    reachExpr mctx goalSet start f
    reachExpr mctx goalSet start a
  | .lam _ d b _ =>
    reachExpr mctx goalSet start d
    reachExpr mctx goalSet start b
  | .forallE _ d b _ =>
    reachExpr mctx goalSet start d
    reachExpr mctx goalSet start b
  | .letE _ t v b _ =>
    reachExpr mctx goalSet start t
    reachExpr mctx goalSet start v
    reachExpr mctx goalSet start b
  | .mdata _ b =>
    reachExpr mctx goalSet start b
  | .proj _ _ b =>
    reachExpr mctx goalSet start b
  | _ => pure ()

private def reachGoals (mctx : MetavarContext) (goalSet : Std.HashSet MVarId) (start : MVarId)
    : Array MVarId :=
  let m : StateM ReachState Unit := do
    if let some val := mctx.eAssignment.find? start then
      reachExpr mctx goalSet start val
    else if let some d := mctx.dAssignment.find? start then
      reachExpr mctx goalSet start (mkMVar d.mvarIdPending)
  let (_, st) := m.run {}
  st.found

private structure DirectScanState where
  visitedExpr : Std.HashSet Expr := {}
  visitedMVar : Std.HashSet MVarId := {}
  consts : NameSet := {}
  hasSyntheticSorry : Bool := false
  hasUserSorry : Bool := false

private partial def directScanExpr (mctx : MetavarContext) (goalSet : Std.HashSet MVarId)
    (start : MVarId) (e : Expr) : StateM DirectScanState Unit := do
  if (← get).visitedExpr.contains e then return
  modify fun s => { s with visitedExpr := s.visitedExpr.insert e }
  if e.isAppOf ``sorryAx then
    let args := e.getAppArgs
    let syn := if args.size ≥ 2 then args[1]!.isConstOf ``Bool.true else false
    modify fun s => {
      s with
      consts := s.consts.insert ``sorryAx
      hasSyntheticSorry := s.hasSyntheticSorry || syn
      hasUserSorry := s.hasUserSorry || !syn
    }
    return
  match e with
  | .const c _ =>
    if c == ``sorryAx then
      modify fun s => { s with consts := s.consts.insert ``sorryAx, hasUserSorry := true }
    else
      modify fun s => { s with consts := s.consts.insert c }
  | .mvar m =>
    if m == start || (← get).visitedMVar.contains m then return
    modify fun s => { s with visitedMVar := s.visitedMVar.insert m }
    if goalSet.contains m then return
    if let some val := mctx.eAssignment.find? m then
      directScanExpr mctx goalSet start val
    else if let some d := mctx.dAssignment.find? m then
      directScanExpr mctx goalSet start (mkMVar d.mvarIdPending)
  | .app f a =>
    directScanExpr mctx goalSet start f
    directScanExpr mctx goalSet start a
  | .lam _ d b _ =>
    directScanExpr mctx goalSet start d
    directScanExpr mctx goalSet start b
  | .forallE _ d b _ =>
    directScanExpr mctx goalSet start d
    directScanExpr mctx goalSet start b
  | .letE _ t v b _ =>
    directScanExpr mctx goalSet start t
    directScanExpr mctx goalSet start v
    directScanExpr mctx goalSet start b
  | .mdata _ b =>
    directScanExpr mctx goalSet start b
  | .proj typeName _ b =>
    modify fun s => { s with consts := s.consts.insert typeName }
    directScanExpr mctx goalSet start b
  | _ => pure ()

private partial def isEffectivelyOpen (mctx : MetavarContext) (seen : Std.HashSet MVarId)
    (m : MVarId) : Bool :=
  if seen.contains m then true
  else if mctx.eAssignment.contains m then false
  else match mctx.dAssignment.find? m with
  | some d => isEffectivelyOpen mctx (seen.insert m) d.mvarIdPending
  | none => true

private def classifyGoalFinal (mctx : MetavarContext) (goalSet : Std.HashSet MVarId) (m : MVarId)
    : String × Option String :=
  if (mctx.findDecl? m).isNone then
    ("gone", none)
  else if isEffectivelyOpen mctx {} m then
    ("open", none)
  else
    let action : StateM DirectScanState Unit := do
      if let some val := mctx.eAssignment.find? m then
        directScanExpr mctx goalSet m val
      else if let some d := mctx.dAssignment.find? m then
        directScanExpr mctx goalSet m (mkMVar d.mvarIdPending)
    let (_, st) := action.run {}
    if st.hasSyntheticSorry then
      ("assigned", some "error")
    else if st.hasUserSorry then
      ("assigned", some "sorry")
    else
      ("assigned", some "proof")

private def directStepConsts (mctx : MetavarContext) (goalSet : Std.HashSet MVarId)
    (assigned : Array MVarId) : NameSet :=
  let action : StateM DirectScanState Unit := do
    for m in assigned do
      if let some val := mctx.eAssignment.find? m then
        directScanExpr mctx goalSet m val
      else if let some d := mctx.dAssignment.find? m then
        directScanExpr mctx goalSet m (mkMVar d.mvarIdPending)
  let (_, st) := action.run {}
  st.consts

private def inferRootWhere (exactBodyBySpans termSpans : Array Syntax.Range)
    (range : Syntax.Range) : String :=
  if inAnyRange termSpans range then
    "termination"
  else if exactBodyBySpans.any (fun b => b.start == range.start && b.stop == range.stop) then
    "body"
  else
    "term"

private structure TreeWalkCtx where
  target : Name
  input : String
  tacticKinds : Parser.SyntaxNodeKindSet
  exactBodyBySpans : Array Syntax.Range
  termSpans : Array Syntax.Range
  allAllowedSpans : Array Syntax.Range
  localAliases : Std.HashMap Name (Array Name)

private structure TreeWalkState where
  roots : Array RawRoot := #[]

private partial def walkInfoTree (w : TreeWalkCtx) (ctx? : Option ContextInfo)
    (rootMCtx? : Option MetavarContext) (collectNames : Bool) (tree : InfoTree)
    : StateM TreeWalkState (Array RawEvent × Array Name) := do
  match tree with
  | .context pci sub =>
    walkInfoTree w (pci.mergeIntoOuter? ctx?) rootMCtx? collectNames sub
  | .hole _ =>
    return (#[], #[])
  | .node info children =>
    match info with
    | .ofTacticInfo ti =>
      let isTarget := (ctx?.bind (·.parentDecl?)) == some w.target
      let range? := ti.stx.getRange? (canonicalOnly := true)
      match ctx?, range? with
      | some ctx, some range =>
        if isTarget && inAnyRange w.allAllowedSpans range then
          let kind := ti.stx.getKind
          if rootMCtx?.isNone && (kind == ``Lean.Parser.Term.byTactic
              || (inAnyRange w.termSpans range && (kind == ``Lean.Parser.Termination.decreasingBy
                  || w.tacticKinds.contains kind))) then
            let whereKind := inferRootWhere w.exactBodyBySpans w.termSpans range
            for g in ti.goalsBefore do
              modify fun s => {
                s with
                roots := s.roots.push {
                  goal := g
                  whereKind
                  ctx
                  mctxBefore := ti.mctxBefore
                  mctxAfter := ti.mctxAfter
                }
              }
            let mut evs : Array RawEvent := #[]
            for ch in children do
              let (cEvs, _) ← walkInfoTree w ctx? (some ti.mctxAfter) false ch
              evs := evs ++ cEvs
            if w.tacticKinds.contains kind then
              return (#[{
                ti
                ctx
                range
                names := #[]
                children := evs
                rootMCtxAfter := ti.mctxAfter
              }], #[])
            return (evs, #[])
          else if let some rMCtx := rootMCtx? then
            if w.tacticKinds.contains kind then
              let mut cEvs : Array RawEvent := #[]
              let mut cNames : Array Name := #[]
              for ch in children do
                let (es, ns) ← walkInfoTree w ctx? rootMCtx? true ch
                cEvs := cEvs ++ es
                cNames := cNames ++ ns
              return (#[{
                ti
                ctx
                range
                names := cNames
                children := cEvs
                rootMCtxAfter := rMCtx
              }], #[])
        let mut evs : Array RawEvent := #[]
        let mut names : Array Name := #[]
        for ch in children do
          let (es, ns) ← walkInfoTree w ctx? rootMCtx? collectNames ch
          evs := evs ++ es
          if collectNames then names := names ++ ns
        return (evs, names)
      | _, _ =>
        let mut evs : Array RawEvent := #[]
        let mut names : Array Name := #[]
        for ch in children do
          let (es, ns) ← walkInfoTree w ctx? rootMCtx? collectNames ch
          evs := evs ++ es
          if collectNames then names := names ++ ns
        return (evs, names)
    | .ofTermInfo termInfo =>
      let mut names : Array Name := #[]
      if collectNames && (termInfo.stx.getRange? (canonicalOnly := true)).isSome then
        match termInfo.expr.getAppFn with
        | .const c _ =>
          names := names.push c
        | .fvar fid =>
          if let some ldecl := termInfo.lctx.find? fid then
            if ldecl.isAuxDecl then
              let baseName := ldecl.userName.eraseMacroScopes
              if let some mapped := w.localAliases.get? baseName then
                for targetName in mapped do
                  names := names.push targetName
            if let some val := ldecl.value? then
              for c in val.getUsedConstants do
                names := names.push c
        | _ => pure ()
      let mut evs : Array RawEvent := #[]
      for ch in children do
        let (es, ns) ← walkInfoTree w ctx? rootMCtx? collectNames ch
        evs := evs ++ es
        if collectNames then names := names ++ ns
      return (evs, names)
    | _ =>
      let mut evs : Array RawEvent := #[]
      let mut names : Array Name := #[]
      for ch in children do
        let (es, ns) ← walkInfoTree w ctx? rootMCtx? collectNames ch
        evs := evs ++ es
        if collectNames then names := names ++ ns
      return (evs, names)

private structure GoalRecord where
  mvar : MVarId
  ctx : ContextInfo
  mctx : MetavarContext
  rootMCtxAfter : MetavarContext

private structure GoalCollector where
  idByMVar : Std.HashMap MVarId Nat := {}
  records : Array GoalRecord := #[]

private def registerGoal (mvar : MVarId) (ctx : ContextInfo) (mctx : MetavarContext)
    (rootMCtxAfter : MetavarContext) : StateM GoalCollector Unit := do
  if (← get).idByMVar.contains mvar then return
  if (mctx.findDecl? mvar).isNone then return
  let id := (← get).records.size
  modify fun s => {
    idByMVar := s.idByMVar.insert mvar id
    records := s.records.push { mvar, ctx, mctx, rootMCtxAfter }
  }

private partial def collectEventGoals (ev : RawEvent) : StateM GoalCollector Unit := do
  for g in ev.ti.goalsBefore do
    registerGoal g ev.ctx ev.ti.mctxBefore ev.rootMCtxAfter
  for ch in ev.children do
    collectEventGoals ch
  for g in ev.ti.goalsAfter do
    registerGoal g ev.ctx ev.ti.mctxAfter ev.rootMCtxAfter

private def ppExprLine (e : Expr) : MetaM String := do
  try
    let fmt ← PrettyPrinter.ppExpr (← instantiateMVars e)
    return normalizeSpace (fmt.pretty 1000)
  catch _ =>
    return normalizeSpace (toString e)

private structure HypItem where
  name : String
  type : String
  value : Option String
  deriving BEq, Hashable

private def ppGoalInfo (rec : GoalRecord) (goalSet : Std.HashSet MVarId)
    : IO (Option String × Array HypItem × String × String × Option String) := do
  let (finalStr, closedBy?) := classifyGoalFinal rec.rootMCtxAfter goalSet rec.mvar
  let action : MetaM (Option String × Array HypItem × String) := do
    match (← getMCtx).findDecl? rec.mvar with
    | none => return (none, #[], "?")
    | some mdecl =>
      let tag? :=
        if mdecl.userName.isAnonymous then none
        else some mdecl.userName.eraseMacroScopes.toString
      let tactic := mdecl.kind.isSyntheticOpaque
      let lctx : LocalContext := Id.run <| mdecl.lctx.sanitizeNames.run' { options := (← getOptions) }
      Meta.withLCtx lctx mdecl.localInstances do
        let mut hs : Array HypItem := #[]
        for ldecl in lctx do
          if ldecl.isAuxDecl || ldecl.isImplementationDetail then continue
          let hName := ldecl.userName.simpMacroScopes.toString
          let hType ← ppExprLine ldecl.type
          let hVal? ← match ldecl with
            | .ldecl _ _ _ _ val (nondep := false) .. =>
              let val ← instantiateMVars val
              if ← Meta.ppGoal.shouldShowLetValue tactic val then
                pure (some (← ppExprLine val))
              else
                pure (some "⋯")
            | _ => pure none
          hs := hs.push { name := hName, type := hType, value := hVal? }
        let tgt ← ppExprLine mdecl.type
        return (tag?, hs, tgt)
  let (tag?, hs, tgt) ←
    try
      let res ← rec.ctx.runCoreM (action.run {} { mctx := rec.mctx })
      pure res.1
    catch _ =>
      pure (none, #[], "?")
  return (tag?, hs, tgt, finalStr, closedBy?)

private structure StepEmitState where
  steps : Array Json := #[]

private partial def emitEvents (input : String) (fileMap : FileMap)
    (idByMVar : Std.HashMap MVarId Nat) (goalSet : Std.HashSet MVarId)
    (allGoalMVars : Array MVarId) (knownNames : NameSet) (ev : RawEvent)
    : StateM StepEmitState (Json × Std.HashSet MVarId) := do
  let stepId := (← get).steps.size
  let startPos := fileMap.toPosition ev.range.start
  let endPos := fileMap.toPosition ev.range.stop
  let text := elideStepText input fileMap ev.range ev.children

  let beforeIds := ev.ti.goalsBefore.toArray.filterMap (idByMVar.get? ·)
  let afterIds := ev.ti.goalsAfter.toArray.filterMap (idByMVar.get? ·)
  let mut assignedMVars : Array MVarId := #[]
  let mut assignedIds : Array Nat := #[]
  let mut declaredIds : Array Nat := #[]
  for m in allGoalMVars do
    let gid := idByMVar.get! m
    let wasAssigned := isAssignedOrDelayed ev.ti.mctxBefore m
    let nowAssigned := isAssignedOrDelayed ev.ti.mctxAfter m
    if !wasAssigned && nowAssigned then
      assignedMVars := assignedMVars.push m
      assignedIds := assignedIds.push gid
    let wasDecl := (ev.ti.mctxBefore.findDecl? m).isSome
    let nowDecl := (ev.ti.mctxAfter.findDecl? m).isSome
    if !wasDecl && nowDecl then
      declaredIds := declaredIds.push gid

  let mut reachJson : Array Json := #[]
  for m in assignedMVars do
    let gid := idByMVar.get! m
    let reached := reachGoals ev.ti.mctxAfter goalSet m |>.filterMap (idByMVar.get? ·)
    reachJson := reachJson.push (Json.arr #[toJson gid, toJson reached])

  modify fun s => { s with steps := s.steps.push Json.null }

  let mut childJsons : Array Json := #[]
  let mut childAssigned : Std.HashSet MVarId := {}
  for ch in ev.children do
    let (cj, ca) ← emitEvents input fileMap idByMVar goalSet allGoalMVars knownNames ch
    childJsons := childJsons.push cj
    for m in ca do
      childAssigned := childAssigned.insert m

  let ownAssignedMVars := assignedMVars.filter (!childAssigned.contains ·)
  let mut nameSet : NameSet := {}
  for n in ev.names do
    nameSet := nameSet.insert n
  if !ownAssignedMVars.isEmpty then
    let direct := directStepConsts ev.ti.mctxAfter goalSet ownAssignedMVars
    for c in direct.toArray do
      if knownNames.contains c then
        nameSet := nameSet.insert c

  let stepJson := Json.mkObj [
    ("id", toJson stepId),
    ("kind", toJson ev.ti.stx.getKind.toString),
    ("text", toJson text),
    ("span", spanToJson startPos.line startPos.column endPos.line endPos.column),
    ("names", toJson (nameSet.toArray.qsort Name.lt |>.map Name.toString))
  ]
  modify fun s => { s with steps := s.steps.set! stepId stepJson }

  let mut allAssigned := childAssigned
  for m in assignedMVars do
    allAssigned := allAssigned.insert m

  return (Json.mkObj [
    ("step", toJson stepId),
    ("before", toJson beforeIds),
    ("after", toJson afterIds),
    ("assigned", toJson assignedIds),
    ("declared", toJson declaredIds),
    ("reach", Json.arr reachJson),
    ("children", Json.arr childJsons)
  ], allAssigned)

private def posInDeclRange (r : DeclarationRange) (pos : Position) : Bool :=
  (r.pos.line < pos.line || (r.pos.line == pos.line && r.pos.column ≤ pos.column)) &&
  (pos.line < r.endPos.line || (pos.line == r.endPos.line && pos.column ≤ r.endPos.column))

private def rangeUnion (a b : DeclarationRange) : DeclarationRange :=
  let startPos :=
    if a.pos.line < b.pos.line || (a.pos.line == b.pos.line && a.pos.column ≤ b.pos.column) then
      a.pos
    else b.pos
  let endPos :=
    if a.endPos.line > b.endPos.line || (a.endPos.line == b.endPos.line && a.endPos.column ≥ b.endPos.column) then
      a.endPos
    else b.endPos
  { pos := startPos, endPos := endPos, charUtf16 := a.charUtf16, endCharUtf16 := a.endCharUtf16 }

private def extractOneTarget (setup : ModuleSetup) (filePath src : String)
    (inputCtx : Parser.InputContext) (finalState : Elab.Frontend.State)
    (privateEnv : Environment) (tacticKinds : Parser.SyntaxNodeKindSet)
    (localDeclRanges : Array (Name × DeclarationRange × Bool))
    (fileMessages : Array (String × Position × String)) (targetQuery : String)
    : IO (Except String Json) := do
  let coreCtx : Core.Context := { fileName := filePath, fileMap := inputCtx.fileMap }
  let targetRes ← (resolveTarget privateEnv targetQuery).toIO' coreCtx { env := privateEnv }
  let target ← match targetRes with
    | .ok n => pure n
    | .error msg => return .error msg

  let some targetCi := privateEnv.checked.get.find? target <|> privateEnv.find? target
    | return .error s!"theorem '{target}' not found in environment"
  if targetCi.isUnsafe then
    return .error s!"'{target}' is an unsafe declaration and cannot be checked as a theorem"
  if !(targetCi matches .thmInfo _ | .axiomInfo _) then
    return .error s!"'{target}' is a {kindStr targetCi}, not a theorem"

  let inPackage (n : Name) : Bool :=
    match privateEnv.getModuleIdxFor? n with
    | none => true
    | some idx =>
      let modName := privateEnv.header.moduleNames[idx.toNat]!
      match setup.package? with
      | some pkg =>
        setup.importArts.contains modName && privateEnv.getModulePackageByIdx? idx == some pkg
      | none => false

  let targetAxioms ← (collectAxioms target : CoreM (Array Name)).toIO' coreCtx { env := privateEnv }
  let targetRanges ← (findDeclarationRanges? target : CoreM (Option DeclarationRanges)).toIO'
    coreCtx { env := privateEnv }

  let targetByteRange? : Option Syntax.Range :=
    targetRanges.map fun r =>
      { start := inputCtx.fileMap.ofPosition r.range.pos
        stop := inputCtx.fileMap.ofPosition r.range.endPos }

  let mutualByteRange? : Option Syntax.Range :=
    match targetByteRange? with
    | some tr =>
      finalState.commands.foldl (init := none) fun acc cmd =>
        match acc with
        | some r => some r
        | none => findMutualRange tr cmd
    | none => none

  let ownRange? : Option DeclarationRange := targetRanges.map (·.range)

  let mutualDeclRange? : Option DeclarationRange :=
    mutualByteRange?.map fun mr =>
      let mPos := inputCtx.fileMap.toPosition mr.start
      let mEnd := inputCtx.fileMap.toPosition mr.stop
      { pos := mPos, endPos := mEnd, charUtf16 := mPos.column, endCharUtf16 := mEnd.column }

  let findOwnerOfPlace (pos : Position) : Option Name :=
    (localDeclRanges.find? fun (_, r, _) => posInDeclRange r pos).map (·.1)

  let mutualSiblingNames : Array Name :=
    match mutualDeclRange? with
    | some mr =>
      localDeclRanges.foldl (init := #[]) fun acc (nm, r, isThm) =>
        if isThm && posInDeclRange mr r.pos && posInDeclRange mr r.endPos && !acc.contains nm then
          acc.push nm
        else
          acc
    | none => #[]

  let mut work : Array Name := #[target]
  let mut seen : NameSet := ({} : NameSet).insert target
  let mut knownNames : NameSet := {}
  let mut pendingDecls : Array (Name × ConstantInfo × Bool × Bool × NameSet × Array SorryHit) := #[]
  let mut outsideJson : Array Json := #[]

  let mut idx := 0
  while idx < work.size do
    let n := work[idx]!
    idx := idx + 1
    let some ci := privateEnv.checked.get.find? n <|> privateEnv.find? n | continue
    if inPackage n then
      knownNames := knownNames.insert n
      let (usesSet, sorryHits0) := scanConstant ci
      let (visible, isUserDef) ← (classifyDecl privateEnv target n ci).toIO'
        coreCtx { env := privateEnv }
      let usesArr := usesSet.toArray.qsort Name.lt
      for u in usesArr do
        if !seen.contains u then
          seen := seen.insert u
          work := work.push u
      pendingDecls := pendingDecls.push (n, ci, visible, isUserDef, usesSet, sorryHits0)
    else
      let axs ← (collectAxioms n : CoreM (Array Name)).toIO' coreCtx { env := privateEnv }
      if (ci matches .thmInfo _) || !axs.isEmpty then
        knownNames := knownNames.insert n
        let home := match privateEnv.getModuleIdxFor? n with
          | some mIdx => privateEnv.header.moduleNames[mIdx.toNat]!.toString
          | none => setup.name.toString
        outsideJson := outsideJson.push <| Json.mkObj [
          ("name", toJson n.toString),
          ("kind", toJson (kindStr ci)),
          ("home", toJson home),
          ("axioms", toJson (axs.qsort Name.lt |>.map Name.toString))
        ]

  let mut declsJson : Array Json := #[]
  for (n, ci, visible, isUserDef, usesSet, sorries0) in pendingDecls do
    let ranges ← (findDeclarationRanges? n : CoreM (Option DeclarationRanges)).toIO'
      coreCtx { env := privateEnv }
    let lineJson := match ranges with
      | some r => toJson r.selectionRange.pos.line
      | none => Json.null
    let docJson ← if visible then do
        let doc? ← findDocString? privateEnv n (includeBuiltin := false)
        pure (match doc? with | some d => toJson d.trimAscii.toString | none => Json.null)
      else pure Json.null
    let stmt ← if visible then ppType privateEnv ci.type else pure ""
    let isCurrentMod := (privateEnv.getModuleIdxFor? n).isNone
    let modStr := match privateEnv.getModuleIdxFor? n with
      | some mIdx => privateEnv.header.moduleNames[mIdx.toNat]!.toString
      | none => setup.name.toString
    let usesArr := usesSet.toArray.qsort Name.lt
    let mut seenSorryKeys : Std.HashSet String := {}
    let mut sorriesJson : Array Json := #[]
    for h in sorries0 do
      let key := match h.at? with
        | some (l, c) => s!"{h.synthetic}:{l}:{c}"
        | none => s!"{h.synthetic}:none"
      if !seenSorryKeys.contains key then
        seenSorryKeys := seenSorryKeys.insert key
        let ownerJson :=
          if isCurrentMod && !visible && !isUserDef then
            match h.at? with
            | some (l, c) =>
              match findOwnerOfPlace ⟨l, c⟩ with
              | some owner => toJson (privateToUserName owner).toString
              | none => Json.null
            | none => Json.null
          else
            Json.null
        sorriesJson := sorriesJson.push <| Json.mkObj [
          ("synthetic", toJson h.synthetic),
          ("at", match h.at? with | some (l, c) => placeToJson l c | none => Json.null),
          ("in", ownerJson)
        ]
    let groupNames :=
      if n == target then
        let gSet0 := ci.all.foldl (init := ({} : NameSet)) fun acc gn => acc.insert gn
        let gSet := mutualSiblingNames.foldl (init := gSet0) fun acc sib => acc.insert sib
        gSet.toArray.qsort Name.lt |>.map Name.toString
      else
        (ci.all.map Name.toString).toArray
    declsJson := declsJson.push <| Json.mkObj [
      ("name", toJson n.toString),
      ("userName", toJson (privateToUserName n).toString),
      ("kind", toJson (kindStr ci)),
      ("visible", toJson visible),
      ("isUserDef", toJson isUserDef),
      ("module", toJson modStr),
      ("line", lineJson),
      ("doc", docJson),
      ("statement", toJson stmt),
      ("group", toJson groupNames),
      ("uses", toJson (usesArr.map Name.toString)),
      ("sorries", Json.arr sorriesJson)
    ]

  let mut localAliases : Std.HashMap Name (Array Name) := {}
  let targetUser := privateToUserName target
  let targetPrefix := targetUser.toString ++ "."
  let parentPrefix :=
    match targetUser with
    | .str p _ => if p.isAnonymous then "" else p.toString ++ "."
    | _ => ""
  for (n, _, _, _, _, _) in pendingDecls do
    let u := privateToUserName n
    let uStr := u.toString
    if uStr.startsWith targetPrefix then
      let suffixStr := (uStr.drop targetPrefix.length).toString
      let aliasName := Name.mkSimple suffixStr
      let prev := localAliases.getD aliasName #[]
      if !prev.contains n then
        localAliases := localAliases.insert aliasName (prev.push n)
    else if !parentPrefix.isEmpty && uStr.startsWith parentPrefix then
      let suffixStr := (uStr.drop parentPrefix.length).toString
      let aliasName := Name.mkSimple suffixStr
      let prev := localAliases.getD aliasName #[]
      if !prev.contains n then
        localAliases := localAliases.insert aliasName (prev.push n)
  for sib in mutualSiblingNames do
    let u := privateToUserName sib
    if let .str _ leaf := u then
      let aliasName := Name.mkSimple leaf
      let prev := localAliases.getD aliasName #[]
      if !prev.contains sib then
        localAliases := localAliases.insert aliasName (prev.push sib)
  if let .str _ leaf := targetUser then
    let aliasName := Name.mkSimple leaf
    let prev := localAliases.getD aliasName #[]
    if !prev.contains target then
      localAliases := localAliases.insert aliasName (prev.push target)
  for (nm, _, isThm) in localDeclRanges do
    if isThm then
      let u := privateToUserName nm
      let uStr := u.toString
      if !parentPrefix.isEmpty && uStr.startsWith parentPrefix then
        let suffixStr := (uStr.drop parentPrefix.length).toString
        let aliasName := Name.mkSimple suffixStr
        let prev := localAliases.getD aliasName #[]
        if !prev.contains nm then
          localAliases := localAliases.insert aliasName (prev.push nm)
  for (nm, _, isThm) in localDeclRanges do
    if isThm then
      let u := privateToUserName nm
      if let .str _ leaf := u then
        let aliasName := Name.mkSimple leaf
        let prev := localAliases.getD aliasName #[]
        if prev.isEmpty then
          localAliases := localAliases.insert aliasName #[nm]

  let (bodySpans, termSpans, exactBodyBySpans, hasTermBodyPart, structRoots) :=
    match targetByteRange? with
    | some tr =>
      finalState.commands.foldl (init := (#[], #[], #[], false, #[]))
        fun (b, t, e, tp, sr) cmd => collectBodySpans tr cmd b t e tp sr
    | none => (#[], #[], #[], false, #[])

  let missingStructField ←
    if structRoots.isEmpty then pure false
    else do
      let mut anyMissing := false
      for fieldsStx in structRoots do
        if !anyMissing then
          let entries := extractStructFieldEntries fieldsStx
          let miss ←
            try
              (hasMissingStructFields targetCi.type entries).run' {} {}
                |>.toIO' coreCtx { env := privateEnv }
            catch _ => pure false
          if miss then anyMissing := true
      pure anyMissing

  let allAllowedSpans :=
    let combined := bodySpans ++ termSpans
    if combined.isEmpty then
      match targetByteRange? with
      | some tr => #[tr]
      | none => #[]
    else
      combined

  let walkCtx : TreeWalkCtx := {
    target
    input := src
    tacticKinds
    exactBodyBySpans
    termSpans
    allAllowedSpans
    localAliases
  }

  let (topEvents, walkState) :=
    (do
      let mut evs : Array RawEvent := #[]
      for tree in finalState.commandState.infoState.trees do
        let (tEvs, _) ← walkInfoTree walkCtx none none false tree
        evs := evs ++ tEvs
      return evs).run ({} : TreeWalkState)

  let scriptJson ←
    if walkState.roots.isEmpty then
      pure Json.null
    else do
      let (_, collector) :=
        (do
          for r in walkState.roots do
            registerGoal r.goal r.ctx r.mctxBefore r.mctxAfter
          for ev in topEvents do
            collectEventGoals ev).run ({} : GoalCollector)

      let mut goalSet : Std.HashSet MVarId := {}
      let mut allGoalMVars : Array MVarId := #[]
      for rec in collector.records do
        goalSet := goalSet.insert rec.mvar
        allGoalMVars := allGoalMVars.push rec.mvar

      let mut hypMap : Std.HashMap HypItem Nat := {}
      let mut hypsJson : Array Json := #[]
      let mut goalsJson : Array Json := #[]
      for (rec, gid) in collector.records.zipIdx do
        let (tag?, hs, tgt, finalStr, closedBy?) ← ppGoalInfo rec goalSet
        let mut hIds : Array Nat := #[]
        for h in hs do
          match hypMap.get? h with
          | some hid => hIds := hIds.push hid
          | none =>
            let hid := hypsJson.size
            hypMap := hypMap.insert h hid
            hypsJson := hypsJson.push <| Json.mkObj [
              ("name", toJson h.name),
              ("type", toJson h.type),
              ("value", match h.value with | some v => toJson v | none => Json.null)
            ]
            hIds := hIds.push hid
        goalsJson := goalsJson.push <| Json.mkObj [
          ("id", toJson gid),
          ("tag", match tag? with | some t => toJson t | none => Json.null),
          ("hyps", toJson hIds),
          ("target", toJson tgt),
          ("final", toJson finalStr),
          ("closedBy", match closedBy? with | some c => toJson c | none => Json.null)
        ]

      let mut rootsJson : Array Json := #[]
      let mut seenRootGoals : Std.HashSet Nat := {}
      let mut bodyRootCount := 0
      let mut hasTermRoot := false
      for r in walkState.roots do
        if let some gid := collector.idByMVar.get? r.goal then
          if !seenRootGoals.contains gid then
            seenRootGoals := seenRootGoals.insert gid
            if r.whereKind == "body" then bodyRootCount := bodyRootCount + 1
            else if r.whereKind == "term" then hasTermRoot := true
            rootsJson := rootsJson.push <| Json.mkObj [
              ("goal", toJson gid),
              ("where", toJson r.whereKind)
            ]

      let isPartial :=
        hasTermRoot || hasTermBodyPart || missingStructField || (bodyRootCount == 0)

      let (eventsJson, stepState) :=
        (topEvents.mapM fun ev => do
          let (ej, _) ← emitEvents src inputCtx.fileMap collector.idByMVar goalSet
            allGoalMVars knownNames ev
          return ej).run ({} : StepEmitState)

      let bodyText :=
        match bodySpans[0]? with
        | some b => sliceInput src b.start b.stop
        | none =>
          match targetByteRange? with
          | some tr => sliceInput src tr.start tr.stop
          | none => ""

      pure <| Json.mkObj [
        ("bodyText", toJson bodyText),
        ("roots", Json.arr rootsJson),
        ("goals", Json.arr goalsJson),
        ("hyps", Json.arr hypsJson),
        ("steps", Json.arr stepState.steps),
        ("events", Json.arr eventsJson),
        ("partial", toJson isPartial)
      ]

  let targetHasSorryAx := targetAxioms.contains ``sorryAx
  let targetUserName := (privateToUserName target).toString
  let targetShortName := ((privateToUserName target).updatePrefix .anonymous).toString
  let mut effectiveRange? := ownRange?
  let mut msgsJson : Array Json := #[]
  for (sev, pos, txt) in fileMessages do
    let inOwn := match ownRange? with
      | some r => posInDeclRange r pos
      | none => true
    let inMutualGroupErr :=
      !inOwn && sev == "error" && targetHasSorryAx &&
      (match mutualDeclRange? with
       | some mr =>
         posInDeclRange mr pos &&
         ((findOwnerOfPlace pos).isNone
           || containsNameWord txt targetUserName
           || containsNameWord txt targetShortName)
       | none => false)
    if inOwn || inMutualGroupErr then
      msgsJson := msgsJson.push <| Json.mkObj [
        ("severity", toJson sev),
        ("at", placeToJson pos.line pos.column),
        ("text", toJson txt)
      ]
      if inMutualGroupErr then
        let pt : DeclarationRange :=
          { pos, endPos := pos, charUtf16 := pos.column, endCharUtf16 := pos.column }
        effectiveRange? := some (match effectiveRange? with | some r => rangeUnion r pt | none => pt)

  let targetSpanJson := match effectiveRange? with
    | some r => spanToJson r.pos.line r.pos.column r.endPos.line r.endPos.column
    | none => spanToJson 1 0 1 0

  return .ok <| Json.mkObj [
    ("format", toJson (1 : Nat)),
    ("lean", toJson s!"v{Lean.versionString}"),
    ("file", toJson filePath),
    ("module", toJson setup.name.toString),
    ("package", match setup.package? with | some p => toJson p | none => Json.null),
    ("target", toJson target.toString),
    ("targetSpan", targetSpanJson),
    ("axioms", toJson (targetAxioms.qsort Name.lt |>.map Name.toString)),
    ("decls", Json.arr declsJson),
    ("outside", Json.arr outsideJson),
    ("script", scriptJson),
    ("messages", Json.arr msgsJson)
  ]

private unsafe def runExtract (setupPath outPath filePath : String) (targetQueries : Array String)
    : IO UInt32 := do
  initSearchPath (← getBuildDir)
  enableInitializersExecution
  let setup ← ModuleSetup.load setupPath
  for dynlib in setup.dynlibs do
    Lean.loadDynlib dynlib
  let input ← IO.FS.readFile filePath
  let inputCtx := Parser.mkInputContext input filePath
  let src := inputCtx.fileMap.source
  let (header, parserState, messages) ← Parser.parseHeader inputCtx
  if setup.isModule || HeaderSyntax.isModule header then
    IO.eprintln s!"statechart: Lean module-header files are not supported in v1 ({filePath})"
    return 2
  let opts := Elab.async.set setup.options.toOptions false
  let imports := setup.imports?.getD (HeaderSyntax.imports header)
  let (env, messages) ← Elab.processHeaderCore
    (HeaderSyntax.startPos header)
    imports
    false
    opts
    messages
    inputCtx
    (plugins := setup.plugins)
    (mainModule := setup.name)
    (package? := setup.package?)
    (arts := setup.importArts)
    (headerStx? := some header)
  let cmdState := { Command.mkState env messages opts with infoState.enabled := true }
  let finalState ← Elab.IO.processCommands inputCtx parserState cmdState
  let env := finalState.commandState.env
  let privateEnv := env.setExporting false
  let coreCtx : Core.Context := { fileName := filePath, fileMap := inputCtx.fileMap }

  let tacticKinds : Parser.SyntaxNodeKindSet :=
    match (Parser.parserExtension.getState privateEnv).categories.find? `tactic with
    | some cat => cat.kinds
    | none => {}

  let localDecls := privateEnv.constants.foldStage2 (fun acc n ci => acc.push (n, ci)) #[]
  let mut rawLocalRanges : Array (Name × DeclarationRange × Bool × Nat) := #[]
  for (n, ci) in localDecls do
    let isThm := ci matches .thmInfo _
    let isDef := ci matches .defnInfo _
    if isThm || isDef then
      let ranges ← (findDeclarationRanges? n : CoreM (Option DeclarationRanges)).toIO'
        coreCtx { env := privateEnv }
      if let some r := ranges then
        if !(← (isCompilerGeneratedThm privateEnv n).toIO' coreCtx { env := privateEnv }) then
          let sByte := (inputCtx.fileMap.ofPosition r.range.pos).byteIdx
          let eByte := (inputCtx.fileMap.ofPosition r.range.endPos).byteIdx
          let width := if eByte >= sByte then eByte - sByte else 0
          rawLocalRanges := rawLocalRanges.push (n, r.range, isThm, width)
  let localDeclRanges : Array (Name × DeclarationRange × Bool) :=
    (rawLocalRanges.qsort fun a b =>
      if a.2.2.2 != b.2.2.2 then a.2.2.2 < b.2.2.2
      else Name.lt a.1 b.1).map fun (n, r, isThm, _) => (n, r, isThm)

  let mut fileMessages : Array (String × Position × String) := #[]
  for msg in finalState.commandState.messages.toList do
    if msg.fileName == filePath && (msg.severity == .error || msg.severity == .warning) then
      let sev := if msg.severity == .error then "error" else "warning"
      let txt ← msg.data.toString
      fileMessages := fileMessages.push (sev, msg.pos, txt.trimAscii.toString)

  let mut outLines : Array String := #[]
  for query in targetQueries do
    match ← extractOneTarget setup filePath src inputCtx finalState privateEnv tacticKinds
        localDeclRanges fileMessages query with
    | .ok factsJson => outLines := outLines.push factsJson.compress
    | .error msg =>
      IO.eprintln s!"statechart: {msg}"
      return 2
  IO.FS.writeFile outPath ("\n".intercalate outLines.toList ++ "\n")
  return 0

def main (args : List String) : IO UInt32 := do
  match args with
  | setupPath :: outPath :: filePath :: targets@(_ :: _) =>
    unsafe runExtract setupPath outPath filePath targets.toArray
  | _ =>
    IO.eprintln "usage: lean --run Extract.lean <setup.json> <out.ndjson> <file.lean> <theorem>..."
    return 2



---

## Original file: skills/statechart/scripts/lean/backends/lemma-chart.ts

import {
  type BudgetedLemmas,
  byText,
  type CheckedLeanView,
  clipLine,
  type Doubt,
  type DoubtKind,
  edgeKey,
  type Facts,
  type Flow,
  type FlowEdge,
  type FlowNode,
  type FlowShape,
  isSyntheticNativeAx,
  LINE_WIDTH,
  shortName,
  summarizeDoc,
  type Trust,
} from "../ir.ts";

function displayNames(
  target: string,
  names: readonly string[],
  userNames: ReadonlyMap<string, string>,
): Map<string, string> {
  const targetUser = userNames.get(target) ?? target;
  const dot = targetUser.indexOf(".");
  const prefix = dot === -1 ? "" : targetUser.slice(0, dot + 1);
  const counts = new Map<string, number>();
  const stripped = new Map<string, string>();

  for (const name of names) {
    const u = userNames.get(name) ?? name;
    const s = prefix && u.startsWith(prefix) ? u.slice(prefix.length) : u;
    stripped.set(name, s);
    counts.set(s, (counts.get(s) ?? 0) + 1);
  }

  const out = new Map<string, string>();
  for (const name of names) {
    const s = stripped.get(name) ?? name;
    out.set(name, (counts.get(s) ?? 0) > 1 ? (userNames.get(name) ?? name) : s);
  }
  return out;
}

function doubtSummary(doubts: readonly Doubt[], ownerUserName: string): string | undefined {
  const tags: string[] = [];
  if (doubts.some((d) => d.kind === "error")) tags.push("Failing step");
  const sorryDoubts = doubts.filter(
    (d): d is Extract<Doubt, { kind: "sorry" | "error" }> => d.kind === "sorry",
  );
  if (sorryDoubts.length > 0) {
    const otherOwners = [
      ...new Set(sorryDoubts.map((d) => d.in).filter((o) => o !== ownerUserName)),
    ].sort(byText);
    if (otherOwners.length > 0 && sorryDoubts.every((d) => d.in !== ownerUserName)) {
      tags.push(clipLine(`Unproven gap (sorry in ${otherOwners.join(", ")})`, LINE_WIDTH));
    } else {
      tags.push("Unproven gap (sorry)");
    }
  }
  if (doubts.some((d) => d.kind === "native")) tags.push("Unchecked native code");
  if (doubts.some((d) => d.kind === "axiom")) tags.push("Custom axiom");
  return tags.length > 0 ? tags.join(", ") : undefined;
}

function doubtPathLegendLabel(kinds: ReadonlySet<DoubtKind>): string {
  const parts: string[] = [];
  if (kinds.has("sorry")) parts.push("unproven gap");
  if (kinds.has("error")) parts.push("failing step");
  if (kinds.has("axiom")) parts.push("custom axiom");
  if (kinds.has("native")) parts.push("native_decide");
  if (parts.length === 0) return "Depends on unproven gap";
  return `Depends on ${parts.join(" / ")}`;
}

export function buildLemmaChart(input: {
  budgeted: BudgetedLemmas;
  trust: Trust;
  facts: Facts;
  hiddenByView?: number;
  view?: CheckedLeanView;
  viewLabels?: ReadonlyMap<string, string>;
  viewGroups?: ReadonlyMap<string, string | null>;
}): Flow {
  const { budgeted, trust, facts, hiddenByView = 0, view, viewLabels, viewGroups } = input;
  const { graph, kept, hidden } = budgeted;

  const ordered = [graph.target, ...[...kept].filter((n) => n !== graph.target).sort(byText)];
  const userNames = new Map<string, string>();
  for (const name of ordered) {
    const lemma = graph.lemmas.get(name);
    if (lemma) userNames.set(name, lemma.decl.userName);
  }
  const shortLabels = displayNames(graph.target, ordered, userNames);

  const doubtEdges = new Set<string>();
  for (const entry of trust.paths) {
    for (let i = 0; i + 1 < entry.path.length; i++) {
      doubtEdges.add(edgeKey({ from: entry.path[i], to: entry.path[i + 1] }));
    }
  }

  const ids = new Map<string, string>();
  let nextId = 0;
  for (const name of ordered) ids.set(name, `n${nextId++}`);

  const nodes: FlowNode[] = [];
  const edges: FlowEdge[] = [];
  const usedClasses = new Set<string>();
  const doubtPathKinds = new Set<DoubtKind>();

  for (const name of ordered) {
    const lemma = graph.lemmas.get(name);
    if (!lemma) continue;
    const id = ids.get(name)!;
    const ownDoubts = trust.own.get(name) ?? [];
    const belowDoubts = trust.below.get(name) ?? [];
    const customLabel = viewLabels?.get(name);
    const shortDisplay = shortLabels.get(name) ?? shortName(lemma.decl.userName);
    const lines: string[] = [];

    if (customLabel !== undefined) {
      lines.push(clipLine(customLabel, 120));
    } else if (isSyntheticNativeAx(lemma.decl.name)) {
      lines.push("native_decide check");
    } else if (lemma.decl.doc) {
      lines.push(summarizeDoc(lemma.decl.doc, LINE_WIDTH));
      lines.push(clipLine(shortDisplay, LINE_WIDTH));
    } else {
      lines.push(clipLine(shortDisplay, LINE_WIDTH));
    }

    const badge = doubtSummary(ownDoubts, lemma.decl.userName);
    if (badge) lines.push(badge);

    const classes: string[] = [];
    if (name === graph.target) classes.push("target");
    if (ownDoubts.some((d) => d.kind === "error")) classes.push("error");
    else if (ownDoubts.some((d) => d.kind === "sorry")) classes.push("sorry");
    else if (ownDoubts.some((d) => d.kind === "native")) classes.push("native");
    else if (ownDoubts.some((d) => d.kind === "axiom")) classes.push("axiom");
    else if (belowDoubts.length > 0 && name !== graph.target) {
      classes.push("doubtPath");
      for (const d of belowDoubts) doubtPathKinds.add(d.kind);
    }

    for (const cls of classes) usedClasses.add(cls);

    const shape: FlowShape =
      name === graph.target
        ? "round"
        : ownDoubts.length > 0 || lemma.decl.kind === "axiom"
          ? "hexagon"
          : "box";

    nodes.push({ id, lines, shape, classes });

    for (const edge of lemma.to) {
      if (!kept.has(edge.name)) continue;
      const toId = ids.get(edge.name)!;
      const thick = doubtEdges.has(edgeKey({ from: name, to: edge.name }));
      const dotted = edge.through === "definition";
      edges.push({
        from: id,
        to: toId,
        label: dotted ? "via def" : undefined,
        dotted,
        thick,
      });
    }

    const cutCount = hidden.get(name) ?? 0;
    if (cutCount > 0) {
      const stubId = `n${nextId++}`;
      usedClasses.add("stub");
      nodes.push({
        id: stubId,
        lines: [`+${cutCount} ${cutCount === 1 ? "lemma" : "lemmas"}`],
        shape: "stub",
        classes: ["stub"],
      });
      edges.push({ from: id, to: stubId, label: undefined, dotted: true, thick: false });
    }
  }

  const groups: { title: string; nodes: string[] }[] = [];
  const assignedToGroup = new Set<string>();
  const hasCustomGroups = viewGroups !== undefined && viewGroups.size > 0;

  if (hasCustomGroups) {
    const byCustom = new Map<string, string[]>();
    for (const name of ordered) {
      const custom = viewGroups.get(name);
      if (custom === undefined) continue;
      assignedToGroup.add(name);
      if (custom === null) continue;
      const list = byCustom.get(custom);
      if (list) list.push(ids.get(name)!);
      else byCustom.set(custom, [ids.get(name)!]);
    }
    for (const [title, members] of byCustom) {
      if (members.length > 0) groups.push({ title, nodes: members });
    }
  }

  const mutualSeen = new Set<string>();
  for (const name of ordered) {
    if (assignedToGroup.has(name)) continue;
    const lemma = graph.lemmas.get(name);
    if (!lemma || lemma.decl.group.length <= 1) continue;
    const key = [...lemma.decl.group].sort(byText).join("\0");
    if (mutualSeen.has(key)) continue;
    mutualSeen.add(key);
    const members = lemma.decl.group
      .filter((m) => kept.has(m) && !assignedToGroup.has(m))
      .map((m) => ids.get(m)!);
    if (members.length > 1) {
      for (const m of lemma.decl.group) if (kept.has(m)) assignedToGroup.add(m);
      groups.push({ title: "Mutual definitions", nodes: members });
    }
  }

  if (!hasCustomGroups) {
    const byModule = new Map<string, string[]>();
    for (const name of ordered) {
      if (assignedToGroup.has(name)) continue;
      const lemma = graph.lemmas.get(name);
      if (!lemma) continue;
      const list = byModule.get(lemma.decl.module);
      if (list) list.push(ids.get(name)!);
      else byModule.set(lemma.decl.module, [ids.get(name)!]);
    }
    if (byModule.size > 1) {
      for (const mod of [...byModule.keys()].sort(byText)) {
        const members = byModule.get(mod)!;
        if (members.length > 0) groups.push({ title: mod, nodes: members });
      }
    }
  }

  const legendSpecs: [string, string][] = [
    ["Theorem", "target"],
    ["Unproven gap (sorry)", "sorry"],
    ["Failing step", "error"],
    ["Unchecked native code", "native"],
    ["Custom axiom", "axiom"],
    [doubtPathLegendLabel(doubtPathKinds), "doubtPath"],
    ["Hidden details", "stub"],
  ];
  const legend = legendSpecs
    .filter(([, cls]) => usedClasses.has(cls))
    .map(([text, cls]) => ({ text, cls }));
  if (edges.length > 0) {
    legend.push({ text: "Arrows mean uses", cls: "note" });
  }
  if (hiddenByView > 0) {
    legend.push({
      text: `View hides ${hiddenByView} supporting ${hiddenByView === 1 ? "lemma" : "lemmas"}`,
      cls: "note",
    });
  }

  const defaultTitle = `${shortName(facts.target)} - lemmas`;
  return {
    title: view?.title?.lemmas ?? defaultTitle,
    nodes,
    edges,
    groups,
    legend,
  };
}



---

## Original file: skills/statechart/scripts/lean/backends/mermaid.ts

import type { Flow, FlowEdge, FlowNode, FlowShape } from "../ir.ts";

const SAFE_ASCII = /^[A-Za-z0-9 !'()+,\-./=?[\]{}:;_]$/;
const LEAN_MATH = /^[⊢∀∃∈∉∧∨¬→↔←≤≥≠⟨⟩·▸×…′─]$/;
const GREEK = /^[\u0391-\u03A9\u03B1-\u03C9]$/;
const SUB_SUPER =
  /^[\u2080-\u208E\u2090-\u209C\u1D62-\u1D6A\u2070\u00B9\u00B2\u00B3\u2074-\u2079]$/;
const WHITE = /\p{White_Space}/u;
const PLACEHOLDER = /[ﬂ°¶ß]/;

const isControl = (code: number): boolean => code <= 0x1f || (code >= 0x7f && code <= 0x9f);

const DIRECTION = /(direction)\s+(?=LR|RL|TB|BT|TD)/gi;
const C4 = /C4(?=Container|Component|Dynamic|Deployment)/g;

function isSafeChar(ch: string): boolean {
  if (PLACEHOLDER.test(ch)) return false;
  return SAFE_ASCII.test(ch) || LEAN_MATH.test(ch) || GREEK.test(ch) || SUB_SUPER.test(ch);
}

export function encodeText(text: string): string {
  let out = "";
  for (let i = 0; i < text.length;) {
    const code = text.codePointAt(i)!;
    const width = code > 0xffff ? 2 : 1;
    i += width;
    if (code >= 0xd800 && code <= 0xdfff) {
      out += "#65533;";
      continue;
    }
    const ch = String.fromCodePoint(code);
    if (ch === " ") {
      out += " ";
    } else if (WHITE.test(ch)) {
      out += " ";
    } else if (isControl(code)) {
      continue;
    } else if (isSafeChar(ch)) {
      out += ch;
    } else {
      out += `#${code};`;
    }
  }
  const normalized = out.replace(/ +/g, " ").trim();
  if (!normalized) return "#32;";
  return normalized
    .replace(/\[(?=\[)/g, "#91;")
    .replace(/\](?=\])/g, "#93;")
    .replace(/-(?=-)/g, "#45;")
    .replace(DIRECTION, "$1#32;")
    .replace(C4, "C#52;");
}

export function encodeLines(lines: readonly string[]): string {
  const encoded = lines.map(encodeText).filter((line) => line.length > 0);
  if (encoded.length === 0) return "#32;";
  return encoded.join("<br/>");
}

function encodeTitle(title: string): string {
  let out = "";
  for (let i = 0; i < title.length;) {
    const code = title.codePointAt(i)!;
    const width = code > 0xffff ? 2 : 1;
    i += width;
    if (code >= 0xd800 && code <= 0xdfff) continue;
    const ch = String.fromCodePoint(code);
    if (WHITE.test(ch)) out += " ";
    else if (isControl(code) || PLACEHOLDER.test(ch)) continue;
    else if (ch === "<" || ch === ">" || ch === "&" || ch === '"' || ch === "\\") out += " ";
    else out += ch;
  }
  return out.replace(/ +/g, " ").trim();
}

function nodeDecl(node: FlowNode): string {
  const label = `"${encodeLines(node.lines)}"`;
  const shape: FlowShape = node.shape;
  switch (shape) {
    case "box":
      return `${node.id}[${label}]`;
    case "round":
      return `${node.id}(${label})`;
    case "hexagon":
      return `${node.id}{{${label}}}`;
    case "circle":
      return `${node.id}((${label}))`;
    case "stub":
      return `${node.id}([${label}])`;
    default: {
      const _exhaustive: never = shape;
      return _exhaustive;
    }
  }
}

function edgeDecl(edge: FlowEdge): string {
  const arrow = edge.thick ? "==>" : edge.dotted ? "-.->" : "-->";
  if (edge.label === undefined) return `${edge.from} ${arrow} ${edge.to}`;
  return `${edge.from} ${arrow}|"${encodeText(edge.label)}"| ${edge.to}`;
}

const CLASS_STYLES: Readonly<Record<string, string>> = {
  target: "fill:#e8f2ff,stroke:#1680f3,stroke-width:2.5px,color:#0d4ea6",
  goalRoot: "fill:#e8f2ff,stroke:#1680f3,stroke-width:2px,color:#0d4ea6",
  subRoot: "fill:#eef2ff,stroke:#6366f1,stroke-width:2px,color:#3730a3",
  termRoot: "fill:#f0fdfa,stroke:#0d9488,stroke-width:2px,color:#115e59",
  closed: "fill:#e9f7ef,stroke:#229954,stroke-width:1.5px,color:#145a32",
  sorry: "fill:#ffecee,stroke:#e72e3b,stroke-width:2.5px,color:#cd2834",
  error: "fill:#ffecee,stroke:#e72e3b,stroke-width:2.5px,color:#cd2834",
  open: "fill:#fff3e6,stroke:#e8730c,stroke-width:2.5px,color:#b85a06",
  axiom: "fill:#fff3e6,stroke:#e8730c,stroke-width:2.5px,color:#b85a06",
  native: "fill:#ffecee,stroke:#e72e3b,stroke-width:2.5px,color:#cd2834",
  restsOn: "fill:#fff3e6,stroke:#e8730c,stroke-width:2.5px,color:#b85a06",
  doubtPath: "stroke:#e72e3b,stroke-width:2.5px",
  folded: "fill:#f3ecff,stroke:#8b5cf6,stroke-width:1.5px,color:#5b21b6",
  stub: "fill:#f4f4f5,stroke:#71717a,stroke-width:1.5px,stroke-dasharray:5 3,color:#52525b",
  note: "fill:#fafafa,stroke:#d4d4d8,stroke-width:1px,color:#52525b",
};

export function renderFlowLines(flow: Flow): string[] {
  const lines: string[] = [];
  if (flow.title) {
    const safeTitle = encodeTitle(flow.title);
    if (safeTitle) lines.push("---", `title: ${JSON.stringify(safeTitle)}`, "---");
  }
  lines.push("flowchart TD");

  const grouped = new Set<string>();
  const nodeById = new Map<string, FlowNode>();
  for (const node of flow.nodes) nodeById.set(node.id, node);

  for (const [i, group] of flow.groups.entries()) {
    const members = group.nodes.filter((id) => nodeById.has(id) && !grouped.has(id));
    if (members.length === 0) continue;
    lines.push(`  subgraph g${i} ["${encodeText(group.title)}"]`);
    for (const id of members) {
      grouped.add(id);
      lines.push(`    ${nodeDecl(nodeById.get(id)!)}`);
    }
    lines.push("  end");
  }

  for (const node of flow.nodes) {
    if (!grouped.has(node.id)) lines.push(`  ${nodeDecl(node)}`);
  }

  for (const edge of flow.edges) lines.push(`  ${edgeDecl(edge)}`);

  const usedClasses = new Set<string>();
  const classAssignments: string[] = [];
  for (const node of flow.nodes) {
    for (const cls of node.classes) {
      usedClasses.add(cls);
      classAssignments.push(`  class ${node.id} ${cls}`);
    }
  }

  if (flow.legend.length > 0) {
    lines.push(`  subgraph lg ["Legend"]`);
    for (const [i, entry] of flow.legend.entries()) {
      const lid = `lg${i}`;
      lines.push(`    ${lid}["${encodeText(entry.text)}"]`);
      usedClasses.add(entry.cls);
      classAssignments.push(`  class ${lid} ${entry.cls}`);
    }
    lines.push("  end");
  }

  for (const cls of Object.keys(CLASS_STYLES)) {
    if (usedClasses.has(cls)) lines.push(`  classDef ${cls} ${CLASS_STYLES[cls]}`);
  }
  for (const line of classAssignments) lines.push(line);

  return lines;
}

export const renderFlow = (flow: Flow): string => renderFlowLines(flow).join("\n");



---

## Original file: skills/statechart/scripts/lean/backends/proof-chart.ts

import {
  BLOCK_HYPS,
  BLOCK_LINES,
  branchStatusOf,
  type BudgetedBlocks,
  byText,
  type CheckedLeanView,
  clipLine,
  type DoubtKind,
  type Drawn,
  type Facts,
  type Flow,
  type FlowEdge,
  type FlowNode,
  type FlowShape,
  type Goal,
  type GoalId,
  hasSubtreeMark,
  humanCaseTag,
  type Hyp,
  isSyntheticNativeAx,
  type LemmaGraph,
  LINE_WIDTH,
  type Script,
  shortName,
  type Step,
  type StepId,
  stripCasePrefix,
} from "../ir.ts";

const hypSig = (h: Hyp): string => (h.value !== undefined ? `${h.type} := ${h.value}` : h.type);

const isTypeBinder = (h: Hyp): boolean =>
  h.type === "Type" ||
  h.type.startsWith("Type ") ||
  h.type === "Sort" ||
  h.type.startsWith("Sort ");

const hypLine = (prefix: string, h: Hyp): string => {
  const raw =
    h.value !== undefined
      ? `${prefix}${h.name} : ${h.type} := ${h.value}`
      : `${prefix}${h.name} : ${h.type}`;
  return clipLine(raw, LINE_WIDTH);
};

function newAssumptions(input: {
  entryGoal: Goal;
  parentLastGoal: Goal | undefined;
  hyps: readonly Hyp[];
}): Hyp[] {
  const { entryGoal, parentLastGoal, hyps } = input;
  if (!parentLastGoal) return [];

  const parentMap = new Map<string, string>();
  for (const hid of parentLastGoal.hyps) {
    const h = hyps[hid];
    if (h) parentMap.set(h.name, hypSig(h));
  }

  const added: Hyp[] = [];
  for (const hid of entryGoal.hyps) {
    const h = hyps[hid];
    if (!h || isTypeBinder(h)) continue;
    const prev = parentMap.get(h.name);
    if (prev === undefined || prev !== hypSig(h)) added.push(h);
  }
  return added;
}

function orderHypsForDisplay(hyps: readonly Hyp[]): Hyp[] {
  const named: Hyp[] = [];
  const inaccessible: Hyp[] = [];
  for (const h of hyps) {
    if (h.name.includes("✝")) inaccessible.push(h);
    else named.push(h);
  }
  return [...named, ...inaccessible];
}

function midBoxAssumptions(input: {
  entryGoal: Goal;
  lastGoal: Goal | undefined;
  entryAdded: readonly Hyp[];
  hyps: readonly Hyp[];
}): Hyp[] {
  const { entryGoal, lastGoal, entryAdded, hyps } = input;
  if (!lastGoal || lastGoal.id === entryGoal.id) return [];
  const entryAddedNames = new Set(entryAdded.map((h) => h.name));
  const raw = newAssumptions({ entryGoal: lastGoal, parentLastGoal: entryGoal, hyps });
  return orderHypsForDisplay(raw.filter((h) => !entryAddedNames.has(h.name)));
}

function tacticLines(block: Drawn, stepById: ReadonlyMap<StepId, Step>): string[] {
  const raw: string[] = [];
  for (const sid of block.steps) {
    const step = stepById.get(sid);
    if (!step) continue;
    const inl = block.inlined.get(sid)?.filter((t) => !step.text.includes(t));
    const full = inl && inl.length > 0 ? `${step.text} [${inl.join("; ")}]` : step.text;
    raw.push(clipLine(full, LINE_WIDTH));
  }
  if (raw.length > BLOCK_LINES) {
    const kept = raw.slice(0, BLOCK_LINES - 1);
    kept.push(`… +${raw.length - (BLOCK_LINES - 1)} steps`);
    raw.length = 0;
    raw.push(...kept);
  }
  if (block.errorLabel !== undefined) {
    raw.push(clipLine(`error: ${block.errorLabel}`, LINE_WIDTH));
  }
  return raw;
}

function invokedLemmas(input: {
  block: Drawn;
  stepById: ReadonlyMap<StepId, Step>;
  graph: LemmaGraph;
}): string[] {
  const targetUser =
    input.graph.lemmas.get(input.graph.target)?.decl.userName ?? input.graph.target;
  const dot = targetUser.indexOf(".");
  const prefix = dot === -1 ? "" : targetUser.slice(0, dot + 1);
  const collectFromSteps = (steps: readonly StepId[]): Set<string> => {
    const found = new Set<string>();
    for (const sid of steps) {
      const step = input.stepById.get(sid);
      if (!step) continue;
      for (const name of step.names) {
        if (name === input.graph.target) continue;
        if (isSyntheticNativeAx(name)) continue;
        const lemma = input.graph.lemmas.get(name);
        if (!lemma) continue;
        const u = lemma.decl.userName;
        const display = prefix && u.startsWith(prefix) ? u.slice(prefix.length) : u;
        found.add(display);
      }
    }
    return found;
  };
  if (input.block.differentGoals && input.block.foldedEntries.length > 1) {
    const sets = input.block.foldedEntries.map((e) => collectFromSteps(e.steps));
    const common = [...sets[0]].filter((name) => sets.every((s) => s.has(name)));
    return common.sort(byText);
  }
  return [...collectFromSteps(input.block.steps)].sort(byText);
}

function restsOnBadge(kinds: ReadonlySet<DoubtKind> | undefined): string {
  if (!kinds || kinds.size === 0) return "Depends on unproven gap";
  const parts: string[] = [];
  if (kinds.has("sorry")) parts.push("unproven gap");
  if (kinds.has("error")) parts.push("failing step");
  if (kinds.has("axiom")) parts.push("custom axiom");
  if (kinds.has("native")) parts.push("native_decide");
  if (parts.length === 0) return "Depends on unproven gap";
  return `Depends on ${parts.join(" / ")}`;
}

function trustBadgeOf(block: Drawn): string | undefined {
  if (block.marks.has("error")) {
    return block.errorLabel
      ? clipLine(`Failing step: ${block.errorLabel}`, LINE_WIDTH)
      : "Failing step";
  }
  if (block.marks.has("sorry")) return "Unproven gap (sorry)";
  if (block.marks.has("open")) return "Open goal";
  if (block.marks.has("restsOn")) return restsOnBadge(block.restsOnKinds);
  return undefined;
}

export function buildProofChart(input: {
  budgeted: BudgetedBlocks;
  script: Script;
  facts: Facts;
  graph: LemmaGraph;
  targetClean?: boolean;
  allowProven?: boolean;
  tactics?: boolean;
  view?: CheckedLeanView;
}): Flow {
  const {
    budgeted,
    script,
    facts,
    graph,
    targetClean = true,
    allowProven = true,
    tactics = false,
    view,
  } = input;
  const goalById = new Map<GoalId, Goal>();
  for (const g of script.goals) goalById.set(g.id, g);
  const stepById = new Map<StepId, Step>();
  for (const s of script.steps) stepById.set(s.id, s);

  const isPartial = script.partial === true || budgeted.roots.some((r) => r.root.where === "term");

  const nodes: FlowNode[] = [];
  const edges: FlowEdge[] = [];
  const groups: { title: string; nodes: string[] }[] = [];
  const usedClasses = new Set<string>();
  const usedRestsOnKinds = new Set<DoubtKind>();
  let anyDifferentGoalFold = false;
  let nextId = 0;

  const emitBlock = (ctx: {
    block: Drawn;
    stableId: string;
    parentId: string | undefined;
    parentLastGoal: Goal | undefined;
    ancestorRawTags: readonly string[];
    ancestorTainted: boolean;
    depth: number;
    isRoot: boolean;
    rootWhere: "body" | "term" | "termination";
    groupNodes: string[];
  }): void => {
    const {
      block,
      stableId,
      parentId,
      parentLastGoal,
      ancestorRawTags,
      ancestorTainted,
      depth,
      isRoot,
      rootWhere,
      groupNodes,
    } = ctx;
    const id = `b${nextId++}`;
    groupNodes.push(id);

    const entryGoal = goalById.get(block.entry);
    const lastGoal = goalById.get(block.last);
    const status = branchStatusOf(block.marks);
    const isLeaf = block.into.length === 0;
    const blockAllowProven = allowProven && !ancestorTainted;
    const rawPrimaryTag = block.tags[0];
    const strippedPrimaryTag =
      rawPrimaryTag !== undefined
        ? stripCasePrefix({ rawTag: rawPrimaryTag, ancestorTags: ancestorRawTags })
        : undefined;
    const humanPrimaryTag =
      strippedPrimaryTag !== undefined ? humanCaseTag(strippedPrimaryTag) : undefined;

    if (block.times > 1 && block.differentGoals) anyDifferentGoalFold = true;
    if (block.marks.has("restsOn") && block.restsOnKinds) {
      for (const k of block.restsOnKinds) usedRestsOnKinds.add(k);
    }

    const lines: string[] = [];

    if (block.hidden) {
      if (block.times > 1) lines.push(`×${block.times}`);
      const suffix = targetClean && blockAllowProven ? ", all proven" : "";
      lines.push(
        `${block.hidden.steps} ${block.hidden.steps === 1 ? "step" : "steps"}, ${block.hidden.cases} ${block.hidden.cases === 1 ? "case" : "cases"}${suffix}`,
      );
      usedClasses.add("stub");
      nodes.push({ id, lines, shape: "stub", classes: ["stub"] });
    } else {
      const entryAdded =
        entryGoal && !block.differentGoals
          ? orderHypsForDisplay(newAssumptions({ entryGoal, parentLastGoal, hyps: script.hyps }))
          : [];
      const midAdded =
        entryGoal && !block.differentGoals
          ? midBoxAssumptions({ entryGoal, lastGoal, entryAdded, hyps: script.hyps })
          : [];
      const allAdded = [...entryAdded, ...midAdded];
      const usedLemmas = invokedLemmas({ block, stepById, graph });
      const rawStepTexts = block.steps
        .map((sid) => stepById.get(sid)?.text)
        .filter((t): t is string => t !== undefined);

      const branchView = view?.branch?.({
        id: stableId,
        goal: block.differentGoals ? "" : (entryGoal?.target ?? ""),
        newHyps: allAdded.map((h) => ({ ...h })),
        tactics: [...rawStepTexts],
        lemmas: [...usedLemmas],
        status,
        caseTag: humanPrimaryTag,
        rawCaseTag: rawPrimaryTag,
        depth,
        isRoot,
        isLeaf,
        times: block.times,
      });

      const badge = trustBadgeOf(block);

      if (branchView !== undefined) {
        if (block.times > 1) lines.push(`×${block.times}`);
        lines.push(clipLine(branchView.label, 120));
        if (branchView.detail !== undefined) {
          lines.push("────────");
          lines.push(clipLine(branchView.detail, 120));
        }
        if (badge !== undefined) lines.push(badge);
      } else if (tactics) {
        if (block.times > 1) {
          const foldedTags = block.tags
            .map((t) => humanCaseTag(stripCasePrefix({ rawTag: t, ancestorTags: ancestorRawTags })))
            .join(", ");
          lines.push(
            clipLine(`×${block.times}${foldedTags ? ` (${foldedTags})` : ""}`, LINE_WIDTH),
          );
        }
        const goalLines: string[] = [];
        if (!block.differentGoals) {
          const shownEntry = entryAdded.slice(0, BLOCK_HYPS).map((h) => hypLine("+ ", h));
          const remainingBudget = Math.max(0, BLOCK_HYPS - shownEntry.length);
          const shownMid = midAdded.slice(0, remainingBudget).map((h) => hypLine("+ ", h));
          const omittedHyps = allAdded.length - shownEntry.length - shownMid.length;
          for (const hl of shownEntry) goalLines.push(hl);
          if (entryGoal && (!parentLastGoal || entryGoal.target !== parentLastGoal.target)) {
            goalLines.push(clipLine(`⊢ ${entryGoal.target}`, LINE_WIDTH));
          }
          for (const hl of shownMid) goalLines.push(hl);
          if (omittedHyps > 0) {
            goalLines.push(
              `+${omittedHyps} more ${omittedHyps === 1 ? "assumption" : "assumptions"}`,
            );
          }
        }
        for (const gl of goalLines) lines.push(gl);
        const tLines = tacticLines(block, stepById);
        if (goalLines.length > 0 && tLines.length > 0) lines.push("────────");
        for (const tl of tLines) lines.push(tl);
        if (badge !== undefined) lines.push(badge);
        if (lines.length === 0) lines.push("Goal");
      } else {
        if (block.times > 1) {
          const foldedTags = block.tags
            .map((t) => humanCaseTag(stripCasePrefix({ rawTag: t, ancestorTags: ancestorRawTags })))
            .join(", ");
          lines.push(
            clipLine(`×${block.times}${foldedTags ? ` (${foldedTags})` : ""}`, LINE_WIDTH),
          );
        }
        const summaryLines: string[] = [];
        if (usedLemmas.length > 0) {
          const shown = usedLemmas.slice(0, 3).join(", ");
          const extra = usedLemmas.length > 3 ? ` (+${usedLemmas.length - 3})` : "";
          summaryLines.push(clipLine(`uses ${shown}${extra}`, LINE_WIDTH));
        }
        if (badge !== undefined) {
          summaryLines.push(badge);
        } else if (isLeaf && blockAllowProven) {
          summaryLines.push("Proven");
        }

        const claimLines: string[] = [];
        if (!block.differentGoals) {
          const shownEntry = entryAdded.slice(0, BLOCK_HYPS).map((h) => hypLine("+ ", h));
          const remainingBudget = Math.max(0, BLOCK_HYPS - shownEntry.length);
          const shownMid = midAdded.slice(0, remainingBudget).map((h) => hypLine("+ ", h));
          const omittedHyps = allAdded.length - shownEntry.length - shownMid.length;
          for (const hl of shownEntry) claimLines.push(hl);
          if (
            entryGoal &&
            (isRoot ||
              !parentLastGoal ||
              entryGoal.target !== parentLastGoal.target ||
              (shownEntry.length === 0 && shownMid.length === 0 && summaryLines.length === 0))
          ) {
            claimLines.push(clipLine(entryGoal.target, LINE_WIDTH));
          }
          for (const hl of shownMid) claimLines.push(hl);
          if (omittedHyps > 0) {
            claimLines.push(
              `+${omittedHyps} more ${omittedHyps === 1 ? "assumption" : "assumptions"}`,
            );
          }
        }
        for (const cl of claimLines) lines.push(cl);
        if ((claimLines.length > 0 || block.times > 1) && summaryLines.length > 0) {
          lines.push("────────");
        }
        for (const sl of summaryLines) lines.push(sl);
        if (lines.length === 0)
          lines.push(isLeaf ? (blockAllowProven ? "Proven" : "Unverified") : "Subcase");
      }

      const classes: string[] = [];
      if (isRoot) {
        if (rootWhere === "termination") classes.push("termRoot");
        else classes.push(isPartial || rootWhere === "term" ? "subRoot" : "goalRoot");
      }
      if (block.marks.has("error")) classes.push("error");
      else if (block.marks.has("sorry")) classes.push("sorry");
      else if (block.marks.has("open")) classes.push("open");
      else if (block.marks.has("restsOn")) classes.push("restsOn");
      else if (block.times > 1) classes.push("folded");
      else if (isLeaf && !isRoot && blockAllowProven) classes.push("closed");

      for (const cls of classes) usedClasses.add(cls);

      const shape: FlowShape =
        block.marks.has("error") || block.marks.has("sorry") || block.marks.has("open")
          ? "hexagon"
          : isRoot || (isLeaf && block.marks.size === 0)
            ? "round"
            : "box";

      nodes.push({ id, lines, shape, classes });
    }

    if (parentId !== undefined) {
      let edgeLabel: string | undefined;
      if (block.tags.length > 0) {
        const rendered = block.tags.map((rawTag) => {
          const stripped = stripCasePrefix({ rawTag, ancestorTags: ancestorRawTags });
          const custom = view?.caseLabel?.(stripped, {
            id: stableId,
            rawTag,
            parentTag: ancestorRawTags[ancestorRawTags.length - 1],
            goal: entryGoal?.target ?? "",
            status,
            isLeaf,
          });
          return custom ?? humanCaseTag(stripped);
        });
        const hasCustom = view?.caseLabel !== undefined;
        edgeLabel = clipLine(rendered.join(", "), hasCustom ? 64 : 36);
      }
      const thick = hasSubtreeMark(block) || block.errorLabel !== undefined;
      edges.push({ from: parentId, to: id, label: edgeLabel, dotted: false, thick });
    }

    const nextAncestors =
      rawPrimaryTag !== undefined ? [...ancestorRawTags, rawPrimaryTag] : ancestorRawTags;
    const nextAncestorTainted =
      ancestorTainted || block.marks.size > 0 || block.errorLabel !== undefined;
    for (const [ci, child] of block.into.entries()) {
      emitBlock({
        block: child,
        stableId: `${stableId}.${ci}`,
        parentId: id,
        parentLastGoal: lastGoal ?? entryGoal,
        ancestorRawTags: nextAncestors,
        ancestorTainted: nextAncestorTainted,
        depth: depth + 1,
        isRoot: false,
        rootWhere,
        groupNodes,
      });
    }
  };

  for (const [i, entry] of budgeted.roots.entries()) {
    const groupNodes: string[] = [];
    const rootStableId = budgeted.roots.length === 1 ? "root" : `root${i}`;
    emitBlock({
      block: entry.block,
      stableId: rootStableId,
      parentId: undefined,
      parentLastGoal: undefined,
      ancestorRawTags: [],
      ancestorTainted: false,
      depth: 0,
      isRoot: true,
      rootWhere: entry.root.where,
      groupNodes,
    });
    if (budgeted.roots.length > 1) {
      const title =
        entry.root.where === "termination"
          ? "Termination proof"
          : entry.root.where === "term"
            ? `Sub-proof ${i + 1}`
            : `Case ${i + 1}`;
      groups.push({ title, nodes: groupNodes });
    }
  }

  const restsOnLegend = restsOnBadge(usedRestsOnKinds);
  const foldedLegend = anyDifferentGoalFold
    ? "Folded branches (same steps)"
    : "Repeated identical branches";

  const legendSpecs: [string, string][] = [
    ["Theorem", "goalRoot"],
    ["Sub-proof root", "subRoot"],
    ["Termination goal", "termRoot"],
    ["Proven", "closed"],
    ["Unproven gap (sorry)", "sorry"],
    ["Failing step", "error"],
    ["Open goal", "open"],
    [restsOnLegend, "restsOn"],
    [foldedLegend, "folded"],
    ["Hidden details", "stub"],
  ];
  const legend = legendSpecs
    .filter(([, cls]) => usedClasses.has(cls))
    .map(([text, cls]) => ({ text, cls }));
  if (isPartial) {
    legend.push({ text: "Partial proof: term-mode parts omitted", cls: "note" });
  }

  const defaultTitle = `${shortName(facts.target)} - proof`;
  return {
    title: view?.title?.proof ?? defaultTitle,
    nodes,
    edges,
    groups,
    legend,
  };
}



---

## Original file: skills/statechart/scripts/lean/backends/report.ts

import {
  branchStatusOf,
  type BudgetedBlocks,
  type BudgetedLemmas,
  byText,
  type Drawn,
  type Facts,
  firstSentence,
  type FoldedEntry,
  formatDoubt,
  type Goal,
  type GoalId,
  humanCaseTag,
  isNativeAxiom,
  isStandardAxiom,
  type LemmaGraph,
  type ProofTree,
  type RootDrawn,
  type Script,
  spanContainsPlace,
  type Step,
  type StepId,
  stripCasePrefix,
  type Trust,
  type Verdict,
} from "../ir.ts";

type BlockReportEntry = {
  id: string;
  block: Drawn;
  entry: FoldedEntry;
  caseTag: string | undefined;
};

function collectAllEntries(
  block: Drawn,
  stableId: string,
  ancestorTags: readonly string[],
  out: BlockReportEntry[],
): void {
  const entries =
    block.foldedEntries.length > 0
      ? block.foldedEntries
      : [
          {
            entry: block.entry,
            last: block.last,
            tag: block.tags[0],
            steps: block.steps,
            inlined: block.inlined,
            errorLabel: block.errorLabel,
          },
        ];

  for (const [idx, entry] of entries.entries()) {
    const id = entries.length > 1 ? `${stableId}[${idx + 1}]` : stableId;
    const caseTag =
      entry.tag !== undefined
        ? humanCaseTag(stripCasePrefix({ rawTag: entry.tag, ancestorTags }))
        : undefined;
    out.push({ id, block, entry, caseTag });
  }

  const primaryTag = block.tags[0];
  const nextAncestors = primaryTag !== undefined ? [...ancestorTags, primaryTag] : ancestorTags;
  for (const [i, child] of block.into.entries()) {
    collectAllEntries(child, `${stableId}.${i}`, nextAncestors, out);
  }
}

export function buildReport(input: {
  facts: Facts;
  graph: LemmaGraph;
  budgetedLemmas: BudgetedLemmas;
  trust: Trust;
  verdict: Verdict;
  hiddenByView?: number;
  script?: Script;
  tree?: ProofTree;
  allBlocks?: RootDrawn[];
  budgetedBlocks?: BudgetedBlocks;
}): string {
  const {
    facts,
    graph,
    budgetedLemmas,
    trust,
    verdict,
    hiddenByView = 0,
    script,
    tree,
    allBlocks,
    budgetedBlocks,
  } = input;
  const lines: string[] = [];

  lines.push(`# ${facts.target}`);
  lines.push("");

  const standardAxioms = facts.axioms.filter(isStandardAxiom).sort(byText);
  const targetMessages = facts.messages.filter((m) => spanContainsPlace(facts.targetSpan, m.at));

  if (verdict.clean) {
    const axNote =
      standardAxioms.length > 0
        ? `standard axioms at most (${standardAxioms.join(", ")})`
        : "no axioms";
    lines.push(`Clean. Closed proof resting on ${axNote}.`);
  } else {
    lines.push(`Audit findings: ${verdict.reasons.join(", ")}.`);
  }

  lines.push("");
  const metaParts: string[] = [
    `File: \`${facts.file}\``,
    `Module: \`${facts.module}\``,
    `Lean: \`${facts.lean}\``,
  ];
  if (facts.package) metaParts.splice(2, 0, `Package: \`${facts.package}\``);
  lines.push(metaParts.join(" · "));

  const lemmaSummary: string[] = [
    `Lemmas: ${budgetedLemmas.kept.size} drawn of ${budgetedLemmas.total}`,
  ];
  if (hiddenByView > 0) {
    lemmaSummary.push(
      `view hides ${hiddenByView} supporting ${hiddenByView === 1 ? "lemma" : "lemmas"}`,
    );
  }
  if (budgetedLemmas.cut > 0) lemmaSummary.push(`${budgetedLemmas.cut} cut by budget`);
  if (graph.reducedEdges > 0)
    lemmaSummary.push(
      `${graph.reducedEdges} transitive ${graph.reducedEdges === 1 ? "edge" : "edges"} reduced`,
    );
  if (budgetedBlocks) {
    lemmaSummary.push(
      `Proof blocks: ${budgetedBlocks.shownBlocks} drawn of ${budgetedBlocks.totalBlocks}`,
    );
    if (budgetedBlocks.hiddenBlocks > 0)
      lemmaSummary.push(`${budgetedBlocks.hiddenBlocks} summarized by budget`);
  }
  lines.push(`${lemmaSummary.join(" · ")}.`);

  const isPartial =
    script !== undefined &&
    (script.partial === true ||
      (budgetedBlocks !== undefined && budgetedBlocks.roots.some((r) => r.root.where === "term")));
  if (isPartial) {
    lines.push(
      "Note: proof.mmd covers only the tactic sub-proofs; term-mode parts of the theorem are omitted from the proof tree.",
    );
  }

  if (trust.paths.length > 0) {
    lines.push("");
    lines.push("## Doubt paths");
    for (const [i, entry] of trust.paths.entries()) {
      const chain = entry.path.map((n) => graph.lemmas.get(n)?.decl.userName ?? n).join(" -> ");
      lines.push(`${i + 1}. ${formatDoubt(entry.doubt)}: ${chain}`);
    }
  }

  lines.push("");
  lines.push("## Axioms");
  if (facts.axioms.length === 0) {
    lines.push("None.");
  } else {
    for (const ax of [...facts.axioms].sort(byText)) {
      const tag =
        ax === "sorryAx"
          ? "unproven gap (sorry)"
          : isStandardAxiom(ax)
            ? "standard"
            : isNativeAxiom(ax)
              ? "unchecked native code"
              : "custom axiom";
      lines.push(`- \`${ax}\` (${tag})`);
    }
  }

  const reportRoots = allBlocks ?? budgetedBlocks?.roots;
  if (script && reportRoots && reportRoots.length > 0) {
    const goalById = new Map<GoalId, Goal>();
    for (const g of script.goals) goalById.set(g.id, g);
    const stepById = new Map<StepId, Step>();
    for (const s of script.steps) stepById.set(s.id, s);

    const entries: BlockReportEntry[] = [];
    for (const [i, r] of reportRoots.entries()) {
      const rootId = reportRoots.length === 1 ? "root" : `root${i}`;
      collectAllEntries(r.block, rootId, [], entries);
    }

    if (entries.length > 0) {
      lines.push("");
      lines.push("## Goals");
      for (const item of entries) {
        const g = goalById.get(item.entry.entry);
        if (!g) continue;
        const status = branchStatusOf(item.block.marks);
        const tagPart = item.caseTag ? ` (${item.caseTag})` : "";
        lines.push(
          `- **${item.id}${tagPart}** (${status}, ${g.final}${g.closedBy ? `, ${g.closedBy}` : ""})`,
        );
        for (const hid of g.hyps) {
          const h = script.hyps[hid];
          if (!h) continue;
          const val = h.value !== undefined ? ` := ${h.value}` : "";
          lines.push(`  \`${h.name} : ${h.type}${val}\``);
        }
        lines.push(`  \`⊢ ${g.target}\``);
        if (item.entry.steps.length > 0) {
          const stepTexts = item.entry.steps
            .map((sid) => {
              const s = stepById.get(sid);
              if (!s) return undefined;
              const inl = item.entry.inlined.get(sid)?.filter((t) => !s.text.includes(t));
              return inl && inl.length > 0 ? `${s.text} [${inl.join("; ")}]` : s.text;
            })
            .filter((t): t is string => t !== undefined);
          if (stepTexts.length > 0) {
            lines.push(`  Tactics: ${stepTexts.map((t) => `\`${t}\``).join("; ")}`);
          }
        }
        if (item.entry.errorLabel !== undefined) {
          lines.push(`  Failing step: \`${item.entry.errorLabel}\``);
        }
      }
    }
  }

  lines.push("");
  lines.push("## Lemmas");
  const lemmaNames = [
    graph.target,
    ...[...graph.lemmas.keys()].filter((n) => n !== graph.target).sort(byText),
  ];
  for (const name of lemmaNames) {
    const lemma = graph.lemmas.get(name);
    if (!lemma) continue;
    const loc = lemma.decl.line ? `:${lemma.decl.line}` : "";
    const docPart = lemma.decl.doc ? ` — ${firstSentence(lemma.decl.doc)}` : "";
    lines.push(
      `- \`${lemma.decl.userName}\` (${lemma.decl.kind}, ${lemma.decl.module}${loc})${docPart}`,
    );
    if (lemma.decl.statement)
      lines.push(`  \`${lemma.decl.statement.replace(/\s+/g, " ").trim()}\``);
    if (lemma.library.length > 0) lines.push(`  Library: ${lemma.library.join(", ")}`);
  }

  if (tree && tree.notes.length > 0) {
    lines.push("");
    lines.push("## Notes");
    for (const note of tree.notes) lines.push(`- ${note}`);
  }

  if (targetMessages.length > 0) {
    lines.push("");
    lines.push("## Messages");
    for (const msg of targetMessages) {
      lines.push(`- ${msg.severity} at ${msg.at.line}:${msg.at.column}: ${msg.text}`);
    }
  }

  return lines.join("\n");
}



---

## Original file: skills/statechart/scripts/lean/frontends/facts.ts

import {
  DECL_KINDS,
  type Decl,
  type DeclKind,
  type Event,
  type Facts,
  FORMAT_VERSION,
  type Goal,
  type GoalClosedBy,
  type GoalFinal,
  type Hyp,
  type Message,
  type Outside,
  type Place,
  type Root,
  type Script,
  type SorryUse,
  type Span,
  type Step,
} from "../ir.ts";

const KIND_SET: ReadonlySet<string> = new Set(DECL_KINDS);

type RawRecord = { [key: string]: unknown };

const fail = (where: string, expected: string): never => {
  throw new Error(`Invalid facts JSON at ${where}: expected ${expected}.`);
};

const isObj = (v: unknown): v is RawRecord =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const obj = (v: unknown, where: string): RawRecord => (isObj(v) ? v : fail(where, "an object"));

const str = (v: unknown, where: string): string =>
  typeof v === "string" ? v : fail(where, "a string");

const optStr = (v: unknown, where: string): string | undefined =>
  v === null || v === undefined ? undefined : str(v, where);

const bool = (v: unknown, where: string): boolean =>
  typeof v === "boolean" ? v : fail(where, "a boolean");

const int = (v: unknown, where: string): number =>
  typeof v === "number" && Number.isInteger(v) ? v : fail(where, "an integer");

const optInt = (v: unknown, where: string): number | undefined =>
  v === null || v === undefined ? undefined : int(v, where);

const arr = (v: unknown, where: string): unknown[] =>
  Array.isArray(v) ? v : fail(where, "an array");

const strArr = (v: unknown, where: string): string[] =>
  arr(v, where).map((item, i) => str(item, `${where}[${i}]`));

const intArr = (v: unknown, where: string): number[] =>
  arr(v, where).map((item, i) => int(item, `${where}[${i}]`));

const declKind = (v: unknown, where: string): DeclKind => {
  const s = str(v, where);
  if (!KIND_SET.has(s)) fail(where, `one of ${DECL_KINDS.join(", ")}`);
  switch (s) {
    case "theorem":
    case "axiom":
    case "def":
    case "opaque":
    case "inductive":
    case "constructor":
    case "recursor":
    case "quot":
      return s;
    default:
      return fail(where, `one of ${DECL_KINDS.join(", ")}`);
  }
};

const place = (v: unknown, where: string): Place => {
  const o = obj(v, where);
  return {
    line: int(o.line, `${where}.line`),
    column: int(o.column, `${where}.column`),
  };
};

const optPlace = (v: unknown, where: string): Place | undefined =>
  v === null || v === undefined ? undefined : place(v, where);

const span = (v: unknown, where: string): Span => {
  const o = obj(v, where);
  return {
    line: int(o.line, `${where}.line`),
    column: int(o.column, `${where}.column`),
    endLine: int(o.endLine, `${where}.endLine`),
    endColumn: int(o.endColumn, `${where}.endColumn`),
  };
};

const sorryUse = (v: unknown, where: string): SorryUse => {
  const o = obj(v, where);
  const owner = optStr(o.in, `${where}.in`);
  return {
    synthetic: bool(o.synthetic, `${where}.synthetic`),
    at: optPlace(o.at, `${where}.at`),
    ...(owner !== undefined ? { in: owner } : {}),
  };
};

const decl = (v: unknown, where: string): Decl => {
  const o = obj(v, where);
  return {
    name: str(o.name, `${where}.name`),
    userName: str(o.userName, `${where}.userName`),
    kind: declKind(o.kind, `${where}.kind`),
    visible: bool(o.visible, `${where}.visible`),
    isUserDef: bool(o.isUserDef, `${where}.isUserDef`),
    module: str(o.module, `${where}.module`),
    line: optInt(o.line, `${where}.line`),
    doc: optStr(o.doc, `${where}.doc`),
    statement: str(o.statement, `${where}.statement`),
    group: strArr(o.group, `${where}.group`),
    uses: strArr(o.uses, `${where}.uses`),
    sorries: arr(o.sorries, `${where}.sorries`).map((item, i) =>
      sorryUse(item, `${where}.sorries[${i}]`),
    ),
  };
};

const outside = (v: unknown, where: string): Outside => {
  const o = obj(v, where);
  return {
    name: str(o.name, `${where}.name`),
    kind: declKind(o.kind, `${where}.kind`),
    home: str(o.home, `${where}.home`),
    axioms: strArr(o.axioms, `${where}.axioms`),
  };
};

const hyp = (v: unknown, where: string): Hyp => {
  const o = obj(v, where);
  return {
    name: str(o.name, `${where}.name`),
    type: str(o.type, `${where}.type`),
    value: optStr(o.value, `${where}.value`),
  };
};

const goalFinal = (v: unknown, where: string): GoalFinal => {
  const s = str(v, where);
  if (s === "assigned" || s === "open" || s === "gone") return s;
  return fail(where, "assigned, open, or gone");
};

const goalClosedBy = (v: unknown, where: string): GoalClosedBy => {
  if (v === null || v === undefined) return undefined;
  const s = str(v, where);
  if (s === "proof" || s === "sorry" || s === "error") return s;
  return fail(where, "proof, sorry, error, or null");
};

const goal = (v: unknown, where: string): Goal => {
  const o = obj(v, where);
  return {
    id: int(o.id, `${where}.id`),
    tag: optStr(o.tag, `${where}.tag`),
    hyps: intArr(o.hyps, `${where}.hyps`),
    target: str(o.target, `${where}.target`),
    final: goalFinal(o.final, `${where}.final`),
    closedBy: goalClosedBy(o.closedBy, `${where}.closedBy`),
  };
};

const step = (v: unknown, where: string): Step => {
  const o = obj(v, where);
  return {
    id: int(o.id, `${where}.id`),
    kind: str(o.kind, `${where}.kind`),
    text: str(o.text, `${where}.text`),
    span: span(o.span, `${where}.span`),
    names: strArr(o.names, `${where}.names`),
  };
};

const reachEntry = (v: unknown, where: string): [number, number[]] => {
  const pair = arr(v, where);
  if (pair.length !== 2) fail(where, "a [goalId, goalId[]] pair");
  return [int(pair[0], `${where}[0]`), intArr(pair[1], `${where}[1]`)];
};

const event = (v: unknown, where: string): Event => {
  const o = obj(v, where);
  return {
    step: int(o.step, `${where}.step`),
    before: intArr(o.before, `${where}.before`),
    after: intArr(o.after, `${where}.after`),
    assigned: intArr(o.assigned, `${where}.assigned`),
    declared: intArr(o.declared, `${where}.declared`),
    reach: arr(o.reach, `${where}.reach`).map((item, i) =>
      reachEntry(item, `${where}.reach[${i}]`),
    ),
    children: arr(o.children, `${where}.children`).map((item, i) =>
      event(item, `${where}.children[${i}]`),
    ),
  };
};

const root = (v: unknown, where: string): Root => {
  const o = obj(v, where);
  const w = str(o.where, `${where}.where`);
  if (w === "body" || w === "term" || w === "termination") {
    return {
      goal: int(o.goal, `${where}.goal`),
      where: w,
    };
  }
  return fail(`${where}.where`, "body, term, or termination");
};

const script = (v: unknown, where: string): Script => {
  const o = obj(v, where);
  const partial =
    o.partial === undefined || o.partial === null ? false : bool(o.partial, `${where}.partial`);
  return {
    bodyText: str(o.bodyText, `${where}.bodyText`),
    roots: arr(o.roots, `${where}.roots`).map((item, i) => root(item, `${where}.roots[${i}]`)),
    goals: arr(o.goals, `${where}.goals`).map((item, i) => goal(item, `${where}.goals[${i}]`)),
    hyps: arr(o.hyps, `${where}.hyps`).map((item, i) => hyp(item, `${where}.hyps[${i}]`)),
    steps: arr(o.steps, `${where}.steps`).map((item, i) => step(item, `${where}.steps[${i}]`)),
    events: arr(o.events, `${where}.events`).map((item, i) => event(item, `${where}.events[${i}]`)),
    partial,
  };
};

const message = (v: unknown, where: string): Message => {
  const o = obj(v, where);
  const sev = str(o.severity, `${where}.severity`);
  if (sev === "error" || sev === "warning") {
    return {
      severity: sev,
      at: place(o.at, `${where}.at`),
      text: str(o.text, `${where}.text`),
    };
  }
  return fail(`${where}.severity`, "error or warning");
};

export function readFacts(raw: unknown): Facts {
  const o = obj(raw, "root");
  if (o.format !== FORMAT_VERSION) fail("format", `${FORMAT_VERSION}`);
  return {
    format: FORMAT_VERSION,
    lean: str(o.lean, "lean"),
    file: str(o.file, "file"),
    module: str(o.module, "module"),
    package: optStr(o.package, "package"),
    target: str(o.target, "target"),
    targetSpan: span(o.targetSpan, "targetSpan"),
    axioms: strArr(o.axioms, "axioms"),
    decls: arr(o.decls, "decls").map((item, i) => decl(item, `decls[${i}]`)),
    outside: arr(o.outside, "outside").map((item, i) => outside(item, `outside[${i}]`)),
    script: o.script === null || o.script === undefined ? undefined : script(o.script, "script"),
    messages: arr(o.messages, "messages").map((item, i) => message(item, `messages[${i}]`)),
  };
}

export function parseFacts(text: string): Facts {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new Error(
      `Cannot parse facts JSON: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
  return readFacts(parsed);
}



---

## Original file: skills/statechart/scripts/lean/frontends/view.ts

import {
  type BranchViewAnswer,
  type BranchViewInfo,
  type CaseLabelInfo,
  type CheckedLeanView,
  leanViewChecked,
  type LeanViewTitle,
  type LemmaViewAnswer,
  type LemmaViewInfo,
  list,
} from "../ir.ts";

type Inspect = (value: unknown, options: { breakLength: number }) => string;

const VIEW_EXPORTS = ["title", "lemma", "group", "branch", "caseLabel"];
const TITLE_KEYS = ["lemmas", "proof"];
const LEMMA_KEYS = ["label", "group", "hide"];
const BRANCH_KEYS = ["label", "detail"];

const isFunction = (v: unknown): v is (...args: unknown[]) => unknown => typeof v === "function";

const isPlainObject = (v: unknown): v is { [key: string]: unknown } => {
  if (typeof v !== "object" || v === null) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
};

const isValidLabel = (v: unknown): v is string =>
  typeof v === "string" && v.trim() !== "" && !/\bundefined\b|\bNaN\b|\[object Object\]/.test(v);

export function checkLeanView(
  view: { readonly [name: string]: unknown },
  inspect: Inspect,
): CheckedLeanView {
  const literal = (v: unknown) =>
    typeof v === "string" ? JSON.stringify(v) : inspect(v, { breakLength: Infinity });

  const extra = Object.keys(view).filter((name) => !VIEW_EXPORTS.includes(name));
  if (extra.length > 0) {
    throw new Error(
      `The view exports ${list(extra)}, which the command does not read. Export only ${list(VIEW_EXPORTS)}.`,
    );
  }

  let title: LeanViewTitle | undefined;
  const rawTitle = view.title;
  if (rawTitle !== undefined) {
    if (typeof rawTitle === "string") {
      if (!isValidLabel(rawTitle)) {
        throw new Error(`The view's title must be a non-empty string, got ${literal(rawTitle)}.`);
      }
      title = { lemmas: rawTitle, proof: rawTitle };
    } else if (isPlainObject(rawTitle)) {
      const badKeys = Object.keys(rawTitle).filter((k) => !TITLE_KEYS.includes(k));
      if (badKeys.length > 0) {
        throw new Error(
          `The view's title has unknown keys ${list(badKeys)}. Use only ${list(TITLE_KEYS)}.`,
        );
      }
      const lemmas = rawTitle.lemmas;
      const proof = rawTitle.proof;
      if (lemmas !== undefined && !isValidLabel(lemmas)) {
        throw new Error(
          `The view's title.lemmas must be a non-empty string, got ${literal(lemmas)}.`,
        );
      }
      if (proof !== undefined && !isValidLabel(proof)) {
        throw new Error(
          `The view's title.proof must be a non-empty string, got ${literal(proof)}.`,
        );
      }
      title = { lemmas, proof };
    } else {
      throw new Error("The view's title must be a string or a plain object { lemmas?, proof? }.");
    }
  }

  const wrong: string[] = [];
  const pickFn = (name: string) => {
    const v = view[name];
    if (v === undefined || isFunction(v)) return v;
    wrong.push(`${name} must be a function`);
    return undefined;
  };
  const rawLemma = pickFn("lemma");
  const rawGroup = pickFn("group");
  const rawBranch = pickFn("branch");
  const rawCaseLabel = pickFn("caseLabel");
  if (wrong.length > 0) throw new Error(`The view's ${list(wrong)}.`);

  const lemma =
    rawLemma &&
    ((info: LemmaViewInfo): LemmaViewAnswer | undefined => {
      const res = rawLemma(info);
      if (res === undefined) return undefined;
      if (res === null) return { hide: true };
      if (typeof res === "string") {
        if (!isValidLabel(res)) {
          throw new Error(
            `The view's lemma() returned ${literal(res)} for ${info.userName}. Return a non-empty string, { label, group?, hide? }, null, or undefined.`,
          );
        }
        return { hide: false, label: res, group: undefined };
      }
      if (isPlainObject(res)) {
        const badKeys = Object.keys(res).filter((k) => !LEMMA_KEYS.includes(k));
        if (badKeys.length > 0) {
          throw new Error(
            `The view's lemma() returned unknown keys ${list(badKeys)} for ${info.userName}. Use only ${list(LEMMA_KEYS)}.`,
          );
        }
        if (res.hide !== undefined && typeof res.hide !== "boolean") {
          throw new Error(
            `The view's lemma() returned non-boolean hide ${literal(res.hide)} for ${info.userName}.`,
          );
        }
        if (res.hide === true) return { hide: true };
        if (!isValidLabel(res.label)) {
          throw new Error(
            `The view's lemma() returned invalid label ${literal(res.label)} for ${info.userName}.`,
          );
        }
        if (res.group !== undefined && !isValidLabel(res.group)) {
          throw new Error(
            `The view's lemma() returned invalid group ${literal(res.group)} for ${info.userName}.`,
          );
        }
        return { hide: false, label: res.label, group: res.group };
      }
      throw new Error(
        `The view's lemma() returned ${literal(res)} for ${info.userName}. Return a non-empty string, { label, group?, hide? }, null, or undefined.`,
      );
    });

  const group =
    rawGroup &&
    ((info: LemmaViewInfo): string | null | undefined => {
      const res = rawGroup(info);
      if (res === undefined || res === null) return res;
      if (isValidLabel(res)) return res;
      throw new Error(
        `The view's group() returned ${literal(res)} for ${info.userName}. Return a non-empty string, null, or undefined.`,
      );
    });

  const branch =
    rawBranch &&
    ((info: BranchViewInfo): BranchViewAnswer | undefined => {
      const res = rawBranch(info);
      if (res === undefined) return undefined;
      if (typeof res === "string") {
        if (!isValidLabel(res)) {
          throw new Error(
            `The view's branch() returned ${literal(res)} for ${info.id}. Return a non-empty string, { label, detail? }, or undefined.`,
          );
        }
        return { label: res, detail: undefined };
      }
      if (isPlainObject(res)) {
        const badKeys = Object.keys(res).filter((k) => !BRANCH_KEYS.includes(k));
        if (badKeys.length > 0) {
          throw new Error(
            `The view's branch() returned unknown keys ${list(badKeys)} for ${info.id}. Use only ${list(BRANCH_KEYS)}.`,
          );
        }
        if (!isValidLabel(res.label)) {
          throw new Error(
            `The view's branch() returned invalid label ${literal(res.label)} for ${info.id}.`,
          );
        }
        if (res.detail !== undefined && !isValidLabel(res.detail)) {
          throw new Error(
            `The view's branch() returned invalid detail ${literal(res.detail)} for ${info.id}.`,
          );
        }
        return { label: res.label, detail: res.detail };
      }
      throw new Error(
        `The view's branch() returned ${literal(res)} for ${info.id}. Return a non-empty string, { label, detail? }, or undefined.`,
      );
    });

  const caseLabel =
    rawCaseLabel &&
    ((tag: string, info: CaseLabelInfo): string | undefined => {
      const res = rawCaseLabel(tag, info);
      if (res === undefined) return undefined;
      if (isValidLabel(res)) return res;
      throw new Error(
        `The view's caseLabel() returned ${literal(res)} for ${tag}. Return a non-empty string or undefined.`,
      );
    });

  return {
    [leanViewChecked]: true,
    title,
    lemma,
    group,
    branch,
    caseLabel,
  };
}



---

## Original file: skills/statechart/scripts/lean/ir.ts

export const FORMAT_VERSION = 1 as const;
export const SUPPORTED_LEAN = "v4.34.1" as const;
export const STANDARD_AXIOMS = ["propext", "Classical.choice", "Quot.sound"] as const;
export const COMPILER_AXIOMS = [
  "Lean.ofReduceBool",
  "Lean.ofReduceNat",
  "Lean.trustCompiler",
] as const;

export const LEMMA_NODES = 60;
export const PROOF_BLOCKS = 40;
export const BLOCK_LINES = 8;
export const BLOCK_HYPS = 3;
export const LINE_WIDTH = 64;

export type GoalId = number;
export type StepId = number;
export type Place = { line: number; column: number };
export type Span = { line: number; column: number; endLine: number; endColumn: number };

export type DeclKind =
  | "theorem"
  | "axiom"
  | "def"
  | "opaque"
  | "inductive"
  | "constructor"
  | "recursor"
  | "quot";

export const DECL_KINDS: readonly DeclKind[] = [
  "theorem",
  "axiom",
  "def",
  "opaque",
  "inductive",
  "constructor",
  "recursor",
  "quot",
];

export type SorryUse = { synthetic: boolean; at: Place | undefined; in?: string };

export type Decl = {
  name: string;
  userName: string;
  kind: DeclKind;
  visible: boolean;
  isUserDef: boolean;
  module: string;
  line: number | undefined;
  doc: string | undefined;
  statement: string;
  group: string[];
  uses: string[];
  sorries: SorryUse[];
};

export type Outside = {
  name: string;
  kind: DeclKind;
  home: string;
  axioms: string[];
};

export type Hyp = { name: string; type: string; value: string | undefined };

export type GoalFinal = "assigned" | "open" | "gone";
export type GoalClosedBy = "proof" | "sorry" | "error" | undefined;

export type Goal = {
  id: GoalId;
  tag: string | undefined;
  hyps: number[];
  target: string;
  final: GoalFinal;
  closedBy: GoalClosedBy;
};

export type Step = {
  id: StepId;
  kind: string;
  text: string;
  span: Span;
  names: string[];
};

export type Event = {
  step: StepId;
  before: GoalId[];
  after: GoalId[];
  assigned: GoalId[];
  declared: GoalId[];
  reach: [GoalId, GoalId[]][];
  children: Event[];
};

export type Root = { goal: GoalId; where: "body" | "term" | "termination" };

export type Script = {
  bodyText: string;
  roots: Root[];
  goals: Goal[];
  hyps: Hyp[];
  steps: Step[];
  events: Event[];
  partial?: boolean;
};

export type Message = { severity: "error" | "warning"; at: Place; text: string };

export type Facts = {
  format: 1;
  lean: string;
  file: string;
  module: string;
  package: string | undefined;
  target: string;
  targetSpan: Span;
  axioms: string[];
  decls: Decl[];
  outside: Outside[];
  script: Script | undefined;
  messages: Message[];
};

export type Through = "proof" | "definition";

export type LemmaSorry = {
  in: string;
  synthetic: boolean;
  at: Place | undefined;
};

export type Lemma = {
  decl: Decl;
  to: { name: string; through: Through }[];
  library: string[];
  axioms: string[];
  sorries: LemmaSorry[];
};

export type LemmaGraph = {
  target: string;
  lemmas: Map<string, Lemma>;
  reducedEdges: number;
};

export type DoubtKind = "sorry" | "error" | "axiom" | "native";

export type Doubt =
  | { kind: "sorry" | "error"; in: string; at: Place | undefined }
  | { kind: "axiom" | "native"; name: string };

export type Trust = {
  own: Map<string, Doubt[]>;
  below: Map<string, Doubt[]>;
  paths: { doubt: Doubt; path: string[] }[];
};

export type TrustStatus = "clean" | "sorry" | "error" | "axiom" | "native" | "restsOn";
export type BranchStatus = "clean" | "sorry" | "error" | "open" | "restsOn";

export type BudgetedLemmas = {
  graph: LemmaGraph;
  kept: Set<string>;
  hidden: Map<string, number>;
  total: number;
  cut: number;
};

export type Close = { step: StepId; opens: GoalId[] };
export type ProofTree = { roots: Root[]; closes: Map<GoalId, Close>; notes: string[] };

export type Mark = "sorry" | "error" | "open" | "restsOn";
export type Block = {
  entry: GoalId;
  steps: StepId[];
  inlined: Map<StepId, string[]>;
  errorLabel: string | undefined;
  last: GoalId;
  into: Block[];
  marks: Set<Mark>;
  restsOnKinds?: Set<DoubtKind>;
};

export type RootBlock = { root: Root; block: Block };

export type FoldedEntry = {
  entry: GoalId;
  last: GoalId;
  tag: string | undefined;
  steps: StepId[];
  inlined: Map<StepId, string[]>;
  errorLabel: string | undefined;
};

export type Drawn = Omit<Block, "into"> & {
  into: Drawn[];
  times: number;
  tags: string[];
  differentGoals: boolean;
  foldedEntries: FoldedEntry[];
  hidden: { steps: number; cases: number } | undefined;
};

export type RootDrawn = { root: Root; block: Drawn };

export type BudgetedBlocks = {
  roots: RootDrawn[];
  totalBlocks: number;
  shownBlocks: number;
  hiddenBlocks: number;
};

export type Verdict = {
  clean: boolean;
  reasons: string[];
};

export type LemmaViewInfo = {
  name: string;
  userName: string;
  shortName: string;
  kind: DeclKind;
  module: string;
  line: number | undefined;
  doc: string | undefined;
  statement: string;
  isTarget: boolean;
  status: TrustStatus;
  axioms: string[];
  library: string[];
};

export type LemmaViewAnswer =
  | { hide: true }
  | { hide: false; label: string; group: string | undefined };

export type BranchViewInfo = {
  id: string;
  goal: string;
  newHyps: Hyp[];
  tactics: string[];
  lemmas: string[];
  status: BranchStatus;
  caseTag: string | undefined;
  rawCaseTag: string | undefined;
  depth: number;
  isRoot: boolean;
  isLeaf: boolean;
  times: number;
};

export type BranchViewAnswer = {
  label: string;
  detail: string | undefined;
};

export type CaseLabelInfo = {
  id: string;
  rawTag: string;
  parentTag: string | undefined;
  goal: string;
  status: BranchStatus;
  isLeaf: boolean;
};

export type LeanViewTitle = {
  lemmas: string | undefined;
  proof: string | undefined;
};

export const leanViewChecked: unique symbol = Symbol("leanViewChecked");

export type CheckedLeanView = {
  readonly [leanViewChecked]: true;
  readonly title: LeanViewTitle | undefined;
  readonly lemma: ((info: LemmaViewInfo) => LemmaViewAnswer | undefined) | undefined;
  readonly group: ((info: LemmaViewInfo) => string | null | undefined) | undefined;
  readonly branch: ((info: BranchViewInfo) => BranchViewAnswer | undefined) | undefined;
  readonly caseLabel: ((tag: string, info: CaseLabelInfo) => string | undefined) | undefined;
};

export type LemmaViewApplied = {
  graph: LemmaGraph;
  labels: Map<string, string>;
  groups: Map<string, string | null>;
  hiddenCount: number;
};

export type LeanCompileOptions = {
  view?: CheckedLeanView;
  tactics?: boolean;
};

export type FlowShape = "box" | "round" | "hexagon" | "circle" | "stub";
export type FlowNode = { id: string; lines: string[]; shape: FlowShape; classes: string[] };
export type FlowEdge = {
  from: string;
  to: string;
  label: string | undefined;
  dotted: boolean;
  thick: boolean;
};
export type Flow = {
  title: string | undefined;
  nodes: FlowNode[];
  edges: FlowEdge[];
  groups: { title: string; nodes: string[] }[];
  legend: { text: string; cls: string }[];
};

export type CompileOutput = {
  report: string;
  files: Map<string, string>;
  exit: 0 | 1;
};

const STANDARD_SET: ReadonlySet<string> = new Set(STANDARD_AXIOMS);
const COMPILER_SET: ReadonlySet<string> = new Set(COMPILER_AXIOMS);
const NATIVE_AXIOM_RE = /(?:^|\.)_native\.[^.]+\.ax(?:_\d+)?$/;

const STANDARD_CASE_TAGS: Readonly<Record<string, string>> = {
  mp: "Forward",
  mpr: "Reverse",
  inl: "Left case",
  inr: "Right case",
  zero: "Base case",
  succ: "Inductive step",
  nil: "Empty list",
  cons: "Non-empty list",
  true: "When true",
  false: "When false",
};

export const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export const list = (items: readonly string[], join = "and"): string =>
  items.length <= 2
    ? items.join(` ${join} `)
    : `${items.slice(0, -1).join(", ")}, ${join} ${items[items.length - 1]}`;

export const isStandardAxiom = (name: string): boolean => STANDARD_SET.has(name);

export const isCompilerAxiom = (name: string): boolean => COMPILER_SET.has(name);

export const isNativeAxiom = (name: string): boolean =>
  COMPILER_SET.has(name) || NATIVE_AXIOM_RE.test(name);

export const isSyntheticNativeAx = (name: string): boolean => NATIVE_AXIOM_RE.test(name);

export const sortUnique = (items: Iterable<string>): string[] => [...new Set(items)].sort(byText);

export const must = <K, V>(map: ReadonlyMap<K, V>, key: K): V => {
  const value = map.get(key);
  if (value === undefined) throw new Error(`Missing key ${String(key)}.`);
  return value;
};

export const append = <K, V>(map: Map<K, V[]>, key: K, value: V): void => {
  const listValue = map.get(key);
  if (listValue) listValue.push(value);
  else map.set(key, [value]);
};

export const edgeKey = (edge: { from: string; to: string }): string => `${edge.from}\0${edge.to}`;

export const shortName = (name: string): string => {
  const parts = name.split(".");
  return parts[parts.length - 1] ?? name;
};

export const firstSentence = (doc: string): string => {
  const clean = doc.replace(/\s+/g, " ").trim();
  const match = clean.match(/^(.+?[.!?])(?:\s|$)/);
  return match ? match[1] : clean;
};

export const clipLine = (text: string, width: number = LINE_WIDTH): string => {
  const clean = text.replace(/\s+/g, " ").trim();
  const points = Array.from(clean);
  if (points.length <= width) return clean;
  const maxContent = Math.max(1, width - 1);
  if (points[maxContent] === " ") {
    return `${points
      .slice(0, maxContent)
      .join("")
      .replace(/[,:;([-]+$/, "")
      .trimEnd()}…`;
  }
  const slice = points.slice(0, maxContent);
  const lastSpace = slice.lastIndexOf(" ");
  if (lastSpace > 0) {
    return `${slice
      .slice(0, lastSpace)
      .join("")
      .replace(/[,:;([-]+$/, "")
      .trimEnd()}…`;
  }
  return `${slice.join("")}…`;
};

export const summarizeDoc = (doc: string, width: number = LINE_WIDTH): string => {
  const clean = firstSentence(doc).replaceAll("`", "").replace(/\s+/g, " ").trim();
  const points = Array.from(clean);
  if (points.length <= width) return clean;
  const colonAt = clean.indexOf(": ");
  if (colonAt >= 0) {
    const prefix = clean.slice(0, colonAt).trimEnd();
    const prefixLen = Array.from(prefix).length;
    if (prefixLen >= 12 && prefixLen <= width) return prefix;
  }
  return clipLine(clean, width);
};

export const stripCasePrefix = (input: {
  rawTag: string;
  ancestorTags: readonly string[];
}): string => {
  let best = input.rawTag;
  let longest = -1;
  for (const anc of input.ancestorTags) {
    if (!anc) continue;
    const prefix = `${anc}.`;
    if (input.rawTag.startsWith(prefix) && prefix.length > longest) {
      longest = prefix.length;
      best = input.rawTag.slice(prefix.length);
    }
  }
  return best;
};

export const humanCaseTag = (tag: string): string =>
  tag
    .split(".")
    .map((segment) => STANDARD_CASE_TAGS[segment] ?? segment)
    .join(" / ");

export const formatPlace = (at: Place | undefined): string => (at ? `${at.line}:${at.column}` : "");

export const placeLeq = (a: Place, b: Place): boolean =>
  a.line < b.line || (a.line === b.line && a.column <= b.column);

export const spanContainsPlace = (span: Span, at: Place): boolean =>
  placeLeq({ line: span.line, column: span.column }, at) &&
  placeLeq(at, { line: span.endLine, column: span.endColumn });

export const spanContainsSpan = (outer: Span, inner: Span): boolean =>
  placeLeq(
    { line: outer.line, column: outer.column },
    { line: inner.line, column: inner.column },
  ) &&
  placeLeq(
    { line: inner.endLine, column: inner.endColumn },
    { line: outer.endLine, column: outer.endColumn },
  );

export const spanStrictlyInside = (outer: Span, inner: Span): boolean =>
  spanContainsSpan(outer, inner) &&
  (outer.line !== inner.line ||
    outer.column !== inner.column ||
    outer.endLine !== inner.endLine ||
    outer.endColumn !== inner.endColumn);

export const spanSize = (span: Span): number =>
  (span.endLine - span.line) * 10000 + (span.endColumn - span.column);

export const hasSubtreeMark = <T extends { marks: ReadonlySet<Mark>; into: readonly T[] }>(
  block: T,
): boolean => {
  if (block.marks.size > 0) return true;
  for (const child of block.into) {
    if (hasSubtreeMark(child)) return true;
  }
  return false;
};

export const trustStatusOf = (input: {
  own: readonly Doubt[];
  below: readonly Doubt[];
}): TrustStatus => {
  if (input.own.some((d) => d.kind === "error")) return "error";
  if (input.own.some((d) => d.kind === "sorry")) return "sorry";
  if (input.own.some((d) => d.kind === "native")) return "native";
  if (input.own.some((d) => d.kind === "axiom")) return "axiom";
  if (input.below.length > 0) return "restsOn";
  return "clean";
};

export const branchStatusOf = (marks: ReadonlySet<Mark>): BranchStatus => {
  if (marks.has("error")) return "error";
  if (marks.has("sorry")) return "sorry";
  if (marks.has("open")) return "open";
  if (marks.has("restsOn")) return "restsOn";
  return "clean";
};

export const doubtKey = (d: Doubt): string => {
  switch (d.kind) {
    case "sorry":
    case "error":
      return `${d.kind}\0${d.in}\0${d.at ? `${d.at.line}:${d.at.column}` : ""}`;
    case "axiom":
    case "native":
      return `${d.kind}\0${d.name}`;
    default: {
      const _exhaustive: never = d;
      return _exhaustive;
    }
  }
};

export const formatDoubt = (d: Doubt): string => {
  switch (d.kind) {
    case "sorry":
      return d.at
        ? `unproven gap (sorry) in ${d.in} (${d.at.line}:${d.at.column})`
        : `unproven gap (sorry) in ${d.in}`;
    case "error":
      return d.at
        ? `failing step in ${d.in} (${d.at.line}:${d.at.column})`
        : `failing step in ${d.in}`;
    case "native":
      return `unchecked native code (${d.name})`;
    case "axiom":
      return `custom axiom ${d.name}`;
    default: {
      const _exhaustive: never = d;
      return _exhaustive;
    }
  }
};



---

## Original file: skills/statechart/scripts/lean/passes/attribute.ts

import type { Close, Event, Goal, GoalId, ProofTree, Script } from "../ir.ts";

type WalkResult = {
  closed: Set<GoalId>;
  opened: Set<GoalId>;
  entered: GoalId[];
};

const dedupe = (items: readonly GoalId[]): GoalId[] => {
  const seen = new Set<GoalId>();
  const out: GoalId[] = [];
  for (const id of items) {
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
};

export function attribute(script: Script): ProofTree {
  const goalById = new Map<GoalId, Goal>();
  for (const g of script.goals) goalById.set(g.id, g);

  const rootSet = new Set<GoalId>(script.roots.map((r) => r.goal));
  const closes = new Map<GoalId, Close>();
  const notes: string[] = [];

  const isGone = (id: GoalId): boolean => goalById.get(id)?.final === "gone";

  const walk = (ev: Event): WalkResult => {
    const belowClosed = new Set<GoalId>();
    const belowOpened = new Set<GoalId>();
    const childEnteredRaw: GoalId[] = [];

    for (const child of ev.children) {
      const sub = walk(child);
      for (const g of sub.closed) belowClosed.add(g);
      for (const g of sub.opened) belowOpened.add(g);
      for (const g of sub.entered) childEnteredRaw.push(g);
    }

    const afterSet = new Set<GoalId>(ev.after);
    for (const g of ev.after) {
      if (belowClosed.has(g)) {
        belowClosed.delete(g);
        closes.delete(g);
      }
    }

    const childRoots = dedupe(childEnteredRaw).filter(
      (g) => !belowOpened.has(g) && !isGone(g) && !afterSet.has(g),
    );

    const assignedSet = new Set<GoalId>(ev.assigned);
    const beforeRank = new Map<GoalId, number>();
    for (const [i, g] of ev.before.entries()) {
      if (!beforeRank.has(g)) beforeRank.set(g, i);
    }

    const declaredSet = new Set<GoalId>(ev.declared);
    const reachMap = new Map<GoalId, GoalId[]>();
    for (const [from, tos] of ev.reach) reachMap.set(from, tos);

    const hasGoneReach = (g: GoalId): boolean => (reachMap.get(g) ?? []).some(isGone);

    const mine = dedupe(ev.assigned)
      .filter(
        (g) =>
          !declaredSet.has(g) &&
          !belowClosed.has(g) &&
          !afterSet.has(g) &&
          !isGone(g) &&
          !hasGoneReach(g),
      )
      .sort((a, b) => {
        const ra = beforeRank.get(a) ?? Number.MAX_SAFE_INTEGER;
        const rb = beforeRank.get(b) ?? Number.MAX_SAFE_INTEGER;
        return ra - rb;
      });

    const mineSet = new Set<GoalId>(mine);

    const openedNow = new Set<GoalId>();

    if (mine.length > 0) {
      const poolRaw: GoalId[] = [...childRoots, ...ev.after];
      for (const g of mine) {
        const rs = reachMap.get(g);
        if (rs) {
          for (const c of rs) poolRaw.push(c);
        }
      }
      const pool = dedupe(poolRaw).filter(
        (c) =>
          declaredSet.has(c) &&
          !mineSet.has(c) &&
          !rootSet.has(c) &&
          !belowOpened.has(c) &&
          !isGone(c),
      );

      const claimed = new Set<GoalId>();
      const opensByGoal = new Map<GoalId, GoalId[]>();

      for (const g of mine) {
        const reach = reachMap.get(g);
        const opens: GoalId[] = [];
        if (reach !== undefined) {
          const reachSet = new Set<GoalId>(reach);
          for (const c of pool) {
            if (reachSet.has(c) && !claimed.has(c) && c !== g) {
              claimed.add(c);
              opens.push(c);
            }
          }
        } else if (mine.length === 1) {
          for (const c of pool) {
            if (!claimed.has(c) && c !== g) {
              claimed.add(c);
              opens.push(c);
            }
          }
        }
        opensByGoal.set(g, opens);
      }

      const unclaimed = pool.filter((c) => !claimed.has(c));
      if (unclaimed.length > 0) {
        const owner = mine[0];
        const list = opensByGoal.get(owner) ?? [];
        for (const c of unclaimed) {
          if (c === owner) continue;
          claimed.add(c);
          list.push(c);
        }
        opensByGoal.set(owner, list);
        if (reachMap.size > 0 && mine.length > 1) {
          notes.push(
            `Step ${ev.step} attached ${unclaimed.length} subgoal(s) via fallback to goal ${owner}.`,
          );
        }
      }

      for (const g of mine) {
        const opens = opensByGoal.get(g) ?? [];
        closes.set(g, { step: ev.step, opens });
        for (const c of opens) openedNow.add(c);
      }
    }

    const closed = new Set<GoalId>(belowClosed);
    for (const g of mine) closed.add(g);

    const opened = new Set<GoalId>(belowOpened);
    for (const g of openedNow) opened.add(g);

    const entered = dedupe([...mine, ...childRoots, ...ev.before]).filter(
      (g) => !opened.has(g) && (assignedSet.has(g) || closed.has(g) || ev.before.includes(g)),
    );

    return { closed, opened, entered };
  };

  for (const ev of script.events) walk(ev);

  return { roots: script.roots, closes, notes };
}



---

## Original file: skills/statechart/scripts/lean/passes/blocks.ts

import type { Block, GoalId, ProofTree, RootBlock, StepId } from "../ir.ts";

export function buildBlocks(tree: ProofTree): RootBlock[] {
  const buildFrom = (entry: GoalId): Block => {
    const steps: StepId[] = [];
    let cur = entry;
    let into: Block[] = [];

    for (;;) {
      const close = tree.closes.get(cur);
      if (!close) break;
      steps.push(close.step);
      if (close.opens.length === 0) break;
      if (close.opens.length === 1) {
        cur = close.opens[0];
        continue;
      }
      into = close.opens.map((childGoal) => buildFrom(childGoal));
      break;
    }

    return {
      entry,
      steps,
      inlined: new Map(),
      errorLabel: undefined,
      last: cur,
      into,
      marks: new Set(),
    };
  };

  return tree.roots.map((root) => ({
    root,
    block: buildFrom(root.goal),
  }));
}



---

## Original file: skills/statechart/scripts/lean/passes/budget.ts

import {
  type BudgetedBlocks,
  type BudgetedLemmas,
  byText,
  type Drawn,
  hasSubtreeMark,
  LEMMA_NODES,
  type LemmaGraph,
  PROOF_BLOCKS,
  type RootDrawn,
  type Trust,
} from "../ir.ts";

export function budgetLemmas(input: {
  graph: LemmaGraph;
  trust: Trust;
  limit?: number;
}): BudgetedLemmas {
  const { graph, trust, limit = LEMMA_NODES } = input;
  const kept = new Set<string>([graph.target]);
  for (const entry of trust.paths) {
    for (const node of entry.path) kept.add(node);
  }

  const parent = new Map<string, string | undefined>([[graph.target, undefined]]);
  const bfsOrder: string[] = [graph.target];
  for (let i = 0; i < bfsOrder.length; i++) {
    const cur = bfsOrder[i];
    const lemma = graph.lemmas.get(cur);
    if (!lemma) continue;
    for (const next of lemma.to.map((e) => e.name).sort(byText)) {
      if (parent.has(next)) continue;
      parent.set(next, cur);
      bfsOrder.push(next);
    }
  }

  for (const [name, ownDoubts] of trust.own) {
    if (ownDoubts.length === 0 || !parent.has(name)) continue;
    let cur: string | undefined = name;
    while (cur !== undefined) {
      kept.add(cur);
      cur = parent.get(cur);
    }
  }

  let frontier = [graph.target];
  const visited = new Set<string>([graph.target]);
  while (frontier.length > 0 && kept.size < limit) {
    const nextLevel = new Set<string>();
    for (const node of frontier) {
      const lemma = graph.lemmas.get(node);
      if (!lemma) continue;
      for (const edge of lemma.to) {
        if (!visited.has(edge.name)) nextLevel.add(edge.name);
      }
    }
    const sorted = [...nextLevel].sort(byText);
    for (const node of sorted) {
      visited.add(node);
      if (kept.size < limit) kept.add(node);
    }
    frontier = sorted;
  }

  const hidden = new Map<string, number>();
  for (const node of kept) {
    const lemma = graph.lemmas.get(node);
    if (!lemma) continue;
    let cutChildren = 0;
    for (const edge of lemma.to) {
      if (!kept.has(edge.name)) cutChildren++;
    }
    if (cutChildren > 0) hidden.set(node, cutChildren);
  }

  const total = graph.lemmas.size;
  return {
    graph,
    kept,
    hidden,
    total,
    cut: Math.max(0, total - kept.size),
  };
}

function countBlocks(node: Drawn): number {
  let total = 1;
  for (const child of node.into) total += countBlocks(child);
  return total;
}

function summarizeSubtree(node: Drawn): { steps: number; cases: number } {
  if (node.hidden) return { steps: node.hidden.steps, cases: node.hidden.cases };
  if (node.into.length === 0) {
    return { steps: node.steps.length * node.times, cases: node.times };
  }
  let steps = node.steps.length * node.times;
  let cases = 0;
  for (const child of node.into) {
    const sub = summarizeSubtree(child);
    steps += sub.steps * node.times;
    cases += sub.cases * node.times;
  }
  return { steps, cases };
}

function cloneDrawn(node: Drawn): Drawn {
  return {
    ...node,
    steps: [...node.steps],
    inlined: new Map(node.inlined),
    marks: new Set(node.marks),
    restsOnKinds: node.restsOnKinds ? new Set(node.restsOnKinds) : undefined,
    tags: [...node.tags],
    differentGoals: node.differentGoals,
    foldedEntries: node.foldedEntries.map((e) => ({
      ...e,
      steps: [...e.steps],
      inlined: new Map(e.inlined),
    })),
    hidden: node.hidden ? { ...node.hidden } : undefined,
    into: node.into.map(cloneDrawn),
  };
}

type Candidate = {
  parent: Drawn;
  index: number;
  size: number;
  depth: number;
};

function collectCandidates(node: Drawn, depth: number, out: Candidate[]): void {
  for (let i = 0; i < node.into.length; i++) {
    const child = node.into[i];
    if (child.hidden !== undefined) continue;
    if (!hasSubtreeMark(child) && child.errorLabel === undefined) {
      const size = countBlocks(child);
      if (size > 1) {
        out.push({ parent: node, index: i, size, depth: depth + 1 });
      }
    }
    collectCandidates(child, depth + 1, out);
  }
}

export function budgetBlocks(input: { roots: RootDrawn[]; limit?: number }): BudgetedBlocks {
  const { limit = PROOF_BLOCKS } = input;
  const roots = input.roots.map(({ root, block }) => ({ root, block: cloneDrawn(block) }));
  const totalBlocks = roots.reduce((sum, r) => sum + countBlocks(r.block), 0);

  let shownBlocks = totalBlocks;
  while (shownBlocks > limit) {
    const candidates: Candidate[] = [];
    for (const r of roots) collectCandidates(r.block, 0, candidates);
    if (candidates.length === 0) break;

    candidates.sort((a, b) => b.size - a.size || b.depth - a.depth || b.index - a.index);
    const pick = candidates[0];
    const target = pick.parent.into[pick.index];
    const summary = summarizeSubtree(target);
    pick.parent.into[pick.index] = {
      ...target,
      steps: [],
      inlined: new Map(),
      into: [],
      hidden: summary,
    };
    shownBlocks -= pick.size - 1;
  }

  return {
    roots,
    totalBlocks,
    shownBlocks,
    hiddenBlocks: Math.max(0, totalBlocks - shownBlocks),
  };
}



---

## Original file: skills/statechart/scripts/lean/passes/check.ts

import {
  byText,
  type Facts,
  type Goal,
  type GoalId,
  type LemmaGraph,
  type ProofTree,
  type Script,
} from "../ir.ts";

export function checkAxioms(input: { facts: Facts; graph: LemmaGraph }): void {
  const { facts, graph } = input;
  const drawn = new Set<string>();
  const seen = new Set<string>();
  const stack = [graph.target];

  while (stack.length > 0) {
    const name = stack.pop()!;
    if (seen.has(name)) continue;
    seen.add(name);
    const lemma = graph.lemmas.get(name);
    if (!lemma) continue;
    if (lemma.decl.kind === "axiom") drawn.add(lemma.decl.name);
    for (const ax of lemma.axioms) drawn.add(ax);
    for (const edge of lemma.to) stack.push(edge.name);
  }

  const expected = new Set(facts.axioms);
  const missing = [...expected].filter((ax) => !drawn.has(ax)).sort(byText);
  const extra = [...drawn].filter((ax) => !expected.has(ax)).sort(byText);
  if (missing.length > 0 || extra.length > 0) {
    const parts: string[] = [];
    if (missing.length > 0) parts.push(`missing [${missing.join(", ")}]`);
    if (extra.length > 0) parts.push(`extra [${extra.join(", ")}]`);
    throw new Error(
      `Axiom check failed for ${facts.target}: drawn lemma graph disagrees with Lean.collectAxioms (${parts.join("; ")}).`,
    );
  }
}

export function checkTree(input: { script: Script; tree: ProofTree }): void {
  const { script, tree } = input;
  const goalById = new Map<GoalId, Goal>();
  for (const g of script.goals) goalById.set(g.id, g);

  const parentOf = new Map<GoalId, GoalId | "root">();
  const visiting = new Set<GoalId>();

  const walk = (gid: GoalId, parent: GoalId | "root"): void => {
    const goal = goalById.get(gid);
    if (!goal) throw new Error(`Proof tree check failed: unknown goal ${gid}.`);
    if (goal.final === "gone") {
      throw new Error(
        `Proof tree check failed: reachable goal ${gid} is gone in the root MetavarContext.`,
      );
    }
    if (visiting.has(gid)) {
      throw new Error(`Proof tree check failed: cycle through goal ${gid}.`);
    }
    const existing = parentOf.get(gid);
    if (existing !== undefined) {
      throw new Error(
        `Proof tree check failed: goal ${gid} has multiple parents (${String(existing)} and ${String(parent)}).`,
      );
    }
    parentOf.set(gid, parent);

    const close = tree.closes.get(gid);
    if (close) {
      if (goal.final === "open") {
        throw new Error(
          `Proof tree check failed: goal ${gid} is closed by step ${close.step} but remains open in the root MetavarContext.`,
        );
      }
      visiting.add(gid);
      for (const child of close.opens) walk(child, gid);
      visiting.delete(gid);
    } else if (goal.final === "assigned" && goal.closedBy === "proof") {
      throw new Error(
        `Proof tree check failed: leaf goal ${gid} is proved in the root MetavarContext but has no closing step.`,
      );
    }
  };

  for (const root of tree.roots) walk(root.goal, "root");
}



---

## Original file: skills/statechart/scripts/lean/passes/contract.ts

import {
  byText,
  type Decl,
  type Facts,
  type Lemma,
  type LemmaGraph,
  type LemmaSorry,
  type Outside,
  sortUnique,
  type Through,
} from "../ir.ts";

function checkAcyclic(lemmas: ReadonlyMap<string, Lemma>, start: string): void {
  const state = new Map<string, 1 | 2>();
  const stack: string[] = [];
  const visit = (name: string): void => {
    state.set(name, 1);
    stack.push(name);
    const lemma = lemmas.get(name);
    if (lemma) {
      for (const edge of lemma.to) {
        const mark = state.get(edge.name);
        if (mark === 1) {
          const at = stack.indexOf(edge.name);
          const cycle = [...stack.slice(at), edge.name].join(" -> ");
          throw new Error(`Cycle in visible lemma graph: ${cycle}.`);
        }
        if (mark === undefined) visit(edge.name);
      }
    }
    stack.pop();
    state.set(name, 2);
  };
  visit(start);
}

export function contract(facts: Facts): LemmaGraph {
  const decls = new Map<string, Decl>();
  for (const d of facts.decls) decls.set(d.name, d);
  const outside = new Map<string, Outside>();
  for (const o of facts.outside) outside.set(o.name, o);

  const rootDecl = decls.get(facts.target);
  if (!rootDecl) throw new Error(`Target declaration ${facts.target} is missing from decls.`);
  if (!rootDecl.visible)
    throw new Error(`Target declaration ${facts.target} must be visible in decls.`);

  const lemmas = new Map<string, Lemma>();
  const queue: string[] = [facts.target];
  const queued = new Set<string>([facts.target]);

  while (queue.length > 0) {
    const name = queue.shift()!;
    const decl = decls.get(name);
    if (!decl) continue;

    const to = new Map<string, Through>();
    const library = new Set<string>();
    const axioms = new Set<string>();
    const sorries: LemmaSorry[] = [];
    const seenSorries = new Set<string>();
    const pushSorry = (entry: LemmaSorry, mod: string): void => {
      const key = entry.at
        ? `${mod}\0${entry.in}\0${entry.synthetic}\0${entry.at.line}:${entry.at.column}`
        : `${mod}\0${entry.in}\0${entry.synthetic}\0`;
      if (seenSorries.has(key)) return;
      seenSorries.add(key);
      sorries.push(entry);
    };
    for (const s of decl.sorries) {
      pushSorry(
        {
          in: s.in ?? decl.userName,
          synthetic: s.synthetic,
          at: s.at,
        },
        decl.module,
      );
    }

    if (decl.kind === "axiom") axioms.add(decl.name);

    const hiddenThrough = new Map<string, Through>();
    const hiddenSorriesSeen = new Set<string>();
    const outsideSorriesSeen = new Set<string>();
    const work: { ref: string; through: Through }[] = decl.uses.map((ref) => ({
      ref,
      through: "proof",
    }));

    while (work.length > 0) {
      const item = work.shift()!;
      const sub = decls.get(item.ref);
      if (sub) {
        if (sub.visible) {
          if (sub.name === decl.name) continue;
          const prev = to.get(sub.name);
          if (prev === undefined || item.through === "proof") to.set(sub.name, item.through);
          if (!queued.has(sub.name)) {
            queued.add(sub.name);
            queue.push(sub.name);
          }
        } else {
          const nextThrough: Through =
            item.through === "definition" || sub.isUserDef ? "definition" : "proof";
          if (!hiddenSorriesSeen.has(sub.name)) {
            hiddenSorriesSeen.add(sub.name);
            for (const s of sub.sorries) {
              pushSorry(
                {
                  in: s.in ?? (sub.isUserDef ? sub.userName : decl.userName),
                  synthetic: s.synthetic,
                  at: s.at,
                },
                sub.module,
              );
            }
          }
          const prev = hiddenThrough.get(sub.name);
          if (prev === "proof" || prev === nextThrough) continue;
          hiddenThrough.set(sub.name, nextThrough);
          for (const nextRef of sub.uses) work.push({ ref: nextRef, through: nextThrough });
        }
        continue;
      }
      const ext = outside.get(item.ref);
      if (ext) {
        if (ext.kind === "theorem") library.add(ext.name);
        for (const ax of ext.axioms) axioms.add(ax);
        if (
          ext.name !== "sorryAx" &&
          ext.axioms.includes("sorryAx") &&
          !outsideSorriesSeen.has(ext.name)
        ) {
          outsideSorriesSeen.add(ext.name);
          pushSorry(
            {
              in: `${ext.name} (${ext.home})`,
              synthetic: false,
              at: undefined,
            },
            ext.home,
          );
        }
      }
    }

    const edges = [...to.entries()]
      .sort(([a], [b]) => byText(a, b))
      .map(([edgeName, through]) => ({ name: edgeName, through }));

    lemmas.set(name, {
      decl,
      to: edges,
      library: sortUnique(library),
      axioms: sortUnique(axioms),
      sorries,
    });
  }

  checkAcyclic(lemmas, facts.target);
  return { target: facts.target, lemmas, reducedEdges: 0 };
}



---

## Original file: skills/statechart/scripts/lean/passes/fold.ts

import {
  type Block,
  type Drawn,
  type FoldedEntry,
  type Goal,
  type GoalId,
  hasSubtreeMark,
  type Hyp,
  type RootBlock,
  type RootDrawn,
  type Script,
  type Step,
  type StepId,
} from "../ir.ts";

const hypSig = (h: Hyp): string => (h.value !== undefined ? `${h.type} := ${h.value}` : h.type);

const isTypeBinder = (h: Hyp): boolean =>
  h.type === "Type" ||
  h.type.startsWith("Type ") ||
  h.type === "Sort" ||
  h.type.startsWith("Sort ");

function branchGoalSig(input: {
  entryGoal: Goal | undefined;
  lastGoal: Goal | undefined;
  parentLastGoal: Goal | undefined;
  hyps: readonly Hyp[];
}): string {
  const { entryGoal, lastGoal, parentLastGoal, hyps } = input;
  if (!entryGoal) return "";
  const added: string[] = [];
  if (parentLastGoal) {
    const parentMap = new Map<string, string>();
    for (const hid of parentLastGoal.hyps) {
      const h = hyps[hid];
      if (h) parentMap.set(h.name, hypSig(h));
    }
    for (const hid of entryGoal.hyps) {
      const h = hyps[hid];
      if (!h || isTypeBinder(h)) continue;
      const sig = hypSig(h);
      if (parentMap.get(h.name) !== sig) added.push(`e:${h.name}:${sig}`);
    }
  }
  if (lastGoal && lastGoal.id !== entryGoal.id) {
    const entryMap = new Map<string, string>();
    for (const hid of entryGoal.hyps) {
      const h = hyps[hid];
      if (h) entryMap.set(h.name, hypSig(h));
    }
    for (const hid of lastGoal.hyps) {
      const h = hyps[hid];
      if (!h || isTypeBinder(h)) continue;
      const sig = hypSig(h);
      if (entryMap.get(h.name) !== sig) added.push(`m:${h.name}:${sig}`);
    }
  }
  return `${entryGoal.target}\0${added.join("\n")}`;
}

export function foldSiblings(input: { roots: RootBlock[]; script: Script }): RootDrawn[] {
  const { roots, script } = input;
  const goalById = new Map<GoalId, Goal>();
  for (const g of script.goals) goalById.set(g.id, g);
  const stepById = new Map<StepId, Step>();
  for (const s of script.steps) stepById.set(s.id, s);

  const stepSignature = (block: Drawn): string =>
    block.steps
      .map((sid) => {
        const text = stepById.get(sid)?.text ?? `#${sid}`;
        const inl = block.inlined.get(sid);
        return inl && inl.length > 0 ? `${text}[${inl.join(";")}]` : text;
      })
      .join("\n");

  const subtreeSignature = (block: Drawn): string => {
    const childSigs = block.into.map((c) => `${c.times}:${subtreeSignature(c)}`).join(",");
    return `${stepSignature(block)}|${block.errorLabel ?? ""}|(${childSigs})`;
  };

  const subtreeGoalSig = (block: Drawn, parentLastGoal: Goal | undefined): string => {
    const own = branchGoalSig({
      entryGoal: goalById.get(block.entry),
      lastGoal: goalById.get(block.last),
      parentLastGoal,
      hyps: script.hyps,
    });
    const ownLast = goalById.get(block.last) ?? goalById.get(block.entry);
    const childSigs = block.into.map((c) => subtreeGoalSig(c, ownLast)).join(",");
    return `${own}|(${childSigs})`;
  };

  const hasErrorInSubtree = (block: Drawn): boolean =>
    block.errorLabel !== undefined || block.into.some(hasErrorInSubtree);

  const mergeChildSubtree = (
    target: Drawn,
    extra: Drawn,
    targetParentLast: Goal | undefined,
    extraParentLast: Goal | undefined,
  ): void => {
    const targetSig = branchGoalSig({
      entryGoal: goalById.get(target.entry),
      lastGoal: goalById.get(target.last),
      parentLastGoal: targetParentLast,
      hyps: script.hyps,
    });
    const extraSig = branchGoalSig({
      entryGoal: goalById.get(extra.entry),
      lastGoal: goalById.get(extra.last),
      parentLastGoal: extraParentLast,
      hyps: script.hyps,
    });
    if (extra.differentGoals || targetSig !== extraSig) target.differentGoals = true;
    for (const tag of extra.tags) {
      if (!target.tags.includes(tag)) target.tags.push(tag);
    }
    for (const entry of extra.foldedEntries) target.foldedEntries.push(entry);
    const nextTargetLast = goalById.get(target.last) ?? goalById.get(target.entry);
    const nextExtraLast = goalById.get(extra.last) ?? goalById.get(extra.entry);
    for (let i = 0; i < target.into.length && i < extra.into.length; i++) {
      mergeChildSubtree(target.into[i], extra.into[i], nextTargetLast, nextExtraLast);
    }
  };

  const mergeInto = (target: Drawn, extra: Drawn, differentGoals: boolean): void => {
    target.times += extra.times;
    if (differentGoals || extra.differentGoals) target.differentGoals = true;
    for (const tag of extra.tags) {
      if (!target.tags.includes(tag)) target.tags.push(tag);
    }
    for (const entry of extra.foldedEntries) target.foldedEntries.push(entry);
    const nextTargetLast = goalById.get(target.last) ?? goalById.get(target.entry);
    const nextExtraLast = goalById.get(extra.last) ?? goalById.get(extra.entry);
    for (let i = 0; i < target.into.length && i < extra.into.length; i++) {
      mergeChildSubtree(target.into[i], extra.into[i], nextTargetLast, nextExtraLast);
    }
  };

  const convert = (block: Block): Drawn => {
    const parentLastGoal = goalById.get(block.last) ?? goalById.get(block.entry);
    const rawChildren = block.into.map(convert);

    type ChildItem = {
      drawn: Drawn;
      foldable: boolean;
      tacticSig: string;
      goalSig: string;
    };

    const items: ChildItem[] = rawChildren.map((drawn) => {
      const foldable = !hasSubtreeMark(drawn) && !hasErrorInSubtree(drawn);
      return {
        drawn,
        foldable,
        tacticSig: foldable ? subtreeSignature(drawn) : "",
        goalSig: foldable ? subtreeGoalSig(drawn, parentLastGoal) : "",
      };
    });

    const exactMerged: ChildItem[] = [];
    const byExact = new Map<string, ChildItem>();
    for (const item of items) {
      if (!item.foldable) {
        exactMerged.push(item);
        continue;
      }
      const key = `${item.tacticSig}\u0001${item.goalSig}`;
      const existing = byExact.get(key);
      if (existing) {
        mergeInto(existing.drawn, item.drawn, false);
      } else {
        byExact.set(key, item);
        exactMerged.push(item);
      }
    }

    const tacticGroupCounts = new Map<string, number>();
    for (const item of exactMerged) {
      if (!item.foldable) continue;
      tacticGroupCounts.set(
        item.tacticSig,
        (tacticGroupCounts.get(item.tacticSig) ?? 0) + item.drawn.times,
      );
    }

    const merged: Drawn[] = [];
    const byTactic = new Map<string, Drawn>();
    for (const item of exactMerged) {
      if (!item.foldable || (tacticGroupCounts.get(item.tacticSig) ?? 0) < 3) {
        merged.push(item.drawn);
        continue;
      }
      const existing = byTactic.get(item.tacticSig);
      if (existing) {
        mergeInto(existing, item.drawn, true);
      } else {
        byTactic.set(item.tacticSig, item.drawn);
        merged.push(item.drawn);
      }
    }

    const tag = goalById.get(block.entry)?.tag;
    const ownEntry: FoldedEntry = {
      entry: block.entry,
      last: block.last,
      tag,
      steps: [...block.steps],
      inlined: new Map(block.inlined),
      errorLabel: block.errorLabel,
    };

    return {
      ...block,
      into: merged,
      times: 1,
      tags: tag ? [tag] : [],
      differentGoals: false,
      foldedEntries: [ownEntry],
      hidden: undefined,
    };
  };

  return roots.map(({ root, block }) => ({ root, block: convert(block) }));
}



---

## Original file: skills/statechart/scripts/lean/passes/inline.ts

import {
  type Block,
  type Goal,
  type GoalId,
  type RootBlock,
  type Script,
  spanStrictlyInside,
  type Step,
  type StepId,
} from "../ir.ts";

export function inlineBlocks(input: { roots: RootBlock[]; script: Script }): RootBlock[] {
  const { roots, script } = input;
  const goalById = new Map<GoalId, Goal>();
  for (const g of script.goals) goalById.set(g.id, g);
  const stepById = new Map<StepId, Step>();
  for (const s of script.steps) stepById.set(s.id, s);

  const isSpawnedOneStep = (parentStep: Step, child: Block): string | undefined => {
    if (child.into.length !== 0) return undefined;
    if (child.steps.length !== 1) return undefined;
    if (child.marks.size !== 0 || child.errorLabel !== undefined) return undefined;
    const goal = goalById.get(child.last);
    if (goal && goal.closedBy !== "proof") return undefined;
    const childStep = stepById.get(child.steps[0]);
    if (!childStep) return undefined;
    if (!spanStrictlyInside(parentStep.span, childStep.span)) return undefined;
    return childStep.text;
  };

  const isInsideParent = (parentStep: Step, child: Block): boolean => {
    if (child.steps.length === 0) return false;
    const first = stepById.get(child.steps[0]);
    return first !== undefined && spanStrictlyInside(parentStep.span, first.span);
  };

  const transform = (raw: Block): Block => {
    const block: Block = {
      ...raw,
      steps: [...raw.steps],
      inlined: new Map(raw.inlined),
      marks: new Set(raw.marks),
      restsOnKinds: new Set(raw.restsOnKinds),
      into: raw.into.map(transform),
    };

    while (block.steps.length > 0 && block.into.length > 1) {
      const lastStepId = block.steps[block.steps.length - 1];
      const parentStep = stepById.get(lastStepId);
      if (!parentStep) break;

      const hasExternalContinuation = block.into.some(
        (child) => !isInsideParent(parentStep, child),
      );
      if (!hasExternalContinuation) break;

      const remaining: Block[] = [];
      const foldedTexts: string[] = [...(block.inlined.get(lastStepId) ?? [])];
      let didInline = false;

      for (const child of block.into) {
        const text = isSpawnedOneStep(parentStep, child);
        if (text !== undefined) {
          foldedTexts.push(text);
          didInline = true;
        } else {
          remaining.push(child);
        }
      }

      if (!didInline) break;
      block.inlined.set(lastStepId, foldedTexts);

      if (remaining.length === 1) {
        const cont = remaining[0];
        for (const s of cont.steps) block.steps.push(s);
        for (const [k, v] of cont.inlined) {
          const prev = block.inlined.get(k);
          block.inlined.set(k, prev ? [...prev, ...v] : [...v]);
        }
        for (const m of cont.marks) block.marks.add(m);
        if (cont.restsOnKinds) {
          block.restsOnKinds ??= new Set();
          for (const k of cont.restsOnKinds) block.restsOnKinds.add(k);
        }
        block.errorLabel = cont.errorLabel ?? block.errorLabel;
        block.last = cont.last;
        block.into = cont.into;
      } else {
        block.into = remaining;
        break;
      }
    }

    return block;
  };

  return roots.map(({ root, block }) => ({ root, block: transform(block) }));
}



---

## Original file: skills/statechart/scripts/lean/passes/mark.ts

import {
  type Block,
  type Decl,
  type Doubt,
  doubtKey,
  type DoubtKind,
  type Event,
  type Facts,
  type Goal,
  type GoalId,
  hasSubtreeMark,
  isNativeAxiom,
  isStandardAxiom,
  type Outside,
  type ProofTree,
  type RootBlock,
  type Script,
  spanContainsPlace,
  spanSize,
  type Step,
  type StepId,
  type Trust,
} from "../ir.ts";

function innermostStepAt(
  steps: readonly Step[],
  at: { line: number; column: number },
): StepId | undefined {
  let best: Step | undefined;
  let bestSize = Number.MAX_SAFE_INTEGER;
  for (const s of steps) {
    if (!spanContainsPlace(s.span, at)) continue;
    const sz = spanSize(s.span);
    if (sz < bestSize) {
      best = s;
      bestSize = sz;
    }
  }
  return best?.id;
}

function collectEvents(events: readonly Event[], out: Event[]): void {
  for (const ev of events) {
    out.push(ev);
    collectEvents(ev.children, out);
  }
}

type TaintEntry = {
  kinds: Set<DoubtKind>;
  keys: Set<string>;
};

function addTaintEntry(
  map: Map<string, TaintEntry>,
  name: string,
  kinds: Iterable<DoubtKind>,
  keys: Iterable<string>,
): void {
  let entry = map.get(name);
  if (!entry) {
    entry = { kinds: new Set<DoubtKind>(), keys: new Set<string>() };
    map.set(name, entry);
  }
  for (const k of kinds) entry.kinds.add(k);
  for (const key of keys) entry.keys.add(key);
}

function buildAllTaint(
  facts: Facts,
  trust: Trust,
  targetDoubtKinds: ReadonlySet<DoubtKind>,
  targetDoubtKeys: ReadonlySet<string>,
): Map<string, TaintEntry> {
  const declByName = new Map<string, Decl>();
  for (const d of facts.decls) declByName.set(d.name, d);
  const outsideByName = new Map<string, Outside>();
  for (const o of facts.outside) outsideByName.set(o.name, o);
  const targetUserName = declByName.get(facts.target)?.userName ?? facts.target;

  const taint = new Map<string, TaintEntry>();

  for (const [name, doubts] of trust.below) {
    if (doubts.length === 0) continue;
    addTaintEntry(
      taint,
      name,
      doubts.map((d) => d.kind),
      doubts.map((d) => doubtKey(d)),
    );
  }

  for (const o of facts.outside) {
    const kinds = new Set<DoubtKind>();
    const keys = new Set<string>();
    for (const ax of o.axioms) {
      if (ax === "sorryAx") {
        kinds.add("sorry");
        if (o.name !== "sorryAx") {
          keys.add(doubtKey({ kind: "sorry", in: `${o.name} (${o.home})`, at: undefined }));
        }
      } else if (isStandardAxiom(ax)) continue;
      else if (isNativeAxiom(ax)) {
        kinds.add("native");
        keys.add(doubtKey({ kind: "native", name: ax }));
      } else {
        kinds.add("axiom");
        keys.add(doubtKey({ kind: "axiom", name: ax }));
      }
    }
    if (kinds.size > 0) addTaintEntry(taint, o.name, kinds, keys);
  }

  const directDeclTaint = (d: Decl): { kinds: Set<DoubtKind>; keys: Set<string> } => {
    const kinds = new Set<DoubtKind>();
    const keys = new Set<string>();
    const ownerFallback = d.visible || d.isUserDef ? d.userName : targetUserName;
    for (const s of d.sorries) {
      const kind: "error" | "sorry" = s.synthetic ? "error" : "sorry";
      kinds.add(kind);
      keys.add(doubtKey({ kind, in: s.in ?? ownerFallback, at: s.at }));
    }
    if (d.kind === "axiom") {
      if (d.name === "sorryAx") {
        kinds.add("sorry");
      } else if (!isStandardAxiom(d.name)) {
        const kind: "native" | "axiom" = isNativeAxiom(d.name) ? "native" : "axiom";
        kinds.add(kind);
        keys.add(doubtKey({ kind, name: d.name }));
      }
    }
    return { kinds, keys };
  };

  for (const d of facts.decls) {
    if (d.name === facts.target) continue;
    const { kinds, keys } = directDeclTaint(d);
    const seen = new Set<string>([d.name]);
    const queue: { ref: string; fromHasSorries: boolean }[] = d.uses.map((ref) => ({
      ref,
      fromHasSorries: d.sorries.length > 0,
    }));
    while (queue.length > 0) {
      const item = queue.shift()!;
      const ref = item.ref;
      if (ref === "sorryAx" && item.fromHasSorries) continue;
      if (seen.has(ref) || ref === facts.target) continue;
      seen.add(ref);
      const ext = outsideByName.get(ref);
      if (ext) {
        const extTaint = taint.get(ext.name);
        if (extTaint) {
          for (const k of extTaint.kinds) kinds.add(k);
          for (const key of extTaint.keys) keys.add(key);
        }
        continue;
      }
      const sub = declByName.get(ref);
      if (sub) {
        const subTaint = directDeclTaint(sub);
        for (const k of subTaint.kinds) kinds.add(k);
        for (const key of subTaint.keys) keys.add(key);
        const subHasSorries = sub.sorries.length > 0;
        for (const next of sub.uses) {
          if (!seen.has(next)) queue.push({ ref: next, fromHasSorries: subHasSorries });
        }
      }
    }
    if (kinds.size > 0) addTaintEntry(taint, d.name, kinds, keys);
  }

  if (targetDoubtKinds.size > 0) {
    const targetDecl = declByName.get(facts.target);
    if (targetDecl) {
      for (const member of targetDecl.group) {
        if (member !== facts.target && declByName.has(member)) continue;
        addTaintEntry(taint, member, targetDoubtKinds, targetDoubtKeys);
      }
    }
  }

  return taint;
}

function findMatchingErrorStep(input: {
  goalId: GoalId;
  allEvents: readonly Event[];
  stepById: ReadonlyMap<StepId, Step>;
  facts: Facts;
}): string | undefined {
  const errorMsgs = input.facts.messages.filter(
    (m) => m.severity === "error" && spanContainsPlace(input.facts.targetSpan, m.at),
  );
  let best: { text: string; size: number } | undefined;

  for (const ev of input.allEvents) {
    if (ev.assigned.length > 0) continue;
    if (!ev.before.includes(input.goalId)) continue;
    const step = input.stepById.get(ev.step);
    if (!step) continue;
    const matchesError = errorMsgs.some((msg) => spanContainsPlace(step.span, msg.at));
    if (!matchesError) continue;
    const sz = spanSize(step.span);
    if (!best || sz <= best.size) {
      best = { text: step.text, size: sz };
    }
  }
  return best?.text;
}

function findFailingStep(input: {
  goalId: GoalId;
  allEvents: readonly Event[];
  stepById: ReadonlyMap<StepId, Step>;
  facts: Facts;
}): string | undefined {
  const matched = findMatchingErrorStep(input);
  if (matched !== undefined) return matched;

  const errorMsgs = input.facts.messages.filter(
    (m) => m.severity === "error" && spanContainsPlace(input.facts.targetSpan, m.at),
  );
  let best: { text: string; size: number } | undefined;
  for (const ev of input.allEvents) {
    if (ev.assigned.length > 0) continue;
    if (ev.before[0] !== input.goalId) continue;
    const step = input.stepById.get(ev.step);
    if (!step) continue;
    const sz = spanSize(step.span);
    if (!best || sz <= best.size) {
      best = { text: step.text, size: sz };
    }
  }
  if (best) return best.text;

  if (errorMsgs.length > 0) {
    const firstLine = errorMsgs[0].text.split(/\r?\n/)[0]?.trim();
    if (firstLine) return firstLine;
  }
  return undefined;
}

export function analyzeProofMarks(input: {
  roots: RootBlock[];
  script: Script;
  tree: ProofTree;
  facts: Facts;
  trust: Trust;
}): { roots: RootBlock[]; unattributedDoubt: boolean } {
  const { roots, script, tree, facts, trust } = input;
  const goalById = new Map<GoalId, Goal>();
  for (const g of script.goals) goalById.set(g.id, g);
  const stepById = new Map<StepId, Step>();
  for (const s of script.steps) stepById.set(s.id, s);

  const targetErrorMsgs = facts.messages.filter(
    (m) => m.severity === "error" && spanContainsPlace(facts.targetSpan, m.at),
  );
  const targetDoubts = trust.below.get(facts.target) ?? [];
  const targetOwn = trust.own.get(facts.target) ?? [];
  const targetDoubtKinds = new Set<DoubtKind>();
  const targetDoubtKeys = new Set<string>();
  const requiredDoubts: Doubt[] = [];
  for (const d of targetDoubts) {
    targetDoubtKinds.add(d.kind);
    targetDoubtKeys.add(doubtKey(d));
    requiredDoubts.push(d);
  }
  for (const p of trust.paths) {
    targetDoubtKinds.add(p.doubt.kind);
    targetDoubtKeys.add(doubtKey(p.doubt));
    requiredDoubts.push(p.doubt);
  }
  if (targetErrorMsgs.length > 0) targetDoubtKinds.add("error");

  const allTaint = buildAllTaint(facts, trust, targetDoubtKinds, targetDoubtKeys);
  const allEvents: Event[] = [];
  collectEvents(script.events, allEvents);

  const sorrySteps = new Set<StepId>();
  const errorSteps = new Set<StepId>();
  const stepOwnDoubtKeys = new Map<StepId, Set<string>>();
  const recordStepOwnKey = (sid: StepId, key: string): void => {
    const prev = stepOwnDoubtKeys.get(sid);
    if (prev) prev.add(key);
    else stepOwnDoubtKeys.set(sid, new Set([key]));
  };
  const targetDecl = facts.decls.find((d) => d.name === facts.target);
  if (targetDecl) {
    for (const s of targetDecl.sorries) {
      if (!s.at) continue;
      const sid = innermostStepAt(script.steps, s.at);
      if (sid === undefined) continue;
      if (s.synthetic) errorSteps.add(sid);
      else sorrySteps.add(sid);
      recordStepOwnKey(
        sid,
        doubtKey({
          kind: s.synthetic ? "error" : "sorry",
          in: s.in ?? targetDecl.userName,
          at: s.at,
        }),
      );
    }
  }
  for (const d of targetOwn) {
    if ((d.kind === "sorry" || d.kind === "error") && d.at) {
      const sid = innermostStepAt(script.steps, d.at);
      if (sid !== undefined) recordStepOwnKey(sid, doubtKey(d));
    }
  }
  for (const msg of targetErrorMsgs) {
    const sid = innermostStepAt(script.steps, msg.at);
    if (sid !== undefined) errorSteps.add(sid);
  }

  const directCoveredKeys = new Set<string>();

  const visit = (block: Block): Block => {
    const marks = new Set(block.marks);
    const restsOnKinds = new Set<DoubtKind>(block.restsOnKinds);
    let errorLabel = block.errorLabel;
    const visitedInto = block.into.map(visit);
    const childHasError = visitedInto.some((c) => c.marks.has("error"));

    for (const sid of block.steps) {
      if (sorrySteps.has(sid)) marks.add("sorry");
      if (errorSteps.has(sid) && !childHasError) {
        marks.add("error");
        if (errorLabel === undefined) {
          const step = stepById.get(sid);
          if (step) errorLabel = step.text;
        }
      }
      const ownKeys = stepOwnDoubtKeys.get(sid);
      if (ownKeys) for (const k of ownKeys) directCoveredKeys.add(k);
    }

    const lastGoal = goalById.get(block.last);
    if (block.into.length === 0 && lastGoal) {
      const closedByStep = tree.closes.has(block.last);
      if (!closedByStep) {
        const matchedError = findMatchingErrorStep({
          goalId: lastGoal.id,
          allEvents,
          stepById,
          facts,
        });
        if (matchedError !== undefined) {
          marks.add("error");
          errorLabel ??= matchedError;
        } else if (lastGoal.closedBy === "error") {
          marks.add("error");
          errorLabel ??= findFailingStep({
            goalId: lastGoal.id,
            allEvents,
            stepById,
            facts,
          });
        } else if (lastGoal.final === "open") {
          marks.add("open");
        } else if (lastGoal.closedBy === "sorry") {
          marks.add("sorry");
        }
      } else {
        if (lastGoal.closedBy === "sorry") marks.add("sorry");
        else if (lastGoal.closedBy === "error") marks.add("error");
      }
    }

    const hasOwnSorryOrError = marks.has("sorry") || marks.has("error");
    for (const sid of block.steps) {
      const step = stepById.get(sid);
      if (!step) continue;
      for (const name of step.names) {
        if (name === "sorryAx" && hasOwnSorryOrError) continue;
        const entry = allTaint.get(name);
        if (entry && entry.kinds.size > 0) {
          marks.add("restsOn");
          for (const k of entry.kinds) restsOnKinds.add(k);
          for (const key of entry.keys) directCoveredKeys.add(key);
        }
      }
    }

    return {
      ...block,
      errorLabel,
      marks,
      restsOnKinds,
      into: visitedInto,
    };
  };

  const directMarked = roots.map(({ root, block }) => ({ root, block: visit(block) }));

  const targetHasDoubt = trust.paths.length > 0 || targetDoubts.length > 0;
  const targetHasError = targetErrorMsgs.length > 0;
  const unattributedErrors = targetErrorMsgs.filter(
    (m) => innermostStepAt(script.steps, m.at) === undefined,
  );
  const anyDirectMark = directMarked.some((r) => hasSubtreeMark(r.block));

  const missingDoubt = requiredDoubts.some((d) => !directCoveredKeys.has(doubtKey(d)));
  const unattributedDoubt =
    unattributedErrors.length > 0 ||
    ((targetHasDoubt || targetHasError) && !anyDirectMark) ||
    ((targetHasDoubt || targetHasError) && script.partial === true) ||
    missingDoubt;

  if ((targetHasDoubt || targetHasError) && !anyDirectMark) {
    const firstError =
      unattributedErrors[0]?.text.split(/\r?\n/)[0]?.trim() ??
      targetErrorMsgs[0]?.text.split(/\r?\n/)[0]?.trim();
    const outRoots = directMarked.map(({ root, block }) => {
      const marks = new Set(block.marks);
      const restsOnKinds = new Set<DoubtKind>(block.restsOnKinds);
      let errorLabel = block.errorLabel;
      if (targetHasError || targetOwn.some((d) => d.kind === "error")) {
        marks.add("error");
        errorLabel ??= firstError;
      } else if (targetOwn.some((d) => d.kind === "sorry")) {
        marks.add("sorry");
      } else {
        marks.add("restsOn");
        for (const d of targetDoubts) restsOnKinds.add(d.kind);
        if (restsOnKinds.size === 0) {
          for (const p of trust.paths) restsOnKinds.add(p.doubt.kind);
        }
      }
      return {
        root,
        block: {
          ...block,
          marks,
          restsOnKinds,
          errorLabel,
        },
      };
    });
    return { roots: outRoots, unattributedDoubt };
  }

  return { roots: directMarked, unattributedDoubt };
}

export function markBlocks(input: {
  roots: RootBlock[];
  script: Script;
  tree: ProofTree;
  facts: Facts;
  trust: Trust;
}): RootBlock[] {
  return analyzeProofMarks(input).roots;
}



---

## Original file: skills/statechart/scripts/lean/passes/reduce.ts

import { edgeKey, type Lemma, type LemmaGraph, type Through, type Trust } from "../ir.ts";

function reachByKind(graph: LemmaGraph, kind: Through): Map<string, Set<string>> {
  const memo = new Map<string, Set<string>>();
  const visit = (name: string): Set<string> => {
    const cached = memo.get(name);
    if (cached) return cached;
    const out = new Set<string>();
    const lemma = graph.lemmas.get(name);
    if (lemma) {
      for (const edge of lemma.to) {
        if (edge.through !== kind) continue;
        out.add(edge.name);
        for (const sub of visit(edge.name)) out.add(sub);
      }
    }
    memo.set(name, out);
    return out;
  };
  for (const name of graph.lemmas.keys()) visit(name);
  return memo;
}

export function reduceLemmas(input: { graph: LemmaGraph; trust: Trust }): LemmaGraph {
  const { graph, trust } = input;
  const protectedEdges = new Set<string>();
  for (const entry of trust.paths) {
    for (let i = 0; i + 1 < entry.path.length; i++) {
      protectedEdges.add(edgeKey({ from: entry.path[i], to: entry.path[i + 1] }));
    }
  }

  const reachProof = reachByKind(graph, "proof");
  const reachDef = reachByKind(graph, "definition");

  const lemmas = new Map<string, Lemma>();
  let reducedEdges = graph.reducedEdges;

  for (const [name, lemma] of graph.lemmas) {
    const kept: { name: string; through: Through }[] = [];
    for (const edge of lemma.to) {
      if (protectedEdges.has(edgeKey({ from: name, to: edge.name }))) {
        kept.push(edge);
        continue;
      }
      const reach = edge.through === "proof" ? reachProof : reachDef;
      const redundant = lemma.to.some(
        (other) =>
          other.through === edge.through &&
          other.name !== edge.name &&
          (reach.get(other.name)?.has(edge.name) ?? false),
      );
      if (redundant) reducedEdges++;
      else kept.push(edge);
    }
    lemmas.set(name, { ...lemma, to: kept });
  }

  return { target: graph.target, lemmas, reducedEdges };
}



---

## Original file: skills/statechart/scripts/lean/passes/trust.ts

import {
  byText,
  type Doubt,
  doubtKey,
  isNativeAxiom,
  isStandardAxiom,
  type Lemma,
  type LemmaGraph,
  type Trust,
} from "../ir.ts";

function dedupeDoubts(items: Iterable<Doubt>): Doubt[] {
  const seen = new Map<string, Doubt>();
  for (const item of items) {
    const key = doubtKey(item);
    if (!seen.has(key)) seen.set(key, item);
  }
  return [...seen.entries()].sort(([a], [b]) => byText(a, b)).map(([, d]) => d);
}

function ownDoubtsOf(lemma: Lemma): Doubt[] {
  const out: Doubt[] = [];
  for (const s of lemma.sorries) {
    out.push({
      kind: s.synthetic ? "error" : "sorry",
      in: s.in,
      at: s.at,
    });
  }
  for (const ax of lemma.axioms) {
    if (ax === "sorryAx") {
      if (lemma.sorries.length === 0)
        out.push({ kind: "sorry", in: lemma.decl.userName, at: undefined });
      continue;
    }
    if (isStandardAxiom(ax)) continue;
    if (isNativeAxiom(ax)) out.push({ kind: "native", name: ax });
    else out.push({ kind: "axiom", name: ax });
  }
  return dedupeDoubts(out);
}

export function analyzeTrust(graph: LemmaGraph): Trust {
  const own = new Map<string, Doubt[]>();
  for (const [name, lemma] of graph.lemmas) own.set(name, ownDoubtsOf(lemma));

  const below = new Map<string, Doubt[]>();
  const resolveBelow = (name: string): Doubt[] => {
    const cached = below.get(name);
    if (cached) return cached;
    const acc: Doubt[] = [...(own.get(name) ?? [])];
    const lemma = graph.lemmas.get(name);
    if (lemma) {
      for (const edge of lemma.to) {
        for (const d of resolveBelow(edge.name)) acc.push(d);
      }
    }
    const result = dedupeDoubts(acc);
    below.set(name, result);
    return result;
  };
  for (const name of graph.lemmas.keys()) resolveBelow(name);

  const parent = new Map<string, string | undefined>([[graph.target, undefined]]);
  const order: string[] = [graph.target];
  let idx = 0;
  while (idx < order.length) {
    const cur = order[idx++];
    const lemma = graph.lemmas.get(cur);
    if (!lemma) continue;
    const nextNames = lemma.to.map((e) => e.name).sort(byText);
    for (const next of nextNames) {
      if (parent.has(next)) continue;
      parent.set(next, cur);
      order.push(next);
    }
  }

  const pathTo = (node: string): string[] => {
    const rev: string[] = [];
    let cur: string | undefined = node;
    while (cur !== undefined) {
      rev.push(cur);
      cur = parent.get(cur);
    }
    return rev.reverse();
  };

  const seenPath = new Set<string>();
  const paths: { doubt: Doubt; path: string[] }[] = [];
  for (const node of order) {
    const doubts = own.get(node) ?? [];
    if (doubts.length === 0) continue;
    const path = pathTo(node);
    for (const doubt of doubts) {
      const key = doubtKey(doubt);
      if (seenPath.has(key)) continue;
      seenPath.add(key);
      paths.push({ doubt, path });
    }
  }

  paths.sort(
    (a, b) => a.path.length - b.path.length || byText(doubtKey(a.doubt), doubtKey(b.doubt)),
  );
  return { own, below, paths };
}



---

## Original file: skills/statechart/scripts/lean/passes/view-lemmas.ts

import {
  byText,
  type CheckedLeanView,
  type Lemma,
  type LemmaGraph,
  type LemmaViewApplied,
  type LemmaViewInfo,
  shortName,
  sortUnique,
  type Through,
  type Trust,
  trustStatusOf,
} from "../ir.ts";

function unhideableReason(input: {
  name: string;
  lemma: Lemma;
  target: string;
  trust: Trust;
}): string | undefined {
  if (input.name === input.target) return "is the target theorem";
  const own = input.trust.own.get(input.name) ?? [];
  if (own.some((d) => d.kind === "error")) return "has a failing step";
  if (own.some((d) => d.kind === "sorry")) return "has an unproven gap (sorry)";
  if (own.some((d) => d.kind === "native")) return "uses unchecked native code";
  if (own.some((d) => d.kind === "axiom") || input.lemma.decl.kind === "axiom") {
    return "is or uses a custom axiom";
  }
  const below = input.trust.below.get(input.name) ?? [];
  if (below.length > 0) return "depends on an unproven gap or axiom";
  return undefined;
}

export function applyLemmaView(input: {
  graph: LemmaGraph;
  trust: Trust;
  view: CheckedLeanView | undefined;
}): LemmaViewApplied {
  const { graph, trust, view } = input;
  const labels = new Map<string, string>();
  const groups = new Map<string, string | null>();
  if (!view || (!view.lemma && !view.group)) {
    return { graph, labels, groups, hiddenCount: 0 };
  }

  const hidden = new Set<string>();
  const ordered = [
    graph.target,
    ...[...graph.lemmas.keys()].filter((n) => n !== graph.target).sort(byText),
  ];

  for (const name of ordered) {
    const lemma = graph.lemmas.get(name);
    if (!lemma) continue;
    const info: LemmaViewInfo = {
      name,
      userName: lemma.decl.userName,
      shortName: shortName(lemma.decl.userName),
      kind: lemma.decl.kind,
      module: lemma.decl.module,
      line: lemma.decl.line,
      doc: lemma.decl.doc,
      statement: lemma.decl.statement,
      isTarget: name === graph.target,
      status: trustStatusOf({
        own: trust.own.get(name) ?? [],
        below: trust.below.get(name) ?? [],
      }),
      axioms: [...lemma.axioms],
      library: [...lemma.library],
    };

    let groupFromLemma: string | undefined;
    if (view.lemma) {
      const answer = view.lemma(info);
      if (answer?.hide) {
        const reason = unhideableReason({ name, lemma, target: graph.target, trust });
        if (reason !== undefined) {
          throw new Error(
            `The view tried to hide ${lemma.decl.userName}, which ${reason}. A view can hide only clean supporting lemmas.`,
          );
        }
        hidden.add(name);
        continue;
      }
      if (answer && !answer.hide) {
        labels.set(name, answer.label);
        groupFromLemma = answer.group;
      }
    }

    if (groupFromLemma !== undefined) {
      groups.set(name, groupFromLemma);
    } else if (view.group) {
      const g = view.group(info);
      if (g !== undefined) groups.set(name, g);
    }
  }

  if (hidden.size === 0) {
    return { graph, labels, groups, hiddenCount: 0 };
  }

  const nextLemmas = new Map<string, Lemma>();
  for (const name of ordered) {
    if (hidden.has(name)) continue;
    const lemma = graph.lemmas.get(name);
    if (!lemma) continue;

    const to = new Map<string, Through>();
    const axioms = new Set<string>(lemma.axioms);
    const library = new Set<string>(lemma.library);
    const seenHidden = new Map<string, Through>();
    const work: { ref: string; through: Through }[] = lemma.to.map((e) => ({
      ref: e.name,
      through: e.through,
    }));

    while (work.length > 0) {
      const item = work.shift()!;
      if (hidden.has(item.ref)) {
        const prev = seenHidden.get(item.ref);
        if (prev === "proof" || prev === item.through) continue;
        seenHidden.set(item.ref, item.through);
        const sub = graph.lemmas.get(item.ref);
        if (!sub) continue;
        for (const ax of sub.axioms) axioms.add(ax);
        for (const lib of sub.library) library.add(lib);
        for (const edge of sub.to) {
          const nextThrough: Through =
            item.through === "definition" || edge.through === "definition" ? "definition" : "proof";
          work.push({ ref: edge.name, through: nextThrough });
        }
      } else {
        if (item.ref === name) continue;
        const prev = to.get(item.ref);
        if (prev === undefined || item.through === "proof") to.set(item.ref, item.through);
      }
    }

    nextLemmas.set(name, {
      ...lemma,
      to: [...to.entries()]
        .sort(([a], [b]) => byText(a, b))
        .map(([edgeName, through]) => ({ name: edgeName, through })),
      axioms: sortUnique(axioms),
      library: sortUnique(library),
    });
  }

  return {
    graph: {
      target: graph.target,
      lemmas: nextLemmas,
      reducedEdges: graph.reducedEdges,
    },
    labels,
    groups,
    hiddenCount: hidden.size,
  };
}



---

## Original file: skills/statechart/scripts/lean/pipeline.ts

import { buildLemmaChart } from "./backends/lemma-chart.ts";
import { renderFlow } from "./backends/mermaid.ts";
import { buildProofChart } from "./backends/proof-chart.ts";
import { buildReport } from "./backends/report.ts";
import {
  type BudgetedBlocks,
  type CompileOutput,
  type Drawn,
  type Facts,
  type LeanCompileOptions,
  type ProofTree,
  type RootDrawn,
  spanContainsPlace,
  type Verdict,
} from "./ir.ts";
import { attribute } from "./passes/attribute.ts";
import { buildBlocks } from "./passes/blocks.ts";
import { budgetBlocks, budgetLemmas } from "./passes/budget.ts";
import { checkAxioms, checkTree } from "./passes/check.ts";
import { contract } from "./passes/contract.ts";
import { foldSiblings } from "./passes/fold.ts";
import { inlineBlocks } from "./passes/inline.ts";
import { analyzeProofMarks } from "./passes/mark.ts";
import { reduceLemmas } from "./passes/reduce.ts";
import { analyzeTrust } from "./passes/trust.ts";
import { applyLemmaView } from "./passes/view-lemmas.ts";

function hasMarkInBlock(block: Drawn, mark: "open" | "sorry" | "error" | "restsOn"): boolean {
  if (block.marks.has(mark)) return true;
  return block.into.some((child) => hasMarkInBlock(child, mark));
}

export function compileLean(facts: Facts, options: LeanCompileOptions = {}): CompileOutput {
  const { view, tactics = false } = options;

  const contracted = contract(facts);
  checkAxioms({ facts, graph: contracted });
  const initialTrust = analyzeTrust(contracted);

  const applied = applyLemmaView({ graph: contracted, trust: initialTrust, view });
  if (applied.hiddenCount > 0) checkAxioms({ facts, graph: applied.graph });
  const trust = applied.hiddenCount > 0 ? analyzeTrust(applied.graph) : initialTrust;

  const reduced = reduceLemmas({ graph: applied.graph, trust });
  checkAxioms({ facts, graph: reduced });
  const budgetedLemmas = budgetLemmas({ graph: reduced, trust });

  const lemmaFlow = buildLemmaChart({
    budgeted: budgetedLemmas,
    trust,
    facts,
    hiddenByView: applied.hiddenCount,
    view,
    viewLabels: applied.labels,
    viewGroups: applied.groups,
  });
  const lemmasMmd = renderFlow(lemmaFlow);

  let tree: ProofTree | undefined;
  let allBlocks: RootDrawn[] | undefined;
  let budgetedProof: BudgetedBlocks | undefined;
  let proofMmd: string | undefined;
  let hasOpenGoals = false;
  let hasProofFindings = false;

  const hasErrors = facts.messages.some(
    (m) => m.severity === "error" && spanContainsPlace(facts.targetSpan, m.at),
  );
  const targetHasDoubt = trust.paths.length > 0 || (trust.below.get(facts.target)?.length ?? 0) > 0;

  if (facts.script && facts.script.roots.length > 0 && facts.script.steps.length > 0) {
    tree = attribute(facts.script);
    checkTree({ script: facts.script, tree });
    const rawBlocks = buildBlocks(tree);
    const { roots: marked, unattributedDoubt } = analyzeProofMarks({
      roots: rawBlocks,
      script: facts.script,
      tree,
      facts,
      trust: initialTrust,
    });
    const inlined = inlineBlocks({ roots: marked, script: facts.script });
    allBlocks = foldSiblings({ roots: inlined, script: facts.script });
    budgetedProof = budgetBlocks({ roots: allBlocks });

    hasOpenGoals = budgetedProof.roots.some((r) => hasMarkInBlock(r.block, "open"));
    hasProofFindings = budgetedProof.roots.some(
      (r) =>
        hasMarkInBlock(r.block, "open") ||
        hasMarkInBlock(r.block, "sorry") ||
        hasMarkInBlock(r.block, "error") ||
        hasMarkInBlock(r.block, "restsOn"),
    );

    const targetClean = !targetHasDoubt && !hasErrors && !hasOpenGoals && !hasProofFindings;
    const proofFlow = buildProofChart({
      budgeted: budgetedProof,
      script: facts.script,
      facts,
      graph: contracted,
      targetClean,
      allowProven: !unattributedDoubt,
      tactics,
      view,
    });
    proofMmd = renderFlow(proofFlow);
  }

  const reasons: string[] = [];
  if (trust.paths.length > 0) {
    reasons.push(`${trust.paths.length} unproven ${trust.paths.length === 1 ? "path" : "paths"}`);
  }
  if (hasOpenGoals) reasons.push("open goals");
  if (hasErrors) reasons.push("failing steps");
  if (hasProofFindings && reasons.length === 0) reasons.push("unproven proof steps");

  const verdict: Verdict = {
    clean: !targetHasDoubt && !hasErrors && !hasOpenGoals && !hasProofFindings,
    reasons,
  };

  const report = buildReport({
    facts,
    graph: reduced,
    budgetedLemmas,
    trust,
    verdict,
    hiddenByView: applied.hiddenCount,
    script: facts.script,
    tree,
    allBlocks,
    budgetedBlocks: budgetedProof,
  });

  const exit: 0 | 1 = verdict.clean ? 0 : 1;

  const files = new Map<string, string>();
  files.set("report.md", report);
  files.set("lemmas.mmd", lemmasMmd);
  if (proofMmd !== undefined) files.set("proof.mmd", proofMmd);
  files.set("facts.json", JSON.stringify(facts, null, 2));

  return { report, files, exit };
}



---

## Original file: skills/statechart/scripts/lean/run.ts

import { type ChildProcess, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseFacts } from "./frontends/facts.ts";
import { type Facts, shortName, SUPPORTED_LEAN } from "./ir.ts";
import {
  assertSupportedLean,
  miseLeanTool,
  parseLeanToolchain,
  platformKeyOf,
} from "./toolchain.ts";

type SpawnResult = {
  status: number | null;
  signal: NodeJS.Signals | null;
  stdout: string;
  stderr: string;
  error: Error | undefined;
};

type RunChildInput = {
  file: string;
  args: string[];
  cwd: string;
  env: NodeJS.ProcessEnv;
  signal: AbortSignal | undefined;
};

function runChild(input: RunChildInput): Promise<SpawnResult> {
  return new Promise<SpawnResult>((resolve) => {
    if (input.signal?.aborted) {
      resolve({
        status: null,
        signal: "SIGTERM",
        stdout: "",
        stderr: "",
        error: new Error("aborted"),
      });
      return;
    }
    let child: ChildProcess;
    try {
      child = spawn(input.file, input.args, {
        cwd: input.cwd,
        env: input.env,
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true,
      });
    } catch (error) {
      resolve({
        status: null,
        signal: null,
        stdout: "",
        stderr: "",
        error: error instanceof Error ? error : new Error(String(error)),
      });
      return;
    }

    const stdoutChunks: string[] = [];
    const stderrChunks: string[] = [];
    child.stdout?.setEncoding("utf8");
    child.stderr?.setEncoding("utf8");
    child.stdout?.on("data", (chunk: string) => stdoutChunks.push(chunk));
    child.stderr?.on("data", (chunk: string) => stderrChunks.push(chunk));

    let error: Error | undefined;
    let settled = false;

    const onAbort = () => {
      try {
        child.kill("SIGKILL");
      } catch {}
    };
    input.signal?.addEventListener("abort", onAbort, { once: true });

    const finish = (status: number | null, signal: NodeJS.Signals | null) => {
      if (settled) return;
      settled = true;
      input.signal?.removeEventListener("abort", onAbort);
      resolve({
        status,
        signal,
        stdout: stdoutChunks.join(""),
        stderr: stderrChunks.join(""),
        error,
      });
    };

    child.on("error", (err) => {
      error = err;
      if (child.pid === undefined) finish(null, null);
    });
    child.on("close", (code, sig) => finish(code, sig));
  });
}

type PackageRoot = {
  dir: string;
  hasLakefile: boolean;
  toolchainFile: string | undefined;
};

export function findPackageRoot(leanFile: string): PackageRoot {
  const start = path.dirname(path.resolve(leanFile));
  let cur = start;
  let toolchainFile: string | undefined;
  for (;;) {
    const tc = path.join(cur, "lean-toolchain");
    if (!toolchainFile && fs.existsSync(tc)) toolchainFile = tc;
    if (
      fs.existsSync(path.join(cur, "lakefile.lean")) ||
      fs.existsSync(path.join(cur, "lakefile.toml"))
    ) {
      return { dir: cur, hasLakefile: true, toolchainFile };
    }
    const parent = path.dirname(cur);
    if (parent === cur) return { dir: start, hasLakefile: false, toolchainFile };
    cur = parent;
  }
}

type Toolchain = {
  lean: string;
  lake: string;
  env: NodeJS.ProcessEnv;
};

function binName(name: string): string {
  return process.platform === "win32" ? `${name}.exe` : name;
}

function withBinDir(binDir: string, baseEnv: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const sep = process.platform === "win32" ? ";" : ":";
  const prev = baseEnv.PATH ?? "";
  return { ...baseEnv, PATH: prev ? `${binDir}${sep}${prev}` : binDir };
}

function parseLeanVersionOutput(text: string): string | undefined {
  const m = text.match(/version\s+(\d+\.\d+\.\d+(?:-[A-Za-z0-9._-]+)?)/);
  return m ? `v${m[1]}` : undefined;
}

async function verifyLeanVersion(input: {
  lean: string;
  env: NodeJS.ProcessEnv;
  cwd: string;
  wanted: string;
  source: string;
  signal: AbortSignal | undefined;
}): Promise<void> {
  const probe = await runChild({
    file: input.lean,
    args: ["--version"],
    cwd: input.cwd,
    env: input.env,
    signal: input.signal,
  });
  if (probe.status !== 0 || probe.error) {
    throw new Error(
      `${input.source} failed \`lean --version\`: ${probe.stderr.trim() || probe.error?.message || `exit ${probe.status}`}`,
    );
  }
  const found = parseLeanVersionOutput(probe.stdout);
  if (found !== input.wanted) {
    throw new Error(
      `${input.source} is Lean ${found ?? "unknown"}, but statechart requires ${input.wanted}.`,
    );
  }
}

async function resolveToolchain(input: {
  pkgDir: string;
  pinnedVersion: string | undefined;
  signal: AbortSignal | undefined;
}): Promise<Toolchain> {
  const wanted = input.pinnedVersion ? assertSupportedLean(input.pinnedVersion) : SUPPORTED_LEAN;
  const sysroot = process.env.LEAN_SYSROOT;
  if (sysroot) {
    const binDir = path.join(sysroot, "bin");
    const lean = path.join(binDir, binName("lean"));
    const lake = path.join(binDir, binName("lake"));
    if (!fs.existsSync(lean) || !fs.existsSync(lake)) {
      throw new Error(`LEAN_SYSROOT=${sysroot} is missing bin/lean or bin/lake.`);
    }
    const env = withBinDir(binDir, process.env);
    await verifyLeanVersion({
      lean,
      env,
      cwd: input.pkgDir,
      wanted,
      source: `LEAN_SYSROOT=${sysroot}`,
      signal: input.signal,
    });
    return { lean, lake, env };
  }

  const probe = await runChild({
    file: "lean",
    args: ["--version"],
    cwd: input.pkgDir,
    env: process.env,
    signal: input.signal,
  });
  if (probe.status === 0 && !probe.error) {
    const found = parseLeanVersionOutput(probe.stdout);
    if (found !== wanted) {
      throw new Error(
        `Lean on PATH is ${found ?? "unknown"}, but statechart requires ${wanted}. Set LEAN_SYSROOT to a ${wanted} toolchain.`,
      );
    }
    const lakeProbe = await runChild({
      file: "lake",
      args: ["--version"],
      cwd: input.pkgDir,
      env: process.env,
      signal: input.signal,
    });
    if (lakeProbe.status === 0 && !lakeProbe.error) {
      return { lean: "lean", lake: "lake", env: process.env };
    }
  }

  const platform = platformKeyOf({ platform: process.platform, arch: process.arch });
  const toolSpec = platform ? miseLeanTool({ version: wanted, platform }) : undefined;
  if (toolSpec) {
    const miseEnv = { ...process.env, MISE_CEILING_PATHS: input.pkgDir };
    let where = await runChild({
      file: "mise",
      args: ["where", toolSpec],
      cwd: input.pkgDir,
      env: miseEnv,
      signal: input.signal,
    });
    if (where.status !== 0 && !where.error) {
      const installed = await runChild({
        file: "mise",
        args: ["install", toolSpec],
        cwd: input.pkgDir,
        env: miseEnv,
        signal: input.signal,
      });
      if (installed.status === 0) {
        where = await runChild({
          file: "mise",
          args: ["where", toolSpec],
          cwd: input.pkgDir,
          env: miseEnv,
          signal: input.signal,
        });
      }
    }
    if (where.status === 0 && !where.error) {
      const root = where.stdout.trim();
      const candidates = [
        path.join(root, "bin"),
        ...fs
          .readdirSync(root, { withFileTypes: true })
          .filter((e) => e.isDirectory())
          .map((e) => path.join(root, e.name, "bin")),
      ];
      for (const binDir of candidates) {
        const lean = path.join(binDir, binName("lean"));
        const lake = path.join(binDir, binName("lake"));
        if (fs.existsSync(lean) && fs.existsSync(lake)) {
          const env = withBinDir(binDir, process.env);
          await verifyLeanVersion({
            lean,
            env,
            cwd: input.pkgDir,
            wanted,
            source: `mise toolchain ${toolSpec}`,
            signal: input.signal,
          });
          return { lean, lake, env };
        }
      }
    }
  }

  throw new Error(
    [
      `Cannot find Lean ${wanted}.`,
      "Install elan (https://github.com/leanprover/elan) or set LEAN_SYSROOT.",
    ].join("\n"),
  );
}

function bareSetup(filePath: string): string {
  const stem = path.basename(filePath, path.extname(filePath));
  return JSON.stringify({
    name: stem,
    isModule: false,
    importArts: {},
    dynlibs: [],
    plugins: [],
    options: {},
  });
}

export async function extractFactsBatch(input: {
  file: string;
  theorems: readonly string[];
  signal?: AbortSignal;
}): Promise<Facts[]> {
  if (input.theorems.length === 0) return [];
  const absFile = path.resolve(input.file);
  if (!fs.existsSync(absFile)) throw new Error(`Cannot find Lean file ${input.file}.`);

  const pkg = findPackageRoot(absFile);
  const pinnedVersion = pkg.toolchainFile
    ? parseLeanToolchain(fs.readFileSync(pkg.toolchainFile, "utf8"))
    : undefined;
  if (pinnedVersion) assertSupportedLean(pinnedVersion);

  const toolchain = await resolveToolchain({
    pkgDir: pkg.dir,
    pinnedVersion,
    signal: input.signal,
  });

  let setupJson: string;
  if (pkg.hasLakefile) {
    const rel = path.relative(pkg.dir, absFile);
    const setupRes = await runChild({
      file: toolchain.lake,
      args: ["setup-file", rel],
      cwd: pkg.dir,
      env: toolchain.env,
      signal: input.signal,
    });
    if (setupRes.status !== 0) {
      const detail = setupRes.stderr.trim() || setupRes.stdout.trim() || setupRes.error?.message;
      throw new Error(`lake setup-file failed for ${rel} (exit ${setupRes.status}):\n${detail}`);
    }
    setupJson = setupRes.stdout.trim();
  } else {
    setupJson = bareSetup(absFile);
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "statechart-lean-"));
  try {
    const setupPath = path.join(tmpDir, "setup.json");
    const outPath = path.join(tmpDir, "facts.ndjson");
    fs.writeFileSync(setupPath, setupJson, "utf8");
    const extractor = path.join(import.meta.dirname, "Extract.lean");
    const relFile = path.relative(pkg.dir, absFile) || path.basename(absFile);
    const res = await runChild({
      file: toolchain.lean,
      args: ["--run", extractor, setupPath, outPath, relFile, ...input.theorems],
      cwd: pkg.dir,
      env: toolchain.env,
      signal: input.signal,
    });
    if (res.status !== 0) {
      const detail = res.stderr.trim() || res.stdout.trim() || res.error?.message;
      throw new Error(detail || `Extract.lean failed with exit ${res.status}.`);
    }
    const rawOut = fs.existsSync(outPath) ? fs.readFileSync(outPath, "utf8") : "";
    const lines = rawOut
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
    if (lines.length !== input.theorems.length) {
      throw new Error(
        `Extract.lean returned ${lines.length} results for ${input.theorems.length} theorems in ${relFile}.`,
      );
    }
    return lines.map(parseFacts);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

export async function extractFacts(input: {
  file: string;
  theorem: string;
  signal?: AbortSignal;
}): Promise<Facts> {
  const replay = process.env.STATECHART_LEAN_REPLAY;
  if (replay) {
    const replayFile =
      fs.existsSync(replay) && fs.statSync(replay).isDirectory()
        ? path.join(replay, "facts.json")
        : replay;
    const facts = parseFacts(fs.readFileSync(replayFile, "utf8"));
    const targetMatches =
      facts.target === input.theorem ||
      facts.target.endsWith(`.${input.theorem}`) ||
      shortName(facts.target) === shortName(input.theorem);
    const fileMatches = path.basename(facts.file) === path.basename(input.file);
    if (!targetMatches || !fileMatches) {
      throw new Error(
        `STATECHART_LEAN_REPLAY facts (${facts.file} ${facts.target}) do not match requested ${path.basename(input.file)} ${input.theorem}.`,
      );
    }
    return facts;
  }

  const absFile = path.resolve(input.file);
  if (!fs.existsSync(absFile)) throw new Error(`Cannot find Lean file ${input.file}.`);

  const pkg = findPackageRoot(absFile);
  const pinnedVersion = pkg.toolchainFile
    ? parseLeanToolchain(fs.readFileSync(pkg.toolchainFile, "utf8"))
    : undefined;
  if (pinnedVersion) assertSupportedLean(pinnedVersion);

  const customCmd = process.env.STATECHART_LEAN_EXTRACT_CMD;
  if (customCmd) {
    const res = await runChild({
      file: process.execPath,
      args: [customCmd, absFile, input.theorem],
      cwd: pkg.dir,
      env: process.env,
      signal: input.signal,
    });
    if (res.status !== 0) {
      throw new Error(res.stderr.trim() || `Extractor exited ${res.status}.`);
    }
    return parseFacts(res.stdout);
  }

  const [facts] = await extractFactsBatch({
    file: absFile,
    theorems: [input.theorem],
    signal: input.signal,
  });
  return facts;
}



---

## Original file: skills/statechart/scripts/lean/toolchain.ts

import { SUPPORTED_LEAN } from "./ir.ts";

export type PlatformKey = "darwin_aarch64" | "darwin_x86_64" | "linux_x86_64" | "linux_aarch64";

export type LeanRelease = {
  version: string;
  assets: Record<PlatformKey, { filename: string; sha256: string }>;
};

export const SUPPORTED_RELEASES: Readonly<Record<string, LeanRelease>> = {
  [SUPPORTED_LEAN]: {
    version: SUPPORTED_LEAN,
    assets: {
      darwin_aarch64: {
        filename: "lean-4.34.1-darwin_aarch64.zip",
        sha256: "9019fcd34e93fddf0ecf9d40d28f05a86ba563ac3b701a9c5116ce1c96379360",
      },
      darwin_x86_64: {
        filename: "lean-4.34.1-darwin.zip",
        sha256: "60b45c76003a4561fb66d7ec2003569006d255d2860179445e56d3e2a029090e",
      },
      linux_x86_64: {
        filename: "lean-4.34.1-linux.zip",
        sha256: "3013aba02bb8bf31b1cf8c9d956d60fb95bb1c10920dfe91abcaa59cb461ddac",
      },
      linux_aarch64: {
        filename: "lean-4.34.1-linux_aarch64.zip",
        sha256: "b4bcf1d79f1b5859c04625058d3707701d87a65815f7f0686a1f14df821954c5",
      },
    },
  },
};

export function parseLeanToolchain(raw: string): string {
  const line = raw
    .split(/\r?\n/)
    .map((entry) => entry.trim())
    .find((entry) => entry.length > 0 && !entry.startsWith("#"));
  if (!line) throw new Error("lean-toolchain is empty.");
  const colon = line.lastIndexOf(":");
  const tag = colon === -1 ? line : line.slice(colon + 1);
  if (!tag) throw new Error(`Cannot read Lean version from lean-toolchain entry ${line}.`);
  return tag.startsWith("v") ? tag : `v${tag}`;
}

export function assertSupportedLean(version: string): string {
  if (!(version in SUPPORTED_RELEASES))
    throw new Error(
      `Unsupported Lean toolchain ${version}. statechart supports only ${SUPPORTED_LEAN}.`,
    );
  return version;
}

export function platformKeyOf(input: { platform: string; arch: string }): PlatformKey | undefined {
  if (input.platform === "darwin" && input.arch === "arm64") return "darwin_aarch64";
  if (input.platform === "darwin" && input.arch === "x64") return "darwin_x86_64";
  if (input.platform === "linux" && input.arch === "x64") return "linux_x86_64";
  if (input.platform === "linux" && input.arch === "arm64") return "linux_aarch64";
  return undefined;
}

export function miseLeanTool(input: {
  version: string;
  platform: PlatformKey;
}): string | undefined {
  const release = SUPPORTED_RELEASES[input.version];
  if (!release) return undefined;
  const asset = release.assets[input.platform];
  const bare = input.version.replace(/^v/, "");
  const url = `https://github.com/leanprover/lean4/releases/download/${input.version}/${asset.filename}`;
  return `http:lean[url=${url},checksum=sha256:${asset.sha256}]@${bare}`;
}



---

## Original file: skills/statechart/scripts/package.json

{
  "name": "@cursor-skill/statechart",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "node --disable-warning=ExperimentalWarning --test test/*.test.ts"
  },
  "devDependencies": {
    "fast-check": "4.5.3"
  }
}



---

## Original file: skills/statechart/scripts/passes/annotate.ts

import {
  findLoop,
  findTrace,
  type Graph,
  hasRule,
  type Lasso,
  type Mark,
  must,
  type Past,
  pastState,
  type PathStep,
  type Rule,
  stateKey,
  type Step,
  type Trace,
  type TraceState,
  type Value,
  valuesOf,
} from "../ir.ts";

export const finder = (graph: Graph, names: string[]) => {
  let ids: Map<string, string> | undefined;
  const find = (values: Value[]) => {
    if (!ids) {
      ids = new Map();
      for (const [id, s] of graph.states)
        if (!s.excluded) ids.set(stateKey(valuesOf(s.vars, names)), id);
    }
    return ids.get(stateKey(values));
  };
  find.add = (id: string, values: Value[]) => ids?.set(stateKey(values), id);
  return find;
};

export function mark(
  graph: Graph,
  marks: Iterable<Mark>,
  names: string[],
  rules: Rule[],
  find = finder(graph, names),
) {
  const byName = new Map<string, Rule>();
  for (const rule of rules) byName.set(rule.name, rule);
  const past: Past = new Map();
  for (const { values, broken } of marks) {
    const id = find(values);
    const state = id === undefined ? undefined : graph.states.get(id);
    for (const name of broken) {
      const rule = must(byName, name);
      if (state) state.breaks.push(rule);
      else past.set(stateKey(values), (past.get(stateKey(values)) ?? new Set()).add(rule));
    }
  }
  return past;
}

export function deadEnds(graph: Graph, rule: Rule) {
  const from = new Set<string>();
  for (const t of graph.steps) from.add(t.from);
  for (const [id, s] of graph.states) if (!s.past && !from.has(id)) s.breaks.push(rule);
}

export function addPast(
  graph: Graph,
  counterexample: TraceState[],
  names: string[],
  rule: Rule,
  past: Past,
  excludes: boolean,
  find = finder(graph, names),
) {
  const trace = findTrace(counterexample, names, rule, find);
  const end = trace.length - 1;
  const from = trace[end - 1]?.id;
  const action = trace[end].action;
  const taken = (to: string | undefined) => {
    for (const t of graph.steps)
      if (t.from === from && t.to === to && t.action === action) return true;
    return false;
  };
  let to = trace[end].id;
  const reached = to === undefined ? undefined : graph.states.get(to);
  const excluded = excludes && reached !== undefined && end > 0 && !reached.past && !taken(to);
  if (excluded) to = `past ${to} ${action} ${from}`;
  to ??= `past ${graph.states.size}`;
  let last = graph.states.get(to);
  if (!last) {
    const marked = excluded ? reached.breaks : (past.get(stateKey(trace[end].values)) ?? []);
    last = pastState(trace[end].vars, end === 0, marked, excluded);
    graph.states.set(to, last);
    if (!excluded) find.add(to, trace[end].values);
  }
  if (!hasRule(last.breaks, rule)) last.breaks.push(rule);
  (last.ends ??= []).push(rule);
  if (from !== undefined && last.past && !taken(to)) graph.steps.push({ from, to, action });
}

export function lasso(
  graph: Graph,
  trace: Trace,
  names: string[],
  find = finder(graph, names),
): Lasso | undefined {
  const { seq, loop } = findLoop(trace, names, find);
  const start = seq[0]?.id;
  if (start === undefined) return undefined;
  const out = new Map<string | undefined, Step[]>();
  for (const s of seq) out.set(s.id, []);
  for (const t of graph.steps) out.get(t.from)?.push(t);
  const route: PathStep[] = [];
  for (let i = 1; i < seq.length; i++) {
    let step: Step | undefined;
    for (const t of out.get(seq[i - 1].id) ?? [])
      if (t.to === seq[i].id && t.action === seq[i].action) {
        step = t;
        break;
      }
    if (!step) return undefined;
    route.push({ action: step.action, state: step.to, step });
  }
  const stutters = loop === seq.length - 1;
  return {
    start,
    path: route,
    loop,
    stutters,
  };
}



---

## Original file: skills/statechart/scripts/passes/label.ts

import {
  type Answers,
  type Bug,
  type Graph,
  type Hidden,
  isRecord,
  key,
  type Labels,
  list,
  loopOf,
  must,
  type Rule,
  type Shape,
  sortBy,
  stateText,
  type Step,
  type Story,
  tupleKey,
  type Vars,
  type View,
  type Walk,
} from "../ir.ts";

const isLabel = (l: unknown): l is string =>
  typeof l === "string" && l !== "" && !/\bundefined\b|\bNaN\b|\[object Object\]/.test(l);

const shapeOf = (shape: unknown, vars: Vars): Shape => {
  function fail(): never {
    throw new Error(
      `The view's state() returned ${JSON.stringify(shape) ?? "undefined"} for the state ${stateText(vars)}. Return a string, an array of strings, or an object of those.`,
    );
  }
  const path = (p: unknown) => {
    const labels: string[] = [];
    for (const l of [p].flat()) {
      if (!isLabel(l)) fail();
      labels.push(l);
    }
    if (!labels.length) fail();
    return labels;
  };
  const regions: [string, unknown][] = isRecord(shape) ? Object.entries(shape) : [["", shape]];
  const pairs: [string, string[]][] = [];
  for (const [k, v] of regions) pairs.push([k, path(v)]);
  return pairs.length ? Object.fromEntries(pairs) : fail();
};

const stepOf = (view: View) => (action: string, from: Vars, to: Vars) => {
  const label = (view.step ?? ((a: string) => a))(action, from, to);
  if (label === null || isLabel(label)) return label;
  throw new Error(
    `The view's step() returned ${JSON.stringify(label) ?? "undefined"} for the step ${action}.`,
  );
};

function unlabeled(
  action: string,
  before: Vars,
  after: Vars,
  bug: { rule: Rule; loop?: number },
): never {
  const changed: string[] = [];
  for (const k of Object.keys(after)) if (key(before[k]) !== key(after[k])) changed.push(k);
  throw new Error(
    `The view's step() returned null for the step ${action} that changes ${changed.join(", ") || "nothing"}. It is on the path to the ${bug.rule.name} bug${bug.loop === undefined ? "" : " or leaves its loop"}, so label it.`,
  );
}

export function ask(graph: Graph, { states: tla, nameOf, from, to }: Walk, view: View): Answers {
  const n = nameOf.length;
  const m = from.length;
  const state = view.state;
  const shapes = new Array<Shape>(n);
  for (let i = 0; i < n; i++)
    shapes[i] = shapeOf(state ? state(tla[i].vars) : nameOf[i], tla[i].vars);
  const names = Object.keys(shapes[0] ?? { "": [] });
  const regionsKey = tupleKey(names);
  for (let i = 0; i < n; i++)
    if (tupleKey(Object.keys(shapes[i])) !== regionsKey)
      throw new Error(
        `The view's state() returned the regions ${names.join(", ")} for one state and ${Object.keys(shapes[i]).join(", ")} for the state ${stateText(tla[i].vars)}. Return the same regions for every state.`,
      );
  const step = stepOf(view);
  const labels = new Array<string | Hidden>(m);
  for (let j = 0; j < m; j++)
    labels[j] = step(graph.steps[j].action, tla[from[j]].vars, tla[to[j]].vars);
  const groups = new Array<unknown>(n);
  const asked = new Uint8Array(n);
  const group = (i: number) => {
    if (view.group && !asked[i]) {
      groups[i] = view.group(tla[i].vars);
      asked[i] = 1;
    }
    return groups[i];
  };
  return { names, shapes, labels, group };
}

export function asParents(
  { states: tla }: Walk,
  { names, shapes, labels, group }: Answers,
): Answers {
  const parents = new Array<Shape>(shapes.length);
  for (let i = 0; i < shapes.length; i++) {
    const path: string[] = [];
    for (const n of names) for (const p of shapes[i][n]) path.push(`${n} ${p}`);
    parents[i] = shapeOf(path, tla[i].vars);
  }
  return { names: [""], shapes: parents, labels, group };
}

export function labelGraph(
  graph: Graph,
  { index, from, to, action }: Walk,
  answers: Answers,
  rank: Int32Array,
  found: Bug[],
): Labels {
  const { names, shapes, labels: stepLabels } = answers;
  const n = shapes.length;
  const m = stepLabels.length;
  const onPath = new Set<Step>();
  for (const b of found) for (const p of b.path) onPath.add(p.step);
  const pathStepIndex = new Map<Step, number>();
  if (onPath.size)
    for (let j = 0; j < m; j++)
      if (onPath.has(graph.steps[j])) pathStepIndex.set(graph.steps[j], j);
  const R = names.length;
  const keys: string[][] = [];
  const kinds: Int32Array[] = [];
  const sizes: number[] = [];
  for (const name of names) {
    const key = new Array<string>(n);
    const kind = new Int32Array(n);
    const tops = new Map<string, number>();
    const nested = new Map<string, number>();
    const keyOf: string[] = [];
    for (let i = 0; i < n; i++) {
      const path = shapes[i][name];
      const top = path.length === 1;
      const seen = top ? tops : nested;
      const k = top ? path[0] : tupleKey(path);
      let c = seen.get(k);
      if (c === undefined) {
        seen.set(k, (c = keyOf.length));
        keyOf.push(top ? tupleKey(path) : k);
      }
      key[i] = keyOf[c];
      kind[i] = c;
    }
    keys.push(key);
    kinds.push(kind);
    sizes.push(keyOf.length);
  }
  for (const b of found) {
    let t: Step | undefined;
    for (const p of b.path)
      if (stepLabels[must(pathStepIndex, p.step)] === null) {
        t = p.step;
        break;
      }
    if (!t) {
      const inLoop = loopOf(b, index);
      if (inLoop.size)
        for (let j = 0; j < m; j++)
          if (inLoop.has(from[j]) && !inLoop.has(to[j]) && stepLabels[j] === null) {
            t = graph.steps[j];
            break;
          }
    }
    if (t) unlabeled(t.action, must(graph.states, t.from).vars, must(graph.states, t.to).vars, b);
  }
  const drawn: number[] = [];
  const drawnLabels = new Array<string>(m);
  for (let j = 0; j < m; j++) {
    const label = stepLabels[j];
    if (label === null) continue;
    drawn.push(j);
    drawnLabels[j] = label;
  }
  const fromRank = new Int32Array(m);
  const toRank = new Int32Array(m);
  for (let j = 0; j < m; j++) {
    fromRank[j] = rank[from[j]];
    toRank[j] = rank[to[j]];
  }
  const sorted = sortBy(Int32Array.from(drawn), [fromRank, toRank, action]);
  const pathSteps = new Uint8Array(m);
  for (const j of pathStepIndex.values()) pathSteps[j] = 1;
  const byLabel = new Map<string, { changed: Uint8Array; sets: Set<string> }>();
  if (R > 1)
    for (const j of sorted) {
      let entry = byLabel.get(drawnLabels[j]);
      if (!entry)
        byLabel.set(drawnLabels[j], (entry = { changed: new Uint8Array(R), sets: new Set() }));
      const changed: string[] = [];
      for (let r = 0; r < R; r++)
        if (kinds[r][from[j]] !== kinds[r][to[j]]) {
          changed.push(names[r]);
          entry.changed[r] = 1;
        }
      if (changed.length > 1) entry.sets.add(list(changed));
    }
  const together = new Set<string>();
  for (const [text, { sets }] of byLabel) if (sets.size) together.add(text);
  const notes: string[] = [];
  for (const [text, entry] of byLabel) {
    const changed: string[] = [];
    for (let r = 0; r < R; r++) if (entry.changed[r]) changed.push(names[r]);
    if (changed.length < 2) continue;
    if (!together.has(text)) {
      notes.push(`The step ${text} changes only one of ${list(changed)} at a time.`);
      continue;
    }
    const sets = [...entry.sets];
    notes.push(
      `The step ${text} changes ${sets.length > 1 ? `${sets.join(", or ")},` : sets[0]} at the same time.`,
    );
  }
  return {
    ...answers,
    drawnLabels,
    keys,
    kinds,
    sizes,
    sorted,
    pathStepIndex,
    pathSteps,
    together,
    notes,
  };
}

type Told<Id> = { rule: Rule; start: Id; path: { action: string; state: Id }[]; loop?: number };

function tell<Id, B extends Told<Id>>(
  states: ReadonlyMap<Id, { vars: Vars }>,
  found: B[],
  shapeAt: (id: Id) => Shape,
  labelAt: (bug: B, k: number, from: Id) => string | Hidden,
) {
  const vars = (id: Id) => must(states, id).vars;
  const stories = new Map<B, Story>();
  for (const bug of found) {
    const story: Story = [{ state: shapeAt(bug.start) }];
    let from: Id = bug.start;
    for (const [k, p] of bug.path.entries()) {
      const step = labelAt(bug, k, from);
      if (step === null) unlabeled(p.action, vars(from), vars(p.state), bug);
      story.push({ step, state: shapeAt(p.state) });
      from = p.state;
    }
    stories.set(bug, story);
  }
  return stories;
}

export const storiesOf = (
  graph: Graph,
  found: Bug[],
  { index }: Walk,
  { shapes, drawnLabels, pathStepIndex }: Labels,
) =>
  tell(
    graph.states,
    found,
    (id) => shapes[must(index, id)],
    (bug, k) => drawnLabels[must(pathStepIndex, bug.path[k].step)],
  );



---

## Original file: skills/statechart/scripts/passes/lift.ts

import {
  append,
  type Chart,
  type ChartState,
  type ChartStep,
  must,
  type Region,
  tupleKey,
  unkey,
} from "../ir.ts";

export function liftToParents(states: ChartState[], steps: ChartStep[]) {
  const depths = new Map<string, number>();
  const leaves = new Map<string, number>();
  for (const s of states.values())
    for (let i = 1; i < s.path.length; i++) {
      const prefix = tupleKey(s.path.slice(0, i));
      depths.set(prefix, i);
      leaves.set(prefix, (leaves.get(prefix) ?? 0) + 1);
    }
  if (!depths.size) return steps;
  const leaving = new Map<string, ChartStep[]>();
  for (const s of steps) {
    let same = 0;
    while (same < s.from.length && s.from[same] === s.to[same]) same++;
    for (let i = 1; i < s.from.length; i++) {
      if (i <= same && i < s.to.length) continue;
      const prefix = tupleKey(s.from.slice(0, i));
      if (depths.has(prefix)) append(leaving, prefix, s);
    }
  }
  const removed = new Set<ChartStep>();
  const lifted: ChartStep[] = [];
  for (const [prefix] of [...depths].sort((a, b) => a[1] - b[1])) {
    const groups = new Map<string, ChartStep[]>();
    for (const s of leaving.get(prefix) ?? [])
      if (!removed.has(s)) append(groups, tupleKey([s.label, s.when, s.to]), s);
    const under = must(leaves, prefix);
    for (const group of groups.values()) {
      if (under < 2 || group.length < under) continue;
      for (const s of group) removed.add(s);
      lifted.push({ ...group[0], from: unkey(prefix) });
    }
  }
  const kept: ChartStep[] = [];
  for (const s of steps) if (!removed.has(s)) kept.push(s);
  for (const s of lifted) kept.push(s);
  return kept;
}

export function lift(chart: Chart): Chart {
  const regions: Region[] = [];
  for (const r of chart.regions) {
    const known = new Map<string[], number>();
    for (const s of r.states) known.set(s.path, known.size);
    let numbers: Map<string, number> | undefined;
    const pathIndex = (path: string[]) => {
      let i = known.get(path);
      if (i !== undefined) return i;
      if (!numbers) {
        numbers = new Map();
        for (const s of r.states) numbers.set(tupleKey(s.path), numbers.size);
      }
      const k = tupleKey(path);
      i = numbers.get(k);
      if (i === undefined) numbers.set(k, (i = numbers.size));
      known.set(path, i);
      return i;
    };
    const merged = new Map<number | string, ChartStep>();
    for (const s of liftToParents(r.states, r.steps)) {
      const f = pathIndex(s.from);
      const t = pathIndex(s.to);
      const k =
        s.when === undefined && f < 2 ** 26 && t < 2 ** 26
          ? f * 2 ** 26 + t
          : `${f},${t}:${s.when}`;
      const prior = merged.get(k);
      if (prior) prior.label += ` or ${s.label}`;
      else merged.set(k, { ...s });
    }
    regions.push({ ...r, steps: [...merged.values()] });
  }
  return { ...chart, regions };
}



---

## Original file: skills/statechart/scripts/passes/loop-check.ts

import {
  append,
  type Arrow,
  type Bug,
  type Chart,
  holds,
  type Labels,
  loopOf,
  must,
  tupleKey,
  unkey,
  type Walk,
} from "../ir.ts";

export function loopCheck(
  { regions, loops }: Chart,
  { names, keys, drawnLabels, sorted }: Labels,
  { index, from, to }: Walk,
  found: Bug[],
) {
  const R = names.length;
  const combo = (i: number) => {
    const parts: string[] = [];
    for (let r = 0; r < R; r++) parts.push(keys[r][i]);
    return tupleKey(parts);
  };
  const stepsFrom = new Map<number, number[]>();
  const arrowsFrom: Map<string, Arrow[]>[] = [];
  if (loops.length) {
    for (const j of sorted) append(stepsFrom, from[j], j);
    for (const { arrows } of regions) {
      const out = new Map<string, Arrow[]>();
      for (const a of arrows) append(out, a.from, a);
      arrowsFrom.push(out);
    }
  }
  for (const b of found) {
    if (b.loop === undefined) continue;
    const inLoop = new Set<string>();
    const twinsOf = new Map<string, number[]>();
    for (const i of loopOf(b, index)) {
      inLoop.add(combo(i));
      append(twinsOf, combo(i), i);
    }
    for (const i of loopOf(b, index)) {
      const twins = must(twinsOf, combo(i));
      for (const [r, name] of names.entries()) {
        const takes = (a: Arrow) => {
          for (const s of twins)
            for (const j of stepsFrom.get(s) ?? [])
              if (drawnLabels[j] === a.label && keys[r][to[j]] === a.to) return true;
          return false;
        };
        const rest: string[] = [];
        for (let o = 0; o < R; o++) if (o !== r) rest.push(keys[o][i]);
        for (const a of arrowsFrom[r].get(keys[r][i]) ?? []) {
          if (!holds(a.condition, rest)) continue;
          const next: string[] = [];
          for (let o = 0; o < R; o++) next.push(o === r ? a.to : keys[o][i]);
          if (!inLoop.has(tupleKey(next)) && !takes(a))
            throw new Error(
              `The chart draws the step ${a.label} out of ${name ? `${name} ` : ""}${unkey(a.from).join(" / ")}, but the ${b.rule.name} loop cannot take it there. Show in a label what stops it.`,
            );
        }
      }
    }
  }
}



---

## Original file: skills/statechart/scripts/passes/paths.ts

import {
  type Bug,
  type Graph,
  hasRule,
  type Lasso,
  must,
  type PathStep,
  type Rule,
  stateKey,
  type Step,
  type Trace,
  type TraceState,
  type Vars,
} from "../ir.ts";

export function pathGraph(names: string[]) {
  const graph: Graph = { states: new Map(), steps: [] };
  const ids = new Map<string, string>();
  const taken = new Map<string, Step>();
  const idOf = (vars: Vars | undefined, start: boolean) => {
    if (!vars) throw new Error("TLC's trace has a state with no values.");
    const k = stateKey(names.map((name) => vars[name]));
    let id = ids.get(k);
    if (id === undefined) {
      ids.set(k, (id = String(ids.size)));
      graph.states.set(id, { vars, start, breaks: [] });
    } else if (start) must(graph.states, id).start = true;
    return id;
  };
  const route = (seq: { action: string; vars: Vars | undefined }[]) => {
    const start = idOf(seq[0].vars, true);
    const path: PathStep[] = [];
    let from = start;
    for (let i = 1; i < seq.length; i++) {
      const { action } = seq[i];
      const to = idOf(seq[i].vars, false);
      const k = `${from} ${to} ${action}`;
      let step = taken.get(k);
      if (!step) {
        taken.set(k, (step = { from, to, action }));
        graph.steps.push(step);
      }
      path.push({ action, state: to, step });
      from = to;
    }
    return { start, path };
  };
  return {
    graph,
    bug: (rule: Rule, trace: TraceState[]): Bug => {
      if (!trace.length) throw new Error(`TLC's trace for ${rule.name} has no states.`);
      const bug = { rule, ...route(trace) };
      const end = must(graph.states, bug.path.at(-1)?.state ?? bug.start);
      if (!hasRule(end.breaks, rule)) end.breaks.push(rule);
      return bug;
    },
    lasso: ({ seq, loop }: Trace): Lasso | undefined =>
      seq.length ? { ...route(seq), loop, stutters: loop === seq.length - 1 } : undefined,
  };
}



---

## Original file: skills/statechart/scripts/passes/reach.ts

import {
  type Bug,
  byText,
  count,
  defaultState,
  type Graph,
  must,
  type PathStep,
  type Rule,
  ruleKey,
  sortBy,
  type State,
  type Walk,
} from "../ir.ts";

export function walk(graph: Graph): Walk {
  const ids: string[] = [];
  const states: State[] = [];
  const nameOf: string[] = [];
  const starts: number[] = [];
  const unique = new Set<string>();
  for (const [id, s] of graph.states) {
    const name = defaultState(s.vars);
    if (s.start) starts.push(ids.length);
    ids.push(id);
    states.push(s);
    nameOf.push(name);
    unique.add(name);
  }
  const names = Array.from(unique).sort(byText);
  const rankOf = new Map<string, number>();
  for (let i = 0; i < names.length; i++) rankOf.set(names[i], i);
  const n = ids.length;
  const index = new Map<string, number>();
  const nameRank = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    index.set(ids[i], i);
    nameRank[i] = must(rankOf, nameOf[i]);
  }
  const m = graph.steps.length;
  const from = new Int32Array(m);
  const to = new Int32Array(m);
  const action = new Int32Array(m);
  const actions = new Map<string, number>();
  for (let j = 0; j < m; j++) {
    const t = graph.steps[j];
    from[j] = must(index, t.from);
    to[j] = must(index, t.to);
    let a = actions.get(t.action);
    if (a === undefined) actions.set(t.action, (a = actions.size));
    action[j] = a;
  }
  const actionRank = new Int32Array(actions.size);
  for (const [i, a] of [...actions.keys()].sort(byText).entries()) actionRank[must(actions, a)] = i;
  const toName = new Int32Array(m);
  for (let j = 0; j < m; j++) {
    action[j] = actionRank[action[j]];
    toName[j] = nameRank[to[j]];
  }
  const first = new Int32Array(n + 1);
  for (let j = 0; j < m; j++) first[from[j] + 1]++;
  for (let i = 0; i < n; i++) first[i + 1] += first[i];
  const fill = first.slice(0, n);
  const next = new Int32Array(m);
  for (const j of sortBy(count(m), [action, toName])) next[fill[from[j]]++] = j;
  starts.sort((a, b) => nameRank[a] - nameRank[b]);
  const depth = new Int32Array(n).fill(-1);
  const via = new Int32Array(n).fill(-1);
  const reached = new Int32Array(n);
  let size = 0;
  for (const s of starts) {
    depth[s] = 0;
    reached[size++] = s;
  }
  for (let q = 0; q < size; q++) {
    const s = reached[q];
    for (let e = first[s]; e < first[s + 1]; e++) {
      const t = to[next[e]];
      if (depth[t] >= 0) continue;
      depth[t] = depth[s] + 1;
      via[t] = next[e];
      reached[size++] = t;
    }
  }
  return {
    ids,
    states,
    index,
    nameOf,
    nameRank,
    from,
    to,
    action,
    depth,
    via,
    reached: reached.subarray(0, size),
    starts,
  };
}

export function drawOrder({ depth, nameRank }: Walk) {
  const n = depth.length;
  let deepest = 0;
  for (let i = 0; i < n; i++) if (depth[i] > deepest) deepest = depth[i];
  const level = new Int32Array(n);
  for (let i = 0; i < n; i++) level[i] = depth[i] < 0 ? deepest + 1 : depth[i];
  const order = sortBy(count(n), [level, nameRank]);
  const rank = new Int32Array(n);
  for (let p = 0; p < n; p++) rank[order[p]] = p;
  return { order, rank };
}

export function bugs(graph: Graph, { ids, from, via, reached }: Walk = walk(graph)) {
  const ends = new Map<string, string>();
  for (const [id, s] of graph.states) for (const rule of s.ends ?? []) ends.set(ruleKey(rule), id);
  const first = new Map<string, { rule: Rule; i: number }>();
  for (const i of reached) {
    const s = must(graph.states, ids[i]);
    for (const rule of s.past ? s.ends : s.breaks) {
      const k = ruleKey(rule);
      if (!first.has(k) && (ends.get(k) ?? ids[i]) === ids[i]) first.set(k, { rule, i });
    }
  }
  const found: Bug[] = [];
  for (const { rule, i } of first.values()) {
    const path: PathStep[] = [];
    let start = i;
    for (let j: number; (j = via[start]) >= 0; start = from[j]) {
      const step = graph.steps[j];
      path.unshift({ action: step.action, state: step.to, step });
    }
    found.push({ rule, start: ids[start], path });
  }
  return found;
}



---

## Original file: skills/statechart/scripts/passes/region-check.ts

import {
  append,
  type Arrow,
  holds,
  type Labels,
  type Region,
  tupleKey,
  unkey,
  type Walk,
} from "../ir.ts";

type Move = { from: string[]; text: string; to: string[] };
type Enabled = { i: number; a: Arrow };

export function regionsLie(
  regions: Region[],
  { names, keys, sorted, drawnLabels, together }: Labels,
  { from, to, starts }: Walk,
  order: Int32Array,
) {
  if (names.length < 2) return undefined;
  const combo = (i: number) => {
    const c: string[] = [];
    for (let r = 0; r < names.length; r++) c.push(keys[r][i]);
    return c;
  };
  const words = (c: string[]) => {
    const parts: string[] = [];
    for (let i = 0; i < names.length; i++) parts.push(`${names[i]} ${unkey(c[i]).join(" / ")}`);
    return parts.join(", ");
  };
  const addMove = (moves: Map<string, Move>, m: Move) =>
    moves.set(tupleKey([m.from, m.text, m.to]), m);
  let product: string[][] = [[]];
  for (const r of regions) {
    const next: string[][] = [];
    for (const c of product)
      for (const s of r.states) if (s.start) next.push([...c, tupleKey(s.path)]);
    product = next;
  }
  const realStarts = new Set<string>();
  for (const i of starts) realStarts.add(tupleKey(combo(i)));
  for (const c of product)
    if (!realStarts.has(tupleKey(c)))
      return `The regions chart starts at ${words(c)}, where the model never starts.`;
  for (const [i, r] of regions.entries())
    for (const a of r.arrows)
      if (a.condition.kind === "tuples")
        return `In ${names[i]}, ${a.label} from ${unkey(a.from).join(" / ")} depends on the other regions in a way that one "and" or "or" condition cannot say.`;
  const real = new Map<string, Move>();
  for (const j of sorted) {
    const before = combo(from[j]);
    const after = combo(to[j]);
    if (tupleKey(before) !== tupleKey(after))
      addMove(real, { from: before, text: drawnLabels[j], to: after });
  }
  const combos = new Map<string, string[]>();
  for (const i of order) {
    const c = combo(i);
    combos.set(tupleKey(c), c);
  }
  const drawn = new Map<string, Move>();
  for (const c of combos.values()) {
    const enabled = new Map<string, Enabled[]>();
    for (const [i, r] of regions.entries()) {
      const rest: string[] = [];
      for (let k = 0; k < c.length; k++) if (k !== i) rest.push(c[k]);
      for (const a of r.arrows)
        if (a.from === c[i] && holds(a.condition, rest)) append(enabled, a.label, { i, a });
    }
    for (const [text, list] of enabled) {
      let groups: Enabled[][] = [];
      if (together.has(text)) {
        const byRegion = new Map<number, Enabled[]>();
        for (const m of list) append(byRegion, m.i, m);
        groups = [[]];
        for (const opts of byRegion.values()) {
          const next: Enabled[][] = [];
          for (const g of groups) for (const m of opts) next.push([...g, m]);
          groups = next;
        }
      } else for (const m of list) groups.push([m]);
      for (const group of groups) {
        const to = [...c];
        for (const { i, a } of group) to[i] = a.to;
        addMove(drawn, { from: c, text, to });
      }
    }
  }
  for (const [k, extra] of drawn)
    if (!real.has(k))
      return `The regions chart lets ${words(extra.from)} go to ${words(extra.to)} by ${extra.text}, which the model never does.`;
  for (const [k, missing] of real)
    if (!drawn.has(k))
      return `The model goes from ${words(missing.from)} to ${words(missing.to)} by ${missing.text}, which the regions chart cannot show.`;
  return undefined;
}



---

## Original file: skills/statechart/scripts/passes/regions.ts

import {
  append,
  type Arrow,
  type Bug,
  byText,
  type Chart,
  type ChartState,
  type ChartStep,
  type Condition,
  hasRule,
  holds,
  type Labels,
  loopOf,
  must,
  type Region,
  type Rule,
  ruleKey,
  seqOf,
  tupleKey,
  unkey,
  type View,
  type Walk,
} from "../ir.ts";

const anyRest: Condition = { kind: "and", otherKeys: [] };

type RegionMove = {
  f: number;
  t: number;
  text: string;
  group: number[];
  other: RegionMove | undefined;
};

export function drawRegions(
  { states: tla, index, from, to }: Walk,
  { names, shapes, drawnLabels, group, keys, kinds, sizes, sorted, pathSteps, notes }: Labels,
  order: Int32Array,
  found: Bug[],
  view: View,
): Chart {
  const n = shapes.length;
  const m = drawnLabels.length;
  const R = names.length;
  const lead = new Uint8Array(n);
  const looped = new Uint8Array(n);
  for (const b of found) {
    for (const i of seqOf(b, index).slice(0, b.loop)) lead[i] = 1;
    for (const i of loopOf(b, index)) looped[i] = 1;
  }
  const loop = (j: number) => R === 1 && pathSteps[j] === 1;
  const stays = (j: number) => {
    for (let r = 0; r < R; r++) if (kinds[r][from[j]] !== kinds[r][to[j]]) return false;
    return true;
  };
  let inside = 0;
  for (const j of sorted) if (stays(j) && !loop(j)) inside++;
  const comboOf =
    R === 1
      ? (i: number) => kinds[0][i]
      : (i: number) => {
          let c = "";
          for (let r = 0; r < R; r++) c += (r ? "," : "") + kinds[r][i];
          return c;
        };
  const dirty = new Map<number | string, number>();
  for (const i of order)
    if (tla[i].breaks.length) {
      const c = comboOf(i);
      if (!dirty.has(c)) dirty.set(c, i);
    }
  const clean = new Uint8Array(n);
  if (dirty.size) for (let i = 0; i < n; i++) clean[i] = dirty.has(comboOf(i)) ? 0 : 1;
  else clean.fill(1);
  const regions: Region[] = [];
  const objects: ChartState[][] = [];
  for (const [r, name] of names.entries()) {
    const key = keys[r];
    const kind = kinds[r];
    const states = new Map<string, ChartState>();
    const objectOf = new Array<ChartState>(sizes[r]);
    const keyOf = new Array<string>(sizes[r]);
    const position = new Int32Array(sizes[r]);
    for (const i of order) {
      const s = tla[i];
      let o = objectOf[kind[i]];
      if (!o) {
        o = {
          path: shapes[i][name],
          start: false,
          members: [],
          works: false,
          lead: false,
          repeats: false,
          breaks: [],
          group: undefined,
        };
        objectOf[kind[i]] = o;
        keyOf[kind[i]] = key[i];
        position[kind[i]] = states.size;
        states.set(key[i], o);
      }
      o.start ||= s.start;
      o.works ||= clean[i] === 1;
      o.lead ||= lead[i] === 1;
      o.repeats ||= looped[i] === 1;
      o.members.push(i);
    }
    const parents = new Set<string>();
    for (const s of states.values())
      for (let i = 1; i < s.path.length; i++) parents.add(tupleKey(s.path.slice(0, i)));
    for (const s of states.values()) {
      if (parents.size && parents.has(tupleKey(s.path)))
        throw new Error(
          `The view's state() returned ${s.path.join(" / ")} both as a state and as a parent state${name ? ` in ${name}` : ""}. Give that state a child name of its own.`,
        );
      const rules = new Map<string, Rule>();
      for (const i of s.members) for (const rule of tla[i].breaks) rules.set(ruleKey(rule), rule);
      s.breaks = [];
      for (const rule of [...rules.values()].sort(
        (a, b) => byText(a.name, b.name) || byText(a.kind, b.kind),
      )) {
        let always = true;
        for (const i of s.members) always &&= hasRule(tla[i].breaks, rule);
        s.breaks.push({ rule, always });
      }
      const groups = new Set<unknown>();
      for (const i of s.members) groups.add(group(i));
      s.group = groups.size === 1 ? [...groups][0] : undefined;
    }
    const others: number[] = [];
    for (let o = 0; o < R; o++) if (o !== r) others.push(o);
    const tuple = (i: number) => {
      const t: string[] = [];
      for (const o of others) t.push(keys[o][i]);
      return t;
    };
    const two = others.length === 1;
    const words = (vs: Iterable<string>) => {
      const texts: string[] = [];
      for (const v of vs) texts.push(unkey(v).join(" / "));
      return texts.sort(byText).join(two ? " or " : ", ");
    };
    const is = (o: number, vs: Set<string>) =>
      two ? `when ${words(vs)}` : `${names[o]} is ${vs.size > 1 ? "one of " : ""}${words(vs)}`;
    const isNot = (o: number, vs: string[]) =>
      two
        ? `unless ${words(vs)}`
        : `${names[o]} is ${vs.length > 1 ? "none of" : "not"} ${words(vs)}`;
    const moves: RegionMove[] = [];
    const pairs = new Map<number, RegionMove>();
    const size = sizes[r];
    for (const j of sorted) {
      const f = kind[from[j]];
      const t = kind[to[j]];
      if (f === t && !loop(j)) continue;
      const text = drawnLabels[j];
      const pair = position[f] * size + position[t];
      let move = pairs.get(pair);
      while (move && move.text !== text) move = move.other;
      if (!move) {
        move = { f, t, text, group: [], other: pairs.get(pair) };
        pairs.set(pair, move);
        moves.push(move);
      }
      if (R > 1) move.group.push(j);
    }
    const tuplesAt = new Map<number, number[]>();
    const seenAt = new Map<number, string[][]>();
    if (R > 1) for (const i of order) append(tuplesAt, kind[i], i);
    const arrows: Arrow[] = [];
    for (const move of moves) {
      const fromKey = keyOf[move.f];
      const toKey = keyOf[move.t];
      if (R === 1) {
        arrows.push({
          from: fromKey,
          to: toKey,
          label: move.text,
          condition: anyRest,
          when: undefined,
        });
        continue;
      }
      const ok = new Set<string>();
      for (const j of move.group) ok.add(tupleKey(tuple(from[j])));
      const takes = (t: string[]) => ok.has(tupleKey(t));
      let seen = seenAt.get(move.f);
      if (!seen) {
        seen = [];
        const seenKeys = new Set<string>();
        for (const i of must(tuplesAt, move.f)) {
          const t = tuple(i);
          const k = tupleKey(t);
          if (seenKeys.has(k)) continue;
          seenKeys.add(k);
          seen.push(t);
        }
        seenAt.set(move.f, seen);
      }
      const all: Set<string>[] = [];
      const and: Set<string>[] = [];
      const or: Set<string>[] = [];
      for (let j = 0; j < others.length; j++) {
        const values = new Set<string>();
        const taken = new Set<string>();
        const untaken = new Set<string>();
        for (const t of seen) {
          values.add(t[j]);
          if (takes(t)) taken.add(t[j]);
          else untaken.add(t[j]);
        }
        const only = new Set<string>();
        for (const v of values) if (!untaken.has(v)) only.add(v);
        all.push(values);
        and.push(taken);
        or.push(only);
      }
      const fits = (condition: Condition) => {
        for (const t of seen) if (holds(condition, t) !== takes(t)) return false;
        return true;
      };
      const andHolds: Condition = { kind: "and", otherKeys: and };
      const orHolds: Condition = { kind: "or", otherKeys: or };
      const text = move.text;
      if (fits(andHolds)) {
        const parts: string[] = [];
        for (let j = 0; j < others.length; j++) {
          const no: string[] = [];
          for (const v of all[j]) if (!and[j].has(v)) no.push(v);
          if (no.length)
            parts.push(and[j].size <= no.length ? is(others[j], and[j]) : isNot(others[j], no));
        }
        arrows.push({
          from: fromKey,
          to: toKey,
          label: text,
          condition: andHolds,
          when: parts.length ? (two ? parts[0] : `when ${parts.join(" and ")}`) : undefined,
        });
      } else if (fits(orHolds)) {
        const parts: string[] = [];
        for (let j = 0; j < others.length; j++) if (or[j].size) parts.push(is(others[j], or[j]));
        arrows.push({
          from: fromKey,
          to: toKey,
          label: text,
          condition: orHolds,
          when: `when ${parts.join(" or ")}`,
        });
      } else
        arrows.push({
          from: fromKey,
          to: toKey,
          label: text,
          condition: { kind: "tuples", otherTuples: ok },
        });
    }
    const steps: ChartStep[] = [];
    for (const [k, a] of arrows.entries())
      steps.push({
        from: objectOf[moves[k].f].path,
        to: objectOf[moves[k].t].path,
        label: a.label,
        when: a.label.endsWith("]") ? undefined : a.when,
      });
    regions.push({ name, states: [...states.values()], steps, arrows });
    objects.push(objectOf);
  }
  const hidden: ChartState[][] = [];
  for (const i of dirty.values()) {
    const ps: ChartState[] = [];
    for (let r = 0; r < R; r++) ps.push(objects[r][kinds[r][i]]);
    let works = true;
    for (const s of ps) works &&= s.works;
    if (works) hidden.push(ps);
  }
  for (const ps of hidden) for (const s of ps) s.works = false;
  const paths: string[] = [];
  const loops: string[] = [];
  for (const b of found) {
    if (b.loop !== 0) paths.push(b.rule.name);
    if (b.loop !== undefined) loops.push(b.rule.name);
  }
  return {
    title: view.title,
    regions,
    notes,
    inside,
    quiet: m - sorted.length,
    colors: view.colors ?? {},
    paths,
    loops,
  };
}



---

## Original file: skills/statechart/scripts/pipeline.ts

import { mermaidLines } from "./backends/mermaid.ts";
import { plainText } from "./backends/plain-text.ts";
import { report } from "./backends/report.ts";
import {
  type Answers,
  type Bug,
  type Chart,
  type CheckedView,
  type CheckResult,
  type Graph,
  PART,
  ruleKey,
  type Story,
  type View,
  type Walk,
} from "./ir.ts";
import { asParents, ask, labelGraph, storiesOf } from "./passes/label.ts";
import { lift } from "./passes/lift.ts";
import { loopCheck } from "./passes/loop-check.ts";
import { bugs, drawOrder, walk } from "./passes/reach.ts";
import { regionsLie } from "./passes/region-check.ts";
import { drawRegions } from "./passes/regions.ts";

function* inParts(lines: string[]) {
  let start = 0;
  let size = 0;
  for (let i = 0; i < lines.length; i++) {
    size += lines[i].length + 1;
    if (size > PART || i === lines.length - 1) {
      yield (start ? "\n" : "") + lines.slice(start, i + 1).join("\n");
      start = i + 1;
      size = 0;
    }
  }
}

const shortestFirst = (a: { path: unknown[] }, b: { path: unknown[] }) =>
  a.path.length - b.path.length;

export function project(graph: Graph, walked: Walk, view: View, found: Bug[]) {
  const { order, rank } = drawOrder(walked);
  const draw = (answers: Answers) => {
    const labels = labelGraph(graph, walked, answers, rank, found);
    return { labels, chart: drawRegions(walked, labels, order, found, view) };
  };
  const answers = ask(graph, walked, view);
  const first = draw(answers);
  const lie = regionsLie(first.chart.regions, first.labels, walked, order);
  const { labels, chart } = lie ? draw(asParents(walked, answers)) : first;
  loopCheck(chart, labels, walked, found);
  return {
    chart: lift(lie ? { ...chart, lie } : chart),
    stories: storiesOf(graph, found, walked, first.labels),
  };
}

export function compile(result: CheckResult, view: CheckedView) {
  const walked = walk(result.graph);
  const found = [...(result.paths ?? bugs(result.graph, walked))].sort(shortestFirst);
  for (const p of result.properties) if (p.bug) found.push({ rule: p.rule, ...p.bug });
  const { chart, stories } =
    found.length || !result.paths
      ? project(result.graph, walked, view, found)
      : { chart: undefined, stories: new Map<Bug, Story>() };
  const text = report(result, found, chart, stories);
  const files = new Map<string, Iterable<string | Uint8Array>>();
  if (chart) files.set("chart.mmd", inParts(mermaidLines(chart)));
  files.set("report.md", [text]);
  files.set("tlc.out", plainText(result.messages));
  const drawn = new Set<string>();
  for (const b of found) if (b.rule.kind !== "property") drawn.add(ruleKey(b.rule));
  for (const { rule, outcome, messages } of [...result.rules, ...result.properties])
    if (outcome === "broken" && messages && !drawn.has(ruleKey(rule)))
      files.set(`tlc-${rule.name}.out`, plainText(messages));
  return { report: text, files, exit: result.exit };
}



---

## Original file: skills/statechart/scripts/run.ts

import { Buffer } from "node:buffer";
import { type ChildProcess, execFile, type ExecFileException, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inspect } from "node:util";
import { boundRun, chartRun, configText } from "./backends/cfg.ts";
import { plainText } from "./backends/plain-text.ts";
import { readConfig } from "./frontends/config.ts";
import { parseDot, splitLines } from "./frontends/dot.ts";
import { readCounterexample, readMarks } from "./frontends/marks.ts";
import { readMessages } from "./frontends/messages.ts";
import { initialOnlyProperties, readChecks, readSany, readSpec } from "./frontends/spec.ts";
import { readTrace } from "./frontends/trace.ts";
import { type Break, readVerdict } from "./frontends/verdict.ts";
import {
  type Bug,
  CHART_STATES,
  type CheckResult,
  type ConfigSection,
  hasSection,
  type Lasso,
  LEVEL,
  type Mark,
  must,
  type Outcome,
  type Output,
  PART,
  type Part,
  type Property,
  RERUN_STATES,
  type Rule,
  ruleKey,
  type Stop,
  stateRules,
  type Trace,
  type Verdict,
} from "./ir.ts";
import { addPast, deadEnds, finder, lasso, mark } from "./passes/annotate.ts";
import { pathGraph } from "./passes/paths.ts";

export function* fileLines(file: string) {
  const fd = fs.openSync(file, "r");
  try {
    let buf = Buffer.allocUnsafe(PART);
    let kept = 0;
    for (;;) {
      if (kept === buf.length) buf = Buffer.concat([buf], buf.length * 2);
      const n = fs.readSync(fd, buf, kept, buf.length - kept, null);
      if (!n) break;
      const end = kept + n;
      const cut = buf.lastIndexOf(10, end - 1);
      if (cut === -1) {
        kept = end;
        continue;
      }
      yield* splitLines(buf.toString("utf8", 0, cut));
      kept = buf.copy(buf, 0, cut + 1, end);
    }
    yield* splitLines(buf.toString("utf8", 0, kept));
  } finally {
    fs.closeSync(fd);
  }
}

const TLC_TOOL =
  "http:tla2tools[url=https://github.com/tlaplus/tlaplus/releases/download/v1.7.4/tla2tools.jar,checksum=sha256:936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88]@1.7.4";
const JAVA_TOOL = "java@temurin-25";
export const PINNED_FLAGS = ["-workers", "1", "-fp", "0", "-lncheck", "final"];
const SANY_ERRORS = /^\*\*\* ?(?:Errors|Abort messages|Parse Error)/m;

type ChildResult = {
  status: number | null;
  stdout: string;
  stderr: string;
  error: ExecFileException | undefined;
};

const runChild = (file: string, args: string[], options: { cwd: string; env: NodeJS.ProcessEnv }) =>
  new Promise<ChildResult>((resolve) => {
    execFile(
      file,
      args,
      { encoding: "utf8", maxBuffer: 1 << 30, windowsHide: true, ...options },
      (error, stdout, stderr) =>
        resolve({
          status: error ? (typeof error.code === "number" ? error.code : null) : 0,
          stdout,
          stderr,
          error: typeof error?.code === "string" ? error : undefined,
        }),
    );
  });

export const messageOf = (error: unknown) =>
  typeof error === "object" &&
  error !== null &&
  "message" in error &&
  typeof error.message === "string"
    ? error.message
    : inspect(error);

const joined = (files: string[]): Output => {
  const fds: number[] = [];
  const sizes: number[] = [];
  for (const f of files) {
    const fd = fs.openSync(f, "r");
    fds.push(fd);
    sizes.push(fs.fstatSync(fd).size);
  }
  return {
    *[Symbol.iterator]() {
      for (let f = 0; f < fds.length; f++)
        for (let pos = 0; pos < sizes[f];) {
          const buf = Buffer.allocUnsafe(Math.min(PART, sizes[f] - pos));
          const n = fs.readSync(fds[f], buf, 0, buf.length, pos);
          if (!n) break;
          pos += n;
          yield buf.subarray(0, n);
        }
    },
  };
};

const utf8 = new TextDecoder("utf-8", { ignoreBOM: true });

function* outputLines(output: Output) {
  let rest: Uint8Array = new Uint8Array(0);
  for (const part of output) {
    const buf = rest.length ? Buffer.concat([rest, part]) : part;
    const cut = buf.lastIndexOf(10);
    if (cut === -1) {
      rest = buf;
      continue;
    }
    yield* splitLines(utf8.decode(buf.subarray(0, cut)));
    rest = buf.subarray(cut + 1);
  }
  yield* splitLines(utf8.decode(rest));
}

const messagesOf = (output: Output): Iterable<Part> => ({
  [Symbol.iterator]: () => readMessages(outputLines(output)),
});

type FileResult = {
  status: number | null;
  stdout: string;
  output: Output;
  error: Error | undefined;
};

const runToFiles = (
  file: string,
  args: string[],
  { out, ...options }: { out: string; cwd: string; env: NodeJS.ProcessEnv },
) =>
  new Promise<FileResult>((resolve) => {
    const files = [`${out}.stdout`, `${out}.stderr`];
    const fds: number[] = [];
    for (const f of files) fds.push(fs.openSync(f, "w"));
    let child: ChildProcess;
    try {
      child = spawn(file, args, { ...options, stdio: ["ignore", ...fds], windowsHide: true });
    } finally {
      for (const fd of fds) fs.closeSync(fd);
    }
    let error: Error | undefined;
    const settle = (code: number | null) =>
      resolve({
        status: error ? null : code,
        stdout: files[0],
        output: joined(files),
        error,
      });
    child.on("error", (e) => {
      error = e;
      if (child.pid === undefined) settle(null);
    });
    child.on("close", (code) => {
      if (child.pid !== undefined) settle(code);
    });
  });

async function findTlc(cwd: string) {
  const { TLA2TOOLS, JAVA } = process.env;
  if (TLA2TOOLS) return { jar: TLA2TOOLS, java: JAVA || "java" };
  const mise = (...args: string[]) =>
    runChild("mise", args, { cwd, env: { ...process.env, MISE_CEILING_PATHS: cwd } });
  const where = () =>
    Promise.all([mise("where", TLC_TOOL), mise("which", "java", "--tool", JAVA_TOOL)]);
  let found = await where();
  if (found.some((r) => r.status !== 0)) {
    const r = await mise("install", JAVA_TOOL, TLC_TOOL);
    if (r.status !== 0)
      throw new Error(
        `Cannot find TLC: mise install failed: ${r.error?.message ?? r.stderr.trim()}\nOr set TLA2TOOLS to the path of tla2tools.jar, and JAVA to a java binary (Java 11 or later).`,
      );
    found = await where();
  }
  return {
    jar: path.join(found[0].stdout.trim(), "tla2tools.jar"),
    java: JAVA || found[1].stdout.trim(),
  };
}

const exitClass = (status: number | null) =>
  status === 0 ? 0 : status === 11 || status === 12 || status === 13 ? 1 : 2;

const tail = (r: FileResult) => {
  if (r.error) return r.error.message;
  const kept: string[] = [];
  let size = 0;
  for (const chunk of plainText(messagesOf(r.output))) {
    kept.push(chunk);
    size += chunk.length;
    while (size - kept[0].length >= 1 << 28) size -= kept.shift()!.length;
  }
  return kept.join("").trim().split("\n").slice(-30).join("\n");
};

const firstLines = (text: string) => {
  const lines = text.trim().split("\n");
  if (lines.length > 40) lines.splice(40, Infinity, `... ${lines.length - 40} more lines`);
  return lines.join("\n");
};

const stopOf = (r: FileResult): Stop => {
  const errors: Part[] = [];
  for (const m of r.error ? [] : messagesOf(r.output))
    if (
      typeof m !== "string" &&
      (m.level === LEVEL.ERROR ||
        m.level === LEVEL.TLCBUG ||
        (errors.length && m.level === LEVEL.STATE))
    )
      errors.push(m);
  if (!errors.length) return { status: r.status, message: tail(r) };
  return { status: r.status, message: firstLines([...plainText(errors)].join("")) };
};

const sanyErrors = (r: FileResult) => {
  if (r.error) return undefined;
  const text = [...plainText(messagesOf(r.output))].join("");
  const at = text.search(SANY_ERRORS);
  return at === -1 ? undefined : firstLines(text.slice(at));
};

const names = (rules: Rule[], kind: Rule["kind"]) => {
  const found: string[] = [];
  for (const rule of rules) if (rule.kind === kind) found.push(rule.name);
  return found;
};

const brokenRule = (rules: Rule[], broke: Break) => {
  if (broke.kind === "temporal") return undefined;
  for (const rule of rules)
    if (rule.kind === broke.kind && (broke.kind === "deadlock" || rule.name === broke.name))
      return rule;
  if (broke.kind === "invariant")
    for (const rule of rules) if (rule.kind === "property" && rule.name === broke.name) return rule;
  return undefined;
};

function* only(marks: Iterable<Mark>, rules: Set<string>) {
  for (const { values, broken } of marks) {
    const kept: string[] = [];
    for (const name of broken) if (rules.has(name)) kept.push(name);
    if (kept.length) yield { values, broken: kept };
  }
}

export async function check(specFile: string, configFile: string): Promise<CheckResult> {
  const cfg = readConfig({ file: configFile, text: fs.readFileSync(configFile, "utf8") });
  const checks = readChecks({ configFile, config: cfg });
  const folder = path.dirname(path.resolve(specFile));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "statechart-"));
  try {
    const tlc = await findTlc(dir);
    const config = (name: string, sections: ConfigSection[], extra: string[]) => {
      fs.writeFileSync(path.join(dir, `${name}.cfg`), configText(sections, extra));
      return [`-metadir`, path.join(dir, `meta-${name}`), "-config", path.join(dir, `${name}.cfg`)];
    };
    const runJava = (name: string, main: string, args: string[], jvm: string[] = []) => {
      const tmp = path.join(dir, `tmp-${name}`);
      fs.mkdirSync(tmp);
      return runToFiles(
        tlc.java,
        [
          `-Djava.io.tmpdir=${tmp}`,
          `-DTLA-Library=${folder}`,
          "-Dstdout.encoding=UTF-8",
          "-Dstderr.encoding=UTF-8",
          ...jvm,
          "-cp",
          tlc.jar,
          main,
          ...args,
        ],
        {
          cwd: dir,
          out: path.join(dir, name),
          env: process.platform === "darwin" ? process.env : { ...process.env, LC_ALL: "C.UTF-8" },
        },
      );
    };
    const xml = await runJava(
      "sany",
      "tla2sany.xml.XMLExporter",
      ["-o", "-I", folder, path.resolve(specFile)],
      ["-XX:TieredStopAtLevel=1"],
    );
    if (xml.status !== 0) {
      const errors = xml.error
        ? undefined
        : sanyErrors(
            await runJava(
              "sany-errors",
              "tla2sany.SANY",
              [path.resolve(specFile)],
              ["-XX:TieredStopAtLevel=1"],
            ),
          );
      throw new Error(
        `SANY could not read ${specFile} (exit ${xml.status}):\n${errors ?? tail(xml)}`,
      );
    }
    const sany = readSany(fs.readFileSync(xml.stdout, "utf8"));
    const module = path.basename(specFile, ".tla");
    const spec = { ...readSpec({ module, sany, checks }), folder };
    const rules = stateRules(spec);
    const all = [...rules];
    for (const name of spec.properties) all.push({ kind: "property", name });
    const verdicts = new Map<string, Verdict>();
    const decide = (rule: Rule, outcome: Outcome, r?: FileResult) =>
      verdicts.set(ruleKey(rule), { rule, outcome, messages: r && messagesOf(r.output) });
    const judge = async () => {
      const groups = [all];
      let first: FileResult | undefined;
      let stop: Stop | undefined;
      const states = { distinct: 0, initial: 0, complete: false, cut: false };
      for (let k = 1; groups.length;) {
        const group: Rule[] = [];
        for (const rule of groups[0]) if (!verdicts.has(ruleKey(rule))) group.push(rule);
        if (first && !group.length) {
          groups.shift();
          continue;
        }
        const name = `verdict-${k++}`;
        const extra: string[] = [];
        const invariants = names(group, "invariant");
        const properties = names(group, "property");
        if (invariants.length) extra.push(`INVARIANT ${invariants.join(" ")}`);
        if (properties.length) extra.push(`PROPERTY ${properties.join(" ")}`);
        const bounded = first !== undefined && !states.complete;
        if (bounded) extra.push("CONSTRAINT ChartBound");
        const r = await runJava(name, "tlc2.TLC", [
          "-tool",
          ...PINNED_FLAGS,
          ...(names(group, "deadlock").length ? [] : ["-deadlock"]),
          ...config(name, spec.written, extra),
          bounded ? "ChartBound" : spec.module,
        ]);
        first ??= r;
        const { broke, distinct, initial } = readVerdict(messagesOf(r.output));
        states.distinct = Math.max(states.distinct, distinct);
        states.initial = Math.max(states.initial, initial);
        const rule = broke && brokenRule(group, broke);
        const cut = bounded && distinct >= RERUN_STATES;
        if (exitClass(r.status) === 2) {
          stop = stopOf(r);
          break;
        } else if (rule) decide(rule, "broken", r);
        else if (cut && (r.status === 0 || broke?.kind === "temporal")) {
          states.cut = true;
          for (const rule of group) decide(rule, "not checked");
        } else if (r.status === 0) {
          states.complete = true;
          for (const rule of group) decide(rule, "holds");
        } else if (broke && properties.length) {
          if (broke.kind === "temporal") {
            states.complete = true;
            for (const rule of group) if (rule.kind !== "property") decide(rule, "holds");
          }
          const pending: Rule[][] = [];
          const rest: Rule[] = [];
          for (const rule of group)
            if (rule.kind === "property") pending.push([rule]);
            else if (!verdicts.has(ruleKey(rule))) rest.push(rule);
          if (pending.length === 1) decide(pending[0][0], "broken", r);
          else groups.splice(0, 1, rest, ...pending);
        } else
          throw new Error(
            `TLC exited ${r.status} on ${specFile}, but its output names no rule that broke:\n${tail(r)}`,
          );
      }
      for (const rule of all) if (!verdicts.has(ruleKey(rule))) decide(rule, "not checked");
      return { first: first!, stop, states };
    };
    fs.writeFileSync(path.join(dir, "ChartBound.tla"), boundRun(spec.module));
    const judged = await judge();
    const exit = exitClass(judged.first.status);
    const failed = (r: FileResult) =>
      new Error(`TLC could not check ${specFile} (exit ${r.status}):\n${stopOf(r).message}`);
    const initialOnly = initialOnlyProperties(sany, spec);
    const propertiesWith = (bugOf: (trace: Trace) => Lasso | undefined) => {
      const properties: Property[] = [];
      for (const rule of all) {
        if (rule.kind !== "property") continue;
        const v = must(verdicts, ruleKey(rule));
        properties.push({
          ...v,
          bug: v.outcome === "broken" && v.messages ? bugOf(readTrace(v.messages)) : undefined,
          initialOnly: initialOnly.has(rule.name),
        });
      }
      return properties;
    };
    if (exit === 2) throw failed(judged.first);
    const checked: Verdict[] = [];
    for (const rule of rules) checked.push(must(verdicts, ruleKey(rule)));
    const common = {
      spec,
      exit,
      stop: judged.stop,
      states: judged.states,
      messages: messagesOf(judged.first.output),
      rules: checked,
    };
    if (judged.states.distinct <= CHART_STATES) {
      const tag = `chart-${randomBytes(16).toString("hex")}`;
      fs.writeFileSync(path.join(dir, "ChartRun.tla"), chartRun(spec, tag));
      const drawn = await runJava("ChartRun", "tlc2.TLC", [
        "-tool",
        ...PINNED_FLAGS,
        "-deadlock",
        ...config("ChartRun", spec.written, ["INVARIANT ChartMark", "CONSTRAINT ChartBudget"]),
        "-dump",
        "dot,actionlabels",
        path.join(dir, "graph"),
        "ChartRun",
      ]);
      const file = path.join(dir, "graph.dot");
      if (!fs.existsSync(file)) throw failed(drawn);
      if (readVerdict(messagesOf(drawn.output)).distinct <= CHART_STATES) {
        const graph = parseDot(fileLines(file));
        const find = finder(graph, spec.variables);
        const drawing = drawn.status === 0 ? undefined : { status: drawn.status };
        const broken = new Set<string>();
        for (const { rule, outcome } of verdicts.values())
          if (rule.kind === "invariant" && outcome === "broken") broken.add(rule.name);
        const marks = only(readMarks(readMessages(fileLines(drawn.stdout)), tag), broken);
        const past = mark(graph, marks, spec.variables, rules, find);
        const excludes = hasSection(spec, "ACTION_CONSTRAINT");
        for (const rule of rules) {
          const { outcome, messages } = must(verdicts, ruleKey(rule));
          if (
            rule.kind === "deadlock" &&
            outcome === "broken" &&
            !drawing &&
            !hasSection(spec, "CONSTRAINT", "ACTION_CONSTRAINT")
          )
            deadEnds(graph, rule);
          if (outcome !== "broken" || !messages) continue;
          const counterexample = readCounterexample(messages);
          if (
            !drawing ||
            lasso(graph, { seq: counterexample, loop: undefined }, spec.variables, find)
          )
            addPast(graph, counterexample, spec.variables, rule, past, excludes, find);
        }
        const properties = propertiesWith((trace) => lasso(graph, trace, spec.variables, find));
        return {
          ...common,
          graph,
          paths: undefined,
          properties,
          drawing,
        };
      }
    }
    const drawn = pathGraph(spec.variables);
    const paths: Bug[] = [];
    for (const rule of rules) {
      const { outcome, messages } = must(verdicts, ruleKey(rule));
      if (outcome === "broken" && messages)
        paths.push(drawn.bug(rule, readCounterexample(messages)));
    }
    return {
      ...common,
      graph: drawn.graph,
      paths,
      properties: propertiesWith(drawn.lasso),
      drawing: undefined,
    };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}



---

## Original file: skills/statechart/scripts/statechart.ts

#!/usr/bin/env node
import { type ChildProcess, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { killGroup } from "./kill.ts";
import { shortName } from "./lean/ir.ts";
import { messageOf } from "./run.ts";

const USAGE = `Usage: statechart SPEC.tla [--config FILE] [--view FILE] [--out DIR]
       statechart FILE.lean THEOREM [--view FILE] [--tactics] [--out DIR]

Checks SPEC.tla with TLC and draws its state graph as Mermaid, or elaborates FILE.lean and
compiles THEOREM's lemma dependency graph and proof tree to Mermaid flowcharts.
  --config FILE  TLC config (TLA+ only). Default: SPEC.cfg beside the spec.
  --view FILE    A module supplying plain-English labels, titles, and grouping.
                 TLA+ exports: state(vars), step(action, from, to), group(vars), colors, title.
                 state() returns a string for a flat chart, an array for parent states, or an
                 object for regions. colors gives each group blue, orange, purple, yellow,
                 teal, tan, or pink.
                 Lean exports: title, lemma(info), group(info), branch(info), caseLabel(tag, info).
  --tactics      Show raw Lean tactic lines inside proof-tree boxes (Lean only).
  --out DIR      Output folder (must be new or empty).
                 TLA+ default: SPEC-chart. Lean default: <short-theorem>-proof beside FILE.lean.
Exit code: 0 when every rule holds or the proof is clean, 1 when a rule breaks or the proof has
an audit finding (sorry, error, open goal, native computation, or non-standard axiom), 2 on
tool/check error, 130 or 143 on SIGINT or SIGTERM. Only exits 0 and 1 write output.`;

let stop: NodeJS.Signals | undefined;
const stopped = new Promise<void>((resolve) => {
  for (const name of ["SIGINT", "SIGTERM"] as const)
    process.on(name, () => {
      stop ??= name;
      resolve();
    });
});

type ParsedCommand =
  | {
      mode: "tla";
      specFile: string;
      configFile: string;
      viewFile: string | undefined;
      out: string;
    }
  | {
      mode: "lean";
      leanFile: string;
      theorem: string;
      viewFile: string | undefined;
      tactics: boolean;
      out: string;
    };

const sanitizeDirName = (name: string) => name.replace(/[^A-Za-z0-9._-]+/g, "_");

let command: ParsedCommand;
try {
  const args = parseArgs({
    allowPositionals: true,
    options: {
      config: { type: "string" },
      view: { type: "string" },
      out: { type: "string" },
      tactics: { type: "boolean" },
    },
  });
  const flags = args.values;
  const first = args.positionals[0];
  const isLean = first !== undefined && first.endsWith(".lean");
  if (isLean) {
    if (flags.config !== undefined) throw new Error("--config applies only to TLA+ specs.");
    if (args.positionals.length !== 2) throw new Error("Give FILE.lean and THEOREM.");
    const [leanFile, theorem] = args.positionals;
    const out =
      flags.out ??
      path.join(path.dirname(leanFile), `${sanitizeDirName(shortName(theorem))}-proof`);
    command = {
      mode: "lean",
      leanFile,
      theorem,
      viewFile: flags.view,
      tactics: flags.tactics === true,
      out,
    };
  } else {
    if (flags.tactics === true) throw new Error("--tactics applies only to Lean files.");
    if (args.positionals.length !== 1) throw new Error("Give one SPEC.tla.");
    const [specFile] = args.positionals;
    const configFile = flags.config ?? specFile.replace(/\.tla$/, ".cfg");
    const out = flags.out ?? specFile.replace(/\.tla$/, "-chart");
    command = { mode: "tla", specFile, configFile, viewFile: flags.view, out };
  }
} catch (error) {
  console.error(`${messageOf(error)}\n\n${USAGE}`);
  process.exit(2);
}

const codeOf = (error: unknown) =>
  error instanceof Error && "code" in error ? error.code : undefined;

try {
  if (command.mode === "tla" && !fs.existsSync(command.configFile))
    throw new Error(`Cannot find the TLC config ${command.configFile}. Pass --config FILE.`);
  if (
    command.mode === "lean" &&
    !process.env.STATECHART_LEAN_REPLAY &&
    !fs.existsSync(command.leanFile)
  )
    throw new Error(`Cannot find Lean file ${command.leanFile}.`);
  if (command.mode === "lean" && command.viewFile && !fs.existsSync(command.viewFile))
    throw new Error(`Cannot find the view file ${command.viewFile}.`);

  const { out } = command;
  let entries: string[] = [];
  let dest: string;
  try {
    entries = fs.readdirSync(out);
    dest = fs.realpathSync(out);
  } catch (error) {
    if (codeOf(error) !== "ENOENT")
      throw new Error(
        `${out} cannot be the output folder. ${messageOf(error)}. Pass --out with a new folder.`,
        { cause: error },
      );
    if (fs.lstatSync(out, { throwIfNoEntry: false }))
      throw new Error(
        `${out} cannot be the output folder. It is a broken link. Pass --out with a new folder.`,
        { cause: error },
      );
    dest = path.resolve(out);
  }
  if (entries.length)
    throw new Error(
      `${out} is not empty. It has ${entries.sort()[0]}. The command writes only to a new or empty folder. Pass --out with a new folder.`,
    );

  let base = path.dirname(dest);
  while (!fs.existsSync(base)) base = path.dirname(base);
  const stage = fs.mkdtempSync(path.join(base, `.${path.basename(dest)}.statechart-`));
  const done = path.join(stage, "done");
  let tmp: string | undefined;
  let janitor: ChildProcess | undefined;
  let exitCode: number;
  try {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), "statechart-"));
    const runtime = process.versions.deno
      ? [
          "run",
          "--quiet",
          "--no-prompt",
          "--allow-read",
          "--allow-write",
          "--allow-run",
          "--allow-env",
        ]
      : process.execArgv;
    const workerArgs =
      command.mode === "lean"
        ? [
            "lean",
            stage,
            command.leanFile,
            command.theorem,
            command.tactics ? "1" : "0",
            ...(command.viewFile ? [command.viewFile] : []),
          ]
        : [
            "tla",
            stage,
            command.specFile,
            command.configFile,
            ...(command.viewFile ? [command.viewFile] : []),
          ];
    const worker = spawn(
      process.execPath,
      [...runtime, path.join(import.meta.dirname, "worker.ts"), ...workerArgs],
      {
        detached: true,
        stdio: ["ignore", "inherit", "inherit"],
        env: { ...process.env, TMPDIR: tmp, TEMP: tmp, TMP: tmp },
      },
    );
    janitor = spawn(
      process.execPath,
      [...runtime, path.join(import.meta.dirname, "janitor.ts"), String(worker.pid), stage, tmp],
      { detached: true, stdio: ["pipe", "ignore", "ignore"] },
    );
    const toJanitor = janitor.stdin;
    toJanitor?.on("error", () => {});
    const exited = new Promise<number>((resolve) =>
      worker.on("exit", (code) => {
        toJanitor?.write("exited\n");
        resolve(code ?? 2);
      }),
    );
    await Promise.race([stopped, exited]);
    const running = worker.exitCode === null && worker.signalCode === null;
    const groupOutlivesWorker = process.platform !== "win32";
    if (worker.pid !== undefined && (running || groupOutlivesWorker)) await killGroup(worker.pid);
    const verdict = await exited;
    if (stop) {
      console.error(`${stop} stopped the check, so the command wrote nothing.`);
      exitCode = 128 + os.constants.signals[stop];
    } else if (worker.signalCode) {
      console.error(`${worker.signalCode} killed the check, so the command wrote nothing.`);
      exitCode = 2;
    } else if ((verdict === 0 || verdict === 1) && fs.existsSync(done)) {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      try {
        fs.renameSync(done, dest);
      } catch (error) {
        if (codeOf(error) !== "ENOTEMPTY" && codeOf(error) !== "EEXIST") throw error;
        throw new Error(
          `${path.join(out, fs.readdirSync(dest).sort()[0])} appeared while the check ran, so the command wrote nothing. Pass --out with a new folder.`,
          { cause: error },
        );
      }
      process.stdout.write(fs.readFileSync(path.join(dest, "report.md")));
      console.log(`\nWrote ${out}`);
      exitCode = verdict;
    } else exitCode = 2;
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
    if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
    janitor?.kill("SIGKILL");
  }
  process.exit(exitCode);
} catch (error) {
  console.error(messageOf(error));
  process.exit(2);
}



---

## Original file: skills/statechart/scripts/tsconfig.json

{
  "compilerOptions": {
    "noEmit": true,
    "strict": true,
    "allowImportingTsExtensions": true,
    "erasableSyntaxOnly": true,
    "verbatimModuleSyntax": true,
    "module": "nodenext",
    "types": ["node"]
  }
}



---

## Original file: skills/statechart/scripts/worker.ts

import { Buffer } from "node:buffer";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { inspect } from "node:util";
import { checkView } from "./frontends/view.ts";
import { checkLeanView } from "./lean/frontends/view.ts";
import { compileLean } from "./lean/pipeline.ts";
import { extractFacts } from "./lean/run.ts";
import { compile } from "./pipeline.ts";
import { check, messageOf } from "./run.ts";

const [mode, stage, ...rest] = process.argv.slice(2);

try {
  const draft = path.join(stage, "draft");
  let exit: number;

  if (mode === "lean") {
    const [leanFile, theorem, tacticsFlag, viewFile] = rest;
    const view = checkLeanView(
      viewFile ? await import(pathToFileURL(path.resolve(viewFile)).href) : {},
      inspect,
    );
    const facts = await extractFacts({ file: leanFile, theorem });
    const compiled = compileLean(facts, { view, tactics: tacticsFlag === "1" });
    exit = compiled.exit;
    fs.mkdirSync(draft);
    for (const [name, content] of compiled.files) {
      const fd = fs.openSync(path.join(draft, name), "wx");
      try {
        fs.writeSync(fd, Buffer.from(content));
        fs.writeSync(fd, "\n");
      } finally {
        fs.closeSync(fd);
      }
    }
  } else {
    const [specFile, configFile, viewFile] = rest;
    const view = checkView(
      viewFile ? await import(pathToFileURL(path.resolve(viewFile)).href) : {},
      inspect,
    );
    const compiled = compile(await check(specFile, configFile), view);
    exit = compiled.exit;
    fs.mkdirSync(draft);
    for (const [name, parts] of compiled.files) {
      const fd = fs.openSync(path.join(draft, name), "wx");
      try {
        for (const part of parts)
          fs.writeSync(fd, typeof part === "string" ? Buffer.from(part) : part);
        fs.writeSync(fd, "\n");
      } finally {
        fs.closeSync(fd);
      }
    }
  }

  fs.renameSync(draft, path.join(stage, "done"));
  process.exit(exit);
} catch (error) {
  console.error(messageOf(error));
  process.exit(2);
}
