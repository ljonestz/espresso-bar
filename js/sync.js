import {
  app,
  STORAGE_KEY,
  sanitizeStatePayload,
  enforceUniqueSlots,
  saveSyncConfig,
  showToast,
  registerAutoSync
} from './store.js?v=12';

let syncTimer = null;
let renderHook = () => {};
let renderTopbarHook = () => {};

export function initSyncHooks({ render, renderTopbar }) {
  if (typeof render === 'function') renderHook = render;
  if (typeof renderTopbar === 'function') renderTopbarHook = renderTopbar;
  registerAutoSync(scheduleAutoSync);
}

export function scheduleAutoSync() {
  if (!app.syncConfig.gistId || !app.syncConfig.token) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncWithGist(true);
  }, 1200);
}

export function encodePairingPayload(gistId, token, includeAi) {
  const obj = { g: gistId, t: token };
  if (includeAi && app.aiConfig.apiKey) {
    obj.k = app.aiConfig.apiKey;
    if (app.aiConfig.model) obj.m = app.aiConfig.model;
  }
  const json = JSON.stringify(obj);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  bytes.forEach(b => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodePairingPayload(encoded) {
  try {
    const b64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64 + '==='.slice((b64.length + 3) % 4);
    const bin = atob(pad);
    const bytes = Uint8Array.from(bin, ch => ch.charCodeAt(0));
    const obj = JSON.parse(new TextDecoder().decode(bytes));
    if (obj && typeof obj.g === 'string' && obj.g.trim() && typeof obj.t === 'string' && obj.t.trim()) {
      return {
        gistId: obj.g.trim(),
        token: obj.t.trim(),
        apiKey: typeof obj.k === 'string' ? obj.k.trim() : '',
        model: typeof obj.m === 'string' ? obj.m.trim() : ''
      };
    }
  } catch (e) {}
  return null;
}

export function checkPairingHash() {
  try {
    const h = location.hash || '';
    if (!h.startsWith('#pair=')) return false;
    const decoded = decodePairingPayload(h.slice(6));
    history.replaceState(null, '', location.pathname + location.search);
    if (!decoded) return false;
    app.pendingPairingPayload = decoded;
    return true;
  } catch (e) {}
  return false;
}

export function mergeRemoteData(localData, remoteDataRaw) {
  const remoteData = sanitizeStatePayload(remoteDataRaw);
  if (!remoteData || !Array.isArray(remoteData.beans)) return localData;
  const beanMap = new Map();
  for (const b of localData.beans) beanMap.set(b.id, b);
  for (const rb of remoteData.beans) {
    const lb = beanMap.get(rb.id);
    if (!lb) {
      beanMap.set(rb.id, rb);
    } else {
      const lt = Date.parse(lb.updatedAt || 0) || 0;
      const rt = Date.parse(rb.updatedAt || 0) || 0;
      if (rt >= lt) beanMap.set(rb.id, rb);
    }
  }
  const mergedBeans = enforceUniqueSlots(Array.from(beanMap.values()));
  const shotMap = new Map();
  for (const s of localData.shots || []) shotMap.set(s.id, s);
  for (const rs of remoteData.shots || []) {
    if (!shotMap.has(rs.id)) shotMap.set(rs.id, rs);
  }
  const mergedShots = Array.from(shotMap.values()).sort((a, b) => {
    const da = String(a.createdAt || a.at || '');
    const db = String(b.createdAt || b.at || '');
    return db.localeCompare(da);
  });
  const useRemoteMeta = (Date.parse(remoteData.updatedAt || 0) || 0) > (Date.parse(localData.updatedAt || 0) || 0);
  return {
    ...localData,
    updatedAt: new Date().toISOString(),
    defaultDose: useRemoteMeta && remoteData.defaultDose ? remoteData.defaultDose : localData.defaultDose,
    lastPulledBeanId: useRemoteMeta && remoteData.lastPulledBeanId ? remoteData.lastPulledBeanId : localData.lastPulledBeanId,
    beans: mergedBeans,
    shots: mergedShots
  };
}

export async function syncWithGist(silent) {
  if (!app.syncConfig.gistId || !app.syncConfig.token) {
    if (!silent) {
      showToast('Add a Gist ID and token in Settings to sync');
      app.screen = 'settings';
      renderHook();
    }
    return;
  }
  if (app.syncInFlight) {
    app.syncPending = true;
    return;
  }
  app.syncInFlight = true;
  app.syncStatus = { mode: 'syncing', text: 'Syncing' };
  renderTopbarHook();
  try {
    const headers = {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${app.syncConfig.token}`,
      'Content-Type': 'application/json'
    };
    const getRes = await fetch(`https://api.github.com/gists/${encodeURIComponent(app.syncConfig.gistId)}`, { headers, cache: 'no-store' });
    if (!getRes.ok) throw new Error(`GET ${getRes.status}`);
    const gist = await getRes.json();
    const file = gist.files && gist.files[app.syncConfig.filename];
    let merged = app.state;
    if (file && file.content) {
      const remote = JSON.parse(file.content);
      merged = mergeRemoteData(app.state, remote);
    }
    app.state = merged;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(app.state)); } catch (e) {}

    const patchRes = await fetch(`https://api.github.com/gists/${encodeURIComponent(app.syncConfig.gistId)}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({
        files: {
          [app.syncConfig.filename]: { content: JSON.stringify(app.state, null, 2) }
        }
      })
    });
    if (!patchRes.ok) throw new Error(`PATCH ${patchRes.status}`);
    app.syncConfig.lastSyncedAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    saveSyncConfig();
    app.syncDirty = false;
    app.syncStatus = { mode: 'synced', text: `Synced ${app.syncConfig.lastSyncedAt}` };
    app.lastVisibilitySyncMs = Date.now();
    if (!silent) showToast('Synced with private GitHub Gist');
    renderHook();
  } catch (err) {
    app.syncDirty = true;
    app.syncStatus = { mode: 'error', text: 'Offline' };
    if (!silent) showToast(`Sync failed (${err.message || 'network'}) - working offline`);
    renderTopbarHook();
  } finally {
    app.syncInFlight = false;
    if (app.syncPending) {
      app.syncPending = false;
      setTimeout(() => syncWithGist(true), 250);
    }
  }
}
