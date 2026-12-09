// Форма рефлексии для участников испытаний: 5 открытых вопросов и оценка понятности 1–5.
// Ответы уходят в таблицу статистики (metrics_url, metrics_api.gs) со случайным номером сессии, без имени и контактов.
(function () {
  'use strict';
  var f = document.getElementById('rf'); if (!f) return;
  var URL = window.TM && TM.metrics, err = document.getElementById('rferr'), t0 = Date.now();
  if (!URL) document.getElementById('rfdemo').hidden = false;
  f.addEventListener('submit', function (e) {
    e.preventDefault();
    var o = { t: 'reflection', sid: TM.sid(), dt: Date.now() - t0, hp: f.elements.hp.value };
    var any = false;
    ['q1', 'q2', 'q3', 'q4', 'q5'].forEach(function (k) { o[k] = String(f.elements[k].value || '').trim().slice(0, 800); if (o[k]) any = true; });
    var sc = f.querySelector('input[name="score"]:checked'); o.score = sc ? +sc.value : null; if (sc) any = true;
    try { o.code = localStorage.getItem('tm-code') || ''; } catch (x) { o.code = ''; }
    err.hidden = true;
    if (!any) { err.textContent = 'Ответь хотя бы на один вопрос.'; err.hidden = false; return; }
    if (!URL) { err.textContent = 'Образец: приём ответов ещё не подключён, ответы никуда не отправлены.'; err.hidden = false; return; }
    var btn = f.querySelector('button[type="submit"]'); btn.disabled = true;
    fetch(URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(o) })
      .then(function (r) { return r.text(); })
      .then(function (t) {
        if (String(t).trim() !== 'ok') throw new Error(t);
        f.hidden = true; var ok = document.getElementById('rfok'); ok.hidden = false; ok.querySelector('h2').focus();
        TM.ev('reflection_done');
      })
      .catch(function () { btn.disabled = false; err.textContent = 'Не получилось отправить. Проверь соединение и попробуй ещё раз.'; err.hidden = false; });
  });
})();
