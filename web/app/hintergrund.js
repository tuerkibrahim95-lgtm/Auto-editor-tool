/* Schnittplatz – Arbeiten im Hintergrund (docs/ABNAHME.md, G1 bis G5).
   Die App soll weiterrechnen, wenn sie nicht vorn ist oder das Handy gesperrt wird. Dafür braucht es zweierlei:

   1. Zeitgeber, die auch bei verdeckter Seite pünktlich sind. Ein Browser lässt die Zeitgeber einer verdeckten Seite
      höchstens einmal je Sekunde laufen. Die Seite wartet an vielen Stellen kurz (SP.sleep): Jede dieser Pausen
      dauerte dann eine Sekunde, das Laden eines Videos statt Sekunden viele Minuten. Ein eigener Arbeiter (Worker)
      ist davon nicht betroffen; über ihn laufen die Pausen, solange die Seite verdeckt ist.
   2. Die App muss wissen, dass gearbeitet wird. Sie hält dann einen Dienst mit Benachrichtigung („Schnittplatz
      arbeitet … 42 %“), lässt den Prozessor wach und die Ansicht für die Seite sichtbar (WorkService, MainActivity.work).
      Ist das Video fertig, während die App nicht vorn ist, meldet sie das.

   Im Browser (ohne App) gilt nur Punkt 1. Gegenstück in der App: AppBridge.work, MainActivity.work, WorkService. */
(function () {
  'use strict';

  /* ---------- 1. Zeitgeber ---------- */
  let W = null, seq = 0;
  const offen = new Map();
  const ausfall = () => { W = false; for (const [i, f] of [...offen]) { offen.delete(i); setTimeout(f, 0); } };
  const arbeiter = () => {
    if (W !== null) return W;
    try {
      const src = 'const T=new Map();onmessage=e=>{const d=e.data;if(d[0]===1)T.set(d[1],setTimeout(()=>{T.delete(d[1]);postMessage(d[1])},d[2]));else{clearTimeout(T.get(d[1]));T.delete(d[1])}};';
      W = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      W.onmessage = e => { const f = offen.get(e.data); if (f) { offen.delete(e.data); f(); } };
      W.onerror = ausfall;
    } catch (e) { W = false; }
    return W;
  };
  const verdeckt = () => document.visibilityState === 'hidden';
  // Wie setTimeout(fn, ms). Bei verdeckter Seite über den Arbeiter, sonst wie immer.
  const spaeter = (fn, ms) => {
    if (!verdeckt() || !arbeiter()) { setTimeout(fn, ms); return; }
    const i = ++seq; offen.set(i, fn);
    try { W.postMessage([1, i, Math.max(0, +ms || 0)]); } catch (e) { offen.delete(i); setTimeout(fn, ms); }
  };
  // Wie setInterval(fn, ms); gibt eine Funktion zum Beenden zurück
  const immer = (fn, ms) => { let an = true; const lauf = () => { if (!an) return; try { fn(); } finally { if (an) spaeter(lauf, ms); } }; spaeter(lauf, ms); return () => { an = false; }; };

  /* ---------- 2. Der App melden, ob gearbeitet wird ---------- */
  const N = window.SPAppNative, kann = !!(N && typeof N.work === 'function');
  // Was gerade läuft: Text für die Benachrichtigung und Fortschritt in Prozent (-1: unbekannt). null: nichts läuft.
  const lage = () => {
    const SP = window.SP; if (!SP || !SP.ready) return null;
    const pc = p => Math.max(0, Math.min(100, Math.floor((+p || 0) * 100)));
    const E = SP.einfach && SP.einfach.arbeit ? SP.einfach.arbeit() : null;     // einfacher Modus: ein Vorgang von „Los geht’s“ bis fertig
    // ask: Jetzt darf die App nach der Erlaubnis für Benachrichtigungen fragen. Nur bei Vorgängen, die jemand selbst
    // gestartet hat und die dauern; nicht schon, wenn nach der Auswahl das Video gelesen wird.
    if (E) return { text: E.text, p: pc(E.p), ask: true };
    const X = SP.exportState && SP.exportState.run; if (X) return { text: X.wartet ? 'Öffne die App, dann geht es weiter' : 'Video wird berechnet', p: pc(X.p), ask: true };
    const A = SP.auto && SP.auto.run; if (A) return { text: A.text || 'Automatik', p: pc(A.p), ask: true };
    // Vorhören in Schritt 2 (app/einfach.js, E15) ist kein Vorgang, den jemand gestartet hat: keine Benachrichtigung, keine Frage
    const H = SP.asr && SP.asr.run; if (H && !H.vor) return { text: 'Zuhören und mitschreiben', p: pc(H.p), ask: true };
    if (window.__spApp && window.__spApp.busy && window.__spApp.busy()) return { text: '', p: -1 };      // Messlauf, Sichern großer Dateien
    if (SP.importing && SP.importing()) {
      // Liest gerade ein Video? Dann steht der Anteil im Text. Der Balken bleibt dem Vorgang danach vorbehalten (er läuft nie zurück).
      const lp = SP.einfach && SP.einfach.laden ? SP.einfach.laden() : null;
      return { text: 'Video wird gelesen' + (lp == null ? '' : ' · ' + pc(lp) + ' %'), p: -1, kurz: true, laden: lp != null };
    }
    return null;
  };
  let an = false, gesagt = '', seit = 0, video = false, wartet = 0, geladen = false, mehr = false;
  const melden = o => { const s = JSON.stringify(o); if (s === gesagt) return; gesagt = s; try { N.work(s); } catch (e) { /* ältere App */ } };
  const schau = () => {
    const L = lage(), jetzt = Date.now();
    if (L) {
      wartet = 0;
      if (!an) {
        if (!seit) seit = jetzt;
        // Kurzes (ein Bild laden) zeigt keine Benachrichtigung: erst wenn es länger als eine Sekunde dauert
        if (L.kurz && jetzt - seit < 1000) return;
        an = true; video = false; geladen = false; mehr = false;
      }
      if (L.laden) geladen = true; else if (!L.kurz) mehr = true;      // nur gelesen oder auch gerechnet?
      melden({ on: true, text: L.text, p: L.p, ask: !!L.ask });
      return;
    }
    seit = 0;
    if (!an) return;
    // Zwischen zwei Schritten (Automatik fertig, Berechnen beginnt gleich) liegt ein Augenblick ohne Arbeit: kurz abwarten
    if (!wartet) { wartet = jetzt; return; }
    if (jetzt - wartet < 1200) return;
    an = false; wartet = 0;
    // Wer nach dem Auswählen die App verlässt, erfährt, dass das Video bereitliegt (L8)
    melden(video ? { on: false, title: 'Dein Clip ist fertig', text: SP.einfach && SP.einfach.gesichert && SP.einfach.gesichert() ? 'Er liegt schon in deiner Galerie. Tippen zum Ansehen.' : 'Tippen zum Ansehen und Sichern.' }
      : geladen && !mehr ? { on: false, title: 'Dein Video ist geladen', text: 'Tippen, Stil wählen und loslegen.' }
        : { on: false, title: 'Schnittplatz wartet auf dich', text: 'Tippen zum Weitermachen.' });
  };
  const start = () => {
    const SP = window.SP; if (!SP || start.done) return; start.done = true;
    if (!kann) return;
    SP.on('exported', () => { video = true; });
    immer(schau, 500);
  };

  window.SP_HG = Object.freeze({
    spaeter, immer,
    // Kann die App im Hintergrund arbeiten? Danach richtet sich, was der einfache Modus zum Warten sagt.
    app: kann,
    // Für die Messung (tools/smoke/hintergrund.mjs)
    pruefen: () => ({ arbeiter: !!W, offen: offen.size, an, gesagt })
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
