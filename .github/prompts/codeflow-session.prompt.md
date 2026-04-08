---
name: codeflow-session
description: "Manage CodeFlow Map session state. Handles session start, resume, and context loading."
---

# /codeflow-session

Manage session state for CodeFlow Map.

## Session Start (Auto)

When starting work on a project with CodeFlow Map:

1. Check if `.copilot-map/STATE.md` exists
2. If yes: read it for orientation (last scan time, stats, active scope)
3. If no: suggest running `/codeflow-analyze` first

## STATE.md Format

```markdown
# CodeFlow Map State

## Last Analysis
- timestamp: 2025-01-15T10:30:00Z
- files: 192
- functions: 302
- flows: 13
- log_patterns: 68

## Session Log
- 2025-01-15 10:30: Initial analysis complete
- 2025-01-15 14:00: Updated after refactor — +5 functions, -2 flows

## Notes
- auth/ module has deep call chains (8+ levels)
- No logs detected in utils/ — consider adding logging
```

## Session Resume

When resuming after a context reset:
1. Read `.copilot-map/STATE.md` — this is your orientation
2. Read `.copilot-map/index.md` — this is your code map
3. You're ready to answer questions about the codebase
