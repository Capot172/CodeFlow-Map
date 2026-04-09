/**
 * MemoryLayers — Tiered context generation from session memory.
 * Inspired by MemPalace's L0-L3 layer architecture.
 *
 * L0 (~100 tokens): Identity — project name, session count, memory stats
 * L1 (~800 tokens): Essential story — top memories by importance
 * L2 (on-demand):   Filtered — by wing (project) or room (topic)
 * L3 (full search):  Text search across all memories
 *
 * Each layer outputs compact Markdown optimized for AI context windows.
 */

import type { MemoryStore } from './store';
import { KnowledgeGraph } from './knowledge';
import type { Database as SqlJsDatabase } from 'sql.js';

export interface LayerOutput {
    layer: 'L0' | 'L1' | 'L2' | 'L3';
    content: string;
    tokenEstimate: number;
}

function estimateTokens(text: string): number {
    return Math.ceil(text.length / 4);
}

export class MemoryLayers {
    private kg: KnowledgeGraph;

    constructor(
        private store: MemoryStore,
        private db: SqlJsDatabase,
        private projectName: string
    ) {
        this.kg = new KnowledgeGraph(db);
    }

    /**
     * L0 — Identity (~100 tokens, always loaded)
     * Quick snapshot: what project is this, how many sessions/memories
     */
    generateL0(): LayerOutput {
        const stats = this.store.getStats();

        const content = [
            `# ${this.projectName}`,
            `${stats.sessionCount} sessions | ${stats.memoryCount} memories | ${stats.entityCount} entities | ${stats.tripleCount} facts`,
            stats.rooms.length > 0 ? `Rooms: ${stats.rooms.join(', ')}` : '',
            stats.wings.length > 0 ? `Wings: ${stats.wings.join(', ')}` : '',
        ].filter(Boolean).join('\n');

        return { layer: 'L0', content, tokenEstimate: estimateTokens(content) };
    }

    /**
     * L1 — Essential Story (~800 tokens, auto-generated)
     * Top memories by importance — the most critical findings, decisions, patterns.
     * Like MemPalace L1: the 15 most important "drawers".
     */
    generateL1(maxEntries: number = 15): LayerOutput {
        const memories = this.store.getTopMemories(maxEntries);

        if (memories.length === 0) {
            const content = '# Memory Bank\nNo memories yet. Sessions will accumulate here.';
            return { layer: 'L1', content, tokenEstimate: estimateTokens(content) };
        }

        // Group by room for readability (like MemPalace groups by room)
        const byRoom = new Map<string, typeof memories>();
        for (const mem of memories) {
            const existing = byRoom.get(mem.room) ?? [];
            existing.push(mem);
            byRoom.set(mem.room, existing);
        }

        const lines: string[] = ['# Essential Story', ''];
        let totalLen = 0;
        const MAX_CHARS = 3200; // ~800 tokens

        for (const [room, entries] of byRoom) {
            const roomLine = `\n[${room}]`;
            lines.push(roomLine);
            totalLen += roomLine.length;

            for (const mem of entries) {
                const snippet = mem.content.replace(/\n/g, ' ').trim();
                const truncated = snippet.length > 200 ? snippet.slice(0, 197) + '...' : snippet;
                const entryLine = `  - ${truncated}`;

                if (totalLen + entryLine.length > MAX_CHARS) {
                    lines.push('  ... (more in L3 search)');
                    const content = lines.join('\n');
                    return { layer: 'L1', content, tokenEstimate: estimateTokens(content) };
                }

                lines.push(entryLine);
                totalLen += entryLine.length;
            }
        }

        // Append recent sessions
        const sessions = this.store.getSessions(5);
        if (sessions.length > 0) {
            lines.push('', '## Recent Sessions');
            for (const s of sessions) {
                const date = s.startedAt.split('T')[0];
                lines.push(`- session-${s.id} (${date}): ${s.summary}`);
            }
        }

        const content = lines.join('\n');
        const truncated = content.length > 3200 ? content.slice(0, 3200) + '\n...(truncated)' : content;
        return { layer: 'L1', content: truncated, tokenEstimate: estimateTokens(truncated) };
    }

    /**
     * L2 — On-Demand (filtered by wing/room)
     * Deeper dive into a specific project or topic.
     */
    generateL2(wing?: string, room?: string): LayerOutput {
        const memories = this.store.getMemories({ wing, room, limit: 20 });

        const filterLabel = [wing && `wing=${wing}`, room && `room=${room}`].filter(Boolean).join(', ');

        if (memories.length === 0) {
            const content = `No memories found for ${filterLabel || 'filter'}.`;
            return { layer: 'L2', content, tokenEstimate: estimateTokens(content) };
        }

        const lines = [`## L2 — ${filterLabel} (${memories.length} memories)`, ''];
        for (const mem of memories) {
            const snippet = mem.content.replace(/\n/g, ' ').trim();
            const truncated = snippet.length > 300 ? snippet.slice(0, 297) + '...' : snippet;
            lines.push(`  [${mem.room}] ${truncated}`);
        }

        const content = lines.join('\n');
        return { layer: 'L2', content, tokenEstimate: estimateTokens(content) };
    }

    /**
     * L3 — Deep Search (text search across all memories)
     * Full text search — like MemPalace's semantic search but using LIKE.
     */
    generateL3(query: string): LayerOutput {
        const memories = this.store.searchMemories(query, 20);

        if (memories.length === 0) {
            const content = `No memories matching "${query}".`;
            return { layer: 'L3', content, tokenEstimate: estimateTokens(content) };
        }

        const lines = [`## Search: "${query}" (${memories.length} results)`, ''];
        for (const mem of memories) {
            const snippet = mem.content.replace(/\n/g, ' ').trim();
            const truncated = snippet.length > 300 ? snippet.slice(0, 297) + '...' : snippet;
            const date = mem.createdAt.split('T')[0];
            lines.push(`- [${mem.room}/${mem.wing}] (${date}) ${truncated}`);
        }

        const content = lines.join('\n');
        return { layer: 'L3', content, tokenEstimate: estimateTokens(content) };
    }

    /**
     * Generate the wake-up context (L0 + L1).
     * This is what agents read at session start to resume context.
     */
    generateWakeUp(): string {
        const l0 = this.generateL0();
        const l1 = this.generateL1();

        return [
            '<!-- CodeFlow Map — Memory Bank Wake-Up Context -->',
            '<!-- L0: Identity -->',
            l0.content,
            '',
            '<!-- L1: Essential Story -->',
            l1.content,
            '',
            `<!-- Token budget: ~${l0.tokenEstimate + l1.tokenEstimate} tokens -->`,
        ].join('\n');
    }
}

