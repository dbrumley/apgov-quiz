import type { Card } from "./cards";
import { correctMeanings, pickDistractors, shuffle } from "./cards";

export type Mode = "scenario" | "definition";

export type Question = {
  card: Card;
  prompt: string;
  options: string[];
  correct: string; // canonical correct value for this card
  correctSet: Set<string>; // any of these is acceptable
  field: "answer" | "meaning";
};

export type AttemptRecord = {
  cardId: number;
  attempts: number;
  gotRightFirstTry: boolean;
};

export function buildQuestion(card: Card, pool: Card[], mode: Mode): Question {
  if (mode === "scenario") {
    const distractors = pickDistractors(pool, card, "answer", 3);
    const options = shuffle([
      card.answer,
      ...distractors.map((d) => d.answer),
    ]);
    return {
      card,
      prompt: card.scenario,
      options,
      correct: card.answer,
      correctSet: new Set([card.answer]),
      field: "answer",
    };
  } else {
    const distractors = pickDistractors(pool, card, "meaning", 3);
    const options = shuffle([
      card.meaning,
      ...distractors.map((d) => d.meaning),
    ]);
    return {
      card,
      prompt: card.answer,
      options,
      correct: card.meaning,
      correctSet: correctMeanings(card),
      field: "meaning",
    };
  }
}

// Re-insert a missed card a few positions ahead so it gets re-asked.
// Returns a new queue with the missed card spliced in.
export function reinsertMissed(
  queue: Card[],
  missed: Card,
  gap = 3
): Card[] {
  const insertAt = Math.min(queue.length, gap);
  const next = queue.slice();
  next.splice(insertAt, 0, missed);
  return next;
}
