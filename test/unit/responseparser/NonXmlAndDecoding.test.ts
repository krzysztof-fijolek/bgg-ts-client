import * as fs from 'fs';
import * as path from 'path';
import { XmlResponseParser } from '../../../src/responseparser/concrete/XmlResponseParser';
import { sniffBody } from '../../../src/responseparser/sniffBody';
import { decodeHtmlEntities } from '../../../src/responseparser/decodeHtmlEntities';
import { BggApiError, BggClientError, BggParseError } from '../../../src/errors';
import { BggClient } from '../../../src/master';
import { mockFetch, response } from '../utils/fetchMock';

const fixture = (name: string) => fs.readFileSync(path.join(__dirname, '..', '__fixtures__', name), 'utf8');

async function rejection(p: Promise<unknown>): Promise<any> {
    try {
        await p;
    } catch (e) {
        return e;
    }
    throw new Error('expected a rejection');
}

describe('sniffBody', () => {
    it.each([
        ['', 'empty'],
        ['  \n\t ', 'empty'],
        ['﻿', 'empty'],
        ['<?xml version="1.0"?><items/>', 'xml'],
        ['﻿  <items/>', 'xml'],
        ['<!DOCTYPE html><html></html>', 'html'],
        ['  <!doctype HTML>', 'html'],
        ['<HTML lang="en">', 'html'],
        ['Too many requests', 'text'],
        ['{"a":1}', 'text'],
    ])('%j -> %s', (body, kind) => {
        expect(sniffBody(body)).toBe(kind);
    });
});

describe('decodeHtmlEntities', () => {
    it('decodes numeric and named references once', () => {
        expect(decodeHtmlEntities('&#10;|&#x41;|&eacute;|&Eacute;|&mdash;|&amp;')).toBe('\n|A|é|É|—|&');
        expect(decodeHtmlEntities('&amp;eacute;')).toBe('&eacute;');
    });

    it('leaves unknown names and bare ampersands alone', () => {
        expect(decodeHtmlEntities('&bogus; AT&T &#xZZ;')).toBe('&bogus; AT&T &#xZZ;');
    });

    it('never produces control characters', () => {
        expect(decodeHtmlEntities('a&#11;b&#x0;c')).toBe('abc');
    });
});

describe('XmlResponseParser non-XML detection', () => {
    const parser = new XmlResponseParser();

    it('flags a Cloudflare challenge page as html', async () => {
        const err = await rejection(parser.parseResponse(fixture('response_cloudflare_challenge.html')));
        expect(err).toBeInstanceOf(BggParseError);
        expect(err.reason).toBe('non-xml');
        expect(err.bodyKind).toBe('html');
        expect(err.message).toBe('BGG returned html instead of XML');
        expect(err.bodyPreview).toContain('Just a moment');
    });

    it('flags a plain-text reply as text', async () => {
        const err = await rejection(parser.parseResponse(fixture('response_thing_toomany.txt')));
        expect(err.reason).toBe('non-xml');
        expect(err.bodyKind).toBe('text');
        expect(err.message).toBe('BGG returned text instead of XML');
    });

    it('flags a parsed root of html as non-xml', async () => {
        const err = await rejection(parser.parseResponse('<?xml version="1.0"?><html><body>x</body></html>'));
        expect(err.reason).toBe('non-xml');
        expect(err.bodyKind).toBe('html');
    });

    it('uses reason empty for an empty body', async () => {
        const err = await rejection(parser.parseResponse(' \n'));
        expect(err).toBeInstanceOf(BggParseError);
        expect(err.reason).toBe('empty');
    });

    it('uses reason malformed for a parser exception', async () => {
        const err = await rejection(parser.parseResponse('<items><![CDATA[ unterminated'));
        expect(err).toBeInstanceOf(BggParseError);
        expect(err.reason).toBe('malformed');
    });

    it('defaults BggParseError reason to malformed', () => {
        expect(new BggParseError('x').reason).toBe('malformed');
    });

    it('wraps an <errors> body in BggApiError carrying the request url', async () => {
        const err = await rejection(
            parser.parseResponse('<errors><error><message>Rate limit exceeded</message></error></errors>', {
                url: 'thing?id=1',
            }),
        );
        expect(err).toBeInstanceOf(BggApiError);
        expect(err.statusCode).toBe(200);
        expect(err.url).toBe('thing?id=1');
        expect(err.message).toBe('Rate limit exceeded');
    });
});

describe('XmlResponseParser entity decoding', () => {
    it('decodes double-encoded entities and strips control characters by default', async () => {
        const parsed = await new XmlResponseParser().parseResponse(fixture('response_thing_entities.xml'));
        const item = parsed.items.item[0];
        const description: string = item.description;
        expect(description).toContain('é');
        expect(description).toContain('\n');
        expect(description).toContain('—');
        expect(description).toContain(' & more');
        expect(description).not.toContain('\x0B');
        expect(description).toBe('Café\nLine two — end & morevt');
        expect(item.name[0]['@_value']).toBe('Tom & Jerry');
    });

    it('decodes attribute values', async () => {
        const parsed = await new XmlResponseParser().parseResponse(fixture('response_hot_entities.xml'));
        expect(parsed.items.item[0].name['@_value'] ?? parsed.items.item[0].name[0]['@_value']).toBe('Tír na nÓg');
    });

    it('with decoding off keeps the entity but still strips control characters', async () => {
        const parser = new XmlResponseParser({ decodeHtmlEntities: false });
        const parsed = await parser.parseResponse(fixture('response_thing_entities.xml'));
        const description: string = parsed.items.item[0].description;
        expect(description).toContain('&#10;');
        expect(description).toContain('&eacute;');
        expect(description).not.toContain('\x0B');
    });
});

describe('client level', () => {
    const build = (body: string, parse?: { decodeHtmlEntities?: boolean }) =>
        BggClient.Create({
            apiKey: 'k',
            timeoutMs: 0,
            throttle: false,
            fetch: mockFetch(() => Promise.resolve(response({ body }))),
            parse,
        } as any);

    it('thing.query given HTML rejects with kind non-xml', async () => {
        const err = await rejection(build(fixture('response_cloudflare_challenge.html')).thing.query({ id: 1 }));
        expect(err).toBeInstanceOf(BggClientError);
        expect(err.kind).toBe('non-xml');
        expect(err.cause.bodyKind).toBe('html');
    });

    it('an <errors> body carries the request url on the cause, without credentials', async () => {
        const client = build('<errors><error><message>Bad</message></error></errors>');
        const err = await rejection(client.thing.query({ id: 1 }));
        expect(err.kind).toBe('bgg-error');
        expect(err.cause.url).toContain('thing?');
        expect(JSON.stringify(err.cause)).not.toContain('Bearer');
    });

    it('options.parse.decodeHtmlEntities false is honoured', async () => {
        const client = build(fixture('response_hot_entities.xml'), { decodeHtmlEntities: false });
        const hot = await client.hot.query({ type: 'boardgame' });
        expect(JSON.stringify(hot)).toContain('T&iacute;r');
    });

    it('decodes by default through the client', async () => {
        const hot = await build(fixture('response_hot_entities.xml')).hot.query({ type: 'boardgame' });
        expect(JSON.stringify(hot)).toContain('Tír na nÓg');
    });

    it('rejects bad parse options at construction', () => {
        expect(() => BggClient.Create({ apiKey: 'k', parse: 5 } as any)).toThrow(/parse must be an object/);
        expect(() => BggClient.Create({ apiKey: 'k', parse: { decodeHtmlEntities: 'yes' } } as any)).toThrow(
            /parse\.decodeHtmlEntities must be a boolean/,
        );
    });
});
