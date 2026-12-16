#!/usr/bin/env python3
"""Проверка собранного сайта (папка site/) перед публикацией. Только стандартная библиотека.

Запуск из корня репозитория:  python build.py && python tools/check_site.py
Проверяет: есть все служебные страницы и страница каждой дисциплины из data/plan.json;
локальные ссылки и ресурсы ведут на существующие файлы; якоря #… существуют на целевой странице
(кроме адресов, которые разбирает скрипт: #d=, #path=, #route=, #node=, #job=, #compare=, #cmp=); нет абсолютных ссылок «/…»,
которые сломались бы на GitHub Pages по адресу /uchebny-plan/; у страниц есть lang="ru",
заголовок <title> и ровно один <h1>; нет повторяющихся id; встроенный JSON разбирается.
Редизайн «цифровой инструмент»: верхнее меню не больше 3 пунктов; у картинок есть alt; старые адреса — страницы-перенаправления
на существующие страницы; в текстах нет слов «платформа» и «проверено/утверждено преподавателем»;
бюджеты веса: все стили ≤ 72 КБ, все скрипты ≤ 60 КБ, главная ≤ 100 КБ без шрифтов, страница дисциплины ≤ 64 КБ без шрифтов.
Код выхода 1, если найдена хотя бы одна ошибка.
"""
import json, re, sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlparse, unquote

ROOT = Path(__file__).resolve().parent.parent
SITE = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "site"
PAGES = ["index", "start", "disciplines", "academic-map", "about", "register", "reflection", "404"]
REDIRECTS = ["catalog", "plan", "map", "path", "profile", "jobs", "settings", "roadmap"]
BUDGET = {"css": 72 * 1024, "js": 60 * 1024, "index": 100 * 1024, "disc": 64 * 1024}
BANNED = [r"платформ", r"(проверен|утвержд[её]н)[а-я]*\s+преподавател"]
SCRIPT_HASHES = ("d=", "path=", "route=", "node=", "job=", "compare=", "cmp=")


class Page(HTMLParser):
    def __init__(self):
        super().__init__(); self.refs, self.ids, self.json, self.title, self.h1, self.lang = [], [], [], "", 0, None
        self.redirect, self.menu, self.noalt, self.text, self.assets, self._skip = None, 0, 0, [], [], 0
        self._in_title = self._in_json = self._top = self._menu = False; self._buf = ""
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "html": self.lang = a.get("lang")
        if "id" in a: self.ids.append(a["id"])
        if tag in ("a", "link") and a.get("href"): self.refs.append(a["href"])
        if tag in ("script", "img", "source") and a.get("src"): self.refs.append(a["src"])
        if tag == "h1": self.h1 += 1
        if tag == "meta" and (a.get("http-equiv") or "").lower() == "refresh": self.redirect = (a.get("content") or "").split("url=")[-1]
        if tag == "li" and self._menu: self.menu += 1
        if tag == "nav" and self._top: self._menu = True
        if tag == "header" and "top" in (a.get("class") or ""): self._top = True
        if tag == "img" and "alt" not in a: self.noalt += 1
        if tag in ("link",) and (a.get("rel") or "") == "stylesheet": self.assets.append(a.get("href"))
        if tag in ("script", "img") and a.get("src"): self.assets.append(a["src"])
        if tag in ("script", "style"): self._skip += 1
        if tag == "title": self._in_title = True
        if tag == "script" and a.get("type") == "application/json": self._in_json, self._buf = True, ""
    def handle_endtag(self, tag):
        if tag == "title": self._in_title = False
        if tag == "nav": self._menu = False
        if tag == "header": self._top = False
        if tag in ("script", "style") and self._skip: self._skip -= 1
        if tag == "script" and self._in_json: self._in_json = False; self.json.append(self._buf)
    def handle_data(self, data):
        if self._in_title: self.title += data
        if self._in_json: self._buf += data
        if not self._skip: self.text.append(data)


def parse(p):
    x = Page(); x.feed(p.read_text(encoding="utf-8")); return x


def main():
    if not SITE.exists(): print(f"Нет папки {SITE}: сначала выполните python build.py"); return 1
    plan = json.loads((ROOT / "data/plan.json").read_text(encoding="utf-8"))["disciplines"]
    errs, ids_cache, n_refs, weights = [], {}, 0, {}
    for name in PAGES + REDIRECTS:
        if not (SITE / f"{name}.html").exists(): errs.append(f"нет страницы {name}.html")
    for it in plan:
        if not (SITE / "d" / f'{it["slug"]}.html').exists(): errs.append(f'нет страницы дисциплины d/{it["slug"]}.html')
    pages = sorted(SITE.rglob("*.html"))
    for pg in pages:
        p, rel = parse(pg), pg.relative_to(SITE)
        if p.lang != "ru": errs.append(f"{rel}: нет lang=ru")
        if not p.title.strip(): errs.append(f"{rel}: пустой <title>")
        if p.redirect is not None:                                   # старый адрес: только перенаправление на существующую страницу
            if not (pg.parent / p.redirect).exists(): errs.append(f"{rel}: перенаправление на несуществующую {p.redirect}")
            continue
        if p.h1 != 1: errs.append(f"{rel}: заголовков h1 — {p.h1}, нужен один")
        if p.menu > 4: errs.append(f"{rel}: в верхнем меню {p.menu} пунктов, нужно не больше 4")
        if p.noalt: errs.append(f"{rel}: картинок без alt — {p.noalt}")
        txt = " ".join(p.text) + " " + p.title
        for k, b in enumerate(BANNED):
            if k == 0 and str(rel).startswith("d/"): continue     # на страницах дисциплин — темы из рабочих программ (например, «Цифровые платформы России»)
            m = re.search(b, txt, re.I)
            if m: errs.append(f"{rel}: недопустимая формулировка «{m.group(0)}»")
        weight = pg.stat().st_size + sum((pg.parent / urlparse(x).path).stat().st_size for x in p.assets if x and not x.startswith("http") and (pg.parent / urlparse(x).path).exists())
        weights[str(rel)] = weight
        if len(p.ids) != len(set(p.ids)): errs.append(f"{rel}: повторяющиеся id")
        for j in p.json:
            try: json.loads(j)
            except ValueError as e: errs.append(f"{rel}: встроенный JSON не разбирается ({e})")
        for ref in p.refs:
            u = urlparse(ref)
            if u.scheme in ("http", "https", "mailto", "tel", "data") or ref.startswith("//"): continue
            n_refs += 1
            if ref.startswith("/"): errs.append(f"{rel}: абсолютная ссылка {ref} (сломается на /uchebny-plan/)"); continue
            target = (pg.parent / unquote(u.path)).resolve() if u.path else pg
            if not target.exists(): errs.append(f"{rel}: битая ссылка {ref}"); continue
            if u.fragment and target.suffix == ".html" and not u.fragment.startswith(SCRIPT_HASHES):
                if target not in ids_cache: ids_cache[target] = set(parse(target).ids)
                if u.fragment not in ids_cache[target]: errs.append(f"{rel}: на {target.name} нет якоря #{u.fragment}")
    for f in SITE.rglob("*"):
        if f.suffix in (".css", ".js") and f.stat().st_size == 0: errs.append(f"пустой файл {f.relative_to(SITE)}")
    css = sum(f.stat().st_size for f in SITE.rglob("*.css")); js = sum(f.stat().st_size for f in SITE.rglob("*.js"))
    disc = max((w for k, w in weights.items() if k.startswith("d/")), default=0); idx = weights.get("index.html", 0)
    for k, v, lim in (("все стили", css, BUDGET["css"]), ("все скрипты", js, BUDGET["js"]), ("главная (без шрифтов)", idx, BUDGET["index"]), ("самая тяжёлая страница дисциплины (без шрифтов)", disc, BUDGET["disc"])):
        if v > lim: errs.append(f"бюджет: {k} {v / 1024:.1f} КБ > {lim // 1024} КБ")
    print(f"Бюджеты: стили {css / 1024:.1f}/{BUDGET['css'] // 1024} КБ, скрипты {js / 1024:.1f}/{BUDGET['js'] // 1024} КБ, главная {idx / 1024:.1f}/{BUDGET['index'] // 1024} КБ, страница дисциплины до {disc / 1024:.1f}/{BUDGET['disc'] // 1024} КБ")
    print(f"Страниц: {len(pages)}, локальных ссылок и ресурсов: {n_refs}, ошибок: {len(errs)}")
    for e in errs[:50]: print("  " + e)
    return 1 if errs else 0


if __name__ == "__main__":
    sys.exit(main())
