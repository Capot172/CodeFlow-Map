/** Type declarations for sql.js (SQLite compiled to WASM) */
declare module 'sql.js' {
    export type SqlValue = number | string | Uint8Array | null;
    export type ParamsObject = Record<string, SqlValue>;
    export type ParamsCallback = (obj: ParamsObject) => void;
    export type BindParams = SqlValue[] | ParamsObject | null;

    export interface QueryExecResult {
        columns: string[];
        values: SqlValue[][];
    }

    export interface Statement {
        bind(params?: BindParams): boolean;
        step(): boolean;
        getAsObject(params?: BindParams): ParamsObject;
        get(params?: BindParams): SqlValue[];
        run(params?: BindParams): void;
        free(): boolean;
        reset(): void;
    }

    export interface Database {
        run(sql: string, params?: BindParams): Database;
        exec(sql: string, params?: BindParams): QueryExecResult[];
        prepare(sql: string): Statement;
        export(): Uint8Array;
        close(): void;
        getRowsModified(): number;
    }

    export interface SqlJsStatic {
        Database: new (data?: ArrayLike<number> | Buffer | null) => Database;
    }

    export default function initSqlJs(config?: {
        locateFile?: (filename: string) => string;
    }): Promise<SqlJsStatic>;
}
