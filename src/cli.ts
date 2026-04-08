#!/usr/bin/env node

import * as path from 'path';
import { runPipeline, loadConfig, cleanOutput, ProgressReporter, MemoryStore, KnowledgeGraph, MemoryLayers, MemoryRetrieval } from './core';

const args = process.argv.slice(2);
const command = args[0] ?? 'analyze';
const targetDir = args[1] ? path.resolve(args[1]) : process.cwd();

const progress: ProgressReporter = {
    report(message: string) {
        process.stdout.write(`  ${message}\n`);
    },
};

async function main(): Promise<void> {
    switch (command) {
        case 'analyze': {
            console.log(`CodeFlow Map: analyzing ${targetDir}`);
            const config = loadConfig(targetDir);
            const result = await runPipeline(config, progress);
            console.log(`\nDone: ${result.flowCount} flows, ${result.functionCount} functions, ${result.fileCount} files`);
            console.log(`Knowledge: ${result.factCount} facts, ${result.logCount} logs indexed`);
            console.log(`Output: ${path.join(targetDir, '.copilot-map')}`);
            break;
        }
        case 'clean': {
            console.log(`CodeFlow Map: cleaning ${targetDir}`);
            await cleanOutput(targetDir);
            console.log('Done.');
            break;
        }
        case 'query': {
            // Query the knowledge store
            const query = args[1] ?? '';
            const queryType = args[2] ?? 'search';
            const queryDir = args[3] ? path.resolve(args[3]) : process.cwd();
            const dbPath = path.join(queryDir, '.copilot-map', 'knowledge.db');
            const store = await MemoryStore.open(dbPath);
            const db = store.getDatabase();
            const projectName = path.basename(queryDir);
            const retrieval = new MemoryRetrieval(store, db, projectName);

            if (queryType === 'trace') {
                console.log(retrieval.traceFunction(query));
            } else if (queryType === 'log-search') {
                console.log(retrieval.deepQuery(query, 'log-search'));
            } else if (queryType === 'hotspots') {
                console.log(retrieval.getHotspots());
            } else if (queryType === 'history') {
                console.log(retrieval.deepQuery(query, 'history'));
            } else if (queryType === 'module') {
                console.log(retrieval.getModuleDetail(query));
            } else {
                console.log(retrieval.deepQuery(query, 'search'));
            }

            store.close();
            break;
        }
        case 'context': {
            // Output the L0+L1 context stack
            const contextDir = args[1] ? path.resolve(args[1]) : process.cwd();
            const dbPath = path.join(contextDir, '.copilot-map', 'knowledge.db');
            const store = await MemoryStore.open(dbPath);
            const db = store.getDatabase();
            const projectName = path.basename(contextDir);
            const retrieval = new MemoryRetrieval(store, db, projectName);
            console.log(retrieval.getContextStack());
            store.close();
            break;
        }
        case 'stats': {
            // Show knowledge store stats
            const statsDir = args[1] ? path.resolve(args[1]) : process.cwd();
            const dbPath = path.join(statsDir, '.copilot-map', 'knowledge.db');
            const store = await MemoryStore.open(dbPath);
            const stats = store.getStats();
            const langs = store.getLanguageBreakdown();
            console.log('CodeFlow Map — Knowledge Store Stats');
            console.log(`  Functions: ${stats.functionCount}`);
            console.log(`  Files: ${stats.fileCount}`);
            console.log(`  Call edges: ${stats.callEdgeCount}`);
            console.log(`  Logs: ${stats.logCount}`);
            console.log(`  Flows: ${stats.flowCount}`);
            console.log(`  Facts: ${stats.factCount}`);
            console.log(`  Entry points: ${stats.entryPointCount}`);
            console.log(`  Languages: ${Array.from(langs.entries()).map(([l, c]) => `${l}(${c})`).join(', ')}`);
            store.close();
            break;
        }
        case 'install': {
            // Delegate to the JS installer
            require(path.join(__dirname, '..', 'bin', 'install.js'));
            break;
        }
        default: {
            console.log('CodeFlow Map — Copilot Skill\n');
            console.log('Usage: codeflow-map <command> [args]\n');
            console.log('Commands:');
            console.log('  analyze [dir]                         Analyze codebase and generate maps');
            console.log('  clean [dir]                           Remove generated .copilot-map/ directory');
            console.log('  query <term> [type] [dir]             Query knowledge store');
            console.log('    types: search, trace, log-search, hotspots, history, module');
            console.log('  context [dir]                         Output L0+L1 context stack');
            console.log('  stats [dir]                           Show knowledge store statistics');
            console.log('  install [--global]                    Install as Copilot skill');
            process.exit(1);
        }
    }
}

main().catch((err) => {
    console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
});
