// Minimal ambient declarations for the third-party packages the README
// snippets use, so `yarn typecheck` can compile them without installing those
// packages. Only the members the snippets touch are declared. The unstorage
// `Storage` shape matches the one in test/unit/cache/CachingFetcher.test.ts
// (unstorage v1), so the Redis snippet also proves it is a CacheAdapter.

declare module 'unstorage' {
  type StorageValue = null | string | number | boolean | object;
  type TransactionOptions = Record<string, any>;
  export interface Driver {
    name?: string;
  }
  export interface Storage<T extends StorageValue = StorageValue> {
    hasItem(key: string, opts?: TransactionOptions): Promise<boolean>;
    getItem<U extends T>(key: string, opts?: TransactionOptions): Promise<U | null>;
    setItem<U extends T>(key: string, value: U, opts?: TransactionOptions): Promise<void>;
    removeItem(key: string, opts?: (TransactionOptions & { removeMeta?: boolean }) | boolean): Promise<void>;
    getKeys(base?: string, opts?: TransactionOptions): Promise<string[]>;
    clear(base?: string, opts?: TransactionOptions): Promise<void>;
    dispose(): Promise<void>;
  }
  export function createStorage<T extends StorageValue = StorageValue>(options?: { driver?: Driver }): Storage<T>;
}

declare module 'unstorage/drivers/redis' {
  import type { Driver } from 'unstorage';
  export default function redisDriver(options: { url?: string; base?: string; ttl?: number }): Driver;
}

declare module 'express' {
  interface Request {
    params: Record<string, string>;
    ip?: string;
    originalUrl: string;
    get(name: string): string | undefined;
  }
  interface Response {
    set(field: string, value: string): Response;
    set(fields: Record<string, string>): Response;
    sendStatus(code: number): Response;
    status(code: number): Response;
    type(type: string): Response;
    send(body: string): Response;
  }
  interface Application {
    get(path: string, handler: (req: Request, res: Response) => unknown): Application;
    listen(port: number): unknown;
  }
  function express(): Application;
  export default express;
}
