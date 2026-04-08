---
name: codeflow-query
description: Search the CodeFlow Map knowledge store for functions, call chains, and log sources.
---

# /codeflow-query

Search the CodeFlow Map knowledge store.

## Instructions

The user wants to query the analyzed codebase. Use the knowledge store at `.copilot-map/knowledge.db`.

**Available query types:**
- `search` — find functions by name
- `trace` — trace a function's full call chain
- `log-search` — find which function produces a log message
- `history` — view temporal facts about a function
- `module` — get module/file detail
- `hotspots` — find complexity hotspots

**Steps:**
1. Determine the query type from the user's request
2. Run: `node dist/cli.js query "<term>" <type> "<project_dir>"`
3. Present results in a clear format
4. If the user needs more depth, read the source files at the reported locations

**Examples:**
- "Where is parsePlan defined?" → `query "parsePlan" search`
- "What does main call?" → `query "main" trace`
- "Which function logs 'connection failed'?" → `query "connection failed" log-search`
- "Show me the hotspots" → `query "_" hotspots`
