const UNICODE_FRACTIONS: Record<string, string> = {
  '½': ' 1/2 ',
  '⅓': ' 1/3 ',
  '⅔': ' 2/3 ',
  '¼': ' 1/4 ',
  '¾': ' 3/4 ',
  '⅕': ' 1/5 ',
  '⅖': ' 2/5 ',
  '⅗': ' 3/5 ',
  '⅘': ' 4/5 ',
  '⅙': ' 1/6 ',
  '⅚': ' 5/6 ',
  '⅛': ' 1/8 ',
  '⅜': ' 3/8 ',
  '⅝': ' 5/8 ',
  '⅞': ' 7/8 ',
};

const PROTECTED_AND_PHRASES: [RegExp, string][] = [
  [/\bmac\s*(?:&|and)\s*cheese\b/gi, 'mac__and__cheese'],
  [/\bfish\s*(?:&|and)\s*chips\b/gi, 'fish__and__chips'],
  [/\bpeanut\s+butter\s*(?:&|and)\s*jelly\b/gi, 'peanut butter__and__jelly'],
  [/\bpb\s*(?:&|and)\s*j\b/gi, 'pb__and__j'],
  [/\bsweet\s*(?:&|and)\s*sour\b/gi, 'sweet__and__sour'],
  [/\bhot\s*(?:&|and)\s*sour\b/gi, 'hot__and__sour'],
  [/\bsalt\s*(?:&|and)\s*pepper\b/gi, 'salt__and__pepper'],
  [/\brice\s*(?:&|and)\s*beans\b/gi, 'rice__and__beans'],
  [/\bcurd\s*(?:&|and)\s*rice\b/gi, 'curd__and__rice'],
  [/\btoast\s*(?:&|and)\s*butter\b/gi, 'toast__and__butter'],
];

/**
 * Normalizes free-form food text: unaccents, lowercases, expands unicode fractions,
 * and collapses extra whitespace.
 */
export function normalizeText(input: string): string {
  let out = input.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  for (const [symbol, replacement] of Object.entries(UNICODE_FRACTIONS)) {
    if (out.includes(symbol)) {
      out = out.split(symbol).join(replacement);
    }
  }

  return out.toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Splits a multi-item meal description into raw segments on commas, semicolons,
 * newlines, `+`, `&`, and `" and "` while preserving common compound dish names.
 */
export function splitMealInput(input: string): string[] {
  let working = input.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  for (const [symbol, replacement] of Object.entries(UNICODE_FRACTIONS)) {
    if (working.includes(symbol)) {
      working = working.split(symbol).join(replacement);
    }
  }

  for (const [pattern, token] of PROTECTED_AND_PHRASES) {
    working = working.replace(pattern, token);
  }

  const rawParts = working
    .replace(/\r?\n/g, ',')
    .replace(/[;+]/g, ',')
    .replace(/\s*&\s*/g, ',')
    .replace(/\s+\band\b\s+/gi, ',')
    .split(',');

  const segments: string[] = [];
  for (const part of rawParts) {
    const restored = part
      .replace(/__and__/g, ' and ')
      .replace(/\s+/g, ' ')
      .trim();
    if (restored.length > 0) {
      segments.push(restored);
    }
  }
  return segments;
}
