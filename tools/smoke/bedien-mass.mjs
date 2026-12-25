// Die Regeln der Bedienung als Maß (docs/ABNAHME.md, E2, E3, E6), für jeden Test, der einen Bildschirm des einfachen Wegs
// besucht: tools/smoke/bedienung.mjs für den Weg mit einem Sprechvideo, tools/smoke/gesang-hoeren.mjs für „Gesang stimmen“.
// E3: Fachwörter (Stämme; ganze Wörter, Groß- und Kleinschreibung egal)
export const FACH = ['LUFS', 'LKFS', 'dB', 'dBFS', 'dBTP', 'Codecs?', 'H\\.264', 'H\\.265', 'HEVC', 'AAC', 'Opus', 'Bitrate', 'kbit', 'Mbit', 'fps', 'B/s', 'Bildrate', 'LUTs?', 'Keyframes?', 'Exports?', 'exportier\\p{L}*', 'render\\p{L}*', 'Timeline', 'Zeitleiste', 'Spur', 'Spuren', 'Ducking', 'Gain', 'Pegel', 'Sättigung', 'Gamma', 'Transkripts?', 'Sendelautheit', 'Encoder', 'Overlays?', 'Takes?', 'Marker', 'Inspektor'];
const FACH_RE = new RegExp(`(?<![\\p{L}\\p{N}])(${FACH.join('|')})(?![\\p{L}\\p{N}])`, 'giu');
export const fachIn = t => [...new Set([...String(t).matchAll(FACH_RE)].map(m => m[1]))];
// Im Browser: Bedienelemente, gelbe Knöpfe, Fachwörter, Tippflächen eines Bereichs
export const scanIn = (page, sel, min) => page.evaluate(([sel, min]) => {
  const root = document.querySelector(sel); if (!root) return null;
  const visible = e => { if (e.closest('[hidden]')) return false; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const name = e => (e.getAttribute('aria-label') || e.textContent || e.getAttribute('title') || e.id || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 40);
  const Q = 'button, a[href], input, select, textarea, summary, [role=switch], [role=tab], [role=radio], [tabindex]:not([tabindex="-1"])';
  const ctrls = [...root.querySelectorAll(Q)].filter(e => visible(e) && !(e.tagName === 'INPUT' && (e.type === 'hidden' || e.type === 'file')) && e.tagName !== 'CANVAS' && !e.closest('[inert]'));
  const groups = new Set(); let n = 0;
  for (const e of ctrls) { const g = e.closest('[role=radiogroup],[role=group],[role=tablist],ul,ol'); if (g && root.contains(g)) { if (!groups.has(g)) { groups.add(g); n++; } } else n++; }
  const gelb = ctrls.filter(e => getComputedStyle(e).backgroundColor === 'rgb(242, 189, 59)').map(name);
  const klein = [];
  for (const e of ctrls) {
    let box = e; if (e.tagName === 'INPUT' && (e.type === 'checkbox' || e.type === 'radio') && e.closest('label')) box = e.closest('label');
    if (e.tagName === 'A' && e.closest('p')) continue;             // Wort im Fließtext
    if (e.closest('.tx') && /^inline/.test(getComputedStyle(e).display)) continue;   // Wörter und Pausen im Fließtext des Transkripts
    const r = box.getBoundingClientRect(); if (r.width < min - 0.5 || r.height < min - 0.5) klein.push(`${name(e)} ${Math.round(r.width)}×${Math.round(r.height)}`);
  }
  const text = [root.innerText, ...[...root.querySelectorAll('[aria-label],[title],[alt]')].map(e => [e.getAttribute('aria-label'), e.getAttribute('title'), e.getAttribute('alt')].filter(Boolean).join(' '))].join(' ');
  return { n, gelb, klein, text, alle: ctrls.length };
}, [sel, min]);

// Das matte Glas über dem eigenen Bild als Maß (docs/ABNAHME.md, Z1, Z2 und Z6), für jeden Bildschirm des einfachen Wegs.
// Kontrast: Schriftfarbe gegen die hellste Stelle des Glases hinter dem Text, mit allem, was dazwischen liegt (Karte, Knopf)
export const glasIn = page => page.evaluate(() => {
  const root = document.querySelector('#einfach'), M = window.SP_MATT, St = M && M.stand(), vw = innerWidth, vh = innerHeight; if (!root || !St) return null;
  const sicht = e => { if (e.closest('[hidden]')) return false; const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && c.display !== 'none'; };
  const farbe = s => { const m = /rgba?\(([^)]+)\)/.exec(s); if (!m) return null; const [r, g, b, a] = m[1].split(/[ ,/]+/).map(Number); return [r, g, b, a === undefined ? 1 : a]; };
  const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }, L = c => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const auf = (u, o) => [0, 1, 2].map(i => u[i] + (o[i] - u[i]) * o[3]);
  // hellste Stelle des Glases in einem Rechteck des Bildschirms
  const glas = r => { const s = St.width / vw, x0 = Math.max(0, Math.floor(r.left * s)), x1 = Math.min(St.width - 1, Math.ceil(r.right * s)), y0 = Math.max(0, Math.floor(r.top * s)), y1 = Math.min(St.height - 1, Math.ceil(r.bottom * s)); let best = [0, 0, 0], l = -1; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = (y * St.width + x) * 4, c = [St.data[i], St.data[i + 1], St.data[i + 2]], q = L(c); if (q > l) { l = q; best = c; } } return best; };
  const out = { blatt: root.querySelectorAll('.ef-blatt').length, bild: false, oben: 0, unten: 0, knopf: null, kontrast: 99, wo: '', texte: 0, verlauf: [], linien: [], striche: [], titel: null, mitte: [], karten: [], rollt: 0 };
  // Z1: hinten ein Bild bis an den oberen Rand, davor eine Scheibe, die unten schwebt: links, rechts und unten derselbe Abstand (über
  // der Knopfleiste des Handys); der gelbe Knopf ist ohne Rollen zu sehen
  const box = root.querySelector('.ef-bildfl'), blatt = root.querySelector('.ef-blatt'), rolle = root.querySelector('.ef-rolle');
  if (box) { out.oben = Math.round(box.getBoundingClientRect().top); out.bild = [...box.querySelectorAll('canvas:not(.ef-saum), video')].some(c => (c.tagName === 'VIDEO' ? c.readyState >= 1 || !!c.poster : c.width > 9)); }
  if (blatt) { const b = blatt.getBoundingClientRect(), ru = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ru')) || 0; out.unten = Math.round(vh - ru - b.bottom); out.seiten = [Math.round(b.left), Math.round(vw - b.right)]; } if (rolle) out.rollt = rolle.scrollHeight - rolle.clientHeight;
  const gelb = [...root.querySelectorAll('.ef-btn.primary')].find(sicht); if (gelb) { const r = gelb.getBoundingClientRect(); out.knopf = { unten: Math.round(r.bottom), ganz: r.top >= 0 && r.bottom <= vh + 0.5, imBlatt: !!gelb.closest('.ef-fuss') }; }
  // Z2: jeder Text auf Glas
  const W = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
  while ((n = W.nextNode())) {
    const e = n.parentElement, g = e && e.closest('.ef-glas'); if (!n.textContent.trim() || !g || !sicht(e) || e.closest('.ef-nur-vorlesen, :disabled')) continue;
    const q = document.createRange(); q.selectNodeContents(n); const r = q.getBoundingClientRect(); if (r.bottom < 0 || r.top > vh || !(r.width > 0)) continue;
    if (rolle && rolle.contains(e)) { const b = rolle.getBoundingClientRect(); if (r.top < b.top || r.bottom > b.bottom) continue; }
    const kette = []; let deckt = 1; for (let k = e; k && k !== g; k = k.parentElement) { const c = getComputedStyle(k); kette.push(farbe(c.backgroundColor)); deckt *= +c.opacity; } if (deckt < 0.99) continue;      // nur, was gerade gilt (der nächste Schritt blendet erst ein)
    // die Markierung der Auswahlreihen liegt in ::before
    const seg = e.closest('.ef-seg button:is([aria-pressed="true"], [aria-checked="true"])'); let u = glas(r); for (const c of kette.reverse()) if (c && c[3] > 0) u = auf(u, c); if (seg) u = auf(u, farbe(getComputedStyle(seg.parentElement, '::before').backgroundColor));
    const v = auf(u, farbe(getComputedStyle(e).color)), a = L(v), b = L(u), k = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); out.texte++; if (k < out.kontrast) { out.kontrast = k; out.wo = n.textContent.trim().slice(0, 40); }
  }
  out.kontrast = +out.kontrast.toFixed(2);
  // Z6: die Regeln gegen das Beliebige
  for (const e of root.querySelectorAll('*')) {
    if (e.closest('svg') && e.tagName !== 'svg') continue; const c = getComputedStyle(e), name = (e.className && e.className.baseVal === undefined ? String(e.className) : e.tagName).slice(0, 30);
    if (e.tagName !== 'INPUT') { for (const p of [null, '::before', '::after']) { const q = p ? getComputedStyle(e, p) : c; if (/gradient/.test(q.backgroundImage)) out.verlauf.push(name + (p || '')); } if (['Top', 'Right', 'Bottom', 'Left'].some(s => parseFloat(c['border' + s + 'Width']) > 0 && c['border' + s + 'Style'] !== 'none')) out.linien.push(name); }
    if (e.tagName === 'svg' && sicht(e)) { const w = parseFloat(e.getAttribute('stroke-width')) * parseFloat(e.getAttribute('width')) / 24; if (Math.abs(w - 1.8) > 0.05) out.striche.push(`${w.toFixed(2)}`); }
    if (e.matches('.ef-karte, .ef-mehr') && !e.closest('.ef-mehrliste') && sicht(e)) out.karten.push(c.borderRadius + ' ' + c.backgroundColor);
    if (e.matches('.ef-karte.ef-mehrliste') && sicht(e)) out.karten.push(c.borderRadius + ' ' + c.backgroundColor);
    if (e.matches('.ef-rolle p, .ef-rolle h1, .ef-rolle h2, .ef-rolle li, .ef-fuss p') && sicht(e) && c.textAlign === 'center') out.mitte.push(name);
  }
  out.karten = [...new Set(out.karten)]; out.verlauf = [...new Set(out.verlauf)]; out.linien = [...new Set(out.linien)]; out.striche = [...new Set(out.striche)]; out.mitte = [...new Set(out.mitte)];
  const h = [...root.querySelectorAll('.ef-h1')].find(sicht); if (h) out.titel = { text: h.textContent, zeilen: Math.round(h.getBoundingClientRect().height / parseFloat(getComputedStyle(h).lineHeight)) };
  return out;
});
// Ein Satz dazu, was nicht stimmt (leer: alles in Ordnung). glas: Kontrast mindestens 4,5 : 1 (WCAG 2.2, 1.4.3)
export const glasFehler = g => !g ? ['kein Glas'] : [g.blatt !== 1 && `${g.blatt} Blätter`, !g.bild && 'kein Bild', (g.unten !== 10 || Math.min(...g.seiten) !== 10 && Math.abs(g.seiten[0] - g.seiten[1]) > 1) && `Abstand der Scheibe zum Rand: unten ${g.unten}, Seiten ${g.seiten.join(' und ')}`, g.knopf && !(g.knopf.ganz && g.knopf.imBlatt) && 'Hauptknopf nicht ganz zu sehen', g.kontrast < 4.5 && `Kontrast ${g.kontrast} („${g.wo}“)`, g.verlauf.length && 'Verlauf: ' + g.verlauf.join(', '), g.linien.length && 'Linie: ' + g.linien.join(', '), g.striche.length && 'Strichstärke: ' + g.striche.join(', '), g.karten.length > 1 && 'Kartenarten: ' + g.karten.join(' / '), g.mitte.length && 'mittig: ' + g.mitte.join(', '), g.titel && g.titel.zeilen !== 1 && `Titel in ${g.titel.zeilen} Zeilen`].filter(Boolean);
