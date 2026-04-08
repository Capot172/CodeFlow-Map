/**
 * MemoryRetrieval — Unified search and retrieval interface.
 * Provides structured queries over the knowledge store.
 *
 * Adapts MemPalace's metadata-filtered retrieval pattern:
 * - Filter by module, file, entry-point status, log level
 * - Compound queries (AND/OR)
 * - Results ranked by relevance (confidence, call density)
 */

import { MemoryStore, StoredFunction } from './store';
import { KnowledgeGraph, FactQuery } from './knowledge';
import { MemoryLayers, L3QueryType } from './layers';
import type { Database as SqlJsDatabase, SqlValue } from 'sql.js';
import type { LogStatement } from '../types';

export interface RetrievalFilter {
    module?: string;
    filePath?: string;
    isEntryPoint?: boolean;
    hasLogs?: boolean;
    logLevel?: string;
    minConfidence?: number;
    namePattern?: string;
}

export interface RetrievalResult {
    functions: StoredFunction[];
    totalMatches: number;
    query: string;
    filters: RetrievalFilter;
}

export interface FunctionDetail {
    function: StoredFunction;
    callers: StoredFunction[];
    callees: StoredFunction[];
    logs: LogStatement[];
    facts: import('./store').StoredFact[];
    module: string | null;
}

export class MemoryRetrieval {
    private kg: KnowledgeGraph;
    private layers: MemoryLayers;

    constructor(
        private store: MemoryStore,
        private db: SqlJsDatabase,
        projectName: string
    ) {
        this.kg = new KnowledgeGraph(db);
        this.layers = new MemoryLayers(store, db, projectName);
    }

    /** Search functions with metadata filters */
    search(query: string, filter?: RetrievalFilter): RetrievalResult {
        const conditions: string[] = [];
        const params: SqlValue[] = [];

        if (query) {
            conditions.push(`(qualified_name LIKE ? OR name LIKE ?)`);
            params.push(`%${query}%`, `%${query}%`);
        }

        if (filter?.filePath) {
            conditions.push(`file_path LIKE ?`);
            params.push(`%${filter.filePath}%`);
        }

        if (filter?.isEntryPoint !== undefined) {
            conditions.push(`is_entry_point = ?`);
            params.push(filter.isEntryPoint ? 1 : 0);
        }

        if (filter?.minConfidence) {
            conditions.push(`parser_confidence >= ?`);
            params.push(filter.minConfidence);
        }

        if (filter?.namePattern) {
            conditions.push(`name LIKE ?`);
            params.push(`%${filter.namePattern}%`);
        }

        const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
        const countRows = this.db.exec(`SELECT COUNT(*) FROM functions ${where}`, params);
        const totalMatches = (countRows[0]?.values[0]?.[0] as number) ?? 0;

        const rows = this.db.exec(
            `SELECT id, qualified_name, name, file_path, line, end_line, signature,
                    is_entry_point, parser_confidence, discovered_at, last_seen_at, file_hash
             FROM functions ${where}
             ORDER BY is_entry_point DESC, parser_confidence DESC, name
             LIMIT 50`,
            params
        );

        let functions: StoredFunction[] = [];
        if (rows.length) {
            functions = rows[0].values.map(r => ({
                id: r[0] as number,
                qualifiedName: r[1] as string,
                name: r[2] as string,
                filePath: r[3] as string,
                line: r[4] as number,
                endLine: r[5] as number,
                signature: r[6] as string,
                isEntryPoint: (r[7] as number) === 1,
                parserConfidence: r[8] as number,
                discoveredAt: r[9] as string,
                lastSeenAt: r[10] as string,
                fileHash: r[11] as string,
            }));
        }

        // Post-filter by module if specified (requires knowledge graph lookup)
        if (filter?.module) {
            const moduleMembers = new Set(
                this.kg.query({ predicate: 'belongs_to_module', object: filter.module })
                    .map(f => f.subject)
            );
            functions = functions.filter(f => moduleMembers.has(f.qualifiedName));
        }

        // Post-filter by hasLogs
        if (filter?.hasLogs !== undefined) {
            functions = functions.filter(f => {
                const logs = this.store.getLogsByFunction(f.qualifiedName);
                return filter.hasLogs ? logs.length > 0 : logs.length === 0;
            });
        }

        // Post-filter by logLevel
        if (filter?.logLevel) {
            functions = functions.filter(f => {
                const logs = this.store.getLogsByFunction(f.qualifiedName);
                return logs.some(l => l.level === filter.logLevel);
            });
        }

        return {
            functions,
            totalMatches,
            query,
            filters: filter ?? {},
        };
    }

    /** Get complete detail for a single function */
    detail(qualifiedName: string): FunctionDetail | null {
        const fn = this.store.getFunction(qualifiedName);
        if (!fn) return null;

        const callers = this.store.getCallers(qualifiedName);
        const callees = this.store.getCallees(qualifiedName);
        const logs = this.store.getLogsByFunction(qualifiedName);
        const facts = this.kg.about(qualifiedName);

        const moduleFact = facts.find(f => f.predicate === 'belongs_to_module');

        return {
            function: fn,
            callers,
            callees,
            logs,
            facts,
            module: moduleFact?.object ?? null,
        };
    }

    /** Find the function that produced a given log message */
    traceLog(logText: string): FunctionDetail[] {
        const results = this.store.findFunctionsByLogText(logText);
        return results.map(r => this.detail(r.fn.qualifiedName)).filter((d): d is FunctionDetail => d !== null);
    }

    /** Get the full call chain from a function */
    traceFunction(qualifiedName: string): string {
        const result = this.layers.generateL3(qualifiedName, 'trace');
        return result.content;
    }

    /** Get layer output (for direct Copilot consumption) */
    getLayer(layer: 'L0' | 'L1'): string {
        if (layer === 'L0') return this.layers.generateL0().content;
        return this.layers.generateL1().content;
    }

    /** Get module detail */
    getModuleDetail(moduleOrFile: string): string {
        return this.layers.generateL2(moduleOrFile).content;
    }

    /** Run a deep L3 query */
    deepQuery(query: string, type: L3QueryType = 'search'): string {
        return this.layers.generateL3(query, type).content;
    }

    /** Get the full context stack (L0+L1) for Copilot auto-loading */
    getContextStack(): string {
        return this.layers.generateContextStack();
    }

    /** Get complexity hotspots */
    getHotspots(): string {
        return this.layers.generateL3('', 'hotspots').content;
    }

    /** Get knowledge graph facts */
    queryFacts(q: FactQuery): import('./store').StoredFact[] {
        return this.kg.query(q);
    }
}
