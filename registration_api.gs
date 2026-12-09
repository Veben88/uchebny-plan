/**
 * Регистрация участников испытаний TeachMap и сохранение прогресса по коду участника.
 * Скрипт живёт в ОТДЕЛЬНОЙ Google Таблице (в ней персональные данные; доступ — только у ответственных за испытания).
 * Контракт API — docs/API.md. Секретов во фронтенде нет: сайт знает только адрес /exec.
 *
 * Как подключить:
 * 1. Новая Google Таблица «Участники TeachMap» (доступ только команде испытаний). Расширения → Apps Script, вставить этот файл.
 * 2. Выполнить функцию setup (разрешить доступ): появятся листы «Участники» и «Прогресс».
 * 3. Развернуть → Новое развёртывание → «Веб-приложение». Выполнять как: Я. Доступ: Все. Скопировать адрес /exec.
 * 4. Вставить адрес в data/config.json, поле "registration_url". Форма регистрации появится на сайте,
 *    когда в репозитории будет текст согласия (data/consent.md).
 * После правки кода: «Управление развёртываниями → изменить → новая версия».
 *
 * Что хранится: имя или ник, класс, год выпуска, контакт для восстановления, есть ли 18 лет, ФИО и подтверждение
 * законного представителя (для несовершеннолетних), версия текста согласия, время, код участника; прогресс пути
 * (выбранные предметы ЕГЭ, направление, баллы, шаг). Код участника — случайный, не содержит личных данных.
 */
const CFG = { PEOPLE: 'Участники', PROGRESS: 'Прогресс', MAX_PER_MIN: 60, MIN_FILL_MS: 3000 };
const PEOPLE_HEADERS = ['Время', 'Код участника', 'Имя или ник', 'Класс', 'Год выпуска', 'Контакт', 'Есть 18 лет', 'ФИО законного представителя', 'Согласие представителя', 'Версия согласия'];

function neutral_(c) { return /^[=+\-@]/.test(c) ? "'" + c : c; }
function text_(s, max) { return neutral_(String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function tooMany_(cache, key) { const n = Number(cache.get(key) || 0) + 1; cache.put(key, String(n), 90); return n > CFG.MAX_PER_MIN; }
function code_() {                                   // 8 знаков без похожих букв: XXXX-XXXX
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = '';
  const b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Date.now());
  for (let i = 0; i < 8; i++) s += A[(b[i] + 256) % A.length];
  return s.slice(0, 4) + '-' + s.slice(4);
}

/** Проверка регистрации: {ok, row} или {ok:false, why}. Без согласия и (для несовершеннолетних) без представителя — отказ. */
function validateRegistration_(o) {
  if (!o || typeof o !== 'object') return { ok: false, why: 'формат' };
  if (o.hp) return { ok: false, why: 'бот' };
  if (typeof o.dt === 'number' && o.dt < CFG.MIN_FILL_MS) return { ok: false, why: 'быстро' };
  const name = text_(o.name, 40), grade = ['8', '9', '10', '11', 'done'].indexOf(String(o.grade)) >= 0 ? String(o.grade) : '';
  const year = /^20[2-4]\d$/.test(String(o.year)) ? String(o.year) : '', contact = text_(o.contact, 80);
  if (!name) return { ok: false, why: 'имя' };
  if (!grade) return { ok: false, why: 'класс' };
  if (!year) return { ok: false, why: 'год' };
  if (!contact) return { ok: false, why: 'контакт' };
  if (typeof o.adult !== 'boolean') return { ok: false, why: '18 лет' };
  if (!/^[0-9a-f]{8}$/.test(String(o.consent || ''))) return { ok: false, why: 'согласие' };
  const rep = o.adult ? '' : text_(o.rep_name, 80);
  if (!o.adult && (!rep || o.rep_ok !== true)) return { ok: false, why: 'представитель' };
  return { ok: true, row: [new Date(), '', name, grade, year, contact, o.adult ? 'да' : 'нет', rep, o.adult ? '' : 'да', String(o.consent)] };
}
function findCode_(sh, code) {
  const n = sh.getLastRow(); if (n < 2) return 0;
  const col = sh.getRange(2, sh.getName() === CFG.PEOPLE ? 2 : 1, n - 1, 1).getValues();
  for (let i = 0; i < col.length; i++) if (col[i][0] === code) return i + 2;
  return 0;
}
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    if (tooMany_(CacheService.getScriptCache(), 'm' + Math.floor(Date.now() / 60000))) return json_({ ok: false, why: 'busy' });
    let o = null; try { o = JSON.parse((e && e.postData && e.postData.contents) || ''); } catch (err) {}
    const ss = SpreadsheetApp.getActiveSpreadsheet(), people = ss.getSheetByName(CFG.PEOPLE), prog = ss.getSheetByName(CFG.PROGRESS);
    const action = o && o.action;
    if (action === 'register') {
      const r = validateRegistration_(o); if (!r.ok) return json_({ ok: false, why: r.why });
      let code; do { code = code_(); } while (findCode_(people, code));
      r.row[1] = code; people.appendRow(r.row);
      return json_({ ok: true, code: code });
    }
    const code = String((o && o.code) || '').toUpperCase();
    if (!/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code) || !findCode_(people, code)) return json_({ ok: false, why: 'код' });
    if (action === 'save') {
      const p = o.progress || {}, clean = {
        ege: (Array.isArray(p.ege) ? p.ege : []).filter(function (x) { return /^[a-z]{2,8}$/.test(x); }).slice(0, 12),
        d: /^\d\d\.\d\d\.\d\d$/.test(String(p.d || '')) ? String(p.d) : '',
        sc: {}, s: Math.min(4, Math.max(1, parseInt(p.s, 10) || 1)) };
      Object.keys(p.sc || {}).slice(0, 12).forEach(function (k) { const v = parseInt(p.sc[k], 10); if (/^[a-z]{2,8}$/.test(k) && v >= 0 && v <= 100) clean.sc[k] = v; });
      const row = findCode_(prog, code), vals = [code, new Date(), JSON.stringify(clean)];
      if (row) prog.getRange(row, 1, 1, 3).setValues([vals]); else prog.appendRow(vals);
      return json_({ ok: true });
    }
    if (action === 'load') {
      const row = findCode_(prog, code);
      return json_({ ok: true, progress: row ? JSON.parse(prog.getRange(row, 3).getValue() || '{}') : null });
    }
    return json_({ ok: false, why: 'действие' });
  } finally { try { lock.releaseLock(); } catch (err) {} }
}
function doGet() { return ContentService.createTextOutput('registration endpoint is alive'); }

/** Запустите один раз: создаёт листы */
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const p = ss.getSheetByName(CFG.PEOPLE) || ss.insertSheet(CFG.PEOPLE);
  p.getRange(1, 1, 1, PEOPLE_HEADERS.length).setValues([PEOPLE_HEADERS]).setFontWeight('bold'); p.setFrozenRows(1);
  const g = ss.getSheetByName(CFG.PROGRESS) || ss.insertSheet(CFG.PROGRESS);
  g.getRange(1, 1, 1, 3).setValues([['Код участника', 'Обновлено', 'Прогресс (JSON)']]).setFontWeight('bold'); g.setFrozenRows(1);
}

/** Самопроверка без таблицы: выполните testValidation в редакторе Apps Script */
function testValidation() {
  const base = { name: 'Аня', grade: '10', year: '2027', contact: '@anya', adult: true, consent: 'abcdef12', dt: 5000 };
  const cases = [[base, true], [Object.assign({}, base, { consent: '' }), false], [Object.assign({}, base, { adult: false }), false],
                 [Object.assign({}, base, { adult: false, rep_name: 'Иванова И. И.', rep_ok: true }), true], [Object.assign({}, base, { hp: 'x' }), false]];
  cases.forEach(function (c, i) { const r = validateRegistration_(c[0]); if (r.ok !== c[1]) throw new Error('случай ' + i + ': ' + JSON.stringify(r)); });
  Logger.log('проверка пройдена');
}
