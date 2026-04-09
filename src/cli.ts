#!/usr/bin/env node

import * as fs from 'fs';
import * as path from 'path';
import { runPipeline, loadConfig, cleanOutput, ProgressReporter, PipelineOptions, MemoryStore, MemoryRetrieval } from './core';

const args = process.argv.slice(2);
const hasFlag = (flag: string) => args.includes(flag);
const getFlagValue = (flag: string): string | undefined => {
    const idx = args.indexOf(flag);
    return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : undefined;
};
const stripFlags = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1] === '--from-parsed'));
const command = stripFlags[0] ?? 'analyze';
const targetDir = stripFlags[1] ? path.resolve(stripFlags[1]) : process.cwd();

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

            // Build pipeline options
            const options: PipelineOptions = {};

            // --from-parsed <file>: use pre-parsed JSON from Copilot agent
            const parsedFile = getFlagValue('--from-parsed');
            if (parsedFile) {
                const parsedPath = path.resolve(parsedFile);
                try {
                    const raw = fs.readFileSync(parsedPath, 'utf-8');
                    options.parsedData = JSON.parse(raw);
                    console.log(`  Using pre-parsed data from ${parsedFile} (${options.parsedData!.length} files)`);
                } catch (e) {
                    console.error(`  Failed to read parsed data from ${parsedFile}: ${e instanceof Error ? e.message : e}`);
                    process.exit(1);
                }
            }

            const result = await runPipeline(config, progress, undefined, options);
            console.log(`\nDone: ${result.flowCount} flows, ${result.functionCount} functions, ${result.fileCount} files`);
            console.log(`Logs: ${result.logCount} log statements indexed`);
            console.log(`Output: ${path.join(targetDir, '.copilot-map')}`);
            break;
        }
        case 'clean': {
            console.log(`CodeFlow Map: cleaning ${targetDir}`);
            await cleanOutput(targetDir);
            console.log('Done.');
            break;
        }
        case 'memory': {
            // Memory bank commands
            const subCmd = args[1] ?? 'help';
            const memDir = getFlagValue('--dir') ? path.resolve(getFlagValue('--dir')!) : process.cwd();
            const dbPath = path.join(memDir, '.copilot-map', 'memory.db');
            const store = await MemoryStore.open(dbPath);
            const db = store.getDatabase();
            const projectName = path.basename(memDir);
            const retrieval = new MemoryRetrieval(store, db, projectName);

            switch (subCmd) {
                case 'search': {
                    const query = args.slice(2).join(' ');
                    if (!query) { console.error('Usage: codeflow-map memory search <query>'); break; }
                    console.log(retrieval.deepSearch(query));
                    break;
                }
                case 'add': {
                    // Collect content: everything after 'add' until first --flag
                    const contentParts: string[] = [];
                    for (let i = 2; i < args.length; i++) {
                        if (args[i].startsWith('--')) break;
                        contentParts.push(args[i]);
                    }
                    const content = contentParts.join(' ');
                    if (!content) { console.error('Usage: codeflow-map memory add <content> [--room <room>] [--wing <wing>]'); break; }
                    const room = getFlagValue('--room') ?? 'general';
                    const wing = getFlagValue('--wing') ?? 'default';
                    const importance = parseInt(getFlagValue('--importance') ?? '5', 10);
                    store.addMemory(content, { room, wing, importance, source: 'cli' });
                    store.save();
                    console.log('Memory added.');
                    break;
                }
                case 'wake-up': {
                    console.log(retrieval.getWakeUp());
                    break;
                }
                case 'stats': {
                    const stats = retrieval.getStats();
                    console.log('CodeFlow Map — Memory Bank Stats');
                    console.log(`  Sessions: ${stats.sessionCount}`);
                    console.log(`  Memories: ${stats.memoryCount}`);
                    console.log(`  Entities: ${stats.entityCount}`);
                    console.log(`  Facts: ${stats.tripleCount}`);
                    console.log(`  Rooms: ${stats.rooms.join(', ') || '(none)'}`);
                    console.log(`  Wings: ${stats.wings.join(', ') || '(none)'}`);
                    break;
                }
                default:
                    console.log('Usage: codeflow-map memory <search|add|wake-up|stats> [args]');
            }

            store.close();
            break;
        }
        case 'session': {
            // Session commands
            const subCmd = args[1] ?? 'list';
            const sessDir = getFlagValue('--dir') ? path.resolve(getFlagValue('--dir')!) : process.cwd();
            const dbPath = path.join(sessDir, '.copilot-map', 'memory.db');
            const store = await MemoryStore.open(dbPath);
            const db = store.getDatabase();
            const projectName = path.basename(sessDir);
            const retrieval = new MemoryRetrieval(store, db, projectName);

            switch (subCmd) {
                case 'list': {
                    const sessions = retrieval.getSessions(20);
                    if (sessions.length === 0) { console.log('No sessions recorded.'); break; }
                    for (const s of sessions) {
                        const ended = s.endedAt ? ` → ${s.endedAt}` : ' (active)';
                        console.log(`  #${s.id} ${s.startedAt}${ended}${s.summary ? ': ' + s.summary : ''}`);
                    }
                    break;
                }
                case 'start': {
                    const id = store.startSession();
                    store.save();
                    console.log(`Session #${id} started.`);
                    break;
                }
                case 'end': {
                    const summary = args.slice(2).join(' ') || undefined;
                    store.endLatestSession(summary);
                    store.save();
                    console.log('Session ended.');
                    break;
                }
                default:
                    console.log('Usage: codeflow-map session <list|start|end> [args]');
            }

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
            console.log('  memory search <query>                 Search memory bank');
            console.log('  memory add <content> [--room R]       Add a memory');
            console.log('  memory wake-up                        Show wake-up context (L0+L1)');
            console.log('  memory stats                          Show memory bank statistics');
            console.log('  session list                          List sessions');
            console.log('  session start                         Start a new session');
            console.log('  session end [summary]                 End current session');
            console.log('  install [--global]                    Install as Copilot skill');
            process.exit(1);
        }
    }
}

main().catch((err) => {
    console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
});
