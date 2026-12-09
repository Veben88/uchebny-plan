// Путь школьника из 4 шагов: набор ЕГЭ → направления → пороги баллов → дисциплины.
// Один экран на шаг; состояние в адресе (#s=2&ege=rus,math&d=27.03.01&sc=rus:70) и на устройстве (localStorage).
// Данные (предметы, направления, пороги, совет про колледж) встроены в страницу при сборке (#pd).
(function () {
  'use strict';
  var D; try { D = JSON.parse(document.getElementById('pd').textContent); } catch (e) { return; }
  var $ = function (id) { return document.getElementById(id); };
  var NAME = {}; D.subjects.forEach(function (s) { NAME[s.id] = s.name; });
  var DIRS = {}; D.directions.forEach(function (d) { DIRS[d.code] = d; });
  var KEY = 'tm-path-v1', st = { s: 1, ege: [], d: '', sc: {} }, inPage = 0, first = true;

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function link(href, text, cls) { var a = el('a', cls || '', text); a.href = href; return a; }
  function parse(h) {
    var o = { s: 1, ege: [], d: '', sc: {} };
    String(h || '').replace(/^#/, '').split('&').forEach(function (kv) {
      var p = kv.split('='), k = p[0], v = decodeURIComponent(p[1] || '');
      if (k === 's') o.s = Math.min(4, Math.max(1, parseInt(v, 10) || 1));
      else if (k === 'ege') o.ege = v.split(',').filter(function (x) { return NAME[x]; });
      else if (k === 'd' && DIRS[v]) o.d = v;
      else if (k === 'sc') v.split(',').forEach(function (x) { var q = x.split(':'), n = parseInt(q[1], 10); if (NAME[q[0]] && n >= 0 && n <= 100) o.sc[q[0]] = n; });
    });
    return o;
  }
  function hash(o) {
    var sc = Object.keys(o.sc).filter(function (k) { return o.ege.indexOf(k) >= 0; }).map(function (k) { return k + ':' + o.sc[k]; });
    return '#s=' + o.s + (o.ege.length ? '&ege=' + o.ege.join(',') : '') + (o.d ? '&d=' + o.d : '') + (sc.length ? '&sc=' + sc.join(',') : '');
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify({ ege: st.ege, d: st.d, sc: st.sc, s: st.s })); } catch (e) {}
    var code, reg = document.querySelector('meta[name="tm-reg"]');     // зарегистрированный участник: прогресс и в таблицу (по коду)
    try { code = localStorage.getItem('tm-code'); } catch (e) {}
    if (code && reg && reg.content) try { fetch(reg.content, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'save', code: code, progress: { ege: st.ege, d: st.d, sc: st.sc, s: st.s } }) }); } catch (e) {}
  }
  function go(s) { var o = { s: s, ege: st.ege, d: st.d, sc: st.sc }; inPage++; location.hash = hash(o); }

  // совпадение набора ЕГЭ с требованиями направления: лучший из наборов
  function match(d) {
    var best = null;
    (d.ege_required || []).forEach(function (set) {
      var miss = (set.required || []).filter(function (x) { return st.ege.indexOf(x) < 0; });
      var have = (set.choice || []).filter(function (x) { return st.ege.indexOf(x) >= 0; });
      var short = set.choice && set.choice.length ? Math.max(0, (set.choose || 1) - have.length) : 0;
      var r = { set: set, miss: miss, have: have, short: short, ok: !miss.length && !short };
      if (!best || (r.ok && !best.ok) || (r.miss.length + r.short < best.miss.length + best.short)) best = r;
    });
    return best || { set: { required: [], choice: [] }, miss: [], have: [], short: 0, ok: true };
  }
  function names(ids) { return ids.map(function (x) { return NAME[x]; }).join(', '); }
  function demo(rec) { return rec && rec.status === 'demo' ? el('span', 'demo', 'ДЕМО: не настоящие данные') : null; }

  function step1() {
    [].forEach.call(document.querySelectorAll('input[name="ege"]'), function (c) { c.checked = st.ege.indexOf(c.value) >= 0; });
  }
  function step2() {
    var box = $('dirs'); box.textContent = '';
    var list = D.directions.map(function (d) { return { d: d, m: match(d) }; });
    list.sort(function (a, b) { return (b.m.ok - a.m.ok) || (a.m.miss.length + a.m.short - b.m.miss.length - b.m.short); });
    list.forEach(function (x) {
      var d = x.d, m = x.m, c = el('div', 'dir'), h = el('h2', '', d.name);
      var dm = demo(d); if (dm) h.appendChild(dm);
      c.appendChild(h); c.appendChild(el('p', 'code', d.code + ' · ' + d.institute)); c.appendChild(el('p', '', d.short));
      var need = [];
      if (m.miss.length) need.push(names(m.miss));
      if (m.short) need.push((m.set.choose > 1 ? m.set.choose + ' из: ' : 'один из: ') + names(m.set.choice));
      c.appendChild(el('p', 'fit' + (m.ok ? '' : ' no'), m.ok ? 'Твой набор ЕГЭ подходит' : 'Не хватает: ' + need.join('; ')));
      var req = names(m.set.required || []) + (m.set.choice && m.set.choice.length ? ' и ' + (m.set.choose > 1 ? m.set.choose + ' из: ' : 'один из: ') + names(m.set.choice) : '');
      c.appendChild(el('p', 'muted', 'Нужны ЕГЭ: ' + req));
      var b = el('button', m.ok ? 'btn' : 'btn-o', 'Пороги и дисциплины'); b.type = 'button';
      b.setAttribute('aria-label', 'Пороги и дисциплины: ' + d.name);
      b.addEventListener('click', function () { st.d = d.code; TM.ev('step2', { d: d.code }); go(3); });
      c.appendChild(b); box.appendChild(c);
    });
  }
  function thr(code) {
    var t = D.thresholds.filter(function (x) { return x.code === code; });
    t.sort(function (a, b) { return b.year - a.year; }); return t[0];
  }
  function step3() {
    var box = $('thr'); box.textContent = '';
    var d = DIRS[st.d], m = match(d), t = thr(d.code);
    var h = el('h2', '', d.code + ' «' + d.name + '»'); h.style.marginTop = '0'; box.appendChild(h);
    if (!m.ok) box.appendChild(el('p', 'note', 'Твой набор ЕГЭ пока не подходит к этому направлению. Пороги — для справки.'));
    var subj = (m.set.required || []).concat(m.have.length ? m.have : (m.set.choice || []).slice(0, m.set.choose || 1));
    var sc = el('div', 'scores'), p = el('p', 'hint', 'Введи свои баллы (можно примерные) — сравним с порогами.');
    box.appendChild(p);
    subj.forEach(function (id) {
      var l = el('label', '', NAME[id]), i = el('input'); i.type = 'number'; i.min = 0; i.max = 100; i.inputMode = 'numeric'; i.name = 'sc-' + id;
      if (st.sc[id] != null) i.value = st.sc[id];
      i.addEventListener('input', function () {
        var n = parseInt(i.value, 10); if (n >= 0 && n <= 100) st.sc[id] = n; else delete st.sc[id];
        if (st.ege.indexOf(id) < 0 && st.sc[id] != null) st.ege.push(id);
        try { history.replaceState(history.state, '', hash(st)); } catch (e) {} save(); rows();
      });
      l.appendChild(i); sc.appendChild(l);
    });
    box.appendChild(sc);
    var out = el('div'); box.appendChild(out);
    function sum() {
      var req = (m.set.required || []), ch = (m.set.choice || []).map(function (x) { return st.sc[x]; }).filter(function (v) { return v != null; }).sort(function (a, b) { return b - a; });
      if (req.some(function (x) { return st.sc[x] == null; }) || ch.length < (m.set.choice && m.set.choice.length ? (m.set.choose || 1) : 0)) return null;
      return req.reduce(function (s, x) { return s + st.sc[x]; }, 0) + ch.slice(0, m.set.choose || 0).reduce(function (s, v) { return s + v; }, 0);
    }
    function rows() {
      out.textContent = '';
      var S = sum();
      out.appendChild(el('p', 'fit', S == null ? 'Твоя сумма появится, когда введёшь баллы по всем предметам.' : 'Твоя сумма: ' + S + ' баллов'));
      if (!t) { out.appendChild(el('p', 'note', 'Пороги для этого направления ещё не получены от приёмной комиссии.')); return; }
      var wrap = el('div', 'trows'), MAX = 300, low = null;
      [['budget', 'Бюджет', 'бесплатное обучение за счёт государства'], ['target', 'Целевое обучение', 'по договору с предприятием, которое потом берёт на работу'], ['paid', 'Платное обучение', 'по договору об оплате']].forEach(function (r) {
        var need = t[r[0]]; if (need == null) return;
        if (low == null || need < low) low = need;
        var row = el('div', 'trow'), hh = el('h3', '', r[1]);
        row.appendChild(hh); row.appendChild(el('p', 'muted', r[2]));
        row.appendChild(el('p', '', 'Нужно баллов: ' + need + (S == null ? '' : ' · у тебя: ' + S + (S >= need ? ' — хватает' : ' — не хватает ' + (need - S)))));
        var bar = el('div', 'scale-bar'); bar.setAttribute('role', 'img');
        bar.setAttribute('aria-label', 'Шкала до ' + MAX + ': нужно ' + need + (S == null ? '' : ', у тебя ' + S));
        if (S != null) { var f = el('b'); f.style.width = Math.min(100, S / MAX * 100) + '%'; bar.appendChild(f); }
        var mk = el('i'); mk.style.left = 'calc(' + Math.min(100, need / MAX * 100) + '% - 2px)'; bar.appendChild(mk);
        row.appendChild(bar); wrap.appendChild(row);
      });
      out.appendChild(wrap);
      var src = el('p', 'muted', 'Год набора: ' + t.year + '. ');
      if (t.source_url) src.appendChild(link(t.source_url, 'Правила приёма (официальный источник)')); else src.appendChild(document.createTextNode('Официальный источник ещё не получен.'));
      var dm = demo(t); if (dm) src.appendChild(dm);
      out.appendChild(src);
      out.appendChild(el('p', 'note', 'Ориентир. Официальные значения определяет приёмная комиссия.'));
      if (S != null && low != null && S < low) out.appendChild(college());
    }
    rows();
    if (d.code === D.cards_dir && D.jobs.length) {
      var det = el('details'), sm = el('summary', '', 'Кем можно работать'); det.appendChild(sm);
      var ul = el('ul'); D.jobs.forEach(function (j) { var li = el('li'); li.appendChild(el('b', '', j.t + ': ')); li.appendChild(document.createTextNode(j.d)); ul.appendChild(li); });
      det.appendChild(ul); det.appendChild(el('p', 'muted', 'Это ' + D.jobs_note + ', а не гарантия трудоустройства.')); box.appendChild(det);
    }
  }
  function college() {
    var c = D.colleges || {}, b = el('section', 'college'); b.setAttribute('aria-labelledby', 'colh');
    var h = el('h2', '', (c.title || 'Если баллов не хватает') + ': попробуй колледж'); h.id = 'colh'; b.appendChild(h);
    b.appendChild(el('p', '', c.text || ''));
    (c.links || []).forEach(function (l) { var p = el('p'); p.appendChild(link(l.url, l.title)); b.appendChild(p); });
    if (!(c.links || []).length) b.appendChild(el('p', 'muted', 'Ссылки на официальные источники появятся после получения данных от приёмной комиссии.'));
    var dm = demo(c); if (dm) b.appendChild(dm);
    return b;
  }
  function step4() {
    var box = $('cards'); box.textContent = '';
    var d = DIRS[st.d];
    box.appendChild(el('h2', '', d.code + ' «' + d.name + '»'));
    if (d.has_cards) {
      box.appendChild(el('p', '', 'Все дисциплины направления простым языком: что изучают, какая нагрузка и что говорят студенты.'));
      var p = el('p', 'actions'), a = link('disciplines.html', 'Открыть дисциплины', 'btn'); p.appendChild(a); box.appendChild(p);
      if (D.samples.length) {
        box.appendChild(el('p', 'fit', 'Например:'));
        var ul = el('ul', 'dlist');
        D.samples.forEach(function (s) { var li = el('li'), x = link('d/' + s.s + '.html', ''); x.appendChild(el('b', '', s.t)); if (s.b) x.appendChild(el('span', '', s.b)); li.appendChild(x); ul.appendChild(li); });
        box.appendChild(ul);
      }
      box.addEventListener('click', function (e) { if (e.target.closest('a')) TM.ev('step4', { d: d.code }); });
    } else {
      box.appendChild(el('p', 'note', 'Карточки дисциплин этого направления появятся позже.'));
      var b = el('button', 'btn-o', 'Посмотреть другие направления'); b.type = 'button'; b.addEventListener('click', function () { go(2); }); box.appendChild(b);
    }
  }
  function render() {
    var o = parse(location.hash);
    if (!location.hash && first) { try { var sv = JSON.parse(localStorage.getItem(KEY) || 'null'); if (sv) { o = parse(hash({ s: 1, ege: sv.ege || [], d: sv.d || '', sc: sv.sc || {} })); } } catch (e) {} }
    st = o;
    if (st.s >= 2 && !st.ege.length) st.s = 1;
    if (st.s >= 3 && !st.d) st.s = 2;
    [1, 2, 3, 4].forEach(function (k) { $('s' + k).hidden = k !== st.s; });
    $('prog').textContent = 'Шаг ' + st.s + ' из 4';
    [null, step1, step2, step3, step4][st.s]();
    save();
    if (!first) { var h = $('h' + st.s); if (h) h.focus(); window.scrollTo(0, 0); }
    first = false;
  }
  document.addEventListener('click', function (e) {
    var g = e.target.closest('[data-go]'), b = e.target.closest('[data-back]');
    if (g) {
      var to = +g.getAttribute('data-go');
      if (to === 2) {
        st.ege = [].filter.call(document.querySelectorAll('input[name="ege"]'), function (c) { return c.checked; }).map(function (c) { return c.value; });
        $('e1').hidden = !!st.ege.length; if (!st.ege.length) { $('e1').focus && $('e1').scrollIntoView(); return; }
        TM.ev('step1', { n: st.ege.length });
      }
      if (to === 4) TM.ev('step3', { d: st.d });
      go(to);
    } else if (b) {
      if (inPage > 0) { inPage--; history.back(); } else go(Math.max(1, st.s - 1));
    }
  });
  window.addEventListener('hashchange', render);
  render();
})();
