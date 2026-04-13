---
name: codeflow-plan
description: 'Create detailed implementation plan with task breakdown, wave-based parallelization, and verification criteria. Ensures full requirements coverage with no scope reduction. Use when: planning a phase, breaking down work, before execution.'
argument-hint: '<phase-number> [--skip-research]'
---

# Phase Planning

Create an executable plan for a roadmap phase. The plan drives everything: execution, verification, and sub-agent spawning.

## When to Use
- After discussing a phase (`/codeflow-discuss`)
- When ready to break down a phase into tasks
- Before executing any phase

## Sub-Agent Orchestration

This skill spawns sub-agents for heavy lifting:

1. **@codeflow-planner** — Creates the task plan with wave structure
2. After planning, self-verifies: requirements coverage, no scope reduction

The orchestrator (you) manages the loop: plan → verify → revise if needed.

## Procedure

### Step 1: Load Context

Read all planning files:
- `.copilot-map/planning/PROJECT.md`
- `.copilot-map/planning/ROADMAP.md`
- `.copilot-map/planning/REQUIREMENTS.md`
- `.copilot-map/planning/STATE.md`
- `.copilot-map/planning/{phase_num}-CONTEXT.md` (if exists)
- `.copilot-map/index.md` (if exists)

If no CONTEXT.md exists, warn:
> No context file found. Run `/codeflow-discuss [N]` first for better results.

### Step 2: Research (unless --skip-research)

Read relevant source files from the code flow map. Identify:
- Existing patterns (naming, structure, error handling)
- Dependencies between requirements
- Potential conflicts with existing code

### Step 3: Spawn Planner Agent

Delegate to **@codeflow-planner** with:
- Phase goal and requirements
- Locked decisions from CONTEXT.md
- Existing codebase patterns discovered in research

The planner creates `.copilot-map/planning/{phase_num}-PLAN.md` with:
- Frontmatter: phase, wave count, requirements, files
- Objective: what this phase delivers
- Waves: grouped tasks with dependencies
- Each task: files, action, verify, done-when criteria

### Step 4: Verify Plan

Self-check:
- [ ] Every requirement from ROADMAP phase maps to at least one task
- [ ] No D-XX decision from CONTEXT.md is contradicted
- [ ] No deferred item appears as a task
- [ ] No "placeholder", "v1 version", "simplified", "skip for now"
- [ ] All verify steps are runnable
- [ ] No circular dependencies between waves

If issues: revise and re-verify (max 2 iterations).

### Step 5: Present for Approval

Show plan summary. If phase is too large (>8 tasks), recommend splitting.

> Plan created with [N] tasks in [W] waves. Run `/codeflow-execute [N]` to build.
