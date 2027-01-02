// Tippen wie ein Mensch: zwischen zwei Tipps mindestens 0,48 s. Die App lässt einen schnellen zweiten Tipp an derselben Stelle nicht gelten,
// wenn der erste den Bildschirm gewechselt hat (docs/ABNAHME.md, E16). Ein Test tippt sonst oft schon nach 0,1 s auf dem nächsten Bildschirm
// weiter; so schnell hat dort noch niemand gelesen, was steht. Ein gewollter Doppeltipp geht über page.touchscreen.
export function inRuhe(page) {
  const L = Object.getPrototypeOf(page.locator('html')); if (L.__inRuhe) return page; L.__inRuhe = true;
  const tap = L.tap; let zuletzt = 0;
  L.tap = async function (...a) { const w = 480 - (Date.now() - zuletzt); if (w > 0) await new Promise(r => setTimeout(r, w)); try { return await tap.apply(this, a); } finally { zuletzt = Date.now(); } };
  return page;
}
