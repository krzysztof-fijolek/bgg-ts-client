import { MemoryCache } from '../../../src/cache';
import { BggValidationError } from '../../../src/errors';

afterEach(() => {
    jest.useRealTimers();
});

describe('MemoryCache', () => {
    it('returns null for a missing key, and the stored value otherwise', async () => {
        const cache = new MemoryCache();
        expect(await cache.getItem('a')).toBeNull();

        await cache.setItem('a', { v: 1 });

        expect(await cache.getItem('a')).toEqual({ v: 1 });
    });

    it('removeItem deletes one entry', async () => {
        const cache = new MemoryCache();
        await cache.setItem('a', 1);
        await cache.setItem('b', 2);

        await cache.removeItem('a');

        expect(await cache.getItem('a')).toBeNull();
        expect(await cache.getItem('b')).toBe(2);
    });

    it('evicts the least recently used entry beyond maxEntries', async () => {
        const cache = new MemoryCache({ maxEntries: 2 });
        await cache.setItem('a', 1);
        await cache.setItem('b', 2);
        await cache.getItem('a'); // a is now the most recently used

        await cache.setItem('c', 3);

        expect(await cache.getItem('b')).toBeNull();
        expect(await cache.getItem('a')).toBe(1);
        expect(await cache.getItem('c')).toBe(3);
    });

    it('overwriting a key does not evict another entry', async () => {
        const cache = new MemoryCache({ maxEntries: 2 });
        await cache.setItem('a', 1);
        await cache.setItem('b', 2);

        await cache.setItem('a', 10);

        expect(await cache.getItem('a')).toBe(10);
        expect(await cache.getItem('b')).toBe(2);
    });

    it('keeps 1000 entries by default', async () => {
        const cache = new MemoryCache();
        for (let i = 0; i <= 1000; i++) await cache.setItem(`k${i}`, i);

        expect(await cache.getItem('k0')).toBeNull();
        expect(await cache.getItem('k1')).toBe(1);
        expect(await cache.getItem('k1000')).toBe(1000);
    });

    it('clear() removes every entry', async () => {
        const cache = new MemoryCache();
        await cache.setItem('a', 1);
        await cache.setItem('b', 2);

        await cache.clear();

        expect(await cache.getItem('a')).toBeNull();
        expect(await cache.getItem('b')).toBeNull();
    });

    it('honours the ttl option, in seconds', async () => {
        jest.useFakeTimers('modern');
        const cache = new MemoryCache();
        await cache.setItem('a', 1, { ttl: 2 });
        await cache.setItem('b', 2);

        jest.setSystemTime(Date.now() + 1999);
        expect(await cache.getItem('a')).toBe(1);

        jest.setSystemTime(Date.now() + 1);
        expect(await cache.getItem('a')).toBeNull();
        expect(await cache.getItem('b')).toBe(2);
    });

    it.each([0, -1, 1.5, NaN, Infinity, '10'])('rejects maxEntries %p', (maxEntries) => {
        expect(() => new MemoryCache({ maxEntries: maxEntries as number })).toThrow(BggValidationError);
    });
});
