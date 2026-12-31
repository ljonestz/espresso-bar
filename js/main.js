import {
  app,
  createEmptyBagDraft,
  createEmptyBagScanState,
  aiThreadKey,
  getAiMessages,
  setAiMessages,
  sanitizeStatePayload,
  syncCategorySlots,
  isSyncConfigured,
  DEFAULT_SYNC_REPO,
  DEFAULT_SYNC_BRANCH,
  DEFAULT_SYNC_PATH,
  saveState,
  saveSyncConfig,
  todBean,
  findBean,
  saveLoggedShot,
  persistPendingCoach,
  showToast,
  hasUnsavedDraft,
  resolvedTheme
} from './store.js?v=15';
import {
  triggerTickHaptic,
  requestWakeLock,
  hasWakeLock,
  syncStandbyClock,
  resetIdleTimer
} from './haptics.js?v=15';
import {
  initSyncHooks,
  encodePairingPayload,
  checkPairingHash,
  syncRemote
} from './sync.js?v=15';
import {
  renderTopbar,
  renderBar,
  updateLiveTelemetry,
  updateWheelVisual,
  bindWheels,
  renderLogger,
  renderNewBag,
  renderShelf,
  renderHistory,
  renderSettings,
  renderStandby
} from './views.js?v=15';
import {
  abortAiRequest,
  closeModal as closeModalRaw,
  stripPartialRecipeFence,
  formatAiText,
  openPairingConfirmModal,
  renderTipModal,
  renderAiChatModal,
  openEditBean,
  renderCoachModal
} from './modals.js?v=15';

const I = window.EspressoIcons;
const D = window.EspressoData;
const T = window.EspressoTips;
const AI = window.EspressoAI;

function onIdleStandby() {
  app.screen = 'standby';
  render();
}

function resetIdle() {
  resetIdleTimer(onIdleStandby);
}

function closeModal() {
  closeModalRaw(resetIdle);
}

function startTimer() {
  if (app.timerRunning) return;
  app.timerRunning = true;
  const startAt = Date.now() - app.timerElapsedMs;
  app.timerInterval = setInterval(() => {
    app.timerElapsedMs = Date.now() - startAt;
    const el = document.getElementById('timerBtn');
    if (el) el.innerHTML = `${I.uiIcon('timer', 12)}<span>Stop (${(app.timerElapsedMs / 1000).toFixed(1)}s)</span>`;
  }, 100);
  render();
}

function stopTimer(silent) {
  if (!app.timerRunning) return;
  app.timerRunning = false;
  clearInterval(app.timerInterval);
  app.timerInterval = null;
  if (app.logDraft) app.logDraft.timeS = D.clamp(Math.round(app.timerElapsedMs / 1000), 5, 70);
  if (!silent) render();
}

function openLogger(beanId) {
  const b = findBean(beanId);
  if (!b) return;
  stopTimer(true);
  app.timerElapsedMs = 0;
  app.loggingBeanId = b.id;
  app.showAdjust = false;
  app.logDraft = {
    grind: Number(b.grind),
    temp: b.temp,
    strength: Number(b.strength),
    dose: Number(b.dose || app.state.defaultDose),
    yieldG: D.midTarget(b.targetYieldMin, b.targetYieldMax, 36),
    timeS: D.midTarget(b.targetTimeMin, b.targetTimeMax, 27),
    tasteLevel: null,
    tags: [],
    verdict: null
  };
  app.screen = 'log';
  render();
}

function openAiChat(beanId, pendingShotObj, prefillPrompt) {
  const fallbackHero = todBean();
  const targetId = beanId !== undefined ? beanId : (fallbackHero ? fallbackHero.id : '');
  const key = aiThreadKey(targetId);
  app.aiChat.beanId = targetId;
  if (pendingShotObj) {
    app.aiChat.pendingShotByBean[key] = pendingShotObj;
  }
  app.aiChat.error = '';
  app.aiChat.lastFailedPrompt = '';
  app.aiChat.open = true;
  app.tipModalOpen = false;
  renderAiChatModal();
  if (prefillPrompt && AI.isConfigured(app.aiConfig)) {
    sendAiMessage(prefillPrompt);
  }
}

async function sendAiMessage(overrideText) {
  if (app.aiChat.loading) return;
  const inp = document.getElementById('aiChatInput');
  const msg = String(overrideText != null ? overrideText : (inp ? inp.value : '')).trim();
  if (!msg) return;
  if (inp) inp.value = '';
  const activeBeanId = app.aiChat.beanId;
  const activeKey = aiThreadKey(activeBeanId);
  const thread = getAiMessages(activeBeanId);
  const historyBefore = thread.slice();
  thread.push({ role: 'user', text: msg });
  const controller = new AbortController();
  app.aiAbortController = controller;
  app.aiChat.loading = true;
  app.aiChat.streamingText = '';
  app.aiChat.error = '';
  app.aiChat.lastFailedPrompt = '';
  renderAiChatModal();
  try {
    const selectedBean = activeBeanId ? findBean(activeBeanId) : null;
    const reply = await AI.askBarista(app.aiConfig, historyBefore, msg, {
      selectedBean,
      allBeans: app.state.beans,
      shots: app.state.shots,
      defaultDose: app.state.defaultDose,
      pendingShot: app.aiChat.pendingShotByBean[activeKey] || null
    }, (partialText) => {
      if (app.aiAbortController !== controller) return;
      app.aiChat.streamingText = partialText;
      if (!app.aiChat.open || app.aiChat.beanId !== activeBeanId) return;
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
    if (app.aiAbortController !== controller) return;
    app.aiConfig = AI.loadConfig();
    getAiMessages(activeBeanId).push({
      role: 'assistant',
      beanId: activeBeanId,
      text: reply.text,
      suggestion: reply.suggestion,
      applied: false,
      prevValues: null
    });
    delete app.aiChat.pendingShotByBean[activeKey];
  } catch (err) {
    if (err && err.name === 'AbortError') return;
    getAiMessages(activeBeanId).pop();
    app.aiChat.error = err && err.message ? err.message : 'Unable to reach Gemini API.';
    app.aiChat.lastFailedPrompt = msg;
  } finally {
    if (app.aiAbortController === controller) {
      app.aiAbortController = null;
      app.aiChat.loading = false;
      app.aiChat.streamingText = '';
      if (app.aiChat.open) renderAiChatModal();
    }
  }
}

function render() {
  const theme = resolvedTheme();
  document.documentElement.setAttribute('data-theme', theme);
  const hero = todBean();
  const activeSlot = hero && hero.slot ? hero.slot : 1;
  document.documentElement.setAttribute('data-slot', String(activeSlot));
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', theme === 'dark' ? '#0D0B09' : '#F4F2EE');
  renderTopbar();

  const standby = document.getElementById('standbyOverlay');
  syncStandbyClock(renderStandby);
  if (app.screen === 'standby') {
    renderStandby();
    standby.classList.remove('hidden');
    return;
  }
  standby.classList.add('hidden');

  const body = document.getElementById('appBody');
  if (app.screen === 'bar') body.innerHTML = renderBar();
  else if (app.screen === 'log') { body.innerHTML = renderLogger(); bindWheels(); }
  else if (app.screen === 'newbag') body.innerHTML = renderNewBag();
  else if (app.screen === 'shelf') body.innerHTML = renderShelf();
  else if (app.screen === 'history') body.innerHTML = renderHistory();
  else if (app.screen === 'settings') body.innerHTML = renderSettings();
}

function go(scr) {
  if (scr === 'log' && !app.logDraft) {
    const hero = todBean();
    if (hero) openLogger(hero.id);
    return;
  }
  stopTimer(true);
  app.screen = scr;
  render();
  resetIdle();
}

function cycleTod() {
  const order = ['auto', 'morning', 'afternoon', 'evening'];
  const cur = app.state.todOverride || 'auto';
  const next = order[(order.indexOf(cur) + 1) % order.length];
  app.state.todOverride = next === 'auto' ? '' : next;
  app.heroOverrideId = '';
  saveState();
  render();
  showToast(app.state.todOverride ? `Previewing ${D.TOD_META[app.state.todOverride].label}` : 'Time-of-day set to Auto');
}

function setBag(k, v) {
  app.bagDraft[k] = v;
  if (k === 'roast' || k === 'decaf') {
    app.bagDraft.targetSlot = D.beanCategorySlot(app.bagDraft);
  }
  if (k !== 'name' && k !== 'subtitle' && k !== 'notes') render();
}

const clickActions = {
  go(el) { go(el.dataset.screen || 'bar'); },
  promoteHero(el) {
    const id = el.dataset.id;
    if (id && findBean(id)) {
      app.heroOverrideId = id;
      triggerTickHaptic(false, true);
      render();
    }
  },
  cycleTod() { cycleTod(); },
  confirmPairing() {
    if (!app.pendingPairingPayload) return;
    const decoded = app.pendingPairingPayload;
    app.pendingPairingPayload = null;
    app.syncConfig.mode = decoded.mode === 'gist' ? 'gist' : 'repo';
    app.syncConfig.repo = decoded.repo || DEFAULT_SYNC_REPO;
    app.syncConfig.branch = decoded.branch || DEFAULT_SYNC_BRANCH;
    app.syncConfig.path = decoded.path || DEFAULT_SYNC_PATH;
    app.syncConfig.gistId = decoded.gistId || '';
    app.syncConfig.token = decoded.token;
    app.syncModeDraft = app.syncConfig.mode;
    app.syncRepoDraft = app.syncConfig.repo;
    app.syncBranchDraft = app.syncConfig.branch;
    app.syncPathDraft = app.syncConfig.path;
    app.syncGistDraft = app.syncConfig.gistId;
    app.syncTokenDraft = app.syncConfig.token;
    saveSyncConfig();
    if (decoded.apiKey) {
      app.aiConfig = AI.saveConfig({
        apiKey: decoded.apiKey,
        model: decoded.model || '',
        fallbackModel: '',
        availableModels: []
      });
      app.aiKeyDraft = decoded.apiKey;
      app.aiKeyStatus = { mode: 'ok', text: app.aiConfig.model || 'Paired key' };
    }
    closeModal();
    showToast('Device paired - syncing...');
    syncRemote(false);
  },
  cancelPairing() {
    app.pendingPairingPayload = null;
    closeModal();
    showToast('Pairing cancelled');
  },
  nextTip() {
    T.nextTipForBean(todBean());
    render();
  },
  openTipModal() { renderTipModal(); },
  prevTipModal() {
    T.prevTip();
    render();
    renderTipModal();
  },
  nextTipModal() {
    T.nextTipForBean(todBean());
    render();
    renderTipModal();
  },
  askAiAboutTip() {
    const hero = todBean();
    const tip = T.currentTipForBean(hero);
    const q = `Tell me more about "${tip.topic}" (note: "${tip.text}") and how it applies to dialing in my espresso on the ES501.`;
    openAiChat(hero ? hero.id : '', null, q);
  },
  openHistory(el) {
    app.historyFilter = el.dataset.id || 'all';
    closeModal();
    app.screen = 'history';
    render();
  },
  syncNow(el) {
    const silent = el.dataset.silent === 'true';
    syncRemote(silent);
  },
  openLogger(el) { openLogger(el.dataset.id); },
  editBean(el) { openEditBean(el.dataset.id); },
  closeModal() { closeModal(); },
  toggleTimer() { if (app.timerRunning) stopTimer(); else startTimer(); },
  resetTimer() {
    stopTimer(true);
    app.timerElapsedMs = 0;
    render();
  },
  stepLog(el) {
    if (!app.logDraft) return;
    const field = el.dataset.field;
    const delta = Number(el.dataset.delta);
    if (field === 'grind') {
      app.logDraft.grind = D.clamp(app.logDraft.grind + delta, 1, 25);
      triggerTickHaptic(app.logDraft.grind % 5 === 0, true);
      const out = document.getElementById('logGrindVal');
      if (out) out.textContent = app.logDraft.grind;
      return;
    }
    if (field === 'dose') {
      app.logDraft.dose = D.clamp(Math.round((app.logDraft.dose + delta) * 2) / 2, 14, 24);
      triggerTickHaptic(false, true);
      const out = document.getElementById('logDoseVal');
      if (out) out.textContent = `${Number(app.logDraft.dose).toFixed(1)} g`;
      updateLiveTelemetry();
      return;
    }
    if (field === 'yieldG') {
      app.logDraft.yieldG = D.clamp(app.logDraft.yieldG + delta, 0, 65);
      triggerTickHaptic(app.logDraft.yieldG % 5 === 0, true);
      updateWheelVisual('yieldG', app.logDraft.yieldG);
      return;
    }
    if (field === 'timeS') {
      app.logDraft.timeS = D.clamp(app.logDraft.timeS + delta, 5, 70);
      triggerTickHaptic(app.logDraft.timeS % 5 === 0, true);
      updateWheelVisual('timeS', app.logDraft.timeS);
    }
  },
  setLogField(el) {
    if (!app.logDraft) return;
    const field = el.dataset.field;
    const val = el.dataset.type === 'number' ? Number(el.dataset.val) : el.dataset.val;
    if ((field === 'tasteLevel' || field === 'verdict') && app.logDraft[field] === val) {
      app.logDraft[field] = null;
    } else {
      app.logDraft[field] = val;
    }
    render();
  },
  toggleAdjust() { app.showAdjust = !app.showAdjust; render(); },
  toggleTag(el) {
    if (!app.logDraft) return;
    const tag = el.dataset.val;
    const i = app.logDraft.tags.indexOf(tag);
    if (i >= 0) app.logDraft.tags.splice(i, 1);
    else app.logDraft.tags.push(tag);
    render();
  },
  submitShot() {
    stopTimer(true);
    const bean = findBean(app.loggingBeanId);
    if (!bean || !app.logDraft) return;
    const shot = { ...app.logDraft, tags: [...app.logDraft.tags] };
    const res = D.runCoach(bean, shot);
    const savedShot = saveLoggedShot(bean, shot, 'Logged pull');
    app.pendingCoach = { beanId: bean.id, shotId: savedShot.id, shot: savedShot, res };
    delete app.aiChat.pendingShotByBean[aiThreadKey(bean.id)];
    renderCoachModal(bean, shot, res);
  },
  saveCoachOnly() {
    app.pendingCoach = null;
    closeModal();
    app.screen = 'bar';
    render();
    showToast('Shot saved (recipe unchanged)');
  },
  applyCoach() {
    if (!app.pendingCoach) return;
    persistPendingCoach(true);
    closeModal();
    app.screen = 'bar';
    render();
    showToast('Shot saved and bar card updated');
  },
  saveBeanEdit(el) {
    const b = findBean(el.dataset.id);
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
  deleteBean(el) {
    const beanId = el.dataset.id;
    const b = findBean(beanId);
    if (!b) return;
    if (app.state.beans.length <= 1) {
      showToast('Keep at least one bag in the bar');
      return;
    }
    if (!confirm(`Delete "${b.name}"? Shot history entries for it will remain unless deleted individually.`)) return;
    app.state.beans = app.state.beans.filter(x => x.id !== beanId);
    if (app.heroOverrideId === beanId) app.heroOverrideId = '';
    if (app.state.lastPulledBeanId === beanId) app.state.lastPulledBeanId = app.state.beans[0] ? app.state.beans[0].id : '';
    saveState();
    closeModal();
    render();
    showToast(`Deleted ${b.name}`);
  },
  deleteShot(el) {
    const shotId = el.dataset.id;
    if (!confirm('Delete this logged shot?')) return;
    app.state.shots = app.state.shots.filter(s => s.id !== shotId);
    saveState();
    render();
    showToast('Shot deleted');
  },
  swapSlot(el) {
    const sel = document.getElementById('swapTargetId');
    if (!sel) return;
    const a = findBean(el.dataset.id);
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
  swapShelfIntoSlot(el) {
    const shelfId = el.dataset.id;
    const slot = Number(el.dataset.slot);
    const cur = app.state.beans.find(x => x.slot === slot);
    const inc = findBean(shelfId);
    const nowIso = new Date().toISOString();
    if (cur) { cur.slot = 0; cur.updatedAt = nowIso; }
    if (inc) { inc.slot = slot; inc.updatedAt = nowIso; }
    saveState();
    app.screen = 'bar';
    render();
    if (inc) showToast(`${inc.name} moved to ${(D.SLOT_META[slot] || {}).label || `Slot ${slot}`}`);
  },
  setBag(el) {
    const field = el.dataset.field;
    let val = el.dataset.val;
    if (el.dataset.type === 'bool') val = val === 'true';
    else if (el.dataset.type === 'number') val = Number(val);
    setBag(field, val);
  },
  setBagStorage(el) {
    const mode = el.dataset.val;
    app.bagDraft.storage = mode;
    app.bagDraft.frozen = mode !== 'fresh';
    render();
  },
  toggleBagMore() { app.showBagMore = !app.showBagMore; render(); },
  overrideBagGrind(el) { app.bagDraft.overrideGrind = D.clamp(Number(el.dataset.val), 1, 25); render(); },
  cycleBagTemp(el) {
    const cur = el.dataset.val;
    app.bagDraft.overrideTemp = D.TEMPS[(D.TEMPS.indexOf(cur) + 1) % D.TEMPS.length];
    render();
  },
  cycleBagStrength(el) {
    const cur = Number(el.dataset.val);
    app.bagDraft.overrideStrength = cur === 3 ? 2 : (cur === 2 ? 1 : 3);
    render();
  },
  resetBagOverride() {
    app.bagDraft.overrideGrind = null;
    app.bagDraft.overrideTemp = null;
    app.bagDraft.overrideStrength = null;
    app.bagDraft.overrideYieldMin = null;
    app.bagDraft.overrideYieldMax = null;
    app.bagDraft.overrideTimeMin = null;
    app.bagDraft.overrideTimeMax = null;
    app.bagDraft.overrideManualStop = null;
    if (app.bagScanState.scanned) app.bagDraft.notes = '';
    app.bagScanState.scanned = false;
    app.bagScanState.roastDateMissing = false;
    app.bagScanState.tastingNotes = '';
    app.bagScanState.rationale = '';
    render();
  },
  removeBagPhoto(el) {
    if (app.bagScanState.scanning) return;
    app.bagScanState.photos[Number(el.dataset.idx)] = null;
    app.bagScanState.error = '';
    render();
  },
  async scanBagPhotos() {
    const photos = app.bagScanState.photos.filter(Boolean);
    if (photos.length === 0 || app.bagScanState.scanning) return;
    if (!AI.isConfigured(app.aiConfig)) {
      app.bagScanState.error = 'Add a free Gemini API key in Settings & Sync first.';
      render();
      return;
    }
    const token = ++app.bagScanState.scanToken;
    app.bagScanState.scanning = true;
    app.bagScanState.error = '';
    render();
    try {
      const result = await AI.scanCoffeeBag(app.aiConfig, photos, app.state.beans, app.state.defaultDose);
      if (token !== app.bagScanState.scanToken) return;
      app.aiConfig = AI.loadConfig();
      const b = result.bag;
      if (b.name) app.bagDraft.name = b.name;
      if (b.subtitle) app.bagDraft.subtitle = b.subtitle;
      app.bagDraft.roast = b.roast;
      app.bagDraft.decaf = b.decaf;
      app.bagDraft.targetSlot = D.beanCategorySlot(app.bagDraft);
      app.bagDraft.process = b.process;
      app.bagDraft.density = b.density;
      if (b.roastDate) {
        app.bagDraft.roastDate = b.roastDate;
        app.bagScanState.roastDateMissing = false;
      } else {
        app.bagScanState.roastDateMissing = true;
      }
      app.bagDraft.notes = b.notes || '';
      app.bagDraft.overrideGrind = b.grind;
      app.bagDraft.overrideTemp = b.temp;
      app.bagDraft.overrideStrength = b.strength;
      app.bagDraft.overrideYieldMin = b.targetYieldMin;
      app.bagDraft.overrideYieldMax = b.targetYieldMax;
      app.bagDraft.overrideTimeMin = b.targetTimeMin;
      app.bagDraft.overrideTimeMax = b.targetTimeMax;
      app.bagDraft.overrideManualStop = b.manualStop;
      app.bagScanState.scanned = true;
      app.bagScanState.tastingNotes = b.tastingNotes || '';
      app.bagScanState.rationale = b.rationale || '';
      showToast(`Bag read via ${result.modelUsed}`);
    } catch (err) {
      if (token !== app.bagScanState.scanToken) return;
      app.bagScanState.error = err && err.message ? err.message : 'Scan failed. Try again.';
    } finally {
      if (token === app.bagScanState.scanToken) {
        app.bagScanState.scanning = false;
        render();
      }
    }
  },
  saveNewBag() {
    if (app.bagScanState.scanning) return;
    const name = (app.bagDraft.name || '').trim() || `New ${app.bagDraft.roast} bag`;
    const est = D.estimateNewBag(app.bagDraft, app.state.beans, app.state.defaultDose);
    const targetSlot = app.bagDraft.targetSlot;
    const nowIso = new Date().toISOString();
    if (targetSlot > 0) {
      const existing = app.state.beans.find(b => b.slot === targetSlot);
      if (existing) { existing.slot = 0; existing.updatedAt = nowIso; }
    }
    const storage = D.beanStorageMode(app.bagDraft);
    app.state.beans.push({
      id: 'b_' + Date.now(),
      name,
      subtitle: (app.bagDraft.subtitle || '').trim(),
      roast: app.bagDraft.roast,
      decaf: app.bagDraft.decaf,
      process: app.bagDraft.process,
      density: app.bagDraft.density,
      roastDate: app.bagDraft.roastDate,
      storage,
      frozen: storage !== 'fresh',
      restedBeforeFreeze: app.bagDraft.restedBeforeFreeze,
      thawedDate: app.bagDraft.thawedDate,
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
      notes: (app.bagDraft.notes || '').trim(),
      coachCue: est.isCustom || app.bagScanState.scanned ? (app.bagScanState.rationale || 'Custom starting point') : `Estimated from ${est.notes[0]}`,
      lastShot: null,
      updatedAt: nowIso
    });
    saveState();
    app.bagDraft = createEmptyBagDraft();
    app.bagScanState = createEmptyBagScanState();
    app.screen = targetSlot > 0 ? 'bar' : 'shelf';
    render();
    showToast(`Added ${name}`);
  },
  openAiChat(el) {
    openAiChat(el.dataset.id !== undefined ? el.dataset.id : undefined);
  },
  openAiFromCoach() {
    if (!app.pendingCoach) {
      openAiChat();
      return;
    }
    const beanId = app.pendingCoach.beanId;
    const shotCopy = { ...app.pendingCoach.shot };
    persistPendingCoach(false);
    app.screen = 'bar';
    render();
    openAiChat(beanId, shotCopy);
  },
  openSettingsFromAi() {
    closeModal();
    go('settings');
  },
  clearAiChat() {
    abortAiRequest();
    setAiMessages(app.aiChat.beanId, []);
    app.aiChat.error = '';
    app.aiChat.lastFailedPrompt = '';
    renderAiChatModal();
  },
  sendAiQuick(el) {
    const text = el.dataset.val || '';
    const inp = document.getElementById('aiChatInput');
    if (inp) inp.value = text;
    sendAiMessage(text);
  },
  retryAiMessage() {
    if (!app.aiChat.lastFailedPrompt || app.aiChat.loading) return;
    const retryText = app.aiChat.lastFailedPrompt;
    app.aiChat.lastFailedPrompt = '';
    sendAiMessage(retryText);
  },
  applyAiSuggestion(el) {
    const msgIndex = Number(el.dataset.idx);
    const m = getAiMessages(app.aiChat.beanId)[msgIndex];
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
  undoAiSuggestion(el) {
    const msgIndex = Number(el.dataset.idx);
    const m = getAiMessages(app.aiChat.beanId)[msgIndex];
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
  async testAiKey() {
    const inp = document.getElementById('aiApiKey');
    const key = ((inp ? inp.value : app.aiKeyDraft) || '').trim();
    app.aiKeyDraft = key;
    app.aiKeyError = '';
    app.aiKeyStatus = { mode: 'syncing', text: 'Testing...' };
    render();
    const res = await AI.testApiKey(key);
    if (res.ok) {
      app.aiConfig = res.config;
      app.aiKeyDraft = res.config.apiKey;
      app.aiKeyStatus = { mode: 'ok', text: res.primary };
      showToast(`Gemini ready (${res.primary})`);
    } else {
      app.aiKeyStatus = { mode: 'error', text: 'Check key' };
      app.aiKeyError = res.error || 'Gemini test failed.';
    }
    render();
  },
  clearAiKey() {
    app.aiConfig = AI.saveConfig({ apiKey: '', model: '', fallbackModel: '', availableModels: [] });
    app.aiKeyDraft = '';
    app.aiKeyError = '';
    app.aiKeyStatus = { mode: 'idle', text: 'Not configured' };
    render();
    showToast('Gemini API key cleared');
  },
  setTheme(el) {
    const val = el.dataset.val;
    if (val === 'auto' || val === 'light' || val === 'dark') {
      app.state.theme = val;
      saveState();
      render();
    }
  },
  toggleTheme() {
    app.state.theme = resolvedTheme() === 'light' ? 'dark' : 'light';
    saveState();
    render();
  },
  toggleSound() {
    app.state.soundHaptics = !app.state.soundHaptics;
    saveState();
    render();
  },
  stepDefaultDose(el) {
    const d = Number(el.dataset.delta);
    app.state.defaultDose = D.clamp(Math.round((app.state.defaultDose + d) * 2) / 2, 14, 24);
    saveState();
    render();
  },
  cycleIdle() {
    const opts = [5, 10, 15, 30];
    app.state.idleMinutes = opts[(opts.indexOf(app.state.idleMinutes) + 1) % opts.length];
    saveState();
    render();
  },
  setSyncMode(el) {
    const mode = el.dataset.val === 'gist' ? 'gist' : 'repo';
    app.syncModeDraft = mode;
    render();
  },
  saveSync() {
    const mode = app.syncModeDraft === 'gist' ? 'gist' : 'repo';
    const gEl = document.getElementById('syncGistId');
    const tEl = document.getElementById('syncToken');
    app.syncConfig.mode = mode;
    app.syncConfig.repo = (app.syncRepoDraft || DEFAULT_SYNC_REPO).trim();
    app.syncConfig.branch = (app.syncBranchDraft || DEFAULT_SYNC_BRANCH).trim();
    app.syncConfig.path = (app.syncPathDraft || DEFAULT_SYNC_PATH).trim();
    if (gEl) app.syncConfig.gistId = gEl.value.trim();
    app.syncConfig.token = ((tEl ? tEl.value : app.syncTokenDraft) || '').trim();
    app.syncGistDraft = app.syncConfig.gistId;
    app.syncTokenDraft = app.syncConfig.token;
    saveSyncConfig();
    syncRemote(false);
  },
  copyPairingLink() {
    if (!isSyncConfigured(app.syncConfig)) {
      showToast('Save sync settings and token first');
      return;
    }
    const incEl = document.getElementById('pairIncludeAi');
    const includeAi = incEl ? Boolean(incEl.checked) : false;
    const payload = encodePairingPayload(app.syncConfig, includeAi);
    const url = `${location.origin}${location.pathname}#pair=${payload}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(() => showToast(includeAi && app.aiConfig.apiKey ? 'Pairing link copied (with AI key)' : 'Pairing link copied')).catch(() => prompt('Copy pairing link:', url));
    } else {
      prompt('Copy pairing link:', url);
    }
  },
  exportJson() {
    const blob = new Blob([JSON.stringify(app.state, null, 2)], { type: 'application/json' });
    const href = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = href;
    a.download = 'lindsey-espresso-bar-backup.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
    showToast('Exported JSON backup');
  },
  resetSeed() {
    if (!confirm('Reset local data to the Dec 19, 2026 Gemini notebook defaults?')) return;
    app.state = D.cloneSeedState();
    app.heroOverrideId = '';
    saveState();
    app.screen = 'bar';
    render();
    showToast('Reset to notebook defaults');
  }
};

const changeActions = {
  async pickBagPhoto(el) {
    const idx = Number(el.dataset.idx);
    const file = el.files && el.files[0];
    if (!file || app.bagScanState.scanning) return;
    app.bagScanState.error = '';
    app.bagScanState.compressingSlot = idx;
    render();
    try {
      const compressed = await AI.compressImageFile(file, 1280, 0.82);
      app.bagScanState.photos[idx] = compressed;
    } catch (err) {
      app.bagScanState.error = err && err.message ? err.message : 'Could not load image.';
    } finally {
      app.bagScanState.compressingSlot = -1;
      render();
    }
  },
  setBag(el) {
    const field = el.dataset.field;
    let val = el.value;
    if (el.dataset.type === 'number') val = Number(val);
    else if (el.dataset.type === 'nonneg') val = Math.max(0, Number(val) || 0);
    setBag(field, val);
  },
  setHistoryFilter(el) {
    app.historyFilter = el.value;
    render();
  },
  setAiModel(el) {
    app.aiConfig = AI.saveConfig({ ...app.aiConfig, model: el.value });
    app.aiKeyStatus = { mode: 'ok', text: el.value || 'Auto Flash' };
    render();
  },
  setAiChatBean(el) {
    abortAiRequest();
    app.aiChat.beanId = el.value || '';
    app.aiChat.error = '';
    app.aiChat.lastFailedPrompt = '';
    renderAiChatModal();
  },
  importJson(el) {
    const file = el.files && el.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = sanitizeStatePayload(JSON.parse(reader.result));
        if (data && Array.isArray(data.beans) && Array.isArray(data.shots)) {
          data.beans = syncCategorySlots(data.beans, data.shots);
          app.state = data;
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
  }
};

const inputActions = {
  setBag(el) {
    setBag(el.dataset.field, el.value);
  },
  setAiKeyDraft(el) {
    app.aiKeyDraft = el.value;
    app.aiKeyError = '';
  },
  setSyncDraft(el) {
    if (el.dataset.field === 'gistId') app.syncGistDraft = el.value;
    if (el.dataset.field === 'token') app.syncTokenDraft = el.value;
  }
};

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;
  window.addEventListener('load', () => {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloaded) return;
      if (hasUnsavedDraft()) {
        showToast('Update ready - refresh after saving');
        return;
      }
      reloaded = true;
      window.location.reload();
    });
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => reg.update())
      .catch(() => {});
  });
}

function bindDelegatedEvents() {
  const root = document.getElementById('appRoot');
  const modalLayerEl = document.getElementById('modalLayer');
  const standbyOverlayEl = document.getElementById('standbyOverlay');

  root.addEventListener('click', (e) => {
    if (e.target === modalLayerEl) {
      closeModal();
      return;
    }
    const el = e.target.closest('[data-action]');
    if (!el || el.disabled) return;
    const handler = clickActions[el.dataset.action];
    if (handler) handler(el, e);
  });

  root.addEventListener('change', (e) => {
    const el = e.target.closest('[data-change]');
    if (!el) return;
    const handler = changeActions[el.dataset.change];
    if (handler) handler(el, e);
  });

  root.addEventListener('input', (e) => {
    const el = e.target.closest('[data-input]');
    if (!el) return;
    const handler = inputActions[el.dataset.input];
    if (handler) handler(el, e);
  });

  root.addEventListener('submit', (e) => {
    const form = e.target.closest('[data-submit]');
    if (!form) return;
    if (form.dataset.submit === 'sendAiMessage') {
      e.preventDefault();
      sendAiMessage();
    }
  });

  root.addEventListener('pointerdown', (e) => {
    const btn = e.target.closest('[data-prevent-blur="true"]');
    if (btn) e.preventDefault();
  });

  standbyOverlayEl.addEventListener('click', () => go('bar'));
  standbyOverlayEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      go('bar');
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modalLayerEl.classList.contains('hidden')) {
      closeModal();
    }
    resetIdle();
  });

  document.addEventListener('pointerdown', () => {
    if (!hasWakeLock()) requestWakeLock();
    resetIdle();
  }, { passive: true });

  window.addEventListener('online', () => {
    if (app.syncDirty && isSyncConfigured(app.syncConfig)) {
      syncRemote(true);
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      requestWakeLock();
      if (isSyncConfigured(app.syncConfig) && Date.now() - app.lastVisibilitySyncMs > 15000) {
        syncRemote(true);
      }
    }
  });
  if (window.matchMedia) {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onSchemeChange = () => {
      if (app.state.theme === 'auto') render();
    };
    if (mq.addEventListener) mq.addEventListener('change', onSchemeChange);
    else if (mq.addListener) mq.addListener(onSchemeChange);
  }
}

// Boot
initSyncHooks({ render, renderTopbar });
bindDelegatedEvents();
registerServiceWorker();

const hasPendingPair = checkPairingHash();
render();
requestWakeLock();
resetIdle();

if (hasPendingPair) {
  openPairingConfirmModal();
} else if (isSyncConfigured(app.syncConfig)) {
  syncRemote(true);
}
