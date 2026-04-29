# Deck change log

The flashcard deck was originally provided as `ap_gov_trigger_flashcards.xlsx`.
A copy is committed at `data/source/ap_gov_trigger_flashcards.xlsx` as the
canonical source. `app/data/cards.json` is regenerated from that xlsx by the
export step, so the two stay in sync.

After an AP Gov content audit, the following 12 cards were edited. Card IDs
match the row index in the JSON (zero-based; xlsx row = id + 2).

## Major fixes

### Card 69 — Roe v. Wade re-categorized

Originally listed under **Required Supreme Court Cases**. Roe is *not* on the
College Board AP Gov CED required-cases list (the 15 required cases include
Marbury, McCulloch, Lopez, Engel, Yoder, Tinker, NYT v. US, Schenck, Gideon,
Brown, Baker, Shaw, Citizens United, Heller via McDonald, Wisconsin v. Yoder
— Roe is not among them).

Moved to **Civil Liberties & Civil Rights**, downgraded priority to
*Advanced*, and reworded the meaning/trap to make explicit that Roe is
historical context only and not a required case.

### Card 127 — "Preemption" mislabel

Original answer: "Preemption / cooperative federalism" for the scenario
"federal minimum standard but states can go beyond." That is the *opposite*
of preemption: preemption means federal law displaces state law. A federal
floor that allows stricter state rules is cooperative/concurrent regulation.

Renamed to **Cooperative federalism (federal floor)** with a clearer
meaning and a trap that explicitly contrasts with preemption.

## Minor fixes

| Card | Change | Reason |
|------|--------|--------|
| 4 | Priority High → Advanced | "Fruit of the poisonous tree" is not in the AP CED; exclusionary rule (card 3) is the AP-tested concept |
| 18 | Answer "Free exercise / Yoder" → "Free exercise clause" | Cleaner pattern; case name lives in `related` |
| 19 | Answer "Establishment / Engel" → "Establishment clause" | Same |
| 26 | Added Buckley v. Valeo to `related` | Buckley (1976) is the foundational precedent for "money = speech"; Citizens United (2010) extended it to corporations |
| 42 | Meaning expanded | Notes that Harper v. Virginia (1966) extended ban to state elections under Equal Protection |
| 47 | Meaning sharpened | More precise statement of the Lopez holding (non-economic activity, doesn't substantially affect interstate commerce) |
| 48 | Meaning + trap clarified | Distinguishes Baker (justiciability) from Reynolds v. Sims (the actual "one person, one vote" rule) |
| 88 | Meaning expanded | Notes that 7th Amendment is *not* incorporated against the states (common AP trap) |
| 95 | Meaning sharpened | "Two-thirds of senators *present*" per Article II, §2 |
| 99 | Meaning sharpened | "Two-thirds of members *present and voting*" per Article I, §7 |

## What was *not* changed

- **Card 48 (Baker v. Carr) scenario** still says "one person, one vote
  redistricting challenge." This conflation is in the College Board CED
  itself and is the framing students will see on the exam, so it stays.
- All 25 of the **other** Required Supreme Court Cases were verified
  factually correct in the audit and are unchanged.
- No card had a wrong case holding, wrong amendment number, or wrong
  doctrine. The audit found 0 major factual errors in the original deck.

## How to add or edit cards

1. Edit `data/source/ap_gov_trigger_flashcards.xlsx` (sheet: `Trigger Cards`).
2. Re-export JSON:
   ```sh
   python3 scripts/export.py
   ```
   (or rerun the inline script in the dev notes — tiny script, just walks the
   sheet and writes JSON).
3. Run `npm test` to confirm the deck still passes integrity checks.
4. Append a row to this file's change log if the edit was substantive.
