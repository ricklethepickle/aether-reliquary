(() => {
  'use strict';

  const NS = (window.AetherReliquary = window.AetherReliquary || {});
  const { ELEMENTS, CREATURE_MAP, getCreatureSpritePath, renderUiIcon, renderElementIcon, renderIconGlyph } = NS.Data;
  const { STATUS_TYPES } = NS.BattleEngine;

  // ========================================================================
  // COMBAT ANIMATION, VFX LAYER, POPUPS, BANNERS & EVENT PLAYBACK ENGINE
  // Extracted from js/app.js in Milestone 14A (file://-compatible IIFE)
  // ========================================================================

  const $ = (id) => document.getElementById(id);
  const popupStaggerTracker = new Map(); // unitId -> { count, lastTs }

  const noop = () => {};
  const _hooks = {
    getState: () => ({ speedMult: 1, battleSession: null, battleRunToken: 0, selectedEnemyTargetId: null }),
    setSelectedEnemyTargetId: noop,
    SoundFX: null,
    sleep: null,
    fmtNum: (n) => Math.floor(Number(n) || 0).toLocaleString(),
    triggerHaptic: noop,
    setBattleTicker: noop,
    appendBattleLog: noop,
    refreshAllUnitVisuals: noop,
    renderTurnOrderBar: noop,
    renderBattleArenaFull: noop,
    syncWorldBossFlankSlots: null,
  };

  function init(hooks = {}) {
    if (!hooks || typeof hooks !== 'object') return;
    Object.assign(_hooks, hooks);
  }

  function getState() {
    return _hooks.getState ? _hooks.getState() : {};
  }

  function getSpeedMult() {
    return Math.max(0.25, Number(getState()?.speedMult) || 1);
  }

  function prefersReducedMotion() {
    try {
      return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch {
      return false;
    }
  }

  function waitScaled(ms) {
    if (typeof _hooks.sleep === 'function') return _hooks.sleep(ms);
    return new Promise((resolve) => setTimeout(resolve, ms / getSpeedMult()));
  }

  function playSfx(method, ...args) {
    const sfx = _hooks.SoundFX;
    if (sfx && typeof sfx[method] === 'function') {
      sfx[method](...args);
    }
  }

  const POPUP_LANE_JITTER_X = [0, -16, 16, -24, 24];

  function resetPopupStagger() {
    popupStaggerTracker.clear();
  }

  function allocatePopupSlot(unitId, holdMs = 520) {
    const now = performance.now();
    const prev = popupStaggerTracker.get(unitId) || [];
    const active = prev.filter((entry) => entry.expiresAt > now);
    const used = new Set(active.map((entry) => entry.slot));
    let slot = 0;
    while (used.has(slot) && slot < 5) slot += 1;
    if (slot >= 5) slot = active.length % 5;
    active.push({ slot, expiresAt: now + Math.max(180, holdMs) });
    popupStaggerTracker.set(unitId, active);
    const baseJitter = POPUP_LANE_JITTER_X[slot % POPUP_LANE_JITTER_X.length];
    const microJitter = Math.round((Math.random() - 0.5) * 8);
    return {
      slot,
      offsetY: -slot * 22,
      jitterX: baseJitter + microJitter,
    };
  }

  // ========================================================================
  // POOLED 60FPS ADDITIVE <canvas> VFX ENGINE (Milestone 15A)
  // Zero per-frame allocations • DPR capped at 2 • 0% idle CPU when inactive
  // ========================================================================

  const VFX_PALETTES = {
    fire:     { primary: '#ff6e40', secondary: '#fbbf24', core: '#fffbeb', glow: '#ef4444' },
    water:    { primary: '#38bdf8', secondary: '#22d3ee', core: '#f0f9ff', glow: '#0284c7' },
    nature:   { primary: '#4ade80', secondary: '#a3e635', core: '#f7fee7', glow: '#16a34a' },
    electric: { primary: '#facc15', secondary: '#38bdf8', core: '#fefce8', glow: '#eab308' },
    light:    { primary: '#fde047', secondary: '#fef08a', core: '#ffffff', glow: '#f59e0b' },
    shadow:   { primary: '#c084fc', secondary: '#e879f9', core: '#faf5ff', glow: '#7e22ce' },
  };

  function getVfxPalette(element) {
    if (element && VFX_PALETTES[element]) return VFX_PALETTES[element];
    if (typeof element === 'string' && element.startsWith('#')) {
      return { primary: element, secondary: element, core: '#ffffff', glow: element };
    }
    return VFX_PALETTES.light;
  }

  const PARTICLE_POOL_SIZE = 500;
  const SLASH_POOL_SIZE = 24;
  const RING_POOL_SIZE = 16;
  const RIBBON_POOL_SIZE = 24;
  const BEAM_POOL_SIZE = 8;

  const _particles = Array.from({ length: PARTICLE_POOL_SIZE }, () => ({
    active: false,
    x: 0, y: 0, vx: 0, vy: 0, ax: 0, ay: 0,
    drag: 0.94, size: 3, endSize: 0.5,
    life: 0, maxLife: 0.35,
    color: '#fbbf24', core: '#ffffff',
    shape: 0, // 0=spark dot, 1=velocity streak, 2=rising diamond mote, 3=4-point star
  }));
  let _pCursor = 0;

  const _slashes = Array.from({ length: SLASH_POOL_SIZE }, () => ({
    active: false,
    x: 0, y: 0, radius: 46,
    startAngle: -1.1, sweep: 2.2, rotation: 0,
    width: 10, life: 0, maxLife: 0.22,
    color: '#ff6e40', core: '#ffffff', flip: 1,
  }));
  let _sCursor = 0;

  const _rings = Array.from({ length: RING_POOL_SIZE }, () => ({
    active: false,
    x: 0, y: 0, startR: 10, endR: 80,
    scaleY: 1,
    width: 4, life: 0, maxLife: 0.32,
    color: '#fbbf24', core: '#ffffff', dashed: false,
  }));
  let _rCursor = 0;

  const SCORCH_POOL_SIZE = 18;
  const _scorches = Array.from({ length: SCORCH_POOL_SIZE }, () => ({
    active: false,
    x: 0, y: 0, radius: 52, scaleY: 0.34,
    life: 0, maxLife: 1.0,
    darkAlpha: 0.54, tintColor: '', tintAlpha: 0,
  }));
  let _scCursor = 0;

  const _ribbons = Array.from({ length: RIBBON_POOL_SIZE }, () => ({
    active: false,
    fromX: 0, fromY: 0, toX: 0, toY: 0,
    x: 0, y: 0, prevX: 0, prevY: 0,
    life: 0, maxLife: 0.18, width: 8,
    color: '#ff6e40', secondary: '#fbbf24', core: '#ffffff',
    jagged: false, emitAcc: 0, onImpact: null,
  }));
  let _rbCursor = 0;

  const _beams = Array.from({ length: BEAM_POOL_SIZE }, () => ({
    active: false,
    fromX: 0, fromY: 0, toX: 0, toY: 0,
    width: 24, life: 0, maxLife: 0.32,
    color: '#38bdf8', secondary: '#bae6fd', core: '#ffffff',
  }));
  let _bCursor = 0;

  let _canvas = null;
  let _ctx = null;
  let _canvasW = 0;
  let _canvasH = 0;
  let _canvasDpr = 1;
  let _resizeObserver = null;
  let _viewportListenersBound = false;
  let _coordRefreshRaf = 0;
  let _arenaShakeAnim = null;
  let _rafId = 0;
  let _lastFrameTs = 0;
  let _hitStopTimer = 0;

  // Cached 12-slot unit & team anchor coordinates inside #battle-arena
  // Populated once on battle start and refreshed on resize / orientationchange / flank add change
  const _slotCoordCache = {
    valid: false,
    arenaW: 0,
    arenaH: 0,
    units: new Map(), // unitId -> { x, y, width, height }
    teamCenters: { A: null, B: null }, // team -> { x, y, width, height }
  };

  function invalidateSlotCoordCache() {
    _slotCoordCache.valid = false;
  }

  function scheduleSlotCoordRefresh() {
    _slotCoordCache.valid = false;
    if (_coordRefreshRaf) return;
    _coordRefreshRaf = requestAnimationFrame(() => {
      _coordRefreshRaf = 0;
      syncCanvasSize();
      cacheBattleSlotCoords();
    });
  }

  function bindViewportResizeListeners() {
    if (_viewportListenersBound || typeof window === 'undefined') return;
    _viewportListenersBound = true;
    window.addEventListener('resize', scheduleSlotCoordRefresh, { passive: true });
    window.addEventListener('orientationchange', () => {
      invalidateSlotCoordCache();
      // iOS WebKit settles visual viewport geometry 1-2 frames after orientationchange
      setTimeout(scheduleSlotCoordRefresh, 120);
    }, { passive: true });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', scheduleSlotCoordRefresh, { passive: true });
    }
  }

  function cacheBattleSlotCoords() {
    const arena = $('battle-arena');
    if (!arena) return false;
    const arenaRect = arena.getBoundingClientRect();
    if (arenaRect.width <= 0 || arenaRect.height <= 0) {
      _slotCoordCache.valid = false;
      return false;
    }

    const scaleX = arena.clientWidth > 0 ? (arenaRect.width / arena.clientWidth) : 1;
    const scaleY = arena.clientHeight > 0 ? (arenaRect.height / arena.clientHeight) : 1;

    const prevUnits = new Map(_slotCoordCache.units);
    _slotCoordCache.arenaW = arena.clientWidth || (arenaRect.width / scaleX);
    _slotCoordCache.arenaH = arena.clientHeight || (arenaRect.height / scaleY);
    _slotCoordCache.units.clear();

    const pGrid = $('player-grid');
    const eGrid = $('enemy-grid');
    if (pGrid) {
      const r = pGrid.getBoundingClientRect();
      _slotCoordCache.teamCenters.A = r.width > 0
        ? {
            x: (r.left + r.width / 2 - arenaRect.left) / scaleX,
            y: (r.top + r.height / 2 - arenaRect.top) / scaleY,
            width: r.width / scaleX,
            height: r.height / scaleY,
          }
        : null;
    } else {
      _slotCoordCache.teamCenters.A = null;
    }
    if (eGrid) {
      const r = eGrid.getBoundingClientRect();
      _slotCoordCache.teamCenters.B = r.width > 0
        ? {
            x: (r.left + r.width / 2 - arenaRect.left) / scaleX,
            y: (r.top + r.height / 2 - arenaRect.top) / scaleY,
            width: r.width / scaleX,
            height: r.height / scaleY,
          }
        : null;
    } else {
      _slotCoordCache.teamCenters.B = null;
    }

    // Single batched layout read pass across all active unit tiles
    const tiles = arena.querySelectorAll('#player-grid .unit-tile[data-unit-id], #enemy-grid .unit-tile[data-unit-id]');
    for (let i = 0; i < tiles.length; i++) {
      const tile = tiles[i];
      const uid = tile.dataset.unitId;
      if (!uid) continue;
      // If a unit is mid-dash during a resize, preserve its settled anchor instead of recording its dashed offset
      if (tile.classList.contains('is-dashing') && prevUnits.has(uid)) {
        _slotCoordCache.units.set(uid, prevUnits.get(uid));
        continue;
      }
      const anchorEl = $(`dash-rig-${uid}`) || $(`sprite-wrap-${uid}`) || tile;
      const rect = anchorEl.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        _slotCoordCache.units.set(uid, {
          x: (rect.left + rect.width / 2 - arenaRect.left) / scaleX,
          y: (rect.top + rect.height / 2 - arenaRect.top) / scaleY,
          width: rect.width / scaleX,
          height: rect.height / scaleY,
        });
      }
    }

    _slotCoordCache.valid = _slotCoordCache.units.size > 0;
    return _slotCoordCache.valid;
  }

  function syncCanvasSize() {
    const arena = $('battle-arena');
    if (!arena || !_canvas || !_ctx) return false;
    const w = arena.clientWidth;
    const h = arena.clientHeight;
    if (w <= 0 || h <= 0) return false;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w !== _canvasW || h !== _canvasH || dpr !== _canvasDpr) {
      _canvasW = w;
      _canvasH = h;
      _canvasDpr = dpr;
      _canvas.width = Math.round(w * dpr);
      _canvas.height = Math.round(h * dpr);
      _ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    return true;
  }

  function ensureBattleVfxCanvas() {
    const arena = $('battle-arena');
    if (!arena) return null;
    bindViewportResizeListeners();
    let canvas = $('battle-vfx-canvas');
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.id = 'battle-vfx-canvas';
      canvas.className = 'pointer-events-none absolute inset-0';
      const banner = $('skill-banner-container');
      if (banner && banner.parentElement === arena) {
        arena.insertBefore(canvas, banner);
      } else {
        arena.appendChild(canvas);
      }
    }
    if (_canvas !== canvas) {
      _canvas = canvas;
      _ctx = canvas.getContext('2d', { alpha: true });
      _canvasW = 0;
      _canvasH = 0;
      if (!_resizeObserver && typeof ResizeObserver === 'function') {
        _resizeObserver = new ResizeObserver(() => scheduleSlotCoordRefresh());
        _resizeObserver.observe(arena);
      }
    }
    syncCanvasSize();
    return _ctx;
  }

  function allocParticle() {
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const idx = (_pCursor + i) % PARTICLE_POOL_SIZE;
      if (!_particles[idx].active) {
        _pCursor = (idx + 1) % PARTICLE_POOL_SIZE;
        return _particles[idx];
      }
    }
    const p = _particles[_pCursor];
    _pCursor = (_pCursor + 1) % PARTICLE_POOL_SIZE;
    return p;
  }

  function allocSlash() {
    for (let i = 0; i < SLASH_POOL_SIZE; i++) {
      const idx = (_sCursor + i) % SLASH_POOL_SIZE;
      if (!_slashes[idx].active) {
        _sCursor = (idx + 1) % SLASH_POOL_SIZE;
        return _slashes[idx];
      }
    }
    const s = _slashes[_sCursor];
    _sCursor = (_sCursor + 1) % SLASH_POOL_SIZE;
    return s;
  }

  function allocRing() {
    for (let i = 0; i < RING_POOL_SIZE; i++) {
      const idx = (_rCursor + i) % RING_POOL_SIZE;
      if (!_rings[idx].active) {
        _rCursor = (idx + 1) % RING_POOL_SIZE;
        return _rings[idx];
      }
    }
    const r = _rings[_rCursor];
    _rCursor = (_rCursor + 1) % RING_POOL_SIZE;
    return r;
  }

  function allocScorch() {
    for (let i = 0; i < SCORCH_POOL_SIZE; i++) {
      const idx = (_scCursor + i) % SCORCH_POOL_SIZE;
      if (!_scorches[idx].active) {
        _scCursor = (idx + 1) % SCORCH_POOL_SIZE;
        return _scorches[idx];
      }
    }
    const sc = _scorches[_scCursor];
    _scCursor = (_scCursor + 1) % SCORCH_POOL_SIZE;
    return sc;
  }

  function allocRibbon() {
    for (let i = 0; i < RIBBON_POOL_SIZE; i++) {
      const idx = (_rbCursor + i) % RIBBON_POOL_SIZE;
      if (!_ribbons[idx].active) {
        _rbCursor = (idx + 1) % RIBBON_POOL_SIZE;
        return _ribbons[idx];
      }
    }
    const rb = _ribbons[_rbCursor];
    _rbCursor = (_rbCursor + 1) % RIBBON_POOL_SIZE;
    if (rb.onImpact) {
      const cb = rb.onImpact;
      rb.onImpact = null;
      cb();
    }
    return rb;
  }

  function allocBeam() {
    for (let i = 0; i < BEAM_POOL_SIZE; i++) {
      const idx = (_bCursor + i) % BEAM_POOL_SIZE;
      if (!_beams[idx].active) {
        _bCursor = (idx + 1) % BEAM_POOL_SIZE;
        return _beams[idx];
      }
    }
    const b = _beams[_bCursor];
    _bCursor = (_bCursor + 1) % BEAM_POOL_SIZE;
    return b;
  }

  function wakeCanvasLoop() {
    if (_rafId) return;
    if (!ensureBattleVfxCanvas()) return;
    _lastFrameTs = performance.now();
    _rafId = requestAnimationFrame(tickCanvas);
  }

  function clearHitStop() {
    if (_hitStopTimer) {
      clearTimeout(_hitStopTimer);
      _hitStopTimer = 0;
    }
    const stage = $('battle-stage');
    if (stage) stage.classList.remove('is-hitstop');
  }

  function triggerHitStop(durationMs = 40) {
    const stage = $('battle-stage');
    if (!stage || prefersReducedMotion()) return Promise.resolve();
    const speed = getSpeedMult();
    // Bypass hit-stop at 3x Turbo and scale down at 2x so fast-forward & Auto-Battle stay snappy
    if (speed >= 3) return Promise.resolve();
    const scaled = speed >= 2
      ? Math.max(16, Math.round(durationMs * 0.45))
      : Math.max(20, Math.min(80, Math.round(durationMs)));
    stage.classList.add('is-hitstop');
    if (_hitStopTimer) clearTimeout(_hitStopTimer);
    return new Promise((resolve) => {
      _hitStopTimer = setTimeout(() => {
        _hitStopTimer = 0;
        stage.classList.remove('is-hitstop');
        resolve();
      }, scaled);
    });
  }

  const _activeDashResets = new Set();

  function resetActiveDashes() {
    const resets = Array.from(_activeDashResets);
    _activeDashResets.clear();
    for (const fn of resets) {
      try { fn(); } catch (_) {}
    }
  }

  function clearCanvas() {
    clearHitStop();
    resetActiveDashes();
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) _particles[i].active = false;
    for (let i = 0; i < SLASH_POOL_SIZE; i++) _slashes[i].active = false;
    for (let i = 0; i < RING_POOL_SIZE; i++) _rings[i].active = false;
    for (let i = 0; i < SCORCH_POOL_SIZE; i++) _scorches[i].active = false;
    for (let i = 0; i < RIBBON_POOL_SIZE; i++) {
      const rb = _ribbons[i];
      rb.active = false;
      if (rb.onImpact) {
        const cb = rb.onImpact;
        rb.onImpact = null;
        cb();
      }
    }
    for (let i = 0; i < BEAM_POOL_SIZE; i++) _beams[i].active = false;
    if (_rafId) {
      cancelAnimationFrame(_rafId);
      _rafId = 0;
    }
    if (_ctx && _canvasW > 0 && _canvasH > 0) {
      _ctx.clearRect(0, 0, _canvasW, _canvasH);
    }
  }

  function getCanvasStats() {
    let activeParticles = 0;
    let activeSlashes = 0;
    let activeRings = 0;
    let activeRibbons = 0;
    let activeBeams = 0;
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) if (_particles[i].active) activeParticles++;
    for (let i = 0; i < SLASH_POOL_SIZE; i++) if (_slashes[i].active) activeSlashes++;
    for (let i = 0; i < RING_POOL_SIZE; i++) if (_rings[i].active) activeRings++;
    for (let i = 0; i < RIBBON_POOL_SIZE; i++) if (_ribbons[i].active) activeRibbons++;
    for (let i = 0; i < BEAM_POOL_SIZE; i++) if (_beams[i].active) activeBeams++;
    return {
      poolCapacity: PARTICLE_POOL_SIZE,
      activeParticles,
      activeSlashes,
      activeRings,
      activeRibbons,
      activeBeams,
      running: _rafId !== 0,
      width: _canvasW,
      height: _canvasH,
      dpr: _canvasDpr,
    };
  }

  function spawnTrailSpark(x, y, vx, vy, color, core, size, maxLife) {
    const p = allocParticle();
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.ax = 0;
    p.ay = 25;
    p.drag = 0.92;
    p.size = size;
    p.endSize = 0.4;
    p.life = 0;
    p.maxLife = maxLife;
    p.color = color;
    p.core = core;
    p.shape = 0;
  }

  function tickCanvas(nowTs) {
    if (!_ctx || _canvasW <= 0 || _canvasH <= 0) {
      _rafId = 0;
      return;
    }

    const dt = Math.min(0.05, Math.max(0.001, (nowTs - _lastFrameTs) / 1000));
    _lastFrameTs = nowTs;
    const ctx = _ctx;

    ctx.clearRect(0, 0, _canvasW, _canvasH);
    let alive = 0;

    // Pass 0 (source-over): Soft radial floor scorch smudges + dark flying stone debris chips
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < SCORCH_POOL_SIZE; i++) {
      const sc = _scorches[i];
      if (!sc.active) continue;
      sc.life += dt;
      if (sc.life >= sc.maxLife) {
        sc.active = false;
        continue;
      }
      alive++;
      const t = sc.life / sc.maxLife;
      const env = t < 0.08
        ? (t / 0.08)
        : t < 0.42
          ? 1
          : Math.max(0, 1 - Math.pow((t - 0.42) / 0.58, 1.35));

      ctx.save();
      ctx.translate(sc.x, sc.y);
      ctx.scale(1, sc.scaleY);

      const darkGrad = ctx.createRadialGradient(0, 0, sc.radius * 0.06, 0, 0, sc.radius);
      darkGrad.addColorStop(0, `rgba(8, 7, 6, ${(sc.darkAlpha * env).toFixed(3)})`);
      darkGrad.addColorStop(0.45, `rgba(14, 12, 10, ${(sc.darkAlpha * 0.58 * env).toFixed(3)})`);
      darkGrad.addColorStop(0.78, `rgba(18, 15, 12, ${(sc.darkAlpha * 0.18 * env).toFixed(3)})`);
      darkGrad.addColorStop(1, 'rgba(18, 15, 12, 0)');
      ctx.fillStyle = darkGrad;
      ctx.beginPath();
      ctx.arc(0, 0, sc.radius, 0, Math.PI * 2);
      ctx.fill();

      if (sc.tintColor && sc.tintAlpha > 0) {
        const tintEnv = env * Math.max(0, 1 - t * 1.15);
        if (tintEnv > 0.01) {
          ctx.globalAlpha = sc.tintAlpha * tintEnv;
          const tintGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, sc.radius * 0.62);
          tintGrad.addColorStop(0, sc.tintColor);
          tintGrad.addColorStop(0.55, sc.tintColor);
          tintGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = tintGrad;
          ctx.beginPath();
          ctx.arc(0, 0, sc.radius * 0.62, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const p = _particles[i];
      if (!p.active || p.shape !== 3) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      alive++;
      const t = p.life / p.maxLife;
      const dragPow = Math.pow(p.drag, dt * 60);
      p.vx = (p.vx + p.ax * dt) * dragPow;
      p.vy = (p.vy + p.ay * dt) * dragPow;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const size = Math.max(1.1, p.size + (p.endSize - p.size) * t);
      const alpha = t < 0.12 ? (t / 0.12) : Math.max(0, 1 - (t - 0.12) / 0.88);
      const rot = (p.vx * 0.018 + p.life * 7.5);

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(rot);
      ctx.globalAlpha = alpha * 0.92;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(-size, -size * 0.65);
      ctx.lineTo(size * 0.85, -size * 0.45);
      ctx.lineTo(size * 0.65, size * 0.8);
      ctx.lineTo(-size * 0.75, size * 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = alpha * 0.55;
      ctx.strokeStyle = p.core;
      ctx.lineWidth = 0.85;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // 1. Sweeping / Piercing Elemental Beams
    for (let i = 0; i < BEAM_POOL_SIZE; i++) {
      const b = _beams[i];
      if (!b.active) continue;
      b.life += dt;
      if (b.life >= b.maxLife) {
        b.active = false;
        continue;
      }
      alive++;
      const t = b.life / b.maxLife;
      const env = t < 0.2 ? (t / 0.2) : Math.max(0, 1 - (t - 0.2) / 0.8);
      const curW = Math.max(2, b.width * (0.45 + 0.75 * env));

      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.35 * env;
      ctx.strokeStyle = b.color;
      ctx.lineWidth = curW * 2.1;
      ctx.beginPath();
      ctx.moveTo(b.fromX, b.fromY);
      ctx.lineTo(b.toX, b.toY);
      ctx.stroke();

      ctx.globalAlpha = 0.82 * env;
      ctx.strokeStyle = b.secondary;
      ctx.lineWidth = curW;
      ctx.beginPath();
      ctx.moveTo(b.fromX, b.fromY);
      ctx.lineTo(b.toX, b.toY);
      ctx.stroke();

      ctx.globalAlpha = 0.95 * env;
      ctx.strokeStyle = b.core;
      ctx.lineWidth = Math.max(2, curW * 0.34);
      ctx.beginPath();
      ctx.moveTo(b.fromX, b.fromY);
      ctx.lineTo(b.toX, b.toY);
      ctx.stroke();
    }

    // 2. Expanding Shockwave Rings
    for (let i = 0; i < RING_POOL_SIZE; i++) {
      const r = _rings[i];
      if (!r.active) continue;
      r.life += dt;
      if (r.life >= r.maxLife) {
        r.active = false;
        continue;
      }
      alive++;
      const t = r.life / r.maxLife;
      const ease = 1 - Math.pow(1 - t, 3);
      const radius = r.startR + (r.endR - r.startR) * ease;
      const alpha = Math.max(0, 1 - t * t);

      ctx.save();
      ctx.translate(r.x, r.y);
      if (r.scaleY && r.scaleY !== 1) {
        ctx.scale(1, r.scaleY);
      }
      if (r.dashed) ctx.setLineDash([7, 5]);
      ctx.globalAlpha = alpha * 0.42;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = Math.max(1.5, r.width * (1.8 - t));
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = alpha * 0.92;
      ctx.strokeStyle = r.core;
      ctx.lineWidth = Math.max(1, r.width * 0.45 * (1 - t * 0.6));
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Glowing Projectile Ribbons & Jagged Lightning Bolts
    for (let i = 0; i < RIBBON_POOL_SIZE; i++) {
      const rb = _ribbons[i];
      if (!rb.active) continue;
      rb.life += dt;
      const t = Math.min(1, rb.life / rb.maxLife);
      const ease = 1 - Math.pow(1 - t, 2);
      rb.prevX = rb.x;
      rb.prevY = rb.y;
      rb.x = rb.fromX + (rb.toX - rb.fromX) * ease;
      rb.y = rb.fromY + (rb.toY - rb.fromY) * ease;

      if (rb.jagged) {
        // Jagged chain-lightning polyline from origin to current tip
        const segs = 6;
        const dx = rb.x - rb.fromX;
        const dy = rb.y - rb.fromY;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const jitterAmp = Math.min(16, len * 0.08);

        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.globalAlpha = 0.55;
        ctx.strokeStyle = rb.color;
        ctx.lineWidth = rb.width * 1.65;
        ctx.beginPath();
        ctx.moveTo(rb.fromX, rb.fromY);
        for (let s = 1; s < segs; s++) {
          const frac = s / segs;
          const off = (Math.random() - 0.5) * 2 * jitterAmp;
          ctx.lineTo(rb.fromX + dx * frac + nx * off, rb.fromY + dy * frac + ny * off);
        }
        ctx.lineTo(rb.x, rb.y);
        ctx.stroke();

        ctx.globalAlpha = 0.96;
        ctx.strokeStyle = rb.core;
        ctx.lineWidth = Math.max(2, rb.width * 0.42);
        ctx.stroke();
      } else {
        const tailT = Math.max(0, ease - 0.32);
        const tailX = rb.fromX + (rb.toX - rb.fromX) * tailT;
        const tailY = rb.fromY + (rb.toY - rb.fromY) * tailT;
        const grad = ctx.createLinearGradient(tailX, tailY, rb.x, rb.y);
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(0.55, rb.color);
        grad.addColorStop(1, rb.core);

        ctx.lineCap = 'round';
        ctx.globalAlpha = 0.48;
        ctx.strokeStyle = rb.color;
        ctx.lineWidth = rb.width * 2.1;
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(rb.x, rb.y);
        ctx.stroke();

        ctx.globalAlpha = 0.98;
        ctx.strokeStyle = grad;
        ctx.lineWidth = rb.width;
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(rb.x, rb.y);
        ctx.stroke();

        ctx.globalAlpha = 1;
        ctx.fillStyle = rb.core;
        ctx.beginPath();
        ctx.arc(rb.x, rb.y, rb.width * 0.58, 0, Math.PI * 2);
        ctx.fill();
      }

      // Emit subtle glowing trail sparks while in flight
      rb.emitAcc += dt;
      if (rb.emitAcc >= 0.016) {
        rb.emitAcc = 0;
        spawnTrailSpark(
          rb.x + (Math.random() - 0.5) * 6,
          rb.y + (Math.random() - 0.5) * 6,
          (Math.random() - 0.5) * 55,
          (Math.random() - 0.5) * 55,
          rb.secondary,
          rb.core,
          2.2 + Math.random() * 2.2,
          0.18 + Math.random() * 0.14
        );
      }

      if (t >= 1) {
        rb.active = false;
        if (rb.onImpact) {
          const cb = rb.onImpact;
          rb.onImpact = null;
          cb();
        }
      } else {
        alive++;
      }
    }

    // 4. Curved Melee Slash Arcs
    for (let i = 0; i < SLASH_POOL_SIZE; i++) {
      const s = _slashes[i];
      if (!s.active) continue;
      s.life += dt;
      if (s.life >= s.maxLife) {
        s.active = false;
        continue;
      }
      alive++;
      const t = s.life / s.maxLife;
      const head = Math.min(1, t * 2.1);
      const tail = Math.max(0, (t - 0.25) / 0.75);
      const alpha = Math.max(0, 1 - Math.pow(t, 1.8));
      const a0 = s.startAngle + s.sweep * tail * s.flip;
      const a1 = s.startAngle + s.sweep * head * s.flip;
      const ccw = s.flip < 0;

      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rotation);
      ctx.lineCap = 'round';

      ctx.globalAlpha = alpha * 0.45;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width * (1.85 - t * 0.7);
      ctx.beginPath();
      ctx.arc(0, 0, s.radius, a0, a1, ccw);
      ctx.stroke();

      ctx.globalAlpha = alpha * 0.96;
      ctx.strokeStyle = s.core;
      ctx.lineWidth = Math.max(1.5, s.width * 0.42 * (1 - t * 0.45));
      ctx.beginPath();
      ctx.arc(0, 0, s.radius, a0, a1, ccw);
      ctx.stroke();
      ctx.restore();
    }

    // 5. Pooled Particles (Sparks, Velocity Streaks, Rising Motes, Stars)
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const p = _particles[i];
      if (!p.active || p.shape === 3) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      alive++;
      const t = p.life / p.maxLife;
      const dragPow = Math.pow(p.drag, dt * 60);
      p.vx = (p.vx + p.ax * dt) * dragPow;
      p.vy = (p.vy + p.ay * dt) * dragPow;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const size = Math.max(0.5, p.size + (p.endSize - p.size) * t);
      const alpha = t < 0.15 ? (t / 0.15) : Math.max(0, 1 - (t - 0.15) / 0.85);

      if (p.shape === 1) {
        // Velocity-stretched elemental spark streak
        const tailX = p.x - p.vx * 0.032;
        const tailY = p.y - p.vy * 0.032;
        ctx.lineCap = 'round';
        ctx.globalAlpha = alpha * 0.55;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = size * 1.9;
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();

        ctx.globalAlpha = alpha * 0.95;
        ctx.strokeStyle = p.core;
        ctx.lineWidth = Math.max(1, size * 0.65);
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      } else if (p.shape === 2) {
        // Rising diamond heal/buff mote
        ctx.globalAlpha = alpha * 0.88;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - size * 1.5);
        ctx.lineTo(p.x + size, p.y);
        ctx.lineTo(p.x, p.y + size * 1.5);
        ctx.lineTo(p.x - size, p.y);
        ctx.closePath();
        ctx.fill();

        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.core;
        ctx.beginPath();
        ctx.arc(p.x, p.y, size * 0.45, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Glowing radial spark orb
        ctx.globalAlpha = alpha * 0.45;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, size * 1.85, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = alpha * 0.95;
        ctx.fillStyle = p.core;
        ctx.beginPath();
        ctx.arc(p.x, p.y, size * 0.72, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();

    if (alive > 0) {
      _rafId = requestAnimationFrame(tickCanvas);
    } else {
      _rafId = 0;
    }
  }

  // ---- High-level Canvas Emitters ----

  function emitShockwaveRing(x, y, element, opts = {}) {
    if (!ensureBattleVfxCanvas()) return;
    const pal = getVfxPalette(element);
    const speed = getSpeedMult();
    const r = allocRing();
    r.active = true;
    r.x = x;
    r.y = y;
    r.startR = opts.startR ?? 8;
    r.endR = opts.endR ?? (opts.isHeavy ? 64 : 44);
    r.scaleY = typeof opts.scaleY === 'number' ? opts.scaleY : 1;
    r.width = opts.width ?? (opts.isHeavy ? 5.5 : 3.5);
    r.life = 0;
    r.maxLife = Math.max(0.14, (opts.durationMs || 280) / (1000 * Math.min(2, speed)));
    r.color = opts.color || pal.primary;
    r.core = opts.core || pal.core;
    r.dashed = Boolean(opts.dashed);
    wakeCanvasLoop();
  }

  function emitHitSparks(x, y, element, opts = {}) {
    if (!ensureBattleVfxCanvas()) return;
    const pal = getVfxPalette(element);
    const isCrit = Boolean(opts.isCrit);
    const isHeavy = Boolean(opts.isHeavy);
    const count = opts.count || (isCrit ? 24 : isHeavy ? 18 : 12);
    const speedBoost = isCrit ? 1.38 : isHeavy ? 1.18 : 1;
    const dirBias = Number(opts.dirX) || 0;

    for (let i = 0; i < count; i++) {
      const p = allocParticle();
      const angle = Math.random() * Math.PI * 2;
      const spd = (95 + Math.random() * 210) * speedBoost;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 10;
      p.y = y + (Math.random() - 0.5) * 10;
      p.vx = Math.cos(angle) * spd + dirBias * 75;
      p.vy = Math.sin(angle) * spd - 20;
      p.ax = 0;
      p.ay = 240;
      p.drag = 0.91;
      p.size = (isCrit ? 3.4 : 2.5) + Math.random() * 2.2;
      p.endSize = 0.4;
      p.life = 0;
      p.maxLife = (0.2 + Math.random() * 0.22) / Math.min(1.6, getSpeedMult());
      p.color = (i % 3 === 0) ? pal.secondary : pal.primary;
      p.core = pal.core;
      p.shape = (i % 2 === 0) ? 1 : 0;
    }

    emitShockwaveRing(x, y, element, {
      startR: 6,
      endR: isCrit ? 62 : isHeavy ? 48 : 34,
      width: isCrit ? 5.5 : 3.5,
      durationMs: isCrit ? 300 : 230,
    });
    wakeCanvasLoop();
  }

  function emitSlashArc(x, y, element, opts = {}) {
    if (!ensureBattleVfxCanvas()) return;
    const pal = getVfxPalette(element);
    const isCrit = Boolean(opts.isCrit);
    const isHeavy = Boolean(opts.isHeavy);
    const isBlink = Boolean(opts.isBlink);
    const fromLeft = opts.fromLeft !== false;
    const s = allocSlash();
    s.active = true;
    s.x = x;
    s.y = y;
    s.radius = isCrit ? 56 : isBlink ? 50 : isHeavy ? 48 : 38;
    s.startAngle = fromLeft ? -1.15 : Math.PI + 1.15;
    s.sweep = isCrit ? 2.55 : isBlink ? 2.4 : 2.15;
    s.rotation = (Math.random() - 0.5) * (isBlink ? 0.32 : 0.55);
    s.width = isCrit ? 12 : isHeavy ? 9.5 : isBlink ? 8.5 : 7.5;
    s.life = 0;
    s.maxLife = Math.max(0.11, (isCrit ? 0.24 : isBlink ? 0.17 : 0.19) / Math.min(1.75, getSpeedMult()));
    s.color = pal.primary;
    s.core = pal.core;
    s.flip = fromLeft ? 1 : -1;

    if (isCrit) {
      // Cross-slash second arc for crits
      const s2 = allocSlash();
      s2.active = true;
      s2.x = x;
      s2.y = y;
      s2.radius = 52;
      s2.startAngle = fromLeft ? 1.15 : Math.PI - 1.15;
      s2.sweep = 2.3;
      s2.rotation = -s.rotation;
      s2.width = 9;
      s2.life = 0;
      s2.maxLife = s.maxLife * 1.05;
      s2.color = pal.secondary;
      s2.core = pal.core;
      s2.flip = fromLeft ? -1 : 1;
    }
    wakeCanvasLoop();
  }

  function emitAuraMotes(x, y, variant = 'heal') {
    if (!ensureBattleVfxCanvas()) return;
    const map = {
      heal:    { color: '#34d399', core: '#ecfdf5', count: 14 },
      shield:  { color: '#38bdf8', core: '#f0f9ff', count: 12 },
      cleanse: { color: '#7dd3fc', core: '#ffffff', count: 14 },
      buff:    { color: '#fbbf24', core: '#fefce8', count: 12 },
      boss:    { color: '#f43f5e', core: '#fde047', count: 22 },
    };
    const cfg = map[variant] || map.buff;
    for (let i = 0; i < cfg.count; i++) {
      const p = allocParticle();
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 56;
      p.y = y + 18 + (Math.random() - 0.5) * 26;
      p.vx = (Math.random() - 0.5) * 26;
      p.vy = -(55 + Math.random() * 85);
      p.ax = 0;
      p.ay = -20;
      p.drag = 0.96;
      p.size = 2.6 + Math.random() * 2.4;
      p.endSize = 0.5;
      p.life = 0;
      p.maxLife = (0.38 + Math.random() * 0.24) / Math.min(1.6, getSpeedMult());
      p.color = cfg.color;
      p.core = cfg.core;
      p.shape = 2;
    }
    emitShockwaveRing(x, y, cfg.color, {
      startR: 12,
      endR: variant === 'boss' ? 76 : 48,
      width: variant === 'boss' ? 5 : 3,
      durationMs: 360,
      dashed: variant === 'cleanse',
    });
    wakeCanvasLoop();
  }

  function emitCanvasProjectile(fromX, fromY, toX, toY, element, opts = {}) {
    if (!ensureBattleVfxCanvas()) return Promise.resolve();
    const pal = getVfxPalette(element);
    const isHeavy = Boolean(opts.isHeavy);
    const speed = getSpeedMult();
    const durationSec = Math.max(0.08, (opts.durationMs || (isHeavy ? 175 : 155)) / (1000 * speed));
    const rb = allocRibbon();
    rb.active = true;
    rb.fromX = fromX;
    rb.fromY = fromY;
    rb.toX = toX;
    rb.toY = toY;
    rb.x = fromX;
    rb.y = fromY;
    rb.prevX = fromX;
    rb.prevY = fromY;
    rb.life = 0;
    rb.maxLife = durationSec;
    rb.width = isHeavy ? 10 : 6.5;
    rb.color = pal.primary;
    rb.secondary = pal.secondary;
    rb.core = pal.core;
    rb.jagged = opts.jagged !== undefined ? Boolean(opts.jagged) : element === 'electric';
    rb.emitAcc = 0;

    return new Promise((resolve) => {
      rb.onImpact = () => {
        emitHitSparks(toX, toY, element, { isHeavy, count: isHeavy ? 18 : 12 });
        resolve();
      };
      wakeCanvasLoop();
    });
  }

  function emitBeamSweep(fromX, fromY, toX, toY, element, opts = {}) {
    if (!ensureBattleVfxCanvas()) return;
    const pal = getVfxPalette(element);
    const b = allocBeam();
    b.active = true;
    b.fromX = fromX;
    b.fromY = fromY;
    b.toX = toX;
    b.toY = toY;
    b.width = opts.width || 24;
    b.life = 0;
    b.maxLife = Math.max(0.16, (opts.durationMs || 320) / (1000 * Math.min(1.8, getSpeedMult())));
    b.color = pal.primary;
    b.secondary = pal.secondary;
    b.core = pal.core;
    emitHitSparks(toX, toY, element, { isHeavy: true, count: 16 });
    wakeCanvasLoop();
  }

  function emitSkyDrop(x, y, element, opts = {}) {
    if (!ensureBattleVfxCanvas()) return Promise.resolve();
    const pal = getVfxPalette(element);
    emitShockwaveRing(x, y + 18, element, {
      startR: 28,
      endR: 12,
      width: 2.5,
      durationMs: 170,
      dashed: true,
    });
    const startX = x + (Math.random() - 0.5) * 44;
    const startY = -18;
    return emitCanvasProjectile(startX, startY, x, y, element, {
      isHeavy: true,
      durationMs: opts.durationMs || 185,
      jagged: element === 'electric',
    }).then(() => {
      emitShockwaveRing(x, y + 12, pal.primary, { startR: 10, endR: 72, width: 5, durationMs: 320 });
    });
  }

  // ========================================================================
  // DYNAMIC ULTIMATE CAMERA ZOOM & POOLED DAMAGE NUMBERS (Milestone 15C)
  // ========================================================================

  const DMG_POOL_SIZE = 24;
  let _dmgPoolContainer = null;
  let _dmgNodes = [];
  let _dmgCursor = 0;

  function ensureDamagePool() {
    const arena = $('battle-arena');
    if (!arena) return null;
    let container = $('battle-dmg-pool');
    if (!container) {
      container = document.createElement('div');
      container.id = 'battle-dmg-pool';
      container.className = 'pointer-events-none absolute inset-0 overflow-hidden';
      const banner = $('skill-banner-container');
      if (banner && banner.parentElement === arena) {
        arena.insertBefore(container, banner);
      } else {
        arena.appendChild(container);
      }
    }
    if (_dmgPoolContainer !== container || _dmgNodes.length !== DMG_POOL_SIZE) {
      _dmgPoolContainer = container;
      container.innerHTML = '';
      _dmgNodes = [];
      for (let i = 0; i < DMG_POOL_SIZE; i++) {
        const el = document.createElement('div');
        el.className = 'vfx-dmg-node';
        el.dataset.poolIdx = String(i);
        container.appendChild(el);
        _dmgNodes.push(el);
      }
      _dmgCursor = 0;
    }
    return container;
  }

  function clearDamagePool() {
    for (let i = 0; i < _dmgNodes.length; i++) {
      const node = _dmgNodes[i];
      if (!node) continue;
      if (node._hideTimer) {
        clearTimeout(node._hideTimer);
        node._hideTimer = 0;
      }
      if (node._activeAnim) {
        try { node._activeAnim.cancel(); } catch (_) {}
        node._activeAnim = null;
      }
      node.className = 'vfx-dmg-node';
      node.style.visibility = '';
      node.textContent = '';
    }
  }

  function spawnPooledDamageNumber(unitId, text, opts = {}) {
    if (!ensureDamagePool() || !_dmgNodes.length) return;
    const center = getUnitArenaCenter(unitId);
    if (!center) return;

    const node = _dmgNodes[_dmgCursor];
    _dmgCursor = (_dmgCursor + 1) % DMG_POOL_SIZE;
    if (node._hideTimer) {
      clearTimeout(node._hideTimer);
      node._hideTimer = 0;
    }
    if (node._activeAnim) {
      try { node._activeAnim.cancel(); } catch (_) {}
      node._activeAnim = null;
    }

    const speed = getSpeedMult();
    const lifeMs = Math.max(300, Math.round((opts.lifeMs || 860) / speed));
    const lane = allocatePopupSlot(unitId, Math.round(lifeMs * 0.72));
    const jitterX = opts.dx !== undefined
      ? opts.dx + Math.round((Math.random() - 0.5) * 6)
      : lane.jitterX;
    const arcX = opts.arcX !== undefined
      ? opts.arcX
      : Math.round(jitterX * 0.65 + (Math.random() > 0.5 ? 10 : -10));
    const staggerY = opts.dy !== undefined
      ? opts.dy + Math.round(lane.offsetY * 0.45)
      : lane.offsetY;
    const tile = $(`unit-tile-${unitId}`);
    const isCompactViewport = typeof window !== 'undefined' && window.innerHeight <= 500;
    const isTopLane = tile?.closest('.arena-slot')?.dataset?.lane === '0';
    const baseYOffset = isCompactViewport && isTopLane ? -10 : -24;
    const minBaseY = isCompactViewport ? (isTopLane ? 66 : 54) : 46;
    const baseX = Math.round(center.x + jitterX);
    const baseY = Math.max(minBaseY, Math.round(center.y + baseYOffset + staggerY));
    const risePx = isCompactViewport && isTopLane ? 30 : 46;
    const r1 = Math.round(risePx * 0.30);
    const r2 = Math.round(risePx * 0.56);
    const r3 = Math.round(risePx * 0.78);
    const r4 = risePx;
    const variant = opts.variant || 'normal';

    node.textContent = text;
    node.style.color = opts.inlineStyle?.color || '';
    node.style.textShadow = opts.inlineStyle?.textShadow || '';

    // Pure GPU WAAPI arc using translate3d — zero layout writes (left/top) & zero void offsetWidth reflows
    if (typeof node.animate === 'function') {
      node.className = `vfx-dmg-node vfx-dmg-${variant}`;
      node.style.visibility = 'visible';
      const anim = node.animate(
        [
          { opacity: 0, transform: `translate3d(calc(${baseX}px - 50%), calc(${baseY}px - 30%), 0) scale(0.58)`, offset: 0 },
          { opacity: 1, transform: `translate3d(calc(${Math.round(baseX + arcX * 0.35)}px - 50%), calc(${baseY - r1}px - 50%), 0) scale(1.24)`, offset: 0.18 },
          { opacity: 1, transform: `translate3d(calc(${Math.round(baseX + arcX * 0.72)}px - 50%), calc(${baseY - r2}px - 50%), 0) scale(1)`, offset: 0.42 },
          { opacity: 0.94, transform: `translate3d(calc(${Math.round(baseX + arcX * 0.92)}px - 50%), calc(${baseY - r3}px - 50%), 0) scale(0.96)`, offset: 0.78 },
          { opacity: 0, transform: `translate3d(calc(${baseX + arcX}px - 50%), calc(${baseY - r4}px - 50%), 0) scale(0.86)`, offset: 1 },
        ],
        { duration: lifeMs, easing: 'cubic-bezier(0.18, 0.9, 0.32, 1)', fill: 'forwards' }
      );
      node._activeAnim = anim;
      node._hideTimer = setTimeout(() => {
        node._hideTimer = 0;
        if (node._activeAnim === anim) {
          try { anim.cancel(); } catch (_) {}
          node._activeAnim = null;
        }
        node.style.visibility = '';
        node.className = 'vfx-dmg-node';
      }, lifeMs + 40);
      return;
    }

    // Fallback when WAAPI is unavailable (non-blocking rAF class activation)
    node.className = 'vfx-dmg-node';
    node.style.left = `${baseX}px`;
    node.style.top = `${baseY}px`;
    node.style.setProperty('--arc-x', `${arcX}px`);
    node.style.setProperty('--arc-ms', `${lifeMs}ms`);
    requestAnimationFrame(() => {
      node.className = `vfx-dmg-node vfx-dmg-${variant} is-active`;
    });
    node._hideTimer = setTimeout(() => {
      node._hideTimer = 0;
      node.className = 'vfx-dmg-node';
    }, lifeMs + 50);
  }

  function spotlightUltCaster(unitId, element) {
    const stage = $('battle-stage');
    const tile = $(`unit-tile-${unitId}`);
    if (!stage || !tile) return;
    clearUltSpotlight();
    const pal = getVfxPalette(element);
    tile.style.setProperty('--ult-spot-color', pal.primary);
    tile.classList.add('is-ult-spotlight');
    stage.classList.add('has-ult-spotlight');
  }

  function clearUltSpotlight() {
    const stage = $('battle-stage');
    if (stage) {
      stage.classList.remove('has-ult-spotlight', 'is-cam-zoomed');
      stage.querySelectorAll('.unit-tile.is-ult-spotlight').forEach((el) => {
        el.classList.remove('is-ult-spotlight');
      });
    }
  }

  function focusCameraOnUnit(unitId, element) {
    spotlightUltCaster(unitId, element);
  }

  function focusCameraOnTeam() {
    clearUltSpotlight();
  }

  function resetCamera() {
    clearUltSpotlight();
  }

  // ========================================================================
  // UNIT & ARENA VISUAL HELPERS
  // ========================================================================

  function flashUnitFocus(unitId, durationMs = 520) {
    const tile = $(`unit-tile-${unitId}`);
    if (!tile) return;
    tile.classList.add('is-reacting');
    const token = String(Date.now() + Math.random());
    tile.dataset.reactToken = token;
    setTimeout(() => {
      if (tile.dataset.reactToken === token) {
        tile.classList.remove('is-reacting');
      }
    }, Math.max(240, Math.round(durationMs / getSpeedMult())));
  }

  function waitTwoFrames() {
    return new Promise((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(resolve));
    });
  }

  function triggerShortLunge(unitId, dir = 1) {
    const rig = $(`dash-rig-${unitId}`) || $(`sprite-wrap-${unitId}`);
    if (!rig || prefersReducedMotion()) return;
    if (rig._shortLungeAnim) {
      try { rig._shortLungeAnim.cancel(); } catch (_) {}
      rig._shortLungeAnim = null;
    }
    if (typeof rig.animate !== 'function') return;
    const dur = Math.max(150, Math.round(320 / getSpeedMult()));
    const shift = dir >= 0 ? 24 : -24;
    const anim = rig.animate(
      [
        { transform: 'translate3d(0, 0, 0)', offset: 0 },
        { transform: `translate3d(${shift}px, 0, 0)`, offset: 0.36 },
        { transform: 'translate3d(0, 0, 0)', offset: 1 },
      ],
      { duration: dur, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'none' }
    );
    rig._shortLungeAnim = anim;
    const clear = () => { if (rig._shortLungeAnim === anim) rig._shortLungeAnim = null; };
    anim.onfinish = clear;
    anim.oncancel = clear;
  }

  function triggerUnitAnimation(unitId, animClass) {
    if (animClass === 'anim-lunge-right' || animClass === 'anim-lunge-left') {
      triggerShortLunge(unitId, animClass === 'anim-lunge-right' ? 1 : -1);
      return;
    }
    const wrap = $(`sprite-wrap-${unitId}`);
    if (!wrap || prefersReducedMotion()) return;

    // Pure WAAPI playback avoids forced synchronous offsetWidth reflows & never collides with outer #dash-rig translate3d
    if (typeof wrap.animate === 'function') {
      if (wrap._fxAnim) {
        try { wrap._fxAnim.cancel(); } catch (_) {}
        wrap._fxAnim = null;
      }
      const speed = Math.min(2.2, getSpeedMult());
      let keyframes = null;
      let duration = 320;
      let easing = 'cubic-bezier(0.22, 1, 0.36, 1)';
      if (animClass === 'anim-hit') {
        duration = Math.max(170, Math.round(340 / speed));
        easing = 'ease-in-out';
        keyframes = [
          { transform: 'translate3d(0, 0, 0) scale(1, 1)', offset: 0 },
          { transform: 'translate3d(-7px, 1px, 0) scale(1.1, 0.9)', offset: 0.18 },
          { transform: 'translate3d(6px, -2px, 0) scale(0.96, 1.04)', offset: 0.46 },
          { transform: 'translate3d(-3px, 0, 0) scale(1.03, 0.97)', offset: 0.74 },
          { transform: 'translate3d(0, 0, 0) scale(1, 1)', offset: 1 },
        ];
      } else if (animClass === 'anim-knockback-right' || animClass === 'anim-knockback-left') {
        const s = animClass === 'anim-knockback-right' ? 1 : -1;
        duration = Math.max(160, Math.round(310 / speed));
        keyframes = [
          { transform: 'translate3d(0, 0, 0) scale(1, 1) rotate(0deg)', offset: 0 },
          { transform: `translate3d(${s * 18}px, 2px, 0) scale(1.11, 0.89) rotate(${s * 5}deg)`, offset: 0.2 },
          { transform: `translate3d(${s * 9}px, -3px, 0) scale(0.95, 1.05) rotate(${s * 2}deg)`, offset: 0.52 },
          { transform: 'translate3d(0, 0, 0) scale(1, 1) rotate(0deg)', offset: 1 },
        ];
      } else if (animClass === 'anim-ult') {
        duration = Math.max(240, Math.round(480 / speed));
        easing = 'ease-out';
        keyframes = [
          { transform: 'translate3d(0, 0, 0) scale(1)', opacity: 1, offset: 0 },
          { transform: 'translate3d(0, -4px, 0) scale(1.14)', opacity: 0.96, offset: 0.4 },
          { transform: 'translate3d(0, 0, 0) scale(1)', opacity: 1, offset: 1 },
        ];
      } else if (animClass === 'anim-heal') {
        duration = Math.max(220, Math.round(440 / speed));
        easing = 'ease-out';
        keyframes = [
          { transform: 'translate3d(0, 0, 0) scale(1)', opacity: 1, offset: 0 },
          { transform: 'translate3d(0, -4px, 0) scale(1.06)', opacity: 0.95, offset: 0.5 },
          { transform: 'translate3d(0, 0, 0) scale(1)', opacity: 1, offset: 1 },
        ];
      } else if (animClass === 'anim-cast-lift') {
        duration = Math.max(200, Math.round(400 / speed));
        keyframes = [
          { transform: 'translate3d(0, 0, 0) scale(1, 1)', offset: 0 },
          { transform: 'translate3d(0, -14px, 0) scale(1.06, 1.06)', offset: 0.4 },
          { transform: 'translate3d(0, 0, 0) scale(1, 1)', offset: 1 },
        ];
      } else if (animClass === 'anim-cast-recoil') {
        const recoilDir = parseFloat(wrap.style.getPropertyValue('--recoil-dir')) || -1;
        duration = Math.max(140, Math.round(260 / speed));
        keyframes = [
          { transform: 'translate3d(0, 0, 0) scale(1, 1)', offset: 0 },
          { transform: `translate3d(${recoilDir * 10}px, 2px, 0) scale(1.07, 0.93)`, offset: 0.3 },
          { transform: 'translate3d(0, 0, 0) scale(1, 1)', offset: 1 },
        ];
      }
      if (keyframes) {
        const anim = wrap.animate(keyframes, { duration, easing, fill: 'none' });
        wrap._fxAnim = anim;
        const clear = () => { if (wrap._fxAnim === anim) wrap._fxAnim = null; };
        anim.onfinish = clear;
        anim.oncancel = clear;
        return;
      }
    }

    // Fallback path without forced reflow
    wrap.classList.remove(
      'anim-lunge-right',
      'anim-lunge-left',
      'anim-hit',
      'anim-ult',
      'anim-heal',
      'anim-knockback-right',
      'anim-knockback-left',
      'anim-cast-lift',
      'anim-cast-recoil'
    );
    requestAnimationFrame(() => wrap.classList.add(animClass));
  }

  // ========================================================================
  // ROLE-BASED SKILL ARCHETYPES & MELEE DASH-TO-TARGET (Milestone 15B)
  // ========================================================================

  const VALID_ARCHETYPES = new Set([
    'dash_slash',
    'blink',
    'heavy_slam',
    'projectile_volley',
    'sky_drop',
    'beam_sweep',
    'support_aura',
  ]);

  // Complete per-Guardian (30) & World Boss (3) strike style mapping layered cleanly
  // on top of existing js/data.js vfxArchetype entries without altering save or data schemas.
  const CREATURE_STRIKE_OVERRIDES = Object.freeze({
    // 30 Playable Guardians
    fire_tank_ignisaur:            Object.freeze({ basic: 'heavy_slam',        ult: 'sky_drop' }),
    fire_striker_pyrolynx:         Object.freeze({ basic: 'dash_slash',        ult: 'dash_slash' }),
    fire_support_emberling:        Object.freeze({ basic: 'projectile_volley', ult: 'support_aura' }),
    water_tank_glacishell:         Object.freeze({ basic: 'heavy_slam',        ult: 'sky_drop' }),
    water_striker_riptide:         Object.freeze({ basic: 'projectile_volley', ult: 'beam_sweep' }),
    water_support_coralia:         Object.freeze({ basic: 'support_aura',      ult: 'support_aura' }),
    nature_tank_ironbark:          Object.freeze({ basic: 'heavy_slam',        ult: 'sky_drop' }),
    nature_striker_thornmaw:       Object.freeze({ basic: 'dash_slash',        ult: 'dash_slash' }),
    nature_support_sylphbud:       Object.freeze({ basic: 'projectile_volley', ult: 'support_aura' }),
    electric_tank_voltgolem:       Object.freeze({ basic: 'heavy_slam',        ult: 'sky_drop' }),
    electric_striker_sparkwing:    Object.freeze({ basic: 'blink',             ult: 'sky_drop' }),
    electric_support_ampkit:       Object.freeze({ basic: 'projectile_volley', ult: 'support_aura' }),
    light_tank_aegisoul:           Object.freeze({ basic: 'heavy_slam',        ult: 'beam_sweep' }),
    light_striker_solaris:         Object.freeze({ basic: 'dash_slash',        ult: 'beam_sweep' }),
    light_support_lumina:          Object.freeze({ basic: 'support_aura',      ult: 'support_aura' }),
    shadow_tank_dreadmaw:          Object.freeze({ basic: 'heavy_slam',        ult: 'sky_drop' }),
    shadow_striker_nyxblade:       Object.freeze({ basic: 'blink',             ult: 'blink' }),
    shadow_support_vespera:        Object.freeze({ basic: 'projectile_volley', ult: 'sky_drop' }),
    fire_controller_cinderhex:     Object.freeze({ basic: 'projectile_volley', ult: 'sky_drop' }),
    water_controller_frostveil:    Object.freeze({ basic: 'projectile_volley', ult: 'sky_drop' }),
    nature_controller_briarheart:  Object.freeze({ basic: 'dash_slash',        ult: 'beam_sweep' }),
    electric_controller_voltpulse: Object.freeze({ basic: 'projectile_volley', ult: 'beam_sweep' }),
    light_controller_solstride:    Object.freeze({ basic: 'projectile_volley', ult: 'support_aura' }),
    shadow_controller_umbravex:    Object.freeze({ basic: 'projectile_volley', ult: 'beam_sweep' }),
    fire_striker_ashreaper:        Object.freeze({ basic: 'dash_slash',        ult: 'blink' }),
    electric_controller_voltchimera: Object.freeze({ basic: 'blink',           ult: 'beam_sweep' }),
    light_support_seraphael:       Object.freeze({ basic: 'support_aura',      ult: 'support_aura' }),
    nature_tank_sylvaroth:         Object.freeze({ basic: 'heavy_slam',        ult: 'support_aura' }),
    water_controller_thalassor:    Object.freeze({ basic: 'projectile_volley', ult: 'sky_drop' }),
    shadow_striker_noctyss:        Object.freeze({ basic: 'blink',             ult: 'blink' }),
    // 3 Colossal World Bosses (remain strictly anchored — never call startMeleeDash)
    boss_aether_leviathan:         Object.freeze({ basic: 'heavy_slam',        ult: 'sky_drop' }),
    boss_pyroclast:                Object.freeze({ basic: 'heavy_slam',        ult: 'heavy_slam' }),
    boss_aethel_nyx:               Object.freeze({ basic: 'heavy_slam',        ult: 'beam_sweep' }),
  });

  function resolveSkillArchetype(actor, isUltimate, events) {
    const key = actor?.templateId || '';
    const overrideEntry = key ? CREATURE_STRIKE_OVERRIDES[key] : null;
    if (overrideEntry) {
      const picked = isUltimate ? overrideEntry.ult : overrideEntry.basic;
      if (picked && VALID_ARCHETYPES.has(picked)) return picked;
    }

    if (actor?.isColossalBoss) {
      const idStr = String(actor.id || '').toLowerCase();
      if (idStr.includes('pyroclast')) return 'heavy_slam';
      if (idStr.includes('aethel_nyx')) return isUltimate ? 'beam_sweep' : 'heavy_slam';
      return isUltimate ? 'sky_drop' : 'heavy_slam';
    }

    const tmpl = key && CREATURE_MAP ? CREATURE_MAP[key] : null;
    const explicit = isUltimate ? tmpl?.ultimate?.vfxArchetype : tmpl?.basicAttack?.vfxArchetype;
    if (explicit && VALID_ARCHETYPES.has(explicit)) return explicit;

    const dmgCount = Array.isArray(events) ? events.filter((e) => e.type === 'DAMAGE').length : 0;
    if (dmgCount === 0) return 'support_aura';
    if (isUltimate && dmgCount >= 2) {
      if (actor?.element === 'electric' || actor?.element === 'light' || actor?.role === 'Controller') {
        return 'beam_sweep';
      }
      return 'sky_drop';
    }
    if (actor?.role === 'Tank') return 'heavy_slam';
    if (actor?.role === 'Striker') return 'dash_slash';
    return 'projectile_volley';
  }

  function triggerHitFlash(targetId, durationMs = 115, element = null) {
    const wrap = $(`sprite-wrap-${targetId}`);
    if (!wrap) return;
    if (wrap._hitFlashTimer) {
      clearTimeout(wrap._hitFlashTimer);
      wrap._hitFlashTimer = 0;
    }
    const elemKey = element && VFX_PALETTES[element] ? element : 'light';
    wrap.dataset.hitElement = elemKey;
    wrap.classList.add('is-hit-flash');
    const ms = Math.max(60, Math.round(durationMs / Math.min(1.6, getSpeedMult())));
    wrap._hitFlashTimer = setTimeout(() => {
      wrap._hitFlashTimer = 0;
      wrap.classList.remove('is-hit-flash');
      delete wrap.dataset.hitElement;
    }, ms);
  }

  function triggerKnockback(targetId, fromLeft = true, element = null) {
    triggerHitFlash(targetId, 120, element);
    const tile = $(`unit-tile-${targetId}`);
    if (tile?.dataset?.colossal === 'true') {
      triggerUnitAnimation(targetId, 'anim-hit');
      return;
    }
    triggerUnitAnimation(targetId, fromLeft ? 'anim-knockback-right' : 'anim-knockback-left');
  }

  function spawnDashAfterimage(actor, x, y, width, height, color, opacity = 0.44, opts = {}) {
    const layer = ensureBattleVfxLayer(false);
    if (!layer || !actor) return;
    const spriteWrap = $(`sprite-wrap-${actor.id}`);
    const srcImg = spriteWrap?.querySelector('img');
    if (!srcImg || !srcImg.src) return;

    const isBlink = Boolean(opts.isBlink);
    const ghost = document.createElement('div');
    ghost.className = isBlink ? 'vfx-afterimage-ghost is-blink-ghost' : 'vfx-afterimage-ghost';
    ghost.style.width = `${width}px`;
    ghost.style.height = `${height}px`;
    const tx = Math.round(x - width / 2);
    const ty = Math.round(y - height / 2);
    const baseMs = typeof opts.durationMs === 'number' ? opts.durationMs : (isBlink ? 180 : 280);
    const durMs = Math.max(120, Math.round(baseMs / Math.min(1.6, getSpeedMult())));
    ghost.style.setProperty('--ghost-color', color || '#fbbf24');
    ghost.style.setProperty('--ghost-opacity', String(opacity));
    ghost.style.setProperty('--ghost-duration', `${durMs}ms`);
    ghost.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
    const img = document.createElement('img');
    img.src = srcImg.src;
    img.alt = '';
    img.draggable = false;
    if (actor.team === 'B') {
      img.style.transform = 'scaleX(-1)';
    }
    ghost.appendChild(img);
    layer.appendChild(ghost);
    setTimeout(() => ghost.remove(), durMs + 40);
  }

  function triggerColossalSlamRecoil(unitId) {
    if (!unitId || prefersReducedMotion()) return;
    const wrap = $(`sprite-wrap-${unitId}`);
    if (!wrap) return;
    if (typeof wrap.animate === 'function') {
      if (wrap._fxAnim) {
        try { wrap._fxAnim.cancel(); } catch (_) {}
        wrap._fxAnim = null;
      }
      const speed = Math.min(1.8, getSpeedMult());
      const dur = Math.max(170, Math.round(310 / speed));
      const anim = wrap.animate(
        [
          { transform: 'translate3d(0, 0, 0) scale(1, 1)', offset: 0 },
          { transform: 'translate3d(6px, -11px, 0) scale(0.97, 1.05)', offset: 0.34 },
          { transform: 'translate3d(-10px, 7px, 0) scale(1.07, 0.92)', offset: 0.62 },
          { transform: 'translate3d(0, 0, 0) scale(1, 1)', offset: 1 },
        ],
        { duration: dur, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'none' }
      );
      wrap._fxAnim = anim;
      const clear = () => { if (wrap._fxAnim === anim) wrap._fxAnim = null; };
      anim.onfinish = clear;
      anim.oncancel = clear;
      return;
    }
    triggerUnitAnimation(unitId, 'anim-lunge-left');
  }

  function getUnitFeetPos(unitId) {
    if (!unitId) return null;
    const arena = $('battle-arena');
    const tile = $(`unit-tile-${unitId}`);
    if (arena && tile) {
      const shadow = tile.querySelector(':scope > .unit-ground-shadow');
      const shadowRect = shadow ? shadow.getBoundingClientRect() : null;
      if (shadowRect && shadowRect.width > 0 && shadowRect.height > 0) {
        const arenaRect = arena.getBoundingClientRect();
        const scaleX = arena.clientWidth > 0 ? (arenaRect.width / arena.clientWidth) : 1;
        const scaleY = arena.clientHeight > 0 ? (arenaRect.height / arena.clientHeight) : 1;
        return {
          x: (shadowRect.left + shadowRect.width / 2 - arenaRect.left) / scaleX,
          y: (shadowRect.top + shadowRect.height / 2 - arenaRect.top) / scaleY,
          shadowWidth: shadowRect.width / scaleX,
        };
      }
    }
    const center = getUnitArenaCenter(unitId);
    if (!center) return null;
    const box = getUnitBoxSize(unitId);
    return {
      x: center.x,
      y: center.y + Math.round((box.height || 96) * 0.36),
      shadowWidth: Math.round((box.width || 96) * 0.85),
    };
  }

  // v1.9.2: Blended Canvas Ground Impact VFX (Soft Radial Scorch + Perspective Shockwave Ring + Debris/Embers)
  function spawnGroundCrater(targetId, element = 'fire', opts = {}) {
    if (!targetId || prefersReducedMotion()) return;
    if (!ensureBattleVfxCanvas()) return;

    const tile = $(`unit-tile-${targetId}`);
    const feet = getUnitFeetPos(targetId);
    if (!feet) return;

    const pal = getVfxPalette(element);
    const isColossal = Boolean(opts.colossal || tile?.classList.contains('is-colossal-boss'));
    const isHeavy = Boolean(opts.heavy || opts.isUltimate || isColossal);
    const speed = getSpeedMult();
    const speedDiv = Math.min(1.65, speed);
    const glowColor = opts.glowColor || pal.primary || '#fbbf24';
    const coreColor = opts.coreColor || pal.core || '#fef3c7';
    const baseScale = Math.max(0.72, Math.min(1.45, (feet.shadowWidth || 88) / 88));

    // 1. Soft Radial Scorch Smudge (perspective-flattened, soft feathered edges, zero hard strokes)
    const sc = allocScorch();
    sc.active = true;
    sc.x = feet.x;
    sc.y = feet.y;
    sc.radius = Math.round((isColossal ? 106 : isHeavy ? 62 : 48) * (isColossal ? 1 : baseScale));
    sc.scaleY = 0.34;
    sc.life = 0;
    sc.maxLife = (isColossal ? 1.15 : isHeavy ? 1.05 : 0.92) / Math.min(1.35, speed);
    sc.darkAlpha = isColossal ? 0.6 : isHeavy ? 0.52 : 0.44;
    sc.tintColor = (isColossal || isHeavy || opts.isUltimate) ? glowColor : '';
    sc.tintAlpha = isColossal ? 0.28 : (isHeavy || opts.isUltimate) ? 0.2 : 0;

    // 2. Perspective-Flattened Elliptical Shockwave Ring(s) radiating from target feet
    const ringEndR = Math.round((isColossal ? 128 : isHeavy ? 72 : 54) * (isColossal ? 1 : baseScale));
    emitShockwaveRing(feet.x, feet.y, element, {
      startR: isColossal ? 18 : 10,
      endR: ringEndR,
      scaleY: 0.34,
      width: isColossal ? 6.5 : isHeavy ? 4.5 : 3.4,
      durationMs: isColossal ? 340 : isHeavy ? 300 : 265,
      color: glowColor,
      core: coreColor,
    });

    if (isColossal) {
      // Heavier secondary pulse ring for Colossal World Boss slams & Stagger Break
      emitShockwaveRing(feet.x, feet.y, element, {
        startR: 10,
        endR: Math.round(ringEndR * 0.72),
        scaleY: 0.35,
        width: 4.5,
        durationMs: 250,
        color: pal.secondary || glowColor,
        core: coreColor,
        dashed: false,
      });
    }

    // 3. Flying Debris (dark stone chips) & Element-Tinted Ember Flecks (8–14 total, light gravity falloff)
    const totalCount = isColossal ? 14 : isHeavy ? 11 : 8;
    const chipCount = Math.ceil(totalCount * 0.5);
    const emberCount = totalCount - chipCount;
    const spreadX = isColossal ? 34 : 18;

    for (let i = 0; i < chipCount; i++) {
      const p = allocParticle();
      const dir = (i % 2 === 0 ? 1 : -1) * (0.35 + Math.random() * 0.85);
      const vx = dir * (isColossal ? 145 : 95) + (Math.random() - 0.5) * 32;
      const vy = -(isColossal ? 175 : 130) - Math.random() * (isColossal ? 95 : 70);
      p.active = true;
      p.x = feet.x + (Math.random() - 0.5) * spreadX * 2;
      p.y = feet.y + (Math.random() - 0.5) * 6;
      p.vx = vx;
      p.vy = vy;
      p.ax = 0;
      p.ay = isColossal ? 520 : 470;
      p.drag = 0.96;
      p.size = (isColossal ? 3.4 : 2.5) + Math.random() * 1.6;
      p.endSize = 1.2;
      p.life = 0;
      p.maxLife = (0.36 + Math.random() * 0.12) / speedDiv;
      p.color = i % 2 === 0 ? '#1b1815' : '#2c2621';
      p.core = '#6f6152';
      p.shape = 3;
    }

    for (let i = 0; i < emberCount; i++) {
      const p = allocParticle();
      const dir = (i % 2 === 0 ? -1 : 1) * (0.3 + Math.random() * 0.9);
      const vx = dir * (isColossal ? 165 : 108) + (Math.random() - 0.5) * 36;
      const vy = -(isColossal ? 195 : 140) - Math.random() * (isColossal ? 105 : 75);
      p.active = true;
      p.x = feet.x + (Math.random() - 0.5) * spreadX * 1.8;
      p.y = feet.y + (Math.random() - 0.5) * 6;
      p.vx = vx;
      p.vy = vy;
      p.ax = 0;
      p.ay = isColossal ? 390 : 340;
      p.drag = 0.94;
      p.size = (isColossal ? 3.1 : 2.2) + Math.random() * 1.4;
      p.endSize = 0.4;
      p.life = 0;
      p.maxLife = (0.35 + Math.random() * 0.13) / speedDiv;
      p.color = i % 2 === 0 ? glowColor : (pal.secondary || glowColor);
      p.core = coreColor;
      p.shape = i % 2 === 0 ? 1 : 0;
    }

    wakeCanvasLoop();
  }

  async function startBlinkStrike(actor, targetId, element) {
    const noopReturn = async () => {};
    if (!actor || !targetId || actor.id === targetId || actor.isColossalBoss || actor.isWorldBossAdd) {
      if (actor) {
        triggerShortLunge(actor.id, actor.team === 'A' ? 1 : -1);
        await waitScaled(110);
      }
      return noopReturn;
    }

    const tile = $(`unit-tile-${actor.id}`);
    const rig = $(`dash-rig-${actor.id}`) || $(`sprite-wrap-${actor.id}`);
    const from = getUnitArenaCenter(actor.id);
    const to = getUnitArenaCenter(targetId);
    if (!tile || !rig || !from || !to) {
      triggerShortLunge(actor.id, actor.team === 'A' ? 1 : -1);
      await waitScaled(110);
      return noopReturn;
    }

    if (rig._dashAnim) {
      try { rig._dashAnim.cancel(); } catch (_) {}
      rig._dashAnim = null;
    }

    const dir = to.x >= from.x ? 1 : -1;
    const stopOffset = 52;
    const rawDx = to.x - from.x;
    const dx = Math.round(Math.abs(rawDx) > stopOffset ? rawDx - dir * stopOffset : rawDx * 0.5);
    const dy = Math.round((to.y - from.y) * 0.92);
    const pal = getVfxPalette(element || actor.element);
    const boxSize = getUnitBoxSize(actor.id);
    const speed = getSpeedMult();
    const popMs = Math.max(28, Math.round(46 / Math.min(1.6, speed)));
    const returnPopMs = Math.max(32, Math.round(58 / Math.min(1.6, speed)));

    let activeAnim = null;
    let backAnim = null;
    let returned = false;

    const forceSnapHome = () => {
      returned = true;
      _activeDashResets.delete(forceSnapHome);
      if (activeAnim) {
        try { activeAnim.cancel(); } catch (_) {}
        activeAnim = null;
      }
      if (backAnim) {
        try { backAnim.cancel(); } catch (_) {}
        backAnim = null;
      }
      if (rig._dashAnim) {
        try { rig._dashAnim.cancel(); } catch (_) {}
        rig._dashAnim = null;
      }
      rig.style.transform = '';
      tile.classList.remove('is-dashing');
    };
    _activeDashResets.add(forceSnapHome);

    tile.classList.add('is-dashing');

    await waitTwoFrames();
    if (!rig.isConnected || returned) {
      forceSnapHome();
      return noopReturn;
    }

    // Leave a tinted translucent ghost afterimage at origin tile (~180ms fade)
    spawnDashAfterimage(
      actor,
      from.x,
      from.y,
      boxSize.width || 96,
      boxSize.height || 96,
      pal.primary,
      0.56,
      { durationMs: 180, isBlink: true }
    );
    playSfx('whoosh');
    emitHitSparks(from.x, from.y + 8, element || actor.element, { count: 9, dirX: dir });

    if (prefersReducedMotion()) {
      forceSnapHome();
      return noopReturn;
    }

    if (typeof rig.animate === 'function') {
      activeAnim = rig.animate(
        [
          { transform: `translate3d(${dx - dir * 10}px, ${dy}px, 0) scale(0.92, 1.06)`, opacity: 0.25 },
          { transform: `translate3d(${dx}px, ${dy}px, 0) scale(1, 1)`, opacity: 1 },
        ],
        { duration: popMs, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' }
      );
      rig._dashAnim = activeAnim;
      await new Promise((resolve) => {
        let done = false;
        const finish = () => { if (!done) { done = true; resolve(); } };
        activeAnim.onfinish = finish;
        activeAnim.oncancel = finish;
        setTimeout(finish, popMs + 45);
      });
    } else {
      await waitScaled(45);
    }

    if (!rig.isConnected || returned) {
      forceSnapHome();
      return noopReturn;
    }

    return async function returnHome(immediate = false) {
      if (returned) return;
      if (immediate || !rig.isConnected || typeof rig.animate !== 'function') {
        forceSnapHome();
        return;
      }
      returned = true;
      try {
        // Subtle fading departure ghost at target tile before snapping cleanly back to origin
        spawnDashAfterimage(
          actor,
          from.x + dx,
          from.y + dy,
          boxSize.width || 96,
          boxSize.height || 96,
          pal.primary,
          0.34,
          { durationMs: 140, isBlink: true }
        );
        backAnim = rig.animate(
          [
            { transform: 'translate3d(0, 0, 0) scale(0.94, 1.04)', opacity: 0.35 },
            { transform: 'translate3d(0, 0, 0) scale(1, 1)', opacity: 1 },
          ],
          { duration: returnPopMs, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
        );
        rig._dashAnim = backAnim;
        try {
          if (backAnim.ready) await Promise.race([backAnim.ready, new Promise((r) => setTimeout(r, 28))]);
        } catch (_) {}
        if (activeAnim) {
          try { activeAnim.cancel(); } catch (_) {}
          activeAnim = null;
        }
        await new Promise((resolve) => {
          let done = false;
          const finish = () => { if (!done) { done = true; resolve(); } };
          backAnim.onfinish = finish;
          backAnim.oncancel = finish;
          setTimeout(finish, returnPopMs + 45);
        });
      } finally {
        forceSnapHome();
      }
    };
  }

  function emitCasterChargeSparks(unitId, element) {
    const center = getUnitArenaCenter(unitId);
    if (!center || !ensureBattleVfxCanvas()) return;
    const pal = getVfxPalette(element);
    for (let i = 0; i < 14; i++) {
      const p = allocParticle();
      const angle = (Math.PI * 2 * i) / 14 + Math.random() * 0.3;
      const dist = 36 + Math.random() * 24;
      p.active = true;
      p.x = center.x + Math.cos(angle) * dist;
      p.y = center.y + Math.sin(angle) * dist;
      p.vx = -Math.cos(angle) * 185;
      p.vy = -Math.sin(angle) * 185;
      p.ax = 0;
      p.ay = 0;
      p.drag = 0.96;
      p.size = 2.8;
      p.endSize = 0.6;
      p.life = 0;
      p.maxLife = 0.22 / Math.min(1.6, getSpeedMult());
      p.color = pal.primary;
      p.core = pal.core;
      p.shape = 1;
    }
    wakeCanvasLoop();
  }

  async function startMeleeDash(actor, targetId, element, opts = {}) {
    const noopReturn = async () => {};
    if (!actor || !targetId || actor.id === targetId || actor.isColossalBoss || actor.isWorldBossAdd) {
      if (actor) {
        triggerShortLunge(actor.id, actor.team === 'A' ? 1 : -1);
        await waitScaled(120);
      }
      return noopReturn;
    }

    const tile = $(`unit-tile-${actor.id}`);
    const rig = $(`dash-rig-${actor.id}`) || $(`sprite-wrap-${actor.id}`);
    const from = getUnitArenaCenter(actor.id);
    const to = getUnitArenaCenter(targetId);
    if (!tile || !rig || !from || !to) {
      triggerShortLunge(actor.id, actor.team === 'A' ? 1 : -1);
      await waitScaled(120);
      return noopReturn;
    }

    // Cancel any previous lingering dash animation on this rig cleanly
    if (rig._dashAnim) {
      try { rig._dashAnim.cancel(); } catch (_) {}
      rig._dashAnim = null;
    }

    const isHeavySlam = opts?.style === 'heavy_slam';
    const dir = to.x >= from.x ? 1 : -1;
    const stopOffset = isHeavySlam ? 50 : 54;
    const rawDx = to.x - from.x;
    const dx = Math.round(Math.abs(rawDx) > stopOffset ? rawDx - dir * stopOffset : rawDx * 0.5);
    const dy = Math.round((to.y - from.y) * 0.92);
    const pal = getVfxPalette(element || actor.element);
    const boxSize = getUnitBoxSize(actor.id);
    const speed = getSpeedMult();
    // Enforce smooth minimum glide windows across 1x / 2x / 3x so iOS WebKit always interpolates frames cleanly
    const dashMs = Math.max(125, Math.round((isHeavySlam ? 230 : 205) / speed));
    const returnMs = Math.max(110, Math.round(180 / speed));

    let activeAnim = null;
    let backAnim = null;
    let returned = false;

    const forceSnapHome = () => {
      returned = true;
      _activeDashResets.delete(forceSnapHome);
      if (activeAnim) {
        try { activeAnim.cancel(); } catch (_) {}
        activeAnim = null;
      }
      if (backAnim) {
        try { backAnim.cancel(); } catch (_) {}
        backAnim = null;
      }
      if (rig._dashAnim) {
        try { rig._dashAnim.cancel(); } catch (_) {}
        rig._dashAnim = null;
      }
      rig.style.transform = '';
      tile.classList.remove('is-dashing');
    };
    _activeDashResets.add(forceSnapHome);

    tile.classList.add('is-dashing');

    // Two-frame rAF handoff lets iOS WebKit promote the z-index / dash layer cleanly before frame 0 starts
    await waitTwoFrames();
    if (!rig.isConnected || returned) {
      forceSnapHome();
      return noopReturn;
    }

    // Spawn 2-3 faded tinted afterimage ghosts along the dash trajectory using cached dimensions
    const ghostFracs = speed >= 3 ? [0.3, 0.7] : [0.18, 0.48, 0.78];
    ghostFracs.forEach((frac, idx) => {
      setTimeout(() => {
        spawnDashAfterimage(
          actor,
          from.x + dx * frac,
          from.y + dy * frac - (isHeavySlam ? Math.sin(frac * Math.PI) * 14 : 0),
          boxSize.width || 96,
          boxSize.height || 96,
          pal.primary,
          0.32 + idx * 0.08
        );
      }, Math.round(dashMs * frac * 0.68));
    });

    // Dust/spark burst & whoosh SFX at takeoff
    playSfx('whoosh');
    emitHitSparks(from.x, from.y + 22, element || actor.element, { count: isHeavySlam ? 10 : 7, dirX: -dir });

    if (typeof rig.animate === 'function') {
      const keyframes = isHeavySlam
        ? [
            { transform: 'translate3d(0, 0, 0) scale(1, 1)', offset: 0 },
            { transform: `translate3d(${Math.round(dx * 0.25)}px, ${Math.round(dy * 0.25) - 18}px, 0) scale(0.95, 1.07)`, offset: 0.34 },
            { transform: `translate3d(${Math.round(dx * 0.82)}px, ${Math.round(dy * 0.82) - 14}px, 0) scale(0.97, 1.05)`, offset: 0.74 },
            { transform: `translate3d(${dx}px, ${dy + 3}px, 0) scale(1.08, 0.91)`, offset: 1 },
          ]
        : [
            { transform: 'translate3d(0, 0, 0)', offset: 0 },
            { transform: `translate3d(${-dir * 8}px, 2px, 0)`, offset: 0.18 },
            { transform: `translate3d(${dx}px, ${dy}px, 0)`, offset: 1 },
          ];
      activeAnim = rig.animate(
        keyframes,
        { duration: dashMs, easing: isHeavySlam ? 'cubic-bezier(0.32, 0, 0.22, 1)' : 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
      );
      rig._dashAnim = activeAnim;
      await new Promise((resolve) => {
        let done = false;
        const finish = () => { if (!done) { done = true; resolve(); } };
        activeAnim.onfinish = finish;
        activeAnim.oncancel = finish;
        setTimeout(finish, dashMs + 70);
      });
    } else {
      await waitScaled(140);
    }

    if (!rig.isConnected || returned) {
      forceSnapHome();
      return noopReturn;
    }

    return async function returnHome(immediate = false) {
      if (returned) return;
      if (immediate || !rig.isConnected || typeof rig.animate !== 'function') {
        forceSnapHome();
        return;
      }
      returned = true;
      try {
        backAnim = rig.animate(
          [
            { transform: `translate3d(${dx}px, ${dy}px, 0)` },
            { transform: 'translate3d(0, 0, 0)' },
          ],
          { duration: returnMs, easing: 'cubic-bezier(0.25, 0.85, 0.35, 1)', fill: 'forwards' }
        );
        rig._dashAnim = backAnim;
        // Wait for backAnim to commit its first compositor frame BEFORE cancelling activeAnim (prevents iOS 1-frame snap to 0,0)
        try {
          if (backAnim.ready) await Promise.race([backAnim.ready, new Promise((r) => setTimeout(r, 32))]);
        } catch (_) {}
        if (activeAnim) {
          try { activeAnim.cancel(); } catch (_) {}
          activeAnim = null;
        }
        await new Promise((resolve) => {
          let done = false;
          const finish = () => { if (!done) { done = true; resolve(); } };
          backAnim.onfinish = finish;
          backAnim.oncancel = finish;
          setTimeout(finish, returnMs + 60);
        });
      } finally {
        forceSnapHome();
      }
    };
  }

  function ensureBattleVfxLayer(clear = false) {
    const arena = $('battle-arena');
    if (!arena) return null;
    let layer = $('battle-vfx-layer');
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'battle-vfx-layer';
      layer.className = 'pointer-events-none absolute inset-0 overflow-hidden';
      const banner = $('skill-banner-container');
      if (banner && banner.parentElement === arena) {
        arena.insertBefore(layer, banner);
      } else {
        arena.appendChild(layer);
      }
    }
    ensureBattleVfxCanvas();
    ensureDamagePool();
    if (clear) {
      clearCanvas();
      clearDamagePool();
      resetCamera();
      layer.innerHTML = '';
      arena.querySelectorAll(':scope > .vfx-ult-dim').forEach((n) => n.remove());
      const callouts = $('combat-callout-stack');
      if (callouts) callouts.innerHTML = '';
    }
    return layer;
  }

  function triggerArenaShake(config = false) {
    if (prefersReducedMotion()) return;
    const arena = $('battle-arena');
    if (!arena) return;

    const opts = typeof config === 'object' && config !== null
      ? config
      : { tier: config ? 'heavy' : 'light' };
    const tier = opts.tier || 'light';
    const dirX = opts.dirX === -1 ? -1 : 1;
    const speed = getSpeedMult();
    const speedFactor = speed >= 3 ? 0.72 : speed >= 2 ? 0.84 : 1;

    if (typeof arena.animate === 'function') {
      if (_arenaShakeAnim) {
        try { _arenaShakeAnim.cancel(); } catch (_) {}
        _arenaShakeAnim = null;
      }

      let keyframes;
      let baseDur = 180;
      if (tier === 'kick') {
        baseDur = 155;
        keyframes = [
          { transform: 'translate3d(0, 0, 0)', offset: 0 },
          { transform: `translate3d(${dirX * 6}px, -1px, 0)`, offset: 0.2 },
          { transform: `translate3d(${-dirX * 3.5}px, 1px, 0)`, offset: 0.52 },
          { transform: `translate3d(${dirX * 1.5}px, 0, 0)`, offset: 0.78 },
          { transform: 'translate3d(0, 0, 0)', offset: 1 },
        ];
      } else if (tier === 'intercept') {
        baseDur = 190;
        keyframes = [
          { transform: 'translate3d(0, 0, 0)', offset: 0 },
          { transform: `translate3d(${dirX * 7}px, -2px, 0)`, offset: 0.18 },
          { transform: `translate3d(${-dirX * 4.5}px, 2px, 0)`, offset: 0.46 },
          { transform: `translate3d(${dirX * 2}px, -1px, 0)`, offset: 0.74 },
          { transform: 'translate3d(0, 0, 0)', offset: 1 },
        ];
      } else if (tier === 'slam') {
        baseDur = 215;
        keyframes = [
          { transform: 'translate3d(0, 0, 0)', offset: 0 },
          { transform: 'translate3d(0, 6px, 0)', offset: 0.18 },
          { transform: 'translate3d(-2px, -3px, 0)', offset: 0.46 },
          { transform: 'translate3d(1.5px, 2px, 0)', offset: 0.74 },
          { transform: 'translate3d(0, 0, 0)', offset: 1 },
        ];
      } else if (tier === 'colossal') {
        baseDur = 255;
        keyframes = [
          { transform: 'translate3d(0, 0, 0)', offset: 0 },
          { transform: 'translate3d(0, 9px, 0)', offset: 0.16 },
          { transform: 'translate3d(-4px, -4px, 0)', offset: 0.4 },
          { transform: 'translate3d(3px, 3px, 0)', offset: 0.65 },
          { transform: 'translate3d(-2px, -1px, 0)', offset: 0.84 },
          { transform: 'translate3d(0, 0, 0)', offset: 1 },
        ];
      } else {
        const amp = tier === 'heavy' ? 5 : 3;
        baseDur = tier === 'heavy' ? 235 : 175;
        keyframes = [
          { transform: 'translate3d(0, 0, 0)', offset: 0 },
          { transform: `translate3d(${-amp}px, ${Math.round(amp * 0.4)}px, 0)`, offset: 0.2 },
          { transform: `translate3d(${amp}px, ${-Math.round(amp * 0.4)}px, 0)`, offset: 0.45 },
          { transform: `translate3d(${-Math.round(amp * 0.5)}px, 1px, 0)`, offset: 0.72 },
          { transform: 'translate3d(0, 0, 0)', offset: 1 },
        ];
      }

      const anim = arena.animate(keyframes, {
        duration: Math.max(95, Math.round(baseDur * speedFactor)),
        easing: 'ease-out',
        fill: 'none',
      });
      _arenaShakeAnim = anim;
      const clear = () => { if (_arenaShakeAnim === anim) _arenaShakeAnim = null; };
      anim.onfinish = clear;
      anim.oncancel = clear;
      return;
    }

    const fallbackCls = tier === 'slam' || tier === 'colossal'
      ? 'anim-arena-shake-slam'
      : tier === 'kick' || tier === 'intercept'
        ? 'anim-arena-shake-kick'
        : tier === 'heavy'
          ? 'arena-crit-ult-shake'
          : 'anim-arena-shake';
    arena.classList.remove('anim-arena-shake', 'arena-crit-ult-shake', 'anim-arena-shake-kick', 'anim-arena-shake-slam');
    requestAnimationFrame(() => arena.classList.add(fallbackCls));
  }

  function getUnitArenaCenter(unitId) {
    if (!unitId) return null;
    if (!_slotCoordCache.valid) {
      cacheBattleSlotCoords();
    }
    let cached = _slotCoordCache.units.get(unitId);
    if (!cached) {
      // Lazy single-pass refresh if unit was just added (e.g., World Boss flank core)
      cacheBattleSlotCoords();
      cached = _slotCoordCache.units.get(unitId);
    }
    return cached ? { x: cached.x, y: cached.y } : null;
  }

  function getUnitBoxSize(unitId) {
    if (!unitId) return { width: 96, height: 96 };
    if (!_slotCoordCache.valid) {
      cacheBattleSlotCoords();
    }
    const cached = _slotCoordCache.units.get(unitId);
    return cached ? { width: cached.width, height: cached.height } : { width: 96, height: 96 };
  }

  function spawnUltFlash(color) {
    const layer = ensureBattleVfxLayer(false);
    if (!layer) return;
    const flash = document.createElement('div');
    flash.className = 'vfx-ult-flash';
    flash.style.setProperty('--vfx-color', color || '#fbbf24');
    layer.appendChild(flash);
    setTimeout(() => flash.remove(), Math.max(260, Math.round(520 / getSpeedMult())));
  }

  function spawnAoeShockwave(targetTeam, color) {
    if (!_slotCoordCache.valid) {
      cacheBattleSlotCoords();
    }
    const teamCenter = _slotCoordCache.teamCenters[targetTeam === 'A' ? 'A' : 'B'];
    if (!teamCenter) return;

    emitShockwaveRing(teamCenter.x, teamCenter.y, color || '#fbbf24', {
      startR: 18,
      endR: Math.max(120, Math.min(220, teamCenter.width * 0.58)),
      width: 6,
      durationMs: 440,
    });
    emitHitSparks(teamCenter.x, teamCenter.y, color || '#fbbf24', { count: 22, isHeavy: true });
  }

  function spawnUnitAuraVfx(unitId, variant = 'heal') {
    const center = getUnitArenaCenter(unitId);
    if (!center) return;
    emitAuraMotes(center.x, center.y, variant);
  }

  function spawnImpactRing(x, y, color, isHeavy = false) {
    emitShockwaveRing(x, y, color || '#38bdf8', {
      startR: 8,
      endR: isHeavy ? 62 : 42,
      width: isHeavy ? 5 : 3.5,
      durationMs: isHeavy ? 310 : 250,
    });
  }

  function launchElementalProjectile(attackerId, targetId, element, isHeavy = false) {
    if (!attackerId || !targetId || attackerId === targetId) {
      return Promise.resolve();
    }
    const from = getUnitArenaCenter(attackerId);
    const to = getUnitArenaCenter(targetId);
    if (!from || !to) return Promise.resolve();
    return emitCanvasProjectile(from.x, from.y, to.x, to.y, element || 'light', {
      isHeavy,
      durationMs: isHeavy ? 175 : 155,
    });
  }

  // ========================================================================
  // FLOATING POPUPS, CALLOUTS, ULTIMATE CUT-INS & BOSS BANNERS
  // ========================================================================

  function splitDamageExact(total, count) {
    const safeTotal = Math.max(1, Math.round(Number(total) || 1));
    const hits = Math.max(1, Math.min(4, Math.floor(count)));
    if (hits <= 1 || safeTotal < hits) return [safeTotal];

    const weightsByCount = {
      2: [0.43, 0.57],
      3: [0.28, 0.32, 0.40],
      4: [0.20, 0.23, 0.26, 0.31],
    };
    const weights = weightsByCount[hits] || Array(hits).fill(1 / hits);
    const parts = [];
    let running = 0;
    for (let i = 0; i < hits - 1; i++) {
      const part = Math.max(1, Math.round(safeTotal * weights[i]));
      parts.push(part);
      running += part;
    }
    const remainder = safeTotal - running;
    if (remainder >= 1) {
      parts.push(remainder);
    } else {
      parts.push(1);
      let excess = 1 - remainder;
      for (let i = parts.length - 2; i >= 0 && excess > 0; i--) {
        const take = Math.min(excess, parts[i] - 1);
        parts[i] -= take;
        excess -= take;
      }
    }
    return parts;
  }

  function spawnMultiHitDamagePopups(unitId, totalDisplay, hitCount, finalLabelPrefix, finalLabelSuffix, finalVariant, finalStyle) {
    const parts = splitDamageExact(totalDisplay, hitCount);
    const dxPattern = [-22, 20, -14, 14];
    const arcPattern = [-26, 26, -18, 22];
    const speed = getSpeedMult();
    const stepMs = Math.max(32, Math.round(56 / speed));
    const lifeMs = Math.max(300, Math.round(820 / speed));

    parts.forEach((partVal, idx) => {
      const isFinal = idx === parts.length - 1;
      setTimeout(() => {
        spawnPooledDamageNumber(
          unitId,
          isFinal ? `${finalLabelPrefix}-${partVal}${finalLabelSuffix}` : `-${partVal}`,
          {
            variant: isFinal ? (finalVariant || 'normal') : 'subhit',
            dx: dxPattern[idx % dxPattern.length],
            dy: -idx * 12,
            arcX: arcPattern[idx % arcPattern.length],
            lifeMs,
            inlineStyle: isFinal ? finalStyle : null,
          }
        );
      }, idx * stepMs);
    });
  }

  function spawnFloatingPopup(unitId, text, styleClass = 'text-white text-[16px]', inlineStyle = null) {
    const tile = $(`unit-tile-${unitId}`);
    if (!tile) return;
    const speed = getSpeedMult();
    const lifeMs = Math.max(320, Math.round(960 / speed));
    const lane = allocatePopupSlot(unitId, Math.round(lifeMs * 0.75));

    const pop = document.createElement('div');
    pop.className = `floating-popup ${styleClass}`;
    pop.textContent = text;
    pop.style.animationDuration = `${lifeMs}ms`;
    pop.style.setProperty('--popup-x', `${lane.jitterX}px`);
    pop.style.setProperty('--popup-y', `${lane.offsetY}px`);
    if (inlineStyle) {
      if (inlineStyle.color) pop.style.color = inlineStyle.color;
      if (inlineStyle.textShadow) pop.style.textShadow = inlineStyle.textShadow;
    }
    tile.appendChild(pop);
    setTimeout(() => pop.remove(), lifeMs + 40);
  }

  function ensureCombatCalloutStack(clear = false) {
    const arena = $('battle-arena');
    if (!arena) return null;
    let stack = $('combat-callout-stack');
    if (!stack) {
      stack = document.createElement('div');
      stack.id = 'combat-callout-stack';
      arena.appendChild(stack);
    }
    if (clear) stack.innerHTML = '';
    return stack;
  }

  function spawnCombatCallout({ icon = '✦', iconImg = '', title = '', sub = '', variant = '', durationMs = 1050 } = {}) {
    const stack = ensureCombatCalloutStack(false);
    if (!stack || !title) return;
    while (stack.children.length >= 2) {
      stack.firstElementChild?.remove();
    }
    const lifeMs = Math.max(560, Math.round(durationMs / getSpeedMult()));
    const badge = document.createElement('div');
    badge.className = `combat-callout-badge${variant ? ` ${variant}` : ''}`;
    badge.style.setProperty('--callout-ms', `${lifeMs}ms`);
    const fallbackIconHTML = renderUiIcon(icon === '✦' ? 'star' : icon, 'rq-icon-sm text-amber-300');
    const iconHTML = iconImg
      ? `<span class="inline-flex items-center justify-center"><img src="${iconImg}" alt="" draggable="false" class="callout-crest-img" onerror="this.style.display='none'; if(this.nextElementSibling) this.nextElementSibling.style.display='inline-flex';" /><span style="display:none" class="items-center justify-center">${fallbackIconHTML}</span></span>`
      : renderIconGlyph(icon, 'rq-icon-sm text-amber-300');
    badge.innerHTML = `
      <span class="inline-flex items-center gap-1.5">${iconHTML}<span>${title}</span></span>
      ${sub ? `<span class="callout-sub">• ${sub}</span>` : ''}
    `;
    stack.appendChild(badge);
    setTimeout(() => badge.remove(), lifeMs + 50);
  }

  function showUltimateCutIn(actor, skillName) {
    const container = $('skill-banner-container');
    const vfxLayer = ensureBattleVfxLayer(false);
    if (!container || !actor) return 0;

    const cutInMs = getSpeedMult() >= 2 ? 290 : 450;
    const el = ELEMENTS[actor.element] || ELEMENTS.light;
    const isEnemy = actor.team === 'B';
    const spriteId = actor.templateId || 'fire_striker_pyroclaw';
    const stars = Math.max(1, Math.min(5, Number(actor.stars || 3)));
    const fallbackCall = `window.AetherReliquary.Data._fallbackSprite(this,'${spriteId}',${stars},true)`;

    const arena = $('battle-arena');
    if (arena) {
      arena.querySelectorAll(':scope > .vfx-ult-dim').forEach((n) => n.remove());
      const dim = document.createElement('div');
      dim.className = 'vfx-ult-dim';
      dim.style.setProperty('--cutin-ms', `${cutInMs}ms`);
      arena.appendChild(dim);
      setTimeout(() => dim.remove(), cutInMs + 60);
    }

    const banner = document.createElement('div');
    banner.className = `ult-cutin-banner ${isEnemy ? 'ult-cutin-from-right' : 'ult-cutin-from-left'}`;
    banner.style.setProperty('--cutin-accent', el.color || '#cfa152');
    banner.style.setProperty('--cutin-ms', `${cutInMs}ms`);
    const spriteSrc = typeof getCreatureSpritePath === 'function'
      ? getCreatureSpritePath(spriteId)
      : `assets/sprites/${spriteId}.webp`;
    banner.innerHTML = `
      <div class="ult-cutin-frame">
        <div class="ult-cutin-stripe"></div>
        <div class="ult-cutin-sprite">
          <img src="${spriteSrc}" alt="${actor.name}" draggable="false" onerror="${fallbackCall}" />
        </div>
        <div class="ult-cutin-meta">
          <div class="ult-cutin-kicker inline-flex items-center gap-1">★ ULTIMATE • ${renderElementIcon(actor.element, 'rq-icon-xs')} ${actor.name}</div>
          <div class="ult-cutin-title">${skillName}</div>
        </div>
      </div>
    `;
    container.innerHTML = '';
    container.appendChild(banner);
    setTimeout(() => {
      if (banner.parentElement) banner.remove();
    }, cutInMs + 50);
    return cutInMs;
  }

  function triggerBossPhaseTransition({
    kicker = 'BOSS PHASE',
    title = '',
    subtitle = '',
    color = '#f43f5e',
    intenseShake = false,
    soundMode = 'phase',
  } = {}) {
    const container = $('skill-banner-container');
    const vfxLayer = ensureBattleVfxLayer(false);
    const phaseMs = getSpeedMult() >= 2 ? 560 : 880;

    if (soundMode === 'polarity_light') playSfx('polarityShift', true);
    else if (soundMode === 'polarity_shadow') playSfx('polarityShift', false);
    else playSfx('bossPhase');

    triggerArenaShake(Boolean(intenseShake));

    if (vfxLayer) {
      vfxLayer.querySelectorAll('.vfx-phase-vignette').forEach((n) => n.remove());
      const vig = document.createElement('div');
      vig.className = 'vfx-phase-vignette';
      vig.style.setProperty('--phase-color', color);
      vig.style.setProperty('--phase-ms', `${phaseMs}ms`);
      vfxLayer.appendChild(vig);
      setTimeout(() => vig.remove(), phaseMs + 60);
    }

    if (container && title) {
      const banner = document.createElement('div');
      banner.className = 'boss-phase-banner';
      banner.style.setProperty('--phase-color', color);
      banner.style.setProperty('--phase-ms', `${phaseMs}ms`);
      banner.innerHTML = `
        <div class="boss-phase-kicker">${kicker}</div>
        <div class="boss-phase-title">${title}</div>
        ${subtitle ? `<div class="boss-phase-sub">${subtitle}</div>` : ''}
      `;
      container.innerHTML = '';
      container.appendChild(banner);
      setTimeout(() => {
        if (banner.parentElement) banner.remove();
      }, phaseMs + 50);
    }
    return phaseMs;
  }

  function showSkillBanner(actorName, skillName, isUltimate, element) {
    const el = ELEMENTS[element] || ELEMENTS.light;
    const container = $('skill-banner-container');
    if (!container) return;
    const div = document.createElement('div');
    div.className = `skill-banner-anim battle-skill-banner ${isUltimate ? 'is-ultimate' : 'is-basic'}`;
    div.innerHTML = `
      <div class="text-[9px] font-extrabold uppercase tracking-widest inline-flex items-center justify-center gap-1 ${isUltimate ? 'text-amber-300' : 'text-amber-200/90'}">
        ${isUltimate ? '★ ULTIMATE UNLEASHED ★' : `${renderElementIcon(element, 'rq-icon-xs')} ${actorName}`}
      </div>
      <div class="font-display text-sm font-extrabold text-white tracking-wide">${isUltimate ? actorName + ' • ' : ''}${skillName}</div>
    `;
    container.innerHTML = '';
    container.appendChild(div);
    setTimeout(() => div.remove(), 1100 / getSpeedMult());
  }

  function showBossIntroBanner(stage, bossUnit) {
    if (!stage?.boss || !bossUnit) return;
    const el = ELEMENTS[bossUnit.element] || ELEMENTS.fire;
    const container = $('skill-banner-container');
    if (!container) return;
    const div = document.createElement('div');
    div.id = 'boss-intro-banner';
    div.className = 'boss-intro-anim battle-boss-intro-banner';
    div.innerHTML = `
      <div class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/25 border border-rose-400/60 text-[9px] font-extrabold uppercase tracking-widest text-amber-300">
        ${renderUiIcon('crown', 'rq-icon-xs')} ${stage.label || (stage.chapter ? `Chapter ${stage.chapter}` : 'Reliquary')} Boss Encounter
      </div>
      <div class="font-display text-base font-extrabold text-white tracking-wide mt-1 inline-flex items-center justify-center gap-1">
        ${renderElementIcon(bossUnit.element, 'rq-icon-sm')} ${bossUnit.name} <span class="text-amber-300">— ${stage.boss.title}</span>
      </div>
      <div class="rq-well-recessed battle-boss-intro-passive mt-1.5 px-2.5 py-1.5 rounded-lg text-[10px] text-rose-100/95 leading-snug">
        <b class="text-amber-300">${stage.boss.passiveName}:</b> ${stage.boss.passiveDesc}
      </div>
    `;
    container.innerHTML = '';
    container.appendChild(div);
    setTimeout(() => div.remove(), 1500 / getSpeedMult());
  }

  // ========================================================================
  // BATTLE EVENT PLAYBACK ORCHESTRATOR
  // ========================================================================

  async function animateEvents(events, actor, runToken) {
    let actionIsUltimate = false;
    let actionArchetype = 'projectile_volley';
    let aoeVolleyLaunched = false;
    let aoeHitSoundPlayed = false;
    let ultHitStopDone = false;
    let coreSummonBannerShown = false;
    let activeDashReturn = null;

    const getSession = () => getState()?.battleSession || null;
    const isStale = () => runToken !== getState()?.battleRunToken;
    const findUnitName = (uid, fallback = 'Unit') =>
      getSession()?.units.find((u) => u.id === uid)?.name || fallback;

    const finishActiveDash = async (immediate = false) => {
      if (typeof activeDashReturn === 'function') {
        const fn = activeDashReturn;
        activeDashReturn = null;
        await fn(immediate);
      }
    };

    try {
      for (const ev of events) {
        if (isStale()) return;

        if (ev.type === 'ACTION_START') {
          await finishActiveDash();
          actionIsUltimate = Boolean(ev.isUltimate);
          aoeVolleyLaunched = false;
          aoeHitSoundPlayed = false;
          const castActor = actor || getSession()?.units.find((u) => u.id === ev.actorId);
          const castElement = castActor?.element || 'light';
          const elColor = ELEMENTS[castElement]?.color || '#fbbf24';
          actionArchetype = resolveSkillArchetype(castActor, actionIsUltimate, events);
          const actionDmgEvents = events.filter((e) => e.type === 'DAMAGE');

          _hooks.setBattleTicker(`${ev.actorName} uses ${ev.skillName}!`);
          _hooks.appendBattleLog(
            `${ev.actorName} casts ${ev.isUltimate ? '★ ' : ''}${ev.skillName}`,
            ev.isUltimate ? '🌟' : '⚔️',
            ev.isUltimate ? 'crit' : 'neutral'
          );

          if (ev.isUltimate) {
            playSfx('ultimate');
            triggerUnitAnimation(ev.actorId, 'anim-ult');
            spawnUltFlash(elColor);
            spotlightUltCaster(ev.actorId, castElement);
            _hooks.refreshAllUnitVisuals();
            if (castActor && !castActor.isWorldBossAdd) {
              const cutInMs = showUltimateCutIn(castActor, ev.skillName);
              await new Promise((r) => setTimeout(r, cutInMs));
            } else {
              triggerArenaShake();
              showSkillBanner(ev.actorName, ev.skillName, true, castElement);
              await waitScaled(420);
            }
            if (isStale()) return;
            // Release caster spotlight right as the attack launches so targets are bright on impact
            clearUltSpotlight();
          }

          // Execute Role-Based Skill Choreography by vfxArchetype
          if (actionArchetype === 'support_aura') {
            triggerUnitAnimation(ev.actorId, 'anim-cast-lift');
            spawnUnitAuraVfx(ev.actorId, 'buff');
            await waitScaled(140);
          } else if (actionArchetype === 'sky_drop' && actionDmgEvents.length > 0) {
            aoeVolleyLaunched = true;
            playSfx('whoosh');
            const wrap = $(`sprite-wrap-${ev.actorId}`);
            if (wrap) wrap.style.setProperty('--recoil-dir', castActor?.team === 'B' ? '1' : '-1');
            triggerUnitAnimation(ev.actorId, 'anim-cast-recoil');
            emitCasterChargeSparks(ev.actorId, castElement);
            await Promise.all(
              actionDmgEvents.map((dmgEv, idx) =>
                waitScaled(idx * 40).then(() => {
                  if (isStale()) return;
                  const tc = getUnitArenaCenter(dmgEv.targetId);
                  if (!tc) return;
                  return emitSkyDrop(tc.x, tc.y, castElement, { durationMs: 185 });
                })
              )
            );
            if (isStale()) return;
            playSfx('explosion');
            triggerArenaShake(actionIsUltimate);
          } else if (actionArchetype === 'beam_sweep' && actionDmgEvents.length > 0) {
            aoeVolleyLaunched = true;
            const wrap = $(`sprite-wrap-${ev.actorId}`);
            if (wrap) wrap.style.setProperty('--recoil-dir', castActor?.team === 'B' ? '1' : '-1');
            triggerUnitAnimation(ev.actorId, 'anim-cast-recoil');
            emitCasterChargeSparks(ev.actorId, castElement);
            await waitScaled(85);
            if (isStale()) return;
            const fromCenter = getUnitArenaCenter(ev.actorId);
            if (fromCenter) {
              await Promise.all(
                actionDmgEvents.map((dmgEv, idx) =>
                  waitScaled(idx * 42).then(() => {
                    if (isStale()) return;
                    const tc = getUnitArenaCenter(dmgEv.targetId);
                    if (!tc) return;
                    emitBeamSweep(fromCenter.x, fromCenter.y, tc.x, tc.y, castElement, {
                      width: actionIsUltimate ? 26 : 18,
                      durationMs: actionIsUltimate ? 340 : 250,
                    });
                  })
                )
              );
              await waitScaled(110);
            }
            if (isStale()) return;
          } else if (actionArchetype === 'blink' && actionDmgEvents.length > 0) {
            aoeVolleyLaunched = true;
            const primaryTargetId = actionDmgEvents[0].targetId;
            activeDashReturn = await startBlinkStrike(castActor, primaryTargetId, castElement);
            if (isStale()) return;
          } else if (actionArchetype === 'heavy_slam' && actionDmgEvents.length > 0) {
            aoeVolleyLaunched = true;
            if (castActor?.isColossalBoss || castActor?.isWorldBossAdd) {
              // Colossal World Bosses stay anchored in their 3-column flank grid
              triggerColossalSlamRecoil(ev.actorId);
              playSfx('whoosh');
              if (actionDmgEvents.length >= 2) {
                spawnAoeShockwave(castActor?.team === 'A' ? 'B' : 'A', elColor);
              }
              await waitScaled(145);
            } else {
              const primaryTargetId = actionDmgEvents[0].targetId;
              activeDashReturn = await startMeleeDash(castActor, primaryTargetId, castElement, { style: 'heavy_slam' });
            }
            if (isStale()) return;
          } else if (actionArchetype === 'dash_slash' && actionDmgEvents.length > 0) {
            aoeVolleyLaunched = true;
            const primaryTargetId = actionDmgEvents[0].targetId;
            activeDashReturn = await startMeleeDash(castActor, primaryTargetId, castElement);
            if (isStale()) return;
          } else if (actionDmgEvents.length >= 2) {
            // Multi-target projectile volley
            aoeVolleyLaunched = true;
            playSfx('whoosh');
            const wrap = $(`sprite-wrap-${ev.actorId}`);
            if (wrap) wrap.style.setProperty('--recoil-dir', castActor?.team === 'B' ? '1' : '-1');
            triggerUnitAnimation(ev.actorId, 'anim-cast-recoil');
            const targetTeam = castActor?.team === 'A' ? 'B' : 'A';
            spawnAoeShockwave(targetTeam, elColor);
            await Promise.all(
              actionDmgEvents.map((dmgEv, idx) =>
                waitScaled(idx * 45).then(() => {
                  if (isStale()) return;
                  return launchElementalProjectile(dmgEv.actorId || castActor?.id, dmgEv.targetId, castElement, actionIsUltimate);
                })
              )
            );
            if (isStale()) return;
          } else if (!ev.isUltimate) {
            const wrap = $(`sprite-wrap-${ev.actorId}`);
            if (wrap) wrap.style.setProperty('--recoil-dir', castActor?.team === 'B' ? '1' : '-1');
            triggerUnitAnimation(ev.actorId, 'anim-cast-recoil');
            await waitScaled(90);
          }
        } else if (ev.type === 'DAMAGE') {
        const attacker = actor || getSession()?.units.find((u) => u.id === ev.actorId);
        const attackerId = ev.actorId || attacker?.id;
        const attackerElement = attacker?.element || 'light';
        const targetName = ev.targetName || findUnitName(ev.targetId);
        if (!aoeVolleyLaunched) {
          await launchElementalProjectile(attackerId, ev.targetId, attackerElement, ev.isCrit || actionIsUltimate);
          if (isStale()) return;
        }

        if (!aoeVolleyLaunched || !aoeHitSoundPlayed || ev.isCrit) {
          if (ev.isCrit) {
            playSfx('hit', true);
          } else if (actionArchetype === 'heavy_slam') {
            playSfx(attacker?.isColossalBoss || actionIsUltimate ? 'explosion' : 'hit', true);
          } else if (actionArchetype === 'dash_slash' || actionArchetype === 'blink') {
            playSfx('slash');
          } else if (actionArchetype === 'beam_sweep' && actionIsUltimate) {
            playSfx('explosion');
          } else {
            playSfx('hit', false);
          }
          aoeHitSoundPlayed = true;
        }
        // Canvas additive sparks, curved melee slash arcs & ground impact craters
        const hitCenter = getUnitArenaCenter(ev.targetId);
        const fromLeft = attacker?.team !== 'B';
        const isHeavySlamHit = actionArchetype === 'heavy_slam' || Boolean(attacker?.isColossalBoss);
        const isBlinkHit = actionArchetype === 'blink';
        if (hitCenter) {
          emitHitSparks(hitCenter.x, hitCenter.y, attackerElement, {
            isCrit: Boolean(ev.isCrit),
            isHeavy: Boolean(actionIsUltimate || isHeavySlamHit),
            dirX: fromLeft ? 1 : -1,
          });
          if (
            !isHeavySlamHit &&
            (actionArchetype === 'dash_slash' ||
              isBlinkHit ||
              attacker?.role === 'Striker' ||
              attacker?.role === 'Tank')
          ) {
            emitSlashArc(hitCenter.x, hitCenter.y, attackerElement, {
              isCrit: Boolean(ev.isCrit),
              isHeavy: Boolean(actionIsUltimate),
              isBlink: isBlinkHit,
              fromLeft,
            });
          }
        }
        if (isHeavySlamHit || actionIsUltimate || ev.isCrit) {
          spawnGroundCrater(ev.targetId, attackerElement, {
            heavy: Boolean(isHeavySlamHit || actionIsUltimate),
            isUltimate: Boolean(actionIsUltimate),
            colossal: Boolean(attacker?.isColossalBoss),
          });
        }
        // Combat Juice (Milestone 17B + v1.9.1): crisp 40ms speed-aware hit-stop + directional/tiered screen shake
        const shakeDirX = fromLeft ? 1 : -1;
        if (ev.isCrit && actionIsUltimate) {
          _hooks.triggerHaptic(25);
          triggerArenaShake({ tier: isHeavySlamHit ? 'colossal' : 'heavy', dirX: shakeDirX });
          if (!ultHitStopDone) {
            ultHitStopDone = true;
            await triggerHitStop(44);
            if (isStale()) return;
          }
        } else if (actionIsUltimate) {
          triggerArenaShake({ tier: attacker?.isColossalBoss ? 'colossal' : isHeavySlamHit ? 'slam' : 'heavy', dirX: shakeDirX });
          if (!ultHitStopDone) {
            ultHitStopDone = true;
            await triggerHitStop(40);
            if (isStale()) return;
          }
        } else if (ev.isCrit) {
          triggerArenaShake({
            tier: isHeavySlamHit ? (attacker?.isColossalBoss ? 'colossal' : 'slam') : (isBlinkHit || actionArchetype === 'dash_slash' ? 'kick' : 'light'),
            dirX: shakeDirX,
          });
          await triggerHitStop(40);
          if (isStale()) return;
        } else if (isHeavySlamHit) {
          triggerArenaShake({ tier: attacker?.isColossalBoss ? 'colossal' : 'slam' });
        }
        flashUnitFocus(ev.targetId, 520);
        triggerKnockback(ev.targetId, fromLeft, attackerElement);
        const totalDisplay = ev.value + (ev.shieldAbsorbed || 0);
        const elemDef = ELEMENTS[attackerElement] || ELEMENTS.light;
        let dmgVariant = 'normal';
        let inlineStyle = null;
        let labelPrefix = '';
        let labelSuffix = '';

        if (ev.isCrit) {
          dmgVariant = 'crit';
          inlineStyle = { textShadow: '0 0 14px rgba(251, 191, 36, 0.98), 0 2px 0 #020617, 0 4px 10px rgba(0,0,0,0.98)' };
          labelPrefix = 'CRIT ';
          labelSuffix = '!';
        } else if (ev.elementMultiplier > 1) {
          dmgVariant = 'weak';
          inlineStyle = {
            color: elemDef.secondary || '#fde68a',
            textShadow: `0 0 12px ${elemDef.glow || '#fbbf24'}, 0 2px 0 #020617, 0 4px 10px rgba(0,0,0,0.96)`,
          };
          labelSuffix = ' WEAK!';
        } else if (ev.elementMultiplier < 1) {
          dmgVariant = 'resist';
          labelSuffix = ' RESIST';
        }

        const isStriker = attacker?.role === 'Striker';
        let multiHitCount = 1;
        if (totalDisplay >= 80) {
          if (actionIsUltimate) {
            multiHitCount = (isStriker || ev.isCrit) ? 4 : 3;
          } else if (isStriker || aoeVolleyLaunched) {
            multiHitCount = ev.isCrit ? 3 : 2;
          }
        }

        if (multiHitCount > 1) {
          spawnMultiHitDamagePopups(ev.targetId, totalDisplay, multiHitCount, labelPrefix, labelSuffix, dmgVariant, inlineStyle);
        } else {
          spawnPooledDamageNumber(ev.targetId, `${labelPrefix}-${totalDisplay}${labelSuffix}`, {
            variant: dmgVariant,
            inlineStyle,
          });
        }
        if (ev.shieldAbsorbed > 0 && ev.value === 0) {
          spawnFloatingPopup(ev.targetId, 'ABSORBED', 'floating-popup-pill text-sky-200 text-[12px]');
        }
        const tagNote = ev.isCrit ? ' (CRIT!)' : ev.elementMultiplier > 1 ? ' (Weak)' : ev.elementMultiplier < 1 ? ' (Resist)' : '';
        const shieldNote = ev.shieldAbsorbed > 0 ? ` [${ev.shieldAbsorbed} shielded]` : '';
        _hooks.appendBattleLog(`${targetName} took ${totalDisplay} dmg${tagNote}${shieldNote}`, ev.isCrit ? '💥' : '⚔️', ev.isCrit ? 'crit' : 'damage');
        _hooks.refreshAllUnitVisuals();
        await waitScaled(aoeVolleyLaunched ? 45 : 90);
      } else if (ev.type === 'HEAL') {
        if (ev.value > 0) {
          const targetName = ev.targetName || findUnitName(ev.targetId);
          playSfx('heal');
          flashUnitFocus(ev.targetId, 460);
          triggerUnitAnimation(ev.targetId, 'anim-heal');
          spawnUnitAuraVfx(ev.targetId, 'heal');
          spawnPooledDamageNumber(ev.targetId, `+${ev.value} HP`, { variant: 'heal' });
          _hooks.appendBattleLog(`${targetName} healed +${ev.value} HP`, '💚', 'heal');
          _hooks.refreshAllUnitVisuals();
          await waitScaled(85);
        }
      } else if (ev.type === 'SHIELD_APPLIED') {
        const targetName = ev.targetName || findUnitName(ev.targetId);
        playSfx('shield');
        flashUnitFocus(ev.targetId, 440);
        spawnUnitAuraVfx(ev.targetId, 'shield');
        spawnFloatingPopup(ev.targetId, `SHIELD +${ev.value}`, 'floating-popup-pill text-sky-200 text-[13px]');
        _hooks.appendBattleLog(`${targetName} gained ${ev.value} Shield`, '🛡️', 'shield');
        _hooks.refreshAllUnitVisuals();
        await waitScaled(55);
      } else if (ev.type === 'STATUS_APPLIED') {
        const targetName = ev.targetName || findUnitName(ev.targetId);
        const statusMeta = {
          [STATUS_TYPES.STUN]:       { label: 'STUN!',     cls: 'floating-popup-pill text-yellow-200 text-[13px]', buff: false },
          [STATUS_TYPES.BURN]:       { label: 'BURN',      cls: 'floating-popup-pill text-orange-200 text-[12.5px]', buff: false },
          [STATUS_TYPES.POISON]:     { label: 'POISON',    cls: 'floating-popup-pill text-lime-200 text-[12.5px]',   buff: false },
          [STATUS_TYPES.SHOCK]:      { label: 'SHOCK',     cls: 'floating-popup-pill text-yellow-200 text-[12.5px]', buff: false },
          [STATUS_TYPES.HEAL]:       { label: 'REGEN',     cls: 'floating-popup-pill text-emerald-200 text-[12.5px]', buff: true },
          [STATUS_TYPES.ATK_UP]:     { label: 'ATK ↑',     cls: 'floating-popup-pill text-rose-200 text-[12.5px]',   buff: true },
          [STATUS_TYPES.ATK_DOWN]:   { label: 'ATK ↓',     cls: 'floating-popup-pill text-rose-300 text-[12.5px]',   buff: false },
          [STATUS_TYPES.DEF_UP]:     { label: 'DEF ↑',     cls: 'floating-popup-pill text-sky-200 text-[12.5px]',    buff: true },
          [STATUS_TYPES.DEF_DOWN]:   { label: 'DEF ↓',     cls: 'floating-popup-pill text-purple-200 text-[12.5px]', buff: false },
          [STATUS_TYPES.SPD_UP]:     { label: 'SPD ↑',     cls: 'floating-popup-pill text-cyan-200 text-[12.5px]',   buff: true },
          [STATUS_TYPES.SLOW]:       { label: 'SLOW',      cls: 'floating-popup-pill text-indigo-200 text-[12.5px]', buff: false },
          [STATUS_TYPES.TAUNT]:      { label: 'TAUNT!',    cls: 'floating-popup-taunt',                              buff: true },
          [STATUS_TYPES.DMG_REDUCE]: { label: 'DMG ↓',     cls: 'floating-popup-pill text-emerald-200 text-[12.5px]', buff: true },
          [STATUS_TYPES.THORNS]:     { label: 'THORNS',    cls: 'floating-popup-pill text-amber-200 text-[12.5px]',  buff: true },
          [STATUS_TYPES.COUNTER]:    { label: 'COUNTER',   cls: 'floating-popup-pill text-emerald-200 text-[12.5px]', buff: true },
          [STATUS_TYPES.HEAL_BLOCK]: { label: 'HEAL BLK',  cls: 'floating-popup-pill text-fuchsia-200 text-[12.5px]', buff: false },
          [STATUS_TYPES.IMMUNITY]:   { label: 'IMMUNE',    cls: 'floating-popup-pill text-amber-100 text-[12.5px]',  buff: true },
        };
        const meta = statusMeta[ev.status] || { label: ev.status, cls: 'floating-popup-pill text-amber-200 text-[12.5px]', buff: false };
        flashUnitFocus(ev.targetId, ev.status === STATUS_TYPES.TAUNT ? 700 : 420);
        if (meta.buff) {
          if (ev.status !== STATUS_TYPES.HEAL) playSfx('shield');
          spawnUnitAuraVfx(ev.targetId, ev.status === STATUS_TYPES.HEAL ? 'heal' : 'buff');
        }
        spawnFloatingPopup(ev.targetId, meta.label, meta.cls);
        if (ev.status === STATUS_TYPES.TAUNT) {
          _hooks.setBattleTicker(`${targetName} activates TAUNT, drawing all attacks!`);
          _hooks.appendBattleLog(`${targetName} activates TAUNT (forces single-target focus!)`, '🎯', 'taunt');
        } else {
          _hooks.appendBattleLog(`${targetName} gains ${meta.label}`, meta.buff ? '✨' : '🌀', 'status');
        }
        _hooks.refreshAllUnitVisuals();
        if (ev.status === STATUS_TYPES.SPD_UP || ev.status === STATUS_TYPES.SLOW) {
          _hooks.renderTurnOrderBar();
        }
        await waitScaled(ev.status === STATUS_TYPES.TAUNT ? 110 : 45);
      } else if (ev.type === 'STATUS_BLOCKED') {
        const targetName = ev.targetName || findUnitName(ev.targetId);
        playSfx('shield');
        flashUnitFocus(ev.targetId, 400);
        spawnUnitAuraVfx(ev.targetId, 'shield');
        spawnFloatingPopup(ev.targetId, 'IMMUNE!', 'floating-popup-pill text-amber-100 text-[13px]');
        _hooks.appendBattleLog(`${targetName} blocked debuff with Immunity`, '✨', 'shield');
        await waitScaled(60);
      } else if (ev.type === 'STATUS_CLEANSED') {
        const targetName = ev.targetName || findUnitName(ev.targetId);
        playSfx('heal');
        flashUnitFocus(ev.targetId, 400);
        spawnUnitAuraVfx(ev.targetId, 'cleanse');
        spawnFloatingPopup(ev.targetId, 'CLEANSE', 'floating-popup-pill text-sky-200 text-[13px]');
        _hooks.appendBattleLog(`${targetName} cleansed debuffs`, '💧', 'heal');
        _hooks.refreshAllUnitVisuals();
        if (Array.isArray(ev.removed) && ev.removed.includes(STATUS_TYPES.SLOW)) {
          _hooks.renderTurnOrderBar();
        }
        await waitScaled(60);
      } else if (ev.type === 'STATUS_TICK') {
        const targetName = ev.targetName || findUnitName(ev.targetId);
        const totalTickDmg = (ev.value || 0) + (ev.shieldAbsorbed || 0);
        flashUnitFocus(ev.targetId, 420);
        if (ev.status === STATUS_TYPES.BURN) {
          playSfx('hit', false);
          triggerUnitAnimation(ev.targetId, 'anim-hit');
          spawnPooledDamageNumber(ev.targetId, `-${totalTickDmg}`, { variant: 'weak', inlineStyle: { color: '#fdba74' } });
          _hooks.appendBattleLog(`${targetName} takes ${totalTickDmg} Burn dmg`, '🔥', 'damage');
        } else if (ev.status === STATUS_TYPES.POISON) {
          playSfx('hit', false);
          triggerUnitAnimation(ev.targetId, 'anim-hit');
          spawnPooledDamageNumber(ev.targetId, `-${totalTickDmg}`, { variant: 'weak', inlineStyle: { color: '#bef264' } });
          _hooks.appendBattleLog(`${targetName} takes ${totalTickDmg} Poison dmg`, '☠️', 'damage');
        } else if (ev.status === STATUS_TYPES.SHOCK) {
          playSfx('hit', false);
          triggerUnitAnimation(ev.targetId, 'anim-hit');
          const rageTag = ev.rageDrained > 0 ? ` -${ev.rageDrained} Rage` : '';
          spawnPooledDamageNumber(ev.targetId, `-${totalTickDmg}${ev.rageDrained > 0 ? ` -${ev.rageDrained}R` : ''}`, { variant: 'weak', inlineStyle: { color: '#fde047' } });
          _hooks.appendBattleLog(`${targetName} takes ${totalTickDmg} Shock dmg${rageTag}`, '🌩️', 'damage');
        } else if (ev.status === STATUS_TYPES.HEAL && ev.value > 0) {
          playSfx('heal');
          spawnUnitAuraVfx(ev.targetId, 'heal');
          spawnPooledDamageNumber(ev.targetId, `+${ev.value}`, { variant: 'heal' });
          _hooks.appendBattleLog(`${targetName} regenerates +${ev.value} HP`, '💚', 'heal');
        }
        _hooks.refreshAllUnitVisuals();
        await waitScaled(150);
      } else if (ev.type === 'SHIELD_SHATTERED') {
        const targetName = ev.targetName || findUnitName(ev.targetId);
        playSfx('explosion');
        _hooks.triggerHaptic(20);
        spawnUltFlash('#38bdf8');
        flashUnitFocus(ev.targetId, 480);
        triggerUnitAnimation(ev.targetId, 'anim-hit');
        spawnFloatingPopup(ev.targetId, `SHATTER -${ev.value}!`, 'floating-popup-pill text-cyan-200 text-[14px] font-black');
        _hooks.appendBattleLog(`${targetName}'s shield shattered for ${ev.value} bonus dmg!`, '⚡', 'crit');
        _hooks.refreshAllUnitVisuals();
        await waitScaled(160);
      } else if (ev.type === 'DOT_DETONATE') {
        const targetName = ev.targetName || findUnitName(ev.targetId);
        const detTotal = (ev.value || 0) + (ev.shieldAbsorbed || 0);
        playSfx('explosion');
        _hooks.triggerHaptic(30);
        triggerArenaShake();
        spawnUltFlash('#ff6e40');
        flashUnitFocus(ev.targetId, 520);
        triggerHitFlash(ev.targetId, 115, 'fire');
        triggerUnitAnimation(ev.targetId, 'anim-hit');
        spawnFloatingPopup(ev.targetId, `DETONATE -${detTotal}!`, 'text-orange-200 text-[16px] font-black');
        _hooks.appendBattleLog(`DoT Detonate blasted ${targetName} for ${detTotal} dmg!`, '💥', 'crit');
        _hooks.refreshAllUnitVisuals();
        await waitScaled(220);
      } else if (ev.type === 'BUFF_STRIPPED') {
        const targetName = ev.targetName || findUnitName(ev.targetId);
        playSfx('shield');
        flashUnitFocus(ev.targetId, 420);
        triggerUnitAnimation(ev.targetId, 'anim-hit');
        spawnFloatingPopup(ev.targetId, `STRIPPED ×${ev.value}`, 'floating-popup-pill text-sky-200 text-[13px] font-extrabold');
        _hooks.appendBattleLog(`Stripped ${ev.value} buff(s) from ${targetName}`, '❄️', 'status');
        _hooks.refreshAllUnitVisuals();
        if (Array.isArray(ev.removed) && ev.removed.includes(STATUS_TYPES.SPD_UP)) {
          _hooks.renderTurnOrderBar();
        }
        await waitScaled(60);
      } else if (ev.type === 'COUNTER_ATTACK') {
        const cTotal = (ev.value || 0) + (ev.shieldAbsorbed || 0);
        const responder = getSession()?.units.find((u) => u.id === ev.actorId);
        const targetName = ev.targetName || findUnitName(ev.targetId);
        playSfx(ev.isCrit ? 'hit' : 'slash', Boolean(ev.isCrit));
        if (responder) {
          triggerUnitAnimation(ev.actorId, responder.team === 'A' ? 'anim-lunge-right' : 'anim-lunge-left');
        }
        const cCenter = getUnitArenaCenter(ev.targetId);
        const cFromLeft = responder?.team !== 'B';
        const counterElem = responder?.element || 'nature';
        if (cCenter) {
          emitSlashArc(cCenter.x, cCenter.y, counterElem, { isCrit: Boolean(ev.isCrit), fromLeft: cFromLeft });
          emitHitSparks(cCenter.x, cCenter.y, counterElem, { isCrit: Boolean(ev.isCrit), dirX: cFromLeft ? 1 : -1 });
        }
        if (ev.isCrit) {
          triggerArenaShake(false);
          await triggerHitStop(40);
          if (isStale()) return;
        }
        flashUnitFocus(ev.targetId, 450);
        triggerKnockback(ev.targetId, cFromLeft, counterElem);
        spawnFloatingPopup(ev.targetId, `COUNTER -${cTotal}${ev.isCrit ? '!' : ''}`, 'floating-popup-pill text-emerald-200 text-[14px] font-black');
        _hooks.appendBattleLog(`${responder?.name || 'Guardian'} countered ${targetName} for ${cTotal} dmg!`, '🤺', 'damage');
        _hooks.refreshAllUnitVisuals();
        await waitScaled(180);
      } else if (ev.type === 'THORNS_REFLECT') {
        const totalReflect = (ev.value || 0) + (ev.shieldAbsorbed || 0);
        if (totalReflect > 0) {
          const targetName = ev.targetName || findUnitName(ev.targetId);
          playSfx('hit', false);
          flashUnitFocus(ev.targetId, 400);
          triggerHitFlash(ev.targetId, 95, 'nature');
          triggerUnitAnimation(ev.targetId, 'anim-hit');
          spawnPooledDamageNumber(ev.targetId, `-${totalReflect}`, { variant: 'weak', inlineStyle: { color: '#fcd34d' } });
          _hooks.appendBattleLog(`Thorns reflected ${totalReflect} dmg onto ${targetName}`, '✴️', 'damage');
          _hooks.refreshAllUnitVisuals();
          await waitScaled(75);
        }
      } else if (ev.type === 'STUN_SKIP') {
        _hooks.setBattleTicker(`${ev.actorName} is stunned and skips turn!`);
        flashUnitFocus(ev.targetId, 520);
        spawnFloatingPopup(ev.targetId, 'STUNNED', 'floating-popup-pill text-yellow-200 text-[13.5px]');
        _hooks.appendBattleLog(`${ev.actorName} is Stunned and skips turn!`, '⚡', 'status');
        await waitScaled(420);
      } else if (ev.type === 'UNIT_DEFEATED') {
        const session = getSession();
        const state = getState();
        const defeatedUnit = session?.units.find((u) => u.id === ev.targetId);
        _hooks.setBattleTicker(`${ev.targetName} defeated!`);
        _hooks.appendBattleLog(`${ev.targetName} was defeated!`, '💀', 'ko');
        if (defeatedUnit?.isWorldBossAdd) {
          if (state?.selectedEnemyTargetId === ev.targetId) {
            const bossUnit = session?.units.find((u) => u.team === 'B' && u.isColossalBoss && u.alive);
            const nextId = bossUnit?.id || null;
            if (typeof _hooks.setSelectedEnemyTargetId === 'function' && _hooks.setSelectedEnemyTargetId !== noop) {
              _hooks.setSelectedEnemyTargetId(nextId);
            } else if (state) {
              state.selectedEnemyTargetId = nextId;
            }
          }
          if (typeof _hooks.syncWorldBossFlankSlots === 'function') {
            _hooks.syncWorldBossFlankSlots();
          } else {
            _hooks.renderBattleArenaFull();
          }
          _hooks.renderTurnOrderBar();
        }
        _hooks.refreshAllUnitVisuals();
        await waitScaled(200);
      } else if (ev.type === 'BOSS_STAGGER') {
        if (ev.amount >= 15) {
          spawnCombatCallout({
            icon: '⚡',
            title: `+${ev.amount} STAGGER`,
            sub: `${ev.stagger}/${ev.staggerMax}`,
            variant: 'callout-stagger',
            durationMs: 820,
          });
          _hooks.appendBattleLog(`${ev.targetName} Stagger +${ev.amount} (${ev.stagger}/${ev.staggerMax})`, '⚡', 'status');
        }
        _hooks.refreshAllUnitVisuals();
      } else if (ev.type === 'BOSS_BROKEN') {
        playSfx('staggerBreak');
        _hooks.triggerHaptic(35);
        triggerArenaShake({ tier: 'colossal' });
        spawnUltFlash('#fbbf24');
        spawnUnitAuraVfx(ev.targetId, 'boss');
        spawnGroundCrater(ev.targetId, 'light', { colossal: true, heavy: true, glowColor: '#fbbf24', coreColor: '#fef9c3' });
        const breakCenter = getUnitArenaCenter(ev.targetId);
        if (breakCenter) {
          emitHitSparks(breakCenter.x, breakCenter.y, 'light', { isCrit: true, count: 30 });
        }
        triggerUnitAnimation(ev.targetId, 'anim-hit');
        await triggerHitStop(50);
        if (isStale()) return;
        _hooks.setBattleTicker(`${ev.targetName} BROKEN! Stunned 1 turn & takes +${ev.bonusDmgPct || 35}% DMG!`);
        _hooks.appendBattleLog(`${ev.targetName} STAGGER BROKEN! Skips 1 turn & takes +${ev.bonusDmgPct || 35}% DMG!`, '💥', 'crit');
        spawnCombatCallout({
          icon: '💥',
          title: 'STAGGER BREAK',
          sub: `+${ev.bonusDmgPct || 35}% DMG • STUNNED 1T`,
          variant: 'callout-break',
          durationMs: 1350,
        });
        _hooks.refreshAllUnitVisuals();
        _hooks.renderTurnOrderBar();
        await waitScaled(500);
      } else if (ev.type === 'BOSS_BREAK_SKIP') {
        _hooks.setBattleTicker(`${ev.actorName} is Broken and misses its turn! (Next Stagger: ${ev.nextStaggerMax})`);
        flashUnitFocus(ev.targetId, 500);
        spawnFloatingPopup(ev.targetId, 'RECOVERING', 'floating-popup-pill text-amber-200 text-[13.5px] font-black');
        _hooks.appendBattleLog(`${ev.actorName} missed its turn while Broken (Stagger bar reset to ${ev.nextStaggerMax}).`, '💥', 'boss');
        _hooks.refreshAllUnitVisuals();
        await waitScaled(420);
      } else if (ev.type === 'BOSS_SUMMON_ADD') {
        if (typeof _hooks.syncWorldBossFlankSlots === 'function') {
          _hooks.syncWorldBossFlankSlots();
        } else {
          _hooks.renderBattleArenaFull();
        }
        _hooks.renderTurnOrderBar();
        spawnUnitAuraVfx(ev.addId, 'boss');
        _hooks.setBattleTicker(`${ev.actorName} summons ${ev.addName} (${ev.countdown}T)!`);
        _hooks.appendBattleLog(`${ev.actorName} summoned ${ev.addName} (detonates in ${ev.countdown} turns)!`, '🔥', 'boss');
        if (!coreSummonBannerShown) {
          coreSummonBannerShown = true;
          _hooks.triggerHaptic(25);
          triggerBossPhaseTransition({
            kicker: `${renderUiIcon('flame', 'rq-icon-xs text-orange-300')} MOLTEN CORE SURGE`,
            title: `${ev.actorName} Summons Molten Cores!`,
            subtitle: `Shatter within ${ev.countdown || 2}T for +25 Stagger & +20 Squad Rage`,
            color: '#f97316',
            intenseShake: false,
            soundMode: 'phase',
          });
          await waitScaled(460);
        } else {
          playSfx('shield');
          await waitScaled(140);
        }
      } else if (ev.type === 'CORE_CHARGE') {
        playSfx('shield');
        flashUnitFocus(ev.targetId, 460);
        spawnFloatingPopup(ev.targetId, `${ev.turnsLeft}T DETONATE`, 'floating-popup-pill floating-popup-core text-orange-200 font-black');
        _hooks.setBattleTicker(`${ev.actorName} surges with magma — detonates in ${ev.turnsLeft} turn!`);
        _hooks.appendBattleLog(`${ev.actorName} charges up (${ev.turnsLeft} turn until Core Meltdown)!`, '💣', 'boss');
        _hooks.refreshAllUnitVisuals();
        await waitScaled(240);
      } else if (ev.type === 'CORE_DETONATE') {
        playSfx('explosion');
        _hooks.triggerHaptic(30);
        triggerArenaShake({ tier: 'colossal' });
        spawnUltFlash('#ff5722');
        spawnAoeShockwave('A', '#ff5722');
        _hooks.setBattleTicker(`${ev.actorName} DETONATED across your squad!`);
        _hooks.appendBattleLog(`${ev.actorName} detonated in a fiery AoE blast!`, '💥', 'boss');
        if (typeof _hooks.syncWorldBossFlankSlots === 'function') {
          _hooks.syncWorldBossFlankSlots();
        } else {
          _hooks.renderBattleArenaFull();
        }
        _hooks.renderTurnOrderBar();
        _hooks.refreshAllUnitVisuals();
        await waitScaled(320);
      } else if (ev.type === 'BOSS_POLARITY_SHIFT') {
        const isLight = ev.element === 'light';
        spawnUltFlash(isLight ? '#fde047' : '#a855f7');
        spawnUnitAuraVfx(ev.actorId, 'boss');
        _hooks.setBattleTicker(`${ev.actorName} shifts to ${ev.polarityLabel} (+15% ATK)!`);
        _hooks.appendBattleLog(`${ev.actorName} shifted polarity to ${ev.polarityLabel} (+15% ATK, strippable)!`, '☯️', 'boss');
        triggerBossPhaseTransition({
          kicker: `${renderUiIcon('polarity', 'rq-icon-xs text-amber-200')} POLARITY SHIFT`,
          title: `${ev.actorName} → ${ev.polarityLabel}`,
          subtitle: isLight
            ? '+15% ATK Surge • Strike with Shadow for +15 Stagger!'
            : '+15% ATK Surge • Strike with Light for +15 Stagger!',
          color: isLight ? '#facc15' : '#a855f7',
          intenseShake: false,
          soundMode: isLight ? 'polarity_light' : 'polarity_shadow',
        });
        _hooks.refreshAllUnitVisuals();
        await waitScaled(500);
      } else if (ev.type === 'CHAIN_OVERDRIVE') {
        playSfx('interrupt');
        triggerHitStop(40);
        _hooks.triggerHaptic(22);
        spawnUltFlash('#f2cf7e');
        const isOverdrive = (ev.chainCount || 2) >= 3;
        const title = isOverdrive ? `${ev.chainCount}× OVERDRIVE` : `${ev.chainCount}× AETHER CHAIN`;
        const extras = [`+${ev.bonusPct || 15}% POTENCY`];
        if (ev.teamRageGain > 0) extras.push(`+${ev.teamRageGain} TEAM RAGE`);
        if (ev.staggerGain > 0) extras.push(`+${ev.staggerGain} STAGGER`);
        const subText = extras.join(' • ');
        _hooks.setBattleTicker(`${title}: ${ev.actorName} (${subText})!`);
        _hooks.appendBattleLog(`${title}: ${ev.actorName} (${subText})`, '⚡', 'crit');
        spawnCombatCallout({
          icon: 'spark',
          title,
          sub: `${ev.actorName} +${ev.bonusPct || 15}%`,
          variant: isOverdrive ? 'callout-overdrive' : 'callout-chain',
          durationMs: 1050,
        });
        _hooks.refreshAllUnitVisuals();
        await waitScaled(220);
      } else if (ev.type === 'PACT_RESONANCE') {
        playSfx('playUiChime');
        triggerHitStop(40);
        _hooks.triggerHaptic(32);
        spawnUltFlash('#fde047');
        spawnUnitAuraVfx(ev.actorId, 'buff');
        const pactLabel = ev.pactName || 'Aether Pact';
        const extras = [`+${ev.bonusPct || 35}% POTENCY`];
        if (ev.critBonusPct > 0) extras.push(`+${ev.critBonusPct}% CRIT`);
        if (ev.supportBonusPct > 0) extras.push(`+${ev.supportBonusPct}% WARD/HEAL`);
        if (ev.staggerGain > 0) extras.push(`+${ev.staggerGain} STAGGER`);
        const subText = `${pactLabel} • ${extras.join(' • ')}`;
        _hooks.setBattleTicker(`PACT RESONANCE — ${pactLabel}: ${ev.partnerName} → ${ev.actorName}!`);
        _hooks.appendBattleLog(`PACT RESONANCE (${pactLabel}): ${ev.partnerName} → ${ev.actorName} (${extras.join(', ')})`, '✦', 'crit');
        spawnCombatCallout({
          icon: 'star',
          iconImg: './assets/ui/crest_aether_pact.webp',
          title: 'PACT RESONANCE',
          sub: `${pactLabel} +${ev.bonusPct || 35}%`,
          variant: 'callout-pact callout-pact-resonance',
          durationMs: 1280,
        });
        _hooks.refreshAllUnitVisuals();
        await waitScaled(280);
      } else if (ev.type === 'INTERCEPT_TRIGGER') {
        const interceptActor = getSession()?.units.find((u) => u.id === ev.actorId);
        playSfx('interrupt');
        triggerArenaShake({ tier: 'intercept', dirX: interceptActor?.team === 'B' ? -1 : 1 });
        triggerHitStop(40);
        _hooks.triggerHaptic(28);
        spawnUltFlash('#f59e0b');
        spawnUnitAuraVfx(ev.targetId, 'debuff');
        const stagText = ev.staggerGain > 0 ? ` • +${ev.staggerGain} Stagger` : '';
        _hooks.setBattleTicker(`INTERCEPT! ${ev.actorName} disrupted ${ev.targetName}'s ${ev.intentLabel} (+${ev.teamRageGain} Team Rage${stagText})`);
        _hooks.appendBattleLog(`Aether Intercept: ${ev.actorName} disrupted ${ev.targetName}'s ${ev.intentLabel} (+${ev.teamRageGain} Team Rage${stagText})`, '⚡', 'crit');
        spawnCombatCallout({
          icon: 'spark',
          title: `INTERCEPT! +${ev.teamRageGain} RAGE`,
          sub: ev.targetName,
          variant: 'callout-intercept',
          durationMs: 1120,
        });
        _hooks.refreshAllUnitVisuals();
        await waitScaled(240);
      } else if (ev.type === 'INTERRUPT_EXTRA_TURN') {
        playSfx('interrupt');
        _hooks.triggerHaptic(25);
        spawnUltFlash('#ff6f00');
        spawnUnitAuraVfx(ev.actorId, 'buff');
        _hooks.setBattleTicker(`${ev.actorName} triggers EXTRA TURN!`);
        _hooks.appendBattleLog(`${ev.actorName} triggered EXTRA TURN on KO!${ev.rageBonus > 0 ? ` (+${ev.rageBonus} Rage)` : ''}`, '🔥', 'crit');
        spawnCombatCallout({
          icon: '🔥',
          title: 'EXTRA TURN',
          sub: ev.actorName,
          variant: 'callout-extra-turn',
          durationMs: 1050,
        });
        _hooks.refreshAllUnitVisuals();
        _hooks.renderTurnOrderBar();
        await waitScaled(380);
      } else if (ev.type === 'INTERRUPT_ASSIST') {
        playSfx('interrupt');
        const assistant = getSession()?.units.find((u) => u.id === ev.actorId);
        if (assistant) {
          const wrap = $(`sprite-wrap-${ev.actorId}`);
          if (wrap) wrap.style.setProperty('--recoil-dir', assistant.team === 'B' ? '1' : '-1');
          triggerUnitAnimation(ev.actorId, 'anim-cast-recoil');
          if (ev.targetId) {
            await launchElementalProjectile(ev.actorId, ev.targetId, assistant.element || 'electric', true);
            if (isStale()) return;
          }
        }
        spawnUnitAuraVfx(ev.actorId, 'buff');
        _hooks.setBattleTicker(`${ev.actorName} follows up ${ev.sourceAllyName}'s Ultimate!`);
        _hooks.appendBattleLog(`${ev.actorName} launched Synaptic Assist after ${ev.sourceAllyName}'s Ultimate!`, '⚡', 'crit');
        spawnCombatCallout({
          icon: '⚡',
          title: 'SYNAPTIC ASSIST',
          sub: ev.actorName,
          variant: 'callout-assist',
          durationMs: 920,
        });
        _hooks.refreshAllUnitVisuals();
        await waitScaled(180);
      } else if (ev.type === 'INTERRUPT_REVIVE') {
        playSfx('revive');
        _hooks.triggerHaptic(30);
        spawnUltFlash('#fde047');
        const revivedTile = $(`unit-tile-${ev.targetId}`);
        if (revivedTile) revivedTile.classList.remove('opacity-25', 'grayscale');
        const revivedWrap = $(`sprite-wrap-${ev.targetId}`);
        if (revivedWrap) revivedWrap.classList.add('sprite-idle');
        spawnUnitAuraVfx(ev.targetId, 'heal');
        triggerUnitAnimation(ev.targetId, 'anim-heal');
        const fmtVal = _hooks.fmtNum(ev.value);
        _hooks.setBattleTicker(`${ev.actorName} revives ${ev.targetName} (+${fmtVal} HP, +${ev.rageGranted || 0} Rage)!`);
        _hooks.appendBattleLog(`Celestial Rebirth: ${ev.actorName} revived ${ev.targetName} with ${fmtVal} HP & +${ev.rageGranted || 0} Rage!`, '☀️', 'heal');
        spawnCombatCallout({
          icon: '☀️',
          title: 'CELESTIAL REBIRTH',
          sub: `${ev.targetName} +${fmtVal} HP`,
          variant: 'callout-revive',
          durationMs: 1200,
        });
        _hooks.refreshAllUnitVisuals();
        _hooks.renderTurnOrderBar();
        await waitScaled(460);
      } else if (ev.type === 'INTERRUPT_BASTION') {
        playSfx('shield');
        _hooks.triggerHaptic(25);
        spawnUltFlash('#34d399');
        triggerUnitAnimation(ev.actorId, 'anim-cast-lift');
        spawnUnitAuraVfx(ev.actorId, 'buff');
        spawnUnitAuraVfx(ev.targetId, 'shield');
        _hooks.setBattleTicker(`${ev.actorName} intercepts with Rooted Bastion to shield ${ev.targetName}!`);
        _hooks.appendBattleLog(`Rooted Bastion: ${ev.actorName} intercepted with Taunt & shielded ${ev.targetName}!`, '🌿', 'shield');
        spawnCombatCallout({
          icon: '🌿',
          title: 'ROOTED BASTION',
          sub: `${ev.actorName} → ${ev.targetName}`,
          variant: 'callout-bastion',
          durationMs: 1050,
        });
        _hooks.refreshAllUnitVisuals();
        await waitScaled(260);
      } else if (ev.type === 'INTERRUPT_RIPTIDE') {
        playSfx('interrupt');
        const ripper = getSession()?.units.find((u) => u.id === ev.actorId);
        if (ripper) {
          const wrap = $(`sprite-wrap-${ev.actorId}`);
          if (wrap) wrap.style.setProperty('--recoil-dir', ripper.team === 'B' ? '1' : '-1');
          triggerUnitAnimation(ev.actorId, 'anim-cast-recoil');
          if (ev.targetId) {
            await launchElementalProjectile(ev.actorId, ev.targetId, 'water', true);
            if (isStale()) return;
          }
        }
        spawnUnitAuraVfx(ev.actorId, 'buff');
        _hooks.setBattleTicker(`${ev.actorName} punishes ${ev.sourceEnemyName}'s Ultimate with Riptide Surge!`);
        _hooks.appendBattleLog(`Riptide Surge: ${ev.actorName} interrupted ${ev.sourceEnemyName} with a Tidal Riposte!`, '💧', 'crit');
        spawnCombatCallout({
          icon: '💧',
          title: 'RIPTIDE SURGE',
          sub: ev.actorName,
          variant: 'callout-riptide',
          durationMs: 960,
        });
        _hooks.refreshAllUnitVisuals();
        await waitScaled(180);
      } else if (ev.type === 'INTERRUPT_AMBUSH') {
        playSfx('interrupt');
        const assassin = getSession()?.units.find((u) => u.id === ev.actorId);
        if (assassin) {
          triggerShortLunge(ev.actorId, assassin.team === 'A' ? 1 : -1);
          if (ev.targetId) {
            await launchElementalProjectile(ev.actorId, ev.targetId, 'shadow', true);
            if (isStale()) return;
          }
        }
        spawnUnitAuraVfx(ev.actorId, 'buff');
        _hooks.setBattleTicker(`${ev.actorName} ambushes ${ev.targetName} after ${ev.sourceAllyName}'s debuff!`);
        _hooks.appendBattleLog(`Phantom Ambush: ${ev.actorName} struck ${ev.targetName} following ${ev.sourceAllyName}!`, '🌙', 'crit');
        spawnCombatCallout({
          icon: '🌙',
          title: 'PHANTOM AMBUSH',
          sub: ev.actorName,
          variant: 'callout-ambush',
          durationMs: 960,
        });
        _hooks.refreshAllUnitVisuals();
        await waitScaled(180);
      } else if (ev.type === 'RESONANCE_BURST') {
        const elColor = ELEMENTS[ev.element]?.color || '#fbbf24';
        const teamLabel = ev.team === 'A' ? '✦ YOUR SQUAD RESONANCE' : '✦ ENEMY RESONANCE';
        playSfx('ultimate');
        spawnUltFlash(elColor);
        spawnAoeShockwave(ev.team === 'A' ? 'B' : 'A', elColor);
        _hooks.setBattleTicker(`✦ ${ev.title} (${ev.summary})!`);
        _hooks.appendBattleLog(`${teamLabel}: ${ev.title} (${ev.summary})`, '✦', 'crit');
        // Stagger DOM banner spawn by 1 frame so heavy canvas shockwave + flash + banner never spike one frame
        requestAnimationFrame(() => {
          if (!isStale()) showSkillBanner(teamLabel, `${ev.title} • ${ev.summary}`, true, ev.element);
        });
        _hooks.refreshAllUnitVisuals();
        await waitScaled(500);
      } else if (ev.type === 'WORLD_BOSS_PHASE') {
        const phaseColor = ev.phase >= 3 ? '#f43f5e' : (ELEMENTS[ev.element]?.color || '#38bdf8');
        _hooks.triggerHaptic(30);
        spawnUltFlash(phaseColor);
        spawnUnitAuraVfx(ev.actorId, 'boss');
        _hooks.setBattleTicker(`${ev.name} — ${ev.summary}`);
        _hooks.appendBattleLog(`World Boss enters Phase ${ev.phase}: ${ev.name} (${ev.summary})`, '🐉', 'boss');
        triggerBossPhaseTransition({
          kicker: `${renderUiIcon('dragon', 'rq-icon-xs text-amber-300')} WORLD BOSS • PHASE ${ev.phase}`,
          title: ev.name,
          subtitle: ev.summary,
          color: phaseColor,
          intenseShake: ev.phase >= 3,
          soundMode: 'phase',
        });
        _hooks.refreshAllUnitVisuals();
        _hooks.renderTurnOrderBar();
        await waitScaled(560);
      } else if (ev.type === 'BOSS_PASSIVE') {
        playSfx('ultimate');
        triggerUnitAnimation(ev.actorId, 'anim-ult');
        triggerArenaShake();
        spawnUltFlash('#f43f5e');
        spawnUnitAuraVfx(ev.actorId, 'boss');
        _hooks.setBattleTicker(`${ev.actorName}'s ${ev.passiveName} triggers (${ev.summary})!`);
        _hooks.appendBattleLog(`Boss Passive: ${ev.actorName}'s ${ev.passiveName} (${ev.summary})`, '👑', 'boss');
        showSkillBanner(ev.actorName, `${ev.passiveName} • ${ev.summary}`, true, ev.element);
        spawnFloatingPopup(ev.actorId, `${ev.passiveName.toUpperCase()}!`, 'floating-popup-pill text-amber-200 text-[13.5px]');
        _hooks.refreshAllUnitVisuals();
        _hooks.renderTurnOrderBar();
        await waitScaled(500);
      } else if (ev.type === 'RAGE_CHANGE') {
        if (ev.source === 'ON_KILL' && ev.value > 0) {
          const targetName = ev.targetName || findUnitName(ev.targetId);
          playSfx('shield');
          spawnUnitAuraVfx(ev.targetId, 'buff');
          spawnFloatingPopup(ev.targetId, `+${ev.value} KILL RAGE`, 'floating-popup-pill text-amber-200 text-[13px] font-black');
          _hooks.appendBattleLog(`${targetName} surged +${ev.value} Rage on KO!`, '⚡', 'crit');
        } else if (ev.source === 'CORE_SHATTER' && ev.value > 0) {
          const targetName = ev.targetName || findUnitName(ev.targetId);
          spawnUnitAuraVfx(ev.targetId, 'buff');
          spawnFloatingPopup(ev.targetId, `+${ev.value} CORE RAGE`, 'floating-popup-pill text-orange-200 text-[12.5px] font-black');
          _hooks.appendBattleLog(`${targetName} gained +${ev.value} Rage from shattering Molten Core!`, '🔥', 'crit');
        } else if ((ev.source === 'ALLY_RAGE' || ev.source === 'BOSS_PASSIVE') && ev.value > 0) {
          const targetName = ev.targetName || findUnitName(ev.targetId);
          playSfx('shield');
          spawnUnitAuraVfx(ev.targetId, 'buff');
          spawnFloatingPopup(ev.targetId, `+${ev.value} RAGE`, 'floating-popup-pill text-amber-200 text-[12.5px]');
          _hooks.appendBattleLog(`${targetName} gained +${ev.value} Rage`, '⚡', 'status');
        }
        _hooks.refreshAllUnitVisuals();
      }
      }
    } finally {
      await finishActiveDash(isStale());
      resetCamera();
    }
  }

  NS.BattleVfx = {
    init,
    resetPopupStagger,
    splitDamageExact,
    flashUnitFocus,
    triggerUnitAnimation,
    CREATURE_STRIKE_OVERRIDES,
    resolveSkillArchetype,
    triggerKnockback,
    startMeleeDash,
    startBlinkStrike,
    spawnGroundCrater,
    resetActiveDashes,
    ensureBattleVfxLayer,
    ensureBattleVfxCanvas,
    ensureDamagePool,
    clearDamagePool,
    spawnPooledDamageNumber,
    spotlightUltCaster,
    clearUltSpotlight,
    focusCameraOnUnit,
    focusCameraOnTeam,
    resetCamera,
    clearCanvas,
    getCanvasStats,
    triggerHitStop,
    emitHitSparks,
    emitSlashArc,
    emitShockwaveRing,
    emitAuraMotes,
    emitCanvasProjectile,
    emitBeamSweep,
    emitSkyDrop,
    triggerArenaShake,
    cacheBattleSlotCoords,
    invalidateSlotCoordCache,
    getUnitArenaCenter,
    getUnitBoxSize,
    spawnUltFlash,
    spawnAoeShockwave,
    spawnUnitAuraVfx,
    spawnImpactRing,
    launchElementalProjectile,
    ensureCombatCalloutStack,
    spawnCombatCallout,
    showUltimateCutIn,
    triggerBossPhaseTransition,
    showSkillBanner,
    showBossIntroBanner,
    spawnFloatingPopup,
    spawnMultiHitDamagePopups,
    animateEvents,
  };
})();
