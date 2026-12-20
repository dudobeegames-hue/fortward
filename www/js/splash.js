'use strict';
// Fortward – úvod: najprv logo štúdia (DBee games) na čiernom pozadí 2,5 s, potom obrázok hry
// (img/splash.jpg aj s názvom) s načítavacím pásikom; keď je hra pripravená, zjavia sa tlačidlá menu.
const SPLASH = (() => {
  const LOGO_MS = 2500, LOGO_FADE_MS = 900, BLACK_MS = 250, FADE_MS = 700, ART_MIN_MS = 900;
  let artFrom = Infinity; // kedy sa začal ukazovať obrázok hry
  const logo = document.getElementById('logoIntro'), img = logo && logo.querySelector('img');
  function startLogo() {
    logo.classList.add('in');
    setTimeout(() => {
      logo.classList.add('fade');                       // logo sa vytratí do čiernej
      setTimeout(() => {
        logo.classList.add('out');                      // až potom sa z čiernej vynorí obrázok hry
        artFrom = performance.now();
        setTimeout(() => logo.remove(), FADE_MS + 50);
      }, LOGO_FADE_MS + BLACK_MS);
    }, LOGO_MS);
  }
  if (logo) {
    let started = false;
    const go = () => { if (!started) { started = true; startLogo(); } };
    if (img.complete) go(); else { img.addEventListener('load', go); img.addEventListener('error', go); setTimeout(go, 1200); }
  } else artFrom = performance.now();

  // hra je načítaná: na obrázku sa (najskôr chvíľu po zmiznutí loga) zjaví zelené Hrať a sivé Nastavenia
  // Menu (mapa) a Späť (pozície) sa sem vracajú cez SPLASH.show(), lebo len tu sú Nastavenia
  const api = { onPlay: null, done, show, progress };
  // chyba pri spustení sa ukáže na úvodnom obrázku (inak by tlačidlo Hrať potichu nereagovalo)
  let bootErr = '';
  window.addEventListener('error', e => { if (!bootErr) bootErr = (e.message || 'chyba') + (e.filename ? ' (' + e.filename.split('/').pop().split('?')[0] + ':' + e.lineno + ')' : ''); });
  function showErr(msg) {
    let b = document.getElementById('splashErr');
    if (!b) { b = document.createElement('div'); b.id = 'splashErr'; b.style.cssText = 'position:absolute;left:8px;right:8px;bottom:8px;z-index:9;padding:6px 8px;border-radius:6px;background:rgba(120,10,10,.9);color:#fff;font:12px/1.35 sans-serif;white-space:pre-wrap;user-select:text'; (document.getElementById('splash') || document.body).appendChild(b); }
    b.textContent = 'Chyba: ' + msg + (bootErr && !msg.includes(bootErr) ? '\nPrvá chyba: ' + bootErr : '');
  }
  let leaving = false, hideT = 0;
  // postup načítania 0–1 (pásik na úvodnom obrázku)
  function progress(p) {
    const bar = document.querySelector('#loadBar i'), pct = document.getElementById('loadPct'), v = Math.round(Math.max(0, Math.min(1, p)) * 100);
    if (bar) bar.style.width = v + '%';
    if (pct) pct.textContent = v + ' %';
  }
  function done() {
    const el = document.getElementById('splash'), btns = document.getElementById('splashBtns'), btn = document.getElementById('splashPlay');
    if (!el || !btn) return;
    progress(1);
    const tick = () => {
      const left = artFrom + ART_MIN_MS - performance.now();
      if (left > 0) { setTimeout(tick, Math.min(left, 300)); return; }
      const bar = document.getElementById('loadBar');
      if (bar) { bar.classList.add('hide'); setTimeout(() => bar.remove(), 450); } // pásik zmizne, namiesto neho sa zjavia tlačidlá
      btns.classList.add('show');
    };
    tick();
    btn.addEventListener('click', () => {
      if (leaving) return;
      leaving = true;
      btn.classList.add('pressed');                    // tlačidlo sa zatlačí hneď, príprava menu až v ďalšej snímke
      let started = false;
      const go = () => {
        if (started) return; started = true;
        setTimeout(() => {
          btn.classList.remove('pressed');
          try { if (!api.onPlay) throw new Error('hra sa nenačítala' + (bootErr ? ': ' + bootErr : '')); api.onPlay(); } // menu sa pripraví pod obrázkom
          catch (e) { showErr(e && e.message || String(e)); leaving = false; return; } // chyba: obrázok ostane, tlačidlo sa dá stlačiť znova a chyba je na obrazovke
          btns.classList.add('gone');                  // tlačidlá zmiznú hneď – zvitok sa rozvíja pod miznúcim obrázkom a nesmú cezeň presvitať
          el.classList.add('out'); hideT = setTimeout(() => { el.hidden = true; leaving = false; }, 900);
        }, 0);
      };
      requestAnimationFrame(go); setTimeout(go, 120);
    });
  }
  // shown: zavolá sa, až keď obrázok úplne zakryje obrazovku (dovtedy má zostať viditeľné, čo je pod ním)
  function show(shown) {
    const el = document.getElementById('splash');
    clearTimeout(hideT); leaving = false;
    el.hidden = false; void el.offsetWidth;            // aby sa obrázok plynulo zjavil
    el.classList.remove('out');
    const btns = document.getElementById('splashBtns'); if (btns) btns.classList.remove('gone'); // tlačidlá sa zjavia spolu s obrázkom
    if (shown) setTimeout(() => { if (!el.hidden && !el.classList.contains('out')) shown(); }, 850);
  }
  return api;
})();
