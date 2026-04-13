---
name: codeflow-discuss
description: 'Gather phase context through adaptive questioning before planning. Captures implementation preferences so downstream agents build what you actually want. Use when: shaping a phase, making design decisions, before planning.'
argument-hint: '<phase-number> [--auto] [--chain]'
---

# Phase Discussion

Shape a phase before it gets planned. Captures **your vision** so the planner and executor build what you actually want.

## When to Use
- Before planning any phase
- When you want to lock design decisions
- When gray areas need resolution before implementation

## Arguments
- `<phase-number>` — Which phase to discuss
- `--auto` — Use codebase conventions as defaults instead of asking
- `--chain` — Auto-chain into plan + execute after discussion

## Procedure

### Step 1: Load Context

Read these files:
- `.copilot-map/planning/PROJECT.md` — project vision and decisions
- `.copilot-map/planning/ROADMAP.md` — phase goals and requirements
- `.copilot-map/planning/STATE.md` — current progress
- `.copilot-map/planning/REQUIREMENTS.md` — full requirement list
- `.copilot-map/index.md` (if exists) — existing code flow map

Extract the target phase's goal and requirements.

### Step 2: Identify Gray Areas

Analyze the phase and list decisions that aren't locked yet:

| What's Being Built | Gray Areas |
|---------------------|-----------|
| Visual features | Layout, density, interactions, empty states, responsive |
| APIs / CLIs | Response format, error handling, auth, rate limiting, flags |
| Data models | Schema design, relationships, validation, migration |
| Infrastructure | Deployment, scaling, monitoring, logging |
| Content | Structure, tone, depth, taxonomy |

Present as a numbered list. Let the user choose which to discuss.

### Step 3: Adaptive Questioning

For each selected area:
- Present **concrete options** with tradeoffs, not open-ended questions
- Show **examples** when possible
- Track each decision with an ID: `D-01`, `D-02`, etc.
- When the user says "your call", make a choice and document it

### Step 4: Write Context File

Create `.copilot-map/planning/{phase_num}-CONTEXT.md`:

```markdown
# Phase [N] Context: [Phase Name]

## Locked Decisions
| ID | Area | Decision | Rationale |
|----|------|----------|-----------|
| D-01 | [area] | [choice] | [why] |

## Deferred
- [items explicitly pushed to later phases]

## Implementation Notes
- [anything the planner needs to know]
```

### Step 5: Confirm and Route

> Phase [N] context captured with [N] decisions.

If `--chain`: automatically invoke `/codeflow-plan [N]`.
Otherwise: suggest running `/codeflow-plan [N]` next.
