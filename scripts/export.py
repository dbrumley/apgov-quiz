#!/usr/bin/env python3
"""Re-export app/data/cards.json from the canonical xlsx."""
import json
import openpyxl

XLSX = "data/source/ap_gov_trigger_flashcards.xlsx"
JSON_OUT = "app/data/cards.json"

wb = openpyxl.load_workbook(XLSX, data_only=True)
ws = wb["Trigger Cards"]

cards = []
for i, r in enumerate(list(ws.iter_rows(values_only=True))[1:]):
    if not r[1] or not r[2]:
        continue
    cards.append({
        "id": i,
        "category": r[0],
        "scenario": r[1],
        "answer": r[2],
        "meaning": r[3],
        "trap": r[4],
        "related": r[5],
        "priority": r[6],
    })

with open(JSON_OUT, "w") as f:
    json.dump(cards, f, indent=2, ensure_ascii=False)
print(f"wrote {len(cards)} cards to {JSON_OUT}")
