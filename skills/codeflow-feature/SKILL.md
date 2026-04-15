---
name: codeflow-feature
description: 'Develop a new feature on an existing analyzed codebase. Reads code maps, scopes the work, and builds it — no full init required. Use when: adding features, extending functionality, brownfield development.'
argument-hint: '<feature description> [--discuss] [--research] [--quick]'
---

# Feature Development

Add a feature to an existing codebase using its code flow map. Skips full project initialization — goes straight from analysis to implementation.

## When to Use
- Adding a feature to a codebase that already has `.copilot-map/` output
- Extending existing functionality without re-initializing the project
- Quick brownfield development on an analyzed codebase
- When you want discuss → plan → execute for a single feature (not a full milestone)

## Arguments
- `<feature description>` — What to build (natural language)
- `--discuss` — Interactive discussion to scope decisions before planning
- `--research` — Investigate existing patterns and approaches first
- `--quick` — Minimal overhead: skip discussion, plan inline, execute immediately

## Procedure

### Step 1: Load Existing Context

Read in priority order:
1. `.copilot-map/index.md` — architecture, call chains, module structure
2. `.copilot-map/planning/PROJECT.md` — project identity and prior decisions (if exists)
3. `.copilot-map/planning/REQUIREMENTS.md` — existing requirements (if exists)
4. `.copilot-map/planning/STATE.md` — current progress (if exists)

If no `.copilot-map/index.md` exists:
> No code map found. Spawning @codeflow-analyzer first...

Spawn **@codeflow-analyzer** to build the map, then continue.

### Step 2: Scope the Feature

Using the code map, identify:

| Analysis | What to Find |
|----------|-------------|
| **Touch points** | Which modules/files the feature interacts with |
| **Dependencies** | What existing code the feature needs |
| **Patterns** | How similar features are already implemented |
| **Boundaries** | What's in vs out of scope for this feature |

Present a scoping summary:
```
Feature: {description}
Touches: {N} modules, {M} files
Pattern match: {similar existing feature, if any}
Estimated complexity: small / medium / large
```

If `--discuss`: proceed to Step 2a. Otherwise, skip to Step 3.

#### Step 2a: Interactive Discussion (--discuss)

Surface gray areas specific to this feature:
- Present concrete options with tradeoffs
- Reference existing codebase patterns as defaults
- Track decisions as `FD-01`, `FD-02`, etc.
- When user says "your call", pick the option that matches existing patterns

Write decisions to `.copilot-map/planning/features/{feature-slug}-CONTEXT.md`.

#### Step 2b: Research (--research)

Spawn investigation into:
- How similar features work in the codebase
- Library/framework best practices for this type of feature
- Potential pitfalls based on existing architecture

### Step 3: Plan

If `--quick`: plan inline (no separate file). Otherwise:

Spawn **@codeflow-planner** with:
- Feature scope from Step 2
- Locked decisions from discussion (if any)
- Existing codebase patterns from code map
- Touch points and integration requirements

Write plan to `.copilot-map/planning/features/{feature-slug}-PLAN.md`.

Self-verify:
- [ ] All feature requirements map to tasks
- [ ] No existing functionality broken by changes
- [ ] Integration points explicitly defined
- [ ] Follows existing codebase conventions

### Step 4: Execute

Spawn **@codeflow-feature** with:
- Task list from the plan
- Feature decisions (if discussed)
- Relevant source file paths from code map

The feature agent:
1. Reads source files fresh from disk
2. Implements each task following existing patterns
3. Verifies each change integrates correctly
4. Creates atomic commits: `feat({scope}): {description}`

### Step 5: Verify & Update

After execution:
- Confirm feature is wired in (not orphaned code)
- Verify data flows end-to-end
- Run existing tests if available
- Spawn **@codeflow-updater** to refresh code maps for changed files

Update STATE.md:
```
feature: {description} — COMPLETE ({N} tasks, {M} files changed)
```

### Step 6: Summary

```
Feature complete: {description}
Files changed: {list}
Commits: {count}
Integration: {how it connects to existing code}
```

> Feature built. Run `/codeflow-verify` to validate, or continue with another `/codeflow-feature`.

## Quick Mode (--quick)

Compressed workflow for small, well-understood features:
1. Read code map → scope feature → plan inline → execute → verify
2. No separate plan/context files — everything happens in one pass
3. Still creates atomic commits and updates code maps
4. Use when you know exactly what to build and the feature is small

## Deviation Rules

| Situation | Action |
|-----------|--------|
| Feature conflicts with existing code | Present options, ask user |
| Missing dependency | Install, add to manifest |
| Needs architectural change | **STOP — ask user** |
| Similar feature already exists | Show existing, ask if extend or new |
| Feature is too large for one pass | Recommend splitting or `/codeflow-init` |
