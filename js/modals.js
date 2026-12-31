import {
  app,
  AI_STARTER_CHIPS_BEAN,
  AI_STARTER_CHIPS_ALL,
  esc,
  tempPillHtml,
  aiThreadKey,
  getAiMessages,
  shelfBeans,
  todBean,
  findBean
} from './store.js?v=15';

const I = window.EspressoIcons;
const D = window.EspressoData;
const T = window.EspressoTips;
const AI = window.EspressoAI;

const CLOSE_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';

function bindSheetDismiss(layer, card) {
  if (!layer || !card) return;
  const reduced = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const project = (v, d = 0.99) => (v / 1000) * (d / (1 - d));
  const rubberband = (over, dim = 100, c = 0.45) => (over * dim * c) / (dim + c * Math.abs(over));

  let dragging = false;
  let startY = 0;
  let dy = 0;
  let samples = [];

  const handleZone = card.querySelector('.sheet-grabber-zone');
  const headZone = card.querySelector('.modal-head');

  const onStart = (e) => {
    if (e.button && e.button !== 0) return;
    const isInteractive = e.target.closest('button, input, select, textarea, a, label');
    if (isInteractive) return;
    const inChrome = (handleZone && handleZone.contains(e.target)) || (headZone && headZone.contains(e.target));
    const atTop = card.scrollTop <= 1;
    if (!inChrome && !atTop) return;
    dragging = true;
    startY = e.clientY;
    dy = 0;
    samples = [{ y: e.clientY, t: performance.now() }];
    card.style.transition = 'none';
    if (e.pointerId != null && card.setPointerCapture) {
      try { card.setPointerCapture(e.pointerId); } catch (_) {}
    }
  };

  const onMove = (e) => {
    if (!dragging) return;
    const raw = e.clientY - startY;
    if (raw < 0) {
      dy = -rubberband(-raw);
    } else {
      dy = raw;
    }
    const now = performance.now();
    samples.push({ y: e.clientY, t: now });
    while (samples.length > 2 && now - samples[0].t > 90) samples.shift();
    if (!reduced()) {
      card.style.transform = `translateY(${dy}px)`;
      const fade = Math.max(0.2, 1 - Math.max(0, dy) / 360);
      layer.style.backgroundColor = `rgba(12, 10, 8, ${(0.48 * fade).toFixed(3)})`;
    }
  };

  const onEnd = () => {
    if (!dragging) return;
    dragging = false;
    let vy = 0;
    if (samples.length >= 2) {
      const a = samples[0];
      const b = samples[samples.length - 1];
      const dt = (b.t - a.t) / 1000;
      if (dt > 0.008) vy = (b.y - a.y) / dt;
    }
    const projected = dy + project(Math.max(0, vy));
    const shouldClose = dy > 110 || (dy > 36 && (projected > 140 || vy > 550));
    if (shouldClose) {
      const btn = card.querySelector('[data-action="closeModal"], [data-action="cancelPairing"]');
      if (reduced()) {
        if (btn) btn.click();
        else closeModal();
        return;
      }
      card.style.transition = 'transform 220ms cubic-bezier(0.32, 0.72, 0, 1)';
      card.style.transform = 'translateY(105%)';
      layer.style.backgroundColor = 'rgba(12, 10, 8, 0)';
      setTimeout(() => {
        if (btn) btn.click();
        else closeModal();
      }, 190);
    } else {
      card.style.transition = 'transform 300ms cubic-bezier(0.32, 0.72, 0, 1)';
      card.style.transform = 'translateY(0)';
      layer.style.backgroundColor = '';
      setTimeout(() => {
        if (card.style.transform === 'translateY(0px)' || card.style.transform === 'translateY(0)') {
          card.style.transform = '';
          card.style.transition = '';
        }
      }, 310);
    }
  };

  if (handleZone) handleZone.addEventListener('pointerdown', onStart);
  if (headZone) headZone.addEventListener('pointerdown', onStart);
  card.addEventListener('pointermove', onMove);
  card.addEventListener('pointerup', onEnd);
  card.addEventListener('pointercancel', onEnd);
}

export function showModal(html) {
  const layer = document.getElementById('modalLayer');
  const root = document.getElementById('appRoot');
  layer.innerHTML = html;
  layer.style.backgroundColor = '';
  const card = layer.querySelector('.modal-card');
  if (card && !card.querySelector('.sheet-grabber-zone')) {
    const grab = document.createElement('div');
    grab.className = 'sheet-grabber-zone';
    grab.setAttribute('aria-hidden', 'true');
    grab.innerHTML = '<span class="sheet-grabber"></span>';
    card.prepend(grab);
  }
  layer.classList.remove('hidden');
  if (root) root.classList.add('modal-open');
  if (card) bindSheetDismiss(layer, card);
}

export function abortAiRequest() {
  if (app.aiAbortController) {
    try { app.aiAbortController.abort(); } catch (e) {}
    app.aiAbortController = null;
  }
  app.aiChat.loading = false;
  app.aiChat.streamingText = '';
}

export function closeModal(onAfterClose) {
  if (app.aiChat.open) abortAiRequest();
  app.aiChat.open = false;
  app.tipModalOpen = false;
  app.pendingCoach = null;
  const layer = document.getElementById('modalLayer');
  const root = document.getElementById('appRoot');
  layer.classList.add('hidden');
  layer.style.backgroundColor = '';
  layer.innerHTML = '';
  if (root) root.classList.remove('modal-open');
  if (typeof onAfterClose === 'function') onAfterClose();
}

export function formatInlineMd(text) {
  return esc(text || '')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code class="ai-code">$1</code>');
}

export function stripPartialRecipeFence(text) {
  return String(text || '').replace(/```(?:r(?:e(?:c(?:i(?:p(?:e)?)?)?)?)?)?[\s\S]*$/i, '').trim();
}

export function formatAiText(raw) {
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

export function suggestionDiffChips(bean, sug) {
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

export function openPairingConfirmModal() {
  if (!app.pendingPairingPayload) return;
  const p = app.pendingPairingPayload;
  const isRepo = p.mode === 'repo';
  const targetLabel = isRepo
    ? `${p.repo} (${p.branch})`
    : `Gist ${p.gistId.length > 10 ? `${p.gistId.slice(0, 6)}...${p.gistId.slice(-4)}` : p.gistId}`;
  showModal(`
    <div class="modal-card">
      <div class="modal-head">
        <div>
          <div style="font-size:11px;color:var(--slate);font-weight:600;">Device pairing request</div>
          <div style="font-size:16px;font-weight:600;">Pair to ${esc(targetLabel)}?</div>
        </div>
        <button class="btn sm" type="button" data-action="cancelPairing">Cancel</button>
      </div>
      <p style="font-size:12.5px;color:var(--slate);line-height:1.45;">
        Confirming will replace your current GitHub sync settings on this device${p.apiKey ? ' and save the included Gemini API key' : ''}, then sync immediately.
      </p>
      <p style="font-size:11px;color:var(--muted);line-height:1.35;">
        Only confirm if you generated this pairing link yourself.
      </p>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button class="btn sm" type="button" data-action="cancelPairing">Cancel</button>
        <button class="btn sm primary" type="button" data-action="confirmPairing">Confirm &amp; Sync</button>
      </div>
    </div>
  `);
}

export function renderTipModal() {
  const hero = todBean();
  const tip = T.currentTipForBean(hero);
  const cat = T.tipCategory(tip);
  const seen = T.seenCount();
  const total = T.totalCount();
  app.tipModalOpen = true;
  showModal(`
    <div class="modal-card tip-reader-modal">
      <div class="modal-head">
        <div style="display:flex;align-items:center;gap:8px;">
          ${I.tipIcon(16)}
          <span class="tip-tag">${esc(cat)}</span>
          <span class="mono num" style="font-size:10.5px;color:var(--muted);">${seen}/${total} seen</span>
        </div>
        <button class="modal-close-btn" type="button" data-action="closeModal" aria-label="Close">${CLOSE_SVG}</button>
      </div>
      <div class="tip-reader-body">
        <div class="tip-reader-topic">${esc(tip.topic)}</div>
        <p class="tip-reader-text">${esc(tip.text)}</p>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
        <div style="display:flex;gap:6px;">
          <button class="btn sm" type="button" data-action="prevTipModal" ${T.canPrevTip() ? '' : 'disabled'}>&larr; Prev</button>
          <button class="btn sm" type="button" data-action="nextTipModal">Next &rarr;</button>
        </div>
        <button class="btn sm primary" type="button" data-action="askAiAboutTip">${I.uiIcon('sparkle', 13)}<span>Ask AI About This</span></button>
      </div>
    </div>
  `);
}

export function renderAiChatModal() {
  if (!app.aiChat.open) return;
  const activeKey = aiThreadKey(app.aiChat.beanId);
  const bean = app.aiChat.beanId ? findBean(app.aiChat.beanId) : null;
  const messages = getAiMessages(app.aiChat.beanId);
  const configured = AI.isConfigured(app.aiConfig);
  const pending = app.aiChat.pendingShotByBean[activeKey] || null;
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
          <button class="btn sm ${m.applied ? '' : 'primary'}" type="button" data-action="applyAiSuggestion" data-idx="${idx}" ${m.applied ? 'disabled' : ''}>
            ${m.applied ? 'Applied' : `Apply to ${esc(targetBean.name)}`}
          </button>
          ${m.applied && m.prevValues ? `<button class="btn sm" type="button" data-action="undoAiSuggestion" data-idx="${idx}">Undo</button>` : ''}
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

  const pendingTaste = pending && pending.tasteLevel != null ? ((D.TASTE_LEVELS.find(x => x.id === pending.tasteLevel) || {}).short || '') : '';
  const pendingVerdict = pending && pending.verdict != null ? `${pending.verdict}/5` : '';
  const pendingMeta = [pendingTaste, pendingVerdict].filter(Boolean).join(', ') || 'Unrated';
  const pendingTags = pending && Array.isArray(pending.tags) && pending.tags.length > 0 ? `, ${pending.tags.join('/')}` : '';

  showModal(`
    <div class="modal-card ai-chat-modal">
      <div class="modal-head ai-chat-head">
        <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">
          <span class="ai-badge-ico">${I.uiIcon('sparkle', 14)}</span>
          <select id="aiBeanSelect" class="ai-bean-select" aria-label="Select coffee for AI chat" data-change="setAiChatBean">
            <option value="" ${!app.aiChat.beanId ? 'selected' : ''}>General / all beans</option>
            ${app.state.beans.map(b => `<option value="${esc(b.id)}" ${app.aiChat.beanId === b.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}
          </select>
        </div>
        <div style="display:flex;gap:5px;flex-shrink:0;">
          ${messages.length > 0 ? `<button class="btn sm" type="button" data-action="clearAiChat">Clear</button>` : ''}
          <button class="modal-close-btn" type="button" data-action="closeModal" aria-label="Close">${CLOSE_SVG}</button>
        </div>
      </div>

      ${pending && bean ? `
        <div class="ai-context-bar num">
          Saved pull: Dial ${pending.grind}, ${esc(pending.temp)}, ${pending.yieldG} g in ${pending.timeS} s (${esc(pendingMeta)}${esc(pendingTags)})
        </div>
      ` : ''}

      ${!configured ? `
        <div class="ai-setup-box">
          <div style="font-size:13px;font-weight:600;color:var(--ink);">Add a free Gemini API key to chat</div>
          <p style="font-size:12px;color:var(--slate);line-height:1.4;">
            Zero cost, no credit card required. Paste your key from Google AI Studio inside Settings &amp; Sync.
          </p>
          <button class="btn sm primary" type="button" data-action="openSettingsFromAi">Open Settings &amp; Sync</button>
        </div>
      ` : `
        <div class="ai-thread" id="aiThread">
          ${messages.length === 0 ? `
            <div class="ai-empty-hint">
              ${bean ? `Ask about dialing in <strong>${esc(bean.name)}</strong>, switching strength ratios, or diagnosing flow.` : 'Ask about any coffee in your lineup, bean origins, or ES501 dial-in tweaks.'}
            </div>
            <div class="ai-chips">
              ${starters.map(c => `<button type="button" class="tag-chip" data-action="sendAiQuick" data-val="${esc(c)}">${esc(c)}</button>`).join('')}
            </div>
          ` : msgsHtml}
          ${app.aiChat.loading ? `<div class="ai-msg assistant"><div class="ai-bubble${app.aiChat.streamingText ? '' : ' muted'}" id="aiStreamBubble">${app.aiChat.streamingText ? formatAiText(stripPartialRecipeFence(app.aiChat.streamingText)) : 'Thinking...'}</div></div>` : ''}
          ${app.aiChat.error ? `
            <div class="ai-error-bar">
              <span>${esc(app.aiChat.error)}</span>
              ${app.aiChat.lastFailedPrompt ? `<button class="btn sm" type="button" data-action="retryAiMessage">Retry</button>` : ''}
            </div>
          ` : ''}
        </div>
        <form class="ai-input-row" data-submit="sendAiMessage">
          <input id="aiChatInput" type="text" enterkeyhint="send" autocomplete="off" placeholder="Ask about grind, taste, flow, milk..." ${app.aiChat.loading ? 'disabled' : ''}>
          <button class="btn sm primary ai-send-btn" type="submit" data-prevent-blur="true" ${app.aiChat.loading ? 'disabled' : ''} aria-label="Send">
            ${I.uiIcon('send', 14)}
          </button>
        </form>
      `}
    </div>
  `);

  const thread = document.getElementById('aiThread');
  if (thread) thread.scrollTop = thread.scrollHeight;
  const isFinePointer = window.matchMedia && window.matchMedia('(pointer: fine)').matches;
  if (configured && !app.aiChat.loading && isFinePointer) {
    const inp = document.getElementById('aiChatInput');
    if (inp) inp.focus({ preventScroll: true });
  }
}

export function openEditBean(beanId) {
  const b = findBean(beanId);
  if (!b) return;
  const shelf = shelfBeans();
  const storage = D.beanStorageMode(b);
  const swapOpts = shelf.map(s => `<option value="${esc(s.id)}">${esc(s.name)} (Dial ${s.grind}, ${s.temp})</option>`).join('');
  showModal(`
    <div class="modal-card">
      <div class="modal-head">
        <div>
          <div style="font-size:11px;color:var(--slate);font-weight:600;text-transform:uppercase;letter-spacing:0.04em;">Edit Coffee Settings</div>
          <div style="font-size:17px;font-weight:700;letter-spacing:-0.02em;">${esc(b.name)}</div>
        </div>
        <button class="modal-close-btn" type="button" data-action="closeModal" aria-label="Close">${CLOSE_SVG}</button>
      </div>
      <div class="form-grid">
        <div class="field full">
          <label for="editName">Bean name</label>
          <input id="editName" value="${esc(b.name)}">
        </div>
        <div class="field">
          <label for="editGrind">Grind dial (1-25)</label>
          <input id="editGrind" type="number" min="1" max="25" value="${b.grind}">
        </div>
        <div class="field">
          <label for="editDose">Dose (g)</label>
          <input id="editDose" type="number" step="0.5" min="14" max="24" value="${Number(b.dose).toFixed(1)}">
        </div>
        <div class="field">
          <label for="editTemp">Brew temp</label>
          <select id="editTemp">
            ${D.TEMPS.map(t => `<option value="${esc(t)}" ${b.temp === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="editStrength">Strength (ES501)</label>
          <select id="editStrength">
            ${D.STRENGTH_LEVELS.map(s => `<option value="${s.value}" ${Number(b.strength) === s.value ? 'selected' : ''}>${esc(s.label)} (${esc(s.ratioHint)})</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="editYieldMin">Target yield (g)</label>
          <div class="range-pair">
            <input id="editYieldMin" type="number" min="15" max="70" value="${b.targetYieldMin}">
            <span class="range-dash">to</span>
            <input id="editYieldMax" type="number" min="15" max="70" value="${b.targetYieldMax}" aria-label="Target yield max">
          </div>
        </div>
        <div class="field">
          <label for="editTimeMin">Target first-drop time (s)</label>
          <div class="range-pair">
            <input id="editTimeMin" type="number" min="5" max="70" value="${b.targetTimeMin}">
            <span class="range-dash">to</span>
            <input id="editTimeMax" type="number" min="5" max="70" value="${b.targetTimeMax}" aria-label="Target first-drop time max">
          </div>
        </div>
        <div class="field">
          <label for="editRoastDate">Roast date</label>
          <input id="editRoastDate" type="date" value="${esc(b.roastDate || '')}">
        </div>
        <div class="field">
          <label for="editStorage">Storage mode</label>
          <select id="editStorage">
            <option value="fresh" ${storage === 'fresh' ? 'selected' : ''}>Fresh</option>
            <option value="thawed" ${storage === 'thawed' ? 'selected' : ''}>Thawed</option>
            <option value="frozen_dosing" ${storage === 'frozen_dosing' ? 'selected' : ''}>Frozen-dosing</option>
          </select>
        </div>
        <div class="field">
          <label for="editThawedDate">Thawed date</label>
          <input id="editThawedDate" type="date" value="${esc(b.thawedDate || '')}">
        </div>
        <div class="field">
          <label for="editRested">Rested pre-freeze (d)</label>
          <input id="editRested" type="number" min="0" max="60" value="${Number(b.restedBeforeFreeze) || 0}">
        </div>
        <div class="field full" style="flex-direction:row;align-items:center;justify-content:space-between;padding:6px 0;">
          <label for="editManualStop" style="font-family:var(--font-sans);font-size:13.5px;font-weight:500;text-transform:none;letter-spacing:0;color:var(--ink);">Manual Stop on Scale</label>
          <input id="editManualStop" class="ios-switch-input" type="checkbox" role="switch" ${b.manualStop ? 'checked' : ''}>
        </div>
        <div class="field full">
          <label for="editNotes">Notes</label>
          <textarea id="editNotes">${esc(b.notes || '')}</textarea>
        </div>
      </div>
      ${shelf.length > 0 && b.slot > 0 ? `
        <div style="display:flex;gap:8px;align-items:center;padding-top:8px;border-top:0.5px solid var(--border);min-width:0;">
          <span style="font-size:12px;color:var(--slate);white-space:nowrap;flex-shrink:0;">Swap:</span>
          <select id="swapTargetId" aria-label="Shelf coffee to swap with" style="flex:1;min-width:0;max-width:100%;height:36px;border-radius:10px;border:1px solid var(--border);background:var(--card-tint);padding:0 10px;font-size:13px;">${swapOpts}</select>
          <button class="btn sm" type="button" data-action="swapSlot" data-id="${esc(b.id)}">${I.uiIcon('swap', 13)}<span>Swap</span></button>
        </div>
      ` : ''}
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap;">
        <div style="display:flex;gap:6px;align-items:center;">
          <button class="btn sm" type="button" data-action="openHistory" data-id="${esc(b.id)}">${I.uiIcon('clock', 13)}<span>Shot History</span></button>
          <button class="btn sm danger" type="button" data-action="deleteBean" data-id="${esc(b.id)}">Delete</button>
        </div>
        <button class="btn primary" type="button" data-action="saveBeanEdit" data-id="${esc(b.id)}">Save Changes</button>
      </div>
    </div>
  `);
}

export function renderCoachModal(bean, shot, res) {
  const tShort = shot.tasteLevel != null ? ((D.TASTE_LEVELS.find(x => x.id === shot.tasteLevel) || {}).short || '') : '';
  const vShort = shot.verdict != null ? `${shot.verdict}/5` : '';
  const ratingBadge = [tShort, vShort].filter(Boolean).join(', ') || 'Unrated';
  const ratio = D.calcRatio(shot.yieldG, shot.dose);
  const flow = D.calcFlowRate(shot.yieldG, shot.timeS);
  showModal(`
    <div class="modal-card">
      <div class="modal-head">
        <div style="display:flex;align-items:center;gap:10px;">
          <span class="slot-icon-badge">${I.todIcon(bean.slot || 1, 18)}</span>
          <div>
            <div style="font-size:11px;color:var(--slate);font-weight:600;">Shot Saved &middot; Next Pull Suggestion</div>
            <div style="font-size:16px;font-weight:700;letter-spacing:-0.02em;">${esc(bean.name)}</div>
          </div>
        </div>
        <span style="font-size:12px;font-weight:600;color:var(--accent);">${esc(ratingBadge)}</span>
      </div>
      <div class="mono num" style="font-size:12px;color:var(--slate);">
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
          <button class="btn sm" type="button" data-action="saveCoachOnly">Save Only</button>
          <button class="btn sm" type="button" data-action="openAiFromCoach">${I.uiIcon('sparkle', 13)}<span>Ask AI</span></button>
          <button class="btn primary" type="button" data-action="applyCoach">Apply Recipe</button>
        </div>
      </div>
    </div>
  `);
}
