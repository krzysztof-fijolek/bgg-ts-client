import { BggClient } from '../../../src/master';
import { BGG_API_BASE_URL } from '../../../src/constants';
import { BggValidationError } from '../../../src/errors';
import { mockFetch } from '../utils/fetchMock';

/** Jest's node environment has no global fetch, so every client gets one. */
const fetch = mockFetch();

const resourceOf = (client: any) => client.thing.resource as string;
const baseUrlOf = (client: any) => client.thing.fetcher.baseUrl as string;

let warn: jest.SpyInstance;

beforeEach(() => {
    warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
    warn.mockRestore();
});

describe('BggClient.Create', () => {
    it('returns a new instance on every call', () => {
        const options = { fetch, apiKey: 'KEY' };

        expect(BggClient.Create(options)).not.toBe(BggClient.Create(options));
    });

    it('never calls console.warn, even for conflicting options', () => {
        BggClient.Create({ fetch, apiKey: 'KEY' });
        BggClient.Create({ fetch, apiKey: 'OTHER', baseUrl: 'https://proxy.example.com' });
        BggClient.Create({ fetch, apiKey: 'KEY', cookie: 'bggusername=x', retry: { rateLimited: { maxAttempts: 1 } } });

        expect(warn).not.toHaveBeenCalled();
    });

    it('has no CreateNew', () => {
        expect('CreateNew' in BggClient).toBe(false);
    });

    it('does not throw with no arguments when a global fetch exists', () => {
        const original = (globalThis as any).fetch;
        (globalThis as any).fetch = fetch;
        try {
            expect(() => BggClient.Create()).not.toThrow();
        } finally {
            (globalThis as any).fetch = original;
        }
    });

    it('throws without a global fetch when none is passed', () => {
        expect(() => BggClient.Create()).toThrow(/No global fetch/);
    });

    it('targets the BGG host by default', () => {
        const client = BggClient.Create({ fetch, apiKey: 'KEY' });

        expect(baseUrlOf(client)).toBe(BGG_API_BASE_URL);
        expect(resourceOf(client)).toBe(`${BGG_API_BASE_URL}/thing`);
    });

    it('gives each client its own baseUrl', () => {
        const direct = BggClient.Create({ fetch, apiKey: 'KEY' });
        const proxied = BggClient.Create({ fetch, apiKey: 'KEY', baseUrl: 'https://proxy.example.com/bgg/' });

        expect(resourceOf(direct)).toBe(`${BGG_API_BASE_URL}/thing`);
        expect(resourceOf(proxied)).toBe('https://proxy.example.com/bgg/thing');
    });

    it('still validates apiKey after earlier clients exist', () => {
        BggClient.Create({ fetch, apiKey: 'KEY' });

        expect(() => BggClient.Create({ fetch, apiKey: '  ' })).toThrow(BggValidationError);
        expect(() => BggClient.Create({ fetch, apiKey: '  ' })).toThrow(/apiKey/);
    });
});

describe('BggClient.Create — option type validation', () => {
    it.each([
        ['cookie', { cookie: 42 }],
        ['baseUrl', { baseUrl: 42 }],
        ['fetch', { fetch: 'nope' }],
        ['headers', { headers: 'x' }],
        ['headers', { headers: ['a'] }],
        ['headers["X-A"]', { headers: { 'X-A': 1 } }],
        ['userAgent', { userAgent: true }],
        ['userAgent', { userAgent: 5 }],
        ['timeoutMs', { timeoutMs: '30' }],
        ['timeoutMs', { timeoutMs: -1 }],
        ['timeoutMs', { timeoutMs: NaN }],
        ['signal', { signal: {} }],
        ['retry', { retry: 'x' }],
        ['throttle', { throttle: true }],
        ['throttle', { throttle: 500 }],
        ['throttle', { throttle: null }],
        ['throttle', { throttle: [] }],
        ['throttle', { throttle: { acquire: 'no' } }],
        ['throttle', { throttle: { acquire: () => Promise.resolve(), pause: 1 } }],
        ['throttle.minIntervalMs', { throttle: { minIntervalMs: -1 } }],
        ['throttle.minIntervalMs', { throttle: { minIntervalMs: '500' } }],
        ['throttle.minIntervalMs', { throttle: { minIntervalMs: Infinity } }],
    ])('rejects a wrong-typed %s', (name, bad) => {
        const create = () => BggClient.Create({ fetch, apiKey: 'KEY', ...(bad as object) } as any);

        expect(create).toThrow(BggValidationError);
        expect(create).toThrow(name);
        try { create(); } catch (e) {
            expect((e as BggValidationError).endpoint).toBe('client');
            expect((e as BggValidationError).kind).toBe('validation');
        }
    });

    it('accepts valid values for every option', () => {
        expect(() => BggClient.Create({
            fetch, apiKey: 'KEY', cookie: 'a=b', baseUrl: 'https://h/x', headers: { 'X-A': 'b' },
            userAgent: false, timeoutMs: 0, signal: new AbortController().signal, retry: {},
            throttle: { minIntervalMs: 0 },
        })).not.toThrow();
        expect(() => BggClient.Create({ fetch, throttle: false })).not.toThrow();
        expect(() => BggClient.Create({ fetch, throttle: {} })).not.toThrow();
        expect(() => BggClient.Create({ fetch, throttle: { acquire: () => Promise.resolve() } })).not.toThrow();
        expect(() => BggClient.Create({ fetch, userAgent: 'mine/1' })).not.toThrow();
    });

    it('never echoes a wrong-typed secret value', () => {
        let message = '';
        try {
            BggClient.Create({ fetch, apiKey: { token: 's3cr3tpw' } as any });
        } catch (e) {
            message = (e as Error).message;
        }
        expect(message).toMatch(/apiKey/);
        expect(message).not.toContain('s3cr3tpw');
    });
});
