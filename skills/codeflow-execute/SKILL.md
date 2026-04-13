---
name: codeflow-execute
description: 'Execute all tasks in a phase plan with wave-based parallelization, sub-agent spawning, per-task commits, and fresh context per wave. Use when: building a phase, implementing tasks, running the plan.'
argument-hint: '<phase-number> [--wave N] [--interactive]'
---

# Phase Execution

Execute a phase plan. Tasks run in wave order — independent tasks parallel, dependent tasks sequential. Each wave gets fresh context via sub-agent spawning.

## When to Use
- After a plan is created (`/codeflow-plan`)
- When resuming execution (`--wave N`)
- When building any phase

## Sub-Agent Orchestration

**This is the key feature.** The orchestrator spawns **@codeflow-executor** sub-agents for each wave, giving each one fresh context (no accumulated garbage). With models like Opus 4.6, this means:

```
┌─────────────────────────────────────────────────────────┐
│  ORCHESTRATOR (~15% context)                             │
│  Holds: STATE.md, ROADMAP.md, PLAN.md (metadata only)   │
├─────────────────────────────────────────────────────────┤
│                                                          │
│  Wave 1 → Spawn @codeflow-executor                      │
│           Fresh context: 100% available for tasks        │
│           Tasks: 1.1, 1.2 (parallel)                     │
│           Returns: summary of completed tasks            │
│                                                          │
│  Wave 2 → Spawn @codeflow-executor                      │
│           Fresh context: 100% available for tasks        │
│           Tasks: 2.1 (depends on Wave 1)                 │
│           Returns: summary of completed tasks            │
│                                                          │
│  Wave 3 → Spawn @codeflow-executor                      │
│           ...                                            │
└─────────────────────────────────────────────────────────┘
```

Each sub-agent gets the full context window purely for implementation. No quality degradation.

## Arguments
- `<phase-number>` — Which phase to execute
- `--wave N` — Start from wave N (for resuming)
- `--interactive` — Pause after each wave for review

## Procedure

### Step 1: Load Plan

Read:
- `.copilot-map/planning/{phase_num}-PLAN.md`
- `.copilot-map/planning/{phase_num}-CONTEXT.md`
- `.copilot-map/planning/PROJECT.md`
- `.copilot-map/planning/STATE.md`

Parse wave structure and task list.

### Step 2: Execute Wave by Wave

For each wave:

#### 2a. Pre-flight
- Confirm all dependency waves are complete
- Prepare task context for the sub-agent

#### 2b. Spawn Executor Sub-Agent

Delegate to **@codeflow-executor** with:
- Task definitions for this wave
- Locked decisions from CONTEXT.md
- Relevant source files (only what this wave touches)
- Project conventions from PROJECT.md

The executor:
1. Implements each task exactly as planned
2. Runs verification for each task
3. Creates atomic commit per task: `feat(phase-{N}): {description}`
4. Returns: tasks completed, files modified, any deviations

#### 2c. Process Results
- Update STATE.md with completed tasks
- If executor hit a blocker: assess and decide (auto-fix or ask user)
- If `--interactive`: pause for user review

### Step 3: Deviation Rules

| Situation | Action |
|-----------|--------|
| Bug found | Executor auto-fixes, notes in commit |
| Missing dependency | Executor installs, adds to manifest |
| Broken imports | Executor auto-fixes |
| **New database/service needed** | **STOP — ask user** |
| **Breaks existing API** | **STOP — ask user** |
| Plan step is ambiguous | Re-read CONTEXT.md, then ask user |

### Step 4: Phase Summary

After all waves, create `.copilot-map/planning/{phase_num}-SUMMARY.md`:
- Tasks completed with commit hashes
- Files modified with change descriptions
- Deviations and auto-fixes
- Requirements delivered

Update STATE.md.

> Phase [N] complete. [X] tasks, [Y] waves. Run `/codeflow-verify [N]` to validate.
