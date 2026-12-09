#!/usr/bin/env python3
"""Проверка данных связей перед сборкой. Только стандартная библиотека.

Запуск из корня репозитория:  python tools/check_data.py
Ошибки (код выхода 1):
  * связь или профессия ссылается на предмет, которого нет в data/plan.json;
  * у профессии (data/jobs.json) нет обязательного поля, id повторяется или записан не латиницей, нет иконки;
  * связь предмета с самим собой, повтор одной и той же пары, неизвестный тип, пустое пояснение why;
  * цикл в связях «нужен»: A нужен для B, B — для A (прямо или через цепочку). Для «нужен» цикл бессмыслен:
    нельзя начинать каждый из двух предметов только после другого.
Предупреждения (не мешают сборке):
  * «нужен» ведёт к предмету, который начинается раньше или в том же семестре: стоит перепроверить;
  * пара предметов связана в обе стороны связями разного типа.
Циклы в связях «помогает» допустимы: два предмета могут помогать друг другу.

Данные пути школьника (data/ege_subjects.json, directions.json, thresholds.json, colleges.json) — check_admission():
  * обязательные поля, известные коды предметов ЕГЭ и направлений, год, числа порогов, status official | demo;
  * у записей official обязательна ссылка source_url на официальный источник;
  * записи demo перечисляются: сборка для публикации (GitHub Actions) с ними не проходит (build.py).
Карточки: статус только «готовится», «черновик» или «сверено» (старое «проверено» не допускается).
"""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TYPES = {"need", "helps"}
ACYCLIC = {"need"}


def start_sem(s):
    m = re.search(r"\d", str(s)); return int(m.group()) if m else 0


def cycles(edges):
    g = {}
    for a, b in edges: g.setdefault(a, []).append(b)
    found, state = [], {}
    def dfs(v, path):
        state[v] = 1; path.append(v)
        for w in g.get(v, []):
            if state.get(w) == 1: found.append(path[path.index(w):] + [w])
            elif not state.get(w): dfs(w, path)
        path.pop(); state[v] = 2
    for v in list(g):
        if not state.get(v): dfs(v, [])
    return found


STATUSES = {"official", "demo"}


def jl(name):
    p = ROOT / "data" / name
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else None


def check_admission():
    """Проверка данных пути школьника. Возвращает (ошибки, предупреждения, список записей demo)."""
    errs, warns, demo = [], [], []
    subj = jl("ege_subjects.json"); dirs = jl("directions.json"); thr = jl("thresholds.json"); col = jl("colleges.json")
    for n, d in (("ege_subjects.json", subj), ("directions.json", dirs), ("thresholds.json", thr), ("colleges.json", col)):
        if d is None: errs.append(f"нет файла data/{n}")
    if errs: return errs, warns, demo
    ids = set()
    for s in subj.get("subjects", []):
        if not re.fullmatch(r"[a-z]{2,8}", s.get("id") or "") or not s.get("name"): errs.append(f"предмет ЕГЭ {s}: нужны id (латиница) и name")
        if s.get("id") in ids: errs.append(f"предмет ЕГЭ: повтор id {s.get('id')}")
        ids.add(s.get("id"))
    codes = set()
    for d in dirs.get("directions", []):
        c = d.get("code") or "?"; where = f"направление {c}"
        if not re.fullmatch(r"\d\d\.\d\d\.\d\d", c): errs.append(f"{where}: код вида 00.00.00")
        if c in codes: errs.append(f"{where}: повтор кода")
        codes.add(c)
        for f in ("name", "short", "institute"):
            if not d.get(f): errs.append(f"{where}: нет поля {f}")
        if not isinstance(d.get("has_cards"), bool): errs.append(f"{where}: has_cards — true или false")
        sets = d.get("ege_required")
        if not sets: errs.append(f"{where}: нет наборов ЕГЭ ege_required")
        for k, st in enumerate(sets or []):
            for x in (st.get("required") or []) + (st.get("choice") or []):
                if x not in ids: errs.append(f"{where}, набор {k + 1}: неизвестный предмет ЕГЭ «{x}»")
            if st.get("choice") and not (isinstance(st.get("choose"), int) and 1 <= st["choose"] <= len(st["choice"])): errs.append(f"{where}, набор {k + 1}: choose — сколько предметов по выбору")
        if d.get("status") not in STATUSES: errs.append(f"{where}: status official или demo")
        if d.get("status") == "official" and not str(d.get("source_url") or "").startswith("https://"): errs.append(f"{where}: у official нужна ссылка source_url")
        if d.get("status") == "demo": demo.append(f"data/directions.json: {c}")
    for t in thr.get("thresholds", []):
        where = f"пороги {t.get('code')} {t.get('year')}"
        if t.get("code") not in codes: errs.append(f"{where}: нет такого направления в directions.json")
        if not (isinstance(t.get("year"), int) and 2020 <= t["year"] <= 2100): errs.append(f"{where}: год year")
        for f in ("budget", "target", "paid"):
            v = t.get(f)
            if v is not None and not (isinstance(v, int) and 0 < v <= 500): errs.append(f"{where}: {f} — сумма баллов от 1 до 500 или null")
        for x, v in (t.get("min_scores") or {}).items():
            if x not in ids or not (isinstance(v, int) and 0 < v <= 100): errs.append(f"{where}: min_scores {x}={v}")
        if t.get("status") not in STATUSES: errs.append(f"{where}: status official или demo")
        if t.get("status") == "official" and not str(t.get("source_url") or "").startswith("https://"): errs.append(f"{where}: у official нужна ссылка source_url")
        if t.get("status") == "demo": demo.append(f"data/thresholds.json: {t.get('code')} {t.get('year')}")
    for c in codes:
        if not any(t.get("code") == c for t in thr.get("thresholds", [])): warns.append(f"у направления {c} нет порогов в thresholds.json")
    if col.get("status") not in STATUSES: errs.append("colleges.json: status official или demo")
    if not col.get("text"): errs.append("colleges.json: нет текста совета")
    for l in col.get("links") or []:
        if not (l.get("title") and str(l.get("url") or "").startswith("https://")): errs.append(f"colleges.json: ссылка {l} — нужны title и https-адрес")
    if col.get("status") == "demo": demo.append("data/colleges.json")
    cfg = jl("config.json") or {}
    for f in ("university", "institute", "direction"):
        if not cfg.get(f): errs.append(f"config.json: нет поля {f}")
    if cfg.get("direction") and cfg["direction"] not in codes: errs.append(f"config.json: direction {cfg['direction']} нет в directions.json")
    return errs, warns, demo


def check_cards(plan):
    errs = []
    for slug in plan:
        p = ROOT / "content" / f"{slug}.md"
        if not p.exists(): continue
        for line in p.read_text(encoding="utf-8").splitlines():
            if line.startswith("Статус:"):
                v = line.split(":", 1)[1].strip()
                if v not in ("готовится", "черновик", "сверено"): errs.append(f"карточка {slug}: статус «{v}» — допустимы «готовится», «черновик», «сверено»")
    return errs


def main():
    plan = {i["slug"]: i for i in json.loads((ROOT / "data/plan.json").read_text(encoding="utf-8"))["disciplines"]}
    links = json.loads((ROOT / "data/links.json").read_text(encoding="utf-8"))["links"]
    errs, warns, seen = [], [], {}
    for k, l in enumerate(links):
        a, b, t = l.get("from"), l.get("to"), l.get("type")
        where = f"связь №{k + 1} ({a} → {b})"
        for s in (a, b):
            if s not in plan: errs.append(f"{where}: нет предмета {s} в plan.json")
        if t not in TYPES: errs.append(f"{where}: неизвестный тип «{t}»")
        if a == b: errs.append(f"{where}: связь предмета с самим собой")
        if not (l.get("why") or "").strip(): errs.append(f"{where}: пустое пояснение why")
        if (a, b) in seen: errs.append(f"{where}: повтор связи №{seen[(a, b)] + 1}")
        seen.setdefault((a, b), k)
        if t == "need" and a in plan and b in plan and start_sem(plan[a]["sem"]) >= start_sem(plan[b]["sem"]):
            warns.append(f"{where}: «нужен», но {plan[b]['name']} начинается не позже ({plan[a]['sem']} → {plan[b]['sem']} сем.)")
    for (a, b), k in seen.items():
        if (b, a) in seen and a < b and links[k]["type"] != links[seen[(b, a)]]["type"]:
            warns.append(f"{a} и {b} связаны в обе стороны разными типами")
    for t in ACYCLIC:
        for c in cycles([(l["from"], l["to"]) for l in links if l.get("type") == t]):
            errs.append(f"цикл в связях «{t}»: " + " → ".join(c))
    jobs = json.loads((ROOT / "data/jobs.json").read_text(encoding="utf-8"))["jobs"]
    ip = ROOT / "assets/icons.json"; icons = json.loads(ip.read_text(encoding="utf-8")) if ip.exists() else {}
    ids = set()
    for k, j in enumerate(jobs):
        name = j.get("title") or f"№{k + 1}"
        for f in ("id", "title", "desc", "key", "basis"):
            if not j.get(f): errs.append(f"профессия «{name}»: нет поля {f}")
        if not re.fullmatch(r"[a-z][a-z0-9-]{1,30}", j.get("id") or ""): errs.append(f"профессия «{name}»: id «{j.get('id')}» — только латиница, цифры и дефис")
        if j.get("id") in ids: errs.append(f"профессия «{name}»: повтор id «{j['id']}»")
        ids.add(j.get("id"))
        if j.get("icon") and icons and j["icon"] not in icons: errs.append(f"профессия «{name}»: нет иконки {j['icon']} в assets/icons.json")
        for s in j.get("key") or []:
            if s not in plan: errs.append(f"профессия «{name}»: нет предмета {s} в plan.json")
        if len(set(j.get("key") or [])) != len(j.get("key") or []): errs.append(f"профессия «{name}»: предмет указан дважды")
    errs += check_cards(plan)
    ae, aw, demo = check_admission(); errs += ae; warns += aw
    print(f"Связей: {len(links)}, профессий: {len(jobs)}, ошибок: {len(errs)}, предупреждений: {len(warns)}, записей demo: {len(demo)}")
    for d in demo: print("  demo (не для публикации): " + d)
    for e in errs: print("  ОШИБКА " + e)
    for w in warns: print("  внимание: " + w)
    return 1 if errs else 0


if __name__ == "__main__":
    sys.exit(main())
