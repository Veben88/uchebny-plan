// Список дисциплин: поиск, вкладки семестров и флажок «есть курсовая». Состояние — в адресе (?q=&sem=&kr=1).
(function () {
  'use strict';
  var q = document.getElementById('q'), kr = document.getElementById('kr'), cnt = document.getElementById('cnt'), none = document.getElementById('none');
  var rows = [].slice.call(document.querySelectorAll('#dl li')), tabs = [].slice.call(document.querySelectorAll('.tab')), sem = '';
  if (!q) return;
  var u = new URLSearchParams(location.search);
  q.value = u.get('q') || ''; sem = u.get('sem') || ''; kr.checked = u.get('kr') === '1';
  function norm(s) { return s.toLowerCase().replace(/ё/g, 'е').trim(); }
  function apply(push) {
    var t = norm(q.value), n = 0;
    rows.forEach(function (r) {
      var on = (!t || r.getAttribute('data-q').indexOf(t) >= 0) && (!sem || r.getAttribute('data-sems').indexOf(' ' + sem + ' ') >= 0) && (!kr.checked || r.getAttribute('data-kr') === '1');
      r.hidden = !on; if (on) n++;
    });
    tabs.forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-sem') === sem ? 'true' : 'false'); });
    cnt.textContent = 'Показано: ' + n + ' из ' + rows.length; none.hidden = n > 0;
    if (push) {
      var p = new URLSearchParams(); if (q.value.trim()) p.set('q', q.value.trim()); if (sem) p.set('sem', sem); if (kr.checked) p.set('kr', '1');
      try { history.replaceState(null, '', location.pathname + (p.toString() ? '?' + p : '')); } catch (e) {}
    }
  }
  q.addEventListener('input', function () { apply(true); });
  kr.addEventListener('change', function () { apply(true); });
  tabs.forEach(function (b) { b.addEventListener('click', function () { sem = b.getAttribute('data-sem'); apply(true); }); });
  apply(false);
})();
