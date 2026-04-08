---
name: codeflow-trace
description: "Trace a specific function's call chain. Shows how it gets called (callers) and what it calls (callees)."
---

# /codeflow-trace

Trace the call chain for a specific function.

## Usage

`/codeflow-trace <function_name>`

## Steps

1. Read `.copilot-map/index.md` to find flows containing the target function
2. For each matching flow, read the flow file from `.copilot-map/flows/`
3. Extract the sub-chain relevant to the target function
4. Present two views:
   - **Upstream**: entry_point → ... → target_function (how it gets called)
   - **Downstream**: target_function → ... → leaf (what it calls)
5. Include file:line references for each hop

## If No Maps Exist

If `.copilot-map/` doesn't exist, suggest running `/codeflow-analyze` first.
