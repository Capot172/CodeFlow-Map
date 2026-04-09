/**
 * MemoryRetrieval — Search and retrieval interface for the memory bank.
 * Provides structured queries over sessions, memories, entities, and triples.
 */

import { MemoryStore, Memory, Session, Entity, StoredTriple } from './store';
import { KnowledgeGraph, TripleQuery } from './knowledge';
import { MemoryLayers } from './layers';
import type { Database as SqlJsDatabase } from 'sql.js';

export class MemoryRetrieval {
    private kg: KnowledgeGraph;
    private layers: MemoryLayers;

    constructor(
        private store: MemoryStore,
        db: SqlJsDatabase,
        projectName: string
    ) {
        this.kg = new KnowledgeGraph(db);
        this.layers = new MemoryLayers(store, db, projectName);
    }

    /** Search memories by text */
    searchMemories(query: string, limit?: number): Memory[] {
        return this.store.searchMemories(query, limit);
    }

    /** Get memories filtered by room/wing */
    getMemories(options: { room?: string; wing?: string; sessionId?: number; minImportance?: number }): Memory[] {
        return this.store.getMemories(options);
    }

    /** Get session history */
    getSessions(limit?: number): Session[] {
        return this.store.getSessions(limit);
    }

    /** Get latest session */
    getLatestSession(): Session | null {
        return this.store.getLatestSession();
    }

    /** Get entity detail */
    getEntity(name: string): { entity: Entity; facts: StoredTriple[] } | null {
        const entity = this.store.getEntity(name);
        if (!entity) return null;
        const facts = this.kg.about(name);
        return { entity, facts };
    }

    /** Get all entities of a type */
    getEntitiesByType(entityType: string): Entity[] {
        return this.store.getEntitiesByType(entityType);
    }

    /** Query the knowledge graph */
    queryTriples(q: TripleQuery): StoredTriple[] {
        return this.kg.query(q);
    }

    /** Get entity history (including expired facts) */
    getEntityHistory(name: string): StoredTriple[] {
        return this.kg.history(name);
    }

    /** Get the wake-up context (L0+L1) */
    getWakeUp(): string {
        return this.layers.generateWakeUp();
    }

    /** Get L2 filtered context */
    getFiltered(wing?: string, room?: string): string {
        return this.layers.generateL2(wing, room).content;
    }

    /** Deep search (L3) */
    deepSearch(query: string): string {
        return this.layers.generateL3(query).content;
    }

    /** Get memory bank stats */
    getStats(): ReturnType<MemoryStore['getStats']> {
        return this.store.getStats();
    }
}

