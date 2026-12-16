import { VERSION } from '../../src/version';

describe('VERSION', () => {
    it('matches package.json', () => {
        expect(VERSION).toBe(require('../../package.json').version);
    });
});
