// Local version: everything is kept in this browser's storage on this computer. Nothing is sent anywhere.
const Local = (() => {
  const KEY = 'jobtracker-demo-data', subs = [], copy = (x) => JSON.parse(JSON.stringify(x));
  let ok = true, fresh = false, after = () => {};
  const valid = (d) => d && d.app === 'job-tracker' && d.jobs && typeof d.jobs === 'object' && !Array.isArray(d.jobs);
  const read = () => { const d = JSON.parse(localStorage.getItem(KEY)); if (!valid(d)) throw new Error('unreadable'); d.settings ||= {}; return d; };
  const save = (d) => {
    d.savedAt = new Date().toISOString();
    try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { throw { code: e.name === 'QuotaExceededError' ? 'quota_exceeded' : 'unavailable', message: String(e) }; }
    tell(); after();
  };
  const meta = { fromCache: false, hasPendingWrites: false };
  const shot = (id, x) => ({ id, exists: x !== undefined, data: () => x, metadata: meta });
  const tell = () => { const d = read(); subs.forEach((f) => f(d)); };
  try {
    localStorage.setItem('jobtracker-test', '1'); localStorage.removeItem('jobtracker-test');
    if (localStorage.getItem(KEY) === null) { fresh = true; localStorage.setItem(KEY, JSON.stringify({ ...sampleData(), savedAt: new Date().toISOString() })); } else read();
  } catch (e) { ok = false; }
  addEventListener('storage', (e) => { if (e.key === KEY && e.newValue) tell(); }); // another tab changed something
  const ref = (col, id) => ({
    id,
    set: async (x) => { const d = read(); d[col][id] = copy(x); save(d); },
    update: async (x) => { const d = read(); if (!d[col][id]) throw { code: 'invalid_argument', message: 'missing' }; Object.assign(d[col][id], copy(x)); save(d); },
    delete: async () => { const d = read(); delete d[col][id]; save(d); },
    onSnapshot: (f) => { const g = (d) => f(shot(id, d[col][id])); subs.push(g); setTimeout(() => g(read())); }
  });
  const db = {
    doc: (p) => ref(...p.split('/')),
    collection: (col) => ({ doc: (id) => ref(col, id || 'j' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8)),
      onSnapshot: (f) => { const g = (d) => { const docs = Object.keys(d[col]).sort().map((k) => shot(k, d[col][k])); f({ docs, size: docs.length, empty: !docs.length, metadata: meta }); }; subs.push(g); setTimeout(() => g(read())); } })
  };
  const download = (name, data, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); };
  window.claude = { use: async (n) => (n === 'db' && ok ? db : n === 'downloads' ? { save: async ({ filename, data }) => download(filename, data, 'text/csv') } : null) };
  return { read, save, valid, download, fresh: () => fresh, text: () => JSON.stringify(read(), null, 1), onSave: (f) => { after = f; } };
})();
