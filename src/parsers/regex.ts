import * as crypto from 'crypto';
import {
    ILanguageParser,
    ParsedFile,
    FunctionInfo,
    LogStatement,
    LogPattern,
} from '../types';

/**
 * Regex-based function patterns per language.
 * Each entry: [language, functionDefRegex, classMethodRegex?]
 * Capture group 1 = function name, group 2 (if exists) = class name
 */
const FUNCTION_PATTERNS: Record<string, RegExp[]> = {
    python: [
        /^[ \t]*def\s+(\w+)\s*\(/gm,
        /^[ \t]*class\s+(\w+)/gm,
        /^[ \t]*async\s+def\s+(\w+)\s*\(/gm,
    ],
    java: [
        /(?:public|private|protected|static|final|abstract|synchronized|native)\s+[\w<>\[\],\s]+\s+(\w+)\s*\(/gm,
        /^[ \t]*(?:public|private|protected)?\s*class\s+(\w+)/gm,
    ],
    kotlin: [
        /\bfun\s+(\w+)\s*\(/gm,
        /^[ \t]*(?:open|abstract|data|sealed|inner)?\s*class\s+(\w+)/gm,
    ],
    csharp: [
        /(?:public|private|protected|internal|static|async|virtual|override|abstract)\s+[\w<>\[\],\s?]+\s+(\w+)\s*\(/gm,
        /^[ \t]*(?:public|private|protected|internal)?\s*(?:static|abstract|sealed|partial)?\s*class\s+(\w+)/gm,
    ],
    go: [
        /^func\s+(\w+)\s*\(/gm,
        /^func\s+\(\s*\w+\s+\*?(\w+)\s*\)\s+(\w+)\s*\(/gm,
    ],
    c: [
        /^[\w\s*]+?\s+(\w+)\s*\([^)]*\)\s*\{/gm,
    ],
    cpp: [
        /^[\w\s*:&<>]+?\s+(\w+)\s*\([^)]*\)\s*(?:const\s*)?(?:override\s*)?\{/gm,
        /^[ \t]*class\s+(\w+)/gm,
    ],
};

/** Regex to find function calls: identifier followed by ( */
const CALL_PATTERN = /\b(\w+(?:\.\w+)*)\s*\(/g;

export class RegexParser implements ILanguageParser {
    supportedLanguages = [
        'python', 'java', 'kotlin', 'csharp', 'go', 'c', 'cpp',
        'aidl', 'rust', 'ruby', 'php', 'swift', 'scala', 'lua', 'unknown',
    ];

    async parseFile(filePath: string, content: string, logPatterns: LogPattern[]): Promise<ParsedFile> {
        const hash = crypto.createHash('md5').update(content).digest('hex');
        const language = this.detectLanguage(filePath);
        const lines = content.split('\n');
        const functions = this.extractFunctions(lines, filePath, language, logPatterns);

        return { filePath, language, functions, hash };
    }

    private detectLanguage(filePath: string): string {
        const ext = filePath.substring(filePath.lastIndexOf('.')).toLowerCase();
        const map: Record<string, string> = {
            '.py': 'python', '.java': 'java', '.kt': 'kotlin', '.kts': 'kotlin',
            '.cs': 'csharp', '.go': 'go', '.c': 'c', '.h': 'c',
            '.cpp': 'cpp', '.cxx': 'cpp', '.cc': 'cpp', '.hpp': 'cpp', '.hxx': 'cpp',
            '.aidl': 'aidl', '.rs': 'rust', '.rb': 'ruby', '.php': 'php',
            '.swift': 'swift', '.scala': 'scala', '.lua': 'lua',
        };
        return map[ext] ?? 'unknown';
    }

    private extractFunctions(
        lines: string[],
        filePath: string,
        language: string,
        logPatterns: LogPattern[]
    ): FunctionInfo[] {
        const content = lines.join('\n');
        const functions: FunctionInfo[] = [];
        const patterns = FUNCTION_PATTERNS[language] ?? FUNCTION_PATTERNS['c'] ?? [];

        // Track class context for qualified names
        let currentClass = '';

        // Find all function definitions
        for (const pattern of patterns) {
            // Clone regex to reset lastIndex
            const regex = new RegExp(pattern.source, pattern.flags);
            let match: RegExpExecArray | null;

            while ((match = regex.exec(content)) !== null) {
                const matchText = match[0];
                // Check if this is a class declaration
                if (/\bclass\s+/.test(matchText)) {
                    currentClass = match[1];
                    continue;
                }

                const name = match[2] ?? match[1]; // group 2 for Go method receiver, else group 1
                if (!name || name.length < 2) {
                    continue;
                }

                // Skip common keywords that might match
                if (['if', 'for', 'while', 'switch', 'catch', 'return', 'new', 'else'].includes(name)) {
                    continue;
                }

                const startPos = match.index;
                const line = content.substring(0, startPos).split('\n').length;
                const endLine = this.findFunctionEnd(lines, line - 1, language);

                // Extract the function body
                const bodyLines = lines.slice(line - 1, endLine);
                const body = bodyLines.join('\n');

                // Extract calls from body
                const calls = this.extractCalls(body);

                // Extract logs from body
                const logs = this.extractLogs(bodyLines, line, filePath, logPatterns);

                const qualifiedName = currentClass ? `${currentClass}.${name}` : name;
                const signature = matchText.trim().replace(/\{?\s*$/, '').trim();

                functions.push({
                    name,
                    filePath,
                    line,
                    endLine,
                    signature: signature.length > 200 ? signature.substring(0, 200) + '...' : signature,
                    calls,
                    logs,
                    qualifiedName,
                    isEntryPoint: this.isLikelyEntryPoint(name, matchText, language),
                });
            }
        }

        return functions;
    }

    private findFunctionEnd(lines: string[], startIdx: number, language: string): number {
        // Brace-based languages
        if (['java', 'kotlin', 'csharp', 'go', 'c', 'cpp', 'rust', 'swift', 'scala'].includes(language)) {
            let braceCount = 0;
            let foundOpen = false;
            for (let i = startIdx; i < lines.length; i++) {
                for (const ch of lines[i]) {
                    if (ch === '{') {
                        braceCount++;
                        foundOpen = true;
                    } else if (ch === '}') {
                        braceCount--;
                        if (foundOpen && braceCount === 0) {
                            return i + 1;
                        }
                    }
                }
            }
        }
        // Indentation-based (Python)
        else if (language === 'python') {
            const startIndent = lines[startIdx].search(/\S/);
            for (let i = startIdx + 1; i < lines.length; i++) {
                const line = lines[i];
                if (line.trim() === '') {
                    continue;
                }
                const indent = line.search(/\S/);
                if (indent <= startIndent) {
                    return i;
                }
            }
        }

        // Fallback: go 50 lines or end of file
        return Math.min(startIdx + 50, lines.length);
    }

    private extractCalls(body: string): string[] {
        const calls = new Set<string>();
        const regex = new RegExp(CALL_PATTERN.source, CALL_PATTERN.flags);
        let match: RegExpExecArray | null;
        while ((match = regex.exec(body)) !== null) {
            const name = match[1];
            // Filter out keywords and control flow
            if (!['if', 'for', 'while', 'switch', 'catch', 'return', 'new', 'else', 'typeof', 'sizeof', 'throw'].includes(name)) {
                calls.add(name);
            }
        }
        return Array.from(calls);
    }

    private extractLogs(
        bodyLines: string[],
        startLine: number,
        filePath: string,
        logPatterns: LogPattern[]
    ): LogStatement[] {
        const logs: LogStatement[] = [];
        for (let i = 0; i < bodyLines.length; i++) {
            const lineText = bodyLines[i];
            for (const pattern of logPatterns) {
                if (pattern.pattern.test(lineText)) {
                    logs.push({
                        line: startLine + i,
                        text: lineText.trim().substring(0, 200),
                        level: pattern.level,
                        filePath,
                    });
                    break;
                }
            }
        }
        return logs;
    }

    private isLikelyEntryPoint(name: string, declaration: string, language: string): boolean {
        // main functions
        if (name === 'main') { return true; }

        // Public/exported markers
        if (/\bpublic\b/.test(declaration)) { return true; }
        if (/\bexport\b/.test(declaration)) { return true; }

        // Common entry point patterns
        if (/^(handle|on|process|execute|run|start|init|setup)\w*/i.test(name)) { return true; }

        // Python: top-level defs without underscore prefix
        if (language === 'python' && !name.startsWith('_')) { return true; }

        // Go: exported (capitalized)
        if (language === 'go' && /^[A-Z]/.test(name)) { return true; }

        return false;
    }
}
