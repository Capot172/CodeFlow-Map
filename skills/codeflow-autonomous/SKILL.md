---
name: codeflow-autonomous
description: 'Run all remaining phases autonomously — discuss → plan → execute → verify per phase. One Copilot request for extended execution. Spawns sub-agents per wave for fresh context. Use when: building everything, autonomous mode, hands-off execution.'
argument-hint: '[--from N] [--to N] [--only N] [--interactive]'
---

# Autonomous Execution

Run the full workflow across all remaining phases in a single Copilot request. Start it and walk away.

## When to Use
- Building an entire project or milestone
- Running multiple phases without manual intervention
- Extended hands-off execution

## How It Works

```
┌─────────────────────────────────────────────────────────┐
│  FOR EACH PHASE                                          │
│                                                          │
│  DISCUSS ─→ PLAN ─→ EXECUTE ─→ VERIFY                   │
│  (auto)     (@planner)  (@executor ×N)  (@verifier)     │
│                                                          │
│  Each executor gets fresh context.                       │
│  Orchestrator stays under 15% context.                   │
│  Quality stays high across all phases.                   │
└─────────────────────────────────────────────────────────┘
```

## Arguments
- `--from N` — Start from phase N (default: first incomplete)
- `--to N` — Stop after phase N (default: last phase)
- `--only N` — Run only phase N
- `--interactive` — Pause after each phase for review

## Procedure

### Step 1: Load State

Read `.copilot-map/planning/STATE.md` and `ROADMAP.md`.
Determine which phases remain. Report plan to user.

### Step 2: Phase Loop

For each phase in range:

#### 2a. Discuss (Auto Mode)
- Read phase goal and requirements
- Analyze existing codebase patterns for default decisions
- Write `{phase_num}-CONTEXT.md` with auto-selected defaults
- **Pause only if:** no safe default exists (new external service, breaking API)

#### 2b. Plan
- Spawn **@codeflow-planner** with context
- Self-verify: all requirements covered, no scope reduction
- Write `{phase_num}-PLAN.md`

#### 2c. Execute
- For each wave: spawn **@codeflow-executor** sub-agent
- Each executor gets fresh context (100% for implementation)
- Auto-fix minor issues (bugs, imports, deps)
- **Stop only for:** architectural changes affecting other phases

#### 2d. Verify
- Spawn **@codeflow-verifier**
- If GAPS with auto-fixable issues → fix + re-verify (max 2 retries)
- If unfixable gaps → log and continue
- Write `{phase_num}-VERIFICATION.md`

#### 2e. Update
- Mark phase complete in STATE.md
- Spawn **@codeflow-updater** to refresh code maps for changed files
- If `--interactive` → pause for user review

### Step 3: Completion Report

Create `.copilot-map/planning/COMPLETION.md`:
```markdown
# Completion Report

## Phases
| Phase | Status | Tasks | Gaps |
|-------|--------|-------|------|
| 1     | ✅     | 5/5   | 0    |
| 2     | ⚠️     | 4/5   | 1    |

## Outstanding Gaps
- [if any]

## Requirements Coverage
- Delivered: [N]/[total]
```

### Pause Rules

Autonomous mode pauses **only** for:
1. Architectural decisions (new database, breaking API, new external dep)
2. Unfixable verification gaps after 2 retries
3. `--interactive` mode after each phase

Everything else proceeds: gray areas use codebase defaults, bugs auto-fix, imports auto-resolve.

### Context Management

- Orchestrator: ~15% context (STATE.md, ROADMAP.md, current phase metadata)
- Each sub-agent: 100% fresh context for its work
- No accumulated garbage across phases
- Quality stays consistent from first to last phase
