import cardsData from "../data/cards.json";

export type Card = {
  id: number;
  category: string;
  scenario: string;
  answer: string;
  meaning: string;
  trap: string | null;
  related: string | null;
  priority: string;
};

export const cards: Card[] = cardsData as Card[];

export const categories = Array.from(
  new Set(cards.map((c) => c.category))
).sort();

export const priorities = ["Core", "High", "Caution", "Advanced", "Low"];

export function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Some terms (e.g. "Supremacy Clause") appear on more than one card with
// different but equally-valid meanings. We treat all meanings of cards
// sharing the same answer term as correct, and exclude such cards from the
// distractor pool entirely.
export function correctMeanings(correct: Card): Set<string> {
  return new Set(
    cards.filter((c) => c.answer === correct.answer).map((c) => c.meaning)
  );
}

export function pickDistractors<T extends Card>(
  pool: T[],
  correct: T,
  field: "answer" | "meaning",
  count: number
): T[] {
  const validMeanings = correctMeanings(correct);
  const isCandidate = (c: T) => {
    if (c.id === correct.id) return false;
    if (field === "answer") {
      return c.answer !== correct.answer;
    }
    // For meaning: exclude any card sharing the same term, since its
    // meaning is also a valid answer to the same prompt.
    return c.answer !== correct.answer && !validMeanings.has(c.meaning);
  };

  const sameCat = pool.filter(
    (c) => c.category === correct.category && isCandidate(c)
  );
  const otherCat = pool.filter(
    (c) => c.category !== correct.category && isCandidate(c)
  );

  // Dedupe by field value so options are visually distinct.
  const seen = new Set<string>([correct[field]]);
  if (field === "meaning") {
    for (const m of validMeanings) seen.add(m);
  }
  const dedupe = (list: T[]) => {
    const out: T[] = [];
    for (const c of list) {
      if (!seen.has(c[field])) {
        seen.add(c[field]);
        out.push(c);
      }
    }
    return out;
  };

  const same = shuffle(dedupe(sameCat));
  const other = shuffle(dedupe(otherCat));
  const picked = same.slice(0, count);
  if (picked.length < count) {
    picked.push(...other.slice(0, count - picked.length));
  }
  return picked;
}

export function filterCards(
  selectedCategories: string[],
  selectedPriorities: string[]
): Card[] {
  return cards.filter(
    (c) =>
      (selectedCategories.length === 0 ||
        selectedCategories.includes(c.category)) &&
      (selectedPriorities.length === 0 ||
        selectedPriorities.includes(c.priority))
  );
}
