/**
 * MemoryLayers — Tiered context generation for Copilot consumption.
 * Adapted from MemPalace's L0-L3 layer architecture.
 *
 * L0 (~100 tokens): Project identity — name, languages, stats
 * L1 (~800 tokens): Critical flows — top entry points, call density, log coverage
 * L2 (on-demand):   Module summaries — per-module function/call/log breakdown
 * L3 (full search):  Query-driven — search functions, trace calls, find logs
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

/** Rough token estimation: ~4 chars per token */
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
     * L0 — Project Identity (~100 tokens, always loaded)
     * Quick snapshot: what is this project, key stats
     */
    generateL0(): LayerOutput {
        const stats = this.store.getStats();
        const langs = this.store.getLanguageBreakdown();
        const langStr = Array.from(langs.entries())
            .map(([l, c]) => `${l}(${c})`)
            .join(', ');

        const content = [
            `# ${this.projectName}`,
            `${stats.fileCount} files | ${stats.functionCount} functions | ${stats.entryPointCount} entry points | ${stats.flowCount} flows`,
            `Languages: ${langStr || 'unknown'}`,
            `Call edges: ${stats.callEdgeCount} | Logs: ${stats.logCount} | Facts: ${stats.factCount}`,
        ].join('\n');

        return { layer: 'L0', content, tokenEstimate: estimateTokens(content) };
    }

    /**
     * L1 — Critical Flows (~800 tokens, auto-generated summary)
     * Top entry points with their first-level callees + log density.
     * Equivalent to MemPalace's "essential story" — the 15 most important drawers.
     */
    generateL1(maxEntries: number = 15): LayerOutput {
        const entryPoints = this.store.getEntryPoints();

        // Score entry points by downstream complexity
        const scored = entryPoints.map(ep => {
            const callees = this.store.getCallees(ep.qualifiedName);
            const logs = this.store.getLogsByFunction(ep.qualifiedName);
            // Score = callees + log statements (weighted)
            const score = callees.length * 2 + logs.length;
            return { ep, callees, logs, score };
        });

        scored.sort((a, b) => b.score - a.score);
        const top = scored.slice(0, maxEntries);

        const lines: string[] = ['# Critical Flows', ''];

        for (const { ep, callees, logs } of top) {
            const calleeNames = callees.slice(0, 5).map(c => c.name).join(', ');
            const more = callees.length > 5 ? ` +${callees.length - 5} more` : '';
            const logInfo = logs.length > 0 ? ` | ${logs.length} logs` : '';

            lines.push(`## ${ep.name}`);
            lines.push(`\`${ep.signature}\` — ${ep.filePath}:${ep.line}`);
            if (callees.length > 0) {
                lines.push(`→ ${calleeNames}${more}${logInfo}`);
            } else {
                lines.push(`→ (leaf function)${logInfo}`);
            }
            lines.push('');
        }

        // Append module dependency overview
        const modules = this.getModuleDependencies();
        if (modules.length > 0) {
            lines.push('## Module Dependencies');
            for (const { module, dependsOn } of modules.slice(0, 10)) {
                lines.push(`- ${module} → ${dependsOn.join(', ')}`);
            }
            lines.push('');
        }

        const content = lines.join('\n');
        // Truncate to ~3200 chars (~800 tokens) like MemPalace L1
        const truncated = content.length > 3200 ? content.slice(0, 3200) + '\n...(truncated)' : content;

        return { layer: 'L1', content: truncated, tokenEstimate: estimateTokens(truncated) };
    }

    /**
     * L2 — Module Summaries (on-demand, per module or file)
     * Deeper dive into a specific part of the codebase.
     */
    generateL2(moduleOrFile: string): LayerOutput {
        const lines: string[] = [`# Module: ${moduleOrFile}`, ''];

        // Check if it's a file path
        const funcs = this.store.getFunctionsByFile(moduleOrFile);
        if (funcs.length > 0) {
            // File-level summary
            lines.push(`| Function | Line | Entry? | Calls | Logs |`);
            lines.push(`|----------|------|--------|-------|------|`);
            for (const fn of funcs) {
                const callees = this.store.getCallees(fn.qualifiedName);
                const logs = this.store.getLogsByFunction(fn.qualifiedName);
                lines.push(
                    `| ${fn.name} | ${fn.line} | ${fn.isEntryPoint ? '✓' : ''} | ${callees.length} | ${logs.length} |`
                );
            }
            lines.push('');

            // Show call relationships
            lines.push('## Call Graph');
            for (const fn of funcs) {
                const callees = this.store.getCallees(fn.qualifiedName);
                if (callees.length > 0) {
                    lines.push(`- ${fn.name} → ${callees.map(c => c.name).join(', ')}`);
                }
            }

            // Show logs
            const allLogs = funcs.flatMap(fn =>
                this.store.getLogsByFunction(fn.qualifiedName).map(l => ({ fn: fn.name, ...l }))
            );
            if (allLogs.length > 0) {
                lines.push('', '## Log Statements');
                for (const log of allLogs.slice(0, 20)) {
                    lines.push(`- \`${log.fn}\` L${log.line} [${log.level}] ${log.text.slice(0, 80)}`);
                }
            }
        } else {
            // Module-level summary — find all functions in this module via knowledge graph
            const facts = this.kg.query({ object: moduleOrFile, predicate: 'belongs_to_module' });
            if (facts.length === 0) {
                return { layer: 'L2', content: `No data found for "${moduleOrFile}"`, tokenEstimate: 10 };
            }

            const funcNames = facts.map(f => f.subject);
            lines.push(`${funcNames.length} functions in module`, '');
            lines.push('| Function | Entry? | Calls Out | Called By | Logs |');
            lines.push('|----------|--------|-----------|-----------|------|');

            for (const name of funcNames.slice(0, 30)) {
                const fn = this.store.getFunction(name);
                if (!fn) continue;
                const callees = this.store.getCallees(name);
                const callers = this.store.getCallers(name);
                const logs = this.store.getLogsByFunction(name);
                lines.push(
                    `| ${fn.name} | ${fn.isEntryPoint ? '✓' : ''} | ${callees.length} | ${callers.length} | ${logs.length} |`
                );
            }

            // Module dependencies
            const deps = this.kg.query({ subject: moduleOrFile, predicate: 'depends_on' });
            if (deps.length > 0) {
                lines.push('', '## Dependencies');
                for (const dep of deps) {
                    lines.push(`- → ${dep.object}`);
                }
            }
        }

        const content = lines.join('\n');
        return { layer: 'L2', content, tokenEstimate: estimateTokens(content) };
    }

    /**
     * L3 — Full Search (query-driven, unlimited)
     * Deep search across the knowledge store: trace call chains,
     * find functions by log text, get full histories.
     */
    generateL3(query: string, queryType: L3QueryType = 'search'): LayerOutput {
        const lines: string[] = [];

        switch (queryType) {
            case 'search': {
                // Search functions by name
                lines.push(`# Search: "${query}"`, '');
                const matches = this.searchFunctions(query);
                if (matches.length === 0) {
                    lines.push('No matching functions found.');
                } else {
                    for (const fn of matches.slice(0, 20)) {
                        const callees = this.store.getCallees(fn.qualifiedName);
                        const callers = this.store.getCallers(fn.qualifiedName);
                        lines.push(`## ${fn.qualifiedName}`);
                        lines.push(`\`${fn.signature}\` — ${fn.filePath}:${fn.line}`);
                        lines.push(`Confidence: ${fn.parserConfidence} | Entry: ${fn.isEntryPoint}`);
                        if (callers.length) lines.push(`← Called by: ${callers.map(c => c.name).join(', ')}`);
                        if (callees.length) lines.push(`→ Calls: ${callees.map(c => c.name).join(', ')}`);
                        lines.push('');
                    }
                }
                break;
            }

            case 'trace': {
                // Trace full call chain from a function
                lines.push(`# Trace: ${query}`, '');
                const chain = this.traceCallChain(query, 10);
                if (chain.length === 0) {
                    lines.push('Function not found or has no callees.');
                } else {
                    for (const { depth, fn } of chain) {
                        const indent = '  '.repeat(depth);
                        const logs = this.store.getLogsByFunction(fn.qualifiedName);
                        const logTag = logs.length > 0 ? ` [${logs.length} logs]` : '';
                        lines.push(`${indent}→ ${fn.name} (${fn.filePath}:${fn.line})${logTag}`);
                    }
                }
                break;
            }

            case 'log-search': {
                // Find functions by log text
                lines.push(`# Log Search: "${query}"`, '');
                const results = this.store.findFunctionsByLogText(query);
                if (results.length === 0) {
                    lines.push('No matching log statements found.');
                } else {
                    for (const { fn, log } of results.slice(0, 20)) {
                        lines.push(`- **${fn.name}** (${fn.filePath}:${log.line}) [${log.level}]`);
                        lines.push(`  \`${log.text.slice(0, 100)}\``);
                    }
                }
                break;
            }

            case 'history': {
                // Get temporal history of a subject
                lines.push(`# History: ${query}`, '');
                const facts = this.kg.history(query);
                if (facts.length === 0) {
                    lines.push('No history found.');
                } else {
                    for (const fact of facts) {
                        const status = fact.validTo ? `expired ${fact.validTo}` : 'active';
                        lines.push(`- [${status}] ${fact.predicate} → ${fact.object} (${fact.source}, ${fact.confidence})`);
                    }
                }
                break;
            }

            case 'hotspots': {
                // Find complexity hotspots
                lines.push('# Hotspots', '');
                const hotspots = this.kg.getHotspots(20);
                for (const { subject, factCount } of hotspots) {
                    const fn = this.store.getFunction(subject);
                    if (fn) {
                        lines.push(`- **${fn.name}** — ${factCount} facts, ${fn.filePath}:${fn.line}`);
                    } else {
                        lines.push(`- **${subject}** — ${factCount} facts`);
                    }
                }
                break;
            }
        }

        const content = lines.join('\n');
        return { layer: 'L3', content, tokenEstimate: estimateTokens(content) };
    }

    /**
     * Generate the full context stack (L0 + L1).
     * This is what gets written to .copilot-map/context.md for Copilot to auto-read.
     */
    generateContextStack(): string {
        const l0 = this.generateL0();
        const l1 = this.generateL1();

        return [
            '<!-- CodeFlow Map — Auto-generated context for Copilot -->',
            '<!-- L0: Project Identity -->',
            l0.content,
            '',
            '<!-- L1: Critical Flows -->',
            l1.content,
            '',
            `<!-- Token budget: ~${l0.tokenEstimate + l1.tokenEstimate} tokens -->`,
        ].join('\n');
    }

    // ── Internal helpers ─────────────────────────────────────────────

    private searchFunctions(query: string): import('./store').StoredFunction[] {
        const rows = this.db.exec(
            `SELECT id, qualified_name, name, file_path, line, end_line, signature,
                    is_entry_point, parser_confidence, discovered_at, last_seen_at, file_hash
             FROM functions
             WHERE qualified_name LIKE ? OR name LIKE ?
             ORDER BY is_entry_point DESC, name
             LIMIT 20`,
            [`%${query}%`, `%${query}%`]
        );
        if (!rows.length) return [];
        return rows[0].values.map(r => ({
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

    private traceCallChain(
        funcName: string,
        maxDepth: number,
        depth: number = 0,
        visited: Set<string> = new Set()
    ): Array<{ depth: number; fn: import('./store').StoredFunction }> {
        if (depth >= maxDepth || visited.has(funcName)) return [];
        visited.add(funcName);

        const fn = this.store.getFunction(funcName);
        if (!fn) return [];

        const result: Array<{ depth: number; fn: import('./store').StoredFunction }> = [{ depth, fn }];
        const callees = this.store.getCallees(funcName);

        for (const callee of callees) {
            result.push(...this.traceCallChain(callee.qualifiedName, maxDepth, depth + 1, visited));
        }

        return result;
    }

    private getModuleDependencies(): Array<{ module: string; dependsOn: string[] }> {
        const facts = this.kg.query({ predicate: 'depends_on' });
        const depMap = new Map<string, Set<string>>();
        for (const fact of facts) {
            if (!depMap.has(fact.subject)) depMap.set(fact.subject, new Set());
            depMap.get(fact.subject)!.add(fact.object);
        }
        return Array.from(depMap.entries()).map(([module, deps]) => ({
            module,
            dependsOn: Array.from(deps),
        }));
    }
}

export type L3QueryType = 'search' | 'trace' | 'log-search' | 'history' | 'hotspots';
