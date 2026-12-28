import {
  app,
  esc,
  tempPillHtml,
  currentTodKey,
  activeBeans,
  shelfBeans,
  todBean,
  beanAgeText,
  findBean
} from './store.js?v=10';
import { ensureAudio, triggerTickHaptic } from './haptics.js?v=10';

const I = window.EspressoIcons;
const D = window.EspressoData;
const T = window.EspressoTips;
const AI = window.EspressoAI;

export function renderTopbar() {
  const todKey = currentTodKey();
  const todMeta = D.TOD_META[todKey];
  const todLabel = app.state.todOverride ? todMeta.label : `Auto: ${todMeta.label}`;
  const shelfCount = shelfBeans().length;

  const top = document.getElementById('appTopbar');
  top.innerHTML = `
    <div class="brand-group">
      <button class="brand-mark-btn" type="button" data-action="go" data-screen="bar" title="On bar">
        ${I.brandMark(20)}
        <span class="brand-name">L's Espresso Bar</span>
      </button>
      <button class="tod-pill" type="button" data-action="cycleTod" title="Click to cycle time-of-day preview">
        ${I.todIcon(todMeta.slot, 12)}
        <span>${esc(todLabel)}</span>
      </button>
    </div>
    <div class="topbar-nav">
      <button class="nav-btn desktop-only ask-topbar-btn" type="button" data-action="openAiChat" title="Ask Barista AI">
        ${I.uiIcon('sparkle', 14)}<span>Ask AI</span>
      </button>
      <button class="nav-btn accent desktop-only ${app.screen === 'newbag' ? 'active' : ''}" type="button" data-action="go" data-screen="newbag">
        ${I.uiIcon('plus', 14)}<span>New bag</span>
      </button>
      <button class="nav-btn desktop-only ${app.screen === 'shelf' ? 'active' : ''}" type="button" data-action="go" data-screen="shelf">
        ${I.uiIcon('layers', 14)}<span>Shelf (${shelfCount})</span>
      </button>
      <button class="nav-btn desktop-only ${app.screen === 'history' ? 'active' : ''}" type="button" data-action="openHistory" data-id="all" title="Shot history">
        ${I.uiIcon('clock', 14)}<span>History</span>
      </button>
      <button class="nav-btn desktop-only ${app.screen === 'standby' ? 'active' : ''}" type="button" data-action="go" data-screen="standby">
        ${I.uiIcon('moon', 14)}<span>Standby</span>
      </button>
      <button class="sync-pill" type="button" data-action="syncNow" data-silent="false" title="Cloud sync: ${esc(app.syncStatus.text)}">
        ${I.cloudIcon(13)}
        <span class="sync-dot ${esc(app.syncStatus.mode)}"></span>
        <span class="sync-text">${esc(app.syncStatus.text)}</span>
      </button>
      <button class="nav-btn icon-only ${app.screen === 'settings' || app.screen === 'history' ? 'active' : ''}" type="button" data-action="go" data-screen="settings" title="Settings" aria-label="Settings">
        ${I.uiIcon('sliders', 15)}
      </button>
    </div>
  `;

  const tab = document.getElementById('mobileTabbar');
  tab.innerHTML = `
    <button class="tab-btn ${app.screen === 'bar' || app.screen === 'log' ? 'active' : ''}" type="button" data-action="go" data-screen="bar">
      ${I.uiIcon('bar', 19)}<span>On bar</span>
    </button>
    <button class="tab-btn ${app.screen === 'newbag' ? 'active' : ''}" type="button" data-action="go" data-screen="newbag">
      ${I.uiIcon('plus', 19)}<span>New bag</span>
    </button>
    <button class="tab-btn ${app.screen === 'shelf' ? 'active' : ''}" type="button" data-action="go" data-screen="shelf">
      ${I.uiIcon('layers', 19)}<span>Shelf</span>
    </button>
    <button class="tab-btn ${app.screen === 'standby' ? 'active' : ''}" type="button" data-action="go" data-screen="standby">
      ${I.uiIcon('moon', 19)}<span>Standby</span>
    </button>
  `;
}

export function renderBar() {
  const beans = activeBeans();
  const hero = todBean();
  if (!hero) {
    return `<div style="padding:32px;text-align:center;color:var(--slate);">No active beans on bar. Tap New bag to add one.</div>`;
  }
  const others = beans.filter(b => b.id !== hero.id);
  const lastBean = findBean(app.state.lastPulledBeanId);
  const slotNames = { 1: 'Morning', 2: 'Afternoon', 3: 'Evening' };

  const heroAgeLabel = beanAgeText(hero);
  const ghostGrind = lastBean && lastBean.id !== hero.id ? Number(lastBean.grind) : null;
  const grindChanged = ghostGrind != null && ghostGrind !== Number(hero.grind);
  const needsPurge = grindChanged && Math.abs(ghostGrind - Number(hero.grind)) >= 3;
  const recentHeroShots = app.state.shots.filter(s => s.beanId === hero.id).slice(0, 3);
  const dailyTip = T.currentTipForBean(hero);

  return `
    <div class="bar-layout">
      <article class="hero-card" style="--active-slot: ${hero.slot === 3 ? 'var(--hero-slot-3)' : `var(--slot-${hero.slot})`};">
        <div style="display:flex;flex-direction:column;gap:6px;">
          <div class="hero-kicker-row">
            <span class="hero-kicker"><span class="live-dot"></span>${app.heroOverrideId ? 'Selected' : 'Up next'} &middot; ${slotNames[hero.slot]}</span>
            ${I.roastPips(hero.roast)}
          </div>
          <div class="hero-title-row">
            <button type="button" class="hero-id" data-action="editBean" data-id="${esc(hero.id)}" title="Tap to edit recipe or swap">
              <div class="hero-name">${esc(hero.name)}</div>
              <div class="hero-sub num">
                <span>${esc(hero.roast)}${hero.subtitle ? ' · ' + esc(hero.subtitle) : ''} · ${esc(heroAgeLabel)}</span>
                ${hero.decaf ? `<span class="decaf-stamp">Decaf</span>` : ''}
              </div>
            </button>
            <div class="hero-actions">
              <button class="ask-hero-btn" type="button" data-action="openAiChat" data-id="${esc(hero.id)}" title="Troubleshoot with Barista AI">
                ${I.uiIcon('sparkle', 13)}<span>Ask AI</span>
              </button>
              <button class="edit-hero-btn" type="button" data-action="editBean" data-id="${esc(hero.id)}" title="Edit bean settings" aria-label="Edit bean settings">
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
          <button type="button" class="hero-recent-strip num" data-action="openHistory" data-id="${esc(hero.id)}" title="View shot history">
            ${recentHeroShots.map(s => {
              const ratio = D.calcRatio(s.yieldG, s.dose || hero.dose);
              const flow = D.calcFlowRate(s.yieldG, s.timeS);
              return `<span class="recent-shot-item v${s.verdict}">#${s.grind} ${s.yieldG}g/${s.timeS}s${ratio ? ' ' + ratio : ''}${flow != null ? ' ' + flow.toFixed(1) + 'g/s' : ''}</span>`;
            }).join('<span class="recent-sep">&rsaquo;</span>')}
          </button>
        ` : ''}

        <button class="btn primary full hero-cta" type="button" data-action="openLogger" data-id="${esc(hero.id)}">
          ${I.uiIcon('timer', 15)}
          <span>Log shot</span>
        </button>

        <div class="hero-tip-footer">
          <button class="hero-tip-text" type="button" data-action="openTipModal" title="Read full note">
            <span class="tip-tag">${esc(T.tipCategory(dailyTip))}</span><strong>${esc(dailyTip.topic)}:</strong> ${esc(dailyTip.text)}
          </button>
          <button class="tip-next" type="button" data-action="nextTip" title="Show another tip">Next &rarr;</button>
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
                <button type="button" class="rail-id" data-action="promoteHero" data-id="${esc(b.id)}" title="Tap to focus this bean in hero view">
                  <div class="rail-kicker">${slotNames[b.slot]}</div>
                  <div class="rail-name">${esc(b.name)}</div>
                  <div class="rail-sub num">
                    <span>${esc(b.roast)} · ${esc(bAgeText)}</span>
                    ${b.decaf ? `<span class="decaf-stamp">Decaf</span>` : ''}
                    ${I.roastPips(b.roast)}
                  </div>
                </button>
                <div class="rail-right-col">
                  <button type="button" class="rail-edit-btn" data-action="editBean" data-id="${esc(b.id)}" title="Edit ${esc(b.name)}" aria-label="Edit ${esc(b.name)}">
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
                <button class="btn rail-cta" type="button" data-action="openLogger" data-id="${esc(b.id)}">Log shot</button>
              </div>
            </article>
          `;
        }).join('')}
      </section>
    </div>
  `;
}

export function renderWheelHtml(field, min, max, val, unit, labelText, labelExtra) {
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

export function updateWheelVisual(field, v) {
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

export function bindWheels() {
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
      startVal = app.logDraft[field];
      strip.classList.add('dragging');
      vp.setPointerCapture(e.pointerId);
    };
    vp.onpointermove = (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      if (Math.abs(dx) > 3) moved = true;
      const nextV = D.clamp(Math.round(startVal - dx / stepPx), min, max);
      if (nextV !== app.logDraft[field]) {
        app.logDraft[field] = nextV;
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
          if (tv !== app.logDraft[field]) {
            app.logDraft[field] = tv;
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
      const nextV = D.clamp(app.logDraft[field] + dir, min, max);
      if (nextV !== app.logDraft[field]) {
        app.logDraft[field] = nextV;
        triggerTickHaptic(nextV % 5 === 0, false);
        updateWheelVisual(field, nextV);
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
      ${!app.timerRunning && app.timerElapsedMs > 0 ? `<button type="button" class="timer-reset-btn" data-action="resetTimer" title="Reset timer">Reset</button>` : ''}
    </span>
  `;

  return `
    <div class="subscreen">
      <div class="sub-head">
        <div class="sub-head-left">
          <button class="back-btn" type="button" data-action="go" data-screen="bar">${I.uiIcon('chevronLeft', 15)}<span>Bar</span></button>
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
              <button class="step-btn" type="button" data-action="stepLog" data-field="grind" data-delta="-1" aria-label="Grind finer">&minus;</button>
              <span class="step-val num" id="logGrindVal">${d.grind}</span>
              <button class="step-btn" type="button" data-action="stepLog" data-field="grind" data-delta="1" aria-label="Grind coarser">+</button>
            </div>
          </div>

          <div class="params-strip">
            <div class="params-summary num">
              ${tempPillHtml(d.temp, 'compact')}
              ${I.strengthDots(d.strength, true)}
              <span>· ${Number(d.dose).toFixed(1)} g dose</span>
            </div>
            <button class="text-link" type="button" data-action="toggleAdjust">${app.showAdjust ? 'Close' : 'Adjust'}</button>
          </div>

          ${app.showAdjust ? `
            <div class="adjust-popover">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <span class="field-label">Brew parameters</span>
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
                <span style="font-size:12px;color:var(--slate);">Dose</span>
                <div class="seg-group">
                  <button type="button" data-action="stepLog" data-field="dose" data-delta="-0.5" aria-label="Decrease dose">&minus;</button>
                  <span style="padding:5px 10px;font-size:12px;font-weight:600;" class="num" id="logDoseVal">${Number(d.dose).toFixed(1)} g</span>
                  <button type="button" data-action="stepLog" data-field="dose" data-delta="0.5" aria-label="Increase dose">+</button>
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
                <button type="button" class="taste-btn ${d.tasteLevel === t.id ? 'on' : ''}" data-action="setLogField" data-field="tasteLevel" data-val="${t.id}" data-type="number">
                  <span class="taste-dot" style="background:${t.dot};"></span>
                  <span>${esc(t.label)}</span>
                </button>
              `).join('')}
            </div>
          </div>

          <div>
            <div class="field-label" style="margin-bottom:6px;">Verdict</div>
            <div class="verdict-grid">
              ${[1, 2, 3, 4, 5].map(v => `
                <button type="button" class="v-btn num ${d.verdict === v ? 'on' : ''}" data-action="setLogField" data-field="verdict" data-val="${v}" data-type="number">
                  ${v}<span>${esc(D.VERDICT_LABELS[v])}</span>
                </button>
              `).join('')}
            </div>
          </div>

          <div class="tags-row">
            <span class="field-label" style="color:var(--muted);font-weight:500;">Notes</span>
            <div class="tag-list">
              ${D.SHOT_TAGS.map(tag => `
                <button type="button" class="tag-chip ${d.tags.includes(tag) ? 'on' : ''}" data-action="toggleTag" data-val="${esc(tag)}">${esc(tag)}</button>
              `).join('')}
            </div>
          </div>

          <button class="btn primary full" type="button" data-action="submitShot">Save shot</button>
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
        <div class="sub-head-left">
          <button class="back-btn" type="button" data-action="go" data-screen="bar">${I.uiIcon('chevronLeft', 15)}<span>Bar</span></button>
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
              ${AI.isConfigured(app.aiConfig)
                ? `<span class="bag-scan-hint">Front + optional back</span>`
                : `<button class="text-link" type="button" style="font-size:11px;" data-action="go" data-screen="settings">Add free Gemini key</button>`}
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
                      <button class="photo-remove" type="button" data-action="removeBagPhoto" data-idx="${idx}" title="Remove photo" ${app.bagScanState.scanning ? 'disabled' : ''}>&times;</button>
                    </div>
                  `;
                }
                return `
                  <label class="photo-slot${app.bagScanState.scanning ? ' disabled' : ''}">
                    <input type="file" accept="image/*" style="display:none;" data-change="pickBagPhoto" data-idx="${idx}" ${app.bagScanState.scanning ? 'disabled' : ''}>
                    ${I.uiIcon('camera', 15)}
                    <span>${idx === 0 ? 'Front label' : 'Back / date'}</span>
                  </label>
                `;
              }).join('')}
              <button class="btn sm primary bag-scan-btn" type="button" data-action="scanBagPhotos" ${(!hasPhoto || busy) ? 'disabled' : ''}>
                ${I.uiIcon('sparkle', 13)}
                <span>${app.bagScanState.scanning ? 'Reading...' : (aiFilled ? 'Re-scan' : 'Scan bag')}</span>
              </button>
            </div>
            ${app.bagScanState.error ? `<div class="bag-scan-error">${esc(app.bagScanState.error)}</div>` : ''}
          </div>

          <div class="form-grid">
            <div class="field${aiFilled ? ' ai-filled' : ''}">
              <label for="newBagName">Bean name</label>
              <input id="newBagName" placeholder="e.g. Boreal - Ethiopia" value="${esc(app.bagDraft.name)}" data-input="setBag" data-field="name">
            </div>
            <div class="field${aiFilled ? ' ai-filled' : ''}">
              <label for="newBagSubtitle">Origin / note</label>
              <input id="newBagSubtitle" placeholder="e.g. Washed Light" value="${esc(app.bagDraft.subtitle)}" data-input="setBag" data-field="subtitle">
            </div>
            <div class="field full${aiFilled ? ' ai-filled' : ''}">
              <label>Roast and type</label>
              <div class="pill-row">
                ${D.ROASTS.map(r => `<button type="button" class="pill-opt ${app.bagDraft.roast === r ? 'on' : ''}" data-action="setBag" data-field="roast" data-val="${esc(r)}">${esc(r)}</button>`).join('')}
                <button type="button" class="pill-opt ${app.bagDraft.decaf ? 'on' : ''}" data-action="setBag" data-field="decaf" data-val="${app.bagDraft.decaf ? 'false' : 'true'}" data-type="bool">Decaf</button>
              </div>
            </div>
            <div class="field${aiFilled && !app.bagScanState.roastDateMissing ? ' ai-filled' : ''}">
              <label for="newBagRoastDate">Roast date${app.bagScanState.roastDateMissing ? ' (verify)' : ''}</label>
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
                <label for="newBagThawedDate">Thawed date</label>
                <input id="newBagThawedDate" type="date" value="${esc(app.bagDraft.thawedDate)}" data-change="setBag" data-field="thawedDate">
              </div>
            ` : ''}
            ${storageMode !== 'fresh' ? `
              <div class="field">
                <label for="newBagRested">Rested pre-freeze (d)</label>
                <input id="newBagRested" type="number" min="0" max="60" value="${Number(app.bagDraft.restedBeforeFreeze) || 0}" data-change="setBag" data-field="restedBeforeFreeze" data-type="nonneg">
              </div>
            ` : ''}
            <div class="field ${storageMode === 'fresh' ? 'full' : ''}">
              <label for="newBagTargetSlot">Assign to</label>
              <select id="newBagTargetSlot" data-change="setBag" data-field="targetSlot" data-type="number">
                ${active.map(a => `<option value="${a.slot}" ${app.bagDraft.targetSlot === a.slot ? 'selected' : ''}>Slot ${a.slot} (replaces ${esc(a.name)})</option>`).join('')}
                <option value="0" ${app.bagDraft.targetSlot === 0 ? 'selected' : ''}>Save to shelf</option>
              </select>
            </div>
            <div class="field full${aiFilled && app.bagDraft.notes ? ' ai-filled' : ''}">
              <label for="newBagNotes">Notes &amp; dial-in tip</label>
              <input id="newBagNotes" placeholder="Tasting notes or dial-in reminder" value="${esc(app.bagDraft.notes)}" data-input="setBag" data-field="notes">
            </div>
          </div>

          <div class="params-strip">
            <button class="text-link" type="button" data-action="toggleBagMore">Process and density</button>
            <span style="font-size:11.5px;color:var(--muted);">${esc(app.bagDraft.process)}, ${esc(app.bagDraft.density)}</span>
          </div>

          ${app.showBagMore ? `
            <div class="adjust-popover">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <span class="field-label">Process and density</span>
                <button class="text-link" type="button" data-action="toggleBagMore">Done</button>
              </div>
              <div class="seg-group">
                ${D.PROCESSES.map(p => `<button type="button" class="${app.bagDraft.process === p ? 'on' : ''}" data-action="setBag" data-field="process" data-val="${esc(p)}">${esc(p)}</button>`).join('')}
              </div>
              <div class="seg-group">
                <button type="button" class="${app.bagDraft.density === 'Standard' ? 'on' : ''}" data-action="setBag" data-field="density" data-val="Standard">Standard density</button>
                <button type="button" class="${app.bagDraft.density === 'High-Alt' ? 'on' : ''}" data-action="setBag" data-field="density" data-val="High-Alt">High-altitude</button>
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
                <button class="step-btn hero-step-btn" type="button" data-action="overrideBagGrind" data-val="${est.grind - 1}" aria-label="Grind finer">&minus;</button>
                <button class="step-btn hero-step-btn" type="button" data-action="overrideBagGrind" data-val="${est.grind + 1}" aria-label="Grind coarser">+</button>
              </div>
              <button type="button" style="border:none;background:transparent;padding:0;cursor:pointer;width:fit-content;" data-action="cycleBagTemp" data-val="${esc(est.temp)}">${tempPillHtml(est.temp, 'compact')}</button>
              <button type="button" class="strength-pill" style="cursor:pointer;" data-action="cycleBagStrength" data-val="${est.strength}">${I.strengthBars(est.strength, true, 13)}</button>
              <span class="mono num" style="font-size:11.5px;color:var(--hero-slate);">${est.dose.toFixed(0)} g &rarr; ${est.targetYieldMin}-${est.targetYieldMax} g &middot; ${est.targetTimeMin}-${est.targetTimeMax} s</span>
              <span class="mono" style="font-size:10px;color:var(--hero-muted);">${est.manualStop ? 'Manual stop on scale' : 'Auto stop'}</span>
            </div>
          </div>

          <div class="bag-preview-notes">
            ${app.bagScanState.tastingNotes ? `<div style="margin-bottom:4px;color:var(--hero-ink);"><strong>Notes:</strong> ${esc(app.bagScanState.tastingNotes)}</div>` : ''}
            ${app.bagScanState.rationale ? `<div style="margin-bottom:4px;">${esc(app.bagScanState.rationale)}</div>` : ''}
            ${app.bagScanState.roastDateMissing ? `<div style="margin-bottom:4px;color:var(--dial-active);">No roast date visible on label. Confirm roast date and Fresh/Thawed status before saving.</div>` : ''}
            ${est.isCustom || aiFilled
              ? `Custom start set. <button class="text-link" type="button" style="color:var(--dial-active);" data-action="resetBagOverride">Reset to estimate</button>`
              : `Basis: ${esc(est.notes.join(', '))}.`}
          </div>

          <button class="btn primary full" type="button" data-action="saveNewBag" ${app.bagScanState.scanning ? 'disabled' : ''}>Add bag</button>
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
        <div class="sub-head-left">
          <button class="back-btn" type="button" data-action="go" data-screen="bar">${I.uiIcon('chevronLeft', 15)}<span>Bar</span></button>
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
              <button class="btn sm" type="button" data-action="editBean" data-id="${esc(b.id)}">Edit</button>
              ${active.map(a => `<button class="btn sm" type="button" data-action="swapShelfIntoSlot" data-id="${esc(b.id)}" data-slot="${a.slot}">Slot ${a.slot}</button>`).join('')}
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
        <div class="sub-head-left">
          <button class="back-btn" type="button" data-action="go" data-screen="bar">${I.uiIcon('chevronLeft', 15)}<span>Bar</span></button>
          <span class="sub-title">History</span>
        </div>
        <select aria-label="Filter history by coffee" style="height:26px;border-radius:7px;border:1px solid var(--border);background:var(--card-tint);padding:0 8px;font-size:11.5px;" data-change="setHistoryFilter">
          <option value="all" ${app.historyFilter === 'all' ? 'selected' : ''}>All coffees (${app.state.shots.length})</option>
          ${app.state.beans.map(b => `<option value="${esc(b.id)}" ${app.historyFilter === b.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}
        </select>
      </div>
      <div class="scroll-list">
        ${list.map(s => {
          const tLabel = (D.TASTE_LEVELS.find(x => x.id === s.tasteLevel) || {}).short || 'Balanced';
          const ratio = D.calcRatio(s.yieldG, s.dose || app.state.defaultDose);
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
                  <button class="btn sm danger" type="button" style="height:24px;padding:0 7px;font-size:10.5px;" data-action="deleteShot" data-id="${esc(s.id)}" title="Delete shot">Delete</button>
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
  return `
    <div class="subscreen">
      <div class="sub-head">
        <div class="sub-head-left">
          <button class="back-btn" type="button" data-action="go" data-screen="bar">${I.uiIcon('chevronLeft', 15)}<span>Bar</span></button>
          <span class="sub-title">Settings &amp; Sync</span>
        </div>
        <span class="sub-meta">${app.syncConfig.gistId ? 'Gist configured' : 'Local storage mode'}</span>
      </div>
      <div class="two-col-body">
        <div class="logger-left" style="overflow-y:auto;">
          <div class="setting-card">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <span class="field-label" style="display:inline-flex;align-items:center;gap:5px;">
                ${I.uiIcon('sparkle', 13)}<span>AI Barista (Gemini Free API)</span>
              </span>
              <span class="ai-status-badge ${esc(app.aiKeyStatus.mode)}">${esc(app.aiKeyStatus.text)}</span>
            </div>
            <p style="font-size:11.5px;color:var(--slate);line-height:1.4;">
              Free tier needs no credit card:
              <a class="text-link" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">AI Studio</a>
              &rarr; Sign in &rarr; Create API key &rarr; Paste below.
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
              <button class="btn sm primary" type="button" data-action="testAiKey">Save &amp; Test key</button>
              ${app.aiConfig.apiKey ? `<button class="btn sm danger" type="button" data-action="clearAiKey">Clear key</button>` : ''}
            </div>
            <p style="font-size:10.5px;color:var(--muted);line-height:1.35;">
              Photos and questions go directly to Google's Gemini API (rate limits fall back to Flash-Lite automatically).
            </p>
          </div>

          <div class="setting-card">
            <div class="field-label">Display &amp; Bar Preferences</div>
            <div class="inline-row" style="border-top:none;padding-top:0;">
              <span style="font-size:12.5px;">Appearance</span>
              <button class="toggle-chip" type="button" data-action="toggleTheme">${app.state.theme === 'light' ? 'Light (Porcelain)' : 'Dark (Obsidian)'}</button>
            </div>
            <div class="inline-row">
              <span style="font-size:12.5px;">Wheel tick sound</span>
              <button class="toggle-chip ${app.state.soundHaptics ? 'on' : ''}" type="button" data-action="toggleSound">${app.state.soundHaptics ? 'On' : 'Muted'}</button>
            </div>
            <div class="inline-row">
              <span style="font-size:12.5px;">Default dose</span>
              <div class="stepper-ctrl">
                <button class="step-btn" type="button" data-action="stepDefaultDose" data-delta="-0.5" aria-label="Decrease default dose">&minus;</button>
                <span class="num" style="font-size:13px;font-weight:600;min-width:46px;text-align:center;">${Number(app.state.defaultDose).toFixed(1)} g</span>
                <button class="step-btn" type="button" data-action="stepDefaultDose" data-delta="0.5" aria-label="Increase default dose">+</button>
              </div>
            </div>
            <div class="inline-row">
              <span style="font-size:12.5px;">Standby timeout</span>
              <button class="toggle-chip" type="button" data-action="cycleIdle">${app.state.idleMinutes} min</button>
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
              <label for="syncGistId">Private Gist ID</label>
              <input id="syncGistId" placeholder="e.g. a1b2c3d4e5..." value="${esc(app.syncGistDraft)}" data-input="setSyncDraft" data-field="gistId">
            </div>
            <div class="field">
              <label for="syncToken">Gist-only Personal Access Token</label>
              <input id="syncToken" type="password" placeholder="ghp_... (stored locally on this device)" value="${esc(app.syncTokenDraft)}" data-input="setSyncDraft" data-field="token">
            </div>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
              <button class="btn sm primary" type="button" data-action="saveSync">Save &amp; Sync</button>
              <button class="btn sm" type="button" data-action="syncNow" data-silent="false">${I.uiIcon('sync', 13)}<span>Sync now</span></button>
              ${app.syncConfig.gistId && app.syncConfig.token ? `<button class="btn sm" type="button" data-action="copyPairingLink">Copy pairing link</button>` : ''}
            </div>
            ${app.syncConfig.gistId && app.syncConfig.token && app.aiConfig.apiKey ? `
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
              <button class="btn sm" type="button" data-action="openHistory" data-id="all">${I.uiIcon('clock', 14)}<span>View history (${app.state.shots.length})</span></button>
              <button class="btn sm primary" type="button" data-action="exportJson">${I.uiIcon('download', 14)}<span>Export JSON</span></button>
              <label class="btn sm" style="cursor:pointer;">
                ${I.uiIcon('upload', 14)}<span>Import JSON</span>
                <input type="file" accept=".json" style="display:none;" data-change="importJson">
              </label>
              <button class="btn sm danger" type="button" data-action="resetSeed">Reset defaults</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

export function renderStandby() {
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
