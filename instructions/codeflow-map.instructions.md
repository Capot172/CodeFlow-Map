---
applyTo: "**"
description: "CodeFlow Map — Copilot instructions for using code flow maps, log mappings, and planning artifacts. Auto-loaded by Copilot on every conversation."
---

# CodeFlow Map — Copilot Context

This project uses **CodeFlow Map** for code flow analysis and structured development. When answering questions about this codebase, always check `.copilot-map/` first for pre-computed context.

## How to Use Code Maps

Before analyzing source code directly, check these files:

| File | What It Contains | When to Read |
|------|-----------------|--------------|
| `.copilot-map/index.md` | All entry points, call chains, log coverage summary | Any architecture or "how does X work" question |
| `.copilot-map/flows/<name>.md` | Per-flow caller→callee chain with file:line | Tracing a specific call path |
| `.copilot-map/logs/<file>.md` | Per-file function→log statement mapping | Debugging, finding where a log comes from |
| `.copilot-map/config.json` | Analysis metadata (timestamp, stats) | Checking if maps are current |
| `.copilot-map/planning/ROADMAP.md` | Log coverage improvement plan | Planning logging work |
| `.copilot-map/planning/STATE.md` | Current progress and session history | Understanding project state |

## Rules for Copilot

1. **Check maps before searching** — If `.copilot-map/index.md` exists, read it before doing broad file searches. It has the architecture pre-mapped.
2. **Use log mappings for debugging** — When tracing an error or log message, check `.copilot-map/logs/` first. It maps every log statement to its function and file:line.
3. **Follow call chains** — When asked "how does X get called?", read the relevant flow file in `.copilot-map/flows/` instead of manually tracing imports.
4. **Respect planning state** — If `.copilot-map/planning/STATE.md` exists, read it to understand what phase the project is in before suggesting changes.
5. **Reference with precision** — When citing code from maps, include file:line references so the user can navigate directly.

## Available Agents

These agents are installed and available for invocation:

- `@codeflow-analyzer` — Analyze codebase, build code flow maps, generate log mapping roadmap
- `@codeflow-navigator` — Answer questions about code flows and call chains
- `@codeflow-debugger` — Trace bugs from log output back to source code
- `@codeflow-knowledge` — Query code maps for architecture questions
- `@codeflow-feature` — Add features using existing code maps

## Available Skills

- `/codeflow-init` — Initialize project with requirements and roadmap
- `/codeflow-discuss` — Shape a phase with design decisions
- `/codeflow-plan` — Create task breakdown with wave-based parallelization
- `/codeflow-execute` — Build a phase with sub-agent spawning
- `/codeflow-verify` — Verify phase delivered what it promised
- `/codeflow-autonomous` — Run full workflow hands-off
- `/codeflow-feature` — Add a feature to an existing codebase
- `/codeflow-pause` / `/codeflow-resume` — Session management
