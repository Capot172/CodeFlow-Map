import * as path from 'path';
import { CodeFlow, SymbolTable } from '../types';

export function emitIndex(flows: CodeFlow[], symbolTable: SymbolTable, workspaceRoot: string): string {
    const lines: string[] = [
        '# CodeFlow Map',
        '',
        `> Auto-generated. ${flows.length} flows, ${symbolTable.functions.size} functions across ${symbolTable.files.size} files.`,
        '',
        '## Flows',
        '',
        '| # | Entry Point | File | Depth | Calls | External |',
        '|---|------------|------|-------|-------|----------|',
    ];

    for (let i = 0; i < flows.length; i++) {
        const flow = flows[i];
        const relPath = toRelative(flow.entryPoint.filePath, workspaceRoot);
        const uniqueCallees = new Set(flow.chain.map(e => e.callee));
        const uniqueExternals = new Set(flow.externalCalls.map(e => e.name));
        const safeFlowName = sanitizeFileName(flow.name);
        lines.push(
            `| ${i + 1} | [${flow.name}](flows/${safeFlowName}.md) | ${relPath}:${flow.entryPoint.line} | ${flow.chain.length} | ${uniqueCallees.size} | ${uniqueExternals.size} |`
        );
    }

    lines.push('', '## Log Coverage', '', 'See [logs/](logs/) for function → log statement mappings.');
    return lines.join('\n');
}

export function emitFlow(flow: CodeFlow, workspaceRoot: string): string {
    const lines: string[] = [
        `# Flow: ${flow.name}`,
        '',
        `**Entry:** \`${flow.entryPoint.signature}\`  `,
        `**File:** ${toRelative(flow.entryPoint.filePath, workspaceRoot)}:${flow.entryPoint.line}`,
        '',
        '## Call Chain',
        '',
        '| # | Caller | Callee | Caller File | Callee File |',
        '|---|--------|--------|-------------|-------------|',
    ];

    for (let i = 0; i < flow.chain.length; i++) {
        const edge = flow.chain[i];
        lines.push(
            `| ${i + 1} | ${edge.caller} | ${edge.callee} | ${toRelative(edge.callerFile, workspaceRoot)}:${edge.callerLine} | ${toRelative(edge.calleeFile, workspaceRoot)}:${edge.calleeLine} |`
        );
    }

    // External/SDK dependencies
    if (flow.externalCalls.length > 0) {
        // Deduplicate by name+caller
        const seen = new Set<string>();
        const unique = flow.externalCalls.filter(ec => {
            const key = `${ec.caller}::${ec.name}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });

        lines.push('', '## External Dependencies', '');
        lines.push('| # | Caller | External Call | Caller File |');
        lines.push('|---|--------|-------------- |-------------|');
        for (let i = 0; i < unique.length; i++) {
            const ec = unique[i];
            lines.push(
                `| ${i + 1} | ${ec.caller} | ${ec.name} | ${toRelative(ec.callerFile, workspaceRoot)}:${ec.callerLine} |`
            );
        }
    }

    const uniqueFns = new Set<string>();
    uniqueFns.add(flow.entryPoint.qualifiedName);
    for (const edge of flow.chain) {
        uniqueFns.add(edge.caller);
        uniqueFns.add(edge.callee);
    }

    lines.push('', '## Functions in this flow', '', '```');
    for (const fnName of uniqueFns) {
        lines.push(fnName);
    }
    lines.push('```');

    return lines.join('\n');
}

export function emitLogMap(symbolTable: SymbolTable, workspaceRoot: string): Map<string, string> {
    const logFiles = new Map<string, string>();

    for (const [filePath, parsedFile] of symbolTable.files) {
        const functionsWithLogs = parsedFile.functions.filter(fn => fn.logs.length > 0);
        if (functionsWithLogs.length === 0) { continue; }

        const relPath = toRelative(filePath, workspaceRoot);
        const safeName = sanitizeFileName(relPath.replace(/[/\\]/g, '_').replace(/\.\w+$/, ''));

        const lines: string[] = [
            `# Logs: ${relPath}`,
            '',
            `> ${functionsWithLogs.length} functions with log statements`,
            '',
        ];

        for (const fn of functionsWithLogs) {
            lines.push(`## ${fn.qualifiedName}`, '');
            lines.push(`**Signature:** \`${fn.signature}\`  `);
            lines.push(`**Lines:** ${fn.line}–${fn.endLine}`, '');

            lines.push('| Line | Level | Log Statement |');
            lines.push('|------|-------|---------------|');

            for (const log of fn.logs) {
                const escapedText = log.text.replace(/\|/g, '\\|').replace(/\n/g, ' ');
                lines.push(`| ${log.line} | ${log.level} | \`${escapedText}\` |`);
            }
            lines.push('');
        }

        logFiles.set(`${safeName}.md`, lines.join('\n'));
    }

    return logFiles;
}

function toRelative(filePath: string, workspaceRoot: string): string {
    return path.relative(workspaceRoot, filePath).replace(/\\/g, '/');
}

export function sanitizeFileName(name: string): string {
    return name.replace(/[^a-zA-Z0-9._-]/g, '_').substring(0, 100);
}
