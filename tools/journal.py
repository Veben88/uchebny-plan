#!/usr/bin/env python3
"""Журнал сверки карточек с рабочими программами. Только стандартная библиотека.

Запуск из корня репозитория:  python tools/journal.py [> journal.csv]
Печатает таблицу CSV (разделитель «;»): код, предмет, статус, источник сверки, версия плана, кто сверил, дата.
Код выхода 1, если у карточки со статусом «сверено» не заполнены источник, кто сверил или дата.
"""
import csv, json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
KEYS = {"Статус": "status", "Источник сверки": "src", "Версия плана": "planver", "Сверил": "by", "Дата сверки": "on"}


def card(slug):
    d = dict.fromkeys(KEYS.values(), ""); d["status"] = "готовится"
    p = ROOT / "content" / f"{slug}.md"
    if p.exists():
        for line in p.read_text(encoding="utf-8").splitlines():
            if ":" in line:
                k, v = line.split(":", 1)
                if k.strip() in KEYS: d[KEYS[k.strip()]] = v.strip()
    if d["status"] == "проверено": d["status"] = "сверено"
    return d


def main():
    plan = json.loads((ROOT / "data" / "plan.json").read_text(encoding="utf-8"))["disciplines"]
    w = csv.writer(sys.stdout, delimiter=";", lineterminator="\n")
    w.writerow(["код", "предмет", "статус", "источник сверки", "версия плана", "сверил", "дата сверки"])
    bad = 0
    for it in plan:
        c = card(it["slug"])
        w.writerow([it["slug"], it["name"], c["status"], c["src"], c["planver"], c["by"], c["on"]])
        if c["status"] == "сверено" and not (c["src"] and c["by"] and c["on"]):
            print(f"ошибка: {it['slug']}: статус «сверено», но нет источника, имени или даты сверки", file=sys.stderr); bad += 1
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
