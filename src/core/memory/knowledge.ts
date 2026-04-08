/**
 * KnowledgeGraph — Temporal fact storage about the codebase.
 * Adapted from MemPalace's temporal RDF triple pattern.
 *
 * Facts have validity windows (valid_from / valid_to) so we can:
 * - Track when a function started/stopped calling another
 * - Know when a log statement appeared or disappeared
 * - See how the architecture evolved over time
 *
 * Predicates model code relationships:
 *   calls, called_by, logs_at_level, exports, imports,
 *   entry_point_of, depends_on, changed_since, has_log_count, etc.
 */

import type { Database as SqlJsDatabase, SqlValue } from 'sql.js';
import type { StoredFact } from './store';

export type FactPredicate =
    | 'calls'
    | 'called_by'
    | 'logs_at_level'
    | 'exports'
    | 'imports'
    | 'entry_point_of'
    | 'depends_on'
    | 'belongs_to_module'
    | 'has_log_count'
    | 'changed_since'
    | 'parser_type';

export interface FactQuery {
    subject?: string;
    predicate?: FactPredicate | string;
    object?: string;
    asOf?: string;           // Point-in-time query (default: now)
    includeExpired?: boolean; // Include facts with valid_to set
}

export class KnowledgeGraph {
    constructor(private db: SqlJsDatabase) { }

    /** Assert a new fact. If identical fact exists and is active, update its timestamp. */
    assert(
        subject: string,
        predicate: string,
        object: string,
        confidence: number = 1.0,
        source: string = 'analysis'
    ): void {
        const now = new Date().toISOString();

        // Check for existing active identical fact
        const existing = this.db.exec(
            `SELECT id FROM facts
             WHERE subject = ? AND predicate = ? AND object = ? AND valid_to IS NULL`,
            [subject, predicate, object]
        );

        if (existing.length && existing[0].values.length) {
            // Fact already exists and is active — no-op (it's still true)
            return;
        }

        this.db.run(
            `INSERT INTO facts (subject, predicate, object, valid_from, valid_to, confidence, source)
             VALUES (?, ?, ?, ?, NULL, ?, ?)`,
            [subject, predicate, object, now, confidence, source]
        );
    }

    /** Retract (temporally close) a fact — marks it as no longer valid. */
    retract(subject: string, predicate: string, object: string): void {
        const now = new Date().toISOString();
        this.db.run(
            `UPDATE facts SET valid_to = ?
             WHERE subject = ? AND predicate = ? AND object = ? AND valid_to IS NULL`,
            [now, subject, predicate, object]
        );
    }

    /** Retract all facts matching a subject+predicate (e.g., all "calls" from function X). */
    retractAll(subject: string, predicate: string): void {
        const now = new Date().toISOString();
        this.db.run(
            `UPDATE facts SET valid_to = ?
             WHERE subject = ? AND predicate = ? AND valid_to IS NULL`,
            [now, subject, predicate]
        );
    }

    /** Query facts with optional filters. Supports point-in-time queries. */
    query(q: FactQuery): StoredFact[] {
        const conditions: string[] = [];
        const params: SqlValue[] = [];

        if (q.subject) {
            conditions.push(`subject = ?`);
            params.push(q.subject);
        }
        if (q.predicate) {
            conditions.push(`predicate = ?`);
            params.push(q.predicate);
        }
        if (q.object) {
            conditions.push(`object = ?`);
            params.push(q.object);
        }

        if (!q.includeExpired) {
            if (q.asOf) {
                // Point-in-time: valid_from <= asOf AND (valid_to IS NULL OR valid_to > asOf)
                conditions.push(`valid_from <= ?`);
                params.push(q.asOf);
                conditions.push(`(valid_to IS NULL OR valid_to > ?)`);
                params.push(q.asOf);
            } else {
                // Current facts only
                conditions.push(`valid_to IS NULL`);
            }
        }

        const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
        const rows = this.db.exec(
            `SELECT id, subject, predicate, object, valid_from, valid_to, confidence, source
             FROM facts ${where}
             ORDER BY valid_from DESC`,
            params
        );

        if (!rows.length) return [];
        return rows[0].values.map(r => ({
            id: r[0] as number,
            subject: r[1] as string,
            predicate: r[2] as string,
            object: r[3] as string,
            validFrom: r[4] as string,
            validTo: r[5] as string | null,
            confidence: r[6] as number,
            source: r[7] as string,
        }));
    }

    /** Get all active facts about a subject (e.g., a function or module). */
    about(subject: string): StoredFact[] {
        return this.query({ subject });
    }

    /** Get the history of a subject — all facts including expired ones. */
    history(subject: string): StoredFact[] {
        return this.query({ subject, includeExpired: true });
    }

    /**
     * Mine facts from analysis results.
     * Called after pipeline completes to populate the knowledge graph
     * with derived relationships.
     */
    mineFromAnalysis(
        symbolTable: import('../types').SymbolTable,
        flows: import('../types').CodeFlow[]
    ): number {
        let factCount = 0;

        // Derive module membership from file paths
        const moduleMap = new Map<string, Set<string>>();
        for (const [, parsed] of symbolTable.files) {
            // Extract module name from path (directory name)
            const parts = parsed.filePath.replace(/\\/g, '/').split('/');
            const module = parts.length > 1 ? parts[parts.length - 2] : 'root';

            if (!moduleMap.has(module)) moduleMap.set(module, new Set());

            for (const fn of parsed.functions) {
                // Module membership
                this.assert(fn.qualifiedName, 'belongs_to_module', module, 1.0, 'analysis');
                moduleMap.get(module)!.add(fn.qualifiedName);
                factCount++;

                // Call relationships
                for (const callee of fn.calls) {
                    if (symbolTable.functions.has(callee)) {
                        this.assert(fn.qualifiedName, 'calls', callee, 1.0, 'analysis');
                        this.assert(callee, 'called_by', fn.qualifiedName, 1.0, 'analysis');
                        factCount += 2;
                    }
                }

                // Log level facts
                const levelCounts = new Map<string, number>();
                for (const log of fn.logs) {
                    levelCounts.set(log.level, (levelCounts.get(log.level) ?? 0) + 1);
                }
                for (const [level, count] of levelCounts) {
                    this.assert(fn.qualifiedName, 'logs_at_level', `${level}:${count}`, 1.0, 'analysis');
                    factCount++;
                }

                if (fn.logs.length > 0) {
                    this.assert(fn.qualifiedName, 'has_log_count', String(fn.logs.length), 1.0, 'analysis');
                    factCount++;
                }

                // Entry point facts
                if (fn.isEntryPoint) {
                    this.assert(fn.qualifiedName, 'entry_point_of', module, 1.0, 'analysis');
                    factCount++;
                }
            }
        }

        // Module dependency facts
        for (const [module, funcs] of moduleMap) {
            for (const funcName of funcs) {
                const fn = symbolTable.functions.get(funcName);
                if (!fn) continue;
                for (const callee of fn.calls) {
                    const calleeFunc = symbolTable.functions.get(callee);
                    if (!calleeFunc) continue;
                    const calleeParts = calleeFunc.filePath.replace(/\\/g, '/').split('/');
                    const calleeModule = calleeParts.length > 1 ? calleeParts[calleeParts.length - 2] : 'root';
                    if (calleeModule !== module) {
                        this.assert(module, 'depends_on', calleeModule, 0.9, 'inferred');
                        factCount++;
                    }
                }
            }
        }

        // Flow facts
        for (const flow of flows) {
            this.assert(flow.entryPoint.qualifiedName, 'entry_point_of', flow.name, 1.0, 'analysis');
            factCount++;
        }

        return factCount;
    }

    /** Get count of active facts */
    getActiveFactCount(): number {
        const rows = this.db.exec(`SELECT COUNT(*) FROM facts WHERE valid_to IS NULL`);
        return (rows[0]?.values[0]?.[0] as number) ?? 0;
    }

    /** Get all distinct predicates in use */
    getPredicates(): string[] {
        const rows = this.db.exec(
            `SELECT DISTINCT predicate FROM facts WHERE valid_to IS NULL ORDER BY predicate`
        );
        if (!rows.length) return [];
        return rows[0].values.map(r => r[0] as string);
    }

    /** Get subjects with the most active facts (hotspots) */
    getHotspots(limit: number = 10): Array<{ subject: string; factCount: number }> {
        const rows = this.db.exec(
            `SELECT subject, COUNT(*) as cnt FROM facts
             WHERE valid_to IS NULL
             GROUP BY subject ORDER BY cnt DESC LIMIT ?`,
            [limit]
        );
        if (!rows.length) return [];
        return rows[0].values.map(r => ({
            subject: r[0] as string,
            factCount: r[1] as number,
        }));
    }
}
