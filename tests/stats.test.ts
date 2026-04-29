import { describe, it, expect, beforeEach } from "vitest";
import {
  MAX_MASTERY,
  buildSmartDeck,
  categoryProgress,
  rankByWeakness,
  recordAnswer,
  weaknessScore,
  type Persisted,
} from "../app/lib/stats";
import { cards } from "../app/lib/cards";

function emptyPersisted(): Persisted {
  return {
    version: 1,
    cards: {},
    bestStreak: 0,
    currentStreak: 0,
    totalAnswered: 0,
  };
}

describe("recordAnswer", () => {
  let p: Persisted;
  beforeEach(() => {
    p = emptyPersisted();
  });

  it("increments mastery on correct answer", () => {
    p = recordAnswer(p, 0, true);
    expect(p.cards[0].mastery).toBe(1);
    expect(p.cards[0].correct).toBe(1);
    expect(p.cards[0].asked).toBe(1);
    expect(p.cards[0].wrong).toBe(0);
  });

  it("decrements mastery by 2 on wrong, never below 0", () => {
    p = recordAnswer(p, 0, true);
    p = recordAnswer(p, 0, true);
    p = recordAnswer(p, 0, true);
    expect(p.cards[0].mastery).toBe(3);
    p = recordAnswer(p, 0, false);
    expect(p.cards[0].mastery).toBe(1);
    p = recordAnswer(p, 0, false);
    expect(p.cards[0].mastery).toBe(0);
    p = recordAnswer(p, 0, false);
    expect(p.cards[0].mastery).toBe(0);
  });

  it("caps mastery at MAX_MASTERY", () => {
    for (let i = 0; i < MAX_MASTERY + 5; i++) {
      p = recordAnswer(p, 0, true);
    }
    expect(p.cards[0].mastery).toBe(MAX_MASTERY);
  });

  it("tracks current streak and best streak", () => {
    p = recordAnswer(p, 0, true);
    p = recordAnswer(p, 1, true);
    p = recordAnswer(p, 2, true);
    expect(p.currentStreak).toBe(3);
    expect(p.bestStreak).toBe(3);

    p = recordAnswer(p, 3, false);
    expect(p.currentStreak).toBe(0);
    expect(p.bestStreak).toBe(3);

    p = recordAnswer(p, 4, true);
    p = recordAnswer(p, 5, true);
    expect(p.currentStreak).toBe(2);
    expect(p.bestStreak).toBe(3);
  });

  it("counts every answer in totalAnswered", () => {
    p = recordAnswer(p, 0, true);
    p = recordAnswer(p, 0, false);
    p = recordAnswer(p, 1, true);
    expect(p.totalAnswered).toBe(3);
  });
});

describe("weaknessScore", () => {
  it("higher for cards with low mastery and high error rate", () => {
    const weak = { asked: 4, correct: 1, wrong: 3, lastSeenAt: 0, mastery: 0 };
    const strong = { asked: 4, correct: 4, wrong: 0, lastSeenAt: 0, mastery: 5 };
    expect(weaknessScore(weak)).toBeGreaterThan(weaknessScore(strong));
  });
});

describe("rankByWeakness", () => {
  it("sorts weak cards before strong ones", () => {
    let p = emptyPersisted();
    // Card 0: 5x correct
    for (let i = 0; i < 5; i++) p = recordAnswer(p, 0, true);
    // Card 1: 5x wrong
    for (let i = 0; i < 5; i++) p = recordAnswer(p, 1, false);
    const ranked = rankByWeakness(cards.slice(0, 5), p);
    const ids = ranked.map((r) => r.card.id);
    expect(ids.indexOf(1)).toBeLessThan(ids.indexOf(0));
  });
});

describe("buildSmartDeck", () => {
  it("returns the requested deck size when pool is large enough", () => {
    const p = emptyPersisted();
    const deck = buildSmartDeck(cards, p, 20);
    expect(deck).toHaveLength(20);
  });

  it("clamps to pool size when pool is small", () => {
    const p = emptyPersisted();
    const small = cards.slice(0, 5);
    const deck = buildSmartDeck(small, p, 20);
    expect(deck).toHaveLength(5);
  });

  it("weak-only mode returns the worst-ranked cards", () => {
    let p = emptyPersisted();
    // Make card 1 the worst
    for (let i = 0; i < 5; i++) p = recordAnswer(p, 1, false);
    const deck = buildSmartDeck(cards.slice(0, 10), p, 3, "weak-only");
    expect(deck.map((c) => c.id)).toContain(1);
  });

  it("returns no duplicate cards", () => {
    const p = emptyPersisted();
    const deck = buildSmartDeck(cards, p, 50);
    expect(new Set(deck.map((c) => c.id)).size).toBe(deck.length);
  });
});

describe("categoryProgress", () => {
  it("totals match deck composition", () => {
    const p = emptyPersisted();
    const progress = categoryProgress(cards, p);
    const sum = progress.reduce((acc, x) => acc + x.total, 0);
    expect(sum).toBe(cards.length);
  });

  it("seen count tracks asked > 0", () => {
    let p = emptyPersisted();
    p = recordAnswer(p, 0, true);
    const progress = categoryProgress(cards, p);
    const cat0 = cards[0].category;
    const row = progress.find((r) => r.category === cat0)!;
    expect(row.seen).toBe(1);
  });
});
