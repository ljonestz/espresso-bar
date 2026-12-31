import { app } from './store.js?v=14';

let audioCtx = null;
let wakeLockRef = null;
let idleTimer = null;
let standbyClockInterval = null;

export function ensureAudio() {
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
export function triggerTickHaptic(isMajor, allowIosSwitch) {
  if (navigator.vibrate) {
    try { navigator.vibrate(isMajor ? 16 : 10); } catch (e) {}
  }
  if (allowIosSwitch) {
    try {
      const lbl = document.getElementById('iosHapticLabel');
      if (lbl) lbl.click();
    } catch (e) {}
  }
  if (!app.state.soundHaptics) return;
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

export function hasWakeLock() {
  return Boolean(wakeLockRef);
}

export async function requestWakeLock() {
  if (!('wakeLock' in navigator)) return;
  try {
    wakeLockRef = await navigator.wakeLock.request('screen');
    wakeLockRef.addEventListener('release', () => { wakeLockRef = null; });
  } catch (e) {}
}

export function syncStandbyClock(renderStandbyFn) {
  if (standbyClockInterval) {
    clearInterval(standbyClockInterval);
    standbyClockInterval = null;
  }
  if (app.screen === 'standby' && typeof renderStandbyFn === 'function') {
    standbyClockInterval = setInterval(() => {
      if (app.screen === 'standby') renderStandbyFn();
    }, 15000);
  }
}

export function resetIdleTimer(onIdleFn) {
  if (idleTimer) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
  const mins = Number(app.state.idleMinutes) || 0;
  if (mins <= 0 || typeof onIdleFn !== 'function') return;
  idleTimer = setTimeout(() => {
    const layer = document.getElementById('modalLayer');
    const modalOpen = layer && !layer.classList.contains('hidden');
    if (app.screen === 'bar' && !modalOpen && !app.aiChat.open && !app.timerRunning) {
      onIdleFn();
    }
  }, mins * 60000);
}
