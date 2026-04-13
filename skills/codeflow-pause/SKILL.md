---
name: codeflow-pause
description: 'Save complete work state to .continue-here.md for cross-session continuity. Use when: stopping mid-phase, context getting heavy, need to hand off to new session, hitting length limits.'
argument-hint: '[optional reason for pausing]'
---

# Pause Work — Session Handoff

Save execution state so a new session can resume exactly where you left off.

## When To Use

- Context window is getting heavy (quality degradation, vague responses)
- Stopping mid-phase for any reason
- Before `/clear` to preserve state
- When the session is approaching length limits

## Process

### Step 1: Gather State

Read the current state from:
- `.copilot-map/planning/STATE.md` — overall progress
- `.copilot-map/planning/ROADMAP.md` — phase structure
- Current phase's PLAN.md — task list
- Current phase's SUMMARY.md — if partially written

### Step 2: Detect Current Position

Determine:
- Which phase is active
- Which wave within the phase
- Which task within the wave (last completed, next pending)
- Any in-progress work not yet committed

### Step 3: Write Handoff File

Create `.continue-here.md` at project root:

```markdown
# CodeFlow Map — Continue Here

> Generated: {ISO timestamp}
> Reason: {user reason or "session limit"}

## Current Position
- **Phase**: {N} — {phase name}
- **Wave**: {W} of {total}
- **Last completed task**: {task name} (commit: {hash})
- **Next task**: {task name}

## Completed Work
| Task | Wave | Commit | Status |
|---|---|---|---|

## Remaining Work
| Task | Wave | Files | Notes |
|---|---|---|---|

## Active Decisions
{list any D-XX decisions from CONTEXT.md that affect remaining work}

## Blockers
{any issues that need resolution before continuing}

## Resume Command
Use `/codeflow-resume` in a new session to pick up from here.
```

### Step 4: Update STATE.md

Add a session log entry:
```
session-{N}: Paused at wave {W} task {T}. Reason: {reason}. Handoff written to .continue-here.md
```

### Step 5: Git commit (if appropriate)

If there are uncommitted changes:
- Stage and commit with message: `wip: pause at phase {N} wave {W}`
- Include `.continue-here.md` in the commit

### Step 6: Confirm

Tell the user:
```
Work state saved to .continue-here.md
Resume in a new session with /codeflow-resume
```
