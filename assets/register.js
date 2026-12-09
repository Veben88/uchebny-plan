// Регистрация участника испытаний и загрузка прогресса по коду.
// Отправка только если в data/config.json задан registration_url (веб-приложение registration_api.gs).
// Без отмеченного согласия, а для несовершеннолетних — без согласия законного представителя, форма не отправляется.
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var meta = document.querySelector('meta[name="tm-reg"]'), URL = meta && meta.content, t0 = Date.now();
  function post(body) {
    return fetch(URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) }).then(function (r) { return r.json(); });
  }
  function fail(box, text) { box.textContent = text; box.hidden = false; box.focus && box.setAttribute('tabindex', '-1'); box.focus(); }
  var f = $('reg');
  if (f) {
    if (!URL) $('regdemo').hidden = false;
    var rep = $('rep');
    f.addEventListener('change', function (e) {
      if (e.target.name === 'adult') rep.hidden = e.target.value !== '0';
    });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = function (n) { var x = f.elements[n]; return x ? String(x.value || '').trim() : ''; }, adult = (f.querySelector('input[name="adult"]:checked') || {}).value, err = $('regerr');
      err.hidden = true;
      if (!v('name')) return fail(err, 'Напиши имя или ник.');
      if (!v('grade')) return fail(err, 'Выбери класс.');
      if (!/^20[2-4]\d$/.test(v('year'))) return fail(err, 'Год выпуска — четыре цифры, например 2027.');
      if (!v('contact')) return fail(err, 'Укажи контакт для восстановления: почту или Telegram.');
      if (adult !== '1' && adult !== '0') return fail(err, 'Ответь, есть ли тебе 18 лет.');
      if (!f.elements.consent.checked) return fail(err, 'Без согласия на обработку персональных данных зарегистрироваться нельзя.');
      if (adult === '0' && (!v('rep_name') || !f.elements.rep_ok.checked)) return fail(err, 'Тебе нет 18 лет: нужны ФИО законного представителя и его согласие.');
      if (!URL) return fail(err, 'Образец: приём регистраций ещё не подключён, данные никуда не отправлены.');
      var btn = f.querySelector('button[type="submit"]'); btn.disabled = true;
      post({ action: 'register', name: v('name'), grade: v('grade'), year: v('year'), contact: v('contact'), adult: adult === '1', rep_name: adult === '0' ? v('rep_name') : '',
             rep_ok: adult === '0', consent: f.getAttribute('data-consent'), hp: v('hp'), dt: Date.now() - t0 })
        .then(function (r) {
          if (!r || !r.ok || !r.code) throw new Error(r && r.why || 'нет ответа');
          try { localStorage.setItem('tm-code', r.code); } catch (x) {}
          f.hidden = true; $('code').textContent = r.code; $('regok').hidden = false; $('regok').querySelector('h2').focus();
          if (window.TM) TM.ev('register');
        })
        .catch(function () { btn.disabled = false; fail(err, 'Не получилось отправить. Проверь соединение и попробуй ещё раз.'); });
    });
  }
  var l = $('load');
  if (l) l.addEventListener('submit', function (e) {
    e.preventDefault();
    var code = String(l.elements.code.value || '').trim().toUpperCase(), err = $('loaderr'); err.hidden = true;
    if (!/^[A-Z0-9-]{6,12}$/.test(code)) return fail(err, 'Код — 6–12 латинских букв и цифр.');
    if (!URL) return fail(err, 'Сервис регистрации ещё не подключён.');
    post({ action: 'load', code: code }).then(function (r) {
      if (!r || !r.ok) throw new Error('нет');
      try { localStorage.setItem('tm-code', code); if (r.progress) localStorage.setItem('tm-path-v1', JSON.stringify(r.progress)); } catch (x) {}
      err.textContent = 'Прогресс загружен. '; var a = document.createElement('a'); a.href = 'start.html'; a.textContent = 'Продолжить путь'; err.appendChild(a); err.hidden = false;
    }).catch(function () { fail(err, 'Код не найден или нет соединения.'); });
  });
})();
