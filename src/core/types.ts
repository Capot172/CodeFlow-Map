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
}

export interface FlowEdge {
    caller: string;
    callee: string;
    callerFile: string;
    calleeFile: string;
    callerLine: number;
    calleeLine: number;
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
    /** Facts mined into knowledge graph (0 if memory disabled) */
    factCount: number;
    /** Log statements indexed (0 if memory disabled) */
    logCount: number;
}

/** Pipeline options */
export interface PipelineOptions {
    flowsOnly?: boolean;
    logsOnly?: boolean;
}
