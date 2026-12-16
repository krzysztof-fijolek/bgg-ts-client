import {
  BggApiError,
  BggAuthError,
  BggBlockedError,
  BggRateLimitError,
  BggQueuedError,
  BggTimeoutError,
  BggParseError,
  BggRequestTimeoutError,
  BggNetworkError,
  BggClientError,
  BggValidationError,
  BggAbortError,
  BggErrorKind,
} from '../../../src/errors';

const U = 'https://example.com/q';

describe('error taxonomy', () => {
  const cases: Array<[BggErrorKind, () => BggClientError]> = [
    ['auth', () => new BggClientError('e', new BggAuthError(U, 'rejected'))],
    ['blocked', () => new BggClientError('e', new BggBlockedError(U))],
    ['rate-limited', () => new BggClientError('e', new BggRateLimitError(429, U, 1000, 3))],
    ['queued-timeout', () => new BggClientError('e', new BggQueuedError(U, 3))],
    ['server', () => new BggClientError('e', new BggApiError(502, U))],
    ['http', () => new BggClientError('e', new BggApiError(404, U))],
    ['bgg-error', () => new BggClientError('e', new BggApiError(200, ''))],
    ['non-xml', () => new BggClientError('e', new BggParseError('m', 'x', 'non-xml', 'html'))],
    ['parse', () => new BggClientError('e', new BggParseError('m', 'x', 'malformed'))],
    ['timeout', () => new BggClientError('e', new BggRequestTimeoutError(U, 100))],
    ['network', () => new BggClientError('e', new BggNetworkError(U, new TypeError('fetch failed')))],
    ['aborted', () => new BggAbortError('e')],
    ['validation', () => new BggValidationError('e', 'bad id')],
    ['unknown', () => new BggClientError('e', new Error('boom'))],
  ];

  it.each(cases)('kind %s', (kind, make) => {
    expect(make().kind).toBe(kind);
  });

  it('parse error without reason is parse', () => {
    expect(new BggClientError('e', new BggParseError('m')).kind).toBe('parse');
  });

  it('raw TypeError cause is unknown and not retriable', () => {
    const err = new BggClientError('e', new TypeError('fetch failed'));
    expect(err.kind).toBe('unknown');
    expect(err.retriable).toBe(false);
  });

  it('no cause is unknown', () => {
    expect(new BggClientError('e').kind).toBe('unknown');
  });

  it('statusCode passes through from BggApiError causes only', () => {
    expect(new BggClientError('e', new BggApiError(404, U)).statusCode).toBe(404);
    expect(new BggClientError('e', new BggAuthError(U, 'rejected')).statusCode).toBe(401);
    expect(new BggClientError('e', new BggBlockedError(U)).statusCode).toBe(403);
    expect(new BggClientError('e', new BggQueuedError(U, 1)).statusCode).toBe(202);
    expect(new BggClientError('e', new BggParseError('m')).statusCode).toBeUndefined();
    expect(new BggAbortError('e').statusCode).toBeUndefined();
  });

  it('retriable truth table', () => {
    const retriable = new Set(['rate-limited', 'queued-timeout', 'server', 'network', 'timeout']);
    for (const [kind, make] of cases) {
      expect([kind, make().retriable]).toEqual([kind, retriable.has(kind)]);
    }
  });

  it('subclasses are instanceof BggApiError', () => {
    for (const e of [
      new BggAuthError(U, 'missing-token'),
      new BggBlockedError(U),
      new BggRateLimitError(429, U, undefined, 1),
      new BggQueuedError(U, 1),
    ]) {
      expect(e).toBeInstanceOf(BggApiError);
      expect(e).toBeInstanceOf(Error);
    }
    expect(new BggApiError(500, U)).not.toBeInstanceOf(BggAuthError);
    expect(new BggValidationError('e', 'm')).toBeInstanceOf(BggClientError);
    expect(new BggAbortError('e')).toBeInstanceOf(BggClientError);
  });

  it('abort keeps a non-Error reason', () => {
    const e = new BggAbortError('thing', 'user cancelled');
    expect(e.reason).toBe('user cancelled');
    expect(e.cause).toBeUndefined();
    const cause = new Error('x');
    expect(new BggAbortError('thing', cause).cause).toBe(cause);
  });

  describe('renames and aliases', () => {
    it('BggTimeoutError is BggQueuedError', () => {
      expect(BggTimeoutError).toBe(BggQueuedError);
      expect(new BggQueuedError('u', 3).name).toBe('BggQueuedError');
    });
    it('retryAfter equals retryAfterMs', () => {
      const e = new BggRateLimitError(429, U, 5000, 2);
      expect(e.retryAfterMs).toBe(5000);
      expect(e.retryAfter).toBe(5000);
    });
    it('rawData equals bodyPreview and is capped at 500', () => {
      const e = new BggParseError('m', 'x'.repeat(1000));
      expect(e.bodyPreview!.length).toBe(500);
      expect(e.rawData).toBe(e.bodyPreview);
    });
    it('BggApiError caps bodyPreview', () => {
      expect(new BggApiError(500, U, 'm', 'y'.repeat(900)).bodyPreview!.length).toBe(500);
    });
    it('name equals class name', () => {
      expect(new BggAuthError(U, 'rejected').name).toBe('BggAuthError');
      expect(new BggBlockedError(U).name).toBe('BggBlockedError');
      expect(new BggRequestTimeoutError(U, 1).name).toBe('BggRequestTimeoutError');
      expect(new BggNetworkError(U, 1).name).toBe('BggNetworkError');
      expect(new BggValidationError('e', 'm').name).toBe('BggValidationError');
      expect(new BggAbortError('e').name).toBe('BggAbortError');
    });
  });

  describe('cross-copy brand', () => {
    function load(): typeof import('../../../src/errors/BggError') {
      let mod: typeof import('../../../src/errors/BggError') | undefined;
      jest.isolateModules(() => {
        mod = require('../../../src/errors/BggError');
      });
      return mod!;
    }

    it('instances from copy A satisfy copy B classes', () => {
      const A = load();
      const B = load();
      expect(A.BggClientError).not.toBe(B.BggClientError);
      const err = new A.BggClientError('e', new A.BggAuthError(U, 'rejected'));
      expect(err instanceof B.BggClientError).toBe(true);
      expect(B.BggClientError.is(err)).toBe(true);
      expect(err.cause instanceof B.BggApiError).toBe(true);
      expect(err.cause instanceof B.BggAuthError).toBe(true);
      expect(err.cause instanceof B.BggBlockedError).toBe(false);
      expect(new A.BggValidationError('e', 'm') instanceof B.BggClientError).toBe(true);
      expect(new A.BggAbortError('e') instanceof B.BggValidationError).toBe(false);
    });

    it('non-errors do not match', () => {
      const B = load();
      expect(B.BggClientError.is({})).toBe(false);
      expect(B.BggClientError.is(new Error())).toBe(false);
      expect(B.BggClientError.is(null)).toBe(false);
      expect(B.BggClientError.is(undefined)).toBe(false);
      expect({} instanceof B.BggApiError).toBe(false);
      expect(new Error() instanceof B.BggApiError).toBe(false);
    });
  });

  describe('messages', () => {
    it('rejected mentions token and applications page', () => {
      const m = new BggAuthError(U, 'rejected').message;
      expect(m).toMatch(/token/i);
      expect(m).toMatch(/boardgamegeek\.com\/applications/);
    });
    it('missing-token mentions apiKey', () => {
      expect(new BggAuthError(U, 'missing-token').message).toMatch(/apiKey/);
    });
    it('blocked says not a token problem', () => {
      expect(new BggBlockedError(U).message).toMatch(/not a token problem/i);
    });
  });
});
