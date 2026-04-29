"use client";

import { useEffect, useMemo, useState } from "react";
import {
  cards as allCards,
  categories,
  priorities,
  shuffle,
  filterCards,
  type Card,
} from "./lib/cards";
import {
  buildQuestion,
  reinsertMissed,
  type Mode,
  type Question,
} from "./lib/quiz-engine";
import {
  MAX_MASTERY,
  buildSmartDeck,
  categoryProgress,
  loadPersisted,
  rankByWeakness,
  recordAnswer,
  resetPersisted,
  savePersisted,
  type Persisted,
} from "./lib/stats";

type Stage = "setup" | "play" | "results";
type DeckMode = "smart" | "weak-only" | "random";

type RoundStat = {
  card: Card;
  attempts: number;
  gotRightFirstTry: boolean;
};

const DEFAULT_PRIORITIES = ["Core", "High"];

export default function QuizApp() {
  const [stage, setStage] = useState<Stage>("setup");
  const [mode, setMode] = useState<Mode>("scenario");
  const [deckMode, setDeckMode] = useState<DeckMode>("smart");
  const [selCats, setSelCats] = useState<string[]>([]);
  const [selPris, setSelPris] = useState<string[]>(DEFAULT_PRIORITIES);
  const [deckSize, setDeckSize] = useState<number>(20);

  // Persisted stats (localStorage)
  const [persisted, setPersisted] = useState<Persisted>(() => ({
    version: 1,
    cards: {},
    bestStreak: 0,
    currentStreak: 0,
    totalAnswered: 0,
  }));
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setPersisted(loadPersisted());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) savePersisted(persisted);
  }, [persisted, hydrated]);

  // Play state
  const [pool, setPool] = useState<Card[]>([]);
  const [queue, setQueue] = useState<Card[]>([]);
  const [stats, setStats] = useState<Map<number, RoundStat>>(new Map());
  const [current, setCurrent] = useState<Question | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);

  const filteredCount = useMemo(
    () => filterCards(selCats, selPris).length,
    [selCats, selPris]
  );

  function startQuiz() {
    const filtered = filterCards(selCats, selPris);
    if (filtered.length === 0) return;
    const targetSize = Math.min(deckSize, filtered.length);
    let deck: Card[];
    if (deckMode === "random") {
      deck = shuffle(filtered).slice(0, targetSize);
    } else if (deckMode === "weak-only") {
      deck = buildSmartDeck(filtered, persisted, targetSize, "weak-only");
    } else {
      deck = buildSmartDeck(filtered, persisted, targetSize, "balanced");
    }
    if (deck.length === 0) return;
    const initStats = new Map<number, RoundStat>();
    for (const c of deck) {
      initStats.set(c.id, { card: c, attempts: 0, gotRightFirstTry: true });
    }
    setPool(filtered);
    setQueue(deck);
    setStats(initStats);
    setCurrent(buildQuestion(deck[0], filtered, mode));
    setPicked(null);
    setRevealed(false);
    setStage("play");
  }

  function submit(option: string) {
    if (revealed || !current) return;
    setPicked(option);
    setRevealed(true);
    const correct = current.correctSet.has(option);
    const cardId = current.card.id;
    const prevStat = stats.get(cardId);
    const isFirstAttempt = prevStat ? prevStat.attempts === 0 : false;
    setStats((prev) => {
      const next = new Map(prev);
      const s = next.get(cardId);
      if (s) {
        const attempts = s.attempts + 1;
        next.set(cardId, {
          ...s,
          attempts,
          gotRightFirstTry: s.gotRightFirstTry && correct && attempts === 1,
        });
      }
      return next;
    });
    // Persist mastery only based on the first attempt at this card in the round.
    if (isFirstAttempt) {
      setPersisted((p) => recordAnswer(p, cardId, correct));
    }
  }

  function next() {
    if (!current) return;
    const wasCorrect = picked !== null && current.correctSet.has(picked);
    let nextQueue = queue.slice(1);
    if (!wasCorrect) {
      nextQueue = reinsertMissed(nextQueue, current.card, 3);
    }
    if (nextQueue.length === 0) {
      setQueue([]);
      setCurrent(null);
      setStage("results");
      return;
    }
    setQueue(nextQueue);
    setCurrent(buildQuestion(nextQueue[0], pool, mode));
    setPicked(null);
    setRevealed(false);
  }

  function reset() {
    setStage("setup");
    setQueue([]);
    setCurrent(null);
    setPicked(null);
    setRevealed(false);
    setStats(new Map());
  }

  function reviewMissed() {
    const missed = Array.from(stats.values())
      .filter((s) => !s.gotRightFirstTry)
      .map((s) => s.card);
    if (missed.length === 0) return;
    const initStats = new Map<number, RoundStat>();
    for (const c of missed) {
      initStats.set(c.id, { card: c, attempts: 0, gotRightFirstTry: true });
    }
    setQueue(missed);
    setStats(initStats);
    setCurrent(buildQuestion(missed[0], pool, mode));
    setPicked(null);
    setRevealed(false);
    setStage("play");
  }

  if (stage === "setup") {
    return (
      <Setup
        mode={mode}
        setMode={setMode}
        deckMode={deckMode}
        setDeckMode={setDeckMode}
        selCats={selCats}
        setSelCats={setSelCats}
        selPris={selPris}
        setSelPris={setSelPris}
        deckSize={deckSize}
        setDeckSize={setDeckSize}
        filteredCount={filteredCount}
        onStart={startQuiz}
        persisted={persisted}
        onResetStats={() => setPersisted(resetPersisted())}
      />
    );
  }

  if (stage === "play" && current) {
    const totalAsked = stats.size;
    const correctSoFar = Array.from(stats.values()).filter(
      (s) => s.attempts > 0 && s.gotRightFirstTry
    ).length;
    const remaining = queue.length;
    return (
      <Play
        mode={mode}
        question={current}
        picked={picked}
        revealed={revealed}
        onPick={submit}
        onNext={next}
        onQuit={reset}
        totalAsked={totalAsked}
        correctSoFar={correctSoFar}
        remaining={remaining}
      />
    );
  }

  return (
    <Results
      stats={Array.from(stats.values())}
      mode={mode}
      onReviewMissed={reviewMissed}
      onReset={reset}
    />
  );
}

function Setup(props: {
  mode: Mode;
  setMode: (m: Mode) => void;
  deckMode: DeckMode;
  setDeckMode: (m: DeckMode) => void;
  selCats: string[];
  setSelCats: (s: string[]) => void;
  selPris: string[];
  setSelPris: (s: string[]) => void;
  deckSize: number;
  setDeckSize: (n: number) => void;
  filteredCount: number;
  onStart: () => void;
  persisted: Persisted;
  onResetStats: () => void;
}) {
  const {
    mode,
    setMode,
    deckMode,
    setDeckMode,
    selCats,
    setSelCats,
    selPris,
    setSelPris,
    deckSize,
    setDeckSize,
    filteredCount,
    onStart,
    persisted,
    onResetStats,
  } = props;
  const [showStats, setShowStats] = useState(false);

  function toggle(list: string[], v: string, set: (n: string[]) => void) {
    set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  }

  const filteredCardsList = useMemo(
    () => filterCards(selCats, selPris),
    [selCats, selPris]
  );
  const ranked = useMemo(
    () => rankByWeakness(filteredCardsList, persisted),
    [filteredCardsList, persisted]
  );
  const weakCount = ranked.filter((r) => r.stats.asked > 0 && r.stats.mastery < MAX_MASTERY).length;
  const progress = useMemo(
    () => categoryProgress(allCards, persisted),
    [persisted]
  );
  const totalAnswered = persisted.totalAnswered;
  const bestStreak = persisted.bestStreak;
  const currentStreak = persisted.currentStreak;

  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            AP Gov Trigger Quiz
          </h1>
          <p className="mt-2 text-zinc-600 dark:text-zinc-400">
            Two levels: define the term, or pick the term that fits the
            scenario. Missed cards come back later in the round and stay on
            your weak-spots list until you nail them.
          </p>
        </div>
      </div>

      {totalAnswered > 0 ? (
        <section className="mt-6 grid grid-cols-3 gap-3 rounded-lg border border-zinc-200 bg-white p-4 text-center dark:border-zinc-800 dark:bg-zinc-900">
          <Stat label="Streak" value={currentStreak} />
          <Stat label="Best" value={bestStreak} />
          <Stat label="Answered" value={totalAnswered} />
        </section>
      ) : null}

      <section className="mt-8">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
          Mode
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <ModeCard
            active={mode === "definition"}
            onClick={() => setMode("definition")}
            title="Define the term"
            description="Shown a term like “Prior restraint” — pick the correct definition."
          />
          <ModeCard
            active={mode === "scenario"}
            onClick={() => setMode("scenario")}
            title="Trigger scenario"
            description="Shown a scenario — pick the AP Gov concept it’s testing."
          />
        </div>
      </section>

      <section className="mt-8">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
          Card selection
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <ModeCard
            active={deckMode === "smart"}
            onClick={() => setDeckMode("smart")}
            title="Smart mix"
            description="Mostly weak cards, some review. Recommended."
          />
          <ModeCard
            active={deckMode === "weak-only"}
            onClick={() => setDeckMode("weak-only")}
            title="Weak spots"
            description={
              weakCount > 0
                ? `Drill the ${weakCount} you've missed or haven't mastered.`
                : "Drills your worst-performing cards first."
            }
          />
          <ModeCard
            active={deckMode === "random"}
            onClick={() => setDeckMode("random")}
            title="Random"
            description="Pure shuffle, ignores your stats."
          />
        </div>
      </section>

      <section className="mt-8">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
          Priority
        </h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {priorities.map((p) => (
            <Chip
              key={p}
              active={selPris.includes(p)}
              onClick={() => toggle(selPris, p, setSelPris)}
            >
              {p}
            </Chip>
          ))}
          <Chip active={selPris.length === 0} onClick={() => setSelPris([])}>
            All
          </Chip>
        </div>
      </section>

      <section className="mt-8">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
          Categories
        </h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {categories.map((c) => (
            <Chip
              key={c}
              active={selCats.includes(c)}
              onClick={() => toggle(selCats, c, setSelCats)}
            >
              {c}
            </Chip>
          ))}
          <Chip active={selCats.length === 0} onClick={() => setSelCats([])}>
            All
          </Chip>
        </div>
      </section>

      <section className="mt-8">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
          Round size
        </h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {[10, 20, 30, 50, 9999].map((n) => (
            <Chip
              key={n}
              active={deckSize === n}
              onClick={() => setDeckSize(n)}
            >
              {n >= 9999 ? "All" : n}
            </Chip>
          ))}
        </div>
      </section>

      <div className="mt-10 flex items-center justify-between gap-4 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="text-sm text-zinc-600 dark:text-zinc-400">
          {filteredCount} cards match your filter.{" "}
          {deckSize < filteredCount && deckSize < 9999
            ? `You'll see ${deckSize}.`
            : `You'll see all of them.`}
        </div>
        <button
          onClick={onStart}
          disabled={filteredCount === 0}
          className="rounded-md bg-zinc-900 px-5 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-40 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-200"
        >
          Start
        </button>
      </div>

      {totalAnswered > 0 ? (
        <section className="mt-10">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
              Mastery by category
            </h2>
            <button
              onClick={() => setShowStats((v) => !v)}
              className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              {showStats ? "Hide weakest cards" : "Show weakest cards"}
            </button>
          </div>
          <div className="mt-3 space-y-2">
            {progress.map((p) => (
              <MasteryRow key={p.category} progress={p} />
            ))}
          </div>
          {showStats ? (
            <div className="mt-4 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="text-xs uppercase tracking-wide text-zinc-500">
                Weakest 10 (lowest mastery, most missed)
              </div>
              <ul className="mt-2 space-y-2">
                {ranked
                  .filter((r) => r.stats.asked > 0)
                  .slice(0, 10)
                  .map((r) => (
                    <li
                      key={r.card.id}
                      className="text-sm text-zinc-700 dark:text-zinc-300"
                    >
                      <span className="font-semibold">{r.card.answer}</span>
                      <span className="ml-2 text-zinc-500">
                        {r.stats.correct}/{r.stats.asked} · mastery {r.stats.mastery}/{MAX_MASTERY}
                      </span>
                    </li>
                  ))}
                {ranked.filter((r) => r.stats.asked > 0).length === 0 ? (
                  <li className="text-sm text-zinc-500">
                    No cards answered yet.
                  </li>
                ) : null}
              </ul>
            </div>
          ) : null}
          <div className="mt-4 text-right">
            <button
              onClick={() => {
                if (
                  typeof window !== "undefined" &&
                  window.confirm(
                    "Reset all progress and start over? This can't be undone."
                  )
                ) {
                  onResetStats();
                }
              }}
              className="text-xs text-zinc-400 hover:text-rose-500"
            >
              Reset progress
            </button>
          </div>
        </section>
      ) : null}
    </div>
  );
}

function Stat(props: { label: string; value: number }) {
  return (
    <div>
      <div className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">
        {props.value}
      </div>
      <div className="text-xs uppercase tracking-wide text-zinc-500">
        {props.label}
      </div>
    </div>
  );
}

function MasteryRow(props: {
  progress: ReturnType<typeof categoryProgress>[number];
}) {
  const { progress } = props;
  const pct =
    progress.total > 0
      ? Math.round((progress.avgMastery / MAX_MASTERY) * 100)
      : 0;
  return (
    <div>
      <div className="flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-400">
        <span>{progress.category}</span>
        <span>
          {progress.mastered}/{progress.total} mastered · {progress.seen}/
          {progress.total} seen
        </span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
        <div
          className="h-full bg-emerald-500 transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function ModeCard(props: {
  active: boolean;
  onClick: () => void;
  title: string;
  description: string;
}) {
  return (
    <button
      onClick={props.onClick}
      className={`rounded-lg border p-4 text-left transition ${
        props.active
          ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-50 dark:bg-zinc-50 dark:text-zinc-900"
          : "border-zinc-200 bg-white hover:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-600"
      }`}
    >
      <div className="text-base font-semibold">{props.title}</div>
      <div
        className={`mt-1 text-sm ${
          props.active
            ? "text-zinc-300 dark:text-zinc-700"
            : "text-zinc-600 dark:text-zinc-400"
        }`}
      >
        {props.description}
      </div>
    </button>
  );
}

function Chip(props: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={props.onClick}
      className={`rounded-full border px-3 py-1 text-sm transition ${
        props.active
          ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-50 dark:bg-zinc-50 dark:text-zinc-900"
          : "border-zinc-300 bg-white text-zinc-700 hover:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
      }`}
    >
      {props.children}
    </button>
  );
}

function Play(props: {
  mode: Mode;
  question: Question;
  picked: string | null;
  revealed: boolean;
  onPick: (opt: string) => void;
  onNext: () => void;
  onQuit: () => void;
  totalAsked: number;
  correctSoFar: number;
  remaining: number;
}) {
  const {
    mode,
    question,
    picked,
    revealed,
    onPick,
    onNext,
    onQuit,
    totalAsked,
    correctSoFar,
    remaining,
  } = props;
  const isCorrect =
    revealed && picked !== null && question.correctSet.has(picked);
  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <div className="flex items-center justify-between text-sm text-zinc-500">
        <button
          onClick={onQuit}
          className="hover:text-zinc-900 dark:hover:text-zinc-100"
        >
          ← Quit
        </button>
        <div>
          {correctSoFar} / {totalAsked} first-try · {remaining} left
        </div>
      </div>

      <div className="mt-6">
        <div className="text-xs uppercase tracking-wide text-zinc-500">
          {mode === "definition" ? "Define this term" : question.card.category}
        </div>
        <h2 className="mt-2 text-2xl font-semibold leading-snug text-zinc-900 dark:text-zinc-50">
          {mode === "definition"
            ? question.prompt
            : question.prompt}
        </h2>
        {mode === "definition" ? (
          <p className="mt-1 text-sm text-zinc-500">
            What does <span className="font-medium">{question.prompt}</span> mean?
          </p>
        ) : null}
      </div>

      <div className="mt-6 space-y-2">
        {question.options.map((opt) => {
          const isPicked = picked === opt;
          const isAnswer = question.correctSet.has(opt);
          let cls =
            "border-zinc-200 bg-white hover:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-600";
          if (revealed) {
            if (isAnswer) {
              cls =
                "border-emerald-500 bg-emerald-50 dark:border-emerald-500 dark:bg-emerald-950";
            } else if (isPicked) {
              cls =
                "border-rose-500 bg-rose-50 dark:border-rose-500 dark:bg-rose-950";
            } else {
              cls =
                "border-zinc-200 bg-white opacity-60 dark:border-zinc-800 dark:bg-zinc-900";
            }
          }
          return (
            <button
              key={opt}
              disabled={revealed}
              onClick={() => onPick(opt)}
              className={`w-full rounded-lg border px-4 py-3 text-left text-zinc-900 transition disabled:cursor-default dark:text-zinc-100 ${cls}`}
            >
              {opt}
            </button>
          );
        })}
      </div>

      {revealed ? (
        <div className="mt-6 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <div
            className={`text-sm font-semibold ${
              isCorrect
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-rose-600 dark:text-rose-400"
            }`}
          >
            {isCorrect ? "Correct" : "Not quite — you'll see this one again."}
          </div>
          <div className="mt-2 text-sm text-zinc-700 dark:text-zinc-300">
            <span className="font-semibold">{question.card.answer}:</span>{" "}
            {question.card.meaning}
          </div>
          {question.card.trap ? (
            <div className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
              <span className="font-semibold">Trap:</span> {question.card.trap}
            </div>
          ) : null}
          {question.card.related ? (
            <div className="mt-2 text-xs text-zinc-500">
              Related: {question.card.related}
            </div>
          ) : null}
          <div className="mt-4 flex justify-end">
            <button
              onClick={onNext}
              autoFocus
              className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              Next →
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Results(props: {
  stats: RoundStat[];
  mode: Mode;
  onReviewMissed: () => void;
  onReset: () => void;
}) {
  const { stats, onReviewMissed, onReset } = props;
  const total = stats.length;
  const firstTry = stats.filter((s) => s.gotRightFirstTry && s.attempts > 0)
    .length;
  const missed = stats.filter((s) => !s.gotRightFirstTry);
  const pct = total > 0 ? Math.round((firstTry / total) * 100) : 0;

  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <h1 className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
        Round complete
      </h1>
      <div className="mt-4 rounded-lg border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="text-5xl font-bold text-zinc-900 dark:text-zinc-50">
          {pct}%
        </div>
        <div className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          {firstTry} of {total} correct on the first try
        </div>
      </div>

      {missed.length > 0 ? (
        <section className="mt-8">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
            Cards to review ({missed.length})
          </h2>
          <ul className="mt-3 space-y-3">
            {missed.map((s) => (
              <li
                key={s.card.id}
                className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="text-xs uppercase tracking-wide text-zinc-500">
                  {s.card.category} · {s.attempts} tries
                </div>
                <div className="mt-1 text-sm text-zinc-700 dark:text-zinc-300">
                  {s.card.scenario}
                </div>
                <div className="mt-2 text-sm">
                  <span className="font-semibold text-zinc-900 dark:text-zinc-50">
                    {s.card.answer}:
                  </span>{" "}
                  <span className="text-zinc-700 dark:text-zinc-300">
                    {s.card.meaning}
                  </span>
                </div>
                {s.card.trap ? (
                  <div className="mt-1 text-xs text-zinc-500">
                    Trap: {s.card.trap}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <p className="mt-8 text-zinc-600 dark:text-zinc-400">
          Clean sweep — every card right on the first try.
        </p>
      )}

      <div className="mt-8 flex flex-wrap gap-3">
        {missed.length > 0 ? (
          <button
            onClick={onReviewMissed}
            className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            Drill missed cards
          </button>
        ) : null}
        <button
          onClick={onReset}
          className="rounded-md border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-900 hover:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
        >
          New round
        </button>
      </div>
    </div>
  );
}
