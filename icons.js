(function (global) {
  'use strict';

  /**
   * M1: Industrial Duotone Ninja Luxe Cafe ES501 (Braun / Fellow orthographic elevation).
   * Scales cleanly from 22 px topbar to 120 px dark Standby.
   */
  function brandMark(size, darkBg) {
    const s = size || 22;
    const isDark = darkBg != null ? darkBg : (document.documentElement.getAttribute('data-theme') === 'dark');
    const ink = isDark ? '#E8E5DE' : '#1E1B18';
    const muted = isDark ? '#7E7A72' : '#857E75';
    const cobalt = isDark ? '#5BA5DB' : '#1D5B8A';
    const body = isDark ? '#2C2C32' : '#E3E0D8';
    const side = isDark ? '#202026' : '#CFCCC2';
    const hopper = isDark ? '#3A3A43' : '#F4F2EC';
    const tray = isDark ? '#18181C' : '#35322E';
    const cup = isDark ? '#EFECE6' : '#FFFFFF';
    return `<svg width="${s}" height="${s}" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" class="svg-ico brand-mark-svg" aria-hidden="true">
      <path d="M14 9h19l-2 11H16L14 9Z" fill="${hopper}" stroke="${ink}" stroke-width="1.8" stroke-linejoin="round"/>
      <rect x="12.5" y="6.8" width="22" height="2.6" rx="1.2" fill="${tray}"/>
      <rect x="12" y="20" width="40" height="33" rx="3.5" fill="${body}" stroke="${ink}" stroke-width="1.8"/>
      <rect x="12" y="20" width="15" height="33" rx="3" fill="${side}" stroke="${ink}" stroke-width="1.8"/>
      <circle cx="19.5" cy="33" r="4.6" fill="${tray}"/>
      <line x1="19.5" y1="33" x2="22.1" y2="30.4" stroke="${cobalt}" stroke-width="2.1" stroke-linecap="round"/>
      <rect x="31" y="24" width="16" height="4.5" rx="1.2" fill="${tray}"/>
      <circle cx="34.5" cy="26.25" r="1.05" fill="#58B884"/>
      <circle cx="38" cy="26.25" r="1.05" fill="${cobalt}"/>
      <rect x="33.5" y="29" width="11" height="4.2" rx="1" fill="${muted}"/>
      <path d="M44.5 31.1H55" stroke="${tray}" stroke-width="3.6" stroke-linecap="round"/>
      <line x1="39" y1="33.5" x2="39" y2="39.5" stroke="#4F2A14" stroke-width="2.1" stroke-linecap="round"/>
      <path d="M33 40h12v6.5a4.5 4.5 0 0 1-4.5 4.5h-3a4.5 4.5 0 0 1-4.5-4.5V40Z" fill="${cup}" stroke="${ink}" stroke-width="1.6"/>
      <line x1="34.6" y1="41.8" x2="43.4" y2="41.8" stroke="#C27A3E" stroke-width="1.9" stroke-linecap="round"/>
      <rect x="9.5" y="51.5" width="45" height="4.5" rx="1.8" fill="${tray}"/>
    </svg>`;
  }

  /** Set A (Precision Duotone): Morning sunrise, Afternoon sun, Evening crescent */
  function todIcon(slot, size) {
    const s = size || 20;
    if (slot === 1) {
      return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" class="svg-ico" aria-hidden="true">
        <path d="M7.2 15.5a4.8 4.8 0 0 1 9.6 0H7.2Z" fill="var(--ico-gold)" opacity="0.28"/>
        <path d="M7.2 15.5a4.8 4.8 0 0 1 9.6 0" stroke="var(--ico-gold)" stroke-width="1.65" stroke-linecap="round"/>
        <path d="M12 5v2M5.8 8.8l1.4 1.4M18.2 8.8l-1.4 1.4" stroke="var(--ico-gold)" stroke-width="1.65" stroke-linecap="round"/>
        <path d="M3.5 15.5h17M7.5 18.8h9" stroke="currentColor" stroke-width="1.55" stroke-linecap="round"/>
      </svg>`;
    }
    if (slot === 2) {
      return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" class="svg-ico" aria-hidden="true">
        <circle cx="12" cy="12" r="4.6" fill="var(--ico-amber)" opacity="0.28" stroke="var(--ico-amber)" stroke-width="1.65"/>
        <path d="M12 3.2v2.1M12 18.7v2.1M3.2 12h2.1M18.7 12h2.1M5.8 5.8l1.5 1.5M16.7 16.7l1.5 1.5M18.2 5.8l-1.5 1.5M7.3 16.7l-1.5 1.5" stroke="var(--ico-amber)" stroke-width="1.65" stroke-linecap="round"/>
      </svg>`;
    }
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" class="svg-ico" aria-hidden="true">
      <path d="M19.2 14.3A7.6 7.6 0 0 1 9.7 4.8a7.6 7.6 0 1 0 9.5 9.5Z" fill="var(--ico-indigo)" opacity="0.26" stroke="var(--ico-indigo)" stroke-width="1.65" stroke-linejoin="round"/>
      <circle cx="16.5" cy="7.2" r="1.2" fill="var(--ico-indigo)"/>
    </svg>`;
  }

  /** Set A duotone thermometer with semantic fill height for Low / Med / High */
  function tempIcon(temp, size) {
    const s = size || 15;
    const t = String(temp || 'Med').toLowerCase();
    const color = t === 'low' ? 'var(--ico-ice)' : (t === 'high' ? 'var(--ico-terra)' : 'var(--ico-amber)');
    const stemY = t === 'low' ? 14.2 : (t === 'high' ? 7.2 : 10.6);
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" class="svg-ico" aria-hidden="true">
      <path d="M14.3 14.4V5.2a2.3 2.3 0 0 0-4.6 0v9.2a4.3 4.3 0 1 0 4.6 0Z" fill="${color}" opacity="0.22" stroke="${color}" stroke-width="1.6"/>
      <circle cx="12" cy="17.3" r="2.1" fill="${color}"/>
      <path d="M12 ${stemY}v6.7" stroke="${color}" stroke-width="2" stroke-linecap="round"/>
    </svg>`;
  }

  function strengthLabel(level) {
    const n = Number(level);
    if (n >= 3) return 'Highest';
    if (n === 2) return 'Middle';
    return 'Lowest';
  }

  /** Set A 3-bar ascending strength gauge (3 = Highest, 2 = Middle, 1 = Lowest) */
  function strengthBars(level, showLabel, size) {
    const n = Math.max(1, Math.min(3, Number(level) || 3));
    const s = size || 14;
    const svg = `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" class="svg-ico" aria-hidden="true">
      <rect x="4.5" y="13.5" width="3.8" height="6" rx="1.2" fill="currentColor" opacity="${n >= 1 ? '0.92' : '0.2'}"/>
      <rect x="10.1" y="9.5" width="3.8" height="10" rx="1.2" fill="currentColor" opacity="${n >= 2 ? '0.92' : '0.2'}"/>
      <rect x="15.7" y="5" width="3.8" height="14.5" rx="1.2" fill="currentColor" opacity="${n >= 3 ? '0.92' : '0.2'}"/>
    </svg>`;
    if (!showLabel) return `<span class="strength-group" title="Strength: ${strengthLabel(n)} (${n}/3)">${svg}</span>`;
    return `<span class="strength-group" title="Strength: ${strengthLabel(n)} (${n}/3)">${svg}<span class="strength-label">${strengthLabel(n)}</span></span>`;
  }

  /** Keep backward-compatible alias */
  const strengthDots = strengthBars;

  /** Set A duotone scale + cup for Yield Out (g) */
  function yieldIcon(size) {
    const s = size || 14;
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" class="svg-ico" aria-hidden="true">
      <rect x="3.5" y="13.5" width="17" height="6" rx="2" fill="var(--ico-sage)" opacity="0.24" stroke="var(--ico-sage)" stroke-width="1.65"/>
      <path d="M7.5 13.5V9.5h9v4" fill="currentColor" opacity="0.14" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round"/>
      <circle cx="12" cy="16.5" r="1.3" fill="var(--ico-sage)"/>
    </svg>`;
  }

  /** Set A duotone chronometer for Time (s) */
  function timerIcon(size) {
    const s = size || 14;
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" class="svg-ico" aria-hidden="true">
      <circle cx="12" cy="13.2" r="7" fill="var(--ico-ice)" opacity="0.16" stroke="currentColor" stroke-width="1.6"/>
      <path d="M9.5 3.5h5M12 3.5v2.7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M12 13.2l3.1-2.5" stroke="var(--ico-ice)" stroke-width="1.9" stroke-linecap="round"/>
    </svg>`;
  }

  /** Set A ice crystal badge for frozen/thawed beans */
  function frostIcon(size) {
    const s = size || 12;
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" class="svg-ico" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="4.5" fill="var(--ico-ice)" opacity="0.18"/>
      <path d="M12 6v12M6.8 9l10.4 6M17.2 9L6.8 15" stroke="var(--ico-ice)" stroke-width="1.7" stroke-linecap="round"/>
    </svg>`;
  }

  /** Subtle tip / learning spark icon */
  function tipIcon(size) {
    const s = size || 13;
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" class="svg-ico" aria-hidden="true">
      <path d="M12 3.5a5.5 5.5 0 0 1 3.3 9.9c-.6.5-1 1.2-1.1 2H9.8c-.1-.8-.5-1.5-1.1-2A5.5 5.5 0 0 1 12 3.5Z" fill="var(--ico-amber)" opacity="0.24" stroke="var(--ico-amber)" stroke-width="1.6"/>
      <path d="M9.8 18.2h4.4M10.6 20.6h2.8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
    </svg>`;
  }

  function attrs(size, extraClass) {
    const s = size || 16;
    const cls = extraClass ? ' ' + extraClass : '';
    return `width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" class="svg-ico${cls}" aria-hidden="true"`;
  }

  function uiIcon(name, size) {
    const s = size || 16;
    const paths = {
      plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
      layers: '<path d="M12 3l8.5 4.5L12 12 3.5 7.5 12 3Z"/><path d="M3.5 12L12 16.5l8.5-4.5"/><path d="M3.5 16.5L12 21l8.5-4.5"/>',
      clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v4.8l3.2 1.8"/>',
      moon: '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5Z"/>',
      sliders: '<path d="M4 6h9M17 6h3"/><circle cx="15" cy="6" r="2"/><path d="M4 12h3M11 12h9"/><circle cx="9" cy="12" r="2"/><path d="M4 18h11M19 18h1"/><circle cx="17" cy="18" r="2"/>',
      chevronLeft: '<path d="M15 5l-7 7 7 7"/>',
      edit: '<path d="M16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1 1-4 11.5-11.5Z"/>',
      sync: '<path d="M20 11a8 8 0 0 0-14.3-4.6L4 8.5"/><path d="M4 4v4.5h4.5"/><path d="M4 13a8 8 0 0 0 14.3 4.6L20 15.5"/><path d="M20 20v-4.5h-4.5"/>',
      timer: '<path d="M9 3h6"/><path d="M12 3v3"/><circle cx="12" cy="14" r="7"/><path d="M12 14l2.8-2.8"/>',
      download: '<path d="M12 4v11"/><path d="M7.5 10.5L12 15l4.5-4.5"/><path d="M5 19.5h14"/>',
      upload: '<path d="M12 15V4"/><path d="M7.5 8.5L12 4l4.5 4.5"/><path d="M5 19.5h14"/>',
      swap: '<path d="M7 7h12l-3-3"/><path d="M17 17H5l3 3"/>',
      bar: '<rect x="4" y="4" width="6.5" height="16" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="7" rx="1.5"/><rect x="13.5" y="13" width="6.5" height="7" rx="1.5"/>',
      refresh: '<path d="M19.5 11a7.5 7.5 0 1 0-1.9 5.5"/><path d="M19.5 6.5V11H15"/>',
      camera: '<path d="M4 8.5A2 2 0 0 1 6 6.5h2.2l1.3-2h5l1.3 2H18a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8Z"/><circle cx="12" cy="12.5" r="3.4"/>',
      sparkle: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z"/><path d="M19 3.5v3M20.5 5h-3"/>',
      send: '<path d="M21 3L10 14"/><path d="M21 3l-7 18-4-7-7-4 18-7Z"/>'
    };
    return `<svg ${attrs(s, 'ui-ico-' + name)}>${paths[name] || ''}</svg>`;
  }

  function bagIcon(size) {
    const s = size || 18;
    return `<svg ${attrs(s, 'bag-ico')}>
      <path d="M7 7h10l1.2 13a1.5 1.5 0 0 1-1.5 1.6H7.3A1.5 1.5 0 0 1 5.8 20L7 7Z"/>
      <path d="M8.5 3h7l1 4h-9l1-4Z"/>
      <rect x="9.5" y="11.5" width="5" height="4" rx="1"/>
    </svg>`;
  }

  function dialIcon(size) {
    const s = size || 14;
    return `<svg ${attrs(s, 'dial-ico')}>
      <circle cx="12" cy="12" r="8.5"/>
      <path d="M12 12l3.8-3.8"/>
      <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/>
    </svg>`;
  }

  function cloudIcon(size) {
    const s = size || 14;
    return `<svg ${attrs(s, 'cloud-ico')}>
      <path d="M6.8 18h10.4a3.8 3.8 0 0 0 .6-7.55A5.5 5.5 0 0 0 7.1 9.1 4.4 4.4 0 0 0 6.8 18Z"/>
    </svg>`;
  }

  /** Real 25-step ES501 radial SVG dial with active brass/copper notch + optional ghost mark */
  function radialDialSvg(grind, ghostGrind) {
    const cx = 60, cy = 60, rIn = 46, rOut = 53, rMajor = 56;
    const startDeg = -225;
    const spanDeg = 270;
    const gNum = Number(grind) || 1;
    const ghostNum = ghostGrind != null ? Number(ghostGrind) : null;
    let ticks = '';
    for (let i = 1; i <= 25; i++) {
      const angle = (startDeg + ((i - 1) / 24) * spanDeg) * (Math.PI / 180);
      const isActive = i === gNum;
      const isGhost = ghostNum != null && ghostNum !== gNum && i === ghostNum;
      const isMajor = i === 1 || i === 5 || i === 10 || i === 15 || i === 20 || i === 25;
      const x1 = cx + Math.cos(angle) * (isActive ? rIn - 2 : rIn);
      const y1 = cy + Math.sin(angle) * (isActive ? rIn - 2 : rIn);
      const r2 = isActive ? rMajor + 1 : (isMajor ? rMajor - 1 : rOut);
      const x2 = cx + Math.cos(angle) * r2;
      const y2 = cy + Math.sin(angle) * r2;
      const stroke = isActive ? 'var(--dial-active)' : (isGhost ? 'var(--dial-ghost)' : 'var(--dial-tick)');
      const sw = isActive ? 3.2 : (isGhost ? 2.4 : (isMajor ? 1.8 : 1.2));
      ticks += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round"${isGhost ? ' stroke-dasharray="2 2"' : ''}/>`;
    }
    return `<svg viewBox="0 0 120 120" class="radial-dial-svg" aria-hidden="true">${ticks}</svg>`;
  }

  /** 4-pip roast depth indicator (1 Light .. 4 Dark) */
  function roastPips(roast) {
    const safeRoast = String(roast || 'Med')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
    const r = String(roast || 'Med').toLowerCase();
    const level = r === 'light' ? 1 : (r === 'med-dark' ? 3 : (r === 'dark' ? 4 : 2));
    let s = `<span class="roast-pips" title="Roast: ${safeRoast}">`;
    for (let i = 1; i <= 4; i++) {
      s += `<span class="roast-pip${i <= level ? ' on' : ''}" aria-hidden="true"></span>`;
    }
    return s + '</span>';
  }

  global.EspressoIcons = {
    brandMark,
    todIcon,
    tempIcon,
    strengthBars,
    strengthDots,
    strengthLabel,
    yieldIcon,
    timerIcon,
    frostIcon,
    tipIcon,
    uiIcon,
    bagIcon,
    dialIcon,
    cloudIcon,
    radialDialSvg,
    roastPips
  };
})(window);
