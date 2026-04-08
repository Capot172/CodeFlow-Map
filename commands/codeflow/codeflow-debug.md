---
name: codeflow-debug
description: "Given a log message or error output, trace it back to the source function and its call chain."
---

# /codeflow-debug

Trace a log message or error back to its source.

## Usage

`/codeflow-debug <log_message_or_error>`

## Steps

1. Search `.copilot-map/logs/` files for the log text (substring match)
2. Identify the function(s) that emit this log
3. For each match, find the flow(s) that include this function via `.copilot-map/index.md`
4. Present the full trace: **entry point → ... → logging function**
5. Show the exact log statement with line number and level

## Multiple Matches

If multiple functions match:
- Rank by log level (error > warn > info > debug)
- Show all matches with their respective call chains
- Let the user narrow down

## No Match

If the log text isn't found in the maps:
- It may come from a dependency (node_modules, vendor, etc.)
- Suggest searching the raw codebase: `grep -r "log text" --include="*.ts"`
- Or re-run analysis with broader scope if exclusion patterns are too aggressive
