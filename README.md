<div align="center">

# CodeFlow Map

**Analyze any codebase. Map every flow. Link every log.**

[![Node.js](https://img.shields.io/badge/Node.js-18%2B-green?logo=node.js)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.3-blue?logo=typescript)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

A portable **Copilot skill** that analyzes codebases in **any language**, maps code flows to `.md` files, links functions to their log statements, and maintains a **MemPalace-inspired session memory bank** — optimized to give **GitHub Copilot** maximum context with minimal tokens.

[Features](#-features) · [Quick Start](#-quick-start) · [CLI](#-cli) · [Memory Bank](#-memory-bank) · [Agents](#-agents) · [Languages](#-supported-languages) · [Security](#-security--privacy)

</div>

---

## ✨ Features

### Code Flow Mapping
Traces every exported/entry-point function through its **full call chain** and generates a per-flow Markdown file with caller → callee tables, file paths, and line numbers.

### Log-to-Function Linking
Detects log statements inside every function (**60+ built-in patterns** for `console.log`, `logger.info`, `Log.d`, `slog.Info`, `printf`, `ALOG*`, etc.) and maps them in a compact table for fast log-based debugging.

### Auto-Discover Project Loggers
Scans for project-local logger utility files (e.g. `logger.ts`, `log_util.py`) and automatically treats their exported functions as log calls.

### Session Memory Bank (MemPalace-Inspired)
Maintains a **session memory bank** at `.copilot-map/memory.db` — inspired by [MemPalace](https://github.com/milla-jovovich/mempalace)'s tiered architecture. Designed for Copilot agents to remember what happened across chat sessions:
- **Sessions**: track start/end/summary of each interaction
- **Memories**: stored as "drawers" organized by **room** (topic) and **wing** (category), with importance scores
- **Entities**: people, projects, tools referenced in sessions
- **Temporal triples**: entity relationships with `valid_from`/`valid_to` — track how knowledge evolves
- **L0-L3 context layers**: wake-up context (~800 tokens) for instant session recall

### Copilot Auto-Integration
Generates `.copilot-map/context.md` (project stats + top flows) and `.github/instructions/codeflow-map.instructions.md` — both **auto-loaded by Copilot**. Every conversation gets your project's architecture, critical flows, and log coverage for free.

### Copilot Agents & Commands
Ships with **5 agents** and **9 slash commands** for deep codebase exploration directly in Copilot chat.

### Multi-Language Support
TypeScript/JavaScript via ts-morph (AST-accurate). Python, Java, Kotlin, C#, Go, C/C++, Android AOSP via regex-based parsing. Extensible to any language.

---

## 🚀 Quick Start

```bash
# Install globally
npm install -g codeflow-map

# Analyze any project
cd your-project
codeflow-map analyze .

# Memory bank
codeflow-map session start
codeflow-map memory add "Refactored auth module" --room architecture
codeflow-map memory wake-up
codeflow-map session end "Auth refactor complete"
```

Or use `npx` without installing:
```bash
npx codeflow-map analyze .
```

### Install as Copilot Skill

```bash
# Install agents + commands into your project
codeflow-map install

# Or install globally for all projects
codeflow-map install --global
```

---

## 💻 CLI

| Command | Description |
|---------|-------------|
| `codeflow-map analyze [dir]` | Full analysis — flows + log maps + Copilot context |
| `codeflow-map clean [dir]` | Delete the `.copilot-map/` folder |
| `codeflow-map memory search <query>` | Search the memory bank |
| `codeflow-map memory add <text> [--room R] [--wing W]` | Add a memory |
| `codeflow-map memory wake-up` | Show wake-up context (L0+L1) |
| `codeflow-map memory stats` | Show memory bank statistics |
| `codeflow-map session list` | List recorded sessions |
| `codeflow-map session start` | Start a new session |
| `codeflow-map session end [summary]` | End the current session |
| `codeflow-map install [--global]` | Install agents/commands as Copilot skill |

---

## 🧠 Memory Bank

The memory bank lives at `.copilot-map/memory.db` — a MemPalace-inspired session store for Copilot agents:

| Table | Contents |
|-------|----------|
| `sessions` | Chat session records with start/end timestamps and summaries |
| `memories` | "Drawers" of knowledge organized by room (topic) and wing (category) with importance scores |
| `entities` | People, projects, tools, and concepts referenced across sessions |
| `triples` | Entity relationships with temporal validity (`valid_from`/`valid_to`) |

### Context Layers

Inspired by [MemPalace](https://github.com/milla-jovovich/mempalace)'s tiered memory architecture:

| Layer | Size | Source | Purpose |
|-------|------|--------|---------|
| **L0** | ~100 tokens | Stats & identity | Project name, session/memory/entity counts, rooms, wings |
| **L1** | ~800 tokens | Top memories | Most important memories grouped by room, plus recent sessions |
| **L2** | on-demand | Filtered queries | Memories filtered by wing and/or room |
| **L3** | unlimited | Text search | Full-text search across all memories |

L0 + L1 are generated via `memory wake-up` for agent session start.

Code analysis output (`.copilot-map/context.md`) is generated separately with project stats and top entry points.

---

## 📁 Output

```
your-project/
├── .copilot-map/
│   ├── index.md                 # Summary table of all flows
│   ├── context.md               # Project stats + top flows (auto-loaded by Copilot)
│   ├── memory.db                # Session memory bank (MemPalace-inspired)
│   ├── flows/
│   │   └── <flow-name>.md      # Per-flow call chain with file:line
│   ├── logs/
│   │   └── <module>.md          # Per-file function → log statement mapping
│   └── config.json              # Generation metadata
└── .github/
    └── instructions/
        └── codeflow-map.instructions.md   # Auto-loaded by Copilot
```

---

## 🤖 Agents

| Agent | Description |
|-------|-------------|
| `codeflow-analyzer` | Run full analysis on a project |
| `codeflow-navigator` | Answer questions about code flow |
| `codeflow-debugger` | Trace log messages back to source functions |
| `codeflow-knowledge` | Query the knowledge store (search, trace, history) |
| `codeflow-updater` | Incremental update after code changes |

### Slash Commands

| Command | Description |
|---------|-------------|
| `/codeflow-analyze` | Run full analysis |
| `/codeflow-trace` | Trace a function's call chain |
| `/codeflow-logs` | Show log-to-function mappings |
| `/codeflow-debug` | Find source of a log message |
| `/codeflow-update` | Incremental refresh |
| `/codeflow-query` | Search the knowledge store |
| `/codeflow-context` | View L0+L1 context layers |
| `/codeflow-stats` | Show knowledge store statistics |
| `/codeflow-session` | Session state management |

---

## ⚙️ Configuration

Create `.copilot-map/config.json` in your project:

```json
{
  "excludePatterns": ["**/test/**", "**/vendor/**"],
  "customLogPatterns": ["myLogger.trace", "appLog.send"],
  "maxDepth": 0
}
```

| Setting | Default | Description |
|---------|---------|-------------|
| `excludePatterns` | `[]` | Glob patterns to exclude from analysis |
| `customLogPatterns` | `[]` | Additional function names to treat as log calls |
| `maxDepth` | `0` | Max call-chain depth (`0` = unlimited) |

---

## 🌐 Supported Languages

| Language | Parser | Accuracy |
|:---------|:-------|:---------|
| TypeScript / JavaScript | ts-morph (full AST) | 🟢 High |
| Python | Regex-based | 🟡 Medium |
| Java / Kotlin | Regex-based | 🟡 Medium |
| C# / .NET | Regex-based | 🟡 Medium |
| Go | Regex-based | 🟡 Medium |
| C / C++ | Regex-based | 🟡 Medium |
| Android (AOSP/AIDL) | Regex-based | 🟡 Medium |
| Other | Regex fallback | 🟠 Basic |

---

## 🔒 Security & Privacy

| Guarantee | Details |
|:----------|:--------|
| **Local processing** | All analysis runs locally via Node.js. No code or results leave your machine. |
| **No telemetry** | Zero usage data, analytics, or diagnostics collected. |
| **No secrets in output** | Output contains only structural metadata — function names, signatures, file paths, line numbers, log text. No variable values, env vars, or credentials. |
| **Gitignored by default** | `.copilot-map/` should be added to `.gitignore` to prevent accidental commits. |
| **No network access** | Zero HTTP requests. No runtime network dependencies. |
| **Scoped file access** | Only reads files within the target directory. |
| **No code execution** | Static analysis only. No evaluated, compiled, or executed code. |

---

## 🛠️ Development

### Prerequisites

- Node.js 18+

### Setup

```bash
git clone <repo-url>
cd codeflow-map
npm install
npm run compile
```

### Build Commands

```bash
npm run compile       # Bundle CLI with esbuild
npm run build         # Compile + type declarations
npm run watch         # Rebuild on file changes
npx tsc --noEmit      # Type-check only
```

### Test Locally

```bash
node dist/cli.js analyze <target-dir>
node dist/cli.js session start
node dist/cli.js memory add "test memory" --room general
node dist/cli.js memory wake-up
node dist/cli.js memory stats
```

---

## 📄 License

[MIT](LICENSE)
