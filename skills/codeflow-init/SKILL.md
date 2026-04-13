---
name: codeflow-init
description: 'Initialize a new project with deep context gathering. Creates PROJECT.md, REQUIREMENTS.md, ROADMAP.md, and STATE.md. Use when: starting a new project, setting up codeflow planning, bootstrapping project structure.'
argument-hint: '[--auto] to skip interactive questions and use codebase analysis'
---

# Project Initialization

Initialize a new project for structured development with CodeFlow Map.

## When to Use
- Starting a new project from scratch
- Adding structured planning to an existing codebase
- Setting up phased development workflow

## Procedure

### Step 1: Gather Context

If `.copilot-map/index.md` exists, read it first — the code flow map tells you the existing architecture, entry points, and module structure. Focus questions on **what's being added**, not what already exists.

Ask targeted questions until you can describe the project back to the user:

1. **What are you building?** — Core purpose and problem being solved
2. **Tech stack** — Languages, frameworks, runtime, infrastructure
3. **Scope** — What's v1 vs later? What's explicitly out of scope?
4. **Architecture** — Monolith, microservices, CLI, library, API, full-stack?
5. **Constraints** — Performance targets, compatibility, accessibility, security

Confirm your understanding before proceeding.

### Step 2: Run Code Analysis

If `.copilot-map/index.md` does not exist, spawn **@codeflow-analyzer** to analyze the codebase first. The analyzer reads source files, builds call graphs, and writes `.copilot-map/` output.

### Step 3: Create Planning Structure

Create the following files in `.copilot-map/planning/`:

**PROJECT.md** — Project identity and decisions:
```markdown
# [Project Name]

## Vision
[1-2 sentence description]

## Tech Stack
[languages, frameworks, infra]

## Architecture
[high-level structure]

## Decisions
| # | Decision | Choice | Reason |
|---|----------|--------|--------|
| 1 | [topic]  | [choice] | [why] |
```

**REQUIREMENTS.md** — Scoped requirements:
```markdown
# Requirements

## v1 (Must-Have)
- REQ-01: [requirement]
- REQ-02: [requirement]

## v2 (Future)
- REQ-F01: [deferred item]

## Out of Scope
- [explicitly excluded items]
```

**ROADMAP.md** — Phased execution plan:
```markdown
# Roadmap

## Phase 1: [name]
- Goal: [one-line description]
- Requirements: REQ-01, REQ-02
- Success criteria: [observable behavior when done]

## Phase 2: [name]
...
```

Each phase: small enough for one extended session. Prefer vertical slices (feature-complete) over horizontal layers.

**STATE.md** — Session tracking:
```markdown
# State

## Current Phase
Phase 1: [name] — NOT STARTED

## Session Log
- [timestamp]: Project initialized with [N] requirements, [N] phases
```

### Step 4: Present & Confirm

Show the roadmap to the user. Update if they want changes.

> Project initialized. Run `/codeflow-discuss 1` to shape Phase 1.
