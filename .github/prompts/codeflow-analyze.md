---
name: codeflow-analyze
description: "Run full CodeFlow Map analysis on the current project. Scans all code files, traces call chains, detects log statements, and generates .copilot-map/ output."
---

# /codeflow-analyze

Run a complete codebase analysis and generate code flow maps.

## Steps

1. Execute `npx codeflow-map analyze .` in the project root
2. Read `.copilot-map/index.md` to verify output
3. Report summary: flows found, functions parsed, files scanned
4. Highlight the top 5 deepest call chains and files with most log coverage

## Expected Output

```
.copilot-map/
  index.md, flows/*.md, logs/*.md, config.json
.github/instructions/
  codeflow-map.instructions.md
```

If analysis has already been run (`.copilot-map/config.json` exists), show the delta since last run.
