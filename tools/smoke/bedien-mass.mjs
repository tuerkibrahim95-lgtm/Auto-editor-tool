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
