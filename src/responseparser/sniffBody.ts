export type BodyKind = 'xml' | 'html' | 'text' | 'empty';

/** Classifies a response body by its first characters, after the BOM and whitespace. */
export function sniffBody(body: string): BodyKind {
  const head = body.replace(/^﻿/, '').trimStart();
  if (head === '') return 'empty';
  const start = head.substring(0, 15).toLowerCase();
  if (start.startsWith('<!doctype html') || start.startsWith('<html')) return 'html';
  return head.startsWith('<') ? 'xml' : 'text';
}
