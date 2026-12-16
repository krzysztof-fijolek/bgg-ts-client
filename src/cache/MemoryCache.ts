import type { CacheAdapter } from './CacheAdapter';
import { BggValidationError } from '../errors';

interface Entry {
  value: unknown;
  /** Epoch ms; undefined keeps the entry until it is evicted. */
  expiresAt: number | undefined;
}

/**
 * An in-process CacheAdapter with LRU eviction. Honours the `ttl` option
 * (seconds) so expired entries free their slot on the next read.
 * Not designed for subclassing.
 */
export class MemoryCache implements CacheAdapter {
  private readonly maxEntries: number;
  // A Map iterates in insertion order: the first key is the least recently used.
  private readonly entries = new Map<string, Entry>();

  constructor(options: { maxEntries?: number } = {}) {
    const maxEntries = options.maxEntries ?? 1000;
    if (typeof maxEntries !== 'number' || !Number.isInteger(maxEntries) || maxEntries < 1) {
      throw new BggValidationError('client', 'MemoryCache maxEntries must be a positive integer');
    }
    this.maxEntries = maxEntries;
  }

  async getItem(key: string): Promise<unknown | null> {
    const entry = this.entries.get(key);
    if (!entry) return null;
    this.entries.delete(key);
    if (entry.expiresAt !== undefined && Date.now() >= entry.expiresAt) return null;
    this.entries.set(key, entry);
    return entry.value;
  }

  async setItem(key: string, value: unknown, opts?: { ttl?: number }): Promise<void> {
    const ttl = opts?.ttl;
    const expiresAt = typeof ttl === 'number' && ttl > 0 ? Date.now() + ttl * 1000 : undefined;
    this.entries.delete(key);
    this.entries.set(key, { value, expiresAt });
    while (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next().value as string;
      this.entries.delete(oldest);
    }
  }

  async removeItem(key: string): Promise<void> {
    this.entries.delete(key);
  }

  async clear(): Promise<void> {
    this.entries.clear();
  }
}
