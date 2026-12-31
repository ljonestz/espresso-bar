import {
  app,
  esc,
  tempPillHtml,
  activeBeans,
  shelfBeans,
  todBean,
  beanAgeText,
  findBean,
  isSyncConfigured,
  DEFAULT_SYNC_REPO,
  DEFAULT_SYNC_BRANCH,
  DEFAULT_SYNC_PATH
} from './store.js?v=13';
import { ensureAudio, triggerTickHaptic } from './haptics.js?v=13';

const I = window.EspressoIcons;
const D = window.EspressoData;
const T = window.EspressoTips;
const AI = window.EspressoAI;

const SLOT_NAMES = { 1: 'Med-Dark', 2: 'Light', 3: 'Decaf' };
const SLOT_RATIO_HINTS = { 3: '1:2', 2: '1:2.5', 1: 'Lungo' };

export function renderTopbar() {
  const shelfCount = shelfBeans().length;
  const isBar = app.screen === 'bar' || app.screen === 'log';

  const top = document.getElementById('appTopbar');
  top.innerHTML = `
    <div class="app-topbar-inner">
      <div class="brand-group">
        <button class="brand-mark-btn" type="button" data-action="go" data-screen="bar" title="On Bar">
          ${I.brandMark(20)}
          <span class="brand-name">L's Espresso Bar</span>
        </button>
      </div>

      <nav class="topbar-segmented desktop-only" aria-label="Primary navigation">
        <button class="seg-nav-btn ${isBar ? 'active' : ''}" type="button" data-action="go" data-screen="bar" ${isBar ? 'aria-current="page"' : ''}>
          <span>On Bar</span>
        </button>
        <button class="seg-nav-btn ${app.screen === 'shelf' ? 'active' : ''}" type="button" data-action="go" data-screen="shelf" ${app.screen === 'shelf' ? 'aria-current="page"' : ''}>
          <span>Shelf</span>
          <span class="seg-count num">${shelfCount}</span>
        </button>
        <button class="seg-nav-btn ${app.screen === 'history' ? 'active' : ''}" type="button" data-action="openHistory" data-id="all" ${app.screen === 'history' ? 'aria-current="page"' : ''}>
          <span>History</span>
        </button>
        <button class="seg-nav-btn ${app.screen === 'standby' ? 'active' : ''}" type="button" data-action="go" data-screen="standby" ${app.screen === 'standby' ? 'aria-current="page"' : ''}>
          <span>Standby</span>
        </button>
      </nav>

      <div class="topbar-nav">
        <button class="nav-btn ask-topbar-btn" type="button" data-action="openAiChat" title="Ask Barista AI" aria-label="Ask Barista AI">
          ${I.uiIcon('sparkle', 14)}<span>Ask AI</span>
        </button>
        <button class="nav-btn newbag-topbar-btn desktop-only ${app.screen === 'newbag' ? 'active' : ''}" type="button" data-action="go" data-screen="newbag" ${app.screen === 'newbag' ? 'aria-current="page"' : ''}>
          ${I.uiIcon('plus', 14)}<span>New Bag</span>
        </button>
        <button class="sync-pill" type="button" data-action="syncNow" data-silent="false" title="Cloud sync: ${esc(app.syncStatus.text)}" aria-label="Sync status: ${esc(app.syncStatus.text)}">
          ${I.cloudIcon(13)}
          <span class="sync-dot ${esc(app.syncStatus.mode)}"></span>
          <span class="sync-text">${esc(app.syncStatus.text)}</span>
        </button>
        <button class="nav-btn icon-only ${app.screen === 'settings' ? 'active' : ''}" type="button" data-action="go" data-screen="settings" title="Settings &amp; Sync" aria-label="Settings" ${app.screen === 'settings' ? 'aria-current="page"' : ''}>
          ${I.uiIcon('sliders', 15)}
        </button>
      </div>
    </div>
  `;

  const tab = document.getElementById('mobileTabbar');
  tab.innerHTML = `
    <div class="mobile-tab-pill">
      <button class="tab-btn ${isBar ? 'active' : ''}" type="button" data-action="go" data-screen="bar" ${isBar ? 'aria-current="page"' : ''}>
        ${I.uiIcon('bar', 18)}<span>Bar</span>
      </button>
      <button class="tab-btn ${app.screen === 'shelf' ? 'active' : ''}" type="button" data-action="go" data-screen="shelf" ${app.screen === 'shelf' ? 'aria-current="page"' : ''}>
        ${I.uiIcon('layers', 18)}<span>Shelf</span>
      </button>
      <button class="tab-btn ${app.screen === 'history' ? 'active' : ''}" type="button" data-action="openHistory" data-id="all" ${app.screen === 'history' ? 'aria-current="page"' : ''}>
        ${I.uiIcon('clock', 18)}<span>History</span>
      </button>
      <button class="tab-btn ${app.screen === 'standby' ? 'active' : ''}" type="button" data-action="go" data-screen="standby" ${app.screen === 'standby' ? 'aria-current="page"' : ''}>
        ${I.uiIcon('moon', 18)}<span>Standby</span>
      </button>
    </div>
    <button class="mobile-fab-glass ${app.screen === 'newbag' ? 'active' : ''}" type="button" data-action="go" data-screen="newbag" aria-label="New Bag" title="New Bag" ${app.screen === 'newbag' ? 'aria-current="page"' : ''}>
      ${I.uiIcon('plus', 21)}
    </button>
  `;
}

function renderSweetSpotBar(label, min, max, lastVal, unit) {
  const safeMin = Number(min) || 0;
  const safeMax = Math.max(safeMin, Number(max) || safeMin);
  const pad = Math.max(5, Math.round((safeMax - safeMin) * 1.45));
  const scaleMin = Math.max(0, safeMin - pad);
  const scaleMax = safeMax + pad;
  const span = Math.max(1, scaleMax - scaleMin);
  const zoneLeft = D.clamp(((safeMin - scaleMin) / span) * 100, 0, 96);
  const zoneWidth = D.clamp(((safeMax - safeMin) / span) * 100, 6, 100 - zoneLeft);
  const hasLast = lastVal != null && Number.isFinite(Number(lastVal));
  const numLast = hasLast ? Number(lastVal) : null;
  const dotLeft = hasLast ? D.clamp(((numLast - scaleMin) / span) * 100, 3, 97) : null;
  const labelShift = hasLast ? (dotLeft < 10 ? -15 : (dotLeft > 90 ? -85 : -50)) : -50;
  const inZone = hasLast && numLast >= safeMin && numLast <= safeMax;
  const rangeText = safeMin === safeMax ? `${safeMin} ${unit}` : `${safeMin}–${safeMax} ${unit}`;

  return `
    <div class="range-bar-row">
      <div class="range-bar-meta num">
        <span class="range-bar-label">${esc(label)}</span>
        <span class="range-bar-target">${esc(rangeText)}</span>
      </div>
      <div class="range-track-wrap">
        ${hasLast ? `<span class="range-dot-label ${inZone ? 'in-zone' : 'out-zone'} num" style="left:${dotLeft.toFixed(1)}%;transform:translateX(${labelShift}%)">${numLast} ${unit}</span>` : ''}
        <div class="range-track" role="img" aria-label="${esc(label)} target ${esc(rangeText)}${hasLast ? `, last shot ${numLast} ${unit}` : ''}">
          <span class="range-zone" style="left:${zoneLeft.toFixed(1)}%;width:${zoneWidth.toFixed(1)}%"></span>
          ${hasLast ? `<span class="range-dot ${inZone ? 'in-zone' : 'out-zone'}" style="left:${dotLeft.toFixed(1)}%"></span>` : ''}
        </div>
      </div>
    </div>
  `;
}

export function renderBar() {
  const beans = activeBeans();
  const hero = todBean();
  if (!hero) {
    return `
      <div class="empty-state-wrap">
        <div class="glass-card empty-state-card">
          <div class="empty-state-title">No Active Coffees on Bar</div>
          <p class="empty-state-desc">Add a bag to populate your Med-Dark, Light, or Decaf slot and get an ES501 starting dial.</p>
          <button class="btn primary" type="button" data-action="go" data-screen="newbag">${I.uiIcon('plus', 15)}<span>Add New Bag</span></button>
        </div>
      </div>
    `;
  }

  const others = beans.filter(b => b.id !== hero.id);
  const lastBean = findBean(app.state.lastPulledBeanId);
  const heroAgeLabel = beanAgeText(hero);
  const ghostGrind = lastBean && lastBean.id !== hero.id ? Number(lastBean.grind) : null;
  const grindChanged = ghostGrind != null && ghostGrind !== Number(hero.grind);
  const needsPurge = grindChanged && Math.abs(ghostGrind - Number(hero.grind)) >= 3;
  const dailyTip = T.currentTipForBean(hero);
  const lastShot = hero.lastShot || null;
  const ratioHint = SLOT_RATIO_HINTS[hero.strength] || '1:2';
  const coachText = hero.coachCue || hero.notes || 'Pull a baseline shot to unlock personalized dial-in guidance.';
  const isLocked = lastShot && lastShot.verdict === 5;
  const ageNum = D.effectiveAge(hero);
  const freshnessClass = ageNum > 35 ? 'past-peak' : (ageNum >= 7 ? 'peak' : 'fresh');

  return `
    <div class="bar-layout">
      <div class="bar-primary-col">
        <!-- 1-Tap 3-Slot Segmented Switcher -->
        <div class="slot-switcher" role="group" aria-label="Active coffee slots">
          ${beans.map(b => {
            const active = b.id === hero.id;
            return `
              <button
                type="button"
                class="slot-seg-btn ${active ? 'active' : ''}"
                data-action="promoteHero"
                data-id="${esc(b.id)}"
                aria-pressed="${active ? 'true' : 'false'}"
                style="--seg-slot: var(--slot-${b.slot});"
              >
                <span class="slot-seg-dot"></span>
                <span class="slot-seg-name">${SLOT_NAMES[b.slot]}</span>
                <span class="slot-seg-dial num">&middot; ${b.grind}</span>
              </button>
            `;
          }).join('')}
        </div>

        <!-- Dynamic Context & Switch-Delta Status Pill -->
        <div class="context-pill-bar num">
          <div class="context-pill-left">
            <span class="freshness-dot ${freshnessClass}" aria-hidden="true"></span>
            <span class="context-origin">${esc(hero.subtitle || hero.roast)}${hero.subtitle ? ` &middot; ${esc(hero.roast)}` : ''} &middot; ${esc(heroAgeLabel)}</span>
            ${hero.decaf ? `<span class="decaf-stamp">Decaf</span>` : ''}
          </div>
          <span class="context-divider" aria-hidden="true"></span>
          <div class="context-pill-right">
            ${grindChanged
              ? `<span class="delta-inline">Dial ${ghostGrind} &rarr; ${hero.grind}${needsPurge ? ' &middot; Purge ~2 g' : ''}</span>`
              : (lastShot
                ? `<span class="verdict-inline ${isLocked ? 'locked' : ''}">${isLocked ? 'Locked 5/5' : (lastShot.verdict != null ? `Last ${lastShot.verdict}/5` : 'Last Unrated')}</span>`
                : `<span class="verdict-inline">Ready</span>`)}
          </div>
        </div>

        <!-- Main Frosted Glass Instrument Card -->
        <article class="glass-card instrument-card" style="--active-slot: var(--slot-${hero.slot});">
          <div class="instrument-head">
            <button type="button" class="instrument-id" data-action="editBean" data-id="${esc(hero.id)}" title="Edit bean settings">
              <div class="instrument-name">${esc(hero.name)}</div>
              <div class="instrument-meta-row">
                ${I.roastPips(hero.roast)}
                <span class="instrument-slot-label">${SLOT_NAMES[hero.slot]}</span>
              </div>
            </button>
            <div class="instrument-head-actions">
              <button class="edit-glass-btn" type="button" data-action="editBean" data-id="${esc(hero.id)}" title="Edit Bean Settings" aria-label="Edit bean settings">
                ${I.uiIcon('edit', 14)}
              </button>
            </div>
          </div>

          <div class="instrument-body">
            <button type="button" class="radial-dial-wrap dial-trigger" data-action="openLogger" data-id="${esc(hero.id)}" title="Tap to log shot">
              ${I.radialDialSvg(hero.grind, ghostGrind)}
              <span class="dial-micro">DIAL</span>
              <span class="dial-big num">${hero.grind}</span>
              ${grindChanged ? `<span class="dial-delta num">${ghostGrind} &rarr; ${hero.grind}</span>` : ''}
            </button>

            <div class="instrument-metrics">
              <div class="instrument-pills-row">
                ${tempPillHtml(hero.temp, 'compact')}
                <span class="strength-pill">${I.strengthBars(hero.strength, false, 13)}<span>${D.strengthLabel(hero.strength)} &middot; ${ratioHint}</span></span>
                ${hero.manualStop ? `<span class="manual-stop-badge">Manual Stop</span>` : ''}
              </div>
              <div class="sweet-spot-stack">
                ${renderSweetSpotBar('Yield', hero.targetYieldMin, hero.targetYieldMax, lastShot ? lastShot.yieldG : null, 'g')}
                ${renderSweetSpotBar('First-Drop', hero.targetTimeMin, hero.targetTimeMax, lastShot ? lastShot.timeS : null, 's')}
              </div>
            </div>
          </div>

          <button class="btn primary full instrument-cta" type="button" data-action="openLogger" data-id="${esc(hero.id)}">
            ${I.uiIcon('timer', 16)}
            <span>Log Shot</span>
          </button>
        </article>
      </div>

      <!-- Right / Below: Frosted Bento Insight Stack + Desktop/Kiosk Other Slots -->
      <div class="bar-secondary-col">
        <div class="insights-stack">
          <article class="glass-card insight-card">
            <div class="insight-head">
              <span class="insight-title">${I.uiIcon('sparkle', 14)}<span>Coach Recommendation</span></span>
              <button class="insight-link" type="button" data-action="openAiChat" data-id="${esc(hero.id)}">Ask AI &rarr;</button>
            </div>
            <p class="insight-text">${esc(coachText)}</p>
          </article>

          <article class="glass-card insight-card tip-card">
            <div class="insight-head">
              <span class="insight-title">${I.tipIcon(14)}<span>Daily Barista Note</span></span>
              <span class="tip-tag">${esc(T.tipCategory(dailyTip))}</span>
            </div>
            <button class="insight-tip-btn" type="button" data-action="openTipModal" title="Read full note">
              <strong>${esc(dailyTip.topic)}:</strong> ${esc(dailyTip.text)}
            </button>
            <div class="insight-foot">
              <button class="insight-link" type="button" data-action="nextTip">Next &rarr;</button>
            </div>
          </article>
        </div>

        ${others.length > 0 ? `
          <section class="other-slots-section" aria-label="Other categories">
            <div class="section-divider-lbl">Other Categories</div>
            <div class="other-slots-grid">
              ${others.map(b => {
                const changes = D.computeSwitchChanges(lastBean, b);
                const bLocked = b.lastShot && b.lastShot.verdict === 5;
                const bAge = beanAgeText(b);
                return `
                  <article class="glass-card mini-slot-card" style="--slot-color: var(--slot-${b.slot});">
                    <button type="button" class="mini-slot-main" data-action="promoteHero" data-id="${esc(b.id)}" title="Switch to ${esc(b.name)}">
                      <div class="mini-slot-top">
                        <div class="mini-slot-id">
                          <span class="mini-slot-kicker">${SLOT_NAMES[b.slot]}</span>
                          <span class="mini-slot-name">${esc(b.name)}</span>
                        </div>
                        <div class="mini-dial-badge num">
                          <span class="mini-dial-lbl">DIAL</span>
                          <span class="mini-dial-num">${b.grind}</span>
                        </div>
                      </div>
                      <div class="mini-slot-meta num">
                        ${tempPillHtml(b.temp, 'compact')}
                        <span>${D.formatYieldTarget(b)}</span>
                        <span>&middot;</span>
                        <span>${D.formatTimeTarget(b)}</span>
                        ${b.decaf ? `<span class="decaf-stamp">Decaf</span>` : ''}
                      </div>
                    </button>
                    <div class="mini-slot-foot">
                      ${changes.length > 0
                        ? `<span class="diff-chip">${esc(changes.map(c => c.text).join(' · '))}</span>`
                        : `<span class="dialed-chip">${bLocked ? 'Locked 5/5' : esc(bAge)}</span>`}
                      <button class="btn sm mini-log-btn" type="button" data-action="openLogger" data-id="${esc(b.id)}">Log Shot</button>
                    </div>
                  </article>
                `;
              }).join('')}
            </div>
          </section>
        ` : ''}
      </div>
    </div>
  `;
}

export function renderWheelHtml(field, min, max, val, unit, labelText, labelExtra) {
  const stepPx = 19;
  const offset = -((val - min) * stepPx + stepPx / 2);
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
        <button class="wheel-nudge" type="button" data-action="stepLog" data-field="${field}" data-delta="-1" aria-label="Decrease ${labelText}">&minus;</button>
        <div class="wheel-viewport" data-wheel="${field}" data-min="${min}" data-max="${max}" data-val="${val}" data-unit="${unit}">
          <div class="wheel-center-zone"></div>
          <div class="wheel-needle"></div>
          <div class="wheel-strip" style="transform:translateX(${offset}px)">${ticks}</div>
        </div>
        <button class="wheel-nudge" type="button" data-action="stepLog" data-field="${field}" data-delta="1" aria-label="Increase ${labelText}">+</button>
      </div>
    </div>
  `;
}

export function formatLiveTelemetry(d) {
  if (!d) return '';
  const ratio = D.calcRatio(d.yieldG, d.dose);
  const flow = D.calcFlowRate(d.yieldG, d.timeS);
  return `${ratio || '1:--'} &middot; ${flow != null ? flow.toFixed(2) + ' g/s' : '-- g/s'} post-drip`;
}

export function updateLiveTelemetry() {
  const el = document.getElementById('liveTelemetryPill');
  if (el && app.logDraft) el.innerHTML = formatLiveTelemetry(app.logDraft);
}

function updateWheelTicksOnly(strip, readoutEl, unit, v) {
  if (readoutEl) readoutEl.innerHTML = `${v}<span>${unit}</span>`;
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

export function updateWheelVisual(field, v) {
  const vp = document.querySelector(`.wheel-viewport[data-wheel="${field}"]`);
  if (!vp) return;
  const min = Number(vp.dataset.min);
  const stepPx = 19;
  const strip = vp.querySelector('.wheel-strip');
  if (!strip) return;
  vp.dataset.val = String(v);
  const offset = -((v - min) * stepPx + stepPx / 2);
  if (typeof vp._syncOffset === 'function') {
    vp._syncOffset(offset, v);
  } else {
    strip.style.transform = `translateX(${offset}px)`;
    updateWheelTicksOnly(strip, document.getElementById('readout-' + field), vp.dataset.unit, v);
  }
}

/**
 * WWDC Designing Fluid Interfaces detent wheel physics:
 * - 1:1 pointer tracking respecting grab position
 * - Progressive boundary rubber-banding past min/max
 * - Rolling velocity history & exponential momentum projection on flick
 * - Interruptible critically damped rAF spring settle
 * - Respects prefers-reduced-motion: reduce
 */
export function bindWheels() {
  const stepPx = 19;
  const reducedMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rubberband = (over, dim = 120, c = 0.55) => (over * dim * c) / (dim + c * Math.abs(over));
  const project = (v, d = 0.992) => (v / 1000) * (d / (1 - d));

  document.querySelectorAll('.wheel-viewport').forEach(vp => {
    const field = vp.dataset.wheel;
    const min = Number(vp.dataset.min);
    const max = Number(vp.dataset.max);
    const unit = vp.dataset.unit;
    const strip = vp.querySelector('.wheel-strip');
    const readoutEl = document.getElementById('readout-' + field);
    if (!strip) return;

    const offsetFor = (val) => -((val - min) * stepPx + stepPx / 2);
    const valForOffset = (off) => D.clamp(Math.round(((-off - stepPx / 2) / stepPx) + min), min, max);
    const minOff = offsetFor(min);
    const maxOff = offsetFor(max);

    let currentOffset = offsetFor(Number(vp.dataset.val));
    let velocity = 0;
    let rafId = null;
    let dragging = false;
    let moved = false;
    let startX = 0;
    let startOffset = currentOffset;
    let samples = [];

    const cancelSpring = () => {
      if (rafId != null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const applyOffset = (off, emitHaptic) => {
      currentOffset = off;
      strip.style.transform = `translateX(${off}px)`;
      const near = valForOffset(off);
      if (app.logDraft && near !== app.logDraft[field]) {
        app.logDraft[field] = near;
        vp.dataset.val = String(near);
        if (emitHaptic) triggerTickHaptic(near % 5 === 0, false);
        updateWheelTicksOnly(strip, readoutEl, unit, near);
      }
    };

    const animateTo = (targetOffset, initVel, targetVal) => {
      cancelSpring();
      if (reducedMotion()) {
        if (app.logDraft && targetVal !== app.logDraft[field]) {
          app.logDraft[field] = targetVal;
          vp.dataset.val = String(targetVal);
        }
        currentOffset = targetOffset;
        strip.style.transform = `translateX(${targetOffset}px)`;
        updateWheelTicksOnly(strip, readoutEl, unit, targetVal);
        return;
      }
      velocity = initVel;
      let last = performance.now();
      const stiffness = 240;
      const damping = 30;
      const tick = (now) => {
        const dt = Math.min(0.032, (now - last) / 1000);
        last = now;
        const accel = -stiffness * (currentOffset - targetOffset) - damping * velocity;
        velocity += accel * dt;
        const nextOff = currentOffset + velocity * dt;
        applyOffset(nextOff, true);
        if (Math.abs(currentOffset - targetOffset) < 0.2 && Math.abs(velocity) < 6) {
          cancelSpring();
          currentOffset = targetOffset;
          velocity = 0;
          strip.style.transform = `translateX(${targetOffset}px)`;
          if (app.logDraft && targetVal !== app.logDraft[field]) {
            app.logDraft[field] = targetVal;
            vp.dataset.val = String(targetVal);
          }
          updateWheelTicksOnly(strip, readoutEl, unit, targetVal);
          return;
        }
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    };

    vp._syncOffset = (targetOffset, targetVal) => {
      animateTo(targetOffset, 0, targetVal);
    };

    strip.style.transform = `translateX(${currentOffset}px)`;

    vp.onpointerdown = (e) => {
      ensureAudio();
      cancelSpring();
      dragging = true;
      moved = false;
      startX = e.clientX;
      startOffset = currentOffset;
      velocity = 0;
      samples = [{ x: e.clientX, t: performance.now() }];
      strip.classList.add('dragging');
      vp.setPointerCapture(e.pointerId);
    };

    vp.onpointermove = (e) => {
      if (!dragging) return;
      const now = performance.now();
      const dx = e.clientX - startX;
      if (Math.abs(dx) > 4) moved = true;
      const raw = startOffset + dx;
      let nextOff = raw;
      if (raw > minOff) nextOff = minOff + rubberband(raw - minOff);
      else if (raw < maxOff) nextOff = maxOff - rubberband(maxOff - raw);
      applyOffset(nextOff, true);
      samples.push({ x: e.clientX, t: now });
      while (samples.length > 2 && now - samples[0].t > 90) samples.shift();
    };

    vp.onpointerup = (e) => {
      if (!dragging) return;
      dragging = false;
      strip.classList.remove('dragging');
      if (!moved) {
        const tickEl = e.target.closest('.wheel-tick');
        if (tickEl) {
          const tv = D.clamp(Number(tickEl.dataset.wval), min, max);
          if (app.logDraft && tv !== app.logDraft[field]) {
            triggerTickHaptic(tv % 5 === 0, true);
          }
          animateTo(offsetFor(tv), 0, tv);
          return;
        }
      }
      let releaseVel = 0;
      if (samples.length >= 2) {
        const first = samples[0];
        const lastSample = samples[samples.length - 1];
        const dt = (lastSample.t - first.t) / 1000;
        if (dt > 0.008) releaseVel = (lastSample.x - first.x) / dt;
      }
      const projected = currentOffset + D.clamp(project(releaseVel), -stepPx * 10, stepPx * 10);
      const targetVal = valForOffset(projected);
      animateTo(offsetFor(targetVal), releaseVel, targetVal);
    };

    vp.onpointercancel = () => {
      if (!dragging) return;
      dragging = false;
      strip.classList.remove('dragging');
      const tv = valForOffset(currentOffset);
      animateTo(offsetFor(tv), 0, tv);
    };

    vp.onwheel = (e) => {
      e.preventDefault();
      ensureAudio();
      const dir = (e.deltaY + e.deltaX) > 0 ? 1 : -1;
      const nextV = D.clamp(app.logDraft[field] + dir, min, max);
      if (nextV !== app.logDraft[field]) {
        triggerTickHaptic(nextV % 5 === 0, false);
        animateTo(offsetFor(nextV), 0, nextV);
      }
    };
  });
}

export function renderLogger() {
  const bean = findBean(app.loggingBeanId) || todBean();
  const d = app.logDraft;
  const timerBtnHtml = `
    <span class="timer-controls">
      <button id="timerBtn" type="button" class="timer-pill ${app.timerRunning ? 'running' : ''}" data-action="toggleTimer">
        ${I.uiIcon('timer', 12)}
        <span>${app.timerRunning ? 'Stop (' + (app.timerElapsedMs / 1000).toFixed(1) + 's)' : (app.timerElapsedMs > 0 ? 'Resume' : 'Timer')}</span>
      </button>
      ${!app.timerRunning && app.timerElapsedMs > 0 ? `<button type="button" class="timer-reset-btn" data-action="resetTimer" title="Reset Timer">Reset</button>` : ''}
    </span>
  `;

  return `
    <div class="subscreen">
      <div class="sub-head">
        <div class="sub-head-inner">
          <div class="sub-head-left">
            <button class="back-btn" type="button" data-action="go" data-screen="bar">${I.uiIcon('chevronLeft', 16)}<span>Bar</span></button>
            <span class="sub-title">${esc(bean.name)}</span>
          </div>
          <span class="sub-meta num">Target ${D.formatYieldTarget(bean)} &middot; ${D.formatTimeTarget(bean)}</span>
        </div>
      </div>

      <div class="logger-grid">
        <div class="glass-card logger-left">
          ${renderWheelHtml('yieldG', 0, 65, d.yieldG, 'g', 'Yield Out')}
          ${renderWheelHtml('timeS', 5, 70, d.timeS, 's', 'First-Drop Time', timerBtnHtml)}
          <div class="live-telemetry-pill num" id="liveTelemetryPill">${formatLiveTelemetry(d)}</div>

          <div class="inline-row">
            <span class="field-label">Grind Dial</span>
            <div class="stepper-ctrl">
              <button class="step-btn" type="button" data-action="stepLog" data-field="grind" data-delta="-1" aria-label="Grind finer">&minus;</button>
              <span class="step-val num" id="logGrindVal">${d.grind}</span>
              <button class="step-btn" type="button" data-action="stepLog" data-field="grind" data-delta="1" aria-label="Grind coarser">+</button>
            </div>
          </div>

          <div class="params-strip">
            <div class="params-summary num">
              ${tempPillHtml(d.temp, 'compact')}
              ${I.strengthDots(d.strength, true)}
              <span>&middot; ${Number(d.dose).toFixed(1)} g dose</span>
            </div>
            <button class="text-link" type="button" data-action="toggleAdjust">${app.showAdjust ? 'Close' : 'Adjust'}</button>
          </div>

          ${app.showAdjust ? `
            <div class="adjust-popover">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <span class="field-label">Brew Parameters</span>
                <button class="text-link" type="button" data-action="toggleAdjust">Done</button>
              </div>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                <div class="seg-group">
                  ${D.TEMPS.map(t => `<button type="button" class="${d.temp === t ? 'on' : ''}" data-action="setLogField" data-field="temp" data-val="${esc(t)}">${esc(t)}</button>`).join('')}
                </div>
                <div class="seg-group">
                  ${D.STRENGTH_LEVELS.map(s => `<button type="button" class="${d.strength === s.value ? 'on' : ''}" data-action="setLogField" data-field="strength" data-val="${s.value}" data-type="number">${esc(s.label)}</button>`).join('')}
                </div>
              </div>
              <div style="display:flex;align-items:center;justify-content:space-between;">
                <span style="font-size:13px;color:var(--slate);">Dose</span>
                <div class="seg-group">
                  <button type="button" data-action="stepLog" data-field="dose" data-delta="-0.5" aria-label="Decrease dose">&minus;</button>
                  <span style="padding:6px 10px;font-size:13px;font-weight:600;" class="num" id="logDoseVal">${Number(d.dose).toFixed(1)} g</span>
                  <button type="button" data-action="stepLog" data-field="dose" data-delta="0.5" aria-label="Increase dose">+</button>
                </div>
              </div>
            </div>
          ` : ''}
        </div>

        <div class="glass-card logger-right">
          <div>
            <div class="field-label" style="margin-bottom:7px;">Taste <span class="field-optional">(optional)</span></div>
            <div class="taste-grid">
              ${D.TASTE_LEVELS.map(t => `
                <button type="button" class="taste-btn ${d.tasteLevel === t.id ? 'on' : ''}" data-action="setLogField" data-field="tasteLevel" data-val="${t.id}" data-type="number">
                  <span class="taste-dot" style="background:${t.dot};"></span>
                  <span>${String(t.label || '').split('<br>').map(esc).join('<br>')}</span>
                </button>
              `).join('')}
            </div>
          </div>

          <div>
            <div class="field-label" style="margin-bottom:7px;">Verdict <span class="field-optional">(optional)</span></div>
            <div class="verdict-grid">
              ${[1, 2, 3, 4, 5].map(v => `
                <button type="button" class="v-btn num ${d.verdict === v ? 'on' : ''}" data-action="setLogField" data-field="verdict" data-val="${v}" data-type="number">
                  ${v}<span>${esc(D.VERDICT_LABELS[v])}</span>
                </button>
              `).join('')}
            </div>
          </div>

          <div class="tags-row">
            <span class="field-label">Notes</span>
            <div class="tag-list">
              ${D.SHOT_TAGS.map(tag => `
                <button type="button" class="tag-chip ${d.tags.includes(tag) ? 'on' : ''}" data-action="toggleTag" data-val="${esc(tag)}">${esc(tag)}</button>
              `).join('')}
            </div>
          </div>

          <button class="btn primary full" type="button" data-action="submitShot">Save Shot</button>
        </div>
      </div>
    </div>
  `;
}

export function renderNewBag() {
  const est = D.estimateNewBag(app.bagDraft, app.state.beans, app.state.defaultDose);
  const active = activeBeans();
  const hasPhoto = app.bagScanState.photos.some(Boolean);
  const aiFilled = app.bagScanState.scanned;
  const busy = app.bagScanState.scanning || app.bagScanState.compressingSlot >= 0;
  const storageMode = D.beanStorageMode(app.bagDraft);

  return `
    <div class="subscreen">
      <div class="sub-head">
        <div class="sub-head-inner">
          <div class="sub-head-left">
            <button class="back-btn" type="button" data-action="go" data-screen="bar">${I.uiIcon('chevronLeft', 16)}<span>Bar</span></button>
            ${I.bagIcon(16)}
            <span class="sub-title">New Bag</span>
          </div>
          <span class="sub-meta">Frozen assumes 4 d rested</span>
        </div>
      </div>

      <div class="two-col-body">
        <div class="glass-card logger-left bag-scroll-pane">
          <div class="bag-scan-card">
            <div class="bag-scan-head">
              <span class="field-label" style="display:inline-flex;align-items:center;gap:5px;">
                ${I.uiIcon('camera', 13)}<span>Scan Coffee Bag</span>
              </span>
              ${AI.isConfigured(app.aiConfig)
                ? `<span class="bag-scan-hint">Front + optional back</span>`
                : `<button class="text-link" type="button" data-action="go" data-screen="settings">Add Gemini Key</button>`}
            </div>
            <div class="bag-scan-row">
              ${[0, 1].map(idx => {
                const p = app.bagScanState.photos[idx];
                const isCompressing = app.bagScanState.compressingSlot === idx;
                if (isCompressing) {
                  return `<div class="photo-slot compressing"><span>Compressing...</span></div>`;
                }
                if (p) {
                  return `
                    <div class="photo-slot filled">
                      <img src="${p.previewUrl}" alt="${idx === 0 ? 'Front label' : 'Back label'}">
                      <button class="photo-remove" type="button" data-action="removeBagPhoto" data-idx="${idx}" title="Remove photo" aria-label="Remove photo" ${app.bagScanState.scanning ? 'disabled' : ''}>&times;</button>
                    </div>
                  `;
                }
                return `
                  <label class="photo-slot${app.bagScanState.scanning ? ' disabled' : ''}">
                    <input type="file" accept="image/*" style="display:none;" data-change="pickBagPhoto" data-idx="${idx}" ${app.bagScanState.scanning ? 'disabled' : ''}>
                    ${I.uiIcon('camera', 15)}
                    <span>${idx === 0 ? 'Front Label' : 'Back / Date'}</span>
                  </label>
                `;
              }).join('')}
              <button class="btn sm primary bag-scan-btn" type="button" data-action="scanBagPhotos" ${(!hasPhoto || busy) ? 'disabled' : ''}>
                ${I.uiIcon('sparkle', 13)}
                <span>${app.bagScanState.scanning ? 'Reading...' : (aiFilled ? 'Re-scan' : 'Scan Bag')}</span>
              </button>
            </div>
            ${app.bagScanState.error ? `<div class="bag-scan-error">${esc(app.bagScanState.error)}</div>` : ''}
          </div>

          <div class="form-grid">
            <div class="field${aiFilled ? ' ai-filled' : ''}">
              <label for="newBagName">Bean Name</label>
              <input id="newBagName" placeholder="e.g. Boreal - Ethiopia" value="${esc(app.bagDraft.name)}" data-input="setBag" data-field="name">
            </div>
            <div class="field${aiFilled ? ' ai-filled' : ''}">
              <label for="newBagSubtitle">Origin / Note</label>
              <input id="newBagSubtitle" placeholder="e.g. Washed Light" value="${esc(app.bagDraft.subtitle)}" data-input="setBag" data-field="subtitle">
            </div>
            <div class="field full${aiFilled ? ' ai-filled' : ''}">
              <label>Roast &amp; Type</label>
              <div class="pill-row">
                ${D.ROASTS.map(r => `<button type="button" class="pill-opt ${app.bagDraft.roast === r ? 'on' : ''}" data-action="setBag" data-field="roast" data-val="${esc(r)}">${esc(r)}</button>`).join('')}
                <button type="button" class="pill-opt ${app.bagDraft.decaf ? 'on' : ''}" data-action="setBag" data-field="decaf" data-val="${app.bagDraft.decaf ? 'false' : 'true'}" data-type="bool">Decaf</button>
              </div>
            </div>
            <div class="field${aiFilled && !app.bagScanState.roastDateMissing ? ' ai-filled' : ''}">
              <label for="newBagRoastDate">Roast Date${app.bagScanState.roastDateMissing ? ' (Verify)' : ''}</label>
              <input id="newBagRoastDate" type="date" value="${esc(app.bagDraft.roastDate)}" data-change="setBag" data-field="roastDate">
            </div>
            <div class="field">
              <label>Storage</label>
              <div class="pill-row">
                <button type="button" class="pill-opt ${storageMode === 'fresh' ? 'on' : ''}" data-action="setBagStorage" data-val="fresh">Fresh</button>
                <button type="button" class="pill-opt ${storageMode === 'thawed' ? 'on' : ''}" data-action="setBagStorage" data-val="thawed">Thawed</button>
                <button type="button" class="pill-opt ${storageMode === 'frozen_dosing' ? 'on' : ''}" data-action="setBagStorage" data-val="frozen_dosing">Frozen</button>
              </div>
            </div>
            ${storageMode === 'thawed' ? `
              <div class="field">
                <label for="newBagThawedDate">Thawed Date</label>
                <input id="newBagThawedDate" type="date" value="${esc(app.bagDraft.thawedDate)}" data-change="setBag" data-field="thawedDate">
              </div>
            ` : ''}
            ${storageMode !== 'fresh' ? `
              <div class="field">
                <label for="newBagRested">Rested Pre-Freeze (d)</label>
                <input id="newBagRested" type="number" min="0" max="60" value="${Number(app.bagDraft.restedBeforeFreeze) || 0}" data-change="setBag" data-field="restedBeforeFreeze" data-type="nonneg">
              </div>
            ` : ''}
            <div class="field ${storageMode === 'fresh' ? 'full' : ''}">
              <label for="newBagTargetSlot">Category</label>
              <select id="newBagTargetSlot" data-change="setBag" data-field="targetSlot" data-type="number">
                ${[1, 2, 3].map(slot => {
                  const cur = active.find(a => a.slot === slot);
                  return `<option value="${slot}" ${app.bagDraft.targetSlot === slot ? 'selected' : ''}>${SLOT_NAMES[slot]}${cur ? ` (replaces ${esc(cur.name)})` : ''}</option>`;
                }).join('')}
                <option value="0" ${app.bagDraft.targetSlot === 0 ? 'selected' : ''}>Save to Shelf</option>
              </select>
            </div>
            <div class="field full${aiFilled && app.bagDraft.notes ? ' ai-filled' : ''}">
              <label for="newBagNotes">Notes &amp; Dial-In Tip</label>
              <input id="newBagNotes" placeholder="Tasting notes or dial-in reminder" value="${esc(app.bagDraft.notes)}" data-input="setBag" data-field="notes">
            </div>
          </div>

          <div class="params-strip">
            <button class="text-link" type="button" data-action="toggleBagMore">Process &amp; Density</button>
            <span style="font-size:12px;color:var(--muted);">${esc(app.bagDraft.process)}, ${esc(app.bagDraft.density)}</span>
          </div>

          ${app.showBagMore ? `
            <div class="adjust-popover">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <span class="field-label">Process &amp; Density</span>
                <button class="text-link" type="button" data-action="toggleBagMore">Done</button>
              </div>
              <div class="seg-group">
                ${D.PROCESSES.map(p => `<button type="button" class="${app.bagDraft.process === p ? 'on' : ''}" data-action="setBag" data-field="process" data-val="${esc(p)}">${esc(p)}</button>`).join('')}
              </div>
              <div class="seg-group">
                <button type="button" class="${app.bagDraft.density === 'Standard' ? 'on' : ''}" data-action="setBag" data-field="density" data-val="Standard">Standard Density</button>
                <button type="button" class="${app.bagDraft.density === 'High-Alt' ? 'on' : ''}" data-action="setBag" data-field="density" data-val="High-Alt">High-Altitude</button>
              </div>
            </div>
          ` : ''}
        </div>

        <div class="glass-card newbag-preview-card bag-scroll-pane">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <span class="insight-title" style="color:var(--accent);">${I.uiIcon('sparkle', 13)}<span>${aiFilled ? 'AI-Calibrated Start' : (est.isCustom ? 'Custom First Pull' : 'Suggested First Pull')}</span></span>
            <span class="mono num" style="font-size:11.5px;color:var(--slate);">${est.age} d effective</span>
          </div>
          <div class="instrument-body">
            <div class="radial-dial-wrap">
              ${I.radialDialSvg(est.grind, null)}
              <span class="dial-micro">DIAL</span>
              <span class="dial-big num">${est.grind}</span>
            </div>
            <div class="instrument-metrics">
              <div class="stepper-ctrl">
                <button class="step-btn" type="button" data-action="overrideBagGrind" data-val="${est.grind - 1}" aria-label="Grind finer">&minus;</button>
                <button class="step-btn" type="button" data-action="overrideBagGrind" data-val="${est.grind + 1}" aria-label="Grind coarser">+</button>
              </div>
              <div class="instrument-pills-row">
                <button type="button" style="border:none;background:transparent;padding:0;cursor:pointer;" data-action="cycleBagTemp" data-val="${esc(est.temp)}">${tempPillHtml(est.temp, 'compact')}</button>
                <button type="button" class="strength-pill" style="cursor:pointer;" data-action="cycleBagStrength" data-val="${est.strength}">${I.strengthBars(est.strength, true, 13)}</button>
              </div>
              <span class="mono num" style="font-size:12px;color:var(--slate);">${est.dose.toFixed(0)} g &rarr; ${est.targetYieldMin}-${est.targetYieldMax} g &middot; ${est.targetTimeMin}-${est.targetTimeMax} s</span>
              <span class="mono" style="font-size:11px;color:var(--muted);">${est.manualStop ? 'Manual stop on scale' : 'Auto stop'}</span>
            </div>
          </div>

          <div class="bag-preview-notes">
            ${app.bagScanState.tastingNotes ? `<div style="margin-bottom:4px;color:var(--ink);"><strong>Notes:</strong> ${esc(app.bagScanState.tastingNotes)}</div>` : ''}
            ${app.bagScanState.rationale ? `<div style="margin-bottom:4px;">${esc(app.bagScanState.rationale)}</div>` : ''}
            ${app.bagScanState.roastDateMissing ? `<div style="margin-bottom:4px;color:var(--accent);">No roast date visible on label. Confirm roast date and Fresh/Thawed status before saving.</div>` : ''}
            ${est.isCustom || aiFilled
              ? `Custom start set. <button class="text-link" type="button" data-action="resetBagOverride">Reset to Estimate</button>`
              : `Basis: ${esc(est.notes.join(', '))}.`}
          </div>

          <button class="btn primary full" type="button" data-action="saveNewBag" ${app.bagScanState.scanning ? 'disabled' : ''}>Add Bag</button>
        </div>
      </div>
    </div>
  `;
}

export function renderShelf() {
  const shelf = shelfBeans();
  const active = activeBeans();
  return `
    <div class="subscreen">
      <div class="sub-head">
        <div class="sub-head-inner">
          <div class="sub-head-left">
            <button class="back-btn" type="button" data-action="go" data-screen="bar">${I.uiIcon('chevronLeft', 16)}<span>Bar</span></button>
            <span class="sub-title">Shelf</span>
          </div>
          <span class="sub-meta num">${shelf.length} stored</span>
        </div>
      </div>
      <div class="scroll-list">
        ${shelf.length === 0 ? `
          <div class="glass-card empty-state-card">
            <div class="empty-state-title">Your Shelf is Empty</div>
            <p class="empty-state-desc">Store resting or backup bags here and swap them into Med-Dark, Light, or Decaf anytime.</p>
            <button class="btn primary" type="button" data-action="go" data-screen="newbag">${I.uiIcon('plus', 15)}<span>Add New Bag</span></button>
          </div>
        ` : ''}
        ${shelf.map(b => `
          <div class="glass-card list-card">
            <div class="list-main">
              <div class="list-title">
                <span>${esc(b.name)}</span>
                ${b.subtitle ? `<span class="list-subtitle">${esc(b.subtitle)}</span>` : ''}
                ${b.decaf ? `<span class="decaf-stamp">Decaf</span>` : ''}
                ${I.roastPips(b.roast)}
              </div>
              <div class="list-sub num">
                <span>${esc(b.roast)}${D.beanStorageMode(b) === 'frozen_dosing' ? ' · Frozen' : (D.beanStorageMode(b) === 'thawed' ? ' · Thawed' : '')}</span>
                <span>&middot; Dial <strong>${b.grind}</strong></span>
                ${tempPillHtml(b.temp, 'compact')}
                ${I.strengthBars(b.strength, true, 12)}
                <span>&middot; ${D.formatYieldTarget(b)} in ${D.formatTimeTarget(b)}</span>
              </div>
              ${b.notes ? `<div class="list-advice">${esc(b.notes)}</div>` : ''}
            </div>
            <div class="list-actions">
              <button class="btn sm" type="button" data-action="editBean" data-id="${esc(b.id)}">Edit</button>
              ${[1, 2, 3].map(slot => `<button class="btn sm" type="button" data-action="swapShelfIntoSlot" data-id="${esc(b.id)}" data-slot="${slot}">${SLOT_NAMES[slot]}</button>`).join('')}
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

export function renderHistory() {
  const list = app.historyFilter === 'all'
    ? app.state.shots
    : app.state.shots.filter(s => s.beanId === app.historyFilter);
  return `
    <div class="subscreen">
      <div class="sub-head">
        <div class="sub-head-inner">
          <div class="sub-head-left">
            <button class="back-btn" type="button" data-action="go" data-screen="bar">${I.uiIcon('chevronLeft', 16)}<span>Bar</span></button>
            <span class="sub-title">History</span>
          </div>
          <select class="sub-filter-select" aria-label="Filter history by coffee" data-change="setHistoryFilter">
            <option value="all" ${app.historyFilter === 'all' ? 'selected' : ''}>All Coffees (${app.state.shots.length})</option>
            ${app.state.beans.map(b => `<option value="${esc(b.id)}" ${app.historyFilter === b.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="scroll-list">
        ${list.length === 0 ? `
          <div class="glass-card empty-state-card">
            <div class="empty-state-title">No Shots Logged Yet</div>
            <p class="empty-state-desc">Pull a shot from the Bar view to start tracking yield, first-drop timing, and dial-in advice.</p>
            <button class="btn primary" type="button" data-action="go" data-screen="bar">Back to Bar</button>
          </div>
        ` : ''}
        ${list.map(s => {
          const tLabel = s.tasteLevel != null ? ((D.TASTE_LEVELS.find(x => x.id === s.tasteLevel) || {}).short || '') : '';
          const vLabel = s.verdict != null ? `${s.verdict}/5` : '';
          const ratingStr = [tLabel, vLabel].filter(Boolean).join(', ') || 'Unrated';
          const ratio = D.calcRatio(s.yieldG, s.dose || app.state.defaultDose);
          const flow = D.calcFlowRate(s.yieldG, s.timeS);
          return `
            <div class="glass-card list-card">
              <div class="list-main">
                <div class="list-title">
                  <span>${esc(s.beanName)}</span>
                  <span class="mono num list-date">${esc(s.at)}</span>
                  ${Array.isArray(s.tags) && s.tags.length > 0 ? s.tags.map(t => `<span class="diff-chip">${esc(t)}</span>`).join('') : ''}
                </div>
                <div class="list-advice">${esc(s.advice)}</div>
              </div>
              <div class="list-right num">
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:flex-end;">
                  ${tempPillHtml(s.temp, 'compact')}
                  <span class="mono" style="font-size:12.5px;font-weight:600;">Dial ${s.grind}, ${s.yieldG} g in ${s.timeS} s</span>
                </div>
                <div style="display:flex;align-items:center;gap:8px;font-size:12px;color:var(--slate);">
                  <span>${ratio ? ratio : ''}${flow != null ? ` · ${flow.toFixed(2)} g/s` : ''} &middot; ${esc(ratingStr)}</span>
                  <button class="btn sm danger list-del-btn" type="button" data-action="deleteShot" data-id="${esc(s.id)}" title="Delete shot">Delete</button>
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

export function renderSettings() {
  const autoLabel = app.aiConfig.model
    ? `Auto (currently ${app.aiConfig.model})`
    : 'Auto (best Flash)';
  const themeMode = app.state.theme || 'auto';
  const syncMode = app.syncModeDraft || app.syncConfig.mode || 'repo';
  const syncReady = isSyncConfigured(app.syncConfig);
  const repoLabel = `${app.syncRepoDraft || DEFAULT_SYNC_REPO} (${app.syncBranchDraft || DEFAULT_SYNC_BRANCH}/${app.syncPathDraft || DEFAULT_SYNC_PATH})`;
  return `
    <div class="subscreen">
      <div class="sub-head">
        <div class="sub-head-inner">
          <div class="sub-head-left">
            <button class="back-btn" type="button" data-action="go" data-screen="bar">${I.uiIcon('chevronLeft', 16)}<span>Bar</span></button>
            <span class="sub-title">Settings &amp; Sync</span>
          </div>
          <span class="sub-meta">${syncReady ? (app.syncConfig.mode === 'gist' ? 'Gist Configured' : 'GitHub Repo Sync') : 'Local Storage'}</span>
        </div>
      </div>
      <div class="two-col-body">
        <div class="glass-card logger-left settings-col">
          <div class="setting-card">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <span class="field-label" style="display:inline-flex;align-items:center;gap:5px;">
                ${I.uiIcon('sparkle', 13)}<span>AI Barista (Gemini Free API)</span>
              </span>
              <span class="ai-status-badge ${esc(app.aiKeyStatus.mode)}">${esc(app.aiKeyStatus.text)}</span>
            </div>
            <p class="setting-desc">
              Free tier needs no credit card:
              <a class="text-link" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">AI Studio</a>
              &rarr; Create API key &rarr; Paste below.
            </p>
            <div class="field">
              <label for="aiApiKey">Gemini API Key</label>
              <input id="aiApiKey" type="password" placeholder="AIza... (stored locally on this device)" value="${esc(app.aiKeyDraft)}" data-input="setAiKeyDraft">
            </div>
            ${app.aiKeyError ? `<div class="ai-key-error">${esc(app.aiKeyError)}</div>` : ''}
            ${app.aiConfig.availableModels && app.aiConfig.availableModels.length > 0 ? `
              <div class="field">
                <label for="aiModelSelect">Model${app.aiConfig.fallbackModel ? ` (fallback: ${esc(app.aiConfig.fallbackModel)})` : ''}</label>
                <select id="aiModelSelect" data-change="setAiModel">
                  <option value="" ${!app.aiConfig.model ? 'selected' : ''}>${esc(autoLabel)}</option>
                  ${app.aiConfig.availableModels.map(m => `<option value="${esc(m)}" ${app.aiConfig.model === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}
                </select>
              </div>
            ` : ''}
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
              <button class="btn sm primary" type="button" data-action="testAiKey">Save &amp; Test Key</button>
              ${app.aiConfig.apiKey ? `<button class="btn sm danger" type="button" data-action="clearAiKey">Clear Key</button>` : ''}
            </div>
            <p class="setting-footnote">
              Photos and questions go directly to Google's Gemini API (rate limits fall back to Flash-Lite automatically).
            </p>
          </div>

          <div class="setting-card">
            <div class="field-label">Display &amp; Bar Preferences</div>
            <div class="inline-row setting-row-first">
              <span class="setting-row-label">Appearance</span>
              <div class="seg-group" role="group" aria-label="Appearance mode">
                ${['auto', 'light', 'dark'].map(m => `
                  <button type="button" class="${themeMode === m ? 'on' : ''}" data-action="setTheme" data-val="${m}" aria-pressed="${themeMode === m ? 'true' : 'false'}">${m === 'auto' ? 'Auto' : (m === 'light' ? 'Light' : 'Dark')}</button>
                `).join('')}
              </div>
            </div>
            <div class="inline-row">
              <span class="setting-row-label">Wheel Tick Sound</span>
              <button class="ios-switch ${app.state.soundHaptics ? 'on' : ''}" type="button" role="switch" aria-checked="${app.state.soundHaptics ? 'true' : 'false'}" aria-label="Wheel tick sound" data-action="toggleSound">
                <span class="ios-switch-thumb"></span>
              </button>
            </div>
            <div class="inline-row">
              <span class="setting-row-label">Default Dose</span>
              <div class="stepper-ctrl">
                <button class="step-btn" type="button" data-action="stepDefaultDose" data-delta="-0.5" aria-label="Decrease default dose">&minus;</button>
                <span class="num" style="font-size:13.5px;font-weight:600;min-width:48px;text-align:center;">${Number(app.state.defaultDose).toFixed(1)} g</span>
                <button class="step-btn" type="button" data-action="stepDefaultDose" data-delta="0.5" aria-label="Increase default dose">+</button>
              </div>
            </div>
            <div class="inline-row">
              <span class="setting-row-label">Standby Timeout</span>
              <button class="toggle-chip" type="button" data-action="cycleIdle">${app.state.idleMinutes} min</button>
            </div>
          </div>
        </div>

        <div class="glass-card logger-right settings-col">
          <div class="setting-card">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <span class="field-label">Cross-Device Sync</span>
              ${I.cloudIcon(15)}
            </div>
            <div class="seg-group" role="group" aria-label="Sync backend" style="width:fit-content;">
              <button type="button" class="${syncMode === 'repo' ? 'on' : ''}" data-action="setSyncMode" data-val="repo">GitHub Repo (data)</button>
              <button type="button" class="${syncMode === 'gist' ? 'on' : ''}" data-action="setSyncMode" data-val="gist">Private Gist</button>
            </div>
            ${syncMode === 'repo' ? `
              <p class="setting-desc">
                One-token sync to a dedicated <code>data</code> branch on your GitHub repo. Auto-creates the branch on first sync and merges safely by shot ID.
              </p>
              <div class="sync-target-badge">${esc(repoLabel)}</div>
              <div class="field">
                <label for="syncToken">GitHub Fine-Grained Token (Contents: Read &amp; Write)</label>
                <input id="syncToken" type="password" placeholder="github_pat_... (stored locally on this device)" value="${esc(app.syncTokenDraft)}" data-input="setSyncDraft" data-field="token">
              </div>
            ` : `
              <p class="setting-desc">
                Sync across LG G6, iPhone 17, and Desktop using a dedicated Gist-only token. Changes merge safely by shot ID and work offline.
              </p>
              <div class="field">
                <label for="syncGistId">Private Gist ID</label>
                <input id="syncGistId" placeholder="e.g. a1b2c3d4e5..." value="${esc(app.syncGistDraft)}" data-input="setSyncDraft" data-field="gistId">
              </div>
              <div class="field">
                <label for="syncToken">Gist-Only Personal Access Token</label>
                <input id="syncToken" type="password" placeholder="ghp_... (stored locally on this device)" value="${esc(app.syncTokenDraft)}" data-input="setSyncDraft" data-field="token">
              </div>
            `}
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
              <button class="btn sm primary" type="button" data-action="saveSync">Save &amp; Sync</button>
              <button class="btn sm" type="button" data-action="syncNow" data-silent="false">${I.uiIcon('sync', 13)}<span>Sync Now</span></button>
              ${syncReady ? `<button class="btn sm" type="button" data-action="copyPairingLink">Copy Pairing Link</button>` : ''}
            </div>
            ${syncReady && app.aiConfig.apiKey ? `
              <label class="pair-ai-toggle">
                <input id="pairIncludeAi" type="checkbox">
                <span>Include Gemini key (opt-in; treat link like a password)</span>
              </label>
            ` : ''}
            <p class="setting-footnote">
              Tip: After saving on Desktop, click <strong>Copy Pairing Link</strong> to pair your iPhone 17 or LG G6 in one tap (the URL hash clears immediately after saving locally).
            </p>
          </div>

          <div class="setting-card">
            <div class="field-label">Shot History &amp; Backups</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button class="btn sm" type="button" data-action="openHistory" data-id="all">${I.uiIcon('clock', 14)}<span>View History (${app.state.shots.length})</span></button>
              <button class="btn sm primary" type="button" data-action="exportJson">${I.uiIcon('download', 14)}<span>Export JSON</span></button>
              <label class="btn sm" style="cursor:pointer;">
                ${I.uiIcon('upload', 14)}<span>Import JSON</span>
                <input type="file" accept=".json" style="display:none;" data-change="importJson">
              </label>
              <button class="btn sm danger" type="button" data-action="resetSeed">Reset Defaults</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

export function renderStandby() {
  const next = todBean();
  const catLabel = next ? (SLOT_NAMES[next.slot] || 'Bar') : 'Bar';
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const overlay = document.getElementById('standbyOverlay');
  if (!next) {
    overlay.innerHTML = `
      <div class="standby-left">
        <div class="standby-clock num">${hh}:${mm}</div>
        <div class="standby-brand">
          ${I.brandMark(20, true)}
          <span>L's Espresso Bar</span>
          <span class="standby-tod">${esc(catLabel)}</span>
        </div>
      </div>
      <div class="standby-right">
        <div class="standby-bean">No Active Beans on Bar</div>
        <div class="standby-hint">Tap Anywhere to Wake</div>
      </div>
    `;
    return;
  }
  overlay.innerHTML = `
    <div class="standby-left">
      <div class="standby-clock num">${hh}:${mm}</div>
      <div class="standby-brand">
        ${I.brandMark(20, true)}
        <span>L's Espresso Bar</span>
        <span class="standby-tod">${esc(catLabel)}</span>
      </div>
    </div>
    <div class="standby-right">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:16px;">
        ${I.brandMark(108, true)}
        <div style="text-align:right;">
          <div class="standby-dial-lbl">GRIND DIAL</div>
          <div class="standby-dial num">${next.grind}</div>
        </div>
      </div>
      <div>
        <div class="standby-bean">${esc(next.name)}</div>
        <div class="standby-specs num">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            ${tempPillHtml(next.temp, 'compact')}
            <span>${D.strengthLabel(next.strength)} Strength</span>
          </div>
          <span>${D.formatYieldTarget(next)} in ${D.formatTimeTarget(next)} first-drop${next.manualStop ? ' · Manual Stop' : ''}</span>
        </div>
      </div>
      <div class="standby-hint">Tap Anywhere to Wake</div>
    </div>
  `;
}
