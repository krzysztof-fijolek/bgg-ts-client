import { TextFetcher } from '../../../src/fetcher/concrete/TextFetcher';
import { RawHttpError } from '../../../src/fetcher/concrete/RawHttpError';

jest.mock('isomorphic-unfetch');
import fetch from 'isomorphic-unfetch';
const mockedFetch = fetch as jest.MockedFunction<typeof fetch>;

function mockResponse(opts: {
  status: number;
  ok?: boolean;
  body?: string;
  headers?: Record<string, string>;
}): any {
  return {
    status: opts.status,
    ok: opts.ok ?? (opts.status >= 200 && opts.status < 300),
    headers: { get: (name: string) => opts.headers?.[name] ?? null },
    text: () => Promise.resolve(opts.body ?? ''),
  };
}

describe('TextFetcher (no retry)', () => {
  let fetcher: TextFetcher;

  beforeEach(() => {
    fetcher = new TextFetcher('TEST_KEY');
    jest.clearAllMocks();
  });

  it('returns text on 200', async () => {
    mockedFetch.mockResolvedValue(mockResponse({ status: 200, body: '<items/>' }));
    await expect(fetcher.doFetch('https://example.com/q')).resolves.toBe('<items/>');
    expect(mockedFetch).toHaveBeenCalledTimes(1);
  });

  it('throws RawHttpError on 404 (no retry)', async () => {
    mockedFetch.mockResolvedValue(mockResponse({ status: 404, body: 'Not Found' }));
    await expect(fetcher.doFetch('https://example.com/q')).rejects.toBeInstanceOf(RawHttpError);
    expect(mockedFetch).toHaveBeenCalledTimes(1);
  });

  it('throws RawHttpError on 202 with no retry inside', async () => {
    mockedFetch.mockResolvedValue(mockResponse({ status: 202 }));
    try {
      await fetcher.doFetch('https://example.com/q');
      fail('expected RawHttpError');
    } catch (err) {
      expect(err).toBeInstanceOf(RawHttpError);
      expect((err as RawHttpError).status).toBe(202);
    }
    expect(mockedFetch).toHaveBeenCalledTimes(1);
  });

  it('parses Retry-After in seconds into ms', async () => {
    mockedFetch.mockResolvedValue(
      mockResponse({ status: 429, headers: { 'Retry-After': '3' } }),
    );
    try {
      await fetcher.doFetch('https://example.com/q');
      fail('expected RawHttpError');
    } catch (err) {
      expect((err as RawHttpError).status).toBe(429);
      expect((err as RawHttpError).retryAfterMs).toBe(3000);
    }
  });

  it('parses Retry-After as HTTP-date into ms', async () => {
    const future = new Date(Date.now() + 5000).toUTCString();
    mockedFetch.mockResolvedValue(
      mockResponse({ status: 503, headers: { 'Retry-After': future } }),
    );
    try {
      await fetcher.doFetch('https://example.com/q');
      fail('expected RawHttpError');
    } catch (err) {
      const ms = (err as RawHttpError).retryAfterMs;
      expect(ms).toBeDefined();
      // Allow ±1500 ms slop for clock drift in test runs.
      expect(ms!).toBeGreaterThanOrEqual(3500);
      expect(ms!).toBeLessThanOrEqual(6500);
    }
  });

  it('returns undefined retryAfterMs when no header is present', async () => {
    mockedFetch.mockResolvedValue(mockResponse({ status: 429 }));
    try {
      await fetcher.doFetch('https://example.com/q');
      fail('expected RawHttpError');
    } catch (err) {
      expect((err as RawHttpError).retryAfterMs).toBeUndefined();
    }
  });

  it('sends Authorization: Bearer <apiKey>', async () => {
    mockedFetch.mockResolvedValue(mockResponse({ status: 200, body: '<x/>' }));
    await fetcher.doFetch('https://example.com/q');
    const call = mockedFetch.mock.calls[0];
    const init = call[1] as RequestInit;
    expect((init.headers as any).Authorization).toBe('Bearer TEST_KEY');
  });

  it('treats 202 as non-success and throws RawHttpError(202)', async () => {
    mockedFetch.mockResolvedValue(mockResponse({ status: 202, ok: false }));
    await expect(fetcher.doFetch('https://example.com/q')).rejects.toMatchObject({
      status: 202,
    });
  });
});

describe('TextFetcher — cookie auth', () => {
  let fetcher: TextFetcher;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('does not send Cookie header when no cookie configured', async () => {
    fetcher = new TextFetcher('K');
    mockedFetch.mockResolvedValue(mockResponse({ status: 200, body: 'x' }));
    await fetcher.doFetch('https://x');
    const init = mockedFetch.mock.calls[0][1] as RequestInit;
    expect((init.headers as any).Cookie).toBeUndefined();
  });

  it('sends Cookie header verbatim when cookie configured', async () => {
    fetcher = new TextFetcher('K', 'bggusername=alice; bggpassword=hash; SessionID=abc');
    mockedFetch.mockResolvedValue(mockResponse({ status: 200, body: 'x' }));
    await fetcher.doFetch('https://x');
    const init = mockedFetch.mock.calls[0][1] as RequestInit;
    expect((init.headers as any).Cookie).toBe('bggusername=alice; bggpassword=hash; SessionID=abc');
  });
});
