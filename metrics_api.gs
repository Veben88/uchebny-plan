/**
 * Анонимная статистика испытаний TeachMap и форма рефлексии.
 * Скрипт живёт в ОТДЕЛЬНОЙ Google Таблице. Персональных данных здесь нет: только случайный номер сессии (sid),
 * событие, страница и время; ответы рефлексии — свободный текст (на сайте просим не писать имя и контакты).
 * Описание событий и формулы показателей — docs/METRICS.md, контракт — docs/API.md.
 *
 * Как подключить:
 * 1. Новая Google Таблица «Статистика TeachMap». Расширения → Apps Script, вставить этот файл.
 * 2. Выполнить setup: появятся листы «События», «Рефлексия», «Показатели» (с формулами).
 * 3. Развернуть → Новое развёртывание → «Веб-приложение». Выполнять как: Я. Доступ: Все. Скопировать адрес /exec.
 * 4. Вставить адрес в data/config.json, поле "metrics_url".
 */
const CFG = { EVENTS: 'События', REFL: 'Рефлексия', SUMMARY: 'Показатели', MAX_PER_MIN: 600, MAX_TEXT: 800 };
const EVENTS = ['register', 'step1', 'step2', 'step3', 'step4', 'card_open', 'clarity', 'reflection_done'];

function neutral_(c) { return /^[=+\-@]/.test(c) ? "'" + c : c; }
function text_(s, max) { return neutral_(String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)); }
function tooMany_(cache, key) { const n = Number(cache.get(key) || 0) + 1; cache.put(key, String(n), 90); return n > CFG.MAX_PER_MIN; }
function sid_(s) { return /^[0-9a-f]{16}$/.test(String(s || '')) ? String(s) : ''; }

function validateEvent_(o) {
  const e = EVENTS.indexOf(o.e) >= 0 ? o.e : '', sid = sid_(o.sid);
  if (!e || !sid) return { ok: false, why: 'событие' };
  const page = /^[a-z0-9.\-]{1,40}$/.test(String(o.p || '')) ? String(o.p) : '';
  const extra = text_(o.s || o.d || (o.v != null ? String(o.v) : '') || (o.n != null ? String(o.n) : ''), 40);
  return { ok: true, row: [new Date(), sid, e, page, extra] };
}
function validateReflection_(o) {
  if (o.hp) return { ok: false, why: 'бот' };
  const sid = sid_(o.sid); if (!sid) return { ok: false, why: 'sid' };
  const q = ['q1', 'q2', 'q3', 'q4', 'q5'].map(function (k) { return text_(o[k], CFG.MAX_TEXT); });
  const score = [1, 2, 3, 4, 5].indexOf(o.score) >= 0 ? o.score : '';
  if (!q.some(String) && !score) return { ok: false, why: 'пусто' };
  const code = /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(String(o.code || '')) ? String(o.code) : '';
  return { ok: true, row: [new Date(), sid, code].concat(q, [score]) };
}
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    if (tooMany_(CacheService.getScriptCache(), 'm' + Math.floor(Date.now() / 60000))) return ContentService.createTextOutput('busy');
    let o = null; try { o = JSON.parse((e && e.postData && e.postData.contents) || ''); } catch (err) {}
    if (!o || typeof o !== 'object') return ContentService.createTextOutput('bad:формат');
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const r = o.t === 'reflection' ? validateReflection_(o) : o.t === 'event' ? validateEvent_(o) : { ok: false, why: 'тип' };
    if (!r.ok) return ContentService.createTextOutput('bad:' + r.why);
    ss.getSheetByName(o.t === 'reflection' ? CFG.REFL : CFG.EVENTS).appendRow(r.row);
    return ContentService.createTextOutput('ok');
  } finally { try { lock.releaseLock(); } catch (err) {} }
}
function doGet() { return ContentService.createTextOutput('metrics endpoint is alive'); }

/** Запустите один раз: листы и показатели с формулами (см. docs/METRICS.md) */
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const ev = ss.getSheetByName(CFG.EVENTS) || ss.insertSheet(CFG.EVENTS);
  ev.getRange(1, 1, 1, 5).setValues([['Время', 'Сессия (sid)', 'Событие', 'Страница', 'Детали']]).setFontWeight('bold'); ev.setFrozenRows(1);
  const rf = ss.getSheetByName(CFG.REFL) || ss.insertSheet(CFG.REFL);
  rf.getRange(1, 1, 1, 9).setValues([['Время', 'Сессия (sid)', 'Код участника', 'Что хотел узнать', 'Что понял', 'Где запутался', 'Помог ли шаг с баллами', 'Чего не хватило', 'Понятность 1–5']]).setFontWeight('bold'); rf.setFrozenRows(1);
  const sm = ss.getSheetByName(CFG.SUMMARY) || ss.insertSheet(CFG.SUMMARY); sm.clear();
  const q = "'" + CFG.EVENTS + "'!", u = function (e) { return 'COUNTUNIQUE(IFERROR(FILTER(' + q + 'B2:B,' + q + 'C2:C="' + e + '"),""))-COUNTIF(IFERROR(FILTER(' + q + 'B2:B,' + q + 'C2:C="' + e + '"),""),"")'; };
  const rows = [['Показатель', 'Значение', 'Цель'],
    ['Уникальных сессий, начавших путь (шаг 1)', '=' + u('step1'), ''],
    ['Уникальных сессий, прошедших 4 шага', '=' + u('step4'), ''],
    ['Доля прошедших 4 шага', '=IFERROR(B3/B2,0)', ''],
    ['Открытий карточек', '=COUNTIF(' + q + 'C2:C,"card_open")', ''],
    ['Ответов «Стало ли понятнее?»', '=COUNTIF(' + q + 'C2:C,"clarity")', ''],
    ['Из них «да»', '=COUNTIFS(' + q + 'C2:C,"clarity",' + q + 'E2:E,"1")', ''],
    ['Доля «стало понятнее»', '=IFERROR(B7/B6,0)', 0.7],
    ['Зарегистрировано участников', '=COUNTIF(' + q + 'C2:C,"register")', 30],
    ['Заполнено форм рефлексии', "=COUNTA('" + CFG.REFL + "'!B2:B)", ''],
    ['Средняя понятность (1–5)', "=IFERROR(AVERAGE('" + CFG.REFL + "'!I2:I),\"нет данных\")", '']];
  sm.getRange(1, 1, rows.length, 3).setValues(rows); sm.getRange('A1:C1').setFontWeight('bold');
  ['B4', 'B8', 'C8'].forEach(function (a) { sm.getRange(a).setNumberFormat('0%'); });
  sm.setColumnWidth(1, 360);
}
