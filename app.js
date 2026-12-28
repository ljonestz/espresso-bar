(function () {
  'use strict';

  const I = window.EspressoIcons;
  const D = window.EspressoData;
  const T = window.EspressoTips;
  const AI = window.EspressoAI;

  const STORAGE_KEY = 'espresso_bar_state_v1';
  const SYNC_CONFIG_KEY = 'espresso_bar_sync_v1';

  let state = loadState();
  let syncConfig = loadSyncConfig();
  let aiConfig = AI.loadConfig();
  let aiKeyStatus = { mode: aiConfig.apiKey ? 'ok' : 'idle', text: aiConfig.apiKey ? (aiConfig.model || 'Key saved') : 'Not configured' };
  let syncStatus = { mode: syncConfig.gistId && syncConfig.token ? 'idle' : 'local', text: syncConfig.gistId ? 'Ready' : 'Local' };

  let screen = 'bar';
  let heroOverrideId = '';
  let loggingBeanId = null;
  let logDraft = null;
  let showAdjust = false;
  let showBagMore = false;
  let historyFilter = 'all';
  let timerInterval = null;
  let timerRunning = false;
  let timerElapsedMs = 0;
  let pendingCoach = null;
  let toastTimer = null;
  let syncTimer = null;
  let syncInFlight = false;
  let syncPending = false;
  let syncDirty = false;
  let lastVisibilitySyncMs = 0;
  let wakeLockRef = null;
  let idleTimer = null;
  let standbyClockInterval = null;
  let pendingPairingPayload = null;
  let aiAbortController = null;

  let bagDraft = createEmptyBagDraft();
  let bagScanState = createEmptyBagScanState();
  let aiKeyDraft = aiConfig.apiKey || '';
  let aiKeyError = '';
  let syncGistDraft = syncConfig.gistId || '';
  let syncTokenDraft = syncConfig.token || '';
  let aiChat = { open: false, beanId: '', threadsByBean: {}, loading: false, streamingText: '', pendingShotByBean: {}, error: '', lastFailedPrompt: '' };
  let tipModalOpen = false;

  window.__espressoHasDraft = function () {
    return screen === 'log' || screen === 'newbag' || Boolean(aiChat && aiChat.open);
  };
  const AI_STARTER_CHIPS_BEAN = ['Runs too fast', 'Tastes sour', 'Bitter / woody finish', 'Dial for milk'];
  const AI_STARTER_CHIPS_ALL = ['Compare my active beans', 'Decaf dial-in tips', 'Which bean for milk?', 'Why do thawed beans speed up?'];

  function createEmptyBagScanState() {
    return {
      photos: [null, null],
      scanning: false,
      compressingSlot: -1,
      scanned: false,
      roastDateMissing: false,
      error: '',
      tastingNotes: '',
      rationale: '',
      scanToken: 0
    };
  }

  function aiThreadKey(beanId) {
    return beanId || '__all__';
  }

  function getAiMessages(beanId) {
    const k = aiThreadKey(beanId);
    if (!Array.isArray(aiChat.threadsByBean[k])) aiChat.threadsByBean[k] = [];
    return aiChat.threadsByBean[k];
  }

  function setAiMessages(beanId, arr) {
    aiChat.threadsByBean[aiThreadKey(beanId)] = arr;
  }

  function createEmptyBagDraft() {
    const todayIso = new Date().toISOString().slice(0, 10);
    return {
      name: '',
      subtitle: '',
      roast: 'Med',
      decaf: false,
      process: 'Washed',
      density: 'Standard',
      roastDate: todayIso,
      storage: 'thawed',
      frozen: true,
      restedBeforeFreeze: 4,
      thawedDate: todayIso,
      targetSlot: 1,
      notes: '',
      overrideGrind: null,
      overrideTemp: null,
      overrideStrength: null,
      overrideYieldMin: null,
      overrideYieldMax: null,
      overrideTimeMin: null,
      overrideTimeMax: null,
      overrideManualStop: null
    };
  }

  function sanitizeBean(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 80) : '';
    if (!id) return null;
    const storage = D.beanStorageMode(raw);
    const slotNum = Number(raw.slot);
    const slot = Number.isFinite(slotNum) && slotNum >= 1 && slotNum <= 3 ? Math.round(slotNum) : 0;
    const temp = D.TEMPS.includes(raw.temp) ? raw.temp : 'Med';
    const roast = D.ROASTS.includes(raw.roast) ? raw.roast : 'Med';
    const process = D.PROCESSES.includes(raw.process) ? raw.process : 'Washed';
    const yMin = D.clamp(Math.round(Number(raw.targetYieldMin) || 34), 15, 70);
    const yMax = D.clamp(Math.round(Number(raw.targetYieldMax) || Math.max(yMin, 38)), yMin, 70);
    const tMin = D.clamp(Math.round(Number(raw.targetTimeMin) || 25), 5, 70);
    const tMax = D.clamp(Math.round(Number(raw.targetTimeMax) || Math.max(tMin, 29)), tMin, 70);
    return {
      ...raw,
      id,
      name: String(raw.name || 'Unnamed bag').slice(0, 80),
      subtitle: String(raw.subtitle || '').slice(0, 80),
      roast,
      process,
      decaf: Boolean(raw.decaf),
      density: raw.density === 'High-Alt' ? 'High-Alt' : 'Standard',
      storage,
      frozen: storage !== 'fresh',
      restedBeforeFreeze: D.clamp(Math.round(Number(raw.restedBeforeFreeze) || 0), 0, 120),
      slot,
      grind: D.clamp(Math.round(Number(raw.grind) || 10), 1, 25),
      temp,
      strength: D.clamp(Math.round(Number(raw.strength) || 3), 1, 3),
      dose: D.clamp(Math.round((Number(raw.dose) || 18) * 2) / 2, 14, 24),
      targetYieldMin: yMin,
      targetYieldMax: yMax,
      targetTimeMin: tMin,
      targetTimeMax: tMax,
      manualStop: Boolean(raw.manualStop),
      notes: String(raw.notes || '').slice(0, 500),
      coachCue: String(raw.coachCue || '').slice(0, 240)
    };
  }

  function sanitizeShot(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 80) : '';
    const beanId = typeof raw.beanId === 'string' && raw.beanId.trim() ? raw.beanId.trim().slice(0, 80) : '';
    if (!id || !beanId) return null;
    return {
      ...raw,
      id,
      beanId,
      beanName: String(raw.beanName || '').slice(0, 80),
      grind: D.clamp(Math.round(Number(raw.grind) || 10), 1, 25),
      temp: D.TEMPS.includes(raw.temp) ? raw.temp : 'Med',
      strength: D.clamp(Math.round(Number(raw.strength) || 3), 1, 3),
      dose: D.clamp(Math.round((Number(raw.dose) || 18) * 2) / 2, 14, 24),
      yieldG: D.clamp(Math.round(Number(raw.yieldG) || 36), 10, 100),
      timeS: D.clamp(Math.round(Number(raw.timeS) || 27), 5, 70),
      tasteLevel: D.clamp(Math.round(Number(raw.tasteLevel) || 3), 1, 5),
      verdict: D.clamp(Math.round(Number(raw.verdict) || 3), 1, 5),
      tags: Array.isArray(raw.tags) ? raw.tags.map(t => String(t).slice(0, 32)).slice(0, 10) : [],
      at: String(raw.at || '').slice(0, 32),
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt.slice(0, 40) : '',
      advice: String(raw.advice || '').slice(0, 300)
    };
  }

  function sanitizeStatePayload(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.beans) || !Array.isArray(raw.shots)) return null;
    const beans = raw.beans.map(sanitizeBean).filter(Boolean);
    const shots = raw.shots.map(sanitizeShot).filter(Boolean);
    return {
      ...D.cloneSeedState(),
      ...raw,
      theme: raw.theme === 'dark' ? 'dark' : 'light',
      defaultDose: D.clamp(Math.round((Number(raw.defaultDose) || 18) * 2) / 2, 14, 24),
      idleMinutes: [0, 5, 10, 15, 30].includes(Number(raw.idleMinutes)) ? Number(raw.idleMinutes) : 10,
      soundHaptics: raw.soundHaptics !== false,
      todOverride: raw.todOverride && D.TOD_META[raw.todOverride] ? raw.todOverride : '',
      beans,
      shots
    };
  }

  function enforceUniqueSlots(beans) {
    const out = beans.map(b => ({ ...b }));
    for (let slot = 1; slot <= 3; slot++) {
      const matches = out.filter(b => b.slot === slot);
      if (matches.length <= 1) continue;
      matches.sort((a, b) => (Date.parse(b.updatedAt || 0) || 0) - (Date.parse(a.updatedAt || 0) || 0));
      for (let i = 1; i < matches.length; i++) {
        matches[i].slot = 0;
      }
    }
    return out;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = sanitizeStatePayload(JSON.parse(raw));
        if (parsed && parsed.beans.length > 0) {
          parsed.beans = enforceUniqueSlots(parsed.beans);
          return parsed;
        }
      }
    } catch (e) {}
    return D.cloneSeedState();
  }

  function saveState() {
    state.updatedAt = new Date().toISOString();
    syncDirty = true;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      showToast('Warning: device storage is full; export a JSON backup');
    }
    scheduleAutoSync();
  }

  function scheduleAutoSync() {
    if (!syncConfig.gistId || !syncConfig.token) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      syncWithGist(true);
    }, 1200);
  }

  function encodePairingPayload(gistId, token, includeAi) {
    const obj = { g: gistId, t: token };
    if (includeAi && aiConfig.apiKey) {
      obj.k = aiConfig.apiKey;
      if (aiConfig.model) obj.m = aiConfig.model;
    }
    const json = JSON.stringify(obj);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    bytes.forEach(b => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function decodePairingPayload(encoded) {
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

  function checkPairingHash() {
    try {
      const h = location.hash || '';
      if (!h.startsWith('#pair=')) return false;
      const decoded = decodePairingPayload(h.slice(6));
      history.replaceState(null, '', location.pathname + location.search);
      if (!decoded) return false;
      pendingPairingPayload = decoded;
      return true;
    } catch (e) {}
    return false;
  }

  function openPairingConfirmModal() {
    if (!pendingPairingPayload) return;
    const p = pendingPairingPayload;
    const maskedGist = p.gistId.length > 10 ? `${p.gistId.slice(0, 6)}...${p.gistId.slice(-4)}` : p.gistId;
    showModal(`
      <div class="modal-card">
        <div class="modal-head">
          <div>
            <div style="font-size:11px;color:var(--slate);font-weight:600;">Device pairing request</div>
            <div style="font-size:16px;font-weight:600;">Pair to Gist ${esc(maskedGist)}?</div>
          </div>
          <button class="btn sm" onclick="window.__app.cancelPairing()">Cancel</button>
        </div>
        <p style="font-size:12.5px;color:var(--slate);line-height:1.45;">
          Confirming will replace your current GitHub Gist sync settings on this device${p.apiKey ? ' and save the included Gemini API key' : ''}, then sync immediately.
        </p>
        <p style="font-size:11px;color:var(--muted);line-height:1.35;">
          Only confirm if you generated this pairing link yourself.
        </p>
        <div style="display:flex;justify-content:flex-end;gap:8px;">
          <button class="btn sm" onclick="window.__app.cancelPairing()">Cancel</button>
          <button class="btn sm primary" onclick="window.__app.confirmPairing()">Confirm &amp; Sync</button>
        </div>
      </div>
    `);
  }

  async function requestWakeLock() {
    if (!('wakeLock' in navigator)) return;
    try {
      wakeLockRef = await navigator.wakeLock.request('screen');
      wakeLockRef.addEventListener('release', () => { wakeLockRef = null; });
    } catch (e) {}
  }

  function loadSyncConfig() {
    try {
      const raw = localStorage.getItem(SYNC_CONFIG_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return { gistId: '', token: '', filename: 'espresso-bar-data.json', lastSyncedAt: '' };
  }

  function saveSyncConfig() {
    try {
      localStorage.setItem(SYNC_CONFIG_KEY, JSON.stringify(syncConfig));
    } catch (e) {}
  }

  function showToast(msg) {
    const el = document.getElementById('toastBanner');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2400);
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  let audioCtx = null;
  function ensureAudio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  }

  /**
   * S1 Watch Crown crisp mechanical detent sound + vibration/haptics.
   * Android Chrome (LG G6) vibrates on every drag tick & tap via navigator.vibrate.
   * iOS 17.4+ Safari (iPhone 17) triggers Taptic switch bridge on tap nudges.
   */
  function triggerTickHaptic(isMajor, allowIosSwitch) {
    if (navigator.vibrate) {
      try { navigator.vibrate(isMajor ? 16 : 10); } catch (e) {}
    }
    if (allowIosSwitch) {
      try {
        const lbl = document.getElementById('iosHapticLabel');
        if (lbl) lbl.click();
      } catch (e) {}
    }
    if (!state.soundHaptics) return;
    try {
      const ctx = ensureAudio();
      if (!ctx) return;
      const now = ctx.currentTime;
      const accent = isMajor ? 1.3 : 1.0;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(isMajor ? 2400 : 2100, now);
      osc.frequency.exponentialRampToValueAtTime(620, now + 0.011);
      gain.gain.setValueAtTime(0.08 * accent, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.013);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.015);
    } catch (e) {}
  }

  function currentTodKey() {
    if (state.todOverride && D.TOD_META[state.todOverride]) return state.todOverride;
    const h = new Date().getHours();
    if (h < 13) return 'morning';
    if (h < 16) return 'afternoon';
    return 'evening';
  }

  function cycleTod() {
    const order = ['auto', 'morning', 'afternoon', 'evening'];
    const cur = state.todOverride || 'auto';
    const next = order[(order.indexOf(cur) + 1) % order.length];
    state.todOverride = next === 'auto' ? '' : next;
    heroOverrideId = '';
    saveState();
    render();
    showToast(state.todOverride ? `Previewing ${D.TOD_META[state.todOverride].label}` : 'Time-of-day set to Auto');
  }

  function activeBeans() {
    return state.beans.filter(b => b.slot > 0).sort((a, b) => a.slot - b.slot);
  }

  function shelfBeans() {
    return state.beans.filter(b => !b.slot || b.slot === 0);
  }

  function todBean() {
    const act = activeBeans();
    if (heroOverrideId) {
      const overridden = act.find(b => b.id === heroOverrideId);
      if (overridden) return overridden;
      heroOverrideId = '';
    }
    const targetSlot = D.TOD_META[currentTodKey()].slot;
    return act.find(b => b.slot === targetSlot) || act[0];
  }

  function beanAgeText(bean) {
    const mode = D.beanStorageMode(bean);
    const age = D.effectiveAge(bean);
    if (mode === 'frozen_dosing') return `Frozen · ${age} d`;
    if (mode === 'thawed') return `Thawed · ${age} d`;
    return `${age} d`;
  }

  function findBean(id) {
    return state.beans.find(b => b.id === id);
  }

  function tempPillHtml(temp, sizeClass) {
    const t = temp || 'Med';
    const cls = t.toLowerCase();
    const icoSize = sizeClass === 'hero' ? 16 : (sizeClass === 'compact' ? 13 : 14);
    return `<span class="temp-pill temp-${cls} ${sizeClass || ''}">${I.tempIcon(t, icoSize)}<span>${esc(t)} temp</span></span>`;
  }

  function mergeRemoteData(localData, remoteDataRaw) {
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

  async function syncWithGist(silent) {
    if (!syncConfig.gistId || !syncConfig.token) {
      if (!silent) {
        showToast('Add a Gist ID and token in Settings to sync');
        screen = 'settings';
        render();
      }
      return;
    }
    if (syncInFlight) {
      syncPending = true;
      return;
    }
    syncInFlight = true;
    syncStatus = { mode: 'syncing', text: 'Syncing' };
    renderTopbar();
    try {
      const headers = {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${syncConfig.token}`,
        'Content-Type': 'application/json'
      };
      const getRes = await fetch(`https://api.github.com/gists/${encodeURIComponent(syncConfig.gistId)}`, { headers, cache: 'no-store' });
      if (!getRes.ok) throw new Error(`GET ${getRes.status}`);
      const gist = await getRes.json();
      const file = gist.files && gist.files[syncConfig.filename];
      let merged = state;
      if (file && file.content) {
        const remote = JSON.parse(file.content);
        merged = mergeRemoteData(state, remote);
      }
      state = merged;
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}

      const patchRes = await fetch(`https://api.github.com/gists/${encodeURIComponent(syncConfig.gistId)}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          files: {
            [syncConfig.filename]: { content: JSON.stringify(state, null, 2) }
          }
        })
      });
      if (!patchRes.ok) throw new Error(`PATCH ${patchRes.status}`);
      syncConfig.lastSyncedAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      saveSyncConfig();
      syncDirty = false;
      syncStatus = { mode: 'synced', text: `Synced ${syncConfig.lastSyncedAt}` };
      lastVisibilitySyncMs = Date.now();
      if (!silent) showToast('Synced with private GitHub Gist');
      render();
    } catch (err) {
      syncDirty = true;
      syncStatus = { mode: 'error', text: 'Offline' };
      if (!silent) showToast(`Sync failed (${err.message || 'network'}) - working offline`);
      renderTopbar();
    } finally {
      syncInFlight = false;
      if (syncPending) {
        syncPending = false;
        setTimeout(() => syncWithGist(true), 250);
      }
    }
  }

  function renderTopbar() {
    const todKey = currentTodKey();
    const todMeta = D.TOD_META[todKey];
    const todLabel = state.todOverride ? todMeta.label : `Auto: ${todMeta.label}`;
    const shelfCount = shelfBeans().length;

    const top = document.getElementById('appTopbar');
    top.innerHTML = `
      <div class="brand-group">
        <button class="brand-mark-btn" onclick="window.__app.go('bar')" title="On bar">
          ${I.brandMark(20)}
          <span class="brand-name">L's Espresso Bar</span>
        </button>
        <button class="tod-pill" onclick="window.__app.cycleTod()" title="Click to cycle time-of-day preview">
          ${I.todIcon(todMeta.slot, 12)}
          <span>${esc(todLabel)}</span>
        </button>
      </div>
      <div class="topbar-nav">
        <button class="nav-btn desktop-only ask-topbar-btn" onclick="window.__app.openAiChat()" title="Ask Barista AI">
          ${I.uiIcon('sparkle', 14)}<span>Ask AI</span>
        </button>
        <button class="nav-btn accent desktop-only ${screen === 'newbag' ? 'active' : ''}" onclick="window.__app.go('newbag')">
          ${I.uiIcon('plus', 14)}<span>New bag</span>
        </button>
        <button class="nav-btn desktop-only ${screen === 'shelf' ? 'active' : ''}" onclick="window.__app.go('shelf')">
          ${I.uiIcon('layers', 14)}<span>Shelf (${shelfCount})</span>
        </button>
        <button class="nav-btn desktop-only ${screen === 'history' ? 'active' : ''}" onclick="window.__app.openHistory('all')" title="Shot history">
          ${I.uiIcon('clock', 14)}<span>History</span>
        </button>
        <button class="nav-btn desktop-only ${screen === 'standby' ? 'active' : ''}" onclick="window.__app.go('standby')">
          ${I.uiIcon('moon', 14)}<span>Standby</span>
        </button>
        <button class="sync-pill" onclick="window.__app.syncNow(false)" title="Cloud sync: ${esc(syncStatus.text)}">
          ${I.cloudIcon(13)}
          <span class="sync-dot ${syncStatus.mode}"></span>
          <span class="sync-text">${esc(syncStatus.text)}</span>
        </button>
        <button class="nav-btn icon-only ${screen === 'settings' || screen === 'history' ? 'active' : ''}" onclick="window.__app.go('settings')" title="Settings">
          ${I.uiIcon('sliders', 15)}
        </button>
      </div>
    `;

    const tab = document.getElementById('mobileTabbar');
    tab.innerHTML = `
      <button class="tab-btn ${screen === 'bar' || screen === 'log' ? 'active' : ''}" onclick="window.__app.go('bar')">
        ${I.uiIcon('bar', 19)}<span>On bar</span>
      </button>
      <button class="tab-btn ${screen === 'newbag' ? 'active' : ''}" onclick="window.__app.go('newbag')">
        ${I.uiIcon('plus', 19)}<span>New bag</span>
      </button>
      <button class="tab-btn ${screen === 'shelf' ? 'active' : ''}" onclick="window.__app.go('shelf')">
        ${I.uiIcon('layers', 19)}<span>Shelf</span>
      </button>
      <button class="tab-btn ${screen === 'standby' ? 'active' : ''}" onclick="window.__app.go('standby')">
        ${I.uiIcon('moon', 19)}<span>Standby</span>
      </button>
    `;
  }

  function renderBar() {
    const beans = activeBeans();
    const hero = todBean();
    if (!hero) {
      return `<div style="padding:32px;text-align:center;color:var(--slate);">No active beans on bar. Tap New bag to add one.</div>`;
    }
    const others = beans.filter(b => b.id !== hero.id);
    const lastBean = findBean(state.lastPulledBeanId);
    const slotNames = { 1: 'Morning', 2: 'Afternoon', 3: 'Evening' };

    const heroAgeLabel = beanAgeText(hero);
    const ghostGrind = lastBean && lastBean.id !== hero.id ? Number(lastBean.grind) : null;
    const grindChanged = ghostGrind != null && ghostGrind !== Number(hero.grind);
    const needsPurge = grindChanged && Math.abs(ghostGrind - Number(hero.grind)) >= 3;
    const recentHeroShots = state.shots.filter(s => s.beanId === hero.id).slice(0, 3);
    const dailyTip = T.currentTipForBean(hero);

    return `
      <div class="bar-layout">
        <article class="hero-card" style="--active-slot: ${hero.slot === 3 ? 'var(--hero-slot-3)' : `var(--slot-${hero.slot})`};">
          <div style="display:flex;flex-direction:column;gap:6px;">
            <div class="hero-kicker-row">
              <span class="hero-kicker"><span class="live-dot"></span>${heroOverrideId ? 'Selected' : 'Up next'} &middot; ${slotNames[hero.slot]}</span>
              ${I.roastPips(hero.roast)}
            </div>
            <div class="hero-title-row">
              <button type="button" class="hero-id" onclick="window.__app.editBean('${esc(hero.id)}')" title="Tap to edit recipe or swap">
                <div class="hero-name">${esc(hero.name)}</div>
                <div class="hero-sub num">
                  <span>${esc(hero.roast)}${hero.subtitle ? ' · ' + esc(hero.subtitle) : ''} · ${esc(heroAgeLabel)}</span>
                  ${hero.decaf ? `<span class="decaf-stamp">Decaf</span>` : ''}
                </div>
              </button>
              <div class="hero-actions">
                <button class="ask-hero-btn" onclick="window.__app.openAiChat('${esc(hero.id)}')" title="Troubleshoot with Barista AI">
                  ${I.uiIcon('sparkle', 13)}<span>Ask AI</span>
                </button>
                <button class="edit-hero-btn" onclick="window.__app.editBean('${esc(hero.id)}')" title="Edit bean settings" aria-label="Edit bean settings">
                  ${I.uiIcon('edit', 14)}
                </button>
              </div>
            </div>
          </div>

          <div class="hero-module">
            <div class="hero-mod-top">
              <div class="radial-dial-wrap">
                ${I.radialDialSvg(hero.grind, ghostGrind)}
                <span class="dial-micro">DIAL</span>
                <span class="dial-big num">${hero.grind}</span>
                ${grindChanged ? `<span class="dial-delta num">${ghostGrind} &rarr; ${hero.grind}</span>` : ''}
              </div>
              <div class="hero-spec-stack">
                ${tempPillHtml(hero.temp, 'hero')}
                <span class="strength-pill">${I.strengthBars(hero.strength, false, 14)}<span>${D.strengthLabel(hero.strength)} strength</span></span>
                ${needsPurge ? `<span class="purge-chip">Purge ~2 g</span>` : ''}
              </div>
            </div>
            <div class="hero-mod-strip num">
              <div class="mod-cell">
                <span class="mod-lbl">OUT ${hero.manualStop ? `<span class="manual-stop-badge">MANUAL STOP</span>` : ''}</span>
                <span class="mod-val">${D.formatYieldTarget(hero)}</span>
              </div>
              <div class="mod-cell">
                <span class="mod-lbl">FIRST-DROP TIME</span>
                <span class="mod-val">${D.formatTimeTarget(hero)}</span>
              </div>
            </div>
          </div>

          ${hero.coachCue ? `<div class="hero-cue-strip">${esc(hero.coachCue)}</div>` : ''}

          ${recentHeroShots.length > 0 ? `
            <button type="button" class="hero-recent-strip num" onclick="window.__app.openHistory('${esc(hero.id)}')" title="View shot history">
              ${recentHeroShots.map(s => {
                const ratio = D.calcRatio(s.yieldG, s.dose || hero.dose);
                const flow = D.calcFlowRate(s.yieldG, s.timeS);
                return `<span class="recent-shot-item v${s.verdict}">#${s.grind} ${s.yieldG}g/${s.timeS}s${ratio ? ' ' + ratio : ''}${flow != null ? ' ' + flow.toFixed(1) + 'g/s' : ''}</span>`;
              }).join('<span class="recent-sep">&rsaquo;</span>')}
            </button>
          ` : ''}

          <button class="btn primary full hero-cta" onclick="window.__app.openLogger('${esc(hero.id)}')">
            ${I.uiIcon('timer', 15)}
            <span>Log shot</span>
          </button>

          <div class="hero-tip-footer">
            <button class="hero-tip-text" type="button" onclick="window.__app.openTipModal()" title="Read full note">
              <span class="tip-tag">${esc(T.tipCategory(dailyTip))}</span><strong>${esc(dailyTip.topic)}:</strong> ${esc(dailyTip.text)}
            </button>
            <button class="tip-next" onclick="window.__app.nextTip()" title="Show another tip">Next &rarr;</button>
          </div>
        </article>

        <section class="rail-stack">
          <div class="section-divider-lbl">Other slots today</div>
          ${others.map(b => {
            const changes = D.computeSwitchChanges(lastBean, b);
            const isDialed = b.lastShot && b.lastShot.verdict === 5;
            const bAgeText = beanAgeText(b);
            return `
              <article class="rail-card" style="--slot-color: var(--slot-${b.slot});">
                <div class="rail-top">
                  <button type="button" class="rail-id" onclick="window.__app.promoteHero('${esc(b.id)}')" title="Tap to focus this bean in hero view">
                    <div class="rail-kicker">${slotNames[b.slot]}</div>
                    <div class="rail-name">${esc(b.name)}</div>
                    <div class="rail-sub num">
                      <span>${esc(b.roast)} · ${esc(bAgeText)}</span>
                      ${b.decaf ? `<span class="decaf-stamp">Decaf</span>` : ''}
                      ${I.roastPips(b.roast)}
                    </div>
                  </button>
                  <div class="rail-right-col">
                    <button type="button" class="rail-edit-btn" onclick="window.__app.editBean('${esc(b.id)}')" title="Edit ${esc(b.name)}" aria-label="Edit ${esc(b.name)}">
                      ${I.uiIcon('edit', 12)}
                    </button>
                    <div class="rail-dial-box">
                      <span class="rail-dial-lbl">DIAL</span>
                      <span class="rail-dial-num num">${b.grind}</span>
                    </div>
                  </div>
                </div>

                <div class="rail-meta">
                  ${tempPillHtml(b.temp, 'compact')}
                  <span><strong>${D.formatYieldTarget(b)}</strong></span>
                  ${b.manualStop ? `<span class="manual-stop-badge compact">MANUAL</span>` : ''}
                  <span>&middot;</span>
                  <span><strong>${D.formatTimeTarget(b)}</strong></span>
                </div>

                <div class="rail-bottom">
                  ${changes.length > 0
                    ? `<span class="diff-chip">${esc(changes.map(c => c.text).join(' · '))}</span>`
                    : `<span class="dialed-chip">${isDialed ? 'Locked in 5/5' : 'Current dial'}</span>`}
                  <button class="btn rail-cta" onclick="window.__app.openLogger('${esc(b.id)}')">Log shot</button>
                </div>
              </article>
            `;
          }).join('')}
        </section>
      </div>
    `;
  }

  function renderWheelHtml(field, min, max, val, unit, labelText, labelExtra) {
    const stepPx = 19;
    const offset = -((val - min) * stepPx + 9.5);
    let ticks = '';
    for (let v = min; v <= max; v++) {
      const isMajor = v % 5 === 0;
      const isActive = v === val;
      ticks += `
        <div class="wheel-tick ${isMajor ? 'major' : ''} ${isActive ? 'active' : ''}" data-wval="${v}">
          ${(isMajor || isActive) ? `<span class="tick-num num">${v}</span>` : ''}
          <span class="tick-bar"></span>
        </div>
      `;
    }
    return `
      <div class="wheel-block">
        <div class="wheel-head">
          <div class="wheel-head-left">
            <span class="field-label">${labelText}</span>
            ${labelExtra || ''}
          </div>
          <span class="wheel-readout num" id="readout-${field}">${val}<span>${unit}</span></span>
        </div>
        <div class="wheel-shell">
          <button class="wheel-nudge" onclick="window.__app.stepLog('${field}', -1)">&minus;</button>
          <div class="wheel-viewport" data-wheel="${field}" data-min="${min}" data-max="${max}" data-val="${val}" data-unit="${unit}">
            <div class="wheel-center-zone"></div>
            <div class="wheel-needle"></div>
            <div class="wheel-strip" style="transform:translateX(${offset}px)">${ticks}</div>
          </div>
          <button class="wheel-nudge" onclick="window.__app.stepLog('${field}', 1)">+</button>
        </div>
      </div>
    `;
  }

  function formatLiveTelemetry(d) {
    if (!d) return '';
    const ratio = D.calcRatio(d.yieldG, d.dose);
    const flow = D.calcFlowRate(d.yieldG, d.timeS);
    return `${ratio || '1:--'} &middot; ${flow != null ? flow.toFixed(2) + ' g/s' : '-- g/s'} post-drip`;
  }

  function updateLiveTelemetry() {
    const el = document.getElementById('liveTelemetryPill');
    if (el && logDraft) el.innerHTML = formatLiveTelemetry(logDraft);
  }

  function updateWheelVisual(field, v) {
    const vp = document.querySelector(`.wheel-viewport[data-wheel="${field}"]`);
    if (!vp) return;
    const min = Number(vp.dataset.min);
    const stepPx = 19;
    const strip = vp.querySelector('.wheel-strip');
    if (!strip) return;
    vp.dataset.val = String(v);
    const offset = -((v - min) * stepPx + 9.5);
    strip.style.transform = `translateX(${offset}px)`;
    const rd = document.getElementById('readout-' + field);
    if (rd) rd.innerHTML = v + '<span>' + vp.dataset.unit + '</span>';
    strip.querySelectorAll('.wheel-tick').forEach(t => {
      const tv = Number(t.dataset.wval);
      const act = tv === v;
      t.classList.toggle('active', act);
      const hasNum = t.querySelector('.tick-num');
      if (act && !hasNum) {
        const sp = document.createElement('span');
        sp.className = 'tick-num num';
        sp.textContent = tv;
        t.prepend(sp);
      } else if (!act && hasNum && tv % 5 !== 0) {
        hasNum.remove();
      }
    });
    updateLiveTelemetry();
  }

  function bindWheels() {
    const stepPx = 19;
    document.querySelectorAll('.wheel-viewport').forEach(vp => {
      const field = vp.dataset.wheel;
      const min = Number(vp.dataset.min);
      const max = Number(vp.dataset.max);
      const strip = vp.querySelector('.wheel-strip');
      let dragging = false;
      let startX = 0;
      let startVal = Number(vp.dataset.val);
      let moved = false;

      vp.onpointerdown = (e) => {
        ensureAudio();
        dragging = true;
        moved = false;
        startX = e.clientX;
        startVal = logDraft[field];
        strip.classList.add('dragging');
        vp.setPointerCapture(e.pointerId);
      };
      vp.onpointermove = (e) => {
        if (!dragging) return;
        const dx = e.clientX - startX;
        if (Math.abs(dx) > 3) moved = true;
        const nextV = D.clamp(Math.round(startVal - dx / stepPx), min, max);
        if (nextV !== logDraft[field]) {
          logDraft[field] = nextV;
          triggerTickHaptic(nextV % 5 === 0, false);
          updateWheelVisual(field, nextV);
        }
      };
      vp.onpointerup = (e) => {
        if (!dragging) return;
        dragging = false;
        strip.classList.remove('dragging');
        if (!moved) {
          const tick = e.target.closest('.wheel-tick');
          if (tick) {
            const tv = Number(tick.dataset.wval);
            if (tv !== logDraft[field]) {
              logDraft[field] = tv;
              triggerTickHaptic(tv % 5 === 0, true);
              updateWheelVisual(field, tv);
            }
          }
        }
      };
      vp.onwheel = (e) => {
        e.preventDefault();
        ensureAudio();
        const dir = (e.deltaY + e.deltaX) > 0 ? 1 : -1;
        const nextV = D.clamp(logDraft[field] + dir, min, max);
        if (nextV !== logDraft[field]) {
          logDraft[field] = nextV;
          triggerTickHaptic(nextV % 5 === 0, false);
          updateWheelVisual(field, nextV);
        }
      };
    });
  }

  function renderLogger() {
    const bean = findBean(loggingBeanId) || todBean();
    const d = logDraft;
    const timerBtnHtml = `
      <span class="timer-controls">
        <button id="timerBtn" class="timer-pill ${timerRunning ? 'running' : ''}" onclick="window.__app.toggleTimer()">
          ${I.uiIcon('timer', 12)}
          <span>${timerRunning ? 'Stop (' + (timerElapsedMs / 1000).toFixed(1) + 's)' : (timerElapsedMs > 0 ? 'Resume' : 'Timer')}</span>
        </button>
        ${!timerRunning && timerElapsedMs > 0 ? `<button class="timer-reset-btn" onclick="window.__app.resetTimer()" title="Reset timer">Reset</button>` : ''}
      </span>
    `;

    return `
      <div class="subscreen">
        <div class="sub-head">
          <div class="sub-head-left">
            <button class="back-btn" onclick="window.__app.go('bar')">${I.uiIcon('chevronLeft', 15)}<span>Bar</span></button>
            <span class="sub-title">${esc(bean.name)}</span>
          </div>
          <span class="sub-meta num">Target ${D.formatYieldTarget(bean)} &middot; ${D.formatTimeTarget(bean)} first-drop</span>
        </div>

        <div class="logger-grid">
          <div class="logger-left">
            ${renderWheelHtml('yieldG', 20, 65, d.yieldG, 'g', 'Yield out')}
            ${renderWheelHtml('timeS', 5, 70, d.timeS, 's', 'First-drop time', timerBtnHtml)}
            <div class="live-telemetry-pill num" id="liveTelemetryPill">${formatLiveTelemetry(d)}</div>

            <div class="inline-row">
              <span class="field-label">Grind dial</span>
              <div class="stepper-ctrl">
                <button class="step-btn" onclick="window.__app.stepLog('grind', -1)">&minus;</button>
                <span class="step-val num" id="logGrindVal">${d.grind}</span>
                <button class="step-btn" onclick="window.__app.stepLog('grind', 1)">+</button>
              </div>
            </div>

            <div class="params-strip">
              <div class="params-summary num">
                ${tempPillHtml(d.temp, 'compact')}
                ${I.strengthDots(d.strength, true)}
                <span>· ${Number(d.dose).toFixed(1)} g dose</span>
              </div>
              <button class="text-link" onclick="window.__app.toggleAdjust()">${showAdjust ? 'Close' : 'Adjust'}</button>
            </div>

            ${showAdjust ? `
              <div class="adjust-popover">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <span class="field-label">Brew parameters</span>
                  <button class="text-link" onclick="window.__app.toggleAdjust()">Done</button>
                </div>
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                  <div class="seg-group">
                    ${D.TEMPS.map(t => `<button class="${d.temp === t ? 'on' : ''}" onclick="window.__app.setLogField('temp','${t}')">${t}</button>`).join('')}
                  </div>
                  <div class="seg-group">
                    ${D.STRENGTH_LEVELS.map(s => `<button class="${d.strength === s.value ? 'on' : ''}" onclick="window.__app.setLogField('strength',${s.value})">${s.label}</button>`).join('')}
                  </div>
                </div>
                <div style="display:flex;align-items:center;justify-content:space-between;">
                  <span style="font-size:12px;color:var(--slate);">Dose</span>
                  <div class="seg-group">
                    <button onclick="window.__app.stepLog('dose', -0.5)">&minus;</button>
                    <span style="padding:5px 10px;font-size:12px;font-weight:600;" class="num" id="logDoseVal">${Number(d.dose).toFixed(1)} g</span>
                    <button onclick="window.__app.stepLog('dose', 0.5)">+</button>
                  </div>
                </div>
              </div>
            ` : ''}
          </div>

          <div class="logger-right">
            <div>
              <div class="field-label" style="margin-bottom:6px;">Taste</div>
              <div class="taste-grid">
                ${D.TASTE_LEVELS.map(t => `
                  <button class="taste-btn ${d.tasteLevel === t.id ? 'on' : ''}" onclick="window.__app.setLogField('tasteLevel', ${t.id})">
                    <span class="taste-dot" style="background:${t.dot};"></span>
                    <span>${t.label}</span>
                  </button>
                `).join('')}
              </div>
            </div>

            <div>
              <div class="field-label" style="margin-bottom:6px;">Verdict</div>
              <div class="verdict-grid">
                ${[1, 2, 3, 4, 5].map(v => `
                  <button class="v-btn num ${d.verdict === v ? 'on' : ''}" onclick="window.__app.setLogField('verdict', ${v})">
                    ${v}<span>${D.VERDICT_LABELS[v]}</span>
                  </button>
                `).join('')}
              </div>
            </div>

            <div class="tags-row">
              <span class="field-label" style="color:var(--muted);font-weight:500;">Notes</span>
              <div class="tag-list">
                ${D.SHOT_TAGS.map(tag => `
                  <button class="tag-chip ${d.tags.includes(tag) ? 'on' : ''}" onclick="window.__app.toggleTag('${tag}')">${tag}</button>
                `).join('')}
              </div>
            </div>

            <button class="btn primary full" onclick="window.__app.submitShot()">Save shot</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderNewBag() {
    const est = D.estimateNewBag(bagDraft, state.beans, state.defaultDose);
    const active = activeBeans();
    const hasPhoto = bagScanState.photos.some(Boolean);
    const aiFilled = bagScanState.scanned;
    const busy = bagScanState.scanning || bagScanState.compressingSlot >= 0;
    return `
      <div class="subscreen">
        <div class="sub-head">
          <div class="sub-head-left">
            <button class="back-btn" onclick="window.__app.go('bar')">${I.uiIcon('chevronLeft', 15)}<span>Bar</span></button>
            ${I.bagIcon(16)}
            <span class="sub-title">New bag</span>
          </div>
          <span class="sub-meta">Frozen default assumes 4 d rested before freeze</span>
        </div>

        <div class="two-col-body">
          <div class="logger-left bag-scroll-pane">
            <div class="bag-scan-card">
              <div class="bag-scan-head">
                <span class="field-label" style="display:inline-flex;align-items:center;gap:5px;">
                  ${I.uiIcon('camera', 13)}<span>Scan coffee bag</span>
                </span>
                ${AI.isConfigured(aiConfig)
                  ? `<span class="bag-scan-hint">Front + optional back</span>`
                  : `<button class="text-link" style="font-size:11px;" onclick="window.__app.go('settings')">Add free Gemini key</button>`}
              </div>
              <div class="bag-scan-row">
                ${[0, 1].map(idx => {
                  const p = bagScanState.photos[idx];
                  const isCompressing = bagScanState.compressingSlot === idx;
                  if (isCompressing) {
                    return `<div class="photo-slot compressing"><span>Compressing...</span></div>`;
                  }
                  if (p) {
                    return `
                      <div class="photo-slot filled">
                        <img src="${p.previewUrl}" alt="${idx === 0 ? 'Front label' : 'Back label'}">
                        <button class="photo-remove" type="button" onclick="window.__app.removeBagPhoto(${idx})" title="Remove photo" ${bagScanState.scanning ? 'disabled' : ''}>&times;</button>
                      </div>
                    `;
                  }
                  return `
                    <label class="photo-slot${bagScanState.scanning ? ' disabled' : ''}">
                      <input type="file" accept="image/*" style="display:none;" onchange="window.__app.pickBagPhoto(${idx}, this)" ${bagScanState.scanning ? 'disabled' : ''}>
                      ${I.uiIcon('camera', 15)}
                      <span>${idx === 0 ? 'Front label' : 'Back / date'}</span>
                    </label>
                  `;
                }).join('')}
                <button class="btn sm primary bag-scan-btn" onclick="window.__app.scanBagPhotos()" ${(!hasPhoto || busy) ? 'disabled' : ''}>
                  ${I.uiIcon('sparkle', 13)}
                  <span>${bagScanState.scanning ? 'Reading...' : (aiFilled ? 'Re-scan' : 'Scan bag')}</span>
                </button>
              </div>
              ${bagScanState.error ? `<div class="bag-scan-error">${esc(bagScanState.error)}</div>` : ''}
            </div>

            <div class="form-grid">
              <div class="field${aiFilled ? ' ai-filled' : ''}">
                <label>Bean name</label>
                <input placeholder="e.g. Boreal - Ethiopia" value="${esc(bagDraft.name)}" oninput="window.__app.setBag('name', this.value)">
              </div>
              <div class="field${aiFilled ? ' ai-filled' : ''}">
                <label>Origin / note</label>
                <input placeholder="e.g. Washed Light" value="${esc(bagDraft.subtitle)}" oninput="window.__app.setBag('subtitle', this.value)">
              </div>
              <div class="field full${aiFilled ? ' ai-filled' : ''}">
                <label>Roast and type</label>
                <div class="pill-row">
                  ${D.ROASTS.map(r => `<button class="pill-opt ${bagDraft.roast === r ? 'on' : ''}" onclick="window.__app.setBag('roast', '${r}')">${r}</button>`).join('')}
                  <button class="pill-opt ${bagDraft.decaf ? 'on' : ''}" onclick="window.__app.setBag('decaf', ${!bagDraft.decaf})">Decaf</button>
                </div>
              </div>
              <div class="field${aiFilled && !bagScanState.roastDateMissing ? ' ai-filled' : ''}">
                <label>Roast date${bagScanState.roastDateMissing ? ' (verify)' : ''}</label>
                <input type="date" value="${esc(bagDraft.roastDate)}" onchange="window.__app.setBag('roastDate', this.value)">
              </div>
              <div class="field">
                <label>Storage</label>
                <div class="pill-row">
                  <button class="pill-opt ${D.beanStorageMode(bagDraft) === 'fresh' ? 'on' : ''}" onclick="window.__app.setBagStorage('fresh')">Fresh</button>
                  <button class="pill-opt ${D.beanStorageMode(bagDraft) === 'thawed' ? 'on' : ''}" onclick="window.__app.setBagStorage('thawed')">Thawed</button>
                  <button class="pill-opt ${D.beanStorageMode(bagDraft) === 'frozen_dosing' ? 'on' : ''}" onclick="window.__app.setBagStorage('frozen_dosing')">Frozen</button>
                </div>
              </div>
              ${D.beanStorageMode(bagDraft) === 'thawed' ? `
                <div class="field">
                  <label>Thawed date</label>
                  <input type="date" value="${esc(bagDraft.thawedDate)}" onchange="window.__app.setBag('thawedDate', this.value)">
                </div>
              ` : ''}
              ${D.beanStorageMode(bagDraft) !== 'fresh' ? `
                <div class="field">
                  <label>Rested pre-freeze (d)</label>
                  <input type="number" min="0" max="60" value="${Number(bagDraft.restedBeforeFreeze) || 0}" onchange="window.__app.setBag('restedBeforeFreeze', Math.max(0, Number(this.value) || 0))">
                </div>
              ` : ''}
              <div class="field ${D.beanStorageMode(bagDraft) === 'fresh' ? 'full' : ''}">
                <label>Assign to</label>
                <select onchange="window.__app.setBag('targetSlot', Number(this.value))">
                  ${active.map(a => `<option value="${a.slot}" ${bagDraft.targetSlot === a.slot ? 'selected' : ''}>Slot ${a.slot} (replaces ${esc(a.name)})</option>`).join('')}
                  <option value="0" ${bagDraft.targetSlot === 0 ? 'selected' : ''}>Save to shelf</option>
                </select>
              </div>
              <div class="field full${aiFilled && bagDraft.notes ? ' ai-filled' : ''}">
                <label>Notes &amp; dial-in tip</label>
                <input placeholder="Tasting notes or dial-in reminder" value="${esc(bagDraft.notes)}" oninput="window.__app.setBag('notes', this.value)">
              </div>
            </div>

            <div class="params-strip">
              <button class="text-link" onclick="window.__app.toggleBagMore()">Process and density</button>
              <span style="font-size:11.5px;color:var(--muted);">${esc(bagDraft.process)}, ${esc(bagDraft.density)}</span>
            </div>

            ${showBagMore ? `
              <div class="adjust-popover">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <span class="field-label">Process and density</span>
                  <button class="text-link" onclick="window.__app.toggleBagMore()">Done</button>
                </div>
                <div class="seg-group">
                  ${D.PROCESSES.map(p => `<button class="${bagDraft.process === p ? 'on' : ''}" onclick="window.__app.setBag('process','${p}')">${p}</button>`).join('')}
                </div>
                <div class="seg-group">
                  <button class="${bagDraft.density === 'Standard' ? 'on' : ''}" onclick="window.__app.setBag('density','Standard')">Standard density</button>
                  <button class="${bagDraft.density === 'High-Alt' ? 'on' : ''}" onclick="window.__app.setBag('density','High-Alt')">High-altitude</button>
                </div>
              </div>
            ` : ''}
          </div>

          <div class="newbag-preview-card bag-scroll-pane">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <span class="hero-kicker" style="color:var(--dial-active);">${aiFilled ? 'AI-calibrated start' : (est.isCustom ? 'Custom first pull' : 'Suggested first pull')}</span>
              <span class="mono num" style="font-size:10.5px;color:var(--hero-slate);">${est.age} d effective</span>
            </div>
            <div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap;">
              <div class="radial-dial-wrap">
                ${I.radialDialSvg(est.grind, null)}
                <span class="dial-micro">DIAL</span>
                <span class="dial-big num">${est.grind}</span>
              </div>
              <div class="hero-spec-stack">
                <div class="stepper-ctrl">
                  <button class="step-btn hero-step-btn" onclick="window.__app.overrideBagGrind(${est.grind - 1})">&minus;</button>
                  <button class="step-btn hero-step-btn" onclick="window.__app.overrideBagGrind(${est.grind + 1})">+</button>
                </div>
                <button style="border:none;background:transparent;padding:0;cursor:pointer;width:fit-content;" onclick="window.__app.cycleBagTemp('${est.temp}')">${tempPillHtml(est.temp, 'compact')}</button>
                <button class="strength-pill" style="cursor:pointer;" onclick="window.__app.cycleBagStrength(${est.strength})">${I.strengthBars(est.strength, true, 13)}</button>
                <span class="mono num" style="font-size:11.5px;color:var(--hero-slate);">${est.dose.toFixed(0)} g &rarr; ${est.targetYieldMin}-${est.targetYieldMax} g &middot; ${est.targetTimeMin}-${est.targetTimeMax} s</span>
                <span class="mono" style="font-size:10px;color:var(--hero-muted);">${est.manualStop ? 'Manual stop on scale' : 'Auto stop'}</span>
              </div>
            </div>

            <div class="bag-preview-notes">
              ${bagScanState.tastingNotes ? `<div style="margin-bottom:4px;color:var(--hero-ink);"><strong>Notes:</strong> ${esc(bagScanState.tastingNotes)}</div>` : ''}
              ${bagScanState.rationale ? `<div style="margin-bottom:4px;">${esc(bagScanState.rationale)}</div>` : ''}
              ${bagScanState.roastDateMissing ? `<div style="margin-bottom:4px;color:var(--dial-active);">No roast date visible on label. Confirm roast date and Fresh/Thawed status before saving.</div>` : ''}
              ${est.isCustom || aiFilled
                ? `Custom start set. <button class="text-link" style="color:var(--dial-active);" onclick="window.__app.resetBagOverride()">Reset to estimate</button>`
                : `Basis: ${esc(est.notes.join(', '))}.`}
            </div>

            <button class="btn primary full" onclick="window.__app.saveNewBag()" ${bagScanState.scanning ? 'disabled' : ''}>Add bag</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderShelf() {
    const shelf = shelfBeans();
    const active = activeBeans();
    return `
      <div class="subscreen">
        <div class="sub-head">
          <div class="sub-head-left">
            <button class="back-btn" onclick="window.__app.go('bar')">${I.uiIcon('chevronLeft', 15)}<span>Bar</span></button>
            <span class="sub-title">Shelf</span>
          </div>
          <span class="sub-meta num">${shelf.length} stored</span>
        </div>
        <div class="scroll-list">
          ${shelf.length === 0 ? `<div style="padding:24px 0;color:var(--slate);font-size:13px;">No bags stored on the shelf.</div>` : ''}
          ${shelf.map(b => `
            <div class="list-card">
              <div class="list-main">
                <div class="list-title">
                  <span>${esc(b.name)}</span>
                  ${b.subtitle ? `<span style="font-family:var(--font-sans);font-weight:400;color:var(--muted);font-size:12px;">${esc(b.subtitle)}</span>` : ''}
                  ${b.decaf ? `<span class="decaf-stamp">Decaf</span>` : ''}
                  ${I.roastPips(b.roast)}
                </div>
                <div class="list-sub num">
                  <span>${esc(b.roast)}${D.beanStorageMode(b) === 'frozen_dosing' ? ' · Frozen' : (D.beanStorageMode(b) === 'thawed' ? ' · Thawed' : '')}</span>
                  <span>· Dial <strong>${b.grind}</strong></span>
                  ${tempPillHtml(b.temp, 'compact')}
                  ${I.strengthBars(b.strength, true, 12)}
                  <span>· ${D.formatYieldTarget(b)} in ${D.formatTimeTarget(b)}</span>
                </div>
                ${b.notes ? `<div class="list-advice">${esc(b.notes)}</div>` : ''}
              </div>
              <div style="display:flex;gap:5px;flex-wrap:wrap;">
                <button class="btn sm" onclick="window.__app.editBean('${esc(b.id)}')">Edit</button>
                ${active.map(a => `<button class="btn sm" onclick="window.__app.swapShelfIntoSlot('${esc(b.id)}', ${a.slot})">Slot ${a.slot}</button>`).join('')}
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  function renderHistory() {
    const list = historyFilter === 'all'
      ? state.shots
      : state.shots.filter(s => s.beanId === historyFilter);
    return `
      <div class="subscreen">
        <div class="sub-head">
          <div class="sub-head-left">
            <button class="back-btn" onclick="window.__app.go('bar')">${I.uiIcon('chevronLeft', 15)}<span>Bar</span></button>
            <span class="sub-title">History</span>
          </div>
          <select style="height:26px;border-radius:7px;border:1px solid var(--border);background:var(--card-tint);padding:0 8px;font-size:11.5px;" onchange="window.__app.setHistoryFilter(this.value)">
            <option value="all" ${historyFilter === 'all' ? 'selected' : ''}>All coffees (${state.shots.length})</option>
            ${state.beans.map(b => `<option value="${esc(b.id)}" ${historyFilter === b.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}
          </select>
        </div>
        <div class="scroll-list">
          ${list.map(s => {
            const tLabel = (D.TASTE_LEVELS.find(x => x.id === s.tasteLevel) || {}).short || 'Balanced';
            const ratio = D.calcRatio(s.yieldG, s.dose || state.defaultDose);
            const flow = D.calcFlowRate(s.yieldG, s.timeS);
            return `
              <div class="list-card">
                <div class="list-main">
                  <div class="list-title">
                    <span>${esc(s.beanName)}</span>
                    <span class="mono num" style="font-weight:400;color:var(--muted);font-size:11px;">${esc(s.at)}</span>
                    ${Array.isArray(s.tags) && s.tags.length > 0 ? s.tags.map(t => `<span class="diff-chip">${esc(t)}</span>`).join('') : ''}
                  </div>
                  <div class="list-advice">${esc(s.advice)}</div>
                </div>
                <div class="list-right num">
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:flex-end;">
                    ${tempPillHtml(s.temp, 'compact')}
                    <span class="mono" style="font-size:12px;font-weight:600;">Dial ${s.grind}, ${s.yieldG} g in ${s.timeS} s</span>
                  </div>
                  <div style="display:flex;align-items:center;gap:8px;font-size:11.5px;color:var(--slate);">
                    <span>${ratio ? ratio : ''}${flow != null ? ` · ${flow.toFixed(2)} g/s` : ''} · ${esc(tLabel)}, ${s.verdict}/5</span>
                    <button class="btn sm danger" style="height:24px;padding:0 7px;font-size:10.5px;" onclick="window.__app.deleteShot('${esc(s.id)}')" title="Delete shot">Delete</button>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  function renderSettings() {
    const autoLabel = aiConfig.model
      ? `Auto (currently ${aiConfig.model})`
      : 'Auto (best Flash)';
    return `
      <div class="subscreen">
        <div class="sub-head">
          <div class="sub-head-left">
            <button class="back-btn" onclick="window.__app.go('bar')">${I.uiIcon('chevronLeft', 15)}<span>Bar</span></button>
            <span class="sub-title">Settings &amp; Sync</span>
          </div>
          <span class="sub-meta">${syncConfig.gistId ? 'Gist configured' : 'Local storage mode'}</span>
        </div>
        <div class="two-col-body">
          <div class="logger-left" style="overflow-y:auto;">
            <div class="setting-card">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <span class="field-label" style="display:inline-flex;align-items:center;gap:5px;">
                  ${I.uiIcon('sparkle', 13)}<span>AI Barista (Gemini Free API)</span>
                </span>
                <span class="ai-status-badge ${esc(aiKeyStatus.mode)}">${esc(aiKeyStatus.text)}</span>
              </div>
              <p style="font-size:11.5px;color:var(--slate);line-height:1.4;">
                Free tier needs no credit card:
                <a class="text-link" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">AI Studio</a>
                &rarr; Sign in &rarr; Create API key &rarr; Paste below.
              </p>
              <div class="field">
                <label>Gemini API Key</label>
                <input id="aiApiKey" type="password" placeholder="AIza... (stored locally on this device)" value="${esc(aiKeyDraft)}" oninput="window.__app.setAiKeyDraft(this.value)">
              </div>
              ${aiKeyError ? `<div class="ai-key-error">${esc(aiKeyError)}</div>` : ''}
              ${aiConfig.availableModels && aiConfig.availableModels.length > 0 ? `
                <div class="field">
                  <label>Model${aiConfig.fallbackModel ? ` (fallback: ${esc(aiConfig.fallbackModel)})` : ''}</label>
                  <select id="aiModelSelect" onchange="window.__app.setAiModel(this.value)">
                    <option value="" ${!aiConfig.model ? 'selected' : ''}>${esc(autoLabel)}</option>
                    ${aiConfig.availableModels.map(m => `<option value="${esc(m)}" ${aiConfig.model === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}
                  </select>
                </div>
              ` : ''}
              <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                <button class="btn sm primary" onclick="window.__app.testAiKey()">Save &amp; Test key</button>
                ${aiConfig.apiKey ? `<button class="btn sm danger" onclick="window.__app.clearAiKey()">Clear key</button>` : ''}
              </div>
              <p style="font-size:10.5px;color:var(--muted);line-height:1.35;">
                Photos and questions go directly to Google's Gemini API (rate limits fall back to Flash-Lite automatically).
              </p>
            </div>

            <div class="setting-card">
              <div class="field-label">Display &amp; Bar Preferences</div>
              <div class="inline-row" style="border-top:none;padding-top:0;">
                <span style="font-size:12.5px;">Appearance</span>
                <button class="toggle-chip" onclick="window.__app.toggleTheme()">${state.theme === 'light' ? 'Light (Porcelain)' : 'Dark (Obsidian)'}</button>
              </div>
              <div class="inline-row">
                <span style="font-size:12.5px;">Wheel tick sound</span>
                <button class="toggle-chip ${state.soundHaptics ? 'on' : ''}" onclick="window.__app.toggleSound()">${state.soundHaptics ? 'On' : 'Muted'}</button>
              </div>
              <div class="inline-row">
                <span style="font-size:12.5px;">Default dose</span>
                <div class="stepper-ctrl">
                  <button class="step-btn" onclick="window.__app.stepDefaultDose(-0.5)">&minus;</button>
                  <span class="num" style="font-size:13px;font-weight:600;min-width:46px;text-align:center;">${Number(state.defaultDose).toFixed(1)} g</span>
                  <button class="step-btn" onclick="window.__app.stepDefaultDose(0.5)">+</button>
                </div>
              </div>
              <div class="inline-row">
                <span style="font-size:12.5px;">Standby timeout</span>
                <button class="toggle-chip" onclick="window.__app.cycleIdle()">${state.idleMinutes} min</button>
              </div>
            </div>
          </div>

          <div class="logger-right" style="overflow-y:auto;">
            <div class="setting-card">
              <div style="display:flex;align-items:center;justify-content:space-between;">
                <span class="field-label">Cross-Device Sync (Private GitHub Gist)</span>
                ${I.cloudIcon(15)}
              </div>
              <p style="font-size:11.5px;color:var(--slate);line-height:1.4;">
                Zero-sleep sync across LG G6, iPhone 17, and Desktop using a dedicated Gist-only token. Changes merge safely by shot ID and still work offline.
              </p>
              <div class="field">
                <label>Private Gist ID</label>
                <input id="syncGistId" placeholder="e.g. a1b2c3d4e5..." value="${esc(syncGistDraft)}" oninput="window.__app.setSyncDraft('gistId', this.value)">
              </div>
              <div class="field">
                <label>Gist-only Personal Access Token</label>
                <input id="syncToken" type="password" placeholder="ghp_... (stored locally on this device)" value="${esc(syncTokenDraft)}" oninput="window.__app.setSyncDraft('token', this.value)">
              </div>
              <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                <button class="btn sm primary" onclick="window.__app.saveSync()">Save &amp; Sync</button>
                <button class="btn sm" onclick="window.__app.syncNow()">${I.uiIcon('sync', 13)}<span>Sync now</span></button>
                ${syncConfig.gistId && syncConfig.token ? `<button class="btn sm" onclick="window.__app.copyPairingLink()">Copy pairing link</button>` : ''}
              </div>
              ${syncConfig.gistId && syncConfig.token && aiConfig.apiKey ? `
                <label class="pair-ai-toggle">
                  <input id="pairIncludeAi" type="checkbox">
                  <span>Include Gemini key (opt-in; treat link like a password)</span>
                </label>
              ` : ''}
              <p style="font-size:11px;color:var(--muted);line-height:1.35;">
                Tip: After saving on Desktop, click <strong>Copy pairing link</strong> to pair your iPhone 17 or LG G6 in one tap (the URL hash clears immediately after saving locally).
              </p>
            </div>

            <div class="setting-card">
              <div class="field-label">Shot History &amp; Backups</div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button class="btn sm" onclick="window.__app.openHistory('all')">${I.uiIcon('clock', 14)}<span>View history (${state.shots.length})</span></button>
                <button class="btn sm primary" onclick="window.__app.exportJson()">${I.uiIcon('download', 14)}<span>Export JSON</span></button>
                <label class="btn sm" style="cursor:pointer;">
                  ${I.uiIcon('upload', 14)}<span>Import JSON</span>
                  <input type="file" accept=".json" style="display:none;" onchange="window.__app.importJson(this)">
                </label>
                <button class="btn sm danger" onclick="window.__app.resetSeed()">Reset defaults</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderStandby() {
    const todMeta = D.TOD_META[currentTodKey()];
    const next = todBean();
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const overlay = document.getElementById('standbyOverlay');
    if (!next) {
      overlay.innerHTML = `
        <div class="standby-left">
          <div class="standby-clock num">${hh}:${mm}</div>
          <div class="standby-brand">
            ${I.brandMark(20)}
            <span>L's Espresso Bar</span>
            <span style="color:#7C6E5F;">${esc(todMeta.label)}</span>
          </div>
        </div>
        <div class="standby-right">
          <div class="standby-bean">No active beans on bar</div>
          <div class="standby-hint">Tap anywhere to wake</div>
        </div>
      `;
      return;
    }
    overlay.innerHTML = `
      <div class="standby-left">
        <div class="standby-clock num">${hh}:${mm}</div>
        <div class="standby-brand">
          ${I.brandMark(20)}
          <span>L's Espresso Bar</span>
          <span style="color:#7C6E5F;">${esc(todMeta.label)}</span>
        </div>
      </div>
      <div class="standby-right">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:16px;">
          ${I.brandMark(112, true)}
          <div style="text-align:right;">
            <div style="font-size:11.5px;color:#8E8A82;font-weight:600;margin-bottom:2px;">GRIND DIAL</div>
            <div class="standby-dial num">${next.grind}</div>
          </div>
        </div>
        <div>
          <div class="standby-bean">${esc(next.name)}</div>
        <div class="standby-specs num">
          <div style="display:flex;align-items:center;gap:10px;">
            ${tempPillHtml(next.temp, 'compact')}
            <span>${D.strengthLabel(next.strength)} strength</span>
          </div>
          <span>${D.formatYieldTarget(next)} in ${D.formatTimeTarget(next)} first-drop${next.manualStop ? ' · MANUAL STOP' : ''}</span>
        </div>
        </div>
        <div class="standby-hint">Tap anywhere to wake</div>
      </div>
    `;
  }

  function syncStandbyClock() {
    if (standbyClockInterval) {
      clearInterval(standbyClockInterval);
      standbyClockInterval = null;
    }
    if (screen === 'standby') {
      standbyClockInterval = setInterval(() => {
        if (screen === 'standby') renderStandby();
      }, 15000);
    }
  }

  function resetIdleTimer() {
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
    const mins = Number(state.idleMinutes) || 0;
    if (mins <= 0) return;
    idleTimer = setTimeout(() => {
      const modalOpen = !document.getElementById('modalLayer').classList.contains('hidden');
      if (screen === 'bar' && !modalOpen && !aiChat.open && !timerRunning) {
        screen = 'standby';
        render();
      }
    }, mins * 60000);
  }

  function showModal(html) {
    const layer = document.getElementById('modalLayer');
    layer.innerHTML = html;
    layer.classList.remove('hidden');
  }

  function abortAiRequest() {
    if (aiAbortController) {
      try { aiAbortController.abort(); } catch (e) {}
      aiAbortController = null;
    }
    aiChat.loading = false;
    aiChat.streamingText = '';
  }

  function closeModal() {
    if (aiChat.open) abortAiRequest();
    aiChat.open = false;
    tipModalOpen = false;
    pendingCoach = null;
    const layer = document.getElementById('modalLayer');
    layer.classList.add('hidden');
    layer.innerHTML = '';
    resetIdleTimer();
  }

  function formatInlineMd(text) {
    return esc(text || '')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`]+)`/g, '<code class="ai-code">$1</code>');
  }

  function stripPartialRecipeFence(text) {
    return String(text || '').replace(/```(?:r(?:e(?:c(?:i(?:p(?:e)?)?)?)?)?)?[\s\S]*$/i, '').trim();
  }

  function formatAiText(raw) {
    const lines = String(raw || '').split('\n');
    let html = '';
    let inList = false;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      const bullet = line.match(/^[-*]\s+(.*)$/);
      if (bullet) {
        if (!inList) { html += '<ul class="ai-ul">'; inList = true; }
        html += `<li>${formatInlineMd(bullet[1])}</li>`;
      } else {
        if (inList) { html += '</ul>'; inList = false; }
        if (line.length > 0) {
          html += (html && !html.endsWith('</ul>') ? '<br>' : '') + formatInlineMd(line);
        }
      }
    }
    if (inList) html += '</ul>';
    return html;
  }

  function renderTipModal() {
    const hero = todBean();
    const tip = T.currentTipForBean(hero);
    const cat = T.tipCategory(tip);
    const seen = T.seenCount();
    const total = T.totalCount();
    tipModalOpen = true;
    showModal(`
      <div class="modal-card tip-reader-modal">
        <div class="modal-head">
          <div style="display:flex;align-items:center;gap:8px;">
            ${I.tipIcon(16)}
            <span class="tip-tag">${esc(cat)}</span>
            <span class="mono num" style="font-size:10.5px;color:var(--muted);">${seen}/${total} seen</span>
          </div>
          <button class="btn sm" onclick="window.__app.closeModal()">Close</button>
        </div>
        <div class="tip-reader-body">
          <div class="tip-reader-topic">${esc(tip.topic)}</div>
          <p class="tip-reader-text">${esc(tip.text)}</p>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <div style="display:flex;gap:6px;">
            <button class="btn sm" onclick="window.__app.prevTipModal()" ${T.canPrevTip() ? '' : 'disabled'}>&larr; Prev</button>
            <button class="btn sm" onclick="window.__app.nextTipModal()">Next &rarr;</button>
          </div>
          <button class="btn sm primary" onclick="window.__app.askAiAboutTip()">${I.uiIcon('sparkle', 13)}<span>Ask AI about this</span></button>
        </div>
      </div>
    `);
  }

  function suggestionDiffChips(bean, sug) {
    if (!bean || !sug) return [];
    const chips = [];
    if (sug.grind != null && Number(sug.grind) !== Number(bean.grind)) {
      chips.push(`Dial ${bean.grind} -> ${sug.grind}`);
    }
    if (sug.dose != null && Number(sug.dose) !== Number(bean.dose)) {
      chips.push(`Dose ${Number(bean.dose).toFixed(1)} -> ${Number(sug.dose).toFixed(1)} g`);
    }
    if (sug.temp && sug.temp !== bean.temp) {
      chips.push(`Temp ${bean.temp} -> ${sug.temp}`);
    }
    if (sug.strength != null && Number(sug.strength) !== Number(bean.strength)) {
      chips.push(`Strength ${D.strengthLabel(bean.strength)} -> ${D.strengthLabel(sug.strength)}`);
    }
    if (sug.targetYieldMin != null || sug.targetYieldMax != null) {
      const yMin = sug.targetYieldMin != null ? sug.targetYieldMin : bean.targetYieldMin;
      const yMax = sug.targetYieldMax != null ? sug.targetYieldMax : yMin;
      if (yMin !== bean.targetYieldMin || yMax !== bean.targetYieldMax) {
        chips.push(`Yield ${yMin === yMax ? yMin : yMin + '-' + yMax} g`);
      }
    }
    if (sug.targetTimeMin != null || sug.targetTimeMax != null) {
      const tMin = sug.targetTimeMin != null ? sug.targetTimeMin : bean.targetTimeMin;
      const tMax = sug.targetTimeMax != null ? sug.targetTimeMax : tMin;
      if (tMin !== bean.targetTimeMin || tMax !== bean.targetTimeMax) {
        chips.push(`Time ${tMin === tMax ? tMin : tMin + '-' + tMax} s`);
      }
    }
    if (typeof sug.manualStop === 'boolean' && sug.manualStop !== Boolean(bean.manualStop)) {
      chips.push(sug.manualStop ? 'Manual stop ON' : 'Manual stop OFF');
    }
    return chips;
  }

  function renderAiChatModal() {
    if (!aiChat.open) return;
    const activeKey = aiThreadKey(aiChat.beanId);
    const bean = aiChat.beanId ? findBean(aiChat.beanId) : null;
    const messages = getAiMessages(aiChat.beanId);
    const configured = AI.isConfigured(aiConfig);
    const pending = aiChat.pendingShotByBean[activeKey] || null;
    const starters = bean ? AI_STARTER_CHIPS_BEAN : AI_STARTER_CHIPS_ALL;

    const msgsHtml = messages.map((m, idx) => {
      if (m.role === 'user') {
        return `<div class="ai-msg user"><div class="ai-bubble">${formatAiText(m.text)}</div></div>`;
      }
      const targetBean = m.beanId ? findBean(m.beanId) : null;
      const chips = (targetBean && m.suggestion) ? suggestionDiffChips(targetBean, m.suggestion) : [];
      const showApply = targetBean && m.suggestion && (chips.length > 0 || m.suggestion.noteAppend || m.applied);
      const sugCard = showApply ? `
        <div class="ai-suggestion-card">
          <div class="ai-sug-meta">
            ${chips.length > 0 ? chips.map(c => `<span class="diff-chip">${esc(c)}</span>`).join('') : `<span class="diff-chip">${esc(m.suggestion.summary || 'Recipe updated')}</span>`}
          </div>
          ${m.suggestion.noteAppend ? `<div class="ai-sug-note">${esc(m.suggestion.noteAppend)}</div>` : ''}
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
            <button class="btn sm ${m.applied ? '' : 'primary'}" onclick="window.__app.applyAiSuggestion(${idx})" ${m.applied ? 'disabled' : ''}>
              ${m.applied ? 'Applied' : `Apply to ${esc(targetBean.name)}`}
            </button>
            ${m.applied && m.prevValues ? `<button class="btn sm" onclick="window.__app.undoAiSuggestion(${idx})">Undo</button>` : ''}
          </div>
        </div>
      ` : '';
      return `
        <div class="ai-msg assistant">
          <div class="ai-bubble">${formatAiText(m.text)}</div>
          ${sugCard}
        </div>
      `;
    }).join('');

    const pendingTaste = pending ? ((D.TASTE_LEVELS.find(x => x.id === pending.tasteLevel) || {}).short || 'Balanced') : '';
    const pendingTags = pending && Array.isArray(pending.tags) && pending.tags.length > 0 ? `, ${pending.tags.join('/')}` : '';

    showModal(`
      <div class="modal-card ai-chat-modal">
        <div class="modal-head ai-chat-head">
          <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">
            <span class="ai-badge-ico">${I.uiIcon('sparkle', 14)}</span>
            <select id="aiBeanSelect" class="ai-bean-select" onchange="window.__app.setAiChatBean(this.value)">
              <option value="" ${!aiChat.beanId ? 'selected' : ''}>General / all beans</option>
              ${state.beans.map(b => `<option value="${esc(b.id)}" ${aiChat.beanId === b.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}
            </select>
          </div>
          <div style="display:flex;gap:5px;flex-shrink:0;">
            ${messages.length > 0 ? `<button class="btn sm" onclick="window.__app.clearAiChat()">Clear</button>` : ''}
            <button class="btn sm" onclick="window.__app.closeModal()">Close</button>
          </div>
        </div>

        ${pending && bean ? `
          <div class="ai-context-bar num">
            Saved pull: Dial ${pending.grind}, ${esc(pending.temp)}, ${pending.yieldG} g in ${pending.timeS} s (${esc(pendingTaste)}, ${pending.verdict}/5${esc(pendingTags)})
          </div>
        ` : ''}

        ${!configured ? `
          <div class="ai-setup-box">
            <div style="font-size:13px;font-weight:600;color:var(--ink);">Add a free Gemini API key to chat</div>
            <p style="font-size:12px;color:var(--slate);line-height:1.4;">
              Zero cost, no credit card required. Paste your key from Google AI Studio inside Settings &amp; Sync.
            </p>
            <button class="btn sm primary" onclick="window.__app.closeModal(); window.__app.go('settings');">Open Settings &amp; Sync</button>
          </div>
        ` : `
          <div class="ai-thread" id="aiThread">
            ${messages.length === 0 ? `
              <div class="ai-empty-hint">
                ${bean ? `Ask about dialing in <strong>${esc(bean.name)}</strong>, switching strength ratios, or diagnosing flow.` : 'Ask about any coffee in your lineup, bean origins, or ES501 dial-in tweaks.'}
              </div>
              <div class="ai-chips">
                ${starters.map(c => `<button class="tag-chip" onclick="window.__app.sendAiQuick('${esc(c)}')">${esc(c)}</button>`).join('')}
              </div>
            ` : msgsHtml}
            ${aiChat.loading ? `<div class="ai-msg assistant"><div class="ai-bubble${aiChat.streamingText ? '' : ' muted'}" id="aiStreamBubble">${aiChat.streamingText ? formatAiText(stripPartialRecipeFence(aiChat.streamingText)) : 'Thinking...'}</div></div>` : ''}
            ${aiChat.error ? `
              <div class="ai-error-bar">
                <span>${esc(aiChat.error)}</span>
                ${aiChat.lastFailedPrompt ? `<button class="btn sm" onclick="window.__app.retryAiMessage()">Retry</button>` : ''}
              </div>
            ` : ''}
          </div>
          <form class="ai-input-row" onsubmit="event.preventDefault();window.__app.sendAiMessage();">
            <input id="aiChatInput" type="text" enterkeyhint="send" autocomplete="off" placeholder="Ask about grind, taste, flow, milk..." ${aiChat.loading ? 'disabled' : ''}>
            <button class="btn sm primary ai-send-btn" type="submit" onpointerdown="event.preventDefault()" ${aiChat.loading ? 'disabled' : ''} aria-label="Send">
              ${I.uiIcon('send', 14)}
            </button>
          </form>
        `}
      </div>
    `);

    const thread = document.getElementById('aiThread');
    if (thread) thread.scrollTop = thread.scrollHeight;
    const isFinePointer = window.matchMedia && window.matchMedia('(pointer: fine)').matches;
    if (configured && !aiChat.loading && isFinePointer) {
      const inp = document.getElementById('aiChatInput');
      if (inp) inp.focus({ preventScroll: true });
    }
  }

  function openAiChat(beanId, pendingShotObj, prefillPrompt) {
    const fallbackHero = todBean();
    const targetId = beanId !== undefined ? beanId : (fallbackHero ? fallbackHero.id : '');
    const key = aiThreadKey(targetId);
    aiChat.beanId = targetId;
    if (pendingShotObj) {
      aiChat.pendingShotByBean[key] = pendingShotObj;
    }
    aiChat.error = '';
    aiChat.lastFailedPrompt = '';
    aiChat.open = true;
    tipModalOpen = false;
    renderAiChatModal();
    if (prefillPrompt && AI.isConfigured(aiConfig)) {
      window.__app.sendAiMessage(prefillPrompt);
    }
  }

  function openEditBean(beanId) {
    const b = findBean(beanId);
    if (!b) return;
    const shelf = shelfBeans();
    const storage = D.beanStorageMode(b);
    const swapOpts = shelf.map(s => `<option value="${esc(s.id)}">${esc(s.name)} (Dial ${s.grind}, ${s.temp})</option>`).join('');
    showModal(`
      <div class="modal-card">
        <div class="modal-head">
          <div>
            <div style="font-size:11px;color:var(--slate);font-weight:600;">Edit coffee settings</div>
            <div style="font-size:16px;font-weight:600;">${esc(b.name)}</div>
          </div>
          <button class="btn sm" onclick="window.__app.closeModal()">Close</button>
        </div>
        <div class="form-grid">
          <div class="field full">
            <label>Bean name</label>
            <input id="editName" value="${esc(b.name)}">
          </div>
          <div class="field">
            <label>Grind dial (1-25)</label>
            <input id="editGrind" type="number" min="1" max="25" value="${b.grind}">
          </div>
          <div class="field">
            <label>Dose (g)</label>
            <input id="editDose" type="number" step="0.5" min="14" max="24" value="${Number(b.dose).toFixed(1)}">
          </div>
          <div class="field">
            <label>Brew temp</label>
            <select id="editTemp">
              ${D.TEMPS.map(t => `<option value="${t}" ${b.temp === t ? 'selected' : ''}>${t}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>Strength (ES501)</label>
            <select id="editStrength">
              ${D.STRENGTH_LEVELS.map(s => `<option value="${s.value}" ${Number(b.strength) === s.value ? 'selected' : ''}>${s.label} (${s.ratioHint})</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>Target yield (g)</label>
            <div class="range-pair">
              <input id="editYieldMin" type="number" min="15" max="70" value="${b.targetYieldMin}">
              <span class="range-dash">to</span>
              <input id="editYieldMax" type="number" min="15" max="70" value="${b.targetYieldMax}">
            </div>
          </div>
          <div class="field">
            <label>Target first-drop time (s)</label>
            <div class="range-pair">
              <input id="editTimeMin" type="number" min="5" max="70" value="${b.targetTimeMin}">
              <span class="range-dash">to</span>
              <input id="editTimeMax" type="number" min="5" max="70" value="${b.targetTimeMax}">
            </div>
          </div>
          <div class="field">
            <label>Roast date</label>
            <input id="editRoastDate" type="date" value="${esc(b.roastDate || '')}">
          </div>
          <div class="field">
            <label>Storage mode</label>
            <select id="editStorage">
              <option value="fresh" ${storage === 'fresh' ? 'selected' : ''}>Fresh</option>
              <option value="thawed" ${storage === 'thawed' ? 'selected' : ''}>Thawed</option>
              <option value="frozen_dosing" ${storage === 'frozen_dosing' ? 'selected' : ''}>Frozen-dosing</option>
            </select>
          </div>
          <div class="field">
            <label>Thawed date</label>
            <input id="editThawedDate" type="date" value="${esc(b.thawedDate || '')}">
          </div>
          <div class="field">
            <label>Rested pre-freeze (d)</label>
            <input id="editRested" type="number" min="0" max="60" value="${Number(b.restedBeforeFreeze) || 0}">
          </div>
          <div class="field full" style="flex-direction:row;align-items:center;justify-content:space-between;padding:4px 0;">
            <label for="editManualStop" style="font-size:12.5px;color:var(--ink);">Manual stop on scale</label>
            <input id="editManualStop" type="checkbox" ${b.manualStop ? 'checked' : ''} style="width:18px;height:18px;">
          </div>
          <div class="field full">
            <label>Notes</label>
            <textarea id="editNotes">${esc(b.notes || '')}</textarea>
          </div>
        </div>
        ${shelf.length > 0 && b.slot > 0 ? `
          <div style="display:flex;gap:8px;align-items:center;padding-top:8px;border-top:1px solid var(--border);">
            <span style="font-size:11.5px;color:var(--slate);white-space:nowrap;">Swap with shelf:</span>
            <select id="swapTargetId" style="flex:1;height:32px;border-radius:8px;border:1px solid var(--border);background:var(--card-tint);padding:0 8px;font-size:12px;">${swapOpts}</select>
            <button class="btn sm" onclick="window.__app.swapSlot('${esc(b.id)}')">${I.uiIcon('swap', 13)}<span>Swap</span></button>
          </div>
        ` : ''}
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap;">
          <div style="display:flex;gap:6px;align-items:center;">
            <button class="btn sm" onclick="window.__app.openHistory('${esc(b.id)}')">${I.uiIcon('clock', 13)}<span>Shot history</span></button>
            <button class="btn sm danger" onclick="window.__app.deleteBean('${esc(b.id)}')">Delete</button>
          </div>
          <button class="btn primary" onclick="window.__app.saveBeanEdit('${esc(b.id)}')">Save changes</button>
        </div>
      </div>
    `);
  }

  function openLogger(beanId) {
    const b = findBean(beanId);
    if (!b) return;
    stopTimer(true);
    timerElapsedMs = 0;
    loggingBeanId = b.id;
    showAdjust = false;
    logDraft = {
      grind: Number(b.grind),
      temp: b.temp,
      strength: Number(b.strength),
      dose: Number(b.dose || state.defaultDose),
      yieldG: D.midTarget(b.targetYieldMin, b.targetYieldMax, 36),
      timeS: D.midTarget(b.targetTimeMin, b.targetTimeMax, 27),
      tasteLevel: 3,
      tags: [],
      verdict: 4
    };
    screen = 'log';
    render();
  }

  function startTimer() {
    if (timerRunning) return;
    timerRunning = true;
    const startAt = Date.now() - timerElapsedMs;
    timerInterval = setInterval(() => {
      timerElapsedMs = Date.now() - startAt;
      const el = document.getElementById('timerBtn');
      if (el) el.innerHTML = `${I.uiIcon('timer', 12)}<span>Stop (${(timerElapsedMs / 1000).toFixed(1)}s)</span>`;
    }, 100);
    render();
  }

  function stopTimer(silent) {
    if (!timerRunning) return;
    timerRunning = false;
    clearInterval(timerInterval);
    timerInterval = null;
    if (logDraft) logDraft.timeS = D.clamp(Math.round(timerElapsedMs / 1000), 5, 70);
    if (!silent) render();
  }

  function render() {
    const theme = state.theme || 'light';
    document.documentElement.setAttribute('data-theme', theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', theme === 'dark' ? '#171310' : '#F4EDE2');
    renderTopbar();

    const standby = document.getElementById('standbyOverlay');
    syncStandbyClock();
    if (screen === 'standby') {
      renderStandby();
      standby.classList.remove('hidden');
      return;
    }
    standby.classList.add('hidden');

    const body = document.getElementById('appBody');
    if (screen === 'bar') body.innerHTML = renderBar();
    else if (screen === 'log') { body.innerHTML = renderLogger(); bindWheels(); }
    else if (screen === 'newbag') body.innerHTML = renderNewBag();
    else if (screen === 'shelf') body.innerHTML = renderShelf();
    else if (screen === 'history') body.innerHTML = renderHistory();
    else if (screen === 'settings') body.innerHTML = renderSettings();
  }

  window.__app = {
    go(scr) {
      if (scr === 'log' && !logDraft) {
        const hero = todBean();
        if (hero) openLogger(hero.id);
        return;
      }
      stopTimer(true);
      screen = scr;
      render();
      resetIdleTimer();
    },
    promoteHero(beanId) {
      if (findBean(beanId)) {
        heroOverrideId = beanId;
        render();
      }
    },
    cycleTod,
    confirmPairing() {
      if (!pendingPairingPayload) return;
      const decoded = pendingPairingPayload;
      pendingPairingPayload = null;
      syncConfig.gistId = decoded.gistId;
      syncConfig.token = decoded.token;
      syncGistDraft = decoded.gistId;
      syncTokenDraft = decoded.token;
      saveSyncConfig();
      if (decoded.apiKey) {
        aiConfig = AI.saveConfig({
          apiKey: decoded.apiKey,
          model: decoded.model || '',
          fallbackModel: '',
          availableModels: []
        });
        aiKeyDraft = decoded.apiKey;
        aiKeyStatus = { mode: 'ok', text: aiConfig.model || 'Paired key' };
      }
      closeModal();
      showToast('Device paired - syncing...');
      syncWithGist(false);
    },
    cancelPairing() {
      pendingPairingPayload = null;
      closeModal();
      showToast('Pairing cancelled');
    },
    nextTip() {
      const hero = todBean();
      T.nextTipForBean(hero);
      render();
    },
    openTipModal: renderTipModal,
    prevTipModal() {
      T.prevTip();
      render();
      renderTipModal();
    },
    nextTipModal() {
      const hero = todBean();
      T.nextTipForBean(hero);
      render();
      renderTipModal();
    },
    askAiAboutTip() {
      const hero = todBean();
      const tip = T.currentTipForBean(hero);
      const q = `Tell me more about "${tip.topic}" (note: "${tip.text}") and how it applies to dialing in my espresso on the ES501.`;
      openAiChat(hero ? hero.id : '', null, q);
    },
    openHistory(filterId) {
      historyFilter = filterId || 'all';
      closeModal();
      screen = 'history';
      render();
    },
    syncNow: syncWithGist,
    openLogger,
    editBean: openEditBean,
    closeModal,
    toggleTimer() { if (timerRunning) stopTimer(); else startTimer(); },
    resetTimer() {
      stopTimer(true);
      timerElapsedMs = 0;
      render();
    },
    stepLog(field, delta) {
      if (!logDraft) return;
      if (field === 'grind') {
        logDraft.grind = D.clamp(logDraft.grind + delta, 1, 25);
        triggerTickHaptic(logDraft.grind % 5 === 0, true);
        const el = document.getElementById('logGrindVal');
        if (el) el.textContent = logDraft.grind;
        return;
      }
      if (field === 'dose') {
        logDraft.dose = D.clamp(Math.round((logDraft.dose + delta) * 2) / 2, 14, 24);
        triggerTickHaptic(false, true);
        const el = document.getElementById('logDoseVal');
        if (el) el.textContent = `${Number(logDraft.dose).toFixed(1)} g`;
        updateLiveTelemetry();
        return;
      }
      if (field === 'yieldG') {
        logDraft.yieldG = D.clamp(logDraft.yieldG + delta, 20, 65);
        triggerTickHaptic(logDraft.yieldG % 5 === 0, true);
        updateWheelVisual('yieldG', logDraft.yieldG);
        return;
      }
      if (field === 'timeS') {
        logDraft.timeS = D.clamp(logDraft.timeS + delta, 5, 70);
        triggerTickHaptic(logDraft.timeS % 5 === 0, true);
        updateWheelVisual('timeS', logDraft.timeS);
      }
    },
    setLogField(k, v) { logDraft[k] = v; render(); },
    toggleAdjust() { showAdjust = !showAdjust; render(); },
    toggleTag(tag) {
      const i = logDraft.tags.indexOf(tag);
      if (i >= 0) logDraft.tags.splice(i, 1);
      else logDraft.tags.push(tag);
      render();
    },
    submitShot() {
      stopTimer(true);
      const bean = findBean(loggingBeanId);
      if (!bean || !logDraft) return;
      const shot = { ...logDraft, tags: [...logDraft.tags] };
      const res = D.runCoach(bean, shot);
      const savedShot = saveLoggedShot(bean, shot, 'Logged pull');
      const tShort = (D.TASTE_LEVELS.find(x => x.id === shot.tasteLevel) || {}).short || 'Balanced';
      const ratio = D.calcRatio(shot.yieldG, shot.dose);
      const flow = D.calcFlowRate(shot.yieldG, shot.timeS);
      pendingCoach = { beanId: bean.id, shotId: savedShot.id, shot: savedShot, res };
      delete aiChat.pendingShotByBean[aiThreadKey(bean.id)];
      showModal(`
        <div class="modal-card">
          <div class="modal-head">
            <div style="display:flex;align-items:center;gap:10px;">
              <span class="slot-icon-badge">${I.todIcon(bean.slot || 1, 18)}</span>
              <div>
                <div style="font-size:11px;color:var(--slate);font-weight:600;">Shot saved &middot; next pull suggestion</div>
                <div style="font-size:15.5px;font-weight:600;">${esc(bean.name)}</div>
              </div>
            </div>
            <span style="font-size:12px;font-weight:600;color:var(--accent);">${esc(tShort)}, ${shot.verdict}/5</span>
          </div>
          <div class="mono num" style="font-size:11.5px;color:var(--slate);">
            Dial ${shot.grind} &middot; ${shot.yieldG} g in ${shot.timeS} s first-drop${ratio ? ' · ' + ratio : ''}${flow != null ? ' · ' + flow.toFixed(2) + ' g/s' : ''}
          </div>
          <div class="coach-box">
            <div class="coach-action">${esc(res.action)}</div>
            <div class="coach-rationale">${esc(res.rationale)}</div>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:8px;font-size:12px;color:var(--slate);" class="num">
              <span>New card: <strong>Dial ${res.nextGrind}</strong></span>
              ${tempPillHtml(res.nextTemp, 'compact')}
              <span>${D.strengthLabel(res.nextStrength)}</span>
            </div>
            <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
              <button class="btn sm" onclick="window.__app.saveCoachOnly()">Save only</button>
              <button class="btn sm" onclick="window.__app.openAiFromCoach()">${I.uiIcon('sparkle', 13)}<span>Ask AI</span></button>
              <button class="btn primary" onclick="window.__app.applyCoach()">Apply recipe</button>
            </div>
          </div>
        </div>
      `);
    },
    saveCoachOnly() {
      pendingCoach = null;
      closeModal();
      screen = 'bar';
      render();
      showToast('Shot saved (recipe unchanged)');
    },
    applyCoach() {
      if (!pendingCoach) return;
      persistPendingCoach(true);
      closeModal();
      screen = 'bar';
      render();
      showToast('Shot saved and bar card updated');
    },
    saveBeanEdit(beanId) {
      const b = findBean(beanId);
      if (!b) return;
      const nameEl = document.getElementById('editName');
      if (nameEl && nameEl.value.trim()) b.name = nameEl.value.trim().slice(0, 80);
      b.grind = D.clamp(parseInt(document.getElementById('editGrind').value, 10) || b.grind, 1, 25);
      b.dose = D.clamp(parseFloat(document.getElementById('editDose').value) || b.dose, 14, 24);
      b.temp = document.getElementById('editTemp').value;
      b.strength = D.clamp(parseInt(document.getElementById('editStrength').value, 10) || b.strength, 1, 3);
      const yMin = D.clamp(parseInt(document.getElementById('editYieldMin').value, 10) || b.targetYieldMin, 15, 70);
      const yMax = D.clamp(parseInt(document.getElementById('editYieldMax').value, 10) || yMin, yMin, 70);
      const tMin = D.clamp(parseInt(document.getElementById('editTimeMin').value, 10) || b.targetTimeMin, 5, 70);
      const tMax = D.clamp(parseInt(document.getElementById('editTimeMax').value, 10) || tMin, tMin, 70);
      b.targetYieldMin = yMin;
      b.targetYieldMax = yMax;
      b.targetTimeMin = tMin;
      b.targetTimeMax = tMax;
      const roastDateEl = document.getElementById('editRoastDate');
      if (roastDateEl) b.roastDate = roastDateEl.value;
      const storageEl = document.getElementById('editStorage');
      if (storageEl) {
        b.storage = storageEl.value;
        b.frozen = storageEl.value !== 'fresh';
      }
      const thawedEl = document.getElementById('editThawedDate');
      if (thawedEl) b.thawedDate = thawedEl.value;
      const restedEl = document.getElementById('editRested');
      if (restedEl) b.restedBeforeFreeze = D.clamp(parseInt(restedEl.value, 10) || 0, 0, 120);
      b.manualStop = Boolean(document.getElementById('editManualStop').checked);
      b.notes = document.getElementById('editNotes').value.trim();
      b.updatedAt = new Date().toISOString();
      saveState();
      closeModal();
      render();
      showToast('Settings updated');
    },
    deleteBean(beanId) {
      const b = findBean(beanId);
      if (!b) return;
      if (state.beans.length <= 1) {
        showToast('Keep at least one bag in the bar');
        return;
      }
      if (!confirm(`Delete "${b.name}"? Shot history entries for it will remain unless deleted individually.`)) return;
      state.beans = state.beans.filter(x => x.id !== beanId);
      if (heroOverrideId === beanId) heroOverrideId = '';
      if (state.lastPulledBeanId === beanId) state.lastPulledBeanId = state.beans[0] ? state.beans[0].id : '';
      saveState();
      closeModal();
      render();
      showToast(`Deleted ${b.name}`);
    },
    deleteShot(shotId) {
      if (!confirm('Delete this logged shot?')) return;
      state.shots = state.shots.filter(s => s.id !== shotId);
      saveState();
      render();
      showToast('Shot deleted');
    },
    swapSlot(activeId) {
      const sel = document.getElementById('swapTargetId');
      if (!sel) return;
      const a = findBean(activeId);
      const s = findBean(sel.value);
      if (a && s) {
        const slot = a.slot;
        a.slot = 0;
        s.slot = slot;
        a.updatedAt = new Date().toISOString();
        s.updatedAt = new Date().toISOString();
        saveState();
      }
      closeModal();
      render();
    },
    swapShelfIntoSlot(shelfId, slot) {
      const cur = state.beans.find(x => x.slot === slot);
      const inc = findBean(shelfId);
      const nowIso = new Date().toISOString();
      if (cur) { cur.slot = 0; cur.updatedAt = nowIso; }
      if (inc) { inc.slot = slot; inc.updatedAt = nowIso; }
      saveState();
      screen = 'bar';
      render();
      if (inc) showToast(`${inc.name} moved to Slot ${slot}`);
    },
    setBag(k, v) {
      bagDraft[k] = v;
      if (k !== 'name' && k !== 'subtitle' && k !== 'notes') render();
    },
    setBagStorage(mode) {
      bagDraft.storage = mode;
      bagDraft.frozen = mode !== 'fresh';
      render();
    },
    toggleBagMore() { showBagMore = !showBagMore; render(); },
    overrideBagGrind(v) { bagDraft.overrideGrind = D.clamp(v, 1, 25); render(); },
    cycleBagTemp(cur) {
      bagDraft.overrideTemp = D.TEMPS[(D.TEMPS.indexOf(cur) + 1) % D.TEMPS.length];
      render();
    },
    cycleBagStrength(cur) {
      // cycle 3 -> 2 -> 1 -> 3
      bagDraft.overrideStrength = cur === 3 ? 2 : (cur === 2 ? 1 : 3);
      render();
    },
    resetBagOverride() {
      bagDraft.overrideGrind = null;
      bagDraft.overrideTemp = null;
      bagDraft.overrideStrength = null;
      bagDraft.overrideYieldMin = null;
      bagDraft.overrideYieldMax = null;
      bagDraft.overrideTimeMin = null;
      bagDraft.overrideTimeMax = null;
      bagDraft.overrideManualStop = null;
      if (bagScanState.scanned) {
        bagDraft.notes = '';
      }
      bagScanState.scanned = false;
      bagScanState.roastDateMissing = false;
      bagScanState.tastingNotes = '';
      bagScanState.rationale = '';
      render();
    },
    async pickBagPhoto(idx, input) {
      const file = input && input.files && input.files[0];
      if (!file || bagScanState.scanning) return;
      bagScanState.error = '';
      bagScanState.compressingSlot = idx;
      render();
      try {
        const compressed = await AI.compressImageFile(file, 1280, 0.82);
        bagScanState.photos[idx] = compressed;
      } catch (err) {
        bagScanState.error = err && err.message ? err.message : 'Could not load image.';
      } finally {
        bagScanState.compressingSlot = -1;
        render();
      }
    },
    removeBagPhoto(idx) {
      if (bagScanState.scanning) return;
      bagScanState.photos[idx] = null;
      bagScanState.error = '';
      render();
    },
    async scanBagPhotos() {
      const photos = bagScanState.photos.filter(Boolean);
      if (photos.length === 0 || bagScanState.scanning) return;
      if (!AI.isConfigured(aiConfig)) {
        bagScanState.error = 'Add a free Gemini API key in Settings & Sync first.';
        render();
        return;
      }
      const token = ++bagScanState.scanToken;
      bagScanState.scanning = true;
      bagScanState.error = '';
      render();
      try {
        const result = await AI.scanCoffeeBag(aiConfig, photos, state.beans, state.defaultDose);
        if (token !== bagScanState.scanToken) return;
        aiConfig = AI.loadConfig();
        const b = result.bag;
        if (b.name) bagDraft.name = b.name;
        if (b.subtitle) bagDraft.subtitle = b.subtitle;
        bagDraft.roast = b.roast;
        bagDraft.decaf = b.decaf;
        bagDraft.process = b.process;
        bagDraft.density = b.density;
        if (b.roastDate) {
          bagDraft.roastDate = b.roastDate;
          bagScanState.roastDateMissing = false;
        } else {
          bagScanState.roastDateMissing = true;
        }
        bagDraft.notes = b.notes || '';
        bagDraft.overrideGrind = b.grind;
        bagDraft.overrideTemp = b.temp;
        bagDraft.overrideStrength = b.strength;
        bagDraft.overrideYieldMin = b.targetYieldMin;
        bagDraft.overrideYieldMax = b.targetYieldMax;
        bagDraft.overrideTimeMin = b.targetTimeMin;
        bagDraft.overrideTimeMax = b.targetTimeMax;
        bagDraft.overrideManualStop = b.manualStop;
        bagScanState.scanned = true;
        bagScanState.tastingNotes = b.tastingNotes || '';
        bagScanState.rationale = b.rationale || '';
        showToast(`Bag read via ${result.modelUsed}`);
      } catch (err) {
        if (token !== bagScanState.scanToken) return;
        bagScanState.error = err && err.message ? err.message : 'Scan failed. Try again.';
      } finally {
        if (token === bagScanState.scanToken) {
          bagScanState.scanning = false;
          render();
        }
      }
    },
    saveNewBag() {
      if (bagScanState.scanning) return;
      const name = (bagDraft.name || '').trim() || `New ${bagDraft.roast} bag`;
      const est = D.estimateNewBag(bagDraft, state.beans, state.defaultDose);
      const targetSlot = bagDraft.targetSlot;
      const nowIso = new Date().toISOString();
      if (targetSlot > 0) {
        const existing = state.beans.find(b => b.slot === targetSlot);
        if (existing) { existing.slot = 0; existing.updatedAt = nowIso; }
      }
      const storage = D.beanStorageMode(bagDraft);
      state.beans.push({
        id: 'b_' + Date.now(),
        name,
        subtitle: (bagDraft.subtitle || '').trim(),
        roast: bagDraft.roast,
        decaf: bagDraft.decaf,
        process: bagDraft.process,
        density: bagDraft.density,
        roastDate: bagDraft.roastDate,
        storage,
        frozen: storage !== 'fresh',
        restedBeforeFreeze: bagDraft.restedBeforeFreeze,
        thawedDate: bagDraft.thawedDate,
        slot: targetSlot,
        grind: est.grind,
        temp: est.temp,
        strength: est.strength,
        dose: est.dose,
        targetYieldMin: est.targetYieldMin,
        targetYieldMax: est.targetYieldMax,
        manualStop: est.manualStop,
        targetTimeMin: est.targetTimeMin,
        targetTimeMax: est.targetTimeMax,
        notes: (bagDraft.notes || '').trim(),
        coachCue: est.isCustom || bagScanState.scanned ? (bagScanState.rationale || 'Custom starting point') : `Estimated from ${est.notes[0]}`,
        lastShot: null,
        updatedAt: nowIso
      });
      saveState();
      bagDraft = createEmptyBagDraft();
      bagScanState = createEmptyBagScanState();
      screen = targetSlot > 0 ? 'bar' : 'shelf';
      render();
      showToast(`Added ${name}`);
    },
    openAiChat,
    openAiFromCoach() {
      if (!pendingCoach) {
        openAiChat();
        return;
      }
      const beanId = pendingCoach.beanId;
      const shotCopy = { ...pendingCoach.shot };
      persistPendingCoach(false);
      screen = 'bar';
      render();
      openAiChat(beanId, shotCopy);
    },
    setAiChatBean(beanId) {
      abortAiRequest();
      aiChat.beanId = beanId || '';
      aiChat.error = '';
      aiChat.lastFailedPrompt = '';
      renderAiChatModal();
    },
    clearAiChat() {
      abortAiRequest();
      setAiMessages(aiChat.beanId, []);
      aiChat.error = '';
      aiChat.lastFailedPrompt = '';
      renderAiChatModal();
    },
    sendAiQuick(text) {
      const inp = document.getElementById('aiChatInput');
      if (inp) inp.value = text;
      window.__app.sendAiMessage(text);
    },
    retryAiMessage() {
      if (!aiChat.lastFailedPrompt || aiChat.loading) return;
      const retryText = aiChat.lastFailedPrompt;
      aiChat.lastFailedPrompt = '';
      window.__app.sendAiMessage(retryText);
    },
    async sendAiMessage(overrideText) {
      if (aiChat.loading) return;
      const inp = document.getElementById('aiChatInput');
      const msg = String(overrideText != null ? overrideText : (inp ? inp.value : '')).trim();
      if (!msg) return;
      if (inp) inp.value = '';
      const activeBeanId = aiChat.beanId;
      const activeKey = aiThreadKey(activeBeanId);
      const thread = getAiMessages(activeBeanId);
      const historyBefore = thread.slice();
      thread.push({ role: 'user', text: msg });
      const controller = new AbortController();
      aiAbortController = controller;
      aiChat.loading = true;
      aiChat.streamingText = '';
      aiChat.error = '';
      aiChat.lastFailedPrompt = '';
      renderAiChatModal();
      try {
        const selectedBean = activeBeanId ? findBean(activeBeanId) : null;
        const reply = await AI.askBarista(aiConfig, historyBefore, msg, {
          selectedBean,
          allBeans: state.beans,
          shots: state.shots,
          defaultDose: state.defaultDose,
          pendingShot: aiChat.pendingShotByBean[activeKey] || null
        }, (partialText) => {
          if (aiAbortController !== controller) return;
          aiChat.streamingText = partialText;
          if (!aiChat.open || aiChat.beanId !== activeBeanId) return;
          const bubble = document.getElementById('aiStreamBubble');
          if (bubble) {
            const visible = stripPartialRecipeFence(partialText);
            if (visible) {
              bubble.classList.remove('muted');
              bubble.innerHTML = formatAiText(visible);
            }
          }
          const threadEl = document.getElementById('aiThread');
          if (threadEl) threadEl.scrollTop = threadEl.scrollHeight;
        }, controller.signal);
        if (aiAbortController !== controller) return;
        aiConfig = AI.loadConfig();
        getAiMessages(activeBeanId).push({
          role: 'assistant',
          beanId: activeBeanId,
          text: reply.text,
          suggestion: reply.suggestion,
          applied: false,
          prevValues: null
        });
        delete aiChat.pendingShotByBean[activeKey];
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        getAiMessages(activeBeanId).pop();
        aiChat.error = err && err.message ? err.message : 'Unable to reach Gemini API.';
        aiChat.lastFailedPrompt = msg;
      } finally {
        if (aiAbortController === controller) {
          aiAbortController = null;
          aiChat.loading = false;
          aiChat.streamingText = '';
          if (aiChat.open) renderAiChatModal();
        }
      }
    },
    applyAiSuggestion(msgIndex) {
      const m = getAiMessages(aiChat.beanId)[msgIndex];
      const bean = m && m.beanId ? findBean(m.beanId) : null;
      if (!m || !m.suggestion || !bean || m.applied) return;
      m.prevValues = {
        grind: bean.grind,
        dose: bean.dose,
        temp: bean.temp,
        strength: bean.strength,
        targetYieldMin: bean.targetYieldMin,
        targetYieldMax: bean.targetYieldMax,
        targetTimeMin: bean.targetTimeMin,
        targetTimeMax: bean.targetTimeMax,
        manualStop: Boolean(bean.manualStop),
        notes: bean.notes || '',
        coachCue: bean.coachCue || ''
      };
      const s = m.suggestion;
      if (s.grind != null) bean.grind = s.grind;
      if (s.dose != null) bean.dose = s.dose;
      if (s.temp) bean.temp = s.temp;
      if (s.strength != null) bean.strength = s.strength;
      if (s.targetYieldMin != null) bean.targetYieldMin = s.targetYieldMin;
      if (s.targetYieldMax != null) bean.targetYieldMax = s.targetYieldMax;
      else if (s.targetYieldMin != null) bean.targetYieldMax = s.targetYieldMin;
      if (s.targetTimeMin != null) bean.targetTimeMin = s.targetTimeMin;
      if (s.targetTimeMax != null) bean.targetTimeMax = s.targetTimeMax;
      else if (s.targetTimeMin != null) bean.targetTimeMax = s.targetTimeMin;
      if (typeof s.manualStop === 'boolean') bean.manualStop = s.manualStop;
      if (s.noteAppend) {
        bean.notes = bean.notes ? `${bean.notes} ${s.noteAppend}` : s.noteAppend;
      }
      if (s.summary) bean.coachCue = s.summary;
      bean.updatedAt = new Date().toISOString();
      m.applied = true;
      saveState();
      render();
      renderAiChatModal();
      showToast(`Updated ${bean.name}`);
    },
    undoAiSuggestion(msgIndex) {
      const m = getAiMessages(aiChat.beanId)[msgIndex];
      const bean = m && m.beanId ? findBean(m.beanId) : null;
      if (!m || !m.prevValues || !bean || !m.applied) return;
      Object.assign(bean, m.prevValues);
      bean.updatedAt = new Date().toISOString();
      m.applied = false;
      m.prevValues = null;
      saveState();
      render();
      renderAiChatModal();
      showToast(`Reverted ${bean.name}`);
    },
    setAiKeyDraft(val) {
      aiKeyDraft = val;
      aiKeyError = '';
    },
    async testAiKey() {
      const inp = document.getElementById('aiApiKey');
      const key = ((inp ? inp.value : aiKeyDraft) || '').trim();
      aiKeyDraft = key;
      aiKeyError = '';
      aiKeyStatus = { mode: 'syncing', text: 'Testing...' };
      render();
      const res = await AI.testApiKey(key);
      if (res.ok) {
        aiConfig = res.config;
        aiKeyDraft = res.config.apiKey;
        aiKeyStatus = { mode: 'ok', text: res.primary };
        showToast(`Gemini ready (${res.primary})`);
      } else {
        aiKeyStatus = { mode: 'error', text: 'Check key' };
        aiKeyError = res.error || 'Gemini test failed.';
      }
      render();
    },
    setAiModel(modelId) {
      aiConfig = AI.saveConfig({ ...aiConfig, model: modelId });
      aiKeyStatus = { mode: 'ok', text: modelId || 'Auto Flash' };
      render();
    },
    clearAiKey() {
      aiConfig = AI.saveConfig({ apiKey: '', model: '', fallbackModel: '', availableModels: [] });
      aiKeyDraft = '';
      aiKeyError = '';
      aiKeyStatus = { mode: 'idle', text: 'Not configured' };
      render();
      showToast('Gemini API key cleared');
    },
    setHistoryFilter(v) { historyFilter = v; render(); },
    toggleTheme() {
      state.theme = state.theme === 'light' ? 'dark' : 'light';
      saveState();
      render();
    },
    toggleSound() { state.soundHaptics = !state.soundHaptics; saveState(); render(); },
    stepDefaultDose(d) {
      state.defaultDose = D.clamp(Math.round((state.defaultDose + d) * 2) / 2, 14, 24);
      saveState();
      render();
    },
    cycleIdle() {
      const opts = [5, 10, 15, 30];
      state.idleMinutes = opts[(opts.indexOf(state.idleMinutes) + 1) % opts.length];
      saveState();
      render();
    },
    setSyncDraft(field, val) {
      if (field === 'gistId') syncGistDraft = val;
      if (field === 'token') syncTokenDraft = val;
    },
    saveSync() {
      const gEl = document.getElementById('syncGistId');
      const tEl = document.getElementById('syncToken');
      syncConfig.gistId = ((gEl ? gEl.value : syncGistDraft) || '').trim();
      syncConfig.token = ((tEl ? tEl.value : syncTokenDraft) || '').trim();
      syncGistDraft = syncConfig.gistId;
      syncTokenDraft = syncConfig.token;
      saveSyncConfig();
      syncWithGist(false);
    },
    copyPairingLink() {
      if (!syncConfig.gistId || !syncConfig.token) {
        showToast('Save Gist ID and token first');
        return;
      }
      const incEl = document.getElementById('pairIncludeAi');
      const includeAi = incEl ? Boolean(incEl.checked) : false;
      const payload = encodePairingPayload(syncConfig.gistId, syncConfig.token, includeAi);
      const url = `${location.origin}${location.pathname}#pair=${payload}`;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(() => showToast(includeAi && aiConfig.apiKey ? 'Pairing link copied (with AI key)' : 'Pairing link copied')).catch(() => prompt('Copy pairing link:', url));
      } else {
        prompt('Copy pairing link:', url);
      }
    },
    exportJson() {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const href = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = href;
      a.download = 'lindsey-espresso-bar-backup.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(href), 1000);
      showToast('Exported JSON backup');
    },
    importJson(input) {
      const file = input.files && input.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const data = sanitizeStatePayload(JSON.parse(reader.result));
          if (data && Array.isArray(data.beans) && Array.isArray(data.shots)) {
            data.beans = enforceUniqueSlots(data.beans);
            state = data;
            saveState();
            render();
            showToast('Imported JSON backup');
          } else {
            showToast('Invalid backup structure');
          }
        } catch (e) {
          showToast('Invalid JSON file');
        }
      };
      reader.readAsText(file);
    },
    resetSeed() {
      if (!confirm('Reset local data to the Dec 19, 2026 Gemini notebook defaults?')) return;
      state = D.cloneSeedState();
      heroOverrideId = '';
      saveState();
      screen = 'bar';
      render();
      showToast('Reset to notebook defaults');
    }
  };

  function saveLoggedShot(bean, shotData, adviceText) {
    const now = new Date();
    const todayIso = now.toISOString().slice(0, 10);
    const createdAt = now.toISOString();
    const shotRecord = {
      id: 's_' + Date.now(),
      beanId: bean.id,
      beanName: bean.name,
      ...shotData,
      at: todayIso,
      createdAt,
      advice: adviceText || 'Logged pull'
    };
    bean.dose = shotData.dose;
    bean.lastShot = { ...shotData, at: todayIso, createdAt };
    bean.updatedAt = createdAt;
    state.lastPulledBeanId = bean.id;
    state.shots.unshift(shotRecord);
    saveState();
    return shotRecord;
  }

  function persistPendingCoach(applyRecipeUpdates) {
    if (!pendingCoach) return;
    const p = pendingCoach;
    const b = findBean(p.beanId);
    const existingShot = state.shots.find(s => s.id === p.shotId);
    if (b && applyRecipeUpdates) {
      b.grind = p.res.nextGrind;
      b.temp = p.res.nextTemp;
      b.strength = p.res.nextStrength;
      b.manualStop = p.res.nextManualStop;
      b.targetYieldMin = p.res.nextYieldMin;
      b.targetYieldMax = p.res.nextYieldMax;
      b.coachCue = p.res.action;
      b.updatedAt = new Date().toISOString();
    }
    if (existingShot) {
      existingShot.advice = applyRecipeUpdates ? p.res.action : 'Saved shot for Barista AI review';
    }
    pendingCoach = null;
    saveState();
  }

  const standbyOverlayEl = document.getElementById('standbyOverlay');
  standbyOverlayEl.onclick = () => window.__app.go('bar');
  standbyOverlayEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      window.__app.go('bar');
    }
  });

  const modalLayerEl = document.getElementById('modalLayer');
  modalLayerEl.addEventListener('click', (e) => {
    if (e.target === modalLayerEl) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modalLayerEl.classList.contains('hidden')) {
      closeModal();
    }
    resetIdleTimer();
  });
  document.addEventListener('pointerdown', () => {
    if (!wakeLockRef) requestWakeLock();
    resetIdleTimer();
  }, { passive: true });

  window.addEventListener('online', () => {
    if (syncDirty && syncConfig.gistId && syncConfig.token) {
      syncWithGist(true);
    }
  });

  const hasPendingPair = checkPairingHash();
  render();
  requestWakeLock();
  resetIdleTimer();

  if (hasPendingPair) {
    openPairingConfirmModal();
  } else if (syncConfig.gistId && syncConfig.token) {
    syncWithGist(true);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      requestWakeLock();
      if (syncConfig.gistId && syncConfig.token && Date.now() - lastVisibilitySyncMs > 15000) {
        syncWithGist(true);
      }
    }
  });
})();
