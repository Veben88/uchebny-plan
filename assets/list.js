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
  function norm(s) { return s.toLowerCase().replace(/ё/g, 'е').trim(); }
  function apply(push) {
    var t = norm(q.value), n = 0;
    rows.forEach(function (r) {
      var on = (!t || r.getAttribute('data-q').indexOf(t) >= 0) && (!sem || r.getAttribute('data-sems').indexOf(' ' + sem + ' ') >= 0)
        && (!ty.value || r.getAttribute('data-type') === ty.value) && (!kr.checked || r.getAttribute('data-kr') === '1');
      r.hidden = !on; if (on) n++;
    });
    groups.forEach(function (g) { g.hidden = !g.querySelector('.drow:not([hidden])'); });
    tabs.forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-sem') === sem ? 'true' : 'false'); });
    cnt.textContent = 'Показано: ' + n + ' из ' + rows.length; none.hidden = n > 0;
    if (push) {
      var p = new URLSearchParams(); if (q.value.trim()) p.set('q', q.value.trim()); if (sem) p.set('sem', sem); if (ty.value) p.set('type', ty.value); if (kr.checked) p.set('kr', '1');
      try { history.replaceState(null, '', location.pathname + (p.toString() ? '?' + p : '')); } catch (e) {}
    }
  }
  q.addEventListener('input', function () { apply(true); });
  ty.addEventListener('change', function () { apply(true); });
  kr.addEventListener('change', function () { apply(true); });
  tabs.forEach(function (b) { b.addEventListener('click', function () { sem = b.getAttribute('data-sem'); apply(true); }); });
  apply(false);
})();
