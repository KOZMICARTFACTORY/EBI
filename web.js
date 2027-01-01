/* ce qui change hors de Claude : météo en direct, installation sur l'écran d'accueil, lecture hors connexion */
window.EBI_WEB = true;
// Installée sur iPhone, la page est plus courte que l'écran : on lui rend la hauteur manquante, et on s'écarte du flou de la barre d'état
if (navigator.standalone) {
  const R = document.documentElement, probe = document.createElement('i'); probe.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:1px;visibility:hidden;pointer-events:none';
  // l'écart réel entre le bas de l'écran et le bas des éléments fixes, mesuré et non supposé
  const gap = () => { const H = parseFloat(R.style.getPropertyValue('--H')); if (!H) return R.style.removeProperty('--gap'); if (!probe.isConnected) document.body?.append(probe); const g = H - probe.getBoundingClientRect().bottom; R.style.setProperty('--gap', (g > 2 && g < 120 ? g : 0) + 'px'); };
  const fit = () => { if (document.activeElement?.matches?.('input,textarea,select')) return; const wide = innerWidth > innerHeight, H = wide ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height), d = H - innerHeight; if (d >= 0 && d < 120) R.style.setProperty('--H', H + 'px'); else if (!document.getElementById('splash')) R.style.removeProperty('--H'); gap(); };
  R.style.setProperty('--st', 'calc(env(safe-area-inset-top, 0px) + 12px)'); fit(); addEventListener('resize', fit); addEventListener('ebi:panneau', gap); addEventListener('load', () => { fit(); setTimeout(fit, 600); setTimeout(fit, 2500); }); addEventListener('focusout', () => setTimeout(() => { if (!document.activeElement?.matches?.('input,textarea,select')) { scrollTo(0, 0); fit(); } }, 300));
  for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, e => e.preventDefault(), {passive: false}); // pas de loupe sur toute la page
}
(() => {
  const kind = c => c <= 1 ? 'clear' : c === 2 ? 'partly' : c === 3 ? 'cloudy' : c <= 48 ? 'fog' : c <= 57 ? 'drizzle' : c === 66 || c === 67 ? 'sleet' : c <= 65 || (c >= 80 && c <= 82) ? 'rain' : c <= 86 ? 'snow' : 'storm';
  const KEY = 'mue.meteo', say = d => dispatchEvent(new CustomEvent('ebi:meteo', {detail: d}));
  let last = null; try { last = JSON.parse(localStorage.getItem(KEY)); } catch {}
  async function meteo() {
    if (last && Date.now() - last.at < 36e5) return;
    try {
      const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=48.07&longitude=-0.77&daily=weather_code,temperature_2m_max,temperature_2m_min&hourly=weather_code&timezone=Europe%2FParis&forecast_days=7'); if (!r.ok) return;
      const j = await r.json(), D = j.daily, days = {};
      D.time.forEach((t, i) => { const n = j.hourly.time.indexOf(t + 'T22:00'); days[t] = {c: kind(D.weather_code[i]), n: kind(n < 0 ? D.weather_code[i] : j.hourly.weather_code[n]), hi: D.temperature_2m_max[i], lo: D.temperature_2m_min[i]}; });
      last = {at: Date.now(), days: {...last?.days, ...days}}; const min = Date.now() - 3 * 864e5; for (const k in last.days) if (new Date(k).getTime() < min) delete last.days[k];
      try { localStorage.setItem(KEY, JSON.stringify(last)); } catch {} say(last);
    } catch {}
  }
  addEventListener('load', () => { if (last?.days) say(last); meteo(); navigator.storage?.persist?.().catch(() => {}); if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {}); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) meteo(); });
})();
