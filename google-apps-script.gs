/**
 * Azakï's Table – Newsletter-Anmeldungen (Google Sheet als Zwischenablage)
 *
 * Einrichtung (einmalig):
 * 1. Neues Google Sheet anlegen, z. B. "Azakï's Table – Anmeldungen".
 * 2. Erweiterungen → Apps Script → diesen ganzen Code einfügen, speichern.
 * 3. Projekteinstellungen (Zahnrad) → Skripteigenschaften → Eigenschaft "TOKEN"
 *    mit einem langen geheimen Wort anlegen (nur du kennst es, kommt ins Management-Tool).
 * 4. Bereitstellen → Neue Bereitstellung → Typ "Web-App":
 *    Ausführen als: Ich · Zugriff: Jeder → Bereitstellen → URL (endet auf /exec) kopieren.
 * 5. Die URL kommt in config.js der Landingpage und ins Management-Tool (Community → Anmeldungen abrufen).
 *
 * POST (Landingpage)  → neue Zeile im Blatt "Anmeldungen" (doppelte E-Mails werden ignoriert)
 * GET ?token=…        → alle Anmeldungen als JSON (nur mit richtigem TOKEN)
 *
 * Willkommens-Mail (neu):
 * - Jede neue Anmeldung bekommt automatisch die Willkommens-Mail (über dein Google-Konto).
 * - Inhalt kommt aus dem Management-Tool: Newsletter → „Willkommen am Tisch“ → „Ins Anmelde-Script übertragen“.
 *   Gespeichert wird er im Blatt "Willkommensmail" dieser Tabelle.
 * - Nach dem Einfügen dieses Codes: Bereitstellen → Bereitstellungen verwalten → Stift →
 *   Version "Neue Version" → Bereitstellen. Beim ersten Mal Zugriff auf Gmail erlauben
 *   (Google fragt nach der Berechtigung "E-Mails in Ihrem Namen senden").
 * - Limit: ein normales Gmail-Konto darf ca. 100 solcher Mails pro Tag senden.
 *
 * Geräte-Sync des Management-Tools (neu):
 * - Das Tool speichert seinen kompletten Stand verschlüsselt im ausgeblendeten Blatt
 *   "AppStand" dieser Tabelle (nur mit dem App-Passwort lesbar – auch Google sieht nur Zeichensalat).
 * - Jede Speicherung legt eine neue Datei an, die vorige wandert in den Papierkorb (30 Tage wiederherstellbar).
 */

// ID der Tabelle (aus der Sheet-Adresse zwischen /d/ und /edit)
const SHEET_ID = '1NhRopJ0gQ6ErjFIMV6US2Eqy4mKJZBQTTCFHeITUGDI';
const SHEET_NAME = 'Anmeldungen';
const HEADER = ['Zeit', 'Vorname', 'E-Mail', 'Interessen', 'Einwilligung', 'Quelle', 'Bereich', 'Vorschlag', 'Willkommensmail'];
const WELCOME_SHEET = 'Willkommensmail';
const SENDER_NAME = "Azakï's Table";

function doPost(e) {
  let p = (e && e.parameter) || {};
  // Management-Tool schickt JSON als text/plain (große Datenmengen)
  if (e && e.postData && /^text\/plain/.test(e.postData.type || '')) {
    try { p = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'json' }); }
  }
  if (p.action) {
    try { return admin_(p); } catch (err) { console.error(err); return json_({ ok: false, error: 'server', msg: String(err && err.message || err).slice(0, 300) }); }
  }
  const email = String(p.email || '').trim().slice(0, 200);
  if (p._gotcha) return json_({ ok: true });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || p.consent !== 'ja') return json_({ ok: false, error: 'invalid' });

  let newRow = 0;
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = sheet_();
    const last = sh.getLastRow();
    const known = last > 1 ? sh.getRange(2, 3, last - 1, 1).getValues().map((r) => String(r[0]).toLowerCase()) : [];
    if (known.indexOf(email.toLowerCase()) === -1) {
      sh.appendRow([new Date(), clean_(p.name), clean_(email), clean_(p.interests), 'ja', clean_(p.source || 'landingpage'), clean_(p.field), clean_(p.suggestion), '']);
      newRow = sh.getLastRow();
    }
  } finally {
    lock.releaseLock();
  }
  // Willkommens-Mail nur bei neuen Anmeldungen; ein Fehler beim Senden verhindert nie die Anmeldung
  if (newRow) {
    try {
      if (sendWelcome_(email, false, String(p.name || '').trim())) sheet_().getRange(newRow, 9).setValue(new Date());
    } catch (err) {
      sheet_().getRange(newRow, 9).setValue('Fehler: ' + String(err).slice(0, 200));
    }
  }
  return json_({ ok: true });
}

// Aufrufe aus dem Management-Tool (nur mit richtigem TOKEN)
function admin_(p) {
  const token = PropertiesService.getScriptProperties().getProperty('TOKEN');
  if (!token || p.token !== token) return json_({ ok: false, error: 'unauthorized' });
  if (p.action === 'welcome-save') {
    const html = String(p.html || '');
    if (!html || html.length > 49000) return json_({ ok: false, error: 'html' });
    welcomeSheet_().getRange(1, 1, 4, 2).setValues([
      ['Betreff', String(p.subject || '').slice(0, 200)],
      ['HTML', html],
      ['Aktiv', p.active === 'nein' ? 'nein' : 'ja'],
      ['Stand', new Date()],
    ]);
    return json_({ ok: true });
  }
  if (p.action === 'welcome-test') {
    const to = Session.getEffectiveUser().getEmail();
    const sent = sendWelcome_(to, true, 'Test');
    return json_({ ok: sent, error: sent ? '' : 'nicht eingerichtet', to: to });
  }
  if (p.action === 'state-get') return stateGet_(p);
  if (p.action === 'state-put') return statePut_(p);
  return json_({ ok: false, error: 'unknown' });
}

// ---------- Geräte-Sync (verschlüsselter App-Stand) ----------
// Gespeichert im Blatt „AppStand“ dieser Tabelle (keine Drive-Berechtigung nötig).
// Spalte A = aktueller Stand, Spalte B = vorheriger Stand (zum Wiederherstellen), in Stücken à 40.000 Zeichen.
const APP_FOLDER = 'Azakis Table App';
const STATE_SHEET = 'AppStand';
const CHUNK = 40000;

function stateSheet_() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  let sh = ss.getSheetByName(STATE_SHEET);
  if (!sh) { sh = ss.insertSheet(STATE_SHEET); sh.hideSheet(); }
  return sh;
}
function stateRead_(sh, col) {
  const last = sh.getLastRow();
  if (!last) return '';
  return sh.getRange(1, col, last, 1).getValues().map((r) => String(r[0] || '')).filter(Boolean).map((v) => v.slice(1)).join('');
}
function stateWrite_(sh, col, data) {
  const parts = [];
  for (let i = 0; i < data.length; i += CHUNK) parts.push(['~' + data.slice(i, i + CHUNK)]);
  const last = sh.getLastRow();
  if (last) sh.getRange(1, col, last, 1).clearContent();
  if (parts.length) sh.getRange(1, col, parts.length, 1).setNumberFormat('@').setValues(parts);
}

function stateGet_(p) {
  const props = PropertiesService.getScriptProperties();
  const rev = Number(props.getProperty('STATE_REV') || 0);
  if (!rev || props.getProperty('STATE_STORE') !== 'sheet') return json_({ ok: true, rev: 0, data: '' });
  if (Number(p.have) === rev) return json_({ ok: true, rev: rev, same: true });
  const data = stateRead_(stateSheet_(), 1);
  if (!data) return json_({ ok: true, rev: 0, data: '' });
  return json_({ ok: true, rev: rev, at: props.getProperty('STATE_AT') || '', data: data });
}

function statePut_(p) {
  const data = String(p.data || '');
  if (!data) return json_({ ok: false, error: 'empty' });
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const props = PropertiesService.getScriptProperties();
    const rev = props.getProperty('STATE_STORE') === 'sheet' ? Number(props.getProperty('STATE_REV') || 0) : 0;
    if (Number(p.baseRev) !== rev) return json_({ ok: false, error: 'conflict', rev: rev });
    const sh = stateSheet_();
    const prev = stateRead_(sh, 1);
    if (prev) stateWrite_(sh, 2, prev);
    stateWrite_(sh, 1, data);
    props.setProperties({ STATE_REV: String(rev + 1), STATE_STORE: 'sheet', STATE_AT: new Date().toISOString() });
    return json_({ ok: true, rev: rev + 1 });
  } finally {
    lock.releaseLock();
  }
}

function welcomeSheet_() {
  const ss = SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName(WELCOME_SHEET) || ss.insertSheet(WELCOME_SHEET);
}

// schickt die gespeicherte Willkommens-Mail; false, wenn keine hinterlegt oder deaktiviert
function sendWelcome_(to, test, name) {
  const v = welcomeSheet_().getRange(1, 2, 3, 1).getValues();
  let subject = String(v[0][0] || ''), html = String(v[1][0] || ''), active = String(v[2][0] || '') === 'ja';
  if (!subject || !html || (!active && !test)) return false;
  // persönliche Anrede: {{VORNAME:Ersatz}} → Vorname aus der Anmeldung (nur der erste Name), sonst Ersatzwort
  const first = String(name || '').split(/\s+/)[0].slice(0, 40);
  const safe = first.replace(/[<>&"']/g, '');
  const fill = (t) => t.replace(/\{\{VORNAME(?::([^}]*))?\}\}/g, (m, fb) => safe || fb || '');
  html = fill(html); subject = fill(subject);
  MailApp.sendEmail({
    to: to,
    subject: (test ? '[Test] ' : '') + subject,
    htmlBody: html,
    body: subject + '\n\nDiese E-Mail ist für die HTML-Ansicht gestaltet.',
    name: SENDER_NAME,
  });
  return true;
}

function doGet(e) {
  const token = PropertiesService.getScriptProperties().getProperty('TOKEN');
  if (!token || !e || e.parameter.token !== token) return json_({ ok: false, error: 'unauthorized' });
  const sh = sheet_();
  const last = sh.getLastRow();
  const rows = last > 1 ? sh.getRange(2, 1, last - 1, HEADER.length).getValues() : [];
  return json_({
    ok: true,
    signups: rows.map((r) => ({
      date: r[0] instanceof Date ? r[0].toISOString() : String(r[0]),
      name: String(r[1] || ''),
      email: String(r[2] || ''),
      interests: String(r[3] || ''),
      source: String(r[5] || ''),
      field: String(r[6] || ''),
      suggestion: String(r[7] || ''),
    })),
  });
}

function sheet_() {
  const ss = SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.appendRow(HEADER);
    sh.setFrozenRows(1);
  }
  if (sh.getRange(1, 9).getValue() === '') sh.getRange(1, 9).setValue('Willkommensmail');
  return sh;
}

// verhindert, dass eingegebener Text im Sheet als Formel ausgeführt wird
function clean_(v) {
  const s = String(v || '').trim().slice(0, 300);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ---------- Automatische Backups ----------
// Einmalig "backupEinrichten" ausführen: legt täglich um ca. 3 Uhr eine Kopie der Tabelle
// im Drive-Ordner "Azakis Table Backups" an und löscht Kopien, die älter als 30 Tage sind.
const BACKUP_FOLDER = 'Azakis Table Backups';
const BACKUP_DAYS = 30;

function backupEinrichten() {
  ScriptApp.getProjectTriggers()
    .filter((t) => t.getHandlerFunction() === 'backupErstellen')
    .forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('backupErstellen').timeBased().everyDays(1).atHour(3).create();
  backupErstellen(); // gleich das erste Backup
}

function backupErstellen() {
  const it = DriveApp.getFoldersByName(BACKUP_FOLDER);
  const folder = it.hasNext() ? it.next() : DriveApp.createFolder(BACKUP_FOLDER);
  const stamp = Utilities.formatDate(new Date(), 'Europe/Berlin', 'yyyy-MM-dd');
  DriveApp.getFileById(SHEET_ID).makeCopy('Anmeldungen Backup ' + stamp, folder);

  const limit = Date.now() - BACKUP_DAYS * 24 * 60 * 60 * 1000;
  const files = folder.getFiles();
  while (files.hasNext()) {
    const f = files.next();
    if (f.getDateCreated().getTime() < limit) f.setTrashed(true);
  }
}
