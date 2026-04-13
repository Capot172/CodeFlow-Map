---
name: codeflow-verify
description: 'Validate that a phase achieved its goals — checks artifacts, wiring, data flow, requirements coverage, and anti-patterns. Use when: after execution, checking quality, validating deliverables.'
argument-hint: '<phase-number>'
---

# Phase Verification

Verify a phase delivered what it promised. **Task completion ≠ goal achievement.**

## When to Use
- After executing a phase (`/codeflow-execute`)
- Re-verifying after fixes
- Auditing phase quality

## Sub-Agent Orchestration

Spawns **@codeflow-verifier** for systematic verification, then presents results.

## Procedure

### Step 1: Load Context

Read:
- `.copilot-map/planning/ROADMAP.md` — phase goal and success criteria
- `.copilot-map/planning/{phase_num}-PLAN.md` — what was planned
- `.copilot-map/planning/{phase_num}-SUMMARY.md` — what was done
- `.copilot-map/planning/{phase_num}-CONTEXT.md` — locked decisions
- `.copilot-map/planning/REQUIREMENTS.md`

If previous `{phase_num}-VERIFICATION.md` exists → **re-verification mode**.

### Step 2: Spawn Verifier Sub-Agent

Delegate to **@codeflow-verifier** with phase context. The verifier checks:

#### Truths (Observable Behaviors)
Does the feature actually work? Not just "code exists" but "behavior is correct."

#### Artifacts (4-Level Check)
| Level | Check | Fail Status |
|-------|-------|-------------|
| 1. Exists? | File in codebase | MISSING |
| 2. Substantive? | Not stub/placeholder | STUB |
| 3. Wired? | Imported and used | ORPHANED |
| 4. Data flows? | Connected to real data | HOLLOW |

#### Key Links (Wiring)
- Component → API endpoint
- API → Database/Store
- Form → Handler
- State → Render

#### Requirements Coverage
- Each REQ-XX traceable to completed tasks
- No orphaned requirements

#### Anti-Pattern Scan
```
TODO, FIXME, HACK, PLACEHOLDER
return null, return {}, return []
"coming soon", "not implemented"
```

Only flagged when value flows to user-facing output with no real data path.

### Step 3: Determine Status

```
GAPS FOUND    — any truth failed, artifact missing/stub, key link broken
PASSED        — minor issues only (non-blocking TODOs, orphaned files)
VERIFIED      — everything checks out
```

### Step 4: Write Report

Create `.copilot-map/planning/{phase_num}-VERIFICATION.md` with:
- Status (VERIFIED / PASSED / GAPS FOUND)
- Truths table with evidence
- Artifacts table with 4-level status
- Requirements coverage
- Gaps with suggested fixes
- Anti-pattern findings

### Step 5: Route Next

If VERIFIED → suggest `/codeflow-discuss [N+1]`
If GAPS FOUND → suggest `/codeflow-execute [N] --wave [W]` or manual fix + re-verify
