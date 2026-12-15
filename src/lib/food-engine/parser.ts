import { normalizeText } from './normalize';
import type { ParsedFoodSegment } from './types';

const NUMBER_WORDS: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  half: 0.5,
  quarter: 0.25,
  couple: 2,
  dozen: 12,
};

const UNIT_ALIASES: Record<string, string> = {
  g: 'g',
  gm: 'g',
  gms: 'g',
  gram: 'g',
  grams: 'g',
  kg: 'kg',
  kgs: 'kg',
  kilogram: 'kg',
  kilograms: 'kg',
  ml: 'ml',
  mls: 'ml',
  milliliter: 'ml',
  milliliters: 'ml',
  millilitre: 'ml',
  millilitres: 'ml',
  l: 'l',
  lt: 'l',
  ltr: 'l',
  liter: 'l',
  liters: 'l',
  litre: 'l',
  litres: 'l',
  piece: 'piece',
  pieces: 'piece',
  pc: 'piece',
  pcs: 'piece',
  no: 'piece',
  nos: 'piece',
  slice: 'slice',
  slices: 'slice',
  bowl: 'bowl',
  bowls: 'bowl',
  katori: 'bowl',
  katoris: 'bowl',
  cup: 'cup',
  cups: 'cup',
  plate: 'plate',
  plates: 'plate',
  glass: 'glass',
  glasses: 'glass',
  tbsp: 'tbsp',
  tbs: 'tbsp',
  tablespoon: 'tbsp',
  tablespoons: 'tbsp',
  tsp: 'tsp',
  teaspoon: 'tsp',
  teaspoons: 'tsp',
  serving: 'serving',
  servings: 'serving',
  serve: 'serving',
  serves: 'serving',
  portion: 'serving',
  portions: 'serving',
  scoop: 'serving',
  scoops: 'serving',
  packet: 'serving',
  packets: 'serving',
  pack: 'serving',
  packs: 'serving',
};

const FILLER_PREFIXES = /^(?:about|approx|approximately|around|roughly|some|just)\s+/i;

const MESSY_CONVERSATIONAL_PATTERN =
  /\b(?:i had|i ate|had|ate|for breakfast|for lunch|for dinner|for snack|something like|maybe)\b/i;

function computeUnstructuredParseConfidence(phrase: string): number {
  if (phrase.length < 2) return 0.4;
  const wordCount = phrase.split(/\s+/).filter(Boolean).length;
  if (MESSY_CONVERSATIONAL_PATTERN.test(phrase) || wordCount > 5 || /\d/.test(phrase)) {
    return 0.45;
  }
  return 0.85;
}

const ATTACHED_UNIT_PATTERN = new RegExp(
  `^(\\d+(?:\\.\\d+)?)\\s*(${Object.keys(UNIT_ALIASES)
    .sort((a, b) => b.length - a.length)
    .join('|')})\\b`,
  'i',
);

const TRAILING_QTY_UNIT_PATTERN = new RegExp(
  `\\s+(\\d+(?:\\.\\d+)?(?:\\s*/\\s*\\d+)?)\\s*(${Object.keys(UNIT_ALIASES)
    .sort((a, b) => b.length - a.length)
    .join('|')})\\.?$`,
  'i',
);

const IRREGULAR_SINGULARS: Record<string, string> = {
  berries: 'berry',
  strawberries: 'strawberry',
  blueberries: 'blueberry',
  raspberries: 'raspberry',
  blackberries: 'blackberry',
  cherries: 'cherry',
  tomatoes: 'tomato',
  potatoes: 'potato',
  mangoes: 'mango',
  chapattis: 'chapatti',
  chapatis: 'chapati',
  rotis: 'roti',
  phulkas: 'phulka',
  idlis: 'idli',
  dosas: 'dosa',
  parathas: 'paratha',
  paranthas: 'parantha',
  eggs: 'egg',
  bananas: 'banana',
  apples: 'apple',
  oranges: 'orange',
  almonds: 'almond',
  walnuts: 'walnut',
  cashews: 'cashew',
  dates: 'date',
  olives: 'olive',
  pancakes: 'pancake',
  waffles: 'waffle',
  biscuits: 'biscuit',
  cookies: 'cookie',
  crackers: 'cracker',
  tortillas: 'tortilla',
  slices: 'slice',
  noodles: 'noodles',
  oats: 'oats',
  lentils: 'lentils',
  chickpeas: 'chickpeas',
  beans: 'beans',
  peas: 'peas',
  greens: 'greens',
  sprouts: 'sprouts',
  fries: 'fries',
  chips: 'chips',
  cornflakes: 'cornflakes',
};

function parseLeadingNumber(text: string): { value: number; rest: string } | null {
  // 1. Mixed fraction: "1 1/2" or "2 3/4"
  const mixedMatch = text.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)\b(.*)$/);
  if (mixedMatch) {
    const whole = Number(mixedMatch[1]);
    const num = Number(mixedMatch[2]);
    const den = Number(mixedMatch[3]);
    const tail = mixedMatch[4] ?? '';
    if (den > 0) {
      return {
        value: Math.round((whole + num / den) * 100) / 100,
        rest: tail.trim(),
      };
    }
  }

  // 2. Simple fraction: "1/2" or "3 / 4"
  const fracMatch = text.match(/^(\d+)\s*\/\s*(\d+)\b(.*)$/);
  if (fracMatch) {
    const num = Number(fracMatch[1]);
    const den = Number(fracMatch[2]);
    const tail = fracMatch[3] ?? '';
    if (den > 0) {
      return {
        value: Math.round((num / den) * 100) / 100,
        rest: tail.trim(),
      };
    }
  }

  // 3. Attached quantity+unit: "100g rice", "250ml milk"
  const attachedMatch = text.match(ATTACHED_UNIT_PATTERN);
  if (attachedMatch && attachedMatch[1]) {
    const val = Number(attachedMatch[1]);
    if (Number.isFinite(val) && val > 0) {
      return {
        value: val,
        rest: text.slice(attachedMatch[1].length).trim(),
      };
    }
  }

  // 4. Decimal or integer: "2 rotis", "1.5 cups", "2x idli"
  const numMatch = text.match(/^(\d+(?:\.\d+)?)\s*(?:x\b\s*)?(.*)$/i);
  if (numMatch && numMatch[1]) {
    const val = Number(numMatch[1]);
    const tail = numMatch[2] ?? '';
    if (Number.isFinite(val) && val > 0) {
      return {
        value: val,
        rest: tail.trim(),
      };
    }
  }

  // 5. Number word: "two eggs", "half bowl dal", "a glass of milk", "couple of rotis"
  const wordMatch = text.match(/^([a-z]+)\b(.*)$/);
  if (wordMatch && wordMatch[1]) {
    const word = wordMatch[1];
    const wordVal = NUMBER_WORDS[word];
    if (wordVal !== undefined) {
      let rest = (wordMatch[2] ?? '').trim();
      if (word === 'couple' && /^of\b/i.test(rest)) {
        rest = rest.replace(/^of\b\s*/i, '').trim();
      }
      return {
        value: wordVal,
        rest,
      };
    }
  }

  return null;
}

function parseLeadingUnit(text: string): { unit: string; rest: string } | null {
  const match = text.match(/^([a-z]+)\.?\b(.*)$/i);
  if (!match || !match[1]) return null;
  const candidate = match[1].toLowerCase();
  const canonical = UNIT_ALIASES[candidate];
  if (!canonical) return null;

  let rest = (match[2] ?? '').trim();
  if (/^of\b/i.test(rest)) {
    rest = rest.replace(/^of\b\s*/i, '').trim();
  }
  return { unit: canonical, rest };
}

export function singularizeFoodPhrase(phrase: string): string {
  const words = phrase.trim().split(/\s+/).filter(Boolean);
  const last = words[words.length - 1];
  if (!last) return '';

  const irregular = IRREGULAR_SINGULARS[last];
  if (irregular !== undefined) {
    words[words.length - 1] = irregular;
    return words.join(' ');
  }

  if (last.length > 4 && last.endsWith('ies')) {
    words[words.length - 1] = `${last.slice(0, -3)}y`;
    return words.join(' ');
  }

  if (
    last.length > 3 &&
    last.endsWith('s') &&
    !last.endsWith('ss') &&
    !last.endsWith('us') &&
    !last.endsWith('is')
  ) {
    words[words.length - 1] = last.slice(0, -1);
    return words.join(' ');
  }

  return words.join(' ');
}

function parseTrailingQuantityAndUnit(text: string): {
  quantity: number;
  unit: string;
  phrase: string;
} | null {
  const match = text.match(TRAILING_QTY_UNIT_PATTERN);
  if (!match || !match[1] || !match[2]) return null;

  const rawQty = match[1];
  let quantity = 0;
  if (rawQty.includes('/')) {
    const splitParts = rawQty.split('/').map((s) => Number(s.trim()));
    const n = splitParts[0] ?? 0;
    const d = splitParts[1] ?? 0;
    if (d > 0) quantity = Math.round((n / d) * 100) / 100;
  } else {
    quantity = Number(rawQty);
  }

  const unit = UNIT_ALIASES[match[2].toLowerCase()];
  if (!unit || !Number.isFinite(quantity) || quantity <= 0) return null;

  const phrase = text.slice(0, text.length - match[0].length).trim();
  if (!phrase) return null;

  return { quantity, unit, phrase };
}

/**
 * Deterministically parses a single normalized or raw food segment into
 * { quantity, unit, phrase }.
 */
export function parseFoodSegment(rawSegment: string): ParsedFoodSegment {
  const normalized = normalizeText(rawSegment).replace(FILLER_PREFIXES, '').trim();

  if (!normalized) {
    return {
      raw: rawSegment,
      quantity: 1,
      unit: 'serving',
      phrase: '',
      explicitUnit: false,
      explicitQuantity: false,
      parseConfidence: 0,
    };
  }

  const leadingQty = parseLeadingNumber(normalized);

  if (leadingQty) {
    const leadingUnit = parseLeadingUnit(leadingQty.rest);
    if (leadingUnit && leadingUnit.rest.length > 0) {
      const cleanedPhrase = singularizeFoodPhrase(leadingUnit.rest);
      return {
        raw: rawSegment,
        quantity: leadingQty.value,
        unit: leadingUnit.unit,
        phrase: cleanedPhrase,
        explicitUnit: true,
        explicitQuantity: true,
        parseConfidence: cleanedPhrase.length >= 2 ? 0.95 : 0.6,
      };
    }

    // Quantity without explicit unit: e.g. "2 rotis", "3 boiled eggs", "1 banana"
    const phraseRaw = leadingQty.rest.replace(/^of\b\s*/i, '').trim();
    if (phraseRaw.length > 0) {
      const cleanedPhrase = singularizeFoodPhrase(phraseRaw);
      return {
        raw: rawSegment,
        quantity: leadingQty.value,
        unit: 'piece',
        phrase: cleanedPhrase,
        explicitUnit: false,
        explicitQuantity: true,
        parseConfidence: cleanedPhrase.length >= 2 ? 0.9 : 0.55,
      };
    }
  }

  // Check trailing qty+unit: e.g. "rolled oats 60g", "milk 250 ml"
  const trailing = parseTrailingQuantityAndUnit(normalized);
  if (trailing) {
    const cleanedPhrase = singularizeFoodPhrase(trailing.phrase);
    return {
      raw: rawSegment,
      quantity: trailing.quantity,
      unit: trailing.unit,
      phrase: cleanedPhrase,
      explicitUnit: true,
      explicitQuantity: true,
      parseConfidence: 0.92,
    };
  }

  // No explicit quantity/unit: e.g. "paneer bhurji", "toast with butter"
  const cleanedPhrase = singularizeFoodPhrase(normalized);
  return {
    raw: rawSegment,
    quantity: 1,
    unit: 'serving',
    phrase: cleanedPhrase,
    explicitUnit: false,
    explicitQuantity: false,
    parseConfidence: computeUnstructuredParseConfidence(cleanedPhrase),
  };
}
