<div align="center">

# CodeFlow Map

**Map every code flow. Trace every log. Build autonomously.**

[![Node.js](https://img.shields.io/badge/Node.js-18%2B-green?logo=node.js)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

A portable **GitHub Copilot skill** — agents that analyze codebases and map code flows to `.md` files, workflow skills for structured development (init → discuss → plan → execute → verify), and session management for extended autonomous execution without context degradation.

**No CLI engine. No runtime. Copilot does the work.**

[Features](#-features) · [Quick Start](#-quick-start) · [Agents](#-agents) · [Workflow](#-workflow-skills) · [Session Management](#-session-management) · [Security](#-security--privacy)

</div>

---

## ✨ Features

### Code Flow Mapping (via @codeflow-analyzer)
The `@codeflow-analyzer` agent reads your source files directly, traces call chains, detects log statements, and writes `.copilot-map/` output — all within Copilot. No CLI, no build step, no external tools.

### Structured Development Workflow
Full project lifecycle management through workflow skills:
- **Init** — gather requirements, create roadmap with phased execution
- **Discuss** — shape each phase with locked design decisions
- **Plan** — wave-based task breakdown with parallelization
- **Execute** — sub-agent spawning for fresh context per wave
- **Verify** — 4-level artifact checking (Exists → Substantive → Wired → Data flows)

### Autonomous Execution
Run the full workflow across all phases in a single Copilot request. The orchestrator stays lean (~15% context) while spawning fresh sub-agents per wave — quality stays consistent from first phase to last.

### Session Management
Pause work at any point, resume in a new session. State is saved to `.continue-here.md` with full context for seamless handoff.

### Copilot Auto-Integration
Generates `.copilot-map/index.md` and `.github/instructions/codeflow-map.instructions.md` — both auto-loaded by Copilot. Every conversation gets your project's architecture for free.

---

## 🚀 Quick Start

### 1. Install

```bash
# Install the package
npm install codeflow-map

# Install agents + skills into your project
npx codeflow-map install
```

This copies agents and skills into `.github/` where Copilot picks them up automatically.

### 2. Analyze Your Codebase

In Copilot Chat, invoke the analyzer agent:

```
@codeflow-analyzer Analyze this project and generate code flow maps
```

The agent reads your source files, builds call graphs, detects log statements, and writes `.copilot-map/` output.

### 3. Use the Workflow

```
/codeflow-init          # Initialize project with requirements + roadmap
/codeflow-discuss 1     # Shape Phase 1 with design decisions
/codeflow-plan 1        # Create task breakdown with waves
/codeflow-execute 1     # Build Phase 1 with sub-agent spawning
/codeflow-verify 1      # Verify Phase 1 delivered what it promised
/codeflow-autonomous    # Or run everything hands-off
```

### 4. Global Install (Optional)

```bash
npx codeflow-map install --global
```

Installs agents + skills to `~/.github/` so they're available in every project.

---

## 🤖 Agents

| Agent | Role | Tools |
|-------|------|-------|
| `@codeflow-analyzer` | Scan codebase, build code flow maps, write `.copilot-map/` output | read, edit, execute, search |
| `@codeflow-navigator` | Answer questions about code flows using map data | read, search |
| `@codeflow-debugger` | Trace bugs from log output back to source code | read, search, execute |
| `@codeflow-knowledge` | Query code maps for architecture questions | read, search |
| `@codeflow-updater` | Incrementally refresh maps after file changes | read, edit, search, agent |
| `@codeflow-planner` | Create implementation plans with wave-based parallelization | read, edit, search |
| `@codeflow-executor` | Execute plans with per-task commits and deviation handling | read, edit, execute, search |
| `@codeflow-verifier` | 4-level artifact verification and anti-pattern scanning | read, search, execute |

---

## 🔄 Workflow Skills

| Skill | Purpose | Sub-agents |
|-------|---------|------------|
| `/codeflow-init` | Project initialization → requirements → roadmap | @codeflow-analyzer |
| `/codeflow-discuss` | Phase discussion → locked decisions → CONTEXT.md | None |
| `/codeflow-plan` | Phase planning → wave-based task breakdown | @codeflow-planner |
| `/codeflow-execute` | Phase execution → fresh context per wave | @codeflow-executor (×N) |
| `/codeflow-verify` | Phase verification → 4-level artifact checks | @codeflow-verifier |
| `/codeflow-autonomous` | Full loop: discuss→plan→execute→verify per phase | All of the above |
| `/codeflow-pause` | Save work state to `.continue-here.md` | None |
| `/codeflow-resume` | Restore context from handoff file | Routes to next action |

### Sub-Agent Orchestration

The key to extended execution without context degradation:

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

Each sub-agent gets the full context window purely for implementation. No quality degradation across waves or phases.

---

## ⏸️ Session Management

### Pause
```
/codeflow-pause
```
Saves current position, completed work, remaining tasks, and blockers to `.continue-here.md`. Commits WIP changes.

### Resume
```
/codeflow-resume
```
Reads `.continue-here.md`, restores context, and routes to the correct next action.

---

## 📁 Output

```
your-project/
├── .copilot-map/
│   ├── index.md                 # Summary table of all flows
│   ├── flows/
│   │   └── <flow-name>.md      # Per-flow call chain with file:line
│   ├── logs/
│   │   └── <module>.md          # Per-file function → log statement mapping
│   ├── config.json              # Generation metadata
│   └── planning/                # Workflow artifacts
│       ├── PROJECT.md
│       ├── REQUIREMENTS.md
│       ├── ROADMAP.md
│       ├── STATE.md
│       └── {N}-CONTEXT/PLAN/SUMMARY/VERIFICATION.md
└── .github/
    ├── agents/                  # Installed agents
    ├── skills/                  # Installed skills
    └── instructions/
        └── codeflow-map.instructions.md   # Auto-loaded by Copilot
```

---

## 🔒 Security & Privacy

| Guarantee | Details |
|:----------|:--------|
| **Local processing** | All analysis runs inside Copilot. No external services. |
| **No telemetry** | Zero usage data, analytics, or diagnostics collected. |
| **No secrets in output** | Output contains only structural metadata — function names, file paths, line numbers, log text. |
| **Gitignored by default** | Installer adds `.copilot-map/` to `.gitignore`. |
| **No network access** | Zero HTTP requests. No runtime dependencies. |

---

## 📄 License

[MIT](LICENSE)
