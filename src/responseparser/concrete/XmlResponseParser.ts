import { XMLParser } from 'fast-xml-parser';
import { IResponseParser } from '../interface';
import { BggApiError, BggParseError } from '../../errors';

export class XmlResponseParser implements IResponseParser<string, any> {
  options: any = {};
  private readonly parser: XMLParser;

  constructor() {
    this.parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@_',
      parseTagValue: false,
      parseAttributeValue: false,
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

  async parseResponse(xml: string): Promise<any> {
    if (!xml || xml.trim().length === 0) {
      throw new BggParseError('Empty XML response');
    }

    let parsed: any;
    try {
      parsed = this.parser.parse(xml);
    } catch (err) {
      throw new BggParseError(
        `Failed to parse XML response: ${err instanceof Error ? err.message : String(err)}`,
        xml,
      );
    }

    if (parsed && parsed.errors) {
      const errors = parsed.errors.error;
      const list = Array.isArray(errors) ? errors : [errors];
      const message = list
        .map((e: any) => (e && (e?.message?.['#text'] ?? e?.message)) || 'Unknown error')
        .join('; ');
      throw new BggApiError(200, '', message);
    }

    return parsed;
  }
}

const ARRAY_ELEMENTS = new Set<string>([
  'item', 'name', 'link', 'poll', 'results', 'result',
  'thread', 'forum', 'article', 'play', 'player', 'buddy',
  'guild', 'comment', 'tip', 'rank',
]);
