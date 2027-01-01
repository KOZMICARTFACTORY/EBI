/* la sauvegarde en ligne (Supabase). La clé ci-dessous est publique par nature : chaque ligne et chaque photo
   ne sont lisibles que par leur propriétaire, c'est la base de données qui le vérifie. */
(() => {
  const URL0 = 'https://uvocjuqxsgweucitnomg.supabase.co', KEY = 'sb_publishable_lL_MUW7wypEH5mq6fy_jmQ_ibSnYioW', HOME = location.origin + location.pathname.replace(/index\.html$/, '');
  if (!window.supabase) return;
  const sb = supabase.createClient(URL0, KEY), urls = {}, subs = [];
  let user = null, tank = null, team = [], shared = null, probe = null, writes = 0, busy = false, again = false;
  const ok = r => { if (r.error) throw r.error; return r.data; }, snap = (id, data) => ({id, exists: data != null, data: () => data, metadata: {}});
  // à qui est l'aquarium : à moi, ou à la personne qui m'a invité
  const MINE = ['quests', 'eggs', 'tiers', 'pets', 'petted', 'look', 'sound', 'sky', 'cats', 'vitre'], GIVE = ['shrimps', 'trip'], pick = (o, ks) => Object.fromEntries(ks.filter(k => o && k in o).map(k => [k, o[k]])), same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  const mate = () => !!user && tank !== user.id, mine = () => 'meta/u_' + user.id, TK = 'ebi.tank';
  async function who() {
    team = ok(await sb.from('members').select('tank,user_id,name').order('joined')); const g = team.find(m => m.user_id === user.id && m.tank !== user.id);
    tank = g ? g.tank : user.is_anonymous ? null : user.id; team = team.filter(m => m.tank === tank);
    try { tank ? localStorage.setItem(TK, user.id + '|' + tank) : localStorage.removeItem(TK); } catch {}
  }
  const nameOf = id => id === user.id ? 'toi' : team.find(m => m.user_id === id)?.name || '';
  async function load() {
    if (!user || busy) { again = busy; return; } busy = true; again = false; const w = writes;
    try {
      await who(); if (!tank) { subs.length = 0; busy = false; return dispatchEvent(new Event('ebi:parti')); }
      const rows = []; for (let i = 0; ; i += 1000) { const p = ok(await sb.from('docs').select('path,data,author').eq('owner', tank).order('path').range(i, i + 999)); rows.push(...p); if (p.length < 1000) break; }
      const many = team.length > 1; for (const r of rows) if (many && r.path.startsWith('log/')) r.data = {...r.data, by: nameOf(r.author), ...(mate() && r.author !== user.id ? {lock: 1} : {})};
      shared = rows.find(r => r.path === 'meta/config')?.data || null;
      if (mate()) { const r = rows.find(r => r.path === 'meta/config'), p = rows.find(r => r.path === mine()); if (r) { const d = {...r.data}; MINE.forEach(k => delete d[k]); r.data = {...d, ...pick(p?.data, MINE)}; } }
      const need = rows.map(r => r.data?.asset).filter(Boolean); for (let i = 0; i < need.length; i += 200) for (const s of ok(await sb.storage.from('photos').createSignedUrls(need.slice(i, i + 200), 604800))) if (s.signedUrl) urls[s.path] = s.signedUrl;
      if (w !== writes) again = true; // une écriture est passée entre-temps : on relit avant d'afficher
      else { for (const s of [...subs].sort((a, b) => !!a.col - !!b.col)) if (s.col) s.cb({docs: rows.filter(r => r.path.startsWith(s.col + '/')).map(r => snap(r.path.slice(s.col.length + 1), r.data)), metadata: {}}); else s.cb(snap(s.path.split('/')[1], rows.find(r => r.path === s.path)?.data ?? null)); dispatchEvent(new Event('ebi:enligne')); readProbe(); }
    } catch (e) { subs.forEach(s => s.err?.(e)); }
    busy = false; if (again) load();
  }
  // le thermomètre connecté de la cuve
  const tell = p => { probe = p || null; dispatchEvent(new CustomEvent('ebi:sonde', {detail: probe})); };
  const readProbe = async () => { try { const r = await sb.from('probes').select('c,seen,mute,odd,odd_since').eq('tank', tank).maybeSingle(); if (!r.error) tell(r.data); } catch {} };
  const sub = s => { subs.push(s); clearTimeout(sub.t); sub.t = setTimeout(load, 0); return () => subs.splice(subs.indexOf(s), 1); };
  const SW = () => Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => no(new Error('sw')), 4000))]);
  const db = {
    collection: col => ({onSnapshot: (cb, err) => sub({col, cb, err})}),
    doc: path => ({
      onSnapshot: (cb, err) => sub({path, cb, err}),
      set: async data => {
        const put = async (path, data) => { writes++; try { ok(await sb.from('docs').upsert({owner: tank, path, data}, {onConflict: 'owner,path'})); } catch (e) { if (e?.code === '42501') { setTimeout(load, 200); return; } throw e; } finally { writes++; } };
        const {by, lock, ...d} = data; if (path !== 'meta/config') return put(path, d);
        if (!mate()) { const base = shared, cur = ok(await sb.from('docs').select('data').eq('owner', tank).eq('path', path).maybeSingle())?.data, next = base && cur ? {...cur, ...Object.fromEntries(Object.entries(d).filter(([k, v]) => !same(v, base[k])))} : d; await put(path, next); shared = next; return later(); }
        await put(mine(), pick(d, MINE)); const g = Object.fromEntries(GIVE.filter(k => shared && k in d && !same(d[k], shared[k])).map(k => [k, d[k]])); if (Object.keys(g).length) { writes++; ok(await sb.rpc('tank_patch', {p_tank: tank, p_patch: g})); shared = {...shared, ...g}; writes++; }
      },
      delete: async () => { writes++; ok(await sb.from('docs').delete().eq('owner', tank).eq('path', path)); writes++; }
    })
  };
  const assets = {
    upload: async b => { const id = `${tank}/${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}.jpg`; ok(await sb.storage.from('photos').upload(id, b, {contentType: b.type || 'image/jpeg', cacheControl: '31536000'})); urls[id] = URL.createObjectURL(b); return {id}; },
    delete: async id => { ok(await sb.storage.from('photos').remove([id])); }
  };
  const ready = sb.auth.getSession().then(r => { user = r.data.session?.user || null; }, () => {}).then(async () => {
    if (!user) return; const [u, t] = (localStorage.getItem(TK) || '').split('|'); if (u === user.id && t) tank = t; else if (!user.is_anonymous) tank = user.id; else try { await who(); } catch {}
    if (tank) live();
  });
  // ce que l'autre note arrive tout de suite
  let soon = 0; const later = () => { clearTimeout(soon); soon = setTimeout(load, 500); };
  const live = () => { try { sb.channel('cuve').on('postgres_changes', {event: '*', schema: 'public', table: 'docs', filter: 'owner=eq.' + tank}, later).on('postgres_changes', {event: '*', schema: 'public', table: 'members'}, later).on('postgres_changes', {event: '*', schema: 'public', table: 'probes', filter: 'tank=eq.' + tank}, e => e.eventType === 'DELETE' ? readProbe() : tell(e.new)).subscribe(); } catch {} };
  sb.auth.onAuthStateChange((ev, s) => { if (s?.user) user = s.user; if (ev === 'SIGNED_OUT') user = null; if (ev === 'PASSWORD_RECOVERY') setTimeout(() => dispatchEvent(new Event('ebi:motdepasse')), 2500); });
  addEventListener('online', load); document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); }); setInterval(() => { if (!document.hidden) load(); }, 3e5);
  const why = e => { const c = e?.code || '', m = e?.message || ''; return c === 'invalid_credentials' ? 'Adresse ou mot de passe incorrect.' : c === 'email_not_confirmed' ? 'Ouvre d\'abord le lien reçu par e-mail.' : c === 'weak_password' || /at least/.test(m) ? 'Mot de passe trop court : 8 caractères minimum.' : c === 'email_address_not_authorized' ? 'Utilise la même adresse que ton compte Supabase.' : /^P0001/.test(c) && /team_full/.test(m) ? 'Vous êtes déjà six, c\'est le maximum.' : c === 'anonymous_provider_disabled' ? 'Les invitations ne sont pas encore activées sur Supabase.' : c === 'same_password' ? 'C\'est déjà ton mot de passe actuel.' : e?.status === 429 || /rate_limit/.test(c) ? 'Trop d\'essais. Attends une heure, puis recommence.' : /fetch|network/i.test(m) ? 'Pas de connexion. Réessaie plus tard.' : 'Ça n\'a pas marché. Réessaie dans un moment.'; };
  const act = f => async (...a) => { try { const r = await f(...a); if (r.error) return {bad: why(r.error)}; return {data: r.data}; } catch (e) { return {bad: why(e)}; } };
  window.EbiCloud = {
    use: async n => { await ready; return !user || !tank ? null : n === 'db' ? db : n === 'assets' ? assets : null; },
    get team() { return team.map(m => ({id: m.user_id, name: m.name, me: m.user_id === user?.id, boss: m.user_id === m.tank})); }, get mate() { return !!tank && mate(); }, get on() { return !!user && !!tank; },
    refresh: load,
    probe: {
      get now() { return probe; },
      pair: async () => { const r = await act(() => sb.rpc('probe_pair'))(); await readProbe(); return r; },
      forget: async () => { const r = await act(() => sb.rpc('probe_forget'))(); await readProbe(); return r; },
      history: async hours => { try { return ok(await sb.from('temps').select('at,c').eq('tank', tank).gte('at', new Date(Date.now() - hours * 36e5).toISOString()).order('at', {ascending: false}).limit(1000)).reverse().map(r => ({t: Date.parse(r.at), v: +r.c})); } catch { return null; } }
    },
    invite: act(async name => sb.rpc('tank_invite', {p_name: name})),
    join: async (code, name) => {
      try {
        if (!user) { const r = await sb.auth.signInAnonymously(); if (r.error) return {bad: why(r.error)}; user = r.data.user; }
        const r = await sb.rpc('tank_join', {p_code: code, p_name: name}); if (r.error) return {bad: why(r.error)};
        if (!r.data) return {bad: 'Ce code est faux, déjà utilisé ou trop vieux.'}; localStorage.removeItem(TK); return {data: r.data};
      } catch (e) { return {bad: why(e)}; }
    },
    remove: act(async id => { const r = await sb.from('members').delete().eq('tank', tank).eq('user_id', id); if (!r.error) await who(); return r; }),
    // notifications de l'iPhone ou de l'ordinateur
    push: {
      get can() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; },
      state: async () => { try { if (!EbiCloud.push.can) return 'non'; if (Notification.permission === 'denied') return 'bloqué'; return await (await SW()).pushManager.getSubscription() ? 'oui' : 'à activer'; } catch { return 'non'; } },
      on: async () => {
        try {
          if (await Notification.requestPermission() !== 'granted') return {bad: 'Autorise Ebi dans Réglages, puis Notifications.'};
          const f = URL0 + '/functions/v1/notif', k = (await (await fetch(f)).json()).key, raw = Uint8Array.from(atob(k.replace(/-/g, '+').replace(/_/g, '/')), x => x.charCodeAt(0)), sw = await SW();
          const old = await sw.pushManager.getSubscription(); if (old) await old.unsubscribe();
          const s = (await sw.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: raw})).toJSON(); ok(await sb.from('push_subs').upsert({endpoint: s.endpoint, tank, p256dh: s.keys.p256dh, auth: s.keys.auth}, {onConflict: 'endpoint'}));
          const r = await sb.functions.invoke('notif', {body: {type: 'essai'}}); return r.error || !r.data?.sent ? {bad: "Activé, mais l'essai n'est pas parti. Réessaie."} : {data: 1};
        } catch (e) { return {bad: why(e)}; }
      },
      off: async () => { try { const s = await (await SW()).pushManager.getSubscription(); if (s) { await sb.from('push_subs').delete().eq('endpoint', s.endpoint); await s.unsubscribe(); } } catch {} }
    },
    url: id => urls[id] || '', get mail() { return user?.email || ''; }, ready,
    login: act((email, password) => sb.auth.signInWithPassword({email, password})),
    signup: act((email, password) => sb.auth.signUp({email, password, options: {emailRedirectTo: HOME}})),
    forgot: act(email => sb.auth.resetPasswordForEmail(email, {redirectTo: HOME})),
    password: act(password => sb.auth.updateUser({password})),
    logout: async () => { await EbiCloud.push.off(); localStorage.removeItem(TK); return act(() => sb.auth.signOut({scope: 'local'}))(); }
  };
})();
