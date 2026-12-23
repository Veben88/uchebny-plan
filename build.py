#!/usr/bin/env python3
"""Сборка сайта TeachMap: цифровой инструмент «Подобрать направление по ЕГЭ».

Источники: data/config.json (вуз, институт, направление с карточками, адреса сервисов), data/plan.json (учебный план),
content/<код>.md (карточки дисциплин), data/ege_subjects.json, directions.json, thresholds.json, colleges.json (путь школьника),
data/ratings.json (оценки студентов), data/links.json (связи «нужен / помогает»), data/jobs.json («Кем можно работать»).
Результат — папка site/. Только стандартная библиотека Python.

Сборка для публикации (внутри GitHub Actions, GITHUB_ACTIONS=true, или с флагом --production) останавливается,
если в данных остались тестовые записи status: "demo" или включён образец формы регистрации без текста согласия.
"""
import json, os, re, sys, shutil, html, hashlib, importlib.util
from pathlib import Path

ROOT = Path(__file__).parent; OUT = ROOT / "site"; E = html.escape
def jload(p, d=None): return json.loads(p.read_text(encoding="utf-8")) if p.exists() else d

CONFIG = jload(ROOT / "data/config.json", {})
PLAN = jload(ROOT / (CONFIG.get("plan_source") or "data/plan.json")); META, ITEMS = PLAN["meta"], PLAN["disciplines"]
CONTENT = ROOT / (CONFIG.get("content_dir") or "content")
RATINGS = jload(ROOT / "data/ratings.json", {}); MIN_N = 5
LINKS = jload(ROOT / "data/links.json", {"links": []})["links"]
JOBS = jload(ROOT / "data/jobs.json", {"meta": {}, "jobs": []})
SUBJECTS = jload(ROOT / "data/ege_subjects.json", {"subjects": []})
DIRECTIONS = jload(ROOT / "data/directions.json", {"directions": []})["directions"]
THRESHOLDS = jload(ROOT / "data/thresholds.json", {"thresholds": []})["thresholds"]
COLLEGES = jload(ROOT / "data/colleges.json", {})
url = lambda k: (CONFIG.get(k) or "").strip()
RATINGS_URL, FEEDBACK_URL, REG_URL, METRICS_URL, CONTACT = url("ratings_url"), url("feedback_url"), url("registration_url"), url("metrics_url"), url("contact")
UNI, INST = CONFIG.get("university", ""), CONFIG.get("institute", "")
DIR_CODE = CONFIG.get("direction", "")
DIR = next((d for d in DIRECTIONS if d["code"] == DIR_CODE), {"code": DIR_CODE, "name": META.get("program", "")})
DIR_LABEL = f'{DIR["code"]} «{DIR["name"]}»'
SITE_URL = "https://veben88.github.io/uchebny-plan/"
PRODUCTION = os.environ.get("GITHUB_ACTIONS") == "true" or "--production" in sys.argv
CONSENT = (ROOT / "data/consent.md").read_text(encoding="utf-8").strip() if (ROOT / "data/consent.md").exists() else ""
CONSENT_PREVIEW = os.environ.get("TM_CONSENT_PREVIEW") == "1" and not CONSENT     # образец формы для проверки (не для публикации)

# ---- проверка данных пути школьника: та же функция, что в tools/check_data.py ----
_spec = importlib.util.spec_from_file_location("check_data", ROOT / "tools/check_data.py"); _cd = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(_cd)
_errs, _warns, DEMO = _cd.check_admission()
if _errs:
    print("Ошибки в данных пути школьника:\n  " + "\n  ".join(_errs)); sys.exit(1)
# Публикация с демо-данными — только по явному решению владельца проекта: "allow_demo_in_production": true в config.json.
# Тогда сборка проходит с предупреждением (плашки «ДЕМО» на сайте остаются); образец формы регистрации без согласия — никогда.
ALLOW_DEMO = CONFIG.get("allow_demo_in_production") is True
if PRODUCTION and DEMO and ALLOW_DEMO and not CONSENT_PREVIEW:
    print("::warning title=Демо-данные::Сайт публикуется с тестовыми данными (allow_demo_in_production в data/config.json): " + "; ".join(DEMO))
elif PRODUCTION and (DEMO or CONSENT_PREVIEW):
    print("Сборка для публикации остановлена: на сайте остались тестовые данные.")
    for d in DEMO: print("  demo: " + d)
    if CONSENT_PREVIEW: print("  образец формы регистрации без текста согласия (TM_CONSENT_PREVIEW)")
    print("Замените их официальными данными (см. docs/REDESIGN.md, «Данные, которые нужно получить у людей»).")
    sys.exit(1)

# ---- карточки дисциплин ----
KEYS = {"Статус": "status", "Кратко": "brief", "Что это": "what", "Зачем нужно": "why", "Чему научишься": "learn", "Темы": "themes",
        "На занятиях": "acts", "Инструменты": "tools", "Как проверяют": "assess", "Пример задания": "example", "Ответ к заданию": "answer",
        "Совет студента": "tip", "Источник сверки": "src", "Версия плана": "planver", "Сверил": "by", "Дата сверки": "on"}
def read_card(slug):
    d = {v: "" for v in KEYS.values()}; d["status"] = "готовится"; p = CONTENT / f"{slug}.md"
    if p.exists():
        for line in p.read_text(encoding="utf-8").splitlines():
            if ":" in line:
                k, v = line.split(":", 1)
                if k.strip() in KEYS: d[KEYS[k.strip()]] = v.strip()
    if d["status"] == "проверено": d["status"] = "сверено"
    return d
STATUS = {"сверено": "Сверено с рабочей программой", "черновик": "Черновик команды: ещё не сверен с рабочей программой", "готовится": "Описание готовится"}
def blist(s): return [x.strip() for x in (s or "").split(" | ") if x.strip()]
def tlist(s):
    g = blist(s); return [x.strip() for x in g[0].split("; ")] if len(g) == 1 else g
def clean(name): return re.sub(r"^ДВ:\s*", "", name).replace(" / ", " или ")
def title_of(it): return ("По выбору: " if it["type"] == "По выбору" else "") + clean(it["name"])
def sem_list(s):
    out = []
    for part in str(s).split(","):
        part = part.strip(); m = re.match(r"(\d+)\s*[–-]\s*(\d+)", part)
        if m: out += list(range(int(m.group(1)), int(m.group(2)) + 1))
        elif part.isdigit(): out.append(int(part))
    return out
def start_sem(s): return (sem_list(s) or [99])[0]
def plural(n, one, few, many):
    n = abs(int(n)); return one if n % 10 == 1 and n % 100 != 11 else few if 2 <= n % 10 <= 4 and not 12 <= n % 100 <= 14 else many
def sem_words(s):
    ss = sem_list(s); return f'{E(str(s))} {"семестр" if len(ss) == 1 else "семестры"}'
def hours_words(it):
    h = it["hours"] or 0; ze = it["ze"]
    return f'{h} {plural(h, "час", "часа", "часов")}' + (f' ({ze} з.е.)' if ze else "")
CTRL = {"ЗаО": ("зачёт с оценкой", "зачёта с оценкой"), "За": ("зачёт", "зачёта"), "Эк": ("экзамен", "экзамена"), "КР": ("курсовая работа", "курсовые работы"),
        "КП": ("курсовой проект", "курсовых проекта"), "РГР": ("расчётно-графическая работа", "расчётно-графические работы"),
        "К": ("контрольная работа", "контрольные работы"), "Оц": ("оценка по итогам семестра", "оценки по итогам семестров")}
def controls_words(c):
    """«Эк(2) КП Оц» → «2 экзамена, курсовой проект, оценка по итогам семестра» (все сокращения расшифрованы)"""
    out = []
    for code, num in re.findall(r"(ЗаО|РГР|За|Эк|КР|КП|Оц|К)\s*(?:\((\d+)\))?", c or ""):
        one, many = CTRL[code]; k = int(num or 1)
        out.append(one if k == 1 else f"{k} {many}")
    return ", ".join(out)
def has_course(it): return bool(re.search(r"К[РП]", it["controls"] or ""))
SORT = lambda it: (start_sem(it["sem"]), it["idx"])
ORDER = sorted(ITEMS, key=SORT); BY = {i["slug"]: i for i in ITEMS}; CARDS = {i["slug"]: read_card(i["slug"]) for i in ITEMS}

# ---- оформление: сжатие ресурсов, версия файлов ----
_STR = re.compile(r'("(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\')')
def min_css(src):
    src = re.sub(r'/\*.*?\*/', '', src, flags=re.S); out = []
    for i, part in enumerate(_STR.split(src)):
        if i % 2: out.append(part); continue
        part = re.sub(r'\s+', ' ', part); part = re.sub(r'\s*([{};,>])\s*', r'\1', part); part = re.sub(r':\s+', ':', part)
        out.append(part.replace(';}', '}'))
    return ''.join(out).strip()
def min_js(src):
    return '\n'.join(l for l in (x.strip() for x in src.splitlines()) if l and not l.startswith('//')) + '\n'
ASSETS = ("style.css", "archive.css", "hub.css", "path.css", "disc.css", "map.css", "forms.css", "app.js", "motion.js", "start.js", "list.js", "map.js", "register.js", "reflect.js", "feedback.js", "form.js", "live.js")
ASSET_V = hashlib.md5(b"".join((ROOT / "assets" / f).read_bytes() for f in ASSETS if (ROOT / "assets" / f).exists())).hexdigest()[:8]

NAV = (("start", "start.html", "Маршрут"), ("map", "academic-map.html", "Атлас"), ("disc", "disciplines.html", "Архив"), ("about", "about.html", "Данные"))
def header(b, active):
    items = "".join(f'<li><a href="{b}{h}"{" aria-current=page" if k == active else ""}><i>0{n}</i>{E(t)}</a></li>' for n, (k, h, t) in enumerate(NAV, 1))
    return (f'<header class="top"><div class="wrap"><a class="logo" href="{b}index.html" aria-label="TeachMap — на главную"><b>TEACH</b><i>MAP</i></a>'
            f'<button type="button" class="burger" aria-expanded="false" aria-controls="nav">Меню</button>'
            f'<nav class="nav" id="nav" aria-label="Разделы"><ul class="menu">{items}</ul></nav></div></header>')
def footer(b):
    links = [f'<a href="{b}about.html">О проекте</a>', f'<a href="{b}about.html#privacy">Как мы обращаемся с данными</a>', f'<a href="{b}register.html">Участникам испытаний</a>']
    if FEEDBACK_URL: links.append(f'<a href="{b}feedback.html">Обратная связь</a>')
    return (f'<footer><div class="wrap"><p><b>Справочный студенческий проект, не официальный сайт {E(UNI)}.</b> Информация не заменяет правила приёма '
            f'и консультацию приёмной комиссии.</p><p class="fl">{"".join(links)}</p>'
            f'<p><button type="button" class="link" id="bigfont" aria-pressed="false">Крупный шрифт</button></p>'
            + (f'<p>Контакты: {E(CONTACT)}</p>' if CONTACT else "") + '</div></footer>')
def page(title, desc, body, depth=0, active="", scripts=(), extra_head="", noindex=False, css=(), subject_code=""):
    b = "../" * depth
    metas = "".join(f'<meta name="{n}" content="{E(v)}">' for n, v in (("tm-metrics", METRICS_URL), ("tm-reg", REG_URL)) if v)
    # These layers are captured only during an incoming document transition.
    labels = {"start": ("01", "Маршрут"), "map": ("02", "Атлас"),
              "disc": ("03", "Архив"), "about": ("04", "О проекте")}
    stamp = ("00", "TeachMap") if 'hub.css' in css else labels.get(active)
    if subject_code: stamp = (subject_code, "Досье")
    impact = ""
    if stamp:
        code, label = stamp
        impact = (f'<div class="impact" aria-hidden="true" inert><div class="rip"></div>'
                  f'<div class="print"><div><small>TM / {E(code)}</small><b>{label}</b></div></div></div>')
    effects = ' blocking="render"' if impact else ""
    motion = f'<script src="{b}assets/motion.js?v={ASSET_V}" defer{effects}></script>'
    js = "".join(f'<script src="{b}assets/{s}?v={ASSET_V}" defer></script>' for s in ("app.js",) + tuple(scripts))
    return (f'<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            f'<title>{E(title)}</title><meta name="description" content="{E(desc)}">' + ('<meta name="robots" content="noindex">' if noindex else "")
            + f'<meta name="theme-color" content="#101014"><link rel="icon" type="image/svg+xml" href="{b}assets/logo-icon.svg">'
            f'<link rel="preload" href="{b}assets/fonts/oswald-cyrillic.woff2" as="font" type="font/woff2" crossorigin>'
            f'<link rel="preload" href="{b}assets/fonts/montserrat-core.woff2" as="font" type="font/woff2" crossorigin>'
            + "".join(f'<link rel="stylesheet" href="{b}assets/{c}?v={ASSET_V}">' for c in ("style.css",) + tuple(css)) + f'{metas}{extra_head}{motion}'
            '<script>try{if(localStorage.getItem("tm-big")==="1")document.documentElement.classList.add("big")}catch(e){}</script></head><body>'
            f'<a class="skip" href="#main">К содержимому</a>{header(b, active)}<main id="main" class="page-{active}">{body}</main>{footer(b)}{impact}{js}</body></html>')

# ---- главная: постер «Куда поступить?», 4 этапа ----
def home_page():
    """Academic Universe: direct navigation, no JavaScript required."""
    sectors = [
        ("01", "start.html", "Начать путь", "Выбери ЕГЭ и исследуй доступные направления."),
        ("02", "academic-map.html", "Атлас знаний", "Проследи связи между дисциплинами."),
        ("03", "disciplines.html", "Архив", "Изучи темы, нагрузку и примеры заданий."),
        ("04", "about.html", "О проекте", "Источники, методика и статус данных."),
    ]
    links = "".join(f'<a class="universe-link{" is-preview" if n == "01" else ""}" href="{url}" data-sector="{n}"><span>{n}</span><b>{E(label)}</b><i aria-hidden="true"><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M3 17L17 3M4 3H17V16"/></svg></i><small>{E(desc)}</small></a>' for n,url,label,desc in sectors)
    body = (
        '<section class="universe" data-scene="01"><div class="universe-back" aria-hidden="true"></div>'
        '<div class="universe-layout wrap"><div class="universe-menu">'
        '<p class="universe-kicker">ACADEMIC UNIVERSE</p>'
        '<h1>Твоё<br><em>будущее.</em></h1>'
        '<p class="universe-intro">Выбери свой маршрут в Политехническом институте ДВФУ.</p>'
        f'<nav class="universe-links" aria-label="Разделы TeachMap">{links}</nav></div>'
        '''<div class="universe-stage" aria-hidden="true"><div class="universe-camera">
        <div class="planet"></div>
        <svg class="orbit" viewBox="0 0 600 600" fill="none" stroke="currentColor">
          <defs><path id="star" d="M0 -22Q2 -2 17 0Q2 2 0 22Q-2 2 -17 0Q-2 -2 0 -22" fill="currentColor"/></defs>
          <circle cx="300" cy="300" r="261" stroke-dasharray="1 9" stroke-width="7"/>
          <circle cx="300" cy="300" r="278" opacity=".36"/>
          <g transform="rotate(-27 300 300)">
            <ellipse cx="300" cy="300" rx="353" ry="113" stroke-width="2"/>
            <ellipse cx="300" cy="300" rx="395" ry="137" opacity=".5"/>
            <circle cx="62" cy="217" r="9" fill="#101014" stroke-width="4"/>
            <circle cx="565" cy="375" r="8" fill="currentColor"/>
          </g>
          <use href="#star" x="170" y="71"/><use href="#star" x="476" y="485"/>
          <use href="#star" x="58" y="394"/><use href="#star" x="514" y="102"/>
        </svg>
        <svg class="flight" viewBox="0 0 600 600" fill="var(--paper)">
          <path d="M13 278L561 90 340 471 229 371 150 419 172 328Z" fill="#101014" stroke="#101014" stroke-width="15"/>
          <path d="M13 278L561 90 172 328Z"/>
          <path d="M172 328L561 90 213 356 150 419Z" fill="#999ba8"/>
          <path d="M213 356L561 90 340 471Z"/>
          <path d="M213 356L254 392 150 419Z" fill="#585966"/>
          <path d="M213 356L561 90 251 390Z" fill="#d6d4d1"/>
          <path d="M319 437l31-5-10 18Z" fill="#e11"/>
        </svg>
        </div><span class="sector">СЕКТОР / <b>01</b></span></div>'''
        f'<div class="universe-status"><span>{len(ITEMS)} дисциплин</span><span>{len(SUBJECTS["subjects"])} предметов ЕГЭ</span><span>Исследовательский проект</span></div>'
        '</div></section>'
    )
    return page(f"TeachMap — интерактивная навигация · {INST}", "Исследуй направления поступления, карту дисциплин и учебную программу", body, css=("hub.css",))

# ---- путь из четырёх шагов ----
def path_data():
    jobs = [{"t": j["title"], "d": j["desc"]} for j in JOBS["jobs"]]
    samples = [s for s in ("b1-o-19-01-04", "b1-o-18-01", "b1-o-19-05") if s in BY]
    return {"subjects": SUBJECTS["subjects"], "directions": DIRECTIONS, "thresholds": THRESHOLDS, "colleges": COLLEGES,
            "cards_dir": DIR["code"], "jobs": jobs, "jobs_note": JOBS["meta"].get("status", "оценка команды проекта"),
            "samples": [{"s": s, "t": title_of(BY[s]), "b": CARDS[s]["brief"] or CARDS[s]["what"]} for s in samples]}
STEP_NAMES = ("Предметы ЕГЭ", "Направления", "Баллы", "Дисциплины")
def start_page():
    subj = "".join(f'<li><label class="tile"><input type="checkbox" name="ege" value="{E(s["id"])}"><svg aria-hidden="true"><use href="assets/icons.svg#i-{E(s["id"])}"/></svg>'
                   f'<span class="nm">{E(s["name"])}</span><span class="mk" aria-hidden="true"><span>✓</span></span></label></li>' for s in SUBJECTS["subjects"])
    steps = "".join(f'<li class="{"now" if k == 1 else ""}"><button type="button" disabled data-step="{k}"><span>0{k}</span> {STEP_NAMES[k-1]}</button></li>' for k in range(1, 5))
    body = f'''<div class="wrap"><div class="mission"><span class="tag red">Миссия: поступление</span><ol class="steps" id="steps" aria-label="Этапы поступления">{steps}</ol>
<p class="stage-name" id="prog" aria-live="polite">Этап 01 / 04 · {STEP_NAMES[0]}</p></div>
<noscript><p class="note">Для подбора направления нужен включённый JavaScript. Без него можно сразу открыть <a href="disciplines.html">дисциплины {E(DIR["code"])}</a> или прочитать <a href="about.html">о проекте</a>.</p></noscript>
<h1 class="vh">Подобрать направление по ЕГЭ</h1>
<section class="step" id="s1" aria-labelledby="h1"><h2 class="scene-h" id="h1" tabindex="-1">Какие ЕГЭ <em>ты сдаёшь?</em></h2>
<p class="hint">Выбери те, которые сдаёшь или планируешь. Порядок не важен.</p>
<fieldset class="subjects"><legend class="vh">Предметы ЕГЭ</legend><ul class="tiles">{subj}</ul></fieldset>
<p class="err" id="e1" role="alert" hidden>Отметь хотя бы один предмет.</p></section>
<section class="step" id="s2" aria-labelledby="h2" hidden><h2 class="scene-h" id="h2" tabindex="-1">Куда можно <em>поступить</em></h2>
<p class="hint">Направления: {E(INST)}, {E(UNI)}. Сравниваем с твоим набором ЕГЭ.</p><div class="dirs-grid"><div id="dirs"></div><aside class="dark loadout" id="load"></aside></div></section>
<section class="step" id="s3" aria-labelledby="h3" hidden><h2 class="scene-h" id="h3" tabindex="-1">Сколько нужно <em>баллов</em></h2><div id="thr"></div></section>
<section class="step" id="s4" aria-labelledby="h4" hidden><h2 class="scene-h" id="h4" tabindex="-1">Чему там <em>учат</em></h2><div id="cards"></div>
<p class="aside">Участвуешь в испытаниях сайта? <a href="reflection.html">Ответь на 6 вопросов</a>. Хочешь сохранить результат — <a href="register.html">зарегистрируйся</a>.</p></section></div>
<div class="bar-bottom" id="bar"><div class="wrap"><button type="button" class="back" data-back>← Назад</button><p id="matches" class="matches" role="status" hidden></p><p class="count" id="cnt" aria-live="polite">Выбрано <b>0</b></p>
<button type="button" class="btn" id="next"><span>Направления →</span></button></div></div>
<script type="application/json" id="pd">{json.dumps(path_data(), ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")}</script>'''
    return page("Подобрать направление по ЕГЭ · TeachMap", "Четыре этапа: предметы ЕГЭ, направления, пороги баллов, дисциплины", body, active="start", scripts=("start.js",), css=("path.css",))

# ---- список дисциплин: «маршрут» по семестрам, поиск, вкладки семестров, тип, курсовая ----
def disciplines_page():
    sems = sorted({x for i in ITEMS for x in sem_list(i["sem"])})
    tabs = '<button type="button" class="tab" data-sem="" aria-pressed="true">Все</button>' + "".join(f'<button type="button" class="tab" data-sem="{x}" aria-pressed="false">{x}<span class="vh"> семестр</span></button>' for x in sems)
    types = sorted({i["type"] for i in ITEMS}, key=lambda t: [i["type"] for i in ORDER].index(t))
    topt = '<option value="">Все типы</option>' + "".join(f'<option value="{E(t)}">{E(t)}</option>' for t in types)
    groups = ""
    records = {}
    for n in sorted({start_sem(i["sem"]) for i in ITEMS}):
        rows = ""
        for it in (i for i in ORDER if start_sem(i["sem"]) == n):
            slug = it["slug"]
            c = CARDS[slug]
            title = title_of(it)
            status = STATUS[c["status"]]
            up, down = links_of(slug)
            records[slug] = {"what": c["what"] or c["brief"], "status": status, "up": up, "down": down}
            search = " ".join((title, it["idx"], c["brief"], c["what"])).lower().replace("ё", "е")
            meta = " · ".join(filter(None, (sem_words(it["sem"]), hours_words(it), controls_words(it["controls"]) if it["controls"] else "")))
            rows += f'''<li class="drow" id="file-{slug}" data-sems=" {" ".join(map(str, sem_list(it["sem"])))} " data-kr="{int(has_course(it))}" data-type="{E(it["type"])}" data-q="{E(search)}">
<div class="folder"><span class="file-code">{E(it["idx"])}</span>
<div class="cover"><span class="file-type">{E(it["type"])}</span>
<a class="file-link" href="d/{slug}.html">{E(title)}</a>
<span class="file-meta">{E(meta)}</span></div>
<div class="file-foot"><span>{E(status.split(":")[0])}</span>
<button type="button" class="peek" aria-label="Досье — {E(title)}" aria-haspopup="dialog" hidden>Досье <span aria-hidden="true">＋</span></button></div>
</div></li>'''
        groups += f'<li class="sem" data-start="{n}"><h2 class="semh"><b>{n:02d}</b> семестр</h2><ul class="drows">{rows}</ul></li>'
    data = json.dumps(records, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    body = f'''<div class="wrap archive">
<header class="archive-head"><div><p class="kicker">Сектор 03 / {E(DIR["code"])} · {E(DIR["name"])}</p>
<h1 class="scene-h">Архив <em>дисциплин.</em></h1></div>
<a class="atlas-shortcut" href="academic-map.html">Атлас знаний <span aria-hidden="true">→</span></a></header>
<div class="filters" hidden>
<label class="vh" for="q">Поиск по дисциплинам</label><input id="q" type="search" placeholder="Найти дисциплину или код" autocomplete="off">
<button type="button" id="toggle-extra" aria-expanded="false" aria-controls="ty coursework">Фильтры</button>
<label class="vh" for="ty">Тип дисциплины</label><select id="ty">{topt}</select>
<label class="check" id="coursework"><input type="checkbox" id="kr"><span>Есть курсовая работа или проект</span></label>
<div class="tabs" role="group" aria-label="Семестр"><span class="tabl" aria-hidden="true">Семестр</span>{tabs}</div>
<button id="clear-files" type="button">Сбросить фильтры</button></div>
<p class="cnt" id="cnt" aria-live="polite">Показано: {len(ITEMS)} из {len(ITEMS)}</p>
<ol class="route" id="dl">{groups}</ol><p id="none" class="note" hidden>Ничего не нашлось. Измени запрос или сбрось фильтры.</p>
<p class="source">{E(INST)} {E(UNI)} · {E(META["plan"])}</p>
<dialog id="file-view" aria-labelledby="file-title">
<div class="file-bar"><button type="button" id="file-back" hidden>← Назад</button><span>Досье дисциплины</span><button type="button" id="file-close" aria-label="Закрыть досье" autofocus>×</button></div>
<div id="file-body"></div></dialog>
<script type="application/json" id="file-data">{data}</script></div>'''
    return page(f"Дисциплины {DIR_LABEL} · TeachMap", f"Все дисциплины направления {DIR_LABEL} {UNI} простым языком: что изучают и какая нагрузка", body, active="disc", scripts=("list.js",), css=("archive.css",))


# ---- интерактивная карта академических связей ----
def academic_map_page():
    graph = {
        "nodes": [{"id": i["slug"], "title": title_of(i), "sem": start_sem(i["sem"]), "semester": i["sem"],
                   "type": i["type"], "idx": i["idx"], "load": hours_words(i),
                   "brief": CARDS[i["slug"]]["what"] or CARDS[i["slug"]]["brief"]} for i in ORDER],
        "links": [{"from": l["from"], "to": l["to"], "type": l["type"], "why": l["why"]}
                  for l in LINKS if l.get("from") in BY and l.get("to") in BY]
    }
    data = json.dumps(graph, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    body = f'''<div class="wrap atlas-page">
<div class="atlas-heading"><div><p class="kicker">СЕКТОР 02 / {E(INST)} {E(UNI)}</p>
<h1 class="scene-h">Атлас <em>знаний.</em></h1></div>
<div class="atlas-mode" role="group" aria-label="Вид карты">
<button id="stars" aria-pressed="true">Созвездие</button><button id="grid" aria-pressed="false">Все семестры</button></div></div>
<noscript><a href="disciplines.html">Открыть список дисциплин без JavaScript</a></noscript>
<div class="atlas-tools">
<label class="atlas-search">Найти дисциплину<input id="map-search" type="search" placeholder="Название или код" autocomplete="off" aria-controls="matches-list"></label>
<label class="atlas-filter">Тип связи<select id="map-type"><option value="all">Все связи</option><option value="need">Нужен как основа</option><option value="helps">Помогает</option></select></label>
<div class="atlas-zoom" role="group" aria-label="Масштаб карты">
<button type="button" id="zoom-out" aria-label="Уменьшить масштаб">−</button><button type="button" id="zoom-reset" aria-label="Сбросить масштаб">100%</button><button type="button" id="zoom-in" aria-label="Увеличить масштаб">+</button>
</div></div>
<div id="matches-list" hidden></div>
<div class="atlas-legend"><span><i class="need"></i>Нужен как основа</span><span><i class="helps"></i>Помогает изучать</span><span class="atlas-count" id="map-count" aria-live="polite"></span></div>
<div id="constellation">
<div class="sky-panel">
<div class="sky-window" tabindex="0" role="region" aria-label="Созвездие дисциплины">
<div id="sky">
<svg viewBox="0 0 800 460" preserveAspectRatio="none" aria-hidden="true" id="rays"></svg>
<button id="sun" aria-label="Перейти к досье"></button><div id="satellites"></div>
</div></div>
<div class="sky-nav"><button id="return-node" disabled>← Назад</button><span id="range"></span><button id="more" hidden>Ещё связи →</button></div>
</div>
<aside id="dossier" aria-labelledby="subject-name"><div class="case-tag">Досье дисциплины</div>
<div id="case-body"></div></aside></div>
<div hidden class="atlas-viewport" id="map-viewport" tabindex="0" aria-label="Прокручиваемая карта дисциплин">
<div class="atlas-canvas" id="map-canvas"><svg class="atlas-edges" id="map-edges" aria-hidden="true"></svg><div class="atlas-columns" id="map-columns"></div><div class="atlas-nodes" id="map-nodes"></div></div></div>
<p class="atlas-note">Связи предложены командой проекта по содержанию дисциплин. Это аналитическая карта, а не официальный список пререквизитов или обязательная последовательность обучения. В режиме «Все семестры» карту можно прокручивать по горизонтали.</p>
<script type="application/json" id="mapdata">{data}</script>
</div>'''
    return page("Карта дисциплин · TeachMap", "Интерактивная карта взаимосвязей дисциплин учебного плана", body,
                active="map", scripts=("map.js",), css=("map.css",))

# ---- страница дисциплины ----
def links_of(slug):
    key = lambda x: (x[1] != "need", start_sem(BY[x[0]]["sem"]))
    up = sorted(((l["from"], l["type"], l["why"]) for l in LINKS if l["to"] == slug and l["from"] in BY), key=key)
    dn = sorted(((l["to"], l["type"], l["why"]) for l in LINKS if l["from"] == slug and l["to"] in BY), key=key)
    return up, dn
LT = {"need": "нужен", "helps": "помогает"}
def load_block(it):
    h = it["hours"] or 0; lec, lab, pr, con = (it[k] or 0 for k in ("lec", "lab", "pr", "contact")); self_ = max(h - con, 0)
    other = con - lec - pr - lab if con > lec + pr + lab else 0
    segs = [(v, c, l) for v, c, l in ((lec, "s1", "лекции"), (pr, "s2", "практика"), (lab, "s3", "лабораторные"), (other, "s4", "другие занятия"), (self_, "s5", "самостоятельно")) if v]
    # The chart is decorative. All values remain available in the legend.
    arcs, legend, offset = [], [], 0
    for v, cls, label in segs:
        if h:
            arcs.append(f'<circle class="{cls}" cx="100" cy="100" r="79" pathLength="{h}" stroke-dasharray="{v} {h-v}" stroke-dashoffset="{-offset}"/>')
        offset += v
        legend.append(f'<li><i class="{cls}"></i>{label}<b>{v} ч</b></li>')
    chart = (f'<div class="dial" aria-hidden="true"><svg viewBox="0 0 200 200" fill="none">'
             f'<circle cx="100" cy="100" r="97" stroke="#aaa" pathLength="120" stroke-dasharray=".22 1.78" stroke-width="5"/>'
             f'<g stroke-width="20" transform="rotate(-90 100 100)">{"".join(arcs)}</g></svg>'
             f'<b>{h}</b><span>{plural(h, "час", "часа", "часов")}</span></div>')
    return (f'<section class="workload" id="load"><h2>Нагрузка</h2>'
            f'<div class="breakdown">{chart}<ul class="leg">{"".join(legend)}</ul></div>'
            f'<p class="totals">{hours_words(it)} · контактная работа {con} ч</p>'
            f'<h3>Формы контроля</h3><p>{E(controls_words(it["controls"]) or "Не указаны")}</p></section>')

def students_block(slug, c):
    r = RATINGS.get(slug); nn = (r or {}).get("n", 0); scope = E(CONFIG.get("ratings_scope") or "студенты, прошедшие предмет")
    if r and nn >= MIN_N:
        ms = [(r.get("hard"), "сложность, из 5"), (r.get("useful"), "польза для профессии, из 5"), (r.get("interest"), "раз назван среди самых интересных")]
        inner = '<div class="meters">' + "".join(f'<div class="meter"><b>{v}</b><span>{t}</span></div>' for v, t in ms if v is not None) + f'</div><p class="muted">Ответили: {nn}. Оценивали: {scope}. Медианы.</p>'
    else:
        inner = f'<p class="muted">Пока мало ответов: оценки показываются от {MIN_N} ответов (сейчас {nn}). Оценивают: {scope}.</p>'
    tip = f'<blockquote><p>{E(c["tip"])}</p><footer>Совет студента</footer></blockquote>' if c["tip"] else ""
    return f'<section class="paper" id="ratings" data-slug="{slug}"><h2>Что говорят студенты</h2>{inner}{tip}</section>'
def links_block(slug):
    up, dn = links_of(slug)
    if not (up or dn): return ""

    def column(label, items):
        if not items: return ""
        cards = "".join(
            f'<li><a class="net-node" href="{s}.html"><span>{E(sem_words(BY[s]["sem"]))} · {LT[typ]}</span>'
            f'<b>{E(title_of(BY[s]))}</b></a><p>{E(why)}</p></li>' for s, typ, why in items)
        return f'<div><h3>{label}</h3><ul>{cards}</ul></div>'

    return (f'<section class="desk-links" id="connections"><h2>Связи дисциплины</h2>'
            f'<a class="atlas-jump" href="../academic-map.html?subject={E(slug)}">Открыть в атласе →</a>'
            f'<div class="connections">{column("На что опирается", up)}{column("Где пригодится", dn)}</div>'
            '<p class="muted">Команда проекта предложила связи по содержанию дисциплин. За официальными требованиями обращайся к учебному плану.</p></section>')


def disc_page(it):
    """Subject desk with native disclosures and direct links to related courses."""
    s = it["slug"]; c = CARDS[s]; st = c["status"]; name = title_of(it)
    what = c["what"] or c["brief"]; learn = blist(c["learn"]); th = tlist(c["themes"])
    network = links_block(s)
    # A different wireframe for each starting semester, rendered without JS.
    loops = "".join(f'<ellipse cx="145" cy="128" rx="97" ry="{32 + 3 * start_sem(it["sem"])}" transform="rotate({i * 7.5} 128 128)"/>' for i in range(48))
    art = (f'<svg class="rosette" viewBox="0 0 256 256" aria-hidden="true" fill="none" stroke="currentColor">'
           f'<circle cx="128" cy="128" r="124" stroke-dasharray="1 6" stroke-width="4"/>{loops}</svg>')
    head = (f'<nav class="crumbs" aria-label="Навигация по дисциплине"><a href="../disciplines.html">← В архив</a>'
            f'<a href="#materials">Материалы</a><a href="#load">Нагрузка</a>'
            + ('<a href="#practice">Задание</a>' if c["example"] else '')
            + ('<a href="#connections">Связи</a>' if network else '') +
            f'</nav><header class="desk-hero"><div><p class="file-no">{E(it["idx"])} · {E(it["type"])}</p>'
            f'<h1>{E(name)}</h1><p class="file-meta"><span>{E(sem_words(it["sem"]))}</span>'
            f'<span>{hours_words(it)}</span><span>{E(STATUS[st].split(":")[0])}</span></p></div>{art}</header>')

    def sheet(label, content):
        return f'<details><summary>{label}</summary><div class="sheet">{content}</div></details>'

    intro = E(what) if what else "Описание этой дисциплины готовится. Нагрузка взята из учебного плана."
    main = [f'<section class="notes" id="materials"><h2>О дисциплине</h2><p>{intro}</p>']
    if c["why"]: main.append(f'<h3>Зачем в профессии</h3><p>{E(c["why"])}</p>')
    if learn: main.append(f'<h3>Чему научишься</h3><ul>{"".join(f"<li>{E(x)}</li>" for x in learn)}</ul>')
    if th: main.append(sheet("Темы курса", '<ol>' + "".join(f"<li>{E(x)}</li>" for x in th) + '</ol>'))
    for key, label in (("acts", "На занятиях"), ("tools", "Инструменты"), ("assess", "Как проверяют")):
        if c[key]: main.append(sheet(label, "".join(f"<p>{E(x)}</p>" for x in blist(c[key]))))
    main.append('</section>')
    if c["example"]:
        answer = sheet("Разбор задания", f'<p>{E(c["answer"])}</p>') if c["answer"] else ""
        main.append(f'<section class="notes practice" id="practice"><h2>Пример задания</h2><p>{E(c["example"])}</p>{answer}</section>')
    main.append(students_block(s, c))
    if st == "сверено":
        chk = ('<p>Сверено с рабочей программой' + (f' · {E(c["on"])}' if c["on"] else "") + '.</p><p class="muted">Текст подготовлен с помощью ИИ-ассистента и сверен студентом с рабочей программой'
               + (f': {E(c["src"])}' if c["src"] else "") + (f'; версия плана: {E(c["planver"])}' if c["planver"] else "") + '.</p>')
    else:
        chk = f'<p class="muted">{E(STATUS[st])}. Нагрузка и формы контроля взяты из учебного плана без изменений.</p>'
    side = [load_block(it), f'<section class="dark"><h2>Источник и статус</h2>{chk}</section>']
    if FEEDBACK_URL: side.append(f'<section class="fb" id="fb" data-slug="{s}"></section><p class="err-link"><a href="../feedback.html?d={s}">Сообщить об ошибке</a></p>')
    elif CONTACT: side.append(f'<p>Нашли ошибку? Напишите: {E(CONTACT)}</p>')
    body = (f'<article class="wrap disc desk" data-slug="{s}">{head}<div class="desk-grid">'
            f'<div class="dmain">{"".join(main)}</div><aside class="dside" aria-label="Нагрузка и сверка">{"".join(side)}</aside></div>'
            f'{network}</article>')
    extra = (f'<meta name="ratings-url" content="{E(RATINGS_URL)}">' if RATINGS_URL else "") + (f'<meta name="feedback-url" content="{E(FEEDBACK_URL)}"><meta name="feedback-page" content="../feedback.html">' if FEEDBACK_URL else "")
    scripts = (("live.js",) if RATINGS_URL else ()) + (("feedback.js",) if FEEDBACK_URL else ())
    return page(f"{clean(it['name'])}: что изучают и какая нагрузка · TeachMap", what or clean(it["name"]), body, depth=1, active="disc", scripts=scripts, extra_head=extra, css=("disc.css",), subject_code=it["idx"])

# ---- о проекте ----
def scene(kicker, title, lead="", em=""):
    return (f'<p class="kicker">{kicker}</p><h1 class="scene-h">{title}{f" <em>{em}</em>" if em else ""}</h1>'
            + (f'<p class="lead">{lead}</p>' if lead else ""))

def about_page():
    cnt = {k: sum(1 for c in CARDS.values() if c["status"] == k) for k in STATUS}
    fb = '<a href="feedback.html">Расскажите, что получилось и что нет</a>.' if FEEDBACK_URL else ""
    lead = f"TeachMap — цифровой инструмент для школьников: помогает выбрать направление по своим ЕГЭ ({E(INST)}, {E(UNI)}) и понять, чему там учат. Это студенческий проект, а не официальный сайт {E(UNI)}."
    body = f'''<div class="wrap narrow prose sc">{scene("Досье проекта", "О проекте", lead)}
<h2>Кто мы</h2><p>Студенты направления {E(DIR_LABEL)}. Проект сделан в рамках проектной деятельности; в следующем семестре прототип проверяют школьники.</p>
<h2>Откуда данные</h2><ul><li>Нагрузка и формы контроля: {E(META["plan"])}, {E(META["approved"])}. Данные сверены {E(META["checked"])}.</li>
<li>Описания дисциплин: рабочие программы дисциплин (РПД).</li><li>Наборы ЕГЭ и пороги баллов: правила приёма {E(UNI)}. Это ориентир: официальные значения определяет приёмная комиссия.</li></ul>
<h2>Как создаются карточки дисциплин</h2><ol class="flow"><li><b>Рабочая программа.</b> Берём официальную программу дисциплины.</li>
<li><b>ИИ-ассистент.</b> Готовит черновик карточки простым языком по рабочей программе.</li><li><b>Сверка студентом.</b> Второй студент-редактор сверяет текст с рабочей программой и исправляет.</li>
<li><b>Журнал сверки.</b> Записываем, кто сверил, когда и по какой версии учебного плана. Дата сверки видна на странице дисциплины.</li></ol>
<p>Сейчас из {len(ITEMS)} дисциплин:</p><ul class="stat"><li><b>{cnt["сверено"]}</b>сверено с рабочей программой</li><li><b>{cnt["черновик"]}</b>черновик команды</li><li><b>{cnt["готовится"]}</b>описание готовится</li></ul>
<h2>Как считаются оценки студентов</h2><p>Студенты ({E(CONFIG.get("ratings_scope") or "группа")}) анонимно оценивают пройденные дисциплины от 1 до 5. На сайте — медиана, и только если ответили не меньше {MIN_N} человек.</p>
<h2 id="privacy">Как мы обращаемся с данными</h2><ul><li>Пройти путь и читать карточки можно без регистрации. Выбранные предметы и баллы хранятся только на твоём устройстве.</li>
<li>Регистрация нужна только участникам испытаний: чтобы сохранить прогресс и учесть ответы. Мы спрашиваем имя или ник, класс, год выпуска и контакт для восстановления — и ничего больше. Регистрация возможна только с согласием на обработку персональных данных, для несовершеннолетних — с согласием законного представителя.</li>
<li>Для оценки прототипа сайт считает действия (пройден шаг, открыта карточка) со случайным номером без имени и контактов. Куки для этого не используются, внешних счётчиков нет.</li></ul>
<p class="todo">Официальный текст политики обработки персональных данных будет опубликован вместе с формой регистрации после утверждения.</p>
<h2>Участникам испытаний</h2><p class="cta"><a class="btn sm" href="register.html">Регистрация</a><a class="btn-o" href="reflection.html">Форма рефлексии (6 вопросов)</a></p>
<h2>Обратная связь</h2><p>{fb}{(" Контакты: " + E(CONTACT)) if CONTACT else ""}</p></div>'''
    return page("О проекте · TeachMap", "Кто мы, откуда данные, как создаются карточки, как считаются оценки и как мы обращаемся с данными", body, active="about", css=("forms.css",))

# ---- регистрация и рефлексия ----
def register_page():
    form_on = bool(CONSENT) or CONSENT_PREVIEW
    if not form_on:
        main = ('<p class="todo"><b>Регистрация пока закрыта.</b> Форма откроется после утверждения текста согласия на обработку персональных данных. '
                'Пройти путь и читать карточки можно и без регистрации.</p>')
    else:
        consent = E(CONSENT) if CONSENT else "ОБРАЗЕЦ ДЛЯ ПРОВЕРКИ ФОРМЫ. Текст согласия на обработку персональных данных ещё не получен — форма не для публикации."
        ver = hashlib.md5(consent.encode()).hexdigest()[:8]
        sample = '<p class="todo"><b>Образец.</b> Текст согласия не получен: эта форма только для проверки и не публикуется.</p>' if CONSENT_PREVIEW else ""
        main = f'''{sample}
<p class="note" id="regdemo" hidden>Приём регистраций ещё не подключён: форма работает как образец и ничего не отправляет.</p>
<form id="reg" class="sheet" novalidate data-consent="{ver}"><p class="hint">Нужно только участникам испытаний: чтобы сохранить прогресс. Поля — минимум.</p>
<label class="field">Имя или ник<input name="name" maxlength="40" autocomplete="nickname" required></label>
<label class="field">Класс<select name="grade" required><option value="">Выбери</option><option>8</option><option>9</option><option>10</option><option>11</option><option value="done">Уже окончил(а) школу</option></select></label>
<label class="field">Год выпуска из школы<input name="year" inputmode="numeric" maxlength="4" required></label>
<label class="field">Контакт для восстановления (почта или Telegram)<input name="contact" maxlength="80" autocomplete="email" required></label>
<fieldset class="field"><legend>Тебе уже есть 18 лет?</legend><label class="check inline"><input type="radio" name="adult" value="1"><span>Да</span></label><label class="check inline"><input type="radio" name="adult" value="0"><span>Нет</span></label></fieldset>
<div class="consent"><p>{consent}</p><label class="check"><input type="checkbox" name="consent"><span>Я согласен(на) на обработку персональных данных на этих условиях</span></label></div>
<fieldset class="rep" id="rep" hidden><legend>Согласие законного представителя</legend><p class="hint">Тебе нет 18 лет, поэтому нужно согласие родителя или другого законного представителя.</p>
<label class="field">ФИО законного представителя<input name="rep_name" maxlength="80"></label>
<label class="check"><input type="checkbox" name="rep_ok"><span>Я — законный представитель и даю согласие на обработку персональных данных ребёнка на этих условиях</span></label></fieldset>
<input class="hp" name="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
<p class="err" id="regerr" role="alert" hidden></p><p class="actions"><button class="btn" type="submit">Зарегистрироваться</button></p>
<p class="muted">Подробнее: <a href="about.html#privacy">как мы обращаемся с данными</a>.</p></form>
<div id="regok" class="done" hidden><h2 tabindex="-1">Готово</h2><p>Твой код участника: <b id="code"></b>. Запиши его: по коду можно загрузить прогресс на другом устройстве.</p></div>'''
    body = f'''<div class="wrap narrow sc">{scene("Участникам испытаний", "Регистрация")}{main}
<section class="loadcode sheet"><h2>У меня уже есть код</h2><form id="load" novalidate><label class="field">Код участника<input name="code" maxlength="12" autocomplete="off"></label>
<p class="err" id="loaderr" role="alert" hidden></p><p class="actions"><button class="btn-o" type="submit">Загрузить прогресс</button></p></form></section></div>'''
    return page("Регистрация участника · TeachMap", "Регистрация участника испытаний сайта: только с согласием на обработку персональных данных", body, scripts=("register.js",), noindex=CONSENT_PREVIEW, css=("forms.css",))
def reflection_page():
    qs = [("q1", "Что ты хотел(а) узнать, когда открыл(а) сайт?"), ("q2", "Что получилось понять или найти?"), ("q3", "Где ты запутался(ась) или что было непонятно?"),
          ("q4", "Помог ли шаг с баллами (бюджет, целевое, платное)? Почему?"), ("q5", "Чего не хватило, чтобы принять решение?")]
    fields = "".join(f'<label class="field">{k + 1}. {E(t)}<textarea name="{n}" rows="3" maxlength="800"></textarea></label>' for k, (n, t) in enumerate(qs))
    scale = "".join(f'<label class="check inline"><input type="radio" name="score" value="{i}"><span>{i}</span></label>' for i in range(1, 6))
    body = f'''<div class="wrap narrow sc">{scene("Участникам испытаний", "Рефлексия", "6 вопросов, ответы свободные. Не пиши имя и контакты.", "6 вопросов")}
<p class="note" id="rfdemo" hidden>Приём ответов ещё не подключён: форма работает как образец и ничего не отправляет.</p>
<form id="rf" class="sheet" novalidate>{fields}<fieldset class="field"><legend>6. Насколько понятным был сайт? (1 — совсем непонятно, 5 — всё понятно)</legend><div class="scale">{scale}</div></fieldset>
<input class="hp" name="hp" tabindex="-1" autocomplete="off" aria-hidden="true"><p class="err" id="rferr" role="alert" hidden></p>
<p class="actions"><button class="btn" type="submit">Отправить</button></p></form><div id="rfok" class="done" hidden><h2 tabindex="-1">Спасибо!</h2><p>Ответы помогут сделать сайт понятнее.</p></div></div>'''
    return page("Форма рефлексии · TeachMap", "Шесть вопросов для участников испытаний сайта", body, scripts=("reflect.js",), css=("forms.css",))

# ---- обратная связь (прежняя анкета; адрес и API те же) ----
ROLES = [("school89", "Школьник 8–9 класса"), ("school1011", "Школьник 10–11 класса"), ("graduate", "Выпускник школы или колледжа"), ("student", "Студент"), ("parent", "Родитель"),
         ("teacher", "Учитель или педагог-профориентатор"), ("uni", "Преподаватель или сотрудник вуза"), ("other", "Другое")]
def f_opts(name, opts, typ="radio"): return '<div class="fopts">' + "".join(f'<label class="check"><input type="{typ}" name="{name}" value="{E(v)}"><span>{E(v)}</span></label>' for v in opts) + '</div>'
def f_scale(name, lo, hi): return '<div class="scale">' + "".join(f'<label class="check inline"><input type="radio" name="{name}" value="{i}"><span>{i}</span></label>' for i in range(1, 6)) + f'</div><p class="hint">{E(lo)} … {E(hi)}</p>'
def f_q(title, inner, roles=None, qid=None, hint="", req=False, hidden=False, name=None):
    a = (f' id="{qid}"' if qid else "") + (f' data-roles="{roles}"' if roles else "") + (' hidden' if (roles or hidden) else "") + (f' data-q="{name}"' if name else "")
    return f'<fieldset class="fq"{a}><legend>{E(title)}{" <b class=req aria-hidden=true>*</b>" if req else ""}</legend>' + (f'<p class="fhint hint">{E(hint)}</p>' if hint else "") + inner + '</fieldset>'
def feedback_page():
    sel = '<option value="">Выберите предмет</option>' + "".join(f'<option value="{E(i["idx"] + " " + clean(i["name"]))}" data-slug="{i["slug"]}">{E(i["idx"])} · {E(clean(i["name"]))}</option>' for i in ORDER)
    roles = "".join(f'<label class="check"><input type="radio" name="role" value="{c}" data-label="{E(l)}"><span>{E(l)}</span></label>' for c, l in ROLES)
    ADULT = "graduate student parent teacher uni other"
    q = [f_q("Кто вы?", f'<div class="fopts">{roles}</div>', req=True, name="role")]
    inner = [f_q(f"Стало ли вам понятнее, куда поступать и чему учат на направлении {DIR_LABEL}?", f_opts("clarity", ["Да", "Скорее да", "Не очень", "Нет"]), req=True, name="clarity"),
             f_q("Что стало понятнее больше всего?", f_opts("clearer", ["Куда можно поступить с моими ЕГЭ", "Сколько нужно баллов", "Чему учат на каждом предмете", "Какая нагрузка", "Как проверяют знания", "Ничего из этого"], "checkbox"), hint="Можно выбрать несколько."),
             f_q("Что осталось непонятным?", '<textarea name="unclear" rows="3" maxlength="500" aria-label="Что осталось непонятным" placeholder="Необязательно. Не пишите личные данные."></textarea>'),
             f_q("Насколько вы доверяете информации на сайте?", f_scale("trust", "1: совсем не доверяю", "5: полностью доверяю")),
             f_q("Что вызывает сомнения?", f_opts("trustwhy", ["Не видно, с чем сверено", "Не указан источник", "Слишком упрощено", "Данные могут устареть", "Другое"], "checkbox"), qid="trustwhy", hidden=True),
             f_q("Чем вы пользовались?", f_opts("used", ["Подбор направления по ЕГЭ", "Пороги баллов", "Список дисциплин", "Страницы дисциплин", "Оценки студентов", "Блок «Стало ли понятнее»"], "checkbox")),
             f_q("Удобно ли пользоваться сайтом?", f_scale("ux", "1: очень неудобно", "5: очень удобно")),
             f_q("Что мешало?", f_opts("uxwhy", ["На телефоне неудобно", "Мелкий шрифт", "Трудно найти нужное", "Медленно загружается", "Непонятная навигация", "Другое"], "checkbox"), qid="uxwhy", hidden=True),
             f_q("Нашли ошибку?", '<label class="check"><input type="checkbox" id="errchk" name="errchk"><span>Хочу сообщить об ошибке в описании предмета</span></label>'
                 f'<div id="errbox" hidden><select name="err_d" aria-label="Предмет">{sel}</select><textarea name="err_text" rows="3" maxlength="800" aria-label="Что неверно" placeholder="Что именно неверно и как должно быть"></textarea></div>'),
             f_q("Контакт для ответа (необязательно)", '<input type="text" name="contact" maxlength="120" placeholder="Почта или Telegram" autocomplete="off" aria-label="Контакт для ответа">'
                 '<label class="check"><input type="checkbox" name="consent"><span>Согласен(на) на обработку контакта, чтобы команда проекта могла ответить</span></label>', roles=ADULT, hint="Нужен только если вы хотите получить ответ. Контакт не публикуется."),
             f_q("Публикация", '<label class="check"><input type="checkbox" name="quote"><span>Можно анонимно процитировать мой комментарий на сайте или в презентации проекта</span></label>')]
    body = f'''<div class="wrap narrow sc">{scene("Анкета · около двух минут", "Обратная связь", "Обязательны два вопроса: кто вы и стало ли вам понятнее.")}
<p class="note" id="fbdemo" hidden role="note"><b>Демонстрационный режим.</b> Приём ответов ещё не подключён, форма ничего не отправляет.</p>
<form id="fbform" class="ff sheet" novalidate><p class="hint">Форма анонимная: мы не спрашиваем имя и не сохраняем IP-адрес. У школьников 8–11 классов контакт не принимается.</p>
{"".join(q)}<div id="rest" hidden>{"".join(inner)}</div><input class="hp fbtrap" type="text" name="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
<p class="err" id="fbmsg" role="status" aria-live="polite"></p><p class="actions"><button class="btn" id="fbsend" type="submit">Отправить</button></p></form></div>'''
    extra = f'<meta name="feedback-url" content="{E(FEEDBACK_URL)}">'
    return page("Обратная связь · TeachMap", "Анонимная анкета: что получилось, что нет", body, scripts=("form.js",), extra_head=extra, css=("forms.css",))

def notfound_page():
    body = ('<div class="wrap narrow sc lost"><p class="big404" aria-hidden="true">404</p><h1 class="scene-h">Страница не найдена</h1>'
            '<p class="lead">Возможно, адрес изменился.</p><p class="cta"><a class="btn" href="index.html">На главную</a><a class="btn-o" href="start.html">Начать подбор</a></p></div>')
    return page("Страница не найдена · TeachMap", "Такой страницы нет", body, noindex=True, css=("forms.css",))

# ---- перенаправления со старых адресов ----
REDIRECTS = {"catalog.html": "disciplines.html", "plan.html": "disciplines.html", "map.html": "start.html", "path.html": "start.html",
             "profile.html": "start.html", "jobs.html": "start.html", "settings.html": "about.html", "roadmap.html": "about.html"}
def redirect_page(to):
    # старые ссылки на предмет (#d=код, #node=код) ведут прямо на страницу предмета; поиск каталога (?q=…) сохраняется
    js = ('var m=/^#(?:d|node)=([a-z0-9-]+)/.exec(location.hash),t=m?"d/"+m[1]+".html":"%s"+(/^\\?q=/.test(location.search)?location.search:"");location.replace(t)' % to)
    return (f'<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Страница переехала · TeachMap</title>'
            f'<meta name="robots" content="noindex"><link rel="canonical" href="{SITE_URL}{to}"><script>{js}</script><meta http-equiv="refresh" content="0;url={to}"></head>'
            f'<body><p>Страница переехала: <a href="{to}">{to}</a></p></body></html>')

def build():
    if OUT.exists(): shutil.rmtree(OUT)
    (OUT / "d").mkdir(parents=True); (OUT / "assets" / "fonts").mkdir(parents=True)
    for f in ASSETS + ("logo-icon.svg", "icons.svg", "art.svg"):
        src = ROOT / "assets" / f
        if not src.exists(): continue
        t = src.read_text(encoding="utf-8")
        (OUT / "assets" / f).write_text(min_css(t) if f.endswith(".css") else min_js(t) if f.endswith(".js") else t, encoding="utf-8")
    for f in ("montserrat-core.woff2", "montserrat-ext.woff2", "OFL-montserrat.txt", "oswald-cyrillic.woff2", "oswald-latin.woff2", "OFL-oswald.txt"): shutil.copy(ROOT / "assets/fonts" / f, OUT / "assets/fonts" / f)
    pages = {"index.html": home_page(), "start.html": start_page(), "disciplines.html": disciplines_page(), "academic-map.html": academic_map_page(), "about.html": about_page(),
             "register.html": register_page(), "reflection.html": reflection_page(), "404.html": notfound_page()}
    if FEEDBACK_URL: pages["feedback.html"] = feedback_page()
    for name, to in REDIRECTS.items(): pages[name] = redirect_page(to)
    for it in ITEMS: pages[f"d/{it['slug']}.html"] = disc_page(it)
    for name, txt in pages.items(): (OUT / name).write_text(txt, encoding="utf-8")
    (OUT / ".nojekyll").write_text("", encoding="utf-8")
    print(f"Готово: {len(pages)} страниц в {OUT}" + (f". Тестовых записей demo: {len(DEMO)} (на сайте — с плашкой «ДЕМО»)" if DEMO else ""))

if __name__ == "__main__":
    build()
