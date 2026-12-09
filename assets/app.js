// Общий скрипт всех страниц: кнопка «Крупный шрифт» и анонимная статистика испытаний.
// Статистика уходит только если в data/config.json задан metrics_url; отправляется случайный номер сессии (sid),
// без имени, контактов и куки. Список событий и формулы — docs/METRICS.md.
(function () {
  'use strict';
  var root = document.documentElement, big = document.getElementById('bigfont');
  function setBig(on) { root.classList.toggle('big', on); if (big) big.setAttribute('aria-pressed', on ? 'true' : 'false'); }
  setBig(root.classList.contains('big'));
  if (big) big.addEventListener('click', function () {
    var on = !root.classList.contains('big'); setBig(on);
    try { localStorage.setItem('tm-big', on ? '1' : '0'); } catch (e) {}
  });

  // полноэкранное меню на телефоне: кнопка «Меню», Esc, фокус внутри, закрытие при переходе на широкий экран
  var bur = document.querySelector('.burger'), nav = document.getElementById('nav');
  function menu(on) {
    if (!bur || !nav) return;
    root.classList.toggle('menu-open', on); bur.setAttribute('aria-expanded', on ? 'true' : 'false'); bur.textContent = on ? 'Закрыть' : 'Меню';
    if (on) { var a = nav.querySelector('a'); if (a) a.focus(); } else bur.focus();
  }
  if (bur && nav) {
    bur.addEventListener('click', function () { menu(!root.classList.contains('menu-open')); });
    document.addEventListener('keydown', function (e) {
      if (!root.classList.contains('menu-open')) return;
      if (e.key === 'Escape') { e.preventDefault(); menu(false); return; }
      if (e.key !== 'Tab') return;
      var f = [bur].concat([].slice.call(nav.querySelectorAll('a'))), i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    });
    window.addEventListener('resize', function () { if (root.classList.contains('menu-open') && innerWidth > 760) menu(false); });
  }

  var m = document.querySelector('meta[name="tm-metrics"]'), URL = m && m.content;
  function rnd() {
    var a = new Uint8Array(8), s = '';
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(a); else for (var i = 0; i < 8; i++) a[i] = Math.floor(Math.random() * 256);
    for (var j = 0; j < 8; j++) s += (a[j] < 16 ? '0' : '') + a[j].toString(16);
    return s;
  }
  function sid() {
    try { var s = localStorage.getItem('tm-sid'); if (!s) { s = rnd(); localStorage.setItem('tm-sid', s); } return s; } catch (e) { return rnd(); }
  }
  function post(url, o) {
    var body = JSON.stringify(o);
    try { if (navigator.sendBeacon && navigator.sendBeacon(url, new Blob([body], { type: 'text/plain;charset=utf-8' }))) return; } catch (e) {}
    try { fetch(url, { method: 'POST', body: body, mode: 'no-cors', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' } }); } catch (e) {}
  }
  window.TM = {
    sid: sid,
    metrics: URL || '',
    ev: function (name, extra) {
      if (!URL) return;
      var o = { t: 'event', e: name, sid: sid(), p: location.pathname.split('/').pop() || 'index.html', ts: Date.now() };
      for (var k in extra || {}) o[k] = extra[k];
      post(URL, o);
    }
  };
  var card = document.querySelector('article.disc');
  if (card) TM.ev('card_open', { s: card.getAttribute('data-slug') });
  document.addEventListener('tm-clarity', function (e) { TM.ev('clarity', { v: e.detail && e.detail.v }); });
})();
