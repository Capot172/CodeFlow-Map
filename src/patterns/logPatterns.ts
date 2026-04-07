import { LogLevel, LogPattern } from '../types';

/** Built-in log patterns for all supported languages */
export const BUILTIN_LOG_PATTERNS: LogPattern[] = [
    // JavaScript/TypeScript
    { pattern: /\bconsole\s*\.\s*log\b/, level: 'info', source: 'builtin' },
    { pattern: /\bconsole\s*\.\s*info\b/, level: 'info', source: 'builtin' },
    { pattern: /\bconsole\s*\.\s*warn\b/, level: 'warn', source: 'builtin' },
    { pattern: /\bconsole\s*\.\s*error\b/, level: 'error', source: 'builtin' },
    { pattern: /\bconsole\s*\.\s*debug\b/, level: 'debug', source: 'builtin' },
    { pattern: /\bconsole\s*\.\s*trace\b/, level: 'trace', source: 'builtin' },

    // Generic logger. (Winston, Bunyan, Pino, Log4j, SLF4J, Python logging, etc.)
    { pattern: /\blogger\s*\.\s*info\b/, level: 'info', source: 'builtin' },
    { pattern: /\blogger\s*\.\s*warn(?:ing)?\b/, level: 'warn', source: 'builtin' },
    { pattern: /\blogger\s*\.\s*error\b/, level: 'error', source: 'builtin' },
    { pattern: /\blogger\s*\.\s*debug\b/, level: 'debug', source: 'builtin' },
    { pattern: /\blogger\s*\.\s*trace\b/, level: 'trace', source: 'builtin' },
    { pattern: /\blogger\s*\.\s*fatal\b/, level: 'error', source: 'builtin' },
    { pattern: /\blogger\s*\.\s*verbose\b/, level: 'debug', source: 'builtin' },

    // logging.* (Python)
    { pattern: /\blogging\s*\.\s*info\b/, level: 'info', source: 'builtin' },
    { pattern: /\blogging\s*\.\s*warning\b/, level: 'warn', source: 'builtin' },
    { pattern: /\blogging\s*\.\s*error\b/, level: 'error', source: 'builtin' },
    { pattern: /\blogging\s*\.\s*debug\b/, level: 'debug', source: 'builtin' },
    { pattern: /\blogging\s*\.\s*critical\b/, level: 'error', source: 'builtin' },

    // Android Log
    { pattern: /\bLog\s*\.\s*d\b/, level: 'debug', source: 'builtin' },
    { pattern: /\bLog\s*\.\s*i\b/, level: 'info', source: 'builtin' },
    { pattern: /\bLog\s*\.\s*w\b/, level: 'warn', source: 'builtin' },
    { pattern: /\bLog\s*\.\s*e\b/, level: 'error', source: 'builtin' },
    { pattern: /\bLog\s*\.\s*v\b/, level: 'trace', source: 'builtin' },
    { pattern: /\bLog\s*\.\s*wtf\b/, level: 'error', source: 'builtin' },

    // Android ALOG macros
    { pattern: /\bALOGD\b/, level: 'debug', source: 'builtin' },
    { pattern: /\bALOGI\b/, level: 'info', source: 'builtin' },
    { pattern: /\bALOGW\b/, level: 'warn', source: 'builtin' },
    { pattern: /\bALOGE\b/, level: 'error', source: 'builtin' },
    { pattern: /\bALOGV\b/, level: 'trace', source: 'builtin' },

    // Go log/slog
    { pattern: /\blog\s*\.\s*Print(?:f|ln)?\b/, level: 'info', source: 'builtin' },
    { pattern: /\blog\s*\.\s*Fatal(?:f|ln)?\b/, level: 'error', source: 'builtin' },
    { pattern: /\blog\s*\.\s*Panic(?:f|ln)?\b/, level: 'error', source: 'builtin' },
    { pattern: /\bslog\s*\.\s*Info\b/, level: 'info', source: 'builtin' },
    { pattern: /\bslog\s*\.\s*Warn\b/, level: 'warn', source: 'builtin' },
    { pattern: /\bslog\s*\.\s*Error\b/, level: 'error', source: 'builtin' },
    { pattern: /\bslog\s*\.\s*Debug\b/, level: 'debug', source: 'builtin' },

    // C/C++ printf family
    { pattern: /\bprintf\s*\(/, level: 'info', source: 'builtin' },
    { pattern: /\bfprintf\s*\(\s*stderr\b/, level: 'error', source: 'builtin' },

    // Java System.out/err
    { pattern: /\bSystem\s*\.\s*out\s*\.\s*println\b/, level: 'info', source: 'builtin' },
    { pattern: /\bSystem\s*\.\s*err\s*\.\s*println\b/, level: 'error', source: 'builtin' },

    // C# / .NET
    { pattern: /\bConsole\s*\.\s*Write(?:Line)?\b/, level: 'info', source: 'builtin' },
    { pattern: /\bDebug\s*\.\s*Write(?:Line)?\b/, level: 'debug', source: 'builtin' },
    { pattern: /\bTrace\s*\.\s*Write(?:Line)?\b/, level: 'trace', source: 'builtin' },
    { pattern: /\b_logger\s*\.\s*LogInformation\b/, level: 'info', source: 'builtin' },
    { pattern: /\b_logger\s*\.\s*LogWarning\b/, level: 'warn', source: 'builtin' },
    { pattern: /\b_logger\s*\.\s*LogError\b/, level: 'error', source: 'builtin' },
    { pattern: /\b_logger\s*\.\s*LogDebug\b/, level: 'debug', source: 'builtin' },

    // NLog / Serilog pattern
    { pattern: /\bLog\s*\.\s*Information\b/, level: 'info', source: 'builtin' },
    { pattern: /\bLog\s*\.\s*Warning\b/, level: 'warn', source: 'builtin' },
    { pattern: /\bLog\s*\.\s*Error\b/, level: 'error', source: 'builtin' },
    { pattern: /\bLog\s*\.\s*Debug\b/, level: 'debug', source: 'builtin' },
];

/** Convert user-provided custom pattern strings into LogPattern objects */
export function buildCustomPatterns(patternStrings: string[]): LogPattern[] {
    return patternStrings.map((p) => {
        // Escape the string for regex use, then create a word-boundary pattern
        const escaped = p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return {
            pattern: new RegExp(`\\b${escaped}\\b`),
            level: 'unknown' as LogLevel,
            source: 'custom' as const,
        };
    });
}

/**
 * Auto-discover project-local logger utilities.
 * Scans for files matching logger/logging/log_util patterns,
 * extracts exported function names, and creates patterns for them.
 */
export function buildAutoDiscoveredPatterns(exportedNames: string[]): LogPattern[] {
    return exportedNames.map((name) => ({
        pattern: new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`),
        level: 'unknown' as LogLevel,
        source: 'auto-discovered' as const,
    }));
}
