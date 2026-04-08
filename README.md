<div align="center">

# CodeFlow Map

**Analyze any codebase. Map every flow. Link every log.**

[![Node.js](https://img.shields.io/badge/Node.js-18%2B-green?logo=node.js)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.3-blue?logo=typescript)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

A portable **Copilot skill** that analyzes codebases in **any language**, maps code flows to `.md` files, links functions to their log statements, and builds a **temporal knowledge store** — optimized to give **GitHub Copilot** maximum context with minimal tokens.

[Features](#-features) · [Quick Start](#-quick-start) · [CLI](#-cli) · [Knowledge Store](#-knowledge-store) · [Agents](#-agents) · [Languages](#-supported-languages) · [Security](#-security--privacy)

</div>

---

## ✨ Features

### Code Flow Mapping
Traces every exported/entry-point function through its **full call chain** and generates a per-flow Markdown file with caller → callee tables, file paths, and line numbers.

### Log-to-Function Linking
Detects log statements inside every function (**60+ built-in patterns** for `console.log`, `logger.info`, `Log.d`, `slog.Info`, `printf`, `ALOG*`, etc.) and maps them in a compact table for fast log-based debugging.

### Auto-Discover Project Loggers
Scans for project-local logger utility files (e.g. `logger.ts`, `log_util.py`) and automatically treats their exported functions as log calls.

### Knowledge Store (SQLite + Markdown Hybrid)
Builds a **temporal knowledge graph** of your codebase — functions, call edges, log statements, module dependencies, and derived facts — all in a local SQLite database. Supports:
- **Temporal tracking**: call edges have `valid_from`/`valid_to` — see how architecture evolves over time
- **L0-L3 context layers**: auto-generated Markdown summaries (~800 tokens) that Copilot loads instantly
- **Incremental analysis**: hash-based dedup skips unchanged files on re-run
- **Query API**: search functions, trace call chains, find log sources, view history

### Copilot Auto-Integration
Generates `.copilot-map/context.md` (L0+L1 layers) and `.github/instructions/codeflow-map.instructions.md` — both **auto-loaded by Copilot**. Every conversation gets your project's architecture, critical flows, and log coverage for free.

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

# Query the knowledge store
codeflow-map query "main" trace .
codeflow-map stats .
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
| `codeflow-map analyze [dir]` | Full analysis — flows + log maps + knowledge store + Copilot context |
| `codeflow-map clean [dir]` | Delete the `.copilot-map/` folder |
| `codeflow-map query <term> <type> [dir]` | Query the knowledge store |
| `codeflow-map context [dir]` | Output the L0+L1 context stack |
| `codeflow-map stats [dir]` | Show knowledge store statistics |
| `codeflow-map install [--global]` | Install agents/commands as Copilot skill |

### Query Types

| Type | Example | Description |
|------|---------|-------------|
| `search` | `query "parsePlan" search` | Find functions by name |
| `trace` | `query "main" trace` | Full call chain from a function |
| `log-search` | `query "connection failed" log-search` | Find function that emits a log message |
| `history` | `query "main" history` | Temporal facts about a function |
| `module` | `query "src/core" module` | Module/file detail |
| `hotspots` | `query "_" hotspots` | Complexity hotspots |

---

## 🧠 Knowledge Store

Every analysis builds a SQLite knowledge store at `.copilot-map/knowledge.db`:

| Table | Contents |
|-------|----------|
| `functions` | Every function with file, line, signature, entry-point status, parser confidence, timestamps |
| `calls` | Call edges with temporal validity (`valid_from`/`valid_to`) |
| `logs` | Log statements linked to their owning functions |
| `facts` | Derived knowledge: module membership, dependencies, log density, call patterns |
| `flows` | Resolved entry-point → leaf call chains |
| `files` | File hashes for incremental skip-unchanged |

### Context Layers

Inspired by [MemPalace](https://github.com/milla-jovovich/mempalace)'s tiered memory architecture:

| Layer | Size | Source | Purpose |
|-------|------|--------|---------|
| **L0** | ~100 tokens | Stats & identity | Project name, file/function counts, languages |
| **L1** | ~800 tokens | Top entry points | Critical flows, call density, module dependencies |
| **L2** | on-demand | Module/file queries | Detailed function table, call graph, log statements |
| **L3** | unlimited | Full search | Trace chains, log-search, temporal history, hotspots |

L0 + L1 are auto-written to `.copilot-map/context.md` for Copilot to read.

---

## 📁 Output

```
your-project/
├── .copilot-map/
│   ├── index.md                 # Summary table of all flows
│   ├── context.md               # L0+L1 context (~800 tokens, auto-loaded by Copilot)
│   ├── knowledge.db             # SQLite knowledge store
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
node dist/cli.js query "main" trace <target-dir>
node dist/cli.js stats <target-dir>
```

---

## 📄 License

[MIT](LICENSE)
