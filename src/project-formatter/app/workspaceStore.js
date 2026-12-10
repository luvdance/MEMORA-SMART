// Keeps the open project in this browser, so a reload (or a closed tab)
// does not lose the work: the file itself, and the roles corrected by hand.
// IndexedDB holds the file (it can be many megabytes); nothing leaves the
// device. Every call fails quietly: private windows may block storage.

const DB = "pf-workspace";
const STORE = "files";
const KEY = "current";

function open() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("no storage"));
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// One operation at a time, in call order: a read-then-write (saveOverrides)
// must not interleave with a newer saveFile and put the old file back.
let queue = Promise.resolve();
function run(mode, fn) {
  const next = queue.then(() => runNow(mode, fn));
  queue = next.catch(() => {});
  return next;
}

async function runNow(mode, fn) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req?.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

/** { name, size, bytes: ArrayBuffer, overrides, savedAt } or null. */
export async function loadWorkspace() {
  try {
    return (await run("readonly", (s) => s.get(KEY))) || null;
  } catch {
    return null;
  }
}

export async function saveFile(name, size, bytes) {
  try {
    await run("readwrite", (s) => s.put({ name, size, bytes, overrides: {}, savedAt: Date.now() }, KEY));
  } catch {
    /* storage blocked or full: the session still works */
  }
}

export async function saveOverrides(overrides) {
  try {
    await run("readwrite", (s) => {
      const req = s.get(KEY);
      req.onsuccess = () => {
        if (req.result) s.put({ ...req.result, overrides }, KEY);
      };
      return null;
    });
  } catch {
    /* ignore */
  }
}

export async function clearWorkspace() {
  try {
    await run("readwrite", (s) => s.delete(KEY));
  } catch {
    /* ignore */
  }
}
