// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-gray; icon-glyph: flag-checkered;

// Positive milestones – Countdown-Widget (v2.2.3) für Scriptable · iPhone, iPad (und Mac über die iPhone-Widgets)
// Liest milestones.json aus deinem privaten GitHub-Repo – dieselbe Datei, die die PWA schreibt.
// Größen: klein, mittel, groß (mit 60-Tage-Messband), Sperrbildschirm (rechteckig, rund, Textzeile).
// Parameter (optional, beim Widget eintragen): eine Kategorie („Familie“) zeigt nur diese Etappen,
// ein Stück eines Titels („Luisa“) heftet diese Etappe groß nach links,
// „einzeln“ bzw. „einzeln: Luisa“ zeigt eine einzige Etappe mit Details über die ganze Kachel.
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
  mute: new Color('#8d8d86'), line: new Color('#2a2a28'), rule: new Color('#3b3b37'), acc: new Color('#ff4f12'),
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
  const raw = (args.widgetParameter || '').trim(), sm = raw.match(/^(einzeln|detail|details)\b\s*:?\s*(.*)$/i);
  const q = (sm ? sm[2] : raw).trim().toLowerCase();
  let next = (data.feed || []).filter(e => e.t >= (e.allDay ? d0 : now - 60e3));
  if (q && !sm) {
    // Parameter = Kategorie → nur diese Etappen; sonst = Titel → diese Etappe groß links, Rest wie gewohnt
    if (next.some(e => (e.cat || '').toLowerCase() === q)) next = next.filter(e => (e.cat || '').toLowerCase() === q);
    else { const i = next.findIndex(e => `${e.title} ${e.label || ''}`.toLowerCase().includes(q)); if (i > 0) next.unshift(next.splice(i, 1)[0]); }
  }
  // Liste: jede Etappe nur einmal (nächster Termin); Messband bekommt alle Termine
  const seen = new Set(), uniq = next.filter(e => { const k = e.title + '|' + (e.color || ''); if (seen.has(k)) return false; seen.add(k); return true; });
  return { next: uniq, all: next, items: data.items || [], updated: data.updated || 0, q, single: sm ? { q } : null };
}

// ---------- Countdown ----------
function sod(t) { const d = new Date(t); d.setHours(0, 0, 0, 0); return d; }
function countdown(e) {
  const now = Date.now(), ms = e.t - now, d = Math.round((sod(e.t) - sod(now)) / DAY);
  if (e.allDay && d === 0) return { big: 'Heute', unit: '' };
  if (!e.allDay && ms <= 0) return { big: 'Jetzt', unit: '' };
  if (!e.allDay && ms > 0 && ms < H48) { // Stunden nur bei Terminen mit Uhrzeit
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

// ---------- Typo & Bausteine ----------
// Große Zahlen: schmal und schwarz wie die Archivo-„narrow“-Ziffern der App
const NUM = s => new Font('HelveticaNeue-CondensedBlack', s);
const ICON = { familie: 'heart.fill', privat: 'star.fill', 'gesundheit & sport': 'figure.run', projekt: 'hammer.fill', lernen: 'book.fill', job: 'briefcase.fill' };

function txt(stack, s, font, color, lines = 1) {
  const t = stack.addText(s); t.font = font; t.textColor = color; t.lineLimit = lines; return t;
}
function hline(p) { const l = p.addStack(); l.size = new Size(0, 0.5); l.backgroundColor = C.rule; l.addSpacer(); }
function vline(p) { const l = p.addStack(); l.layoutVertically(); l.size = new Size(0.5, 0); l.backgroundColor = C.rule; l.addSpacer(); }
const unitOf = c => c.unit ? c.unit.split(' ')[0] : '';
function listDate(e) {
  const df = new DateFormatter(); df.locale = 'de_DE';
  df.dateFormat = e.allDay ? 'EEE d. MMM' : 'EEE d. MMM, HH:mm';
  return df.string(new Date(e.t)).replace(/\.,? /, ' ');
}

// Hervorgehobene Etappe: Kategorie, Titel, große Zahl, Einheit + Datum, Symbol
function featured(p, e, { numSize, titleSize, showIcon = true }) {
  const col = colorOf(e), c = countdown(e);
  const chip = p.addStack(); chip.centerAlignContent();
  const dot = chip.addText('●'); dot.font = Font.systemFont(7); dot.textColor = col;
  chip.addSpacer(4);
  txt(chip, (e.cat || 'Milestone').toUpperCase(), Font.heavySystemFont(9), C.mute);
  p.addSpacer(3);
  txt(p, e.title, Font.boldSystemFont(titleSize), C.ink, 2).minimumScaleFactor = 0.8;
  p.addSpacer();
  const n = txt(p, c.big, NUM(c.unit ? numSize : numSize * 0.62), col);
  n.minimumScaleFactor = 0.4;
  p.addSpacer(1);
  const bot = p.addStack(); bot.bottomAlignContent();
  const info = bot.addStack(); info.layoutVertically();
  txt(info, c.unit || 'Es ist so weit', Font.semiboldSystemFont(12), C.ink);
  const sub = txt(info, (e.label ? e.label + ' · ' : '') + dateText(e, false), Font.systemFont(11), C.mute); sub.minimumScaleFactor = 0.8;
  if (showIcon) {
    bot.addSpacer();
    const sym = SFSymbol.named(ICON[(e.cat || '').toLowerCase()] || 'flag.checkered');
    const img = bot.addImage(sym.image); img.imageSize = new Size(18, 18); img.tintColor = col;
  }
}

// Listenzeile: Titel + Datum links, Zahl + Einheit rechtsbündig in Etappenfarbe
function row(p, e, numSize = 26) {
  const c = countdown(e), r = p.addStack(); r.centerAlignContent();
  const l = r.addStack(); l.layoutVertically();
  txt(l, e.title, Font.boldSystemFont(14), C.ink);
  l.addSpacer(1);
  txt(l, (e.label ? e.label + ' · ' : '') + listDate(e), Font.systemFont(11), C.mute);
  r.addSpacer();
  const n = r.addStack(); n.layoutVertically(); n.size = new Size(52, 0);
  const a = n.addStack(); a.addSpacer();
  const b = txt(a, c.big, NUM(c.unit ? numSize : numSize * 0.7), colorOf(e)); b.minimumScaleFactor = 0.5;
  const u = n.addStack(); u.addSpacer();
  txt(u, unitOf(c) || ' ', Font.mediumSystemFont(10), C.mute);
}

function rows(p, list) {
  list.forEach((e, i) => { if (i) { p.addSpacer(); hline(p); p.addSpacer(); } row(p, e); });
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

// ---------- Einzel-Ansicht: eine Etappe mit Details ----------
// Parameter „einzeln“ (nächste Etappe) oder „einzeln: Luisa“ (Etappe, deren Titel das enthält).
const CAT = { privat: ['Privat', '#0a0a0a'], familie: ['Familie', '#ff4f12'], gesundheit: ['Gesundheit & Sport', '#00a37a'], projekt: ['Projekt', '#2847ff'], lernen: ['Lernen', '#8d5cf6'], job: ['Job', '#9a9a92'] };
const RHYTHM = { weekly: 'Wöchentlich', monthly: 'Monatlich', yearly: 'Jährlich' };
const KIND = { once: 'Einmalig', ongoing: 'Dauer-Event', recurring: 'Wiederkehrend' };
const isD = s => /^\d{4}-\d{2}-\d{2}$/.test(s || ''), isT = s => /^\d{2}:\d{2}$/.test(s || '');
const pd = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const at = (s, t) => { const d = pd(s); if (isT(t)) { const [h, m] = t.split(':').map(Number); d.setHours(h, m); } return d; };
const dayDiff = (a, b) => Math.round((sod(b) - sod(a)) / DAY);
function fmtD(d, f = 'd. MMM yyyy') { const df = new DateFormatter(); df.locale = 'de_DE'; df.dateFormat = f; return df.string(d); }
function age(a, b) {
  let y = b.getFullYear() - a.getFullYear(), m = b.getMonth() - a.getMonth();
  if (b.getDate() < a.getDate()) m--; if (m < 0) { y--; m += 12; }
  return [[y, 'Jahr', 'Jahre'], [m, 'Monat', 'Monate']].filter(x => x[0] > 0).map(([n, s, p]) => `${n} ${n === 1 ? s : p}`).join(', ') || 'unter 1 Monat';
}
function mix(hex, t) { // Etappenfarbe auf Schwarz, t = Anteil der Farbe (wie color-mix in der App)
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)), b = [10, 10, 10];
  return new Color('#' + c.map((v, i) => Math.round(v * t + b[i] * (1 - t)).toString(16).padStart(2, '0')).join(''));
}

function pickItem(data, q) {
  const items = (data.items || []).filter(i => !i.done);
  const byTitle = s => items.find(i => (i.title || '').toLowerCase() === s.toLowerCase());
  if (q) { const hit = items.find(i => (i.title || '').toLowerCase().includes(q)); if (hit) return hit; }
  for (const e of data.all || []) { const it = byTitle(e.title); if (it) return it; } // sonst: nächste Etappe
  return null;
}

// Alles, was die Einzel-Ansicht zeigt – gerechnet wie die Karten in der App
function details(it, data) {
  const now = new Date(), cat = CAT[it.cat] || CAT.privat;
  const hex = /^#[0-9a-f]{6}$/i.test(it.color || '') ? it.color : cat[1];
  const r = { title: it.title, note: it.note || '', cat: cat[0], kind: KIND[it.kind] || '', hex, col: colorOf({ color: hex }),
    big: '', unit: '', sub: '', when: '', p: null, pl: ['', ''], spec: [], subs: [], e: null };
  const put = (t, allDay, sub) => { const e = { t: +t, allDay }; const c = countdown(e); r.e = e; r.big = c.big; r.unit = c.unit; r.sub = sub || ''; r.when = dateText(e); };
  const pct = (a, b) => b - a > 0 ? Math.min(1, Math.max(0, (now - a) / (b - a))) : 1;

  if (it.kind === 'recurring' && isD(it.date)) {
    const b = at(it.date, it.time), n = (data.all || []).find(e => e.title === it.title);
    if (n) {
      put(n.t, n.allDay, n.label ? 'bis ' + n.label : '');
      const prev = new Date(n.t);
      if (it.recur === 'weekly') prev.setDate(prev.getDate() - 7); else if (it.recur === 'monthly') prev.setMonth(prev.getMonth() - 1); else prev.setFullYear(prev.getFullYear() - 1);
      const from = prev < b ? b : prev; r.p = pct(from, new Date(n.t)); r.pl = [fmtD(from, 'd. MMM'), n.label || fmtD(new Date(n.t), 'd. MMM')];
      r.spec.push(['Nächstes Mal', fmtD(new Date(n.t), 'EEE, d. MMM yyyy')]);
    }
    if (b < now && it.recur === 'yearly') r.spec.push(['Vergangen', age(b, now)]);
    r.spec.push(['Ursprung', fmtD(b)], ['Rhythmus', RHYTHM[it.recur] || '']);
  } else if (it.kind === 'ongoing' && isD(it.start)) {
    const s = at(it.start, it.time), end = isD(it.date) ? pd(it.date) : null;
    if (s > now) put(s, !isT(it.time), 'bis zum Start');
    else if (!end) { const d = dayDiff(s, now); r.big = String(d); r.unit = d === 1 ? 'Tag' : 'Tage'; r.sub = 'dabei'; r.when = 'seit ' + fmtD(s); }
    else if (sod(end) >= sod(now)) { put(end, true, 'noch'); r.p = pct(s, end); r.pl = [fmtD(s, 'd. MMM'), fmtD(end, 'd. MMM')]; }
    else { r.big = '✓'; r.unit = 'beendet'; r.when = fmtD(end); }
    r.spec.push(['Beginn', fmtD(s)], ['Ende', end ? fmtD(end) : 'offen']);
    if (end) r.spec.push(['Dauer', `${dayDiff(s, end) + 1} Tage`]);
    if (r.p !== null) r.spec.push(['Geschafft', `${Math.round(r.p * 100)} %`]);
  } else if (isD(it.date)) {
    const t = at(it.date, it.time);
    put(t, !isT(it.time), '');
    const d = dayDiff(now, t);
    if (d > 13) r.sub = `≈ ${Math.round(d / 7)} Wochen`;
    r.spec.push(['Ziel', fmtD(t, 'EEE, d. MMM yyyy') + (isT(it.time) ? ', ' + it.time : '')]);
    if (isD(it.start)) { const s = pd(it.start); r.p = pct(s, t); r.pl = [fmtD(s, 'd. MMM'), fmtD(t, 'd. MMM')]; r.spec.push(['Start', fmtD(s)], ['Zeit vergangen', `${Math.round(r.p * 100)} %`]); }
  }
  // kleine Milestones: die zwei letzten und die zwei nächsten
  const subs = (it.subs || []).filter(s => isD(s.date) && s.title).map(s => ({ d: at(s.date, s.time), title: s.title, note: s.note || '' })).sort((a, b) => a.d - b.d);
  const past = subs.filter(s => s.d < now), fut = subs.filter(s => s.d >= now);
  r.subs = [...past.slice(-2).map(s => ({ ...s, past: true })), ...fut.slice(0, 2)];
  return r;
}

// Balken als breites, flaches Bild: ohne imageSize füllt es die verfügbare Breite, die Höhe folgt dem Seitenverhältnis
function bar(r, width, h = 6, mono = false) {
  const dc = new DrawContext(); dc.size = new Size(width, h); dc.opaque = false; dc.respectScreenScale = true;
  const track = new Path(); track.addRoundedRect(new Rect(0, 0, width, h), h / 2, h / 2);
  dc.addPath(track); dc.setFillColor(mono ? new Color('#ffffff', 0.3) : mix(r.hex, 0.3)); dc.fillPath();
  const fw = Math.max(h, width * (r.p || 0)), fill = new Path(); fill.addRoundedRect(new Rect(0, 0, fw, h), h / 2, h / 2);
  dc.addPath(fill); dc.setFillColor(mono ? Color.white() : r.col); dc.fillPath();
  return dc.getImage();
}
function ring(r, size = 60) { // Fortschrittsring für den runden Sperrbildschirm
  const dc = new DrawContext(); dc.size = new Size(size, size); dc.opaque = false; dc.respectScreenScale = true;
  const c = size / 2, rad = size / 2 - 4, arc = (from, to, color) => {
    const p = new Path(), steps = Math.max(2, Math.ceil((to - from) * 90));
    for (let i = 0; i <= steps; i++) { const a = -Math.PI / 2 + 2 * Math.PI * (from + (to - from) * i / steps); const pt = new Point(c + rad * Math.cos(a), c + rad * Math.sin(a)); i ? p.addLine(pt) : p.move(pt); }
    dc.addPath(p); dc.setStrokeColor(color); dc.setLineWidth(5); dc.strokePath();
  };
  arc(0, 1, new Color('#ffffff', 0.25)); if (r.p > 0) arc(0, r.p, Color.white());
  return dc.getImage();
}

const DUP = /^(Nächstes Mal|Ziel|Geschafft|Zeit vergangen)$/; // steht schon links bzw. am Balken
function specRows(p, spec, n) {
  spec.slice(0, n).forEach((x, i) => {
    if (i) { p.addSpacer(4); hline(p); p.addSpacer(4); }
    const row = p.addStack(); row.centerAlignContent();
    txt(row, x[0], Font.systemFont(12), C.mute); row.addSpacer();
    txt(row, x[1], Font.semiboldSystemFont(12), C.ink);
  });
}
function bigBlock(p, r, size) {
  const b = txt(p, r.big || '–', NUM(r.unit ? size : size * 0.62), r.col); b.minimumScaleFactor = 0.4;
  const u = p.addStack(); u.layoutVertically();
  txt(u, [r.unit, r.sub].filter(Boolean).join(' ') || ' ', Font.semiboldSystemFont(12), C.ink).minimumScaleFactor = 0.8;
  txt(u, r.when, Font.systemFont(11), C.mute).minimumScaleFactor = 0.8;
}
function head(p, r, iconSize = 16, short = false) {
  const h = p.addStack(); h.centerAlignContent();
  const dot = h.addText('●'); dot.font = Font.systemFont(7); dot.textColor = r.col;
  h.addSpacer(4);
  txt(h, (short ? r.cat : `${r.cat} · ${r.kind}`).toUpperCase(), Font.heavySystemFont(9), C.mute);
  h.addSpacer();
  const img = h.addImage(SFSymbol.named(ICON[r.cat.toLowerCase()] || 'flag.checkered').image); img.imageSize = new Size(iconSize, iconSize); img.tintColor = r.col;
}
function progress(p, r) {
  if (r.p === null) return false;
  p.addImage(bar(r, 1200, 18));
  p.addSpacer(3);
  const l = p.addStack();
  txt(l, r.pl[0], Font.mediumSystemFont(9), C.mute); l.addSpacer();
  txt(l, `${Math.round(r.p * 100)} %`, Font.heavySystemFont(9), r.col); l.addSpacer();
  txt(l, r.pl[1], Font.mediumSystemFont(9), C.mute);
  return true;
}

function single(w, fam, data) {
  const it = pickItem(data, data.single.q);
  const lock = fam.startsWith('accessory');
  if (!it) {
    const msg = data.error === 'setup' ? 'Einmal in Scriptable öffnen und Zugang eintragen' : data.error ? 'Keine Verbindung: ' + data.error : data.single.q ? `Keine Etappe zu „${data.single.q}“` : 'Noch nichts geplant';
    txt(w, msg, Font.semiboldSystemFont(13), lock ? Color.white() : C.ink, 3);
    if (!lock) w.backgroundColor = C.bg;
    return w;
  }
  const r = details(it, data);
  w.refreshAfterDate = nextRefresh(r.e ? [r.e] : []);

  // ---------- Sperrbildschirm ----------
  if (fam === 'accessoryInline') { w.addText(`${r.title} · ${r.unit ? r.big + ' ' + r.unit : r.big}`); return w; }
  if (fam === 'accessoryCircular') {
    w.addAccessoryWidgetBackground = r.p === null;
    if (r.p !== null) w.backgroundImage = ring(r);
    const s = w.addStack(); s.layoutVertically();
    const a = s.addStack(); a.addSpacer(); const b = a.addText(r.big); b.font = NUM(r.big.length > 3 ? 14 : 22); b.minimumScaleFactor = 0.5; a.addSpacer();
    const u = s.addStack(); u.addSpacer(); const t = u.addText(unitOf({ unit: r.unit }) || ' '); t.font = Font.mediumSystemFont(9); u.addSpacer();
    return w;
  }
  if (fam === 'accessoryRectangular') {
    txt(w, r.title, Font.boldSystemFont(13), Color.white());
    const row = w.addStack(); row.bottomAlignContent();
    const b = txt(row, r.big, NUM(r.unit ? 26 : 18), Color.white()); b.minimumScaleFactor = 0.6;
    row.addSpacer(4); txt(row, [r.unit, r.sub].filter(Boolean).join(' '), Font.mediumSystemFont(11), Color.white());
    if (r.p !== null) { w.addSpacer(3); const img = w.addImage(bar(r, 150, 5, true)); img.imageSize = new Size(150, 5); }
    else txt(w, r.when, Font.systemFont(11), Color.white());
    return w;
  }

  // ---------- Home-Bildschirm: Hintergrund in der Etappenfarbe getönt, wie die Karten in der App ----------
  const g = new LinearGradient(); g.colors = [mix(r.hex === '#0a0a0a' ? '#f2f2ef' : r.hex, 0.2), mix(r.hex === '#0a0a0a' ? '#f2f2ef' : r.hex, 0.05)]; g.locations = [0, 1]; w.backgroundGradient = g;
  w.setPadding(14, 15, 14, 15);
  if (data.stale) { txt(w, 'offline · letzter Stand', Font.mediumSystemFont(9), C.mute); w.addSpacer(2); }

  if (fam === 'small') {
    head(w, r, 13, true); w.addSpacer(4);
    txt(w, r.title, Font.boldSystemFont(14), C.ink, 2).minimumScaleFactor = 0.8;
    w.addSpacer();
    bigBlock(w, r, 50);
    if (r.p !== null) { w.addSpacer(6); w.addImage(bar(r, 600, 18)); }
    return w;
  }

  if (fam === 'medium') {
    head(w, r); w.addSpacer(3);
    txt(w, r.title, Font.boldSystemFont(17), C.ink, 1).minimumScaleFactor = 0.75;
    if (r.note) txt(w, r.note, Font.systemFont(12), C.mute, r.p === null ? 2 : 1);
    w.addSpacer();
    const mid = w.addStack(); mid.bottomAlignContent();
    const left = mid.addStack(); left.layoutVertically(); bigBlock(left, r, 54);
    mid.addSpacer(18);
    const right = mid.addStack(); right.layoutVertically();
    specRows(right, r.spec.filter(x => !DUP.test(x[0])), 2);
    if (r.p !== null) { w.addSpacer(10); progress(w, r); }
    return w;
  }

  // groß
  head(w, r, 18); w.addSpacer(5);
  txt(w, r.title, Font.boldSystemFont(21), C.ink, 2).minimumScaleFactor = 0.8;
  if (r.note) { w.addSpacer(2); txt(w, r.note, Font.systemFont(13), C.mute, 2); }
  w.addSpacer();
  const spec = r.spec.filter(x => !DUP.test(x[0]));
  if (!r.subs.length) {
    // Wenig Inhalt → Poster: riesige Zahl, Einheit daneben, Eckdaten über die volle Breite
    const row = w.addStack(); row.bottomAlignContent();
    const b = txt(row, r.big || '–', NUM(r.unit ? (r.note ? 118 : 146) : 80), r.col); b.minimumScaleFactor = 0.35;
    row.addSpacer(12);
    const u = row.addStack(); u.layoutVertically();
    txt(u, r.unit || ' ', Font.boldSystemFont(17), C.ink).minimumScaleFactor = 0.8;
    if (r.sub) txt(u, r.sub, Font.semiboldSystemFont(13), C.ink, 2).minimumScaleFactor = 0.8;
    u.addSpacer(2);
    txt(u, r.when, Font.systemFont(12), C.mute, 2).minimumScaleFactor = 0.8;
    u.addSpacer(r.unit ? 14 : 6);
    row.addSpacer();
    if (spec.length) { w.addSpacer(12); hline(w); w.addSpacer(6); specRows(w, spec, r.note ? 2 : 3); }
    if (r.p !== null) { w.addSpacer(14); progress(w, r); }
    return w;
  }
  const mid = w.addStack(); mid.bottomAlignContent(); mid.size = new Size(0, 124);
  const left = mid.addStack(); left.layoutVertically(); left.size = new Size(140, 124); left.addSpacer(); bigBlock(left, r, 92);
  mid.addSpacer(12); vline(mid); mid.addSpacer(12);
  const right = mid.addStack(); right.layoutVertically(); right.size = new Size(0, 124); right.addSpacer();
  specRows(right, spec, 4);
  if (r.p !== null) { w.addSpacer(14); progress(w, r); }
  if (r.subs.length) {
    w.addSpacer(16); hline(w); w.addSpacer(8);
    txt(w, 'KLEINE MILESTONES', Font.heavySystemFont(9), C.mute); w.addSpacer(4);
    for (const s of r.subs.slice(0, 3)) {
      const row = w.addStack(); row.centerAlignContent();
      const d = row.addText(s.past ? '●' : '○'); d.font = Font.systemFont(9); d.textColor = r.col;
      row.addSpacer(6);
      txt(row, s.title, Font.semiboldSystemFont(12), C.ink).minimumScaleFactor = 0.85;
      row.addSpacer(6);
      txt(row, fmtD(s.d, 'd. MMM yy'), Font.systemFont(11), C.mute);
      w.addSpacer(3);
    }
  }
  return w;
}

// ---------- Widget ----------
async function build(fam) {
  const data = await load();
  const list = data.next || [];
  const w = new ListWidget();
  w.refreshAfterDate = nextRefresh(list);
  w.url = APP_URL;
  if (data.single) return single(w, fam, data);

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
    const b = top.addText(c.big); b.font = NUM(c.big.length > 3 ? 15 : 24); b.minimumScaleFactor = 0.5; b.lineLimit = 1;
    top.addSpacer();
    const bot = s.addStack(); bot.addSpacer();
    const u = bot.addText(c.unit ? unitOf(c) : (e ? '★' : ' ')); u.font = Font.mediumSystemFont(10);
    bot.addSpacer();
    return w;
  }
  if (fam === 'accessoryRectangular') {
    const e = list[0];
    if (!e) { txt(w, 'Milestones', Font.boldSystemFont(14), Color.white()); txt(w, empty, Font.systemFont(12), Color.white(), 2); return w; }
    const c = countdown(e);
    const r = w.addStack(); r.centerAlignContent();
    const b = txt(r, c.big, NUM(c.unit ? 34 : 24), Color.white()); b.minimumScaleFactor = 0.5;
    r.addSpacer(6);
    const l = r.addStack(); l.layoutVertically();
    txt(l, e.title, Font.boldSystemFont(13), Color.white(), 2);
    txt(l, [unitOf(c), listDate(e)].filter(Boolean).join(' · '), Font.systemFont(11), Color.white());
    return w;
  }

  // ---------- Home-Bildschirm ----------
  const g = new LinearGradient(); g.colors = [C.bg2, C.bg]; g.locations = [0, 1]; w.backgroundGradient = g;
  const small = fam === 'small', large = fam === 'large' || fam === 'extraLarge';
  w.setPadding(14, 15, 14, 15);

  if (!list.length) {
    txt(w, 'POSITIVE MILESTONES', Font.heavySystemFont(9), C.mute);
    w.addSpacer(6);
    txt(w, empty, Font.semiboldSystemFont(14), C.ink, 3);
    w.addSpacer();
    return w;
  }

  const [first, ...rest] = list;
  if (small) {
    featured(w, first, { numSize: 58, titleSize: 14 });
    return w;
  }

  // Kopf: hervorgehobene Etappe links │ die nächsten drei rechts
  const top = w.addStack();
  if (large) top.size = new Size(0, 150);
  const left = top.addStack(); left.layoutVertically(); left.size = new Size(large ? 132 : 116, 0);
  featured(left, first, { numSize: large ? 72 : 64, titleSize: 15 });
  top.addSpacer(12); vline(top); top.addSpacer(12);
  const right = top.addStack(); right.layoutVertically();
  if (rest.length) rows(right, rest.slice(0, 3));
  else { txt(right, 'Danach ist noch nichts geplant.', Font.systemFont(12), C.mute, 2); right.addSpacer(); }

  if (large) {
    const more = rest.slice(3, 6);
    w.addSpacer(10); hline(w); w.addSpacer(10);
    if (more.length) rows(w, more);
    if (more.length) w.addSpacer(10); else w.addSpacer();
    if (data.stale) { txt(w, 'offline · letzter Stand', Font.mediumSystemFont(9), C.mute); w.addSpacer(2); }
    const img = w.addImage(ruler(data.all || list, 310)); img.imageSize = new Size(310, 34); img.centerAlignImage();
  }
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
