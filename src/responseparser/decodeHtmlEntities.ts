const CONTROL_CHARS = /[\x00-\x08\x0B\x0C\x0E-\x1F]/g;

const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  ndash: '–', mdash: '—', hellip: '…',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”',
  laquo: '«', raquo: '»', bull: '•', middot: '·',
  copy: '©', reg: '®', trade: '™', deg: '°',
  times: '×', divide: '÷',
};

// Latin-1 letters in code point order from U+00C0 to U+00FF; '-' marks the two operators.
const LATIN1 =
  'Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ' +
  'ETH Ntilde Ograve Oacute Ocirc Otilde Ouml - Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig ' +
  'agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml ' +
  'eth ntilde ograve oacute ocirc otilde ouml - oslash ugrave uacute ucirc uuml yacute thorn yuml';
LATIN1.split(' ').forEach((name, i) => {
  if (name !== '-') NAMED[name] = String.fromCharCode(0xc0 + i);
});

/**
 * Decodes numeric and the supported named HTML entity references, once.
 * Unknown names and malformed references stay as they are. Control characters
 * a reference would produce are dropped.
 */
export function decodeHtmlEntities(s: string): string {
  if (s.indexOf('&') === -1) return s;
  return s
    .replace(/&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([A-Za-z][A-Za-z0-9]*));/g, (match, dec, hex, name) => {
      if (name !== undefined) return Object.prototype.hasOwnProperty.call(NAMED, name) ? NAMED[name] : match;
      const code = dec !== undefined ? parseInt(dec, 10) : parseInt(hex, 16);
      if (code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return match;
      return String.fromCodePoint(code);
    })
    .replace(CONTROL_CHARS, '');
}
