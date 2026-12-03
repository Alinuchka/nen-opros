/**
 * Приёмник ответов опроса «Новый визуал НЭН».
 * Вставляется в Google Таблицу: Расширения → Apps Script.
 * Как развернуть — см. README.md в репозитории.
 *
 * RESULTS_KEY — пароль для страницы итогов. В репозитории здесь заглушка:
 * настоящий ключ лежит только в локальной копии скрипта.
 */
const RESULTS_KEY = 'ЗАМЕНИ_НА_СВОЙ_КЛЮЧ';

const VISUAL_IDS = Array.from({ length: 25 }, (_, i) => 'v' + String(i + 1).padStart(2, '0'));
const SHEET_RESPONSES = 'Анкеты';
const SHEET_RATINGS = 'Оценки';
const HEAD_RESPONSES = ['Время', 'Анкета', 'Минут', 'В целом НЭН (1–5)', 'Самое НЭН', 'Выбивается', 'НЭН — это…'];
const HEAD_RATINGS = ['Время', 'Анкета', 'Визуал', 'Позиция', 'НЭН (1–5)', 'Симпатия (1–5)', 'Комментарий'];

function sheet_(name, head) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

/** Запусти один раз вручную, чтобы создать листы и выдать разрешения. */
function setup() {
  sheet_(SHEET_RESPONSES, HEAD_RESPONSES);
  sheet_(SHEET_RATINGS, HEAD_RATINGS);
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function text_(s, max) {
  s = String(s == null ? '' : s).slice(0, max || 1500).trim();
  if (/^[=+\-@]/.test(s)) s = "'" + s; // чтобы таблица не приняла текст за формулу
  return s;
}
function score_(n) {
  n = Number(n);
  if (!(n >= 1 && n <= 5 && Math.round(n) === n)) throw new Error('bad score');
  return n;
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const d = JSON.parse(e.postData.contents);
    const rid = String(d.rid || '').slice(0, 64);
    if (!/^[\w-]{8,64}$/.test(rid)) throw new Error('bad id');
    if (!Array.isArray(d.answers) || d.answers.length !== VISUAL_IDS.length) throw new Error('bad answers');

    const resp = sheet_(SHEET_RESPONSES, HEAD_RESPONSES);
    const rat = sheet_(SHEET_RATINGS, HEAD_RATINGS);

    // повторная отправка той же анкеты — не дублируем
    if (resp.getLastRow() > 1 && resp.getRange(2, 2, resp.getLastRow() - 1, 1).createTextFinder(rid).matchEntireCell(true).findNext()) {
      return json_({ ok: true, duplicate: true });
    }

    const now = new Date();
    const seen = {};
    const rows = d.answers.map(function (a) {
      if (VISUAL_IDS.indexOf(a.id) < 0 || seen[a.id]) throw new Error('bad visual');
      seen[a.id] = true;
      return [now, rid, a.id, Number(a.pos) || '', score_(a.nen), score_(a.like), text_(a.comment, 1000)];
    });
    const o = d.overall || {};
    const started = Date.parse(d.startedAt), finished = Date.parse(d.finishedAt);
    const minutes = started && finished && finished > started ? Math.round((finished - started) / 6000) / 10 : '';

    resp.appendRow([now, rid, minutes, score_(o.fit), text_(o.most), text_(o.least), text_(o.words, 300)]);
    rat.getRange(rat.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

function doGet(e) {
  const key = e && e.parameter && e.parameter.key;
  if (!key || key !== RESULTS_KEY) return json_({ ok: false, error: 'forbidden' });
  const read = function (name, head) {
    const sh = sheet_(name, head);
    if (sh.getLastRow() < 2) return [];
    return sh.getRange(2, 1, sh.getLastRow() - 1, head.length).getValues().map(function (r) {
      return r.map(function (c) { return c instanceof Date ? c.toISOString() : c; });
    });
  };
  return json_({
    ok: true,
    responses: read(SHEET_RESPONSES, HEAD_RESPONSES), // [время, анкета, минут, fit, most, least, words]
    ratings: read(SHEET_RATINGS, HEAD_RATINGS),       // [время, анкета, визуал, позиция, nen, like, comment]
  });
}
