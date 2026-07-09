import { BGG_API_BASE_URL } from '../../../src/constants';

/**
 * Create() writes process-wide static state, so each case needs a pristine copy
 * of the module rather than a shared singleton left over from the last test.
 */
const freshMaster = (): typeof import('../../../src/master') => {
    let mod: typeof import('../../../src/master') | undefined;
    jest.isolateModules(() => {
        mod = require('../../../src/master');
    });
    return mod!;
};

const resourceOf = (client: any) => client.thing.resource as string;
const baseUrlOf = (client: any) => client.thing.fetcher.baseUrl as string;

let warn: jest.SpyInstance;

beforeEach(() => {
    warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
    warn.mockRestore();
});

describe('BggClient.Create — baseUrl', () => {
    it('targets the BGG host by default', () => {
        const { BggClient } = freshMaster();

        const client = BggClient.Create({ apiKey: 'KEY' });

        expect(baseUrlOf(client)).toBe(BGG_API_BASE_URL);
        expect(resourceOf(client)).toBe(`${BGG_API_BASE_URL}/thing`);
    });

    it('targets an overridden host', () => {
        const { BggClient } = freshMaster();

        const client = BggClient.Create({ apiKey: 'KEY', baseUrl: 'https://proxy.example.com/bgg' });

        expect(resourceOf(client)).toBe('https://proxy.example.com/bgg/thing');
    });
});

describe('BggClient.Create — singleton', () => {
    it('returns the same instance and stays quiet for identical options', () => {
        const { BggClient } = freshMaster();

        const first = BggClient.Create({ apiKey: 'KEY', baseUrl: 'https://proxy.example.com' });
        const second = BggClient.Create({ apiKey: 'KEY', baseUrl: 'https://proxy.example.com' });

        expect(second).toBe(first);
        expect(warn).not.toHaveBeenCalled();
    });

    it('warns exactly once and returns the original instance when baseUrl differs', () => {
        const { BggClient } = freshMaster();

        const first = BggClient.Create({ apiKey: 'KEY' });
        const second = BggClient.Create({ apiKey: 'KEY', baseUrl: 'https://proxy.example.com' });

        expect(second).toBe(first);
        expect(resourceOf(second)).toBe(`${BGG_API_BASE_URL}/thing`);
        expect(warn).toHaveBeenCalledTimes(1);
        expect(warn.mock.calls[0][0]).toMatch(/CreateNew/);
    });

    it('warns when apiKey, cookie or retry differ', () => {
        const { BggClient } = freshMaster();

        BggClient.Create({ apiKey: 'KEY' });
        BggClient.Create({ apiKey: 'OTHER' });
        BggClient.Create({ apiKey: 'KEY', cookie: 'bggusername=x' });
        BggClient.Create({ apiKey: 'KEY', retry: { rateLimited: { maxAttempts: 1 } } });

        expect(warn).toHaveBeenCalledTimes(3);
    });

    it('does not warn when an omitted retry resolves to the defaults', () => {
        const { BggClient } = freshMaster();

        BggClient.Create({ apiKey: 'KEY' });
        BggClient.Create({ apiKey: 'KEY', retry: {} });

        expect(warn).not.toHaveBeenCalled();
    });

    it('still validates apiKey once a singleton exists', () => {
        const { BggClient } = freshMaster();

        BggClient.Create({ apiKey: 'KEY' });

        expect(() => BggClient.Create({} as any)).toThrow(/apiKey is required/);
        expect(() => BggClient.Create({ apiKey: '  ' })).toThrow(/apiKey is required/);
    });
});

describe('BggClient.CreateNew', () => {
    it('returns independent instances', () => {
        const { BggClient } = freshMaster();

        const a = BggClient.CreateNew({ apiKey: 'KEY' });
        const b = BggClient.CreateNew({ apiKey: 'KEY' });

        expect(a).not.toBe(b);
        expect(warn).not.toHaveBeenCalled();
    });

    it('gives each instance its own baseUrl', () => {
        const { BggClient } = freshMaster();

        const direct = BggClient.CreateNew({ apiKey: 'KEY' });
        const proxied = BggClient.CreateNew({ apiKey: 'KEY', baseUrl: 'https://proxy.example.com/bgg/' });

        expect(resourceOf(direct)).toBe(`${BGG_API_BASE_URL}/thing`);
        expect(resourceOf(proxied)).toBe('https://proxy.example.com/bgg/thing');
    });

    it('never becomes the singleton', () => {
        const { BggClient } = freshMaster();

        const standalone = BggClient.CreateNew({ apiKey: 'KEY' });
        const singleton = BggClient.Create({ apiKey: 'KEY' });

        expect(singleton).not.toBe(standalone);
        expect(warn).not.toHaveBeenCalled();
    });

    it('validates apiKey', () => {
        const { BggClient } = freshMaster();

        expect(() => BggClient.CreateNew({} as any)).toThrow(/apiKey is required/);
    });
});
