<div align="center">

# CodeFlow Map

**Analyze any codebase. Map every flow. Link every log.**

[![VS Code](https://img.shields.io/badge/VS%20Code-1.85%2B-blue?logo=visual-studio-code)](https://code.visualstudio.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.3-blue?logo=typescript)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

A VS Code extension that analyzes codebases in **any language**, maps code flows to `.md` files, and links functions to their log statements — optimized to give **GitHub Copilot** maximum context with minimal tokens.

[Features](#-features) · [Quick Start](#-quick-start) · [Commands](#-commands) · [Configuration](#%EF%B8%8F-configuration) · [Languages](#-supported-languages) · [Security](#-security--privacy)

</div>

---

## ✨ Features

### Code Flow Mapping
Traces every exported/entry-point function through its **full call chain** and generates a per-flow Markdown file with caller → callee tables, file paths, and line numbers.

### Log-to-Function Linking
Detects log statements inside every function (**60+ built-in patterns** for `console.log`, `logger.info`, `Log.d`, `slog.Info`, `printf`, `ALOG*`, etc.) and maps them in a compact table for fast log-based debugging.

### Auto-Discover Project Loggers
Scans for project-local logger utility files (e.g. `logger.ts`, `log_util.py`) and automatically treats their exported functions as log calls.

### Copilot Auto-Integration
Generates a `.github/instructions/codeflow-map.instructions.md` in your project that **Copilot loads automatically** — no manual file attachment needed. Every Copilot conversation gets your project's architecture, call chains, and log coverage for free.

### Multi-Language Support
TypeScript/JavaScript via ts-morph (AST-accurate). Python, Java, Kotlin, C#, Go, C/C++, Android AOSP via regex-based parsing. Extensible to any language.

---

## 🚀 Quick Start

1. **Install** the extension (F5 for development, or install the `.vsix`)
2. **Open** any project in VS Code
3. **Run** `Ctrl+Shift+P` → `CodeFlow Map: Generate Code Flow Map`
4. **Done** — check `.copilot-map/` for maps, and Copilot already has context via auto-generated instructions

---

## 🎯 Commands

Open the Command Palette (`Ctrl+Shift+P` / `Cmd+Shift+P`):

| Command | Description |
|---------|-------------|
| `CodeFlow Map: Generate Code Flow Map` | Full analysis — flows + log maps + Copilot instructions |
| `CodeFlow Map: Generate Flows Only` | Call-chain flows only |
| `CodeFlow Map: Generate Log Map Only` | Function → log mapping only |
| `CodeFlow Map: Clean Generated Files` | Delete the `.copilot-map/` folder |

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
│   └── config.json              # Generation metadata
└── .github/
    └── instructions/
        └── codeflow-map.instructions.md   # Auto-loaded by Copilot
```

> **Copilot picks up `.github/instructions/codeflow-map.instructions.md` automatically.** It embeds entry points, key call chains, and log coverage inline — so every Copilot conversation has full project context without manual attachment.

---

## ⚙️ Configuration

Settings available under **Settings → Extensions → CodeFlow Map**:

| Setting | Default | Description |
|---------|---------|-------------|
| `codeflowMap.excludePatterns` | `["**/node_modules/**", "**/dist/**", ...]` | Glob patterns to exclude from analysis |
| `codeflowMap.customLogPatterns` | `[]` | Additional function names to treat as log calls (e.g. `["myLogger.trace"]`) |
| `codeflowMap.maxDepth` | `0` | Max call-chain depth (`0` = unlimited) |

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
| **Local processing** | All analysis runs inside the VS Code extension host. No code or results leave your machine. |
| **No telemetry** | Zero usage data, analytics, or diagnostics collected. |
| **No secrets in output** | Output contains only structural metadata — function names, signatures, file paths, line numbers, log text. No variable values, env vars, or credentials. |
| **Gitignored by default** | `.copilot-map/` is added to `.gitignore` to prevent accidental commits. |
| **No network access** | Zero HTTP requests. No runtime network dependencies. |
| **Scoped file access** | Only reads files within the open workspace folder. |
| **No code execution** | Static analysis only. No evaluated, compiled, or executed code. |

---

## 🛠️ Development

### Prerequisites

- Node.js 18+
- VS Code 1.85+

### Setup

```bash
git clone <repo-url>
cd codeflow-map
npm install
npm run compile
```

### Run & Debug

Press **F5** in VS Code to launch the Extension Development Host.

### Build Commands

```bash
npm run compile       # One-time build
npm run watch         # Rebuild on file changes
npm run package       # Package as .vsix
npx tsc --noEmit      # Type-check only
```

### Install Locally

```bash
npm run package
code --install-extension codeflow-map-0.1.0.vsix
```

---

## 📄 License

[MIT](LICENSE)
