(() => {
  'use strict';

  const NS = (window.AetherReliquary = window.AetherReliquary || {});

  // ========================================================================
  // MODULE: soundFx.js — Hybrid Sampled + Synthesized Audio & BGM Crossfader
  // Plays assets/sfx/*.mp3 via Web Audio AudioBufferSourceNode (±8% pitch
  // variation, 80ms per-sound cooldown throttle, 4-voice cap with smooth
  // micro-fade eviction, and 2x/3x fast-forward softening) on http/https
  // with zero-error procedural fallback on file:// or offline.
  // ========================================================================
  const SFX_COOLDOWN_MS = 80;
  const MAX_ACTIVE_SFX_VOICES = 4;
  const SFX_EVICT_FADE_SEC = 0.02;

  const SFX_SAMPLE_PATHS = Object.freeze({
    click: 'assets/sfx/click.mp3',
    whoosh: 'assets/sfx/whoosh.mp3',
    hit_light: 'assets/sfx/hit_light.mp3',
    hit_crit: 'assets/sfx/hit_crit.mp3',
    ult_cast: 'assets/sfx/ult_cast.mp3',
    slash: 'assets/sfx/slash.mp3',
    explosion: 'assets/sfx/explosion.mp3',
    heal: 'assets/sfx/heal.mp3',
    shield: 'assets/sfx/shield.mp3',
    victory: 'assets/sfx/victory.mp3',
    defeat: 'assets/sfx/defeat.mp3',
    summon_reveal: 'assets/sfx/summon_reveal.mp3',
    ui_tab_stone: './assets/sfx/ui_tab_stone.mp3',
    ui_socket_latch: './assets/sfx/ui_socket_latch.mp3',
    ui_rune_chime: './assets/sfx/ui_rune_chime.mp3',
    ui_modal_close: './assets/sfx/ui_modal_close.mp3',
    ui_fight_engage: './assets/sfx/ui_fight_engage.mp3',
  });

  const BGM_TRACK_PATHS = Object.freeze({
    menu: 'assets/bgm/menu.mp3',
    battle: 'assets/bgm/battle.mp3',
    boss: 'assets/bgm/boss.mp3',
  });

  const SoundFX = {
    enabled: true,
    volume: 0.75, // 0.0 - 1.0 user SFX slider
    ctx: null,
    _buffers: Object.create(null), // key -> AudioBuffer | null (null = unavailable)
    _trimOffsets: Object.create(null), // key -> leading-silence trim offset in seconds
    _loading: Object.create(null), // key -> Promise
    _lastPlayed: Object.create(null), // throttleKey -> timestamp (ms)
    _activeVoices: [], // { key, source, gainNode, isPriority, startedAt }
    _preloaded: false,
    _unlocked: false,
    _isFastBattleProvider: null,
    setSpeedStateProvider(fn) {
      this._isFastBattleProvider = typeof fn === 'function' ? fn : null;
    },
    _nowMs() {
      return typeof performance !== 'undefined' && typeof performance.now === 'function'
        ? performance.now()
        : Date.now();
    },
    _canPlay(throttleKey, cooldownMs = SFX_COOLDOWN_MS) {
      if (!throttleKey || cooldownMs <= 0) return true;
      const now = this._nowMs();
      const prev = this._lastPlayed[throttleKey];
      if (prev != null && now - prev < cooldownMs) return false;
      this._lastPlayed[throttleKey] = now;
      return true;
    },
    _getSpeedGainScale(tier = 'normal') {
      const inFastBattle = Boolean(this._isFastBattleProvider && this._isFastBattleProvider());
      if (!inFastBattle) return 1;
      if (tier === 'ult') return 1.08;
      if (tier === 'crit') return 1.05;
      if (tier === 'ui') return 1;
      return 0.75;
    },
    _removeVoice(voice) {
      const idx = this._activeVoices.indexOf(voice);
      if (idx !== -1) this._activeVoices.splice(idx, 1);
    },
    _evictVoiceIfNeeded(ctx, isPriority = false) {
      while (this._activeVoices.length >= MAX_ACTIVE_SFX_VOICES) {
        let evictIdx = this._activeVoices.findIndex((v) => !v.isPriority);
        if (evictIdx === -1) {
          if (!isPriority) return false;
          evictIdx = 0;
        }
        const [victim] = this._activeVoices.splice(evictIdx, 1);
        try {
          const now = ctx.currentTime;
          const g = victim.gainNode && victim.gainNode.gain;
          if (g) {
            g.cancelScheduledValues(now);
            const cur = Math.max(0.0001, Number.isFinite(g.value) ? g.value : 0.0001);
            g.setValueAtTime(cur, now);
            g.linearRampToValueAtTime(0.0001, now + SFX_EVICT_FADE_SEC);
          }
          if (victim.source && typeof victim.source.stop === 'function') {
            victim.source.stop(now + SFX_EVICT_FADE_SEC + 0.005);
          }
        } catch {}
      }
      return true;
    },
    _registerVoice(key, source, gainNode, isPriority = false) {
      const voice = {
        key,
        source,
        gainNode,
        isPriority: Boolean(isPriority),
        startedAt: this._nowMs(),
      };
      this._activeVoices.push(voice);
      source.onended = () => {
        this._removeVoice(voice);
      };
      return voice;
    },
    _canFetchSamples() {
      try {
        const proto = typeof window !== 'undefined' && window.location ? window.location.protocol : '';
        return proto === 'http:' || proto === 'https:';
      } catch {
        return false;
      }
    },
    _ensureCtx(forceCreate = false) {
      if (!forceCreate && (!this.enabled || this.volume <= 0)) return null;
      try {
        if (!this.ctx) {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (AudioCtx) this.ctx = new AudioCtx();
        }
        if (this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return this.ctx;
      } catch {
        return null;
      }
    },
    unlock() {
      if (this._unlocked && this.ctx && this.ctx.state === 'running') return;
      const ctx = this._ensureCtx(true);
      if (!ctx) return;
      this._unlocked = true;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      if (!this._preloaded && this._canFetchSamples()) {
        this._preloaded = true;
        Object.keys(SFX_SAMPLE_PATHS).forEach((key) => this._loadSample(key));
      }
    },
    setVolume(vol) {
      const clamped = Math.max(0, Math.min(1, Number(vol)));
      this.volume = Number.isFinite(clamped) ? clamped : 0.75;
    },
    _computeLeadingSilenceOffset(buf) {
      if (!buf || !buf.length || !buf.sampleRate || !buf.numberOfChannels) return 0;
      const maxTrimSec = 0.15;
      const threshold = 0.01;
      const cushionSec = 0.003;
      const maxFrames = Math.min(buf.length, Math.floor(maxTrimSec * buf.sampleRate));
      if (maxFrames <= 0) return 0;

      const channels = [];
      for (let ch = 0; ch < buf.numberOfChannels; ch++) {
        try {
          channels.push(buf.getChannelData(ch));
        } catch {}
      }
      if (!channels.length) return 0;

      let firstActiveFrame = 0;
      let found = false;
      for (let i = 0; i < maxFrames; i++) {
        for (let c = 0; c < channels.length; c++) {
          if (Math.abs(channels[c][i]) >= threshold) {
            firstActiveFrame = i;
            found = true;
            break;
          }
        }
        if (found) break;
      }
      if (!found || firstActiveFrame <= 0) return 0;
      const rawOffset = firstActiveFrame / buf.sampleRate;
      const maxSafeOffset = Math.min(maxTrimSec, Math.max(0, (buf.duration || 0) - 0.02));
      return Math.min(maxSafeOffset, Math.max(0, rawOffset - cushionSec));
    },
    _loadSample(key) {
      if (!this._canFetchSamples() || !SFX_SAMPLE_PATHS[key]) return Promise.resolve(null);
      if (Object.prototype.hasOwnProperty.call(this._buffers, key)) {
        return Promise.resolve(this._buffers[key]);
      }
      if (this._loading[key]) return this._loading[key];
      const ctx = this._ensureCtx(true);
      if (!ctx || typeof fetch !== 'function') return Promise.resolve(null);

      const url = SFX_SAMPLE_PATHS[key];
      this._loading[key] = fetch(url)
        .then((res) => (res && res.ok ? res.arrayBuffer() : null))
        .then((arr) => (arr ? ctx.decodeAudioData(arr.slice(0)) : null))
        .then((buf) => {
          this._buffers[key] = buf || null;
          if (buf && key.startsWith('ui_')) {
            this._trimOffsets[key] = this._computeLeadingSilenceOffset(buf);
          }
          delete this._loading[key];
          return this._buffers[key];
        })
        .catch(() => {
          this._buffers[key] = null;
          delete this._loading[key];
          return null;
        });
      return this._loading[key];
    },
    _playSample(
      key,
      {
        gain = 0.42,
        jitter = 0.08,
        fallback = null,
        cooldownMs = SFX_COOLDOWN_MS,
        cooldownKey = null,
        priority = false,
        tier = 'normal',
      } = {}
    ) {
      if (!this.enabled || this.volume <= 0) return false;
      const throttleKey = cooldownKey || key;
      if (!this._canPlay(throttleKey, cooldownMs)) return false;

      const ctx = this._ensureCtx();
      if (!ctx) return false;

      const speedScale = this._getSpeedGainScale(tier);
      const scaledGain = Math.min(1, Math.max(0.0001, gain * this.volume * speedScale));
      const buf = this._buffers[key];
      if (buf) {
        if (!this._evictVoiceIfNeeded(ctx, priority)) return false;
        try {
          const src = ctx.createBufferSource();
          const gainNode = ctx.createGain();
          src.buffer = buf;
          if (jitter > 0) {
            src.playbackRate.value = 1 + (Math.random() * 2 - 1) * jitter;
          }
          gainNode.gain.setValueAtTime(scaledGain, ctx.currentTime);
          src.connect(gainNode);
          gainNode.connect(ctx.destination);
          this._registerVoice(throttleKey, src, gainNode, priority);
          const trimOffset = this._trimOffsets[key] || 0;
          if (trimOffset > 0 && trimOffset < (buf.duration || 0)) {
            src.start(0, trimOffset);
          } else {
            src.start(0);
          }
          return true;
        } catch {
          // Fall through to procedural synth
        }
      } else if (this._canFetchSamples() && !Object.prototype.hasOwnProperty.call(this._buffers, key)) {
        this._loadSample(key);
      }

      if (typeof fallback === 'function') fallback();
      return false;
    },
    tone(freq, duration = 0.1, type = 'triangle', gainVal = 0.08, slideTo = null, opts = null) {
      if (!this.enabled || this.volume <= 0) return;
      const ctx = this._ensureCtx();
      if (!ctx) return;
      const jitter = opts && opts.jitter > 0 ? opts.jitter : 0;
      const priority = Boolean(opts && opts.priority);
      const tier = (opts && opts.tier) || 'normal';
      const voiceKey = (opts && opts.key) || 'tone';
      if (!this._evictVoiceIfNeeded(ctx, priority)) return;
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const speedScale = this._getSpeedGainScale(tier);
        const scaledGain = Math.min(1, Math.max(0.001, gainVal * this.volume * speedScale));
        const pitchMult = jitter > 0 ? 1 + (Math.random() * 2 - 1) * jitter : 1;
        osc.type = type;
        osc.frequency.setValueAtTime(freq * pitchMult, ctx.currentTime);
        if (slideTo) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo * pitchMult), ctx.currentTime + duration);
        }
        gain.gain.setValueAtTime(scaledGain, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        this._registerVoice(voiceKey, osc, gain, priority);
        osc.start();
        osc.stop(ctx.currentTime + duration);
      } catch {}
    },
    click() {
      this._playSample('click', {
        gain: 0.24,
        jitter: 0.06,
        tier: 'ui',
        fallback: () => this.tone(520, 0.05, 'sine', 0.05, 680, { tier: 'ui', key: 'click' }),
      });
    },
    playUiTab() {
      this._playSample('ui_tab_stone', {
        gain: 0.22,
        jitter: 0.02,
        cooldownMs: 60,
        tier: 'ui',
        fallback: () => {
          this.tone(175, 0.065, 'triangle', 0.055, 118, { tier: 'ui', key: 'ui_tab_stone' });
          setTimeout(() => this.tone(360, 0.035, 'sine', 0.03, 290, { tier: 'ui', key: 'ui_tab_stone' }), 18);
        },
      });
    },
    playUiLatch() {
      this._playSample('ui_socket_latch', {
        gain: 0.21,
        jitter: 0.025,
        cooldownMs: 45,
        tier: 'ui',
        fallback: () => this.tone(420, 0.045, 'triangle', 0.048, 640, { jitter: 0.025, tier: 'ui', key: 'ui_socket_latch' }),
      });
    },
    playUiChime() {
      this._playSample('ui_rune_chime', {
        gain: 0.24,
        jitter: 0.015,
        cooldownMs: 70,
        tier: 'ui',
        fallback: () => {
          this.tone(587, 0.14, 'sine', 0.055, null, { tier: 'ui', key: 'ui_rune_chime' });
          setTimeout(() => this.tone(880, 0.18, 'triangle', 0.05, null, { tier: 'ui', key: 'ui_rune_chime' }), 55);
        },
      });
    },
    playUiClose() {
      this._playSample('ui_modal_close', {
        gain: 0.2,
        jitter: 0.02,
        cooldownMs: 60,
        tier: 'ui',
        fallback: () => this.tone(340, 0.07, 'sine', 0.045, 175, { tier: 'ui', key: 'ui_modal_close' }),
      });
    },
    playUiFight() {
      this._playSample('ui_fight_engage', {
        gain: 0.27,
        jitter: 0,
        cooldownMs: 120,
        priority: true,
        tier: 'ui',
        fallback: () => {
          this.tone(220, 0.14, 'sawtooth', 0.06, 330, { priority: true, tier: 'ui', key: 'ui_fight_engage' });
          setTimeout(() => this.tone(440, 0.16, 'triangle', 0.065, 587, { priority: true, tier: 'ui', key: 'ui_fight_engage' }), 55);
        },
      });
    },
    whoosh() {
      this._playSample('whoosh', {
        gain: 0.2,
        jitter: 0.08,
        tier: 'normal',
        fallback: () => this.tone(360, 0.11, 'sine', 0.055, 160, { jitter: 0.08, tier: 'normal', key: 'whoosh' }),
      });
    },
    slash() {
      this._playSample('slash', {
        gain: 0.22,
        jitter: 0.08,
        tier: 'normal',
        fallback: () => {
          this.tone(440, 0.08, 'sawtooth', 0.07, 140, { jitter: 0.08, tier: 'normal', key: 'slash' });
          setTimeout(() => this.tone(240, 0.07, 'triangle', 0.06, 95, { jitter: 0.08, tier: 'normal', key: 'slash' }), 25);
        },
      });
    },
    explosion() {
      this._playSample('explosion', {
        gain: 0.24,
        jitter: 0.08,
        tier: 'normal',
        fallback: () => {
          this.tone(150, 0.24, 'sawtooth', 0.1, 45, { jitter: 0.08, tier: 'normal', key: 'explosion' });
          setTimeout(() => this.tone(95, 0.22, 'triangle', 0.08, 38, { jitter: 0.08, tier: 'normal', key: 'explosion' }), 45);
        },
      });
    },
    hit(isCrit) {
      if (isCrit) {
        this._playSample('hit_crit', {
          gain: 0.26,
          jitter: 0.08,
          tier: 'crit',
          fallback: () => {
            this.tone(240, 0.14, 'sawtooth', 0.1, 70, { jitter: 0.08, tier: 'crit', key: 'hit_crit' });
            setTimeout(() => this.tone(680, 0.12, 'triangle', 0.08, 920, { jitter: 0.08, tier: 'crit', key: 'hit_crit' }), 40);
          },
        });
      } else {
        this._playSample('hit_light', {
          gain: 0.22,
          jitter: 0.08,
          tier: 'normal',
          fallback: () => this.tone(190, 0.1, 'triangle', 0.08, 85, { jitter: 0.08, tier: 'normal', key: 'hit_light' }),
        });
      }
    },
    heal() {
      this._playSample('heal', {
        gain: 0.24,
        jitter: 0.06,
        tier: 'normal',
        fallback: () => {
          this.tone(523, 0.12, 'sine', 0.07, 659, { jitter: 0.06, tier: 'normal', key: 'heal' });
          setTimeout(() => this.tone(784, 0.18, 'sine', 0.06, null, { jitter: 0.06, tier: 'normal', key: 'heal' }), 70);
        },
      });
    },
    revive() {
      this._playSample('heal', {
        gain: 0.3,
        jitter: 0.04,
        cooldownKey: 'revive',
        priority: true,
        tier: 'ult',
        fallback: () => {
          this.tone(523, 0.14, 'sine', 0.075, 784, { priority: true, tier: 'ult', key: 'revive' });
          setTimeout(() => this.tone(1046, 0.24, 'triangle', 0.07, null, { priority: true, tier: 'ult', key: 'revive' }), 75);
        },
      });
    },
    shield() {
      this._playSample('shield', {
        gain: 0.24,
        jitter: 0.07,
        tier: 'normal',
        fallback: () => this.tone(340, 0.16, 'sine', 0.07, 460, { jitter: 0.07, tier: 'normal', key: 'shield' }),
      });
    },
    ultimate() {
      BgmPlayer.duck(0.48, 460, 380);
      this._playSample('ult_cast', {
        gain: 0.28,
        jitter: 0.06,
        priority: true,
        tier: 'ult',
        fallback: () => {
          this.tone(280, 0.2, 'sawtooth', 0.07, 640, { priority: true, tier: 'ult', key: 'ult_cast' });
          setTimeout(() => this.tone(580, 0.25, 'triangle', 0.08, 880, { priority: true, tier: 'ult', key: 'ult_cast' }), 90);
        },
      });
    },
    interrupt() {
      if (!this._canPlay('interrupt')) return;
      this.tone(660, 0.11, 'triangle', 0.07, 990, { tier: 'normal', key: 'interrupt' });
      setTimeout(() => this.tone(1174, 0.14, 'sine', 0.065, null, { tier: 'normal', key: 'interrupt' }), 65);
    },
    staggerBreak() {
      this._playSample('explosion', {
        gain: 0.26,
        jitter: 0.05,
        cooldownKey: 'stagger_break',
        priority: true,
        tier: 'ult',
        fallback: () => {
          this.tone(185, 0.24, 'sawtooth', 0.095, 58, { priority: true, tier: 'ult', key: 'stagger_break' });
          setTimeout(() => this.tone(587, 0.16, 'triangle', 0.075, 880, { priority: true, tier: 'ult', key: 'stagger_break' }), 45);
          setTimeout(() => this.tone(1174, 0.22, 'sine', 0.07, null, { priority: true, tier: 'ult', key: 'stagger_break' }), 105);
        },
      });
    },
    bossPhase() {
      if (!this._canPlay('boss_phase')) return;
      this.tone(132, 0.34, 'sawtooth', 0.085, 98, { priority: true, tier: 'ult', key: 'boss_phase' });
      setTimeout(() => this.tone(198, 0.3, 'triangle', 0.075, 165, { priority: true, tier: 'ult', key: 'boss_phase' }), 70);
    },
    polarityShift(isLight = true) {
      if (!this._canPlay(isLight ? 'polarity_light' : 'polarity_shadow')) return;
      if (isLight) {
        this.tone(523, 0.2, 'sine', 0.075, 784, { tier: 'normal', key: 'polarity_light' });
        setTimeout(() => this.tone(1046, 0.24, 'triangle', 0.065, null, { tier: 'normal', key: 'polarity_light' }), 80);
      } else {
        this.tone(311, 0.22, 'sawtooth', 0.07, 220, { tier: 'normal', key: 'polarity_shadow' });
        setTimeout(() => this.tone(155, 0.28, 'triangle', 0.075, 130, { tier: 'normal', key: 'polarity_shadow' }), 80);
      }
    },
    ascend() {
      [523, 659, 784, 1046, 1318].forEach((f, i) =>
        setTimeout(() => this.tone(f, 0.22, 'triangle', 0.085, null, { priority: true, tier: 'ui', key: 'ascend' }), i * 65)
      );
    },
    summonReveal() {
      this._playSample('summon_reveal', {
        gain: 0.34,
        jitter: 0,
        priority: true,
        tier: 'ui',
        fallback: () => {
          [523, 659, 784, 1046].forEach((f, i) =>
            setTimeout(() => this.tone(f, 0.22, 'triangle', 0.09, null, { priority: true, tier: 'ui', key: 'summon_reveal' }), i * 70)
          );
        },
      });
    },
    summonBeam(rarity) {
      if (rarity === 'MYTHIC' || rarity === 'EPIC') {
        const played = this._playSample('summon_reveal', {
          gain: rarity === 'MYTHIC' ? 0.36 : 0.3,
          jitter: 0,
          priority: true,
          tier: 'ui',
        });
        if (played) return;
      }
      this.tone(220, 0.32, 'sine', 0.06, 440, { priority: true, tier: 'ui', key: 'summon_beam' });
      if (rarity === 'MYTHIC') {
        setTimeout(() => this.tone(440, 0.3, 'triangle', 0.08, 880, { priority: true, tier: 'ui', key: 'summon_beam' }), 220);
        setTimeout(() => this.tone(880, 0.28, 'sawtooth', 0.075, 1320, { priority: true, tier: 'ui', key: 'summon_beam' }), 460);
      } else if (rarity === 'EPIC') {
        setTimeout(() => this.tone(392, 0.32, 'triangle', 0.075, 740, { priority: true, tier: 'ui', key: 'summon_beam' }), 260);
      } else {
        setTimeout(() => this.tone(330, 0.28, 'sine', 0.065, 587, { priority: true, tier: 'ui', key: 'summon_beam' }), 280);
      }
    },
    levelUp() {
      [440, 554, 659, 880].forEach((f, i) =>
        setTimeout(() => this.tone(f, 0.12, 'triangle', 0.07, null, { tier: 'ui', key: 'level_up' }), i * 55)
      );
    },
    summonCard(rarity) {
      if (rarity === 'MYTHIC') {
        [523, 659, 784, 1046].forEach((f, i) =>
          setTimeout(() => this.tone(f, 0.22, 'triangle', 0.09, null, { priority: true, tier: 'ui', key: 'summon_card' }), i * 70)
        );
      } else if (rarity === 'EPIC') {
        this.tone(493, 0.14, 'triangle', 0.07, 740, { tier: 'ui', key: 'summon_card' });
      } else {
        this.tone(392, 0.09, 'sine', 0.05, 523, { tier: 'ui', key: 'summon_card' });
      }
    },
    victory() {
      BgmPlayer.duck(0.32, 1400, 650);
      this._playSample('victory', {
        gain: 0.34,
        jitter: 0,
        priority: true,
        tier: 'ui',
        fallback: () => {
          [523, 659, 784, 1046].forEach((f, i) =>
            setTimeout(() => this.tone(f, 0.22, 'triangle', 0.08, null, { priority: true, tier: 'ui', key: 'victory' }), i * 100)
          );
        },
      });
    },
    defeat() {
      BgmPlayer.duck(0.35, 1300, 650);
      this._playSample('defeat', {
        gain: 0.32,
        jitter: 0,
        priority: true,
        tier: 'ui',
        fallback: () => {
          [330, 293, 246, 196].forEach((f, i) =>
            setTimeout(() => this.tone(f, 0.2, 'sawtooth', 0.06, null, { priority: true, tier: 'ui', key: 'defeat' }), i * 110)
          );
        },
      });
    },
  };

  // ========================================================================
  // BACKGROUND MUSIC PLAYER WITH SMOOTH CROSSFADES
  // Uses shared Web Audio API AudioContext on http/https (sample-accurate
  // crossfades + full iOS Safari volume control) with HTMLAudioElement
  // fallback on file:// so local offline play stays zero-error.
  // ========================================================================
  const BGM_MAX_GAIN = 0.36;

  const BgmPlayer = {
    enabled: true,
    volume: 0.55, // 0.0 - 1.0 user Music slider
    desiredTrack: 'menu',
    _unlocked: false,
    _activeTrack: null,
    _activeSource: null,
    _activeTrackGain: null,
    _masterGain: null,
    _duckGain: null,
    _duckTimer: 0,
    _duckFactor: 1,
    _buffers: Object.create(null),
    _loading: Object.create(null),
    _transitionToken: 0,
    // HTMLAudio fallback state (file:// protocol only)
    _htmlTracks: Object.create(null),
    _htmlFadeRaf: null,
    _useWebAudio() {
      return SoundFX._canFetchSamples() && Boolean(window.AudioContext || window.webkitAudioContext);
    },
    _ensureMasterGain() {
      const ctx = SoundFX._ensureCtx(true);
      if (!ctx) return null;
      if (!this._duckGain) {
        this._duckGain = ctx.createGain();
        this._duckGain.gain.setValueAtTime(1.0, ctx.currentTime);
        this._duckGain.connect(ctx.destination);
      }
      if (!this._masterGain) {
        this._masterGain = ctx.createGain();
        const target = this.enabled ? this.volume * BGM_MAX_GAIN : 0;
        this._masterGain.gain.setValueAtTime(target, ctx.currentTime);
        this._masterGain.connect(this._duckGain);
      }
      return this._masterGain;
    },
    duck(factor = 0.45, holdMs = 550, releaseMs = 420) {
      if (!this._unlocked || !this.enabled || this.volume <= 0) return;
      const clamped = Math.max(0.15, Math.min(1, Number(factor) || 0.45));
      if (this._duckTimer) {
        clearTimeout(this._duckTimer);
        this._duckTimer = 0;
      }

      if (this._useWebAudio()) {
        this._ensureMasterGain();
        const ctx = SoundFX.ctx;
        const dg = this._duckGain;
        if (!ctx || !dg) return;
        try {
          const now = ctx.currentTime;
          const holdSec = Math.max(0.08, holdMs / 1000);
          const relSec = Math.max(0.12, releaseMs / 1000);
          if (typeof dg.gain.cancelAndHoldAtTime === 'function') {
            dg.gain.cancelAndHoldAtTime(now);
          } else {
            dg.gain.cancelScheduledValues(now);
            dg.gain.setValueAtTime(Math.max(0.05, dg.gain.value || 1), now);
          }
          dg.gain.linearRampToValueAtTime(clamped, now + 0.055);
          dg.gain.setValueAtTime(clamped, now + 0.055 + holdSec);
          dg.gain.linearRampToValueAtTime(1.0, now + 0.055 + holdSec + relSec);
        } catch {}
        return;
      }

      // HTMLAudio fallback (file://)
      this._duckFactor = clamped;
      const activeEl = this._activeTrack ? this._htmlTracks[this._activeTrack] : null;
      if (activeEl && !activeEl.paused) {
        activeEl.volume = Math.max(0, Math.min(1, this.volume * BGM_MAX_GAIN * clamped));
      }
      this._duckTimer = setTimeout(() => {
        this._duckTimer = 0;
        this._duckFactor = 1;
        const el = this._activeTrack ? this._htmlTracks[this._activeTrack] : null;
        if (el && !el.paused && this.enabled) {
          el.volume = Math.max(0, Math.min(1, this.volume * BGM_MAX_GAIN));
        }
      }, holdMs + Math.round(releaseMs * 0.5));
    },
    _loadBuffer(trackKey) {
      if (!this._useWebAudio() || !BGM_TRACK_PATHS[trackKey]) return Promise.resolve(null);
      if (Object.prototype.hasOwnProperty.call(this._buffers, trackKey)) {
        return Promise.resolve(this._buffers[trackKey]);
      }
      if (this._loading[trackKey]) return this._loading[trackKey];
      const ctx = SoundFX._ensureCtx(true);
      if (!ctx || typeof fetch !== 'function') return Promise.resolve(null);

      const url = BGM_TRACK_PATHS[trackKey];
      this._loading[trackKey] = fetch(url)
        .then((res) => (res && res.ok ? res.arrayBuffer() : null))
        .then((arr) => (arr ? ctx.decodeAudioData(arr.slice(0)) : null))
        .then((buf) => {
          this._buffers[trackKey] = buf || null;
          delete this._loading[trackKey];
          return this._buffers[trackKey];
        })
        .catch(() => {
          this._buffers[trackKey] = null;
          delete this._loading[trackKey];
          return null;
        });
      return this._loading[trackKey];
    },
    _getHtmlAudio(trackKey) {
      if (!BGM_TRACK_PATHS[trackKey] || typeof Audio === 'undefined') return null;
      if (!this._htmlTracks[trackKey]) {
        const el = new Audio(BGM_TRACK_PATHS[trackKey]);
        el.loop = true;
        el.preload = 'auto';
        el.volume = 0;
        this._htmlTracks[trackKey] = el;
      }
      return this._htmlTracks[trackKey];
    },
    unlock() {
      if (this._unlocked) return;
      this._unlocked = true;
      if (this._useWebAudio()) {
        this._ensureMasterGain();
        // Preload configured tracks quietly after unlock so menu <-> battle <-> boss crossfades are instant
        Object.keys(BGM_TRACK_PATHS).forEach((k) => {
          if (BGM_TRACK_PATHS[k]) this._loadBuffer(k);
        });
      }
      if (this.enabled && this.volume > 0 && this.desiredTrack) {
        this.play(this.desiredTrack, { fadeSec: 0.75 });
      }
    },
    setVolume(vol) {
      const clamped = Math.max(0, Math.min(1, Number(vol)));
      this.volume = Number.isFinite(clamped) ? clamped : 0.55;
      const targetGain = this.enabled ? this.volume * BGM_MAX_GAIN : 0;

      if (this._useWebAudio()) {
        const master = this._masterGain;
        const ctx = SoundFX.ctx;
        if (master && ctx) {
          master.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.03);
        }
        if (this._unlocked && this.enabled && this.volume > 0 && !this._activeSource && this.desiredTrack) {
          this.play(this.desiredTrack, { fadeSec: 0.35 });
        }
      } else {
        const activeEl = this._activeTrack ? this._htmlTracks[this._activeTrack] : null;
        if (activeEl && !activeEl.paused) {
          activeEl.volume = Math.max(0, Math.min(1, targetGain));
        }
        if (this._unlocked && this.enabled && this.volume > 0 && (!activeEl || activeEl.paused) && this.desiredTrack) {
          this.play(this.desiredTrack, { fadeSec: 0.35 });
        }
      }
    },
    setEnabled(flag) {
      this.enabled = Boolean(flag);
      if (!this.enabled) {
        this._stopActive(0.16);
        return;
      }
      if (this._useWebAudio()) {
        const master = this._ensureMasterGain();
        const ctx = SoundFX.ctx;
        if (master && ctx) {
          master.gain.setTargetAtTime(this.volume * BGM_MAX_GAIN, ctx.currentTime, 0.03);
        }
      }
      if (this._unlocked && this.volume > 0 && this.desiredTrack) {
        this.play(this.desiredTrack, { fadeSec: 0.35 });
      }
    },
    _stopActive(fadeSec = 0.2) {
      this._transitionToken += 1;
      if (this._useWebAudio()) {
        const ctx = SoundFX.ctx;
        const oldSource = this._activeSource;
        const oldGain = this._activeTrackGain;
        this._activeSource = null;
        this._activeTrackGain = null;
        this._activeTrack = null;
        if (oldSource && oldGain && ctx) {
          try {
            const now = ctx.currentTime;
            oldGain.gain.cancelScheduledValues(now);
            oldGain.gain.setValueAtTime(Math.max(0.0001, oldGain.gain.value), now);
            oldGain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
            oldSource.stop(now + fadeSec + 0.05);
          } catch {}
        }
      } else {
        if (this._htmlFadeRaf) {
          cancelAnimationFrame(this._htmlFadeRaf);
          this._htmlFadeRaf = null;
        }
        Object.values(this._htmlTracks).forEach((el) => {
          try {
            el.pause();
            el.volume = 0;
          } catch {}
        });
        this._activeTrack = null;
      }
    },
    play(trackKey, { fadeSec = 0.85 } = {}) {
      // Gracefully fall back from optional 'boss' track to 'battle' if boss.mp3 is not configured
      const resolvedKey = BGM_TRACK_PATHS[trackKey] ? trackKey : (trackKey === 'boss' ? 'battle' : null);
      if (!resolvedKey || !BGM_TRACK_PATHS[resolvedKey]) return;
      trackKey = resolvedKey;
      this.desiredTrack = trackKey;
      if (!this._unlocked || !this.enabled || this.volume <= 0) return;

      if (this._useWebAudio()) {
        if (this._activeTrack === trackKey && this._activeSource) {
          const master = this._ensureMasterGain();
          const ctx = SoundFX.ctx;
          if (master && ctx) {
            master.gain.setTargetAtTime(this.volume * BGM_MAX_GAIN, ctx.currentTime, 0.04);
          }
          return;
        }

        const token = ++this._transitionToken;
        this._loadBuffer(trackKey).then((buf) => {
          if (!buf || token !== this._transitionToken) return;
          if (!this.enabled || this.volume <= 0 || this.desiredTrack !== trackKey) return;

          const ctx = SoundFX._ensureCtx(true);
          const master = this._ensureMasterGain();
          if (!ctx || !master) return;

          const now = ctx.currentTime;
          master.gain.setTargetAtTime(this.volume * BGM_MAX_GAIN, now, 0.03);

          const oldSource = this._activeSource;
          const oldGain = this._activeTrackGain;

          try {
            const nextSource = ctx.createBufferSource();
            const nextGain = ctx.createGain();
            nextSource.buffer = buf;
            nextSource.loop = true;
            nextGain.gain.setValueAtTime(0.0001, now);
            nextGain.gain.linearRampToValueAtTime(1.0, now + fadeSec);
            nextSource.connect(nextGain);
            nextGain.connect(master);
            nextSource.start(now);

            if (oldSource && oldGain) {
              try {
                oldGain.gain.cancelScheduledValues(now);
                oldGain.gain.setValueAtTime(Math.max(0.0001, oldGain.gain.value), now);
                oldGain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
                oldSource.stop(now + fadeSec + 0.06);
              } catch {}
            }

            this._activeTrack = trackKey;
            this._activeSource = nextSource;
            this._activeTrackGain = nextGain;
          } catch {}
        });
        return;
      }

      // HTMLAudioElement fallback (file://)
      const nextEl = this._getHtmlAudio(trackKey);
      if (!nextEl) return;
      const targetVol = Math.max(0, Math.min(1, this.volume * BGM_MAX_GAIN));
      if (this._activeTrack === trackKey && !nextEl.paused) {
        nextEl.volume = targetVol;
        return;
      }

      const prevEl = this._activeTrack && this._activeTrack !== trackKey
        ? this._htmlTracks[this._activeTrack]
        : null;
      const prevStartVol = prevEl ? prevEl.volume : 0;

      if (this._htmlFadeRaf) {
        cancelAnimationFrame(this._htmlFadeRaf);
        this._htmlFadeRaf = null;
      }

      nextEl.volume = 0;
      const playPromise = nextEl.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {});
      }
      this._activeTrack = trackKey;

      const durationMs = Math.max(120, fadeSec * 1000);
      const startTime = performance.now();
      const step = (now) => {
        const t = Math.min(1, (now - startTime) / durationMs);
        const liveTarget = this.enabled ? Math.max(0, Math.min(1, this.volume * BGM_MAX_GAIN)) : 0;
        nextEl.volume = liveTarget * t;
        if (prevEl) {
          prevEl.volume = Math.max(0, prevStartVol * (1 - t));
        }
        if (t < 1) {
          this._htmlFadeRaf = requestAnimationFrame(step);
        } else {
          this._htmlFadeRaf = null;
          if (prevEl) {
            try {
              prevEl.pause();
              prevEl.currentTime = 0;
              prevEl.volume = 0;
            } catch {}
          }
        }
      };
      this._htmlFadeRaf = requestAnimationFrame(step);
    },
    handleVisibilityChange() {
      if (!this._unlocked) return;
      if (document.hidden) {
        if (this._useWebAudio() && SoundFX.ctx && SoundFX.ctx.state === 'running') {
          SoundFX.ctx.suspend().catch(() => {});
        } else if (this._activeTrack && this._htmlTracks[this._activeTrack]) {
          try { this._htmlTracks[this._activeTrack].pause(); } catch {}
        }
      } else {
        if (this._useWebAudio() && SoundFX.ctx && SoundFX.ctx.state === 'suspended') {
          SoundFX.ctx.resume().catch(() => {});
        } else if (this.enabled && this.volume > 0 && this._activeTrack && this._htmlTracks[this._activeTrack]) {
          const p = this._htmlTracks[this._activeTrack].play();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        }
      }
    },
  };

  // Unlock AudioContext & BGM cleanly on first user gesture for Chrome / iOS Safari
  if (typeof window !== 'undefined') {
    const _unlockOnce = () => {
      SoundFX.unlock();
      BgmPlayer.unlock();
      window.removeEventListener('pointerdown', _unlockOnce, true);
      window.removeEventListener('touchstart', _unlockOnce, true);
      window.removeEventListener('keydown', _unlockOnce, true);
    };
    window.addEventListener('pointerdown', _unlockOnce, true);
    window.addEventListener('touchstart', _unlockOnce, true);
    window.addEventListener('keydown', _unlockOnce, true);
    document.addEventListener('visibilitychange', () => BgmPlayer.handleVisibilityChange());
  }

  NS.SoundFX = SoundFX;
  NS.BgmPlayer = BgmPlayer;
})();
