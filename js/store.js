const I = window.EspressoIcons;
const D = window.EspressoData;
const AI = window.EspressoAI;

export const STORAGE_KEY = 'espresso_bar_state_v1';
export const SYNC_CONFIG_KEY = 'espresso_bar_sync_v1';
export const AI_STARTER_CHIPS_BEAN = ['Runs too fast', 'Tastes sour', 'Bitter / woody finish', 'Dial for milk'];
export const AI_STARTER_CHIPS_ALL = ['Compare my active beans', 'Decaf dial-in tips', 'Which bean for milk?', 'Why do thawed beans speed up?'];

let autoSyncHook = null;
let toastTimer = null;

export function registerAutoSync(fn) {
  autoSyncHook = fn;
}

export function createEmptyBagScanState() {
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

export function createEmptyBagDraft() {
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

export function sanitizeBean(raw) {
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

export function sanitizeShot(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 80) : '';
  const beanId = typeof raw.beanId === 'string' && raw.beanId.trim() ? raw.beanId.trim().slice(0, 80) : '';
  if (!id || !beanId) return null;
  const rawY = raw.yieldG;
  const parsedY = (rawY !== null && rawY !== undefined && rawY !== '' && Number.isFinite(Number(rawY)))
    ? D.clamp(Math.round(Number(rawY)), 0, 100)
    : 36;
  const rawT = raw.tasteLevel;
  const parsedT = (rawT !== null && rawT !== undefined && rawT !== '' && Number.isFinite(Number(rawT)) && Number(rawT) >= 1 && Number(rawT) <= 5)
    ? Math.round(Number(rawT))
    : null;
  const rawV = raw.verdict;
  const parsedV = (rawV !== null && rawV !== undefined && rawV !== '' && Number.isFinite(Number(rawV)) && Number(rawV) >= 1 && Number(rawV) <= 5)
    ? Math.round(Number(rawV))
    : null;
  return {
    ...raw,
    id,
    beanId,
    beanName: String(raw.beanName || '').slice(0, 80),
    grind: D.clamp(Math.round(Number(raw.grind) || 10), 1, 25),
    temp: D.TEMPS.includes(raw.temp) ? raw.temp : 'Med',
    strength: D.clamp(Math.round(Number(raw.strength) || 3), 1, 3),
    dose: D.clamp(Math.round((Number(raw.dose) || 18) * 2) / 2, 14, 24),
    yieldG: parsedY,
    timeS: D.clamp(Math.round(Number(raw.timeS) || 27), 5, 70),
    tasteLevel: parsedT,
    verdict: parsedV,
    tags: Array.isArray(raw.tags) ? raw.tags.map(t => String(t).slice(0, 32)).slice(0, 10) : [],
    at: String(raw.at || '').slice(0, 32),
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt.slice(0, 40) : '',
    advice: String(raw.advice || '').slice(0, 300)
  };
}

export function sanitizeStatePayload(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.beans) || !Array.isArray(raw.shots)) return null;
  const beans = raw.beans.map(sanitizeBean).filter(Boolean);
  const shots = raw.shots.map(sanitizeShot).filter(Boolean);
  return {
    ...D.cloneSeedState(),
    ...raw,
    theme: raw.theme === 'dark' ? 'dark' : (raw.theme === 'light' ? 'light' : 'auto'),
    defaultDose: D.clamp(Math.round((Number(raw.defaultDose) || 18) * 2) / 2, 14, 24),
    idleMinutes: [0, 5, 10, 15, 30].includes(Number(raw.idleMinutes)) ? Number(raw.idleMinutes) : 10,
    soundHaptics: raw.soundHaptics !== false,
    todOverride: raw.todOverride && D.TOD_META[raw.todOverride] ? raw.todOverride : '',
    beans,
    shots
  };
}

export function enforceUniqueSlots(beans) {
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

function latestBeanActivityMs(bean, shots) {
  let latest = Date.parse(bean.updatedAt || 0) || 0;
  if (bean.lastShot) {
    const ls = Date.parse(bean.lastShot.createdAt || bean.lastShot.at || 0) || 0;
    if (ls > latest) latest = ls;
  }
  if (Array.isArray(shots)) {
    for (const s of shots) {
      if (s.beanId === bean.id) {
        const st = Date.parse(s.createdAt || s.at || 0) || 0;
        if (st > latest) latest = st;
      }
    }
  }
  return latest;
}

export function syncCategorySlots(beans, shots) {
  const out = beans.map(b => ({ ...b, slot: 0 }));
  for (let slot = 1; slot <= 3; slot++) {
    const candidates = out.filter(b => D.beanCategorySlot(b) === slot);
    if (candidates.length === 0) continue;
    candidates.sort((a, b) => latestBeanActivityMs(b, shots) - latestBeanActivityMs(a, shots));
    candidates[0].slot = slot;
  }
  return out;
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = sanitizeStatePayload(JSON.parse(raw));
      if (parsed && parsed.beans.length > 0) {
        parsed.beans = syncCategorySlots(parsed.beans, parsed.shots);
        return parsed;
      }
    }
  } catch (e) {}
  const seed = D.cloneSeedState();
  seed.beans = syncCategorySlots(seed.beans, seed.shots);
  return seed;
}

export const DEFAULT_SYNC_REPO = 'ljonestz/espresso-bar';
export const DEFAULT_SYNC_BRANCH = 'data';
export const DEFAULT_SYNC_PATH = 'bar-data.json';

export function isSyncConfigured(cfg) {
  const c = cfg || {};
  if (!c.token || !String(c.token).trim()) return false;
  if (c.mode === 'gist') return Boolean(c.gistId && String(c.gistId).trim());
  return Boolean((c.repo || DEFAULT_SYNC_REPO).trim() && (c.branch || DEFAULT_SYNC_BRANCH).trim() && (c.path || DEFAULT_SYNC_PATH).trim());
}

export function loadSyncConfig() {
  const base = {
    mode: 'repo',
    repo: DEFAULT_SYNC_REPO,
    branch: DEFAULT_SYNC_BRANCH,
    path: DEFAULT_SYNC_PATH,
    gistId: '',
    token: '',
    filename: 'espresso-bar-data.json',
    lastSyncedAt: ''
  };
  try {
    const raw = localStorage.getItem(SYNC_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        const inferredMode = parsed.mode === 'repo' || parsed.mode === 'gist'
          ? parsed.mode
          : (parsed.gistId ? 'gist' : 'repo');
        return {
          ...base,
          ...parsed,
          mode: inferredMode,
          repo: parsed.repo || DEFAULT_SYNC_REPO,
          branch: parsed.branch || DEFAULT_SYNC_BRANCH,
          path: parsed.path || DEFAULT_SYNC_PATH
        };
      }
    }
  } catch (e) {}
  return base;
}

const initialSyncConfig = loadSyncConfig();
const initialAiConfig = AI.loadConfig();

export const app = {
  state: loadState(),
  syncConfig: initialSyncConfig,
  aiConfig: initialAiConfig,
  aiKeyStatus: { mode: initialAiConfig.apiKey ? 'ok' : 'idle', text: initialAiConfig.apiKey ? (initialAiConfig.model || 'Key saved') : 'Not configured' },
  syncStatus: { mode: isSyncConfigured(initialSyncConfig) ? 'idle' : 'local', text: isSyncConfigured(initialSyncConfig) ? 'Ready' : 'Local' },
  screen: 'bar',
  heroOverrideId: '',
  loggingBeanId: null,
  logDraft: null,
  showAdjust: false,
  showBagMore: false,
  historyFilter: 'all',
  timerInterval: null,
  timerRunning: false,
  timerElapsedMs: 0,
  pendingCoach: null,
  syncInFlight: false,
  syncPending: false,
  syncDirty: false,
  lastVisibilitySyncMs: 0,
  pendingPairingPayload: null,
  aiAbortController: null,
  bagDraft: createEmptyBagDraft(),
  bagScanState: createEmptyBagScanState(),
  aiKeyDraft: initialAiConfig.apiKey || '',
  aiKeyError: '',
  syncModeDraft: initialSyncConfig.mode || 'repo',
  syncRepoDraft: initialSyncConfig.repo || DEFAULT_SYNC_REPO,
  syncBranchDraft: initialSyncConfig.branch || DEFAULT_SYNC_BRANCH,
  syncPathDraft: initialSyncConfig.path || DEFAULT_SYNC_PATH,
  syncGistDraft: initialSyncConfig.gistId || '',
  syncTokenDraft: initialSyncConfig.token || '',
  aiChat: { open: false, beanId: '', threadsByBean: {}, loading: false, streamingText: '', pendingShotByBean: {}, error: '', lastFailedPrompt: '' },
  tipModalOpen: false
};

export function hasUnsavedDraft() {
  return app.screen === 'log' || app.screen === 'newbag' || Boolean(app.aiChat && app.aiChat.open);
}

export function showToast(msg) {
  const el = document.getElementById('toastBanner');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2400);
}

export function saveState() {
  app.state.updatedAt = new Date().toISOString();
  app.syncDirty = true;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(app.state));
  } catch (e) {
    showToast('Warning: device storage is full; export a JSON backup');
  }
  if (typeof autoSyncHook === 'function') autoSyncHook();
}

export function saveSyncConfig() {
  try {
    localStorage.setItem(SYNC_CONFIG_KEY, JSON.stringify(app.syncConfig));
  } catch (e) {}
}

export function esc(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function aiThreadKey(beanId) {
  return beanId || '__all__';
}

export function getAiMessages(beanId) {
  const k = aiThreadKey(beanId);
  if (!Array.isArray(app.aiChat.threadsByBean[k])) app.aiChat.threadsByBean[k] = [];
  return app.aiChat.threadsByBean[k];
}

export function setAiMessages(beanId, arr) {
  app.aiChat.threadsByBean[aiThreadKey(beanId)] = arr;
}

export function resolvedTheme() {
  const mode = app.state.theme;
  if (mode === 'dark' || mode === 'light') return mode;
  if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
  return 'light';
}

export function currentTodKey() {
  if (app.state.todOverride && D.TOD_META[app.state.todOverride]) return app.state.todOverride;
  const h = new Date().getHours();
  if (h < 13) return 'morning';
  if (h < 16) return 'afternoon';
  return 'evening';
}

export function activeBeans() {
  return app.state.beans.filter(b => b.slot > 0).sort((a, b) => a.slot - b.slot);
}

export function shelfBeans() {
  return app.state.beans.filter(b => !b.slot || b.slot === 0);
}

export function todBean() {
  const act = activeBeans();
  if (act.length === 0) return null;
  if (app.heroOverrideId) {
    const overridden = act.find(b => b.id === app.heroOverrideId);
    if (overridden) return overridden;
    app.heroOverrideId = '';
  }
  const lastPulled = app.state.lastPulledBeanId ? act.find(b => b.id === app.state.lastPulledBeanId) : null;
  return lastPulled || act[0];
}

export function beanAgeText(bean) {
  const mode = D.beanStorageMode(bean);
  const age = D.effectiveAge(bean);
  if (mode === 'frozen_dosing') return `Frozen · ${age} d`;
  if (mode === 'thawed') return `Thawed · ${age} d`;
  return `${age} d`;
}

export function findBean(id) {
  return app.state.beans.find(b => b.id === id);
}

export function tempPillHtml(temp, sizeClass) {
  const t = temp || 'Med';
  const cls = t.toLowerCase();
  const icoSize = sizeClass === 'hero' ? 16 : (sizeClass === 'compact' ? 13 : 14);
  return `<span class="temp-pill temp-${cls} ${sizeClass || ''}">${I.tempIcon(t, icoSize)}<span>${esc(t)} temp</span></span>`;
}

export function saveLoggedShot(bean, shotData, adviceText) {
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
  app.state.lastPulledBeanId = bean.id;
  app.state.shots.unshift(shotRecord);
  app.state.beans = syncCategorySlots(app.state.beans, app.state.shots);
  saveState();
  return shotRecord;
}

export function persistPendingCoach(applyRecipeUpdates) {
  if (!app.pendingCoach) return;
  const p = app.pendingCoach;
  const b = findBean(p.beanId);
  const existingShot = app.state.shots.find(s => s.id === p.shotId);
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
  app.pendingCoach = null;
  saveState();
}
