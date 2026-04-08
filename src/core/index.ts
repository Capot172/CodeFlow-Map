// Core engine — portable, no vscode dependency
export { runPipeline, loadConfig, cleanOutput } from './pipeline';
export type {
    CodeFlowConfig,
    PipelineResult,
    PipelineOptions,
    ProgressReporter,
    CancellationToken,
    FunctionInfo,
    ParsedFile,
    SymbolTable,
    CodeFlow,
    FlowEdge,
    LogPattern,
    LogStatement,
    LogLevel,
    ILanguageParser,
} from './types';

// Memory layer — SQLite + .md hybrid
export { MemoryStore, KnowledgeGraph, MemoryLayers, MemoryRetrieval } from './memory';
export type {
    StoredFunction,
    StoredFact,
    FileRecord,
    FactPredicate,
    FactQuery,
    LayerOutput,
    L3QueryType,
    RetrievalFilter,
    RetrievalResult,
    FunctionDetail,
} from './memory';
