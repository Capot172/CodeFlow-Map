import * as fs from 'fs';
import * as path from 'path';

/** File patterns that typically contain project-local logging utilities */
const LOGGER_FILE_PATTERNS = [
    /^logger\.\w+$/i,
    /^logging\.\w+$/i,
    /^log[_-]?util[s]?\.\w+$/i,
    /^log[_-]?helper[s]?\.\w+$/i,
    /^custom[_-]?log(?:ger)?\.\w+$/i,
    /^app[_-]?log(?:ger)?\.\w+$/i,
];

const EXPORT_PATTERNS = [
    /export\s+(?:function|const|let|var)\s+(\w+)/g,
    /(?:module\.)?exports\.(\w+)/g,
    /^def\s+([a-zA-Z]\w*)/gm,
    /public\s+static\s+[\w<>\[\]]+\s+(\w+)\s*\(/g,
    /^func\s+([A-Z]\w*)\s*\(/gm,
];

export async function discoverLoggerUtils(workspaceRoot: string): Promise<string[]> {
    const discoveredNames: string[] = [];

    async function scan(dir: string, depth: number): Promise<void> {
        if (depth > 5) { return; }

        let entries: fs.Dirent[];
        try {
            entries = await fs.promises.readdir(dir, { withFileTypes: true });
        } catch {
            return;
        }

        for (const entry of entries) {
            if (entry.isDirectory()) {
                if (['node_modules', '.git', 'dist', 'build', 'vendor', '__pycache__'].includes(entry.name)) {
                    continue;
                }
                await scan(path.join(dir, entry.name), depth + 1);
            } else if (entry.isFile()) {
                const isLoggerFile = LOGGER_FILE_PATTERNS.some(p => p.test(entry.name));
                if (isLoggerFile) {
                    const filePath = path.join(dir, entry.name);
                    const names = await extractExportedNames(filePath);
                    discoveredNames.push(...names);
                }
            }
        }
    }

    await scan(workspaceRoot, 0);
    return [...new Set(discoveredNames)];
}

async function extractExportedNames(filePath: string): Promise<string[]> {
    let content: string;
    try {
        content = await fs.promises.readFile(filePath, 'utf-8');
    } catch {
        return [];
    }

    const names: string[] = [];
    for (const pattern of EXPORT_PATTERNS) {
        const regex = new RegExp(pattern.source, pattern.flags);
        let match: RegExpExecArray | null;
        while ((match = regex.exec(content)) !== null) {
            if (match[1] && match[1].length > 2) {
                names.push(match[1]);
            }
        }
    }

    return names;
}
