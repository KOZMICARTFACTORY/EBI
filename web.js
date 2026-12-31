/* ce qui change hors de Claude : météo en direct, installation sur l'écran d'accueil, lecture hors connexion */
window.EBI_WEB = true;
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
