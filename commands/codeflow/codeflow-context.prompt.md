---
name: codeflow-context
description: View the auto-generated CodeFlow Map context layers (L0 identity + L1 critical flows).
---

# /codeflow-context

View the CodeFlow Map context stack for Copilot.

## Instructions

The user wants to see the pre-generated context about their codebase. This is the same context that Copilot auto-loads from `.copilot-map/context.md`.

**Steps:**
1. Run: `node dist/cli.js context "<project_dir>"`
2. Or read `.copilot-map/context.md` directly

**Layer breakdown:**
- **L0** (~100 tokens): Project name, file/function counts, languages, stats
- **L1** (~800 tokens): Top 15 entry points with their callees + log density + module dependencies

**For deeper exploration:**
- Use `/codeflow-query` to search specific functions
- Run `node dist/cli.js query "<file_path>" module` for file-level detail
- Run `node dist/cli.js stats` for raw statistics
