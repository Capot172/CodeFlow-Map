import {
    Project,
    SourceFile,
    FunctionDeclaration,
    MethodDeclaration,
    ArrowFunction,
    FunctionExpression,
    Node,
    SyntaxKind,
    ts,
} from 'ts-morph';
import * as crypto from 'crypto';
import {
    ILanguageParser,
    ParsedFile,
    FunctionInfo,
    LogStatement,
    LogPattern,
} from '../types';

export class TypeScriptParser implements ILanguageParser {
    supportedLanguages = ['typescript', 'javascript'];

    private project: Project;

    constructor() {
        this.project = new Project({
            compilerOptions: {
                allowJs: true,
                checkJs: false,
                noEmit: true,
                target: ts.ScriptTarget.ESNext,
                module: ts.ModuleKind.ESNext,
            },
            useInMemoryFileSystem: true,
        });
    }

    async parseFile(filePath: string, content: string, logPatterns: LogPattern[]): Promise<ParsedFile> {
        // Add or update the file in the in-memory project
        let sourceFile = this.project.getSourceFile(filePath);
        if (sourceFile) {
            sourceFile.replaceWithText(content);
        } else {
            sourceFile = this.project.createSourceFile(filePath, content, { overwrite: true });
        }

        const hash = crypto.createHash('md5').update(content).digest('hex');
        const functions = this.extractFunctions(sourceFile, filePath, logPatterns);

        return {
            filePath,
            language: filePath.endsWith('.ts') || filePath.endsWith('.tsx') ? 'typescript' : 'javascript',
            functions,
            hash,
        };
    }

    private extractFunctions(
        sourceFile: SourceFile,
        filePath: string,
        logPatterns: LogPattern[]
    ): FunctionInfo[] {
        const functions: FunctionInfo[] = [];

        // Top-level function declarations
        for (const fn of sourceFile.getFunctions()) {
            const info = this.processFunctionLike(fn, filePath, logPatterns, '');
            if (info) {
                functions.push(info);
            }
        }

        // Class methods
        for (const cls of sourceFile.getClasses()) {
            const className = cls.getName() ?? '<anonymous>';
            for (const method of cls.getMethods()) {
                const info = this.processFunctionLike(method, filePath, logPatterns, className);
                if (info) {
                    functions.push(info);
                }
            }
            // Also grab constructor
            const ctor = cls.getConstructors()[0];
            if (ctor) {
                const info = this.processFunctionLike(ctor, filePath, logPatterns, className, 'constructor');
                if (info) {
                    functions.push(info);
                }
            }
        }

        // Variable-assigned arrow/function expressions (const handler = () => { ... })
        for (const varStmt of sourceFile.getVariableStatements()) {
            for (const decl of varStmt.getDeclarations()) {
                const init = decl.getInitializer();
                if (init && (Node.isArrowFunction(init) || Node.isFunctionExpression(init))) {
                    const name = decl.getName();
                    const info = this.processArrowOrExpression(init, name, filePath, logPatterns, varStmt);
                    if (info) {
                        functions.push(info);
                    }
                }
            }
        }

        // Exported default function expressions
        const defaultExport = sourceFile.getDefaultExportSymbol();
        if (defaultExport) {
            const decl = defaultExport.getValueDeclaration();
            if (decl && (Node.isFunctionDeclaration(decl) || Node.isFunctionExpression(decl))) {
                const existing = functions.find(f => f.name === (decl as FunctionDeclaration).getName());
                if (!existing) {
                    const info = this.processFunctionLike(
                        decl as FunctionDeclaration,
                        filePath,
                        logPatterns,
                        ''
                    );
                    if (info) {
                        info.isEntryPoint = true;
                        functions.push(info);
                    }
                }
            }
        }

        // Mark exported functions as entry points
        for (const fn of functions) {
            if (!fn.isEntryPoint) {
                fn.isEntryPoint = this.isExported(sourceFile, fn.name);
            }
        }

        return functions;
    }

    private processFunctionLike(
        node: FunctionDeclaration | MethodDeclaration | Node,
        filePath: string,
        logPatterns: LogPattern[],
        className: string,
        overrideName?: string
    ): FunctionInfo | undefined {
        let name: string;
        if (overrideName) {
            name = overrideName;
        } else if (Node.isFunctionDeclaration(node) || Node.isMethodDeclaration(node)) {
            name = node.getName() ?? '<anonymous>';
        } else {
            name = '<anonymous>';
        }

        const startLine = node.getStartLineNumber();
        const endLine = node.getEndLineNumber();
        const qualifiedName = className ? `${className}.${name}` : name;

        // Build signature
        let signature = qualifiedName + '(';
        if (Node.isFunctionDeclaration(node) || Node.isMethodDeclaration(node)) {
            signature += node.getParameters().map(p => {
                const typeText = p.getType().getText(p);
                return `${p.getName()}: ${typeText}`;
            }).join(', ');
            signature += ')';
            const returnType = node.getReturnType().getText(node);
            if (returnType && returnType !== 'void') {
                signature += `: ${returnType}`;
            }
        } else {
            signature += ')';
        }

        // Extract function calls
        const calls = this.extractCalls(node);

        // Extract log statements
        const logs = this.extractLogs(node, filePath, logPatterns);

        return {
            name,
            filePath,
            line: startLine,
            endLine,
            signature,
            calls,
            logs,
            qualifiedName,
            isEntryPoint: false,
        };
    }

    private processArrowOrExpression(
        node: ArrowFunction | FunctionExpression,
        name: string,
        filePath: string,
        logPatterns: LogPattern[],
        parentNode: Node
    ): FunctionInfo | undefined {
        const startLine = parentNode.getStartLineNumber();
        const endLine = node.getEndLineNumber();

        const signature = `${name}(${node.getParameters().map(p => {
            const typeText = p.getType().getText(p);
            return `${p.getName()}: ${typeText}`;
        }).join(', ')})`;

        const calls = this.extractCalls(node);
        const logs = this.extractLogs(node, filePath, logPatterns);

        return {
            name,
            filePath,
            line: startLine,
            endLine,
            signature,
            calls,
            logs,
            qualifiedName: name,
            isEntryPoint: false,
        };
    }

    private extractCalls(node: Node): string[] {
        const calls = new Set<string>();
        node.forEachDescendant((descendant) => {
            if (Node.isCallExpression(descendant)) {
                const expr = descendant.getExpression();
                const text = expr.getText();
                // Simplify: take the last identifier in a chain
                // e.g. this.service.doThing() → service.doThing
                // e.g. helper() → helper
                const simplified = text
                    .replace(/^this\./, '')
                    .replace(/^self\./, '');
                calls.add(simplified);
            }
        });
        return Array.from(calls);
    }

    private extractLogs(node: Node, filePath: string, logPatterns: LogPattern[]): LogStatement[] {
        const logs: LogStatement[] = [];
        node.forEachDescendant((descendant) => {
            if (Node.isCallExpression(descendant)) {
                const text = descendant.getText();
                const line = descendant.getStartLineNumber();
                for (const pattern of logPatterns) {
                    if (pattern.pattern.test(text)) {
                        // Get the full statement text, trimmed
                        const logText = text.length > 200 ? text.substring(0, 200) + '...' : text;
                        logs.push({
                            line,
                            text: logText,
                            level: pattern.level,
                            filePath,
                        });
                        break; // Only match first pattern
                    }
                }
            }
        });
        return logs;
    }

    private isExported(sourceFile: SourceFile, name: string): boolean {
        // Check if the name appears in exports
        const exportedDeclarations = sourceFile.getExportedDeclarations();
        for (const [exportName] of exportedDeclarations) {
            if (exportName === name) {
                return true;
            }
        }
        return false;
    }
}
