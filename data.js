(function (global) {
  'use strict';

  const TEMPS = ['Low', 'Med', 'High'];
  const ROASTS = ['Light', 'Med', 'Med-Dark', 'Dark'];
  const PROCESSES = ['Washed', 'Natural', 'Honey', 'Blend'];
  const STRENGTH_LEVELS = [
    { value: 3, label: 'Highest', short: 'High', ratioHint: '~1:2 (~36 g)' },
    { value: 2, label: 'Middle', short: 'Mid', ratioHint: '~1:2.5 (~45-51 g)' },
    { value: 1, label: 'Lowest', short: 'Low', ratioHint: 'Lungo (longer)' }
  ];
  const TASTE_LEVELS = [
    { id: 1, label: 'Very<br>sour', short: 'Very sour', dot: '#C97B2A' },
    { id: 2, label: 'Slightly<br>sour', short: 'Slightly sour', dot: '#D9A14A' },
    { id: 3, label: 'Balanced', short: 'Balanced', dot: '#2C7A52' },
    { id: 4, label: 'Slightly<br>bitter', short: 'Slightly bitter', dot: '#CC6B58' },
    { id: 5, label: 'Very<br>bitter', short: 'Very bitter', dot: '#B84234' }
  ];
  const VERDICT_LABELS = { 1: 'Off', 2: 'Weak', 3: 'Close', 4: 'Good', 5: 'Dialed' };
  const SHOT_TAGS = ['Channeled', 'Thin', 'Harsh', 'Woody'];

  const SLOT_META = {
    1: { key: 'med-dark', label: 'Med-Dark' },
    2: { key: 'light', label: 'Light' },
    3: { key: 'decaf', label: 'Decaf' }
  };

  const TOD_META = {
    morning: { label: 'Med-Dark', clock: '08:30', slot: 1 },
    afternoon: { label: 'Light', clock: '14:15', slot: 2 },
    evening: { label: 'Decaf', clock: '19:45', slot: 3 }
  };

  function beanCategorySlot(bean) {
    if (!bean) return 1;
    if (bean.decaf) return 3;
    if (String(bean.roast || '').toLowerCase() === 'light') return 2;
    return 1;
  }

  /**
   * Real coffee lineup pulled from Lindsey's Gemini Coffee notebook (Dec 2026).
   * Strength follows Ninja Luxe Cafe Essential ES501 scale:
   *   3 = Highest (~1:2 ratio, ~36 g out or shorter manual stop)
   *   2 = Middle  (~1:2.5 ratio, ~45-51 g out)
   *   1 = Lowest  (longest / mildest ratio)
   */
  const SEED_BEANS = [
    {
      id: 'b_chronic_10am',
      name: 'Chronic - 10AM',
      subtitle: 'Guatemala',
      roast: 'Med-Dark',
      decaf: false,
      process: 'Washed',
      density: 'Standard',
      roastDate: '2026-12-03',
      frozen: false,
      restedBeforeFreeze: 0,
      thawedDate: '',
      slot: 1,
      grind: 12,
      temp: 'Med',
      strength: 3,
      dose: 18.0,
      targetYieldMin: 36,
      targetYieldMax: 40,
      manualStop: false,
      targetTimeMin: 27,
      targetTimeMax: 30,
      notes: 'Try 40-42 g if sharp; High temp if sour or dosing straight from frozen.',
      coachCue: 'Dial 12 felt right. If it tastes sharp, stretch toward 42 g or bump temp up.',
      lastShot: {
        grind: 12, temp: 'Med', strength: 3, dose: 18.0,
        yieldG: 38, timeS: 28, tasteLevel: 3, tags: [], verdict: 4,
        at: '2026-12-16'
      },
      updatedAt: '2026-12-16T10:00:00Z'
    },
    {
      id: 'b_chronic_04pm',
      name: 'Chronic - 04PM',
      subtitle: 'Peru & Uganda Blend',
      roast: 'Med',
      decaf: false,
      process: 'Blend',
      density: 'Standard',
      roastDate: '2026-11-24',
      frozen: true,
      restedBeforeFreeze: 4,
      thawedDate: '2026-12-12',
      slot: 2,
      grind: 9,
      temp: 'Med',
      strength: 3,
      dose: 18.0,
      targetYieldMin: 34,
      targetYieldMax: 36,
      manualStop: true,
      targetTimeMin: 25,
      targetTimeMax: 29,
      notes: 'Stop before 38 g to avoid woodiness. Drop temp to Low if woody.',
      coachCue: 'Try dial 9 today; 10 ran fast last time. Stop before 38 g to keep it sweet.',
      lastShot: {
        grind: 10, temp: 'Med', strength: 3, dose: 18.0,
        yieldG: 36, timeS: 19, tasteLevel: 2, tags: ['Channeled'], verdict: 2,
        at: '2026-12-19'
      },
      updatedAt: '2026-12-19T16:10:00Z'
    },
    {
      id: 'b_chronic_11pm',
      name: 'Chronic - 11PM',
      subtitle: 'Peru Decaf',
      roast: 'Med',
      decaf: true,
      process: 'Washed',
      density: 'Standard',
      roastDate: '2026-11-28',
      frozen: false,
      restedBeforeFreeze: 0,
      thawedDate: '',
      slot: 3,
      grind: 7,
      temp: 'Low',
      strength: 3,
      dose: 18.0,
      targetYieldMin: 28,
      targetYieldMax: 30,
      manualStop: true,
      targetTimeMin: 22,
      targetTimeMax: 26,
      notes: 'Drop to dial 6 as beans age. Manual stop at 28-30 g.',
      coachCue: 'Locked in on dial 7. If it starts running quick as it ages, drop to 6.',
      lastShot: {
        grind: 7, temp: 'Low', strength: 3, dose: 18.0,
        yieldG: 29, timeS: 24, tasteLevel: 3, tags: [], verdict: 5,
        at: '2026-12-19'
      },
      updatedAt: '2026-12-19T21:00:00Z'
    },
    {
      id: 'b_boreal_shilicho',
      name: 'Boreal - Shilicho',
      subtitle: 'Washed Ethiopian',
      roast: 'Light',
      decaf: false,
      process: 'Washed',
      density: 'High-Alt',
      roastDate: '2026-11-25',
      frozen: false,
      restedBeforeFreeze: 0,
      thawedDate: '',
      slot: 0,
      grind: 8,
      temp: 'High',
      strength: 2,
      dose: 18.0,
      targetYieldMin: 50,
      targetYieldMax: 51,
      manualStop: false,
      targetTimeMin: 28,
      targetTimeMax: 30,
      notes: 'Dial 8 gives cleaner floral clarity (50 g/28 s); dial 7 gives richer body (51 g/28 s). Drop to 6 (30-32 s) if stopping at 48 g.',
      coachCue: 'Try dial 8 for cleaner clarity, or 7 for a richer cup.',
      lastShot: {
        grind: 7, temp: 'High', strength: 2, dose: 18.0,
        yieldG: 48, timeS: 27, tasteLevel: 2, tags: [], verdict: 3,
        at: '2026-12-11'
      },
      updatedAt: '2026-12-11T09:30:00Z'
    },
    {
      id: 'b_vertical_colombia_decaf',
      name: 'Vertical - Colombia Decaf',
      subtitle: 'Sugar Cane',
      roast: 'Med',
      decaf: true,
      process: 'Washed',
      density: 'Standard',
      roastDate: '2026-11-26',
      frozen: false,
      restedBeforeFreeze: 0,
      thawedDate: '',
      slot: 0,
      grind: 9,
      temp: 'Low',
      strength: 3,
      dose: 18.0,
      targetYieldMin: 30,
      targetYieldMax: 30,
      manualStop: true,
      targetTimeMin: 27,
      targetTimeMax: 27,
      notes: 'Confirmed good result Dec 7 at dial 9, 30 g manual stop in 27 s.',
      coachCue: 'Dial 9 hit a sweet, clean decaf shot last time.',
      lastShot: {
        grind: 9, temp: 'Low', strength: 3, dose: 18.0,
        yieldG: 30, timeS: 27, tasteLevel: 3, tags: [], verdict: 4,
        at: '2026-12-07'
      },
      updatedAt: '2026-12-07T20:00:00Z'
    },
    {
      id: 'b_vertical_brazil_diamond',
      name: 'Vertical - Brazil Diamond',
      subtitle: 'Medium Espresso',
      roast: 'Med',
      decaf: false,
      process: 'Blend',
      density: 'Standard',
      roastDate: '2026-11-20',
      frozen: false,
      restedBeforeFreeze: 0,
      thawedDate: '',
      slot: 0,
      grind: 14,
      temp: 'Med',
      strength: 3,
      dose: 18.0,
      targetYieldMin: 36,
      targetYieldMax: 36,
      manualStop: false,
      targetTimeMin: 28,
      targetTimeMax: 30,
      notes: '12-13 if fast/sour. Vertical suggests 40-41 g (1:2.25) with Highest or Middle strength.',
      coachCue: 'Start at 14; if it gushes or tastes sour, step down to 12 or 13.',
      lastShot: null,
      updatedAt: '2026-12-03T10:00:00Z'
    },
    {
      id: 'b_unnamed_decaf',
      name: 'Unnamed Decaf',
      subtitle: 'Early Test',
      roast: 'Med',
      decaf: true,
      process: 'Blend',
      density: 'Standard',
      roastDate: '2026-11-22',
      frozen: false,
      restedBeforeFreeze: 0,
      thawedDate: '',
      slot: 0,
      grind: 8,
      temp: 'Low',
      strength: 3,
      dose: 18.0,
      targetYieldMin: 28,
      targetYieldMax: 30,
      manualStop: true,
      targetTimeMin: 20,
      targetTimeMax: 22,
      notes: 'Adjusted Dec 4 to remove woody bitterness from a 36 g pull.',
      coachCue: 'Drop to Low temp and pull shorter to clear out the woody finish.',
      lastShot: {
        grind: 8, temp: 'Med', strength: 3, dose: 18.0,
        yieldG: 36, timeS: 25, tasteLevel: 5, tags: ['Woody'], verdict: 2,
        at: '2026-12-04'
      },
      updatedAt: '2026-12-04T20:15:00Z'
    }
  ];

  /** Reverse-chronological shot history imported from Dec 3-19, 2026 notebook log */
  const SEED_SHOTS = [
    {
      id: 's_11pm_20261219',
      beanId: 'b_chronic_11pm',
      beanName: 'Chronic - 11PM',
      grind: 7, temp: 'Low', strength: 3, dose: 18.0, yieldG: 29, timeS: 24,
      tasteLevel: 3, tags: [], verdict: 5,
      at: '2026-12-19',
      advice: 'Reconfirmed perfect at dial 7, Low temp, 28-30 g manual stop (drop to 6 as it ages).'
    },
    {
      id: 's_04pm_20261219',
      beanId: 'b_chronic_04pm',
      beanName: 'Chronic - 04PM',
      grind: 10, temp: 'Med', strength: 3, dose: 18.0, yieldG: 36, timeS: 19,
      tasteLevel: 2, tags: ['Channeled'], verdict: 2,
      at: '2026-12-19',
      advice: 'Sped up (degassing or channeling). Updated target to dial 9 (34-36 g in 25-29 s).'
    },
    {
      id: 's_10am_20261216',
      beanId: 'b_chronic_10am',
      beanName: 'Chronic - 10AM',
      grind: 12, temp: 'Med', strength: 3, dose: 18.0, yieldG: 38, timeS: 28,
      tasteLevel: 3, tags: [], verdict: 4,
      at: '2026-12-16',
      advice: 'Dial 12 confirmed as right grind; yield/time/temp are baseline starting targets.'
    },
    {
      id: 's_04pm_20261216',
      beanId: 'b_chronic_04pm',
      beanName: 'Chronic - 04PM',
      grind: 10, temp: 'Med', strength: 3, dose: 18.0, yieldG: 35, timeS: 27,
      tasteLevel: 3, tags: [], verdict: 4,
      at: '2026-12-16',
      advice: 'Saved dial 10 (34-36 g, ~25-30 s, Med temp).'
    },
    {
      id: 's_04pm_20261215',
      beanId: 'b_chronic_04pm',
      beanName: 'Chronic - 04PM',
      grind: 10, temp: 'Med', strength: 3, dose: 18.0, yieldG: 34, timeS: 30,
      tasteLevel: 2, tags: [], verdict: 4,
      at: '2026-12-15',
      advice: 'Frozen beans; good overall, slightly acidic. Stretch yield to 36 g or use High temp if frozen.'
    },
    {
      id: 's_04pm_20261214',
      beanId: 'b_chronic_04pm',
      beanName: 'Chronic - 04PM',
      grind: 9, temp: 'Med', strength: 3, dose: 18.0, yieldG: 32, timeS: 31,
      tasteLevel: 4, tags: [], verdict: 3,
      at: '2026-12-14',
      advice: 'Too tight/slow at dial 9. Stepped back to dial 10 targeting 34-35 g in 25-28 s.'
    },
    {
      id: 's_shilicho_20261211',
      beanId: 'b_boreal_shilicho',
      beanName: 'Boreal - Shilicho',
      grind: 7, temp: 'High', strength: 2, dose: 18.0, yieldG: 48, timeS: 27,
      tasteLevel: 2, tags: [], verdict: 3,
      at: '2026-12-11',
      advice: 'Slightly acidic. Push yield back to 50-51 g (dial 7 or 8) or drop to dial 6 for 48 g.'
    },
    {
      id: 's_04pm_20261211',
      beanId: 'b_chronic_04pm',
      beanName: 'Chronic - 04PM',
      grind: 10, temp: 'Med', strength: 3, dose: 18.0, yieldG: 36, timeS: 20,
      tasteLevel: 2, tags: [], verdict: 2,
      at: '2026-12-11',
      advice: 'Dial 10 ran too fast; drop to dial 9 and manual stop at 34-35 g.'
    },
    {
      id: 's_11pm_20261210_b',
      beanId: 'b_chronic_11pm',
      beanName: 'Chronic - 11PM',
      grind: 7, temp: 'Low', strength: 3, dose: 18.0, yieldG: 29, timeS: 24,
      tasteLevel: 3, tags: [], verdict: 5,
      at: '2026-12-10',
      advice: 'Confirmed perfect: 28-30 g manual stop, ~22-26 s, Low temp.'
    },
    {
      id: 's_11pm_20261210_a',
      beanId: 'b_chronic_11pm',
      beanName: 'Chronic - 11PM',
      grind: 8, temp: 'Low', strength: 3, dose: 18.0, yieldG: 28, timeS: 18,
      tasteLevel: 2, tags: [], verdict: 3,
      at: '2026-12-10',
      advice: 'Tasted OK (almost right) but ran too fast. Drop to dial 6 or 7.'
    },
    {
      id: 's_shilicho_20261209',
      beanId: 'b_boreal_shilicho',
      beanName: 'Boreal - Shilicho',
      grind: 8, temp: 'High', strength: 2, dose: 18.0, yieldG: 50, timeS: 28,
      tasteLevel: 3, tags: [], verdict: 4,
      at: '2026-12-09',
      advice: 'Tasted good with cleaner floral clarity at dial 8.'
    },
    {
      id: 's_shilicho_20261208',
      beanId: 'b_boreal_shilicho',
      beanName: 'Boreal - Shilicho',
      grind: 7, temp: 'High', strength: 2, dose: 18.0, yieldG: 51, timeS: 28,
      tasteLevel: 3, tags: [], verdict: 4,
      at: '2026-12-08',
      advice: 'Richer body at dial 7, 51 g in 28 s.'
    },
    {
      id: 's_04pm_20261208',
      beanId: 'b_chronic_04pm',
      beanName: 'Chronic - 04PM',
      grind: 10, temp: 'Med', strength: 3, dose: 18.0, yieldG: 38, timeS: 27,
      tasteLevel: 4, tags: ['Woody'], verdict: 4,
      at: '2026-12-08',
      advice: 'Pleasant taste with slightly woody finish. Cut yield to 33-35 g and/or drop temp to Low.'
    },
    {
      id: 's_shilicho_20261207',
      beanId: 'b_boreal_shilicho',
      beanName: 'Boreal - Shilicho',
      grind: 9, temp: 'High', strength: 2, dose: 18.0, yieldG: 49, timeS: 23,
      tasteLevel: 2, tags: [], verdict: 3,
      at: '2026-12-07',
      advice: 'Sweet with a tiny bit of acidity (flow too fast). Drop to dial 7 or 8.'
    },
    {
      id: 's_vcol_20261207',
      beanId: 'b_vertical_colombia_decaf',
      beanName: 'Vertical - Colombia Decaf',
      grind: 9, temp: 'Low', strength: 3, dose: 18.0, yieldG: 30, timeS: 27,
      tasteLevel: 3, tags: [], verdict: 4,
      at: '2026-12-07',
      advice: 'Confirmed good result at dial 9, Low temp, 30 g manual stop.'
    },
    {
      id: 's_unnamed_20261204',
      beanId: 'b_unnamed_decaf',
      beanName: 'Unnamed Decaf',
      grind: 8, temp: 'Med', strength: 3, dose: 18.0, yieldG: 36, timeS: 25,
      tasteLevel: 5, tags: ['Woody'], verdict: 2,
      at: '2026-12-04',
      advice: 'Woody and bitter. Keep dial 8, drop temp to Low, manual stop at 28-30 g (~20-22 s).'
    }
  ];

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function roastDepth(roast) {
    const r = String(roast || 'Med').toLowerCase();
    if (r === 'light') return 1;
    if (r === 'med') return 2;
    if (r === 'med-dark') return 3;
    if (r === 'dark') return 4;
    return 2;
  }

  function strengthLabel(level) {
    const n = Number(level);
    if (n >= 3) return 'Highest';
    if (n === 2) return 'Middle';
    return 'Lowest';
  }

  function parseIsoDate(iso) {
    if (!iso) return null;
    const d = new Date(iso + 'T12:00:00');
    return Number.isNaN(d.getTime()) ? null : d;
  }

  function daysBetween(isoA, dateB) {
    const a = parseIsoDate(isoA);
    if (!a) return 0;
    const b = dateB || new Date();
    return Math.max(0, Math.round((b - a) / 86400000));
  }

  function beanStorageMode(bean) {
    if (!bean) return 'fresh';
    if (bean.storage === 'fresh' || bean.storage === 'thawed' || bean.storage === 'frozen_dosing') {
      return bean.storage;
    }
    return bean.frozen ? 'thawed' : 'fresh';
  }

  function effectiveAge(bean, nowDate) {
    const ref = nowDate || new Date();
    const mode = beanStorageMode(bean);
    if (mode === 'frozen_dosing') {
      return Number(bean.restedBeforeFreeze) || 0;
    }
    if (mode === 'thawed') {
      return (Number(bean.restedBeforeFreeze) || 0) + daysBetween(bean.thawedDate, ref);
    }
    return daysBetween(bean.roastDate, ref);
  }

  function calcRatio(yieldG, dose) {
    const y = Number(yieldG);
    const d = Number(dose);
    if (!Number.isFinite(y) || !Number.isFinite(d) || y <= 0 || d <= 0) return '';
    return `1:${(y / d).toFixed(1)}`;
  }

  function calcFlowRate(yieldG, timeS) {
    const y = Number(yieldG);
    const t = Number(timeS);
    if (!Number.isFinite(y) || !Number.isFinite(t) || y < 0 || t <= 0) return null;
    return Math.round((y / t) * 100) / 100;
  }

  function formatYieldTarget(bean) {
    const lo = Number(bean.targetYieldMin != null ? bean.targetYieldMin : bean.targetYield) || 36;
    const hi = Number(bean.targetYieldMax != null ? bean.targetYieldMax : lo) || lo;
    return lo === hi ? `${lo} g` : `${lo}-${hi} g`;
  }

  function formatTimeTarget(bean) {
    const lo = Number(bean.targetTimeMin != null ? bean.targetTimeMin : bean.targetTime) || 27;
    const hi = Number(bean.targetTimeMax != null ? bean.targetTimeMax : lo) || lo;
    return lo === hi ? `${lo} s` : `${lo}-${hi} s`;
  }

  function midTarget(lo, hi, fallback) {
    const a = Number(lo);
    const b = Number(hi);
    if (Number.isFinite(a) && Number.isFinite(b)) return Math.round((a + b) / 2);
    if (Number.isFinite(a)) return Math.round(a);
    return fallback;
  }

  /**
   * Returns a structured list of machine changes required when switching
   * from lastBean to targetBean (Grind, Temp, Strength).
   */
  function computeSwitchChanges(lastBean, targetBean) {
    if (!lastBean || !targetBean || lastBean.id === targetBean.id) return [];
    const changes = [];
    if (Number(lastBean.grind) !== Number(targetBean.grind)) {
      changes.push({
        field: 'grind',
        from: String(lastBean.grind),
        to: String(targetBean.grind),
        text: `Dial ${lastBean.grind} \u2192 ${targetBean.grind}`
      });
    }
    if (lastBean.temp !== targetBean.temp) {
      changes.push({
        field: 'temp',
        from: lastBean.temp,
        to: targetBean.temp,
        text: `Temp ${lastBean.temp} \u2192 ${targetBean.temp}`
      });
    }
    if (Number(lastBean.strength) !== Number(targetBean.strength)) {
      changes.push({
        field: 'strength',
        from: strengthLabel(lastBean.strength),
        to: strengthLabel(targetBean.strength),
        text: `Strength ${strengthLabel(lastBean.strength)} \u2192 ${strengthLabel(targetBean.strength)}`
      });
    }
    return changes;
  }

  /**
   * New-bag starting point estimator calibrated to Ninja Luxe Cafe ES501:
   *   Strength 3 (Highest) -> ~2.0x (~36 g for 18 g dose)
   *   Strength 2 (Middle)  -> ~2.5x (~45 g for 18 g dose, e.g. Light roasts)
   *   Strength 1 (Lowest)  -> ~3.2x (longer/mild lungo)
   */
  function estimateNewBag(draft, existingBeans, defaultDose, nowDate) {
    const dose = Number(defaultDose) || 18.0;
    const baseByRoast = { Light: 9, Med: 11, 'Med-Dark': 12, Dark: 13 };
    let g = baseByRoast[draft.roast] || 11;
    const notes = [`${draft.roast} baseline (${g})`];

    if (draft.decaf) { g -= 1.5; notes.push('Decaf (-1.5)'); }
    if (draft.process === 'Natural' || draft.process === 'Honey') { g -= 0.5; notes.push(`${draft.process} (-0.5)`); }
    if (draft.density === 'High-Alt') { g -= 1; notes.push('High-alt (-1)'); }

    const age = effectiveAge(draft, nowDate);
    if (age < 7) { g += 1; notes.push('Fresh <7d (+1)'); }
    else if (age > 28) { g -= 1; notes.push('Aged >28d (-1)'); }

    const beans = Array.isArray(existingBeans) ? existingBeans : [];
    const sameTier = beans.filter(b =>
      b.roast === draft.roast &&
      Boolean(b.decaf) === Boolean(draft.decaf) &&
      b.lastShot &&
      b.lastShot.verdict >= 4
    );
    if (sameTier.length > 0) {
      const avg = sameTier.reduce((acc, b) => acc + Number(b.grind), 0) / sameTier.length;
      g = (g + avg) / 2;
      notes.push(`Your 4-5/5 avg (${avg.toFixed(1)})`);
    }

    const estGrind = clamp(Math.round(g), 1, 25);
    let tempIdx = draft.roast === 'Light' ? 2 : (draft.roast === 'Med' ? 1 : 0);
    if (draft.decaf) tempIdx = 0;
    const estTemp = TEMPS[tempIdx];

    // Corrected ES501 strength: Light defaults to Middle (2, longer ratio); others default to Highest (3, ~1:2)
    const estStrength = draft.roast === 'Light' && !draft.decaf ? 2 : 3;

    const grind = draft.overrideGrind != null ? draft.overrideGrind : estGrind;
    const temp = draft.overrideTemp != null ? draft.overrideTemp : estTemp;
    const strength = draft.overrideStrength != null ? draft.overrideStrength : estStrength;

    const ratio = strength === 3 ? (draft.decaf ? 1.65 : 2.0) : (strength === 2 ? 2.5 : 3.2);
    const midY = Math.round(dose * ratio);
    const estYieldMin = draft.decaf ? Math.max(24, midY - 2) : midY;
    const estYieldMax = draft.decaf ? midY : midY + (draft.roast === 'Light' ? 3 : 2);
    const estTimeMin = draft.decaf ? 22 : (draft.roast === 'Light' ? 28 : 26);
    const estTimeMax = draft.decaf ? 26 : (draft.roast === 'Light' ? 30 : 29);

    const targetYieldMin = draft.overrideYieldMin != null ? clamp(Number(draft.overrideYieldMin), 15, 70) : estYieldMin;
    const targetYieldMax = draft.overrideYieldMax != null ? clamp(Number(draft.overrideYieldMax), targetYieldMin, 70) : Math.max(targetYieldMin, estYieldMax);
    const targetTimeMin = draft.overrideTimeMin != null ? clamp(Number(draft.overrideTimeMin), 12, 55) : estTimeMin;
    const targetTimeMax = draft.overrideTimeMax != null ? clamp(Number(draft.overrideTimeMax), targetTimeMin, 55) : Math.max(targetTimeMin, estTimeMax);
    const manualStop = draft.overrideManualStop != null ? Boolean(draft.overrideManualStop) : Boolean(draft.decaf);

    const isCustom = draft.overrideGrind != null
      || draft.overrideTemp != null
      || draft.overrideStrength != null
      || draft.overrideYieldMin != null
      || draft.overrideYieldMax != null
      || draft.overrideTimeMin != null
      || draft.overrideTimeMax != null
      || draft.overrideManualStop != null;

    return {
      grind,
      temp,
      strength,
      dose,
      targetYieldMin,
      targetYieldMax,
      manualStop,
      targetTimeMin,
      targetTimeMax,
      age,
      notes,
      isCustom
    };
  }

  /**
   * Deterministic Dial-In Coach using corrected ES501 Strength direction:
   *   3 (Highest) = tightest / strongest (~1:2)
   *   2 (Middle)  = balanced / medium (~1:2.5)
   *   1 (Lowest)  = longest / mildest
   * To lengthen ratio (smooth sourness): step strength DOWN (3 -> 2 -> 1).
   * To shorten ratio (cut bitterness/woodiness or thicken body): step strength UP (1 -> 2 -> 3) or stop earlier.
   */
  function runCoach(bean, shot) {
    let nextGrind = Number(shot.grind);
    let nextTemp = shot.temp;
    let nextStrength = Number(shot.strength);
    let nextManualStop = Boolean(bean.manualStop);
    let nextYieldMin = bean.targetYieldMin;
    let nextYieldMax = bean.targetYieldMax;
    let action = 'Hold settings';
    let rationale = 'Keep current machine settings for the next pull.';
    const tempIdx = TEMPS.indexOf(shot.temp);
    const prev = bean.lastShot;
    const hasTaste = shot.tasteLevel != null && shot.tasteLevel !== '' && Number.isFinite(Number(shot.tasteLevel));
    const t = hasTaste ? Number(shot.tasteLevel) : null;
    const verdict = shot.verdict != null && shot.verdict !== '' && Number.isFinite(Number(shot.verdict)) ? Number(shot.verdict) : null;
    const y = Number(shot.yieldG);
    const timeS = Number(shot.timeS);
    const yMin = Number(bean.targetYieldMin) || 34;
    const yMax = Number(bean.targetYieldMax) || 38;
    const yMid = midTarget(yMin, yMax, 36);
    const tMin = Number(bean.targetTimeMin) || 25;
    const tMax = Number(bean.targetTimeMax) || 29;
    const tMid = midTarget(tMin, tMax, 27);
    const targetFlow = yMid / Math.max(1, tMid);
    const actualFlow = timeS > 0 ? Math.max(0, y) / timeS : 0;
    const flowRatio = targetFlow > 0 ? actualFlow / targetFlow : 1;
    const fastCutoff = tMin - 1;
    const veryFastCutoff = Math.max(8, tMin - 5);
    const slowCutoff = tMax + 2;
    const verySlowCutoff = tMax + 7;
    const tags = Array.isArray(shot.tags) ? shot.tags : [];

    if (tags.includes('Channeled')) {
      action = `Hold ${nextGrind}, fix puck prep`;
      rationale = 'Channeling skews post-drip flow and taste. Focus on distribution and tamp before changing the dial.';
    } else if (verdict === 5) {
      action = `Dialed in at 5/5 (Grind ${nextGrind}, ${nextTemp} temp)`;
      rationale = `Sweet spot locked at Grind ${nextGrind}, ${nextTemp} temp, ${strengthLabel(nextStrength)} strength.`;
    } else if (flowRatio < 0.42 || (y < yMin * 0.5 && timeS >= tMin - 2)) {
      const delta = (flowRatio < 0.42 || y <= 10) ? 3 : 2;
      nextGrind = clamp(nextGrind + delta, 1, 25);
      action = `Grind coarser: ${shot.grind} -> ${nextGrind} (choked)`;
      rationale = `Severely choked flow (${y} g in ${timeS} s, ${actualFlow.toFixed(2)} g/s vs ~${targetFlow.toFixed(2)} g/s target). Open the grind ${delta} clicks to restore flow.`;
    } else if (flowRatio < 0.72 && (y < yMin - 3 || timeS > slowCutoff)) {
      nextGrind = clamp(nextGrind + 2, 1, 25);
      action = `Grind coarser: ${shot.grind} -> ${nextGrind} (restricted flow)`;
      rationale = `Flow was heavily restricted (${y} g in ${timeS} s, ${actualFlow.toFixed(2)} g/s vs ~${targetFlow.toFixed(2)} g/s target). Open the grind 2 clicks before chasing taste or yield.`;
    } else if (y < yMin - 3 && flowRatio >= 0.80 && flowRatio <= 1.35 && (t == null || t <= 2)) {
      nextManualStop = true;
      nextYieldMin = yMin;
      nextYieldMax = yMax;
      action = `Let pull reach ${yMin}-${yMax} g (short by ${Math.round(yMin - y)} g)`;
      rationale = `Flow rate looks healthy (${actualFlow.toFixed(2)} g/s), but yield stopped short (${y} g vs ${yMin}-${yMax} g target). Pull to target yield before grinding finer.`;
    } else if (timeS < veryFastCutoff || (flowRatio > 1.6 && timeS < tMin - 2)) {
      const prevWasChoked = prev && Number(prev.grind) === nextGrind - 1 && (Number(prev.timeS) > tMax || (Number(prev.yieldG) / Math.max(1, Number(prev.timeS))) < targetFlow * 0.75);
      const delta = prevWasChoked ? 1 : ((flowRatio > 1.85 && timeS <= Math.max(8, tMin - 10)) ? 2 : 1);
      nextGrind = clamp(nextGrind - delta, 1, 25);
      action = `Grind finer: ${shot.grind} -> ${nextGrind} (too fast)`;
      rationale = (t != null && t >= 4)
        ? `Shot ran very fast (${timeS} s, ${actualFlow.toFixed(2)} g/s vs ~${targetFlow.toFixed(2)} g/s target) - bitterness at this speed usually comes from channeling. Grind finer and check puck prep.`
        : `Shot ran very fast (${y} g in ${timeS} s, ${actualFlow.toFixed(2)} g/s vs ~${targetFlow.toFixed(2)} g/s target). Finer grind slows flow into the ${tMin}-${tMax} s window.`;
    } else if (((t != null && t >= 4) || tags.includes('Woody') || tags.includes('Harsh')) && y > yMax + 3) {
      nextManualStop = true;
      nextYieldMin = yMin;
      nextYieldMax = yMax;
      action = `Stop earlier at ${yMin}-${yMax} g (overshot by ${Math.round(y - yMax)} g)`;
      rationale = `Yield ran long (${y} g vs ${yMin}-${yMax} g target). Cut the pull on the scale before changing grind or temp.`;
    } else if (tags.includes('Woody')) {
      if (tempIdx > 0) {
        nextTemp = TEMPS[tempIdx - 1];
        nextManualStop = true;
        const cutTo = Math.max(24, y - 4);
        nextYieldMin = Math.max(24, cutTo - 2);
        nextYieldMax = cutTo;
        action = `Lower temp to ${nextTemp} and stop at ${nextYieldMin}-${nextYieldMax} g`;
        rationale = 'Woody finish signals tail-end over-extraction. Cooler water and a shorter manual stop clean it up.';
      } else if (nextStrength < 3) {
        nextStrength = nextStrength + 1;
        action = `Switch strength up to ${strengthLabel(nextStrength)} and stop earlier`;
        rationale = 'Tightening the ratio reduces woody tail-end bitterness.';
      } else {
        nextManualStop = true;
        const cutTo = Math.max(24, y - 4);
        nextYieldMin = Math.max(24, cutTo - 2);
        nextYieldMax = cutTo;
        action = `Manual stop at ${nextYieldMin}-${nextYieldMax} g`;
        rationale = 'Already at Low temp and Highest strength. Cutting the pull short removes woodiness.';
      }
    } else if (
      hasTaste &&
      prev &&
      prev.tasteLevel != null &&
      Math.abs(Number(prev.grind) - nextGrind) === 1 &&
      ((prev.tasteLevel <= 2 && t >= 4) || (prev.tasteLevel >= 4 && t <= 2))
    ) {
      if (t <= 2) {
        if (tempIdx < 2) {
          nextTemp = TEMPS[tempIdx + 1];
          action = `Hold ${nextGrind}, raise temp to ${nextTemp}`;
          rationale = 'A 1-click grind step overshot the previous pull. Raising temp bridges the gap.';
        } else if (nextStrength > 1) {
          nextStrength = nextStrength - 1;
          action = `Hold ${nextGrind}, lower strength to ${strengthLabel(nextStrength)}`;
          rationale = 'Sweet spot sits between clicks; stepping to a slightly longer ratio smooths acidity.';
        }
      } else {
        if (tempIdx > 0) {
          nextTemp = TEMPS[tempIdx - 1];
          action = `Hold ${nextGrind}, lower temp to ${nextTemp}`;
          rationale = 'A 1-click grind step overshot the previous pull. Lowering temp tames bitterness.';
        } else if (nextStrength < 3) {
          nextStrength = nextStrength + 1;
          action = `Hold ${nextGrind}, raise strength to ${strengthLabel(nextStrength)}`;
          rationale = 'Sweet spot sits between clicks; a shorter, stronger ratio cuts over-extraction.';
        }
      }
    } else if (!hasTaste) {
      if (timeS > slowCutoff || flowRatio < 0.82) {
        nextGrind = clamp(nextGrind + 1, 1, 25);
        action = `Grind coarser: ${shot.grind} -> ${nextGrind}`;
        rationale = `Flow ran slow (${y} g in ${timeS} s, ${actualFlow.toFixed(2)} g/s vs ~${targetFlow.toFixed(2)} g/s target). No taste logged, so opening 1 click aims for the ${tMin}-${tMax} s window.`;
      } else if (timeS < fastCutoff || flowRatio > 1.25) {
        nextGrind = clamp(nextGrind - 1, 1, 25);
        action = `Grind finer: ${shot.grind} -> ${nextGrind}`;
        rationale = `Flow ran quick (${y} g in ${timeS} s, ${actualFlow.toFixed(2)} g/s vs ~${targetFlow.toFixed(2)} g/s target). No taste logged, so tightening 1 click slows into the ${tMin}-${tMax} s window.`;
      } else {
        action = `Hold ${nextGrind}, log taste next pull`;
        rationale = `Flow (${actualFlow.toFixed(2)} g/s) landed near the ${tMin}-${tMax} s target window. Add a taste rating on the next shot to fine-tune.`;
      }
    } else if (t === 1) {
      if (timeS > slowCutoff || flowRatio < 0.78) {
        nextGrind = clamp(nextGrind + 1, 1, 25);
        action = `Grind coarser: ${shot.grind} -> ${nextGrind}`;
        rationale = `Very sour with slow/restricted flow (${actualFlow.toFixed(2)} g/s vs ~${targetFlow.toFixed(2)} g/s target). Grinding finer worsens choking; open the grind to extract evenly.`;
      } else if (timeS < tMax) {
        const delta = timeS < veryFastCutoff ? 2 : 1;
        nextGrind = clamp(nextGrind - delta, 1, 25);
        action = `Grind finer: ${shot.grind} -> ${nextGrind}`;
        rationale = `Very sour at ${timeS} s post-drip (target ${tMin}-${tMax} s). Finer grind slows flow and boosts sweetness.`;
      } else {
        nextGrind = clamp(nextGrind - 1, 1, 25);
        if (tempIdx < 2) nextTemp = TEMPS[tempIdx + 1];
        action = `Grind ${shot.grind} -> ${nextGrind}${nextTemp !== shot.temp ? `, temp -> ${nextTemp}` : ''}`;
        rationale = `Strong sourness even at ${timeS} s from first drop; finer grind and warmer water extract more.`;
      }
    } else if (t === 2) {
      if (timeS > slowCutoff || flowRatio < 0.78) {
        nextGrind = clamp(nextGrind + 1, 1, 25);
        action = `Grind coarser: ${shot.grind} -> ${nextGrind}`;
        rationale = `Slightly sour with slow flow (${actualFlow.toFixed(2)} g/s vs ~${targetFlow.toFixed(2)} g/s target). Open the grind slightly so water extracts evenly.`;
      } else if (timeS < fastCutoff) {
        nextGrind = clamp(nextGrind - 1, 1, 25);
        action = `Grind finer: ${shot.grind} -> ${nextGrind}`;
        rationale = `Slightly sour and fast (${timeS} s vs ${tMin}-${tMax} s first-drop target). One click finer lands closer.`;
      } else if (tempIdx < 2) {
        nextTemp = TEMPS[tempIdx + 1];
        action = `Raise temp: ${shot.temp} -> ${nextTemp}`;
        rationale = `First-drop time (${timeS} s) is in window; warmer water gently rounds out acidity.`;
      } else if (nextStrength > 1) {
        nextStrength = nextStrength - 1;
        action = `Lengthen ratio: strength -> ${strengthLabel(nextStrength)}`;
        rationale = 'Time and temp are already high; a longer ratio lifts sweetness.';
      } else {
        nextGrind = clamp(nextGrind - 1, 1, 25);
        action = `Grind finer: ${shot.grind} -> ${nextGrind}`;
        rationale = 'Temp and strength are maxed out; one click finer pushes extraction up.';
      }
    } else if (t === 4) {
      if (timeS > slowCutoff || flowRatio < 0.82) {
        nextGrind = clamp(nextGrind + 1, 1, 25);
        action = `Grind coarser: ${shot.grind} -> ${nextGrind}`;
        rationale = `Slightly bitter and slow (${timeS} s vs ${tMin}-${tMax} s first-drop target). One click coarser opens flow.`;
      } else if (timeS < fastCutoff) {
        nextGrind = clamp(nextGrind - 1, 1, 25);
        action = `Grind finer: ${shot.grind} -> ${nextGrind}`;
        rationale = `Slightly bitter yet fast (${timeS} s vs ${tMin}-${tMax} s) often points to uneven channeling. Tighten grind 1 click and prep evenly.`;
      } else if (tempIdx > 0) {
        nextTemp = TEMPS[tempIdx - 1];
        action = `Lower temp: ${shot.temp} -> ${nextTemp}`;
        rationale = `First-drop time (${timeS} s) is in window; cooler water softens bitterness.`;
      } else if (nextStrength < 3) {
        nextStrength = nextStrength + 1;
        action = `Shorten ratio: strength -> ${strengthLabel(nextStrength)}`;
        rationale = 'Higher strength shortens the pull to cut tail-end bitterness.';
      } else if (y > 24) {
        nextManualStop = true;
        const cutTo = Math.max(22, y - 3);
        nextYieldMin = Math.max(20, cutTo - 2);
        nextYieldMax = cutTo;
        action = `Stop earlier at ${nextYieldMin}-${nextYieldMax} g`;
        rationale = 'Already at Low temp and Highest strength. Stopping ~3 g earlier trims bitterness.';
      } else {
        nextGrind = clamp(nextGrind + 1, 1, 25);
        action = `Grind coarser: ${shot.grind} -> ${nextGrind}`;
        rationale = 'Already at Low temp and Highest strength. One click coarser softens bitterness.';
      }
    } else if (t === 5 || tags.includes('Harsh')) {
      if (timeS > tMax) {
        const delta = timeS > verySlowCutoff ? 2 : 1;
        nextGrind = clamp(nextGrind + delta, 1, 25);
        action = `Grind coarser: ${shot.grind} -> ${nextGrind}`;
        rationale = `Very bitter at ${timeS} s post-drip (target ${tMin}-${tMax} s). Opening the grind relieves over-extraction.`;
      } else {
        nextGrind = clamp(nextGrind + 1, 1, 25);
        if (tempIdx > 0) nextTemp = TEMPS[tempIdx - 1];
        action = `Grind ${shot.grind} -> ${nextGrind}${nextTemp !== shot.temp ? `, temp -> ${nextTemp}` : ''}`;
        rationale = 'Strong bitterness; backing off grind and temp cleans up the finish.';
      }
    } else {
      if (tags.includes('Thin')) {
        if (nextStrength < 3) {
          nextStrength = nextStrength + 1;
          action = `Increase strength to ${strengthLabel(nextStrength)}`;
          rationale = 'Balanced flavor but thin; a tighter ratio concentrates body.';
        } else {
          nextGrind = clamp(nextGrind - 1, 1, 25);
          action = `Grind finer: ${shot.grind} -> ${nextGrind}`;
          rationale = 'One click finer thickens body while keeping flavor balanced.';
        }
      } else if (verdict === 4) {
        action = `Hold ${nextGrind}, ${nextTemp} temp (very close)`;
        rationale = 'Balanced 4/5 pull. Repeat once to confirm.';
      } else {
        const step = timeS > tMid + 2 ? 1 : -1;
        nextGrind = clamp(nextGrind + step, 1, 25);
        action = `Nudge grind: ${shot.grind} -> ${nextGrind}`;
        rationale = `Small step toward ${formatTimeTarget(bean)} first-drop window for higher clarity.`;
      }
    }

    return {
      nextGrind,
      nextTemp,
      nextStrength,
      nextManualStop,
      nextYieldMin,
      nextYieldMax,
      action,
      rationale
    };
  }

  function cloneSeedState() {
    return {
      schemaVersion: 1,
      updatedAt: '2026-12-19T21:00:00Z',
      theme: 'light',
      defaultDose: 18.0,
      idleMinutes: 10,
      soundHaptics: true,
      todOverride: '', // live app routes automatically by device clock (Morning <13:00, Afternoon 13-15:59, Evening 16:00+)
      lastPulledBeanId: 'b_chronic_10am',
      beans: JSON.parse(JSON.stringify(SEED_BEANS)),
      shots: JSON.parse(JSON.stringify(SEED_SHOTS))
    };
  }

  global.EspressoData = {
    TEMPS,
    ROASTS,
    PROCESSES,
    STRENGTH_LEVELS,
    TASTE_LEVELS,
    VERDICT_LABELS,
    SHOT_TAGS,
    SLOT_META,
    TOD_META,
    SEED_BEANS,
    SEED_SHOTS,
    clamp,
    roastDepth,
    strengthLabel,
    parseIsoDate,
    daysBetween,
    effectiveAge,
    beanStorageMode,
    beanCategorySlot,
    calcRatio,
    calcFlowRate,
    formatYieldTarget,
    formatTimeTarget,
    midTarget,
    computeSwitchChanges,
    estimateNewBag,
    runCoach,
    cloneSeedState
  };
})(window);
