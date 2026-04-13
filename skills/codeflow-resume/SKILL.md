---
name: codeflow-resume
description: 'Resume work from previous session with full context restoration. Reads .continue-here.md handoff and routes to the correct next action. Use when: starting a new session, after /clear, picking up paused work.'
---

# Resume Work — Session Restoration

Restore complete project context and resume work seamlessly from a previous session.

## Process

### Step 1: Check for Handoff

Look for context restoration sources in priority order:
1. `.continue-here.md` at project root (explicit pause handoff)
2. `.copilot-map/planning/STATE.md` (general project state)

If neither exists, tell the user:
```
No previous session found. Use /codeflow-init to start a new project, or /codeflow-analyze to map an existing codebase.
```

### Step 2: Load Context

**If `.continue-here.md` exists:**
- Read the handoff file completely
- Extract: current phase, wave, last task, remaining work, blockers
- Read the referenced PLAN.md for full task context
- Read CONTEXT.md for active decisions

**If only STATE.md exists:**
- Read STATE.md for last session entry
- Read ROADMAP.md for phase structure
- Detect incomplete work: PLAN.md exists but no SUMMARY.md → execution incomplete

### Step 3: Present Status

Show the user a clear status:

```
## Project Status

**Phase {N}: {name}** — {status}
- Completed: {X}/{Y} tasks
- Last session: {timestamp} — {summary}

### What's Next
{description of the exact next action}
```

### Step 4: Route to Next Action

Based on detected state:

| State | Action |
|-------|--------|
| Phase has CONTEXT.md but no PLAN.md | Suggest `/codeflow-plan {N}` |
| Phase has PLAN.md but no SUMMARY.md | Suggest `/codeflow-execute {N}` — with continuation context |
| Phase has SUMMARY.md but no VERIFICATION.md | Suggest `/codeflow-verify {N}` |
| Phase is fully verified | Suggest next phase or `/codeflow-discuss {N+1}` |
| Handoff has blockers | Present blockers, ask user for resolution |

### Step 5: Update State

- Update STATE.md: `session-{N}: Resumed from .continue-here.md`
- Delete `.continue-here.md` after successful context restoration (it's now stale)

### Step 6: Offer Continuation

If the next action is execution with partially completed work, pass continuation context to the executor:
```
Completed tasks: {list with commit hashes}
Resume from: {next task name}
```

This ensures the executor doesn't redo already-committed work.
