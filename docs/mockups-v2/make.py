"""Макеты TeachMap × P5 2.0 (этап 2) на реальных данных: python docs/mockups-v2/make.py
Берёт данные и шаблоны из build.py; пишет index.html, mission-2.html, mission-3.html, network.html, dossier.html рядом с собой.
Раскладка карты связей (net_layout) — прототип будущей функции build.py."""
import sys, re
from pathlib import Path
HERE = Path(__file__).resolve().parent; ROOT = HERE.parents[1]
sys.path.insert(0, str(ROOT)); sys.argv = sys.argv[:1]
import build as B  # noqa: E402

E = B.E
HEAD = '<link rel="stylesheet" href="v2.css"><meta name="robots" content="noindex">'

def kt(text, cls=""):
    """Kinetic Typography: каждое слово — отдельный span с номером для задержки."""
    out = []
    for k, w in enumerate(text.split()):
        c = "w" + (" " + cls if cls and w.startswith("*") else "")
        out.append(f'<span class="{c}" style="--i:{k}">{E(w.lstrip("*"))}</span>')
    return " ".join(out)

def pg(name, title, body, active="", css=()):
    html = B.page(f"Макет 2.0 · {title}", "Макет этапа 2", body, depth=2, active=active, css=css, extra_head=HEAD)
    (HERE / name).write_text(html, encoding="utf-8")

# ---------------- главная ----------------
def home():
    value = (("01", "Предметы → направления", "Отмечаешь ЕГЭ — видишь, куда этот набор подходит в Политехническом институте."),
             ("02", "Пороги без догадок", "Бюджет, целевое, платное — с годом и источником. Нет данных — так и пишем."),
             ("03", f"Что изучают: {len(B.ITEMS)} дисциплин", "Простым языком, с нагрузкой и картой связей между предметами."))
    stages = (("Предметы ЕГЭ", "Отметь, что сдаёшь"), ("Направления", "Куда подходит набор"), ("Баллы", "Бюджет · целевое · платное"), ("Дисциплины", "Чему там учат"))
    body = (f'<div class="wrap"><section class="hero2"><div><p class="kicker">TeachMap · <b>The Admission Project</b><i> · {E(B.INST)} {E(B.UNI)}</i></p>'
            f'<h1 class="t2 kt">{kt("Куда")} <span class="hl w" style="--i:1">поступить?</span></h1>'
            '<p class="lead">Твой маршрут к будущей профессии начинается здесь: четыре этапа — и понятно, куда идти и чему там учат.</p>'
            '<p class="cta2"><a class="btn" href="#"><span>Начать миссию ▶</span></a><a class="link" href="#how">Как это работает</a></p></div>'
            '<div class="art2"><img src="art-v2.svg" alt="" width="600" height="600"></div></section>'
            '<ul class="value">' + "".join(f'<li><b>{a}</b><strong>{E(t)}</strong>{E(d)}</li>' for a, t, d in value) + '</ul>'
            '<section class="route2" id="how"><h2>Маршрут <em>миссии</em></h2><ol>'
            + "".join(f'<li><span class="dm">{k}</span><strong>{E(t)}</strong><span>{E(d)}</span></li>' for k, (t, d) in enumerate(stages, 1))
            + '</ol></section></div>')
    pg("index.html", "Главная", body, css=("path.css",))

# ---------------- миссия ----------------
def track(now):
    li = []
    for k, t in enumerate(B.STEP_NAMES, 1):
        cls = "done" if k < now else ("now" if k == now else "")
        li.append(f'<li class="{cls}">' + ('<span class="ln"></span>' if k > 1 else "") + f'<span class="d">{k}</span></li>')
    return (f'<div class="mhead"><span class="tag red">Миссия: поступление</span><ol class="track" aria-hidden="true">{"".join(li)}</ol>'
            f'<p class="stage2">Этап <b>0{now}</b> / 04 · {B.STEP_NAMES[now - 1]}</p></div>')
BAR = lambda back, nxt, cnt="": (f'<div class="bar-bottom"><div class="wrap"><button type="button" class="back">◀ {back}</button>{cnt}'
                                 f'<button type="button" class="btn"><span>{nxt} ▶</span></button></div></div>')
EGE = ["rus", "math", "phys"]; SC = {"rus": 62, "math": 60, "phys": 48}
SNAME = {s["id"]: s["name"] for s in B.SUBJECTS["subjects"]}
TH = {t["code"]: t for t in B.THRESHOLDS}

def req_list(d):
    out = []
    for g in d["ege_required"]:
        for s in g["required"]:
            ok = s in EGE; out.append(f'<li class="{"y" if ok else "n"}"><i>{"✓" if ok else "–"}</i>{E(SNAME[s])}<small>обязательно</small></li>')
        ch = [s for s in g["choice"]]; got = [s for s in ch if s in EGE]
        names = " / ".join(SNAME[s] for s in ch)
        out.append(f'<li class="{"y" if got else "n"}"><i>{"✓" if got else "–"}</i>{E(names)}<small>один на выбор{": у тебя " + E(SNAME[got[0]]) if got else ""}</small></li>')
    return "".join(out)

def mission2():
    d = B.DIR; t = TH[d["code"]]; other = next(x for x in B.DIRECTIONS if x["code"] != d["code"])
    demo = '<p><span class="demo">ДЕМО: не настоящие данные</span></p>'
    body = (f'<div class="wrap">{track(2)}<h2 class="scene-h kt">{kt("Куда можно")} <em>{kt("поступить")}</em></h2>'
            f'<p class="hint">Твой набор: {", ".join(SNAME[s] for s in EGE)}. Сравниваем с требованиями правил приёма.</p>'
            f'<article class="tdos open"><div class="id"><span class="code2">{E(d["code"])}</span><h3>{E(d["name"])}</h3><p class="short">{E(d["short"])}</p>'
            f'<ul class="req">{req_list(d)}</ul><span class="stamp">Набор ЕГЭ подходит</span></div>'
            f'<div class="adm"><h4>Приём {t["year"]} · сумма трёх ЕГЭ</h4><dl><div><dt>Бюджет</dt><dd class="b">{t["budget"]}</dd></div><div><dt>Целевое</dt><dd>{t["target"]}</dd></div>'
            f'<div><dt>Платное</dt><dd>{t["paid"]}</dd></div></dl><p class="src">Источник: официальный ещё не получен.</p>{demo}'
            '<a class="btn" href="#"><span>Анализ баллов ▶</span></a></div></article>'
            f'<article class="tdos min"><div class="id"><span class="code2">{E(other["code"])}</span><h3>{E(other["name"])}</h3><span class="demo">ДЕМО</span></div>'
            '<a class="back more" href="#">Досье ▼</a></article></div>' + BAR("Предметы", "Анализ баллов"))
    pg("mission-2.html", "Миссия · направления", body, active="start", css=("path.css",))

def mission3():
    d = B.DIR; t = TH[d["code"]]; S = sum(SC.values()); top = 300
    pct = lambda v: f"{v / top * 100:.1f}%"
    ticks = "".join(f'<span class="tk" style="left:{pct(v)}"><span><b>{v}</b>{n}</span></span>' for v, n in ((t["paid"], "платное"), (t["target"], "целевое"), (t["budget"], "бюджет")))
    modes = []; first_ok = next((k for k in ("budget", "target", "paid") if S >= t[k]), None)
    for k, n, ex in (("budget", "Бюджет", "Бесплатно, места за счёт государства."), ("target", "Целевое", "Бесплатно по договору с предприятием, потом работа там."), ("paid", "Платное", "По договору об оплате.")):
        v = t[k]; ok = S >= v
        vd = f"Выше порога на {S - v}" if ok else f"Не хватает {v - S}"
        modes.append(f'<li class="mode {"ok" if ok else "no"}{" hi" if ok and k == first_ok else ""}"><span class="nm">{n}</span><span class="th">{v}<small>баллов</small></span><span class="vd">{vd}</span><p class="ex">{ex}</p></li>')
    ins = "".join(f'<label>{E(SNAME[s])}<input value="{SC[s]}" inputmode="numeric" aria-label="{E(SNAME[s])}"></label>' for s in EGE)
    body = (f'<div class="wrap">{track(3)}<h2 class="scene-h kt">{kt("Анализ")} <em>{kt("баллов")}</em></h2>'
            f'<p class="hint">{E(d["code"])} «{E(d["name"])}» · приём {t["year"]}</p>'
            f'<div class="ana"><section class="yours"><h3>Твои баллы ЕГЭ</h3><div class="ins">{ins}</div><div class="sum2"><b>{S}</b><span>сумма<br>из {top}</span></div></section>'
            f'<section class="cmp"><h3>Сравнение с порогами</h3><div class="scale2" role="img" aria-label="Шкала от 0 до {top}: платное {t["paid"]}, целевое {t["target"]}, бюджет {t["budget"]}, ты {S}">'
            f'<span class="fill" style="width:{pct(S)}"></span>{ticks}<span class="me" style="left:{pct(S)}">ТЫ</span></div>'
            f'<ul class="modes">{"".join(modes)}</ul>'
            '<p class="facts2"><span>Год набора: 2026</span><span>Источник: официальный ещё не получен</span><span class="demo">ДЕМО: не настоящие данные</span></p>'
            '<p class="note">Ориентир. Официальные значения определяет приёмная комиссия.</p></section></div></div>'
            + BAR("Направления", "Чему там учат"))
    pg("mission-3.html", "Миссия · баллы", body, active="start", css=("path.css",))

# ---------------- карта связей ----------------
W, H, COLW, ROWH, X0, Y0 = 196, 44, 236, 56, 24, 74
def label(t, n=25):
    words, lines, cur = t.split(), [], ""
    for w in words:
        if len(cur) + len(w) + 1 > n and cur: lines.append(cur); cur = w
        else: cur = (cur + " " + w).strip()
    lines.append(cur)
    if len(lines) > 2: lines = [lines[0], (lines[1][: n - 1] + "…") if len(lines[1]) >= n - 1 else lines[1] + "…"]
    return lines

def net_layout():
    linked = {l["from"] for l in B.LINKS} | {l["to"] for l in B.LINKS}
    pos, cols = {}, {}
    for it in B.ORDER: cols.setdefault(B.start_sem(it["sem"]), []).append(it)
    for c in sorted(cols):
        def key(it):
            pr = [pos[l["from"]][1] for l in B.LINKS if l["to"] == it["slug"] and l["from"] in pos]
            return (it["slug"] not in linked, sum(pr) / len(pr) if pr else 1e6, B.ORDER.index(it))
        for r, it in enumerate(sorted(cols[c], key=key)): pos[it["slug"]] = (X0 + (c - 1) * COLW, Y0 + r * ROWH)
    return pos, cols, linked

def net_svg(sel):
    pos, cols, linked = net_layout()
    nb = {l["to"] for l in B.LINKS if l["from"] == sel} | {l["from"] for l in B.LINKS if l["to"] == sel}
    wmax = X0 + len(cols) * COLW; hmax = Y0 + max(len(v) for v in cols.values()) * ROWH
    out = [f'<svg class="focus" viewBox="0 0 {wmax} {hmax}" width="{wmax}" height="{hmax}" role="group" aria-label="Карта связей дисциплин">']
    for c in sorted(cols):
        x = X0 + (c - 1) * COLW
        out.append(f'<text class="sh" x="{x}" y="34">{c:02d} семестр</text>')
        if c > 1: out.append(f'<line class="sl" x1="{x - 20}" y1="16" x2="{x - 20}" y2="{hmax}"/>')
    for l in B.LINKS:
        (xa, ya), (xb, yb) = pos[l["from"]], pos[l["to"]]
        x1, y1, x2, y2 = xa + W, ya + H / 2, xb, yb + H / 2
        if xa == xb: d = f"M{x1} {y1}C{x1 + 46} {y1} {x1 + 46} {yb + H / 2} {x1} {yb + H / 2}"
        else: dx = (x2 - x1) / 2; d = f"M{x1} {y1}C{x1 + dx} {y1} {x2 - dx} {y2} {x2} {y2}"
        hl = sel in (l["from"], l["to"])
        out.append(f'<path class="e {l["type"]}{" hl pulse" if hl else ""}" d="{d}"><title>{E(B.title_of(B.BY[l["from"]]))} → {E(B.title_of(B.BY[l["to"]]))}: {B.LT[l["type"]]}</title></path>')
    for s, (x, y) in pos.items():
        it = B.BY[s]; cls = "n" + (" sel" if s == sel else " nb" if s in nb else "") + ("" if s in linked else " iso")
        tl = label(B.title_of(it)); ty = y + (H / 2 + 4 if len(tl) == 1 else 18)
        txt = "".join(f'<tspan x="{x + 14}" y="{ty + k * 14}">{E(t)}</tspan>' for k, t in enumerate(tl))
        out.append(f'<a class="{cls}" href="../../d/{s}.html" data-s="{s}"><title>{E(B.title_of(it))}</title>'
                   f'<polygon points="{x + 8},{y} {x + W},{y} {x + W - 8},{y + H} {x},{y + H}"/><text>{txt}</text></a>')
    out.append("</svg>")
    return "".join(out), len(B.LINKS), len(linked)

def network():
    sel = "b1-o-19-01-04"
    svg, nl, nn = net_svg(sel)
    it = B.BY[sel]; up, dn = B.links_of(sel)
    li = lambda lst: "".join(f'<li class="{"h" if t == "helps" else ""}"><b>{E(B.title_of(B.BY[s]))}</b><small>{B.LT[t]} · {E(w)}</small></li>' for s, t, w in lst)
    side = (f'<aside class="ndos" aria-label="Досье дисциплины"><button class="close" type="button" aria-label="Закрыть">✕</button><span class="tag red">{E(it["idx"])}</span>'
            f'<h3>{E(B.title_of(it))}</h3><p class="m">{B.sem_words(it["sem"])} · {B.hours_words(it)} · {E(it["type"])}</p>'
            + (f'<h4>Опирается на</h4><ul>{li(up)}</ul>' if up else "") + (f'<h4>Пригодится для</h4><ul>{li(dn)}</ul>' if dn else "")
            + '<a class="btn" href="#"><span>Открыть досье ▶</span></a></aside>')
    meta = B.jload(ROOT / "data/links.json")["meta"]
    body = (f'<div class="wrap"><p class="kicker" style="margin-top:28px">Учебный план · {E(B.INST)} {E(B.UNI)}</p>'
            f'<h1 class="scene-h kt" style="margin-top:0">{kt("Дисциплины")} <em>{E(B.DIR["code"])}</em></h1>'
            '<nav class="views" aria-label="Вид каталога"><a href="#"><span>Список</span></a><a href="#" aria-current="page"><span>Карта связей</span></a></nav>'
            f'<div class="netwrap"><div class="canvas"><div class="ctl"><button type="button" aria-label="Приблизить">+</button><button type="button" aria-label="Отдалить">−</button>'
            '<button type="button" aria-label="Показать всю карту">⟲</button></div>'
            f'<div style="transform:translate(-14px,-8px) scale(.86);transform-origin:0 0;position:absolute;inset:0">{svg}</div>'
            '<p class="legend"><span><i></i>нужен</span><span class="h"><i></i>помогает</span><span>пунктир рамки — связей нет</span><span class="tip">тяни — перемещение · колесо или два пальца — масштаб</span></p></div>'
            f'{side}</div><p class="netnote">{nl} связей между {nn} из {len(B.ITEMS)} дисциплин. {E(meta["types"]["need"]).capitalize()} — «нужен»; '
            f'{E(meta["types"]["helps"])} — «помогает». Это логические связи, предложенные командой по содержанию программ; официальных пререквизитов в рабочих программах нет.</p></div>')
    pg("network.html", "Карта связей", body, active="disc", css=("disc.css",))

# ---------------- досье дисциплины ----------------
def dossier():
    it = B.BY["b1-o-19-01-04"]; s = it["slug"]; c = B.CARDS[s]
    meta = [B.sem_words(it["sem"]), B.hours_words(it)] + ([E(B.controls_words(it["controls"]))] if it["controls"] else [])
    learn = B.blist(c["learn"]); th = B.tlist(c["themes"])
    head = (f'<p class="crumbs"><a class="back" href="#">◀ Дисциплины {E(B.DIR["code"])}</a></p><div class="dhero"><div><span class="tag red">{E(it["idx"])}</span>'
            f'<h1 class="kt">{kt(B.title_of(it))}</h1><ul class="dmeta">{"".join(f"<li>{m}</li>" for m in meta)}<li class="st">{E(B.STATUS[c["status"]].split(":")[0])}</li></ul></div>'
            f'<div class="state"><p>{E(c["what"] or c["brief"])}</p></div></div>')
    main = [f'<section class="paper"><h2>Чему научишься</h2><ul>{"".join(f"<li>{E(x)}</li>" for x in learn)}</ul></section>' if learn else "",
            f'<section class="paper"><h2>Зачем в профессии</h2><p>{E(c["why"])}</p></section>' if c["why"] else "",
            '<div class="acc">' + (f'<details><summary>Темы курса</summary><div class="body"><ol>{"".join(f"<li>{E(x)}</li>" for x in th)}</ol></div></details>' if th else "")
            + (f'<details open><summary>Пример задания</summary><div class="body"><p>{E(c["example"])}</p></div></details>' if c["example"] else "") + '</div>',
            B.students_block(s, c)]
    links = B.links_block(s).replace("</section>", f'<a class="onmap" href="network.html">Показать на карте связей ▶</a></section>', 1)
    side = [B.load_block(it), links]
    body = f'<div class="wrap">{head}<div class="dossier"><div class="dmain">{"".join(main)}</div><aside class="dside">{"".join(side)}</aside></div></div>'
    pg("dossier.html", "Досье дисциплины", body, active="disc", css=("disc.css",))

if __name__ == "__main__":
    home(); mission2(); mission3(); network(); dossier()
    print("Готово: index, mission-2, mission-3, network, dossier в", HERE.relative_to(ROOT))
