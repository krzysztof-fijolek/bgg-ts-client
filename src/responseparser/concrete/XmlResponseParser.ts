import { XMLParser } from 'fast-xml-parser';
import type { IResponseParser, ParseContext } from '../interface';
import { BggApiError, BggParseError } from '../../errors';
import { sniffBody } from '../sniffBody';
import { decodeHtmlEntities } from '../decodeHtmlEntities';
import { CONTROL_CHARS } from '../controlChars';
import { redactSecrets } from '../../fetcher/concrete/redact';

export interface ParseOptions {
  /** Decode HTML entities, including BGG's double-encoded `&amp;#10;`. Default true. */
  decodeHtmlEntities?: boolean;
}

export type { ParseContext };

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

  /**
   * Parses a 2xx body. Every error built from the body (its preview, a BGG
   * message) has the request's credentials masked: a proxy that echoes the
   * request in a 200 reply must not leak them.
   */
  async parseResponse(body: string, context?: ParseContext): Promise<any> {
    const mask = (text: string) => redactSecrets(text, context?.secrets ?? []);
    const kind = sniffBody(body ?? '');
    if (kind === 'empty') {
      throw new BggParseError('Empty XML response', mask(body ?? ''), 'empty');
    }
    if (kind === 'html' || kind === 'text') {
      throw new BggParseError(`BGG returned ${kind} instead of XML`, mask(body), 'non-xml', kind);
    }

    let parsed: any;
    try {
      parsed = this.parser.parse(body.replace(CONTROL_CHARS, ''));
    } catch (err) {
      throw new BggParseError(
        mask(`Failed to parse XML response: ${err instanceof Error ? err.message : String(err)}`),
        mask(body),
        'malformed',
      );
    }

    if (parsed && parsed.html !== undefined) {
      throw new BggParseError('BGG returned html instead of XML', mask(body), 'non-xml', 'html');
    }

    if (parsed && parsed.errors) {
      const errors = parsed.errors.error;
      const list = Array.isArray(errors) ? errors : [errors];
      const message = list
        .map((e: any) => (e && (e?.message?.['#text'] ?? e?.message)) || 'Unknown error')
        .join('; ');
      throw new BggApiError(200, context?.url ?? '', mask(String(message)));
    }

    if (context?.root) checkRoot(parsed, body, context, mask);

    return parsed;
  }
}

/**
 * Rejects a well-formed body whose root is not the endpoint's. Without this,
 * an error page that happens to be XML parses to an empty result, which a
 * caller cannot tell from "BGG has nothing".
 *
 * - The endpoint's own root passes.
 * - A root `<error message="…"/>` is BGG's error reply: "not found" where the
 *   endpoint uses it that way (thread, guild), otherwise `bgg-error`.
 * - BGG's `<div class="messagebox error">…</div>` reply (an unknown user on
 *   plays) is `bgg-error` too.
 * - Anything else is a `malformed` parse error.
 */
function checkRoot(parsed: any, body: string, context: ParseContext, mask: (text: string) => string): void {
  const roots = Object.keys(parsed ?? {}).filter((key) => !key.startsWith('?') && key !== '#text');
  if (roots.includes(context.root!)) return;

  const url = context.url ?? '';
  if (roots.includes('error')) {
    if (context.errorRootIsNotFound) return;
    const node = Array.isArray(parsed.error) ? parsed.error[0] : parsed.error;
    throw new BggApiError(200, url, mask(elementMessage(node, '@_message') ?? 'Unknown error'));
  }
  const div = Array.isArray(parsed.div) ? parsed.div[0] : parsed.div;
  if (div !== undefined && /\berror\b/i.test(String(div?.['@_class'] ?? ''))) {
    throw new BggApiError(200, url, mask(elementMessage(div) ?? 'Unknown error'));
  }
  throw new BggParseError(
    `Unexpected root element <${roots[0] ?? ''}> in the response: expected <${context.root}>`,
    mask(body),
    'malformed',
  );
}

/** An element's message: the given attribute, else its trimmed text. */
function elementMessage(node: any, attribute?: string): string | undefined {
  const fromAttribute = attribute && node && typeof node === 'object' ? node[attribute] : undefined;
  const raw = fromAttribute ?? (typeof node === 'string' ? node : node?.['#text']);
  const message = raw === undefined ? '' : String(raw).trim();
  return message === '' ? undefined : message;
}

const ARRAY_ELEMENTS = new Set<string>([
  'item', 'name', 'link', 'poll', 'results', 'result',
  'thread', 'forum', 'article', 'play', 'player', 'buddy',
  'guild', 'comment', 'tip', 'rank',
]);
