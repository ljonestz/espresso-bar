(function (global) {
  'use strict';

  const AI_CONFIG_KEY = 'espresso_bar_ai_v1';
  const API_BASE = 'https://generativelanguage.googleapis.com/v1beta';

  const VALID_ROASTS = ['Light', 'Med', 'Med-Dark', 'Dark'];
  const VALID_PROCESSES = ['Washed', 'Natural', 'Honey', 'Blend'];
  const VALID_DENSITIES = ['Standard', 'High-Alt'];
  const VALID_TEMPS = ['Low', 'Med', 'High'];

  const EXCLUDED_MODEL_TOKENS = [
    'embedding',
    'imagen',
    'veo',
    'tts',
    'audio',
    'robotics',
    'computer-use',
    'aqa',
    'bisoci',
    'learnlm',
    'gemma',
    'nano',
    'thinking',
    'image',
    'live',
    'dialog'
  ];

  function loadConfig() {
    try {
      const raw = localStorage.getItem(AI_CONFIG_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return {
            apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
            model: typeof parsed.model === 'string' ? parsed.model : '',
            fallbackModel: typeof parsed.fallbackModel === 'string' ? parsed.fallbackModel : '',
            availableModels: Array.isArray(parsed.availableModels) ? parsed.availableModels : []
          };
        }
      }
    } catch (e) {}
    return { apiKey: '', model: '', fallbackModel: '', availableModels: [] };
  }

  function saveConfig(cfg) {
    const next = {
      apiKey: String((cfg && cfg.apiKey) || '').trim(),
      model: String((cfg && cfg.model) || '').trim(),
      fallbackModel: String((cfg && cfg.fallbackModel) || '').trim(),
      availableModels: Array.isArray(cfg && cfg.availableModels) ? cfg.availableModels : []
    };
    try {
      localStorage.setItem(AI_CONFIG_KEY, JSON.stringify(next));
    } catch (e) {}
    return next;
  }

  function isConfigured(cfg) {
    const c = cfg || loadConfig();
    return Boolean(c && c.apiKey && c.apiKey.trim().length > 10);
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function stripEmDashes(str) {
    return String(str == null ? '' : str)
      .replace(/\s*\u2014\s*/g, ' - ')
      .replace(/\s*\u2013\s*/g, '-');
  }

  function parseModelVersion(id) {
    const m = String(id || '').match(/gemini-(\d+)(?:\.(\d+))?/i);
    if (!m) return { major: 0, minor: 0 };
    return { major: parseInt(m[1], 10) || 0, minor: parseInt(m[2], 10) || 0 };
  }

  function compareModelScore(a, b) {
    const va = parseModelVersion(a);
    const vb = parseModelVersion(b);
    if (va.major !== vb.major) return vb.major - va.major;
    if (va.minor !== vb.minor) return vb.minor - va.minor;

    const aLatest = /-latest$/.test(a) ? 1 : 0;
    const bLatest = /-latest$/.test(b) ? 1 : 0;
    const aStable = /preview|exp/.test(a) ? 0 : 1;
    const bStable = /preview|exp/.test(b) ? 0 : 1;
    if (aStable !== bStable) return bStable - aStable;
    if (aLatest !== bLatest) return bLatest - aLatest;
    return a.length - b.length;
  }

  function pickBestFlashModels(models) {
    const list = Array.isArray(models) ? models.filter(Boolean) : [];
    if (list.length === 0) return { primary: '', fallback: '' };

    const flashNonLite = list
      .filter(id => /flash/i.test(id) && !/lite/i.test(id))
      .sort(compareModelScore);
    const flashLite = list
      .filter(id => /flash/i.test(id) && /lite/i.test(id))
      .sort(compareModelScore);

    const primary = flashNonLite[0] || flashLite[0] || list.slice().sort(compareModelScore)[0] || '';
    const fallback = flashLite.find(id => id !== primary)
      || flashNonLite.find(id => id !== primary)
      || list.find(id => id !== primary)
      || '';

    return { primary, fallback };
  }

  const REQUEST_TIMEOUT_MS = 25000;
  const STREAM_IDLE_TIMEOUT_MS = 15000;

  function localTodayIso() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  async function fetchWithTimeout(url, options, timeoutMs, externalSignal) {
    const controller = new AbortController();
    let timedOut = false;
    const onExternalAbort = () => controller.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        const abortErr = new Error('Request cancelled.');
        abortErr.name = 'AbortError';
        throw abortErr;
      }
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs || REQUEST_TIMEOUT_MS);
    try {
      return await fetch(url, Object.assign({}, options || {}, { signal: controller.signal }));
    } catch (err) {
      if (err && err.name === 'AbortError') {
        if (timedOut) {
          throw new Error('Request timed out. Check Wi-Fi and try again.');
        }
        const cancelErr = new Error('Request cancelled.');
        cancelErr.name = 'AbortError';
        throw cancelErr;
      }
      throw err;
    } finally {
      clearTimeout(timer);
      if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }

  async function listModels(apiKey, externalSignal) {
    const key = String(apiKey || '').trim();
    if (!key) throw new Error('Enter a Gemini API key first.');
    const res = await fetchWithTimeout(`${API_BASE}/models`, {
      method: 'GET',
      cache: 'no-store',
      headers: { 'x-goog-api-key': key }
    }, REQUEST_TIMEOUT_MS, externalSignal);
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const errData = await res.json();
        if (errData && errData.error && errData.error.message) msg = errData.error.message;
      } catch (e) {}
      throw new Error(msg);
    }
    const data = await res.json();
    const raw = Array.isArray(data && data.models) ? data.models : [];
    const filtered = raw
      .filter(m => {
        const name = String((m && m.name) || '');
        if (!name.startsWith('models/gemini-')) return false;
        const methods = Array.isArray(m.supportedGenerationMethods) ? m.supportedGenerationMethods : [];
        if (!methods.includes('generateContent')) return false;
        const lower = name.toLowerCase();
        return !EXCLUDED_MODEL_TOKENS.some(tok => lower.includes(tok));
      })
      .map(m => m.name.replace(/^models\//, ''))
      .sort(compareModelScore);

    return filtered;
  }

  async function testApiKey(apiKey) {
    const key = String(apiKey || '').trim();
    if (!key) return { ok: false, error: 'Enter a Gemini API key first.' };
    try {
      const models = await listModels(key);
      if (models.length === 0) {
        return { ok: false, error: 'Key accepted, but no generateContent Gemini models were returned.' };
      }
      const picked = pickBestFlashModels(models);
      const saved = saveConfig({
        apiKey: key,
        model: picked.primary,
        fallbackModel: picked.fallback,
        availableModels: models
      });
      return {
        ok: true,
        primary: picked.primary,
        fallback: picked.fallback,
        models,
        config: saved
      };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : 'Unable to reach Gemini API.' };
    }
  }

  function compressImageFile(file, maxDim, quality) {
    const limit = maxDim || 1280;
    const q = quality || 0.82;
    return new Promise((resolve, reject) => {
      if (!file) {
        reject(new Error('No image selected.'));
        return;
      }
      const objectUrl = URL.createObjectURL(file);
      const img = new Image();
      const cleanup = () => {
        try { URL.revokeObjectURL(objectUrl); } catch (e) {}
      };
      img.onerror = () => {
        cleanup();
        reject(new Error('Unsupported image format. If using HEIC, save/share as JPEG and retry.'));
      };
      img.onload = () => {
        try {
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (!w || !h) {
            cleanup();
            reject(new Error('Invalid image dimensions.'));
            return;
          }
          if (w > limit || h > limit) {
            if (w >= h) {
              h = Math.round((h * limit) / w);
              w = limit;
            } else {
              w = Math.round((w * limit) / h);
              h = limit;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/jpeg', q);
          const comma = dataUrl.indexOf(',');
          cleanup();
          resolve({
            mimeType: 'image/jpeg',
            data: comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl,
            previewUrl: dataUrl,
            width: w,
            height: h
          });
        } catch (err) {
          cleanup();
          reject(err);
        }
      };
      img.src = objectUrl;
    });
  }

  function extractCandidateText(json) {
    const cands = json && Array.isArray(json.candidates) ? json.candidates : [];
    const parts = cands[0] && cands[0].content && Array.isArray(cands[0].content.parts)
      ? cands[0].content.parts
      : [];
    const nonThoughtParts = parts.filter(p => typeof p.text === 'string' && !p.thought);
    const chosenParts = nonThoughtParts.length > 0 ? nonThoughtParts : parts;
    const text = chosenParts.map(p => (typeof p.text === 'string' ? p.text : '')).join('\n').trim();
    if (!text) {
      const reason = cands[0] && cands[0].finishReason ? cands[0].finishReason : 'empty response';
      throw new Error(`Gemini returned no text (${reason}).`);
    }
    return text;
  }

  function supportsZeroThinking(modelId) {
    const id = String(modelId || '');
    if (!/flash/i.test(id)) return false;
    const v = parseModelVersion(id);
    return v.major > 2 || (v.major === 2 && v.minor >= 5);
  }

  function preparePayloadForModel(payload, modelId, disableThinking) {
    const cloned = Object.assign({}, payload || {});
    const gen = Object.assign({}, cloned.generationConfig || {});
    const attached = Boolean(disableThinking && supportsZeroThinking(modelId));
    if (attached) {
      gen.thinkingConfig = { thinkingBudget: 0 };
    } else if (gen.thinkingConfig) {
      delete gen.thinkingConfig;
    }
    cloned.generationConfig = gen;
    return { payload: cloned, hadThinkingConfig: attached };
  }

  function extractDeltaText(json) {
    const cands = json && Array.isArray(json.candidates) ? json.candidates : [];
    const parts = cands[0] && cands[0].content && Array.isArray(cands[0].content.parts)
      ? cands[0].content.parts
      : [];
    return parts
      .filter(p => typeof p.text === 'string' && !p.thought)
      .map(p => p.text)
      .join('');
  }

  async function callGeminiOnce(apiKey, modelId, payload, externalSignal) {
    const url = `${API_BASE}/models/${encodeURIComponent(modelId)}:generateContent`;
    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify(payload)
    }, REQUEST_TIMEOUT_MS, externalSignal);
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const errData = await res.json();
        if (errData && errData.error && errData.error.message) msg = errData.error.message;
      } catch (e) {}
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }
    const json = await res.json();
    return extractCandidateText(json);
  }

  async function callGeminiStreamOnce(apiKey, modelId, payload, onChunk, externalSignal) {
    const url = `${API_BASE}/models/${encodeURIComponent(modelId)}:streamGenerateContent?alt=sse`;
    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify(payload)
    }, REQUEST_TIMEOUT_MS, externalSignal);
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const errData = await res.json();
        if (errData && errData.error && errData.error.message) msg = errData.error.message;
      } catch (e) {}
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }
    if (!res.body || typeof res.body.getReader !== 'function') {
      const text = await callGeminiOnce(apiKey, modelId, payload, externalSignal);
      if (typeof onChunk === 'function') onChunk(text);
      return text;
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let fullText = '';

    const onAbort = () => {
      try { reader.cancel(); } catch (e) {}
    };
    if (externalSignal) {
      if (externalSignal.aborted) {
        onAbort();
        const err = new Error('Request cancelled.');
        err.name = 'AbortError';
        throw err;
      }
      externalSignal.addEventListener('abort', onAbort, { once: true });
    }

    const readWithIdleTimeout = () => new Promise((resolve, reject) => {
      let settled = false;
      const idleTimer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try { reader.cancel(); } catch (e) {}
        reject(new Error('Stream stalled. Check Wi-Fi and try again.'));
      }, STREAM_IDLE_TIMEOUT_MS);
      reader.read().then(
        (resVal) => {
          if (settled) return;
          settled = true;
          clearTimeout(idleTimer);
          resolve(resVal);
        },
        (err) => {
          if (settled) return;
          settled = true;
          clearTimeout(idleTimer);
          reject(err);
        }
      );
    });

    try {
      while (true) {
        if (externalSignal && externalSignal.aborted) {
          const err = new Error('Request cancelled.');
          err.name = 'AbortError';
          throw err;
        }
        const { value, done } = await readWithIdleTimeout();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i].trim();
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr || jsonStr === '[DONE]') continue;
          try {
            const parsed = JSON.parse(jsonStr);
            const delta = extractDeltaText(parsed);
            if (delta) {
              fullText += delta;
              if (typeof onChunk === 'function') onChunk(fullText);
            }
          } catch (e) {}
        }
      }
    } finally {
      if (externalSignal) externalSignal.removeEventListener('abort', onAbort);
    }

    const tail = buffer.trim();
    if (tail.startsWith('data:')) {
      const jsonStr = tail.slice(5).trim();
      if (jsonStr && jsonStr !== '[DONE]') {
        try {
          const parsed = JSON.parse(jsonStr);
          const delta = extractDeltaText(parsed);
          if (delta) {
            fullText += delta;
            if (typeof onChunk === 'function') onChunk(fullText);
          }
        } catch (e) {}
      }
    }

    if (!fullText.trim()) {
      throw new Error('Gemini returned an empty streamed response.');
    }
    return fullText.trim();
  }

  async function runAttempt(apiKey, modelId, basePayload, disableThinking, onChunk, externalSignal) {
    const prep = preparePayloadForModel(basePayload, modelId, disableThinking);
    const exec = typeof onChunk === 'function'
      ? (p) => callGeminiStreamOnce(apiKey, modelId, p, onChunk, externalSignal)
      : (p) => callGeminiOnce(apiKey, modelId, p, externalSignal);
    try {
      return await exec(prep.payload);
    } catch (err) {
      if (err && err.status === 400 && prep.hadThinkingConfig) {
        const plain = preparePayloadForModel(basePayload, modelId, false);
        return await exec(plain.payload);
      }
      throw err;
    }
  }

  async function callGemini(cfgInput, payload, opts) {
    const cfg = cfgInput && cfgInput.apiKey ? Object.assign({}, cfgInput) : loadConfig();
    if (!isConfigured(cfg)) {
      throw new Error('Add a free Gemini API key in Settings & Sync first.');
    }
    const disableThinking = Boolean(opts && opts.disableThinking);
    const onChunk = opts && typeof opts.onChunk === 'function' ? opts.onChunk : null;
    const signal = opts && opts.signal ? opts.signal : null;

    let model = cfg.model;
    let fallback = cfg.fallbackModel;
    if (!model) {
      const models = await listModels(cfg.apiKey, signal);
      const picked = pickBestFlashModels(models);
      model = picked.primary;
      fallback = picked.fallback;
      saveConfig({ apiKey: cfg.apiKey, model, fallbackModel: fallback, availableModels: models });
    }
    if (!model) throw new Error('No compatible Gemini model found for this key.');

    try {
      const text = await runAttempt(cfg.apiKey, model, payload, disableThinking, onChunk, signal);
      return { text, modelUsed: model };
    } catch (err) {
      if (err && err.name === 'AbortError') throw err;
      const status = err && err.status;
      if (status === 404) {
        const models = await listModels(cfg.apiKey, signal);
        const picked = pickBestFlashModels(models);
        const retryModel = picked.primary && picked.primary !== model ? picked.primary : picked.fallback;
        if (retryModel) {
          saveConfig({ apiKey: cfg.apiKey, model: retryModel, fallbackModel: picked.fallback, availableModels: models });
          const text = await runAttempt(cfg.apiKey, retryModel, payload, disableThinking, onChunk, signal);
          return { text, modelUsed: retryModel };
        }
      } else if (status === 429 || status === 503) {
        let fb = fallback && fallback !== model ? fallback : '';
        if (!fb) {
          try {
            const models = await listModels(cfg.apiKey, signal);
            const picked = pickBestFlashModels(models);
            const candidate = picked.fallback && picked.fallback !== model ? picked.fallback : (picked.primary && picked.primary !== model ? picked.primary : '');
            if (candidate) {
              fb = candidate;
              saveConfig({ apiKey: cfg.apiKey, model, fallbackModel: candidate, availableModels: models });
            }
          } catch (e) {}
        }
        if (fb) {
          const text = await runAttempt(cfg.apiKey, fb, payload, disableThinking, onChunk, signal);
          return { text, modelUsed: fb };
        }
      }
      throw err;
    }
  }

  function matchEnum(val, validList, fallback) {
    const s = String(val || '').trim().toLowerCase();
    for (let i = 0; i < validList.length; i++) {
      if (validList[i].toLowerCase() === s) return validList[i];
    }
    if (validList === VALID_ROASTS) {
      if (s.includes('med') && s.includes('dark')) return 'Med-Dark';
      if (s.includes('light')) return 'Light';
      if (s.includes('dark')) return 'Dark';
      if (s.includes('med')) return 'Med';
    }
    if (validList === VALID_PROCESSES) {
      if (s.includes('honey') || s.includes('pulped')) return 'Honey';
      if (s.includes('natural') || s.includes('dry')) return 'Natural';
      if (s.includes('washed') || s.includes('wet')) return 'Washed';
      if (s.includes('blend')) return 'Blend';
    }
    if (validList === VALID_DENSITIES) {
      if (s.includes('high') || s.includes('shb') || s.includes('alt')) return 'High-Alt';
      return 'Standard';
    }
    return fallback;
  }

  function sanitizeBagResult(raw, defaultDose) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const dose = Number(defaultDose) || 18.0;
    const roast = matchEnum(r.roast, VALID_ROASTS, 'Med');
    const decaf = Boolean(r.decaf);
    const process = matchEnum(r.process, VALID_PROCESSES, 'Washed');
    const density = matchEnum(r.density, VALID_DENSITIES, 'Standard');
    const temp = matchEnum(r.temp, VALID_TEMPS, roast === 'Light' ? 'High' : (decaf ? 'Low' : 'Med'));
    const strength = clamp(Math.round(Number.isFinite(Number(r.strength)) && r.strength !== '' && r.strength != null ? Number(r.strength) : (roast === 'Light' && !decaf ? 2 : 3)), 1, 3);
    const grind = clamp(Math.round(Number.isFinite(Number(r.grind)) && r.grind !== '' && r.grind != null ? Number(r.grind) : (decaf ? 8 : (roast === 'Light' ? 8 : 11))), 1, 25);

    const defYMin = decaf ? 28 : (strength === 2 ? 45 : 36);
    const defYMax = decaf ? 32 : (strength === 2 ? 50 : 38);
    const yMin = clamp(Math.round(Number(r.targetYieldMin) || defYMin), 15, 70);
    const yMax = clamp(Math.round(Number(r.targetYieldMax) || Math.max(yMin, defYMax)), yMin, 70);

    const defTMin = decaf ? 22 : (roast === 'Light' ? 28 : 26);
    const defTMax = decaf ? 26 : (roast === 'Light' ? 30 : 29);
    const tMin = clamp(Math.round(Number(r.targetTimeMin) || defTMin), 12, 55);
    const tMax = clamp(Math.round(Number(r.targetTimeMax) || Math.max(tMin, defTMax)), tMin, 55);

    const roastDateRaw = String(r.roastDate || '').trim();
    const roastDate = /^\d{4}-\d{2}-\d{2}$/.test(roastDateRaw) ? roastDateRaw : '';

    const tastingNotes = stripEmDashes(r.tastingNotes || '').trim();
    const dialNote = stripEmDashes(r.notes || '').trim();
    const rationale = stripEmDashes(r.rationale || '').trim();
    const combinedNotes = [
      tastingNotes ? `Notes: ${tastingNotes}.` : '',
      dialNote
    ].filter(Boolean).join(' ');

    return {
      name: stripEmDashes(r.name || '').trim().slice(0, 64),
      subtitle: stripEmDashes(r.subtitle || '').trim().slice(0, 64),
      roast,
      decaf,
      process,
      density,
      roastDate,
      grind,
      temp,
      strength,
      dose,
      targetYieldMin: yMin,
      targetYieldMax: yMax,
      targetTimeMin: tMin,
      targetTimeMax: tMax,
      manualStop: typeof r.manualStop === 'boolean' ? r.manualStop : decaf,
      tastingNotes,
      notes: combinedNotes,
      rationale
    };
  }

  function formatBeanContextList(beans) {
    const list = Array.isArray(beans) ? beans : [];
    const dialed = list.filter(b => b.lastShot && b.lastShot.verdict >= 4);
    const src = dialed.length > 0 ? dialed : list.slice(0, 5);
    if (src.length === 0) return 'None yet.';
    return src.map(b => {
      const ls = b.lastShot;
      const shotPart = ls ? `last ${ls.yieldG}g/${ls.timeS}s verdict ${ls.verdict}/5` : 'no shot yet';
      return `- ${b.name} (${b.subtitle || 'no origin'}, ${b.roast}${b.decaf ? ' Decaf' : ''}, ${b.process}): dial ${b.grind}, ${b.temp} temp, strength ${b.strength}, ${shotPart}`;
    }).join('\n');
  }

  function parseJsonBlock(text) {
    const cleaned = String(text || '').trim();
    try { return JSON.parse(cleaned); } catch (e) {}
    const fence = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence) {
      try { return JSON.parse(fence[1].trim()); } catch (e) {}
    }
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error('Could not parse JSON from Gemini response.');
  }

  async function scanCoffeeBag(cfg, images, existingBeans, defaultDose) {
    const imgs = Array.isArray(images) ? images.slice(0, 2) : [];
    if (imgs.length === 0) throw new Error('Add at least one photo of the coffee bag.');

    const dose = Number(defaultDose) || 18.0;
    const prompt = [
      'You are reading photos of a specialty coffee bag (front and optional back label) for a home espresso hobbyist using a Ninja Luxe Cafe Essential (ES501).',
      `Today: ${localTodayIso()} (use this to resolve year if a roast stamp shows MM/DD only).`,
      'ES501 rules:',
      '- grind: integer 1 to 25 (lower number = finer grind).',
      '- temp: "Low", "Med", or "High" (Low for decaf/dark/woody-prone; Med for medium; High for dense light roasts).',
      '- strength: 3 = Highest (~1:2 tightest ratio, ~36g out for 18g dose), 2 = Middle (~1:2.5 ratio, ~45-51g out, good for light roasts), 1 = Lowest (lungo).',
      '- Timing convention: targetTimeMin/Max are measured from FIRST DROP in the cup (post-pre-infusion, NOT total pump time; ES501 pre-infusion adds ~6-8s before first drop).',
      `- Default dose is ${dose.toFixed(1)} g.`,
      '- Calibrate your starting dial against this user\'s dialed-in coffees:',
      formatBeanContextList(existingBeans),
      '',
      'Extract bag details and propose an ES501 starting recipe. Return ONLY valid JSON (no markdown, no em dashes) with these exact keys:',
      '{',
      '  "name": "Roaster - Coffee Name",',
      '  "subtitle": "Origin / process or short tag",',
      '  "roast": "Light" | "Med" | "Med-Dark" | "Dark",',
      '  "decaf": boolean,',
      '  "process": "Washed" | "Natural" | "Honey" | "Blend",',
      '  "density": "Standard" | "High-Alt",',
      '  "roastDate": "YYYY-MM-DD" or "",',
      '  "tastingNotes": "short comma-separated notes from the bag",',
      '  "grind": integer 1-25,',
      '  "temp": "Low" | "Med" | "High",',
      '  "strength": 1 | 2 | 3,',
      '  "targetYieldMin": integer,',
      '  "targetYieldMax": integer,',
      '  "targetTimeMin": integer,',
      '  "targetTimeMax": integer,',
      '  "manualStop": boolean,',
      '  "notes": "1 concise dial-in tip tailored to this bean and ES501",',
      '  "rationale": "1 short sentence explaining why these starting settings fit"',
      '}',
      'If a roast date is not clearly visible, use "". If altitude >= 1500m or washed Ethiopian/Kenyan/high-grown Central American, set density to "High-Alt".'
    ].join('\n');

    const parts = [{ text: prompt }];
    imgs.forEach(img => {
      parts.push({
        inline_data: {
          mime_type: img.mimeType || 'image/jpeg',
          data: img.data
        }
      });
    });

    const payload = {
      contents: [{ role: 'user', parts }],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.2,
        maxOutputTokens: 1000
      }
    };

    const res = await callGemini(cfg, payload, { disableThinking: true });
    const parsed = parseJsonBlock(res.text);
    const bag = sanitizeBagResult(parsed, dose);
    return { bag, modelUsed: res.modelUsed };
  }

  function sanitizeSuggestion(raw, existingBean) {
    if (!raw || typeof raw !== 'object') return null;
    const out = {};
    if (raw.grind != null && Number.isFinite(Number(raw.grind))) {
      out.grind = clamp(Math.round(Number(raw.grind)), 1, 25);
    }
    if (raw.dose != null && Number.isFinite(Number(raw.dose))) {
      out.dose = clamp(Math.round(Number(raw.dose) * 2) / 2, 14, 24);
    }
    if (raw.temp != null) {
      const t = matchEnum(raw.temp, VALID_TEMPS, '');
      if (t) out.temp = t;
    }
    if (raw.strength != null && Number.isFinite(Number(raw.strength))) {
      out.strength = clamp(Math.round(Number(raw.strength)), 1, 3);
    }
    const baseYMin = existingBean && Number.isFinite(Number(existingBean.targetYieldMin)) ? Number(existingBean.targetYieldMin) : 15;
    const baseYMax = existingBean && Number.isFinite(Number(existingBean.targetYieldMax)) ? Number(existingBean.targetYieldMax) : baseYMin;
    const hasYMin = raw.targetYieldMin != null && Number.isFinite(Number(raw.targetYieldMin));
    const hasYMax = raw.targetYieldMax != null && Number.isFinite(Number(raw.targetYieldMax));
    if (hasYMin || hasYMax) {
      let yMin = hasYMin ? clamp(Math.round(Number(raw.targetYieldMin)), 15, 70) : baseYMin;
      let yMax = hasYMax ? clamp(Math.round(Number(raw.targetYieldMax)), 15, 70) : (hasYMin ? yMin : baseYMax);
      if (hasYMax && !hasYMin && yMax < yMin) yMin = yMax;
      if (hasYMin && !hasYMax && yMin > yMax) yMax = yMin;
      if (yMax < yMin) yMax = yMin;
      out.targetYieldMin = yMin;
      out.targetYieldMax = yMax;
    }

    const baseTMin = existingBean && Number.isFinite(Number(existingBean.targetTimeMin)) ? Number(existingBean.targetTimeMin) : 12;
    const baseTMax = existingBean && Number.isFinite(Number(existingBean.targetTimeMax)) ? Number(existingBean.targetTimeMax) : baseTMin;
    const hasTMin = raw.targetTimeMin != null && Number.isFinite(Number(raw.targetTimeMin));
    const hasTMax = raw.targetTimeMax != null && Number.isFinite(Number(raw.targetTimeMax));
    if (hasTMin || hasTMax) {
      let tMin = hasTMin ? clamp(Math.round(Number(raw.targetTimeMin)), 12, 55) : baseTMin;
      let tMax = hasTMax ? clamp(Math.round(Number(raw.targetTimeMax)), 12, 55) : (hasTMin ? tMin : baseTMax);
      if (hasTMax && !hasTMin && tMax < tMin) tMin = tMax;
      if (hasTMin && !hasTMax && tMin > tMax) tMax = tMin;
      if (tMax < tMin) tMax = tMin;
      out.targetTimeMin = tMin;
      out.targetTimeMax = tMax;
    }

    if (typeof raw.manualStop === 'boolean') {
      out.manualStop = raw.manualStop;
    }
    if (raw.noteAppend) {
      out.noteAppend = stripEmDashes(raw.noteAppend).trim().slice(0, 140);
    }
    if (raw.summary) {
      out.summary = stripEmDashes(raw.summary).trim().slice(0, 120);
    }
    const hasRecipeChange = out.grind != null || out.dose != null || out.temp != null || out.strength != null
      || out.targetYieldMin != null || out.targetTimeMin != null || typeof out.manualStop === 'boolean';
    return hasRecipeChange ? out : null;
  }

  function parseRecipeSuggestion(rawText, existingBean) {
    const src = String(rawText || '');
    const regex = /```recipe\s*([\s\S]*?)```/i;
    const match = src.match(regex);
    if (!match) {
      return { text: stripEmDashes(src).trim(), suggestion: null };
    }
    let suggestion = null;
    try {
      const parsed = JSON.parse(match[1].trim());
      suggestion = sanitizeSuggestion(parsed, existingBean);
    } catch (e) {
      suggestion = null;
    }
    const cleanedText = stripEmDashes(src.replace(regex, '')).trim();
    return { text: cleanedText, suggestion };
  }

  function buildTroubleshootSystemPrompt(context) {
    const ctx = context || {};
    const bean = ctx.selectedBean || null;
    const allBeans = Array.isArray(ctx.allBeans) ? ctx.allBeans : [];
    const shots = Array.isArray(ctx.shots) ? ctx.shots : [];
    const pendingShot = ctx.pendingShot || null;
    const dose = Number(ctx.defaultDose) || 18.0;

    const D = global.EspressoData;
    const fmtShotStats = (s) => {
      const d = Number(s.dose || dose);
      const ratio = D && D.calcRatio ? D.calcRatio(s.yieldG, d) : `1:${(Number(s.yieldG) / d).toFixed(1)}`;
      const flow = D && D.calcFlowRate ? D.calcFlowRate(s.yieldG, s.timeS) : (Number(s.timeS) > 0 ? Math.round((Number(s.yieldG) / Number(s.timeS)) * 100) / 100 : null);
      return `${d.toFixed(1)}g in -> ${s.yieldG}g (${ratio}) in ${s.timeS}s post-drip${flow != null ? ` (${flow.toFixed(2)} g/s)` : ''}`;
    };

    const lines = [
      'You are an expert, concise barista coach helping a knowledgeable home espresso hobbyist troubleshoot on a Ninja Luxe Cafe Essential (ES501).',
      `Today: ${localTodayIso()}`,
      'Rules:',
      '- Never use em dashes. Use hyphens or rephrase.',
      '- Skip beginner fluff. Be specific, practical, and calibrated to ES501 mechanics:',
      '  * grind dial: 1-25 (lower = finer)',
      '  * temp: Low, Med, or High',
      '  * strength: 3 = Highest (~1:2 tightest), 2 = Middle (~1:2.5), 1 = Lowest (lungo)',
      '  * manual stop on scale is encouraged for decaf or avoiding woody tail-end bitterness.',
      '- CRITICAL TIMING CONVENTION: `timeS` and target time ranges are measured from FIRST DROP in the cup (post-pre-infusion, NOT total pump time; ES501 pre-infusion adds ~6-8s before first drop). Flow rate (yieldG / timeS) is post-drip liquid flow in g/s.',
      `- Default dose is ${dose.toFixed(1)} g.`,
      '- Keep replies crisp (2-4 short sentences or up to 3 compact bullets).',
      ''
    ];

    if (bean) {
      const storage = D && D.beanStorageMode ? D.beanStorageMode(bean) : (bean.frozen ? 'thawed' : 'fresh');
      const effAge = D && D.effectiveAge ? `${D.effectiveAge(bean)}d effective` : 'unknown';
      const isSameShot = (a, b) => Boolean(a && b && (
        (a.id && b.id && a.id === b.id) ||
        (a.at === b.at && Number(a.grind) === Number(b.grind) && Number(a.yieldG) === Number(b.yieldG) && Number(a.timeS) === Number(b.timeS))
      ));
      const beanShots = shots
        .filter(s => s.beanId === bean.id && !isSameShot(s, pendingShot))
        .slice(0, 8);
      lines.push(`ACTIVE BEAN: ${bean.name} (${bean.subtitle || 'no origin'})`);
      lines.push(`Profile: roast=${bean.roast}, decaf=${Boolean(bean.decaf)}, process=${bean.process}, density=${bean.density}, storage=${storage}, age=${effAge}, roastDate=${bean.roastDate || 'unknown'}, thawedDate=${bean.thawedDate || 'n/a'}, restedBeforeFreeze=${bean.restedBeforeFreeze != null ? bean.restedBeforeFreeze + 'd' : 'n/a'}`);
      lines.push(`Current target: dial=${bean.grind}, temp=${bean.temp}, strength=${bean.strength}, dose=${bean.dose || dose}g, yield=${bean.targetYieldMin}-${bean.targetYieldMax}g, firstDropTime=${bean.targetTimeMin}-${bean.targetTimeMax}s, manualStop=${Boolean(bean.manualStop)}`);
      if (bean.notes) lines.push(`Notes: ${bean.notes}`);
      if (pendingShot) {
        lines.push(`JUST-LOGGED SHOT: dial=${pendingShot.grind}, temp=${pendingShot.temp}, strength=${pendingShot.strength}, ${fmtShotStats(pendingShot)}, tasteLevel=${pendingShot.tasteLevel}/5 (1=very sour, 3=balanced, 5=very bitter), verdict=${pendingShot.verdict}/5, tags=[${(pendingShot.tags || []).join(', ')}]`);
      }
      if (beanShots.length > 0) {
        lines.push('Recent shot history (newest first):');
        beanShots.forEach(s => {
          lines.push(`- ${s.at}: dial ${s.grind}, ${s.temp}, str ${s.strength}, ${fmtShotStats(s)}, taste ${s.tasteLevel}/5, verdict ${s.verdict}/5${s.tags && s.tags.length ? ' [' + s.tags.join(',') + ']' : ''} | ${s.advice || ''}`);
        });
      }
      lines.push('');
      lines.push('Only when recommending concrete recipe changes for the active bean, append ONE fenced ```recipe block at the very end with JSON containing only the keys you want to change (valid keys: grind, dose, temp, strength, targetYieldMin, targetYieldMax, targetTimeMin, targetTimeMax, manualStop, noteAppend, summary). dose must be 14-24 in 0.5g steps. Example:');
      lines.push('```recipe');
      lines.push('{"grind":9,"temp":"Low","manualStop":true,"targetYieldMin":30,"targetYieldMax":32,"summary":"Dial 9, Low temp, stop at 30-32 g"}');
      lines.push('```');
    } else {
      lines.push('MODE: General / all beans');
      lines.push('Coffee lineup:');
      lines.push(formatBeanContextList(allBeans));
      const recent = shots.slice(0, 10);
      if (recent.length > 0) {
        lines.push('Recent shots (newest first):');
        recent.forEach(s => {
          lines.push(`- ${s.at} ${s.beanName}: dial ${s.grind}, ${s.temp}, str ${s.strength}, ${fmtShotStats(s)}, taste ${s.tasteLevel}/5, verdict ${s.verdict}/5`);
        });
      }
    }

    return lines.join('\n');
  }

  async function askBarista(cfg, chatHistory, userMessage, context, onChunk, externalSignal) {
    const history = Array.isArray(chatHistory) ? chatHistory.slice(-10) : [];
    const contents = [];
    history.forEach(m => {
      if (!m || !m.text) return;
      contents.push({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: String(m.text) }]
      });
    });
    contents.push({
      role: 'user',
      parts: [{ text: String(userMessage || '').trim() }]
    });

    const payload = {
      system_instruction: {
        parts: [{ text: buildTroubleshootSystemPrompt(context) }]
      },
      contents,
      generationConfig: {
        temperature: 0.45,
        maxOutputTokens: 800
      }
    };

    const res = await callGemini(cfg, payload, { disableThinking: true, onChunk, signal: externalSignal });
    const parsed = parseRecipeSuggestion(res.text, context && context.selectedBean);
    return {
      text: parsed.text,
      suggestion: parsed.suggestion,
      modelUsed: res.modelUsed
    };
  }

  global.EspressoAI = {
    AI_CONFIG_KEY,
    loadConfig,
    saveConfig,
    isConfigured,
    listModels,
    pickBestFlashModels,
    supportsZeroThinking,
    testApiKey,
    compressImageFile,
    callGemini,
    sanitizeBagResult,
    scanCoffeeBag,
    parseRecipeSuggestion,
    askBarista
  };
})(window);
