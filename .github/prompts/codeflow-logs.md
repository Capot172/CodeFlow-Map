---
name: codeflow-logs
description: "Show the log-to-function mapping for a specific file or the entire project."
---

# /codeflow-logs

Show which functions contain log statements and what they log.

## Usage

`/codeflow-logs [file_path]`

- With a file path: show logs for that specific file
- Without: show overview of all files with log statements

## Steps

### Overview (no file specified)
1. Read `.copilot-map/config.json` for summary stats
2. Read `.github/instructions/codeflow-map.instructions.md` — it contains the Log Coverage table
3. Present the table sorted by log count

### Specific file
1. Find the matching log file in `.copilot-map/logs/`
2. Present each function with its log statements, levels, and line numbers
3. Highlight error/warn logs prominently

## If No Maps Exist

Suggest running `/codeflow-analyze` first.
