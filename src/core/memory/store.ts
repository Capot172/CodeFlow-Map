/**
 * MemoryStore — SQLite-backed persistent storage for code analysis.
 * Uses sql.js (WASM) for portability — no native compilation needed.
 *
 * Adapted from MemPalace's temporal knowledge graph pattern:
 * - Functions, calls, logs tracked with discovery timestamps
 * - File hashes for incremental analysis (skip unchanged)
 * - Temporal validity on call edges (valid_from / valid_to)
 * - Parser confidence scores (1.0 for ts-morph, lower for regex)
 */

import * as fs from 'fs';
import * as path from 'path';
import type { Database as SqlJsDatabase } from 'sql.js';
import type { FunctionInfo, ParsedFile, CodeFlow, FlowEdge, LogStatement, SymbolTable } from '../types';

export interface StoredFunction {
    id: number;
    qualifiedName: string;
    name: string;
    filePath: string;
    line: number;
    endLine: number;
    signature: string;
    isEntryPoint: boolean;
    parserConfidence: number;
    discoveredAt: string;
    lastSeenAt: string;
    fileHash: string;
}

export interface StoredFact {
    id: number;
    subject: string;
    predicate: string;
    object: string;
    validFrom: string;
    validTo: string | null;
    confidence: number;
    source: string;
}

export interface FileRecord {
    filePath: string;
    language: string;
    hash: string;
    lastAnalyzedAt: string;
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS functions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    qualified_name TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    line INTEGER NOT NULL,
    end_line INTEGER NOT NULL,
    signature TEXT NOT NULL,
    is_entry_point INTEGER DEFAULT 0,
    parser_confidence REAL DEFAULT 1.0,
    discovered_at TEXT NOT NULL,
    last_seen_at TEXT NOT NULL,
    file_hash TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS calls (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    caller_id INTEGER NOT NULL REFERENCES functions(id),
    callee_id INTEGER NOT NULL REFERENCES functions(id),
    caller_line INTEGER,
    valid_from TEXT NOT NULL,
    valid_to TEXT,
    UNIQUE(caller_id, callee_id, caller_line)
);

CREATE TABLE IF NOT EXISTS logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    function_id INTEGER NOT NULL REFERENCES functions(id),
    line INTEGER NOT NULL,
    text TEXT NOT NULL,
    level TEXT NOT NULL,
    file_path TEXT NOT NULL,
    discovered_at TEXT NOT NULL,
    last_seen_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS flows (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    entry_point_id INTEGER REFERENCES functions(id),
    chain_json TEXT NOT NULL,
    generated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS files (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    file_path TEXT UNIQUE NOT NULL,
    language TEXT NOT NULL,
    hash TEXT NOT NULL,
    last_analyzed_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS facts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    subject TEXT NOT NULL,
    predicate TEXT NOT NULL,
    object TEXT NOT NULL,
    valid_from TEXT NOT NULL,
    valid_to TEXT,
    confidence REAL DEFAULT 1.0,
    source TEXT
);

CREATE INDEX IF NOT EXISTS idx_functions_file ON functions(file_path);
CREATE INDEX IF NOT EXISTS idx_functions_name ON functions(qualified_name);
CREATE INDEX IF NOT EXISTS idx_calls_caller ON calls(caller_id);
CREATE INDEX IF NOT EXISTS idx_calls_callee ON calls(callee_id);
CREATE INDEX IF NOT EXISTS idx_logs_function ON logs(function_id);
CREATE INDEX IF NOT EXISTS idx_facts_subject ON facts(subject);
CREATE INDEX IF NOT EXISTS idx_facts_predicate ON facts(predicate);
CREATE INDEX IF NOT EXISTS idx_facts_temporal ON facts(valid_from, valid_to);
CREATE INDEX IF NOT EXISTS idx_files_path ON files(file_path);
`;

export class MemoryStore {
    private db: SqlJsDatabase;
    private dbPath: string;

    private constructor(db: SqlJsDatabase, dbPath: string) {
        this.db = db;
        this.dbPath = dbPath;
    }

    /** Expose the underlying database for KnowledgeGraph and MemoryLayers */
    getDatabase(): SqlJsDatabase {
        return this.db;
    }

    /** Open or create a knowledge DB at the given path */
    static async open(dbPath: string): Promise<MemoryStore> {
        const initSqlJs = (await import('sql.js')).default;
        const SQL = await initSqlJs();

        let db: SqlJsDatabase;
        if (fs.existsSync(dbPath)) {
            const buffer = fs.readFileSync(dbPath);
            db = new SQL.Database(buffer);
        } else {
            db = new SQL.Database();
        }

        db.run(SCHEMA_SQL);
        const store = new MemoryStore(db, dbPath);
        return store;
    }

    /** Persist DB to disk */
    save(): void {
        const dir = path.dirname(this.dbPath);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        const data = this.db.export();
        fs.writeFileSync(this.dbPath, Buffer.from(data));
    }

    /** Close the database */
    close(): void {
        this.db.close();
    }

    // ── File tracking (incremental analysis) ──────────────────────────

    /** Check if a file has changed since last analysis */
    getFileRecord(filePath: string): FileRecord | null {
        const rows = this.db.exec(
            `SELECT file_path, language, hash, last_analyzed_at FROM files WHERE file_path = ?`,
            [filePath]
        );
        if (!rows.length || !rows[0].values.length) return null;
        const [fp, lang, hash, analyzed] = rows[0].values[0] as [string, string, string, string];
        return { filePath: fp, language: lang, hash, lastAnalyzedAt: analyzed };
    }

    /** Upsert a file record after analysis */
    upsertFile(filePath: string, language: string, hash: string): void {
        const now = new Date().toISOString();
        this.db.run(
            `INSERT INTO files (file_path, language, hash, last_analyzed_at)
             VALUES (?, ?, ?, ?)
             ON CONFLICT(file_path) DO UPDATE SET
                language = excluded.language,
                hash = excluded.hash,
                last_analyzed_at = excluded.last_analyzed_at`,
            [filePath, language, hash, now]
        );
    }

    /** Get all tracked file paths */
    getAllFiles(): FileRecord[] {
        const rows = this.db.exec(`SELECT file_path, language, hash, last_analyzed_at FROM files`);
        if (!rows.length) return [];
        return rows[0].values.map(([fp, lang, hash, analyzed]) => ({
            filePath: fp as string,
            language: lang as string,
            hash: hash as string,
            lastAnalyzedAt: analyzed as string,
        }));
    }

    /** Remove records for files that no longer exist */
    pruneDeletedFiles(existingPaths: Set<string>): number {
        const allFiles = this.getAllFiles();
        let pruned = 0;
        for (const f of allFiles) {
            if (!existingPaths.has(f.filePath)) {
                this.db.run(`DELETE FROM files WHERE file_path = ?`, [f.filePath]);
                this.db.run(`DELETE FROM logs WHERE file_path = ?`, [f.filePath]);
                // Invalidate functions from deleted files
                const now = new Date().toISOString();
                const funcRows = this.db.exec(
                    `SELECT id FROM functions WHERE file_path = ?`, [f.filePath]
                );
                if (funcRows.length && funcRows[0].values.length) {
                    for (const [funcId] of funcRows[0].values) {
                        this.db.run(
                            `UPDATE calls SET valid_to = ? WHERE (caller_id = ? OR callee_id = ?) AND valid_to IS NULL`,
                            [now, funcId, funcId]
                        );
                    }
                }
                this.db.run(`DELETE FROM functions WHERE file_path = ?`, [f.filePath]);
                pruned++;
            }
        }
        return pruned;
    }

    // ── Function storage ──────────────────────────────────────────────

    /** Upsert a function (from parsing). Returns the function's row ID. */
    upsertFunction(fn: FunctionInfo, fileHash: string, confidence: number = 1.0): number {
        const now = new Date().toISOString();
        this.db.run(
            `INSERT INTO functions (qualified_name, name, file_path, line, end_line, signature, is_entry_point, parser_confidence, discovered_at, last_seen_at, file_hash)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(qualified_name) DO UPDATE SET
                name = excluded.name,
                file_path = excluded.file_path,
                line = excluded.line,
                end_line = excluded.end_line,
                signature = excluded.signature,
                is_entry_point = excluded.is_entry_point,
                parser_confidence = excluded.parser_confidence,
                last_seen_at = excluded.last_seen_at,
                file_hash = excluded.file_hash`,
            [fn.qualifiedName, fn.name, fn.filePath, fn.line, fn.endLine, fn.signature,
            fn.isEntryPoint ? 1 : 0, confidence, now, now, fileHash]
        );
        const idRows = this.db.exec(
            `SELECT id FROM functions WHERE qualified_name = ?`, [fn.qualifiedName]
        );
        return idRows[0].values[0][0] as number;
    }

    /** Get a function by qualified name */
    getFunction(qualifiedName: string): StoredFunction | null {
        const rows = this.db.exec(
            `SELECT id, qualified_name, name, file_path, line, end_line, signature,
                    is_entry_point, parser_confidence, discovered_at, last_seen_at, file_hash
             FROM functions WHERE qualified_name = ?`,
            [qualifiedName]
        );
        if (!rows.length || !rows[0].values.length) return null;
        return this.rowToFunction(rows[0].values[0]);
    }

    /** Get all functions in a file */
    getFunctionsByFile(filePath: string): StoredFunction[] {
        const rows = this.db.exec(
            `SELECT id, qualified_name, name, file_path, line, end_line, signature,
                    is_entry_point, parser_confidence, discovered_at, last_seen_at, file_hash
             FROM functions WHERE file_path = ?`,
            [filePath]
        );
        if (!rows.length) return [];
        return rows[0].values.map(r => this.rowToFunction(r));
    }

    /** Get all entry points */
    getEntryPoints(): StoredFunction[] {
        const rows = this.db.exec(
            `SELECT id, qualified_name, name, file_path, line, end_line, signature,
                    is_entry_point, parser_confidence, discovered_at, last_seen_at, file_hash
             FROM functions WHERE is_entry_point = 1`
        );
        if (!rows.length) return [];
        return rows[0].values.map(r => this.rowToFunction(r));
    }

    /** Get total function count */
    getFunctionCount(): number {
        const rows = this.db.exec(`SELECT COUNT(*) FROM functions`);
        return (rows[0]?.values[0]?.[0] as number) ?? 0;
    }

    // ── Call edges ────────────────────────────────────────────────────

    /** Record a call edge between two functions */
    upsertCall(callerId: number, calleeId: number, callerLine?: number): void {
        const now = new Date().toISOString();
        this.db.run(
            `INSERT INTO calls (caller_id, callee_id, caller_line, valid_from)
             VALUES (?, ?, ?, ?)
             ON CONFLICT(caller_id, callee_id, caller_line) DO UPDATE SET
                valid_to = NULL`,
            [callerId, calleeId, callerLine ?? null, now]
        );
    }

    /** Invalidate call edges that are no longer seen (temporal close) */
    invalidateCallsFrom(callerId: number, validCalleeIds: Set<number>): void {
        const now = new Date().toISOString();
        const existingRows = this.db.exec(
            `SELECT id, callee_id FROM calls WHERE caller_id = ? AND valid_to IS NULL`,
            [callerId]
        );
        if (!existingRows.length) return;
        for (const [edgeId, calleeId] of existingRows[0].values) {
            if (!validCalleeIds.has(calleeId as number)) {
                this.db.run(`UPDATE calls SET valid_to = ? WHERE id = ?`, [now, edgeId]);
            }
        }
    }

    /** Get active callees of a function */
    getCallees(qualifiedName: string): StoredFunction[] {
        const rows = this.db.exec(
            `SELECT f.id, f.qualified_name, f.name, f.file_path, f.line, f.end_line,
                    f.signature, f.is_entry_point, f.parser_confidence, f.discovered_at,
                    f.last_seen_at, f.file_hash
             FROM calls c
             JOIN functions caller ON c.caller_id = caller.id
             JOIN functions f ON c.callee_id = f.id
             WHERE caller.qualified_name = ? AND c.valid_to IS NULL`,
            [qualifiedName]
        );
        if (!rows.length) return [];
        return rows[0].values.map(r => this.rowToFunction(r));
    }

    /** Get active callers of a function */
    getCallers(qualifiedName: string): StoredFunction[] {
        const rows = this.db.exec(
            `SELECT f.id, f.qualified_name, f.name, f.file_path, f.line, f.end_line,
                    f.signature, f.is_entry_point, f.parser_confidence, f.discovered_at,
                    f.last_seen_at, f.file_hash
             FROM calls c
             JOIN functions f ON c.caller_id = f.id
             JOIN functions callee ON c.callee_id = callee.id
             WHERE callee.qualified_name = ? AND c.valid_to IS NULL`,
            [qualifiedName]
        );
        if (!rows.length) return [];
        return rows[0].values.map(r => this.rowToFunction(r));
    }

    // ── Log storage ──────────────────────────────────────────────────

    /** Upsert logs for a function (replaces existing logs for that function) */
    upsertLogs(functionId: number, logs: LogStatement[]): void {
        const now = new Date().toISOString();
        // Clear existing logs for this function
        this.db.run(`DELETE FROM logs WHERE function_id = ?`, [functionId]);

        for (const log of logs) {
            this.db.run(
                `INSERT INTO logs (function_id, line, text, level, file_path, discovered_at, last_seen_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [functionId, log.line, log.text, log.level, log.filePath, now, now]
            );
        }
    }

    /** Get logs for a function */
    getLogsByFunction(qualifiedName: string): LogStatement[] {
        const rows = this.db.exec(
            `SELECT l.line, l.text, l.level, l.file_path
             FROM logs l
             JOIN functions f ON l.function_id = f.id
             WHERE f.qualified_name = ?
             ORDER BY l.line`,
            [qualifiedName]
        );
        if (!rows.length) return [];
        return rows[0].values.map(([line, text, level, fp]) => ({
            line: line as number,
            text: text as string,
            level: level as import('../types').LogLevel,
            filePath: fp as string,
        }));
    }

    /** Get functions that contain a log matching the given text (for debug-from-log) */
    findFunctionsByLogText(searchText: string): Array<{ fn: StoredFunction; log: LogStatement }> {
        const rows = this.db.exec(
            `SELECT f.id, f.qualified_name, f.name, f.file_path, f.line, f.end_line,
                    f.signature, f.is_entry_point, f.parser_confidence, f.discovered_at,
                    f.last_seen_at, f.file_hash,
                    l.line as log_line, l.text, l.level, l.file_path as log_file
             FROM logs l
             JOIN functions f ON l.function_id = f.id
             WHERE l.text LIKE ?`,
            [`%${searchText}%`]
        );
        if (!rows.length) return [];
        return rows[0].values.map(r => ({
            fn: this.rowToFunction(r.slice(0, 12)),
            log: {
                line: r[12] as number,
                text: r[13] as string,
                level: r[14] as import('../types').LogLevel,
                filePath: r[15] as string,
            },
        }));
    }

    /** Get total log count */
    getLogCount(): number {
        const rows = this.db.exec(`SELECT COUNT(*) FROM logs`);
        return (rows[0]?.values[0]?.[0] as number) ?? 0;
    }

    // ── Flow storage ─────────────────────────────────────────────────

    /** Store a resolved flow */
    storeFlow(flow: CodeFlow): void {
        const now = new Date().toISOString();
        const entryRows = this.db.exec(
            `SELECT id FROM functions WHERE qualified_name = ?`,
            [flow.entryPoint.qualifiedName]
        );
        const entryId = entryRows.length ? (entryRows[0].values[0][0] as number) : null;

        this.db.run(
            `INSERT OR REPLACE INTO flows (name, entry_point_id, chain_json, generated_at)
             VALUES (?, ?, ?, ?)`,
            [flow.name, entryId, JSON.stringify(flow.chain), now]
        );
    }

    /** Get all stored flows */
    getFlows(): Array<{ name: string; entryPoint: string | null; chainLength: number; generatedAt: string }> {
        const rows = this.db.exec(
            `SELECT fl.name, f.qualified_name, fl.chain_json, fl.generated_at
             FROM flows fl
             LEFT JOIN functions f ON fl.entry_point_id = f.id`
        );
        if (!rows.length) return [];
        return rows[0].values.map(([name, ep, chain, gen]) => ({
            name: name as string,
            entryPoint: ep as string | null,
            chainLength: (JSON.parse(chain as string) as FlowEdge[]).length,
            generatedAt: gen as string,
        }));
    }

    // ── Ingest from pipeline results ─────────────────────────────────

    /** Ingest a complete analysis into the store */
    ingestAnalysis(symbolTable: SymbolTable, flows: CodeFlow[], parserType: string = 'ts-morph'): void {
        const confidence = parserType === 'ts-morph' ? 1.0 : 0.7;

        // Map qualified names to DB IDs
        const funcIdMap = new Map<string, number>();

        // Ingest all functions
        for (const [, parsed] of symbolTable.files) {
            for (const fn of parsed.functions) {
                const id = this.upsertFunction(fn, parsed.hash, confidence);
                funcIdMap.set(fn.qualifiedName, id);
                // Ingest logs
                if (fn.logs.length > 0) {
                    this.upsertLogs(id, fn.logs);
                }
            }
            // Track the file
            this.upsertFile(parsed.filePath, parsed.language, parsed.hash);
        }

        // Ingest call edges with temporal tracking
        for (const [, parsed] of symbolTable.files) {
            for (const fn of parsed.functions) {
                const callerId = funcIdMap.get(fn.qualifiedName);
                if (!callerId) continue;

                const validCalleeIds = new Set<number>();
                for (const calleeName of fn.calls) {
                    // Try to find the callee in our symbol table
                    const calleeId = funcIdMap.get(calleeName);
                    if (calleeId) {
                        this.upsertCall(callerId, calleeId);
                        validCalleeIds.add(calleeId);
                    }
                }
                // Invalidate removed calls (temporal close)
                this.invalidateCallsFrom(callerId, validCalleeIds);
            }
        }

        // Ingest flows
        for (const flow of flows) {
            this.storeFlow(flow);
        }
    }

    // ── Stats ────────────────────────────────────────────────────────

    /** Get summary stats for the knowledge store */
    getStats(): {
        functionCount: number;
        fileCount: number;
        callEdgeCount: number;
        logCount: number;
        flowCount: number;
        factCount: number;
        entryPointCount: number;
    } {
        const count = (sql: string): number => {
            const r = this.db.exec(sql);
            return (r[0]?.values[0]?.[0] as number) ?? 0;
        };
        return {
            functionCount: count(`SELECT COUNT(*) FROM functions`),
            fileCount: count(`SELECT COUNT(*) FROM files`),
            callEdgeCount: count(`SELECT COUNT(*) FROM calls WHERE valid_to IS NULL`),
            logCount: count(`SELECT COUNT(*) FROM logs`),
            flowCount: count(`SELECT COUNT(*) FROM flows`),
            factCount: count(`SELECT COUNT(*) FROM facts WHERE valid_to IS NULL`),
            entryPointCount: count(`SELECT COUNT(*) FROM functions WHERE is_entry_point = 1`),
        };
    }

    /** Get language breakdown */
    getLanguageBreakdown(): Map<string, number> {
        const rows = this.db.exec(
            `SELECT language, COUNT(*) FROM files GROUP BY language ORDER BY COUNT(*) DESC`
        );
        const result = new Map<string, number>();
        if (rows.length) {
            for (const [lang, count] of rows[0].values) {
                result.set(lang as string, count as number);
            }
        }
        return result;
    }

    // ── Internal helpers ─────────────────────────────────────────────

    private rowToFunction(row: unknown[]): StoredFunction {
        return {
            id: row[0] as number,
            qualifiedName: row[1] as string,
            name: row[2] as string,
            filePath: row[3] as string,
            line: row[4] as number,
            endLine: row[5] as number,
            signature: row[6] as string,
            isEntryPoint: (row[7] as number) === 1,
            parserConfidence: row[8] as number,
            discoveredAt: row[9] as string,
            lastSeenAt: row[10] as string,
            fileHash: row[11] as string,
        };
    }
}
