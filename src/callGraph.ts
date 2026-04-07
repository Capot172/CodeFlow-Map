import { SymbolTable, ParsedFile, FunctionInfo, CodeFlow, FlowEdge } from './types';

/** Build a unified symbol table from all parsed files */
export function buildSymbolTable(parsedFiles: ParsedFile[]): SymbolTable {
    const files = new Map<string, ParsedFile>();
    const functions = new Map<string, FunctionInfo>();

    for (const file of parsedFiles) {
        files.set(file.filePath, file);
        for (const fn of file.functions) {
            // Use qualified name as key; handle collisions with file prefix
            const key = functions.has(fn.qualifiedName)
                ? `${shortenPath(fn.filePath)}::${fn.qualifiedName}`
                : fn.qualifiedName;
            fn.qualifiedName = key;
            functions.set(key, fn);
        }
    }

    return { files, functions };
}

/** Resolve call graph and extract code flows starting from entry points */
export function resolveFlows(symbolTable: SymbolTable, maxDepth: number): CodeFlow[] {
    const flows: CodeFlow[] = [];
    const depthLimit = maxDepth > 0 ? maxDepth : 100; // safety cap

    // Find all entry points
    const entryPoints = Array.from(symbolTable.functions.values()).filter(fn => fn.isEntryPoint);

    for (const entry of entryPoints) {
        const chain: FlowEdge[] = [];
        const visited = new Set<string>();
        traceCallChain(entry, symbolTable, chain, visited, 0, depthLimit);

        if (chain.length > 0) {
            flows.push({
                name: entry.qualifiedName,
                entryPoint: entry,
                chain,
            });
        }
    }

    return flows;
}

/** Recursively trace calls from a function */
function traceCallChain(
    fn: FunctionInfo,
    symbolTable: SymbolTable,
    chain: FlowEdge[],
    visited: Set<string>,
    depth: number,
    maxDepth: number
): void {
    if (depth >= maxDepth) { return; }
    if (visited.has(fn.qualifiedName)) { return; }
    visited.add(fn.qualifiedName);

    for (const callName of fn.calls) {
        const callee = resolveCallee(callName, symbolTable);
        if (!callee) { continue; }

        chain.push({
            caller: fn.qualifiedName,
            callee: callee.qualifiedName,
            callerFile: fn.filePath,
            calleeFile: callee.filePath,
            callerLine: fn.line,
            calleeLine: callee.line,
        });

        traceCallChain(callee, symbolTable, chain, visited, depth + 1, maxDepth);
    }
}

/** Try to resolve a call expression to a known function in the symbol table */
function resolveCallee(callName: string, symbolTable: SymbolTable): FunctionInfo | undefined {
    // Direct match
    if (symbolTable.functions.has(callName)) {
        return symbolTable.functions.get(callName);
    }

    // Try just the last segment (e.g., "service.doThing" → "doThing")
    const lastDot = callName.lastIndexOf('.');
    if (lastDot >= 0) {
        const shortName = callName.substring(lastDot + 1);
        // Find a function with this short name
        for (const [key, fn] of symbolTable.functions) {
            if (fn.name === shortName) {
                return fn;
            }
        }
    }

    // Try matching qualified names that end with the call name
    for (const [key, fn] of symbolTable.functions) {
        if (key.endsWith(callName) || key.endsWith(`.${callName}`)) {
            return fn;
        }
    }

    return undefined;
}

/** Shorten a file path for display: take last 2 segments */
function shortenPath(filePath: string): string {
    const parts = filePath.replace(/\\/g, '/').split('/');
    return parts.slice(-2).join('/');
}
