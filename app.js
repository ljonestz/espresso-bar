(function () {
  'use strict';

  const I = window.EspressoIcons;
  const D = window.EspressoData;
  const T = window.EspressoTips;

  const STORAGE_KEY = 'espresso_bar_state_v1';
  const SYNC_CONFIG_KEY = 'espresso_bar_sync_v1';

  let state = loadState();
  let syncConfig = loadSyncConfig();
  let syncStatus = { mode: syncConfig.gistId && syncConfig.token ? 'idle' : 'local', text: syncConfig.gistId ? 'Ready' : 'Local' };

  let screen = 'bar';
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
  let lastVisibilitySyncMs = 0;
  let wakeLockRef = null;

  let bagDraft = createEmptyBagDraft();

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
      frozen: true,
      restedBeforeFreeze: 4,
      thawedDate: todayIso,
      targetSlot: 1,
      notes: '',
      overrideGrind: null,
      overrideTemp: null,
      overrideStrength: null
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.beans) && Array.isArray(parsed.shots) && parsed.beans.length > 0) {
          return parsed;
        }
      }
    } catch (e) {}
    return D.cloneSeedState();
  }

  function saveState() {
    state.updatedAt = new Date().toISOString();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {}
    scheduleAutoSync();
  }

  function scheduleAutoSync() {
    if (!syncConfig.gistId || !syncConfig.token) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      syncWithGist(true);
    }, 1200);
  }

  function encodePairingPayload(gistId, token) {
    const json = JSON.stringify({ g: gistId, t: token });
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
        return { gistId: obj.g.trim(), token: obj.t.trim() };
      }
    } catch (e) {}
    return null;
  }

  function checkPairingHash() {
    try {
      const h = location.hash || '';
      if (!h.startsWith('#pair=')) return false;
      const decoded = decodePairingPayload(h.slice(6));
      if (!decoded) return false;
      syncConfig.gistId = decoded.gistId;
      syncConfig.token = decoded.token;
      saveSyncConfig();
      history.replaceState(null, '', location.pathname + location.search);
      return true;
    } catch (e) {}
    return false;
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
      .replace(/"/g, '&quot;');
  }

  let audioCtx = null;
  function ensureAudio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === 'suspended') audioCtx.resume();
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
    const targetSlot = D.TOD_META[currentTodKey()].slot;
    return act.find(b => b.slot === targetSlot) || act[0];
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

  function mergeRemoteData(localData, remoteData) {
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
      const da = String(a.at || '');
      const db = String(b.at || '');
      return db.localeCompare(da);
    });
    const useRemoteMeta = (Date.parse(remoteData.updatedAt || 0) || 0) > (Date.parse(localData.updatedAt || 0) || 0);
    return {
      ...localData,
      updatedAt: new Date().toISOString(),
      defaultDose: useRemoteMeta && remoteData.defaultDose ? remoteData.defaultDose : localData.defaultDose,
      lastPulledBeanId: useRemoteMeta && remoteData.lastPulledBeanId ? remoteData.lastPulledBeanId : localData.lastPulledBeanId,
      beans: Array.from(beanMap.values()),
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
    if (syncInFlight) return;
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
      syncStatus = { mode: 'synced', text: `Synced ${syncConfig.lastSyncedAt}` };
      lastVisibilitySyncMs = Date.now();
      if (!silent) showToast('Synced with private GitHub Gist');
      render();
    } catch (err) {
      syncStatus = { mode: 'error', text: 'Offline' };
      if (!silent) showToast(`Sync failed (${err.message || 'network'}) - working offline`);
      renderTopbar();
    } finally {
      syncInFlight = false;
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
        <button class="nav-btn accent desktop-only ${screen === 'newbag' ? 'active' : ''}" onclick="window.__app.go('newbag')">
          ${I.uiIcon('plus', 14)}<span>New bag</span>
        </button>
        <button class="nav-btn desktop-only ${screen === 'shelf' ? 'active' : ''}" onclick="window.__app.go('shelf')">
          ${I.uiIcon('layers', 14)}<span>Shelf (${shelfCount})</span>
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

    const heroAge = D.effectiveAge(hero);
    const heroAgeLabel = hero.frozen ? `Thawed · ${heroAge} d` : `${heroAge} d`;
    const ghostGrind = lastBean && lastBean.id !== hero.id ? Number(lastBean.grind) : null;
    const grindChanged = ghostGrind != null && ghostGrind !== Number(hero.grind);
    const dailyTip = T.currentTipForBean(hero);

    return `
      <div class="bar-layout">
        <article class="hero-card" style="--active-slot: ${hero.slot === 3 ? '#8DB2D3' : `var(--slot-${hero.slot})`};">
          <div style="display:flex;flex-direction:column;gap:6px;">
            <div class="hero-kicker-row">
              <span class="hero-kicker"><span class="live-dot"></span>Up next &middot; ${slotNames[hero.slot]}</span>
              ${I.roastPips(hero.roast)}
            </div>
            <div class="hero-title-row">
              <div class="hero-id" onclick="window.__app.editBean('${hero.id}')" title="Tap to edit recipe or swap">
                <div class="hero-name">${esc(hero.name)}</div>
                <div class="hero-sub num">
                  <span>${esc(hero.roast)}${hero.subtitle ? ' · ' + esc(hero.subtitle) : ''} · ${heroAgeLabel}</span>
                  ${hero.decaf ? `<span class="decaf-stamp">Decaf</span>` : ''}
                </div>
              </div>
              <button class="edit-hero-btn" onclick="window.__app.editBean('${hero.id}')" title="Edit bean settings">
                ${I.uiIcon('edit', 14)}
              </button>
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
              </div>
            </div>
            <div class="hero-mod-strip num">
              <div class="mod-cell">
                <span class="mod-lbl">OUT</span>
                <span class="mod-val">${D.formatYieldTarget(hero)}</span>
              </div>
              <div class="mod-cell">
                <span class="mod-lbl">TIME</span>
                <span class="mod-val">${D.formatTimeTarget(hero)}</span>
              </div>
            </div>
          </div>

          <button class="btn primary full hero-cta" onclick="window.__app.openLogger('${hero.id}')">
            ${I.uiIcon('timer', 15)}
            <span>Log shot</span>
          </button>

          <div class="hero-tip-footer">
            <div class="hero-tip-text"><strong>${esc(dailyTip.topic)}:</strong> ${esc(dailyTip.text)}</div>
            <button class="tip-next" onclick="window.__app.nextTip()" title="Show another tip">Next &rarr;</button>
          </div>
        </article>

        <section class="rail-stack">
          <div class="section-divider-lbl">Other slots today</div>
          ${others.map(b => {
            const changes = D.computeSwitchChanges(lastBean, b);
            const age = D.effectiveAge(b);
            const isDialed = b.lastShot && b.lastShot.verdict === 5;
            const bAgeText = b.frozen ? `Thawed · ${age} d` : `${age} d`;
            return `
              <article class="rail-card" style="--slot-color: var(--slot-${b.slot});">
                <div class="rail-top">
                  <div class="rail-id" onclick="window.__app.editBean('${b.id}')" title="Tap to edit recipe or swap">
                    <div class="rail-kicker">${slotNames[b.slot]}</div>
                    <div class="rail-name">${esc(b.name)}</div>
                    <div class="rail-sub num">
                      <span>${esc(b.roast)} · ${bAgeText}</span>
                      ${b.decaf ? `<span class="decaf-stamp">Decaf</span>` : ''}
                      ${I.roastPips(b.roast)}
                    </div>
                  </div>
                  <div class="rail-dial-box">
                    <span class="rail-dial-lbl">DIAL</span>
                    <span class="rail-dial-num num">${b.grind}</span>
                  </div>
                </div>

                <div class="rail-meta">
                  ${tempPillHtml(b.temp, 'compact')}
                  <span><strong>${D.formatYieldTarget(b)}</strong></span>
                  <span>&middot;</span>
                  <span><strong>${D.formatTimeTarget(b)}</strong></span>
                </div>

                <div class="rail-bottom">
                  ${changes.length > 0
                    ? `<span class="diff-chip">${esc(changes.map(c => c.text).join(' · '))}</span>`
                    : `<span class="dialed-chip">${isDialed ? 'Locked in 5/5' : 'Current dial'}</span>`}
                  <button class="btn rail-cta" onclick="window.__app.openLogger('${b.id}')">Log shot</button>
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

  function bindWheels() {
    const stepPx = 19;
    document.querySelectorAll('.wheel-viewport').forEach(vp => {
      const field = vp.dataset.wheel;
      const min = Number(vp.dataset.min);
      const max = Number(vp.dataset.max);
      const unit = vp.dataset.unit;
      const strip = vp.querySelector('.wheel-strip');
      let dragging = false;
      let startX = 0;
      let startVal = Number(vp.dataset.val);
      let moved = false;

      function updateVisual(v) {
        const offset = -((v - min) * stepPx + 9.5);
        strip.style.transform = `translateX(${offset}px)`;
        const rd = document.getElementById('readout-' + field);
        if (rd) rd.innerHTML = v + '<span>' + unit + '</span>';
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
      }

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
          updateVisual(nextV);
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
              updateVisual(tv);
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
          updateVisual(nextV);
        }
      };
    });
  }

  function renderLogger() {
    const bean = findBean(loggingBeanId) || todBean();
    const d = logDraft;
    const timerBtnHtml = `
      <button id="timerBtn" class="timer-pill ${timerRunning ? 'running' : ''}" onclick="window.__app.toggleTimer()">
        ${I.uiIcon('timer', 12)}
        <span>${timerRunning ? 'Stop (' + (timerElapsedMs / 1000).toFixed(1) + 's)' : 'Start timer'}</span>
      </button>
    `;

    return `
      <div class="subscreen">
        <div class="sub-head">
          <div class="sub-head-left">
            <button class="back-btn" onclick="window.__app.go('bar')">${I.uiIcon('chevronLeft', 15)}<span>Bar</span></button>
            <span class="sub-title">${esc(bean.name)}</span>
          </div>
          <span class="sub-meta num">Target ${D.formatYieldTarget(bean)} in ${D.formatTimeTarget(bean)}</span>
        </div>

        <div class="logger-grid">
          <div class="logger-left">
            ${renderWheelHtml('yieldG', 20, 65, d.yieldG, 'g', 'Yield out')}
            ${renderWheelHtml('timeS', 12, 50, d.timeS, 's', 'First-drop time', timerBtnHtml)}

            <div class="inline-row">
              <span class="field-label">Grind dial</span>
              <div class="stepper-ctrl">
                <button class="step-btn" onclick="window.__app.stepLog('grind', -1)">&minus;</button>
                <span class="step-val num">${d.grind}</span>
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
                    <span style="padding:5px 10px;font-size:12px;font-weight:600;" class="num">${Number(d.dose).toFixed(1)} g</span>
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
          <div class="logger-left">
            <div class="form-grid">
              <div class="field">
                <label>Bean name</label>
                <input placeholder="e.g. Boreal - Ethiopia" value="${esc(bagDraft.name)}" oninput="window.__app.setBag('name', this.value)">
              </div>
              <div class="field">
                <label>Origin / note</label>
                <input placeholder="e.g. Washed Light" value="${esc(bagDraft.subtitle)}" oninput="window.__app.setBag('subtitle', this.value)">
              </div>
              <div class="field full">
                <label>Roast and type</label>
                <div class="pill-row">
                  ${D.ROASTS.map(r => `<button class="pill-opt ${bagDraft.roast === r ? 'on' : ''}" onclick="window.__app.setBag('roast', '${r}')">${r}</button>`).join('')}
                  <button class="pill-opt ${bagDraft.decaf ? 'on' : ''}" onclick="window.__app.setBag('decaf', ${!bagDraft.decaf})">Decaf</button>
                </div>
              </div>
              <div class="field">
                <label>Roast date</label>
                <input type="date" value="${esc(bagDraft.roastDate)}" onchange="window.__app.setBag('roastDate', this.value)">
              </div>
              <div class="field">
                <label>Storage</label>
                <div class="pill-row">
                  <button class="pill-opt ${bagDraft.frozen ? 'on' : ''}" onclick="window.__app.setBag('frozen', true)">Thawed</button>
                  <button class="pill-opt ${!bagDraft.frozen ? 'on' : ''}" onclick="window.__app.setBag('frozen', false)">Fresh</button>
                </div>
              </div>
              ${bagDraft.frozen ? `
                <div class="field">
                  <label>Thawed date</label>
                  <input type="date" value="${esc(bagDraft.thawedDate)}" onchange="window.__app.setBag('thawedDate', this.value)">
                </div>
              ` : ''}
              <div class="field ${bagDraft.frozen ? '' : 'full'}">
                <label>Assign to</label>
                <select onchange="window.__app.setBag('targetSlot', Number(this.value))">
                  ${active.map(a => `<option value="${a.slot}" ${bagDraft.targetSlot === a.slot ? 'selected' : ''}>Slot ${a.slot} (replaces ${esc(a.name)})</option>`).join('')}
                  <option value="0" ${bagDraft.targetSlot === 0 ? 'selected' : ''}>Save to shelf</option>
                </select>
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

          <div class="newbag-preview-card">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span class="hero-kicker" style="color:var(--dial-active);">${est.isCustom ? 'Custom first pull' : 'Suggested first pull'}</span>
              <span class="mono num" style="font-size:10.5px;color:var(--hero-slate);">${est.age} d effective</span>
            </div>
            <div style="display:flex;align-items:center;gap:18px;flex-wrap:wrap;">
              <div class="radial-dial-wrap">
                ${I.radialDialSvg(est.grind, null)}
                <span class="dial-micro">DIAL</span>
                <span class="dial-big num">${est.grind}</span>
              </div>
              <div class="hero-spec-stack">
                <div class="stepper-ctrl">
                  <button class="step-btn" style="background:#2A231D;border-color:#46382C;color:#F7F1E6;" onclick="window.__app.overrideBagGrind(${est.grind - 1})">&minus;</button>
                  <button class="step-btn" style="background:#2A231D;border-color:#46382C;color:#F7F1E6;" onclick="window.__app.overrideBagGrind(${est.grind + 1})">+</button>
                </div>
                <button style="border:none;background:transparent;padding:0;cursor:pointer;width:fit-content;" onclick="window.__app.cycleBagTemp('${est.temp}')">${tempPillHtml(est.temp, 'compact')}</button>
                <button class="strength-pill" style="cursor:pointer;" onclick="window.__app.cycleBagStrength(${est.strength})">${I.strengthBars(est.strength, true, 13)}</button>
                <span class="mono num" style="font-size:11.5px;color:var(--hero-slate);">${est.dose.toFixed(0)} g &rarr; ${est.targetYieldMin}-${est.targetYieldMax} g</span>
              </div>
            </div>

            <div style="font-size:11.5px;color:var(--hero-slate);line-height:1.4;">
              ${est.isCustom
                ? `Custom starting point set. <button class="text-link" style="color:var(--dial-active);" onclick="window.__app.resetBagOverride()">Reset to estimate</button>`
                : `Basis: ${esc(est.notes.join(', '))}.`}
            </div>

            <button class="btn primary full" onclick="window.__app.saveNewBag()">Add bag</button>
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
                  <span>${esc(b.roast)}${b.frozen ? ' · Thawed' : ''}</span>
                  <span>· Dial <strong>${b.grind}</strong></span>
                  ${tempPillHtml(b.temp, 'compact')}
                  ${I.strengthBars(b.strength, true, 12)}
                  <span>· ${D.formatYieldTarget(b)} in ${D.formatTimeTarget(b)}</span>
                </div>
                ${b.notes ? `<div class="list-advice">${esc(b.notes)}</div>` : ''}
              </div>
              <div style="display:flex;gap:5px;flex-wrap:wrap;">
                <button class="btn sm" onclick="window.__app.editBean('${b.id}')">Edit</button>
                ${active.map(a => `<button class="btn sm" onclick="window.__app.swapShelfIntoSlot('${b.id}', ${a.slot})">Slot ${a.slot}</button>`).join('')}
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
          <select style="height:26px;border-radius:7px;border:1px solid var(--hairline);background:var(--bg-tint);padding:0 8px;font-size:11.5px;" onchange="window.__app.setHistoryFilter(this.value)">
            <option value="all" ${historyFilter === 'all' ? 'selected' : ''}>All coffees (${state.shots.length})</option>
            ${state.beans.map(b => `<option value="${b.id}" ${historyFilter === b.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}
          </select>
        </div>
        <div class="scroll-list">
          ${list.map(s => {
            const tLabel = (D.TASTE_LEVELS.find(x => x.id === s.tasteLevel) || {}).short || 'Balanced';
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
                  <div style="display:flex;align-items:center;gap:6px;">
                    ${tempPillHtml(s.temp, 'compact')}
                    <span class="mono" style="font-size:12px;font-weight:600;">Dial ${s.grind}, ${s.yieldG} g in ${s.timeS} s</span>
                  </div>
                  <div style="font-size:11.5px;color:var(--slate);">${esc(tLabel)}, ${s.verdict}/5</div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  function renderSettings() {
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
                <input id="syncGistId" placeholder="e.g. a1b2c3d4e5..." value="${esc(syncConfig.gistId)}">
              </div>
              <div class="field">
                <label>Gist-only Personal Access Token</label>
                <input id="syncToken" type="password" placeholder="ghp_... (stored locally on this device)" value="${esc(syncConfig.token)}">
              </div>
              <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                <button class="btn sm primary" onclick="window.__app.saveSync()">Save &amp; Sync</button>
                <button class="btn sm" onclick="window.__app.syncNow()">${I.uiIcon('sync', 13)}<span>Sync now</span></button>
                ${syncConfig.gistId && syncConfig.token ? `<button class="btn sm" onclick="window.__app.copyPairingLink()">Copy pairing link</button>` : ''}
              </div>
              <p style="font-size:11px;color:var(--muted);line-height:1.35;">
                Tip: After saving on Desktop, click <strong>Copy pairing link</strong> to pair your iPhone 17 or LG G6 in one tap (the URL hash clears immediately after saving locally).
              </p>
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
          <span>${D.formatYieldTarget(next)} in ${D.formatTimeTarget(next)}</span>
        </div>
        </div>
        <div class="standby-hint">Tap anywhere to wake</div>
      </div>
    `;
  }

  function showModal(html) {
    const layer = document.getElementById('modalLayer');
    layer.innerHTML = html;
    layer.classList.remove('hidden');
  }

  function closeModal() {
    const layer = document.getElementById('modalLayer');
    layer.classList.add('hidden');
    layer.innerHTML = '';
  }

  function openEditBean(beanId) {
    const b = findBean(beanId);
    if (!b) return;
    const shelf = shelfBeans();
    const swapOpts = shelf.map(s => `<option value="${s.id}">${esc(s.name)} (Dial ${s.grind}, ${s.temp})</option>`).join('');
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
            <label>Target time (s)</label>
            <div class="range-pair">
              <input id="editTimeMin" type="number" min="12" max="55" value="${b.targetTimeMin}">
              <span class="range-dash">to</span>
              <input id="editTimeMax" type="number" min="12" max="55" value="${b.targetTimeMax}">
            </div>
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
          <div style="display:flex;gap:8px;align-items:center;padding-top:8px;border-top:1px solid var(--hairline);">
            <span style="font-size:11.5px;color:var(--slate);white-space:nowrap;">Swap with shelf:</span>
            <select id="swapTargetId" style="flex:1;height:32px;border-radius:8px;border:1px solid var(--hairline);background:var(--bg-tint);padding:0 8px;font-size:12px;">${swapOpts}</select>
            <button class="btn sm" onclick="window.__app.swapSlot('${b.id}')">${I.uiIcon('swap', 13)}<span>Swap</span></button>
          </div>
        ` : ''}
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;">
          <button class="btn sm" onclick="window.__app.openHistory('${b.id}')">${I.uiIcon('clock', 13)}<span>Shot history</span></button>
          <button class="btn primary" onclick="window.__app.saveBeanEdit('${b.id}')">Save changes</button>
        </div>
      </div>
    `);
  }

  function openLogger(beanId) {
    const b = findBean(beanId);
    if (!b) return;
    stopTimer();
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

  function stopTimer() {
    if (!timerRunning) return;
    timerRunning = false;
    clearInterval(timerInterval);
    timerInterval = null;
    if (logDraft) logDraft.timeS = D.clamp(Math.round(timerElapsedMs / 1000), 12, 50);
    render();
  }

  function render() {
    document.documentElement.setAttribute('data-theme', state.theme || 'light');
    renderTopbar();

    const standby = document.getElementById('standbyOverlay');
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
      stopTimer();
      screen = scr;
      render();
    },
    cycleTod,
    nextTip() {
      const hero = todBean();
      T.nextTipForBean(hero);
      render();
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
    stepLog(field, delta) {
      if (!logDraft) return;
      if (field === 'grind') {
        logDraft.grind = D.clamp(logDraft.grind + delta, 1, 25);
        triggerTickHaptic(logDraft.grind % 5 === 0, true);
      }
      if (field === 'dose') {
        logDraft.dose = D.clamp(Math.round((logDraft.dose + delta) * 2) / 2, 14, 24);
        triggerTickHaptic(false, true);
      }
      if (field === 'yieldG') {
        logDraft.yieldG = D.clamp(logDraft.yieldG + delta, 20, 65);
        triggerTickHaptic(logDraft.yieldG % 5 === 0, true);
      }
      if (field === 'timeS') {
        logDraft.timeS = D.clamp(logDraft.timeS + delta, 12, 50);
        triggerTickHaptic(logDraft.timeS % 5 === 0, true);
      }
      render();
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
      stopTimer();
      const bean = findBean(loggingBeanId);
      if (!bean || !logDraft) return;
      const shot = { ...logDraft, tags: [...logDraft.tags] };
      const res = D.runCoach(bean, shot);
      const tShort = (D.TASTE_LEVELS.find(x => x.id === shot.tasteLevel) || {}).short || 'Balanced';
      pendingCoach = { beanId: bean.id, shot, res };
      showModal(`
        <div class="modal-card">
          <div class="modal-head">
            <div style="display:flex;align-items:center;gap:10px;">
              <span class="slot-icon-badge">${I.todIcon(bean.slot || 1, 18)}</span>
              <div>
                <div style="font-size:11px;color:var(--slate);font-weight:600;">Next pull recommendation</div>
                <div style="font-size:15.5px;font-weight:600;">${esc(bean.name)}</div>
              </div>
            </div>
            <span style="font-size:12px;font-weight:600;color:var(--cobalt);">${esc(tShort)}, ${shot.verdict}/5</span>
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
            <button class="btn primary" onclick="window.__app.applyCoach()">Apply</button>
          </div>
        </div>
      `);
    },
    applyCoach() {
      if (!pendingCoach) return;
      const p = pendingCoach;
      const b = findBean(p.beanId);
      if (b) {
        b.grind = p.res.nextGrind;
        b.temp = p.res.nextTemp;
        b.strength = p.res.nextStrength;
        b.manualStop = p.res.nextManualStop;
        b.targetYieldMin = p.res.nextYieldMin;
        b.targetYieldMax = p.res.nextYieldMax;
        b.dose = p.shot.dose;
        b.coachCue = p.res.action;
        b.lastShot = { ...p.shot, at: new Date().toISOString().slice(0, 10) };
        b.updatedAt = new Date().toISOString();
      }
      state.lastPulledBeanId = p.beanId;
      state.shots.unshift({
        id: 's_' + Date.now(),
        beanId: p.beanId,
        beanName: b ? b.name : '',
        ...p.shot,
        at: new Date().toISOString().slice(0, 10),
        advice: p.res.action
      });
      pendingCoach = null;
      saveState();
      closeModal();
      screen = 'bar';
      render();
      showToast('Shot saved and bar card updated');
    },
    saveBeanEdit(beanId) {
      const b = findBean(beanId);
      if (!b) return;
      b.grind = D.clamp(parseInt(document.getElementById('editGrind').value, 10) || b.grind, 1, 25);
      b.dose = D.clamp(parseFloat(document.getElementById('editDose').value) || b.dose, 14, 24);
      b.temp = document.getElementById('editTemp').value;
      b.strength = D.clamp(parseInt(document.getElementById('editStrength').value, 10) || b.strength, 1, 3);
      const yMin = D.clamp(parseInt(document.getElementById('editYieldMin').value, 10) || b.targetYieldMin, 15, 70);
      const yMax = D.clamp(parseInt(document.getElementById('editYieldMax').value, 10) || yMin, yMin, 70);
      const tMin = D.clamp(parseInt(document.getElementById('editTimeMin').value, 10) || b.targetTimeMin, 12, 55);
      const tMax = D.clamp(parseInt(document.getElementById('editTimeMax').value, 10) || tMin, tMin, 55);
      b.targetYieldMin = yMin;
      b.targetYieldMax = yMax;
      b.targetTimeMin = tMin;
      b.targetTimeMax = tMax;
      b.manualStop = Boolean(document.getElementById('editManualStop').checked);
      b.notes = document.getElementById('editNotes').value.trim();
      b.updatedAt = new Date().toISOString();
      saveState();
      closeModal();
      render();
      showToast('Settings updated');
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
      if (k !== 'name' && k !== 'subtitle') render();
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
      render();
    },
    saveNewBag() {
      const name = (bagDraft.name || '').trim() || `New ${bagDraft.roast} bag`;
      const est = D.estimateNewBag(bagDraft, state.beans, state.defaultDose);
      const targetSlot = bagDraft.targetSlot;
      const nowIso = new Date().toISOString();
      if (targetSlot > 0) {
        const existing = state.beans.find(b => b.slot === targetSlot);
        if (existing) { existing.slot = 0; existing.updatedAt = nowIso; }
      }
      state.beans.push({
        id: 'b_' + Date.now(),
        name,
        subtitle: (bagDraft.subtitle || '').trim(),
        roast: bagDraft.roast,
        decaf: bagDraft.decaf,
        process: bagDraft.process,
        density: bagDraft.density,
        roastDate: bagDraft.roastDate,
        frozen: bagDraft.frozen,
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
        notes: bagDraft.notes || '',
        coachCue: est.isCustom ? 'Custom starting point' : `Estimated from ${est.notes[0]}`,
        lastShot: null,
        updatedAt: nowIso
      });
      saveState();
      bagDraft = createEmptyBagDraft();
      screen = targetSlot > 0 ? 'bar' : 'shelf';
      render();
      showToast(`Added ${name}`);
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
    saveSync() {
      syncConfig.gistId = (document.getElementById('syncGistId').value || '').trim();
      syncConfig.token = (document.getElementById('syncToken').value || '').trim();
      saveSyncConfig();
      syncWithGist(false);
    },
    copyPairingLink() {
      if (!syncConfig.gistId || !syncConfig.token) {
        showToast('Save Gist ID and token first');
        return;
      }
      const payload = encodePairingPayload(syncConfig.gistId, syncConfig.token);
      const url = `${location.origin}${location.pathname}#pair=${payload}`;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(() => showToast('Pairing link copied')).catch(() => prompt('Copy pairing link:', url));
      } else {
        prompt('Copy pairing link:', url);
      }
    },
    exportJson() {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'lindsey-espresso-bar-backup.json';
      a.click();
      showToast('Exported JSON backup');
    },
    importJson(input) {
      const file = input.files && input.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const data = JSON.parse(reader.result);
          if (data && Array.isArray(data.beans) && Array.isArray(data.shots)) {
            state = data;
            saveState();
            render();
            showToast('Imported JSON backup');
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
      saveState();
      screen = 'bar';
      render();
      showToast('Reset to notebook defaults');
    }
  };

  document.getElementById('standbyOverlay').onclick = () => window.__app.go('bar');

  const paired = checkPairingHash();
  render();
  requestWakeLock();

  if (paired) {
    showToast('Device paired - syncing...');
    syncWithGist(false);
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
