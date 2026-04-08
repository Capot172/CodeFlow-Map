---
name: codeflow-update
description: "Incrementally refresh code flow maps after codebase changes."
---

# /codeflow-update

Re-run CodeFlow Map analysis to pick up recent code changes.

## Steps

1. Check if `.copilot-map/config.json` exists — read `generatedAt` to show last analysis time
2. Execute `npx codeflow-map analyze .`
3. Compare new results against previous config.json stats
4. Report the delta:
   - Files: added/removed/changed count
   - Functions: new/removed count
   - Flows: new/removed count
   - Log coverage changes

## Quick Mode

If the user says "quick update" or the project is small (<100 files), just run the analysis and report.
For large projects, consider showing a progress indicator.
