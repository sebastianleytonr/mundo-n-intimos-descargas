"use strict";

// Motor compartido: cada ámbito conserva su archivo, revisión y journal propios.
window.createStateSave = ({ global = false } = {}) => {
  const adapters = new Map();
  const listeners = new Set();
  const PREFIX = global ? "mundo-n-top10-global-pending-v1:" : "mundo-n-top10-pending-v1:";
  const WRITER = crypto.randomUUID();
  const journalPrefix = session => PREFIX + (session.scope ? encodeURIComponent(session.scope) + ":" : "");
  let active = null;
  let restoring = false;
  let status = { state: "idle", message: "Elegí un episodio para activar el guardado automático." };
  const clone = value => JSON.parse(JSON.stringify(value));
  // Compara objetos por contenido, sin depender del orden de sus claves.
  const canonical = value => JSON.stringify(value, function (key, item) {
    return item && typeof item === "object" && !Array.isArray(item)
      ? Object.keys(item).sort().reduce((result, name) => { result[name] = item[name]; return result; }, {}) : item;
  });
  const equal = (a, b) => canonical(a) === canonical(b);

  function announce(state, message) {
    if (global) message = message.replace(/del episodio/g, "globales").replace(/en este episodio/g, "globalmente").replace(/este episodio/g, "la configuración global").replace(/el episodio/g, "la configuración global");
    status = { state, message, name: active?.name || "" };
    listeners.forEach(listener => listener(status));
  }

  function capture() {
    // Conserva datos de extensiones que esta versión de la página aún no conoce.
    const features = clone(active?.pending?.features || active?.features || {});
    for (const [key, adapter] of adapters) features[key] = clone(adapter.capture());
    return features;
  }

  function journal(session) {
    try {
      const key = journalPrefix(session) + encodeURIComponent(session.name) + ":" + WRITER;
      if (session.pending) localStorage.setItem(key, JSON.stringify(session.pending));
      else {
        localStorage.removeItem(key);
        // Retira solo la copia recuperada que ya llegó al disco; otra pestaña
        // puede haberla actualizado durante este envío y debe conservarla.
        if (session.recoveredKey && localStorage.getItem(session.recoveredKey) === session.recoveredValue) localStorage.removeItem(session.recoveredKey);
        session.recoveredKey = session.recoveredValue = null;
      }
      session.journalAvailable = true;
    } catch { session.journalAvailable = false; }
  }

  async function request(session, method = "GET", body) {
    return EpisodeStorage.request(global ? "/api/global/state" : `/api/episodes/${encodeURIComponent(session.name)}${method === "PUT" ? "/state" : ""}`, {
        method, cache: "no-store", signal: AbortSignal.timeout(8000),
        ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
      });
  }

  function acknowledge(session, state) {
    session.revision = state?.revision || null;
    session.features = clone(state?.features || {});
    if (session.pending) {
      if (equal(session.pending.features, session.features)) session.pending = null;
      else {
        session.pending.baseRevision = session.revision;
        delete session.pending.sentFeatures;
      }
    }
    session.uncertain = false;
    journal(session);
  }

  function reconcile(session, state) {
    const remote = state?.features || {};
    if (session.pending && ((state?.revision || null) === session.pending.baseRevision)) {
      session.revision = state?.revision || null;
      session.features = clone(remote);
      session.uncertain = false;
      return;
    }
    if (!session.pending || equal(remote, session.pending.features) ||
        (session.pending.sentFeatures && equal(remote, session.pending.sentFeatures))) {
      acknowledge(session, state);
      return;
    }
    const error = new Error("Otra ventana cambió este episodio. Tu copia pendiente se conserva en este navegador. Cargá el guardado del disco para continuar con esa versión.");
    error.code = "STATE_CONFLICT";
    throw error;
  }

  function drain(session) {
    if (session.inflight) return session.inflight;
    if (session.blocked) return Promise.reject(new Error(status.message));
    if (!session.pending) return Promise.resolve();
    clearTimeout(session.retry);
    session.inflight = (async () => {
      try {
        if (session.uncertain) reconcile(session, (await request(session)).state);
        while (session.pending) {
          announce("saving", "Guardando cambios del episodio…");
          const pending = session.pending;
          const sent = clone(pending.features);
          pending.sentFeatures = sent;
          journal(session);
          // Si se pierde la respuesta, la siguiente lectura permite reconocer el envío.
          session.uncertain = true;
          let saved;
          try {
            saved = await request(session, "PUT", { baseRevision: pending.baseRevision, features: sent });
          } catch (error) {
            if (error.code !== "STATE_CONFLICT") throw error;
            const remote = (await request(session)).state;
            if ((remote?.revision || null) === pending.baseRevision) throw error;
            // Otra pestaña puede haber recuperado exactamente este mismo journal.
            reconcile(session, remote);
            continue;
          }
          acknowledge(session, saved);
        }
        session.failures = 0;
        announce("saved", "✓ Todos los cambios guardados en este episodio.");
      } catch (error) {
        if (["STATE_CONFLICT", "UNSUPPORTED_STATE_VERSION", "STATE_CORRUPT", "INVALID_STATE", "INVALID_STATE_FILE", "IMAGE_REVISION_CONFLICT"].includes(error.code)) {
          session.blocked = true;
          announce("conflict", error.message);
        } else {
          announce("error", error.message + (session.journalAvailable ? " Hay una copia pendiente en este navegador." : " Mantené esta página abierta hasta que se complete el guardado."));
          session.retry = setTimeout(() => { drain(session).catch(() => {}); }, Math.min(15000, 2000 * ++session.failures));
        }
        throw error;
      } finally { session.inflight = null; }
    })();
    return session.inflight;
  }

  function changed() {
    if (!active || restoring || active.blocked) return;
    const features = capture();
    if (equal(features, active.pending?.features || active.features)) return;
    const sentFeatures = active.pending?.sentFeatures;
    active.pending = { baseRevision: active.revision, features, updatedAt: Date.now(), ...(sentFeatures ? { sentFeatures } : {}) };
    // Se escribe antes de iniciar la red: cerrar la pestaña no depende de unload.
    journal(active);
    drain(active).catch(() => {});
  }

  async function open(name, state) {
    const previous = active;
    if (previous?.inflight) await previous.inflight.catch(() => {});
    if (active) clearTimeout(active.retry);
    active = name ? { name, scope: EpisodeStorage.getScope(), revision: state?.revision || null, features: clone(state?.features || {}), pending: null, inflight: null, failures: 0 } : null;
    if (!active) {
      announce("idle", "Elegí un episodio para activar el guardado automático.");
      return;
    }
    try {
      const prefix = journalPrefix(active);
      const keys = Object.keys(localStorage).filter(key => key.startsWith(prefix + encodeURIComponent(name) + ":") || (!active.scope && key === PREFIX + name));
      const candidates = keys.flatMap(key => {
        try {
          const raw = localStorage.getItem(key);
          const pending = JSON.parse(raw);
          return pending && typeof pending.features === "object" && pending.features && "baseRevision" in pending ? [{ key, raw, pending }] : [];
        } catch { return []; }
      }).sort((a, b) => (b.pending.updatedAt || 0) - (a.pending.updatedAt || 0));
      if (candidates.length) {
        const recovered = candidates[0];
        active.pending = recovered.pending;
        active.recoveredKey = recovered.key;
        active.recoveredValue = recovered.raw;
      }
    } catch { /* El disco sigue siendo la fuente de recuperación principal. */ }
    // No depende de localStorage cuando el navegador lo bloquea o se llena.
    if (previous?.name === name && previous.scope === active.scope && previous.pending) {
      active.pending = previous.pending;
      active.recoveredKey = previous.recoveredKey;
      active.recoveredValue = previous.recoveredValue;
    }
    let conflict;
    try { reconcile(active, state); } catch (error) { conflict = error; active.blocked = true; }
    const values = conflict ? active.features : active.pending?.features || active.features;
    restoring = true;
    try {
      if (!global && window.GlobalSave && !conflict) await GlobalSave.migrateEpisode(name, values);
      for (const [key, adapter] of adapters) {
        if (Object.hasOwn(values, key)) await adapter.restore(clone(values[key]));
        else if (Object.hasOwn(adapter, "defaultValue")) await adapter.restore(clone(adapter.defaultValue));
      }
    } catch (error) {
      // Una restauración parcial no debe reemplazar un formato desconocido con
      // los valores anteriores de la interfaz ni retirar su copia pendiente.
      active.blocked = true;
      announce("conflict", error.message || "No se pudo recuperar el estado de este episodio.");
      throw error;
    } finally { restoring = false; }
    if (conflict) {
      announce("conflict", conflict.message);
      return;
    }
    announce("saved", "✓ Guardado recuperado. Podés continuar el episodio.");
    if (!global) changed(); // Globales se crean al primer cambio o migración, no al autorizar.
    if (active.pending) await drain(active);
  }

  async function flush() { if (active) await drain(active); }

  window.addEventListener("online", () => { flush().catch(() => {}); });
  window.addEventListener("beforeunload", event => {
    if (active?.pending) { event.preventDefault(); event.returnValue = ""; }
  });
  window.addEventListener("pagehide", () => {
    if (!active?.pending || active.inflight || active.blocked) return;
    const body = JSON.stringify({ baseRevision: active.pending.baseRevision, features: active.pending.features });
    if (new Blob([body]).size > 60000) return;
    active.pending.sentFeatures = clone(active.pending.features);
    journal(active);
    EpisodeStorage.request(global ? "/api/global/state" : `/api/episodes/${encodeURIComponent(active.name)}/state`, { method: "PUT", keepalive: true, headers: { "Content-Type": "application/json" }, body }).catch(() => {});
  });

  return Object.freeze({
    register(key, adapter) {
      if (!/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(key) || adapters.has(key) || typeof adapter?.capture !== "function" || typeof adapter?.restore !== "function") throw new Error(`Registro de guardado inválido: ${key}`);
      adapters.set(key, adapter);
    },
    changed, open, flush,
    getFeatures: () => clone(active?.pending?.features || active?.features || {}),
    async mergeFeatures(values) {
      if (!active || active.blocked) throw new Error(status.message);
      await flush();
      restoring = true;
      try {
        for (const [key, adapter] of adapters) if (Object.hasOwn(values, key)) await adapter.restore(clone(values[key]));
      } catch (error) {
        active.blocked = true;
        announce("conflict", error.message);
        throw error;
      } finally { restoring = false; }
      const features = { ...clone(active.features), ...clone(values) };
      // Captura las migraciones de formato efectuadas por los adaptadores.
      for (const [key, adapter] of adapters) if (Object.hasOwn(values, key)) features[key] = clone(adapter.capture());
      active.pending = { baseRevision: active.revision, features, updatedAt: Date.now() };
      journal(active);
      await drain(active);
    },
    reportError(error) {
      if (active) active.blocked = true;
      const blocked = /CORRUPT|INVALID|UNSUPPORTED|CONFLICT/.test(error.code || "");
      announce(blocked ? "conflict" : "error", error.message);
    },
    getStatus: () => ({ ...status }),
    getEpisodeName: () => active?.name || "",
    subscribe(listener) { listeners.add(listener); listener(status); return () => listeners.delete(listener); },
    discardPending() {
      if (!active) return;
      clearTimeout(active.retry);
      active.pending = null;
      journal(active);
    },
  });
};
window.EpisodeSave = window.createStateSave();
