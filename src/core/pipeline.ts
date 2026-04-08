import * as fs from 'fs';
import * as path from 'path';
import {
    CodeFlowConfig,
    LogPattern,
    ParsedFile,
    PipelineOptions,
    PipelineResult,
    ProgressReporter,
    CancellationToken,
    ILanguageParser,
} from './types';
import { walkDirectory, WalkedFile } from './fileWalker';
import { buildSymbolTable, resolveFlows } from './callGraph';
import { emitIndex, emitFlow, emitLogMap, sanitizeFileName } from './emitters/markdownEmitter';
import { emitCopilotInstructions, buildLogSummary } from './emitters/copilotInstructions';
import { BUILTIN_LOG_PATTERNS, buildCustomPatterns, buildAutoDiscoveredPatterns } from './patterns/logPatterns';
import { TypeScriptParser } from './parsers/typescript';
import { RegexParser } from './parsers/regex';
import { discoverLoggerUtils } from './loggerDiscovery';
import { MemoryStore } from './memory/store';
import { KnowledgeGraph } from './memory/knowledge';
import { MemoryLayers } from './memory/layers';

const OUTPUT_DIR = '.copilot-map';

/** Default config loader — reads from config.json if present, otherwise defaults */
export function loadConfig(workspaceRoot: string): CodeFlowConfig {
    const configPath = path.join(workspaceRoot, '.copilot-map', 'config.json');
    let fileConfig: Partial<CodeFlowConfig> = {};

    try {
        const raw = fs.readFileSync(configPath, 'utf-8');
        fileConfig = JSON.parse(raw);
    } catch {
        // No config file — use defaults
    }

    return {
        excludePatterns: fileConfig.excludePatterns ?? [],
        customLogPatterns: fileConfig.customLogPatterns ?? [],
        maxDepth: fileConfig.maxDepth ?? 0,
        workspaceRoot,
    };
}

/** No-op progress reporter */
const nullProgress: ProgressReporter = { report() { } };

/** Never-cancelled token */
const nullToken: CancellationToken = { isCancellationRequested: false };

/** Main analysis pipeline — fully portable, no vscode dependency */
export async function runPipeline(
    config: CodeFlowConfig,
    progress: ProgressReporter = nullProgress,
    token: CancellationToken = nullToken,
    options: PipelineOptions = {}
): Promise<PipelineResult> {
    const workspaceRoot = config.workspaceRoot;
    const outputDir = path.join(workspaceRoot, OUTPUT_DIR);

    // Step 1: Walk files
    progress.report('Scanning files...', 0);
    const files = await walkDirectory(config);
    if (token.isCancellationRequested) { throw new Error('Cancelled'); }

    progress.report(`Found ${files.length} code files. Discovering loggers...`, 10);

    // Step 2: Discover custom logger utilities
    const discoveredLoggerNames = await discoverLoggerUtils(workspaceRoot);

    // Step 3: Build log patterns
    const logPatterns: LogPattern[] = [
        ...BUILTIN_LOG_PATTERNS,
        ...buildCustomPatterns(config.customLogPatterns),
        ...buildAutoDiscoveredPatterns(discoveredLoggerNames),
    ];

    // Step 4: Parse all files
    progress.report('Parsing files...', 10);
    const parsedFiles = await parseAllFiles(files, logPatterns, progress, token);
    if (token.isCancellationRequested) { throw new Error('Cancelled'); }

    // Step 5: Build symbol table
    progress.report('Building symbol table...', 10);
    const symbolTable = buildSymbolTable(parsedFiles);

    // Step 6: Ensure output directories exist
    await ensureDir(outputDir);
    await ensureDir(path.join(outputDir, 'flows'));
    await ensureDir(path.join(outputDir, 'logs'));

    let flowCount = 0;
    let flows: import('./types').CodeFlow[] = [];

    if (!options.logsOnly) {
        // Step 7: Resolve flows and emit
        progress.report('Resolving code flows...', 10);
        flows = resolveFlows(symbolTable, config.maxDepth);
        flowCount = flows.length;

        progress.report(`Writing ${flows.length} flow maps...`, 10);
        const indexContent = emitIndex(flows, symbolTable, workspaceRoot);
        await fs.promises.writeFile(path.join(outputDir, 'index.md'), indexContent, 'utf-8');

        for (const flow of flows) {
            const flowContent = emitFlow(flow, workspaceRoot);
            const fileName = sanitizeFileName(flow.name) + '.md';
            await fs.promises.writeFile(path.join(outputDir, 'flows', fileName), flowContent, 'utf-8');
        }
    }

    if (!options.flowsOnly) {
        // Step 8: Emit log maps
        progress.report('Writing log maps...', 10);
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
    progress.report('Generating Copilot instructions...', 5);
    const logSummary = buildLogSummary(symbolTable);
    const instructionsContent = emitCopilotInstructions(flows, symbolTable, logSummary);
    const instructionsDir = path.join(workspaceRoot, '.github', 'instructions');
    await ensureDir(instructionsDir);
    await fs.promises.writeFile(
        path.join(instructionsDir, 'codeflow-map.instructions.md'),
        instructionsContent,
        'utf-8'
    );

    // Step 11: Memory layer — ingest into SQLite knowledge store
    let factCount = 0;
    let logCount = 0;
    try {
        progress.report('Building knowledge store...', 5);
        const dbPath = path.join(outputDir, 'knowledge.db');
        const store = await MemoryStore.open(dbPath);
        const db = store.getDatabase();

        // Prune deleted files (temporal close)
        const existingPaths = new Set(files.map(f => f.absolutePath));
        store.pruneDeletedFiles(existingPaths);

        // Ingest all parsed data
        store.ingestAnalysis(symbolTable, flows);

        // Mine knowledge graph from analysis
        const kg = new KnowledgeGraph(db);
        factCount = kg.mineFromAnalysis(symbolTable, flows);

        // Count logs
        logCount = store.getLogCount();

        // Generate context stack (L0 + L1) as .md file
        progress.report('Generating context layers...', 5);
        const projectName = path.basename(workspaceRoot);
        const layers = new MemoryLayers(store, db, projectName);
        const contextStack = layers.generateContextStack();
        await fs.promises.writeFile(
            path.join(outputDir, 'context.md'),
            contextStack,
            'utf-8'
        );

        // Save and close
        store.save();
        store.close();
    } catch (err) {
        // Memory layer is non-fatal — log and continue
        progress.report(`Knowledge store: ${err instanceof Error ? err.message : 'failed'}`, 0);
    }

    return {
        flowCount,
        fileCount: files.length,
        functionCount: symbolTable.functions.size,
        factCount,
        logCount,
    };
}

/** Parse all files using appropriate parsers */
async function parseAllFiles(
    files: WalkedFile[],
    logPatterns: LogPattern[],
    progress: ProgressReporter,
    token: CancellationToken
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
            progress.report(`Parsed ${processed}/${total} files...`, (50 / total) * 40);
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
        // doesn't exist
    }
}
