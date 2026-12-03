import { GenericQueryBuilder } from '../../../src/query';

describe('GenericQueryBuilder encoding', () => {
    const builder = new GenericQueryBuilder<object>();

    it('encodes reserved characters', () => {
        expect(builder.build({ query: 'Ticket & Ride #2 + ü' }))
            .toBe('query=Ticket%20%26%20Ride%20%232%20%2B%20%C3%BC');
    });

    it('keeps the comma between array items', () => {
        expect(builder.build({ id: [1, 2, 3], stats: 1 })).toBe('id=1,2,3&stats=1');
    });

    it('encodes each array item but not the separator', () => {
        expect(builder.build({ type: ['a&b', 'c d'] })).toBe('type=a%26b,c%20d');
    });

    it('omits undefined and null values', () => {
        expect(builder.build({ a: undefined, b: null, c: 0, d: 'x' })).toBe('c=0&d=x');
    });
});

describe('empty arrays', () => {
    it('drops an empty non-id array instead of sending key=', () => {
        const { GenericQueryBuilder } = require('../../../src/query/concrete/GenericQueryBuilder');
        const url = new GenericQueryBuilder().build({ id: 1, type: [], stats: 1 });
        expect(url).toBe('id=1&stats=1');
    });
});
