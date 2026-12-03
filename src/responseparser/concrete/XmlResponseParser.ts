import { XMLParser } from 'fast-xml-parser';
import { IResponseParser } from '../interface';
import { BggApiError, BggParseError } from '../../errors';
import { sniffBody } from '../sniffBody';
import { decodeHtmlEntities } from '../decodeHtmlEntities';

export interface ParseOptions {
  /** Decode HTML entities, including BGG's double-encoded `&amp;#10;`. Default true. */
  decodeHtmlEntities?: boolean;
}

/** Context for one parse. `url` is the request URL, used in the error for an `<errors>` body. */
export interface ParseContext {
  url?: string;
}

const CONTROL_CHARS = /[\x00-\x08\x0B\x0C\x0E-\x1F]/g;

export class XmlResponseParser implements IResponseParser<string, any> {
  options: any = {};
  private readonly parser: XMLParser;

  constructor(options?: ParseOptions) {
    const decode = options?.decodeHtmlEntities !== false;
    this.parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@_',
      parseTagValue: false,
      parseAttributeValue: false,
      ...(decode
        ? {
            tagValueProcessor: (_name: string, value: string) => decodeHtmlEntities(value),
            attributeValueProcessor: (_name: string, value: string) => decodeHtmlEntities(value),
          }
        : {}),
      processEntities: {
        enabled: true,
        maxEntitySize: 10000,
        maxExpansionDepth: 10,
        maxTotalExpansions: 1_000_000,
        maxExpandedLength: 50_000_000,
      },
      removeNSPrefix: false,
      isArray: (name) => ARRAY_ELEMENTS.has(name),
    });
  }

  async parseResponse(body: string, context?: ParseContext): Promise<any> {
    const kind = sniffBody(body ?? '');
    if (kind === 'empty') {
      throw new BggParseError('Empty XML response', body, 'empty');
    }
    if (kind === 'html' || kind === 'text') {
      throw new BggParseError(`BGG returned ${kind} instead of XML`, body, 'non-xml', kind);
    }

    let parsed: any;
    try {
      parsed = this.parser.parse(body.replace(CONTROL_CHARS, ''));
    } catch (err) {
      throw new BggParseError(
        `Failed to parse XML response: ${err instanceof Error ? err.message : String(err)}`,
        body,
        'malformed',
      );
    }

    if (parsed && parsed.html !== undefined) {
      throw new BggParseError('BGG returned html instead of XML', body, 'non-xml', 'html');
    }

    if (parsed && parsed.errors) {
      const errors = parsed.errors.error;
      const list = Array.isArray(errors) ? errors : [errors];
      const message = list
        .map((e: any) => (e && (e?.message?.['#text'] ?? e?.message)) || 'Unknown error')
        .join('; ');
      throw new BggApiError(200, context?.url ?? '', message);
    }

    return parsed;
  }
}

const ARRAY_ELEMENTS = new Set<string>([
  'item', 'name', 'link', 'poll', 'results', 'result',
  'thread', 'forum', 'article', 'play', 'player', 'buddy',
  'guild', 'comment', 'tip', 'rank',
]);
