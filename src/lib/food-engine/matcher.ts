import { normalizeText } from './normalize';
import { singularizeFoodPhrase } from './parser';
import type { FoodCandidate } from './types';

export const MATCH_CONFIDENT_THRESHOLD = 0.55;
export const MATCH_MAYBE_THRESHOLD = 0.35;

function tokenize(norm: string): string[] {
  return norm
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 0);
}

function getTrigrams(text: string): Set<string> {
  const padded = `  ${text} `;
  const grams = new Set<string>();
  for (let i = 0; i <= padded.length - 3; i++) {
    grams.add(padded.slice(i, i + 3));
  }
  return grams;
}

export function trigramSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const gA = getTrigrams(a);
  const gB = getTrigrams(b);
  let intersection = 0;
  for (const g of gA) {
    if (gB.has(g)) intersection++;
  }
  const union = gA.size + gB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function scoreSingleText(
  queryNorm: string,
  querySing: string,
  targetRaw: string,
): number {
  const targetNorm = normalizeText(targetRaw);
  const targetSing = singularizeFoodPhrase(targetNorm);
  if (!targetNorm) return 0;

  if (targetNorm === queryNorm || targetSing === querySing) {
    return 1.0;
  }

  // Strip parenthetical / comma qualifiers for primary name comparison: e.g. "Moong dal, cooked" -> "moong dal"
  const primaryPart = targetNorm.split(',')[0] ?? targetNorm;
  const primarySegment = primaryPart.replace(/\([^)]*\)/g, '').trim();
  if (
    primarySegment === queryNorm ||
    singularizeFoodPhrase(primarySegment) === querySing
  ) {
    return 0.96;
  }

  if (targetNorm.startsWith(queryNorm) || primarySegment.startsWith(queryNorm)) {
    return 0.88;
  }

  const queryTokens = tokenize(querySing);
  const targetTokens = tokenize(targetNorm);

  if (queryTokens.length > 0 && targetTokens.length > 0) {
    const targetTokenSet = new Set(targetTokens);
    const targetSingSet = new Set(targetTokens.map((t) => singularizeFoodPhrase(t)));
    let matchedTokens = 0;
    for (const qt of queryTokens) {
      if (targetTokenSet.has(qt) || targetSingSet.has(qt)) {
        matchedTokens++;
      } else if (
        qt.length >= 3 &&
        targetTokens.some((tt) => tt.startsWith(qt) || qt.startsWith(tt))
      ) {
        matchedTokens += 0.75;
      } else if (
        qt.length >= 4 &&
        targetTokens.some((tt) => tt.length >= 4 && trigramSimilarity(qt, tt) >= 0.45)
      ) {
        matchedTokens += 0.7;
      }
    }

    const recall = matchedTokens / queryTokens.length;
    const precision = matchedTokens / targetTokens.length;

    if (recall >= 0.99) {
      // All query tokens appear in target, e.g. "boiled egg" -> "Egg, whole, boiled"
      return Math.min(0.92, 0.72 + 0.2 * precision);
    }

    const tokenScore =
      recall < 0.6 ? 0.4 * recall + 0.08 * precision : 0.65 * recall + 0.2 * precision;
    const trgm = Math.max(
      trigramSimilarity(queryNorm, targetNorm),
      trigramSimilarity(queryNorm, primarySegment),
    );
    // Avoid letting a partial-word trigram hit on a multi-word query (e.g. "sattu paratha" vs "plain wheat paratha")
    // masquerade as a match when a key modifier token is missing.
    const gatedTrgm = queryTokens.length >= 2 && recall < 0.6 ? trgm * 0.6 : trgm;
    return Math.max(tokenScore, gatedTrgm);
  }

  return trigramSimilarity(queryNorm, targetNorm);
}

export function scoreCandidate(phrase: string, candidate: FoodCandidate): number {
  const queryNorm = normalizeText(phrase);
  if (!queryNorm) return 0;
  const querySing = singularizeFoodPhrase(queryNorm);

  let best = scoreSingleText(queryNorm, querySing, candidate.name);

  if (candidate.aliases && candidate.aliases.length > 0) {
    for (const alias of candidate.aliases) {
      const aliasScore = scoreSingleText(queryNorm, querySing, alias);
      if (aliasScore > best) best = aliasScore;
    }
  }

  if (typeof candidate.score === 'number' && Number.isFinite(candidate.score)) {
    // Combine DB search_foods rank with local token/alias precision so exact DB alias hits stay >= 0.95
    // while bogus substring noise doesn't outrank true matches.
    const dbScore = Math.max(0, Math.min(1, candidate.score));
    const queryTokens = tokenize(querySing);
    const targetTokens = tokenize(normalizeText(candidate.name));
    const hasModifierGap =
      queryTokens.length >= 2 &&
      best < 0.35 &&
      queryTokens.some(
        (qt) => !targetTokens.some((tt) => tt === qt || singularizeFoodPhrase(tt) === qt),
      ) &&
      (!candidate.aliases || candidate.aliases.length === 0 || best < 0.35);
    const scaledDbScore = hasModifierGap ? dbScore * 0.55 : dbScore * 0.92;
    best = Math.max(best, scaledDbScore);
  }

  return Math.round(Math.min(1, Math.max(0, best)) * 100) / 100;
}

export interface RankedMatch {
  candidate: FoodCandidate;
  score: number;
}

export function rankCandidates(
  phrase: string,
  candidates: FoodCandidate[],
  limit = 5,
): RankedMatch[] {
  const scored: RankedMatch[] = [];
  const seenIds = new Set<string>();

  for (const candidate of candidates) {
    if (seenIds.has(candidate.id)) continue;
    seenIds.add(candidate.id);
    const score = scoreCandidate(phrase, candidate);
    if (score >= MATCH_MAYBE_THRESHOLD) {
      scored.push({ candidate, score });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.candidate.verified !== b.candidate.verified) {
      return a.candidate.verified ? -1 : 1;
    }
    return a.candidate.name.length - b.candidate.name.length;
  });

  return scored.slice(0, limit);
}
