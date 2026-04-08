---
name: codeflow-stats
description: Show CodeFlow Map knowledge store statistics.
---

# /codeflow-stats

Show statistics about the analyzed codebase.

## Instructions

The user wants a quick overview of what CodeFlow Map has indexed.

**Steps:**
1. Run: `node dist/cli.js stats "<project_dir>"`
2. Present the stats: functions, files, call edges, logs, flows, facts, entry points, languages

**Follow-up suggestions:**
- "Want to see the critical flows?" → use `/codeflow-context`
- "Want to search for a specific function?" → use `/codeflow-query`
- "Want to find complexity hotspots?" → run `node dist/cli.js query "_" hotspots`
