import type { Card } from "./cards";

export type CardStats = {
  asked: number;
  correct: number;
  wrong: number;
  lastSeenAt: number;
  mastery: number; // 0..MAX_MASTERY (Leitner-style)
};

export type Persisted = {
  version: number;
  cards: Record<number, CardStats>;
  bestStreak: number;
  currentStreak: number;
  totalAnswered: number;
};

export const MAX_MASTERY = 5;
const STORAGE_KEY = "apgov-quiz:v1";

export function emptyStats(): CardStats {
  return {
    asked: 0,
    correct: 0,
    wrong: 0,
    lastSeenAt: 0,
    mastery: 0,
  };
}

function emptyPersisted(): Persisted {
  return {
    version: 1,
    cards: {},
    bestStreak: 0,
    currentStreak: 0,
    totalAnswered: 0,
  };
}

export function loadPersisted(): Persisted {
  if (typeof window === "undefined") return emptyPersisted();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyPersisted();
    const parsed = JSON.parse(raw) as Persisted;
    if (parsed.version !== 1) return emptyPersisted();
    return parsed;
  } catch {
    return emptyPersisted();
  }
}

export function savePersisted(p: Persisted): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    // ignore quota errors
  }
}

export function getCardStats(p: Persisted, cardId: number): CardStats {
  return p.cards[cardId] ?? emptyStats();
}

export function recordAnswer(
  p: Persisted,
  cardId: number,
  correctFirstTry: boolean
): Persisted {
  const prev = p.cards[cardId] ?? emptyStats();
  const next: CardStats = {
    asked: prev.asked + 1,
    correct: prev.correct + (correctFirstTry ? 1 : 0),
    wrong: prev.wrong + (correctFirstTry ? 0 : 1),
    lastSeenAt: Date.now(),
    mastery: correctFirstTry
      ? Math.min(MAX_MASTERY, prev.mastery + 1)
      : Math.max(0, prev.mastery - 2),
  };
  const currentStreak = correctFirstTry ? p.currentStreak + 1 : 0;
  const bestStreak = Math.max(p.bestStreak, currentStreak);
  return {
    ...p,
    cards: { ...p.cards, [cardId]: next },
    currentStreak,
    bestStreak,
    totalAnswered: p.totalAnswered + 1,
  };
}

export function resetPersisted(): Persisted {
  const p = emptyPersisted();
  savePersisted(p);
  return p;
}

// "Weakness score" — higher means the card needs more work.
// Combines low mastery, high error rate, and recency-of-miss.
export function weaknessScore(s: CardStats): number {
  if (s.asked === 0) return 0.5; // neutral default for unseen
  const errorRate = s.wrong / s.asked;
  const masteryGap = (MAX_MASTERY - s.mastery) / MAX_MASTERY;
  return 0.6 * masteryGap + 0.4 * errorRate;
}

export function rankByWeakness(
  cards: Card[],
  p: Persisted
): { card: Card; stats: CardStats; score: number }[] {
  return cards
    .map((c) => {
      const stats = getCardStats(p, c.id);
      return { card: c, stats, score: weaknessScore(stats) };
    })
    .sort((a, b) => b.score - a.score);
}

// Build a deck biased toward weak cards but not exclusively — students
// still benefit from re-seeing things they (think they) know.
export function buildSmartDeck(
  cards: Card[],
  p: Persisted,
  size: number,
  bias: "balanced" | "weak-only" = "balanced"
): Card[] {
  if (cards.length === 0) return [];
  const ranked = rankByWeakness(cards, p);
  if (bias === "weak-only") {
    return ranked.slice(0, size).map((r) => r.card);
  }
  // 70% weakest, 30% random from the rest, then shuffle.
  const weakSlice = Math.min(ranked.length, Math.ceil(size * 0.7));
  const weak = ranked.slice(0, weakSlice).map((r) => r.card);
  const restPool = ranked.slice(weakSlice).map((r) => r.card);
  const remaining = size - weak.length;
  const restPicked: Card[] = [];
  const pool = restPool.slice();
  for (let i = 0; i < remaining && pool.length > 0; i++) {
    const j = Math.floor(Math.random() * pool.length);
    restPicked.push(pool.splice(j, 1)[0]);
  }
  const deck = [...weak, ...restPicked];
  // Shuffle the final deck so order isn't predictable.
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export type CategoryProgress = {
  category: string;
  total: number;
  mastered: number; // mastery >= MAX_MASTERY
  seen: number; // asked > 0
  avgMastery: number;
};

export function categoryProgress(
  cards: Card[],
  p: Persisted
): CategoryProgress[] {
  const map = new Map<string, Card[]>();
  for (const c of cards) {
    if (!map.has(c.category)) map.set(c.category, []);
    map.get(c.category)!.push(c);
  }
  const out: CategoryProgress[] = [];
  for (const [category, list] of map) {
    let mastered = 0;
    let seen = 0;
    let masterySum = 0;
    for (const c of list) {
      const s = getCardStats(p, c.id);
      if (s.mastery >= MAX_MASTERY) mastered++;
      if (s.asked > 0) seen++;
      masterySum += s.mastery;
    }
    out.push({
      category,
      total: list.length,
      mastered,
      seen,
      avgMastery: list.length > 0 ? masterySum / list.length : 0,
    });
  }
  return out.sort((a, b) => a.category.localeCompare(b.category));
}
