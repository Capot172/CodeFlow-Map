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
    ExternalCall,
    LogPattern,
    LogStatement,
    LogLevel,
    ILanguageParser,
} from './types';



// Memory layer — MemPalace-inspired session memory bank
export { MemoryStore, KnowledgeGraph, MemoryLayers, MemoryRetrieval } from './memory';
export type {
    Session,
    Memory,
    Entity,
    StoredTriple,
    TripleQuery,
    LayerOutput,
} from './memory';
