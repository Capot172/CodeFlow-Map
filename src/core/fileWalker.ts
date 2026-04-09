import * as fs from 'fs';
import * as path from 'path';
import { CodeFlowConfig } from './types';

/** Default ignore patterns — things we never want to scan */
const ALWAYS_IGNORE = new Set([
    '.git', '.hg', '.svn',
    'node_modules', '__pycache__', '.tox', '.mypy_cache',
    'dist', 'build', 'out', 'target', 'bin', 'obj',
    '.vscode-test', '.copilot-map',
    '.idea', '.vs',
]);

/** Default test directory patterns — excluded unless user explicitly wants them */
const DEFAULT_TEST_DIRS = new Set([
    'test', 'tests', '__tests__', '__test__',
    'androidTest', 'testFixtures',
    'spec', 'specs',
    'e2e', 'integration-tests', 'unit-tests',
]);

/** Test file patterns — individual files that are clearly tests */
const TEST_FILE_PATTERNS = [
    /(?:^|[/\\])test[_-].*\.\w+$/i,          // test_foo.py, test-bar.js
    /(?:^|[/\\]).*[._-]test\.\w+$/i,          // foo_test.go, bar.test.ts
    /(?:^|[/\\]).*\.spec\.\w+$/i,             // foo.spec.ts
    /(?:^|[/\\]).*Test\.(?:java|kt|cs)$/,     // FooTest.java, BarTest.kt
    /(?:^|[/\\]).*Tests\.(?:java|kt|cs)$/,    // FooTests.java
];

/** File extensions we know how to parse or want to scan */
const CODE_EXTENSIONS = new Set([
    // TS/JS
    '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs',
    // Python
    '.py',
    // Java/Kotlin
    '.java', '.kt', '.kts',
    // C#
    '.cs',
    // Go
    '.go',
    // C/C++
    '.c', '.h', '.cpp', '.cxx', '.cc', '.hpp', '.hxx',
    // Android
    '.aidl',
    // Others
    '.rs', '.rb', '.php', '.swift', '.scala', '.lua',
]);

export interface WalkedFile {
    absolutePath: string;
    relativePath: string;
    extension: string;
    language: string;
}

/** Map file extension to language identifier */
function extToLanguage(ext: string): string {
    const map: Record<string, string> = {
        '.ts': 'typescript', '.tsx': 'typescript',
        '.js': 'javascript', '.jsx': 'javascript', '.mjs': 'javascript', '.cjs': 'javascript',
        '.py': 'python',
        '.java': 'java', '.kt': 'kotlin', '.kts': 'kotlin',
        '.cs': 'csharp',
        '.go': 'go',
        '.c': 'c', '.h': 'c',
        '.cpp': 'cpp', '.cxx': 'cpp', '.cc': 'cpp', '.hpp': 'cpp', '.hxx': 'cpp',
        '.aidl': 'aidl',
        '.rs': 'rust', '.rb': 'ruby', '.php': 'php',
        '.swift': 'swift', '.scala': 'scala', '.lua': 'lua',
    };
    return map[ext] ?? 'unknown';
}

/** Check if a path component matches exclude patterns */
function matchesGlob(relativePath: string, patterns: string[]): boolean {
    for (const pattern of patterns) {
        const regexStr = pattern
            .replace(/\*\*/g, '<<<GLOBSTAR>>>')
            .replace(/\*/g, '[^/\\\\]*')
            .replace(/<<<GLOBSTAR>>>/g, '.*')
            .replace(/\?/g, '.');
        if (new RegExp(`^${regexStr}$`).test(relativePath) ||
            new RegExp(`(^|[\\/\\\\])${regexStr}`).test(relativePath)) {
            return true;
        }
    }
    return false;
}

/**
 * Walk a directory recursively and return all code files,
 * respecting ignore patterns.
 */
export async function walkDirectory(config: CodeFlowConfig): Promise<WalkedFile[]> {
    const results: WalkedFile[] = [];
    const root = config.workspaceRoot;

    async function walk(dir: string): Promise<void> {
        let entries: fs.Dirent[];
        try {
            entries = await fs.promises.readdir(dir, { withFileTypes: true });
        } catch {
            return;
        }

        for (const entry of entries) {
            const fullPath = path.join(dir, entry.name);
            const relativePath = path.relative(root, fullPath).replace(/\\/g, '/');

            if (entry.isDirectory()) {
                if (entry.name.startsWith('.')) {
                    continue;
                }
                if (ALWAYS_IGNORE.has(entry.name)) {
                    continue;
                }
                if (DEFAULT_TEST_DIRS.has(entry.name)) {
                    continue;
                }
                if (matchesGlob(relativePath, config.excludePatterns)) {
                    continue;
                }
                await walk(fullPath);
            } else if (entry.isFile()) {
                const ext = path.extname(entry.name).toLowerCase();
                if (!CODE_EXTENSIONS.has(ext)) {
                    continue;
                }
                if (matchesGlob(relativePath, config.excludePatterns)) {
                    continue;
                }
                if (TEST_FILE_PATTERNS.some(p => p.test(relativePath))) {
                    continue;
                }
                results.push({
                    absolutePath: fullPath,
                    relativePath,
                    extension: ext,
                    language: extToLanguage(ext),
                });
            }
        }
    }

    await walk(root);
    return results;
}
