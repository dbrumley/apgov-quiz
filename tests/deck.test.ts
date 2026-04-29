import { describe, it, expect } from "vitest";
import {
  cards,
  categories,
  correctMeanings,
  filterCards,
  pickDistractors,
  shuffle,
} from "../app/lib/cards";
import { buildQuestion } from "../app/lib/quiz-engine";

describe("deck integrity", () => {
  it("loads 174 cards", () => {
    expect(cards).toHaveLength(174);
  });

  it("every card has required fields", () => {
    for (const c of cards) {
      expect(typeof c.id).toBe("number");
      expect(c.category).toBeTruthy();
      expect(c.scenario).toBeTruthy();
      expect(c.answer).toBeTruthy();
      expect(c.meaning).toBeTruthy();
      expect(c.priority).toBeTruthy();
    }
  });

  it("ids are dense and sequential from 0", () => {
    const ids = cards.map((c) => c.id);
    for (let i = 0; i < ids.length; i++) {
      expect(ids[i]).toBe(i);
    }
  });

  it("scenarios are unique", () => {
    const set = new Set(cards.map((c) => c.scenario));
    expect(set.size).toBe(cards.length);
  });

  it("meanings are unique", () => {
    const set = new Set(cards.map((c) => c.meaning));
    expect(set.size).toBe(cards.length);
  });

  it("only the expected categories exist", () => {
    const expected = [
      "Civil Liberties & Civil Rights",
      "Congress, Presidency, Courts & Bureaucracy",
      "Elections, Parties, Media & Interest Groups",
      "Federalism",
      "Foundational Documents & Amendments",
      "Public Opinion & Polling",
      "Required Supreme Court Cases",
    ];
    expect(categories).toEqual(expected);
  });

  it("only the expected priorities exist", () => {
    const found = new Set(cards.map((c) => c.priority));
    for (const p of found) {
      expect(["Core", "High", "Caution", "Advanced", "Low"]).toContain(p);
    }
  });
});

describe("audit invariants", () => {
  it("Roe v. Wade is NOT categorized as a Required Supreme Court Case", () => {
    // Roe is not on the AP CED required-cases list. Audit moved it out.
    const required = cards.filter(
      (c) => c.category === "Required Supreme Court Cases"
    );
    for (const c of required) {
      expect(c.related ?? "").not.toMatch(/Roe v\. Wade/i);
      expect(c.answer).not.toMatch(/Roe/i);
    }
    expect(required).toHaveLength(24);
  });

  it("card 127 is labeled cooperative federalism, not preemption", () => {
    const c127 = cards[127];
    expect(c127.answer.toLowerCase()).toContain("cooperative federalism");
    expect(c127.answer.toLowerCase()).not.toContain("preemption");
  });

  it("cards 18 and 19 use clean answer format", () => {
    expect(cards[18].answer).toBe("Free exercise clause");
    expect(cards[19].answer).toBe("Establishment clause");
  });
});

describe("correctMeanings", () => {
  it("returns exactly the meanings of all cards sharing the answer term", () => {
    // Supremacy Clause appears 3 times in the deck.
    const supremacy = cards.filter((c) => c.answer === "Supremacy Clause");
    expect(supremacy.length).toBeGreaterThan(1);
    const meanings = correctMeanings(supremacy[0]);
    for (const c of supremacy) {
      expect(meanings.has(c.meaning)).toBe(true);
    }
    expect(meanings.size).toBe(supremacy.length);
  });

  it("returns just one meaning for unique terms", () => {
    const priorRestraint = cards.find((c) => c.answer === "Prior restraint")!;
    const meanings = correctMeanings(priorRestraint);
    expect(meanings.size).toBe(1);
    expect(meanings.has(priorRestraint.meaning)).toBe(true);
  });
});

describe("pickDistractors", () => {
  it("never returns the correct card", () => {
    const card = cards[0];
    const out = pickDistractors(cards, card, "answer", 3);
    for (const d of out) expect(d.id).not.toBe(card.id);
  });

  it("never returns same-meaning cards in definition mode", () => {
    // Pick a card whose answer term has duplicates.
    const supremacy = cards.find((c) => c.answer === "Supremacy Clause")!;
    const validMeanings = correctMeanings(supremacy);
    const distractors = pickDistractors(cards, supremacy, "meaning", 3);
    for (const d of distractors) {
      expect(validMeanings.has(d.meaning)).toBe(false);
    }
  });

  it("never returns same-answer cards in scenario mode", () => {
    const supremacy = cards.find((c) => c.answer === "Supremacy Clause")!;
    const distractors = pickDistractors(cards, supremacy, "answer", 3);
    for (const d of distractors) expect(d.answer).not.toBe(supremacy.answer);
  });
});

describe("buildQuestion", () => {
  it("produces a valid question for every card in scenario mode", () => {
    for (const card of cards) {
      const q = buildQuestion(card, cards, "scenario");
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options).size).toBe(4);
      expect(q.options).toContain(card.answer);
      expect(q.correctSet.has(card.answer)).toBe(true);
      // No distractor should be the same string as correct
      for (const opt of q.options) {
        if (opt !== card.answer) {
          expect(q.correctSet.has(opt)).toBe(false);
        }
      }
    }
  });

  it("produces a valid question for every card in definition mode", () => {
    for (const card of cards) {
      const q = buildQuestion(card, cards, "definition");
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options).size).toBe(4);
      expect(q.options).toContain(card.meaning);
      expect(q.correctSet.has(card.meaning)).toBe(true);
      // For duplicate-term cards, correctSet may have multiple values.
      // No option that's NOT in correctSet should be a meaning that
      // belongs to a same-term card.
      const validMeanings = correctMeanings(card);
      for (const opt of q.options) {
        if (!q.correctSet.has(opt)) {
          expect(validMeanings.has(opt)).toBe(false);
        }
      }
    }
  });
});

describe("filterCards", () => {
  it("empty filters returns all cards", () => {
    expect(filterCards([], [])).toHaveLength(cards.length);
  });

  it("filters by single category", () => {
    const out = filterCards(["Federalism"], []);
    expect(out.length).toBeGreaterThan(0);
    for (const c of out) expect(c.category).toBe("Federalism");
  });

  it("filters by priority", () => {
    const out = filterCards([], ["Core"]);
    expect(out.length).toBeGreaterThan(0);
    for (const c of out) expect(c.priority).toBe("Core");
  });
});

describe("shuffle", () => {
  it("preserves all elements", () => {
    const input = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const out = shuffle(input);
    expect(out.sort()).toEqual(input.slice().sort());
  });

  it("does not mutate the input", () => {
    const input = [1, 2, 3];
    const before = input.slice();
    shuffle(input);
    expect(input).toEqual(before);
  });
});
