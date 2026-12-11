// Keeps the open project in this browser, so a reload (or a closed tab)
// does not lose the work: the file, every saved version of it (undo, redo,
// history), and the roles corrected by hand. IndexedDB holds the bytes (a
// project can be many megabytes); nothing leaves the device. Every call
// fails quietly: private windows may block storage.
//
// Keys: "current" -> { name, size, history: [{ id, label, at, overrides, settings, src }], pos, savedAt }
//       "ver:<id>" -> ArrayBuffer of that version
// A version whose words did not change (settings or roles only) shares the
// bytes of the version before it: src names the bytes it uses. settings is
// { before, after } when the version changed the formatting rules, so undo
// and redo can put them back.

const DB = "pf-workspace";
const STORE = "files";
const KEY = "current";
const MAX_VERSIONS = 20;

function open() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("no storage"));
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// One transaction at a time, in call order: a read-then-write must not
// interleave with a newer write and put old data back.
let queue = Promise.resolve();
function tx(mode, fn) {
  const next = queue.then(() => runNow(mode, fn));
  queue = next.catch(() => {});
  return next;
}

async function runNow(mode, fn) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const out = { value: undefined };
      fn(t.objectStore(STORE), out);
      t.oncomplete = () => resolve(out.value);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  } finally {
    db.close();
  }
}

const get = (store, key, then) => {
  const req = store.get(key);
  req.onsuccess = () => then(req.result);
};

const bytesKey = (v) => `ver:${v.src ?? v.id}`;

/** The rules to show after moving from one version to another, or null. */
function rulesBetween(history, from, to) {
  let profile = null;
  if (to < from) {
    for (let j = from; j > to; j--) if (history[j]?.settings) profile = history[j].settings.before;
  } else {
    for (let j = from + 1; j <= to; j++) if (history[j]?.settings) profile = history[j].settings.after;
  }
  return profile;
}

const summary = (cur) => ({ history: cur.history.map(({ id, label, at }) => ({ id, label, at })), pos: cur.pos, savedAt: cur.savedAt });

/** { name, size, bytes, overrides, history, pos, savedAt } or null. */
export async function loadWorkspace() {
  try {
    return await tx("readonly", (s, out) =>
      get(s, KEY, (cur) => {
        if (!cur) return;
        // A project saved before versions existed: its bytes are the original.
        if (!cur.history && cur.bytes) {
          out.value = {
            name: cur.name,
            size: cur.size,
            bytes: cur.bytes,
            overrides: cur.overrides || {},
            history: [{ id: 0, label: "Original file", at: cur.savedAt }],
            pos: 0,
            savedAt: cur.savedAt,
            legacy: true,
          };
          return;
        }
        const v = cur.history?.[cur.pos];
        if (!v) return;
        get(s, bytesKey(v), (bytes) => {
          if (bytes) out.value = { name: cur.name, size: cur.size, bytes, overrides: v.overrides || {}, ...summary(cur) };
        });
      }),
    );
  } catch {
    return null;
  }
}

/** A newly opened file: the start of a new history. */
export async function saveFile(name, size, bytes) {
  try {
    const at = Date.now();
    return await tx("readwrite", (s, out) => {
      s.clear();
      s.put(bytes, "ver:0");
      const cur = { name, size, history: [{ id: 0, label: "Original file", at, overrides: {} }], pos: 0, savedAt: at };
      s.put(cur, KEY);
      out.value = summary(cur);
    });
  } catch {
    return null;
  }
}

/**
 * A new version after the current one (redo steps after it are dropped).
 * bytes null: the words are unchanged, so it reuses the current bytes.
 */
export async function pushVersion(label, bytes, overrides, settings = null) {
  try {
    const at = Date.now();
    return await tx("readwrite", (s, out) =>
      get(s, KEY, (cur) => {
        if (!cur?.history) return;
        const dropped = cur.history.slice(cur.pos + 1);
        const history = cur.history.slice(0, cur.pos + 1);
        const id = Math.max(...cur.history.map((h) => h.id)) + 1;
        const prev = cur.history[cur.pos];
        const entry = { id, label, at, overrides: overrides || {}, settings: settings || null };
        if (!bytes) entry.src = prev.src ?? prev.id;
        history.push(entry);
        // Keep the original and the newest versions.
        while (history.length > MAX_VERSIONS) dropped.push(history.splice(1, 1)[0]);
        const used = new Set(history.map((h) => h.src ?? h.id));
        for (const h of dropped) if (!used.has(h.src ?? h.id)) s.delete(bytesKey(h));
        if (bytes) s.put(bytes, `ver:${id}`);
        const next = { ...cur, history, pos: history.length - 1, savedAt: at };
        s.put(next, KEY);
        out.value = summary(next);
      }),
    );
  } catch {
    return null;
  }
}

/** Go to a version (undo, redo, history): { bytes, overrides, profile, history, pos, savedAt }. */
export async function moveTo(pos) {
  try {
    return await tx("readwrite", (s, out) =>
      get(s, KEY, (cur) => {
        const v = cur?.history?.[pos];
        if (!v) return;
        get(s, bytesKey(v), (bytes) => {
          if (!bytes) return;
          const next = { ...cur, pos, savedAt: Date.now() };
          s.put(next, KEY);
          out.value = { bytes, overrides: v.overrides || {}, profile: rulesBetween(cur.history, cur.pos, pos), ...summary(next) };
        });
      }),
    );
  } catch {
    return null;
  }
}

/** Role corrections of the version on screen. Returns the save time. */
export async function saveOverrides(overrides) {
  try {
    return await tx("readwrite", (s, out) =>
      get(s, KEY, (cur) => {
        if (!cur?.history?.[cur.pos]) return;
        const history = cur.history.map((h, i) => (i === cur.pos ? { ...h, overrides } : h));
        const next = { ...cur, history, savedAt: Date.now() };
        s.put(next, KEY);
        out.value = next.savedAt;
      }),
    );
  } catch {
    return null;
  }
}

export async function clearWorkspace() {
  try {
    await tx("readwrite", (s) => s.clear());
  } catch {
    /* ignore */
  }
}
