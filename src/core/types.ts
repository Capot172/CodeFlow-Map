/** Represents a parsed function/method in the codebase */
export interface FunctionInfo {
    name: string;
    filePath: string;
    line: number;
    endLine: number;
    signature: string;
    /** Names of functions called within this function */
    calls: string[];
    /** Log statements found within this function */
    logs: LogStatement[];
    /** Fully qualified name (e.g. ClassName.method) */
    qualifiedName: string;
    /** Is this an entry point (export, main, handler, etc.) */
    isEntryPoint: boolean;
}

/** A single log statement */
export interface LogStatement {
    line: number;
    text: string;
    level: LogLevel;
    filePath: string;
}

export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'trace' | 'unknown';

/** Result of parsing a single file */
export interface ParsedFile {
    filePath: string;
    language: string;
    functions: FunctionInfo[];
    hash: string;
}

/** Full project symbol table */
export interface SymbolTable {
    files: Map<string, ParsedFile>;
    /** Map from function qualified name to FunctionInfo */
    functions: Map<string, FunctionInfo>;
}

/** A code flow: entry point → leaf chain */
export interface CodeFlow {
    name: string;
    entryPoint: FunctionInfo;
    /** Ordered list of [caller, callee] edges */
    chain: FlowEdge[];
    /** Unresolved external/SDK calls referenced in this flow */
    externalCalls: ExternalCall[];
}

export interface FlowEdge {
    caller: string;
    callee: string;
    callerFile: string;
    calleeFile: string;
    callerLine: number;
    calleeLine: number;
}

/** An unresolved call to an external library/SDK */
export interface ExternalCall {
    /** The call name (e.g. "BarcodeScanning.getClient", "scanner.process") */
    name: string;
    /** The project function making this call */
    caller: string;
    callerFile: string;
    callerLine: number;
}

/** Log pattern definition */
export interface LogPattern {
    /** Regex or function name pattern */
    pattern: RegExp;
    level: LogLevel;
    source: 'builtin' | 'custom' | 'auto-discovered';
}

/** Interface that every language parser must implement */
export interface ILanguageParser {
    /** Languages this parser supports (e.g. ['typescript', 'javascript']) */
    supportedLanguages: string[];

    /** Parse a single file and extract functions, calls, and logs */
    parseFile(filePath: string, content: string, logPatterns: LogPattern[]): Promise<ParsedFile>;
}

/** Extension configuration — portable, no vscode dependency */
export interface CodeFlowConfig {
    excludePatterns: string[];
    customLogPatterns: string[];
    maxDepth: number;
    workspaceRoot: string;
}

/** Progress callback — replaces vscode.Progress */
export interface ProgressReporter {
    report(message: string, increment?: number): void;
}

/** Cancellation check — replaces vscode.CancellationToken */
export interface CancellationToken {
    isCancellationRequested: boolean;
}

/** Pipeline result */
export interface PipelineResult {
    flowCount: number;
    fileCount: number;
    functionCount: number;
    /** Log statements found */
    logCount: number;
}

/** Pipeline options */
export interface PipelineOptions {
    flowsOnly?: boolean;
    logsOnly?: boolean;
    /** Pre-parsed function data from Copilot agent — skips file parsing when provided */
    parsedData?: ParsedFile[];
}
