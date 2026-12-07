// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-gray; icon-glyph: flag-checkered;

// Positive milestones – Countdown-Widget (v2.0) für Scriptable · iPhone, iPad (und Mac über die iPhone-Widgets)
// Liest milestones.json aus deinem privaten GitHub-Repo – dieselbe Datei, die die PWA schreibt.
// Größen: klein, mittel, groß (mit 60-Tage-Messband), Sperrbildschirm (rechteckig, rund, Textzeile).
// Parameter (optional, beim Widget eintragen): eine Kategorie- bzw. Titel-Suche, z. B. „Familie“ oder „Urlaub“.
//
// Zugangsdaten (Repo + Token) liegen in der Scriptable-Keychain, nicht im Skript.
// Beim ersten Start in der Scriptable-App wirst du danach gefragt.

const APP_URL = 'https://timtikalu.github.io/positive-milestones/';
const FILE = 'milestones.json';
const K_REPO = 'positive-milestones.repo', K_TOK = 'positive-milestones.token';
const fm = FileManager.local();
const CACHE = fm.joinPath(fm.documentsDirectory(), 'positive-milestones-cache.json');

const C = {
  bg: new Color('#0a0a0a'), bg2: new Color('#161614'), ink: new Color('#f2f2ef'),
  mute: new Color('#8d8d86'), line: new Color('#2a2a28'), acc: new Color('#ff4f12'),
};
const DAY = 864e5, H48 = 48 * 36e5;

// ---------- Zugangsdaten ----------
const getCfg = () => ({
  repo: Keychain.contains(K_REPO) ? Keychain.get(K_REPO) : '',
  tok: Keychain.contains(K_TOK) ? Keychain.get(K_TOK) : '',
});

async function askCfg() {
  const cur = getCfg();
  const a = new Alert();
  a.title = 'Positive milestones';
  a.message = 'Gleiche Angaben wie in der App unter „Sync über GitHub“: Repo als besitzer/name und dein Fine-grained Token (nur Lesen reicht fürs Widget).';
  a.addTextField('besitzer/repo', cur.repo || 'timtikalu/milestones-data');
  a.addSecureTextField('github_pat_…', cur.tok);
  a.addAction('Speichern');
  a.addCancelAction('Abbrechen');
  if (await a.present() === -1) return false;
  const repo = a.textFieldValue(0).trim().replace(/^https?:\/\/github\.com\//, '').replace(/\/+$/, '');
  const tok = a.textFieldValue(1).trim();
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || !tok) return false;
  Keychain.set(K_REPO, repo); Keychain.set(K_TOK, tok);
  return true;
}

// ---------- Daten ----------
async function load() {
  const { repo, tok } = getCfg();
  if (!repo || !tok) return { next: [], error: 'setup' };
  try {
    const r = new Request(`https://api.github.com/repos/${repo}/contents/${FILE}`);
    r.headers = { Authorization: 'Bearer ' + tok, Accept: 'application/vnd.github.raw+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'positive-milestones-widget' };
    r.timeoutInterval = 12;
    const txt = await r.loadString();
    const code = r.response && r.response.statusCode;
    if (code === 401) throw new Error('Token ungültig');
    if (code === 403 || code === 404) throw new Error('Kein Zugriff auf ' + repo);
    if (code && code >= 400) throw new Error('GitHub ' + code);
    const data = JSON.parse(txt);
    if (!Array.isArray(data.feed)) throw new Error('Datei ohne Feed');
    fm.writeString(CACHE, JSON.stringify(data));
    return prepare(data);
  } catch (e) {
    if (fm.fileExists(CACHE)) { const d = prepare(JSON.parse(fm.readString(CACHE))); d.stale = true; return d; }
    return { next: [], error: String(e.message || e) };
  }
}

function prepare(data) {
  const now = Date.now(), d0 = sod(now).getTime();
  const q = (args.widgetParameter || '').trim().toLowerCase();
  let next = (data.feed || []).filter(e => e.t >= (e.allDay ? d0 : now - 60e3));
  if (q) next = next.filter(e => `${e.title} ${e.label || ''} ${e.cat || ''}`.toLowerCase().includes(q));
  return { next, updated: data.updated || 0, q };
}

// ---------- Countdown ----------
function sod(t) { const d = new Date(t); d.setHours(0, 0, 0, 0); return d; }
function countdown(e) {
  const now = Date.now(), ms = e.t - now, d = Math.round((sod(e.t) - sod(now)) / DAY);
  if (e.allDay && d === 0) return { big: 'Heute', unit: '' };
  if (!e.allDay && ms <= 0) return { big: 'Jetzt', unit: '' };
  if (ms > 0 && ms < H48) {
    if (ms < 36e5) return { big: String(Math.max(1, Math.ceil(ms / 6e4))), unit: 'Min' };
    return { big: String(Math.floor(ms / 36e5)), unit: 'Std ' + Math.floor(ms % 36e5 / 6e4) + ' Min' };
  }
  if (d === 1) return { big: '1', unit: 'Tag' };
  return { big: String(d), unit: 'Tage' };
}
function short(e) {
  const c = countdown(e);
  if (!c.unit) return c.big;
  return `${c.big} ${c.unit.startsWith('Tag') ? 'T' : c.unit.split(' ')[0]}`;
}
function dateText(e, withDay = true) {
  const df = new DateFormatter(); df.locale = 'de_DE';
  df.dateFormat = (withDay ? 'EEE, ' : '') + (e.allDay ? 'd. MMM' : 'd. MMM, HH:mm');
  return df.string(new Date(e.t)) + (e.allDay ? '' : ' Uhr');
}
function nextRefresh(list) {
  // unter 48 h alle 5 Min (Minuten-Countdown), sonst stündlich, spätestens kurz nach Mitternacht
  const soon = list.length && list[0].t - Date.now() < H48;
  const mid = sod(Date.now()).getTime() + DAY + 60e3;
  return new Date(Math.min(Date.now() + (soon ? 5 : 60) * 6e4, mid));
}
function colorOf(e) {
  const h = /^#[0-9a-f]{6}$/i.test(e.color || '') ? e.color : '#ff4f12';
  const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) < 40 ? C.ink : new Color(h); // Schwarz („Privat“) auf dunklem Grund → Off-White
}

// ---------- Bausteine ----------
function txt(stack, s, font, color, lines = 1) {
  const t = stack.addText(s); t.font = font; t.textColor = color; t.lineLimit = lines; return t;
}
function dotRow(w, e, size) {
  const r = w.addStack(); r.centerAlignContent();
  const d = r.addText('●'); d.font = Font.systemFont(size - 5); d.textColor = colorOf(e);
  r.addSpacer(5);
  return r;
}

// Messband: die nächsten 60 Tage, Heute links, Etappen als farbige Punkte
function ruler(list, width) {
  const h = 34, dc = new DrawContext(); dc.size = new Size(width, h); dc.opaque = false; dc.respectScreenScale = true;
  const span = 60 * DAY, t0 = sod(Date.now()).getTime(), X = t => 6 + (t - t0) / span * (width - 12);
  dc.setFillColor(C.line); dc.fillRect(new Rect(0, 20, width, 1));
  for (let i = 0; i <= 60; i++) {
    const day = new Date(t0 + i * DAY), x = X(day.getTime());
    const major = day.getDate() === 1, tall = major ? 9 : day.getDay() === 1 ? 5 : 0;
    if (tall) { dc.setFillColor(major ? C.mute : C.line); dc.fillRect(new Rect(x, 21 - tall, 1, tall)); }
    if (major) {
      const df = new DateFormatter(); df.locale = 'de_DE'; df.dateFormat = 'MMM';
      dc.setTextColor(C.mute); dc.setFont(Font.mediumSystemFont(9));
      dc.drawText(df.string(day).replace('.', ''), new Point(x + 3, 0));
    }
  }
  dc.setFillColor(C.acc); dc.fillRect(new Rect(X(Date.now()), 8, 1.5, 18));
  for (const e of list.filter(e => e.t < t0 + span).reverse()) {
    dc.setFillColor(colorOf(e)); dc.fillEllipse(new Rect(X(e.t) - 3.5, 17, 7, 7));
  }
  return dc.getImage();
}

// ---------- Widget ----------
async function build(fam) {
  const data = await load();
  const list = data.next || [];
  const w = new ListWidget();
  w.refreshAfterDate = nextRefresh(list);
  w.url = APP_URL;

  const empty = data.error === 'setup' ? 'Einmal in Scriptable öffnen und Zugang eintragen'
    : data.error ? 'Keine Verbindung: ' + data.error
    : data.q ? `Nichts zu „${data.q}“` : 'Noch nichts geplant';

  // ---------- Sperrbildschirm ----------
  if (fam === 'accessoryInline') {
    w.addText(list[0] ? `${list[0].title} · ${short(list[0])}` : 'Keine Etappe');
    return w;
  }
  if (fam === 'accessoryCircular') {
    w.addAccessoryWidgetBackground = true;
    const e = list[0], c = e ? countdown(e) : { big: '–', unit: '' };
    const s = w.addStack(); s.layoutVertically(); s.centerAlignContent();
    const top = s.addStack(); top.addSpacer();
    const b = top.addText(c.big); b.font = Font.heavySystemFont(c.big.length > 3 ? 13 : 22); b.minimumScaleFactor = 0.5; b.lineLimit = 1;
    top.addSpacer();
    const bot = s.addStack(); bot.addSpacer();
    const u = bot.addText(c.unit ? c.unit.split(' ')[0] : (e ? '★' : ' ')); u.font = Font.mediumSystemFont(10);
    bot.addSpacer();
    return w;
  }
  if (fam === 'accessoryRectangular') {
    const e = list[0];
    if (!e) { txt(w, 'Milestones', Font.boldSystemFont(14), Color.white()); txt(w, empty, Font.systemFont(12), Color.white(), 2); return w; }
    const c = countdown(e);
    txt(w, e.title, Font.boldSystemFont(14), Color.white());
    const t = txt(w, c.unit ? `${c.big} ${c.unit}` : c.big, Font.heavySystemFont(20), Color.white()); t.minimumScaleFactor = 0.6;
    txt(w, dateText(e), Font.systemFont(11), Color.white());
    return w;
  }

  // ---------- Home-Bildschirm ----------
  const g = new LinearGradient(); g.colors = [C.bg2, C.bg]; g.locations = [0, 1]; w.backgroundGradient = g;
  const small = fam === 'small', large = fam === 'large' || fam === 'extraLarge';
  w.setPadding(small ? 13 : 15, 15, small ? 11 : 13, 15);

  const head = w.addStack(); head.centerAlignContent();
  txt(head, small ? 'MILESTONES' : 'POSITIVE MILESTONES', Font.heavySystemFont(10), C.mute);
  head.addSpacer();
  if (data.stale) txt(head, 'offline', Font.mediumSystemFont(9), C.mute);
  else if (!small && data.q) txt(head, data.q.toUpperCase(), Font.heavySystemFont(9), C.acc);
  w.addSpacer(small ? 5 : 7);

  if (!list.length) {
    txt(w, empty, Font.semiboldSystemFont(14), C.ink, 3);
    w.addSpacer();
    return w;
  }

  const e = list[0], col = colorOf(e), c = countdown(e);
  const tr = dotRow(w, e, 14);
  txt(tr, e.title, Font.boldSystemFont(small ? 14 : 16), C.ink, small ? 2 : 1);
  if (e.label) { const l = txt(w, e.label, Font.mediumSystemFont(11), C.mute); if (!small) l.lineLimit = 1; }
  w.addSpacer(small ? 0 : 2);

  const row = w.addStack(); row.bottomAlignContent();
  const big = row.addText(c.big); big.font = Font.heavySystemFont(large ? 68 : small ? 44 : 50); big.textColor = col; big.minimumScaleFactor = 0.45; big.lineLimit = 1;
  row.addSpacer(6);
  const us = row.addStack(); us.layoutVertically();
  txt(us, c.unit, Font.semiboldSystemFont(12), C.mute);
  us.addSpacer(large ? 12 : 8);
  txt(w, dateText(e, !small), Font.systemFont(11), C.mute);

  if (!small) {
    w.addSpacer(large ? 10 : 7);
    const n = large ? 6 : 2;
    for (const x of list.slice(1, 1 + n)) {
      const r = dotRow(w, x, 13);
      const ts = r.addStack(); ts.layoutVertically();
      txt(ts, x.title, Font.semiboldSystemFont(13), C.ink);
      if (large) txt(ts, (x.label ? x.label + ' · ' : '') + dateText(x), Font.systemFont(10), C.mute);
      r.addSpacer(8);
      txt(r, short(x), Font.heavySystemFont(13), x.t - Date.now() < 7 * DAY ? C.acc : C.ink);
      w.addSpacer(large ? 6 : 4);
    }
    if (large) {
      w.addSpacer();
      const img = w.addImage(ruler(list, 310)); img.imageSize = new Size(310, 34); img.centerAlignImage();
      return w;
    }
  }
  w.addSpacer();
  return w;
}

// ---------- Start ----------
if (config.runsInWidget || config.runsInAccessoryWidget) {
  Script.setWidget(await build(config.widgetFamily || 'medium'));
} else {
  if (!getCfg().tok) await askCfg();
  const m = new Alert();
  m.title = 'Positive milestones';
  m.message = getCfg().tok ? `Verbunden mit ${getCfg().repo}` : 'Noch kein Zugang eingetragen.';
  ['Vorschau klein', 'Vorschau mittel', 'Vorschau groß', 'Zugang ändern', 'App öffnen'].forEach(t => m.addAction(t));
  m.addCancelAction('Fertig');
  const i = await m.present();
  if (i === 0) await (await build('small')).presentSmall();
  if (i === 1) await (await build('medium')).presentMedium();
  if (i === 2) await (await build('large')).presentLarge();
  if (i === 3 && await askCfg()) await (await build('medium')).presentMedium();
  if (i === 4) Safari.open(APP_URL);
}
Script.complete();
