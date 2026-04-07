import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { CodeFlow, CodeFlowConfig, ILanguageParser, LogPattern, ParsedFile } from './types';
import { walkDirectory, WalkedFile } from './fileWalker';
import { buildSymbolTable, resolveFlows } from './callGraph';
import { emitIndex, emitFlow, emitLogMap, sanitizeFileName } from './emitters/markdownEmitter';
import { emitCopilotInstructions, buildLogSummary } from './emitters/copilotInstructions';
import { BUILTIN_LOG_PATTERNS, buildCustomPatterns, buildAutoDiscoveredPatterns } from './patterns/logPatterns';
import { TypeScriptParser } from './parsers/typescript';
import { RegexParser } from './parsers/regex';
import { discoverLoggerUtils } from './loggerDiscovery';

const OUTPUT_DIR = '.copilot-map';

/** Load config from VS Code settings */
export function loadConfig(workspaceRoot: string): CodeFlowConfig {
    const vsConfig = vscode.workspace.getConfiguration('codeflowMap');
    return {
        excludePatterns: vsConfig.get<string[]>('excludePatterns', []),
        customLogPatterns: vsConfig.get<string[]>('customLogPatterns', []),
        maxDepth: vsConfig.get<number>('maxDepth', 0),
        workspaceRoot,
    };
}

export interface PipelineOptions {
    flowsOnly?: boolean;
    logsOnly?: boolean;
}

/** Main analysis pipeline */
export async function runPipeline(
    config: CodeFlowConfig,
    progress: vscode.Progress<{ message?: string; increment?: number }>,
    token: vscode.CancellationToken,
    options: PipelineOptions = {}
): Promise<{ flowCount: number; fileCount: number; functionCount: number }> {
    const workspaceRoot = config.workspaceRoot;
    const outputDir = path.join(workspaceRoot, OUTPUT_DIR);

    // Step 1: Walk files
    progress.report({ message: 'Scanning files...', increment: 0 });
    const files = await walkDirectory(config);
    if (token.isCancellationRequested) { throw new vscode.CancellationError(); }

    progress.report({ message: `Found ${files.length} code files. Discovering loggers...`, increment: 10 });

    // Step 2: Discover custom logger utilities
    const discoveredLoggerNames = await discoverLoggerUtils(workspaceRoot);

    // Step 3: Build log patterns
    const logPatterns: LogPattern[] = [
        ...BUILTIN_LOG_PATTERNS,
        ...buildCustomPatterns(config.customLogPatterns),
        ...buildAutoDiscoveredPatterns(discoveredLoggerNames),
    ];

    // Step 4: Parse all files
    progress.report({ message: 'Parsing files...', increment: 10 });
    const parsedFiles = await parseAllFiles(files, logPatterns, progress, token);
    if (token.isCancellationRequested) { throw new vscode.CancellationError(); }

    // Step 5: Build symbol table
    progress.report({ message: 'Building symbol table...', increment: 10 });
    const symbolTable = buildSymbolTable(parsedFiles);

    // Step 6: Ensure output directories exist
    await ensureDir(outputDir);
    await ensureDir(path.join(outputDir, 'flows'));
    await ensureDir(path.join(outputDir, 'logs'));

    let flowCount = 0;
    let flows: CodeFlow[] = [];

    if (!options.logsOnly) {
        // Step 7: Resolve flows and emit
        progress.report({ message: 'Resolving code flows...', increment: 10 });
        flows = resolveFlows(symbolTable, config.maxDepth);
        flowCount = flows.length;

        progress.report({ message: `Writing ${flows.length} flow maps...`, increment: 10 });
        // Write index
        const indexContent = emitIndex(flows, symbolTable, workspaceRoot);
        await fs.promises.writeFile(path.join(outputDir, 'index.md'), indexContent, 'utf-8');

        // Write individual flows
        for (const flow of flows) {
            const flowContent = emitFlow(flow, workspaceRoot);
            const fileName = sanitizeFileName(flow.name) + '.md';
            await fs.promises.writeFile(path.join(outputDir, 'flows', fileName), flowContent, 'utf-8');
        }
    }

    if (!options.flowsOnly) {
        // Step 8: Emit log maps
        progress.report({ message: 'Writing log maps...', increment: 10 });
        const logFiles = emitLogMap(symbolTable, workspaceRoot);
        for (const [fileName, content] of logFiles) {
            await fs.promises.writeFile(path.join(outputDir, 'logs', fileName), content, 'utf-8');
        }
    }

    // Step 9: Write config snapshot
    const configSnapshot = {
        generatedAt: new Date().toISOString(),
        filesAnalyzed: files.length,
        functionsFound: symbolTable.functions.size,
        flowsGenerated: flowCount,
        logPatternsUsed: logPatterns.length,
        discoveredLoggers: discoveredLoggerNames,
        excludePatterns: config.excludePatterns,
        customLogPatterns: config.customLogPatterns,
        maxDepth: config.maxDepth,
    };
    await fs.promises.writeFile(
        path.join(outputDir, 'config.json'),
        JSON.stringify(configSnapshot, null, 2),
        'utf-8'
    );

    // Step 10: Generate Copilot instructions in target project
    progress.report({ message: 'Generating Copilot instructions...', increment: 5 });
    const logSummary = buildLogSummary(symbolTable);
    const instructionsContent = emitCopilotInstructions(flows, symbolTable, logSummary);
    const instructionsDir = path.join(workspaceRoot, '.github', 'instructions');
    await ensureDir(instructionsDir);
    await fs.promises.writeFile(
        path.join(instructionsDir, 'codeflow-map.instructions.md'),
        instructionsContent,
        'utf-8'
    );

    return {
        flowCount,
        fileCount: files.length,
        functionCount: symbolTable.functions.size,
    };
}

/** Parse all files using appropriate parsers */
async function parseAllFiles(
    files: WalkedFile[],
    logPatterns: LogPattern[],
    progress: vscode.Progress<{ message?: string; increment?: number }>,
    token: vscode.CancellationToken
): Promise<ParsedFile[]> {
    const tsParser = new TypeScriptParser();
    const regexParser = new RegexParser();

    const parsers = new Map<string, ILanguageParser>();
    for (const lang of tsParser.supportedLanguages) {
        parsers.set(lang, tsParser);
    }
    for (const lang of regexParser.supportedLanguages) {
        if (!parsers.has(lang)) {
            parsers.set(lang, regexParser);
        }
    }

    const results: ParsedFile[] = [];
    const total = files.length;
    let processed = 0;

    for (const file of files) {
        if (token.isCancellationRequested) { break; }

        const parser = parsers.get(file.language) ?? regexParser;
        try {
            const content = await fs.promises.readFile(file.absolutePath, 'utf-8');
            const parsed = await parser.parseFile(file.absolutePath, content, logPatterns);
            results.push(parsed);
        } catch {
            // Skip files that fail to parse
        }

        processed++;
        if (processed % 50 === 0) {
            progress.report({
                message: `Parsed ${processed}/${total} files...`,
                increment: (50 / total) * 40,
            });
        }
    }

    return results;
}

async function ensureDir(dirPath: string): Promise<void> {
    try {
        await fs.promises.mkdir(dirPath, { recursive: true });
    } catch {
        // already exists
    }
}

/** Clean generated output */
export async function cleanOutput(workspaceRoot: string): Promise<void> {
    const outputDir = path.join(workspaceRoot, OUTPUT_DIR);
    try {
        await fs.promises.rm(outputDir, { recursive: true, force: true });
    } catch {
        // doesn't exist, fine
    }
}
