// Каталог дисциплин: поиск, вкладки семестров, тип дисциплины, флажок «есть курсовая»; пустые семестры скрываются.
// Состояние — в адресе (?q=&sem=&type=&kr=1).
(function () {
  'use strict';
  var q = document.getElementById('q'), ty = document.getElementById('ty'), kr = document.getElementById('kr'), cnt = document.getElementById('cnt'), none = document.getElementById('none');
  if (!q) return;
  var rows = [].slice.call(document.querySelectorAll('#dl .drow')), groups = [].slice.call(document.querySelectorAll('#dl .sem')), tabs = [].slice.call(document.querySelectorAll('.tab')), sem = '';
  var u = new URLSearchParams(location.search);
  q.value = u.get('q') || ''; sem = u.get('sem') || ''; kr.checked = u.get('kr') === '1';
  if (u.get('type') && [].some.call(ty.options, function (o) { return o.value === u.get('type'); })) ty.value = u.get('type');
  var extra = document.getElementById('toggle-extra');
  extra.onclick = function () {
    extra.setAttribute('aria-expanded', String(extra.getAttribute('aria-expanded') !== 'true'));
  };
  function norm(s) { return s.toLowerCase().replace(/ё/g, 'е').trim(); }
  function apply(push) {
    var t = norm(q.value), n = 0;
    rows.forEach(function (r) {
      var on = (!t || r.getAttribute('data-q').indexOf(t) >= 0) && (!sem || r.getAttribute('data-sems').indexOf(' ' + sem + ' ') >= 0)
        && (!ty.value || r.getAttribute('data-type') === ty.value) && (!kr.checked || r.getAttribute('data-kr') === '1');
      r.hidden = !on; if (on) n++;
    });
    groups.forEach(function (g) {
      g.hidden = !g.querySelector('.drow:not([hidden])');
      g.querySelector('.semh').classList.toggle('earlier', !!sem && sem !== g.dataset.start);
    });
    tabs.forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-sem') === sem ? 'true' : 'false'); });
    cnt.textContent = 'Показано: ' + n + ' из ' + rows.length; none.hidden = n > 0;
    var active = Number(!!ty.value) + Number(kr.checked);
    extra.textContent = active ? 'Фильтры (' + active + ')' : 'Фильтры';
    if (push) {
      var p = new URLSearchParams(); if (q.value.trim()) p.set('q', q.value.trim()); if (sem) p.set('sem', sem); if (ty.value) p.set('type', ty.value); if (kr.checked) p.set('kr', '1');
      try { history.replaceState(null, '', location.pathname + (p.toString() ? '?' + p : '')); } catch (e) {}
    }
  }
  q.addEventListener('input', function () { apply(true); });
  ty.addEventListener('change', function () { apply(true); });
  kr.addEventListener('change', function () { apply(true); });
  tabs.forEach(function (b) { b.addEventListener('click', function () { sem = b.getAttribute('data-sem'); apply(true); }); });
  document.querySelector('.filters').hidden = false;
  document.getElementById('clear-files').onclick = function () {
    q.value = ty.value = sem = '';
    kr.checked = false;
    apply(true);
    q.focus();
  };
  if (!tabs.some(function (tab) { return tab.dataset.sem === sem; })) sem = '';
  apply(false);

  var dialog = document.getElementById('file-view');
  if (!dialog || !dialog.showModal) return;
  var records = JSON.parse(document.getElementById('file-data').textContent);
  var body = document.getElementById('file-body');
  var back = document.getElementById('file-back');
  var close = document.getElementById('file-close');
  var trail = [];
  function element(tag, text, cls) {
    var el = document.createElement(tag);
    el.textContent = text;
    if (cls) el.className = cls;
    return el;
  }
  function show(id) {
    var row = document.getElementById('file-' + id);
    var file = records[id];
    var link = row.querySelector('.file-link');
    var title = element('h2', link.textContent);
    title.id = 'file-title';
    title.tabIndex = -1;
    var full = element('a', 'Открыть карточку →', 'open-file');
    full.href = link.href;
    back.hidden = trail.length < 2;
    body.replaceChildren(element('small', row.querySelector('.file-code').textContent + ' / ' + row.dataset.type),
      title, element('p', row.querySelector('.file-meta').textContent, 'facts'),
      element('p', file.status, 'file-status'));
    if (file.what) body.append(element('p', file.what));
    body.append(full);
    [file.up, file.down].forEach(function (links, i) {
      if (!links.length) return;
      body.append(element('h3', i ? 'Где пригодится' : 'На что опирается'));
      links.forEach(function (edge) {
        var related = document.getElementById('file-' + edge[0]);
        var button = element('button', related.querySelector('.file-link').textContent, 'related');
        button.append(element('span', edge[1] === 'need' ? 'Основа' : 'Помогает'));
        button.onclick = function () { trail.push(edge[0]); show(edge[0]); };
        body.append(button, element('p', edge[2], 'reason'));
      });
    });
    if (!dialog.open) dialog.showModal();
    body.scrollTop = 0;
    title.focus({preventScroll:true});
  }
  back.onclick = function () { trail.pop(); show(trail[trail.length - 1]); };
  close.onclick = function () { dialog.close(); };
  rows.forEach(function (row) {
    var button = row.querySelector('.peek');
    button.hidden = false;
    button.onclick = function () {
      trail = [row.id.slice(5)];
      show(trail[0]);
    };
  });
})();
