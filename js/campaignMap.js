(() => {
  'use strict';

  const NS = (window.AetherReliquary = window.AetherReliquary || {});
  const {
    ELEMENTS,
    CREATURE_MAP,
    renderCreatureSVG,
    renderUiIcon,
    renderElementIcon,
    renderIconGlyph,
    getFieldWeatherByChapter,
    getNightmareWeatherByChapter,
    CAMPAIGN_MAP_CHAPTERS,
    CAMPAIGN_STORY_BEATS,
  } = NS.Data;

  // ========================================================================
  // MODULE: campaignMap.js — Animated Interactive Campaign Realm Map &
  // Pre-Boss Illustrated Story Dialogue Overlay
  // ========================================================================

  const _particleState = {
    rafId: null,
    canvas: null,
    ctx: null,
    theme: 'ember',
    isNightmare: false,
    particles: [],
    lastTs: 0,
    width: 0,
    height: 0,
    lightningTimer: 0,
    lightningFlash: 0,
    onViewportResize: null,
  };

  function _spawnParticle(p, w, h, theme, randomY = false) {
    p.x = Math.random() * w;
    p.y = randomY ? Math.random() * h : (theme === 'ember' || theme === 'abyss' ? h + 8 : Math.random() * h);
    p.phase = Math.random() * Math.PI * 2;
    p.alpha = 0.25 + Math.random() * 0.55;
    if (theme === 'ember') {
      p.r = 1.4 + Math.random() * 2.6;
      p.vx = (Math.random() - 0.35) * 18;
      p.vy = -(18 + Math.random() * 34);
      p.hue = Math.random() < 0.65 ? '#fb923c' : '#fde047';
    } else if (theme === 'abyss') {
      p.r = 1.6 + Math.random() * 3.2;
      p.vx = (Math.random() - 0.5) * 10;
      p.vy = -(12 + Math.random() * 22);
      p.hue = Math.random() < 0.7 ? '#38bdf8' : '#7dd3fc';
    } else if (theme === 'storm') {
      p.r = 1.3 + Math.random() * 2.4;
      p.vx = 24 + Math.random() * 40;
      p.vy = (Math.random() - 0.5) * 16;
      p.hue = Math.random() < 0.55 ? '#facc15' : '#4ade80';
    } else if (theme === 'citadel') {
      p.r = 1.5 + Math.random() * 2.6;
      p.vx = (Math.random() - 0.5) * 18;
      p.vy = -(10 + Math.random() * 22);
      p.hue = Math.random() < 0.65 ? '#f2cf7e' : '#fef3c7';
    } else {
      // eclipse
      p.r = 1.5 + Math.random() * 2.8;
      p.vx = (Math.random() - 0.5) * 14;
      p.vy = -(6 + Math.random() * 14);
      p.hue = Math.random() < 0.55 ? '#c084fc' : '#f2cf7e';
    }
  }

  function stopParticles() {
    if (_particleState.rafId) {
      cancelAnimationFrame(_particleState.rafId);
      _particleState.rafId = null;
    }
    if (_particleState.onViewportResize && typeof window !== 'undefined') {
      window.removeEventListener('resize', _particleState.onViewportResize);
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', _particleState.onViewportResize);
      }
      _particleState.onViewportResize = null;
    }
    _particleState.canvas = null;
    _particleState.ctx = null;
  }

  function startParticles(canvas, theme = 'ember', isNightmare = false) {
    stopParticles();
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    _particleState.canvas = canvas;
    _particleState.ctx = ctx;
    _particleState.theme = isNightmare && theme !== 'eclipse' && theme !== 'citadel' ? 'ember' : theme;
    _particleState.isNightmare = Boolean(isNightmare);
    _particleState.lastTs = performance.now();
    _particleState.lightningTimer = 2.8 + Math.random() * 3.5;
    _particleState.lightningFlash = 0;

    const syncSize = () => {
      if (!canvas.isConnected) return false;
      const rect = canvas.getBoundingClientRect();
      const logicalW = canvas.clientWidth || rect.width;
      const logicalH = canvas.clientHeight || rect.height;
      if (logicalW < 10 || logicalH < 10) return true;
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      const targetW = Math.round(logicalW * dpr);
      const targetH = Math.round(logicalH * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      _particleState.width = logicalW;
      _particleState.height = logicalH;
      return true;
    };

    const onViewportResize = () => {
      syncSize();
    };
    _particleState.onViewportResize = onViewportResize;
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', onViewportResize, { passive: true });
      if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', onViewportResize, { passive: true });
      }
    }

    syncSize();
    const count = 34;
    _particleState.particles = [];
    const w = Math.max(300, _particleState.width || 560);
    const h = Math.max(200, _particleState.height || 360);
    for (let i = 0; i < count; i++) {
      const p = {};
      _spawnParticle(p, w, h, _particleState.theme, true);
      _particleState.particles.push(p);
    }

    const tick = (now) => {
      if (!_particleState.canvas || !_particleState.canvas.isConnected) {
        stopParticles();
        return;
      }
      // Pause drawing while view-campaign is hidden
      const viewEl = document.getElementById('view-campaign');
      if (viewEl && viewEl.classList.contains('hidden')) {
        stopParticles();
        return;
      }
      if (!syncSize()) {
        stopParticles();
        return;
      }

      const dt = Math.min(0.05, Math.max(0.004, (now - _particleState.lastTs) / 1000));
      _particleState.lastTs = now;
      const cw = _particleState.width;
      const ch = _particleState.height;
      if (cw > 10 && ch > 10) {
        ctx.clearRect(0, 0, cw, ch);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';

        const activeTheme = _particleState.theme;
        for (let i = 0; i < _particleState.particles.length; i++) {
          const p = _particleState.particles[i];
          p.phase += dt * 2.2;
          p.x += (p.vx + Math.sin(p.phase) * 9) * dt;
          p.y += p.vy * dt;

          if (p.y < -12 || p.y > ch + 16 || p.x < -16 || p.x > cw + 16) {
            _spawnParticle(p, cw, ch, activeTheme, false);
            if (activeTheme === 'storm') p.x = -6;
          }

          const pulse = 0.65 + 0.35 * Math.sin(p.phase * 1.4);
          ctx.globalAlpha = Math.max(0.08, p.alpha * pulse);
          if (activeTheme === 'abyss') {
            ctx.strokeStyle = p.hue;
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.stroke();
          } else {
            ctx.fillStyle = _particleState.isNightmare && Math.random() < 0.04 ? '#fb7185' : p.hue;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Subtle distant lightning flicker in Verdant Storm
        if (activeTheme === 'storm') {
          _particleState.lightningTimer -= dt;
          if (_particleState.lightningTimer <= 0) {
            _particleState.lightningFlash = 0.22;
            _particleState.lightningTimer = 4.2 + Math.random() * 5.0;
          }
          if (_particleState.lightningFlash > 0) {
            ctx.globalAlpha = _particleState.lightningFlash;
            ctx.fillStyle = '#fef08a';
            ctx.fillRect(0, 0, cw, ch);
            _particleState.lightningFlash = Math.max(0, _particleState.lightningFlash - dt * 1.2);
          }
        }

        ctx.restore();
      }
      _particleState.rafId = requestAnimationFrame(tick);
    };

    _particleState.rafId = requestAnimationFrame(tick);
  }

  function _getChapterLeadEnemy(stage) {
    if (!stage || !Array.isArray(stage.enemies) || stage.enemies.length === 0) return null;
    return stage.enemies.find((e) => e.isBossUnit) || stage.enemies[stage.enemies.length - 1] || stage.enemies[0];
  }

  function _getSquadLeadTemplateId(economy) {
    const formation = economy?.state?.formation || [];
    for (let i = 0; i < formation.length; i++) {
      if (formation[i]) return formation[i];
    }
    const owned = Object.keys(economy?.state?.roster || {});
    return owned[0] || 'fire_striker_pyrolynx';
  }

  function _buildSvgSegmentPath(a, b) {
    // Coordinates in 1000x600 SVG viewBox
    const x1 = a.x * 10;
    const y1 = a.y * 6;
    const x2 = b.x * 10;
    const y2 = b.y * 6;
    const mx = (x1 + x2) / 2;
    const lift = y1 > y2 ? -55 : 55;
    const cy1 = y1 + lift * 0.5;
    const cy2 = y2 - lift * 0.35;
    return `M ${x1} ${y1} C ${mx} ${cy1}, ${mx} ${cy2}, ${x2} ${y2}`;
  }

  function _formatChestRewardText(tier) {
    const parts = [];
    if (tier.gold) parts.push(`${tier.gold.toLocaleString()} Gold`);
    if (tier.xp) parts.push(`${tier.xp.toLocaleString()} XP`);
    if (tier.gems) parts.push(`${tier.gems} Gems`);
    if (tier.universalShards) parts.push(`+${tier.universalShards} Univ. Shards`);
    if (tier.relicMinRarity) parts.push(`${tier.relicMinRarity}+ Relic`);
    return parts.join(' • ');
  }

  function renderCampaignMapLeftPaneHTML({
    economy,
    isNightmare,
    nmUnlocked,
    activeStages,
    cleared,
    highestUnlockedIndex,
    selIdx,
    activeChapter,
    squadPower,
    fmtNum,
  }) {
    const chapters = {};
    activeStages.forEach((stage, index) => {
      if (!chapters[stage.chapter]) {
        chapters[stage.chapter] = { chapter: stage.chapter, name: stage.chapterName, stages: [] };
      }
      chapters[stage.chapter].stages.push({ ...stage, index });
    });

    const chNum = Math.max(1, Math.min(5, Number(activeChapter) || 1));
    const chData = chapters[chNum] || chapters[1];
    const mapMeta = CAMPAIGN_MAP_CHAPTERS?.[chNum] || {
      chapter: chNum,
      name: chData?.name || `Chapter ${chNum}`,
      tagline: '',
      backdrop: chNum === 5 ? 'assets/backdrops/realm_tempest_citadel.webp' : `assets/backdrops/chapter_${chNum}.webp`,
      particleTheme: chNum === 5 ? 'citadel' : 'ember',
      accent: '#f2cf7e',
      glow: 'rgba(242, 207, 126, 0.5)',
      nodes: [
        { x: 19, y: 60 },
        { x: 50, y: 38 },
        { x: 81, y: 54 },
      ],
    };
    const chWeather = isNightmare ? getNightmareWeatherByChapter(chNum) : getFieldWeatherByChapter(chNum);
    const chestStatus = economy.getChapterStarChests(chNum, isNightmare);
    const idleStatus = !isNightmare ? economy.getIdleChestStatus() : null;
    const leadGuardianId = _getSquadLeadTemplateId(economy);
    const leadOwned = economy.state.roster?.[leadGuardianId];

    // Chapter tabs (5 compact realm pills) — single source of truth via economy.getChapterStarChests
    const chapterTabsHTML = [1, 2, 3, 4, 5].map((c) => {
      const cGroup = chapters[c];
      if (!cGroup) return '';
      const cChests = economy.getChapterStarChests(c, isNightmare);
      const cStars = cChests.stars;
      const firstStageIdx = cGroup.stages[0]?.index ?? 0;
      const cUnlocked = (!isNightmare || nmUnlocked) && firstStageIdx <= highestUnlockedIndex;
      const cWeather = isNightmare ? getNightmareWeatherByChapter(c) : getFieldWeatherByChapter(c);
      const isActive = c === chNum;
      return `
        <button type="button" data-map-chapter="${c}" class="camp-ch-tab rq-tab-forged relative flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-extrabold transition min-w-0 ${
          isActive
            ? (isNightmare ? 'is-active is-nightmare' : 'is-active')
            : cUnlocked
              ? 'is-unlocked'
              : 'is-locked opacity-70'
        }" title="Ch.${c}: ${cGroup.name} (★ ${cStars}/9)">
          <span class="shrink-0 inline-flex items-center">${cUnlocked ? renderIconGlyph(cWeather?.icon || 'map', 'rq-icon-xs') : renderUiIcon('lock', 'rq-icon-xs')}</span>
          <span class="truncate">Ch.${c}</span>
          <span class="text-[10px] ${cStars >= 9 ? 'text-amber-300' : 'text-slate-400'} tabular-nums shrink-0">★${cStars}</span>
          ${cChests.claimableCount > 0 ? '<span class="camp-ch-tab-dot notif-dot-alive" aria-hidden="true"></span>' : ''}
        </button>
      `;
    }).join('');

    // Build SVG curved segments between the 3 chapter nodes
    const nodes = mapMeta.nodes;
    const chStages = chData?.stages || [];
    const svgSegmentsHTML = chStages.slice(0, 2).map((st, idx) => {
      const nextSt = chStages[idx + 1];
      if (!nextSt || !nodes[idx] || !nodes[idx + 1]) return '';
      const d = _buildSvgSegmentPath(nodes[idx], nodes[idx + 1]);
      const segUnlocked = (!isNightmare || nmUnlocked) && nextSt.index <= highestUnlockedIndex;
      const segCleared = Number(cleared[st.id] || 0) > 0 && segUnlocked;
      return `
        <path d="${d}" class="camp-path-rail" />
        <path d="${d}" class="camp-path-glow ${segCleared ? 'is-cleared' : segUnlocked ? 'is-unlocked' : 'is-locked'}" />
      `;
    }).join('');

    // Determine where Squad Vanguard pin should hover
    let pinNodeIdx = chStages.findIndex((st) => st.index === selIdx);
    if (pinNodeIdx < 0) {
      // Fallback to highest unlocked stage in this chapter
      for (let i = chStages.length - 1; i >= 0; i--) {
        if ((!isNightmare || nmUnlocked) && chStages[i].index <= highestUnlockedIndex) {
          pinNodeIdx = i;
          break;
        }
      }
      if (pinNodeIdx < 0) pinNodeIdx = 0;
    }
    const pinPos = nodes[pinNodeIdx] || nodes[0];
    const showVanguardPin = (!isNightmare || nmUnlocked) && chStages[pinNodeIdx] && chStages[pinNodeIdx].index <= highestUnlockedIndex;

    // Stage medallion nodes
    const stageNodesHTML = chStages.map((st, idx) => {
      const pos = nodes[idx] || { x: 20 + idx * 30, y: 50 };
      const unlocked = (!isNightmare || nmUnlocked) && st.index <= highestUnlockedIndex;
      const stars = Number(cleared[st.id] || 0);
      const isSelected = st.index === selIdx;
      const isFrontier = unlocked && stars === 0 && st.index === highestUnlockedIndex;
      const leadEnemy = _getChapterLeadEnemy(st);
      const leadTpl = leadEnemy ? CREATURE_MAP[leadEnemy.templateId] : null;
      const powerOk = squadPower >= st.recPower;

      return `
        <button
          type="button"
          data-select-stage="${st.index}"
          data-node-idx="${idx}"
          data-node-x="${pos.x}"
          data-node-y="${pos.y}"
          style="left: ${pos.x}%; top: ${pos.y}%;"
          class="camp-map-node campaign-select-btn ${st.isBoss ? 'is-boss' : ''} ${isSelected ? 'is-selected' : ''} ${isFrontier ? 'is-frontier' : ''} ${!unlocked ? 'is-locked' : ''} ${isNightmare ? 'is-nightmare' : ''}"
          title="${st.id} ${st.name} (Rec ${fmtNum(st.recPower)})"
        >
          ${isSelected || isFrontier ? '<span class="camp-node-beacon" aria-hidden="true"></span>' : ''}
          ${st.isBoss ? `<span class="camp-node-crown" aria-hidden="true">${renderUiIcon('crown', 'rq-icon-sm text-amber-300')}</span>` : ''}
          <div class="camp-node-medallion">
            <div class="camp-node-portrait svg-box" data-element="${leadTpl?.element || 'fire'}">
              ${leadEnemy ? renderCreatureSVG(leadEnemy.templateId, leadEnemy.stars || 2, { bare: true }) : ''}
            </div>
            ${!unlocked ? `<div class="camp-node-lock">${renderUiIcon('lock', 'rq-icon-md text-slate-300')}</div>` : ''}
          </div>
          <div class="camp-node-plate">
            <div class="camp-node-code-row">
              <span class="camp-node-code">${st.id}</span>
              ${unlocked ? `<span class="camp-node-stars">${[1, 2, 3].map((n) => `<span class="${n <= stars ? 'text-amber-300' : 'text-slate-600'}">★</span>`).join('')}</span>` : ''}
            </div>
            <div class="camp-node-name">${st.name}</div>
            <div class="camp-node-pwr ${powerOk ? 'text-emerald-300' : 'text-amber-300'}">${fmtNum(st.recPower)}</div>
          </div>
        </button>
      `;
    }).join('');

    // Compact floating Idle Yield Chest pill (top-right inside map canvas)
    const idlePillHTML = idleStatus
      ? `
        <button
          type="button"
          id="btn-claim-idle-chest"
          class="camp-idle-pill shrink-0 ${idleStatus.canClaim ? 'is-ready' : ''}"
          ${idleStatus.canClaim ? '' : 'disabled'}
          title="Vault Spoils (${idleStatus.elapsedMinutes}m accrued • ${fmtNum(idleStatus.goldPerMin)} Gold/m)"
        >
          <span class="camp-yield-chest-wrap shrink-0">
            ${idleStatus.canClaim
              ? `<img src="assets/ui/chest_tier_bronze.webp" alt="" class="camp-yield-chest-img" width="24" height="24" onerror="this.style.display='none';this.nextElementSibling.classList.remove('hidden');" /><span class="hidden text-amber-300 inline-flex items-center">${renderUiIcon('chest', 'rq-icon-md')}</span>`
              : `<span class="text-amber-300/80 inline-flex items-center">${renderUiIcon('hourglass', 'rq-icon-md')}</span>`
            }
          </span>
          <div class="text-left leading-tight min-w-0">
            <div class="text-[9.5px] font-extrabold uppercase tracking-wider ${idleStatus.canClaim ? 'text-amber-200' : 'text-slate-400'}">
              ${idleStatus.canClaim ? 'Claim Spoils' : 'Gathering...'}
            </div>
            <div class="text-[10px] font-bold text-slate-200 tabular-nums truncate inline-flex items-center gap-1">
              <span class="inline-flex items-center gap-0.5">${renderUiIcon('gold', 'rq-icon-xs text-amber-300')}${fmtNum(idleStatus.accruedGold)}</span>
              <span>•</span>
              <span class="inline-flex items-center gap-0.5">${renderUiIcon('xp', 'rq-icon-xs text-emerald-300')}${fmtNum(idleStatus.accruedXp)}</span>
            </div>
          </div>
          ${idleStatus.hasRedDot ? '<span class="camp-idle-dot notif-dot-alive relative w-2 h-2 rounded-full bg-rose-500 shrink-0" aria-hidden="true"></span>' : ''}
        </button>
      `
      : '';

    // Bottom Chapter Star Milestone Chest bar (3★ / 6★ / 9★)
    const starPct = Math.min(100, Math.round((chestStatus.stars / Math.max(1, chestStatus.maxStars)) * 100));
    const CHEST_TIER_ART = [
      'assets/ui/chest_tier_bronze.webp',
      'assets/ui/chest_tier_epic.webp',
      'assets/ui/chest_tier_grand.webp',
    ];
    const chestsHTML = chestStatus.tiers.map((tier, tierIdx) => {
      const rewardText = _formatChestRewardText(tier);
      const chestImgSrc = CHEST_TIER_ART[Math.min(CHEST_TIER_ART.length - 1, tierIdx)];
      return `
        <button
          type="button"
          data-claim-ch-chest="${chNum}"
          data-chest-threshold="${tier.threshold}"
          data-chest-nm="${isNightmare ? '1' : '0'}"
          class="camp-chest-btn ${tier.claimed ? 'is-claimed' : tier.canClaim ? 'is-claimable' : 'is-locked'}"
          ${tier.canClaim ? '' : 'disabled'}
          title="${tier.label} Chapter Chest: ${rewardText}"
        >
          <span class="camp-chest-art shrink-0">
            <img src="${chestImgSrc}" alt="" class="camp-chest-img" width="24" height="24" onerror="this.style.display='none';this.nextElementSibling.classList.remove('hidden');" />
            <span class="hidden text-amber-300 inline-flex items-center">${renderIconGlyph(tier.icon, 'rq-icon-sm')}</span>
            ${tier.claimed ? '<span class="camp-chest-check" aria-hidden="true">✓</span>' : ''}
          </span>
          <div class="text-left leading-none">
            <div class="text-[10px] font-extrabold ${tier.claimed ? 'text-emerald-300' : tier.canClaim ? 'text-amber-200' : 'text-slate-400'}">${tier.label}</div>
            <div class="text-[9px] font-bold ${tier.canClaim ? 'text-amber-100' : 'text-slate-500'} truncate max-w-[74px] inline-flex items-center gap-0.5">
              ${tier.claimed ? 'Claimed' : tier.relicMinRarity ? `${tier.relicMinRarity}+` : tier.gems ? `${renderUiIcon('gem', 'rq-icon-xs text-sky-300')}${tier.gems}` : `${renderUiIcon('gold', 'rq-icon-xs text-amber-300')}${fmtNum(tier.gold)}`}
            </div>
          </div>
        </button>
      `;
    }).join('');

    const nmLockOverlay = isNightmare && !nmUnlocked
      ? `
        <div class="camp-nm-lock-overlay">
          <div class="rounded-xl border border-rose-400/55 bg-[#190e10]/92 px-4 py-3 text-center max-w-[300px] shadow-2xl space-y-1">
            <div class="text-xs font-extrabold text-rose-200 inline-flex items-center justify-center gap-1">${renderUiIcon('lock', 'rq-icon-xs')} Nightmare Realms Locked</div>
            <p class="text-[11px] text-slate-300 leading-snug">
              Conquer Normal <b>4-3 (Crown of Aether)</b> to awaken Lv. 28–50 Dual Boss realms &amp; Mythic Star Chests.
            </p>
          </div>
        </div>
      `
      : '';

    return `
      <div class="split-col gap-1.5 min-h-0" data-map-chapter-active="${chNum}" data-map-diff-active="${isNightmare ? 'nightmare' : 'normal'}">
        <!-- Difficulty Toggle + 5 Chapter Realm Switcher -->
        <div class="shrink-0 flex flex-col gap-1.5">
          <div class="campaign-diff-wrap rq-well-recessed grid grid-cols-2 gap-1.5 p-1 rounded-xl">
            <button data-camp-diff="normal" class="btn-camp-diff rq-tab-forged py-1 rounded-lg text-[11px] font-extrabold transition inline-flex items-center justify-center gap-1 ${
              !isNightmare ? 'is-active' : ''
            }">
              ${renderUiIcon('map', 'rq-icon-xs')} Normal (Ch. 1–5)
            </button>
            <button data-camp-diff="nightmare" class="btn-camp-diff rq-tab-forged py-1 rounded-lg text-[11px] font-extrabold transition inline-flex items-center justify-center gap-1 ${
              isNightmare ? 'is-active is-nightmare' : ''
            }">
              ${nmUnlocked ? `${renderUiIcon('flame', 'rq-icon-xs')} Nightmare (Lv.28–50)` : `${renderUiIcon('lock', 'rq-icon-xs')} Nightmare (Clear 4-3)`}
            </button>
          </div>

          <div class="camp-ch-tabs-row rq-well-recessed p-1 rounded-xl">
            ${chapterTabsHTML}
          </div>
        </div>

        <!-- Animated Interactive Chapter Realm Map -->
        <div class="camp-map-viewport rq-panel-basalt rq-frame-bronze flex-1 min-h-0 relative rounded-2xl overflow-hidden ${isNightmare ? 'is-nightmare' : ''}" data-particle-theme="${mapMeta.particleTheme}">
          <div class="camp-map-backdrop" style="background-image: url('${mapMeta.backdrop}');"></div>
          <div class="camp-map-vignette"></div>
          <canvas class="camp-map-canvas" aria-hidden="true"></canvas>

          <!-- Top-Left Chapter Emblem & Weather -->
          <div class="camp-map-hud-top">
            <div class="camp-chapter-plaque">
              <div class="camp-chapter-header-row">
                <span class="camp-chapter-title font-display text-xs font-extrabold tracking-wider ${isNightmare ? 'text-rose-200' : 'text-amber-200'} uppercase">
                  Ch.${chNum} • ${mapMeta.name}
                </span>
                ${chWeather ? `<span data-explain="weather:${chWeather.id}" role="button" tabindex="0" aria-haspopup="dialog" class="camp-chapter-buff-pill is-explain-trigger px-1.5 py-0.5 rounded border text-[9px] font-bold inline-flex items-center gap-1 ${chWeather.badgeClass}" title="${chWeather.name} (Tap for effect)">${renderIconGlyph(chWeather.icon, 'rq-icon-xs')} ${chWeather.name}</span>` : ''}
              </div>
              <div class="camp-chapter-tagline text-[10px] text-slate-300/90 truncate hidden sm:block">${mapMeta.tagline}</div>
            </div>
            ${idlePillHTML}
          </div>

          <!-- Animated SVG Brass Expedition Trail -->
          <svg class="camp-map-svg" viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden="true">
            ${svgSegmentsHTML}
          </svg>

          <!-- Interactive Stage Medallion Nodes -->
          <div class="camp-map-nodes-layer">
            ${stageNodesHTML}

            <!-- Animated Gliding Squad Vanguard Pin -->
            ${showVanguardPin ? `
              <div
                id="camp-vanguard-pin"
                class="camp-vanguard-pin"
                style="left: ${pinPos.x}%; top: ${pinPos.y}%;"
                title="Active Squad Vanguard"
              >
                <div class="camp-vanguard-avatar svg-box">${renderCreatureSVG(leadGuardianId, leadOwned?.stars || 1, { bare: true })}</div>
                <span class="camp-vanguard-tip" aria-hidden="true"></span>
              </div>
            ` : ''}
          </div>

          <!-- Bottom Docked Chapter Star Milestone Chests (3★ / 6★ / 9★) -->
          <div class="camp-map-chest-dock">
            <div class="flex items-center gap-2 shrink-0">
              <div class="text-[10px] font-extrabold uppercase tracking-wider text-amber-200 whitespace-nowrap">
                ★ ${chestStatus.stars}/${chestStatus.maxStars}
              </div>
              <div class="camp-chest-progress hidden sm:block">
                <div class="camp-chest-progress-fill" style="width: ${starPct}%;"></div>
              </div>
            </div>
            <div class="flex items-center gap-1.5">
              ${chestsHTML}
            </div>
          </div>

          ${nmLockOverlay}
        </div>
      </div>
    `;
  }

  function mountParticlesIn(containerEl, isNightmare = false) {
    if (!containerEl) return;
    const viewport = containerEl.querySelector('.camp-map-viewport');
    const canvas = viewport?.querySelector('.camp-map-canvas');
    if (!viewport || !canvas) return;
    const theme = viewport.dataset.particleTheme || 'ember';
    startParticles(canvas, theme, isNightmare);
  }

  function updateNodeSelectionInPlace(containerEl, stageIndex) {
    if (!containerEl) return false;
    const targetBtn = containerEl.querySelector(`.camp-map-node[data-select-stage="${stageIndex}"]`);
    if (!targetBtn) return false;

    containerEl.querySelectorAll('.camp-map-node.is-selected').forEach((btn) => {
      btn.classList.remove('is-selected');
      if (!btn.classList.contains('is-frontier')) {
        const beacon = btn.querySelector('.camp-node-beacon');
        if (beacon) beacon.remove();
      }
    });

    targetBtn.classList.add('is-selected');
    if (!targetBtn.querySelector('.camp-node-beacon')) {
      const beacon = document.createElement('span');
      beacon.className = 'camp-node-beacon';
      beacon.setAttribute('aria-hidden', 'true');
      targetBtn.prepend(beacon);
    }

    const pin = containerEl.querySelector('#camp-vanguard-pin');
    if (pin && !targetBtn.classList.contains('is-locked')) {
      const x = targetBtn.dataset.nodeX;
      const y = targetBtn.dataset.nodeY;
      pin.style.left = `${x}%`;
      pin.style.top = `${y}%`;
      pin.classList.remove('is-hopping');
      void pin.offsetWidth;
      pin.classList.add('is-hopping');
    }
    return true;
  }

  // ========================================================================
  // PRE-BOSS & CHAPTER INTRO ILLUSTRATED STORY DIALOGUE OVERLAY
  // ========================================================================

  function getStoryBeatForStage(stageId) {
    if (!stageId) return null;
    return CAMPAIGN_STORY_BEATS?.[String(stageId)] || null;
  }

  function openStoryDialogue(stageId, { SoundFX, economy, onComplete, completeLabel } = {}) {
    const story = getStoryBeatForStage(stageId);
    if (!story || !Array.isArray(story.beats) || story.beats.length === 0) {
      if (typeof onComplete === 'function') onComplete();
      return;
    }

    const shell = document.getElementById('app-shell') || document.body;
    let overlay = document.getElementById('story-dialogue-overlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'story-dialogue-overlay';
      overlay.className = 'story-dialogue-overlay';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      shell.appendChild(overlay);
    }

    let beatIndex = 0;
    const mapMeta = CAMPAIGN_MAP_CHAPTERS?.[story.chapter];
    const isPostVictory = Boolean(story.postVictory);
    const badgeLabel = story.badgeLabel || `Stage ${stageId}`;
    const resolvedCompleteLabel = completeLabel || story.completeLabel || (typeof onComplete === 'function' ? `${renderUiIcon('swords', 'rq-icon-xs')} Enter Battle` : '✓ Close');

    const finish = () => {
      if (economy && typeof economy.markStoryBeatSeen === 'function') {
        economy.markStoryBeatSeen(stageId);
      }
      overlay.classList.add('hidden');
      overlay.innerHTML = '';
      if (typeof onComplete === 'function') onComplete();
    };

    const renderBeat = () => {
      const beat = story.beats[beatIndex];
      if (!beat) {
        finish();
        return;
      }
      const isLast = beatIndex >= story.beats.length - 1;
      const tpl = CREATURE_MAP[beat.speakerId];
      const isBoss = beat.mood === 'boss';
      const isRight = beat.side === 'right';
      const cueElement = beat.cueElement || tpl?.element || 'light';
      SoundFX?.playDialogueCue?.(cueElement);

      overlay.classList.remove('hidden');
      overlay.innerHTML = `
        <div class="story-backdrop" style="background-image: url('${mapMeta?.backdrop || 'assets/backdrops/chapter_1.webp'}');"></div>
        <div class="story-scrim"></div>
        <div class="story-stage">
          <div class="story-top-bar rq-panel-basalt">
            <div class="flex items-center gap-2 min-w-0">
              <span class="rq-well-pill px-2 py-0.5 rounded-md text-amber-200 text-[11px] font-extrabold shrink-0">${badgeLabel}</span>
              <span class="font-display text-xs font-extrabold tracking-wider text-amber-100 uppercase truncate">${story.title}</span>
            </div>
            <button type="button" id="btn-story-skip" class="rq-btn-bronze px-3 py-1 rounded-lg text-xs font-extrabold shrink-0 inline-flex items-center gap-1">
              <span>Skip</span> ${renderUiIcon('skip', 'rq-icon-xs')}
            </button>
          </div>

          <div class="story-portrait-row ${isRight ? 'is-right' : 'is-left'}">
            <div class="story-portrait-frame ${isBoss ? 'is-boss' : 'is-ally'}">
              <div class="story-portrait-sprite svg-box">${renderCreatureSVG(beat.speakerId, isBoss ? 4 : 3, true)}</div>
            </div>
          </div>

          <div class="story-dialogue-box rq-panel-basalt rq-frame-bronze ${isBoss ? 'is-boss' : 'is-ally'}" id="story-dialogue-card">
            <div class="flex items-center justify-between gap-2 mb-1.5">
              <div class="flex items-center gap-2 min-w-0">
                <span class="story-speaker-plate px-2.5 py-0.5 rounded-md border text-[10px] font-extrabold inline-flex items-center gap-1 ${isBoss ? 'is-boss' : 'is-ally'}">
                  ${tpl?.element ? renderElementIcon(tpl.element, 'rq-icon-xs') : renderUiIcon('star', 'rq-icon-xs')} ${beat.speakerName}
                </span>
                <span class="text-[11px] font-bold text-amber-100/65 truncate">${beat.speakerTitle || ''}</span>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                ${story.beats.map((_, i) => `<span class="story-beat-pip ${i === beatIndex ? 'is-active' : ''}"></span>`).join('')}
              </div>
            </div>
            <p class="story-dialogue-text">${beat.line}</p>
            <div class="flex items-center justify-between mt-3 pt-2 border-t border-amber-500/20">
              <span class="text-[10px] font-bold text-amber-100/55">Tap to continue</span>
              <button type="button" id="btn-story-next" class="${isLast && typeof onComplete === 'function' ? 'rq-btn-forged-gold btn-cta-sheen' : isLast ? 'btn-gold' : 'rq-btn-bronze'} py-1.5 px-4 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5">
                ${isLast ? resolvedCompleteLabel : 'Next →'}
              </button>
            </div>
          </div>
        </div>
      `;

      overlay.querySelector('#btn-story-skip')?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (typeof onComplete === 'function' && !isPostVictory) SoundFX?.playUiFight?.();
        else SoundFX?.playUiClose?.();
        finish();
      });

      const advance = () => {
        beatIndex += 1;
        if (beatIndex >= story.beats.length) {
          if (typeof onComplete === 'function' && !isPostVictory) SoundFX?.playUiFight?.();
          else SoundFX?.playUiClose?.();
          finish();
        } else {
          renderBeat();
        }
      };

      overlay.querySelector('#btn-story-next')?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        advance();
      });

      overlay.querySelector('#story-dialogue-card')?.addEventListener('click', advance);
    };

    renderBeat();
  }

  NS.CampaignMap = {
    renderCampaignMapLeftPaneHTML,
    mountParticlesIn,
    stopParticles,
    updateNodeSelectionInPlace,
    getStoryBeatForStage,
    openStoryDialogue,
  };
})();
