# CodeFlow Map — Copilot Workspace Instructions

## Project Context

This is **CodeFlow Map**, a portable Copilot skill (npm package). It provides **agents** that analyze codebases and map code flows to `.md` files, **workflow skills** for structured development (init → discuss → plan → execute → verify), and **session management** (pause/resume) for extended autonomous execution without context degradation.

There is **no CLI engine** — Copilot agents do all analysis directly by reading source files. Distributed as an npm package with an installer that copies agents + skills into `.github/`.

## Memory Bank Protocol

**On every session start:**
1. Read `/memories/repo/codeflow-map-spec.md` — source of truth for WHAT to build
2. Read `/memories/repo/codeflow-map-tracker.md` — source of truth for WHERE we are
3. Read `/memories/repo/codeflow-map-session-protocol.md` — rules for memory updates
4. Report current phase status, identify next actionable phase
5. Do NOT re-ask decided questions — decisions in spec are locked unless user explicitly reopens

**On every session end or after completing a phase:**
- Update tracker: mark phase DONE/IN_PROGRESS/BLOCKED
- Append session log entry: `session-N: <summary>`
- Note blockers or new decisions in the appropriate memory file

**When spec changes are needed:**
- Update `codeflow-map-spec.md`, add row to DECISIONS table, flag what changed

## Architecture Rules

- Type: Pure Copilot Skill (npm package) — no CLI, no TypeScript engine
- Agents: `agents/*.agent.md` — Copilot-compatible agent definitions with GSD-style YAML frontmatter and XML sections
- Skills: `skills/<name>/SKILL.md` — workflow skills with progressive loading
- Installer: `bin/install.js` — copies agents and skills into project or global `.github/`
- Output: `.copilot-map/` folder at target project root
- Planning artifacts: `.copilot-map/planning/` — PROJECT.md, REQUIREMENTS.md, ROADMAP.md, STATE.md, per-phase CONTEXT/PLAN/SUMMARY/VERIFICATION
- Session handoff: `.continue-here.md` — pause/resume state for cross-session continuity

## Workflow Skills

| Skill | Purpose | Sub-agents |
|-------|---------|------------|
| `codeflow-init` | Project initialization → requirements → roadmap | @codeflow-analyzer |
| `codeflow-discuss` | Phase discussion → locked decisions → CONTEXT.md | None |
| `codeflow-plan` | Phase planning → wave-based task breakdown | @codeflow-planner |
| `codeflow-execute` | Phase execution → fresh context per wave | @codeflow-executor (×N) |
| `codeflow-verify` | Phase verification → 4-level artifact checks | @codeflow-verifier |
| `codeflow-autonomous` | Full loop: discuss→plan→execute→verify per phase | All of the above |
| `codeflow-pause` | Save work state to `.continue-here.md` | None |
| `codeflow-resume` | Restore context from handoff file | Routes to appropriate agent |

### Sub-Agent Orchestration Pattern

Key to handling large codebases without context degradation:
- **Orchestrator stays lean (~15% context)** — reads only STATE.md, ROADMAP.md, frontmatter
- **Each sub-agent gets 100% fresh context** — no accumulated conversation garbage
- **Wave-based parallelization** — independent tasks run in parallel, dependent tasks sequential
- **File paths, not content** — orchestrator passes paths, sub-agents read from disk

## Agents

| Agent | Role |
|-------|------|
| `codeflow-analyzer` | Reads source files directly, builds code flow maps, writes `.copilot-map/` output |
| `codeflow-navigator` | Answers questions about code flows using `.copilot-map/` data |
| `codeflow-debugger` | Traces bugs from log output back to source code |
| `codeflow-knowledge` | Queries code maps for architecture questions |
| `codeflow-updater` | Incrementally refreshes maps after file changes (spawns @codeflow-analyzer) |
| `codeflow-planner` | Creates implementation plans with wave-based parallelization |
| `codeflow-executor` | Executes plans with per-task commits and deviation handling |
| `codeflow-verifier` | 4-level artifact verification (Exists → Substantive → Wired → Data flows) |

## Build & Test

No build step required — this is a pure Copilot skill package (markdown files only).

- `node bin/install.js install` — install agents + skills to current project's `.github/`
- `node bin/install.js install --global` — install globally to `~/.github/`

## Conventions

- Agent files: `agents/<name>.agent.md` with YAML frontmatter (description, tools, model)
- Skill files: `skills/<name>/SKILL.md` with YAML frontmatter (name, description, argument-hint)
- Planning artifacts: `.copilot-map/planning/` with structured markdown
