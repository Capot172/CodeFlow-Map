/**
 * MemoryStore — Session memory bank for CodeFlow Map.
 * Inspired by MemPalace: stores what happened in chat sessions,
 * decisions made, findings discovered, patterns recognized.
 *
 * NOT a code analysis cache — the .md output files are the analysis product.
 * This is institutional knowledge about working with a codebase.
 *
 * Tables:
 *   sessions  — Each analysis/chat session with summary
 *   memories  — Verbatim chunks: findings, decisions, patterns (like MemPalace "drawers")
 *   entities  — People, projects, modules, concepts (like MemPalace entity registry)
 *   triples   — Temporal knowledge graph (entity relationships)
 */

import * as fs from 'fs';
import * as path from 'path';
import type { Database as SqlJsDatabase, SqlValue } from 'sql.js';

// ── Exported interfaces ──────────────────────────────────────────────

export interface Session {
    id: number;
    summary: string;
    startedAt: string;
    endedAt: string | null;
}

export interface Memory {
    id: number;
    content: string;
    sessionId: number | null;
    room: string;
    wing: string;
    importance: number;
    source: string;
    createdAt: string;
}

export interface Entity {
    id: number;
    name: string;
    entityType: string;
    properties: string;
    createdAt: string;
}

export interface StoredTriple {
    id: number;
    subject: string;
    predicate: string;
    object: string;
    validFrom: string;
    validTo: string | null;
    confidence: number;
    source: string;
}

// ── Schema ───────────────────────────────────────────────────────────

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    summary TEXT,
    started_at TEXT NOT NULL,
    ended_at TEXT
);

CREATE TABLE IF NOT EXISTS memories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    content TEXT NOT NULL,
    session_id INTEGER REFERENCES sessions(id),
    room TEXT NOT NULL DEFAULT 'general',
    wing TEXT NOT NULL DEFAULT 'global',
    importance INTEGER NOT NULL DEFAULT 3,
    source TEXT NOT NULL DEFAULT 'agent',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS entities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL,
    entity_type TEXT NOT NULL DEFAULT 'unknown',
    properties TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS triples (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    subject TEXT NOT NULL,
    predicate TEXT NOT NULL,
    object TEXT NOT NULL,
    valid_from TEXT NOT NULL,
    valid_to TEXT,
    confidence REAL DEFAULT 1.0,
    source TEXT
);

CREATE INDEX IF NOT EXISTS idx_memories_session ON memories(session_id);
CREATE INDEX IF NOT EXISTS idx_memories_room ON memories(room);
CREATE INDEX IF NOT EXISTS idx_memories_wing ON memories(wing);
CREATE INDEX IF NOT EXISTS idx_memories_importance ON memories(importance);
CREATE INDEX IF NOT EXISTS idx_entities_name ON entities(name);
CREATE INDEX IF NOT EXISTS idx_entities_type ON entities(entity_type);
CREATE INDEX IF NOT EXISTS idx_triples_subject ON triples(subject);
CREATE INDEX IF NOT EXISTS idx_triples_predicate ON triples(predicate);
CREATE INDEX IF NOT EXISTS idx_triples_object ON triples(object);
CREATE INDEX IF NOT EXISTS idx_triples_temporal ON triples(valid_from, valid_to);
`;

// ── MemoryStore ──────────────────────────────────────────────────────

export class MemoryStore {
    private db: SqlJsDatabase;
    private dbPath: string;

    private constructor(db: SqlJsDatabase, dbPath: string) {
        this.db = db;
        this.dbPath = dbPath;
    }

    getDatabase(): SqlJsDatabase {
        return this.db;
    }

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
        return new MemoryStore(db, dbPath);
    }

    save(): void {
        const dir = path.dirname(this.dbPath);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        const data = this.db.export();
        fs.writeFileSync(this.dbPath, Buffer.from(data));
    }

    close(): void {
        this.db.close();
    }

    // ── Sessions ─────────────────────────────────────────────────────

    startSession(summary?: string): number {
        const now = new Date().toISOString();
        this.db.run(
            `INSERT INTO sessions (summary, started_at) VALUES (?, ?)`,
            [summary ?? null, now]
        );
        const rows = this.db.exec(`SELECT last_insert_rowid()`);
        return rows[0].values[0][0] as number;
    }

    endSession(sessionId: number, summary?: string): void {
        const now = new Date().toISOString();
        if (summary) {
            this.db.run(
                `UPDATE sessions SET ended_at = ?, summary = ? WHERE id = ?`,
                [now, summary, sessionId]
            );
        } else {
            this.db.run(
                `UPDATE sessions SET ended_at = ? WHERE id = ?`,
                [now, sessionId]
            );
        }
    }

    /** End the latest active (un-ended) session */
    endLatestSession(summary?: string): void {
        const latest = this.getLatestSession();
        if (latest && !latest.ended_at) {
            this.endSession(latest.id, summary);
        }
    }

    getLatestSession(): Session | null {
        const rows = this.db.exec(
            `SELECT id, summary, started_at, ended_at FROM sessions ORDER BY id DESC LIMIT 1`
        );
        if (!rows.length || !rows[0].values.length) return null;
        return this.rowToSession(rows[0].values[0]);
    }

    getSessions(limit: number = 20): Session[] {
        const rows = this.db.exec(
            `SELECT id, summary, started_at, ended_at FROM sessions ORDER BY id DESC LIMIT ?`,
            [limit]
        );
        if (!rows.length) return [];
        return rows[0].values.map(r => this.rowToSession(r));
    }

    getSessionCount(): number {
        const rows = this.db.exec(`SELECT COUNT(*) FROM sessions`);
        return (rows[0]?.values[0]?.[0] as number) ?? 0;
    }

    // ── Memories (drawers) ───────────────────────────────────────────

    addMemory(
        content: string,
        options: {
            sessionId?: number;
            room?: string;
            wing?: string;
            importance?: number;
            source?: string;
        } = {}
    ): number {
        const now = new Date().toISOString();
        this.db.run(
            `INSERT INTO memories (content, session_id, room, wing, importance, source, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
                content,
                options.sessionId ?? null,
                options.room ?? 'general',
                options.wing ?? 'global',
                options.importance ?? 3,
                options.source ?? 'agent',
                now,
            ]
        );
        const rows = this.db.exec(`SELECT last_insert_rowid()`);
        return rows[0].values[0][0] as number;
    }

    searchMemories(query: string, limit: number = 20): Memory[] {
        const rows = this.db.exec(
            `SELECT id, content, session_id, room, wing, importance, source, created_at
             FROM memories WHERE content LIKE ?
             ORDER BY importance DESC, created_at DESC LIMIT ?`,
            [`%${query}%`, limit]
        );
        if (!rows.length) return [];
        return rows[0].values.map(r => this.rowToMemory(r));
    }

    getMemories(options: {
        room?: string;
        wing?: string;
        sessionId?: number;
        minImportance?: number;
        limit?: number;
    } = {}): Memory[] {
        const conditions: string[] = [];
        const params: SqlValue[] = [];

        if (options.room) {
            conditions.push(`room = ?`);
            params.push(options.room);
        }
        if (options.wing) {
            conditions.push(`wing = ?`);
            params.push(options.wing);
        }
        if (options.sessionId) {
            conditions.push(`session_id = ?`);
            params.push(options.sessionId);
        }
        if (options.minImportance) {
            conditions.push(`importance >= ?`);
            params.push(options.minImportance);
        }

        const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
        const rows = this.db.exec(
            `SELECT id, content, session_id, room, wing, importance, source, created_at
             FROM memories ${where}
             ORDER BY importance DESC, created_at DESC LIMIT ?`,
            [...params, options.limit ?? 50]
        );
        if (!rows.length) return [];
        return rows[0].values.map(r => this.rowToMemory(r));
    }

    getTopMemories(limit: number = 15): Memory[] {
        const rows = this.db.exec(
            `SELECT id, content, session_id, room, wing, importance, source, created_at
             FROM memories ORDER BY importance DESC, created_at DESC LIMIT ?`,
            [limit]
        );
        if (!rows.length) return [];
        return rows[0].values.map(r => this.rowToMemory(r));
    }

    getMemoryCount(): number {
        const rows = this.db.exec(`SELECT COUNT(*) FROM memories`);
        return (rows[0]?.values[0]?.[0] as number) ?? 0;
    }

    getRooms(): string[] {
        const rows = this.db.exec(`SELECT DISTINCT room FROM memories ORDER BY room`);
        if (!rows.length) return [];
        return rows[0].values.map(r => r[0] as string);
    }

    getWings(): string[] {
        const rows = this.db.exec(`SELECT DISTINCT wing FROM memories ORDER BY wing`);
        if (!rows.length) return [];
        return rows[0].values.map(r => r[0] as string);
    }

    // ── Entities ─────────────────────────────────────────────────────

    upsertEntity(name: string, entityType: string, properties: Record<string, unknown> = {}): void {
        const now = new Date().toISOString();
        this.db.run(
            `INSERT INTO entities (name, entity_type, properties, created_at)
             VALUES (?, ?, ?, ?)
             ON CONFLICT(name) DO UPDATE SET
                entity_type = excluded.entity_type,
                properties = excluded.properties`,
            [name, entityType, JSON.stringify(properties), now]
        );
    }

    getEntity(name: string): Entity | null {
        const rows = this.db.exec(
            `SELECT id, name, entity_type, properties, created_at FROM entities WHERE name = ?`,
            [name]
        );
        if (!rows.length || !rows[0].values.length) return null;
        return this.rowToEntity(rows[0].values[0]);
    }

    getEntitiesByType(entityType: string): Entity[] {
        const rows = this.db.exec(
            `SELECT id, name, entity_type, properties, created_at FROM entities WHERE entity_type = ?`,
            [entityType]
        );
        if (!rows.length) return [];
        return rows[0].values.map(r => this.rowToEntity(r));
    }

    getAllEntities(): Entity[] {
        const rows = this.db.exec(
            `SELECT id, name, entity_type, properties, created_at FROM entities ORDER BY entity_type, name`
        );
        if (!rows.length) return [];
        return rows[0].values.map(r => this.rowToEntity(r));
    }

    getEntityCount(): number {
        const rows = this.db.exec(`SELECT COUNT(*) FROM entities`);
        return (rows[0]?.values[0]?.[0] as number) ?? 0;
    }

    // ── Stats ────────────────────────────────────────────────────────

    getStats(): {
        sessionCount: number;
        memoryCount: number;
        entityCount: number;
        tripleCount: number;
        rooms: string[];
        wings: string[];
    } {
        return {
            sessionCount: this.getSessionCount(),
            memoryCount: this.getMemoryCount(),
            entityCount: this.getEntityCount(),
            tripleCount: this.getTripleCount(),
            rooms: this.getRooms(),
            wings: this.getWings(),
        };
    }

    private getTripleCount(): number {
        const rows = this.db.exec(`SELECT COUNT(*) FROM triples WHERE valid_to IS NULL`);
        return (rows[0]?.values[0]?.[0] as number) ?? 0;
    }

    // ── Internal helpers ─────────────────────────────────────────────

    private rowToSession(row: unknown[]): Session {
        return {
            id: row[0] as number,
            summary: row[1] as string,
            startedAt: row[2] as string,
            endedAt: row[3] as string | null,
        };
    }

    private rowToMemory(row: unknown[]): Memory {
        return {
            id: row[0] as number,
            content: row[1] as string,
            sessionId: row[2] as number | null,
            room: row[3] as string,
            wing: row[4] as string,
            importance: row[5] as number,
            source: row[6] as string,
            createdAt: row[7] as string,
        };
    }

    private rowToEntity(row: unknown[]): Entity {
        return {
            id: row[0] as number,
            name: row[1] as string,
            entityType: row[2] as string,
            properties: row[3] as string,
            createdAt: row[4] as string,
        };
    }
}

