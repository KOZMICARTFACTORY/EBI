/* la sauvegarde en ligne (Supabase). La clé ci-dessous est publique par nature : chaque ligne et chaque photo
   ne sont lisibles que par leur propriétaire, c'est la base de données qui le vérifie. */
(() => {
  const URL0 = 'https://uvocjuqxsgweucitnomg.supabase.co', KEY = 'sb_publishable_lL_MUW7wypEH5mq6fy_jmQ_ibSnYioW', HOME = location.origin + location.pathname.replace(/index\.html$/, '');
  if (!window.supabase) return;
  const sb = supabase.createClient(URL0, KEY), urls = {}, subs = [];
  let user = null, writes = 0, busy = false, again = false;
  const ok = r => { if (r.error) throw r.error; return r.data; }, snap = (id, data) => ({id, exists: data != null, data: () => data, metadata: {}});
  async function load() {
    if (!user || busy) { again = busy; return; } busy = true; again = false; const w = writes;
    try {
      const rows = []; for (let i = 0; ; i += 1000) { const p = ok(await sb.from('docs').select('path,data').order('path').range(i, i + 999)); rows.push(...p); if (p.length < 1000) break; }
      const need = rows.map(r => r.data?.asset).filter(Boolean); for (let i = 0; i < need.length; i += 200) for (const s of ok(await sb.storage.from('photos').createSignedUrls(need.slice(i, i + 200), 604800))) if (s.signedUrl) urls[s.path] = s.signedUrl;
      if (w !== writes) again = true; // une écriture est passée entre-temps : on relit avant d'afficher
      else { for (const s of subs) if (s.col) s.cb({docs: rows.filter(r => r.path.startsWith(s.col + '/')).map(r => snap(r.path.slice(s.col.length + 1), r.data)), metadata: {}}); else s.cb(snap(s.path.split('/')[1], rows.find(r => r.path === s.path)?.data ?? null)); dispatchEvent(new Event('ebi:enligne')); }
    } catch (e) { subs.forEach(s => s.err?.(e)); }
    busy = false; if (again) load();
  }
  const sub = s => { subs.push(s); clearTimeout(sub.t); sub.t = setTimeout(load, 0); return () => subs.splice(subs.indexOf(s), 1); };
  const db = {
    collection: col => ({onSnapshot: (cb, err) => sub({col, cb, err})}),
    doc: path => ({
      onSnapshot: (cb, err) => sub({path, cb, err}),
      set: async data => { writes++; ok(await sb.from('docs').upsert({owner: user.id, path, data}, {onConflict: 'owner,path'})); writes++; },
      delete: async () => { writes++; ok(await sb.from('docs').delete().eq('owner', user.id).eq('path', path)); writes++; }
    })
  };
  const assets = {
    upload: async b => { const id = `${user.id}/${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}.jpg`; ok(await sb.storage.from('photos').upload(id, b, {contentType: b.type || 'image/jpeg', cacheControl: '31536000'})); urls[id] = URL.createObjectURL(b); return {id}; },
    delete: async id => { ok(await sb.storage.from('photos').remove([id])); }
  };
  const ready = sb.auth.getSession().then(r => { user = r.data.session?.user || null; }, () => {});
  sb.auth.onAuthStateChange((ev, s) => { if (s?.user) user = s.user; if (ev === 'PASSWORD_RECOVERY') setTimeout(() => dispatchEvent(new Event('ebi:motdepasse')), 2500); });
  addEventListener('online', load); document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); }); setInterval(() => { if (!document.hidden) load(); }, 3e5);
  const why = e => { const c = e?.code || '', m = e?.message || ''; return c === 'invalid_credentials' ? 'Adresse ou mot de passe incorrect.' : c === 'email_not_confirmed' ? 'Ouvre d\'abord le lien reçu par e-mail.' : c === 'weak_password' || /at least/.test(m) ? 'Mot de passe trop court : 8 caractères minimum.' : c === 'email_address_not_authorized' ? 'Utilise la même adresse que ton compte Supabase.' : c === 'same_password' ? 'C\'est déjà ton mot de passe actuel.' : e?.status === 429 || /rate_limit/.test(c) ? 'Trop d\'essais. Attends une heure, puis recommence.' : /fetch|network/i.test(m) ? 'Pas de connexion. Réessaie plus tard.' : 'Ça n\'a pas marché. Réessaie dans un moment.'; };
  const act = f => async (...a) => { try { const r = await f(...a); if (r.error) return {bad: why(r.error)}; return {data: r.data}; } catch (e) { return {bad: why(e)}; } };
  window.EbiCloud = {
    use: async n => { await ready; return !user ? null : n === 'db' ? db : n === 'assets' ? assets : null; },
    url: id => urls[id] || '', get mail() { return user?.email || ''; }, ready,
    login: act((email, password) => sb.auth.signInWithPassword({email, password})),
    signup: act((email, password) => sb.auth.signUp({email, password, options: {emailRedirectTo: HOME}})),
    forgot: act(email => sb.auth.resetPasswordForEmail(email, {redirectTo: HOME})),
    password: act(password => sb.auth.updateUser({password})),
    logout: act(() => sb.auth.signOut({scope: 'local'}))
  };
})();
