/* Schnittplatz als App: einfacher Modus, Werkzeuge in Gruppen, Erklärungen (docs/ABNAHME.md, E1 bis E15).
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
    musik: '<path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
    sprache: '<path d="M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-8l-5 4v-4H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z"/><path d="M8 9h8M8 12h5"/>',
    sichern: '<path d="M12 4v11"/><path d="M7 10l5 5 5-5"/><path d="M5 20h14"/>',
    teilen: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/>',
    regler: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
    licht: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" stroke="none"/>',
    schere: '<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><path d="M8 7.5L20 18M8 16.5L20 6"/>',
    frage: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.8"/><path d="M12 17h.01"/>',
    zahnrad: '<circle cx="12" cy="12" r="3"/><path d="M10.19 5.24 10.66 2.49h2.68l.47 2.75 1.69.7 2.28-1.61 1.89 1.89-1.61 2.28.7 1.69 2.75.47v2.68l-2.75.47-.7 1.69 1.61 2.28-1.89 1.89-2.28-1.61-1.69.7-.47 2.75h-2.68l-.47-2.75-1.69-.7-2.28 1.61-1.89-1.89 1.61-2.28-.7-1.69-2.75-.47v-2.68l2.75-.47.7-1.69-1.61-2.28 1.89-1.89 2.28 1.61z"/>',
    regie: '<path d="M4 11h16v8a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19z"/><path d="m4 11-.6-2.9a1.4 1.4 0 0 1 1.1-1.7l13.3-2.8a1.4 1.4 0 0 1 1.7 1.1l.5 2.4L4 11z"/><path d="m8.6 6 2 4.2M13.4 5l2 4.2"/>',
    mikro: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>',
    play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/>', pause: '<path d="M8 5h3v14H8zM13 5h3v14h-3z" fill="currentColor" stroke="none"/>'
  };
  const icon = (n, s = 22, w = 1.9) => { const t = el('span', { class: 'ef-i', 'aria-hidden': 'true' }); t.innerHTML = `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${ICON[n]}</svg>`; return t; };
  const btn = (label, fn, o = {}) => el('button', { type: 'button', class: 'ef-btn' + (o.cls ? ' ' + o.cls : ''), disabled: o.disabled, id: o.id, onclick: fn }, o.icon && icon(o.icon), label, o.after && icon(o.after, 18, 2));
  const ib = (name, label, fn, o = {}) => el('button', { type: 'button', class: 'ef-ib' + (o.cls ? ' ' + o.cls : ''), 'aria-label': label, title: label, onclick: fn }, icon(name, o.size || 24, o.w || 2));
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
    const [, , mo, d, h, mi, s] = m.map(Number); if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 59) return null;
    const zz = x => String(x).padStart(2, '0'); return { kurz: `${d}.${mo}., ${zz(h)}:${zz(mi)}`, sek: ':' + zz(s) };
  };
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
    modus: merk.modus === 'profi' ? 'profi' : 'einfach',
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
    zurueck: [], musikBasis: null, entwurf: null, schnapp: null, fehler: '', waehlt: false
  };
  const merken = () => { try { localStorage.setItem(MEM, JSON.stringify({ modus: S.modus, stil: S.stil, menge: S.menge, schrift: S.schrift, musik: S.musik, schnittton: S.schnittton, regieWahl: S.regieWahl, bild: S.bild, gesang: S.gesang, clips: S.clips, karteOffen: S.karteOffen })); } catch (e) { /* nur für diese Sitzung */ } };

  const STILE = [['kino', 'Hollywood', 'Wie im Kino: warme Farben, ruhige Bewegung.'], ['tiktok', 'TikTok', 'Schnell: kräftige Farben und große Wörter, die mitspringen.'], ['podcast', 'Podcast', 'Ruhig: dunkler, der Text steht auf einer Fläche.'], ['doku', 'Doku', 'Sachlich: weiche Farben und schlichte Schrift.']];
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
  const BEISPIEL = ['Das', 'wird', 'dein', 'Clip.'];
  async function stilHolen() {
    const SP = SPx(); if (!SP || !SP.P || !SP.still || !SP.gradeFor || !SP.drawCard || (SP.importing && SP.importing())) return;
    const key = stilKey(SP), d = (SP.tl && SP.tl.dur) || 0; if (!key || !d || (stilVor && stilVor.key === key) || stilVorLaeuft === key || stilVorAus === key) return;
    stilVorLaeuft = key;
    try {
      const P = SP.P, k = P.takes.find(q => (P.assets[q.asset] || {}).kind === 'video'), lang = Math.max(0.1, Math.min(d, k.b0 - k.a0));
      // ein Bild aus dem ersten Drittel des ersten Videos: Da ist meist schon jemand im Bild
      const paarS = await SP.still(Math.max(0, Math.min(lang - 0.05, lang * 0.35)), { paar: 480 }); if (SP.loadFonts) await SP.loadFonts();
      if (stilKey(SP) !== key) return;      // inzwischen ein anderes Video
      const roh = paarS.roh, W = roh.width, H = roh.height, bilder = {}; let gr = null; try { gr = SP.grader ? SP.grader('stil') : null; } catch (e) { gr = null; }
      for (const [s] of STILE) {
        const st = SP.auto.STYLES[s], c = D.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { alpha: false });
        const g = SP.gradeFor(k.asset, P, { ...st.look, staerke: staerke() });
        if (g && gr) x.drawImage(gr.apply(roh, g, 0), 0, 0, W, H); else { if (g && SP.gradeFilter) x.filter = SP.gradeFilter(g); x.drawImage(roh, 0, 0, W, H); x.filter = 'none'; }
        // die Untertitel des Stils, so groß und so hoch wie im fertigen Video; das dritte Wort ist das gerade gesprochene
        const { label, ...cap } = SP.CAPS[st.caps];
        SP.drawCard(x, W, H, 0.75, { i: 0, t0: 0, end: 9, words: BEISPIEL.map((w, i) => ({ text: w, t0: i * 0.3, t1: i * 0.3 + 0.28 })) }, { ...P.captions, ...cap, on: true, y: 0.73 });
        bilder[s] = c;
      }
      if (gr && SP.freeGrader) SP.freeGrader('stil');
      stilVor = { key, bilder };
    } catch (e) { stilVorAus = key; console.info('Vorschau der Stile:', e && e.message); }
    finally { if (stilVorLaeuft === key) stilVorLaeuft = ''; }
    if (S.screen === 'stil' && stilVor && stilVor.key === key) stilMalen();
  }
  // Das Bild in eine Fläche zeichnen: ganz (große Vorschau) oder der obere Teil, in dem das Gesicht ist (kleine Bilder)
  const stilBild = (c, quelle, oben) => {
    const x = c.getContext('2d', { alpha: false }), sw = quelle.width, sh = oben ? Math.min(quelle.height, Math.round(sw * c.height / c.width)) : quelle.height, sy = oben ? Math.round((quelle.height - sh) * 0.22) : 0;
    x.imageSmoothingQuality = 'high'; x.drawImage(quelle, 0, sy, sw, sh, 0, 0, c.width, c.height); c.classList.add('da');
  };
  function stilMalen() {
    if (S.screen !== 'stil') return; const SP = SPx(), da = SP && SP.P && stilVor && stilVor.key === stilKey(SP) ? stilVor.bilder : null;
    const gross = D.getElementById('ef-stil-vor'), box = D.getElementById('ef-vor');
    if (box) box.classList.toggle('da', !!da);
    if (!da) return;
    if (gross) { stilBild(gross, da[S.stil] || da.kino, false); gross.dataset.stil = S.stil; }
    for (const c of root.querySelectorAll('.ef-stil canvas[data-stil]')) { const q = da[c.dataset.stil]; if (q) { stilBild(c, q, true); const m = c.parentNode.querySelector('.ef-mini'); if (m) m.remove(); } }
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
    sprache: ['Zuhören und mitschreiben', 'Versprecher, Ähms und Pausen raus', 'Untertitel, Titel und Bilder setzen', 'Farbe und Ton verbessern', 'Prüfen und Video fertig machen'],
    musik: ['Stimmen erkennen', 'Aufnahmen übereinanderlegen', 'Gesang stimmen und abmischen', 'Farbe und Schnitt', 'Prüfen und Video fertig machen']
  };
  const STUFE = { hoeren: 0, schneiden: 1, sync: 1, regie: 2, gesang: 2, bild: 3, ton: 3, pruefen: 4, export: 4 };
  const ART = { fuell: 'Ähm', stotter: 'Gestockt', abbruch: 'Neu angesetzt', doppelt: 'Doppelt gesagt', marke: 'Zwischenruf', vorlauf: 'Vor dem Anfang', nachlauf: 'Nach dem Ende', claude: 'Von Claude gekürzt', auftrag: 'Auf deine Ansage' };
  const RG = () => window.SP_REGIE;     // Regie per Ansage (app/regie.js)
  const runsOhneAnsage = () => ((S.bericht && S.bericht.runs) || []).filter(x => x.kind !== 'ansage');
  const MENGE = { weniger: { min: 1.8, air: 1.6 }, mehr: { min: 0.7, air: 0.7 } };

  /* ---------- Oberfläche (sofort, damit die Profi-Ansicht nicht aufblitzt) ---------- */
  const root = el('div', { id: 'einfach', class: 'ef', hidden: S.modus !== 'einfach' });
  // Ein Tastimpuls zu jeder Auswahl und zum Hauptknopf, nicht zu jedem Knopf (sonst wird er zum Rauschen)
  root.addEventListener('click', e => { const b = e.target && e.target.closest ? e.target.closest('button') : null; if (b && !b.disabled && b.matches('.primary, [role="radio"], [aria-pressed], [aria-checked], .ef-play')) haptik('tipp'); }, true);
  D.body.append(root);
  D.documentElement.classList.toggle('ef-an', S.modus === 'einfach');

  const sicht = on => {
    root.hidden = !on; D.documentElement.classList.toggle('ef-an', on); inertNow();
  };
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
  const back = () => {
    if (S.screen === 'aendern' || S.screen === 'ansagen') { verwerfen(); return true; }   // Zurück verwirft, auch die Schalter der Ansagen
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
  const erstFragen = ja => (ungesichert() ? SPx().ask('Noch nicht gesichert', 'Dein Clip ist noch nicht in deiner Galerie. Ohne Sichern musst du ihn später neu berechnen lassen.', ja, 'Abbrechen') : Promise.resolve(true));
  let tickRaf = 0, ladeP = 0, rueck = false, stilTipp = null, frisch = false, fertigV = null, wortOffen = null, wortFrage = null, wortMax = 200;
  // Videos, die gerade gelesen werden (Kennung → Anteil). Gilt in jeder Ansicht: Wer während des Lesens in die
  // Profi-Werkzeuge und zurück wechselt oder zum Start zurückgeht, findet sein Video wieder (L5, L6).
  const liest = new Map();
  const videoLaedt = () => !!S.waehlt || liest.size > 0;      // ladeP: wie weit das gewählte Video gelesen ist (0 bis 1)
  function render(top) {
    // Ergebnis, Ändern und Herausgeschnittenes gehören zu einem Projekt. Ist inzwischen ein anderes offen (Messlauf,
    // „Projekte“ in den Profi-Werkzeugen), beginnt der einfache Modus wieder vorn.
    const SP = SPx();
    if (['fertig', 'aendern', 'raus', 'woerter', 'ansagen', 'bild', 'gesang'].includes(S.screen) && SP && SP.P && S.projekt !== SP.P.id && !S.work) { S.screen = 'start'; S.stack = []; S.entwurf = null; top = true; }
    if (S.screen !== 'gesang') gesangZu();      // die Vorschau zum Gesang spielt nur auf ihrem Bildschirm
    if (!['stil', 'sprache', 'arbeit'].includes(S.screen)) vorStop();      // zurück zum Anfang: Vielleicht kommt ein anderes Video
    const make = SCREENS[S.screen] || SCREENS.start, y = root.scrollTop;
    // Beim Auffrischen an Ort und Stelle (Ladefortschritt) bleibt der Fokus, wo er war (Tastatur, Vorlesen)
    const akt = D.activeElement, fid = !top && akt && root.contains(akt) ? (akt.id ? '#' + CSS.escape(akt.id) : akt.hasAttribute('data-fokus') ? '[data-fokus]' : '') : '';
    root.replaceChildren(make());
    if (fid) { const e = root.querySelector(fid); if (e) e.focus({ preventScroll: true }); }
    // Ein neuer Bildschirm blendet weich ein (vorwärts von unten, zurück von oben); ein Auffrischen an Ort und Stelle nicht
    const neu = root.firstElementChild; if (top && neu) { neu.classList.add('ef-neu'); if (rueck) neu.classList.add('ef-zur'); } rueck = false;
    root.scrollTop = top ? 0 : y;
    cancelAnimationFrame(tickRaf); if (S.screen === 'arbeit') tick();
    const f = root.querySelector('[data-fokus]'); if (f && top) f.focus({ preventScroll: true });
  }
  const warte = async () => { while (!SPx() || !SPx().whenReady) await new Promise(r => setTimeout(r, 50)); await SPx().whenReady; return SPx(); };

  /* ---------- Bildschirme ---------- */
  const SCREENS = {};
  const kopf = (titel, sub, o = {}) => el('div', { class: 'ef-kopf zurueck' }, ib('links', o.back || 'Zurück', () => back()), el('div', { class: 'ef-kopf-t' }, sub && el('span', { class: 'ef-klein-t', text: sub }), titel && el('span', { class: 'ef-mittel-t', text: titel })), o.end || null);

  const eigenes = () => {
    const SP = SPx(); if (!SP || !SP.ready || !SP.P || SP.P.demo || !SP.P.takes.length) return null;
    const P = SP.P, a = P.assets[P.takes[0].asset] || {};
    return P.name && P.name !== 'Neues Projekt' ? P.name : a.name || 'deinem Video';
  };
  // „Weiter mit „VID_20261217_154512345 – Clip““ liest sich schlecht: Bei Namen vom Handy steht die Zeit der Aufnahme, wie in der Reihenfolge
  const weiterMit = own => { const m = /^(.*) – Clip$/.exec(own), z = m && aufnahme(m[1]); return z ? `Weiter mit deinem Clip vom ${z.kurz}` : `Weiter mit „${own}“`; };
  // „Jetzt filmen“ (docs/ABNAHME.md, E13): in der App, wenn das Handy eine Kamera hat (Aufnahme.java); im Browser am Handy,
  // dort öffnet <input capture> die Kamera. Am Rechner käme nur die Dateiauswahl, dort fehlt der Knopf.
  const kannFilmen = () => (window.SPApp ? !!window.SPApp.film : /Android|iPhone/i.test(navigator.userAgent) && !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches));
  // Eine Aufnahme, die noch auf die Seite wartet (Android hat die App beim Filmen beendet): seit wann, 0 ohne
  const wartetSeit = () => (window.SPApp && window.SPApp.wartet ? window.SPApp.wartet() : 0);
  const uhr = ms => { const d = new Date(ms), zz = x => String(x).padStart(2, '0'); return (d.toDateString() === new Date().toDateString() ? '' : 'gestern, ') + zz(d.getHours()) + ':' + zz(d.getMinutes()); };
  // Zwei Knöpfe für den Anfang, der Rest als kleine Zeile darunter (E14). Die Regie steht dort, wo man sie braucht: vor dem Filmen.
  SCREENS.start = () => {
    const own = eigenes(), laedt = !own && videoLaedt(), film = kannFilmen(), gear = window.SPApp && window.SPApp.settings ? ib('zahnrad', 'Einstellungen', () => window.SPApp.settings(), { w: 1.6 }) : null, wartet = film ? wartetSeit() : 0;
    return el('div', { class: 'ef-s start' },
      el('div', { class: 'ef-kopf' }, el('p', { class: 'ef-marke', text: 'Schnittplatz' }), gear),
      el('div', { class: 'ef-mitte' },
        el('h1', { class: 'ef-h1 gross', tabindex: '-1', 'data-fokus': '' }, 'Aus deinem Video wird ein fertiger Clip.'),
        el('p', { class: 'ef-lead' }, 'Versprecher, Ähms und lange Pausen fliegen raus, Untertitel kommen dazu. Dein Video bleibt dabei auf deinem Handy.'),
        vorherNachher()),
      el('div', { class: 'ef-fuss' },
        wartet ? btn('Deine Aufnahme von ' + uhr(wartet), () => waehlen({ abholen: true }), { cls: 'primary', icon: 'kamera', after: 'pfeil', id: 'ef-aufnahme' }) : null,
        btn('Video auswählen', () => waehlen(), { cls: wartet ? '' : 'primary', icon: 'galerie', id: 'ef-waehlen' }),
        film && btn('Jetzt filmen', () => go('filmen'), { icon: 'kamera', id: 'ef-filmen' }),
        own && btn(weiterMit(own), () => { S.demo = false; go('stil'); }, { cls: 'ef-lang', id: 'ef-weiter' }),
        laedt && btn(`Weiter mit deinem Video (wird geladen, ${Math.round(ladeP * 100)} %)`, () => { S.demo = false; go('stil'); }, { cls: 'ef-lang', id: 'ef-weiter' }),
        film ? null : btn('Beim Filmen Regie führen', () => go('karte'), { cls: 'link', icon: 'regie', id: 'ef-karte' }),
        el('div', { class: 'ef-links' }, btn('Beispiel ansehen', beispiel, { cls: 'link', id: 'ef-beispiel' }), btn('Für Profis', () => zuProfi(), { cls: 'link', after: 'rechts', id: 'ef-profi' }))));
  };

  // Kurz vor dem Filmen: drei Dinge, die schon das erste Video besser machen, und die Regie. Die muss man vor dem Filmen
  // kennen, nicht danach. „Kamera öffnen“ startet die Kamera-App des Handys; die Aufnahme kommt von selbst zurück.
  const FILMTIPPS = [
    ['sonne', 'Licht von vorn', 'Schau beim Filmen zum Fenster.'],
    ['handy', 'Handy hochkant, auf Augenhöhe', 'Lehn es irgendwo an, dann wackelt nichts.'],
    ['nochmal', 'Versprochen? Macht nichts', 'Kurz warten und den Satz noch einmal sagen. Die App schneidet den ersten Anlauf heraus.']
  ];
  SCREENS.filmen = () => el('div', { class: 'ef-s' }, kopf(null, null),
    el('h1', { class: 'ef-h1', tabindex: '-1', 'data-fokus': '' }, 'Drei Tipps, dann geht’s los'),
    el('ul', { class: 'ef-karte ef-filmtipps' }, FILMTIPPS.map(([i, a, b]) => el('li', null, icon(i, 26, 1.7), el('div', null, el('b', null, a), el('span', null, b))))),
    RG() ? el('button', { type: 'button', class: 'ef-mehr', onclick: () => go('karte'), id: 'ef-karte' }, icon('regie'),
      el('span', { class: 'ef-zeile-t' }, el('span', null, 'Beim Filmen Regie führen'), el('span', null, S.regie === 'an' ? 'Sag „Regie“, und die App schneidet.' : 'Ausgeschaltet.')), icon('rechts', 20, 2)) : null,
    el('div', { class: 'ef-spacer' }),
    btn('Kamera öffnen', () => waehlen({ filmen: true }), { cls: 'primary', icon: 'kamera', id: 'ef-kamera' }),
    el('p', { class: 'ef-hinweis' }, 'Deine Aufnahme liegt danach auch in deiner Galerie.'));

  // Regie-Karte: was man beim Filmen sagen kann
  SCREENS.karte = () => {
    if (!S.karteOffen) { S.karteOffen = true; merken(); }
    // Die Karte zeigt den Kern: Schneiden, Videos und Bilder. Die übrigen Ansagen gelten weiter (regie.js, KARTE)
    const K = ((RG() && RG().KARTE) || []).filter(g => g.kern);
    return el('div', { class: 'ef-s' }, kopf(null, null),
      el('h1', { class: 'ef-h1', tabindex: '-1', 'data-fokus': '' }, 'Beim Filmen Regie führen'),
      el('p', { class: 'ef-lead klein' }, 'Mach eine kurze Pause, sag „Regie“ und dann eine Ansage von dieser Karte. Die App schneidet die Ansage heraus und setzt sie genau dort um.'),
      el('section', { class: 'ef-abschnitt', id: 'ef-regie-schalter' }, el('h2', null, 'Auf Ansagen hören'),
        el('p', null, S.regie === 'an' ? 'An: Die App sucht in deinem Video nach Ansagen und setzt um, was auf dieser Karte steht. Anderes kann sie nicht.' : 'Aus: Die App schneidet Pausen und Versprecher. Alles, was du sagst, bleibt im Video.'),
        el('div', { class: 'ef-seg', role: 'group', 'aria-label': 'Auf Ansagen hören' }, [['aus', 'Aus'], ['an', 'An']].map(([k, l]) => el('button', { type: 'button', 'aria-pressed': String(S.regie === k), onclick: () => { S.regie = k; S.regieWahl = k; merken(); render(); } }, l)))),
      el('div', { class: 'ef-karte ef-regie' }, K.map(g => el('section', null,
        el('h2', null, icon(g.icon === 'farbe' ? 'regler' : g.icon === 'text' ? 'sprache' : g.icon, 20, 1.9), g.gruppe),
        el('ul', null, g.bsp.map(b => el('li', null, el('q', null, b)))),
        [].concat(g.hinweis || []).map(h => el('p', null, h))))),
      el('p', { class: 'ef-hinweis' }, 'Danach redest du einfach weiter. Ein „Danke“ brauchst du nicht.'),
      el('p', { class: 'ef-hinweis' }, 'Sagst du in einem Video einmal „Regie“, versteht die App dort auch klare Sätze ohne das Wort. Zum Beispiel: „Jetzt wird mein Kater eingeblendet.“'),
      el('div', { class: 'ef-spacer' }),
      btn('Verstanden', () => back(), { cls: 'primary', id: 'ef-karte-ok' }));
  };

  // Deine Ansagen: jede mit eigenem Schalter. Geändert wird erst mit „Übernehmen“ (dann rechnet die Automatik neu)
  SCREENS.ansagen = () => {
    const SP = SPx(), R = RG(), L = R ? R.liste(SP.P) : [];
    return el('div', { class: 'ef-s' }, kopf(null, null),
      el('h1', { class: 'ef-h1', tabindex: '-1', 'data-fokus': '' }, 'Deine Ansagen'),
      el('p', { class: 'ef-lead klein' }, 'Die Ansagen selbst sind aus dem Video geschnitten. Was nicht passt, schaltest du hier aus.'),
      el('ul', { class: 'ef-liste ef-ansagen' }, L.map(e => {
        const w = R.wahl(SP.P, e), t = e.t ? ' · bei ' + zeit(e.t) : '';
        return el('li', { class: w.anders ? 'anders' : e.status },
          el('div', { class: 'ef-liste-t' },
            el('span', { class: 'ef-klein-t' }, (R.STATUS[e.status] || 'Ansage') + (e.claude ? ' · von Claude gedeutet' : '') + t),
            el('q', null, e.said.length > 90 ? e.said.slice(0, 88) + ' …' : e.said),
            ...(e.was || []).map(x => el('span', { class: 'ef-was' }, x)),
            ...(e.status === 'teil' ? e.offen || [] : []).map(x => el('span', { class: 'ef-was offen' }, 'Nicht verstanden: „' + x + '“')),
            e.status === 'unklar' ? el('span', { class: 'ef-was' }, 'Tipp: Wörter von der Regie-Karte nehmen.') : null,
            w.hinweis ? el('span', { class: 'ef-was neu' }, w.hinweis) : null),
          el('button', { type: 'button', class: 'ef-klein', onclick: () => { R.schalten(SP, e.key, w.knopf.wie); render(); } }, w.knopf.label));
      })),
      el('div', { class: 'ef-spacer' }),
      btn('Übernehmen', uebernehmen, { cls: 'primary', id: 'ef-ansagen-ok' }));
  };
  const ansagenZeile = () => {
    const SP = SPx(), R = RG(); if (!R || !SP || !SP.P || S.regie !== 'an') return null;
    const z = R.zahlen(SP.P); if (!z.n) return null;
    const teile = [z.ok ? (z.ok === 1 ? 'eine umgesetzt' : z.ok + ' umgesetzt') : '', z.offen ? (z.offen === 1 ? 'eine offen' : z.offen + ' offen') : ''].filter(Boolean);
    // Wie „Etwas ändern“: erst mit „Übernehmen“ wird neu gerechnet, Zurück verwirft und führt wieder zu „Fertig“
    return el('button', { type: 'button', class: 'ef-mehr', onclick: () => { aendern(); go('ansagen', { replace: true }); }, id: 'ef-ansagen' }, icon('regie'),
      el('span', { class: 'ef-zeile-t' }, el('span', null, z.n === 1 ? 'Deine Ansage' : 'Deine ' + z.n + ' Ansagen'), el('span', null, und(teile) || 'nichts umgesetzt')), icon('rechts', 20, 2));
  };
  // Nach dem ersten fertigen Clip kennt man die App und kann beim nächsten Video mehr: ein Tipp zur Regie, höchstens dreimal
  // und nur, bis die Karte einmal offen war (E14)
  const regieTipp = (r, alt) => {
    const SP = SPx(), R = RG(); if (!R || !SP || !SP.P || S.demo || alt || S.regie !== 'an' || S.karteOffen || S.clips > 3 || !r || (r.mode && r.mode !== 'sprache') || R.zahlen(SP.P).n) return null;
    return el('button', { type: 'button', class: 'ef-mehr', onclick: () => go('karte'), id: 'ef-regie-tipp' }, icon('regie'),
      el('span', { class: 'ef-zeile-t' }, el('span', null, 'Tipp fürs nächste Video'), el('span', null, 'Führ beim Filmen Regie.')), icon('rechts', 20, 2));
  };
  function vorherNachher() {
    const clip = f => el('span', { class: 'ef-vn-clip', style: 'flex:' + f });
    return el('div', { class: 'ef-vn', role: 'img', 'aria-label': 'Vorher 1:12 mit Ähm, Pause und Versprecher. Nachher 0:48, sauber geschnitten und mit Untertiteln.' },
      el('div', { class: 'ef-vn-z' }, el('span', null, 'Vorher'), el('span', null, '1:12')),
      el('div', { class: 'ef-vn-bar' }, clip(2), el('span', { class: 'ef-vn-weg', style: 'flex:1.6' }, 'Ähm'), clip(1.8), el('span', { class: 'ef-vn-weg', style: 'flex:2' }, 'Pause'), clip(2.6), el('span', { class: 'ef-vn-weg', style: 'flex:3.8' }, 'Versprecher'), clip(1.6)),
      el('div', { class: 'ef-vn-z nach' }, el('span', null, 'Nachher, mit Untertiteln'), el('b', null, '0:48')),
      el('div', { class: 'ef-vn-bar nach' }, [2, 1.8, 2.6, 1.6].map((f, i) => el('span', { class: 'ef-vn-gut', style: `flex:${f};--i:${i}` }, el('i')))));
  }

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
    const tipp = stilTipp; stilTipp = null;      // der Haken rastet nur beim Antippen ein, nicht bei jedem Auffrischen (Ladefortschritt)
    const SP = SPx(), m = material(), wer = S.demo ? 'Beispielvideo' : m.n > 1 ? m.n + ' Videos' : 'Dein Video';
    const titel = m.laedt ? 'Dein Video wird geladen … ' + Math.round(ladeP * 100) + ' %' : m.n ? `${wer}, ${zeit(m.dur)}` : 'Kein Video geladen';
    const extras = SP && SP.P ? (() => { const P = SP.P, imgs = Object.entries(P.assets).filter(([id, a]) => a.kind === 'image' && id !== P.brand.logo && !(P.demoAssets || []).includes(id)).length, mu = P.music && P.assets[P.music.asset]; return [mu && mu.name, imgs && zahl(imgs, 'Bild', 'Bilder')].filter(Boolean); })() : [];
    const L = SP && SP.asr ? SP.asr.LANG : null, lang = L && L[SP.asr.lang] ? L[SP.asr.lang][0] : 'Deutsch';
    // Deine Bilder mit den Nummern, die die Regie zählt („Regie: Bild zwei“): in der Reihenfolge der Aufnahme
    const nummern = S.regie === 'an' && SP && SP.P && RG() && RG().bildNummern ? RG().bildNummern(SP).filter(b => !(SP.P.demoAssets || []).includes(b.asset)) : [];
    const kaputt = !m.laedt && !m.n;
    // Keine Videodatei, sondern Ton (etwa eine Sprachaufnahme als .mp4): sagen, was es ist, und wo Musik hingehört
    const nurTon = kaputt && SP && SP.P && Object.values(SP.P.assets || {}).some(a => a.kind === 'audio');
    // Mehrere Videos: die Reihenfolge, in der sie aneinandergehängt werden. Am Anfang die der Aufnahme (waehlen), hier zum Umstellen.
    const folge = SP && SP.P && !S.demo && !m.laedt ? SP.P.takes.filter(k => (SP.P.assets[k.asset] || {}).kind === 'video') : [];
    // Namen in der Liste: der Dateiname, bei Namen vom Handy die Zeit der Aufnahme (mit Sekunden, wenn zwei in derselben Minute liegen)
    const roh = folge.map(k => String((SP.P.assets[k.asset] || {}).name || '').replace(/\.[^.]+$/, '')), zeiten = roh.map(aufnahme);
    const namen = roh.map((r, i) => { const z = zeiten[i]; if (!z) return r; return zeiten.some((y, j) => j !== i && y && y.kurz === z.kurz) ? z.kurz + z.sek : z.kurz; });
    const schieben = (id, d) => { SP.edit('Reihenfolge', P => { const v = P.takes.map((k, i) => ((P.assets[k.asset] || {}).kind === 'video' ? i : -1)).filter(i => i >= 0), a = v.findIndex(i => P.takes[i].id === id), b = a + d; if (a < 0 || b < 0 || b >= v.length) return; const t = P.takes[v[a]]; P.takes[v[a]] = P.takes[v[b]]; P.takes[v[b]] = t; }); render(); };
    const pfeil = (name, label, fn, aus) => el('button', { type: 'button', class: 'ef-ib', 'aria-label': label, title: label, disabled: aus || undefined, onclick: fn }, icon(name, 24, 2));
    // Falsch ausgewählt: Das Video kommt aus dem Projekt (die Datei am Handy bleibt). Eine Meldung bietet „Rückgängig“ an.
    const entfernen = id => { SP.removeTake(id); render(); SP.toast('Video entfernt.', { action: { label: 'Rückgängig', fn: () => { SP.undo(); render(); } } }); };
    // die Bilder der Stile: zeichnen, was da ist, und holen, was fehlt (einmal je Video)
    Promise.resolve().then(() => { stilMalen(); stilHolen(); vorBald(); });
    // Hört die App schon einem Video zu, das inzwischen entfernt ist? Dann nicht weiter
    const vh = SP && SP.asr && SP.asr.run; if (vh && vh.vor && SP.P && !SP.P.takes.some(k => k.asset === vh.asset)) vorStop();
    return el('div', { class: 'ef-s' },
      el('div', { class: 'ef-kopf zurueck' }, ib('links', 'Zurück', () => back()), el('div', { class: 'ef-kopf-t' }, el('span', { class: 'ef-klein-t', text: 'Schritt 2 von 3' }), el('span', { class: 'ef-mittel-t', text: titel }))),
      el('h1', { class: 'ef-h1', tabindex: '-1', 'data-fokus': '' }, 'Wie soll es wirken?'),
      // Die Vorschau: ein Bild aus dem eigenen Video im gewählten Stil. Darunter die vier Stile nebeneinander, wie man es von
      // Filtern kennt; ein Tipp wechselt, die Vorschau folgt sofort.
      el('div', { class: 'ef-vor', id: 'ef-vor' }, el('canvas', { id: 'ef-stil-vor', width: 270, height: 480, role: 'img', 'aria-label': 'Vorschau: ein Bild aus deinem Video in diesem Stil, mit Untertiteln als Beispiel' }),
        el('span', { class: 'ef-vor-warte', 'aria-hidden': 'true' }, m.laedt ? 'Dein Video wird geladen …' : kaputt ? '' : 'Vorschau kommt …')),
      el('div', { class: 'ef-stile', role: 'radiogroup', 'aria-label': 'Stil' }, STILE.map(([k, name, hint]) => el('button', { type: 'button', role: 'radio', class: 'ef-stil', 'aria-checked': String(S.stil === k), 'aria-label': name + '. ' + hint, onclick: () => { S.stil = k; stilTipp = k; merken(); render(); } },
        el('span', { class: 'ef-stil-b', 'aria-hidden': 'true' }, el('canvas', { 'data-stil': k, width: 174, height: 232 }), mini(k), el('span', { class: 'ef-mark' + (tipp === k ? ' pop' : '') }, S.stil === k ? icon('haken', 13, 3) : null)), el('b', null, name)))),
      el('p', { class: 'ef-stil-hin', id: 'ef-stil-hin' }, (STILE.find(q => q[0] === S.stil) || STILE[0])[2]),
      folge.length > 1 ? el('section', { class: 'ef-karte ef-folge', id: 'ef-folge', 'aria-label': 'Reihenfolge der Videos' },
        el('h2', null, 'Reihenfolge'), el('p', null, 'So hängt die App deine Videos aneinander. Jedes wird für sich geschnitten. Ein falsches nimmst du mit dem Kreuz heraus.'),
        el('ol', null, folge.map((k, i) => { const A = SP.A.get(k.asset), c = A && A.thumbs && A.thumbs[0] && A.thumbs[0].c, name = namen[i];
          return el('li', { class: 'ef-folge-e', 'data-take': k.id }, el('span', { class: 'ef-folge-nr', text: String(i + 1) }), daumen(c, 32, 56, 'ef-folge-d'),
            el('span', { class: 'ef-folge-t' }, el('b', null, name || 'Video'), el('small', null, zeit(Math.max(0, k.b0 - k.a0)))),
            pfeil('hoch', `Video ${i + 1} nach vorn`, () => schieben(k.id, -1), i === 0), pfeil('runter', `Video ${i + 1} nach hinten`, () => schieben(k.id, 1), i === folge.length - 1),
            el('button', { type: 'button', class: 'ef-ib ef-folge-weg', 'aria-label': `Video ${i + 1} entfernen`, title: `Video ${i + 1} entfernen`, onclick: () => entfernen(k.id) }, icon('weg', 22, 2))); }))) : null,
      el('div', { class: 'ef-karte ef-uzl' },
        el('div', { class: 'ef-zeile' }, icon('musik'), el('div', { class: 'ef-zeile-t' }, el('span', null, 'Musik oder Bilder dazu'), el('span', null, extras.length ? und(extras) : 'freiwillig')), el('button', { type: 'button', class: 'ef-klein', onclick: extrasDazu }, extras.length ? 'Mehr' : 'Hinzufügen')),
        nummern.length ? el('div', { class: 'ef-bildnr', id: 'ef-bildnr', role: 'group', 'aria-label': 'So zählen deine Bilder' },
          nummern.slice(0, 8).map(b => el('span', { class: 'ef-bildnr-e' }, daumen(b.bitmap, 44, 44, 'ef-bildnr-d'), el('span', null, 'Bild ' + b.nr))),
          nummern.length > 8 ? el('span', { class: 'ef-bildnr-e mehr' }, 'und ' + (nummern.length - 8) + ' mehr') : null) : null,
        el('div', { class: 'ef-zeile' }, icon('sprache'), el('div', { class: 'ef-zeile-t' }, el('span', null, 'Gesprochen wird'), el('span', null, lang)), el('button', { type: 'button', class: 'ef-klein', onclick: () => go('sprache') }, 'Ändern'))),
      el('div', { class: 'ef-spacer' }),
      kaputt ? el('p', { class: 'ef-hinweis fehler', role: 'alert' }, nurTon ? 'Das ist eine Tondatei, kein Video. Nimm ein Video; Musik legst du danach unter „Musik oder Bilder dazu“ darunter.' : 'Dieses Video ließ sich nicht öffnen. Nimm ein anderes.') : null,
      kaputt ? btn('Anderes Video wählen', waehlen, { cls: 'primary', icon: 'kamera' }) : btn('Los geht’s', () => rechnen({ auto: true }), { cls: 'primary', after: 'pfeil', disabled: !m.laedt && !m.n, id: 'ef-los' }));   // geht sofort: Das Video wird hinter dem Fortschritt zu Ende gelesen (L3)
  };

  SCREENS.sprache = () => {
    const SP = SPx(), L = SP && SP.asr ? SP.asr.LANG : { de: ['Deutsch'] }, cur = SP && SP.asr ? SP.asr.lang : 'de';
    return el('div', { class: 'ef-s' }, kopf(null, null),
      el('h1', { class: 'ef-h1', tabindex: '-1', 'data-fokus': '' }, 'Welche Sprache wird gesprochen?'),
      el('p', { class: 'ef-lead klein' }, 'Danach richtet sich das Mitschreiben der Untertitel.'),
      el('div', { class: 'ef-wahl', role: 'radiogroup', 'aria-label': 'Sprache' }, Object.entries(L).map(([k, v]) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(k === cur), onclick: () => spracheSetzen(k) }, el('span', null, v[0]), k === cur ? icon('haken', 22, 2.4) : null))));
  };

  SCREENS.arbeit = () => {
    const w = S.work || {}, m = material(), list = SCHRITTE[w.art || 'sprache'];
    const box = el('div', { class: 'ef-s' },
      el('div', { class: 'ef-arbeit-kopf' }, el('canvas', { class: 'ef-daumen', id: 'ef-live', width: 144, height: 256, 'aria-hidden': 'true' }),
        el('div', { class: 'ef-arbeit-t' }, el('h1', { class: 'ef-h1 mittel', tabindex: '-1', 'data-fokus': '' }, 'Dein Video entsteht'), el('p', { class: 'ef-prozent', id: 'ef-prozent' }, '0 %'))),
      el('div', { class: 'ef-balken', role: 'progressbar', 'aria-label': 'Fortschritt', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0', id: 'ef-balken' }, el('i')),
      el('ol', { class: 'ef-schritte', id: 'ef-schritte' }, list.map(t => el('li', null, el('span', { class: 'ef-punkt', role: 'img', 'aria-label': 'kommt noch' }), el('span', null, t)))),
      el('div', { class: 'ef-karte ef-gehoert', id: 'ef-gehoert', hidden: true }, el('span', { class: 'ef-klein-t', id: 'ef-gehoert-k' }, 'Gerade gehört'), el('p', { id: 'ef-gehoert-t' })),
      // ein Tipp fürs nächste Video, solange man wartet (nur beim Sprechvideo; alle neun Sekunden der nächste)
      el('p', { class: 'ef-tipp', id: 'ef-tipp', hidden: true }, el('b', null, 'Tipp fürs nächste Video'), el('span', { id: 'ef-tipp-t' })),
      el('div', { class: 'ef-spacer' }),
      el('p', { class: 'ef-hinweis', id: 'ef-rest' }, WARTEN()),
      btn('Abbrechen', abbrechen, { id: 'ef-abbrechen' }));
    const c = box.querySelector('#ef-live'); if (m.thumb) daumenIn(c, m.thumb);
    return box;
  };
  const daumenIn = (v, c) => { try { const x = v.getContext('2d'), s = Math.max(v.width / c.width, v.height / c.height); x.fillStyle = '#000'; x.fillRect(0, 0, v.width, v.height); x.drawImage(c, (v.width - c.width * s) / 2, (v.height - c.height * s) / 2, c.width * s, c.height * s); } catch (e) { /* ohne Bild */ } };

  SCREENS.fertig = () => {
    const SP = SPx(), E = SP.exportState, r = S.bericht, alt = !E.res || veraltet();
    const neu = frisch; frisch = false;      // der Moment „fertig“: nur beim ersten Erscheinen nach dem Rechnen
    const f = SP.canvasSize ? SP.canvasSize() : { w: 9, h: 16 }, ww = Math.min(240, Math.round(391 * f.w / f.h)), hh = Math.round(ww * f.h / f.w);
    const spieler = el('div', { class: 'ef-spieler', style: `width:${ww}px;height:${hh}px` });
    if (E.url && !alt) {
      // Derselbe Spieler über jedes Auffrischen hinweg (etwa nach „Video sichern“): Ein Clip, der läuft, läuft weiter
      if (!fertigV || fertigV.url !== E.url) {
        const v = el('video', { src: E.url, playsinline: '', preload: 'metadata', 'aria-label': 'Dein fertiges Video' }), b = el('button', { type: 'button', class: 'ef-play', 'aria-label': 'Abspielen' }, icon('play', 30));
        const knopf = () => { const an = !v.paused && !v.ended; b.replaceChildren(icon(an ? 'pause' : 'play', 30)); b.setAttribute('aria-label', an ? 'Anhalten' : 'Abspielen'); b.classList.toggle('leise', an); };
        b.onclick = () => { if (v.paused || v.ended) v.play().catch(() => {}); else v.pause(); }; v.onclick = b.onclick;
        v.addEventListener('play', knopf); v.addEventListener('pause', knopf); v.addEventListener('ended', knopf);
        fertigV = { url: E.url, v, b };
      }
      if (S.poster && !fertigV.v.poster) fertigV.v.poster = S.poster;
      spieler.append(fertigV.v, fertigV.b);
      if (neu) selbstSpielen(fertigV.v);
    } else if (S.poster) spieler.append(el('img', { src: S.poster, alt: 'Vorschau deines Videos' }));
    // Wurde nichts kürzer (Gesang, oder es musste nichts raus), steht die Länge einmal da statt „0:11 wird zu 0:11“
    const nach = r ? r.after || SP.tl.dur : 0, gleich = r && r.before && zeit(r.before) === zeit(nach);
    const zeiten = !r || !r.before ? null : gleich ? el('div', { class: 'ef-zeiten' }, el('span', null, zeit(nach)))
      : el('div', { class: 'ef-zeiten' }, el('span', { class: 'vorher' }, zeit(r.before)), el('span', { role: 'img', 'aria-label': 'wird zu' }, icon('pfeil', 22, 2)), zaehlen(el('span', null, zeit(nach)), neu ? r.before : 0, nach));
    const share = teilenGeht(), saved = !!S.gespeichert && !alt;
    const main = alt ? btn('Neu berechnen', () => rechnen({ auto: false }), { cls: 'primary', icon: 'pfeil', id: 'ef-neu' })
      : saved ? btn('Gesichert', null, { icon: 'haken', disabled: true, id: 'ef-sichern' }) : btn('Video sichern', sichern, { cls: 'primary', icon: 'sichern', id: 'ef-sichern' });
    const hint = alt ? 'Seitdem hat sich etwas geändert.' : saved ? `Liegt in deiner Galerie${S.gespeichert.wo ? ' (' + S.gespeichert.wo + ')' : ''}.` : 'Landet in deiner Galerie im Ordner Schnittplatz.';
    return el('div', { class: 'ef-s' + (neu ? ' ef-frisch' : '') },
      el('div', { class: 'ef-kopf' }, el('h1', { class: 'ef-h1 mittel ohne', tabindex: '-1', 'data-fokus': '' }, 'Dein Clip ist fertig'), el('button', { type: 'button', class: 'ef-klein ohne-rand', onclick: neuesVideo, id: 'ef-neues' }, 'Neues Video')),
      spieler, zeiten,
      el('p', { class: 'ef-summe' }, zusammenfassung(r)),
      ansagenZeile(), gesangZeile(), regieTipp(r, alt),
      el('div', { class: 'ef-spacer' }),
      main, el('p', { class: 'ef-hinweis' }, hint),
      el('div', { class: share ? 'ef-zwei' : 'ef-eins' },
        share ? btn('Teilen', teilen, { icon: 'teilen', cls: saved ? 'primary' : '', disabled: alt, id: 'ef-teilen' }) : null,
        btn('Etwas ändern', aendern, { icon: 'regler', id: 'ef-aendern' })),
      btn('Alle Werkzeuge für Profis', () => zuProfi(), { cls: 'link', after: 'rechts' }));
  };
  function zusammenfassung(r) {
    if (!r) return '';
    // Gesang und Musik: sagen, was die App erkannt (oder auf Wunsch so behandelt) und getan hat. Ob gestimmt wurde, hängt an der
    // Stärke (Bildschirm „Gesang stimmen“) und daran, ob es eine Stimme zum Stimmen gibt.
    if (r.mode && r.mode !== 'sprache') {
      const SP = SPx(), wie = S.art === r.mode ? 'bearbeitet' : 'erkannt', stimmt = gesangLage() === 'stimmbar' && gesangStaerke() >= 0.005;
      if (r.mode === 'musikvideo') return `Als Musikvideo ${wie}: Bild auf deine Tonaufnahme gelegt${stimmt ? ', Gesang gestimmt' : ''}.`;
      if (r.mode === 'acapella') return `Als A cappella ${wie}: Stimmen übereinandergelegt, ${stimmt ? 'gestimmt und abgemischt' : 'abgemischt'}.`;
      return `Als ${(SP.MODES || {})[r.mode] || 'Musik'} ${wie}: ${stimmt ? 'gestimmt und abgemischt' : 'abgemischt, nicht gestimmt'}.`;
    }
    const l = [r.slips && zahl(r.slips, 'Versprecher', 'Versprecher'), r.fill && zahl(r.fill, 'Ähm', 'Ähms'), r.pauses && zahl(r.pauses, 'Pause', 'Pausen')].filter(Boolean);
    // ohne eigene Funde der Automatik: „Es musste nichts raus“, aber nicht, wenn deine Ansagen etwas herausgeschnitten haben
    const s = l.length ? und(l) + ' raus' : r.ansagenOk ? '' : 'Es musste nichts raus';
    const a = r.ansagenOk ? (r.ansagenOk === 1 ? ' Eine Ansage umgesetzt.' : ' ' + r.ansagenOk + ' Ansagen umgesetzt.') : '';
    // Studio-Look (app/studio.js): mehrere Szenen mit verschiedenem Licht, jede für sich gemessen
    const z = r.szenen > 1 ? ' ' + String(WORT[r.szenen - 2] || r.szenen).replace(/^./, c => c.toUpperCase()) + ' Szenen einzeln abgestimmt.' : '';
    // Videos und Fotos per Ansage (app/regie.js)
    const v = r.videos || {}, ein = (v.ein || 0) + (v.fotos || 0), dazu = [v.ein && zahl(v.ein, 'Video', 'Videos'), v.fotos && zahl(v.fotos, 'Bild', 'Bilder')].filter(Boolean);
    const w = (ein ? ' ' + und(dazu).replace(/^./, c => c.toUpperCase()) + ' eingeblendet.' : '') + (v.rein ? ' ' + zahl(v.rein, 'Video', 'Videos').replace(/^./, c => c.toUpperCase()) + ' reingeschnitten.' : '');
    return ((s ? s.charAt(0).toUpperCase() + s.slice(1) + '.' : '') + a + w + z).trim();
  }

  // Aus „Voll. Die App macht Licht und Farben.“ wird „voll.“: Die Zeile nennt davor schon das Werkzeug, und mehr passt nicht hin
  const knapp = s => { const a = String(s).split('. ')[0].replace(/\.$/, ''); return a.charAt(0).toLowerCase() + a.slice(1) + '.'; };
  SCREENS.aendern = () => {
    const SP = SPx(), d = S.entwurf, P = SP.P, mu = P.music && P.assets[P.music.asset];
    const seg = (label, key, opts) => el('div', { class: 'ef-seg', role: 'group', 'aria-label': label }, opts.map(([k, l]) => el('button', { type: 'button', 'aria-pressed': String(d[key] === k), onclick: () => { d[key] = k; render(); } }, l)));
    const runs = runsOhneAnsage().length, worte = d.schrift !== 'aus' && zeilen().length > 0;
    // Gesang (mehrere Spuren übereinander): Dort wird nichts herausgeschnitten, Untertitel gibt es nur mit Liedtext, und die
    // Musik ist eine der Spuren. Diese Abschnitte stehen darum nur beim Sprechvideo.
    const lied = !!P.multi, liedtext = lied && ((P.words || {})[P.multi.base] || []).length > 0, gl = gesangLage(), G = GS();
    // „Gesang stimmen“: beim Lied die erste Zeile (dort geht es darum), beim Sprechvideo die letzte (dort schaltet sie das
    // Stimmen nur von Hand ein, falls die App ein Lied für gesprochen hält)
    const gesangReihe = gl && G ? el('li', null, el('button', { type: 'button', class: 'ef-mehr', onclick: () => go('gesang'), id: 'ef-gesang' }, icon('mikro'), el('span', { class: 'ef-zeile-t' }, el('span', null, gl === 'sprache' ? 'Hier wird gesungen' : 'Der Gesang soll anders klingen'), el('span', null, 'Gesang stimmen: ' + (gl === 'stimmbar' ? knapp(G.zeile(gesangStaerke())) : gl === 'offen' ? 'keinen Gesang erkannt.' : 'aus.'))), icon('rechts', 20, 2))) : null;
    return el('div', { class: 'ef-s' },
      el('div', { class: 'ef-kopf zurueck' }, ib('links', 'Zurück, nichts ändern', () => back()), el('h1', { class: 'ef-h1 klein', tabindex: '-1', 'data-fokus': '' }, 'Was soll anders sein?')),
      // Zuerst, was nach dem ersten Ansehen am häufigsten stört, in den Worten, die man dafür hat („Ein Wort ist falsch“, „Da fehlt
      // etwas“); darunter klein das Werkzeug. Dann Bild und Geräusch, zuletzt die Einstellungen. Eine Liste, damit der Bildschirm bei höchstens acht Bedienelementen bleibt (E2).
      el('ul', { class: 'ef-abschnitt ef-mehrliste' },
        lied ? gesangReihe : null,
        worte ? el('li', null, el('button', { type: 'button', class: 'ef-mehr', onclick: () => { wortOffen = null; wortFrage = null; wortMax = 200; go('woerter'); }, id: 'ef-woerter' }, icon('stift'), el('span', { class: 'ef-zeile-t' }, el('span', null, 'Ein Wort ist falsch'), el('span', null, 'Untertitel prüfen und verbessern.')), icon('rechts', 20, 2))) : null,
        runs ? el('li', null, el('button', { type: 'button', class: 'ef-mehr', onclick: () => go('raus'), id: 'ef-raus' }, icon('schere'), el('span', { class: 'ef-zeile-t' }, el('span', null, 'Da fehlt etwas'), el('span', null, runs === 1 ? 'Eine Stelle ist raus. Hol sie zurück.' : `${runs} Stellen sind raus. Hol sie zurück.`)), icon('rechts', 20, 2))) : null,
        el('li', null, el('button', { type: 'button', class: 'ef-mehr', onclick: () => go('bild'), id: 'ef-bild' }, icon('licht'), el('span', { class: 'ef-zeile-t' }, el('span', null, 'Zu hell, zu dunkel, zu bunt'), el('span', null, 'Bildbearbeitung: ' + knapp(bildZeile(staerke())))), icon('rechts', 20, 2))),
        TON() && !lied ? el('li', null, el('button', { type: 'button', class: 'ef-mehr', onclick: () => go('schnittton'), id: 'ef-schnittton' }, icon('musik'), el('span', { class: 'ef-zeile-t' }, el('span', null, 'Das Geräusch beim Schnitt stört'), el('span', null, 'Ton am Schnitt: ' + TON().ARTEN[tonJetzt()].name + '.')), icon('rechts'))) : null,
        lied ? null : gesangReihe),
      lied ? null : el('section', { class: 'ef-abschnitt' }, el('h2', null, 'Wie viel rausschneiden?'), el('p', null, 'Weniger lässt mehr Pausen zum Atmen. Mehr macht dein Video schneller.'), seg('Wie viel rausschneiden?', 'menge', [['weniger', 'Weniger'], ['normal', 'Normal'], ['mehr', 'Mehr']])),
      lied && !liedtext ? null : el('section', { class: 'ef-abschnitt' }, el('h2', null, 'Untertitel'), el('p', null, 'Wort für Wort zum Mitlesen, auch ohne Ton.'), seg('Untertitel', 'schrift', [['aus', 'Aus'], ['normal', 'Normal'], ['gross', 'Groß']])),
      lied ? null : el('section', { class: 'ef-abschnitt' }, el('h2', null, 'Musik'),
        mu ? [el('p', { class: 'ef-name' }, mu.name), el('div', { class: 'ef-reihe' }, seg('Musik', 'musik', [['leiser', 'Leiser'], ['normal', 'Normal'], ['lauter', 'Lauter']]), ib('weg', 'Musik entfernen', musikWeg, { cls: 'ef-weg' }))]
          : [el('p', null, 'Nur Musik, die du verwenden darfst.'), el('button', { type: 'button', class: 'ef-klein links', onclick: musikDazu }, icon('musik', 20, 1.8), 'Musik hinzufügen')]),
      el('section', { class: 'ef-abschnitt ohne-linie' }, el('h2', null, 'Stil'), el('div', { class: 'ef-chips', role: 'radiogroup', 'aria-label': 'Stil' }, STILE.map(([k, name]) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(d.stil === k), onclick: () => { d.stil = k; render(); } }, name)))),
      el('div', { class: 'ef-spacer' }),
      btn('Übernehmen', uebernehmen, { cls: 'primary', id: 'ef-uebernehmen' }));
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
    return el('div', { class: 'ef-s' },
      el('div', { class: 'ef-kopf zurueck' }, ib('links', 'Zurück', () => back()), el('h1', { class: 'ef-h1 klein', tabindex: '-1', 'data-fokus': '' }, 'Welcher Ton am Schnitt?')),
      el('p', { class: 'ef-lead klein' }, 'Tipp einen an, dann hörst du ihn. ' + (n === 0 ? 'Dieses Video hat gerade keinen Übergang, es bleibt also still.' : n === 1 ? 'In diesem Video kommt er an einer Stelle.' : `In diesem Video kommt er an ${n} Stellen.`)),
      el('div', { class: 'ef-wahl ef-toene', role: 'radiogroup', 'aria-label': 'Ton am Schnitt' }, T.LISTE.map(k => el('button', { type: 'button', role: 'radio', 'aria-checked': String(k === jetzt), 'data-ton': k, onclick: () => tonNehmen(k) },
        el('span', { class: 'ef-zeile-t' }, el('span', null, T.ARTEN[k].name), el('span', null, T.ARTEN[k].text)), k === jetzt ? icon('haken', 22, 2.4) : null))));
  };

  /* ---------- Bildbearbeitung: wie stark (docs/ABNAHME.md, B17) ---------- */
  // Ein Regler von 0 % (dein Video, wie du es gefilmt hast) bis 100 % (alles, was die App am Bild macht: Belichtung und
  // Kontrast der Automatik, Farben des Stils, Schärfe, Korn). Die Vorschau zeigt ein Bild aus deinem Video zweimal, ohne und
  // mit voller Bearbeitung, und legt beide übereinander, so wie es der Grader beim Sichern tut. Wie beim Ton am Schnitt
  // gilt die Wahl erst mit „Übernehmen“; „Zurück, nichts ändern“ verwirft sie. Gemerkt wird sie auch für die nächsten Videos.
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
    c.classList.add('da'); const w = c.parentNode && c.parentNode.querySelector('.ef-bild-warte'); if (w) w.remove();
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
    return el('div', { class: 'ef-s' },
      el('div', { class: 'ef-kopf zurueck' }, ib('links', 'Zurück', () => back()), el('h1', { class: 'ef-h1 klein', tabindex: '-1', 'data-fokus': '' }, 'Wie stark bearbeiten?')),
      el('p', { class: 'ef-lead klein' }, 'Licht, Kontrast und Farben. Nach links bleibt mehr vom Original.'),
      el('div', { class: 'ef-bild' }, cv, paar ? null : el('p', { class: 'ef-bild-warte', id: 'ef-bild-warte', 'aria-live': 'polite' }, paarFehler ? 'Die Vorschau geht gerade nicht. Der Regler wirkt trotzdem.' : 'Bild wird geladen …')),
      el('div', { class: 'ef-wert' }, el('span', null, 'Bearbeitung'), wert),
      r,
      el('div', { class: 'ef-enden', 'aria-hidden': 'true' }, el('span', null, 'Original'), el('span', null, 'Voll')),
      el('div', { class: 'ef-spacer' }),
      btn('Übernehmen', () => { r.dispatchEvent(new Event('change')); uebernehmen(); }, { cls: 'primary', id: 'ef-bild-ok' }));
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
  const gesangZahl = () => { const dv = gs && gs.dev(), v = gs && gs.z.vorher; return dv ? `Deine Töne liegen im Mittel ${Math.round(dv[0])} Cent neben dem Ton, gestimmt ${Math.round(dv[1])} Cent. Ein Halbton hat 100.` : typeof v === 'number' ? `Deine Töne liegen im Mittel ${Math.round(v)} Cent neben dem Ton. Ein Halbton hat 100.`
    // von Hand als Gesang, aber nirgends ein gehaltener Ton (etwa ein Sprechvideo): Die Zeile bleibt nicht leer
    : gs && gs.z.bereit && !gs.z.keine ? 'In dieser Aufnahme hört die App keine gehaltenen Töne. Darum kann sie nicht sagen, wie weit du neben dem Ton liegst.' : ''; };
  // Zustand der Vorschau in die Anzeige (ohne den Bildschirm neu aufzubauen: Der Regler behält den Finger)
  function gesangNeu() {
    if (S.screen !== 'gesang' || !gs) return; const z = gs.z, $ = id => D.getElementById(id), an = gs.spielt();
    const p = $('ef-gs-play'); if (p) { p.disabled = !z.bereit; if (p.dataset.an !== String(an)) { p.dataset.an = String(an); p.replaceChildren(icon(an ? 'pause' : 'play', 26)); p.setAttribute('aria-label', an ? 'Anhalten' : 'Abspielen'); } }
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
    const kopf = el('div', { class: 'ef-kopf zurueck' }, ib('links', 'Zurück', () => back()), el('h1', { class: 'ef-h1 klein', tabindex: '-1', 'data-fokus': '' }, 'Gesang stimmen'));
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
      return el('div', { class: 'ef-s' }, kopf,
        el('p', { class: 'ef-lead klein' }, lage === 'sprache' ? 'Die App hat in diesem Video Sprache gehört, keinen Gesang. Darum hat sie geschnitten und nichts gestimmt.' : lage === 'offen' ? 'Die App hält diese Stimme für gesprochen und hat sie darum nicht gestimmt.' : 'In diesem Video gibt es keine Stimme zum Stimmen.'),
        lage ? el('section', { class: 'ef-karte ef-gs-an' }, el('h2', null, 'Wird hier gesungen?'), el('p', null, lage === 'sprache' ? 'Dann bearbeitet die App das Video als Gesang: Sie stimmt die Töne und mischt die Stimme ab. Versprecher und Pausen schneidet sie dann nicht heraus, und Untertitel gibt es nicht.' : 'Dann stimmt die App die Töne trotzdem. Wie stark, stellst du danach ein.')) : null,
        el('div', { class: 'ef-spacer' }),
        lage ? btn(lage === 'sprache' ? 'Als Gesang bearbeiten' : 'Trotzdem stimmen', an, { cls: 'primary', icon: 'mikro', id: 'ef-gs-an' }) : null);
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
    return el('div', { class: 'ef-s' }, kopf,
      el('p', { class: 'ef-lead klein' }, 'Die App rückt jeden Ton auf seine Höhe. Hör dir an, was das ausmacht, und stell ein, wie stark.'),
      el('div', { class: 'ef-gs' },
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
      el('p', { class: 'ef-gs-zahl', id: 'ef-gs-zahl' }, gesangZahl()),
      el('div', { class: 'ef-spacer' }),
      btn('Übernehmen', () => { gesangSetzen(+r.value / 100); uebernehmen(); }, { cls: 'primary', id: 'ef-gs-ok' }),
      SP.P.multi && SP.P.multi.kind === 'gesang' && d ? btn('Hier wird gesprochen, nicht gesungen', () => { d.art = 'sprache'; uebernehmen(); }, { cls: 'link', id: 'ef-gs-sprache' }) : null);
  };
  // Die Zeile unter dem fertigen Video: was mit dem Gesang geschehen ist, und der Weg zum Anhören
  const gesangZeile = () => {
    const lage = gesangLage(), G = GS(); if (!G || (lage !== 'stimmbar' && lage !== 'offen')) return null; const x = gesangStaerke();
    return el('button', { type: 'button', class: 'ef-mehr', onclick: () => { aendern(); go('gesang', { replace: true }); }, id: 'ef-gesang' }, icon('mikro'),
      el('span', { class: 'ef-zeile-t' }, el('span', null, lage === 'offen' ? 'Gesang nicht gestimmt' : x < 0.005 ? 'Autotune ist aus' : `Gesang gestimmt: ${G.prozent(x)} (${G.stufe(x).name})`), el('span', null, lage === 'offen' ? 'Die App hat keinen Gesang erkannt.' : 'Anhören und Stärke wählen')), icon('rechts', 20, 2));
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
    SP.retext(z.asset, z.ids, neu);        // gleich viele Wörter behalten ihre Zeiten, sonst wird in der Zeile neu verteilt
    const alt = z.text.split(' '), tok = neu ? neu.split(' ') : [];
    if (T && tok.length === alt.length) {
      const paare = []; for (let n = 0; n < tok.length; n++) if (tok[n] !== alt[n]) { const a = T.teile(alt[n])[1], b = T.teile(tok[n])[1]; if (a && b && a !== b) paare.push([a, b]); }
      // Der Titel über dem Video ist aus denselben Wörtern gebaut: Er folgt der Berichtigung
      const t0 = (SP.P.title && SP.P.title.text) || ''; let t = t0; for (const [a, b] of paare) t = t.replace(wortRegel(a), (m, v) => v + b);
      if (t !== t0) SP.edit('Text geändert', P => { P.title.text = t; });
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
          el('button', { type: 'submit', class: 'ef-ib ef-ja', 'aria-label': 'Zeile übernehmen', title: 'Zeile übernehmen' }, icon('haken', 24, 2)), ib('weg', 'Abbrechen, Zeile lassen', () => zu(z.i))));
      }
      const auf = () => {
        wortOffen = key; wortFrage = null; render();
        const e = root.querySelector('#ef-zi'); if (!e) return;
        e.focus({ preventScroll: true }); try { e.setSelectionRange(e.value.length, e.value.length); } catch (x) { /* ohne Marke */ }
        setTimeout(() => { if (e.isConnected) e.scrollIntoView({ block: 'center', behavior: bewegt() ? 'smooth' : 'auto' }); }, 300);     // die Tastatur schiebt das Feld sonst aus dem Bild
      };
      return el('li', null, el('button', { type: 'button', class: 'ef-uz', id: 'ef-z-' + z.i, disabled: !z.eins, onclick: auf }, el('span', { class: 'ef-klein-t' }, zeit(z.t0)), el('span', { class: 'ef-uz-t' }, z.text), icon('stift', 18, 1.8)));
    };
    return el('div', { class: 'ef-s' }, kopf(null, null),
      el('h1', { class: 'ef-h1', tabindex: '-1', 'data-fokus': '' }, 'Untertitel prüfen'),
      el('p', { class: 'ef-lead klein' }, Z.length ? 'Steht ein Wort falsch da? Tippe die Zeile an und schreib sie richtig. Ein leeres Feld nimmt die Zeile heraus.' : 'In diesem Video stehen keine Untertitel.'),
      f ? el('div', { class: 'ef-merkfrage', role: 'group', 'aria-label': 'Schreibweise merken' },
        el('p', null, `„${f.von}“ immer als „${f.zu}“ schreiben?`),
        el('p', { class: 'ef-klein-t' }, 'Gilt auch für deine nächsten Videos.' + (f.n ? (f.n === 1 ? ' In diesem Video steht es noch einmal.' : ` In diesem Video steht es noch ${f.n}-mal.`) : '')),
        el('div', { class: 'ef-reihe' }, el('button', { type: 'button', class: 'ef-klein', id: 'ef-merken', onclick: wortMerken }, 'Ja, merken'), el('button', { type: 'button', class: 'ef-klein', onclick: () => { wortFrage = null; render(); } }, 'Nein'))) : null,
      el('ul', { class: 'ef-liste ef-uzl' }, Z.slice(0, wortMax).map(zeile), Z.length > wortMax ? el('li', null, el('button', { type: 'button', class: 'ef-klein', onclick: () => { wortMax += 200; render(); } }, 'Weitere Zeilen zeigen')) : null),
      gem.length ? el('section', { class: 'ef-abschnitt ohne-linie' }, el('h2', null, 'Gemerkte Schreibweisen'),
        el('ul', { class: 'ef-liste' }, gem.slice(0, 50).map(x => el('li', null, el('div', { class: 'ef-liste-t' }, el('span', null, `${x.von} → ${x.zu}`)), ib('weg', `„${x.von}“ nicht mehr merken`, () => { T.vergessen(x.von); render(); }))))) : null,
      el('div', { class: 'ef-spacer' }),
      btn('Fertig', () => back(), { cls: 'primary' }));
  };

  SCREENS.raus = () => {
    const SP = SPx(), runs = runsOhneAnsage();
    return el('div', { class: 'ef-s' }, kopf(null, null),
      el('h1', { class: 'ef-h1', tabindex: '-1', 'data-fokus': '' }, 'Herausgeschnitten'),
      el('p', { class: 'ef-lead klein' }, 'Fehlt dir etwas? Hol es zurück.'),
      el('ul', { class: 'ef-liste' }, runs.slice(0, 80).map(x => {
        const k = SP.take(x.k), W = k ? SP.wordsOf(k).filter(w => x.ids.includes(w.i)) : [], drin = W.length > 0 && W.every(w => SP.isKept(k, w));
        return el('li', null, el('div', { class: 'ef-liste-t' }, el('span', { class: 'ef-klein-t' }, ART[x.kind] || x.why || 'Herausgeschnitten'), el('q', null, (x.text.length > 90 ? x.text.slice(0, 90) + ' …' : x.text).replace(/[,;:]+$/, ''))),
          el('button', { type: 'button', class: 'ef-klein', disabled: !k, onclick: () => zurueckholen(x, !drin) }, drin ? 'Wieder raus' : 'Zurückholen'));
      })),
      el('div', { class: 'ef-spacer' }),
      btn('Fertig', () => back(), { cls: 'primary' }));
  };

  /* ---------- Abläufe ---------- */
  // Ein Video holen: aus der Galerie (auch mehrere), mit der Kamera („Jetzt filmen“) oder eine Aufnahme, die noch auf die
  // Seite wartet (abholen). Danach geht es gleich weiter, egal woher es kommt.
  async function waehlen(o = {}) {
    const SP = await warte(), feld = D.getElementById('pick');
    if (feld) {
      if (o.filmen) feld.setAttribute('capture', 'user'); else feld.removeAttribute('capture');
      // Nichts bekommen (Kamera ohne Aufnahme zu, Aufnahme inzwischen gelöscht): den Startbildschirm auffrischen
      feld.oncancel = () => { if (S.screen === 'start') render(); };
    }
    SP.pick(o.abholen ? 'video/x-aufnahme' : o.filmen ? 'video/*' : 'video/*,.mp4,.mov,.m4v,.webm,.mkv', !o.filmen && !o.abholen, async files => {
      if (S.work) return;
      // ein neues Video ist ein neues Projekt; das alte bleibt unter „Projekte“. Auch nach dem Beispiel (sonst nähme es dessen Titel mit)
      // und nach einer Datei, die kein Video war: Eine Tondatei würde sonst als Musik unter dem nächsten Video liegen bleiben
      if (SP.P.demo || SP.P.takes.length || videoLaedt() || Object.values(SP.P.assets || {}).some(a => a.kind === 'audio' || a.kind === 'video')) SP.startFresh();
      S.demo = false; S.bericht = null; S.gespeichert = null; S.zurueck = []; S.poster = null; S.art = undefined; S.alle = false;
      S.waehlt = true; ladeP = 0;
      go('stil', { reset: true }); S.stack = ['start'];
      try {
        // Erst Kopien alter Videos löschen (app/bridge.js): Die Kopie des neuen braucht den Platz und ist dann die dritte
        if (window.__spApp && window.__spApp.aufraeumen) await window.__spApp.aufraeumen(2);
        // Mehrere Videos: in der Reihenfolge, in der sie aufgenommen wurden (die Auswahl am Handy liefert sie oft rückwärts).
        // Danach zählen auch die Ansagen: „Video zwei“ ist das zweite Zusatzvideo in dieser Reihenfolge.
        const reihe = [...files]; if (reihe.length > 1 && reihe.every(f => f.lastModified > 0)) reihe.sort((x, y) => x.lastModified - y.lastModified);
        await SP.addFiles(reihe);
      } catch (e) { console.error(e); }                              // der Bildschirm zeigt dann „ließ sich nicht öffnen“ statt für immer „wird geladen“
      finally { S.waehlt = false; }
      // Das Projekt heißt wie das Video: so findet man es unter „Projekte“ und in der Galerie („urlaub-clip.mp4“)
      const v = files.find(f => /^video\//.test(f.type)) || files[0], name = v && String(v.name || '').replace(/\.[^.]+$/, '').trim().slice(0, 48);
      if (name && SP.P.name === 'Neues Projekt' && SP.P.takes.length) SP.edit('Name', P => { P.name = name + ' – Clip'; });
      if (S.screen === 'stil') render();
    });
    if (feld) feld.removeAttribute('capture');      // gilt nur für diesen einen Aufruf; dasselbe Feld holt auch Musik und Bilder
  }
  async function beispiel() {
    const SP = await warte();
    if (!SP.P.demo || SP.history.undo.length) await SP.loadDemo();
    S.demo = true; S.bericht = null; S.gespeichert = null; S.zurueck = []; S.poster = null; S.art = undefined; S.alle = false;
    go('stil', { reset: true }); S.stack = ['start'];
  }
  async function extrasDazu() {
    const SP = await warte();
    SP.pick('audio/*,image/*,.mp3,.wav,.m4a,.ogg,.aac', true, async files => { await SP.addFiles(files); render(); });
  }
  async function musikDazu() {
    const SP = await warte();
    SP.pick('audio/*,.mp3,.wav,.m4a,.ogg,.aac', false, async files => { await SP.addFiles(files); render(); });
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

  // Nach der Automatik: was im einfachen Modus eingestellt ist und die Automatik nicht kennt
  function nachher() {
    const SP = SPx(), P = SP.P, c = SP.CAPS && SP.CAPS[P.captions.style];
    SP.edit('Einfach: Einstellungen', Q => {
      if (S.schrift === 'aus') Q.captions.on = false;
      else if (c && c.size) Q.captions.size = Math.round(c.size * (S.schrift === 'gross' ? 1.2 : 1) * ((Q.regie && Q.regie.caps) || 1));
      if (Q.music && S.musikBasis != null) Q.music.vol = +(S.musikBasis * ({ leiser: 0.55, lauter: 1.6 }[S.musik] || 1)).toFixed(3);
    });
    for (const z of S.zurueck) { const k = SP.P.takes.find(t => t.asset === z.asset && SP.wordsOf(t).some(w => z.ids.includes(w.i))); if (k) SP.cutWords(k, z.ids, true); }
  }

  async function rechnen(o = {}) {
    const SP = await warte(); if (S.work) return;
    // „Los geht’s“ geht sofort (L3): Wird das Video noch gelesen, läuft das hinter dem Fortschritt zu Ende
    const liest = () => !!(SP.importing && SP.importing()) || !!S.waehlt, laedt = liest();
    if (laedt && !o.auto) { SP.toast('Dein Video wird noch geladen.'); return; }
    if (!laedt && !SP.P.takes.length) return;
    if (SP.locked && SP.locked()) { SP.toast('Gerade läuft noch etwas. Versuch es gleich noch einmal.'); return; }
    const zurueckZu = S.screen === 'arbeit' ? 'stil' : S.screen === 'aendern' || S.screen === 'bild' || S.screen === 'gesang' ? 'fertig' : S.screen;
    // Die Schritte auf dem Bildschirm: die des Lieds, wenn ein Lied nur neu berechnet wird (etwa nach „Gesang stimmen“) oder
    // von Hand als Gesang gilt; sonst die des Sprechvideos, bis die Automatik Stimmen übereinanderlegt (fortschritt)
    const w = S.work = { ctl: new AbortController(), phase: laedt ? 'laden' : o.auto ? 'auto' : 'export', p: 0, rest: 0, art: (o.auto ? S.art === 'gesang' : !!SP.P.multi) ? 'musik' : 'sprache', auto: !!o.auto };
    S.fehler = ''; go('arbeit', { replace: true });
    let fertig = false;
    // Was die App in Schritt 2 schon hört, übernimmt die Automatik. Braucht sie es nicht (der Text ist schon da, es ist Gesang), hört das auf
    const vh = SP.asr && SP.asr.run; if (vh && vh.vor && (S.demo || S.art === 'gesang' || !o.auto || ((SP.P.words || {})[vh.asset] || []).length)) vorStop();
    try {
      if (laedt) {
        while (liest() && !w.ctl.signal.aborted) await SP.sleep(120);
        if (w.ctl.signal.aborted || !SP.P.takes.length) return;      // nicht zu öffnen: Der Bildschirm davor sagt es und bietet ein anderes Video an
        w.phase = 'auto';
      }
      if (o.auto) {
        // Das Beispiel ist gezeichnet und spricht mit Pieptönen: ohne feste Art hielte die Automatik es für Gesang
        const X = SP.auto, res = await X.start({ style: S.stil, menge: S.menge, bild: S.bild, caps: S.schrift !== 'aus', export: false, mode: S.demo ? 'sprache' : S.art || 'auto', alle: S.art === 'gesang' || !!S.alle, tune: typeof S.gesang === 'number' ? S.gesang : undefined, schnitt: S.schnittton || undefined, regie: S.regie === 'an' });
        if (!res) { if (X.err) S.fehler = X.err; return; }
        S.liefRegie = S.regie;
        S.bericht = res; S.projekt = SP.P.id; S.musikBasis = SP.P.music ? SP.P.music.vol : null;
        nachher();
      } else nachher();
      if (w.ctl.signal.aborted) return;
      w.phase = 'export'; w.p0 = o.auto ? 0.75 : 0;
      const ok = await SP.startExport({ auto: true, signal: w.ctl.signal, onStep: x => { w.p = x.p || 0; w.rest = x.rest || 0; if (x.canvas) { w.canvas = x.canvas; vorschaubild(w); } } });
      if (!ok) return;
      S.gespeichert = null; S.stand = SP.exportState.stand;
      if (o.auto && !S.demo && S.clips < 99) { S.clips++; merken(); }
      try { if (w.poster) S.poster = w.poster; } catch (e) { /* ohne Vorschaubild */ }
      fertig = true;
    } finally {
      S.work = null; inertNow();
      if (!fertig && o.vorher) { Object.assign(S, o.vorher); merken(); }   // abgebrochen: die Wahl gilt wieder wie vorher
      if (fertig) { frisch = true; haptik('fertig'); go('fertig', { replace: true }); }
      else { go(zurueckZu, { replace: true }); if (S.fehler) { haptik('fehler'); SPx().toast(S.fehler, { kind: 'fehler' }); } }
    }
  }
  function abbrechen() {
    const SP = SPx(), w = S.work; if (!w) return;
    // Wer abbricht, will Ruhe: Zurück in Schritt 2 hört die App diesen Videos nicht gleich wieder zu
    if (SP.asr) for (const k of SP.P.takes) vorAus.add(vorKey(SP, k.asset));
    w.ctl.abort(); if (SP.auto && SP.auto.run) SP.auto.run.ctl.abort();
    if (SP.exportState.run) SP.exportState.run.ctl.aborted = true;
  }
  // Fortschritt: Video zu Ende lesen (falls nötig), Automatik bis drei Viertel, dann das Berechnen des Videos.
  // Eine Quelle für den Bildschirm (tick) und für die Benachrichtigung der App (SP.einfach.arbeit, app/hintergrund.js).
  function fortschritt() {
    const SP = SPx(), w = S.work; if (!w) return null;
    const R = SP && SP.auto && SP.auto.run;
    let p = 0, at = w.phase === 'export' ? 'export' : 'hoeren', said = '', text = '';
    if (w.phase === 'laden') { p = 0.02 * ladeP; text = 'Dein Video wird gelesen.'; }
    else if (w.phase === 'auto' && R) { p = Math.min(0.75, R.p || 0); at = R.at || 'hoeren'; said = R.said || ''; text = R.text || ''; if (R.steps && R.steps[1] && R.steps[1][0] === 'sync') w.art = 'musik'; }
    else if (w.phase === 'export') { p = w.p0 + (1 - w.p0) * w.p; at = 'export'; }
    // Der Balken läuft nie zurück (zwischen Lesen und Zuhören beginnt die Automatik bei null)
    p = w.pmax = Math.max(w.pmax || 0, p);
    return { p, at, said, text, schritt: w.phase === 'laden' ? 'Video wird gelesen' : SCHRITTE[w.art][STUFE[at] ?? 0] };
  }
  // Tipps fürs nächste Video, für Leute, die zum ersten Mal eins machen (docs/ABNAHME.md, E11): kurz, eine Sache je Tipp
  const TIPPS = ['Sag im ersten Satz, worum es geht.', 'Schau in die Kamera, nicht auf dich selbst.', 'Stell dich ans Fenster. Licht von vorn macht das Bild schöner.', 'Versprochen? Sag den Satz einfach noch einmal. Den ersten Anlauf schneidet die App heraus.', 'Kurz ist gut. Zwanzig bis vierzig Sekunden reichen oft.', 'Halte das Handy hochkant und ruhig.'];
  // Was zum Warten zu sagen ist: Die App arbeitet im Hintergrund weiter (G1), im Browser muss die Seite offen bleiben
  const WARTEN = rest => {
    const hg = !!(window.SP_HG && window.SP_HG.app), noch = rest > 2 ? 'Noch etwa ' + (rest > 90 ? Math.round(rest / 60) + ' Minuten' : Math.max(5, Math.round(rest / 5) * 5) + ' Sekunden') + '. ' : '';
    if (hg) return noch + 'Du kannst die App verlassen oder das Handy sperren. Schnittplatz arbeitet weiter und meldet sich.';
    return noch ? noch + 'Lass die App so lange offen.' : 'Lass die App offen, dann geht es am schnellsten.';
  };
  // Vorschaubild für das fertige Video: ein Bild aus dem Berechnen. Nicht an die Anzeige gebunden, die steht bei verdeckter Seite.
  const vorschaubild = w => { if (w.poster || !w.canvas || !(w.p > 0.3)) return; try { const t = D.createElement('canvas'), s = 360 / Math.max(w.canvas.width, w.canvas.height); t.width = Math.round(w.canvas.width * s); t.height = Math.round(w.canvas.height * s); t.getContext('2d').drawImage(w.canvas, 0, 0, t.width, t.height); w.poster = t.toDataURL('image/jpeg', 0.82); } catch (e) { w.poster = ''; } };
  function tick() {
    const w = S.work; if (!w || S.screen !== 'arbeit') return;
    const $ = id => root.querySelector('#' + id), { p, at, said, text } = fortschritt();
    const pc = Math.max(0, Math.min(100, Math.floor(p * 100))), bar = $('ef-balken');
    if (bar) { bar.firstChild.style.width = pc + '%'; bar.setAttribute('aria-valuenow', String(pc)); }
    const pr = $('ef-prozent'); if (pr) pr.textContent = pc + ' %';
    const ol = $('ef-schritte'), st = STUFE[at] ?? 0;
    if (ol) {
      const list = SCHRITTE[w.art];
      [...ol.children].forEach((li, i) => {
        const cls = i < st ? 'fertig' : i === st ? 'jetzt' : '';
        if (li.className !== cls) { li.className = cls; const d = li.firstChild; d.setAttribute('aria-label', cls === 'fertig' ? 'erledigt' : cls === 'jetzt' ? 'läuft gerade' : 'kommt noch'); d.replaceChildren(cls === 'fertig' ? icon('haken', 16, 3) : ''); }
        if (li.lastChild.textContent !== list[i]) li.lastChild.textContent = list[i];
      });
    }
    const g = $('ef-gehoert'), gt = $('ef-gehoert-t'), gk = $('ef-gehoert-k');
    if (g) {
      // „Sprachmodell laden, 12 % von 261 MB“ klingt nach Herunterladen; es liegt in der App. Darum ohne die Größe.
      const klar = String(text || '').replace(/^Sprachmodell laden, (\d+) % von \d+ MB$/, 'Die Spracherkennung wird geladen, $1 %').replace(/^Sprachmodell aus dem Speicher$/, 'Die Spracherkennung ist bereit').replace(/^Sprachmodell starten$/, 'Die Spracherkennung startet');
      const zeigen = at === 'hoeren' && said ? '„' + (said.length > 110 ? '… ' + said.slice(-110).replace(/^\S*\s/, '') : said) + '“' : klar && w.phase !== 'export' ? klar : '';
      g.hidden = !zeigen; if (zeigen && gt.textContent !== zeigen) gt.textContent = zeigen; gk.textContent = at === 'hoeren' && said ? 'Gerade gehört' : 'Gerade';
    }
    const rest = $('ef-rest');
    if (rest) { const t = WARTEN(w.phase === 'export' ? w.rest : 0); if (rest.textContent !== t) rest.textContent = t; }
    const tp = $('ef-tipp'), tt = $('ef-tipp-t');
    if (tp && tt) { w.tippAb = w.tippAb || Date.now(); const zeig = w.art !== 'musik' && w.phase !== 'laden', s = TIPPS[Math.floor((Date.now() - w.tippAb) / 9000) % TIPPS.length]; if (tp.hidden === zeig) tp.hidden = !zeig; if (zeig && tt.textContent !== s) tt.textContent = s; }
    const now = performance.now();
    if (w.canvas && (!w.drawn || now - w.drawn > 250)) { w.drawn = now; const c = $('ef-live'); if (c) daumenIn(c, w.canvas); vorschaubild(w); }
    tickRaf = requestAnimationFrame(tick);
  }

  // Der Moment „fertig“ (docs/ABNAHME.md, E10): Der Clip läuft einmal von selbst los, mit Ton. Wer zum ersten Mal ein Video
  // macht, soll das Ergebnis sehen, ohne erst den Knopf zu suchen. Nur wenn die App zu sehen ist (sonst tönte das Handy in
  // der Tasche); wurde im Hintergrund fertig gerechnet, läuft er los, sobald man zurückkommt.
  function selbstSpielen(v) {
    const los = () => { if (v.isConnected && S.screen === 'fertig' && v.paused && !v.ended && D.visibilityState === 'visible') v.play().catch(() => {}); };
    if (D.visibilityState === 'visible') { setTimeout(los, 420); return; }
    const f = () => { if (D.visibilityState !== 'visible') return; D.removeEventListener('visibilitychange', f); setTimeout(los, 420); };
    D.addEventListener('visibilitychange', f);
  }

  async function sichern() {
    const SP = SPx(), E = SP.exportState; if (!E.res) return false;
    const b = root.querySelector('#ef-sichern'); if (b) b.disabled = true;
    const ok = await SP.saveFile(E.name, E.res.blob);
    // Auf „Dein Clip ist fertig“ sagen es der Knopf („Gesichert“) und die Zeile darunter; eine Meldung obendrauf verdeckte
    // dort nur die Überschrift. Woanders (Sichern aus einer Rückfrage) kommt die Meldung weiter.
    if (ok) { S.gespeichert = { at: Date.now(), wo: window.SPAppNative ? 'Filme/Schnittplatz' : '' }; haptik('fertig'); if (S.screen !== 'fertig') SP.toast('Video gesichert.'); }
    if (S.screen === 'fertig') render();
    return ok;
  }
  const teilenGeht = () => {
    if (window.SPApp && typeof window.SPApp.share === 'function') return true;
    try { return !!(navigator.canShare && navigator.canShare({ files: [new File([''], 'probe.mp4', { type: 'video/mp4' })] })); } catch (e) { return false; }
  };
  async function teilen() {
    const SP = SPx(), E = SP.exportState; if (!E.res) return;
    if (window.SPApp && typeof window.SPApp.share === 'function') {
      if (!S.gespeichert && !(await sichern())) return;
      if (!window.SPApp.share('Video teilen')) SP.toast('Teilen hat nicht geklappt. Das Video liegt in deiner Galerie.', { kind: 'fehler' });
      return;
    }
    try { await navigator.share({ files: [new File([E.res.blob], E.name, { type: E.res.blob.type || 'video/mp4' })] }); }
    catch (e) { if (!e || e.name !== 'AbortError') SP.toast('Teilen hat nicht geklappt.', { kind: 'fehler' }); }
  }
  function neuesVideo() { erstFragen('Neues Video').then(ok => { if (!ok || S.screen !== 'fertig') return; S.bericht = null; S.gespeichert = null; S.zurueck = []; S.poster = null; S.demo = false; go('start', { reset: true }); }); }

  function aendern() {
    const SP = SPx();
    S.entwurf = { stil: S.stil, menge: S.menge, schrift: S.schrift, musik: S.musik, schnittton: S.schnittton, art: S.art };
    paar = null; paarFehler = false;
    S.schnapp = JSON.stringify(SP.P); S.schnappZ = S.zurueck.map(z => ({ ...z })); S.schnappMusik = SP.P.music ? SP.P.music.asset : null; S.schnappRegie = RG() ? RG().stand(SP.P) : '';
    go('aendern');
  }
  function verwerfen() {
    const SP = SPx();
    if (S.schnapp && JSON.stringify(SP.P) !== S.schnapp) { const j = JSON.parse(S.schnapp); SP.edit('Änderungen verworfen', P => { for (const k of Object.keys(P)) delete P[k]; Object.assign(P, j); }); }
    if (S.schnappZ) S.zurueck = S.schnappZ;
    S.entwurf = null; S.schnapp = null; S.screen = S.stack.pop() || 'fertig'; rueck = true; render(true);
  }
  function uebernehmen() {
    const SP = SPx(), d = S.entwurf; if (!d) return;
    const musik = (SP.P.music ? SP.P.music.asset : null) !== S.schnappMusik;
    const regie = !!(RG() && RG().geaendert(SP.P, S.schnappRegie));   // eine Ansage an- oder ausgeschaltet
    // art: „Als Gesang bearbeiten“ oder „Hier wird gesprochen“ (Bildschirm Gesang): Die Automatik läuft neu, mit dieser Art
    const auto = d.stil !== S.stil || d.menge !== S.menge || (d.schrift === 'aus') !== (S.schrift === 'aus') || musik || regie || (S.liefRegie !== undefined && S.liefRegie !== S.regie) || d.art !== S.art;
    const sonst = d.schrift !== S.schrift || d.musik !== S.musik || JSON.stringify(SP.P) !== S.schnapp;
    const vorher = { stil: S.stil, menge: S.menge, schrift: S.schrift, musik: S.musik, bild: S.bild, gesang: S.gesang, art: S.art, alle: S.alle };
    Object.assign(S, { stil: d.stil, menge: d.menge, schrift: d.schrift, musik: d.musik, schnittton: d.schnittton || '', bild: staerke(), art: d.art, alle: S.alle || !!d.alle });
    if (typeof d.gesang === 'number') S.gesang = d.gesang;      // die Stärke fürs Stimmen, wenn sie hier gewählt wurde
    merken();
    S.entwurf = null; S.schnapp = null;
    while (S.stack.length && ['aendern', 'ansagen', 'raus', 'woerter', 'schnittton', 'bild', 'gesang'].includes(S.stack[S.stack.length - 1])) S.stack.pop();
    S.stack.pop();
    if (!auto && !sonst) { S.screen = 'fertig'; rueck = true; render(true); return; }
    rechnen({ auto, vorher });
  }
  function zurueckholen(x, rein) {
    const SP = SPx(), k = SP.take(x.k); if (!k) return;
    SP.cutWords(k, x.ids, rein);
    S.zurueck = S.zurueck.filter(z => !(z.asset === k.asset && z.ids.join() === x.ids.join()));
    if (rein) S.zurueck.push({ asset: k.asset, ids: x.ids.slice() });
    render();
  }

  function zuProfi() {
    gesangZu(); vorStop();
    S.vonEinfach = true; S.modus = 'profi'; merken(); sicht(false);
    const SP = SPx(); if (SP && SP.renderPanel) { SP.showTab(SP.tab || 'auto'); requestAnimationFrame(() => { if (SP.player && SP.player.resize) SP.player.resize(); if (SP.timeline && SP.timeline.resize) SP.timeline.resize(); }); }
  }
  function zuEinfach() {
    S.modus = 'einfach'; merken();
    const SP = SPx();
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
      return t0.call(this, msg, o);
    };
    SP.einfach = Object.freeze({
      // Zurück-Taste des Handys: einen Bildschirm zurück, aus den Profi-Werkzeugen in den einfachen Modus
      // Wer die Profi-Werkzeuge direkt geöffnet hat (gemerkt), verlässt mit Zurück die App wie bisher
      zurueck() { if (root.hidden) { if (!S.vonEinfach) return false; zuEinfach(); return true; } if (S.screen === 'arbeit') return false; return back(); },
      // Läuft im einfachen Modus gerade ein Vorgang („Los geht’s“ bis fertig)? Fortschritt 0 bis 1 und Schritt in Worten
      arbeit: () => { const f = fortschritt(); return f ? { p: f.p, text: f.schritt } : null; },
      an: () => !root.hidden, zeigen: zuEinfach, profi: zuProfi,
      // Eine Aufnahme von „Jetzt filmen“ wartet (app/bridge.js): Der Startbildschirm bietet sie an
      aufnahmeDa() { if (!root.hidden && S.screen === 'start') render(); },
      // Wird gerade ein Video gelesen? Anteil 0 bis 1, sonst null (für die Benachrichtigung, app/hintergrund.js)
      laden: () => (videoLaedt() ? ladeP : null), bildschirm: () => S.screen, zustand: () => ({ screen: S.screen, stil: S.stil, menge: S.menge, schrift: S.schrift, musik: S.musik, regie: S.regie, bild: S.bild, gesang: S.gesang, art: S.art, stack: S.stack.slice(), zurueck: S.zurueck.length })
    });
    // Fortschritt des Lesens zeigen: höchstens alle 120 ms (gedrosselt, nicht aufgeschoben: bei dichten Meldungen käme
    // sonst nie eine an), auch am Start, und nie mitten in einem Tippen (der Knopf unter dem Finger bliebe sonst stumm)
    let tm = 0, unten = 0, offen = false;
    const neu = () => { if (root.hidden || (S.screen !== 'stil' && S.screen !== 'start')) return; if (unten && performance.now() - unten < 4000) { offen = true; return; } render(); };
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
    SP.on('exported', () => setTimeout(inertNow, 0));
    SP.on('leave', () => setTimeout(() => { if (!root.hidden && !S.work && ['fertig', 'aendern', 'raus', 'woerter', 'bild', 'gesang'].includes(S.screen)) render(true); }, 0));
    if (SP.renderPanel) SP.renderPanel();
    inertNow();
    SP.whenReady.then(() => { if (!root.hidden && S.screen === 'start') render(); });
  };
  // Tastenkürzel der Profi-Ansicht (Leertaste spielt ab, Strg+Z …) gelten nicht, solange der einfache Modus offen ist
  addEventListener('keydown', e => { if (!root.hidden && e.key !== 'Escape' && !(e.target && e.target.closest && e.target.closest('.ask, .menu'))) e.stopPropagation(); }, true);
  render(true);
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', hook); else hook();

  /* ---------- Aussehen ---------- */
  // Nach dem Stil der Seite (der steht im body), damit gleich starke Regeln hier gewinnen
  D.body.append(el('style', { id: 'ef-css' }, `
#einfach { position: fixed; inset: 0; z-index: 60; overflow-y: auto; overscroll-behavior: contain; background: var(--b0); color: var(--t1); font: 400 16px/1.4 var(--f); padding: env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px); -webkit-tap-highlight-color: transparent; }
#einfach button { cursor: pointer; }
.ef-s { box-sizing: border-box; min-height: 100%; width: 100%; max-width: 480px; margin: 0 auto; padding: 12px 20px 24px; display: flex; flex-direction: column; }
.ef-s.start { justify-content: space-between; padding-top: 16px; gap: 24px; }
.ef-kopf { display: flex; align-items: center; gap: 8px; min-height: 56px; }
.ef-kopf.zurueck { margin-left: -8px; }
.ef-kopf-t { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.ef-klein-t { font-size: 13px; line-height: 18px; color: var(--t3); }
.ef-mittel-t { font-size: 16px; line-height: 22px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ef-marke { margin: 0; flex: 1; font: 600 21px/1 var(--fc); letter-spacing: .01em; }
.ef-h1 { margin: 16px 0 0; font: 600 28px/1.2 var(--f); letter-spacing: -.01em; text-wrap: balance; outline: none; }
.ef-h1.gross { margin: 0; font-size: 30px; line-height: 1.16; }
.ef-h1.mittel { margin: 0; font-size: 24px; } .ef-h1.klein { margin: 0; font-size: 22px; } .ef-h1.ohne { flex: 1; min-width: 0; }
.ef-lead { margin: 12px 0 0; font-size: 17px; line-height: 1.5; color: var(--t2); text-wrap: pretty; } .ef-lead.klein { font-size: 16px; margin-top: 8px; }
.ef-mitte { display: flex; flex-direction: column; }
.ef-fuss { display: flex; flex-direction: column; gap: 10px; }
.ef-links { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; }
.ef-filmtipps { list-style: none; margin: 18px 0 14px; padding: 2px 16px; } .ef-filmtipps li { display: flex; align-items: flex-start; gap: 14px; padding: 15px 0; } .ef-filmtipps li + li { border-top: 1px solid var(--b3); }
.ef-filmtipps .ef-i { flex: none; display: inline-grid; color: var(--gelb); } .ef-filmtipps b { display: block; font: 600 16px/22px var(--f); } .ef-filmtipps div span { display: block; margin-top: 2px; font-size: 15px; line-height: 21px; color: var(--t2); text-wrap: pretty; }
.ef-spacer { flex: 1; min-height: 20px; }
.ef-btn { box-sizing: border-box; width: 100%; min-height: 52px; padding: 0 16px; border: 1px solid var(--b5); border-radius: 12px; background: transparent; display: flex; align-items: center; justify-content: center; gap: 10px; font: 500 16px/1.2 var(--f); text-align: center; }
.ef-btn.primary { min-height: 56px; background: var(--gelb); border-color: var(--gelb); color: #0d0d0e; font: 600 18px/1.2 var(--f); }
.ef-btn.link { min-height: 48px; border: 0; color: var(--t2); font: 400 15px/1.2 var(--f); gap: 4px; }
.ef-btn.ef-lang { overflow: hidden; } .ef-btn.ef-lang { white-space: nowrap; text-overflow: ellipsis; display: block; line-height: 50px; }
.ef-btn:disabled { opacity: .5; cursor: default; }
.ef-btn .ef-i, .ef-ib .ef-i { display: inline-grid; }
.ef-ib { width: 48px; height: 48px; flex: none; border: 0; border-radius: 12px; background: transparent; display: grid; place-items: center; }
.ef-ib:active, .ef-btn:active:not(:disabled), .ef-klein:active { filter: brightness(1.15); }
.ef-klein { box-sizing: border-box; min-height: 48px; min-width: 48px; padding: 0 16px; flex: none; border: 1px solid var(--b5); border-radius: 10px; background: transparent; font: 500 15px/1.1 var(--f); display: inline-flex; align-items: center; justify-content: center; gap: 8px; }
.ef-klein.ohne-rand { border-color: transparent; color: var(--t2); padding: 0 8px; }
.ef-klein.links { align-self: flex-start; margin-top: 10px; } .ef-klein.links .ef-i { color: var(--gelb); }
.ef-klein:disabled { opacity: .5; }
.ef-karte { background: var(--b1); border: 1px solid var(--b3); border-radius: 14px; }
.ef-hinweis { margin: 8px 0 12px; text-align: center; font-size: 14px; line-height: 20px; color: var(--t2); } .ef-hinweis.fehler { color: #f6b9ab; }
/* Vorher und nachher */
.ef-vn { margin-top: 24px; padding: 16px; border-radius: 14px; background: var(--b1); border: 1px solid var(--b3); display: flex; flex-direction: column; gap: 10px; }
.ef-vn-z { display: flex; justify-content: space-between; font-size: 13px; line-height: 18px; color: var(--t2); } .ef-vn-z.nach { margin-top: 6px; } .ef-vn-z b { color: var(--t1); font-weight: 500; }
.ef-vn-bar { display: flex; gap: 3px; height: 34px; } .ef-vn-bar.nach { gap: 2px; width: 67%; }
.ef-vn-clip { border-radius: 4px; background: var(--li2); }
.ef-vn-weg { display: flex; align-items: center; justify-content: center; border-radius: 4px; background: #3b2420; border: 1px dashed #8c4a3e; color: #f6b9ab; font-size: 11px; white-space: nowrap; overflow: hidden; }
.ef-vn-gut { position: relative; border-radius: 4px; background: var(--gelb); } .ef-vn-gut i { position: absolute; left: 6px; right: 6px; bottom: 6px; height: 3px; border-radius: 2px; background: #6b5418; }
/* Stile */
/* Schritt 2: die Vorschau aus dem eigenen Video, darunter die vier Stile nebeneinander (wie Filter) */
/* so hoch, dass auf einem kleinen Handy alles bis „Los geht’s“ ohne Rollen passt: rund ein Drittel der Höhe */
.ef-vor { position: relative; margin: 14px auto 0; width: clamp(112px, 18.5vh, 172px); aspect-ratio: 9 / 16; border-radius: 12px; overflow: hidden; background: var(--b2); box-shadow: 0 0 0 1px var(--b4); }
.ef-vor canvas { display: block; width: 100%; height: 100%; opacity: 0; } .ef-vor.da canvas { opacity: 1; }
.ef-vor-warte { position: absolute; inset: 0; display: grid; place-items: center; padding: 12px; text-align: center; font-size: 14px; line-height: 19px; color: var(--t2); } .ef-vor.da .ef-vor-warte { display: none; }
.ef-stile { margin-top: 12px; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.ef-stil { position: relative; display: flex; flex-direction: column; align-items: stretch; gap: 6px; padding: 5px 5px 8px; border-radius: 12px; border: 2px solid var(--b4); background: var(--b1); text-align: center; min-height: 48px; }
.ef-stil[aria-checked="true"] { border-color: var(--gelb); background: var(--b2); }
.ef-stil b { font: 600 14px/18px var(--f); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ef-stil-b { position: relative; display: block; aspect-ratio: 3 / 4; border-radius: 7px; overflow: hidden; background: var(--b2); }
.ef-stil-b canvas { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; } .ef-stil-b canvas.da { opacity: 1; }
.ef-mini { position: absolute; left: 50%; top: 50%; display: block; width: 64px; height: 114px; margin: -57px 0 0 -32px; overflow: hidden; }
.ef-mark { position: absolute; top: 4px; right: 4px; width: 20px; height: 20px; box-sizing: border-box; border-radius: 50%; display: none; place-items: center; }
.ef-stil[aria-checked="true"] .ef-mark { display: grid; background: var(--gelb); color: #0d0d0e; }
.ef-stil-hin { margin: 10px 0 0; min-height: 40px; text-align: center; font-size: 15px; line-height: 20px; color: var(--t2); }
.ef-daumen { flex: none; width: 72px; height: 128px; border-radius: 8px; background: var(--b2); } .ef-daumen.klein { width: 32px; height: 56px; border-radius: 5px; }
/* Zeilen */
.ef-uzl { margin-top: 16px; display: flex; flex-direction: column; }
.ef-folge { margin-top: 16px; padding: 12px 8px 6px 14px; } .ef-folge h2 { margin: 0; font: 600 16px/21px var(--f); } .ef-folge p { margin: 4px 0 6px; font-size: 14px; line-height: 20px; color: var(--t2); }
.ef-folge ol { list-style: none; margin: 0; padding: 0; } .ef-folge-e { display: flex; align-items: center; gap: 6px; min-height: 64px; } .ef-folge-e + .ef-folge-e { border-top: 1px solid var(--b3); }
.ef-folge-nr { width: 26px; height: 26px; flex: none; border-radius: 50%; background: var(--li2); color: var(--t1); font: 600 14px/26px var(--f); text-align: center; }   /* Gelb bleibt dem Hauptknopf (E2) */
.ef-folge-d { width: 32px; height: 56px; flex: none; border-radius: 6px; background: var(--b2); }
.ef-folge-t { flex: 1; min-width: 0; display: flex; flex-direction: column; } .ef-folge-t b { font: 500 15px/20px var(--f); overflow: hidden; overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }   /* zwei Zeilen: auf schmalen Handys passt sonst nur „VID_20…“ */ .ef-folge-t small { font-size: 13px; line-height: 18px; color: var(--t2); }
.ef-folge .ef-ib[disabled] { opacity: .3; } .ef-folge-weg { color: var(--t2); }
.ef-zeile { display: flex; align-items: center; gap: 12px; min-height: 64px; padding: 8px 8px 8px 14px; }
.ef-zeile + .ef-zeile, .ef-bildnr + .ef-zeile { border-top: 1px solid var(--b3); }
.ef-bildnr { display: flex; gap: 10px; padding: 0 14px 12px 50px; overflow-x: auto; }
.ef-bildnr-e { flex: none; display: flex; flex-direction: column; align-items: center; gap: 4px; font-size: 13px; line-height: 17px; color: var(--t2); } .ef-bildnr-e.mehr { justify-content: center; }
.ef-bildnr-d { width: 44px; height: 44px; border-radius: 6px; background: var(--b2); }
.ef-zeile > .ef-i { color: var(--gelb); display: inline-grid; }
.ef-zeile-t { flex: 1; min-width: 0; display: flex; flex-direction: column; text-align: left; }
.ef-zeile-t > span:first-child { font-size: 16px; line-height: 21px; } .ef-zeile-t > span + span { font-size: 14px; line-height: 19px; color: var(--t2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* Sprache */
.ef-wahl { margin-top: 16px; display: flex; flex-direction: column; }
.ef-wahl button { min-height: 56px; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 0 8px 0 4px; border: 0; border-bottom: 1px solid var(--b3); background: transparent; font: 400 17px/1.2 var(--f); text-align: left; }
.ef-wahl button[aria-checked="true"] { font-weight: 600; } .ef-wahl button .ef-i { color: var(--gelb); }
/* Arbeit */
.ef-arbeit-kopf { display: flex; align-items: center; gap: 16px; margin-top: 8px; }
.ef-arbeit-t { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.ef-prozent { margin: 0; font: 600 44px/1.1 var(--fc); font-variant-numeric: tabular-nums; }
.ef-balken { margin-top: 20px; height: 8px; border-radius: 4px; background: var(--b3); overflow: hidden; } .ef-balken i { display: block; width: 0; height: 100%; border-radius: 4px; background: var(--gelb); transition: width .25s linear; }
.ef-schritte { list-style: none; margin: 24px 0 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.ef-schritte li { display: flex; align-items: center; gap: 14px; min-height: 48px; color: var(--t3); }
.ef-schritte li.fertig { color: var(--t2); } .ef-schritte li.jetzt { color: var(--t1); font-weight: 600; }
.ef-punkt { flex: none; width: 28px; height: 28px; box-sizing: border-box; border-radius: 50%; border: 2px solid #6b7078; display: grid; place-items: center; }
li.fertig .ef-punkt { border: 0; background: var(--gruen); color: #0d0d0e; }
li.jetzt .ef-punkt { border: 2.5px solid var(--gelb); background: radial-gradient(circle, var(--gelb) 0 5px, transparent 5.5px); }
.ef-tipp { margin: 16px 2px 0; display: flex; flex-direction: column; gap: 2px; font-size: 15px; line-height: 21px; color: var(--t2); } .ef-tipp[hidden] { display: none; } .ef-tipp b { font: 600 13px/18px var(--f); color: var(--gelb); }
.ef-gehoert { margin-top: 20px; padding: 14px 16px; display: flex; flex-direction: column; gap: 4px; } .ef-gehoert[hidden] { display: none; } .ef-gehoert p { margin: 0; font-size: 16px; line-height: 1.45; } .ef-gehoert .ef-klein-t { color: var(--t2); }
/* Fertig */
.ef-spieler { position: relative; flex: none; align-self: center; margin-top: 8px; border-radius: 14px; overflow: hidden; background: #000; }
.ef-spieler video, .ef-spieler img { display: block; width: 100%; height: 100%; object-fit: contain; background: #000; }
.ef-play { position: absolute; left: 50%; top: 50%; width: 64px; height: 64px; margin: -32px 0 0 -32px; border: 0; border-radius: 50%; background: rgba(13,13,14,.72); color: #fff; display: grid; place-items: center; transition: opacity .2s; } .ef-play.leise { opacity: .35; }
.ef-zeiten { margin-top: 16px; display: flex; align-items: center; justify-content: center; gap: 10px; font: 600 30px/36px var(--fc); font-variant-numeric: tabular-nums; } .ef-zeiten .vorher, .ef-zeiten .ef-i { color: var(--t3); }
.ef-summe { margin: 4px 0 0; text-align: center; font-size: 16px; line-height: 22px; color: var(--t2); }
.ef-zwei { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; } .ef-eins { display: grid; }
/* Ändern */
.ef-abschnitt { display: flex; flex-direction: column; padding: 14px 0; border-bottom: 1px solid var(--b3); } .ef-abschnitt.ohne-linie { border-bottom: 0; }
.ef-abschnitt h2 { margin: 0; font: 600 17px/22px var(--f); } .ef-abschnitt p { margin: 4px 0 0; font-size: 14px; line-height: 20px; color: var(--t2); } .ef-abschnitt p.ef-name { color: var(--t1); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ef-seg { margin-top: 10px; padding: 4px; border-radius: 12px; background: var(--b1); border: 1px solid var(--b3); display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 4px; }
.ef-seg button { min-height: 48px; border: 0; border-radius: 9px; background: transparent; color: var(--t2); font: 400 15px/1.1 var(--f); }
.ef-seg button[aria-pressed="true"] { background: var(--li2); color: var(--t1); font-weight: 600; }
.ef-reihe { display: flex; align-items: flex-end; gap: 8px; } .ef-reihe .ef-seg { flex: 1; } .ef-weg { margin-bottom: 4px; color: var(--t2); }
.ef-chips { margin-top: 10px; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
.ef-chips button { min-height: 48px; padding: 0 2px; border: 2px solid var(--b4); border-radius: 10px; background: transparent; color: var(--t2); font: 400 14px/1.1 var(--f); }
.ef-chips button[aria-checked="true"] { border-color: var(--gelb); background: var(--b2); color: var(--t1); font-weight: 600; }
.ef-mehr { width: 100%; min-height: 64px; padding: 8px 12px 8px 14px; border: 1px solid var(--b3); border-radius: 12px; background: var(--b1); display: flex; align-items: center; gap: 12px; text-align: left; } .ef-mehr > .ef-i:first-child { color: var(--gelb); } .ef-mehr > .ef-i:last-child { color: var(--t2); }
/* Herausgeschnitten */
.ef-liste { list-style: none; margin: 12px 0 0; padding: 0; display: flex; flex-direction: column; }
.ef-liste li { display: flex; align-items: center; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--b3); }
.ef-liste-t { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; } .ef-liste q { font-size: 15px; line-height: 1.35; quotes: "„" "“"; overflow-wrap: anywhere; }
/* Regie per Ansage: Karte und Liste */
.ef-regie { margin-top: 14px; padding: 4px 14px; display: flex; flex-direction: column; }
.ef-regie section { padding: 10px 0; } .ef-regie section + section { border-top: 1px solid var(--b3); }
.ef-regie h2 { margin: 0 0 6px; display: flex; align-items: center; gap: 8px; font: 600 16px/21px var(--f); } .ef-regie h2 .ef-i { color: var(--gelb); display: inline-grid; }
.ef-regie ul { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
.ef-regie li { padding: 6px 10px; border-radius: 8px; background: var(--b2); font-size: 15px; line-height: 20px; } .ef-regie q { quotes: "„" "“"; }
.ef-regie section p { margin: 8px 0 0; font-size: 14px; line-height: 20px; color: var(--t2); }
.ef-was { font-size: 14px; line-height: 19px; color: var(--t2); } .ef-was.offen { color: #f6b9ab; } .ef-was.neu { color: var(--gelb); }
.ef-ansagen li.vielleicht q, .ef-ansagen li.keine q, .ef-ansagen li.aus q { color: var(--t2); }
#ef-ansagen { margin-top: 14px; }
/* Untertitel prüfen */
.ef-mehrliste { list-style: none; margin: 0; gap: 10px; }
/* Gesang stimmen: Bild der Tonhöhe, Abspielen, Umschalter */
#ef-gesang { margin-top: 14px; } .ef-mehrliste #ef-gesang { margin-top: 0; }
.ef-gs { position: relative; margin-top: 14px; border-radius: 14px; background: var(--b1); border: 1px solid var(--b3); overflow: hidden; }
.ef-gs-cv { display: block; width: 100%; height: 168px; }
.ef-gs-leg { display: flex; gap: 18px; margin: 0; padding: 2px 12px 10px 30px; font-size: 13px; line-height: 18px; color: var(--t2); } .ef-gs-leg i { display: inline-block; width: 18px; height: 3px; border-radius: 2px; margin-right: 6px; vertical-align: middle; background: var(--t1); } .ef-gs-leg i.g { background: var(--gelb); }
.ef-gs-warte { position: absolute; left: 12px; right: 12px; top: 70px; margin: 0; text-align: center; color: var(--t2); font-size: 15px; line-height: 20px; pointer-events: none; } .ef-gs-warte.unten { top: auto; bottom: 8px; left: auto; text-align: right; font-size: 13px; } .ef-gs-warte:empty { display: none; }
.ef-gs-hoer { margin-top: 12px; display: flex; align-items: center; gap: 10px; } .ef-gs-hoer .ef-seg { flex: 1; margin-top: 0; } .ef-gs-hoer .ef-seg button:disabled { opacity: .5; }
.ef-gs-play { flex: none; width: 56px; height: 56px; border: 0; border-radius: 50%; background: var(--li2); color: var(--t1); display: grid; place-items: center; } .ef-gs-play:disabled { opacity: .45; }
.ef-gs-hin { margin: 8px 0 0; font-size: 13px; line-height: 18px; color: var(--t2); }
.ef-gs-stelle { margin-top: 8px; align-self: flex-start; } .ef-gs-stelle[hidden] { display: none; }
.ef-gs-text { margin: 10px 0 0; min-height: 42px; font-size: 15px; line-height: 21px; color: var(--t2); } .ef-gs-text b { color: var(--t1); font-weight: 600; }
.ef-gs-zahl { margin: 6px 0 0; min-height: 40px; font-size: 14px; line-height: 20px; color: var(--t2); }
.ef-gs-an { margin-top: 16px; padding: 14px 16px; } .ef-gs-an h2 { margin: 0; font: 600 17px/22px var(--f); } .ef-gs-an p { margin: 6px 0 0; font-size: 15px; line-height: 21px; color: var(--t2); }
/* Bildbearbeitung: Vorschau und Regler */
.ef-bild { position: relative; margin-top: 16px; border-radius: 14px; overflow: hidden; background: var(--b1); display: grid; place-items: center; }
.ef-bild canvas { display: block; width: auto; height: auto; max-width: 100%; max-height: min(50vh, 560px); opacity: 0; transition: opacity .2s; } .ef-bild canvas.da { opacity: 1; }
.ef-bild-warte { position: absolute; inset: auto 16px; margin: 0; text-align: center; color: var(--t2); font-size: 15px; }
.ef-wert { margin-top: 18px; display: flex; align-items: baseline; justify-content: space-between; gap: 12px; font-size: 16px; color: var(--t2); } .ef-wert strong { color: var(--t1); font: 600 22px/1 var(--f); font-variant-numeric: tabular-nums; }
#einfach input.ef-regler { display: block; width: 100%; height: 48px; margin: 6px 0 0; --a: 0%; }
#einfach input.ef-regler::-webkit-slider-runnable-track { height: 6px; border-radius: 3px; }
#einfach input.ef-regler::-webkit-slider-thumb { width: 28px; height: 28px; margin-top: -11px; border-radius: 50%; background: #fff; box-shadow: 0 1px 4px rgba(0,0,0,.5); }
#einfach input.ef-regler:focus-visible { outline: 2px solid var(--gelb); outline-offset: 2px; border-radius: 8px; }
.ef-enden { display: flex; justify-content: space-between; font-size: 14px; color: var(--t2); }
.ef-uzl li { padding: 0; } .ef-uzl li.offen { padding: 6px 0; } .ef-uzf { flex: 1; min-width: 0; display: flex; align-items: center; gap: 4px; margin: 0; }
.ef-uz { width: 100%; min-height: 52px; padding: 8px 2px; border: 0; background: none; color: var(--t1); font: inherit; display: flex; align-items: center; gap: 12px; text-align: left; }
.ef-uz .ef-klein-t { flex: none; min-width: 34px; font-variant-numeric: tabular-nums; } .ef-uz > .ef-i { flex: none; color: var(--t3); } .ef-uz:disabled { opacity: .5; }
.ef-uz-t { flex: 1; min-width: 0; font-size: 16px; line-height: 1.35; overflow-wrap: anywhere; }
#einfach .ef-eingabe { box-sizing: border-box; flex: 1; min-width: 0; height: 48px; min-height: 48px; margin: 0; padding: 8px 12px; border: 1.5px solid var(--gelb); border-radius: 10px; background: var(--b1); color: var(--t1); font: 400 17px/1.3 var(--f); } #einfach .ef-eingabe:focus { outline: 0; border-color: var(--gelb); }
.ef-ja { color: var(--gelb); }
.ef-merkfrage { margin-top: 14px; padding: 14px 16px; border: 1px solid var(--b3); border-radius: 12px; background: var(--b1); display: flex; flex-direction: column; gap: 6px; } .ef-merkfrage p { margin: 0; font-size: 16px; line-height: 1.4; } .ef-merkfrage .ef-reihe { margin-top: 6px; }
/* Bewegung: kurz und leise. Bei „Animationen entfernen“ am Handy bleibt alles ruhig. Nur Deckkraft und Größe, das kostet beim Rechnen nichts. */
@keyframes ef-rein { from { opacity: 0; transform: translateY(8px); } }
@keyframes ef-rein-z { from { opacity: 0; transform: translateY(-6px); } }
@keyframes ef-pop { from { transform: scale(.55); } }
@keyframes ef-vn-weg { 0% { opacity: 1; filter: none; } 30% { opacity: 1; filter: brightness(1.7); } 65% { opacity: .3; filter: none; } 100% { opacity: 1; filter: none; } }
@keyframes ef-vn-ein { from { opacity: 0; } }
@keyframes ef-vn-gut { from { opacity: 0; transform: translateX(-16px) scaleX(.7); } }
@keyframes ef-puls { 0% { opacity: .6; transform: scale(1); } 70%, 100% { opacity: 0; transform: scale(1.75); } }
@keyframes ef-auf { from { opacity: 0; transform: scale(.94); } }
@keyframes ef-glanz { to { transform: translateX(420%) skewX(-18deg); } }
@media (prefers-reduced-motion: no-preference) {
  .ef-s.ef-neu { animation: ef-rein .2s cubic-bezier(.2, .7, .2, 1); } .ef-s.ef-neu.ef-zur { animation-name: ef-rein-z; }
  .ef-btn, .ef-klein, .ef-ib, .ef-stil, .ef-mehr, .ef-seg button, .ef-chips button { transition: transform .1s ease-out, filter .1s ease-out; }
  .ef-btn:active:not(:disabled), .ef-klein:active:not(:disabled), .ef-stil:active, .ef-mehr:active { transform: scale(.975); }
  .ef-ib:active, .ef-seg button:active, .ef-chips button:active { transform: scale(.94); }
  .ef-mark.pop, li.fertig .ef-punkt { animation: ef-pop .26s cubic-bezier(.3, 1.5, .5, 1); }
  .ef-vor canvas, .ef-stil-b canvas { transition: opacity .18s ease-out; }
  /* Start: Das Vorher/Nachher spielt einmal vor, was die App tut. Erst leuchten Ähm, Pause und Versprecher auf und verblassen,
     dann rücken die guten Stücke zusammen. Danach steht das Bild still (keine Schleife). */
  .ef-s.ef-neu .ef-vn-weg { animation: ef-vn-weg 1.5s ease-in-out .45s both; }
  .ef-s.ef-neu .ef-vn-z.nach { animation: ef-vn-ein .35s ease-out 1.55s both; }
  .ef-s.ef-neu .ef-vn-gut { animation: ef-vn-gut .4s cubic-bezier(.2, .8, .2, 1) both; animation-delay: calc(1.7s + var(--i, 0) * .11s); }
  li.jetzt .ef-punkt { position: relative; }
  li.jetzt .ef-punkt::after { content: ''; position: absolute; inset: -2.5px; border-radius: 50%; border: 2px solid var(--gelb); animation: ef-puls 1.8s ease-out infinite; }
  .ef-frisch .ef-spieler { animation: ef-auf .32s cubic-bezier(.2, .8, .2, 1) both; }
  .ef-frisch .ef-zeiten, .ef-frisch .ef-summe { animation: ef-rein .3s .15s cubic-bezier(.2, .7, .2, 1) both; }
  .ef-frisch .ef-btn.primary { position: relative; overflow: hidden; }
  .ef-frisch .ef-btn.primary::after { content: ''; position: absolute; top: 0; bottom: 0; left: -45%; width: 40%; background: linear-gradient(90deg, transparent, rgba(255, 255, 255, .6), transparent); transform: skewX(-18deg); animation: ef-glanz .8s .55s ease-out both; pointer-events: none; }
}
/* Profi-Werkzeuge */
body.messlauf #busy { z-index: 66; }
/* Hinweise oben, damit sie im einfachen Modus keinen Knopf unten verdecken */
html.ef-an #toasts { top: calc(12px + env(safe-area-inset-top, 0px)); bottom: auto; }
html.ef-an .ask .btn { min-height: 48px; padding: 4px 18px; font-size: 16px; }   /* Rückfragen im einfachen Modus: Tippflächen wie dort (E6) */
#b-einfach { flex: none; gap: 2px; padding: 4px 12px 4px 6px; min-height: 44px; }
@media (max-width: 899px) { #top .brand { display: none; } #top { gap: 6px; } }
.ef-unter { display: flex; gap: 6px; padding: 8px var(--gr, 16px) 0 var(--g, 16px); overflow-x: auto; scrollbar-width: none; background: var(--b2); } .ef-unter::-webkit-scrollbar { display: none; }
.ef-unter button { flex: none; min-height: 44px; padding: 0 16px; border: 1px solid var(--li2); border-radius: 22px; background: transparent; color: var(--t2); font-weight: 500; white-space: nowrap; }
.ef-unter button[aria-selected="true"] { background: var(--b4); border-color: var(--b5); color: var(--t1); }
.ef-ph-t { display: flex; align-items: center; gap: 2px; min-width: 0; }
.ef-frage.ib { width: 44px; height: 44px; border-radius: 50%; color: var(--t3); } .ef-frage[aria-expanded="true"] { color: var(--gelb); background: var(--b3); }
.sec > h3.ef-mitfrage { display: flex; align-items: center; padding-right: calc(var(--gr, 16px) - 12px); } .sec > h3.ef-mitfrage .sec-kopf { flex: 1; min-width: 0; }
.ef-erkl { margin: 0 var(--gr, 16px) 10px var(--g, 16px); padding: 10px 14px; border-radius: 10px; background: var(--b3); color: var(--t1); font-size: var(--s); line-height: 1.45; }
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
