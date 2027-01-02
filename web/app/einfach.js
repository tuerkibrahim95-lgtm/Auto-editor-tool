/* Schnittplatz als App: einfacher Modus, Werkzeuge in Gruppen, Erklärungen (docs/ABNAHME.md, E1 bis E15 und Z1 bis Z9).
   Für Leute, die noch nie geschnitten haben: Video wählen, Stil antippen, Video sichern. Gerechnet wird mit der
   vorhandenen Automatik (SP.auto) und dem Export der Seite; hier wird nur eingestellt und gezeigt.
   Die Profi-Werkzeuge bleiben hinter „Alle Werkzeuge für Profis“: sechs Gruppen statt 14 Reitern, jede Seite und
   jeder benannte Bereich mit einem „?“ (Texte in app/erklaerungen.js).
   Gegenstück in der Seite: die Stellen mit SPAppUI, SP.panelTop und SP.styleFor (tools/prepare_assets.py, PATCHES). */
(function () {
  'use strict';
  const D = document, app = D.getElementById('app');
  if (!app || window.SPAppUI) return;

  /* ---------- Bausteine ---------- */
  const el = (tag, a, ...kids) => {
    const e = D.createElement(tag);
    if (a) for (const [k, v] of Object.entries(a)) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k === 'style') e.setAttribute('style', v);
      else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : String(v));
    }
    for (const c of kids.flat(3)) if (c != null && c !== false && c !== '') e.append(c.nodeType ? c : D.createTextNode(String(c)));
    return e;
  };
  const ICON = {
    kamera: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10.5l5-3v9l-5-3"/>',
    galerie: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M4 16.5l4.4-4.4a1.5 1.5 0 0 1 2.1 0l6.4 6.4"/><path d="M13.8 15.4l1.7-1.7a1.5 1.5 0 0 1 2.1 0l2.6 2.6"/><circle cx="15.4" cy="9.4" r="1.1"/>',
    sonne: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
    handy: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 17.6h2"/>',
    nochmal: '<path d="M4.6 14.6A8 8 0 1 0 6 7.3L4 9.4"/><path d="M4 4.8v4.6h4.6"/>',
    hoch: '<path d="m6 15 6-6 6 6"/>',
    runter: '<path d="m6 9 6 6 6-6"/>',
    links: '<path d="M15 18l-6-6 6-6"/>', rechts: '<path d="M9 18l6-6-6-6"/>', haken: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    pfeil: '<path d="M5 12h14M13 6l6 6-6 6"/>', plus: '<path d="M12 5v14M5 12h14"/>', weg: '<path d="M6 6l12 12M18 6L6 18"/>', stift: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
    ton: '<path d="M4 9.5v5h3.4L12 18.6V5.4L7.4 9.5z"/><path d="M15.4 9.2a4 4 0 0 1 0 5.6M17.9 6.6a7.6 7.6 0 0 1 0 10.8"/>',
    musik: '<path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
    sprache: '<path d="M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-8l-5 4v-4H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z"/><path d="M8 9h8M8 12h5"/>',
    sichern: '<path d="M12 4v11"/><path d="M7 10l5 5 5-5"/><path d="M5 20h14"/>',
    teilen: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/>',
    regler: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
    licht: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17M12 8h7.5M12 12h8.5M12 16h7.5"/>',
    schere: '<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><path d="M8 7.5L20 18M8 16.5L20 6"/>',
    frage: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.8"/><path d="M12 17h.01"/>',
    zahnrad: '<circle cx="12" cy="12" r="3"/><path d="M10.19 5.24 10.66 2.49h2.68l.47 2.75 1.69.7 2.28-1.61 1.89 1.89-1.61 2.28.7 1.69 2.75.47v2.68l-2.75.47-.7 1.69 1.61 2.28-1.89 1.89-2.28-1.61-1.69.7-.47 2.75h-2.68l-.47-2.75-1.69-.7-2.28 1.61-1.89-1.89 1.61-2.28-.7-1.69-2.75-.47v-2.68l2.75-.47.7-1.69-1.61-2.28 1.89-1.89 2.28 1.61z"/>',
    regie: '<path d="M4 11h16v8a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19z"/><path d="m4 11-.6-2.9a1.4 1.4 0 0 1 1.1-1.7l13.3-2.8a1.4 1.4 0 0 1 1.7 1.1l.5 2.4L4 11z"/><path d="m8.6 6 2 4.2M13.4 5l2 4.2"/>',
    untertitel: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M7 14.5h3.5M13.5 14.5H17M7 11h10"/>',
    mehr: '<path d="M5.5 12h.01M12 12h.01M18.5 12h.01" stroke-width="3.2"/>',
    ohr: '<path d="M7 9.5a5 5 0 0 1 10 0c0 3.6-3.4 3.9-3.4 6.9a2.9 2.9 0 0 1-5.4 1.4"/><path d="M9.8 9.9a2.2 2.2 0 0 1 4.4 0"/>',
    mikro: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>',
    play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/>', pause: '<path d="M8 5h3v14H8zM13 5h3v14h-3z" fill="currentColor" stroke="none"/>'
  };
  // Ein Satz Zeichen: Die Linie ist auf dem Bildschirm immer 1,8 Punkte stark, egal wie groß das Zeichen ist (Z6)
  const icon = (n, s = 22) => { const t = el('span', { class: 'ef-i', 'aria-hidden': 'true' }); t.innerHTML = `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="${(43.2 / s).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round">${ICON[n]}</svg>`; return t; };
  const btn = (label, fn, o = {}) => el('button', { type: 'button', class: 'ef-btn' + (o.cls ? ' ' + o.cls : ''), disabled: o.disabled, id: o.id, onclick: fn }, o.icon && icon(o.icon), el('span', null, label));
  const ib = (name, label, fn, o = {}) => el('button', { type: 'button', class: 'ef-ib' + (o.cls ? ' ' + o.cls : ''), 'aria-label': label, title: label, onclick: fn }, icon(name, o.size || 24));
  // Eine von mehreren Möglichkeiten nebeneinander. Gewechselt wird an Ort und Stelle: Die Markierung gleitet zur neuen Wahl, statt
  // dass der Bildschirm neu entsteht (Aussehen: .ef-seg)
  const segment = (label, opts, wahl, nehmen, o = {}) => {
    const art = o.radio ? 'aria-checked' : 'aria-pressed';
    return el('div', { class: 'ef-seg' + (o.cls ? ' ' + o.cls : ''), role: o.radio ? 'radiogroup' : 'group', 'aria-label': label }, opts.map(([k, l]) => el('button', { type: 'button', role: o.radio ? 'radio' : null, [art]: String(k === wahl), onclick: e => {
      const b = e.currentTarget; if (b.getAttribute(art) === 'true') return; for (const x of b.parentNode.children) x.setAttribute(art, String(x === b)); nehmen(k);
    } }, l)));
  };
  const und = l => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' und ' + l[l.length - 1]);
  // Zahlen bis zwölf als Wort („ein Versprecher und zwei Pausen“), darüber als Ziffern
  const WORT = ['zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf'];
  const zahl = (n, eins, viele) => (n === 1 ? 'ein' + (/^(Pause|Stelle)$/.test(eins) ? 'e' : '') + ' ' + eins : (WORT[n - 2] || n) + ' ' + viele);
  const SPx = () => window.SP;
  const zeit = t => { const s = Math.max(0, Math.round(t || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  // Handys nennen Videos nach Datum und Uhrzeit („VID_20261217_154512345“, „PXL_20261217_154600123.TS“, „20261217_154512“).
  // Abgeschnitten sieht so ein Name in der Reihenfolge überall gleich aus („VID_20…“): Dort steht dann, wann es aufgenommen wurde
  const KAMERA = /^(?:[a-z]{2,6}[_-])?(20\d\d)(\d\d)(\d\d)[_-]?(\d\d)(\d\d)(\d\d)\d{0,3}(?:[_.~-][a-z0-9]{1,12})*$/i;
  const aufnahme = name => {
    const m = KAMERA.exec(name || ''); if (!m) return null;
    const [, y, mo, d, h, mi, s] = m.map(Number); if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 59) return null;
    return { kurz: wann(new Date(y, mo - 1, d, h, mi)), sek: ':' + zz(s) };
  };
  // Zeitpunkte, wie man sie sagt: „heute, 15:46“, „gestern, 15:46“, „Dienstag, 15:46“, davor „17. Dezember, 15:46“
  const zz = x => String(x).padStart(2, '0'), TAGE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'], MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  const wann = d => {
    const h = new Date(), n = Math.round((new Date(h.getFullYear(), h.getMonth(), h.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
    return (n === 0 ? 'heute' : n === 1 ? 'gestern' : n > 1 && n < 7 ? TAGE[d.getDay()] : `${d.getDate()}. ${MONATE[d.getMonth()]}${d.getFullYear() === h.getFullYear() ? '' : ' ' + d.getFullYear()}`) + `, ${zz(d.getHours())}:${zz(d.getMinutes())}`;
  };
  const wannKurz = d => wann(d).replace(/^heute, /, '');
  // Bewegung nur, wenn das Handy sie nicht abgestellt hat („Animationen entfernen“)
  const bewegt = () => !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  // Tastimpuls in der App: „tipp“ bei einer Auswahl, „fertig“ und „fehler“ zu einem Ergebnis. Folgt der Einstellung
  // „Berührungsfeedback“ des Handys; im Browser passiert nichts.
  const haptik = art => { try { const N = window.SPAppNative; if (N && typeof N.haptic === 'function') N.haptic(art); } catch (e) { /* ohne */ } };
  // Die neue Länge zählt einmal von der alten herunter (nur sichtbar und mit Bewegung; der Endwert steht sonst sofort)
  const zaehlen = (e, von, bis) => {
    if (!(von > bis + 0.5) || !bewegt() || D.visibilityState !== 'visible') return e;
    e.setAttribute('aria-label', zeit(bis)); e.textContent = zeit(von);
    let t0 = 0; const f = now => { if (!t0) t0 = now + 250; const x = Math.max(0, Math.min(1, (now - t0) / 800)), k = 1 - Math.pow(1 - x, 3); e.textContent = zeit(von + (bis - von) * k); if (x < 1) requestAnimationFrame(f); };
    requestAnimationFrame(f); return e;
  };

  /* ---------- Was der einfache Modus sich merkt ---------- */
  const MEM = 'sp-einfach';
  const merk = (() => { try { return JSON.parse(localStorage.getItem(MEM) || '{}') || {}; } catch (e) { return {}; } })();
  const S = {
    // Das neue Aussehen soll jeder einmal sehen: Wer zuletzt in den Profi-Werkzeugen war, beginnt nach dem Update einmal hier
    modus: merk.modus === 'profi' && merk.aussehen === 2 ? 'profi' : 'einfach',
    stil: ['kino', 'tiktok', 'podcast', 'doku'].includes(merk.stil) ? merk.stil : 'kino',
    menge: ['weniger', 'normal', 'mehr'].includes(merk.menge) ? merk.menge : 'normal',
    schrift: ['aus', 'normal', 'gross'].includes(merk.schrift) ? merk.schrift : 'normal',
    musik: ['leiser', 'normal', 'lauter'].includes(merk.musik) ? merk.musik : 'normal',
    // Regie per Ansage: an (Ibos Entscheidung vom 15. Dezember 2026: „lass Regie drinnen“). Auf der Karte lässt sie sich ausschalten;
    // gemerkt wird nur, was man dort selbst gewählt hat (regieWahl). Das Feld „regie“ aus Fassung 2.0.78 zählt nicht: Dort stand
    // „aus“, ohne dass es jemand gewählt hatte.
    regieWahl: merk.regieWahl === 'an' || merk.regieWahl === 'aus' ? merk.regieWahl : undefined,
    regie: merk.regieWahl === 'aus' ? 'aus' : 'an',
    // Ton am Schnitt (app/schnittton.js). Leer: noch nichts ausgesucht, dann entscheidet der Stil
    schnittton: typeof merk.schnittton === 'string' && /^[a-z]{2,12}$/.test(merk.schnittton) ? merk.schnittton : '',
    // Bildbearbeitung: wie stark, 0 (Original) bis 1 (voll). Gilt auch für die nächsten Videos
    bild: typeof merk.bild === 'number' && merk.bild >= 0 && merk.bild <= 1 ? merk.bild : 1,
    // Gesang stimmen: wie stark, 0 (aus) bis 1 (Effekt). Leer: noch nichts gewählt, dann gilt „Pop“ (0,75). Gilt auch für die nächsten Videos
    gesang: typeof merk.gesang === 'number' && merk.gesang >= 0 && merk.gesang <= 1 ? merk.gesang : undefined,
    // Wie viele eigene Clips schon fertig wurden (bis 99) und ob die Regie-Karte schon offen war: Danach richtet sich der Tipp
    // zur Regie unter dem fertigen Clip (E14)
    clips: Number.isInteger(merk.clips) && merk.clips > 0 ? Math.min(99, merk.clips) : 0, karteOffen: merk.karteOffen === true,
    // Nur für dieses Video: von Hand gewählt, was es ist ('gesang' oder 'sprache'); leer: Die App hört selbst hinein.
    // alle: auch Stimmen stimmen, die die App für gesprochen hält
    art: undefined, alle: false,
    screen: 'start', stack: [], vonEinfach: false, work: null, bericht: null, gespeichert: null, stand: null, demo: false,
    // Wo die Untertitel stehen: gilt auch für die nächsten Videos
    lage: ['oben', 'mitte', 'unten'].includes(merk.lage) ? merk.lage : 'unten',
    // Von Hand an diesem einen Video (handHolen): zurückgeholte und herausgenommene Sätze, beantwortete Rückfragen der Regie,
    // Ausschnitt, Rauschen. capsY0: wo der Stil die Untertitel hinsetzt (für „Unten“)
    zurueck: [], raus: [], gesehen: [], nah: 'aus', rauschen: 'auto', titel: null, capsY0: null, handP: '', reiter: 'schnitt',
    // offen: Was unter „Ändern“ übernommen, aber noch nicht gerechnet ist: 'auto' (die Automatik muss neu laufen), 'nur' (nur das Video), ''
    offen: '', vorher: null, nurTon: false, nurBild: false, leer: '', musikBasis: null, entwurf: null, schnapp: null, fehler: '', waehlt: false
  };
  const merken = () => { try { localStorage.setItem(MEM, JSON.stringify({ aussehen: 2, modus: S.modus, stil: S.stil, menge: S.menge, schrift: S.schrift, musik: S.musik, schnittton: S.schnittton, regieWahl: S.regieWahl, bild: S.bild, gesang: S.gesang, clips: S.clips, karteOffen: S.karteOffen, lage: S.lage })); } catch (e) { /* nur für diese Sitzung */ } };

  const STILE = [['kino', 'Hollywood', 'Wie im Kino: warme Farben, ruhige Bewegung.'], ['tiktok', 'TikTok', 'Schnell: kräftige Farben, große Wörter.'], ['podcast', 'Podcast', 'Ruhig: dunkler, der Text auf einer Fläche.'], ['doku', 'Doku', 'Sachlich: weiche Farben, schlichte Schrift.']];
  // Gezeichnete Vorschau je Stil: Bild und Untertitel so, wie die Automatik sie setzt (X.STYLES, SP.CAPS, SP.LOOKS)
  const P0 = 'position:absolute;display:block;';
  const szene = (wand, boden, fenster, rahmen, person) => `<span style="${P0}left:7px;top:12px;width:20px;height:28px;box-sizing:border-box;background:${fenster};border:2px solid ${rahmen}"></span><span style="${P0}left:0;right:0;bottom:0;height:36px;background:${boden}"></span><span style="${P0}left:22px;top:36px;width:20px;height:21px;border-radius:50%;background:${person}"></span><span style="${P0}left:12px;top:56px;width:40px;height:64px;border-radius:20px 20px 0 0;background:${person}"></span>`;
  const balken = (w, c, x = '') => `<span style="display:block;width:${w}px;height:3px;border-radius:1px;background:${c};${x}"></span>`;
  const MINI = {
    kino: ['#6e4b33', szene('#6e4b33', '#22393b', '#2f5d63', '#4a3424', '#162425') + `<span style="${P0}inset:0;box-shadow:inset 0 0 18px rgba(0,0,0,.6)"></span><span style="${P0}left:8px;right:8px;top:74px;height:12px;border-radius:3px;background:rgba(12,12,12,.85);display:flex;align-items:center;justify-content:center;gap:3px">${balken(12, '#fff') + balken(16, '#ffc94d') + balken(8, '#fff')}</span>`],
    tiktok: ['#efe4c4', szene('#efe4c4', '#d8c9a0', '#7fb6c4', '#fff', '#1f6f66') + `<span style="${P0}left:0;top:0;width:40%;height:3px;background:#f0be3c"></span><span style="${P0}left:6px;right:6px;top:72px;height:14px;display:flex;align-items:center;justify-content:center;gap:3px">${['#fff', '#f0be3c', '#fff'].map((c, i) => `<span style="display:block;width:${[14, 18, 10][i]}px;height:7px;border-radius:2px;background:${c};box-shadow:0 0 0 1.5px #111"></span>`).join('')}</span>`],
    podcast: ['#262d36', szene('#262d36', '#1b2027', '#34475a', '#1b2027', '#4e6070') + `<span style="${P0}inset:0;box-shadow:inset 0 0 22px rgba(0,0,0,.7)"></span><span style="${P0}left:5px;right:5px;top:70px;height:22px;box-sizing:border-box;padding:0 5px;border-radius:3px;background:#111413;display:flex;flex-direction:column;justify-content:center;gap:4px">${balken(44, '#c9d3da', 'width:100%') + balken(27, '#c9d3da')}</span>`],
    doku: ['#b9b29c', szene('#b9b29c', '#8f8a76', '#8ea39a', '#d8d2bf', '#4a4f48') + `<span style="${P0}left:6px;right:6px;top:76px;height:9px;box-sizing:border-box;padding:0 4px;background:#101312;display:flex;align-items:center"><span style="display:block;width:100%;height:2px;background:#fff"></span></span>`]
  };
  const mini = k => { const s = el('span', { class: 'ef-mini', 'aria-hidden': 'true', style: 'background:' + MINI[k][0] }); s.innerHTML = MINI[k][1]; return s; };

  /* ---------- Schritt 2: jeder Stil am eigenen Video (docs/ABNAHME.md, E9) ---------- */
  // Wer zum ersten Mal ein Video macht, kann sich unter „Filmlook“ nichts vorstellen. Darum zeigt Schritt 2 ein Bild aus dem
  // eigenen Video in jedem der vier Stile: die Farben, wie die Automatik sie setzt (SP.gradeFor mit dem Look des Stils,
  // durch denselben Grader wie das fertige Video), und die Untertitel in der Art des Stils (SP.drawCard, drei Wörter als
  // Beispiel). Die gezeichneten Figuren bleiben, bis das Bild da ist, und wenn es sich nicht lesen lässt.
  let stilVor = null, stilVorLaeuft = '', stilVorAus = '';
  const stilKey = SP => { const P = SP.P, k = P.takes.find(q => (P.assets[q.asset] || {}).kind === 'video'); return k ? [P.id, k.asset, k.a0, staerke()].join('|') : ''; };
  const BEISPIELKARTE = () => ({ i: 0, t0: 0, end: 9, words: ['Das', 'wird', 'dein', 'Clip.'].map((w, i) => ({ text: w, t0: i * 0.3, t1: i * 0.3 + 0.28 })) });
  // Ein Bild so färben, wie die Automatik es im gewählten Stil täte (dieselbe Rechnung wie im fertigen Video)
  function gefaerbt(SP, asset, roh, stil, gr) {
    const c = D.createElement('canvas'); c.width = roh.width; c.height = roh.height; const x = c.getContext('2d', { alpha: false }), g = SP.gradeFor(asset, SP.P, { ...SP.auto.STYLES[stil].look, staerke: staerke() });
    if (g && gr) x.drawImage(gr.apply(roh, g, 0), 0, 0, c.width, c.height); else { if (g && SP.gradeFilter) x.filter = SP.gradeFilter(g); x.drawImage(roh, 0, 0, c.width, c.height); x.filter = 'none'; }
    return c;
  }
  // Untertitel im Stil, so groß und so hoch wie im fertigen Video
  const karteMalen = (SP, x, W, H, stil, karte, y = 0.73, mal = 1) => { const { label, ...cap } = SP.CAPS[SP.auto.STYLES[stil].caps]; SP.drawCard(x, W, H, 0.75, karte, { ...SP.P.captions, ...cap, on: true, y, size: cap.size * mal, stroke: (cap.stroke || 0) * mal }); };
  const graderFuer = SP => { try { return SP.grader ? SP.grader('stil') : null; } catch (e) { return null; } };
  async function stilHolen() {
    const SP = SPx(); if (!SP || !SP.P || !SP.still || !SP.gradeFor || !SP.drawCard || (SP.importing && SP.importing())) return;
    const key = stilKey(SP), d = (SP.tl && SP.tl.dur) || 0; if (!key || !d || (stilVor && stilVor.key === key) || stilVorLaeuft === key || stilVorAus === key) return;
    stilVorLaeuft = key;
    try {
      const P = SP.P, k = P.takes.find(q => (P.assets[q.asset] || {}).kind === 'video'), lang = Math.max(0.1, Math.min(d, k.b0 - k.a0));
      // ein Bild aus dem ersten Drittel des ersten Videos: Da ist meist schon jemand im Bild
      const paarS = await SP.still(Math.max(0, Math.min(lang - 0.05, lang * 0.35)), { paar: 1280 }); if (SP.loadFonts) await SP.loadFonts();
      if (stilKey(SP) !== key) return;      // inzwischen ein anderes Video
      const roh = paarS.roh, bilder = {}, gr = graderFuer(SP);
      const kacheln = {};      // für die Auswahl: dasselbe Bild ohne den Beispieltext, klein
      for (const [s] of STILE) { const c = bilder[s] = gefaerbt(SP, k.asset, roh, s, gr), t = kacheln[s] = D.createElement('canvas'); t.width = 256; t.height = Math.round(256 * c.height / c.width); const tx = t.getContext('2d'); tx.imageSmoothingQuality = 'high'; tx.drawImage(c, 0, 0, t.width, t.height); karteMalen(SP, c.getContext('2d', { alpha: false }), c.width, c.height, s, BEISPIELKARTE()); }      // das dritte Wort ist das gerade gesprochene
      if (gr && SP.freeGrader) SP.freeGrader('stil');
      stilVor = { key, bilder, kacheln, roh, asset: k.asset, ohne: null };
    } catch (e) { stilVorAus = key; console.info('Vorschau der Stile:', e && e.message); }
    finally { if (stilVorLaeuft === key) stilVorLaeuft = ''; }
    if (stilVor && stilVor.key === key) { if (S.screen === 'stil') stilMalen(); else if (S.screen === 'arbeit' && S.work && !S.work.canvas) render(); }
  }
  // Die Bilder in die Flächen zeichnen: groß auf die Bühne (ganz), klein in die Auswahl (ein Ausschnitt um die Augenhöhe, ohne die Untertitel)
  const stilBild = (c, quelle) => {
    const x = c.getContext('2d', { alpha: false }), sw = quelle.width, sh = Math.min(quelle.height, Math.round(sw * c.height / c.width)), sy = Math.round(Math.max(0, Math.min(quelle.height - sh, quelle.height * 0.47 - sh / 2)));
    x.imageSmoothingQuality = 'high'; x.drawImage(quelle, 0, sy, sw, sh, 0, 0, c.width, c.height);
    // dazu ein Wort in der Schrift des Stils, größer als im Video, damit man es hier noch erkennt
    try { karteMalen(SPx(), x, c.width, c.height, c.dataset.stil, { i: 0, t0: 0, end: 9, words: [{ text: 'Clip', t0: 0, t1: 0.9 }] }, 0.84, 2.3); } catch (e) { /* nur die Farbe */ }
    c.classList.add('da');
  };
  const stilBilder = () => { const SP = SPx(); return SP && SP.P && stilVor && stilVor.key === stilKey(SP) ? stilVor.bilder : null; };
  function stilMalen() {
    if (S.screen !== 'stil') return; const da = stilBilder(), gross = D.getElementById('ef-stil-vor'), box = D.getElementById('ef-vor'), von = stilTipp; stilTipp = null;
    if (box) box.classList.toggle('da', !!da);
    if (!da) return;
    if (gross) { malIn(gross, da[S.stil] || da.kino); gross.dataset.stil = S.stil; }
    for (const c of root.querySelectorAll('.ef-stil canvas[data-stil]:not(.da)')) { const q = (stilVor.kacheln || da)[c.dataset.stil]; if (q) { stilBild(c, q); const m = c.parentNode.querySelector('.ef-mini'); if (m) m.remove(); } }
    hinter = da[S.stil] || da.kino; aufbauen();
    // Eben gewechselt: Das neue Bild steht schon da, das alte wird entlang der Schnittkante weggezogen
    if (box && von && da[von] && von !== S.stil) { const K = STILE.map(q => q[0]); blende(box, da[von], K.indexOf(S.stil) > K.indexOf(von)); }
  }
  // Dasselbe Bild ohne den Beispieltext: Beim Rechnen stehen dort deine eigenen Wörter
  function stilOhne(stil) {
    const SP = SPx(), v = stilVor; if (!v || !SP || !SP.P || !v.key.startsWith(SP.P.id + '|') || !SP.P.assets[v.asset]) return null;
    if (v.ohne && v.ohne.stil === stil) return v.ohne.c;
    try { const gr = graderFuer(SP), c = gefaerbt(SP, v.asset, v.roh, stil, gr); if (gr && SP.freeGrader) SP.freeGrader('stil'); v.ohne = { stil, c }; return c; } catch (e) { return v.bilder[stil] || null; }
  }
  const stilWahl = k => { if (k === S.stil) return; stilTipp = S.stil; S.stil = k; merken(); stilStand(); stilMalen(); };
  // Auswahl und Satz zum Stil, an Ort und Stelle
  const stilStand = () => { for (const b of root.querySelectorAll('.ef-stil')) b.setAttribute('aria-checked', String(b.dataset.wahl === S.stil)); const h = D.getElementById('ef-stil-hin'); if (h) h.textContent = (STILE.find(q => q[0] === S.stil) || STILE[0])[2]; };
  // Über das Bild wischen wechselt den Stil: Die Kante folgt dem Finger. Vor dem ersten und nach dem letzten Stil gibt das Bild nur
  // ein Stück nach und federt zurück. Die Knöpfe darunter bleiben der sichtbare Weg.
  function wischen(box) {
    const K = STILE.map(q => q[0]); let x0 = 0, y0 = 0, t0 = 0, lage = '', ziel = '', vor = true, c = null, l = null, p = 0;
    const fertig = () => { if (c) c.remove(); if (l) l.remove(); c = l = null; lage = ''; ziel = ''; };
    const zurueck = () => { const g = D.getElementById('ef-stil-vor'), da = stilBilder(); if (g && da) malIn(g, da[S.stil]); };
    const bereit = dx => {
      vor = dx < 0; const da = stilBilder(), z = K[K.indexOf(S.stil) + (vor ? 1 : -1)], g = D.getElementById('ef-stil-vor'); blendeWeg(box); if (c) { c.remove(); l.remove(); c = l = null; }
      ziel = da && z && da[z] ? z : ''; if (!ziel || !g) return;
      c = leinwand({ class: 'ef-alt', 'aria-hidden': 'true' }, da[S.stil]); l = el('i', { class: 'ef-kante' }); malIn(g, da[ziel]); box.append(c, l);
    };
    const zeigen = dx => {
      const w = box.offsetWidth, h = box.offsetHeight, M = MA(); p = Math.max(0, Math.min(1, Math.abs(dx) / (w * 0.85)));
      if (ziel && c && M) { const a = vor ? 1 - p : p; c.style.clipPath = M.kante(a, w, h, !vor); l.style.transform = M.linie(a, w, h); } else if (stilBilder()) box.style.setProperty('--zug', (Math.sign(dx) * 54 * (1 - Math.exp(-Math.abs(dx) / 170))).toFixed(1) + 'px');
    };
    box.addEventListener('pointerdown', e => { if (e.button || !stilBilder() || !MA()) return; x0 = e.clientX; y0 = e.clientY; t0 = performance.now(); lage = 'offen'; });
    box.addEventListener('pointermove', e => {
      if (!lage) return; const dx = e.clientX - x0, dy = e.clientY - y0;
      if (lage === 'offen') { if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx)) { lage = ''; return; } if (Math.abs(dx) < 10) return; lage = 'zieht'; box.classList.add('ef-zieht'); try { box.setPointerCapture(e.pointerId); } catch (x) { /* ohne */ } bereit(dx); }
      if ((dx < 0) !== vor && Math.abs(dx) > 4) bereit(dx);
      zeigen(dx);
    });
    const los = e => {
      box.classList.remove('ef-zieht'); if (lage !== 'zieht') { lage = ''; return; } const dx = e.type === 'pointercancel' ? 0 : e.clientX - x0, schnell = performance.now() - t0 < 280 && Math.abs(dx) > 36, z = ziel, M = MA(), w = box.offsetWidth, h = box.offsetHeight;
      box.style.setProperty('--zug', '0px'); if (!z || !c) { fertig(); return; }
      const nehmen = p > 0.32 || schnell, von = vor ? 1 - p : p, bis = nehmen ? (vor ? 0 : 1) : vor ? 1 : 0, cc = c, ll = l, rechts = !vor; c = l = null; lage = ''; ziel = '';
      // Losgelassen: Weit genug gezogen, gilt der neue Stil sofort (Auswahl und Satz), das Bild läuft nach
      if (nehmen) { S.stil = z; merken(); haptik('tipp'); stilStand(); }
      ablauf(bewegt() ? Math.max(120, 300 * Math.abs(bis - von)) : 1, x => { if (!cc.isConnected) return false; const a = von + (bis - von) * x; cc.style.clipPath = M.kante(a, w, h, rechts); ll.style.transform = M.linie(a, w, h); }, { weich: x => 1 - Math.pow(1 - x, 3) })
        .then(() => { cc.remove(); ll.remove(); if (S.screen !== 'stil') return; if (nehmen) stilMalen(); else zurueck(); });
    };
    box.addEventListener('pointerup', los); box.addEventListener('pointercancel', los);
    return box;
  }

  /* ---------- Vorhören: weniger warten (docs/ABNAHME.md, E15) ---------- */
  // Am längsten dauert das Zuhören, und der Stil spielt dafür keine Rolle. Also hört die App schon zu, während man in
  // Schritt 2 noch aussucht; „Los geht’s“ übernimmt, was sie schon gehört hat, statt neu zu beginnen (Stelle „Vorhören“ in
  // tools/prepare_assets.py). Erst kommen aber die Bilder der Stile, die sieht man. Nicht bei Gesang (da schreibt niemand
  // mit), nicht auf Handys mit wenig Speicher, und nicht noch einmal, wenn es abgebrochen wurde oder nichts zu hören war.
  let vorUhr = 0, vorPruft = '';
  const vorAus = new Set(), vorKey = (SP, id) => [SP.P.id, id, SP.asr.lang].join('|');
  const vorDarf = SP => !!(SP && SP.ready && SP.asr && SP.auto && SP.P && SP.P.takes.length) && S.screen === 'stil' && !root.hidden && !S.work && !S.demo && !SP.P.demo && S.art !== 'gesang'
    && D.visibilityState === 'visible' && !videoLaedt() && !(SP.importing && SP.importing()) && !SP.auto.run && !SP.locked() && (navigator.deviceMemory || 4) >= 4;
  const vorNaechstes = SP => [...new Set(SP.P.takes.map(k => k.asset))].find(id => { const A = SP.A.get(id); return A && A.audio && !(SP.P.words[id] || []).length && !vorAus.has(vorKey(SP, id)); });
  // Beenden, wenn es niemand mehr braucht: Schritt 2 verlassen, andere Sprache, Video entfernt
  const vorStop = () => { const SP = SPx(), H = SP && SP.asr && SP.asr.run; if (H && H.vor) H.ctl.abort(); };
  const vorBald = () => { clearTimeout(vorUhr); vorUhr = setTimeout(vorhoeren, 700); };
  async function vorhoeren() {
    const SP = SPx(); if (!vorDarf(SP) || SP.asr.run || vorPruft) return;
    const bilder = stilKey(SP); if (!(stilVor && stilVor.key === bilder) && stilVorAus !== bilder) { vorBald(); return; }
    const id = vorNaechstes(SP); if (!id) return; const key = vorKey(SP, id); vorPruft = key;
    // Wird gesprochen oder gesungen? Dieselbe Frage stellt die Automatik gleich noch einmal, das Ergebnis der Stimmen bleibt gemerkt
    try { const q = SP.multiSources(), g = await SP.guessMode(q.ids, q.mus); if (g.mode !== 'sprache') vorAus.add(key); } catch (e) { vorAus.add(key); } finally { vorPruft = ''; }
    if (vorAus.has(key) || !vorDarf(SP) || SP.asr.run || vorNaechstes(SP) !== id || vorKey(SP, id) !== key) { vorBald(); return; }
    const p = SP.asr.start(id, { quiet: true, vor: true }), H = SP.asr.run;
    if (H && H.asset === id) { H.vor = true; H.sprache = SP.asr.lang; H.fertig = p; }
    const ok = await p; if (!ok && !(H && H.ctl.signal.aborted)) vorAus.add(key);
    vorBald();      // das nächste Video, wenn es mehrere sind
  }

  // Schritte, wie sie im einfachen Modus heißen (die Automatik kennt mehr und feinere)
  const SCHRITTE = {
    sprache: ['Zuhören und mitschreiben', 'Versprecher, Ähms und Pausen raus', 'Untertitel, Titel und Bilder setzen', 'Farbe und Ton verbessern', 'Clip fertig machen'],
    musik: ['Stimmen erkennen', 'Aufnahmen übereinanderlegen', 'Gesang stimmen und abmischen', 'Farbe und Schnitt', 'Clip fertig machen']
  };
  const STUFE = { hoeren: 0, schneiden: 1, sync: 1, regie: 2, gesang: 2, bild: 3, ton: 3, pruefen: 4, export: 4 };
  const ART = { fuell: 'Ähm', stotter: 'Gestockt', abbruch: 'Neu angesetzt', doppelt: 'Doppelt gesagt', marke: 'Zwischenruf', vorlauf: 'Vor dem Anfang', nachlauf: 'Nach dem Ende', claude: 'Von Claude gekürzt', auftrag: 'Auf deine Ansage' };
  const RG = () => window.SP_REGIE;     // Regie per Ansage (app/regie.js)
  const runsOhneAnsage = () => ((S.bericht && S.bericht.runs) || []).filter(x => x.kind !== 'ansage');
  const MENGE = { weniger: { min: 1.8, air: 1.6 }, mehr: { min: 0.7, air: 0.7 } };

  /* ---------- Oberfläche (sofort, damit die Profi-Ansicht nicht aufblitzt) ---------- */
  const root = el('div', { id: 'einfach', class: 'ef', hidden: S.modus !== 'einfach' });
  // Ein Tastimpuls zu jeder Auswahl und zum Hauptknopf, nicht zu jedem Knopf (sonst wird er zum Rauschen)
  // Ein schneller Doppeltipp gilt einmal. Der erste Tipp wechselt den Bildschirm, und dort, wo eben noch „Los geht’s“ stand, steht jetzt
  // „Abbrechen“: Der zweite träfe einen Knopf, den man nie gesehen hat. Zählt nur an derselben Stelle und nur, wenn sich etwas geändert hat
  const woJetzt = () => [root.hidden, S.screen, S.screen === 'fragen' ? fragenOffen().length : 0, !!D.querySelector('.ask')].join();
  let tippVor = null;
  D.addEventListener('click', e => {
    // Tastatur und Vorlesen haben keine Stelle. Und wer oben zweimal schnell auf „Zurück“ tippt, will zwei Schritte zurück
    if (!e.isTrusted || !e.detail || (e.target && e.target.closest && e.target.closest('.ef-kopf'))) return;
    const v = tippVor, wo = woJetzt();
    if (v && v.wo !== wo && e.timeStamp - v.t < 450 && Math.hypot(e.clientX - v.x, e.clientY - v.y) < 40) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    tippVor = { wo, t: e.timeStamp, x: e.clientX, y: e.clientY };
  }, true);
  root.addEventListener('click', e => { const b = e.target && e.target.closest ? e.target.closest('button') : null; if (b && !b.disabled && b.matches('.primary, [role="radio"], [aria-pressed], [aria-checked], .ef-play')) haptik('tipp'); }, true);
  D.body.append(root);
  if (window.SP_MATT) root.style.setProperty('--korn', `url(${window.SP_MATT.korn()})`);
  D.documentElement.classList.toggle('ef-an', S.modus === 'einfach');

  // Im einfachen Weg reicht das Bild bis hinter Statusleiste und Knopfleiste des Handys. Android sagt, wie hoch die sind
  // (MainActivity, __spApp.rand); die Bedienung hält so viel Abstand. In den Werkzeugen für Profis tut das die App selbst.
  let raender = null, ganz = null;
  const rand = () => {
    const s = D.documentElement.style, an = !root.hidden, N = window.SPAppNative;
    if (an && raender) { s.setProperty('--ro', raender[0] + 'px'); s.setProperty('--ru', raender[1] + 'px'); } else { s.removeProperty('--ro'); s.removeProperty('--ru'); }
    if (an !== ganz) { ganz = an; try { if (N && typeof N.edge === 'function') N.edge(an); } catch (e) { /* ältere App */ } }
  };
  if (window.__spApp) window.__spApp.rand = (o, u) => { raender = [o, u].map(x => Math.max(0, Math.min(240, +x || 0))); rand(); aufbauen({ sofort: true }); };
  const sicht = on => {
    root.hidden = !on; D.documentElement.classList.toggle('ef-an', on); inertNow(); rand(); if (typeof schrift === 'function') schrift(); if (!on) profiGlas();
  };
  // Die Profi-Werkzeuge tragen dasselbe Glas: hinten das eigene Bild, weich und dunkel, davor die Bereiche als Scheiben
  let pgUhr = 0; function profiGlas() {
    const M = window.SP_MATT, SP = SPx(); if (!M || !SP || !SP.P || !root.hidden) return; let g = D.getElementById('pg-grund');
    if (!g) { g = el('div', { id: 'pg-grund', 'aria-hidden': 'true' }, M.glas()); D.body.prepend(g); addEventListener('resize', () => { if (root.hidden) profiGlas(); }); for (const e of ['thumb', 'projekt', 'asset']) SP.on(e, () => { if (!root.hidden || pgUhr) return; pgUhr = setTimeout(() => { pgUhr = 0; profiGlas(); }, 700); }); }
    const k = (SP.P.takes || [])[0], A = k && SP.A.get(k.asset), b = (A && A.thumbs && A.thumbs.length && A.thumbs[A.thumbs.length >> 1].c) || START.fertig || null; M.legen(g); if (b) M.setze(b, null, { sofort: true });
  }
  // Unter dem einfachen Modus ist die Profi-Ansicht nicht erreichbar (Tabulator, Vorlesen). Hinweise und Rückfragen bleiben.
  const inertNow = () => {
    const on = !root.hidden, SP = SPx(), ex = !!(SP && SP.exportState && SP.exportState.run);
    for (const q of ['top', 'rail', 'panel', 'stage', 'insp', 'time']) { const e = D.getElementById(q); if (e) e.inert = on || (q !== 'panel' && ex); }
  };

  const go = (name, o = {}) => {
    if (o.replace) S.screen = name; else if (name !== S.screen) { if (S.screen !== 'arbeit') S.stack.push(S.screen); S.screen = name; }
    if (o.reset) S.stack = [];
    render(true);
  };
  // Was in einer offenen Zeile getippt ist, gilt auch ohne den Haken (N3): „Fertig“, der Pfeil oben und der Tipp auf eine andere Zeile nehmen es mit
  // Ein leeres Feld nur mit dem Haken: Wer eine Zeile geleert hat und es sich anders überlegt, soll sie nicht verlieren
  const zeileFest = () => { const f = S.screen === 'woerter' && root.querySelector('.ef-uzl .ef-uzf'), q = f && f.querySelector('input'); if (q && q.value.trim()) f.requestSubmit(); };
  const back = () => {
    // Was in „Deine Bilder“ gerade getippt ist, gilt auch mit der Zurück-Geste: Das Feld meldet sich erst, wenn es den Fokus verliert
    if (S.screen === 'bilder' && D.activeElement && D.activeElement.tagName === 'INPUT') D.activeElement.blur();
    zeileFest(); langAus(); if (S.screen === 'suche') { if (S.lang && S.lang.halt) S.lang.halt.aborted = true; return true; }
    // Eine Rückfrage der Regie, die unter „Ändern“ aufging: zurück dorthin, die Antworten bis hier bleiben im Entwurf
    if (S.screen === 'fragen' && fr && fr.innen) { fr = null; if (qv) { qv.v.pause(); qv.v.classList.remove('an'); } S.screen = S.stack.pop() || 'aendern'; rueck = true; render(true); return true; }
    // Zurück verwirft, auch die Schalter der Ansagen. Ist schon etwas geändert, fragt die App erst (AE13): Ein Wisch vom Rand soll keine Arbeit kosten
    if (S.screen === 'aendern' || S.screen === 'ansagen' || S.screen === 'fragen') {
      if (!geaendert()) { verwerfen(); return true; }
      if (qv) qv.v.pause();
      SPx().ask('Änderungen verwerfen?', 'Was du hier geändert hast, geht verloren.', 'Verwerfen', 'Weiter ändern').then(ok => { if (ok && S.entwurf && ['aendern', 'ansagen', 'fragen'].includes(S.screen)) verwerfen(); });
      return true;
    }
    if (S.screen === 'gesang' && S.stack[S.stack.length - 1] !== 'aendern') { verwerfen(); return true; }   // direkt vom fertigen Video geöffnet: ebenso
    if (!S.stack.length) return false;
    // Vom fertigen Clip zurück zum Anfang: Ist er nicht gesichert, erst fragen (siehe erstFragen)
    if (S.screen === 'fertig' && ungesichert()) { erstFragen('Trotzdem zurück').then(ok => { if (ok && S.screen === 'fertig' && S.stack.length) { S.screen = S.stack.pop(); rueck = true; render(true); } }); return true; }
    S.screen = S.stack.pop(); rueck = true; render(true); return true;
  };
  // Ein fertiger Clip aus deinem Video, der noch nicht in der Galerie ist (und zum jetzigen Stand passt): Wer zum Anfang geht,
  // müsste ihn später neu berechnen lassen. Dann erst fragen, sonst nicht (auch nicht beim Beispiel)
  // Passt das berechnete Video noch zum Projekt? Die Zeit der letzten Änderung zählt nicht: Wer etwas ändert und es mit
  // „Zurück“ verwirft, hat dasselbe Projekt wie vorher, nur mit neuer Zeit; sonst stünde dort „Neu berechnen“.
  const ohneZeit = s => String(s).replace(/"updated":\d+,?/, '');
  const veraltet = () => { const SP = SPx(), E = SP && SP.exportState; return !!(E && E.stand && ohneZeit(E.stand) !== ohneZeit(JSON.stringify(SP.P))); };
  const ungesichert = () => { const SP = SPx(), E = SP && SP.exportState; return !!(!S.demo && S.bericht && E && E.res && !S.gespeichert && !veraltet()); };
  const erstFragen = ja => (ungesichert() ? SPx().ask('Noch nicht gesichert', 'Dein Clip ist noch nicht in deiner Galerie. Ohne Sichern musst du ihn später neu berechnen lassen.', ja, 'Hier bleiben') : Promise.resolve(true));
  let buehneLage = null, tickRaf = 0, tickUhr = 0, ladeP = 0, rueck = false, stilTipp = null, frisch = false, fertigV = null, wortOffen = null, wortFrage = null, wortMax = 200;
  // Videos, die gerade gelesen werden (Kennung → Anteil). Gilt in jeder Ansicht: Wer während des Lesens in die
  // Profi-Werkzeuge und zurück wechselt oder zum Start zurückgeht, findet sein Video wieder (L5, L6).
  const liest = new Map();
  const videoLaedt = () => !!S.waehlt || liest.size > 0;      // ladeP: wie weit das gewählte Video gelesen ist (0 bis 1)
  function render(top) {
    // Ergebnis, Ändern und Herausgeschnittenes gehören zu einem Projekt. Ist inzwischen ein anderes offen (Messlauf,
    // „Projekte“ in den Profi-Werkzeugen), beginnt der einfache Modus wieder vorn.
    const SP = SPx();
    if (['fertig', 'aendern', 'fragen', 'woerter', 'ansagen', 'bild', 'gesang', 'schnittton'].includes(S.screen) && SP && SP.P && S.projekt !== SP.P.id && !S.work) { S.screen = 'start'; S.stack = []; S.entwurf = null; top = true; }
    if (S.screen !== 'gesang') gesangZu();      // die Vorschau zum Gesang spielt nur auf ihrem Bildschirm
    if (S.screen !== 'aendern' && S.screen !== 'fragen') { quelleZu(); if (!S.entwurf) vsZu(); }
    if (!['stil', 'sprache', 'bilder', 'arbeit'].includes(S.screen)) vorStop();      // zurück zum Anfang: Vielleicht kommt ein anderes Video
    const lage0 = buehneLage, bild0 = hinter, make = SCREENS[S.screen] || SCREENS.start, rolle0 = root.querySelector('.ef-rolle'), y = rolle0 ? rolle0.scrollTop : 0, blatt0 = top ? root.querySelector('.ef-blatt') : null, h0 = blatt0 ? blatt0.offsetHeight : 0;
    // Vom fertigen Clip weiter: Das Bild, bei dem er gerade stand, bleibt hinter dem Glas stehen
    if (fertigV && fertigV.v.isConnected && S.screen !== 'fertig' && fertigV.v.readyState >= 2 && SP && SP.P) { const c = D.createElement('canvas'), v = fertigV.v, h = Math.min(960, v.videoHeight || 960), w = Math.round(h * (v.videoWidth || 9) / (v.videoHeight || 16)); c.width = w; c.height = h; try { c.getContext('2d', { alpha: false }).drawImage(v, 0, 0, w, h); standbild = { p: SP.P.id, c }; } catch (e) { standbild = null; } }
    if (S.screen === 'arbeit' || S.screen === 'start') standbild = null;
    // Beim Auffrischen an Ort und Stelle (Ladefortschritt) bleibt der Fokus, wo er war (Tastatur, Vorlesen)
    const akt = D.activeElement, fid = !top && akt && root.contains(akt) ? (akt.id ? '#' + CSS.escape(akt.id) : akt.hasAttribute('data-fokus') ? '[data-fokus]' : '') : '';
    root.replaceChildren(make());
    if (fid) { const e = root.querySelector(fid); if (e) e.focus({ preventScroll: true }); }
    // Ein neuer Bildschirm blendet weich ein (vorwärts von unten, zurück von oben); ein Auffrischen an Ort und Stelle nicht
    const neu = root.firstElementChild, rolle = root.querySelector('.ef-rolle'); if (rolle && !top) rolle.scrollTop = y;
    aufbauen(); gezeigt = S.screen === 'stil' || S.screen === 'start' ? kennung() : '';      // das Bild an seinen Platz, das Glas davor
    if (top && lage0) gleiten(lage0, bild0);
    if (top && neu) { neu.classList.add('ef-neu'); if (rueck) neu.classList.add('ef-zur'); blattWachsen(root.querySelector('.ef-blatt'), h0); } rueck = false;
    cancelAnimationFrame(tickRaf); clearTimeout(tickUhr); if (S.screen === 'arbeit') tick();
    const f = root.querySelector('[data-fokus]'); if (f && top) f.focus({ preventScroll: true });
  }
  // Was Schritt 2 und der Start gerade zeigen, als kurze Kennung. Beim Lesen eines Videos kommen viele Meldungen (jedes Vorschaubild
  // ist eine); neu gezeichnet wird nur, wenn sich davon etwas ändert
  let gezeigt = '';
  const kennung = () => {
    const SP = SPx(); if (!SP || !SP.P) return ''; const P = SP.P, da = id => { const A = SP.A.get(id); return A ? (A.thumbs && A.thumbs[0] ? 2 : 1) + (A.bitmap ? 4 : 0) : 0; };
    return [S.screen, P.id, P.name, videoLaedt() ? 'laedt' : '', SP.importing && SP.importing() ? 1 : 0, S.demo, S.regie, S.bericht ? 1 : 0, SP.ready ? 1 : 0, SP.asr ? SP.asr.lang : '', P.takes.map(k => k.id + ':' + (k.b0 - k.a0).toFixed(1)).join(), Object.entries(P.assets).map(([id, a]) => id + a.kind + a.name + da(id)).join(), P.music ? P.music.asset : '', P.multi ? P.multi.tracks.map(t => t.asset + t.role).join() : '', S.screen === 'start' ? wartetSeit() : 0].join('|');
  };
  const ladeTitel = () => (!material().laedt ? '' : videoLaedt() || S.waehlt || !material().n ? 'Dein Video wird geladen, ' + Math.round(ladeP * 100) + ' %' : 'Wird hinzugefügt …');
  const ladeZeile = () => (!eigenes() && videoLaedt() ? `Dein Video wird geladen, ${Math.round(ladeP * 100)} %` : '');
  // Die Auswahl öffnet sich sofort, auch während die App noch das letzte Projekt liest (L9): Android zeigt sie nur kurz nach dem Tipp, und wer
  // tippt, will nicht sechs Sekunden auf nichts schauen. Gewartet wird erst mit der Datei in der Hand
  const gleich = async () => (SPx() && SPx().pick && SPx().whenReady ? SPx() : warte());
  const erstBereit = async SP => { if (SP.ready) return; SP.toast('Einen Moment, die App macht sich noch bereit.'); await SP.whenReady; };
  const warte = async () => { while (!SPx() || !SPx().whenReady) await new Promise(r => setTimeout(r, 50)); await SPx().whenReady; return SPx(); };

  /* ---------- Bühne und Glas (docs/ABNAHME.md, Z1 bis Z9) ---------- */
  // Jeder Bildschirm besteht aus zwei Lagen: hinten das Bild (die Bühne), davor ein Blatt aus mattem Glas mit der Bedienung.
  // Das Blatt steht unten, wo der Daumen ist, und der wichtige Knopf liegt immer an derselben Stelle. Das Glas rechnet
  // app/mattscheibe.js.
  const MA = () => window.SP_MATT || null;
  const frost = unten => (MA() ? MA().glas(unten) : null);
  const glas = (tag, a, ...kids) => el(tag, { ...a, class: 'ef-glas' + (a && a.class ? ' ' + a.class : '') }, frost(), kids.flat().map(k => (typeof k === 'string' ? el('span', null, k) : k)));      // Text nie lose: Er läge sonst unter dem Glas
  const glasKnopf = (name, label, fn, o = {}) => { const b = ib(name, label, fn, o); b.classList.add('ef-glas'); b.prepend(frost() || ''); return b; };
  const format = () => { const SP = SPx(), f = SP && SP.canvasSize && SP.P ? SP.canvasSize() : null; return f && f.w > 0 && f.h > 0 ? f : { w: 9, h: 16 }; };
  // Das Bild auf der Bühne: so breit wie der Bildschirm, im Format des Videos
  const bildfl = (a, ...kids) => { const f = (a && a.format) || format(), { format: weg, ...rest } = a || {}; return el('div', { ...rest, class: 'ef-bildfl' + (rest.class ? ' ' + rest.class : ''), 'data-f': f.w + ':' + f.h, style: `aspect-ratio:${f.w}/${f.h}` }, kids, MA() ? MA().saum() : null); };
  // Ein sehr kleines Vorschaubild steht unscharf da, bis das richtige kommt: Das Bild stellt sich scharf, statt Kästchen zu zeigen
  const leinwand = (a, q) => { const c = el('canvas', a); if (q) { malIn(c, q); c.classList.toggle('ef-grob', c.width < 240); } return c; };
  const malIn = (c, q) => { const w = q.naturalWidth || q.videoWidth || q.width, h = q.naturalHeight || q.videoHeight || q.height; if (!(w > 0)) return; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } try { c.getContext('2d', { alpha: false }).drawImage(q, 0, 0, w, h); c.classList.add('da'); } catch (e) { /* ohne Bild */ } };
  // Was gerade hinter dem Glas steht (für die Mattscheibe): Canvas, Bild oder Video
  let hinter = null, standbild = null;
  // Das Startbild: die gezeichnete Figur aus dem Beispiel (app/startbild.svg), solange es noch keinen eigenen Clip gibt
  const START = { img: null, roh: null, fertig: null, ab: 0, gespielt: false, text: false, holt: false };
  (() => { const i = new Image(); i.onload = () => { START.img = i; startMalen(); if (['start', 'filmen', 'karte'].includes(S.screen)) render(); }; i.src = 'app/startbild.svg'; })();
  function startMalen() {
    const i = START.img; if (!i) return; const SP = SPx(), W = 720, H = 1280, neu = () => { const c = D.createElement('canvas'); c.width = W; c.height = H; return c; };
    if (!START.roh) { const c = START.roh = neu(), x = c.getContext('2d', { alpha: false }); x.filter = 'saturate(.18) contrast(.82) brightness(.8)'; x.drawImage(i, 0, 0, W, H); x.filter = 'none'; }
    if (START.fertig && START.text) return;
    const c = START.fertig || (START.fertig = neu()), x = c.getContext('2d', { alpha: false }); x.drawImage(i, 0, 0, W, H);
    // Untertitel im Stil „Hollywood“, sobald die Schriften da sind: So sieht ein fertiger Clip aus
    if (SP && SP.ready && SP.drawCard && SP.P) try { karteMalen(SP, x, W, H, 'kino', BEISPIELKARTE(), 0.7); START.text = true; } catch (e) { /* ohne Text */ }
  }
  // Einmal holen, einmal zeichnen: Geht es nicht, bleibt das Bild ohne Text
  const startText = () => { const SP = SPx(); if (!SP || !SP.ready || START.text || START.holt) return; START.holt = true; (SP.loadFonts ? SP.loadFonts() : Promise.resolve()).then(() => { startMalen(); if (START.text && S.screen === 'start' && !eigenes()) render(); }, () => {}); };
  // Das eigene Bild: aus dem fertigen Clip (auch vom letzten Mal, dann gemerkt), sonst aus Schritt 2, sonst das kleine Vorschaubild
  const BILDMEM = 'sp-einfach-bild'; let posterBild = null, posterVon = '';
  const posterHolen = () => {
    let d = S.poster || ''; if (!d) { try { const m = JSON.parse(localStorage.getItem(BILDMEM) || 'null'), SP = SPx(); if (m && SP && SP.P && m.p === SP.P.id) d = m.d; } catch (e) { d = ''; } }
    if (!d) return null; if (posterVon === d) return posterBild && posterBild.complete && posterBild.naturalWidth ? posterBild : null;
    posterVon = d; const i = posterBild = new Image(); i.onload = () => { if (posterBild === i && !root.hidden && S.screen !== 'arbeit') aufbauen(); }; i.src = d; return null;
  };
  const posterMerken = () => { try { const SP = SPx(); if (S.poster && SP && SP.P && !S.demo) localStorage.setItem(BILDMEM, JSON.stringify({ p: SP.P.id, d: S.poster })); } catch (e) { /* nur für diese Sitzung */ } };
  const eigenesBild = () => {
    const SP = SPx(), id = SP && SP.P ? SP.P.id : '';
    if (standbild && standbild.p === id) return standbild.c;
    const v = stilVor && SP && SP.P && stilVor.key.startsWith(id + '|') ? stilVor.bilder[S.stil] || stilVor.bilder.kino : null;
    return posterHolen() || v || material().thumb || null;
  };
  // Eine ruhige Bühne: das eigene Bild, oder das Startbild, wenn es noch keins gibt
  const buehneStill = o => { const q = eigenes() || S.bericht || S.demo ? eigenesBild() : null, b = q || START.fertig, f = q ? undefined : { w: 9, h: 16 }; hinter = b; return buehne(bildfl({ format: f, class: o && o.cls, id: o && o.id }, b ? leinwand({ class: 'ef-still', 'aria-hidden': 'true' }, b) : null)); };
  const buehne = (...kids) => el('div', { class: 'ef-buehne' }, (() => { const c = frost(); if (c) c.classList.add('ef-grund'); return c; })(), el('i', { class: 'ef-dunkel' }), kids);
  // Zurück und Titel schweben als Glas über dem Bild
  const oben = (o = {}) => el('div', { class: 'ef-kopf ef-oben' + (o.zurueck === false ? '' : ' zurueck') }, o.zurueck === false ? null : glasKnopf('links', o.label || 'Zurück', () => back()), o.titel ? glas('p', { class: 'ef-schild ef-mittel-t', id: o.id }, o.titel) : null, el('span', { class: 'ef-weit' }), o.end || null);
  const kopfBlatt = (titel, label) => el('div', { class: 'ef-kopf zurueck' }, ib('links', label || 'Zurück', () => back()), el('h1', { class: 'ef-h1 klein', tabindex: '-1', 'data-fokus': '' }, titel));
  // Ein Bildschirm. Das Blatt ist immer nur so hoch wie nötig. voll: Listen und Einstellungen; sie dürfen fast bis oben reichen,
  // Zurück und Titel stehen dann im Blatt
  const schirm = o => el('div', { class: 'ef-s' + (o.voll ? ' ef-voll' : '') + (o.cls ? ' ' + o.cls : '') },
    o.buehne || buehneStill(), o.oben || null,
    el('div', { class: 'ef-vorn' }, o.davor || null,
      el('div', { class: 'ef-glas ef-blatt' }, frost(true), o.kopf || null, el('div', { class: 'ef-rolle' }, o.inhalt), o.fuss && o.fuss.some(Boolean) ? el('div', { class: 'ef-fuss' }, o.fuss) : null)));

  // Nach jedem Aufbau: das Bild an seinen Platz, das Glas davor. Hochkant liegt das Bild oben an und rückt höchstens so weit hinauf,
  // dass die Untertitel (bei 73 % der Höhe) über dem Blatt zu lesen sind. Reicht das nicht, verschwinden sie ganz dahinter (nie halb),
  // und das Gesicht (meist knapp über der Mitte) steht in der freien Fläche. Querformat steht mitten darin.
  function aufbauen(o = {}) {
    const M = MA(); if (!M || root.hidden) return;
    const box = root.querySelector('.ef-bildfl'), blatt = root.querySelector('.ef-blatt'), g = blatt ? blatt.getBoundingClientRect() : { top: innerHeight }; let lage = null;
    if (box && box.offsetWidth) {
      const [fw, fh] = (box.dataset.f || '9:16').split(':').map(Number), ro = parseFloat(getComputedStyle(D.documentElement).getPropertyValue('--ro')) || 0;
      if (box.classList.contains('ef-ganz')) {
        // Ändern (AE2): Das ganze Bild steht frei über dem Blatt, so groß es dort hinpasst. Nichts davon liegt hinter dem Glas
        const y0 = ro + 70, quer = matchMedia('(min-width: 640px) and (max-height: 520px)').matches, links = quer ? Math.max(10, innerWidth / 2 - 430) : 0, breit = quer ? innerWidth / 2 - 74 - links : innerWidth - 32;
        // Liegt das Handy quer, steht das Bild links und das Blatt rechts daneben: Übereinander bliebe für beides nichts übrig
        const frei = Math.max(96, (quer ? innerHeight : g.top) - y0 - 14), w = Math.round(Math.max(54, Math.min(breit, 480, frei * fw / fh))), h = w * fh / fw, y = y0 + Math.max(0, (frei - h) / 2), mitte = quer ? links + breit / 2 : innerWidth / 2;
        box.style.left = quer ? mitte + 'px' : ''; box.style.width = w + 'px'; box.style.top = y.toFixed(1) + 'px'; lage = { x: mitte - w / 2, y, w, h };
      } else {
      const w = box.offsetWidth, h = w * fh / fw;
      const text = 0.81 * h + 10 - g.top, y = h < g.top - 40 ? Math.max(ro + 64, (g.top - h) / 2 + ro / 4) : g.top < 90 || text <= 0 ? 0 : text <= 0.12 * h ? -text : Math.max(-0.12 * h, Math.min(0, Math.max((ro + g.top) / 2 - 0.47 * h, g.top + 4 - 0.66 * h)));
      box.style.top = y.toFixed(1) + 'px'; box.style.setProperty('--mitte', Math.round(Math.max(ro + 90, Math.min(g.top, y + h)) / 2 + ro / 3 - y) + 'px');
      lage = { x: (innerWidth - w) / 2, y, w, h };
      }
    }
    buehneLage = lage;
    // Gibt es noch kein Bild (das Video wird gerade gelesen), steht die ganze Fläche als dunkles, weiches Glas da
    buehneLeer = !box || !box.querySelector('canvas.da, video'); const q = hinter || START.fertig; if (q) M.setze(q, buehneLeer ? null : lage, { sofort: !!o.sofort }); M.legen(root); schrift();
    blattH = blatt ? blatt.offsetHeight : 0; if (waechter && blatt && blatt !== waechter.blatt) { waechter.disconnect(); waechter.blatt = blatt; waechter.observe(blatt); }
  }
  // Wird das Blatt auf demselben Bildschirm höher oder niedriger (etwa weil ein Tipp dazukommt), rückt das Bild nach
  let blattH = 0;
  const waechter = window.ResizeObserver ? new ResizeObserver(() => { const b = root.querySelector('.ef-blatt'); if (!b || root.hidden || b.classList.contains('ef-waechst')) return; const h = b.offsetHeight; if (Math.abs(h - blattH) < 2) return; const vor = buehneLage; aufbauen(); if (vor) gleiten(vor, hinter); }) : null;
  addEventListener('resize', () => {
    aufbauen({ sofort: true });
    // Die Tastatur ist aufgegangen: Das Feld, in das man schreibt, bleibt über ihr zu sehen
    const e = D.activeElement; if (e && e.matches('input, textarea') && root.contains(e)) e.scrollIntoView({ block: 'center' });
  });
  // Die Zeichen der Statusleiste (Uhr, Akku) sind dunkel, wenn das Bild dahinter hell ist (AppBridge.bars)
  let leiste = null, buehneLeer = true;
  const schrift = () => { const M = MA(), N = window.SPAppNative, hell = !root.hidden && !!M && !buehneLeer && M.oben() > 150; if (hell === leiste) return; leiste = hell; try { if (N && typeof N.bars === 'function') N.bars(hell); } catch (e) { /* ohne */ } };
  // Das Blatt wächst oder schrumpft zum nächsten Bildschirm, statt neu zu erscheinen: dasselbe Element, neuer Inhalt
  function blattWachsen(blatt, von) {
    if (!blatt || !von || !bewegt() || D.visibilityState !== 'visible') return; const zu = blatt.offsetHeight; if (Math.abs(zu - von) < 6) return;
    blatt.classList.add('ef-waechst'); const a = blatt.animate([{ height: von + 'px' }, { height: zu + 'px' }], { duration: 320, easing: 'cubic-bezier(.32,.72,0,1)' }); a.onfinish = a.oncancel = () => blatt.classList.remove('ef-waechst');
  }

  // Ein Bild für alle Bildschirme: Rückt es, weil das Blatt höher oder niedriger wird, gleitet es mit. Ist es ein anderes, geht
  // das alte weich weg. So wirkt der Weg wie eine einzige Fläche und nicht wie lauter Seiten.
  function gleiten(alt, bild) {
    const box = root.querySelector('.ef-bildfl'); if (!box || !buehneLage || !bewegt() || D.visibilityState !== 'visible') return;
    const dy = alt.y - buehneLage.y; if (Math.abs(dy) > 1 && Math.abs(alt.h - buehneLage.h) < 2) box.animate([{ translate: `0 ${dy.toFixed(1)}px` }, { translate: '0 0' }], { duration: 320, easing: 'cubic-bezier(.32,.72,0,1)' });
    if (!bild || bild === hinter) return;
    const c = leinwand({ class: 'ef-alt', 'aria-hidden': 'true' }, bild); box.append(c); const a = c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: 'ease-out', fill: 'both' }); a.onfinish = a.oncancel = () => c.remove();
  }

  // Ein Ablauf, Bild für Bild gerechnet: So bleiben Kante und Bild im selben Takt. Als zwei getrennte Animationen liefe die Linie
  // dem Bild ein Stück voraus
  const ablauf = (dauer, fn, o = {}) => new Promise(ok => {
    const ab = performance.now() - (o.seit || 0) + (o.warten || 0), weich = o.weich || (x => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(2 - 2 * x, 3) / 2));
    const f = now => { const x = Math.max(0, Math.min(1, (now - ab) / dauer)); if (fn(weich(x)) === false) ok(false); else if (x < 1) requestAnimationFrame(f); else ok(true); };
    f(performance.now());
  });
  // Die Schnittkante, schräg wie im Zeichen der App: Das alte Bild wird entlang der Kante weggezogen, darunter steht das neue
  function blende(box, alt, vorwaerts, o = {}) {
    const M = MA(), w = box.offsetWidth, h = box.offsetHeight; blendeWeg(box); if (!M || !w || !alt || !bewegt()) return Promise.resolve(false);
    const c = leinwand({ class: 'ef-alt', 'aria-hidden': 'true' }, alt), l = el('i', { class: 'ef-kante' }); box.append(c, l);
    return ablauf(o.dauer || 420, x => { if (!c.isConnected) return false; const a = vorwaerts ? 1 - x : x; c.style.clipPath = M.kante(a, w, h, !vorwaerts); l.style.transform = M.linie(a, w, h); }, o).then(ganz => { c.remove(); l.remove(); return ganz; });
  }
  const blendeWeg = box => { for (const e of box.querySelectorAll('.ef-alt, .ef-kante')) e.remove(); };
  // Zwei Zeichen im selben Knopf: Das alte geht unscharf weg, das neue kommt scharf (Abspielen und Anhalten)
  function zeichenWechsel(b, neu) {
    const alt = b.querySelector('.ef-i:not(.geht)'); if (!alt || !bewegt() || !b.isConnected) { for (const e of b.querySelectorAll('.ef-i')) e.remove(); b.append(neu); return; }
    alt.classList.add('geht'); b.append(neu); const o = { duration: 190, easing: 'ease-out' };
    alt.animate([{ opacity: 1, filter: 'blur(0px)', transform: 'scale(1)' }, { opacity: 0, filter: 'blur(5px)', transform: 'scale(.6)' }], { ...o, fill: 'both' }).onfinish = () => alt.remove();
    neu.animate([{ opacity: 0, filter: 'blur(5px)', transform: 'scale(.6)' }, { opacity: 1, filter: 'blur(0px)', transform: 'scale(1)' }], o);
  }
  // Bestätigt: Der Knopf schlägt einmal wie ein Puls
  const puls = b => { if (b && bewegt()) b.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.035)', offset: 0.35 }, { transform: 'scale(.99)', offset: 0.7 }, { transform: 'scale(1)' }], { duration: 420, easing: 'ease-out' }); };

  // Druckzustand (GS17): Der Knopf unter dem Finger zeigt es sofort. Auf „:active“ ist bei einer Berührung kein Verlass (in manchen
  // Web-Ansichten kommt es spät oder gar nicht), darum setzt die App den Zustand selbst. Wird aus dem Tipp ein Wisch, ist er weg
  let druck = null; const druckAus = () => { if (druck) { druck.b.classList.remove('ef-druck'); druck = null; } };
  root.addEventListener('touchstart', e => { druckAus(); const b = e.touches.length === 1 && e.target.closest ? e.target.closest('button') : null; if (b && !b.disabled && root.contains(b)) { druck = { b, x: e.touches[0].clientX, y: e.touches[0].clientY }; b.classList.add('ef-druck'); } }, { passive: true });
  root.addEventListener('touchmove', e => { if (druck && (e.touches.length !== 1 || Math.hypot(e.touches[0].clientX - druck.x, e.touches[0].clientY - druck.y) > 10)) druckAus(); }, { passive: true });
  for (const n of ['touchend', 'touchcancel']) root.addEventListener(n, druckAus, { passive: true });

  // Gummiband (GS22): Am Anfang und am Ende einer Liste gibt der Inhalt dem Finger ein Stück nach und federt zurück, statt hart
  // stehen zu bleiben. So merkt man, dass die Liste zu Ende ist und nicht hängt.
  let gb = null;
  root.addEventListener('touchstart', e => { const r = e.touches.length === 1 && e.target.closest && !e.target.closest('input, textarea') ? e.target.closest('.ef-rolle') : null; gb = r && bewegt() ? { r, y: e.touches[0].clientY, x: e.touches[0].clientX, ab: null, zug: 0 } : null; }, { passive: true });
  root.addEventListener('touchmove', e => {
    if (!gb || e.touches.length !== 1) return; const r = gb.r, y = e.touches[0].clientY, dy = y - gb.y, oben = r.scrollTop <= 0, unten = r.scrollTop + r.clientHeight >= r.scrollHeight - 1;
    if (gb.ab === null && Math.abs(e.touches[0].clientX - gb.x) > Math.abs(dy) + 6) { gb = null; return; }      // quer gewischt: nicht unseres
    const zieht = (dy > 0 && oben) || (dy < 0 && unten);
    if (!zieht && !gb.zug) { gb.ab = null; return; }
    if (gb.ab === null) gb.ab = y;
    const d = y - gb.ab, z = Math.sign(d) * Math.min(64, Math.pow(Math.abs(d), 0.82) * 0.55); if ((z > 0 && !oben) || (z < 0 && !unten)) { gb.zug = 0; gb.ab = null; r.style.translate = ''; r.classList.remove('ef-zug'); return; }
    gb.zug = z; r.classList.add('ef-zug'); r.style.translate = `0 ${z.toFixed(1)}px`;
  }, { passive: true });
  const gbLos = () => { const q = gb; gb = null; if (!q || !q.zug) return; const r = q.r; r.classList.remove('ef-zug'); r.style.translate = ''; r.animate([{ translate: `0 ${q.zug.toFixed(1)}px` }, { translate: '0 0' }], { duration: 380, easing: 'cubic-bezier(.2, 1.3, .35, 1)' }); };
  root.addEventListener('touchend', gbLos, { passive: true }); root.addEventListener('touchcancel', gbLos, { passive: true });

  /* ---------- Bildschirme ---------- */
  const SCREENS = {};

  const eigenes = () => {
    const SP = SPx(); if (!SP || !SP.ready || !SP.P || SP.P.demo || !SP.P.takes.length) return null;
    const P = SP.P, a = P.assets[P.takes[0].asset] || {};
    return P.name && P.name !== 'Neues Projekt' ? P.name : a.name || 'deinem Video';
  };
  // „Weiter mit „VID_20261217_154512345 – Clip““ liest sich schlecht: Bei Namen vom Handy steht, wann aufgenommen wurde, wie man es sagt
  const weiterMit = own => { const m = /^(.*) – Clip$/.exec(own), roh = m ? m[1] : own, z = aufnahme(roh); return z ? 'Clip ' + (/^\d/.test(z.kurz) ? 'vom ' : 'von ') + z.kurz : roh; };
  // „Jetzt filmen“ (docs/ABNAHME.md, E13): in der App, wenn das Handy eine Kamera hat (Aufnahme.java); im Browser am Handy,
  // dort öffnet <input capture> die Kamera. Am Rechner käme nur die Dateiauswahl, dort fehlt der Knopf.
  const kannFilmen = () => (window.SPApp ? !!window.SPApp.film : /Android|iPhone/i.test(navigator.userAgent) && !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches));
  // Eine Aufnahme, die noch auf die Seite wartet (Android hat die App beim Filmen beendet): seit wann, 0 ohne
  const wartetSeit = () => (window.SPApp && window.SPApp.wartet ? window.SPApp.wartet() : 0);
  // Eine Zeile zum Antippen: Zeichen (oder Bild), was es ist, darunter ein kurzer Satz. Die eine Kartenart im einfachen Weg
  const zeile = (id, zeichen, a, b, fn, o = {}) => el('button', { type: 'button', class: 'ef-mehr' + (o.cls ? ' ' + o.cls : ''), onclick: fn, id }, typeof zeichen === 'string' ? icon(zeichen, 22) : zeichen, el('span', { class: 'ef-zeile-t' }, el('span', null, a), b ? el('span', null, b) : null), icon('rechts', 18));

  // Der Start: zwei Knöpfe, der Rest als kleine Zeile darunter (E14). Die Regie steht dort, wo man sie braucht: vor dem Filmen.
  SCREENS.start = () => {
    const own = eigenes(), laedt = !own && videoLaedt(), film = kannFilmen(), wartet = film ? wartetSeit() : 0;
    const gear = window.SPApp && window.SPApp.settings ? glasKnopf('zahnrad', 'Einstellungen', () => window.SPApp.settings()) : null, reihe = S.serie && !S.serie.laeuft && S.serie.L.some(c => c.res),
      // Clips aus einem langen Video: zurück zu ihnen, nicht in Schritt 2 des letzten
      weiter = () => { S.demo = false; if (reihe) go('serie'); else go('stil'); };
    if (!own) startText();
    // Noch kein eigener Clip: Die Figur zeigt einmal, was die App tut. Erst steht das Bild da, wie es aus der Kamera kommt, dann geht
    // die Schnittkante darüber, und dahinter ist es ein fertiger Clip. Danach steht das Bild still
    if (!own && !S.bericht && START.fertig && START.text && !START.gespielt) {
      START.ab = START.ab || performance.now();
      Promise.resolve().then(() => { const b = root.querySelector('#ef-startbild'); if (b && S.screen === 'start') blende(b, START.roh, true, { dauer: 1150, warten: 450, seit: performance.now() - START.ab }).then(ganz => { if (ganz || !bewegt()) START.gespielt = true; }); });
    }
    return schirm({ cls: 'ef-b-start', buehne: buehneStill({ id: 'ef-startbild' }),
      oben: oben({ zurueck: false, end: gear }),
      inhalt: [el('h1', { class: 'ef-h1', tabindex: '-1', 'data-fokus': '' }, 'Video rein, Clip raus'),
        el('p', { class: 'ef-lead' }, 'Versprecher und Pausen fliegen raus, Untertitel kommen dazu. Aus einem langen Video werden mehrere Clips. Alles bleibt auf deinem Handy.'),
        own ? zeile('ef-weiter', daumen(material().thumb, 36, 48, 'ef-weiter-d'), 'Weitermachen', reihe ? (n => (n === 1 ? 'Zu deinem Clip' : 'Zu deinen ' + mengeClips(n)))(S.serie.L.filter(c => c.res).length) : weiterMit(own), weiter, { cls: 'ef-weiter' })
          : S.vorher && !laedt ? zeile('ef-weiter', 'galerie', 'Weitermachen', weiterMit(S.vorher.name), zuVorher, { cls: 'ef-weiter' })
          : laedt ? zeile('ef-weiter', 'galerie', 'Weitermachen', ladeZeile(), weiter, { cls: 'ef-weiter' }) : null],
      fuss: [wartet ? (b => { b.setAttribute('aria-label', 'Deine Aufnahme von ' + wannKurz(new Date(wartet)) + ' schneiden'); return b; })(btn('Aufnahme schneiden', () => waehlen({ abholen: true }), { cls: 'primary', icon: 'schere', id: 'ef-aufnahme' })) : null,
        btn('Video auswählen', () => waehlen(), { cls: wartet ? '' : 'primary', icon: 'galerie', id: 'ef-waehlen' }),
        film ? btn('Jetzt filmen', () => go('filmen'), { icon: 'kamera', id: 'ef-filmen' }) : btn('Beim Filmen Regie führen', () => go('karte'), { cls: 'link', icon: 'regie', id: 'ef-karte' }),
        el('div', { class: 'ef-links' }, btn('Beispiel ansehen', beispiel, { cls: 'link', id: 'ef-beispiel' }), btn('Für Profis', () => zuProfi(), { cls: 'link', id: 'ef-profi' }))] });
  };

  // Kurz vor dem Filmen: drei Dinge, die schon das erste Video besser machen, und die Regie. Die muss man vor dem Filmen
  // kennen, nicht danach. „Kamera öffnen“ startet die Kamera-App des Handys; die Aufnahme kommt von selbst zurück.
  const FILMTIPPS = [
    ['sonne', 'Licht von vorn', 'Schau beim Filmen zum Fenster.'],
    ['handy', 'Handy hochkant, auf Augenhöhe', 'Lehn es irgendwo an, dann wackelt nichts.'],
    ['nochmal', 'Versprochen? Macht nichts', 'Kurz warten und den Satz noch einmal sagen. Die App schneidet den ersten Anlauf heraus.']
  ];
  SCREENS.filmen = () => schirm({ cls: 'ef-b-filmen', oben: oben(),
    inhalt: [el('h1', { class: 'ef-h1', tabindex: '-1', 'data-fokus': '' }, 'Drei Tipps zum Filmen'),
      el('ul', { class: 'ef-filmtipps' }, FILMTIPPS.map(([i, a, b]) => el('li', null, icon(i, 26), el('div', null, el('b', null, a), el('span', null, b))))),
      RG() ? zeile('ef-karte', 'regie', 'Beim Filmen Regie führen', S.regie === 'an' ? 'Sag „Regie“, und die App schneidet.' : 'Ausgeschaltet.', () => go('karte')) : null],
    fuss: [btn('Kamera öffnen', () => waehlen({ filmen: true }), { cls: 'primary', icon: 'kamera', id: 'ef-kamera' }),
      el('p', { class: 'ef-hinweis' }, 'Deine Aufnahme liegt danach auch in deiner Galerie.')] });

  const REGIESATZ = { an: 'An: Die App sucht in deinem Video nach Ansagen und setzt um, was auf dieser Karte steht. Anderes kann sie nicht.', aus: 'Aus: Die App schneidet Pausen und Versprecher. Alles, was du sagst, bleibt im Video.' };
  // Regie-Karte: was man beim Filmen sagen kann
  SCREENS.karte = () => {
    if (!S.karteOffen) { S.karteOffen = true; merken(); }
    // Die Karte zeigt den Kern: Schneiden, Videos und Bilder. Die übrigen Ansagen gelten weiter (regie.js, KARTE)
    const K = ((RG() && RG().KARTE) || []).filter(g => g.kern), sagt = el('p', null, REGIESATZ[S.regie]);
    return schirm({ voll: true, kopf: kopfBlatt('Beim Filmen Regie führen'),
      inhalt: [el('p', { class: 'ef-lead klein' }, 'Mach eine kurze Pause, sag „Regie“ und dann eine Ansage von dieser Karte. Die App schneidet die Ansage heraus und setzt sie genau dort um.'),
        el('section', { class: 'ef-karte ef-abschnitt', id: 'ef-regie-schalter' }, el('h2', null, 'Auf Ansagen hören'), sagt,
          segment('Auf Ansagen hören', [['aus', 'Aus'], ['an', 'An']], S.regie, k => { S.regie = k; S.regieWahl = k; merken(); sagt.textContent = REGIESATZ[k]; })),
        el('div', { class: 'ef-regie' }, K.map(g => el('section', { class: 'ef-karte' },
          el('h2', null, icon(g.icon === 'farbe' ? 'regler' : g.icon === 'text' ? 'sprache' : g.icon, 20), g.gruppe),
          el('ul', null, g.bsp.map(b => el('li', null, el('q', null, b)))),
          [].concat(g.hinweis || []).map(h => el('p', null, h))))),
        el('p', { class: 'ef-hinweis' }, 'Danach redest du einfach weiter. Ein „Danke“ brauchst du nicht.'),
        el('p', { class: 'ef-hinweis' }, 'Sagst du in einem Video einmal „Regie“, versteht die App dort auch klare Sätze ohne das Wort. Zum Beispiel: „Jetzt wird mein Kater eingeblendet.“')],
      fuss: [btn('Verstanden', () => back(), { cls: 'primary', id: 'ef-karte-ok' })] });
  };

  // Deine Ansagen: jede mit eigenem Schalter. Geändert wird erst mit „Übernehmen“ (dann rechnet die Automatik neu)
  SCREENS.ansagen = () => {
    const SP = SPx(), R = RG(), L = R ? R.liste(SP.P) : [];
    return schirm({ voll: true, kopf: kopfBlatt('Deine Ansagen'),
      inhalt: [el('p', { class: 'ef-lead klein' }, 'Die Ansagen selbst sind aus dem Video geschnitten. Was nicht passt, schaltest du hier aus.'),
        el('ul', { class: 'ef-liste ef-ansagen' }, L.map(e => {
          const w = R.wahl(SP.P, e), t = e.t ? ', bei ' + zeit(e.t) : '';
          return el('li', { class: w.anders ? 'anders' : e.status },
            el('div', { class: 'ef-liste-t' },
              el('span', { class: 'ef-klein-t' }, (R.STATUS[e.status] || 'Ansage') + (e.claude ? ', von Claude gedeutet' : '') + t),
              el('q', null, e.said.length > 90 ? e.said.slice(0, 88) + ' …' : e.said),
              ...(e.was || []).map(x => el('span', { class: 'ef-was' }, x)),
              ...(e.status === 'teil' ? e.offen || [] : []).map(x => el('span', { class: 'ef-was offen' }, 'Nicht verstanden: „' + x + '“')),
              e.status === 'unklar' ? el('span', { class: 'ef-was' }, 'Tipp: Wörter von der Regie-Karte nehmen.') : null,
              w.hinweis ? el('span', { class: 'ef-was neu' }, w.hinweis) : null),
            el('button', { type: 'button', class: 'ef-klein', onclick: () => { R.schalten(SP, e.key, w.knopf.wie); render(); } }, w.knopf.label));
        }))],
      fuss: [btn('Übernehmen', uebernehmen, { cls: 'primary', id: 'ef-ansagen-ok' })] });
  };
  const ansagenZeile = () => {
    const SP = SPx(), R = RG(); if (!R || !SP || !SP.P || S.regie !== 'an') return null;
    const z = R.zahlen(SP.P); if (!z.n) return null;
    const teile = [z.ok ? (z.ok === 1 ? 'eine umgesetzt' : z.ok + ' umgesetzt') : '', z.offen ? (z.offen === 1 ? 'eine nicht' : z.offen + ' nicht') : ''].filter(Boolean);
    // Wie „Etwas ändern“: erst mit „Übernehmen“ wird neu gerechnet, Zurück verwirft und führt wieder zu „Fertig“
    return zeile('ef-ansagen', 'regie', z.n === 1 ? 'Deine Ansage' : 'Deine ' + z.n + ' Ansagen', und(teile) || 'nichts umgesetzt', () => { aendernAnfang(); go('ansagen'); });
  };
  // Nach dem ersten fertigen Clip kennt man die App und kann beim nächsten Video mehr: ein Tipp zur Regie, höchstens dreimal
  // und nur, bis die Karte einmal offen war (E14)
  const regieTipp = (r, alt) => {
    const SP = SPx(), R = RG(); if (!R || !SP || !SP.P || S.demo || alt || S.regie !== 'an' || S.karteOffen || S.clips > 3 || !r || (r.mode && r.mode !== 'sprache') || R.zahlen(SP.P).n) return null;
    return zeile('ef-regie-tipp', 'regie', 'Tipp fürs nächste Video', 'Führ beim Filmen Regie.', () => go('karte'));
  };

  // Was gerade im Projekt liegt: Videos, Länge, Vorschaubild
  const material = () => {
    const SP = SPx(); if (!SP || !SP.P) return { n: 0, dur: 0, laedt: true };
    const P = SP.P, ids = [...new Set(P.takes.map(k => k.asset))].filter(id => (P.assets[id] || {}).kind === 'video');
    // S.waehlt: Das Video ist gewählt, das Lesen beginnt aber erst gleich. Ohne das stand hier einen Augenblick lang „ließ sich nicht öffnen“.
    const laedt = !!(SP.importing && SP.importing()) || !!S.waehlt, A = ids.length ? SP.A.get(ids[0]) : null;
    return { n: ids.length, dur: P.takes.reduce((a, k) => a + Math.max(0, k.b0 - k.a0), 0), laedt, thumb: A && A.thumbs && A.thumbs[0] && A.thumbs[0].c, ids };
  };
  const daumen = (c, w, h, cls) => { const v = el('canvas', { class: cls, width: w * 2, height: h * 2, 'aria-hidden': 'true' }); if (c) try { const x = v.getContext('2d'), s = Math.max(v.width / c.width, v.height / c.height); x.drawImage(c, (v.width - c.width * s) / 2, (v.height - c.height * s) / 2, c.width * s, c.height * s); } catch (e) { /* ohne Bild */ } return v; };

  SCREENS.stil = () => {
    const SP = SPx(), m = material(), wer = S.demo ? 'Beispielvideo' : m.n > 1 ? m.n + ' Videos' : 'Dein Video';
    const titel = S.serie && (m.laedt || m.n) ? mengeClips(S.serie.L.length) : m.laedt ? ladeTitel() : m.n ? `${wer}, ${zeit(m.dur)}` : 'Kein Video geladen';
    // Musik und Bilder: zwei Knöpfe, jeder mit seiner eigenen Auswahl (docs/ABNAHME.md, M5). Ein gemeinsamer Knopf öffnete auf dem
    // Handy die Dateiauswahl für beides, und die zeigt immer nur eine Sorte: Musik und Bilder ließen sich nicht in einem Griff laden
    const dabei = SP && SP.P ? (() => { const P = SP.P, mid = SP.multiSources ? SP.multiSources().mus : P.music && P.music.asset, mu = mid && P.assets[mid]; /* bei einem Lied liegt die Musik als Spur im Projekt */ return { musik: mu ? mu.name || 'Musik' : '', bilder: Object.entries(P.assets).filter(([id, a]) => a.kind === 'image' && id !== P.brand.logo && !(P.demoAssets || []).includes(id)).length }; })() : { musik: '', bilder: 0 };
    const L = SP && SP.asr ? SP.asr.LANG : null, lang = L && L[SP.asr.lang] ? L[SP.asr.lang][0] : 'Deutsch';
    // Deine Bilder mit den Nummern, die die Regie zählt („Regie: Bild zwei“): in der Reihenfolge der Aufnahme. Ein Tipp öffnet Stichwort und Quelle (M10);
    // dort geht ein Bild auch wieder heraus (M9)
    const nummern = eigeneBilder();
    const kaputt = !m.laedt && !m.n;
    // Keine Videodatei, sondern Ton (etwa eine Sprachaufnahme als .mp4): sagen, was es ist, und wo Musik hingehört
    const nurTon = kaputt && S.nurTon, nurBild = kaputt && S.nurBild;
    // Mehrere Videos: die Reihenfolge, in der sie aneinandergehängt werden. Am Anfang die der Aufnahme (waehlen), hier zum Umstellen.
    const folge = SP && SP.P && !S.demo && !m.laedt ? SP.P.takes.filter(k => (SP.P.assets[k.asset] || {}).kind === 'video') : [];
    // Namen in der Liste: der Dateiname, bei Namen vom Handy die Zeit der Aufnahme (mit Sekunden, wenn zwei in derselben Minute liegen)
    const roh = folge.map(k => String((SP.P.assets[k.asset] || {}).name || '').replace(/\.[^.]+$/, '')), zeiten = roh.map(aufnahme);
    const namen = roh.map((r, i) => { const z = zeiten[i]; if (!z) return r; return zeiten.some((y, j) => j !== i && y && y.kurz === z.kurz) ? z.kurz + z.sek : z.kurz; });
    const schieben = (id, d) => { SP.edit('Reihenfolge', P => { const v = P.takes.map((k, i) => ((P.assets[k.asset] || {}).kind === 'video' ? i : -1)).filter(i => i >= 0), a = v.findIndex(i => P.takes[i].id === id), b = a + d; if (a < 0 || b < 0 || b >= v.length) return; const t = P.takes[v[a]]; P.takes[v[a]] = P.takes[v[b]]; P.takes[v[b]] = t; }); render(); };
    const pfeil = (name, label, fn, aus) => el('button', { type: 'button', class: 'ef-ib', 'aria-label': label, title: label, disabled: aus || undefined, onclick: fn }, icon(name, 24));
    // Falsch ausgewählt: Das Video kommt aus dem Projekt (die Datei am Handy bleibt). Eine Meldung bietet „Rückgängig“ an.
    const entfernen = id => { SP.removeTake(id); render(); SP.toast('Video entfernt.', { action: { label: 'Rückgängig', fn: () => { SP.undo(); render(); } } }); };
    const zurueckholen = { action: { label: 'Rückgängig', fn: () => { SP.undo(); render(); } } };
    const musikRaus = () => { SP.edit('Musik entfernt', Q => { if (Q.multi) SP.unMulti(Q); if (Q.music) { const id = Q.music.asset; Q.music = null; delete Q.assets[id]; } }); render(); SP.toast('Musik entfernt.', zurueckholen); };
    const dabeiE = (cls, bild, name, label, fn, zeichen = 'weg') => el('button', { type: 'button', class: 'ef-dabei ' + cls, 'aria-label': label, title: label, onclick: fn }, el('span', { class: 'ef-dabei-b' }, bild, el('span', { class: 'ef-dabei-x', 'aria-hidden': 'true' }, icon(zeichen, 14))), el('span', null, name));
    // die Bilder der Stile: zeichnen, was da ist, und holen, was fehlt (einmal je Video)
    Promise.resolve().then(() => { stilMalen(); stilHolen(); vorBald(); });
    // Hört die App schon einem Video zu, das inzwischen entfernt ist? Dann nicht weiter
    const vh = SP && SP.asr && SP.asr.run; if (vh && vh.vor && SP.P && !SP.P.takes.some(k => k.asset === vh.asset)) vorStop();
    // Nichts zu öffnen: Dann fragt hier niemand nach dem Stil. Was war, und der eine Knopf weiter
    if (kaputt) return schirm({ cls: 'ef-b-stil', oben: oben(), buehne: buehneStill(),
      inhalt: [el('h1', { class: 'ef-h1', tabindex: '-1', 'data-fokus': '' }, nurTon ? 'Das ist nur Ton' : nurBild ? 'Das ist ein Bild' : 'Das Video geht nicht auf'),
        el('p', { class: 'ef-lead', role: 'alert' }, nurTon ? 'Das ist eine Tondatei, kein Video. Nimm ein Video; Musik legst du danach mit „Musik“ darunter.' : nurBild ? 'Das ist ein Bild, kein Video. Nimm ein Video; Bilder blendest du danach mit „Bilder“ ein.' : 'Die Datei ließ sich nicht öffnen. Liegt sie in der Cloud? Dann öffne sie erst in deiner Galerie. Sonst ist sie beschädigt, oder dein Handy kennt das Format nicht.')],
      fuss: [btn('Anderes Video wählen', () => waehlen(), { cls: 'primary', icon: 'galerie' })] });
    const thumb = m.thumb, bild = stilBilder(); hinter = (bild && bild[S.stil]) || thumb || null;
    return schirm({ cls: 'ef-b-stil', oben: oben({ titel }),
      // Die Bühne: ein Bild aus dem eigenen Video im gewählten Stil. Im Blatt die vier Stile nebeneinander, wie man es von Filtern
      // kennt; ein Tipp oder ein Wisch über das Bild wechselt, die Bühne folgt sofort.
      buehne: buehne(wischen(bildfl({ id: 'ef-vor', class: 'ef-vor' + (bild ? ' da' : '') }, thumb && !bild ? leinwand({ class: 'ef-still', 'aria-hidden': 'true' }, thumb) : null, el('canvas', { id: 'ef-stil-vor', width: 9, height: 16, role: 'img', 'aria-label': 'Vorschau: ein Bild aus deinem Video in diesem Stil, mit Untertiteln als Beispiel' })))),
      inhalt: [el('h1', { class: 'ef-h1', tabindex: '-1', 'data-fokus': '' }, 'Wie soll es wirken?'),
        el('p', { class: 'ef-stil-hin', id: 'ef-stil-hin' }, (STILE.find(q => q[0] === S.stil) || STILE[0])[2]),
        el('div', { class: 'ef-stile', role: 'radiogroup', 'aria-label': 'Stil' }, STILE.map(([k, name, hint]) => el('button', { type: 'button', role: 'radio', class: 'ef-stil', 'data-wahl': k, 'aria-checked': String(S.stil === k), 'aria-label': name + '. ' + hint, onclick: () => stilWahl(k) },
          el('span', { class: 'ef-stil-b', 'aria-hidden': 'true' }, (c => { if (bild && bild[k]) stilBild(c, (stilVor.kacheln || bild)[k]); return c; })(el('canvas', { 'data-stil': k, width: 256, height: 192 })), bild && bild[k] ? null : mini(k)), el('b', null, name)))),
        folge.length > 1 ? el('section', { class: 'ef-karte ef-folge', id: 'ef-folge', 'aria-label': 'Reihenfolge der Videos' },
          el('h2', null, 'Reihenfolge'), el('p', null, 'So hängt die App deine Videos aneinander. Ein falsches nimmst du mit dem Kreuz heraus.'),
          el('ol', null, folge.map((k, i) => { const A = SP.A.get(k.asset), c = A && A.thumbs && A.thumbs[0] && A.thumbs[0].c, name = namen[i];
            return el('li', { class: 'ef-folge-e', 'data-take': k.id }, el('span', { class: 'ef-folge-nr', text: String(i + 1) }), daumen(c, 36, 48, 'ef-folge-d'),
              el('span', { class: 'ef-folge-t' }, el('b', null, name || 'Video'), el('small', null, zeit(Math.max(0, k.b0 - k.a0)))),
              pfeil('hoch', `Video ${i + 1} nach vorn`, () => schieben(k.id, -1), i === 0), pfeil('runter', `Video ${i + 1} nach hinten`, () => schieben(k.id, 1), i === folge.length - 1),
              el('button', { type: 'button', class: 'ef-ib ef-folge-weg', 'aria-label': `Video ${i + 1} entfernen`, title: `Video ${i + 1} entfernen`, onclick: () => entfernen(k.id) }, icon('weg', 22))); }))) : null,
        el('div', { class: 'ef-wahlen' },
          el('button', { type: 'button', class: 'ef-klein', id: 'ef-musik', 'aria-label': dabei.musik ? `Musik ist dabei: ${dabei.musik}. Andere Musik wählen` : 'Musik hinzufügen', onclick: musikDazu }, icon(dabei.musik ? 'haken' : 'plus', 18), 'Musik'),
          el('button', { type: 'button', class: 'ef-klein', id: 'ef-bilder', 'aria-label': dabei.bilder ? `${dabei.bilder === 1 ? 'Ein Bild ist' : dabei.bilder + ' Bilder sind'} dabei. Mehr Bilder hinzufügen` : 'Bilder hinzufügen', onclick: bilderDazu }, icon(dabei.bilder ? 'haken' : 'plus', 18), dabei.bilder ? (dabei.bilder === 1 ? 'Ein Bild' : dabei.bilder + ' Bilder') : 'Bilder'),
          el('button', { type: 'button', class: 'ef-klein', id: 'ef-sprache', 'aria-label': 'Gesprochen wird ' + lang + '. Ändern', onclick: () => go('sprache') }, icon('sprache', 18), lang)),
        nummern.length || dabei.musik ? el('div', { class: 'ef-bildnr', id: 'ef-bildnr', role: 'group', 'aria-label': 'Das ist dabei' },
          dabei.musik ? dabeiE('ef-bildnr-m', icon('musik', 22), 'Musik', 'Musik entfernen: ' + dabei.musik, musikRaus) : null,
          nummern.map(b => dabeiE('ef-bildnr-e', daumen(b.bitmap, 36, 48, 'ef-bildnr-d'), 'Bild ' + b.nr, `Bild ${b.nr}: Stichwort und Quelle`, () => bilderAuf(b.asset), 'stift'))) : null,
        nummern.length ? el('p', { class: 'ef-klein-t ef-bildnr-h' }, `Tipp auf ${nummern.length === 1 ? 'das' : 'ein'} Bild: Stichwort und Quelle.`) : null],
      fuss: [btn('Los geht’s', () => (S.serie ? serieLos() : rechnen({ auto: true })), { cls: 'primary', disabled: !m.laedt && !m.n, id: 'ef-los' })] });   // geht sofort: Das Video wird hinter dem Fortschritt zu Ende gelesen (L3)
  };

  /* ---------- Deine Bilder (docs/ABNAHME.md, M10 bis M13): je Bild das Stichwort, bei dem es kommt, und die Quelle, die klein unten am Bild steht ---------- */
  const eigeneBilder = () => { const SP = SPx(); return SP && SP.P && RG() && RG().bildNummern ? RG().bildNummern(SP).filter(b => !(SP.P.demoAssets || []).includes(b.asset)) : []; };
  let bildAuf = null, bildOben = false, bildNeu = null; const bilderAuf = id => { bildAuf = id || null; go('bilder'); };
  // Neue Bilder in Schritt 2: Die Felder für Stichwort und Quelle gehen gleich auf, je Bild einmal (M14, Ibos Wunsch vom 2. Januar 2027).
  // Nicht, wenn man inzwischen woanders ist (etwa schon „Los geht’s“ getippt hat), und nicht ohne Video
  const gefragt = new Set(), bilderFragen = () => {
    if (S.screen !== 'stil' || !SPx().P.takes.length) return; const neu = eigeneBilder().filter(b => !gefragt.has(b.asset)); if (!neu.length) return;
    for (const b of neu) gefragt.add(b.asset); bildOben = true; bilderAuf(neu[0].asset);
  };
  const bildRaus = id => { const SP = SPx(); SP.edit('Bild entfernt', Q => { delete Q.assets[id]; Q.images = Q.images.filter(o => o.asset !== id); }); if (S.screen === 'bilder' && !eigeneBilder().length) back(); else render(); SP.toast('Bild entfernt.', { action: { label: 'Rückgängig', fn: () => { SP.undo(); render(); } } }); };
  SCREENS.bilder = () => {
    const SP = SPx(), B = eigeneBilder(), umziehen = ausAendern();      // ausAendern: Der Schnitt steht schon, ein neues Stichwort versetzt das Bild gleich
    const feld = (b, art, name, beispiel, wert, setzen) => { const id = `ef-b-${art}-${b.nr}`, i = el('input', { type: 'text', class: 'ef-eingabe ruhig', id, value: wert, placeholder: beispiel, 'aria-label': `${name} für Bild ${b.nr}`, enterkeyhint: 'done', autocomplete: 'off', maxlength: '80', oninput: () => setzen(i.value, false), onchange: () => setzen(i.value, true) });
      return el('form', { class: 'ef-b-feld', onsubmit: e => { e.preventDefault(); i.blur(); } }, el('label', { for: id }, name), i); };
    const karte = b => {
      const a = SP.P.assets[b.asset], sag = el('p', { class: 'ef-klein-t', role: 'status', hidden: true });
      const wort = (v, fest) => {
        const keys = v.split(',').map(x => x.trim().slice(0, 60)).filter(Boolean).slice(0, 30), setz = P => { const q = P.assets[b.asset]; if (!q) return; if (keys.length) q.keys = keys; else delete q.keys; };
        if (umziehen) bildNeu = b.asset;
        if (!fest) { SP.live(setz); sag.hidden = true; return; }
        let da = true; SP.edit('Stichwort', P => { setz(P); if (umziehen && keys.length) da = SP.bildAmWort(P, b.asset, typeof S.titel === 'string' || (S.entwurf && typeof S.entwurf.titel === 'string')); }); if (!umziehen || !keys.length) return;
        const L = SP.tlWords().filter(x => !x.hide); sag.hidden = false; sag.textContent = da ? 'Das Bild kommt jetzt bei diesem Wort.' : SP.stichwortStellen(keys, L).length ? 'An dieser Stelle ist schon ein anderes Bild. Dieses bleibt, wo es ist.' : 'Dieses Wort kommt im Clip nicht vor. Das Bild bleibt, wo es ist.';
      };
      const quelle = v => { const q = v.replace(/\s+/g, ' ').trim().slice(0, 80); if (umziehen) bildNeu = b.asset; SP.live(P => { const x = P.assets[b.asset]; if (!x) return; if (q) x.quelle = q; else delete x.quelle; }); };
      return el('li', { class: 'ef-karte ef-b-karte', 'data-bild': b.asset },
        el('div', { class: 'ef-b-kopf' }, daumen(b.bitmap, 48, 48, 'ef-b-d'), el('b', null, 'Bild ' + b.nr), ib('weg', `Bild ${b.nr} entfernen`, () => bildRaus(b.asset))),
        feld(b, 'wort', 'Stichwort', 'Zum Beispiel: Kater', (a.keys || []).join(', '), wort), sag, feld(b, 'quelle', 'Quelle', 'Zum Beispiel: Reuters', a.quelle || '', quelle));
    };
    if (bildAuf) { const id = bildAuf, block = bildOben ? 'start' : 'nearest'; bildAuf = null; bildOben = false; if (B.length > 1 && B[0].asset !== id) setTimeout(() => { const e = [...root.querySelectorAll('.ef-b-karte')].find(x => x.dataset.bild === id); if (e) e.scrollIntoView({ block }); }, 60); }
    return schirm({ voll: true, kopf: kopfBlatt('Deine Bilder'),
      inhalt: [el('p', { class: 'ef-lead klein' }, 'Sagst du im Video das Stichwort, kommt das Bild. Die Quelle steht dann ganz klein unten am Bild. Beides darf leer bleiben.'), el('ul', { class: 'ef-b-liste' }, B.map(karte))],
      fuss: [btn('Fertig', () => back(), { cls: 'primary', id: 'ef-bilder-ok' })] });
  };

  SCREENS.sprache = () => {
    const SP = SPx(), L = SP && SP.asr ? SP.asr.LANG : { de: ['Deutsch'] }, cur = SP && SP.asr ? SP.asr.lang : 'de';
    return schirm({ voll: true, kopf: kopfBlatt('Sprache im Video'),
      inhalt: [el('p', { class: 'ef-lead klein' }, 'In dieser Sprache schreibt die App deine Untertitel mit.'),
        el('div', { class: 'ef-karte ef-wahl', role: 'radiogroup', 'aria-label': 'Sprache' }, Object.entries(L).map(([k, v]) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(k === cur), onclick: () => spracheSetzen(k) }, el('span', null, v[0]), k === cur ? icon('haken', 22) : null)))] });
  };

  // Während gearbeitet wird: Dein Bild entsteht vor deinen Augen. Rechts der Schnittkante steht es, wie es aus der Kamera kommt,
  // links, wie es wird; die Kante wandert mit dem Fortschritt. Was die App gerade hört, steht schon als Untertitel im gewählten Stil da.
  SCREENS.arbeit = () => {
    const w = S.work || {}, m = material(), list = SCHRITTE[w.art || 'sprache'], schoen = stilOhne(S.stil) || m.thumb || null, roh = (stilVor && schoen && schoen !== m.thumb ? stilVor.roh : m.thumb) || null; hinter = schoen || roh;
    w.kanteDa = -1; w.karte = '';
    return schirm({ cls: 'ef-b-arbeit',
      buehne: buehne(bildfl({ id: 'ef-werk', class: 'ef-werk' }, roh ? leinwand({ class: 'ef-still ef-roh', 'aria-hidden': 'true' }, roh) : null, leinwand({ class: 'ef-daumen', id: 'ef-live', width: 9, height: 16, 'aria-hidden': 'true' }, schoen), el('i', { class: 'ef-kante gelb', id: 'ef-kante' }), el('canvas', { id: 'ef-worte', width: 9, height: 16, 'aria-hidden': 'true' }))),
      inhalt: [el('div', { class: 'ef-arbeit-t' }, el('h1', { class: 'ef-h1', tabindex: '-1', 'data-fokus': '' }, S.serie && S.serie.L.length > 1 ? `Clip ${S.serie.i + 1} von ${S.serie.L.length} entsteht` : 'Dein Clip entsteht'), el('p', { class: 'ef-prozent', id: 'ef-prozent' }, '0 %')),
        el('div', { class: 'ef-balken', role: 'progressbar', 'aria-label': 'Fortschritt', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0', id: 'ef-balken' }, el('i')),
        el('ol', { class: 'ef-schritte', id: 'ef-schritte' }, list.map(t => el('li', null, el('span', { class: 'ef-punkt', role: 'img', 'aria-label': 'kommt noch' }), el('span', null, t)))),
        // Das Gehörte zum Vorlesen (Bildschirmleser): Zu sehen ist es auf dem Bild
        el('p', { class: 'ef-nur-vorlesen', id: 'ef-gehoert', hidden: true }, el('span', { id: 'ef-gehoert-k' }, 'Gerade gehört'), ' ', el('span', { id: 'ef-gehoert-t' })),
        // ein Tipp fürs nächste Video, solange man wartet (nur beim Sprechvideo; alle neun Sekunden der nächste)
        el('p', { class: 'ef-tipp', id: 'ef-tipp', hidden: true }, el('b', null, 'Tipp fürs nächste Video'), el('span', { id: 'ef-tipp-t' })),
        el('p', { class: 'ef-hinweis', id: 'ef-rest' }, WARTEN())],
      fuss: [btn('Abbrechen', abbrechen, { id: 'ef-abbrechen' })] });
  };
  // Die letzten gehörten Wörter als Untertitel, geteilt wie im fertigen Video: so viele, wie der Stil auf einmal zeigt, und nach
  // einem Satzende neu. Gezeichnet wird nur, wenn ein Wort dazukommt.
  function worteMalen(w, said) {
    const c = root.querySelector('#ef-worte'), SP = SPx(); if (!c || !SP || !SP.auto) return;
    const cap = SP.CAPS[SP.auto.STYLES[S.stil].caps]; let karte = []; for (const x of String(said || '').split(/\s+/).filter(Boolean)) { if (karte.length >= cap.per || (karte.length && /[.!?…]["“”]?$/.test(karte[karte.length - 1]) && cap.per > 1)) karte = []; karte.push(x); }
    const key = S.schrift === 'aus' ? '' : karte.join(' '); if (key === w.karte) return; w.karte = key; const f = format(), W = 720, H = Math.round(W * f.h / f.w), x = c.getContext('2d');
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } else x.clearRect(0, 0, W, H);
    if (key) try { karteMalen(SP, x, W, H, S.stil, { i: 0, t0: 0, end: 9, words: karte.map((q, i) => ({ text: q, t0: i === karte.length - 1 ? 0.45 : 0, t1: 0.9 })) }); } catch (e) { /* ohne */ }
  }
  const daumenIn = (v, c) => { try { const h = Math.min(960, c.height), w = Math.round(c.width * h / c.height); if (v.width !== w || v.height !== h) { v.width = w; v.height = h; } v.getContext('2d', { alpha: false }).drawImage(c, 0, 0, w, h); v.classList.add('da'); } catch (e) { /* ohne Bild */ } };

  SCREENS.fertig = () => {
    const SP = SPx(), E = SP.exportState, r = S.bericht, alt = !E.res || veraltet();
    const neu = frisch; frisch = false;      // der Moment „fertig“: nur beim ersten Erscheinen nach dem Rechnen
    const spieler = bildfl({ class: 'ef-spieler' }); let laeuft = false;
    if (E.url && !alt) {
      // Derselbe Spieler über jedes Auffrischen hinweg (etwa nach „Video sichern“): Ein Clip, der läuft, läuft weiter
      if (!fertigV || fertigV.url !== E.url) {
        const v = el('video', { src: E.url, playsinline: '', preload: 'metadata', 'aria-label': 'Dein fertiges Video' }), b = el('button', { type: 'button', class: 'ef-play ef-glas', 'aria-label': 'Abspielen' }, frost(), icon('play', 30));
        // Läuft der Clip, geht der Knopf aus dem Bild (ein Tipp auf das Video hält an). Das Glas folgt dem Video, ein paarmal je Sekunde
        let an = false, uhr = 0, weg = 0; const knopf = () => {
          const jetzt = !v.paused && !v.ended; if (jetzt !== an) { an = jetzt; zeichenWechsel(b, icon(an ? 'pause' : 'play', 30)); } b.setAttribute('aria-label', an ? 'Anhalten' : 'Abspielen'); clearTimeout(weg); clearInterval(uhr); const s = v.closest('.ef-s'); if (s) s.classList.remove('ef-laeuft'); if (!v.__selbst) b.classList.remove('leise');
          if (an) { weg = setTimeout(() => { b.classList.add('leise'); const q = v.closest('.ef-s'); if (q) q.classList.add('ef-laeuft'); }, v.__selbst ? 0 : 900); v.__selbst = false; uhr = setInterval(() => { if (!v.isConnected || v.paused) { clearInterval(uhr); return; } if (D.visibilityState === 'visible' && MA() && S.screen === 'fertig' && v.readyState >= 2) { hinter = v; MA().setze(v, buehneLage, { sofort: true }); } }, 220); }
        };
        b.onclick = () => { if (v.paused || v.ended) v.play().catch(() => {}); else v.pause(); }; v.onclick = b.onclick;
        v.addEventListener('play', knopf); v.addEventListener('pause', knopf); v.addEventListener('ended', knopf);
        fertigV = { url: E.url, v, b };
      }
      if (S.poster && !fertigV.v.poster) fertigV.v.poster = S.poster;
      spieler.append(fertigV.v, fertigV.b); laeuft = fertigV.b.classList.contains('leise');      // ein Auffrischen mitten im Clip holt nichts wieder hervor
      hinter = fertigV.v.readyState >= 2 ? fertigV.v : eigenesBild();
      if (neu) { if (vorn()) fertigV.b.classList.add('leise'); selbstSpielen(fertigV.v); }      // läuft er gleich von selbst los, liegt kein Knopf im Gesicht; ein Tipp hält an und holt ihn hervor
    } else { const q = eigenesBild(); hinter = q; if (q) spieler.append(leinwand({ class: 'ef-still', role: 'img', 'aria-label': 'Vorschau deines Videos' }, q)); }
    // Wurde nichts kürzer (Gesang, oder es musste nichts raus), steht die Länge einmal da statt „0:11 wird zu 0:11“. Gemeint ist die Datei,
    // die man sieht: r.after zählt noch nicht, was unter „Ändern“ herauskam oder zurückgeholt wurde
    const nach = r ? (E.res && E.res.report && E.res.report.dur) || SP.tl.dur || r.after : 0, gleich = r && r.before && zeit(r.before) === zeit(nach);
    const zeiten = !r || !r.before ? null : gleich ? el('p', { class: 'ef-zeiten' }, el('span', null, zeit(nach)))
      : el('p', { class: 'ef-zeiten' }, el('span', { class: 'vorher' }, zeit(r.before)), el('span', { role: 'img', 'aria-label': 'wird zu' }, icon('pfeil', 18)), zaehlen(el('span', null, zeit(nach)), neu ? r.before : 0, nach));
    // Drei Taten in einer Reihe: Dann verdeckt das Blatt kaum etwas vom Clip
    const share = teilenGeht(), saved = !!S.gespeichert && !alt, hoch = (label, zeichen, fn, o = {}) => btn(label, fn, { ...o, icon: zeichen, cls: 'hoch' + (o.cls ? ' ' + o.cls : '') });
    // Hat die Regie Fragen, sind sie das Nächste: Ihre Karte trägt das Gelb, „Video sichern“ und „Teilen“ gehen weiter, in Grau.
    // Je Bildschirm ein gelber Knopf (E2): Muss erst neu gerechnet werden, bleibt das Gelb dort
    const frage = !alt && fragenOffen().length > 0;
    const dran = saved && share && !frage;      // gesichert: Jetzt ist „Teilen“ der große Knopf (GS25)
    const main = alt ? btn('Neu berechnen', () => rechnen({ auto: S.offen === 'auto' }), { cls: 'primary', id: 'ef-neu' })
      : saved ? btn('Gesichert', null, { icon: 'haken', disabled: true, cls: 'gesichert' + (dran ? ' hoch' : ''), id: 'ef-sichern' }) : btn('Clip sichern', sichern, { cls: frage ? '' : 'primary', icon: 'sichern', id: 'ef-sichern' });
    // Fehlen Bilder oder der Ton, oder ließ sich die Datei nicht wieder öffnen: sagen, nicht verschweigen. Der Clip bleibt da (D10)
    const wund = !alt && ((E.res && E.res.check) || []).some(c => c.hart);
    const hint = alt ? 'Seitdem hat sich etwas geändert.' : wund ? 'Mit dieser Datei stimmt etwas nicht. Sieh sie dir ganz an oder rechne sie noch einmal.' : saved ? `Liegt in deiner Galerie${S.gespeichert.wo ? ' im Ordner Schnittplatz' : ''}.` : 'Landet in deiner Galerie im Ordner Schnittplatz.';
    return schirm({ cls: 'ef-b-fertig' + (neu ? ' ef-frisch' : '') + (laeuft ? ' ef-laeuft' : ''), buehne: buehne(spieler),
      oben: S.serie ? oben({ titel: S.serie.L.length > 1 ? 'Clip ' + (S.serie.i + 1) : null, label: 'Zurück zu deinen Clips' }) : oben({ zurueck: false, end: glas('button', { type: 'button', class: 'ef-schild ef-knopf', onclick: neuesVideo, id: 'ef-neues' }, 'Neues Video') }),
      inhalt: [el('div', { class: 'ef-fertig-t' }, el('h1', { class: 'ef-h1', tabindex: '-1', 'data-fokus': '' }, 'Dein Clip ist fertig'), zeiten),
        el('p', { class: 'ef-summe' }, zusammenfassung(r)),
        fragenZeile(frage) || ansagenZeile(), gesangZeile(), regieTipp(r, alt)],
      fuss: [el('div', { class: 'ef-taten' + (dran ? ' dran' : '') }, main, !share ? null : dran ? btn('Teilen', teilen, { cls: 'primary', icon: 'teilen', id: 'ef-teilen' }) : hoch('Teilen', 'teilen', teilen, { disabled: alt, id: 'ef-teilen' }), hoch('Ändern', 'regler', aendern, { id: 'ef-aendern' })),
        el('p', { class: 'ef-hinweis' }, hint), wund ? btn('Noch einmal rechnen', () => rechnen({ auto: false }), { cls: 'link', id: 'ef-nochmal' }) : null] });
  };
  function zusammenfassung(r) {
    if (!r) return '';
    // Gesang und Musik: sagen, was die App erkannt (oder auf Wunsch so behandelt) und getan hat. Ob gestimmt wurde, hängt an der
    // Stärke (Bildschirm „Gesang stimmen“) und daran, ob es eine Stimme zum Stimmen gibt.
    if (r.mode && r.mode !== 'sprache') {
      const SP = SPx(), wie = S.art === r.mode ? 'bearbeitet' : 'erkannt', stimmt = gesangLage() === 'stimmbar' && gesangStaerke() >= 0.005;
      // Bilder aus Schritt 2 haben in einem Lied keinen Platz (die Aufnahmen liegen als Spuren übereinander, die Regie hört nicht zu).
      // Das sagt die App, statt sie stillschweigend wegzulassen (M7)
      const P = SP.P, ohne = Object.entries(P.assets).some(([id, a]) => a.kind === 'image' && id !== P.brand.logo && !(P.demoAssets || []).includes(id)) ? ' Deine Bilder bleiben draußen: In einem Lied blendet die App keine ein.' : '';
      if (r.mode === 'musikvideo') return `Als Musikvideo ${wie}: Bild auf deine Tonaufnahme gelegt${stimmt ? ', Gesang gestimmt' : ''}.${ohne}`;
      if (r.mode === 'acapella') return `Als A cappella ${wie}: Stimmen übereinandergelegt, ${stimmt ? 'gestimmt und abgemischt' : 'abgemischt'}.${ohne}`;
      return `Als ${(SP.MODES || {})[r.mode] || 'Musik'} ${wie}: ${stimmt ? 'gestimmt und abgemischt' : 'abgemischt, nicht gestimmt'}.${ohne}`;
    }
    const l = [r.slips && zahl(r.slips, 'Versprecher', 'Versprecher'), r.fill && zahl(r.fill, 'Ähm', 'Ähms'), r.pauses && zahl(r.pauses, 'Pause', 'Pausen')].filter(Boolean);
    // ohne eigene Funde der Automatik: „Es musste nichts raus“, aber nicht, wenn deine Ansagen etwas herausgeschnitten haben
    const hand = S.raus.length, s = l.length ? und(l) + ' raus' : r.ansagenOk || hand ? '' : 'Es musste nichts raus';
    const a = r.ansagenOk ? (r.ansagenOk === 1 ? ' Eine Ansage umgesetzt.' : ' ' + String(WORT[r.ansagenOk - 2] || r.ansagenOk).replace(/^./, c => c.toUpperCase()) + ' Ansagen umgesetzt.') : '';
    // Studio-Look (app/studio.js): mehrere Szenen mit verschiedenem Licht, jede für sich gemessen
    const z = r.szenen > 1 ? ' Licht in ' + (WORT[r.szenen - 2] || r.szenen) + ' Szenen angepasst.' : '';
    // Videos und Fotos per Ansage (app/regie.js)
    const v = r.videos || {}, ein = (v.ein || 0) + (v.fotos || 0), dazu = [v.ein && zahl(v.ein, 'Video', 'Videos'), v.fotos && zahl(v.fotos, 'Bild', 'Bilder')].filter(Boolean);
    const w = (ein ? ' ' + und(dazu).replace(/^./, c => c.toUpperCase()) + ' eingeblendet.' : '') + (v.rein ? ' ' + zahl(v.rein, 'Video', 'Videos').replace(/^./, c => c.toUpperCase()) + ' reingeschnitten.' : '');
    const von = hand ? (hand === 1 ? ' Einen Satz' : ' ' + (WORT[hand - 2] || String(hand)).replace(/^./, c => c.toUpperCase()) + ' Sätze') + ' hast du rausgenommen.' : '';
    return ((s ? s.charAt(0).toUpperCase() + s.slice(1) + '.' : '') + von + a + w + z).trim();
  }

  // Aus „Voll. Die App macht Licht und Farben.“ wird „voll.“: Die Zeile nennt davor schon das Werkzeug, und mehr passt nicht hin
  const knapp = s => { const a = String(s).split('. ')[0].replace(/\.$/, ''); return a.charAt(0).toLowerCase() + a.slice(1) + '.'; };
  /* ---------- Ändern (docs/ABNAHME.md, AE1 bis AE14): ein Bild, das jede Änderung sofort zeigt, darunter fünf Bereiche ---------- */
  // Oben steht das ganze Bild. Darunter fünf Bereiche, in jedem höchstens vier Dinge. Geändert wird am Projekt selbst, damit das
  // Bild stimmt; „Zurück“ stellt den Stand von vorher wieder her, „Übernehmen“ rechnet das Video neu.
  const REITER = [['schnitt', 'schere', 'Schnitt'], ['text', 'untertitel', 'Text'], ['bild', 'galerie', 'Bild'], ['ton', 'ton', 'Ton'], ['mehr', 'mehr', 'Mehr']];
  const NAH = { aus: 1, etwas: 1.16, viel: 1.34 }, RAUSCH = { aus: 0, normal: 0.5, stark: 0.85 }, LAGE_Y = { oben: 0.2, mitte: 0.48 };
  const FORMATE = [['9:16', 'Hochkant'], ['4:5', 'Beitrag'], ['1:1', 'Quadrat'], ['16:9', 'Quer']];
  const reiterDa = () => { const P = SPx().P, lied = !!P.multi, liedtext = lied && ((P.words || {})[P.multi.base] || []).length > 0; return REITER.filter(([k]) => (k === 'schnitt' ? !lied : k === 'text' ? !lied || liedtext : k === 'ton' ? !lied || !!(gesangLage() && GS()) : true)); };
  // Wo der Stil die Untertitel hinsetzt: Hochkant hat es die Automatik eben ausgerechnet (frisch), sonst steht es im Stil
  const kapsY0 = (SP, frisch) => { const P = SP.P, c = (SP.CAPS && SP.CAPS[P.captions.style]) || {}; return P.format === '9:16' && frisch ? P.captions.y : typeof c.y === 'number' ? c.y : P.format === '9:16' ? 0.72 : 0.6; };
  // Stehen die Untertitel oben, rückt die Überschrift darunter: Sonst lägen beide in den ersten Sekunden aufeinander
  const titelPlatz = (Q, lage) => { if (!Q.title) return; if (lage === 'oben') { if (Q.title.y < 0.3) Q.title.y = 0.4; } else if (Q.title.y === 0.4) Q.title.y = 0.2; };

  // Was man an einem Video von Hand geändert hat, gehört zu diesem Video: herausgenommene und zurückgeholte Sätze, beantwortete
  // Rückfragen der Regie, Ausschnitt, Rauschen. Es gilt auch nach neuem Rechnen und nach dem Schließen der App (je Projekt gemerkt)
  const HANDMEM = 'sp-einfach-hand';
  const handLesen = () => { try { const j = JSON.parse(localStorage.getItem(HANDMEM) || '{}'); return j && typeof j === 'object' && !Array.isArray(j) ? j : {}; } catch (e) { return {}; } };
  function handLeer() { S.offen = ''; S.zurueck = []; S.raus = []; S.gesehen = []; S.nah = 'aus'; S.rauschen = 'auto'; S.titel = null; S.capsY0 = null; S.handP = ''; }
  function handHolen() {
    const SP = SPx(), id = SP && SP.P ? SP.P.id : ''; if (!id || S.handP === id) return;
    const h = S.demo ? null : handLesen()[id]; handLeer(); S.handP = id; if (!h || typeof h !== 'object') return;
    const paare = l => (Array.isArray(l) ? l : []).filter(z => z && typeof z.asset === 'string' && Array.isArray(z.ids)).slice(0, 400).map(z => ({ asset: z.asset, k: typeof z.k === 'string' ? z.k : '', ids: z.ids.filter(i => typeof i === 'string').slice(0, 4000) }));
    S.zurueck = paare(h.zurueck); S.raus = paare(h.raus); S.gesehen = (Array.isArray(h.gesehen) ? h.gesehen : []).filter(k => typeof k === 'string').slice(0, 400);
    S.nah = Object.prototype.hasOwnProperty.call(NAH, h.nah) ? h.nah : 'aus'; S.rauschen = ['auto', 'aus', 'normal', 'stark'].includes(h.rauschen) ? h.rauschen : 'auto'; S.capsY0 = typeof h.capsY0 === 'number' && h.capsY0 > 0 && h.capsY0 < 1 ? h.capsY0 : null; S.titel = typeof h.titel === 'string' ? h.titel.slice(0, 60) : null;
  }
  function handMerken() {
    const SP = SPx(), id = SP && SP.P ? SP.P.id : ''; if (!id) return; S.handP = id; if (S.demo) return;
    try {
      const j = handLesen(), leer = !S.zurueck.length && !S.raus.length && !S.gesehen.length && S.nah === 'aus' && S.rauschen === 'auto' && S.capsY0 === null && S.titel === null;
      if (leer) delete j[id]; else j[id] = { t: Date.now(), zurueck: S.zurueck, raus: S.raus.map(z => ({ asset: z.asset, k: z.k, ids: z.ids })), gesehen: S.gesehen, nah: S.nah, rauschen: S.rauschen, capsY0: S.capsY0, titel: S.titel };
      for (const k of Object.keys(j).sort((a, b) => ((j[b] && j[b].t) || 0) - ((j[a] && j[a].t) || 0)).slice(12)) delete j[k];      // die letzten zwölf Videos
      localStorage.setItem(HANDMEM, JSON.stringify(j));
    } catch (e) { /* nur für diese Sitzung */ }
  }
  // Eine Rückfrage, deren Antwort am Video nichts ändert („Raus lassen“, „Drin lassen“, „Verstanden“), ist sofort beantwortet (RF6):
  // auch wenn man danach zurückgeht. Gemerkt wird nur das; was unter „Ändern“ gerade offen ist, bleibt ein Entwurf
  function gesehenMerken(key) {
    if (!key || S.gesehen.includes(key)) return; S.gesehen.push(key);
    const SP = SPx(), id = SP && SP.P ? SP.P.id : ''; if (!id || S.demo) return;
    try {
      const j = handLesen(), h = j[id] && typeof j[id] === 'object' ? j[id] : { zurueck: [], raus: [], nah: 'aus', rauschen: 'auto', capsY0: null, titel: null };
      h.gesehen = S.gesehen.slice(0, 400); h.t = Date.now(); j[id] = h;
      for (const k of Object.keys(j).sort((a, b) => ((j[b] && j[b].t) || 0) - ((j[a] && j[a].t) || 0)).slice(12)) delete j[k];
      localStorage.setItem(HANDMEM, JSON.stringify(j));
    } catch (e) { /* nur für diese Sitzung */ }
  }

  /* Die Vorschau: ein Bild aus dem Video, das jede Änderung sofort zeigt (AE2). Das Quellbild wird einmal geholt, danach nur neu
     gezeichnet (Untertitel, Ausschnitt, Überschrift, Format). So antwortet das Bild sofort statt nach einer Sekunde. */
  let vs = null, vsLauf = 0;
  const vsZeit = wo => {
    const SP = SPx(), d = (SP.tl && SP.tl.dur) || 0; if (!d) return 0;
    if (wo === 'titel') return Math.min(Math.max(0, d - 0.05), 0.7);
    // Gerade in „Deine Bilder“ geändert: Die Vorschau zeigt dieses Bild, mit seiner Quelle
    if (wo && wo.bild) { const r = SP.P.images.filter(o => o.asset === wo.bild).map(SP.itemTime).find(Boolean); if (r) return Math.min(d - 0.05, (r.t0 + r.t1) / 2); }
    let C = []; try { C = SP.cards(); } catch (e) { C = []; }
    // nicht unter einem eingeblendeten Video oder einem Bild über den ganzen Schirm: Dort sähe man die Änderung nicht
    try { const weg = ((RG() && RG().einblendungen ? RG().einblendungen(SP) : []) || []).map(x => [x.t0, x.t1]).concat(SP.P.images.filter(o => o.layout === 'voll').map(SP.itemTime).filter(Boolean).map(r => [r.t0, r.t1])), frei = C.filter(c => { const m = c.t0 + (c.end - c.t0) * 0.8; return !weg.some(([a, b]) => m > a - 0.1 && m < b + 0.1); }); if (frei.length) C = frei; } catch (e) { /* dann mit allen */ }
    // spät in einer Untertitel-Zeile nahe dem ersten Drittel: Dann steht die ganze Zeile da, und man sieht, was sich an ihr ändert
    const z = Math.max(d * 0.35, Math.min(d * 0.6, 4.2)), mitte = c => c.t0 + (c.end - c.t0) * 0.8, c = C.length ? C.reduce((a, b) => (Math.abs(mitte(b) - z) < Math.abs(mitte(a) - z) ? b : a)) : null;
    return Math.max(0, Math.min(d - 0.05, c ? mitte(c) : z));
  };
  async function vsHolen(wo) {
    const SP = SPx(); if (!SP || !SP.segAt || S.screen !== 'aendern') return; const lauf = ++vsLauf, t = vsZeit(wo), g = SP.segAt(t); if (!g) return;
    const A = SP.A.get(g.asset), s = Math.max(g.a, Math.min(g.b - 0.001, g.a + t - g.t0));
    if (vs && vs.src && !vs.fertig && vs.asset === g.asset && Math.abs(vs.s - s) < 0.04) { vs.t = t; vsMalen(); return; }
    let src = null, fertig = null, R = null;
    try {
      // Ein Lied aus mehreren Spuren zeichnet die App nur als Ganzes
      if (SP.P.multi && g.asset === SP.P.multi.base) fertig = await SP.still(t);
      else if (A && A.webcodecs && !A.decodeFailed) { R = new SP.FrameReader(A.file, A.dm.video); const fr = await R.at(s); if (fr) src = { img: await createImageBitmap(fr), w: A.w, h: A.h, rot: A.rot, flip: A.flip }; }
      if (!src && !fertig && A && A.url) { const v = SP.makeVideo(A.url); await new Promise((ok, no) => { v.addEventListener('loadeddata', ok, { once: true }); v.addEventListener('error', () => no(new Error('Bild nicht lesbar')), { once: true }); }); await SP.seekVideo(v, s); src = { img: v, w: v.videoWidth, h: v.videoHeight, rot: 0 }; }
    } catch (e) { src = null; fertig = null; } finally { if (R) R.close(); }
    const zu = q => { if (q && q.src && q.src.img && q.src.img.close) try { q.src.img.close(); } catch (e) { /* schon zu */ } };
    if (lauf !== vsLauf || S.screen !== 'aendern') { zu({ src }); return; }
    if (!src && !fertig) return;
    try { if (SP.loadFonts) await SP.loadFonts(); } catch (e) { /* Schriften fehlen: Die Vorschau kommt trotzdem */ }
    if (lauf !== vsLauf) { zu({ src }); return; }
    zu(vs); vs = { t, asset: g.asset, s, src, fertig, frisch: true }; vsMalen(); vs.frisch = false;
  }
  let vsKlein = false;
  function vsMalen() {
    const SP = SPx(), c = D.getElementById('ef-vs'); if (!c || !vs || S.screen !== 'aendern') return;
    if (vs.fertig && !vs.frisch) { vsHolen(); return; }      // ein Lied: als Ganzes neu zeichnen lassen
    // Auf einem langsamen Handy wird das Bild kleiner gerechnet: Es soll dem Finger folgen (GS27), auch wenn es dann etwas weicher ist
    const f = SP.canvasSize(), q = Math.min(1, (vsKlein ? 640 : 960) / Math.max(f.w, f.h)), W = Math.round(f.w * q / 2) * 2, H = Math.round(f.h * q / 2) * 2, box = c.parentNode;
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    try {
      const x = c.getContext('2d', { alpha: false });
      if (vs.fertig) x.drawImage(vs.fertig, 0, 0, W, H);
      else { const t0 = performance.now(); SP.render(x, W, H, Math.min(vs.t, Math.max(0, SP.tl.dur - 0.02)), () => vs.src, { purpose: 'export', getTrack: () => null }); const ms = performance.now() - t0; if (ms > 110) vsKlein = true; else if (vsKlein && ms < 30) vsKlein = false; }
      c.classList.add('da'); c.classList.remove('ef-grob');
    } catch (e) { return; }
    // Ein anderes Format: Das Bild bekommt seine neue Form, und alles rückt nach
    const form = f.w + ':' + f.h; if (box && box.dataset.f !== form) { box.dataset.f = form; box.style.aspectRatio = f.w + '/' + f.h; aufbauen(); }
    if (MA() && c.isConnected && !(qv && qv.v.classList.contains('an'))) { hinter = c; MA().setze(c, buehneLage, { sofort: true }); }
  }
  const vsZu = () => { vsLauf++; if (vs && vs.src && vs.src.img && vs.src.img.close) try { vs.src.img.close(); } catch (e) { /* schon zu */ } vs = null; };
  const laengeText = () => { const SP = SPx(); return 'Dein Clip: ' + zeit((SP.tl && SP.tl.dur) || 0); };
  const laengeZeigen = () => { const e = D.getElementById('ef-laenge'), s = e && e.querySelector('span'); if (s) s.textContent = laengeText(); };

  /* Die Aufnahme selbst, zum Anhören einer Stelle: beim Schnitt als Text und bei den Rückfragen der Regie */
  let qv = null, stRaf = 0, stOffen = null, stMax = 160;
  function quelle(asset) {
    const SP = SPx(), A = SP.A.get(asset); if (!A || SP.noVideo || !(A.url || A.file)) return null;
    if (qv && qv.asset === asset) return qv;
    quelleZu();
    const eigen = !A.url, url = A.url || URL.createObjectURL(A.file), v = el('video', { id: 'ef-quelle', src: url, playsinline: '', preload: 'auto', 'aria-hidden': 'true' });
    qv = { asset, url, eigen, v, bis: 0, nach: null };
    for (const e of ['play', 'pause', 'ended']) v.addEventListener(e, () => { if (qv && qv.v === v) { stMarke(); if (qv.nach) qv.nach(); } });
    v.addEventListener('seeked', () => { if (qv && qv.v === v && v.classList.contains('an') && MA() && v.isConnected) { hinter = v; MA().setze(v, buehneLage, { sofort: true }); } });
    return qv;
  }
  function quelleZu() { cancelAnimationFrame(stRaf); stRaf = 0; if (!qv) return; const q = qv; qv = null; try { q.v.pause(); q.v.removeAttribute('src'); q.v.load(); } catch (e) { /* schon weg */ } if (q.eigen) URL.revokeObjectURL(q.url); q.v.remove(); }
  // Von a bis b spielen (Quellzeit). Angehalten wird auf das Bild genau, nicht erst mit der nächsten Meldung des Spielers
  function quelleSpielen(q, a, b) {
    const v = q.v; q.bis = b; v.classList.add('an'); cancelAnimationFrame(stRaf);
    const uhr = () => { stRaf = 0; if (!qv || qv.v !== v || v.paused) return; if (v.currentTime >= q.bis) { v.pause(); return; } stRaf = requestAnimationFrame(uhr); };
    const los = () => { if (!qv || qv.v !== v) return; try { v.currentTime = Math.max(0, a); } catch (e) { /* noch nicht bereit */ } const p = v.play(); if (p && p.catch) p.catch(() => {}); stRaf = requestAnimationFrame(uhr); };
    if (v.readyState >= 1) los(); else v.addEventListener('loadedmetadata', los, { once: true });
  }
  // Der Ausschnitt der Aufnahme, wie ihn das Video zeigt (füllend oder ganz), ohne zu folgen
  const quelleForm = (v, takeId) => {
    const SP = SPx(), k = takeId ? SP.take(takeId) : null, m = k && SP.P.assets[k.asset], f = SP.canvasSize(); if (!k || !m || !SP.frameMode) return;
    const fuellt = SP.frameMode(k.frame, m.w, m.h, f.w, f.h) === 'fill'; v.style.objectFit = fuellt ? 'cover' : 'contain'; v.style.objectPosition = fuellt ? `${Math.round(k.frame.x * 100)}% ${Math.round(k.frame.y * 100)}%` : '50% 50%';
  };

  /* Schnitt als Text (AE3 bis AE6): das Video als Liste seiner Sätze. Ein Tipp spielt den Satz, „Raus“ nimmt ihn heraus, „Zurück“
     holt ihn wieder (der Knopf heißt dort „Rein“). Was die App herausgeschnitten hat, steht durchgestrichen an seinem Platz, mit dem Grund. Pausen ohne Wörter
     stehen nicht da: Um die kümmert sich „Wie viel rausschneiden?“ */
  const ST_ART = { ...ART, fuell: 'Füllwort', ansage: 'Ansage an die Regie', hand: 'Von dir rausgenommen', schnitt: 'Herausgeschnitten' };
  const stKey = x => x.asset + ':' + x.ids[0];
  const stuecke = () => {
    const SP = SPx(), P = SP.P, out = [], grund = new Map(), hand = new Map(), zur = new Map();
    for (const r of (S.bericht && S.bericht.runs) || []) for (const id of r.ids || []) grund.set(r.k + ':' + id, r);
    S.raus.forEach((z, n) => { for (const id of z.ids) hand.set(z.asset + ':' + id, n); });      // jeder Satz, den man selbst herausgenommen hat, bleibt eine eigene Zeile
    S.zurueck.forEach((z, n) => { for (const id of z.ids) zur.set(z.asset + ':' + id, n); });      // … und was man zurückgeholt hat, auch: Sonst nähme „Raus“ den guten Satz daneben mit
    for (const k of P.takes) {
      if ((P.assets[k.asset] || {}).virtual) continue;
      const W = SP.wordsOf(k); let c = null;
      W.forEach((w, n) => {
        const drin = SP.isKept(k, w), p = W[n - 1], r = drin ? null : grund.get(k.id + ':' + w.i), h = drin ? undefined : hand.get(k.asset + ':' + w.i), b = drin ? zur.get(k.asset + ':' + w.i) : undefined, art = drin ? '' : h !== undefined ? 'hand' : r ? r.kind || 'schnitt' : 'schnitt', luft = p ? w.s - p.e : 0;
        // Ein neues Stück: anderer Zustand, lange Pause, Satzende; ohne Satzzeichen (so schreibt die Erkennung am Handy oft) an einer Atempause
        if (!c || c.drin !== drin || c.art !== art || c.h !== h || c.b !== b || luft > 1.5 || (drin && (c.ende || c.ids.length >= 18 || (c.ids.length >= 5 && luft >= 0.45) || (c.ids.length >= 10 && c.komma)))) { c = { k: k.id, asset: k.asset, ids: [], text: '', s: w.s, e: w.e, drin, art, h, b, why: r ? r.why || '' : '' }; out.push(c); }
        c.ids.push(w.i); c.text += (c.text ? ' ' : '') + w.t; c.e = w.e; c.ende = /[.!?…]["»“”)]?$/.test(w.t); c.komma = /[,;:]$/.test(w.t);
      });
    }
    for (const x of out) if (x.drin) { const q = SP.tlAt(x.k, x.s + 0.03); x.t = q && q.in ? q.t : 0; }
    return out;
  };
  const stText = x => (x.text.length > 240 ? x.text.slice(0, 238) + ' …' : x.text);
  const schnittZeile = x => el('li', { class: 'ef-st' + (x.drin ? '' : ' raus') + (stOffen === stKey(x) ? ' an' : ''), 'data-k': stKey(x) },
    el('button', { type: 'button', class: 'ef-st-t', onclick: () => stueckSpielen(x) }, el('span', { class: 'ef-klein-t' }, x.drin ? zeit(x.t) : ST_ART[x.art] || x.why || 'Herausgeschnitten'), el('span', { class: 'ef-st-w' }, stText(x))),
    // Die Ansage selbst schaltet man bei den Ansagen (sie kommt sonst beim nächsten Rechnen wieder heraus)
    x.art === 'ansage' ? null : el('button', { type: 'button', class: 'ef-klein ef-st-k', 'aria-label': (x.drin ? 'Rausnehmen: ' : 'Zurückholen: ') + stText(x).slice(0, 80), onclick: () => stueckSchalten(x) }, x.drin ? 'Raus' : 'Rein'));
  const schnittListe = L => [L.slice(0, stMax).map(schnittZeile), L.length > stMax ? el('li', { class: 'ef-st' }, el('button', { type: 'button', class: 'ef-klein', onclick: () => { stMax += 160; schnittNeu(); } }, 'Weitere Sätze zeigen')) : null];
  function schnittInhalt() {
    const L = stuecke(), F = fragenOffen();
    return [F.length ? fragenKarte(F, true) : null,
      el('p', { class: 'ef-hinweis' }, L.length ? 'Tippe auf einen Satz, um ihn zu hören. „Raus“ nimmt ihn heraus, „Rein“ holt ihn zurück.' : 'In diesem Video hat die App nichts Gesprochenes gefunden. Darum gibt es hier keine Sätze.'),
      L.length ? el('ul', { class: 'ef-schnitt', id: 'ef-schnitt' }, schnittListe(L)) : null];
  }
  const stMarke = () => { const ul = D.getElementById('ef-schnitt'); if (!ul) return; for (const li of ul.children) li.classList.toggle('an', !!stOffen && li.dataset.k === stOffen); ul.classList.toggle('spielt', !!qv && !qv.v.paused && !!stOffen); };
  function schnittNeu(wer) {
    const ul = D.getElementById('ef-schnitt'); if (!ul) { if (S.screen === 'aendern') render(); return; }
    const L = stuecke(), neu = el('ul', null, schnittListe(L)); ul.replaceChildren(...neu.childNodes); stMarke(); laengeZeigen(); vsHolen();
    const fk = D.getElementById('ef-fragen'), F = fk ? fragenOffen() : []; if (fk) { if (F.length) fk.replaceWith(fragenKarte(F, true)); else fk.remove(); }      // die Frage zu einem Satz geht mit ihm
    if (wer) { const i = L.findIndex(x => x.asset === wer.asset && x.ids.includes(wer.ids[0])), li = i >= 0 ? ul.children[i] : null; if (li) puls(li.querySelector('.ef-st-k')); }
  }
  function stueckSpielen(x) {
    const key = stKey(x), q = quelle(x.asset);
    if (stOffen === key && q && !q.v.paused) { q.v.pause(); return; }      // noch ein Tipp hält an
    stOffen = key; stMarke(); if (!q) return;
    const box = D.getElementById('ef-vsb'); if (box && q.v.parentNode !== box) box.append(q.v);
    q.nach = null; quelleForm(q.v, x.k); quelleSpielen(q, x.s - 0.08, x.e + 0.12);
  }
  // Einen Satz von Hand herausnehmen (AE5): mit den Wörtern geht auch die Stille davor und danach, sonst bliebe an der Stelle
  // eine Pause aus zwei Pausen stehen (und am Anfang des Videos tote Zeit). Zwischen dem Satz davor und dem danach bleibt eine
  // Atempause (0,14 s nach dem einen Wort, 0,2 s vor dem nächsten). Eine lange stille Strecke (über 1,5 s) bleibt, wie sie ist:
  // Dort wird etwas gezeigt, das hat die Automatik stehen lassen. Zurück kommt, was hier weggenommen wurde (weg), genau so wieder
  function handRaus(SP, k, ids) {
    const vor = k.kept.map(r => [r[0], r[1]]), set = new Set(ids), id = k.id;
    if (!SP.wordsOf(k).some(w => !set.has(w.i) && SP.isKept(k, w))) return null;       // das letzte Wort dieses Videos bleibt
    SP.cutWords(k, ids, false);
    SP.edit('Pause geschlossen', () => {
      k = SP.take(id) || k; const W = SP.wordsOf(k);
      for (let i = 0; i < W.length; i++) {
        if (!set.has(W[i].i)) continue;
        let a = i, b = i; while (a > 0 && !SP.isKept(k, W[a - 1])) a--; while (b + 1 < W.length && !SP.isKept(k, W[b + 1])) b++;
        const P = W[a - 1], N = W[b + 1], lo = P ? P.e + (N ? 0.14 : 0.25) : k.a0, hi = N ? N.s - 0.2 : k.b0;
        if (hi - lo > 0.02) for (const [u, v] of SP.iv.clip(k.kept, lo, hi)) if (v - u <= 1.5) k.kept = SP.iv.sub(k.kept, u, v, 0.05);
        i = b;
      }
    });
    k = SP.take(id) || k; let weg = vor; for (const [u, v] of k.kept) weg = SP.iv.sub(weg, u, v, 0.001);
    return weg;
  }
  // Die Automatik nimmt die Überschrift aus dem ersten Satz. Nimmt man ihn heraus, geht sie mit; kommt er zurück, steht sie wieder da. Was man
  // selbst geschrieben hat, und was nicht aus dem Gesprochenen stammt, bleibt
  function titelFolgt(SP) {
    const P = SP.P, T = P.title, d = S.entwurf; if (!T || !T.text || P.multi || typeof S.titel === 'string' || (d && typeof d.titel === 'string')) return;
    const rein = l => l.map(SP.plain).filter(Boolean), q = rein(String(T.text).split(/\s+/)); if (!q.length) return;
    const in_ = l => { for (let i = 0; i + q.length <= l.length; i++) if (q.every((x, n) => l[i + n] === x)) return true; return false; };
    const drin = in_(rein(SP.tlWords().map(x => x.w.t)));
    if (T.on && !drin && P.takes.some(k => in_(rein(((P.words || {})[k.asset] || []).map(w => w.t))))) SP.live(Q => { Q.title = { ...Q.title, on: false, weg: true }; });
    else if (!T.on && T.weg && drin) SP.live(Q => { const t = { ...Q.title, on: true }; delete t.weg; Q.title = t; });
  }
  function stueckSchalten(x) {
    const SP = SPx(), k = SP.take(x.k); if (!k) return;
    // Ein Satz bleibt immer: im ganzen Video und in jedem einzelnen der Videos (ein Video ganz ohne Satz fiele sonst spurlos heraus)
    const drin = x.drin ? stuecke().filter(y => y.drin) : [];
    if (x.drin && drin.length < 2) { SP.toast('Ein Satz muss im Video bleiben.'); return; }
    if (x.drin && drin.filter(y => y.k === x.k).length < 2) { SP.toast('Ein Satz aus jedem Video muss bleiben.'); return; }
    if (qv) qv.v.pause();
    let weg = null;
    if (x.drin) { weg = handRaus(SP, k, x.ids); if (!weg) { SP.toast('Ein Satz muss im Video bleiben.'); return; } }
    else {
      // Was man selbst herausgenommen hat, kommt genau so zurück, wie es war (mit seinen Pausen)
      const E = S.raus.filter(z => z.asset === x.asset && z.ids.some(i => x.ids.includes(i))), genau = E.length > 0 && E.every(z => Array.isArray(z.weg) && z.weg.length > 0 && z.ids.every(i => x.ids.includes(i))) && x.ids.every(i => E.some(z => z.ids.includes(i)));
      if (genau) SP.edit('Satz zurückgeholt', () => { for (const z of E) for (const [u, v] of z.weg) if (Math.min(k.b0, v) - Math.max(k.a0, u) > 0.001) k.kept = SP.iv.add(k.kept, Math.max(k.a0, u), Math.min(k.b0, v), 0.002); });
      const k2 = SP.take(x.k) || k;      // fehlt danach noch ein Wort (oder gab es nichts Gemerktes), holen es die Wörter selbst
      if (SP.wordsOf(k2).some(w => x.ids.includes(w.i) && !SP.isKept(k2, w))) SP.cutWords(k2, x.ids, true);
    }
    // Gemerkt für das nächste Rechnen: was man selbst herausgenommen und was man zurückgeholt hat (nie beides für dasselbe Wort)
    const ohne = l => l.map(z => { if (z.asset !== x.asset || !z.ids.some(i => x.ids.includes(i))) return z; const r = { ...z, ids: z.ids.filter(i => !x.ids.includes(i)) }; delete r.weg; return r; }).filter(z => z.ids.length);
    S.raus = ohne(S.raus); S.zurueck = ohne(S.zurueck);
    if (x.drin) S.raus.push({ asset: x.asset, k: x.k, ids: x.ids.slice(), weg }); else if (x.art !== 'hand') S.zurueck.push({ asset: x.asset, k: x.k, ids: x.ids.slice() });
    titelFolgt(SP); haptik('tipp'); schnittNeu(x);
  }

  /* Die Bereiche */
  const abschnitt = (titel, hin, ...kids) => el('section', { class: 'ef-abschnitt' }, el('h2', null, titel), hin ? el('p', null, hin) : null, kids);
  const rauschJetzt = () => { const d = S.entwurf, nr = SPx().P.audio.nr; return d && d.rauschen !== 'auto' ? d.rauschen : !(nr > 0) ? 'aus' : nr > 0.65 ? 'stark' : 'normal'; };
  function schriftSetzen(k) {
    const SP = SPx(), d = S.entwurf, c = SP.CAPS && SP.CAPS[SP.P.captions.style], war = d.schrift; d.schrift = k;
    SP.edit('Untertitel', Q => { Q.captions.on = k !== 'aus'; if (k !== 'aus' && c && c.size) Q.captions.size = Math.round(c.size * (k === 'gross' ? 1.2 : 1) * ((Q.regie && Q.regie.caps) || 1)); });
    vsMalen(); if ((k === 'aus') !== (war === 'aus')) setTimeout(() => { if (S.screen === 'aendern' && S.reiter === 'text') feldNeu(); }, 260);
  }
  function lageSetzen(k) { const SP = SPx(), d = S.entwurf; d.lage = k; SP.edit('Untertitel: Platz', Q => { Q.captions.y = LAGE_Y[k] || d.y0; titelPlatz(Q, k); }); vsMalen(); }
  function nahSetzen(k) {
    const SP = SPx(), d = S.entwurf, war = new Map(d.bilder0.map(([id, z, y]) => [id, { z, y }])); d.nah = k;
    // „Normal“ ist der Ausschnitt von vorher; hatte ihn schon „Näher“ gesetzt, ist es der ganze
    SP.edit('Ausschnitt', Q => { for (const t of Q.takes) { if ((Q.assets[t.asset] || {}).virtual) continue; const w = war.get(t.id) || { z: 1, y: t.frame.y }; t.frame = k === 'aus' ? { ...t.frame, zoom: S.nah === 'aus' ? w.z : 1, y: w.y } : { ...t.frame, zoom: NAH[k], y: Math.min(w.y, 0.42) }; } });
    vsMalen();
  }
  function rauschSetzen(k) { const SP = SPx(); S.entwurf.rauschen = k; SP.edit('Rauschen entfernen', Q => { Q.audio.nr = RAUSCH[k]; }); }
  function titelSetzen(roh) {
    const SP = SPx(), t = String(roh || '').replace(/\s+/g, ' ').trim().slice(0, 60), st = SP.auto && SP.auto.STYLES && SP.auto.STYLES[S.entwurf.stil]; S.entwurf.titel = t;
    SP.live(Q => { Q.title = { ...Q.title, on: !!t, text: t, dur: Math.max(1.8, Math.min(3.6, 1.4 + t.length * 0.05)), style: (st && st.title) || Q.title.style }; titelPlatz(Q, S.entwurf.lage); });
    if (vs && Math.abs(vs.t - vsZeit('titel')) > 0.05) vsHolen('titel'); else vsMalen();
  }
  function formatSetzen(k) { const SP = SPx(); SP.edit('Format', Q => { Q.format = k; }); vsMalen(); }
  function reiterInhalt(k) {
    const SP = SPx(), P = SP.P, d = S.entwurf, lied = !!P.multi;
    if (k === 'schnitt') return schnittInhalt();
    if (k === 'text') {
      const worte = d.schrift !== 'aus' && zeilen().length > 0, t = P.title.on ? P.title.text : '';
      const feld = el('input', { type: 'text', class: 'ef-eingabe ruhig', id: 'ef-titel', value: t, placeholder: 'Zum Beispiel: Drei Tipps', 'aria-label': 'Überschrift am Anfang', enterkeyhint: 'done', autocomplete: 'off', maxlength: '60', oninput: () => titelSetzen(feld.value), onfocus: () => vsHolen('titel'), onblur: () => vsHolen() });
      return [abschnitt('Untertitel', null, segment('Größe der Untertitel', [['aus', 'Aus'], ['normal', 'Normal'], ['gross', 'Groß']], d.schrift, schriftSetzen),
          d.schrift === 'aus' ? null : segment('Platz der Untertitel', [['oben', 'Oben'], ['mitte', 'Mitte'], ['unten', 'Unten']], d.lage, lageSetzen)),
        lied ? null : abschnitt('Überschrift', 'Steht in den ersten Sekunden über dem Video.', el('form', { class: 'ef-uzf', onsubmit: e => { e.preventDefault(); feld.blur(); } }, feld)),
        worte ? zeile('ef-woerter', 'stift', 'Ein Wort ist falsch', 'Untertitel prüfen und verbessern.', () => { wortOffen = null; wortFrage = null; wortMax = 200; go('woerter'); }) : null];
    }
    if (k === 'bild') {
      const hin = el('p', { id: 'ef-stil-neu', hidden: d.stil === S.stil }, 'Den neuen Stil siehst du nach „Übernehmen“.');
      return [abschnitt('Stil', null, segment('Stil', STILE.map(([q, name]) => [q, name]), d.stil, q => { d.stil = q; hin.hidden = q === S.stil; }, { radio: true, cls: 'ef-chips' }), hin),
        lied ? null : abschnitt('Wie nah?', null, segment('Wie nah?', [['aus', 'Normal'], ['etwas', 'Näher'], ['viel', 'Ganz nah']], d.nah, nahSetzen)),
        !lied && eigeneBilder().length ? zeile('ef-bilder-auf', 'galerie', 'Deine Bilder', 'Stichwort und Quelle.', () => bilderAuf()) : null,
        zeile('ef-bild', 'licht', 'Helligkeit und Farben', 'Stärke: ' + prozent(staerke()) + '.', () => go('bild'))];
    }
    if (k === 'ton') {
      const mu = P.music && P.assets[P.music.asset], gl = gesangLage(), G = GS();
      return [lied && gl && G ? zeile('ef-gesang', 'mikro', 'Gesang stimmen', gl === 'stimmbar' ? knapp(G.zeile(gesangStaerke())).replace(/^./, c => c.toUpperCase()) : gl === 'offen' ? 'Keinen Gesang erkannt.' : 'Aus.', () => go('gesang')) : null,
        lied ? null : abschnitt('Musik', mu ? null : 'Nur Musik, die du verwenden darfst.',
          mu ? [el('p', { class: 'ef-name' }, mu.name), el('div', { class: 'ef-reihe' }, segment('Musik', [['leiser', 'Leiser'], ['normal', 'Normal'], ['lauter', 'Lauter']], d.musik, q => { d.musik = q; }), ib('weg', 'Musik entfernen', musikWeg, { cls: 'ef-weg' }))]
            : el('button', { type: 'button', class: 'ef-klein links', id: 'ef-musik-dazu', onclick: musikDazu }, icon('musik', 18), 'Musik hinzufügen')),
        lied ? null : abschnitt('Rauschen entfernen', null, segment('Rauschen entfernen', [['aus', 'Aus'], ['normal', 'Normal'], ['stark', 'Stark']], rauschJetzt(), rauschSetzen)),
        TON() && !lied ? zeile('ef-schnittton', 'ton', 'Geräusch am Schnitt', TON().ARTEN[tonJetzt()].name + '.', () => go('schnittton')) : null,
        !lied && gl && G ? zeile('ef-gesang', 'mikro', 'Hier wird gesungen', 'Gesang stimmen: aus.', () => go('gesang')) : null];
    }
    return [abschnitt('Format', 'Hochkant für Reels und TikTok, Beitrag für Instagram.', segment('Format', FORMATE, P.format, formatSetzen, { cls: 'ef-chips' })),
      lied ? null : abschnitt('Wie viel rausschneiden?', 'Mehr macht dein Video kürzer. Das siehst du nach „Übernehmen“.', segment('Wie viel rausschneiden?', [['weniger', 'Weniger'], ['normal', 'Normal'], ['mehr', 'Mehr']], d.menge, q => { d.menge = q; })),
      zeile('ef-profi', 'regler', 'Für Profis', 'Viele Regler. Zurück kommst du mit „Einfach“.', anderes)];
  }
  const feldNeu = () => { const f = D.getElementById('ef-feld'); if (!f) return; const neu = el('div', null, reiterInhalt(S.reiter)); f.replaceChildren(...neu.childNodes); f.dataset.r = S.reiter; };
  // Ein anderer Bereich: Die Leiste bleibt stehen (ihre Markierung gleitet), nur der Inhalt darunter wechselt, und das Blatt wächst mit
  function reiterWahl(k) {
    if (k === S.reiter || !S.entwurf || S.screen !== 'aendern') return; const blatt = root.querySelector('.ef-blatt'), h0 = blatt ? blatt.offsetHeight : 0, f = D.getElementById('ef-feld');
    if (qv) { qv.v.pause(); qv.v.classList.remove('an'); } stOffen = null; S.reiter = k; feldNeu();
    for (const b of root.querySelectorAll('.ef-reiter button')) b.setAttribute('aria-pressed', String(b.dataset.r === k));
    if (f) { f.classList.remove('ef-auf'); void f.offsetWidth; f.classList.add('ef-auf'); const r = f.closest('.ef-rolle'); if (r) r.scrollTop = 0; }
    aufbauen(); blattWachsen(blatt, h0); vsHolen();
  }
  SCREENS.aendern = () => {
    const da = reiterDa(); if (!da.some(([k]) => k === S.reiter)) S.reiter = da[0][0];
    const davor = eigenesBild(), cv = el('canvas', { id: 'ef-vs', role: 'img', 'aria-label': 'Vorschau: dein Video mit diesen Änderungen' });
    if (davor) { malIn(cv, davor); cv.classList.toggle('ef-grob', cv.width < 240); } hinter = davor;
    const neues = bildNeu && { bild: bildNeu }; bildNeu = null; Promise.resolve().then(() => { if (vs) vsMalen(); vsHolen(neues); });
    const leiste = el('div', { class: 'ef-seg ef-reiter', role: 'group', 'aria-label': 'Was ändern' }, da.map(([k, z, name]) => el('button', { type: 'button', id: 'ef-r-' + k, 'data-r': k, 'aria-pressed': String(k === S.reiter), onclick: () => reiterWahl(k) }, icon(z, 22), el('span', null, name))));
    const box = bildfl({ class: 'ef-ganz', id: 'ef-vsb' }, cv); if (qv && qv.v.classList.contains('an')) box.append(qv.v);
    return schirm({ cls: 'ef-b-aendern', oben: oben({ titel: laengeText(), id: 'ef-laenge', label: 'Zurück, nichts ändern' }), buehne: buehne(box),
      kopf: el('div', { class: 'ef-kopf-r' }, leiste),
      inhalt: [el('h1', { class: 'ef-nur-vorlesen', tabindex: '-1', 'data-fokus': '' }, 'Ändern'), el('div', { id: 'ef-feld', class: 'ef-auf', 'data-r': S.reiter }, reiterInhalt(S.reiter))],
      fuss: [btn('Übernehmen', uebernehmen, { cls: 'primary', id: 'ef-uebernehmen' })] });
  };

  /* ---------- Die Regie fragt nach (docs/ABNAHME.md, RF1 bis RF7) ---------- */
  // Hat die App eine Ansage nicht sicher verstanden, steht das nach dem fertigen Clip groß da. Jede Frage einzeln: die Stelle
  // hören, dann entscheiden, ob sie herausgeschnitten wird. Beantwortetes wird nicht noch einmal gefragt.
  const FRAGE = {
    vielleicht: { h: 'War das eine Ansage?', p: 'Die App war sich nicht sicher. Darum ist die Stelle noch im Video.', ja: ['Rausschneiden', 'ja'], nein: ['Drin lassen', ''] },      // „Drin lassen“ ändert nichts am Video: Die Frage ist beantwortet, neu gerechnet wird dafür nicht (RF5)
    unklar: { h: 'Nicht verstanden', p: 'Die Ansage ist herausgeschnitten. Sonst ändert sich nichts.', ja: ['Raus lassen', ''], nein: ['Zurück ins Video', 'keine'] },
    teil: { h: 'Nur halb verstanden', p: '', ja: ['Passt so', ''], nein: ['Nicht umsetzen', 'aus'] },
    nochnicht: { h: 'Das geht noch nicht', p: 'Die Ansage ist herausgeschnitten. Sonst ändert sich nichts.', ja: ['Verstanden', ''], nein: null }
  };
  let fr = null;
  const fragenOffen = () => { const SP = SPx(), R = RG(); if (!R || !R.fragen || !SP || !SP.P || S.regie !== 'an' || SP.P.multi) return []; handHolen();
    // „War das eine Ansage?“ nur, solange davon noch ein Wort im Video ist: Wer die Stelle selbst herausgenommen hat, hat entschieden
    const drin = e => typeof e.von !== 'number' || SP.P.takes.some(k => k.asset === e.asset && SP.wordsOf(k).some(w => (w.s + w.e) / 2 >= e.von - 0.02 && (w.s + w.e) / 2 <= e.bis + 0.02 && SP.isKept(k, w)));
    return R.fragen(SP.P, S.gesehen.concat((S.entwurf && S.entwurf.gesehen) || [])).filter(e => e.status !== 'vielleicht' || drin(e)); };
  const fragenKarte = (F, innen, voll) => zeile('ef-fragen', 'regie', F.length === 1 ? 'Die Regie hat eine Frage' : `Die Regie hat ${WORT[F.length - 2] || F.length} Fragen`, 'Kurz anhören und entscheiden.', () => fragenStart({ innen }), { cls: 'frage' + (voll ? ' voll' : '') });
  // Unter dem fertigen Clip ist die Karte der gelbe Knopf (voll), solange Fragen offen sind: Dort soll der Daumen zuerst hin (RF1)
  const fragenZeile = voll => { const F = fragenOffen(); return F.length ? fragenKarte(F, false, voll) : null; };
  function fragenStart(o = {}) {
    const F = fragenOffen(); if (!F.length) return;
    if (!o.innen || !S.entwurf) aendernAnfang();
    if (qv) { qv.v.pause(); qv.v.classList.remove('an'); } stOffen = null;
    fr = { n: F.length, innen: !!o.innen && S.screen === 'aendern', spielt: '' }; go('fragen');
  }
  let frWeg = 0;
  function fragenSpielen(e, selbst) {
    const q = e && typeof e.von === 'number' && e.bis > e.von ? quelle(e.asset) : null, box = D.getElementById('ef-frage-bild'); if (!q || !box) return;
    if (q.v.parentNode !== box) box.prepend(q.v);
    // Läuft die Stelle, geht der Knopf aus dem Bild (er läge sonst mitten im Gesicht); ein Tipp auf das Bild hält an und holt ihn zurück
    const b = D.getElementById('ef-frage-play'); q.nach = () => { if (b && b.isConnected) { const an = !q.v.paused; if (b.dataset.an !== String(an)) { b.dataset.an = String(an); zeichenWechsel(b, icon(an ? 'pause' : 'play', 30)); b.setAttribute('aria-label', an ? 'Anhalten' : 'Stelle anhören'); clearTimeout(frWeg); b.classList.remove('leise'); if (an) frWeg = setTimeout(() => { if (b.isConnected && !q.v.paused) b.classList.add('leise'); }, 700); } } };
    if (!selbst && !q.v.paused) { q.v.pause(); return; }
    // eine halbe Sekunde davor und danach: So hört man, in welchem Satz die Stelle steht
    quelleSpielen(q, e.von - 0.6, e.bis + 0.5);
  }
  function fragenAntwort(e, wie, knopf) {
    const SP = SPx(), R = RG(), d = S.entwurf; if (!d || !fr) return;
    if (wie) R.schalten(SP, e.key, wie); else gesehenMerken(e.key);
    haptik('tipp'); if (qv) qv.v.pause(); puls(knopf);
    setTimeout(() => { if (S.screen !== 'fragen' || !fr) return; if (fragenOffen().length) render(true); else fragenEnde(); }, bewegt() ? 170 : 0);
  }
  // „Selbst schneiden“: Die Frage gilt als gesehen, und der Schnitt als Text geht an der Stelle der Ansage auf
  function fragenZumSchnitt(e) {
    const d = S.entwurf; if (!d || !fr) return; gesehenMerken(e.key);
    const innen = fr.innen; fr = null; if (qv) { qv.v.pause(); qv.v.classList.remove('an'); }
    const L = stuecke(), x = L.find(y => y.asset === e.asset && y.e > (e.von || 0) - 0.05) || L[0]; stOffen = x ? stKey(x) : null; S.reiter = 'schnitt'; vs = null;
    if (innen) { S.screen = S.stack.pop() || 'aendern'; rueck = true; render(true); } else go('aendern', { replace: true });
    const li = stOffen && root.querySelector('#ef-schnitt li.an'); if (li) li.scrollIntoView({ block: 'center' });
  }
  function fragenEnde() {
    const innen = fr && fr.innen; fr = null; if (qv) { qv.v.pause(); qv.v.classList.remove('an'); }
    if (innen) { S.screen = S.stack.pop() || 'aendern'; rueck = true; render(true); return; }
    uebernehmen();
  }
  SCREENS.fragen = () => {
    const SP = SPx(), F = fragenOffen(), e = F[0];
    if (!e || !fr) { Promise.resolve().then(() => { if (S.screen !== 'fragen') return; if (S.entwurf && fr) fragenEnde(); else { fr = null; S.screen = S.stack.pop() || 'fertig'; rueck = true; render(true); } }); return schirm({ inhalt: [el('h1', { class: 'ef-h1', tabindex: '-1', 'data-fokus': '' }, 'Alles beantwortet')] }); }
    const ging = e.status === 'nochnicht' && (e.was || []).some(x => / \(ging hier nicht\)$/.test(x));      // verstanden, aber hier war nichts zu machen (ein Bild, das es nicht gibt)
    const T = FRAGE[e.status] || FRAGE.unklar, nr = Math.max(1, Math.min(fr.n, fr.n - F.length + 1)), m = SP.P.assets[e.asset], q = typeof e.von === 'number' && e.bis > e.von ? quelle(e.asset) : null;
    const knopf = ([text, wie], cls) => { const b = btn(text, () => fragenAntwort(e, wie, b), { cls, id: cls ? 'ef-frage-ja' : 'ef-frage-nein' }); return b; };
    const play = q ? el('button', { type: 'button', class: 'ef-play ef-glas', id: 'ef-frage-play', style: m && m.w > m.h ? 'top:50%' : undefined, 'aria-label': 'Stelle anhören', 'data-an': 'false', onclick: () => fragenSpielen(e) }, frost(), icon('play', 30)) : null;
    const still = eigenesBild(), box = bildfl({ class: 'ef-spieler', id: 'ef-frage-bild', format: q && m && m.w > 0 && m.h > 0 ? { w: m.w, h: m.h } : undefined }, q ? null : still ? leinwand({ class: 'ef-still', 'aria-hidden': 'true' }, still) : null, play);
    if (q) { q.v.classList.add('an'); q.v.style.objectFit = 'cover'; q.v.style.objectPosition = '50% 42%'; box.prepend(q.v); q.v.onclick = () => fragenSpielen(e); hinter = q.v.readyState >= 2 ? q.v : still; } else hinter = still;
    // Jede neue Frage spielt ihre Stelle einmal von selbst vor (der Tipp, der hierher führte, erlaubt den Ton)
    if (q && fr.spielt !== e.key) { fr.spielt = e.key; Promise.resolve().then(() => fragenSpielen(e, true)); }
    return schirm({ cls: 'ef-b-fragen', oben: oben({ titel: fr.n > 1 ? `Frage ${nr} von ${fr.n}` : 'Frage der Regie', label: fr.innen ? 'Zurück' : 'Zurück, nichts ändern' }), buehne: buehne(box),
      inhalt: [el('h1', { class: 'ef-h1', tabindex: '-1', 'data-fokus': '' }, ging ? 'Das ging hier nicht' : T.h),
        el('blockquote', { class: 'ef-zitat' }, el('q', null, e.said.length > 180 ? e.said.slice(0, 178) + ' …' : e.said)),
        T.p ? el('p', { class: 'ef-lead klein' }, T.p) : null,
        e.status === 'teil' && (e.was || []).length ? el('p', { class: 'ef-lead klein' }, 'Umgesetzt: ' + e.was.join(' ')) : null,
        e.status === 'nochnicht' && (e.was || []).length ? el('p', { class: 'ef-lead klein' }, 'Verstanden: ' + e.was.map(x => x.replace(/ \((?:kommt noch|ging hier nicht)\)$/, '').replace(/\.$/, '')).join(', ') + '.') : null,
        ging && (e.was || []).some(x => /Bild|Foto|Video/.test(x)) ? el('p', { class: 'ef-lead klein' }, 'Ist es in Schritt 2 dabei? Dort siehst du auch seine Nummer.') : null,
        e.status === 'vielleicht' && e.nimmt ? el('p', { class: 'ef-lead klein' }, `„Rausschneiden“ nimmt auch ${e.nimmt} mit.`) : null,
        e.status === 'teil' && (e.offen || []).length ? el('p', { class: 'ef-lead klein' }, 'Nicht verstanden: „' + e.offen.join('“, „') + '“') : null],
      fuss: [el('div', { class: T.nein ? 'ef-zwei' : '' }, T.nein ? knopf(T.nein, '') : null, knopf(T.ja, 'primary')),
        e.status === 'unklar' || e.status === 'teil' || e.status === 'vielleicht' ? btn('Selbst schneiden', () => fragenZumSchnitt(e), { cls: 'link', id: 'ef-frage-selbst' }) : null] });
  };

  /* ---------- Ton am Schnitt (docs/ABNAHME.md, Q1 bis Q6) ---------- */
  const TON = () => window.SP_TON || null;
  // Was gerade gilt: Sind die Geräusche aus (Stil ohne Geräusche), ist auch der Schnitt still
  const tonJetzt = () => { const SP = SPx(), T = TON(); return SP.P.audio.sfx ? T.gueltig(SP.P.audio.cut) : 'aus'; };
  function tonNehmen(k) {
    const SP = SPx(), T = TON(), d = S.entwurf;
    if (d) d.schnittton = k;                       // gemerkt wird mit „Übernehmen“; „Zurück, nichts ändern“ verwirft auch das
    if (k !== tonJetzt()) SP.edit('Ton am Schnitt', P => { P.audio.cut = k; if (k !== 'aus') P.audio.sfx = true; });
    haptik('tipp'); T.probe(SP, k); render();
  }
  SCREENS.schnittton = () => {
    const SP = SPx(), T = TON(), jetzt = tonJetzt(), n = T.stellen(SP);
    return schirm({ voll: true, kopf: kopfBlatt('Geräusch am Schnitt'),
      inhalt: [el('p', { class: 'ef-lead klein' }, 'Tippe auf ein Geräusch, um es zu hören. ' + (n === 0 ? 'Dieses Video hat gerade keinen Übergang, es bleibt also still.' : n === 1 ? 'In diesem Video kommt es an einer Stelle.' : `In diesem Video kommt es an ${n} Stellen.`)),
        el('div', { class: 'ef-karte ef-wahl ef-toene', role: 'radiogroup', 'aria-label': 'Geräusch am Schnitt' }, T.LISTE.map(k => el('button', { type: 'button', role: 'radio', 'aria-checked': String(k === jetzt), 'data-ton': k, onclick: () => tonNehmen(k) },
          el('span', { class: 'ef-zeile-t' }, el('span', null, T.ARTEN[k].name), el('span', null, T.ARTEN[k].text)), k === jetzt ? icon('haken', 22) : null)))] });
  };

  /* ---------- Bildbearbeitung: wie stark (docs/ABNAHME.md, B17) ---------- */
  // Ein Regler von 0 % (dein Video, wie du es gefilmt hast) bis 100 % (alles, was die App am Bild macht: Belichtung und
  // Kontrast der Automatik, Farben des Stils, Schärfe, Korn). Die Vorschau zeigt ein Bild aus deinem Video zweimal, ohne und
  // mit voller Bearbeitung, und legt beide übereinander, so wie es der Grader beim Sichern tut. Wie beim Ton am Schnitt
  // gilt die Wahl erst mit „Übernehmen“; „Zurück, nichts ändern“ verwirft sie. Gemerkt wird sie auch für die nächsten Videos.
  // Von „Ändern“ aus geöffnet: Dort wird übernommen, hier geht es nur zurück. So rechnet die App einmal für alles
  const ausAendern = () => S.stack[S.stack.length - 1] === 'aendern';
  const staerke = () => { const SP = SPx(), s = SP && SP.P && SP.P.look ? SP.P.look.staerke : 1; return typeof s === 'number' && isFinite(s) ? Math.min(1, Math.max(0, s)) : 1; };
  const prozent = x => Math.round(x * 100) + ' %';
  const bildZeile = x => (x >= 0.995 ? 'Voll. Die App macht Licht und Farben.' : x < 0.005 ? 'Aus. Dein Video, wie du es gefilmt hast.' : prozent(x) + '. Weniger heißt näher am Original.');
  let paar = null, paarFehler = false, paarLaeuft = null;
  // Beide Bilder übereinander: das Original ganz, die volle Bearbeitung mit der Deckkraft der Stärke
  function bildMalen(c, x) {
    if (!c || !paar) return;
    if (c.width !== paar.roh.width || c.height !== paar.roh.height) { c.width = paar.roh.width; c.height = paar.roh.height; }
    const g = c.getContext('2d', { alpha: false }); g.globalAlpha = 1; g.drawImage(paar.roh, 0, 0);
    if (x > 0) { g.globalAlpha = x; g.drawImage(paar.voll, 0, 0); g.globalAlpha = 1; }
    c.classList.add('da'); const w = D.getElementById('ef-bild-warte'); if (w) w.remove();
    if (MA() && c.isConnected) { hinter = c; MA().setze(c, buehneLage, { sofort: true }); }      // das Glas geht mit
  }
  function bildHolen() {
    const SP = SPx(), d = (SP.tl && SP.tl.dur) || 0;
    if (paar || paarLaeuft || paarFehler || !d || !SP.still) return;
    // ein Bild aus dem ersten Drittel: Da ist meist schon jemand im Bild, und der Titel ist vorbei
    paarLaeuft = SP.still(Math.max(0, Math.min(d - 0.05, d * 0.35)), { paar: 960 })
      .then(p => { paar = p; }, () => { paarFehler = true; })
      .then(() => { paarLaeuft = null; if (S.screen !== 'bild') return; const c = D.getElementById('ef-bild-vorschau'), r = D.getElementById('ef-bild-regler'); if (paar) bildMalen(c, r ? +r.value / 100 : staerke()); else { const w = D.getElementById('ef-bild-warte'); if (w) w.textContent = 'Die Vorschau geht gerade nicht. Der Regler wirkt trotzdem.'; } });
  }
  SCREENS.bild = () => {
    const SP = SPx(), x = staerke(), f = SP.canvasSize ? SP.canvasSize() : { w: 1080, h: 1920 }, q = Math.min(1, 960 / Math.max(f.w, f.h));
    const cv = el('canvas', { id: 'ef-bild-vorschau', width: Math.round(f.w * q), height: Math.round(f.h * q), role: 'img', 'aria-label': 'Vorschau: ein Bild aus deinem Video mit dieser Bearbeitung' });
    const wert = el('strong', { id: 'ef-bild-wert' }, prozent(x));
    const fuell = r => r.style.setProperty('--b', r.value + '%');
    const r = el('input', { type: 'range', class: 'ef-regler', id: 'ef-bild-regler', min: '0', max: '100', step: '1', value: String(Math.round(x * 100)), 'aria-label': 'Wie stark bearbeiten', 'aria-valuetext': prozent(x),
      oninput: () => { const y = +r.value / 100; wert.textContent = prozent(y); r.setAttribute('aria-valuetext', prozent(y)); fuell(r); bildMalen(cv, y); },
      onchange: () => { const y = +r.value / 100; if (Math.abs(y - staerke()) > 1e-6) SP.edit('Bildbearbeitung', P => { P.look.staerke = y; }); } });
    fuell(r);
    if (paar) bildMalen(cv, x); else bildHolen();
    const davor = eigenesBild(); hinter = paar ? cv : davor;
    return schirm({ cls: 'ef-b-bild', oben: oben(),
      buehne: buehne(bildfl({ class: 'ef-bild' }, davor ? leinwand({ class: 'ef-still', 'aria-hidden': 'true' }, davor) : null, cv)),
      inhalt: [el('h1', { class: 'ef-h1', tabindex: '-1', 'data-fokus': '' }, 'Helligkeit und Farben'),
        el('p', { class: 'ef-lead klein' }, 'Licht, Kontrast und Farben. Nach links bleibt mehr vom Original.'),
        paar ? null : el('p', { class: 'ef-bild-warte', id: 'ef-bild-warte', 'aria-live': 'polite' }, paarFehler ? 'Die Vorschau geht gerade nicht. Der Regler wirkt trotzdem.' : 'Bild wird geladen …'),
        el('div', { class: 'ef-wert' }, el('span', null, 'Stärke'), wert),
        r,
        el('div', { class: 'ef-enden', 'aria-hidden': 'true' }, el('span', null, 'Original'), el('span', null, 'Voll'))],
      fuss: [btn(ausAendern() ? 'Fertig' : 'Übernehmen', () => { r.dispatchEvent(new Event('change')); if (ausAendern()) back(); else uebernehmen(); }, { cls: 'primary', id: 'ef-bild-ok' })] });
  };

  /* ---------- Gesang stimmen (docs/ABNAHME.md, I19 bis I29) ---------- */
  // Ein Regler von 0 % (die Töne bleiben, wie gesungen) bis 100 % (der harte Effekt). Sofort zu hören, ohne das Video neu zu
  // berechnen: app/gesang.js stimmt nur eine Stelle des Lieds neu und spielt sie in der Schleife, „Original“ und „Bearbeitet“
  // im Wechsel und gleich laut. Dazu das Bild der Tonhöhe, wie gesungen und wie gestimmt. Wie bei der Bildbearbeitung gilt die
  // Wahl erst mit „Übernehmen“; gemerkt wird sie auch für die nächsten Videos.
  const GS = () => window.SP_GESANG || null;
  let gs = null, gsRaf = 0, gsProjekt = '';
  // Was es zu stimmen gibt: 'stimmbar' (Gesang im Projekt), 'offen' (eine Stimme, die die App für gesprochen hält),
  // 'sprache' (ein Sprechvideo mit Ton), '' (nichts: das Beispiel, kein Ton, ein Musikvideo ohne eigene Stimme)
  const gesangLage = () => {
    const SP = SPx(); if (!GS() || !SP || !SP.P || SP.P.demo || S.demo || !SP.voxSingt) return '';
    const P = SP.P, m = P.multi, ton = id => { const A = SP.A.get(id); return A && A.audio ? A : null; };
    if (!m) return P.takes.some(k => ton(k.asset)) ? 'sprache' : '';
    const V = m.tracks.filter(k => k.role === 'stimme' && !k.harm && ton(k.asset)); if (!V.length) return '';
    return V.some(k => SP.voxSingt(k)) ? 'stimmbar' : V.some(k => { const v = ton(k.asset).va; return v && SP.voiceKind(v) === 'sprache'; }) ? 'offen' : '';
  };
  const gesangStaerke = () => { const SP = SPx(), m = SP && SP.P && SP.P.multi; return !m ? 0.75 : m.klang.hard ? 1 : Math.max(0, Math.min(1, +m.klang.tune || 0)); };
  // Die Stärke ins Projekt: gilt für alle Stimmen (eine eigene Stärke je Spur aus den Werkzeugen für Profis weicht ihr)
  function gesangSetzen(x) {
    const SP = SPx(), m = SP.P.multi; if (!m) return; if (S.entwurf) S.entwurf.gesang = x;
    if (Math.abs(gesangStaerke() - x) < 0.004 && !m.tracks.some(k => k.tune !== undefined && k.tune !== null)) return;
    SP.edit('Gesang stimmen', P => { P.multi.klang.tune = x; P.multi.klang.hard = false; for (const k of P.multi.tracks) delete k.tune; });
  }
  const gesangZu = () => { cancelAnimationFrame(gsRaf); gsRaf = 0; if (gs) { gs.zu(); gs = null; } };
  const gesangBild = () => { const c = D.getElementById('ef-gs-bild'); if (c && gs) GS().malen(c, gs.bild(), { welche: gs.hoert(), pos: gs.pos() }); };
  const gesangZahl = () => { const dv = gs && gs.dev(), v = gs && gs.z.vorher; return dv ? `Im Mittel liegst du ${Math.round(dv[0])} % eines Halbtons daneben, gestimmt noch ${Math.round(dv[1])} %.` : typeof v === 'number' ? `Im Mittel liegst du ${Math.round(v)} % eines Halbtons daneben.`
    // von Hand als Gesang, aber nirgends ein gehaltener Ton (etwa ein Sprechvideo): Die Zeile bleibt nicht leer
    : gs && gs.z.bereit && !gs.z.keine ? 'In dieser Aufnahme hört die App keine gehaltenen Töne. Darum kann sie nicht sagen, wie weit du neben dem Ton liegst.' : ''; };
  // Zustand der Vorschau in die Anzeige (ohne den Bildschirm neu aufzubauen: Der Regler behält den Finger)
  function gesangNeu() {
    if (S.screen !== 'gesang' || !gs) return; const z = gs.z, $ = id => D.getElementById(id), an = gs.spielt();
    const p = $('ef-gs-play'); if (p) { p.disabled = !z.bereit; if (p.dataset.an !== String(an)) { p.dataset.an = String(an); zeichenWechsel(p, icon(an ? 'pause' : 'play', 26)); p.setAttribute('aria-label', an ? 'Anhalten' : 'Abspielen'); } }
    for (const n of ['roh', 'fertig']) { const b = $('ef-gs-' + n); if (b) { b.setAttribute('aria-pressed', String(gs.hoert() === n)); b.disabled = !z.bereit; } }
    const w = $('ef-gs-warte'), text = z.fehler || (z.keine ? 'Hier gibt es keine Stimme zum Stimmen.' : !z.bereit ? 'Die Stelle wird vorbereitet …' : z.rechnet ? 'Wird neu gestimmt …' : '');
    if (w && w.textContent !== text) w.textContent = text; if (w) w.classList.toggle('unten', !!z.bereit);
    const st = $('ef-gs-stelle'); if (st) { st.hidden = z.stellen.length < 2; st.disabled = !z.bereit; st.textContent = `Andere Stelle (${z.i + 1} von ${z.stellen.length})`; }
    const zl = $('ef-gs-zahl'), zt = gesangZahl(); if (zl && zl.textContent !== zt) zl.textContent = zt;
    gesangBild();
    if (an && !gsRaf) { const f = () => { gsRaf = 0; gesangBild(); if (S.screen === 'gesang' && gs && gs.spielt()) gsRaf = requestAnimationFrame(f); }; gsRaf = requestAnimationFrame(f); }
  }
  addEventListener('resize', () => { if (S.screen === 'gesang') gesangBild(); });
  SCREENS.gesang = () => {
    const SP = SPx(), G = GS(), lage = gesangLage(), d = S.entwurf;
    const kopf = kopfBlatt('Gesang stimmen');
    // Ein Sprechvideo, oder eine Stimme, die die App für gesprochen hält: Hier lässt sich das Stimmen einschalten
    if (lage !== 'stimmbar' || !G) {
      gesangZu();
      // „Trotzdem stimmen“: Tonart und Stimmung kommen jetzt auch aus dieser Stimme, wie bei „Als Gesang bearbeiten“
      const an = lage === 'offen' ? async () => {
        let t = null; try { t = SP.voxTonart ? await SP.voxTonart(true) : null; } catch (e) { t = null; }
        if (S.screen !== 'gesang' || gesangLage() !== 'offen') return;      // inzwischen woanders, oder zweimal getippt
        SP.edit('Gesang stimmen', P => { P.multi.klang.alle = true; if (t) { P.multi.key = t.key; P.multi.tuning = t.tuning; } });
        if (S.entwurf) S.entwurf.alle = true; haptik('tipp'); render(true);
      } : () => { if (d) { d.art = 'gesang'; uebernehmen(); } };
      return schirm({ voll: true, kopf,
        inhalt: [el('p', { class: 'ef-lead klein' }, lage === 'sprache' ? 'Die App hat in diesem Video Sprache gehört, keinen Gesang. Darum hat sie geschnitten und nichts gestimmt.' : lage === 'offen' ? 'Die App hält diese Stimme für gesprochen und hat sie darum nicht gestimmt.' : 'In diesem Video gibt es keine Stimme zum Stimmen.'),
        lage ? el('section', { class: 'ef-karte ef-gs-an' }, el('h2', null, 'Wird hier gesungen?'), el('p', null, lage === 'sprache' ? 'Dann bearbeitet die App das Video als Gesang: Sie stimmt die Töne und mischt die Stimme ab. Versprecher und Pausen schneidet sie dann nicht heraus, und Untertitel gibt es nicht.' : 'Dann stimmt die App die Töne trotzdem. Wie stark, stellst du danach ein.')) : null],
        fuss: [lage ? btn(lage === 'sprache' ? 'Als Gesang bearbeiten' : 'Trotzdem stimmen', an, { cls: 'primary', icon: 'mikro', id: 'ef-gs-an' }) : null,
          lage === 'offen' && SP.P.multi && SP.P.multi.kind === 'gesang' && d ? btn('Hier wird gesprochen, nicht gesungen', () => { d.art = 'sprache'; uebernehmen(); }, { cls: 'link', id: 'ef-gs-sprache' }) : null] });
    }
    // Die Vorschau gehört zu diesem Besuch und diesem Projekt
    if (!gs || gsProjekt !== SP.P.id) { gesangZu(); gsProjekt = SP.P.id; gs = G.oeffne(SP, gesangStaerke(), () => gesangNeu()); if (gs) gs.start(); }
    const x = gs ? gs.gezeigt() : gesangStaerke(), fuell = r => r.style.setProperty('--b', r.value + '%');
    const wert = el('strong', { id: 'ef-gs-wert' }, G.prozent(x)), text = el('p', { class: 'ef-gs-text', id: 'ef-gs-text' }, el('b', null, G.stufe(x).name + '. '), G.stufe(x).text);
    const zeig = y => { const s = G.stufe(y); wert.textContent = G.prozent(y); text.replaceChildren(el('b', null, s.name + '. '), s.text); r.setAttribute('aria-valuetext', G.prozent(y) + ', ' + s.name); fuell(r); };
    const r = el('input', { type: 'range', class: 'ef-regler', id: 'ef-gs-regler', min: '0', max: '100', step: '1', value: String(Math.round(x * 100)), 'aria-label': 'Wie stark stimmen', 'aria-valuetext': G.prozent(x) + ', ' + G.stufe(x).name,
      // bewegt: Zahl, Bild und Ton folgen dem Finger; losgelassen: Die Stärke gilt
      oninput: () => { const y = +r.value / 100; zeig(y); if (gs) { gs.zeige(y); gs.folge(y); } },
      onchange: () => { const y = +r.value / 100; gesangSetzen(y); if (gs) gs.setze(y); } });
    fuell(r);
    const hoer = n => () => { if (gs) { gs.welche(n); haptik('tipp'); } };
    Promise.resolve().then(gesangNeu);
    return schirm({ voll: true, kopf,
      inhalt: [el('p', { class: 'ef-lead klein' }, 'Die App rückt jeden Ton auf seine Höhe. Hör dir an, was das ausmacht, und stell ein, wie stark.'),
      el('div', { class: 'ef-karte ef-gs' },
        el('canvas', { id: 'ef-gs-bild', class: 'ef-gs-cv', role: 'img', 'aria-label': 'Die Tonhöhe an dieser Stelle des Lieds: hell, wie du singst, gelb, wie die App stimmt. Die Linien sind die Töne der Tonart.' }),
        el('p', { class: 'ef-gs-leg', 'aria-hidden': 'true' }, el('span', null, el('i'), 'gesungen'), el('span', null, el('i', { class: 'g' }), 'gestimmt')),
        el('p', { class: 'ef-gs-warte', id: 'ef-gs-warte', role: 'status' }, 'Die Stelle wird vorbereitet …')),
      el('div', { class: 'ef-gs-hoer' },
        el('button', { type: 'button', class: 'ef-gs-play', id: 'ef-gs-play', 'aria-label': 'Abspielen', disabled: true, onclick: () => { if (!gs) return; if (gs.spielt()) gs.halt(); else gs.spiel(); } }, icon('play', 26)),
        el('div', { class: 'ef-seg', role: 'group', 'aria-label': 'Was du hörst' },
          el('button', { type: 'button', id: 'ef-gs-roh', 'aria-pressed': 'false', disabled: true, onclick: hoer('roh') }, 'Original'),
          el('button', { type: 'button', id: 'ef-gs-fertig', 'aria-pressed': 'true', disabled: true, onclick: hoer('fertig') }, 'Bearbeitet'))),
      el('p', { class: 'ef-gs-hin' }, 'Original: so hast du es aufgenommen. Bearbeitet: so klingt es im Video. Beide sind gleich laut.'),
      el('button', { type: 'button', class: 'ef-klein links ef-gs-stelle', id: 'ef-gs-stelle', hidden: true, onclick: () => { if (gs) gs.naechste(); } }, 'Andere Stelle'),
      el('div', { class: 'ef-wert' }, el('span', null, 'Autotune'), wert),
      r,
      el('div', { class: 'ef-enden', 'aria-hidden': 'true' }, el('span', null, 'Aus'), el('span', null, 'Effekt')),
      text,
      el('p', { class: 'ef-gs-zahl', id: 'ef-gs-zahl' }, gesangZahl())],
      fuss: [btn(ausAendern() ? 'Fertig' : 'Übernehmen', () => { gesangSetzen(+r.value / 100); if (ausAendern()) back(); else uebernehmen(); }, { cls: 'primary', id: 'ef-gs-ok' }),
        SP.P.multi && SP.P.multi.kind === 'gesang' && d ? btn('Hier wird gesprochen, nicht gesungen', () => { d.art = 'sprache'; uebernehmen(); }, { cls: 'link', id: 'ef-gs-sprache' }) : null] });
  };
  // Die Zeile unter dem fertigen Video: was mit dem Gesang geschehen ist, und der Weg zum Anhören
  const gesangZeile = () => {
    const lage = gesangLage(), G = GS(); if (!G || (lage !== 'stimmbar' && lage !== 'offen')) return null; const x = gesangStaerke();
    return zeile('ef-gesang', 'mikro', lage === 'offen' ? 'Gesang nicht gestimmt' : x < 0.005 ? 'Autotune ist aus' : `Gesang gestimmt: ${G.prozent(x)} (${G.stufe(x).name})`, lage === 'offen' ? 'Die App hat keinen Gesang erkannt.' : 'Anhören und Stärke wählen', () => { aendernAnfang(); go('gesang'); });
  };

  /* ---------- Untertitel prüfen (docs/ABNAHME.md, N1 bis N7) ---------- */
  const SW = () => window.SP_SCHREIBWEISEN || null;
  // Die Zeilen, wie sie im Video stehen: nur was nach dem Schneiden zu hören ist, in der Reihenfolge des Videos
  const zeilen = () => {
    const SP = SPx(); let C = []; try { C = SP.cards(); } catch (e) { C = []; }
    return C.map(c => { const asset = c.words[0].seg.asset; return { i: c.i, t0: c.t0, asset, eins: c.words.every(w => w.seg.asset === asset), ids: c.words.map(w => w.w.i), text: c.words.map(w => w.w.t).join(' ') }; });
  };
  const wortRegel = von => new RegExp('(^|[^\\p{L}\\p{N}])' + von.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}\\p{N}])', 'giu');
  // Wie oft steht das Wort noch in diesem Video (auch im Herausgeschnittenen: Das kann jemand zurückholen)
  const vorkommen = von => { const SP = SPx(), T = SW(), k = von.toLocaleLowerCase('de-DE'); let n = 0; for (const id of new Set(SP.P.takes.map(x => x.asset))) for (const w of SP.P.words[id] || []) if (T.teile(w.t)[1].toLocaleLowerCase('de-DE') === k) n++; return n; };
  function zeileSetzen(z, roh) {
    const SP = SPx(), T = SW(), neu = String(roh || '').replace(/\s+/g, ' ').trim(); wortOffen = null; wortFrage = null;
    if (neu === z.text) { render(); return; }
    const davor = new Set((SP.P.words[z.asset] || []).map(w => w.i));
    SP.retext(z.asset, z.ids, neu);        // gleich viele Wörter behalten ihre Zeiten, sonst wird in der Zeile neu verteilt
    // Neue Wörter in einer zurückgeholten Stelle gehören zu ihr: Sonst fehlten sie nach dem nächsten Rechnen (AE12)
    const dazu = (SP.P.words[z.asset] || []).filter(w => !davor.has(w.i)).map(w => w.i);
    if (dazu.length) S.zurueck = S.zurueck.map(r => (r.asset === z.asset && r.ids.some(i => z.ids.includes(i)) ? { ...r, ids: r.ids.concat(dazu) } : r));
    const alt = z.text.split(' '), tok = neu ? neu.split(' ') : [];
    if (T && tok.length === alt.length) {
      const paare = []; for (let n = 0; n < tok.length; n++) if (tok[n] !== alt[n]) { const a = T.teile(alt[n])[1], b = T.teile(tok[n])[1]; if (a && b && a !== b) paare.push([a, b]); }
      // Der Titel über dem Video ist aus denselben Wörtern gebaut: Er folgt der Berichtigung
      const t0 = (SP.P.title && SP.P.title.text) || ''; let t = t0; for (const [a, b] of paare) t = t.replace(wortRegel(a), (m, v) => v + b);
      if (t !== t0) { SP.edit('Text geändert', P => { P.title.text = t; }); if (S.entwurf && (typeof S.titel === 'string' || typeof S.entwurf.titel === 'string')) S.entwurf.titel = t; }
      // Genau ein Wort anders geschrieben (nicht nur groß oder klein): Das ist ein Name oder Fachwort, das wiederkommt
      const kl = x => x.toLocaleLowerCase('de-DE');
      // Wer eine gemerkte Schreibweise zurückschreibt (b → a war gemerkt, jetzt a → b), will sie nicht mehr: vergessen statt fragen
      const gegen = paare.filter(([a, b]) => T.liste().some(x => kl(x.von) === kl(b) && kl(x.zu) === kl(a)));
      for (const [, b] of gegen) T.vergessen(b);
      if (gegen.length) SP.toast(`„${gegen[0][1]}“ wird nicht mehr automatisch geändert.`);
      else if (paare.length === 1) { const [a, b] = paare[0]; if (a.length >= 2 && !/\s/.test(b) && !/^\d+$/.test(a) && kl(a) !== kl(b)) wortFrage = { von: a, zu: b, n: vorkommen(a) }; }
    }
    render();
  }
  function wortMerken() {
    const SP = SPx(), T = SW(), f = wortFrage; wortFrage = null; if (!T || !f) { render(); return; }
    const gemerkt = T.merken(f.von, f.zu); let n = 0;
    // dieselbe Schreibweise an den übrigen Stellen dieses Videos
    SP.edit('Text geändert', P => { for (const id of new Set(P.takes.map(x => x.asset))) { const [W, m] = T.anwenden(P.words[id] || [], [{ von: f.von, zu: f.zu }]); if (m) { P.words[id] = W; n += m; } } });
    SP.toast((gemerkt ? 'Gemerkt.' : 'Berichtigt.') + (n ? (n === 1 ? ' Auch an einer weiteren Stelle berichtigt.' : ` Auch an ${n} weiteren Stellen berichtigt.`) : gemerkt ? ' Gilt auch für deine nächsten Videos.' : ''));
    render();
  }
  SCREENS.woerter = () => {
    const Z = zeilen(), T = SW(), gem = T ? T.liste() : [], f = wortFrage;
    const aufZeile = i => { const b = root.querySelector('#ef-z-' + i); if (b) b.focus({ preventScroll: true }); };
    const zu = i => { wortOffen = null; render(); aufZeile(i); };
    const zeile = z => {
      const key = z.asset + ':' + z.ids[0];
      if (wortOffen === key) {
        const inp = el('input', { type: 'text', class: 'ef-eingabe', id: 'ef-zi', value: z.text, 'aria-label': 'Text der Zeile', enterkeyhint: 'done', autocomplete: 'off', autocapitalize: 'off', maxlength: '400' });
        const ok = () => { zeileSetzen(z, inp.value); aufZeile(z.i); };
        inp.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); zu(z.i); } });
        // Ein Formular: „Fertig“ der Handy-Tastatur und die Eingabetaste schicken es ab. Auf Tastendrücke ist kein Verlass
        // (Android meldet sie oft ohne Namen), und der einfache Modus hält sie von den Kürzeln der Profi-Werkzeuge fern.
        return el('li', { class: 'offen' }, el('form', { class: 'ef-uzf', onsubmit: e => { e.preventDefault(); ok(); } }, inp,
          el('button', { type: 'submit', class: 'ef-ib ef-ja', 'aria-label': 'Zeile übernehmen', title: 'Zeile übernehmen' }, icon('haken', 24)), ib('weg', 'Abbrechen, Zeile lassen', () => zu(z.i))));
      }
      const auf = () => {
        // Bekam die offene Zeile ein Wort mehr oder weniger, sind die Zeilen neu aufgeteilt: die suchen, in der das angetippte Wort jetzt steht
        zeileFest(); const q = zeilen().find(y => y.asset === z.asset && y.ids.some(i => z.ids.includes(i))); wortOffen = q ? q.asset + ':' + q.ids[0] : key; wortFrage = null; render();
        const e = root.querySelector('#ef-zi'); if (!e) return;
        e.focus({ preventScroll: true }); try { e.setSelectionRange(e.value.length, e.value.length); } catch (x) { /* ohne Marke */ }
        setTimeout(() => { if (e.isConnected) e.scrollIntoView({ block: 'center', behavior: bewegt() ? 'smooth' : 'auto' }); }, 300);     // die Tastatur schiebt das Feld sonst aus dem Bild
      };
      return el('li', null, el('button', { type: 'button', class: 'ef-uz', id: 'ef-z-' + z.i, disabled: !z.eins, onclick: auf }, el('span', { class: 'ef-klein-t' }, zeit(z.t0)), el('span', { class: 'ef-uz-t' }, z.text), icon('stift', 18)));
    };
    return schirm({ voll: true, kopf: kopfBlatt('Untertitel prüfen'),
      inhalt: [el('p', { class: 'ef-lead klein' }, Z.length ? 'Steht ein Wort falsch da? Tippe die Zeile an und schreib sie richtig. Leeres Feld: kein Untertitel an dieser Stelle. Zu hören ist der Satz weiter.' : 'In diesem Video stehen keine Untertitel.'),
      f ? el('div', { class: 'ef-karte ef-merkfrage', role: 'group', 'aria-label': 'Schreibweise merken' },
        el('p', null, `„${f.von}“ immer als „${f.zu}“ schreiben?`),
        el('p', { class: 'ef-klein-t' }, 'Gilt auch für deine nächsten Videos.' + (f.n ? (f.n === 1 ? ' In diesem Video steht es noch einmal.' : ` In diesem Video steht es noch ${f.n}-mal.`) : '')),
        el('div', { class: 'ef-reihe' }, el('button', { type: 'button', class: 'ef-klein', id: 'ef-merken', onclick: wortMerken }, 'Ja, merken'), el('button', { type: 'button', class: 'ef-klein', onclick: () => { wortFrage = null; render(); } }, 'Nein'))) : null,
      el('ul', { class: 'ef-liste ef-uzl' }, Z.slice(0, wortMax).map(zeile), Z.length > wortMax ? el('li', null, el('button', { type: 'button', class: 'ef-klein', onclick: () => { wortMax += 200; render(); } }, 'Weitere Zeilen zeigen')) : null),
      gem.length ? el('section', { class: 'ef-karte ef-abschnitt' }, el('h2', null, 'Gemerkte Schreibweisen'),
        el('ul', { class: 'ef-liste' }, gem.slice(0, 50).map(x => el('li', null, el('div', { class: 'ef-liste-t' }, el('span', null, `${x.von} → ${x.zu}`)), ib('weg', `„${x.von}“ nicht mehr merken`, () => { T.vergessen(x.von); render(); }))))) : null],
      fuss: [btn('Fertig', () => back(), { cls: 'primary' })] });
  };

  /* ---------- Abläufe ---------- */
  // Ein Video holen: aus der Galerie (auch mehrere), mit der Kamera („Jetzt filmen“) oder eine Aufnahme, die noch auf die
  // Seite wartet (abholen). Danach geht es gleich weiter, egal woher es kommt.
  async function waehlen(o = {}) {
    const SP = await gleich(), feld = D.getElementById('pick');
    if (feld) {
      if (o.filmen) feld.setAttribute('capture', 'user'); else feld.removeAttribute('capture');
      // Nichts bekommen (Kamera ohne Aufnahme zu, Aufnahme inzwischen gelöscht): den Startbildschirm auffrischen
      feld.oncancel = () => { if (S.screen === 'start') render(); };
    }
    SP.pick(o.abholen ? 'video/x-aufnahme' : o.filmen ? 'video/*' : 'video/*,.mp4,.mov,.m4v,.webm,.mkv', !o.filmen && !o.abholen, async files => {
      await erstBereit(SP); if (S.work) return; S.serie = null; langWeg();
      // Ein langes Video: Daraus werden auf Wunsch mehrere kurze Clips (app/clips.js, V1). Gelesen ist bis hier nur das Verzeichnis
      // (höchstens ein paar Megabyte; unter 6 MB sind drei Minuten nicht zu haben). Dauert das länger als einen Augenblick, etwa weil noch ein
      // anderes Video geladen wird, steht so lange schon „Dein Video wird geladen“ da: Auf einen Tipp folgt immer sofort etwas (L7)
      let da = false;
      if (files.length === 1 && window.SP_CLIPS && files[0].size > 6e6) {
        const p = window.SP_CLIPS.lesen(files[0]); let q = await Promise.race([p, new Promise(r => setTimeout(r, 150, 0))]);
        if (q === 0) { da = true; neuAnfang(); go('stil', { reset: true }); S.stack = ['start']; q = await p; }
        // „Los geht’s“ ist schon getippt oder die Werkzeuge für Profis sind offen: Dann wird daraus ein Video, ohne Frage
        if (q && q.dur >= window.SP_CLIPS.LANG && !(da && (S.work || root.hidden))) { S.waehlt = false; S.lang = { q, laenge: 'mittel' }; go('lang', { reset: true }); S.stack = ['start']; return; }
      }
      await nehmen(files, da ? { still: true, da } : {});
    });
    if (feld) feld.removeAttribute('capture');      // gilt nur für diesen einen Aufruf; dasselbe Feld holt auch Musik und Bilder
  }
  // Ein neues Video ist ein neues Projekt; das alte bleibt unter „Projekte“. Auch nach dem Beispiel (sonst nähme es dessen Titel mit)
  // und nach einer Datei, die kein Video war: Eine Tondatei würde sonst als Musik unter dem nächsten Video liegen bleiben
  // Das eigene Projekt, von dem man gerade wegging (zum Beispiel, oder zu einem Video, das sich dann nicht öffnen ließ): „Weitermachen“ führt zurück
  // Nur das zuletzt Gewählte zählt: Wer währenddessen zurückgeht und etwas anderes wählt, soll nicht das Alte darüber bekommen
  let ladeNr = 0;
  const merkVorher = () => { const SP = SPx(), n = eigenes(); if (n) S.vorher = { id: SP.P.id, name: n }; };
  async function zuVorher() {
    const SP = await warte(), v = S.vorher; if (!v) return; S.vorher = null; S.demo = false; S.bericht = null; S.gespeichert = null; handLeer(); S.poster = null; S.nurTon = S.nurBild = false;
    const nr = ++ladeNr; S.waehlt = true; go('stil', { reset: true }); S.stack = ['start'];
    try { const da = await SP.store.openId(v.id); if (nr !== ladeNr) return; if (!da) SP.toast('Das Projekt ließ sich nicht öffnen.', { kind: 'fehler' }); } catch (e) { console.error(e); } finally { if (nr === ladeNr) S.waehlt = false; }
    if (S.screen === 'stil') { if (SP.P.takes.length) render(); else go('start', { reset: true }); }
  }
  function neuAnfang() {
    const SP = SPx();
    if (SP.P.demo || SP.P.takes.length || videoLaedt() || S.nurTon || S.nurBild || Object.values(SP.P.assets || {}).some(a => a.kind === 'video' || ((a.kind === 'audio' || a.kind === 'image') && S.leer !== SP.P.id))) { merkVorher(); SP.startFresh(); }
    S.nurTon = S.nurBild = false;
    S.demo = false; S.bericht = null; S.gespeichert = null; handLeer(); S.poster = null; S.art = undefined; S.alle = false;
    S.waehlt = true; ladeP = 0;
  }
  async function nehmen(files, o = {}) {
      const SP = SPx(), nr = ++ladeNr; if (!o.da) neuAnfang();
      if (!o.still) { go('stil', { reset: true }); S.stack = o.stapel || ['start']; }
      try {
        // Erst Kopien alter Videos löschen (app/bridge.js): Die Kopie des neuen braucht den Platz und ist dann die dritte
        if (window.__spApp && window.__spApp.aufraeumen) await window.__spApp.aufraeumen(2); if (nr !== ladeNr) return;
        // Mehrere Videos: in der Reihenfolge, in der sie aufgenommen wurden (die Auswahl am Handy liefert sie oft rückwärts).
        // Danach zählen auch die Ansagen: „Video zwei“ ist das zweite Zusatzvideo in dieser Reihenfolge.
        const reihe = [...files]; if (reihe.length > 1 && reihe.every(f => f.lastModified > 0)) reihe.sort((x, y) => x.lastModified - y.lastModified);
        const neu = await SP.addFiles(reihe); if (nr !== ladeNr) return;
        S.leer = SP.P.takes.length ? '' : SP.P.id;      // Musik zu einem Video, das nicht aufging, bleibt für das nächste, aber nur in dieser Sitzung (J6)
        const nur = k => !SP.P.takes.length && (neu || []).some(a => a && a.kind === k); S.nurTon = nur('audio'); S.nurBild = !S.nurTon && nur('image');
      } catch (e) { console.error(e); }                              // der Bildschirm zeigt dann „ließ sich nicht öffnen“ statt für immer „wird geladen“
      finally { if (nr === ladeNr) S.waehlt = false; }
      // Das Projekt heißt wie das Video: so findet man es unter „Projekte“ und in der Galerie („urlaub-clip.mp4“)
      const v = files.find(f => /^video\//.test(f.type)) || files[0], name = v && String(v.name || '').replace(/\.[^.]+$/, '').trim().slice(0, 48);
      if (name && SP.P.name === 'Neues Projekt' && SP.P.takes.length) SP.edit('Name', P => { P.name = name + ' – Clip'; });
      if (o.nach) o.nach(SP);
      if (SP.P.takes.length) S.vorher = null;      // das neue Video ist da: Damit macht man weiter
      if (S.screen === 'stil') { render(); bilderFragen(); }      // Video und Bilder zusammen geteilt: Auch dann gehen die Felder auf
  }
  async function beispiel() {
    const SP = await warte();
    ++ladeNr; S.waehlt = false; merkVorher(); if (!SP.P.demo || SP.history.undo.length) await SP.loadDemo();
    // Ohne die Titelzeile des Beispiels: Sie stünde über dem eingeblendeten Bild, und einen Titel setzt der einfache Weg auch sonst nicht
    if (SP.P.demo && SP.P.title && SP.P.title.on) { SP.edit('Beispiel', P => { P.title.on = false; }); SP.history.undo.length = 0; SP.history.redo.length = 0; }
    S.demo = true; S.bericht = null; S.gespeichert = null; handLeer(); S.poster = null; S.art = undefined; S.alle = false;
    go('stil', { reset: true }); S.stack = ['start'];
  }
  // Nur Bilder, mehrere auf einmal. Verlangt eine App allein Bilder, übernimmt auf neueren Handys Androids Fotoauswahl die Anfrage
  // (Android Developers Blog, 24. April 2023, „GET_CONTENT takeover“); sonst bietet das Handy seine Galerie an. Für Musik und Bilder
  // zusammen kam die allgemeine Dateiliste
  async function bilderDazu() {
    const SP = await gleich();
    SP.pick('image/*', true, async files => { await erstBereit(SP); await SP.addFiles(files); render(); bilderFragen(); });
  }
  async function musikDazu() {
    const SP = await gleich();
    SP.pick('audio/*,.mp3,.wav,.m4a,.ogg,.aac', false, async files => {
      await erstBereit(SP);
      // Ein Lied: Seine Musik ist eine Spur, und eine zweite läge darüber. Die Spuren zurück in einzelne Videos, dann ersetzt die neue die alte;
      // „Los geht’s“ legt sie ohnehin neu an
      if (SP.P.multi) SP.edit('Einzelne Videos', P => SP.unMulti(P));
      await SP.addFiles(files); render();
    });
  }
  function musikWeg() { const SP = SPx(); SP.edit('Musik entfernt', P => { P.music = null; }); render(); }

  function spracheSetzen(k) {
    const SP = SPx(); if (!SP || !SP.asr) return;
    if (k !== SP.asr.lang) {
      vorStop(); SP.asr.lang = k; SP.keep('lang', k);
      // Schon Mitgeschriebenes passt nicht mehr zur Sprache: beim nächsten Durchlauf neu hören
      const P = SP.P, ids = [...new Set(P.takes.map(t => t.asset))].filter(id => (P.words[id] || []).length && (P.wordSrc || {})[id] !== 'beispiel');
      if (ids.length) SP.edit('Sprache geändert', Q => { for (const id of ids) { delete Q.words[id]; if (Q.wordSrc) delete Q.wordSrc[id]; } });
    }
    back();
  }

  /* ---------- Aus einem langen Video kurze Clips (app/clips.js, docs/ABNAHME.md, V1 bis V8) ---------- */
  const CL = () => window.SP_CLIPS, mengeClips = n => (n === 1 ? 'Ein Clip' : n + ' Clips'), minuten = s => { const m = Math.round(s / 60), h = Math.floor(m / 60); return h ? `${h} ${h === 1 ? 'Stunde' : 'Stunden'}${m % 60 ? ` ${m % 60} Minuten` : ''}` : m + ' Minuten'; };
  const langAus = () => { const L = S.lang; if (L && L.v) L.v.pause(); };
  function langWeg() { const L = S.lang; if (!L) return; if (L.halt) L.halt.aborted = true; if (L.v) { L.v.pause(); L.v.removeAttribute('src'); L.v.load(); } if (L.url) URL.revokeObjectURL(L.url); S.lang = null; }
  // Der Spieler auf der Bühne: das lange Video selbst, an der gewählten Stelle
  function langBuehne(o = {}) {
    const L = S.lang, V = L.q.dm.video, quer = (V.rot || 0) % 180, f = { w: quer ? V.h : V.w, h: quer ? V.w : V.h };
    if (!L.v) { L.url = URL.createObjectURL(L.q.file); L.v = el('video', { src: L.url, playsinline: '', preload: 'auto', 'aria-hidden': 'true' }); L.v.addEventListener('seeked', () => { if (L === S.lang && MA() && L.v.isConnected) { hinter = L.v; MA().setze(L.v, buehneLage, { sofort: true }); } }); L.v.addEventListener('loadeddata', () => { if (L.v.currentTime < 0.1) L.v.currentTime = Math.min(L.q.dur * 0.1, 30); }); L.v.addEventListener('timeupdate', () => { const c = L.jetzt; if (c && !L.v.paused && L.v.currentTime >= c.b) { L.v.pause(); } }); for (const e of ['play', 'pause']) L.v.addEventListener(e, () => { const b = root.querySelector('#ef-lang-play'); if (b) { zeichenWechsel(b, icon(L.v.paused ? 'play' : 'pause', 30)); b.setAttribute('aria-label', L.v.paused ? 'Abspielen' : 'Anhalten'); } }); }
    hinter = L.v.readyState >= 2 ? L.v : null; const play = o.spielen ? el('button', { type: 'button', class: 'ef-play ef-glas', id: 'ef-lang-play', style: f.w > f.h ? 'top:50%' : undefined, 'aria-label': 'Abspielen', onclick: () => stelleSpielen() }, frost(), icon('play', 30)) : null;
    L.v.onclick = o.spielen ? () => stelleSpielen() : null; return buehne(bildfl({ format: f, class: 'ef-spieler', id: 'ef-lang-bild' }, L.v, play));
  }
  function stelleSpielen(c) { const L = S.lang, v = L.v; if (!c && !v.paused) { v.pause(); return; } if (c) { L.jetzt = c; v.currentTime = c.a; } else if (L.jetzt && (v.currentTime >= L.jetzt.b - 0.1 || v.currentTime < L.jetzt.a - 0.3)) v.currentTime = L.jetzt.a; v.play().catch(() => {}); }
  SCREENS.lang = () => {
    const L = S.lang; return schirm({ cls: 'ef-b-lang', oben: oben({ titel: minuten(L.q.dur) }), buehne: langBuehne(),
      inhalt: [el('h1', { class: 'ef-h1', tabindex: '-1', 'data-fokus': '' }, 'Kurze Clips daraus?'), el('p', { class: 'ef-stil-hin' }, 'Die App hört dein Video durch und schlägt dir die besten Stellen vor. Du suchst aus.'),
        segment('Wie lang darf ein Clip sein?', [['kurz', 'Bis 30 s'], ['mittel', 'Bis 60 s'], ['lang', 'Bis 90 s']], L.laenge, k => { L.laenge = k; }, { radio: true })],
      fuss: [btn('Stellen suchen', langSuchen, { cls: 'primary', id: 'ef-suchen' }), L.q.dur <= 900 ? btn('Ein Video daraus machen', () => { const f = L.q.file; langWeg(); nehmen([f]); }, { id: 'ef-ganz' }) : null] });
  };
  async function langSuchen() {
    const L = S.lang, SP = SPx(); if (L.H) { const selbst = (L.C || []).filter(c => c.grund === 'Selbst gewählt'); L.C = CL().stellen(L.H, L.laenge); L.C.slice(0, 3).forEach(c => { c.an = true; }); L.C = L.C.concat(selbst); L.jetzt = null; go(L.C.length ? 'stellen' : 'eigene', { replace: true }); return; }      // eigene Stellen bleiben
    const halt = L.halt = { aborted: false }; L.p = 0; L.rest = 0; L.bild = 0; go('suche', { replace: true });
    try {
      L.H = await CL().hoeren(L.q, { lang: SP.asr.lang, signal: halt, onP: (p, rest, t) => { L.p = Math.max(L.p, p); L.rest = rest; const j = performance.now(); if (S.screen === 'suche') { sucheMalen(); if (j - L.bild > 4000 && D.visibilityState === 'visible') { L.bild = j; L.v.currentTime = Math.min(L.q.dur - 1, t); } } } });
      L.halt = null; L.C = CL().stellen(L.H, L.laenge); L.C.slice(0, 3).forEach(c => { c.an = true; }); haptik('fertig'); go(L.C.length ? 'stellen' : 'eigene', { replace: true }); S.stack = ['start', 'lang'];
    } catch (e) { L.halt = null; if (S.lang !== L) return; if (!e || e.name !== 'AbortError') { console.error(e); SP.toast('Der Ton in diesem Video ließ sich nicht durchhören.', { kind: 'fehler' }); } go('lang', { reset: true }); S.stack = ['start']; }
  }
  const restText = s => (s > 90 ? `Noch etwa ${Math.round(s / 60)} Minuten.` : s > 20 ? 'Noch etwa eine Minute.' : 'Gleich fertig.');
  function sucheMalen() { const L = S.lang, p = Math.round(L.p * 100), z = root.querySelector('#ef-prozent'), b = root.querySelector('#ef-balken'), r = root.querySelector('#ef-rest'); if (!z) return; z.textContent = p + ' %'; b.setAttribute('aria-valuenow', p); b.firstChild.style.width = p + '%'; if (L.rest) r.textContent = restText(L.rest) + (window.SP_HG && window.SP_HG.app ? ' Du kannst die App verlassen, sie arbeitet weiter und meldet sich.' : ''); }
  SCREENS.suche = () => { Promise.resolve().then(sucheMalen); return schirm({ cls: 'ef-b-arbeit ef-b-suche', buehne: langBuehne(),
    inhalt: [el('div', { class: 'ef-arbeit-t' }, el('h1', { class: 'ef-h1', tabindex: '-1', 'data-fokus': '' }, 'Die App hört zu'), el('p', { class: 'ef-prozent', id: 'ef-prozent' }, '0 %')), el('div', { class: 'ef-balken', role: 'progressbar', 'aria-label': 'Fortschritt', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0', id: 'ef-balken' }, el('i')), el('p', { class: 'ef-hinweis', id: 'ef-rest' }, 'Es geht los.')],
    fuss: [btn('Abbrechen', () => { if (S.lang && S.lang.halt) S.lang.halt.aborted = true; }, { id: 'ef-abbrechen' })] }); };
  SCREENS.stellen = () => {
    if (S.serie && !S.serie.laeuft) S.serie = null; const L = S.lang, n = L.C.filter(c => c.an).length, akt = L.jetzt && L.C.includes(L.jetzt) ? L.jetzt : null;
    const rueck = (was, d) => { const i = L.C.indexOf(akt), k = CL().ruecken(L.H, akt, was, d); if (k === akt) return; k.an = true; L.C[i] = k; L.jetzt = k; render(); if (was === 'a') stelleSpielen(k); else { L.v.currentTime = Math.max(k.a, k.b - 3); L.v.play().catch(() => {}); } };
    const zeile = c => { const auf = c === akt; return el('li', { class: 'ef-stelle' + (auf ? ' auf' : '') }, el('div', { class: 'ef-stelle-z' },
      el('button', { type: 'button', class: 'ef-stelle-t', 'aria-label': `Ansehen: ab ${zeit(c.a)}, ${zeit(c.b - c.a)} lang. ${c.thema || c.satz ? (c.thema || c.satz) + '. ' : ''}${c.grund}`, onclick: () => { if (auf) stelleSpielen(); else { L.jetzt = c; render(); stelleSpielen(c); } } }, el('b', null, c.thema || (c.satz ? `„${c.satz}“` : c.grund)), el('small', null, `${zeit(c.b - c.a)} lang, ab ${zeit(c.a)}${c.thema || c.satz ? '. ' + c.grund : ''}`)),
      el('button', { type: 'button', class: 'ef-ib ef-stelle-an', role: 'checkbox', 'aria-checked': String(!!c.an), 'aria-label': 'Diesen Clip machen', onclick: () => { c.an = !c.an; haptik('tipp'); render(); } }, icon(c.an ? 'haken' : 'plus', 24))),
    auf ? el('div', { class: 'ef-stelle-r' }, ...[['Anfang', 'a'], ['Ende', 'b']].map(([t, w]) => el('div', { role: 'group', 'aria-label': t + ' verschieben' }, ib('links', t + ' früher', () => rueck(w, -1)), el('span', null, t), ib('rechts', t + ' später', () => rueck(w, 1))))) : null); };
    return schirm({ cls: 'ef-b-stellen', oben: oben({ titel: L.C.length === 1 ? 'Eine Stelle' : L.C.length + ' gute Stellen', end: null }), buehne: langBuehne({ spielen: !!akt }),
      inhalt: [el('h1', { class: 'ef-h1 klein', tabindex: '-1', 'data-fokus': '' }, 'Welche sollen Clips werden?'), el('ul', { class: 'ef-stellen', id: 'ef-stellen' }, L.C.map(zeile)), el('button', { type: 'button', class: 'ef-klein', id: 'ef-eigene', onclick: () => { langAus(); go('eigene'); } }, icon('plus', 18), 'Eigene Stelle')],
      fuss: [btn(n ? mengeClips(n) + ' machen' : 'Tippe auf das Plus', serieAnfang, { cls: 'primary', disabled: !n, id: 'ef-clips' })] });
  };
  SCREENS.eigene = () => {
    const L = S.lang; if (L.t == null) L.t = L.jetzt ? L.jetzt.a : 0; const anz = el('span', { class: 'ef-prozent', id: 'ef-eigene-t' }, zeit(L.t)), i = el('input', { type: 'range', class: 'ef-regler', id: 'ef-eigene-r', min: 0, max: Math.max(1, Math.floor(L.q.dur - 3)), step: 1, value: L.t, 'aria-label': 'Stelle im Video' }), f = () => i.style.setProperty('--a', 100 * i.value / i.max + '%'); f(); let uhr = 0;
    i.oninput = () => { L.t = +i.value; anz.textContent = zeit(L.t); f(); const j = performance.now(); if (j - uhr > 120) { uhr = j; L.v.currentTime = L.t; } }; i.onchange = () => { L.v.currentTime = L.t; }; L.jetzt = { a: L.t, b: L.q.dur }; if (L.v.readyState) L.v.currentTime = L.t;
    return schirm({ cls: 'ef-b-eigene', oben: oben(), buehne: langBuehne({ spielen: true }), inhalt: [el('div', { class: 'ef-arbeit-t' }, el('h1', { class: 'ef-h1', tabindex: '-1', 'data-fokus': '' }, 'Wo beginnt der Clip?'), anz), i, el('p', { class: 'ef-hinweis' }, L.C && L.C.length ? 'Zieh zur Stelle. Anfang und Ende rückt die App auf die nächste Pause.' : 'Die App hat keine gute Stelle gefunden. Zieh zu einer, die dir gefällt.')],
      fuss: [btn('Diese Stelle nehmen', () => { langAus(); const c = CL().eigene(L.H, L.v.paused ? L.t : L.v.currentTime, L.laenge); L.C = [...(L.C || []), c]; L.jetzt = c; L.t = null; go('stellen', { replace: true }); S.stack = ['start', 'lang']; }, { cls: 'primary', id: 'ef-eigene-ok' })] });
  };
  // Einen Ausschnitt als gewöhnliches Video laden. Er beginnt am Schlüsselbild davor; der Clip selbst bei „von“
  const clipLaden = async (R, i, o) => {
    const L = S.lang, c = R.L[i], x = c.datei || (c.datei = await CL().ausschnitt(L.q, Math.max(0, c.a - 0.12), Math.min(L.q.dur, c.b + 0.25), `${L.q.name} ${i + 1}.mp4`));
    await nehmen([x.file], { ...o, nach: SP => { if (!SP.P.takes.length) return; SP.edit('Ausschnitt', P => { const k = P.takes[0], a = Math.min(k.b0 - 0.5, x.von), b = Math.min(k.b0, x.bis); k.a0 = a; k.b0 = b; k.kept = [[a, b]]; P.name = `${L.q.name} – Clip ${i + 1}`; }); SP.history.undo.length = 0; } });
  };
  async function serieAnfang() {
    const L = S.lang; langAus(); const W = L.C.filter(c => c.an).sort((x, y) => x.a - y.a); if (!W.length) return; S.serie = { L: W.map(c => ({ a: c.a, b: c.b, grund: c.grund })), i: 0, offen: 0, fertig: 0 };      // offen: Das Projekt aus Schritt 2 ist der erste Clip, mit Musik und Bildern

    try { await clipLaden(S.serie, 0, { stapel: ['start', 'lang', 'stellen'] }); } catch (e) { console.error(e); S.serie = null; SPx().toast(e.message, { kind: 'fehler' }); go('stellen', { replace: true }); }
  }
  // Musik und Bilder aus Schritt 2 gelten für jeden Clip der Reihe (docs/ABNAHME.md, M6). Jeder Clip wird als eigenes Projekt neu
  // geladen; ohne dies fielen sie dabei weg. Gemerkt sind die Dateien selbst, einmal, beim ersten „Los geht’s“
  const dabeiDateien = SP => { const P = SP.P; return Object.keys(P.assets).filter(id => (P.assets[id].kind === 'image' && id !== P.brand.logo && !(P.demoAssets || []).includes(id)) || (P.music && P.music.asset === id) || (P.multi && P.assets[id].kind === 'audio' && P.multi.tracks.some(t => t.asset === id))).map(id => (SP.A.get(id) || {}).file).filter(Boolean); };
  // Jeder Clip lädt die Bilder neu: Stichwort und Quelle gehören dazu (M13). Wiedererkannt werden sie an Name und Größe der Datei
  const dabeiAngaben = SP => Object.values(SP.P.assets).filter(a => a.kind === 'image' && (a.keys || a.quelle)).map(a => ({ name: a.name, size: a.size, keys: a.keys, quelle: a.quelle }));
  const angabenSetzen = (SP, L) => { if (L && L.length) SP.live(P => { for (const a of Object.values(P.assets)) { const x = a.kind === 'image' && L.find(q => q.name === a.name && q.size === a.size); if (x) { if (x.keys) a.keys = x.keys.slice(); if (x.quelle) a.quelle = x.quelle; } } }); };
  // Was für einen Clip gewählt ist (Stil, Untertitel, Musik …): Jeder Clip der Reihe behält seine eigene Wahl. Sonst griffe „Untertitel aus“ aus dem
  // ersten beim nächsten „Übernehmen“ ungefragt auch im zweiten
  const wahl = () => ({ stil: S.stil, menge: S.menge, schrift: S.schrift, musik: S.musik, lage: S.lage, schnittton: S.schnittton, bild: S.bild, gesang: S.gesang, musikBasis: S.musikBasis, liefRegie: S.liefRegie, art: S.art, alle: S.alle, offen: S.offen });
  // Ein Clip nach dem anderen: rechnen, in die Galerie, der nächste
  async function serieLos() {
    const R = S.serie, SP = SPx(); if (R.laeuft) return; R.laeuft = true; R.stop = false;
    if (S.screen !== 'arbeit') go('arbeit', { replace: true });      // auf den Tipp folgt sofort etwas
    if (!R.dabei) { for (let q = 0; q < 400 && !R.stop && SP.importing && SP.importing(); q++) await SP.sleep(150); R.dabei = dabeiDateien(SP); R.angaben = dabeiAngaben(SP); }      // was gerade noch lädt, gehört dazu
    try {
      for (let i = 0; i < R.L.length && !R.stop; i++) {
        const c = R.L[i]; if (c.res) continue; R.i = i; if (S.screen === 'arbeit' && !S.work) render();
        if (i !== R.offen) { try { await clipLaden(R, i, { still: true }); if (R.dabei.length) { await SP.addFiles(R.dabei); angabenSetzen(SP, R.angaben); } } catch (e) { c.fehler = true; continue; } } R.offen = i; if (R.stop) break;
        await rechnen({ auto: true }); const E = SP.exportState; if (R.stop) break; if (!E.res || veraltet()) { c.fehler = true; continue; }
        await sichern(); c.res = E.res; c.name = E.name; c.stand = E.stand; c.projekt = JSON.stringify(SP.P); c.dazu = dabeiDateien(SP); c.wahl = wahl(); c.bericht = S.bericht; c.poster = S.poster; c.gespeichert = S.gespeichert; c.url = URL.createObjectURL(E.res.blob); c.dur = SP.tl.dur; R.fertig++; R.offen = -1;
      }
    } finally { R.laeuft = false; }
    if (R.fertig) { haptik('fertig'); go('serie', { reset: true }); S.stack = ['start']; } else { S.serie = null; go('stellen', { reset: true }); S.stack = ['start', 'lang']; }
  }
  let serieV = null;
  SCREENS.serie = () => {
    clipMerken(); const R = S.serie, da = R.L.map((c, i) => [c, i]).filter(x => x[0].res), offen = R.L.length - da.length, akt = R.L[R.zeig] && R.L[R.zeig].res ? R.zeig : da[0][1], c0 = R.L[akt]; R.zeig = akt;
    if (!serieV || serieV.src !== c0.url) { if (serieV) serieV.pause(); serieV = el('video', { src: c0.url, playsinline: '', preload: 'auto', poster: c0.poster || undefined, 'aria-label': 'Clip ' + (akt + 1) }); const v = serieV; v.onclick = () => { if (v.paused) v.play().catch(() => {}); else v.pause(); }; for (const e of ['loadeddata', 'pause', 'seeked']) v.addEventListener(e, () => { if (v.isConnected && MA()) { hinter = v; MA().setze(v, buehneLage, { sofort: true }); } }); for (const e of ['play', 'pause']) v.addEventListener(e, () => { const b = root.querySelector('#ef-serie-play'); if (b) { zeichenWechsel(b, icon(v.paused ? 'play' : 'pause', 30)); b.classList.toggle('leise', !v.paused); b.setAttribute('aria-label', v.paused ? 'Abspielen' : 'Anhalten'); } }); }
    hinter = serieV.readyState >= 2 ? serieV : null; const zeigen = i => { R.zeig = i; render(); serieV.play().catch(() => {}); };
    return schirm({ cls: 'ef-b-serie', oben: oben({ zurueck: false, end: glas('button', { type: 'button', class: 'ef-schild ef-knopf', id: 'ef-neues', onclick: async () => { if (serieV) serieV.pause(); if (da.some(x => !x[0].gespeichert) && !(await SPx().ask('Noch nicht gesichert', 'Nicht alle Clips liegen in deiner Galerie. Ohne Sichern sind sie weg.', 'Neues Video', 'Hier bleiben'))) return; if (S.serie !== R) return; serieV = null; for (const c of R.L) if (c.url) URL.revokeObjectURL(c.url); S.serie = null; langWeg(); S.bericht = null; S.gespeichert = null; S.poster = null; go('start', { reset: true }); } }, 'Neues Video') }),
      buehne: buehne(bildfl({ class: 'ef-spieler', format: { w: 9, h: 16 } }, serieV, el('button', { type: 'button', class: 'ef-play ef-glas', id: 'ef-serie-play', 'aria-label': 'Abspielen', onclick: () => serieV.onclick() }, frost(), icon('play', 30)))),
      inhalt: [el('h1', { class: 'ef-h1', tabindex: '-1', 'data-fokus': '' }, da.length === 1 ? 'Dein Clip ist fertig' : da.length + ' Clips sind fertig'), el('p', { class: 'ef-summe' }, (da.every(x => x[0].gespeichert) ? (da.length === 1 ? 'Er liegt' : 'Sie liegen') + ' in deiner Galerie im Ordner Schnittplatz.' : 'Nicht alle ließen sich sichern. Öffne den Clip und tippe auf „Clip sichern“.') + (offen ? ` ${offen === 1 ? 'Einer fehlt' : offen + ' fehlen'} noch.` : '')),
        el('div', { class: 'ef-reihe', role: 'group', 'aria-label': 'Deine Clips' }, da.map(([c, i]) => el('button', { type: 'button', class: 'ef-clip', 'aria-pressed': String(i === akt), 'aria-label': `Clip ${i + 1}, ${zeit(c.dur)}`, onclick: () => zeigen(i) }, c.poster ? el('img', { src: c.poster, alt: '' }) : el('span'), el('b', null, zeit(c.dur)))))],
      fuss: [el('div', { class: 'ef-taten' }, btn(R.oeffnet ? 'Wird geöffnet …' : 'Clip teilen', () => clipOeffnen(akt).then(auf => { if (auf) teilen(); }), { cls: 'primary', icon: 'teilen', id: 'ef-clip-teilen', disabled: !!R.oeffnet || !teilenGeht() }), btn('Ändern', () => clipOeffnen(akt), { cls: 'hoch', icon: 'regler', id: 'ef-clip-aendern', disabled: !!R.oeffnet })), offen ? btn('Die übrigen machen', () => { go('arbeit', { replace: true }); serieLos(); }, { id: 'ef-uebrige', disabled: !!R.oeffnet }) : null] });
  };
  // Einen fertigen Clip der Reihe wieder öffnen: sein Projekt, sein Material und das fertige Video dazu
  async function clipOeffnen(i) {
    const R0 = S.serie; if (!R0 || R0.oeffnet) return false; R0.oeffnet = true; if (S.screen === 'serie') render();      // ein Öffnen zur Zeit, und man sieht, dass es läuft
    try { await clipAuf(i); return true; } catch (e) { console.error(e); SPx().toast('Der Clip ließ sich nicht öffnen.', { kind: 'fehler' }); return false; } finally { R0.oeffnet = false; if (S.screen === 'serie') render(); }
  }
  async function clipAuf(i) {
    const R = S.serie, c = R.L[i], SP = SPx(), E = SP.exportState; if (serieV) serieV.pause(); R.i = i;
    if (SP.P.id !== JSON.parse(c.projekt).id || !E.res) {
      // Musik und Bilder der Reihe wieder verknüpfen (M6), aber nur, was im Projekt dieses Clips noch steht: Was man dort unter „Ändern“
      // entfernt hat, käme sonst als neues Material zurück
      const Q = JSON.parse(c.projekt), dazu = (c.dazu || R.dabei || []).filter(f => Object.values(Q.assets || {}).some(a => a.name === f.name && Math.abs((a.size || 0) - f.size) < 4));
      SP.startFresh(); SP.setProject(Q); const still = SP.toast; SP.toast = () => {}; try { await SP.importFiles([c.datei.file, ...dazu]); } finally { SP.toast = still; } E.res = c.res; E.name = c.name; E.stand = c.stand; E.url = URL.createObjectURL(c.res.blob); }
    S.demo = false; S.bericht = c.bericht; S.poster = c.poster; S.gespeichert = c.gespeichert; S.projekt = SP.P.id; handLeer(); Object.assign(S, c.wahl || {}); S.stand = E.stand; R.offen = i; go('fertig'); S.stack = ['start', 'serie'];
  }
  // Aus „Ändern“ zurück in die Reihe: Der Clip dort ist der geänderte
  function clipMerken() { const R = S.serie, SP = SPx(), E = SP.exportState, c = R && !R.laeuft && R.L[R.i]; if (c && c.res && c.res === E.res && S.gespeichert) c.gespeichert = S.gespeichert; if (!c || !c.projekt || !E.res || c.res === E.res || JSON.parse(c.projekt).id !== SP.P.id) return; if (c.url) URL.revokeObjectURL(c.url); Object.assign(c, { res: E.res, name: E.name, stand: E.stand, projekt: JSON.stringify(SP.P), dazu: dabeiDateien(SP), wahl: wahl(), bericht: S.bericht, poster: S.poster, gespeichert: S.gespeichert, url: URL.createObjectURL(E.res.blob), dur: SP.tl.dur }); }

  // Nach der Automatik: was im einfachen Modus eingestellt ist und die Automatik nicht kennt
  function nachher(neu) {
    const SP = SPx(), P = SP.P, c = SP.CAPS && SP.CAPS[P.captions.style];
    handHolen();
    SP.edit('Einfach: Einstellungen', Q => {
      if (S.schrift === 'aus') Q.captions.on = false;
      else if (c && c.size) Q.captions.size = Math.round(c.size * (S.schrift === 'gross' ? 1.2 : 1) * ((Q.regie && Q.regie.caps) || 1));
      if (Q.music && S.musikBasis != null) Q.music.vol = +(S.musikBasis * ({ leiser: 0.55, lauter: 1.6 }[S.musik] || 1)).toFixed(3);
      // Was man unter „Ändern“ gewählt hat, gilt auch nach neuem Rechnen (AE12): Platz der Untertitel, Ausschnitt, Rauschen
      const y = LAGE_Y[S.lage] || S.capsY0; if (typeof y === 'number') Q.captions.y = y; titelPlatz(Q, S.lage);
      if (S.nah !== 'aus') for (const k of Q.takes) if (!(Q.assets[k.asset] || {}).virtual) k.frame = { ...k.frame, zoom: NAH[S.nah], y: Math.min(k.frame.y, 0.42) };
      if (S.rauschen !== 'auto' && !Q.multi) Q.audio.nr = RAUSCH[S.rauschen];
      // Die Überschrift, die man selbst geschrieben (oder geleert) hat: Die Automatik setzt sonst wieder ihre eigene
      if (typeof S.titel === 'string') Q.title = { ...Q.title, on: !!S.titel, text: S.titel };
    });
    const hat = (t, z) => t.asset === z.asset && SP.wordsOf(t).some(w => z.ids.includes(w.i)), finde = z => SP.P.takes.find(t => t.id === z.k && hat(t, z)) || SP.P.takes.slice().reverse().find(t => hat(t, z));
    // Was dabei wirklich wegfiel, kommt später genau so zurück (AE5). Fiel nichts weg, ist der Satz schon draußen: Ohne Automatik gilt das
    // Gemerkte weiter; hat sie ihn eben selbst geschnitten, gibt es nichts zu merken
    for (const z of S.raus) { const k = finde(z), weg = k ? handRaus(SP, k, z.ids) : null; if (weg && weg.length) z.weg = weg; else if (neu) delete z.weg; }
    for (const z of S.zurueck) { const k = finde(z); if (k) SP.cutWords(k, z.ids, true); }
    titelFolgt(SP);
  }

  async function rechnen(o = {}) {
    const SP = await warte(); if (S.work) return;
    // „Los geht’s“ geht sofort (L3): Wird das Video noch gelesen, läuft das hinter dem Fortschritt zu Ende
    const liest = () => !!(SP.importing && SP.importing()) || !!S.waehlt, laedt = liest();
    if (laedt && !o.auto) { SP.toast('Dein Video wird noch geladen.'); return; }
    if (!laedt && !SP.P.takes.length) return;
    if (SP.locked && SP.locked()) { SP.toast('Gerade läuft noch etwas. Versuch es gleich noch einmal.'); return; }
    if (SP.canExport) SP.canExport().then(f => { SP.ohneKodierer = !f; }).catch(() => {});      // davon hängt ab, was beim Warten zu lesen ist (WARTEN)
    const zurueckZu = S.screen === 'arbeit' ? 'stil' : ['aendern', 'bild', 'gesang', 'fragen', 'ansagen', 'woerter', 'schnittton'].includes(S.screen) ? 'fertig' : S.screen;
    // Die Schritte auf dem Bildschirm: die des Lieds, wenn ein Lied nur neu berechnet wird (etwa nach „Gesang stimmen“) oder
    // von Hand als Gesang gilt; sonst die des Sprechvideos, bis die Automatik Stimmen übereinanderlegt (fortschritt)
    const w = S.work = { ctl: new AbortController(), phase: laedt ? 'laden' : o.auto ? 'auto' : 'export', p: 0, rest: 0, art: (o.auto ? S.art === 'gesang' : !!SP.P.multi) ? 'musik' : 'sprache', auto: !!o.auto };
    for (const t of D.querySelectorAll('#toasts .toast')) if (t.querySelector('button')) t.remove();      // „Rückgängig“ ginge jetzt ins Leere
    S.fehler = ''; go('arbeit', { replace: true });
    let fertig = false;
    // Was die App in Schritt 2 schon hört, übernimmt die Automatik. Braucht sie es nicht (der Text ist schon da, es ist Gesang), hört das auf
    const vh = SP.asr && SP.asr.run; if (vh && vh.vor && (S.demo || S.art === 'gesang' || !o.auto || ((SP.P.words || {})[vh.asset] || []).length)) vorStop();
    try {
      if (laedt) {
        while (liest() && !w.ctl.signal.aborted) await SP.sleep(120);
        if (w.ctl.signal.aborted || !SP.P.takes.length) return;      // nicht zu öffnen: Der Bildschirm davor sagt es und bietet ein anderes Video an
        w.phase = 'auto'; stilHolen(); if (S.screen === 'arbeit') render();      // Das Video ist da: Jetzt gibt es auch ein Bild davon
      }
      if (o.auto) {
        // Das Beispiel ist gezeichnet und spricht mit Pieptönen: ohne feste Art hielte die Automatik es für Gesang
        const X = SP.auto, res = await X.start({ style: S.stil, menge: S.menge, bild: S.bild, caps: S.schrift !== 'aus', export: false, mode: S.demo ? 'sprache' : S.art || 'auto', alle: S.art === 'gesang' || !!S.alle, tune: typeof S.gesang === 'number' ? S.gesang : undefined, schnitt: S.schnittton || undefined, regie: S.regie === 'an' });
        if (!res) { if (X.err) S.fehler = X.err; return; }
        S.liefRegie = S.regie;
        S.bericht = res; S.projekt = SP.P.id; S.musikBasis = SP.P.music ? SP.P.music.vol : null; handHolen(); S.capsY0 = kapsY0(SP, true);
        nachher(true); w.durch = true;
      }
      if (w.ctl.signal.aborted) return;
      w.phase = 'export'; w.p0 = o.auto ? 0.75 : 0;
      const ok = await SP.startExport({ auto: true, signal: w.ctl.signal, onStep: x => { w.p = x.p || 0; w.rest = x.rest || 0; w.wartet = !!x.wartet; if (x.canvas) { w.canvas = x.canvas; vorschaubild(w); } } });
      if (!ok) return;
      S.gespeichert = null; S.stand = SP.exportState.stand;
      if (o.auto && !S.demo && S.clips < 99) { S.clips++; merken(); }
      if (w.poster) { S.poster = w.poster; posterMerken(); }
      fertig = true; S.offen = '';
      // Im Hintergrund fertig geworden: gleich in die Galerie, wie bei mehreren Clips. Der Clip liegt sonst nur im Arbeitsspeicher, und den
      // räumt Android, sobald die App nichts mehr tut; wer später auf „fertig“ tippt, fände nichts mehr vor (G7)
      // Nicht, wer eben noch abgebrochen hat, und keine Datei, mit der etwas nicht stimmt
      if (!w.ctl.signal.aborted && !S.demo && !(S.serie && S.serie.laeuft) && window.SPAppNative && !vorn() && !(SP.exportState.res.check || []).some(c => c.hart)) await sichern();
    } finally {
      S.work = null; inertNow();
      // Abgebrochen oder gescheitert: Was übernommen ist, bleibt (es steht schon im Projekt). Gemerkt wird, was noch zu rechnen ist; das
      // holt „Neu berechnen“ nach
      if (!fertig && o.auto && w.durch) S.offen = 'nur';      // die Automatik war schon fertig, es fehlt nur die Datei
      else if (!fertig && o.uebernommen && o.auto) {
        // Passt der alte Clip noch (es war nur ein anderer Stil gewählt), gilt auch die alte Wahl wieder: Sonst käme die neue beim nächsten
        // „Übernehmen“ ungefragt mit. Ob das Video als Gesang gilt, entscheidet erst ein fertiger Lauf
        S.art = o.vorher.art; S.alle = o.vorher.alle; if (SP.exportState.res && !veraltet()) Object.assign(S, o.vorher); else S.offen = 'auto'; merken();
      } else if (!fertig && o.uebernommen) S.offen = 'nur';
      if (fertig && S.serie && S.serie.laeuft) { /* der nächste Clip oder die Liste (serieLos) */ } else if (fertig) { frisch = true; haptik('fertig'); go('fertig', { replace: true }); }
      else if (S.serie && S.serie.laeuft && w.ctl.signal.aborted) { S.serie.stop = true; }
      else { go(zurueckZu, { replace: true }); if (S.fehler) { haptik('fehler'); SPx().toast(S.fehler, { kind: 'fehler' }); } }
    }
  }
  function abbrechen() {
    const SP = SPx(), w = S.work;
    if (!w) { if (S.serie && S.serie.laeuft) S.serie.stop = true; return; }      // zwischen zwei Clips (sichern, den nächsten laden): Danach ist Schluss
    // Wer abbricht, will Ruhe: Zurück in Schritt 2 hört die App diesen Videos nicht gleich wieder zu
    if (SP.asr) for (const k of SP.P.takes) vorAus.add(vorKey(SP, k.asset));
    w.ctl.abort(); if (SP.auto && SP.auto.run) SP.auto.run.ctl.abort();
    if (SP.exportState.run) SP.exportState.run.ctl.aborted = true;
  }
  // Was die App gerade gehört hat (das Ende davon), mit denselben Berichtigungen wie später im Untertitel (app/wortgrenzen.js)
  let hoerRoh = '', hoerText = '';
  const gehoert = roh => {
    if (roh === hoerRoh) return hoerText; hoerRoh = roh;
    // ab einem Satzanfang, damit die Untertitel beim Weiterhören nicht neu geteilt werden
    const n = roh.length - 400, i = n > 0 ? Math.max(...['. ', '? ', '! '].map(z => roh.lastIndexOf(z, n))) : -1, W = window.SP_WORTSCHUTZ, t = roh.slice(i + 1);
    return (hoerText = W && W.text ? W.text(t) : t);
  };
  // Fortschritt: Video zu Ende lesen (falls nötig), Automatik bis drei Viertel, dann das Berechnen des Videos.
  // Eine Quelle für den Bildschirm (tick) und für die Benachrichtigung der App (SP.einfach.arbeit, app/hintergrund.js).
  function fortschritt() {
    const SP = SPx(), w = S.work; if (!w) return null;
    const R = SP && SP.auto && SP.auto.run;
    let p = 0, at = w.phase === 'export' ? 'export' : 'hoeren', said = '', text = '';
    if (w.phase === 'laden') { p = 0.02 * ladeP; text = 'Dein Video wird gelesen.'; }
    else if (w.phase === 'auto' && R) { p = Math.min(0.75, R.p || 0); at = R.at || 'hoeren'; said = gehoert(R.said || ''); text = R.text || ''; if (R.steps && R.steps[1] && R.steps[1][0] === 'sync') w.art = 'musik'; }
    else if (w.phase === 'export') { p = w.p0 + (1 - w.p0) * w.p; at = 'export'; }
    // Der Balken läuft nie zurück (zwischen Lesen und Zuhören beginnt die Automatik bei null)
    p = w.pmax = Math.max(w.pmax || 0, p);
    return { p, at, said, text, schritt: w.phase === 'laden' ? 'Video wird gelesen' : SCHRITTE[w.art][STUFE[at] ?? 0] };
  }
  // Tipps fürs nächste Video, für Leute, die zum ersten Mal eins machen (docs/ABNAHME.md, E11): kurz, eine Sache je Tipp
  const TIPPS = ['Sag im ersten Satz, worum es geht.', 'Schau in die Kamera, nicht auf dich selbst.', 'Licht von vorn macht das Bild schöner.', 'Versprochen? Sag den Satz einfach noch einmal.', 'Zwanzig bis vierzig Sekunden reichen oft.', 'Halte das Handy hochkant und ruhig.'];
  // Was zum Warten zu sagen ist: Die App arbeitet im Hintergrund weiter (G1), im Browser muss die Seite offen bleiben
  // Ohne die Erlaubnis für Benachrichtigungen meldet sich die App nicht: Dann verspricht sie es auch nicht
  let meldetUm = -1e9, meldetJa = true; const meldet = () => { if (performance.now() - meldetUm < 2000) return meldetJa; meldetUm = performance.now(); try { const N = window.SPAppNative; meldetJa = !N || typeof N.meldet !== 'function' || !!N.meldet(); } catch (e) { meldetJa = true; } return meldetJa; };      // der Gang in die App kostet Zeit, gefragt wird beim Rechnen zehnmal je Sekunde
  const WARTEN = () => {
    // Ohne den Videoschreiber des Handys nimmt die App den Clip in Echtzeit auf: Ist sie nicht vorn, hält die Aufnahme an (D9)
    if (SPx() && SPx().ohneKodierer) return 'Lass die App offen, bis der Clip fertig ist.';
    if (window.SP_HG && window.SP_HG.app) return 'Du kannst die App verlassen, sie arbeitet weiter' + (meldet() ? ' und meldet sich.' : '.');
    return 'Lass die App offen, dann geht es am schnellsten.';
  };
  // Vorschaubild für das fertige Video: ein Bild aus dem Berechnen. Nicht an die Anzeige gebunden, die steht bei verdeckter Seite.
  const vorschaubild = w => { if (w.poster || !w.canvas || !(w.p > 0.3)) return; try { const t = D.createElement('canvas'), s = Math.min(1, 960 / Math.max(w.canvas.width, w.canvas.height)); t.width = Math.round(w.canvas.width * s); t.height = Math.round(w.canvas.height * s); t.getContext('2d').drawImage(w.canvas, 0, 0, t.width, t.height); w.poster = t.toDataURL('image/jpeg', 0.8); } catch (e) { w.poster = ''; } };
  function tick() {
    const w = S.work; if (!w || S.screen !== 'arbeit') return;
    const $ = id => root.querySelector('#' + id), { p, at, said, text } = fortschritt();
    const pc = Math.max(0, Math.min(100, Math.floor(p * 100))), bar = $('ef-balken');
    if (bar) { bar.firstChild.style.width = pc + '%'; bar.setAttribute('aria-valuenow', String(pc)); }
    // Die Schnittkante wandert mit: links von ihr steht dein Bild, wie es wird, rechts, wie es aus der Kamera kommt
    // (am Anfang läuft sie einmal von rechts zurück: Jetzt geht es los)
    const werk = $('ef-werk'), live = $('ef-live'), kt = $('ef-kante'), now = performance.now();
    if (werk && live && kt && MA()) {
      const ww = werk.offsetWidth, hh = werk.offsetHeight, dt = Math.min(250, now - (w.kanteZeit || now)); w.kanteZeit = now; if (w.kante === undefined) w.kante = bewegt() ? 1.05 : p;
      w.kante += (p - w.kante) * (bewegt() ? 1 - Math.exp(-dt / 240) : 1); const stelle = 0.06 + 0.9 * w.kante;
      if (ww && Math.abs(stelle - w.kanteDa) > 0.0008) { w.kanteDa = stelle; live.style.clipPath = MA().kante(stelle, ww, hh); kt.style.transform = MA().linie(stelle, ww, hh); }
    }
    const pr = $('ef-prozent'); if (pr) pr.textContent = pc + ' %';
    const ol = $('ef-schritte'), st = STUFE[at] ?? 0;
    if (ol) { const r = w.phase === 'export' && w.rest > 2 ? 'noch etwa ' + (w.rest > 90 ? Math.round(w.rest / 60) + ' Minuten' : Math.max(5, Math.round(w.rest / 5) * 5) + ' Sekunden') : ''; if (ol.dataset.noch !== r) ol.dataset.noch = r; }
    if (ol) {
      const list = SCHRITTE[w.art];
      [...ol.children].forEach((li, i) => {
        const cls = i < st ? 'fertig' : i === st ? 'jetzt' : '';
        if (li.className !== cls) { li.className = cls; const d = li.firstChild; d.setAttribute('aria-label', cls === 'fertig' ? 'erledigt' : cls === 'jetzt' ? 'läuft gerade' : 'kommt noch'); d.replaceChildren(cls === 'fertig' ? icon('haken', 14) : ''); }
        if (li.lastChild.textContent !== list[i]) li.lastChild.textContent = list[i];
      });
    }
    const g = $('ef-gehoert'), gt = $('ef-gehoert-t'), gk = $('ef-gehoert-k');
    if (g) {
      // „Sprachmodell laden, 12 % von 261 MB“ klingt nach Herunterladen; es liegt in der App. Darum ohne die Größe.
      const klar = String(text || '').replace(/^Sprachmodell laden, (\d+) % von \d+ MB$/, 'Die Spracherkennung wird geladen, $1 %').replace(/^Sprachmodell aus dem Speicher$/, 'Die Spracherkennung ist bereit').replace(/^Sprachmodell starten$/, 'Die Spracherkennung startet');
      const zeigen = at === 'hoeren' && said ? '„' + (said.length > 110 ? '… ' + said.slice(-110).replace(/^\S*\s/, '') : said) + '“' : klar && w.phase !== 'export' ? klar : '';
      g.hidden = !zeigen; if (zeigen && gt.textContent !== zeigen) gt.textContent = zeigen; gk.textContent = at === 'hoeren' && said ? 'Gerade gehört' : 'Gerade';
      worteMalen(w, at === 'hoeren' ? said : '');
    }
    const rest = $('ef-rest');
    if (rest) { const t = WARTEN(); if (rest.textContent !== t) rest.textContent = t; }
    const tp = $('ef-tipp'), tt = $('ef-tipp-t');
    if (tp && tt) { w.tippAb = w.tippAb || Date.now(); const zeig = w.art !== 'musik' && w.phase !== 'laden', s = TIPPS[Math.floor((Date.now() - w.tippAb) / 9000) % TIPPS.length]; if (tp.hidden === zeig) tp.hidden = !zeig; if (zeig && tt.textContent !== s) tt.textContent = s; }
    if (w.canvas && (!w.drawn || now - w.drawn > 250)) {
      w.drawn = now; const c = $('ef-live'); if (c) daumenIn(c, w.canvas); vorschaubild(w);
      if (c && MA() && now - (w.glas || 0) > 1500) { w.glas = now; hinter = c; MA().setze(c, buehneLage, { sofort: true }); }      // das Glas geht mit dem Bild mit
    }
    // Bildschirmtakt nur, solange die Kante läuft. Danach genügen zehn Blicke je Sekunde: Die Rechenzeit gehört dem Video
    if (Math.abs(p - w.kante) > 0.004 && bewegt()) tickRaf = requestAnimationFrame(tick); else tickUhr = setTimeout(() => { tickRaf = requestAnimationFrame(tick); }, 90);
  }

  // Der Moment „fertig“ (docs/ABNAHME.md, E10): Der Clip läuft einmal von selbst los, mit Ton. Wer zum ersten Mal ein Video
  // macht, soll das Ergebnis sehen, ohne erst den Knopf zu suchen. Nur wenn die App zu sehen ist (sonst tönte das Handy in
  // der Tasche); wurde im Hintergrund fertig gerechnet, läuft er los, sobald man zurückkommt.
  // Ob die App wirklich vorn ist. Beim Arbeiten hält MainActivity die Seite „sichtbar“, auch bei gesperrtem Handy (sonst stünde die
  // Arbeit still), und das wirkt bis kurz nach dem Ende nach: visibilityState sagt dann das Falsche. Die App weiß es besser
  const vorn = () => { try { const N = window.SPAppNative; if (N && typeof N.vorn === 'function') return !!N.vorn(); } catch (e) { /* alte App-Hülle */ } return D.visibilityState === 'visible'; };
  // Sobald die App wieder vorn ist. Kommt jemand ganz schnell zurück, meldet die Seite keinen Wechsel: Darum zusätzlich nachsehen
  D.addEventListener('visibilitychange', () => { if (D.visibilityState !== 'hidden') return; for (const v of [fertigV && fertigV.v, serieV]) if (v && !v.paused) v.pause(); });
  const wennVorn = fn => { let da = false; const f = () => { if (da || !vorn()) return; da = true; clearInterval(iv); D.removeEventListener('visibilitychange', f); fn(); }, iv = setInterval(f, 700); D.addEventListener('visibilitychange', f); };
  function selbstSpielen(v) {
    const los = () => { if (!vorn()) { wennVorn(() => setTimeout(los, 420)); return; } if (v.isConnected && S.screen === 'fertig' && v.paused && !v.ended) { v.__selbst = true; v.play().catch(() => { v.__selbst = false; if (fertigV && fertigV.v === v) fertigV.b.classList.remove('leise'); }); } };
    if (vorn()) setTimeout(los, 420); else wennVorn(() => setTimeout(los, 420));      // im Hintergrund fertig geworden: Er läuft los, sobald die App wieder vorn ist
  }

  // Ein Sichern zur Zeit: Wer währenddessen auf „Teilen“ tippt (oder zweimal), wartet auf dasselbe Ergebnis. Sonst lägen zwei gleiche Videos in der Galerie
  let sichert = null;
  const sichern = () => sichert || (sichert = sichernJetzt().finally(() => { sichert = null; }));
  async function sichernJetzt() {
    const SP = SPx(), E = SP.exportState; if (!E.res) return false;
    const b = root.querySelector('#ef-sichern'), t = root.querySelector('#ef-teilen'); if (b) b.disabled = true; if (t) t.disabled = true;
    const ok = await SP.saveFile(E.name, E.res.blob);
    // Auf „Dein Clip ist fertig“ sagen es der Knopf („Gesichert“) und die Zeile darunter; eine Meldung obendrauf verdeckte
    // dort nur die Überschrift. Woanders (Sichern aus einer Rückfrage) kommt die Meldung weiter.
    if (ok) { S.gespeichert = { at: Date.now(), name: E.name, wo: window.SPAppNative ? 'Filme/Schnittplatz' : '' }; haptik('fertig'); if (S.screen !== 'fertig' && S.screen !== 'arbeit' && !(S.serie && S.serie.laeuft)) SP.toast('Clip gesichert.'); }
    if (S.screen === 'fertig') { render(); if (ok) puls(root.querySelector('#ef-sichern')); }
    return ok;
  }
  const teilenGeht = () => {
    if (window.SPApp && typeof window.SPApp.share === 'function') return true;
    try { return !!(navigator.canShare && navigator.canShare({ files: [new File([''], 'probe.mp4', { type: 'video/mp4' })] })); } catch (e) { return false; }
  };
  let teilt = false;
  async function teilen() { if (teilt) return; teilt = true; try { await teilenJetzt(); } finally { teilt = false; } }
  async function teilenJetzt() {
    const SP = SPx(), E = SP.exportState; if (!E.res) return;
    if (window.SPApp && typeof window.SPApp.share === 'function') {
      if (!S.gespeichert && !(await sichern())) return;
      if (!window.SPApp.share('Clip teilen', S.gespeichert && S.gespeichert.name)) SP.toast('Teilen hat nicht geklappt. Dein Clip liegt in der Galerie.', { kind: 'fehler' });
      return;
    }
    try { await navigator.share({ files: [new File([E.res.blob], E.name, { type: E.res.blob.type || 'video/mp4' })] }); }
    catch (e) { if (!e || e.name !== 'AbortError') SP.toast('Teilen hat nicht geklappt.', { kind: 'fehler' }); }
  }
  function neuesVideo() { erstFragen('Neues Video').then(ok => { if (!ok || S.screen !== 'fertig') return; S.bericht = null; S.gespeichert = null; handLeer(); S.poster = null; S.demo = false; go('start', { reset: true }); }); }

  // Die Sicherung, bevor etwas geändert wird: „Zurück“ verwirft damit alles auf einmal (auch Sätze und Antworten an die Regie)
  function aendernAnfang() {
    const SP = SPx(); handHolen();
    S.entwurf = { stil: S.stil, menge: S.menge, schrift: S.schrift, musik: S.musik, schnittton: S.schnittton, art: S.art, lage: S.lage, nah: S.nah, rauschen: S.rauschen, gesehen: [],
      y0: typeof S.capsY0 === 'number' ? S.capsY0 : S.lage === 'unten' ? SP.P.captions.y : kapsY0(SP, false), bilder0: SP.P.takes.map(k => [k.id, k.frame.zoom, k.frame.y]) };
    paar = null; paarFehler = false;
    S.schnapp = JSON.stringify(SP.P); S.schnappZ = S.zurueck.map(z => ({ ...z })); S.schnappR = S.raus.map(z => ({ ...z })); S.schnappMusik = SP.P.music ? SP.P.music.asset : null; S.schnappRegie = RG() ? RG().stand(SP.P) : '';
  }
  // Offen ist zuerst der Schnitt als Text; bei einem Lied (dort gibt es keinen) der Ton mit „Gesang stimmen“
  function aendern() { aendernAnfang(); const da = reiterDa(); S.reiter = SPx().P.multi && da.some(([k]) => k === 'ton') ? 'ton' : da[0][0]; vs = null; stOffen = null; go('aendern'); }
  const geaendert = () => { const SP = SPx(), d = S.entwurf; return !!d && (ohneZeit(JSON.stringify(SP.P)) !== ohneZeit(S.schnapp || '') || d.stil !== S.stil || d.menge !== S.menge || d.schrift !== S.schrift || d.musik !== S.musik || d.gesehen.length > 0); };
  function verwerfen() {
    const SP = SPx(); quelleZu();
    if (S.schnapp && JSON.stringify(SP.P) !== S.schnapp) { const j = JSON.parse(S.schnapp); SP.edit('Änderungen verworfen', P => { for (const k of Object.keys(P)) delete P[k]; Object.assign(P, j); }); }
    if (S.schnappZ) S.zurueck = S.schnappZ; if (S.schnappR) S.raus = S.schnappR;
    S.entwurf = null; S.schnapp = null; fr = null;
    while (S.stack.length && S.stack[S.stack.length - 1] === 'aendern') S.stack.pop();      // aus einer Rückfrage heraus, die unter „Ändern“ lag
    S.screen = S.stack.pop() || 'fertig'; rueck = true; render(true);
  }
  // Alles, was man unter „Ändern“ wählt, steht sofort im Projekt. Nur die Lautstärke der Musik nicht
  const musikLaut = () => { const SP = SPx(); if (SP.P.music && S.musikBasis != null) SP.edit('Musik', Q => { Q.music.vol = +(S.musikBasis * ({ leiser: 0.55, lauter: 1.6 }[S.musik] || 1)).toFixed(3); }); };
  let profiStand = '';      // so ging das Projekt in die Werkzeuge für Profis
  // Der Entwurf gilt: für dieses Video und, was eine Vorliebe ist, auch für die nächsten
  function entwurfNehmen() {
    const d = S.entwurf; if (!d) return;
    Object.assign(S, { stil: d.stil, menge: d.menge, schrift: d.schrift, musik: d.musik, schnittton: d.schnittton || '', bild: staerke(), art: d.art, alle: S.alle || !!d.alle, lage: d.lage, nah: d.nah, rauschen: d.rauschen });
    if (typeof d.gesang === 'number') S.gesang = d.gesang;      // die Stärke fürs Stimmen, wenn sie hier gewählt wurde
    if (d.gesehen.length) S.gesehen = [...new Set(S.gesehen.concat(d.gesehen))];
    if (typeof d.titel === 'string') S.titel = d.titel;
    merken(); handMerken(); S.entwurf = null; S.schnapp = null;
  }
  // Muss die Automatik neu laufen, damit der Entwurf im Video steht?
  function entwurfAuto() {
    const SP = SPx(), d = S.entwurf, vor = S.schnapp ? JSON.parse(S.schnapp) : null;
    const musik = (SP.P.music ? SP.P.music.asset : null) !== S.schnappMusik;
    const regie = !!(RG() && RG().geaendert(SP.P, S.schnappRegie));   // eine Ansage an- oder ausgeschaltet, eine Rückfrage beantwortet
    const format = !!vor && vor.format !== SP.P.format;                // ein anderes Format: Der Ausschnitt wird neu gesucht
    // art: „Als Gesang bearbeiten“ oder „Hier wird gesprochen“ (Bildschirm Gesang): Die Automatik läuft neu, mit dieser Art
    return d.stil !== S.stil || d.menge !== S.menge || (d.schrift === 'aus') !== (S.schrift === 'aus') || musik || regie || format || (S.liefRegie !== undefined && S.liefRegie !== S.regie) || d.art !== S.art || S.offen === 'auto';
  }
  function uebernehmen() {
    const SP = SPx(), d = S.entwurf; if (!d) return;
    quelleZu(); fr = null;
    const auto = entwurfAuto();
    const sonst = d.schrift !== S.schrift || d.musik !== S.musik || JSON.stringify(SP.P) !== S.schnapp;
    const vorher = { stil: S.stil, menge: S.menge, schrift: S.schrift, musik: S.musik, schnittton: S.schnittton, art: S.art, alle: S.alle }, laut = d.musik !== S.musik;
    entwurfNehmen(); if (laut && !auto) musikLaut();
    while (S.stack.length && ['aendern', 'ansagen', 'fragen', 'woerter', 'schnittton', 'bild', 'bilder', 'gesang'].includes(S.stack[S.stack.length - 1])) S.stack.pop();
    S.stack.pop();
    if (!auto && !sonst && !S.offen) { S.screen = 'fertig'; rueck = true; render(true); return; }
    rechnen({ auto, uebernommen: true, vorher });
  }
  // „Etwas anderes“: weiter in den Werkzeugen für Profis. Was hier schon berichtigt ist (Wörter, Bild, Stellen), bleibt im Projekt;
  // zurück im einfachen Weg steht dann „Neu berechnen“. Was im Entwurf gewählt ist, gilt schon; nach den Werkzeugen für Profis fasst der
  // einfache Weg nichts davon noch einmal an: Was dort verstellt wird, bleibt (E7)
  function anderes() {
    const d = S.entwurf, auto = !!d && entwurfAuto(), laut = !!d && d.musik !== S.musik; if (d) { entwurfNehmen(); if (laut) musikLaut(); S.offen = auto ? 'auto' : ''; }
    S.screen = S.stack.pop() || 'fertig'; profiStand = ohneZeit(JSON.stringify(SPx().P)); zuProfi();
  }
  function zuProfi() {
    gesangZu(); vorStop();
    S.vonEinfach = true; S.modus = 'profi'; merken(); sicht(false);
    const SP = SPx(); if (SP && SP.renderPanel) { SP.showTab(SP.tab || 'auto'); requestAnimationFrame(() => { if (SP.player && SP.player.resize) SP.player.resize(); if (SP.timeline && SP.timeline.resize) SP.timeline.resize(); }); }
  }
  function zuEinfach() {
    S.modus = 'einfach'; merken();
    const SP = SPx();
    // Dort von Hand geschnitten: Liefe die Automatik noch einmal, wäre das weg. „Neu berechnen“ schreibt dann nur noch die Datei (E7)
    if (profiStand && SP && SP.P && profiStand !== ohneZeit(JSON.stringify(SP.P))) S.offen = ''; profiStand = '';
    if (SP && SP.player) SP.player.pause();
    const E = SP && SP.exportState, own = SP && SP.P && SP.P.takes.length && !SP.P.demo;
    S.screen = E && E.res && S.bericht && S.projekt === SP.P.id ? 'fertig' : own || videoLaedt() ? 'stil' : 'start'; S.stack = S.screen === 'start' ? [] : ['start'];
    sicht(true); render(true);
  }

  /* ---------- Profi-Werkzeuge: Gruppen, Unterreiter, Erklärungen ---------- */
  const GRUPPEN = [
    { id: 'auto', label: 'Automatik', icon: 'auto', tabs: ['auto'] },
    { id: 'schneiden', label: 'Schneiden', icon: 'schnitt', tabs: ['material', 'schnitt', 'transkript'] },
    { id: 'text', label: 'Text', icon: 'text', tabs: ['text', 'marke'] },
    { id: 'bild', label: 'Bild', icon: 'bild', tabs: ['bilder', 'farbe', 'bild'] },
    { id: 'ton', label: 'Ton', icon: 'ton', tabs: ['ton', 'stimmen'] },
    { id: 'pruefen', label: 'Prüfen', icon: 'kontrolle', tabs: ['kontrolle', 'export'] }
  ];
  const UNTER = { bild: 'Bewegung', transkript: 'Mitschrift' };
  const zuletzt = {};
  const gruppeVon = t => GRUPPEN.find(g => g.tabs.includes(t));
  const offen = new Set();
  const erkl = () => window.SP_ERKL || { seite: {}, bereich: {} };
  const textFuer = (tab, title) => { const E = erkl(); return E.bereich[tab + '|' + title] || E.bereich[title] || ''; };
  // Seltenes beginnt zugeklappt (nur solange nichts gemerkt ist)
  const SELTEN = new Set(['Messbilder', 'LUT', 'Quelle in Sekunden', 'Wörterbuch', 'Eigene Vorlagen', 'Kontaktbogen', 'Untertitel-Datei', 'Platz auf der Zeit', 'Bildaufteilung', 'In Ordnung', 'Anregungen', 'Projekte auf diesem Gerät']);

  window.SPAppUI = Object.freeze({
    // Aufgerufen von der Seite beim Bauen der Leiste: sechs Gruppen statt 14 Reitern
    rail(nav, SP, h) {
      for (const g of GRUPPEN) nav.append(h('button', { type: 'button', data: { tab: g.tabs[0], tabs: g.tabs.join(' '), gruppe: g.id }, title: g.label, onclick: () => SP.showTab(zuletzt[g.id] && g.tabs.includes(zuletzt[g.id]) ? zuletzt[g.id] : g.tabs[0]) }, SP.icon(g.icon, 20), g.label));
    }
  });

  function hilfeKnopf(SP, id, name) {
    const an = offen.has(id);
    return SP.h('button', { type: 'button', class: 'ib ef-frage', 'aria-label': `Was ist „${name}“?`, title: 'Erklärung', 'aria-expanded': String(an), 'aria-pressed': String(an), onclick: e => { e.stopPropagation(); if (an) offen.delete(id); else offen.add(id); SP.renderPanel(); } }, icon('frage', 20, 1.8));
  }
  const hilfeBox = (SP, text) => SP.h('div', { class: 'ef-erkl', role: 'note' }, text);

  function profiHaken(SP) {
    const U = SP.ui, h = SP.h;
    // Kopf der Werkzeug-Seite: Unterreiter der Gruppe, Titel mit „?“
    SP.panelTop = p => {
      const g = gruppeVon(SP.tab), out = [], text = erkl().seite[SP.tab], id = 'seite:' + SP.tab;
      if (g && g.tabs.length > 1) out.push(h('div', { class: 'ef-unter', role: 'tablist', 'aria-label': g.label }, g.tabs.filter(t => SP.panels[t]).map(t => h('button', { type: 'button', role: 'tab', 'aria-selected': String(t === SP.tab), onclick: () => SP.showTab(t) }, UNTER[t] || SP.panels[t].label))));
      out.push(h('div', { class: 'ph' }, h('div', { class: 'ef-ph-t' }, h('h2', null, p.title || p.label), text ? hilfeKnopf(SP, id, p.title || p.label) : null), p.head ? p.head() : null));
      if (text && offen.has(id)) out.push(hilfeBox(SP, text));
      return out;
    };
    // Benannte Bereiche: „?“ im Kopf, Erklärung darunter
    const sec0 = U.sec;
    U.sec = (title, ...kids) => {
      if (title && SELTEN.has(title)) { const key = 'sec-' + SP.plain(title); if (SP.mem(key) === null) SP.keep(key, '1'); }
      const s = sec0(title, ...kids); if (!title) return s;
      const text = textFuer(SP.tab, title), h3 = s.firstChild; if (!text || !h3) return s;
      const id = 'bereich:' + SP.tab + ':' + title;
      h3.classList.add('ef-mitfrage'); h3.append(hilfeKnopf(SP, id, title));
      if (offen.has(id)) h3.after(hilfeBox(SP, text));
      return s;
    };
    SP.on('tab', t => { const g = gruppeVon(t); if (g) zuletzt[g.id] = t; });
    // Zurück in den einfachen Modus: oben links
    const top = D.getElementById('top');
    if (top && !D.getElementById('b-einfach')) top.insertBefore(h('button', { type: 'button', class: 'btn', id: 'b-einfach', title: 'Zurück zum einfachen Modus', onclick: () => zuEinfach() }, icon('links', 18, 2.2), 'Einfach'), top.firstChild);
  }

  /* ---------- Anschluss an die Seite ---------- */
  const hook = () => {
    const SP = window.SP; if (!SP || hook.done) return; hook.done = true;
    // Wie viel rausschneiden: die Automatik schneidet mit den Werten des Stils, hier gestreckt oder gestaucht
    SP.styleFor = opt => { const X = SP.auto, st = X.STYLES[opt.style] || X.STYLES.kino, m = MENGE[opt.menge]; return m ? { ...st, cut: { min: +(st.cut.min * m.min).toFixed(3), air: +(st.cut.air * m.air).toFixed(3) } } : st; };
    profiHaken(SP);
    // Meldungen der Seite im einfachen Modus ohne Fachwörter
    const t0 = SP.toast, TOAST = [[/^Export abgebrochen\.$/, 'Abgebrochen.'], [/^Automatik abgebrochen\.$/, 'Abgebrochen.'], [/^Der Export hat nicht geklappt\.$/, 'Das Video ließ sich nicht fertig machen. Versuch es noch einmal.']];
    let last = '', lastAt = 0;
    SP.toast = function (msg, o) {
      if (!root.hidden && typeof msg === 'string') { for (const [re, to] of TOAST) if (re.test(msg)) { msg = to; break; } if (msg === last && Date.now() - lastAt < 2000) return; last = msg; lastAt = Date.now(); }
      if (o && o.kind === 'fehler' && !vorn()) { wennVorn(() => setTimeout(() => t0.call(SP, msg, o), 500)); return; }      // sieben Sekunden auf einem gesperrten Handy liest niemand
      return t0.call(this, msg, o);
    };
    SP.einfach = Object.freeze({
      // Zurück-Taste des Handys: einen Bildschirm zurück, aus den Profi-Werkzeugen in den einfachen Modus
      // Wer die Profi-Werkzeuge direkt geöffnet hat (gemerkt), verlässt mit Zurück die App wie bisher
      zurueck() { if (root.hidden) { if (!S.vonEinfach) return false; zuEinfach(); return true; } if (S.screen === 'arbeit') return false; return back(); },
      // Läuft im einfachen Modus gerade ein Vorgang („Los geht’s“ bis fertig)? Fortschritt 0 bis 1 und Schritt in Worten
      // Für die Messung (tools/smoke/clips.mjs)
      stellen: () => (S.lang && S.lang.C ? S.lang.C.map(c => ({ a: c.a, b: c.b, an: !!c.an, grund: c.grund, thema: c.thema || '' })) : null), serie: () => (S.serie ? S.serie.L.filter(c => c.res).map(c => { const Q = JSON.parse(c.projekt); return { name: c.name, blob: c.res.blob, dur: c.dur, woerter: Object.values(Q.words || {}).reduce((n, w) => n + w.length, 0), musik: Q.music && Q.assets[Q.music.asset] ? Q.assets[Q.music.asset].name : '', bilder: Object.values(Q.assets).filter(a => a.kind === 'image').map(a => a.name) }; }) : null),
      arbeit: () => { if (S.lang && S.lang.halt) return { p: S.lang.p || 0, text: 'Langes Video wird durchgehört' }; const f = fortschritt(); return f ? { p: f.p, text: S.work.wartet ? 'Öffne die App, dann geht es weiter' : f.schritt } : null; },
      an: () => !root.hidden, zeigen: zuEinfach, profi: zuProfi,
      // Eine Aufnahme von „Jetzt filmen“ wartet (app/bridge.js): Der Startbildschirm bietet sie an
      aufnahmeDa() { if (!root.hidden && S.screen === 'start') render(); },
      // Wird gerade ein Video gelesen? Anteil 0 bis 1, sonst null (für die Benachrichtigung, app/hintergrund.js)
      gesichert: () => !!S.gespeichert && !(S.serie && S.serie.L.some(c => c.res && !c.gespeichert)),
      laden: () => (videoLaedt() ? ladeP : null), bildschirm: () => S.screen, laedt: videoLaedt, zustand: () => ({ screen: S.screen, stil: S.stil, menge: S.menge, schrift: S.schrift, musik: S.musik, regie: S.regie, bild: S.bild, gesang: S.gesang, art: S.art, stack: S.stack.slice(), zurueck: S.zurueck.length, raus: S.raus.length, reiter: S.reiter, offen: S.offen, lage: S.lage, nah: S.nah, rauschen: S.rauschen, gesehen: S.gesehen.length }),
      // Ändern: Bereich wählen, die Sätze und die offenen Rückfragen der Regie (tools/smoke/aendern.mjs)
      reiter: k => reiterWahl(k), stuecke: () => stuecke().map(x => ({ key: stKey(x), text: x.text, drin: x.drin, art: x.art, s: x.s, e: x.e, t: x.t || 0 })), fragen: () => fragenOffen().map(e => ({ key: e.key, status: e.status, said: e.said, von: e.von, bis: e.bis }))
    });
    // Fortschritt des Lesens zeigen: höchstens alle 120 ms (gedrosselt, nicht aufgeschoben: bei dichten Meldungen käme
    // sonst nie eine an), auch am Start, und nie mitten in einem Tippen (der Knopf unter dem Finger bliebe sonst stumm)
    let tm = 0, unten = 0, offen = false;
    const neu = () => {
      if (root.hidden || (S.screen !== 'stil' && S.screen !== 'start')) return; if (unten && performance.now() - unten < 4000) { offen = true; return; }
      if (root.querySelector('.ef-alt')) { bald(); return; }      // eine Blende läuft: erst danach
      // Es hat sich nichts geändert, was hier zu sehen ist (oder nur der Ladefortschritt): Der Bildschirm bleibt stehen
      if (gezeigt && gezeigt === kennung()) { const z = root.querySelector(S.screen === 'stil' ? '.ef-mittel-t > span' : '#ef-weiter .ef-zeile-t > span + span'), t = S.screen === 'stil' ? ladeTitel() : ladeZeile(); if (z && t && z.textContent !== t) z.textContent = t; if (S.screen === 'stil') { stilHolen(); vorBald(); } return; }
      render();
    };
    const bald = () => { if (!tm) tm = setTimeout(() => { tm = 0; neu(); }, 120); };
    root.addEventListener('pointerdown', () => { unten = performance.now(); }, true);
    // erst kurz nach dem Loslassen wieder auffrischen: Der Klick kommt nach dem Loslassen, der Knopf muss dann noch da sein
    const los = () => setTimeout(() => { unten = 0; if (offen) { offen = false; bald(); } }, 60);
    addEventListener('pointerup', los, true); addEventListener('pointercancel', los, true); addEventListener('blur', los);
    const VIDEO = /\.(mp4|mov|m4v|webm|mkv|3gp|avi)$/i;
    SP.on('import', j => {
      if (j.done) liest.delete(j.id); else if (liest.has(j.id) || VIDEO.test(j.name || '') || (S.waehlt && !['nr', 'vox', 'multi'].includes(j.id))) liest.set(j.id, Math.max(0, Math.min(1, j.p || 0)));
      ladeP = liest.size ? Math.min(...liest.values()) : j.done ? 1 : ladeP;
      bald();
    });
    SP.on('asset', bald); SP.on('thumb', bald);
    // „Rückgängig“ in der Meldung „Die Musik wurde ersetzt.“ ändert das Projekt, ohne etwas zu laden: Der Knopf soll folgen (M5)
    SP.on('change', ({ live } = {}) => { if (!live && S.screen === 'stil') bald(); });
    SP.on('exported', () => { S.gespeichert = null; setTimeout(inertNow, 0); });      // gesichert war das Video davor
    SP.on('leave', () => setTimeout(() => { if (!root.hidden && !S.work && ['fertig', 'aendern', 'raus', 'woerter', 'bild', 'gesang'].includes(S.screen)) render(true); }, 0));
    if (SP.renderPanel) SP.renderPanel();
    inertNow();
    SP.whenReady.then(() => { if (!root.hidden && S.screen === 'start') render(); });
  };
  // Tastenkürzel der Profi-Ansicht (Leertaste spielt ab, Strg+Z …) gelten nicht, solange der einfache Modus offen ist
  addEventListener('keydown', e => { if (!root.hidden && e.key !== 'Escape' && !(e.target && e.target.closest && e.target.closest('.ask, .menu'))) e.stopPropagation(); }, true);
  render(true); rand();
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', hook); else hook();

  /* ---------- Aussehen ---------- */
  // Nach dem Stil der Seite (der steht im body), damit gleich starke Regeln hier gewinnen
  D.body.append(el('style', { id: 'ef-css' }, `
/* Zwei Lagen: das Bild (.ef-buehne) und davor mattes Glas (.ef-glas, app/mattscheibe.js). Auf dem Glas gibt es Weiß in drei
   Stärken (--k1 Karte, --k2 Knopf, --k3 gewählt) und Gelb für das eine Wichtige: den Hauptknopf, die Auswahl, den Fortschritt.
   Die Regeln dazu stehen in docs/ABNAHME.md (GS1 bis GS27). Kurz: Schrift links, keine Linien, keine Verläufe, eine Kartenart.
   Ecken: 32 (Blatt), 16 (Karte, Knopf, Feld), 12 (in einer Karte), rund. Abstände: 4, 8, 12, 16, 24. */
:root { --ro: env(safe-area-inset-top, 0px); --ru: env(safe-area-inset-bottom, 0px); }
#einfach { --t1: #fff; --t2: #e4e6e9; --t3: #cdd0d5; --k1: rgba(255,255,255,.07); --k2: rgba(255,255,255,.12); --k3: rgba(255,255,255,.2); --m: 10px; --p: 16px; --b2: rgba(255,255,255,.08); --li2: rgba(255,255,255,.3); position: fixed; inset: 0; z-index: 60; overflow: hidden; background: #151617; color: var(--t1); font: 400 16px/1.4 var(--f); -webkit-tap-highlight-color: transparent; }
#einfach button { cursor: pointer; color: inherit; } #einfach button:disabled { cursor: default; }
#einfach :focus-visible { outline: 2.5px solid #fff; outline-offset: 2px; }
.ef-i { flex: none; display: inline-grid; }
#einfach .ef-nur-vorlesen { position: absolute; margin: 0; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
/* Abgeschnitten wird mit „clip“, nicht mit „hidden“: Eine Fläche mit „hidden“ lässt sich vom Browser noch verschieben (wenn ein Feld
   den Fokus bekommt oder etwas in den Blick gerollt wird), und dann stand der Inhalt des Blatts zehn Punkte neben seinem Glas */
.ef-s { position: absolute; inset: 0; overflow: hidden; overflow: clip; }
/* Die Bühne */
.ef-buehne { position: absolute; inset: 0; overflow: hidden; overflow: clip; }
.ef-dunkel { position: absolute; inset: 0; background: rgba(0,0,0,.3); }
.ef-bildfl { position: absolute; top: 0; left: 50%; width: min(100%, 480px); transform: translateX(calc(-50% + var(--zug, 0px))); overflow: hidden; overflow: clip; }
.ef-bildfl > canvas, .ef-bildfl > video { position: absolute; inset: 0; display: block; width: 100%; height: 100%; object-fit: cover; }
.ef-alt { pointer-events: none; } .ef-bildfl > .ef-grob { filter: blur(12px) saturate(1.1); transform: scale(1.08); }
.ef-bildfl > .ef-saum { inset: auto 0 0; z-index: 2; height: auto; pointer-events: none; }
.ef-kante { position: absolute; top: 0; left: -1.5px; width: 3px; height: 100%; background: #fff; pointer-events: none; } .ef-kante.gelb { background: var(--gelb); }
/* Mattes Glas: das weiche Bild (.ef-frost), darüber ein Hauch Korn und die Kante, an der sich oben das Licht fängt, dann der Inhalt */
.ef-frost { position: absolute; z-index: 0; display: block; max-width: none; pointer-events: none; } .ef-frost.ef-grund { inset: 0; width: 100%; height: 100%; }
.ef-glas { position: relative; isolation: isolate; overflow: hidden; overflow: clip; background: #2b2d2f; } :where(.ef-glas) { min-width: 0; min-height: 0; }
.ef-glas::after { content: ''; position: absolute; inset: 0; z-index: 0; border-radius: inherit; background: var(--korn, none); box-shadow: inset 0 1px 0 rgba(255,255,255,.34), inset 0 0 0 1px rgba(255,255,255,.13); pointer-events: none; }
.ef-glas > :not(.ef-frost) { position: relative; z-index: 1; }
@media (prefers-reduced-transparency: reduce) { .ef-glas > .ef-frost { display: none; } }
/* Oben schweben Zurück und Titel */
.ef-kopf { display: flex; align-items: center; gap: 8px; min-height: 48px; }
.ef-oben { position: absolute; z-index: 3; top: calc(var(--ro) + var(--m)); left: max(var(--m), calc(50% - 230px)); right: max(var(--m), calc(50% - 230px)); }
.ef-weit { flex: 1 1 0; min-width: 0; }
.ef-schild { box-sizing: border-box; min-width: 0; min-height: 48px; margin: 0; padding: 0 18px; border: 0; border-radius: 24px; display: flex; align-items: center; font: 500 15px/20px var(--f); }
.ef-schild > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-variant-numeric: tabular-nums; }
/* Das Blatt unten: eine Scheibe, die vor dem Bild schwebt, mit überall demselben Abstand zum Rand. Ihre Ecken und die der Knöpfe
   haben denselben Mittelpunkt (32 = 16 Abstand + 16). Nur der Teil in der Mitte rollt, der Hauptknopf bleibt stehen */
.ef-vorn { position: absolute; z-index: 2; left: var(--m); right: var(--m); bottom: calc(var(--ru) + var(--m)); max-height: calc(100% - var(--ro) - var(--ru) - var(--m) - 70px); display: flex; flex-direction: column; align-items: center; pointer-events: none; } .ef-vorn > * { pointer-events: auto; }
.ef-blatt { box-sizing: border-box; flex: 0 1 auto; width: 100%; max-width: 480px; min-height: 0; display: flex; flex-direction: column; border-radius: 32px; box-shadow: 0 12px 36px rgba(0,0,0,.26); }
.ef-voll .ef-vorn { max-height: calc(100% - var(--ro) - var(--ru) - var(--m) - 36px); }
.ef-blatt.ef-waechst { flex: none; } .ef-waechst .ef-rolle { overflow: hidden; }
.ef-blatt > .ef-kopf { flex: none; gap: 2px; padding: 10px var(--p) 0 6px; }
.ef-rolle { flex: 0 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: none; display: flex; flex-direction: column; gap: 16px; padding: 20px var(--p) 4px; } .ef-rolle > * { flex: none; } .ef-rolle.ef-zug { transition: none; }
.ef-voll .ef-rolle { padding-top: 10px; padding-bottom: 20px; -webkit-mask: var(--ef-aus); mask: var(--ef-aus); --ef-aus: linear-gradient(transparent, #000 10px calc(100% - 20px), transparent); }
.ef-fuss { flex: none; display: flex; flex-direction: column; gap: 8px; padding: 12px var(--p) var(--p); }
/* Schrift */
.ef-h1 { margin: 0; font: 600 clamp(23px, 6.6vw, 27px)/1.18 var(--f); letter-spacing: -.012em; outline: none; } #einfach .ef-h1:focus-visible { outline: none; } .ef-h1.klein { flex: 1; min-width: 0; font-size: 20px; line-height: 26px; letter-spacing: -.005em; }
.ef-lead { margin: 0; font-size: 16px; line-height: 23px; color: var(--t2); text-wrap: pretty; } .ef-lead.klein { font-size: 15px; line-height: 21px; }
.ef-h1 + .ef-lead, .ef-h1 + .ef-stil-hin, .ef-fertig-t + .ef-summe, .ef-h1 + .ef-summe { margin-top: -8px; }
.ef-klein-t { font-size: 13px; line-height: 18px; color: var(--t2); }
.ef-hinweis { margin: 0; font-size: 14px; line-height: 20px; color: var(--t2); text-wrap: pretty; } .ef-hinweis.fehler { color: #ffc9bd; }
/* Knöpfe */
.ef-btn { box-sizing: border-box; width: 100%; min-height: 56px; padding: 0 16px; border: 0; border-radius: 16px; background: var(--k2); display: flex; align-items: center; justify-content: center; gap: 8px; font: 600 16px/1.2 var(--f); text-align: center; }
#einfach .ef-btn.primary { min-height: 58px; background: var(--gelb); color: #0d0d0e; font-size: 17px; }
#einfach .ef-btn.link { min-height: 48px; background: none; color: var(--t2); font: 500 15px/1.2 var(--f); }
.ef-btn:disabled { opacity: .55; } .ef-btn.gesichert:disabled { opacity: 1; }
.ef-links { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; margin: -4px 0; }
.ef-ib { width: 48px; height: 48px; flex: none; padding: 0; border: 0; border-radius: 50%; background: none; display: grid; place-items: center; } .ef-ib.ef-glas { background: #2b2d2f; }
.ef-klein { box-sizing: border-box; min-height: 48px; min-width: 48px; padding: 0 16px; flex: none; border: 0; border-radius: 16px; background: var(--k2); font: 500 15px/1.1 var(--f); display: inline-flex; align-items: center; justify-content: center; gap: 8px; } .ef-klein.links { align-self: flex-start; margin-top: 8px; } .ef-klein:disabled { opacity: .55; } .ef-klein.ohne-rand { background: none; color: var(--t2); padding: 0 8px; }
/* Die eine Kartenart */
.ef-karte, .ef-mehr { border-radius: 16px; background: var(--k1); }
.ef-mehr { box-sizing: border-box; width: 100%; min-height: 64px; padding: 12px 12px 12px 16px; border: 0; display: flex; align-items: center; gap: 12px; text-align: left; } .ef-mehr > .ef-i:last-child { color: var(--t2); }
.ef-zeile-t { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; text-align: left; } .ef-zeile-t > span:first-child { font: 600 16px/21px var(--f); } .ef-zeile-t > span + span { font-size: 14px; line-height: 19px; font-weight: 400; color: var(--t2); text-wrap: pretty; }
.ef-mehrliste { list-style: none; margin: 0; padding: 4px 0; } .ef-mehrliste .ef-mehr { background: none; }
/* Kleine Bilder: überall derselbe Zuschnitt */
.ef-weiter-d, .ef-folge-d, .ef-bildnr-d { flex: none; width: 36px; height: 48px; border-radius: 8px; background: var(--k2); }
/* Vor dem Filmen */
.ef-filmtipps { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 16px; } .ef-filmtipps li { display: flex; align-items: flex-start; gap: 12px; } .ef-filmtipps b { display: block; font: 600 16px/21px var(--f); } .ef-filmtipps div span { display: block; font-size: 15px; line-height: 21px; color: var(--t2); text-wrap: pretty; }
/* Stil */
.ef-vor > #ef-stil-vor { opacity: 0; } .ef-vor.da > #ef-stil-vor { opacity: 1; }
.ef-vor { touch-action: pan-y; }
.ef-stil-hin { margin: 0; font-size: 15px; line-height: 21px; color: var(--t2); }
.ef-stile { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.ef-stil { min-height: 48px; padding: 0; border: 0; background: none; display: flex; flex-direction: column; align-items: stretch; gap: 8px; text-align: left; border-radius: 16px; } .ef-stil b { font: 500 14px/18px var(--f); color: var(--t2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ef-stil-b { position: relative; display: block; aspect-ratio: 4 / 3; border-radius: 16px; overflow: hidden; background: var(--k1); }
.ef-stil-b canvas { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; } .ef-stil-b canvas.da { opacity: 1; }
.ef-stil-b::after { content: ''; position: absolute; inset: 0; border-radius: inherit; box-shadow: inset 0 0 0 0 var(--gelb); } .ef-stil[aria-checked="true"] .ef-stil-b::after { box-shadow: inset 0 0 0 3px var(--gelb); } .ef-stil[aria-checked="true"] b { color: #fff; font-weight: 600; }
.ef-mini { position: absolute; left: 50%; top: 50%; display: block; width: 64px; height: 114px; margin: -46px 0 0 -32px; transform: scale(1.4); overflow: hidden; }
.ef-wahlen { display: flex; flex-wrap: wrap; gap: 8px; } .ef-wahlen .ef-klein { min-width: 0; padding: 0 12px; gap: 6px; }
/* Schmale Handys (360 Punkte): Musik, Bilder und Sprache bleiben in einer Zeile, auch mit „12 Bilder“ (M5) */
@media (max-width: 374px) { .ef-wahlen .ef-klein { padding: 0 10px; gap: 4px; } }
.ef-bildnr { display: flex; gap: 4px; overflow-x: auto; margin: -4px 0 -4px -6px; } .ef-dabei { flex: none; min-width: 52px; padding: 6px 6px 2px; border: 0; background: none; border-radius: 12px; display: flex; flex-direction: column; align-items: center; gap: 4px; font: 400 13px/17px var(--f); color: var(--t2); }
.ef-dabei-b { position: relative; width: 36px; height: 48px; border-radius: 8px; background: var(--k2); display: grid; place-items: center; color: #fff; } .ef-dabei-x { position: absolute; top: -6px; right: -8px; width: 20px; height: 20px; border-radius: 50%; background: rgba(20,21,22,.92); box-shadow: 0 0 0 1px rgba(255,255,255,.28); display: grid; place-items: center; color: #fff; }
.ef-bildnr-h { margin: -6px 0 -2px; }
/* Deine Bilder: Stichwort und Quelle */
.ef-b-liste { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 12px; } .ef-b-karte { scroll-margin-top: 12px; padding: 10px 12px 12px 12px; display: flex; flex-direction: column; gap: 8px; }
.ef-b-kopf { display: flex; align-items: center; gap: 12px; } .ef-b-kopf b { flex: 1; font: 600 16px/21px var(--f); } .ef-b-d { flex: none; width: 48px; height: 48px; border-radius: 10px; background: var(--k2); }
.ef-b-feld { display: flex; align-items: center; gap: 10px; margin: 0; } .ef-b-feld label { flex: none; width: 74px; font: 400 15px/20px var(--f); color: var(--t2); } .ef-b-karte > .ef-klein-t { margin: -2px 0 0 84px; }
/* Reihenfolge mehrerer Videos */
.ef-folge { padding: 14px 6px 6px 16px; } .ef-folge h2, .ef-abschnitt h2, .ef-gs-an h2, .ef-regie h2 { margin: 0; font: 600 16px/21px var(--f); } .ef-folge p { margin: 2px 10px 6px 0; font-size: 14px; line-height: 20px; color: var(--t2); }
.ef-folge ol { list-style: none; margin: 0; padding: 0; } .ef-folge-e { display: flex; align-items: center; gap: 4px; min-height: 60px; }
.ef-folge-nr { flex: none; width: 18px; font: 600 15px/20px var(--f); color: var(--t2); font-variant-numeric: tabular-nums; }
.ef-folge-t { flex: 1; min-width: 0; margin-left: 6px; display: flex; flex-direction: column; } .ef-folge-t b { font: 500 15px/19px var(--f); overflow: hidden; overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; } .ef-folge-t small { font-size: 13px; line-height: 18px; color: var(--t2); }
.ef-folge .ef-ib[disabled] { opacity: .3; }
/* Auswahl aus einer Liste (Sprache, Ton am Schnitt) */
.ef-wahl { padding: 4px 0; display: flex; flex-direction: column; } .ef-wahl button { min-height: 54px; padding: 8px 16px; border: 0; background: none; display: flex; align-items: center; justify-content: space-between; gap: 12px; font: 500 16px/1.25 var(--f); text-align: left; } .ef-wahl button[aria-checked="true"] { font-weight: 600; } .ef-wahl button > .ef-i { color: var(--gelb); }
.ef-seg { --i: 0; --n: 3; position: relative; isolation: isolate; margin-top: 8px; padding: 4px; border-radius: 16px; background: rgba(0,0,0,.24); display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); } .ef-seg button { min-height: 48px; padding: 0 4px; border: 0; border-radius: 12px; background: none; font: 500 15px/1.1 var(--f); } .ef-seg button:is([aria-pressed="true"], [aria-checked="true"]) { font-weight: 600; } .ef-chips button { font-size: 14px; }
.ef-seg:has(> :last-child:nth-child(2)) { --n: 2; } .ef-seg:has(> :last-child:nth-child(4)) { --n: 4; } .ef-seg:has(> :nth-child(2):is([aria-pressed="true"], [aria-checked="true"])) { --i: 1; } .ef-seg:has(> :nth-child(3):is([aria-pressed="true"], [aria-checked="true"])) { --i: 2; } .ef-seg:has(> :nth-child(4):is([aria-pressed="true"], [aria-checked="true"])) { --i: 3; }
.ef-seg::before { content: ''; position: absolute; z-index: -1; left: 4px; top: 4px; bottom: 4px; width: calc((100% - 8px) / var(--n)); border-radius: 12px; background: var(--k3); transform: translateX(calc(var(--i) * 100%)); }
/* Während gerechnet wird */
.ef-arbeit-t, .ef-fertig-t { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; column-gap: 12px; }
.ef-prozent, .ef-zeiten { margin: 0; font: 600 25px/1.18 var(--fc); font-variant-numeric: tabular-nums; }
.ef-balken { height: 6px; border-radius: 3px; background: var(--k3); overflow: hidden; } .ef-balken i { display: block; width: 0; height: 100%; border-radius: 3px; background: var(--gelb); transition: width .25s linear; }
/* Die Schritte: Es steht da, was gerade geschieht; fünf Punkte zeigen, wie weit es ist */
.ef-schritte { position: relative; list-style: none; margin: 0; padding: 0; min-height: 22px; display: flex; align-items: center; justify-content: flex-end; gap: 6px; }
.ef-punkt { display: none; }      /* wie weit es ist, sagen Zahl und Balken; rechts steht, wie lange noch */
.ef-schritte::after { content: attr(data-noch); font: 500 15px/22px var(--f); color: var(--t2); font-variant-numeric: tabular-nums; }
.ef-schritte[data-noch]:not([data-noch=""]) li > span:last-child { right: 164px; } .ef-schritte li > span:last-child { position: absolute; left: 0; right: 0; top: 0; font: 600 15px/22px var(--f); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; opacity: 0; } .ef-schritte li.jetzt > span:last-child { opacity: 1; }
.ef-tipp { box-sizing: border-box; margin: 0; padding: 12px 16px; border-radius: 16px; background: var(--k1); display: flex; flex-direction: column; gap: 1px; font-size: 15px; line-height: 21px; color: var(--t2); } .ef-tipp[hidden] { display: none; } .ef-tipp b { font: 600 15px/21px var(--f); color: #fff; }
/* Fertig */
.ef-play { position: absolute; z-index: 2; left: 50%; top: var(--mitte, 50%); width: 72px; height: 72px; margin: -36px 0 0 -36px; padding: 0; border: 0; border-radius: 50%; display: grid; place-items: center; transition: opacity .3s; } #einfach .ef-play > .ef-i { grid-area: 1 / 1; } .ef-play.leise { opacity: 0; }
/* Solange der Clip läuft, liegt nichts über ihm; ein Tipp auf das Bild hält an und holt alles zurück */
.ef-b-fertig .ef-oben { transition: opacity .3s, visibility 0s; } .ef-laeuft .ef-oben { opacity: 0; visibility: hidden; transition: opacity .3s, visibility 0s .3s; }
.ef-zeiten { display: inline-flex; align-items: center; gap: 6px; } .ef-zeiten .vorher, .ef-zeiten .ef-i { color: var(--t3); }
.ef-summe { margin: 0; font-size: 15px; line-height: 21px; color: var(--t2); text-wrap: pretty; }
.ef-taten { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 8px; } .ef-taten.dran { grid-template-columns: 74px minmax(0, 1fr) 74px; } .ef-taten:has(> :last-child:nth-child(2)) { grid-template-columns: minmax(0, 1fr) auto; } .ef-taten .ef-btn { min-height: 60px; } .ef-taten .hoch { width: 74px; padding: 0 4px; flex-direction: column; gap: 4px; font: 600 13px/16px var(--f); } #einfach .ef-taten .hoch.primary { min-height: 60px; font-size: 13px; }
/* Profi-Werkzeuge im selben Glas (Handy): Farben, Ecken und Abstände wie im einfachen Weg */
#pg-grund { position: fixed; inset: 0; z-index: -1; overflow: hidden; background: #131416; } #pg-grund > canvas { position: absolute; }
@media (max-width: 899px), (pointer: coarse) {
  html:not(.ef-an) body { background: transparent; } html:not(.ef-an) #app { --t1: #fff; --t2: #e4e6e9; --t3: #cdd0d5; --b0: rgba(0,0,0,.26); --b1: transparent; --b2: transparent; --b3: rgba(255,255,255,.08); --b4: rgba(255,255,255,.13); --b5: rgba(255,255,255,.2); --li: transparent; --li2: transparent; --r: 12px; }
  html:not(.ef-an) #top, html:not(.ef-an) #transport, html:not(.ef-an) #time, html:not(.ef-an) #tl-tools, html:not(.ef-an) #viewbar { border-color: transparent; } html:not(.ef-an) #stage { background: transparent; } html:not(.ef-an) #cv { box-shadow: 0 10px 34px rgba(0,0,0,.34); border-radius: 16px; }
  html:not(.ef-an) #panel, html:not(.ef-an) #rail { margin: 0 10px; border: 0; border-radius: 26px; background: rgba(255,255,255,.055); box-shadow: inset 0 1px 0 rgba(255,255,255,.3), inset 0 0 0 1px rgba(255,255,255,.11); } html:not(.ef-an) #rail { margin: 8px 10px calc(10px + env(safe-area-inset-bottom, 0px)); padding: 6px; } html:not(.ef-an) #rail button { border-radius: 20px; }
  html:not(.ef-an) #panel .ph { position: static; background: none; border-bottom: 0; } html:not(.ef-an) #time canvas { opacity: .84; } html:not(.ef-an) #app .btn:not(.primary):not(.leicht):not(.rot) { background: rgba(255,255,255,.12); }
  html:not(.ef-an) #app .segc, html:not(.ef-an) #app .btn { border-radius: 16px; } html:not(.ef-an) #app .segc button { border-radius: 12px; } html:not(.ef-an) #app .segc button[aria-pressed="true"] { background: rgba(255,255,255,.2); } html:not(.ef-an) .ib.play { background: rgba(255,255,255,.16); color: #fff; border-radius: 50%; width: 46px; height: 46px; }
}
/* Aus einem langen Video kurze Clips */
.ef-stellen { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; } .ef-b-stellen .ef-vorn { max-height: min(56%, calc(100% - var(--ro) - var(--ru) - var(--m) - 200px)); } .ef-b-stellen .ef-klein { align-self: flex-start; }
.ef-stelle { border-radius: 16px; background: var(--k1); } .ef-stelle.auf { background: var(--k2); } .ef-stelle.auf small, .ef-stelle.auf .ef-stelle-r span { color: #fff; } .ef-stelle-z { display: flex; align-items: center; } #einfach .ef-stelle-an[aria-checked="true"] { color: var(--gelb); }
#einfach .ef-stelle-t { flex: 1; min-width: 0; min-height: 60px; padding: 10px 4px 10px 16px; display: flex; flex-direction: column; justify-content: center; align-items: flex-start; gap: 1px; background: none; border: 0; color: inherit; text-align: left; font: inherit; } .ef-stelle-t b { font: 600 16px/21px var(--f); } .ef-stelle-t small { font-size: 14px; line-height: 19px; color: var(--t2); }
.ef-stelle-r { display: flex; justify-content: space-between; padding: 0 4px 6px; } .ef-stelle-r > div { display: flex; align-items: center; } .ef-stelle-r span { font: 500 14px/20px var(--f); }
.ef-reihe { display: flex; gap: 8px; overflow-x: auto; margin: 0 calc(-1 * var(--p)); padding: 2px var(--p); scrollbar-width: none; } #einfach .ef-clip { flex: none; position: relative; width: 66px; height: 104px; padding: 0; border: 0; border-radius: 12px; overflow: hidden; background: var(--k2); color: #fff; } .ef-clip img { width: 100%; height: 100%; object-fit: cover; display: block; } .ef-clip b { position: absolute; left: 0; right: 0; bottom: 0; padding: 2px 0 3px; background: rgba(0,0,0,.62); font: 600 13px/18px var(--f); } #einfach .ef-clip[aria-pressed="true"] { box-shadow: 0 0 0 3px var(--gelb); }
/* Etwas ändern */
.ef-gruppe { padding: 16px; display: flex; flex-direction: column; gap: 24px; } .ef-abschnitt { display: flex; flex-direction: column; } .ef-karte.ef-abschnitt { padding: 16px; } .ef-abschnitt p { margin: 2px 0 0; font-size: 14px; line-height: 20px; color: var(--t2); } .ef-abschnitt p.ef-name { color: #fff; overflow-wrap: anywhere; }
.ef-reihe { display: flex; align-items: flex-end; gap: 8px; } .ef-reihe .ef-seg { flex: 1; } .ef-weg { margin-bottom: 4px; }
/* Listen: Herausgeschnittenes, Ansagen, gemerkte Wörter */
.ef-liste { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; } .ef-liste li { padding: 12px 12px 12px 16px; border-radius: 16px; background: var(--k1); display: flex; align-items: center; gap: 12px; } .ef-karte .ef-liste { margin-top: 8px; gap: 4px; } .ef-karte .ef-liste li { padding: 0; background: none; }
.ef-liste-t { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; } .ef-liste q { font-size: 15px; line-height: 1.35; quotes: "„" "“"; overflow-wrap: anywhere; }
.ef-was { font-size: 14px; line-height: 19px; color: var(--t2); } .ef-was.offen { color: #ffdcd4; } .ef-was.neu { color: #fff; font-weight: 600; } .ef-ansagen li.vielleicht q, .ef-ansagen li.keine q, .ef-ansagen li.aus q { color: var(--t2); }
/* Regie per Ansage: die Karte */
.ef-regie { display: flex; flex-direction: column; gap: 16px; } .ef-regie section { padding: 16px; } .ef-regie h2 { margin-bottom: 8px; display: flex; align-items: center; gap: 8px; }
.ef-regie ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; } .ef-regie li { font-size: 16px; line-height: 24px; } .ef-regie q { quotes: "„" "“"; } .ef-regie section p { margin: 8px 0 0; font-size: 14px; line-height: 20px; color: var(--t2); }
/* Untertitel prüfen */
#einfach .ef-uzl { gap: 0; margin: -6px 0; } #einfach .ef-uzl li { padding: 0; border-radius: 0; background: none; } #einfach .ef-uzl li.offen { padding: 6px 0; } .ef-uzf { flex: 1; min-width: 0; display: flex; align-items: center; gap: 4px; margin: 0; }
.ef-uz { width: 100%; min-height: 52px; padding: 8px 0; border: 0; background: none; font: inherit; display: flex; align-items: center; gap: 12px; text-align: left; } .ef-uz .ef-klein-t { flex: none; min-width: 34px; font-variant-numeric: tabular-nums; } .ef-uz > .ef-i { color: var(--t3); } .ef-uz:disabled { opacity: .55; } .ef-uz-t { flex: 1; min-width: 0; font-size: 16px; line-height: 1.35; overflow-wrap: anywhere; }
#einfach .ef-eingabe { box-sizing: border-box; flex: 1; min-width: 0; height: 48px; min-height: 48px; margin: 0; padding: 8px 14px; border: 0; border-radius: 16px; background: rgba(0,0,0,.34); color: #fff; font: 400 17px/1.3 var(--f); box-shadow: inset 0 0 0 2px var(--gelb); } #einfach .ef-eingabe:focus { outline: 0; }
.ef-merkfrage { padding: 16px; display: flex; flex-direction: column; gap: 6px; } .ef-merkfrage p { margin: 0; font-size: 16px; line-height: 1.4; } .ef-merkfrage .ef-reihe { margin-top: 6px; }
/* Gesang stimmen: Bild der Tonhöhe, Abspielen, Umschalter */
.ef-gs { position: relative; overflow: hidden; } .ef-gs-cv { display: block; width: 100%; height: 168px; }
.ef-gs-leg { display: flex; gap: 18px; margin: 0; padding: 2px 12px 12px 30px; font-size: 13px; line-height: 18px; color: var(--t2); } .ef-gs-leg i { display: inline-block; width: 18px; height: 3px; border-radius: 2px; margin-right: 6px; vertical-align: middle; background: #fff; } .ef-gs-leg i.g { background: var(--gelb); }
.ef-gs-warte { position: absolute; left: 12px; right: 12px; top: 70px; margin: 0; text-align: center; color: var(--t2); font-size: 15px; line-height: 20px; pointer-events: none; } .ef-gs-warte.unten { top: auto; bottom: 10px; left: auto; text-align: right; font-size: 13px; } .ef-gs-warte:empty { display: none; }
.ef-gs-hoer { display: flex; align-items: center; gap: 10px; } .ef-gs-hoer .ef-seg { flex: 1; margin-top: 0; } .ef-gs-hoer .ef-seg button:disabled { opacity: .55; }
.ef-gs-play { flex: none; width: 56px; height: 56px; padding: 0; border: 0; border-radius: 50%; background: var(--k3); display: grid; place-items: center; } .ef-gs-play > .ef-i { grid-area: 1 / 1; } .ef-gs-play:disabled { opacity: .5; }
.ef-gs-hin { margin: -6px 0 0; font-size: 14px; line-height: 19px; color: var(--t2); } .ef-gs-stelle { align-self: flex-start; } .ef-gs-stelle[hidden] { display: none; }
.ef-gs-text { margin: 0; min-height: 42px; font-size: 15px; line-height: 21px; color: var(--t2); } .ef-gs-text b { color: #fff; font-weight: 600; } .ef-gs-zahl { margin: 0; min-height: 40px; font-size: 14px; line-height: 20px; color: var(--t2); }
.ef-gs-an { padding: 16px; } .ef-gs-an p { margin: 4px 0 0; font-size: 15px; line-height: 21px; color: var(--t2); }
/* Regler */
.ef-bild > #ef-bild-vorschau { opacity: 0; } .ef-bild > #ef-bild-vorschau.da { opacity: 1; } .ef-bild-warte { margin: 0; color: var(--t2); font-size: 15px; line-height: 21px; }
.ef-wert { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; font: 500 16px/21px var(--f); } .ef-wert strong { font: 600 25px/1 var(--fc); font-variant-numeric: tabular-nums; }
#einfach input.ef-regler { display: block; width: 100%; height: 48px; margin: -10px 0 -12px; --a: 0%; --li2: rgba(255,255,255,.3); }
#einfach input.ef-regler::-webkit-slider-runnable-track { height: 6px; border-radius: 3px; } #einfach input.ef-regler::-webkit-slider-thumb { width: 28px; height: 28px; margin-top: -11px; border-radius: 50%; background: #fff; box-shadow: 0 1px 6px rgba(0,0,0,.45); }
#einfach input.ef-regler:focus-visible { border-radius: 16px; } .ef-enden { display: flex; justify-content: space-between; font-size: 14px; line-height: 20px; color: var(--t2); }
/* Ändern: Das ganze Bild steht frei über dem Blatt, darunter fünf Bereiche */
.ef-bildfl.ef-ganz { border-radius: 16px; box-shadow: 0 10px 34px rgba(0,0,0,.4); } .ef-ganz > .ef-saum { display: none !important; }
.ef-bildfl > #ef-quelle { z-index: 1; opacity: 0; pointer-events: none; } .ef-bildfl > #ef-quelle.an { opacity: 1; pointer-events: auto; }
.ef-b-aendern .ef-vorn { max-height: min(58%, calc(100% - var(--ro) - var(--ru) - var(--m) - 250px)); }
@media (min-width: 640px) and (max-height: 520px) { .ef-b-aendern .ef-vorn { left: calc(50% - 60px); right: max(var(--m), calc(50% - 430px)); max-height: calc(100% - var(--ro) - var(--ru) - 2 * var(--m)); } .ef-b-aendern .ef-oben { left: max(var(--m), calc(50% - 430px)); right: calc(50% + 70px); } }
.ef-blatt > .ef-kopf-r { flex: none; padding: 16px var(--p) 0; }
.ef-reiter { margin-top: 0; } .ef-reiter button { min-height: 56px; padding: 6px 2px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; font: 500 12px/15px var(--f); color: var(--t2); } .ef-reiter button[aria-pressed="true"] { color: #fff; font-weight: 600; }
.ef-seg:has(> :last-child:nth-child(5)) { --n: 5; } .ef-seg:has(> :nth-child(5):is([aria-pressed="true"], [aria-checked="true"])) { --i: 4; }
.ef-b-aendern .ef-rolle { padding-top: 16px; padding-bottom: 16px; -webkit-mask: linear-gradient(#000 calc(100% - 22px), transparent); mask: linear-gradient(#000 calc(100% - 22px), transparent); } .ef-b-aendern .ef-fuss { padding-top: 4px; } #ef-feld { display: flex; flex-direction: column; gap: 16px; } #ef-feld .ef-seg { margin-top: 8px; } #ef-feld .ef-uzf { margin-top: 8px; }
/* Schnitt als Text: jeder Satz eine Zeile, links anhören, rechts raus oder zurück */
.ef-schnitt { list-style: none; margin: -8px -8px 0; padding: 0; display: flex; flex-direction: column; }
.ef-st { display: flex; align-items: center; gap: 8px; padding-left: 8px; border-radius: 16px; } .ef-st.an { background: var(--k1); }
.ef-st-t { flex: 1; min-width: 0; min-height: 56px; padding: 8px 0; border: 0; background: none; display: flex; flex-direction: column; align-items: flex-start; gap: 1px; text-align: left; font: inherit; }
.ef-st-w { font-size: 16px; line-height: 22px; overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 4; overflow: hidden; }
.ef-st.raus.an .ef-st-w { color: var(--t2); } .ef-st.raus:not(.an) .ef-st-w { color: var(--t3); } .ef-st.raus .ef-st-w { text-decoration: line-through; text-decoration-thickness: 1.5px; }
.ef-st .ef-klein { min-width: 84px; padding: 0 12px; margin: 4px 8px 4px 0; }
.ef-schnitt.spielt .ef-st:not(.an) { opacity: .75; }
/* Die Regie fragt nach */
#einfach .ef-mehr.frage { box-shadow: inset 0 0 0 2px var(--gelb); } .ef-mehr.frage > .ef-i:first-child { color: var(--gelb); }
#einfach .ef-mehr.frage.voll { background: var(--gelb); color: #151617; box-shadow: none; } #einfach .ef-mehr.frage.voll > .ef-i { color: #151617; } #einfach .ef-mehr.frage.voll .ef-zeile-t > span + span { color: rgba(21,22,23,.84); }
.ef-zitat { margin: 0; padding: 14px 16px; border-radius: 16px; background: var(--k1); font: 500 17px/24px var(--f); overflow-wrap: anywhere; } .ef-zitat q { quotes: "„" "“"; }
.ef-zwei { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
#einfach .ef-eingabe.ruhig { box-shadow: none; background: rgba(0,0,0,.26); } #einfach .ef-eingabe.ruhig:focus { box-shadow: inset 0 0 0 2px var(--gelb); } #einfach .ef-eingabe.ruhig::placeholder { color: var(--t3); }
/* Kleine Bildschirme: erst wird der Text knapper, dann die Bilder */
@media (max-height: 700px) { .ef-rolle { gap: 12px; padding-top: 16px; } .ef-fuss { gap: 8px; padding-top: 8px; padding-bottom: 12px; } .ef-stil-b { aspect-ratio: 8 / 5; } .ef-tipp { min-height: 0; } }
/* Jeder Knopf zeigt, dass er gedrückt ist (GS17), auch wenn am Handy „Animationen entfernen“ gilt */
#einfach button:is(:active, .ef-druck):not(:disabled) { filter: brightness(1.14); }
/* Bewegung: kurz, und nur als Antwort auf etwas. Bei „Animationen entfernen“ am Handy bleibt alles ruhig */
@keyframes ef-rein { from { opacity: 0; transform: translateY(8px); } }
@keyframes ef-rein-z { from { opacity: 0; transform: translateY(-6px); } }
@keyframes ef-puls { 0% { opacity: .6; transform: scale(1); } 70%, 100% { opacity: 0; transform: scale(2.4); } }
@keyframes ef-auf { from { opacity: 0; clip-path: inset(0 0 70% 0); } to { opacity: 1; clip-path: inset(0 0 0 0); } }
@keyframes ef-ruf { 0%, 100% { transform: scale(1); } 45% { transform: scale(1.03); } }
@media (prefers-reduced-motion: no-preference) {
  .ef-neu .ef-rolle, .ef-neu .ef-fuss, .ef-neu .ef-blatt > .ef-kopf, .ef-neu .ef-oben { animation: ef-rein .2s cubic-bezier(.2, .7, .2, 1); } .ef-neu.ef-zur .ef-rolle, .ef-neu.ef-zur .ef-fuss, .ef-neu.ef-zur .ef-blatt > .ef-kopf, .ef-neu.ef-zur .ef-oben { animation-name: ef-rein-z; }
  #einfach button { transition: transform .12s ease-out, filter .12s ease-out, background-color .16s ease-out, opacity .2s; }
  #einfach button:is(:active, .ef-druck):not(:disabled) { transform: scale(.965); filter: brightness(1.12); transition-duration: .05s; } #einfach .ef-mehr:is(:active, .ef-druck):not(:disabled), #einfach .ef-wahl button:is(:active, .ef-druck), #einfach .ef-uz:is(:active, .ef-druck), #einfach .ef-st-t:is(:active, .ef-druck) { transform: scale(.985); } #einfach .ef-ib:is(:active, .ef-druck):not(:disabled), #einfach .ef-seg button:is(:active, .ef-druck):not(:disabled) { transform: scale(.94); }
  .ef-seg::before { transition: transform .3s cubic-bezier(.3, .9, .25, 1); }
  .ef-bildfl { transition: transform .32s cubic-bezier(.2, .9, .25, 1); } .ef-zieht.ef-bildfl { transition: none; }
  .ef-stil-b canvas, .ef-stil-b::after, #ef-stil-vor, .ef-bild > canvas { transition: opacity .2s ease-out, box-shadow .16s ease-out; }
  .ef-schritte li > span:last-child { transition: opacity .25s ease-out, filter .25s ease-out; filter: blur(4px); } .ef-schritte li.jetzt > span:last-child { filter: none; }
  .ef-frisch .ef-zeiten, .ef-frisch .ef-summe { animation: ef-rein .3s .15s cubic-bezier(.2, .7, .2, 1) both; }
  .ef-ganz { transition: transform .32s cubic-bezier(.2, .9, .25, 1), top .32s cubic-bezier(.32, .72, 0, 1), width .32s cubic-bezier(.32, .72, 0, 1); } #ef-quelle { transition: opacity .18s ease-out; }
  #ef-feld.ef-auf { animation: ef-auf .28s cubic-bezier(.2, .8, .2, 1); } .ef-st { transition: opacity .2s ease-out, background-color .2s ease-out; }
  .ef-neu .ef-mehr.frage { animation: ef-ruf .5s .4s ease-out; }
}
/* Profi-Werkzeuge */
body.messlauf #busy { z-index: 66; }
/* Hinweise oben, damit sie im einfachen Modus keinen Knopf unten verdecken */
html.ef-an #toasts { top: calc(var(--ro) + 66px); bottom: auto; }
/* Meldungen und Rückfragen im einfachen Weg: dasselbe Glas. Sie sind klein und selten, darum darf es hier der Filter des Browsers sein */
html.ef-an .toast { border-radius: 16px; padding: 12px 16px; background: rgba(40,42,44,.84); color: #fff; font: 500 15px/20px var(--f); -webkit-backdrop-filter: blur(18px) saturate(1.5); backdrop-filter: blur(18px) saturate(1.5); box-shadow: inset 0 1px 0 rgba(255,255,255,.34), inset 0 0 0 1px rgba(255,255,255,.13), 0 10px 30px rgba(0,0,0,.35); } html.ef-an .toast.fehler { background: rgba(98,40,30,.9); }
html.ef-an .toast-btn { min-height: 48px; min-width: 48px; margin: -14px 0; }
html.ef-an .ask { place-items: end center; padding: 10px 10px calc(var(--ru) + 10px); background: rgba(0,0,0,.45); } html.ef-an .ask-box { border: 0; border-radius: 32px; background: rgba(43,45,47,.8); -webkit-backdrop-filter: blur(26px) saturate(1.8); backdrop-filter: blur(26px) saturate(1.8); box-shadow: inset 0 1px 0 rgba(255,255,255,.34), inset 0 0 0 1px rgba(255,255,255,.13), 0 24px 70px rgba(0,0,0,.5); }
html.ef-an .ask-box > h3 { font-size: 20px; padding: 20px 16px 0; } html.ef-an .ask-box > p { padding: 6px 16px 0; font-size: 15px; line-height: 21px; color: #e4e6e9; } html.ef-an .ask-box > .row { padding: 18px 16px 16px; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 10px; }
html.ef-an .ask .btn { min-height: 54px; padding: 4px 12px; border-radius: 16px; font: 600 16px/1.2 var(--f); justify-content: center; } html.ef-an .ask .btn:not(.primary) { border: 0; background: rgba(255,255,255,.13); color: #fff; }   /* Tippflächen wie überall im einfachen Weg (E6) */
#b-einfach { flex: none; gap: 2px; padding: 4px 12px 4px 6px; min-height: 44px; }
@media (max-width: 899px) { #top .brand { display: none; } #top { gap: 6px; } }
.ef-unter { display: flex; gap: 6px; padding: 8px var(--gr, 16px) 0 var(--g, 16px); overflow-x: auto; scrollbar-width: none; background: var(--b2); } .ef-unter::-webkit-scrollbar { display: none; }
.ef-unter button { flex: none; min-height: 44px; padding: 0 16px; border: 1px solid var(--li2); border-radius: 22px; background: transparent; color: var(--t2); font-weight: 500; white-space: nowrap; }
.ef-unter button[aria-selected="true"] { background: var(--b4); border-color: var(--b5); color: var(--t1); }
.ef-ph-t { display: flex; align-items: center; gap: 2px; min-width: 0; }
.ef-frage.ib { width: 44px; height: 44px; border-radius: 50%; color: var(--t3); } .ef-frage[aria-expanded="true"] { color: var(--gelb); background: var(--b3); }
.sec > h3.ef-mitfrage { display: flex; align-items: center; padding-right: calc(var(--gr, 16px) - 12px); } .sec > h3.ef-mitfrage .sec-kopf { flex: 1; min-width: 0; }
.ef-erkl { margin: 0 var(--gr, 16px) 10px var(--g, 16px); padding: 10px 14px; border-radius: 12px; background: var(--b3); color: var(--t1); font-size: var(--s); line-height: 1.45; }
.ph + .ef-erkl { margin-top: 10px; }
/* Tippflächen am Handy mindestens 44 × 44 (E6, WCAG 2.5.5) */
@media (pointer: coarse), (max-width: 899px) {
  :root { --k: 44px; }
  .ib, .ib.sm, .ib.mini { width: 44px; height: 44px; } .ib.play { width: 56px; height: 44px; }
  #projname { height: 44px; } .sec-kopf { min-height: 44px; } .segc button { min-height: 44px; } .sw { min-height: 44px; }
  .reg > .val, input.val { height: 44px; } .reg > input[type="range"] { height: 44px; }
  .ph .btn, #tl-tools .btn, #ctx .btn, .bef .btn { min-height: 44px; }       /* .bef: „Ansehen“ neben einer Meldung der Endkontrolle (war 40 px) */
  .farbe input[type="color"] { width: 44px; height: 44px; } .minis button { width: 44px; height: 44px; }
  .cb, #time .cb { min-height: 44px; } .take .thumb { min-width: 44px; min-height: 44px; display: grid; place-items: center; }
}
@media (max-width: 480px) { #b-export { width: 48px; padding: 0; gap: 0; font-size: 0; } #b-export svg { width: 20px; height: 20px; } }
`));
})();
