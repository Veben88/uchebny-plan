// Путь школьника — «миссия» из 4 этапов: предметы ЕГЭ → направления → проходные баллы → дисциплины.
// Один экран на этап; состояние в адресе (#s=2&ege=rus,math&d=27.03.01&sc=rus:70) и на устройстве (localStorage tm-path-v1).
// Данные (предметы, направления, пороги, совет про колледж) встроены в страницу при сборке (#pd). Пороги не вычисляются и не дополняются.
(function () {
  'use strict';
  var D; try { D = JSON.parse(document.getElementById('pd').textContent); } catch (e) { return; }
  var $ = function (id) { return document.getElementById(id); };
  var NAME = {}; D.subjects.forEach(function (s) { NAME[s.id] = s.name; });
  var DIRS = {}; D.directions.forEach(function (d) { DIRS[d.code] = d; });
  var STEPS = ['Предметы ЕГЭ', 'Направления', 'Баллы', 'Дисциплины'];
  var KEY = 'tm-path-v1', st = { s: 1, ege: [], d: '', sc: {} }, first = true, shown = 0;
  var ev = function (n, x) { if (window.TM) TM.ev(n, x); };

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function link(href, text, cls) { var a = el('a', cls || '', text); a.href = href; return a; }
  function btnLabel(b, t) { b.textContent = ''; b.appendChild(el('span', '', t)); return b; }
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
  function go(s) { location.hash = hash({ s: s, ege: st.ege, d: st.d, sc: st.sc }); }
  function checked() { return [].filter.call(document.querySelectorAll('input[name="ege"]'), function (c) { return c.checked; }).map(function (c) { return c.value; }); }

  // совпадение набора ЕГЭ с требованиями направления: лучший из наборов
  function match(d, selection) {
    selection = selection || st.ege;
    var best = null;
    (d.ege_required || []).forEach(function (set) {
      var miss = (set.required || []).filter(function (x) { return selection.indexOf(x) < 0; });
      var have = (set.choice || []).filter(function (x) { return selection.indexOf(x) >= 0; });
      var short = set.choice && set.choice.length ? Math.max(0, (set.choose || 1) - have.length) : 0;
      var r = { set: set, miss: miss, have: have, short: short, ok: !miss.length && !short };
      if (!best || (r.ok && !best.ok) || (r.miss.length + r.short < best.miss.length + best.short)) best = r;
    });
    return best || { set: { required: [], choice: [] }, miss: [], have: [], short: 0, ok: true };
  }
  function names(ids) { return ids.map(function (x) { return NAME[x]; }).join(', '); }
  function choiceText(set) { return (set.choose > 1 ? set.choose + ' из: ' : 'один из: ') + names(set.choice); }
  function demo(rec) { return rec && rec.status === 'demo' ? el('span', 'demo', 'Демо: не настоящие данные') : null; }
  function thr(code) {
    var t = D.thresholds.filter(function (x) { return x.code === code; });
    t.sort(function (a, b) { return b.year - a.year; }); return t[0];
  }

  // ---- этап 1: плитки предметов, счётчик выбранных ----
  function count() {
    var selected = checked();
    $('cnt').lastChild.textContent = selected.length;
    var results = D.directions.filter(function (d) { return match(d, selected).ok; });
    var demo = D.directions.some(function (d) { return d.status === 'demo'; });
    $('matches').hidden = !selected.length;
    $('matches').textContent = (demo ? 'ДЕМО · ' : '') + 'Совпадений — ' + results.length + ' из ' + D.directions.length;
  }
  function step1() { [].forEach.call(document.querySelectorAll('input[name="ege"]'), function (c) { c.checked = st.ege.indexOf(c.value) >= 0; }); count(); }
  document.addEventListener('change', function (e) { if (e.target.name === 'ege') { count(); $('e1').hidden = true; } });

  // ---- этап 2: направления-«цели» и «Твой набор» ----
  function step2() {
    var box = $('dirs'); box.textContent = '';
    var list = D.directions.map(function (d) { return { d: d, m: match(d) }; });
    list.sort(function (a, b) { return (b.m.ok - a.m.ok) || (a.m.miss.length + a.m.short - b.m.miss.length - b.m.short); });
    var q = null;
    if (list.length >= 4) {                                   // поиск — когда направлений достаточно много
      var lb = el('label', 'field dsearch', 'Найти направление'); q = el('input'); q.type = 'search'; q.placeholder = 'Код или название'; lb.appendChild(q); box.appendChild(lb);
    }
    var ol = el('ol', 'targets anim'); box.appendChild(ol);
    list.forEach(function (x) {
      var d = x.d, m = x.m, t = thr(d.code), li = el('li', 'target' + (m.ok ? '' : ' dim'));
      li.setAttribute('data-q', (d.code + ' ' + d.name).toLowerCase());
      li.appendChild(el('span', 'tag red code', d.code));
      var p = el('div', 'paper'); li.appendChild(p);
      p.appendChild(el('h3', '', d.name)); p.appendChild(el('p', 'muted', d.short));
      var need = [];
      if (m.miss.length) need.push(names(m.miss));
      if (m.short) need.push(choiceText(m.set));
      p.appendChild(el('p', 'fit' + (m.ok ? '' : ' no'), m.ok ? 'Твой набор ЕГЭ подходит' : 'Не хватает: ' + need.join('; ')));
      p.appendChild(el('p', 'muted', 'Нужны ЕГЭ: ' + names(m.set.required || []) + (m.set.choice && m.set.choice.length ? ' и ' + choiceText(m.set) : '')));
      if (t) {
        var dl = el('dl', 'facts');
        [['Бюджет', t.budget], ['Целевое', t.target], ['Платное', t.paid], ['Год', t.year]].forEach(function (f) {
          if (f[1] == null) return; var dv = el('div'); dv.appendChild(el('dt', '', f[0])); dv.appendChild(el('dd', '', String(f[1]))); dl.appendChild(dv);
        });
        p.appendChild(dl);
      }
      var dm = demo(d) || demo(t); if (dm) { var pp = el('p'); pp.appendChild(dm); p.appendChild(pp); }
      var a = el('p', 'actions'), b = btnLabel(el('button', 'btn sm'), 'Баллы и дисциплины →'); b.type = 'button';
      b.setAttribute('aria-label', 'Баллы и дисциплины: ' + d.name);
      b.addEventListener('click', function () { st.d = d.code; ev('step2', { d: d.code }); go(3); });
      a.appendChild(b); p.appendChild(a); ol.appendChild(li);
    });
    if (q) q.addEventListener('input', function () { var v = q.value.toLowerCase().trim(); [].forEach.call(ol.children, function (li) { li.hidden = v && li.getAttribute('data-q').indexOf(v) < 0; }); });
    var ld = $('load'); ld.textContent = '';
    ld.appendChild(el('h3', '', 'Твой набор'));
    var ul = el('ul'); st.ege.forEach(function (x) { ul.appendChild(el('li', '', NAME[x])); }); ld.appendChild(ul);
    var ch = el('button', 'back', '← Изменить предметы'); ch.type = 'button'; ch.addEventListener('click', function () { go(1); }); ld.appendChild(ch);
  }

  // ---- этап 3: три крупных числа порогов ----
  function step3() {
    var box = $('thr'); box.textContent = '';
    var d = DIRS[st.d], m = match(d), t = thr(d.code);
    box.appendChild(el('p', 'dir-name', d.code + ' «' + d.name + '»'));
    if (!m.ok) box.appendChild(el('p', 'note', 'Твой набор ЕГЭ пока не подходит к этому направлению. Пороги — для справки.'));
    var subj = (m.set.required || []).concat(m.have.length ? m.have : (m.set.choice || []).slice(0, m.set.choose || 1));
    var row = el('div', 'scores-in'), sumP = el('p', 'sum');
    subj.forEach(function (id) {
      var l = el('label', '', NAME[id]), i = el('input'); i.type = 'number'; i.min = 0; i.max = 100; i.inputMode = 'numeric'; i.name = 'sc-' + id;
      if (st.sc[id] != null) i.value = st.sc[id];
      i.addEventListener('input', function () {
        var n = parseInt(i.value, 10); if (n >= 0 && n <= 100) st.sc[id] = n; else delete st.sc[id];
        if (st.ege.indexOf(id) < 0 && st.sc[id] != null) st.ege.push(id);
        try { history.replaceState(history.state, '', hash(st)); } catch (e) {} save(); draw();
      });
      l.appendChild(i); row.appendChild(l);
    });
    row.appendChild(sumP); box.appendChild(row);
    var out = el('div'); box.appendChild(out);
    function sum() {
      var req = (m.set.required || []), ch = (m.set.choice || []).map(function (x) { return st.sc[x]; }).filter(function (v) { return v != null; }).sort(function (a, b) { return b - a; });
      if (req.some(function (x) { return st.sc[x] == null; }) || ch.length < (m.set.choice && m.set.choice.length ? (m.set.choose || 1) : 0)) return null;
      return req.reduce(function (s, x) { return s + st.sc[x]; }, 0) + ch.slice(0, m.set.choose || 0).reduce(function (s, v) { return s + v; }, 0);
    }
    var firstDraw = true;
    function draw() {
      var S = sum();
      sumP.textContent = ''; sumP.appendChild(document.createTextNode('Сумма '));
      if (S == null) sumP.appendChild(el('small', '', 'появится, когда введёшь баллы по всем предметам')); else sumP.appendChild(el('b', '', String(S)));
      out.textContent = '';
      if (!t) { out.appendChild(el('p', 'note', 'Пороги для этого направления ещё не получены от приёмной комиссии.')); return; }
      var big = el('div', 'big3' + (firstDraw ? ' anim' : '')), MAX = 300, low = null;
      [['budget', 'Бюджет', 'бесплатное обучение за счёт государства'], ['target', 'Целевое', 'по договору с предприятием, которое потом берёт на работу'], ['paid', 'Платное', 'по договору об оплате']].forEach(function (r) {
        var need = t[r[0]]; if (need == null) return;
        if (low == null || need < low) low = need;
        var c = el('div', 'big'), top = el('div');
        top.appendChild(el('h3', 'lbl', r[1])); top.appendChild(el('p', 'what', r[2])); c.appendChild(top);
        var n = el('p', 'num', String(need)); n.appendChild(el('small', '', 'баллов')); c.appendChild(n);
        var bt = el('div');
        bt.appendChild(el('p', 'you', S == null ? 'Нужно баллов: ' + need : 'Ты: ' + S + (S >= need ? ' — хватает' : ' — не хватает ' + (need - S))));
        var g = el('div', 'gauge'); g.setAttribute('role', 'img'); g.setAttribute('aria-label', 'Шкала до ' + MAX + ': нужно ' + need + (S == null ? '' : ', у тебя ' + S));
        if (S != null) { var f = el('b'); f.style.width = Math.min(100, S / MAX * 100) + '%'; g.appendChild(f); }
        var mk = el('i'); mk.style.left = 'calc(' + Math.min(100, need / MAX * 100) + '% - 2px)'; g.appendChild(mk);
        bt.appendChild(g); c.appendChild(bt); big.appendChild(c);
      });
      out.appendChild(big); firstDraw = false;
      var src = el('p', 'src'); src.appendChild(el('span', '', 'Год набора: ' + t.year));
      if (t.source_url) src.appendChild(link(t.source_url, 'Правила приёма — официальный источник')); else src.appendChild(el('span', '', 'Официальный источник ещё не получен'));
      var dm = demo(t); if (dm) src.appendChild(dm);
      out.appendChild(src);
      if (S != null && low != null && S < low && D.colleges && D.colleges.text) out.appendChild(college());
      out.appendChild(el('p', 'note', 'Ориентир. Официальные значения определяет приёмная комиссия.'));
    }
    draw();
    if (d.code === D.cards_dir && D.jobs.length) {
      var det = el('details', 'jobs'); det.appendChild(el('summary', '', 'Кем можно работать'));
      var ul = el('ul'); D.jobs.forEach(function (j) { var li = el('li'); li.appendChild(el('b', '', j.t + ': ')); li.appendChild(document.createTextNode(j.d)); ul.appendChild(li); });
      det.appendChild(ul); det.appendChild(el('p', 'muted', 'Это ' + D.jobs_note + ', а не гарантия трудоустройства.')); box.appendChild(det);
    }
  }
  function college() {
    var c = D.colleges, b = el('section', 'planb'); b.setAttribute('aria-labelledby', 'colh');
    b.appendChild(el('p', 'hd', 'План Б'));
    var h = el('h3', '', (c.title || 'Если баллов не хватает') + ': попробуй колледж'); h.id = 'colh'; b.appendChild(h);
    b.appendChild(el('p', '', c.text));
    (c.links || []).forEach(function (l) { var p = el('p'); p.appendChild(link(l.url, l.title)); b.appendChild(p); });
    if (!(c.links || []).length) b.appendChild(el('p', 'muted', 'Ссылки на официальные источники появятся после получения данных от приёмной комиссии.'));
    var dm = demo(c); if (dm) { var p = el('p'); p.appendChild(dm); b.appendChild(p); }
    return b;
  }

  // ---- этап 4: дисциплины направления ----
  function step4() {
    var box = $('cards'); box.textContent = '';
    var d = DIRS[st.d];
    box.appendChild(el('p', 'dir-name', d.code + ' «' + d.name + '»'));
    if (d.has_cards) {
      box.appendChild(el('p', 'lead', 'Все дисциплины направления простым языком: что изучают, какая нагрузка и что говорят студенты.'));
      var p = el('p', 'actions'); p.appendChild(btnLabel(link('disciplines.html', '', 'btn'), 'Открыть дисциплины →')); box.appendChild(p);
      if (D.samples.length) {
        var ul = el('ul', 'samples anim');
        D.samples.forEach(function (s) { var li = el('li'), x = link('d/' + s.s + '.html', ''); x.appendChild(el('b', '', s.t)); if (s.b) x.appendChild(el('span', '', s.b)); li.appendChild(x); ul.appendChild(li); });
        box.appendChild(el('h3', 'kicker', 'Например')); box.appendChild(ul);
      }
      box.addEventListener('click', function (e) { if (e.target.closest('a')) ev('step4', { d: d.code }); });
    } else {
      box.appendChild(el('p', 'note', 'Карточки дисциплин этого направления появятся позже.'));
      var b = el('button', 'btn-o', 'Другие направления'); b.type = 'button'; b.addEventListener('click', function () { go(2); }); box.appendChild(b);
    }
  }

  // ---- нижняя панель: «Назад», счётчик, продолжение ----
  var next = $('next');
  function bar() {
    if (st.s !== 1) $('matches').hidden = true;
    $('cnt').hidden = st.s !== 1;
    next.hidden = !(st.s === 1 || st.s === 3);
    btnLabel(next, st.s === 1 ? 'Направления →' : 'Чему там учат →');
  }
  next.addEventListener('click', function () {
    if (st.s === 1) {
      st.ege = checked();
      if (!st.ege.length) { $('e1').hidden = false; $('e1').scrollIntoView({ block: 'center' }); return; }
      ev('step1', { n: st.ege.length }); go(2);
    } else if (st.s === 3) { ev('step3', { d: st.d }); go(4); }
  });
  document.addEventListener('click', function (e) {
    if (!e.target.closest('[data-back]')) return;
    if (st.s === 1) { location.href = 'index.html'; return; }
    go(st.s - 1);                                   // «Назад» — всегда на предыдущий этап; браузерная «Назад» ходит по истории
  });

  $('steps').addEventListener('click', function (event) {
    var button = event.target.closest('button');
    if (button && !button.disabled) go(Number(button.dataset.step));
  });
  function render() {
    var o = parse(location.hash);
    if (!location.hash && first) { try { var sv = JSON.parse(localStorage.getItem(KEY) || 'null'); if (sv) o = parse(hash({ s: 1, ege: sv.ege || [], d: sv.d || '', sc: sv.sc || {} })); } catch (e) {} }
    st = o;
    if (st.s >= 2 && !st.ege.length) st.s = 1;
    if (st.s >= 3 && !st.d) st.s = 2;
    var changed = shown !== st.s;
    [1, 2, 3, 4].forEach(function (k) { var sc = $('s' + k); sc.hidden = k !== st.s; sc.classList.toggle('enter', k === st.s && changed && !first); });
    [].forEach.call($('steps').children, function (li, i) {
      var button = li.querySelector('button');
      button.disabled = i + 1 >= st.s;
      li.className = i + 1 < st.s ? 'done' : i + 1 === st.s ? 'now' : '';
      if (i + 1 === st.s) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
    });
    $('prog').textContent = 'Этап 0' + st.s + ' / 04 · ' + STEPS[st.s - 1];
    [null, step1, step2, step3, step4][st.s]();
    bar(); save();
    if (!first && changed) { var h = $('h' + st.s); if (h) h.focus({ preventScroll: true }); window.scrollTo(0, 0); }
    shown = st.s; first = false;
  }
  window.addEventListener('hashchange', render);
  render();
})();
