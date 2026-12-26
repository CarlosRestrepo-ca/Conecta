// Guarda datos en el dispositivo y una cola de acciones para usar CONECTA sin conexión.
/*
   Todas las operaciones son seguras: nunca lanzan excepciones hacia la app
   (cuota llena, almacenamiento bloqueado o IndexedDB no disponible). */
(() => {
  "use strict";
  if (window.ConectaOffline) return;

  const LS_PREFIX = "conecta:cache:";
  const LS_MAX_CHARS = 200000; // localStorage solo para datos ligeros
  const DB_NAME = "conecta-offline";
  const DB_VERSION = 1;
  const STORE_CACHE = "cache";
  const STORE_QUEUE = "queue";
  const PRELOAD_IMAGES = [
    "https://uploads.onecompiler.io/448k9pkeq/448kbzjkm/Logo_Oficial_Unicartagena.png",
    "https://uploads.onecompiler.io/448k9pkeq/448kbzjkm/Estudiantes%20conectados.png",
    "https://uploads.onecompiler.io/44amdv2fa/44amdvnzz/LOgo%20-%20PNG.png",
    "https://uploads.onecompiler.io/448k9pkeq/448kbzjkm/cone.png",
  ];
  const TEXT = {
    es: {
      offline: "Sin conexión — viendo datos guardados",
      queued: "Guardado. Se sincronizará al volver la conexión.",
    },
    en: {
      offline: "No connection — viewing saved data",
      queued: "Saved. It will sync when the connection returns.",
    },
  };

  const isOnline = () => navigator.onLine !== false;
  const lang = () => {
    try {
      return String(localStorage.getItem("appLanguage") || "es").startsWith("en") ? "en" : "es";
    } catch {
      return "es";
    }
  };

  /* ---------- localStorage (datos ligeros, con try/catch) ---------- */
  function lsGet(key) {
    try {
      const raw = localStorage.getItem(LS_PREFIX + key);
      return raw === null ? null : JSON.parse(raw);
    } catch {
      return null;
    }
  }
  function lsSet(key, value) {
    try {
      const raw = JSON.stringify({ savedAt: Date.now(), value });
      if (raw.length > LS_MAX_CHARS) return false;
      localStorage.setItem(LS_PREFIX + key, raw);
      return true;
    } catch {
      return false;
    } // cuota llena o bloqueado
  }
  function lsRemove(key) {
    try {
      localStorage.removeItem(LS_PREFIX + key);
    } catch {
      /* ignorar */
    }
  }

  /* ---------- IndexedDB (colecciones grandes y cola) ---------- */
  let dbPromise = null;
  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve) => {
      try {
        if (!("indexedDB" in window)) return resolve(null);
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(STORE_CACHE))
            db.createObjectStore(STORE_CACHE, { keyPath: "key" });
          if (!db.objectStoreNames.contains(STORE_QUEUE))
            db.createObjectStore(STORE_QUEUE, { keyPath: "id" });
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(null);
        request.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return dbPromise;
  }
  // Devuelve el resultado de la petición o null si IndexedDB no está disponible / falló.
  function idbRun(storeName, mode, action) {
    return openDb()
      .then(
        (db) =>
          new Promise((resolve) => {
            if (!db) return resolve(null);
            try {
              const tx = db.transaction(storeName, mode);
              const request = action(tx.objectStore(storeName));
              let result = null;
              if (request)
                request.onsuccess = () => {
                  result = request.result;
                };
              tx.oncomplete = () => resolve(result);
              tx.onerror = () => resolve(null);
              tx.onabort = () => resolve(null);
            } catch {
              resolve(null);
            }
          }),
      )
      .catch(() => null);
  }

  /* ---------- API de datos cacheados ---------- */
  async function saveData(key, value) {
    try {
      lsSet(key, value); // copia rápida y ligera
      await idbRun(STORE_CACHE, "readwrite", (store) => store.put({ key, value, savedAt: Date.now() }));
      return true;
    } catch {
      return false;
    }
  }
  async function loadData(key) {
    try {
      const record = await idbRun(STORE_CACHE, "readonly", (store) => store.get(key));
      if (record && record.value !== undefined) return record.value;
      const legacy = lsGet(key);
      return legacy ? legacy.value : null;
    } catch {
      return null;
    }
  }
  // Lectura síncrona (solo localStorage): útil para pintar la primera vista al instante.
  function loadDataSync(key) {
    const record = lsGet(key);
    return record ? record.value : null;
  }
  async function removeData(key) {
    lsRemove(key);
    await idbRun(STORE_CACHE, "readwrite", (store) => store.delete(key));
  }

  /* ---------- Cola de acciones pendientes ---------- */
  let queueHandler = null;
  let flushing = false;
  let toastTimer = 0;

  function makeId() {
    return `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }
  async function listQueue() {
    const items = await idbRun(STORE_QUEUE, "readonly", (store) => store.getAll());
    if (Array.isArray(items)) return items.sort((a, b) => a.createdAt - b.createdAt);
    const fallback = lsGet("queue");
    return fallback && Array.isArray(fallback.value) ? fallback.value : [];
  }
  /* action: { type, payload, dedupeKey? }
     Con dedupeKey el mismo elemento se sustituye en lugar de duplicarse. */
  async function enqueue(action) {
    try {
      if (!action || typeof action.type !== "string") return null;
      const record = {
        id: action.dedupeKey ? `k_${action.dedupeKey}` : makeId(),
        type: action.type,
        payload: action.payload ?? null,
        createdAt: Date.now(),
      };
      const stored = await idbRun(STORE_QUEUE, "readwrite", (store) => store.put(record));
      if (stored === null) {
        const items = (await listQueue()).filter((item) => item.id !== record.id);
        items.push(record);
        if (!lsSet("queue", items)) return null;
      }
      if (!isOnline()) notifyQueued();
      return record.id;
    } catch {
      return null;
    }
  }
  async function removeFromQueue(id) {
    const result = await idbRun(STORE_QUEUE, "readwrite", (store) => store.delete(id));
    if (result === null) {
      lsSet(
        "queue",
        (await listQueue()).filter((item) => item.id !== id),
      );
    }
  }
  // handler(item) debe devolver true/undefined si se envió, o false para conservar el elemento.
  function setQueueHandler(handler) {
    queueHandler = typeof handler === "function" ? handler : null;
    if (queueHandler && isOnline()) flushQueue();
  }
  async function flushQueue() {
    if (flushing || !queueHandler || !isOnline()) return { sent: 0 };
    flushing = true;
    let sent = 0;
    try {
      for (const item of await listQueue()) {
        if (!isOnline()) break;
        try {
          const ok = await queueHandler(item);
          if (ok === false) break;
          await removeFromQueue(item.id);
          sent++;
        } catch (error) {
          console.warn("CONECTA: no se pudo sincronizar un elemento pendiente:", error);
          break;
        }
      }
    } catch (error) {
      console.warn("CONECTA: error al procesar la cola pendiente:", error);
    } finally {
      flushing = false;
    }
    return { sent };
  }

  /* ---------- Indicador discreto de estado ---------- */
  let badge = null;
  function ensureBadge() {
    if (badge) return badge;
    if (!document.body) return null;
    badge = document.createElement("div");
    badge.id = "offlineStatusBadge";
    badge.setAttribute("role", "status");
    badge.setAttribute("aria-live", "polite");
    badge.hidden = true;
    badge.style.cssText =
      "position:fixed;left:50%;bottom:calc(12px + env(safe-area-inset-bottom,0px));" +
      "transform:translateX(-50%);z-index:13000;background:rgba(15,23,42,.88);color:#fff;" +
      "font:600 13px/1.3 system-ui,sans-serif;padding:8px 14px;border-radius:999px;" +
      "box-shadow:0 4px 14px rgba(0,0,0,.25);pointer-events:none;max-width:90vw;text-align:center;";
    document.body.appendChild(badge);
    return badge;
  }
  function refreshStatus(message) {
    const online = isOnline();
    document.documentElement.dataset.connection = online ? "online" : "offline";
    const el = ensureBadge();
    if (!el) return;
    el.textContent = message || (online ? "" : TEXT[lang()].offline);
    el.hidden = online && !message;
  }
  function notifyQueued() {
    refreshStatus(TEXT[lang()].queued);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => refreshStatus(), 3500);
  }

  /* ---------- Preparación durante el splash ---------- */
  const syncTasks = new Set();
  const progressState = { done: 0, total: 1 };

  function withTimeout(promise, ms) {
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(false), ms);
      Promise.resolve(promise).then(
        (value) => {
          clearTimeout(timer);
          resolve(value !== false);
        },
        () => {
          clearTimeout(timer);
          resolve(false);
        },
      );
    });
  }
  function preloadAssets() {
    return Promise.all(
      PRELOAD_IMAGES.map(
        (src) =>
          new Promise((resolve) => {
            try {
              const img = new Image();
              img.decoding = "async";
              img.onload = img.onerror = () => resolve(true);
              img.src = src;
            } catch {
              resolve(false);
            }
          }),
      ),
    ).then(() => true);
  }
  function runSyncTasks() {
    if (!isOnline() || !syncTasks.size) return Promise.resolve(true);
    return Promise.all(
      [...syncTasks].map((fn) =>
        Promise.resolve()
          .then(fn)
          .catch((error) => {
            console.warn("CONECTA: tarea de sincronización omitida:", error);
            return false;
          }),
      ),
    ).then(() => true);
  }
  /* Ejecuta en paralelo, cada tarea con su propio timeout y un límite total.
     Siempre se resuelve, así el splash nunca se queda bloqueado. */
  function prepare(options = {}) {
    const overallMs = Number(options.timeout) || 6000;
    const tasks = [
      { run: () => openDb().then((db) => !!db), ms: 1500 },
      { run: preloadAssets, ms: 2500 },
      { run: runSyncTasks, ms: 3000 },
    ];
    progressState.total = tasks.length;
    progressState.done = 0;
    const work = Promise.all(
      tasks.map((task) =>
        withTimeout(
          Promise.resolve()
            .then(task.run)
            .catch(() => false),
          task.ms,
        ).then((ok) => {
          progressState.done++;
          return ok;
        }),
      ),
    );
    return withTimeout(work, overallMs).then(() => {
      progressState.done = progressState.total;
      return true;
    });
  }
  function progress() {
    return progressState.total ? Math.min(1, progressState.done / progressState.total) : 1;
  }

  /* ---------- Eventos de red ---------- */
  window.addEventListener("online", () => {
    refreshStatus();
    flushQueue();
  });
  window.addEventListener("offline", () => refreshStatus());
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => refreshStatus());
  else refreshStatus();

  window.ConectaOffline = Object.freeze({
    isOnline,
    saveData,
    loadData,
    loadDataSync,
    removeData,
    enqueue,
    listQueue,
    setQueueHandler,
    flushQueue,
    registerSync: (fn) => {
      if (typeof fn === "function") syncTasks.add(fn);
      return () => syncTasks.delete(fn);
    },
    prepare,
    progress,
    refreshStatus,
  });
})();
