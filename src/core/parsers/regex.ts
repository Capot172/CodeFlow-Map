import * as crypto from 'crypto';
import {
    ILanguageParser,
    ParsedFile,
    FunctionInfo,
    LogStatement,
    LogPattern,
} from '../types';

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

/** Keywords that look like function calls but aren't */
const CALL_NOISE_KEYWORDS = new Set([
    'if', 'for', 'while', 'switch', 'catch', 'return', 'new', 'else',
    'typeof', 'sizeof', 'throw', 'delete', 'void', 'assert', 'require',
    'import', 'package', 'class', 'interface', 'enum', 'struct', 'typedef',
]);

/** Call prefixes to filter — framework/library calls that aren't project code */
const CALL_NOISE_PREFIXES = [
    'super.',           // Java/Kotlin super calls
    'System.',          // Java System.out.println etc.
    'Objects.',         // Java Objects.requireNonNull etc.
    'Arrays.',          // Java Arrays.sort etc.
    'Collections.',     // Java Collections.sort etc.
    'Math.',            // Math.random, Math.floor etc.
    'Integer.', 'Long.', 'Double.', 'Float.', 'Boolean.', 'String.', 'Byte.',
    'Thread.',          // Thread.sleep etc.
    'Class.',           // Reflection
    'fmt.',             // Go fmt.Println etc.
    'strings.', 'strconv.', 'time.', 'os.', 'io.', 'bufio.',  // Go stdlib
    'std::',            // C++ std lib
    'printf', 'fprintf', 'sprintf', 'snprintf', 'malloc', 'free', 'memcpy', 'memset',
];

const CALL_PATTERN = /\b(\w+(?:\.\w+)*)\s*\(/g;

export class RegexParser implements ILanguageParser {
    supportedLanguages = [
        'python', 'java', 'kotlin', 'csharp', 'go', 'c', 'cpp',
        'aidl', 'rust', 'ruby', 'php', 'swift', 'scala', 'lua', 'unknown',
    ];

    async parseFile(filePath: string, content: string, logPatterns: LogPattern[]): Promise<ParsedFile> {
        const hash = crypto.createHash('md5').update(content).digest('hex');
        const language = this.detectLanguage(filePath);

        // Strip C/C++ #ifdef test blocks before parsing
        if (language === 'c' || language === 'cpp') {
            content = this.stripTestIfdefBlocks(content);
        }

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
        const patterns = FUNCTION_PATTERNS[language] ?? FUNCTION_PATTERNS['c'] ?? [];

        // Pass 1: Find all function boundaries (line, endLine, name, etc.)
        let currentClass = '';
        const rawFns: Array<{
            name: string; line: number; endLine: number;
            qualifiedName: string; signature: string; matchText: string;
        }> = [];

        for (const pattern of patterns) {
            const regex = new RegExp(pattern.source, pattern.flags);
            let match: RegExpExecArray | null;

            while ((match = regex.exec(content)) !== null) {
                const matchText = match[0];
                if (/\bclass\s+/.test(matchText)) {
                    currentClass = match[1];
                    continue;
                }

                const name = match[2] ?? match[1];
                if (!name || name.length < 2) { continue; }
                if (['if', 'for', 'while', 'switch', 'catch', 'return', 'new', 'else'].includes(name)) { continue; }

                const startPos = match.index;
                const line = content.substring(0, startPos).split('\n').length;
                const endLine = this.findFunctionEnd(lines, line - 1, language);
                const qualifiedName = currentClass ? `${currentClass}.${name}` : name;
                const signature = matchText.trim().replace(/\{?\s*$/, '').trim();

                rawFns.push({ name, line, endLine, qualifiedName, signature, matchText });
            }
        }

        // Sort by line position for nesting analysis
        rawFns.sort((a, b) => a.line - b.line);

        // Pass 2: For each function, build "own body" excluding nested function ranges
        const functions: FunctionInfo[] = [];
        for (const fn of rawFns) {
            // Find child functions nested within this function's body
            const childRanges: Array<{ start: number; end: number }> = [];
            for (const other of rawFns) {
                if (other === fn) { continue; }
                if (other.line > fn.line && other.endLine <= fn.endLine) {
                    childRanges.push({ start: other.line, end: other.endLine });
                }
            }

            // Build own-body lines: include only lines not inside any child function
            const ownBodyLines: string[] = [];
            for (let i = fn.line - 1; i < fn.endLine; i++) {
                const lineNum = i + 1; // 1-based
                const inChild = childRanges.some(c => lineNum >= c.start && lineNum <= c.end);
                if (!inChild) {
                    ownBodyLines.push(lines[i]);
                }
            }
            const ownBody = ownBodyLines.join('\n');

            // Extract calls from own body only (not nested anonymous classes)
            const calls = this.extractCalls(ownBody);

            // Logs: use full body (including children) — logs in nested callbacks still belong to the scope
            const fullBodyLines = lines.slice(fn.line - 1, fn.endLine);
            const logs = this.extractLogs(fullBodyLines, fn.line, filePath, logPatterns);

            functions.push({
                name: fn.name,
                filePath,
                line: fn.line,
                endLine: fn.endLine,
                signature: fn.signature.length > 200 ? fn.signature.substring(0, 200) + '...' : fn.signature,
                calls,
                logs,
                qualifiedName: fn.qualifiedName,
                isEntryPoint: this.isLikelyEntryPoint(fn.name, fn.matchText, language),
            });
        }

        return functions;
    }

    private findFunctionEnd(lines: string[], startIdx: number, language: string): number {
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
        } else if (language === 'python') {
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

        return Math.min(startIdx + 50, lines.length);
    }

    private extractCalls(body: string): string[] {
        const calls = new Set<string>();
        const regex = new RegExp(CALL_PATTERN.source, CALL_PATTERN.flags);
        let match: RegExpExecArray | null;
        while ((match = regex.exec(body)) !== null) {
            const name = match[1];
            if (CALL_NOISE_KEYWORDS.has(name)) { continue; }
            if (CALL_NOISE_PREFIXES.some(p => name.startsWith(p))) { continue; }
            // Filter single-char names and ALL_CAPS constants (likely macros/enums)
            if (name.length < 2) { continue; }
            if (/^[A-Z_][A-Z_0-9]+$/.test(name)) { continue; }
            calls.add(name);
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
        if (name === 'main') { return true; }
        if (/\bexport\b/.test(declaration)) { return true; }

        // Java/Kotlin: only lifecycle, handlers, and annotated methods — not all public
        if (language === 'java' || language === 'kotlin') {
            if (/^(on|handle|process|execute|run|start|init|setup|dispatch)\w*/i.test(name)) { return true; }
            if (/\b@(?:Override|Test|PostMapping|GetMapping|PutMapping|DeleteMapping|RequestMapping|Bean|Scheduled|EventHandler|Subscribe)\b/.test(declaration)) { return true; }
            if (/\bstatic\b/.test(declaration) && /\bvoid\b/.test(declaration)) { return true; } // static void main-like
            return false;
        }

        // Everything else: original heuristics
        if (/\bpublic\b/.test(declaration)) { return true; }
        if (/^(handle|on|process|execute|run|start|init|setup)\w*/i.test(name)) { return true; }
        if (language === 'python' && !name.startsWith('_')) { return true; }
        if (language === 'go' && /^[A-Z]/.test(name)) { return true; }
        return false;
    }

    /**
     * Strip C/C++ #ifdef TEST / #ifdef UNIT_TEST / etc. blocks.
     * Replaces the content between the guards with blank lines (preserves line numbers).
     */
    private stripTestIfdefBlocks(content: string): string {
        const lines = content.split('\n');
        const result = [...lines];
        const testGuards = /^#\s*if(?:def)?\s+(?:TEST|UNIT_TEST|TESTING|_TEST|TEST_MODE|GTEST|CATCH_CONFIG_MAIN)\b/;
        let depth = 0;
        let stripping = false;
        let ifdefDepth = 0;

        for (let i = 0; i < lines.length; i++) {
            const trimmed = lines[i].trim();

            if (stripping) {
                if (/^#\s*if(?:def|ndef)?\b/.test(trimmed)) {
                    depth++;
                }
                if (/^#\s*endif\b/.test(trimmed)) {
                    if (depth === ifdefDepth) {
                        result[i] = '';
                        stripping = false;
                        continue;
                    }
                    depth--;
                }
                result[i] = '';
            } else {
                if (testGuards.test(trimmed)) {
                    // Count current #ifdef nesting to match the right #endif
                    depth = 0;
                    ifdefDepth = 0;
                    for (let j = 0; j < i; j++) {
                        const t = lines[j].trim();
                        if (/^#\s*if(?:def|ndef)?\b/.test(t)) depth++;
                        if (/^#\s*endif\b/.test(t)) depth--;
                    }
                    ifdefDepth = depth;
                    stripping = true;
                    result[i] = '';
                }
            }
        }

        return result.join('\n');
    }
}