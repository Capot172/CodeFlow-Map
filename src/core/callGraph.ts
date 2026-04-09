import { SymbolTable, ParsedFile, FunctionInfo, CodeFlow, FlowEdge, ExternalCall } from './types';

/** Build a unified symbol table from all parsed files */
export function buildSymbolTable(parsedFiles: ParsedFile[]): SymbolTable {
    const files = new Map<string, ParsedFile>();
    const functions = new Map<string, FunctionInfo>();

    for (const file of parsedFiles) {
        files.set(file.filePath, file);
        for (const fn of file.functions) {
            const key = functions.has(fn.qualifiedName)
                ? `${shortenPath(fn.filePath)}::${fn.qualifiedName}`
                : fn.qualifiedName;
            fn.qualifiedName = key;
            functions.set(key, fn);
        }
    }

    return { files, functions };
}

/** Resolve call graph and extract code flows starting from root entry points.
 *  Only generates flows for entry points that are NOT called by other
 *  project functions — i.e., true top-level roots (A in A→B→C).
 *  B and C are still traced as part of A's flow, but don't get their own flow file. */
export function resolveFlows(symbolTable: SymbolTable, maxDepth: number): CodeFlow[] {
    const flows: CodeFlow[] = [];
    const depthLimit = maxDepth > 0 ? maxDepth : 100;

    // Build set of all functions that are called by other functions
    const calledByOthers = new Set<string>();
    for (const [, fn] of symbolTable.functions) {
        for (const callName of fn.calls) {
            const callee = resolveCallee(callName, symbolTable);
            if (callee && callee.qualifiedName !== fn.qualifiedName) {
                calledByOthers.add(callee.qualifiedName);
            }
        }
    }

    // Only entry points that are NOT called by other project functions are roots
    const entryPoints = Array.from(symbolTable.functions.values()).filter(
        fn => fn.isEntryPoint && !calledByOthers.has(fn.qualifiedName)
    );

    for (const entry of entryPoints) {
        const chain: FlowEdge[] = [];
        const externalCalls: ExternalCall[] = [];
        const visited = new Set<string>();
        traceCallChain(entry, symbolTable, chain, externalCalls, visited, 0, depthLimit);

        flows.push({
            name: entry.qualifiedName,
            entryPoint: entry,
            chain,
            externalCalls,
        });
    }

    return flows;
}

/** External call patterns to filter — logging, trivial getters/setters, interface refs */
const EXTERNAL_NOISE_PATTERNS = [
    /^Log\./,                           // Android Log.d, Log.e etc. (already in log section)
    /^e\.\w+/,                          // Exception method calls: e.getMessage, e.printStackTrace
    /^[\w]+\.(get|set|is|has)\w*$/,     // Simple getter/setter: result.getData, view.setVisibility
    /\.On\w+Listener$/,                 // Interface refs: View.OnClickListener
    /\.On\w+Callback$/,                 // Interface refs: OnCompleteCallback
    /\.toString$/,
];

function isExternalNoise(name: string): boolean {
    return EXTERNAL_NOISE_PATTERNS.some(p => p.test(name));
}

function traceCallChain(
    fn: FunctionInfo,
    symbolTable: SymbolTable,
    chain: FlowEdge[],
    externalCalls: ExternalCall[],
    visited: Set<string>,
    depth: number,
    maxDepth: number
): void {
    if (depth >= maxDepth) { return; }
    if (visited.has(fn.qualifiedName)) { return; }
    visited.add(fn.qualifiedName);

    for (const callName of fn.calls) {
        // Strip leading "this." for resolution (Java/Kotlin field access syntax)
        const normalizedName = callName.startsWith('this.') ? callName.substring(5) : callName;

        const callee = resolveCallee(normalizedName, symbolTable);
        if (!callee) {
            // Record calls with dots as external SDK/library calls (skip noise)
            if (normalizedName.includes('.') && !isExternalNoise(normalizedName)) {
                externalCalls.push({
                    name: normalizedName,
                    caller: fn.qualifiedName,
                    callerFile: fn.filePath,
                    callerLine: fn.line,
                });
            }
            continue;
        }
        // Skip self-referencing edges
        if (callee.qualifiedName === fn.qualifiedName) { continue; }

        chain.push({
            caller: fn.qualifiedName,
            callee: callee.qualifiedName,
            callerFile: fn.filePath,
            calleeFile: callee.filePath,
            callerLine: fn.line,
            calleeLine: callee.line,
        });

        traceCallChain(callee, symbolTable, chain, externalCalls, visited, depth + 1, maxDepth);
    }
}

function resolveCallee(callName: string, symbolTable: SymbolTable): FunctionInfo | undefined {
    if (symbolTable.functions.has(callName)) {
        return symbolTable.functions.get(callName);
    }

    const lastDot = callName.lastIndexOf('.');
    if (lastDot >= 0) {
        const shortName = callName.substring(lastDot + 1);
        for (const [, fn] of symbolTable.functions) {
            if (fn.name === shortName) {
                return fn;
            }
        }
    }

    for (const [key, fn] of symbolTable.functions) {
        if (key.endsWith(callName) || key.endsWith(`.${callName}`)) {
            return fn;
        }
    }

    return undefined;
}

function shortenPath(filePath: string): string {
    const parts = filePath.replace(/\\/g, '/').split('/');
    return parts.slice(-2).join('/');
}
