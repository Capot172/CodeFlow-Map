# CodeFlow Map — Copilot Workspace Instructions

## Project Context

This is **CodeFlow Map**, a portable Copilot skill (TypeScript). It analyzes codebases in any language, maps code flows to `.md` files, and links functions to their log statements — optimized for Copilot AI context (max info, min tokens). Distributed as an npm package with CLI + agent/command `.md` files.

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

- Type: Copilot Skill (npm package), TypeScript, bundled with esbuild
- Core engine: `src/core/` — fully portable, zero vscode dependency
- CLI entry: `src/cli.ts` — `npx codeflow-map analyze .`
- Agents: `agents/*.md` — Copilot-compatible agent definitions with YAML frontmatter
- Commands: `commands/codeflow/*.md` — slash command prompts
- Installer: `bin/install.js` — copies agents/commands into project or global Copilot config
- Output: `.copilot-map/` folder at target project root
- Memory backend: SQLite + .md hybrid (Phase 3)
- Parsing: ts-morph for TS/JS, regex fallback for other languages
- Call-chain: full recursive until leaf functions
- Log detection: standard logging patterns + auto-discover project-local logger utilities
- Incremental: file-hash based, skip unchanged files on re-run

## Code Style

- TypeScript strict mode
- Use async/await, no callbacks
- Prefer functional patterns for data transforms, classes for stateful services
- No `any` types — use `unknown` + type guards at boundaries
- Error handling only at system boundaries (file I/O, parsing)

## Build & Test

- `npm run compile` — bundle CLI with esbuild
- `npm run build` — compile + type declarations
- `npm run watch` — build in watch mode
- `npm run test` — run tests
- `node dist/cli.js analyze <dir>` — test analysis

## Conventions

- Parser implementations go in `src/core/parsers/<language>.ts`
- Each parser implements a common `ILanguageParser` interface
- Output emitters go in `src/core/emitters/`
- Keep log pattern definitions in `src/core/patterns/` as data, not hardcoded in logic
- Agent files use YAML frontmatter: name, description, tools
- Commands use YAML frontmatter: name, description
