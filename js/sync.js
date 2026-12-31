import {
  app,
  STORAGE_KEY,
  DEFAULT_SYNC_REPO,
  DEFAULT_SYNC_BRANCH,
  DEFAULT_SYNC_PATH,
  isSyncConfigured,
  sanitizeStatePayload,
  syncCategorySlots,
  saveSyncConfig,
  showToast,
  registerAutoSync
} from './store.js?v=15';

let syncTimer = null;
let renderHook = () => {};
let renderTopbarHook = () => {};

export function initSyncHooks({ render, renderTopbar }) {
  if (typeof render === 'function') renderHook = render;
  if (typeof renderTopbar === 'function') renderTopbarHook = renderTopbar;
  registerAutoSync(scheduleAutoSync);
}

export function scheduleAutoSync() {
  if (!isSyncConfigured(app.syncConfig)) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncRemote(true);
  }, 1200);
}

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function base64ToUtf8(b64) {
  const cleaned = String(b64 || '').replace(/\s+/g, '');
  const bin = atob(cleaned);
  const bytes = Uint8Array.from(bin, ch => ch.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function encodePairingPayload(cfgOrGistId, tokenArg, includeAiArg) {
  let obj;
  let includeAi = includeAiArg;
  if (typeof cfgOrGistId === 'object' && cfgOrGistId) {
    const c = cfgOrGistId;
    includeAi = tokenArg;
    if (c.mode === 'gist') {
      obj = { g: c.gistId, t: c.token };
    } else {
      obj = {
        m: 'repo',
        r: c.repo || DEFAULT_SYNC_REPO,
        b: c.branch || DEFAULT_SYNC_BRANCH,
        p: c.path || DEFAULT_SYNC_PATH,
        t: c.token
      };
    }
  } else {
    obj = { g: cfgOrGistId, t: tokenArg };
  }
  if (includeAi && app.aiConfig.apiKey) {
    obj.k = app.aiConfig.apiKey;
    if (app.aiConfig.model) {
      if (obj.m === 'repo') obj.model = app.aiConfig.model;
      else obj.m = app.aiConfig.model;
    }
  }
  const json = JSON.stringify(obj);
  return utf8ToBase64(json).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodePairingPayload(encoded) {
  try {
    const b64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64 + '==='.slice((b64.length + 3) % 4);
    const obj = JSON.parse(base64ToUtf8(pad));
    if (obj && obj.m === 'repo' && typeof obj.t === 'string' && obj.t.trim()) {
      return {
        mode: 'repo',
        repo: typeof obj.r === 'string' && obj.r.trim() ? obj.r.trim() : DEFAULT_SYNC_REPO,
        branch: typeof obj.b === 'string' && obj.b.trim() ? obj.b.trim() : DEFAULT_SYNC_BRANCH,
        path: typeof obj.p === 'string' && obj.p.trim() ? obj.p.trim() : DEFAULT_SYNC_PATH,
        token: obj.t.trim(),
        gistId: '',
        apiKey: typeof obj.k === 'string' ? obj.k.trim() : '',
        model: typeof obj.model === 'string' ? obj.model.trim() : ''
      };
    }
    if (obj && typeof obj.g === 'string' && obj.g.trim() && typeof obj.t === 'string' && obj.t.trim()) {
      return {
        mode: 'gist',
        gistId: obj.g.trim(),
        token: obj.t.trim(),
        repo: DEFAULT_SYNC_REPO,
        branch: DEFAULT_SYNC_BRANCH,
        path: DEFAULT_SYNC_PATH,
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
  const mergedBeans = syncCategorySlots(Array.from(beanMap.values()), mergedShots);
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

export async function syncRemote(silent) {
  if (app.syncConfig.mode === 'gist') return syncWithGist(silent);
  return syncWithRepo(silent);
}

async function readGitHubError(res, fallback) {
  try {
    const err = await res.json();
    if (err && err.message) return `${fallback} (${err.message})`;
  } catch (e) {}
  return fallback;
}

async function ensureRepoBranch(repo, branch, headers) {
  const refRes = await fetch(`https://api.github.com/repos/${repo}/git/ref/heads/${encodeURIComponent(branch)}`, { headers, cache: 'no-store' });
  if (refRes.ok) return;
  if (refRes.status !== 404) throw new Error(await readGitHubError(refRes, `REF ${refRes.status}`));
  const mainRes = await fetch(`https://api.github.com/repos/${repo}/git/ref/heads/main`, { headers, cache: 'no-store' });
  if (!mainRes.ok) throw new Error(await readGitHubError(mainRes, `MAIN ${mainRes.status}`));
  const mainData = await mainRes.json();
  const sha = mainData && mainData.object && mainData.object.sha;
  if (!sha) throw new Error('Missing main HEAD SHA');
  const createRes = await fetch(`https://api.github.com/repos/${repo}/git/refs`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ ref: `refs/heads/${branch}`, sha })
  });
  if (!createRes.ok && createRes.status !== 422) throw new Error(await readGitHubError(createRes, `BRANCH ${createRes.status}`));
}

export async function syncWithRepo(silent, isRetry) {
  if (!isSyncConfigured(app.syncConfig) || app.syncConfig.mode !== 'repo') {
    if (!silent) {
      showToast('Add a GitHub token in Settings to sync');
      app.screen = 'settings';
      renderHook();
    }
    return;
  }
  if (app.syncInFlight && !isRetry) {
    app.syncPending = true;
    return;
  }
  app.syncInFlight = true;
  app.syncStatus = { mode: 'syncing', text: 'Syncing' };
  renderTopbarHook();
  try {
    const repo = (app.syncConfig.repo || DEFAULT_SYNC_REPO).trim();
    const branch = (app.syncConfig.branch || DEFAULT_SYNC_BRANCH).trim();
    const path = (app.syncConfig.path || DEFAULT_SYNC_PATH).trim().replace(/^\/+/, '');
    const headers = {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${app.syncConfig.token.trim()}`,
      'Content-Type': 'application/json'
    };
    const encodedPath = path.split('/').map(encodeURIComponent).join('/');
    const url = `https://api.github.com/repos/${repo}/contents/${encodedPath}`;

    let fileSha = null;
    let merged = app.state;
    const getRes = await fetch(`${url}?ref=${encodeURIComponent(branch)}`, { headers, cache: 'no-store' });
    if (getRes.ok) {
      const fileObj = await getRes.json();
      fileSha = fileObj.sha || null;
      if (fileObj && fileObj.content) {
        const remote = JSON.parse(base64ToUtf8(fileObj.content));
        merged = mergeRemoteData(app.state, remote);
      }
    } else if (getRes.status !== 404) {
      throw new Error(await readGitHubError(getRes, `GET ${getRes.status}`));
    }

    app.state = merged;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(app.state)); } catch (e) {}

    const body = {
      message: 'chore(data): sync espresso bar state',
      content: utf8ToBase64(JSON.stringify(app.state, null, 2)),
      branch
    };
    if (fileSha) body.sha = fileSha;

    let putRes = await fetch(url, {
      method: 'PUT',
      headers,
      body: JSON.stringify(body)
    });
    if ((putRes.status === 404 || putRes.status === 422) && !isRetry) {
      await ensureRepoBranch(repo, branch, headers);
      putRes = await fetch(url, {
        method: 'PUT',
        headers,
        body: JSON.stringify(body)
      });
    }
    if (putRes.status === 409 && !isRetry) {
      return await syncWithRepo(silent, true);
    }
    if (!putRes.ok) throw new Error(await readGitHubError(putRes, `PUT ${putRes.status}`));

    app.syncConfig.lastSyncedAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    saveSyncConfig();
    app.syncDirty = false;
    app.syncStatus = { mode: 'synced', text: `Synced ${app.syncConfig.lastSyncedAt}` };
    app.lastVisibilitySyncMs = Date.now();
    if (!silent) showToast(`Synced with ${repo} (${branch})`);
    renderHook();
  } catch (err) {
    app.syncDirty = true;
    app.syncStatus = { mode: 'error', text: 'Offline' };
    if (!silent) showToast(`Sync failed (${err.message || 'network'}) - working offline`);
    renderTopbarHook();
  } finally {
    if (!isRetry) {
      app.syncInFlight = false;
      if (app.syncPending) {
        app.syncPending = false;
        setTimeout(() => syncRemote(true), 250);
      }
    }
  }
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
      setTimeout(() => syncRemote(true), 250);
    }
  }
}
