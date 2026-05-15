import { RawHttpError } from '../../../src/fetcher/concrete/RawHttpError';

describe('RawHttpError', () => {
  it('captures status, url, retryAfterMs, bodyPreview', () => {
    const err = new RawHttpError(429, 'https://example.com', 4000, '<error/>');
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('RawHttpError');
    expect(err.status).toBe(429);
    expect(err.url).toBe('https://example.com');
    expect(err.retryAfterMs).toBe(4000);
    expect(err.bodyPreview).toBe('<error/>');
  });

  it('accepts undefined retryAfterMs and bodyPreview', () => {
    const err = new RawHttpError(500, 'https://example.com', undefined, undefined);
    expect(err.retryAfterMs).toBeUndefined();
    expect(err.bodyPreview).toBeUndefined();
  });
});
