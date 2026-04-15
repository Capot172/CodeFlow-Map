<div align="center">

# CodeFlow Map

**Map every code flow. Trace every log. Build autonomously.**

[![Node.js](https://img.shields.io/badge/Node.js-18%2B-green?logo=node.js)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

A portable **GitHub Copilot skill** — agents that analyze codebases and map code flows to `.md` files, workflow skills for structured development (init → discuss → plan → execute → verify), and session management for extended autonomous execution without context degradation.

**No CLI engine. No runtime. Copilot does the work.**

[Install](#install) · [Agents](#agents) · [Workflow](#workflow) · [Feature Development](#feature-development) · [Session Management](#session-management)

</div>

---

## Install

```bash
npm link
```

Then in any project:

```bash
cd your-project
codeflow-map install
```

That's it. Agents, skills, and Copilot instructions are copied into `.github/` — Copilot picks them up automatically and knows to reference `.copilot-map/` data in every conversation.

For all projects at once:

```bash
codeflow-map install --global
```

Installs to `~/.github/` — available everywhere.

### What Gets Installed

```
your-project/.github/
├── agents/
│   ├── codeflow-analyzer.agent.md
│   ├── codeflow-planner.agent.md
│   ├── codeflow-executor.agent.md
│   ├── codeflow-verifier.agent.md
│   ├── codeflow-updater.agent.md
│   ├── codeflow-feature.agent.md
│   ├── codeflow-navigator.agent.md
│   ├── codeflow-debugger.agent.md
│   └── codeflow-knowledge.agent.md
├── instructions/
│   └── codeflow-map.instructions.md   ← Copilot auto-loads this
└── skills/
    ├── codeflow-init/SKILL.md
    ├── codeflow-discuss/SKILL.md
    ├── codeflow-plan/SKILL.md
    ├── codeflow-execute/SKILL.md
    ├── codeflow-verify/SKILL.md
    ├── codeflow-autonomous/SKILL.md
    ├── codeflow-pause/SKILL.md
    ├── codeflow-resume/SKILL.md
    └── codeflow-feature/SKILL.md
```

The instructions file tells Copilot to check `.copilot-map/` for pre-computed code maps, log mappings, and planning state before doing broad searches. After running `@codeflow-analyzer`, the instructions are enriched with project-specific analysis results.

---

## Agents

9 agents, each a Copilot-native `.agent.md` file. Invoke with `@agent-name` in Copilot Chat.

### Workflow Agents (used by skills)

| Agent | What It Does |
|-------|-------------|
| `@codeflow-analyzer` | Scans source files, builds call graphs, detects logs, writes `.copilot-map/` output, generates log mapping roadmap |
| `@codeflow-planner` | Creates implementation plans with wave-based task breakdown |
| `@codeflow-executor` | Executes plans with per-task commits and deviation handling |
| `@codeflow-verifier` | 4-level artifact verification (Exists → Substantive → Wired → Data flows) |
| `@codeflow-updater` | Incrementally refreshes maps after file changes |
| `@codeflow-feature` | Develops features on analyzed codebases using code flow maps |

### Standalone Agents (direct invocation)

| Agent | What It Does |
|-------|-------------|
| `@codeflow-navigator` | Answers questions about code flows and call chains |
| `@codeflow-debugger` | Traces bugs from log output back to source code |
| `@codeflow-knowledge` | Queries code maps for architecture questions |

---

## Workflow

Full project lifecycle: **init → discuss → plan → execute → verify**.

### 1. Initialize

```
/codeflow-init
```

Gathers context about your project (adaptive — skips what it can infer from existing code), then creates:
- `PROJECT.md` — vision, stack, architecture, decisions
- `REQUIREMENTS.md` — scoped v1 vs future vs out-of-scope
- `ROADMAP.md` — phased execution plan
- `STATE.md` — session tracking

### 2. Discuss

```
/codeflow-discuss 1
```

Shapes Phase 1 before planning. Surfaces gray areas, captures your design decisions as locked choices in `CONTEXT.md`. The planner and executor respect these — you get what you actually want.

### 3. Plan

```
/codeflow-plan 1
```

Spawns `@codeflow-planner` to create a task breakdown with wave-based parallelization. Independent tasks run in parallel, dependent tasks sequential.

### 4. Execute

```
/codeflow-execute 1
```

Spawns `@codeflow-executor` sub-agents per wave. Each gets 100% fresh context — no quality degradation across waves.

```
┌─────────────────────────────────────────────────────────┐
│  ORCHESTRATOR (~15% context)                             │
│  Holds: STATE.md, ROADMAP.md, PLAN.md (metadata only)   │
├─────────────────────────────────────────────────────────┤
│  Wave 1 → @codeflow-executor (100% fresh context)       │
│  Wave 2 → @codeflow-executor (100% fresh context)       │
│  Wave 3 → @codeflow-executor (100% fresh context)       │
└─────────────────────────────────────────────────────────┘
```

### 5. Verify

```
/codeflow-verify 1
```

Spawns `@codeflow-verifier` for systematic checks:
- **Artifacts**: File exists → Not a stub → Imported and used → Connected to real data
- **Requirements**: Every REQ-XX traceable to completed work
- **Anti-patterns**: TODO, FIXME, HACK, placeholder returns

### 6. Autonomous (Optional)

```
/codeflow-autonomous
```

Runs the full loop (discuss → plan → execute → verify) for every remaining phase. One Copilot request, walk away.

---

## Feature Development

Add features to an already-analyzed codebase without full re-initialization:

```
/codeflow-feature add dark mode support
```

Reads `.copilot-map/` to understand existing architecture, scopes the feature, plans, and builds it.

| Flag | Effect |
|------|--------|
| `--discuss` | Interactive discussion to scope decisions first |
| `--research` | Investigate existing patterns before planning |
| `--quick` | Minimal overhead — plan inline, execute immediately |

---

## Session Management

### Pause

```
/codeflow-pause
```

Saves current position, completed work, remaining tasks, and blockers to `.continue-here.md`.

### Resume

```
/codeflow-resume
```

Reads `.continue-here.md`, restores context, routes to the correct next action.

---

## Output

All output goes to `.copilot-map/` at project root (auto-added to `.gitignore`):

```
.copilot-map/
├── index.md              # Summary of all flows
├── flows/
│   └── <flow-name>.md    # Per-flow call chain with file:line
├── logs/
│   └── <module>.md       # Function → log statement mapping
├── config.json           # Generation metadata
└── planning/
    ├── ROADMAP.md         # Log coverage improvement plan (auto-generated by analyzer)
    ├── STATE.md           # Analysis summary + session history
    ├── PROJECT.md
    ├── REQUIREMENTS.md
    └── {N}-CONTEXT/PLAN/SUMMARY/VERIFICATION.md
```

The analyzer also updates `.github/instructions/codeflow-map.instructions.md` with project-specific analysis results (entry points, call chains, log coverage), so Copilot has your architecture context in every conversation.

---

## Security & Privacy

- **Local only** — all analysis runs inside Copilot. No external services.
- **No telemetry** — zero data collection.
- **No secrets in output** — only structural metadata (function names, file paths, line numbers).
- **Gitignored by default** — installer adds `.copilot-map/` to `.gitignore`.
- **No network access** — zero HTTP requests, zero runtime dependencies.

---

## License

[MIT](LICENSE)
