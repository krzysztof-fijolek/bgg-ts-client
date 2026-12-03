import { BggApiError, BggAuthError, BggClientError } from '../../../src/errors';

describe('user subclasses of library errors', () => {
  class MyApiError extends BggApiError {}
  class MyClientError extends BggClientError {}

  it('a library instance is not an instance of a user subclass', () => {
    expect(new BggApiError(500, 'u') instanceof MyApiError).toBe(false);
    expect(new BggAuthError('u', 'rejected') instanceof MyApiError).toBe(false);
    expect(new BggClientError('thing') instanceof MyClientError).toBe(false);
  });

  it('a user subclass instance matches itself and the library parents', () => {
    const e = new MyApiError(500, 'u');
    expect(e instanceof MyApiError).toBe(true);
    expect(e instanceof BggApiError).toBe(true);
    expect(e instanceof Error).toBe(true);
    expect(BggClientError.is(new MyClientError('thing'))).toBe(true);
  });

  it('library classes still match by brand across copies', () => {
    const foreign = Object.create(Error.prototype);
    Object.defineProperty(foreign, Symbol.for('bgg-ts-client.error'), { value: ['BggApiError', 'BggAuthError'] });
    expect(foreign instanceof BggAuthError).toBe(true);
    expect(foreign instanceof BggApiError).toBe(true);
    expect(foreign instanceof MyApiError).toBe(false);
  });
});
