// Restore standard DOM `Promise<any>` default for `.json()` when `@cloudflare/workers-types` is included.
export {};

declare global {
    interface Body {
        json<T = any>(): Promise<T>;
    }
    interface Request {
        json<T = any>(): Promise<T>;
    }
    interface Response {
        json<T = any>(): Promise<T>;
    }
}
