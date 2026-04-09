/**
 * KnowledgeGraph — Temporal entity-relationship graph.
 * Inspired by MemPalace's temporal triples pattern.
 *
 * Stores relationships between entities (projects, modules, people, concepts)
 * with temporal validity (valid_from / valid_to) so we can:
 * - Track when decisions were made or reverted
 * - Know when a pattern was adopted or abandoned
 * - See how understanding of the codebase evolved
 *
 * Predicates: works_on, decided, discovered, depends_on, related_to, etc.
 */

import type { Database as SqlJsDatabase, SqlValue } from 'sql.js';
import type { StoredTriple } from './store';

export interface TripleQuery {
    subject?: string;
    predicate?: string;
    object?: string;
    asOf?: string;
    includeExpired?: boolean;
}

export class KnowledgeGraph {
    constructor(private db: SqlJsDatabase) { }

    /** Assert a new fact. If identical active fact exists, no-op. */
    assert(
        subject: string,
        predicate: string,
        object: string,
        confidence: number = 1.0,
        source: string = 'agent'
    ): void {
        const now = new Date().toISOString();

        const existing = this.db.exec(
            `SELECT id FROM triples
             WHERE subject = ? AND predicate = ? AND object = ? AND valid_to IS NULL`,
            [subject, predicate, object]
        );

        if (existing.length && existing[0].values.length) {
            return; // Already active
        }

        this.db.run(
            `INSERT INTO triples (subject, predicate, object, valid_from, valid_to, confidence, source)
             VALUES (?, ?, ?, ?, NULL, ?, ?)`,
            [subject, predicate, object, now, confidence, source]
        );
    }

    /** Retract (temporally close) a specific fact. */
    retract(subject: string, predicate: string, object: string): void {
        const now = new Date().toISOString();
        this.db.run(
            `UPDATE triples SET valid_to = ?
             WHERE subject = ? AND predicate = ? AND object = ? AND valid_to IS NULL`,
            [now, subject, predicate, object]
        );
    }

    /** Retract all facts matching subject + predicate. */
    retractAll(subject: string, predicate: string): void {
        const now = new Date().toISOString();
        this.db.run(
            `UPDATE triples SET valid_to = ?
             WHERE subject = ? AND predicate = ? AND valid_to IS NULL`,
            [now, subject, predicate]
        );
    }

    /** Query triples with optional filters. Supports point-in-time queries. */
    query(q: TripleQuery): StoredTriple[] {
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
                conditions.push(`valid_from <= ?`);
                params.push(q.asOf);
                conditions.push(`(valid_to IS NULL OR valid_to > ?)`);
                params.push(q.asOf);
            } else {
                conditions.push(`valid_to IS NULL`);
            }
        }

        const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
        const rows = this.db.exec(
            `SELECT id, subject, predicate, object, valid_from, valid_to, confidence, source
             FROM triples ${where}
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

    /** Get all active facts about a subject. */
    about(subject: string): StoredTriple[] {
        return this.query({ subject });
    }

    /** Get full history of a subject including expired facts. */
    history(subject: string): StoredTriple[] {
        return this.query({ subject, includeExpired: true });
    }

    /** Get count of active triples. */
    getActiveCount(): number {
        const rows = this.db.exec(`SELECT COUNT(*) FROM triples WHERE valid_to IS NULL`);
        return (rows[0]?.values[0]?.[0] as number) ?? 0;
    }

    /** Get all distinct predicates in use. */
    getPredicates(): string[] {
        const rows = this.db.exec(
            `SELECT DISTINCT predicate FROM triples WHERE valid_to IS NULL ORDER BY predicate`
        );
        if (!rows.length) return [];
        return rows[0].values.map(r => r[0] as string);
    }
}

