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
 */

// ID der Tabelle (aus der Sheet-Adresse zwischen /d/ und /edit)
const SHEET_ID = '1NhRopJ0gQ6ErjFIMV6US2Eqy4mKJZBQTTCFHeITUGDI';
const SHEET_NAME = 'Anmeldungen';
const HEADER = ['Zeit', 'Vorname', 'E-Mail', 'Interessen', 'Einwilligung', 'Quelle', 'Bereich', 'Vorschlag'];

function doPost(e) {
  const p = (e && e.parameter) || {};
  const email = String(p.email || '').trim().slice(0, 200);
  if (p._gotcha) return json_({ ok: true });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || p.consent !== 'ja') return json_({ ok: false, error: 'invalid' });

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = sheet_();
    const last = sh.getLastRow();
    const known = last > 1 ? sh.getRange(2, 3, last - 1, 1).getValues().map((r) => String(r[0]).toLowerCase()) : [];
    if (known.indexOf(email.toLowerCase()) === -1) {
      sh.appendRow([new Date(), clean_(p.name), clean_(email), clean_(p.interests), 'ja', clean_(p.source || 'landingpage'), clean_(p.field), clean_(p.suggestion)]);
    }
  } finally {
    lock.releaseLock();
  }
  return json_({ ok: true });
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
