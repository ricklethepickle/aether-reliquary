(() => {
  'use strict';

  const NS = (window.AetherReliquary = window.AetherReliquary || {});
  const {
    ELEMENTS,
    STAR_MULTIPLIERS,
    RARITY,
    RARITY_STYLES,
    CREATURES,
    CREATURE_MAP,
    renderCreatureSVG,
    RELIC_SLOT_ORDER,
    RELIC_SLOTS,
    RELIC_SETS,
    RELIC_CONFIG,
    getRelicName,
    getRelicMainStat,
    getRelicSubstats,
    renderRelicSetEmblemHTML,
    renderUiIcon,
    renderElementIcon,
    renderIconGlyph,
    getFieldWeatherById,
    FIELD_WEATHER,
    SPIRE_FLOORS,
    CREATURE_AWAKENINGS,
    WORLD_BOSS_CONFIG,
    WORLD_BOSS_ROSTER,
    FRIEND_DUEL_PRESETS,
    DUO_PACTS,
  } = NS.Data;

  // ========================================================================
  // MODULE 4B: modesUi.js — Aether Spire & Aether Arena UI Renderers
  // ========================================================================

  function estimateEnemySquadPower(enemies = []) {
    let total = 0;
    for (const e of enemies) {
      const tpl = CREATURE_MAP[e.templateId];
      if (!tpl) continue;
      const levelMult = 1 + ((e.level || 1) - 1) * 0.08;
      const clampedStars = Math.max(1, Math.min(5, Math.floor(Number(e.stars) || 1)));
      const starMult = STAR_MULTIPLIERS[clampedStars]?.statMult ?? 1.0;
      const mult = levelMult * starMult * (e.scale ?? 1.0);
      const hp = tpl.baseStats.hp * mult;
      const atk = tpl.baseStats.atk * mult;
      const def = tpl.baseStats.def * mult;
      const spd = tpl.baseStats.spd * (1 + (clampedStars - 1) * 0.04);
      const critFactor = 1 + tpl.baseStats.critRate * Math.max(0, tpl.baseStats.critDmg - 1);
      total += hp * 0.19 + atk * critFactor * 2.75 + def * 1.65 + spd * 1.4;
    }
    return Math.round(total);
  }

  function renderWeeklyAnomalyCardHTML(anomaly, scopeId) {
    if (!anomaly) return '';
    return `
      <div class="weekly-anomaly-wrap" data-anomaly-scope="${scopeId}">
        <button type="button" class="weekly-anomaly-pill rq-weekly-boon-pill" data-anomaly-toggle="${scopeId}" aria-expanded="false" title="Weekly Reliquary Anomaly — tap for details">
          <span class="weekly-anomaly-pill-left">
            <span class="weekly-anomaly-kicker">${renderUiIcon(anomaly.icon || 'spark', 'rq-icon-xs text-amber-300')} WEEKLY BOON</span>
            <span class="weekly-anomaly-name">${anomaly.name}</span>
            <span class="weekly-anomaly-short">• ${anomaly.short}</span>
          </span>
          <span class="weekly-anomaly-caret" aria-hidden="true">▾</span>
        </button>
        <div id="${scopeId}-anomaly-detail" class="weekly-anomaly-detail rq-well-recessed hidden">
          <div class="weekly-anomaly-desc">${anomaly.description}</div>
          ${anomaly.tip ? `<div class="weekly-anomaly-tip">${renderUiIcon('tip', 'rq-icon-xs text-amber-300')} <span>${anomaly.tip}</span></div>` : ''}
        </div>
      </div>
    `;
  }

  function bindWeeklyAnomalyToggle(container, SoundFX) {
    if (!container) return;
    container.querySelectorAll('[data-anomaly-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const scope = btn.dataset.anomalyToggle;
        const panel = document.getElementById(`${scope}-anomaly-detail`);
        if (!panel) return;
        const willOpen = panel.classList.contains('hidden');
        panel.classList.toggle('hidden', !willOpen);
        btn.setAttribute('aria-expanded', String(willOpen));
        btn.classList.toggle('is-open', willOpen);
        SoundFX?.playUiLatch?.();
      });
    });
  }

  // ------------------------------------------------------------------------
  // AETHER SPIRE VIEW & BLESSING PICKER MODAL
  // ------------------------------------------------------------------------

  function renderSpireView(ctx) {
    const container = document.getElementById('spire-view');
    if (!container) return;

    const { economy, SoundFX, fmtNum, showToast, switchTab, startSpireFloor, closeExplainPopover } = ctx;
    const status = economy.getSpireStatus();
    const squad = economy.getActiveSquad().filter((s) => !s.empty && s.creature);
    const squadPower = economy.getSquadPower();

    const activeBuffsHTML = status.activeBuffs.length > 0
      ? status.activeBuffs.map((b) => {
          const rStyle = RARITY_STYLES[b.rarity] || RARITY_STYLES[RARITY.RARE];
          return `
            <span class="spire-active-buff-chip inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[9.5px] font-bold ${rStyle.badge}" title="${b.name}: ${b.description}">
              <span>${renderIconGlyph(b.icon, 'rq-icon-xs')}</span>
              <span>${b.name}</span>
            </span>
          `;
        }).join('')
      : `<span class="text-[10px] text-amber-100/65">Clear floors to draft 1 of 3 Run Blessings.</span>`;

    const vitalityStripHTML = squad.length > 0
      ? squad.map((s) => {
          const c = s.creature;
          const carry = status.unitCarry[c.id];
          const alive = !carry || (carry.alive !== false && carry.hpPct > 0);
          const rawHpPct = carry ? Math.round((carry.hpPct || 0) * 100) : 100;
          const clampedHp = alive ? Math.max(1, Math.min(100, rawHpPct)) : 0;
          const rawRage = carry ? Math.max(0, Math.min(100, Math.round(carry.rage || 0))) : 0;
          const clampedRage = alive ? rawRage : 0;
          const hpTone = clampedHp > 55 ? 'is-high' : clampedHp > 25 ? 'is-mid' : 'is-low';
          const rageFull = alive && clampedRage >= 100;
          return `
            <button
              type="button"
              data-explain="spire_unit:${c.id}"
              aria-haspopup="dialog"
              aria-label="${c.name}, ${alive ? `${clampedHp}% HP, ${clampedRage} Rage` : 'KO'}"
              title="${c.name} — ${alive ? `HP ${clampedHp}% • Rage ${clampedRage}/100` : 'KO'} (Tap for details)"
              class="spire-vitality-tile rq-well-recessed is-explain-trigger ${alive ? '' : 'is-ko'} ${rageFull ? 'is-ult-ready' : ''}"
            >
              <div class="spire-vitality-portrait rq-portrait-stage relative rounded-lg overflow-hidden ${alive ? '' : 'grayscale'}" data-element="${c.element || 'light'}">
                ${renderCreatureSVG(c.id, c.stars, { bare: true })}
                ${!alive ? '<span class="spire-ko-veil absolute inset-0 flex items-center justify-center text-[8px] font-extrabold text-rose-300 z-10">KO</span>' : ''}
              </div>
              <div class="spire-micro-bars w-full" aria-hidden="true">
                <div class="spire-hp-track">
                  <div class="spire-hp-fill ${hpTone} ${clampedHp > 0 ? 'has-fill' : ''}" style="width: ${clampedHp}%"></div>
                </div>
                <div class="spire-rage-track">
                  <div class="spire-rage-fill ${clampedRage > 0 ? 'has-fill' : ''} ${rageFull ? 'is-full' : ''}" style="width: ${clampedRage}%"></div>
                </div>
              </div>
            </button>
          `;
        }).join('')
      : `<div class="col-span-6 text-center text-[10px] text-amber-100/65 py-2">Assign guardians in the Squad tab first.</div>`;

    const weeklyResetBannerHTML = status.weeklyResetReady
      ? `
        <button id="btn-spire-weekly-fresh" class="spire-banner-cta is-weekly w-full py-2.5 px-3 rounded-2xl text-xs font-extrabold flex items-center justify-between shadow-lg">
          <span class="inline-flex items-center gap-1.5 text-emerald-100">${renderUiIcon('calendar', 'rq-icon-sm text-emerald-300')} New Week Ready — Start Fresh Run (${status.unclaimedFloorsCount}/${status.totalFloors} Rewards!)</span>
          <span class="spire-banner-pill px-2.5 py-0.5 rounded-lg text-[10px] font-extrabold shrink-0">Reset F1 →</span>
        </button>
      `
      : '';

    const floorJumpBannerHTML = status.canFloorJump
      ? `
        <button id="btn-spire-floor-jump" class="spire-banner-cta is-jump w-full py-2.5 px-3 rounded-2xl text-xs font-extrabold flex items-center justify-between shadow-lg">
          <span class="text-left"><span class="inline-flex items-center gap-1 text-amber-100">${renderUiIcon('spark', 'rq-icon-xs text-amber-300')} Floor-Jump to F${status.floorJumpTarget}</span> <span class="font-normal text-[10px] text-amber-100/80 block">Claim skipped rewards &amp; draft ${status.floorJumpTarget - 1} Blessings at full HP!</span></span>
          <span class="spire-banner-pill px-2.5 py-1 rounded-lg text-[10px] font-extrabold shrink-0">Jump →</span>
        </button>
      `
      : '';

    const pendingBannerHTML = status.pendingBuffs.length > 0
      ? `
        <button id="btn-spire-open-blessings" class="spire-banner-cta is-blessing w-full py-2.5 px-3 rounded-2xl text-xs font-extrabold flex items-center justify-between shadow-lg animate-pulse">
          <span class="inline-flex items-center gap-1.5 text-amber-100">${renderUiIcon('xp', 'rq-icon-sm text-amber-300')} Choose Your Run Blessing (${status.pendingBuffTotal > 1 ? `${status.pendingBuffTotal} Picks Ready!` : '1 of 3 Ready!'})</span>
          <span class="spire-banner-pill px-2.5 py-0.5 rounded-lg text-[10px] font-extrabold shrink-0">Pick →</span>
        </button>
      `
      : '';

    const clearedFloorCards = [];
    const currentFloorCards = [];
    const upcomingFloorCards = [];

    (SPIRE_FLOORS || []).forEach((fl) => {
      const clearedThisRun = fl.floor < status.currentFloor;
      const isCurrent = fl.floor === status.currentFloor && !status.runComplete;
      const claimedWeekly = Boolean(status.claimedFloors[String(fl.floor)]);
      const weather = getFieldWeatherById(fl.weatherId);
      const enemyIcons = [...new Set(fl.enemies.map((e) => CREATURE_MAP[e.templateId].element))].map((elId) => renderElementIcon(elId, 'rq-icon-xs')).join(' ');
      const pwrColor = squadPower >= fl.recPower ? 'text-emerald-300' : 'text-amber-300';
      const canClimb = isCurrent && status.pendingBuffs.length === 0 && status.livingSquadCount > 0;
      const stateCls = isCurrent ? 'is-current' : clearedThisRun ? 'is-cleared' : 'is-locked';

      const cardHTML = `
        <div class="spire-floor-card ${stateCls} rounded-2xl p-3 transition">
          <div class="flex items-center justify-between gap-2">
            <div class="min-w-0 space-y-1">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span class="spire-floor-badge px-1.5 py-0.5 rounded text-[10px] font-extrabold">F${fl.floor}</span>
                <span class="text-xs font-extrabold text-amber-50 truncate">${fl.name}</span>
                ${fl.isBoss ? '<span class="spire-boss-tag px-1.5 py-0.5 rounded text-[8px] font-extrabold uppercase">Boss</span>' : ''}
                ${weather ? `<span class="px-1.5 py-0.5 rounded border text-[8.5px] font-bold inline-flex items-center gap-0.5 ${weather.badgeClass}" title="${weather.description}">${renderIconGlyph(weather.icon, 'rq-icon-xs')} ${weather.name}</span>` : ''}
              </div>
              <div class="flex items-center gap-2 text-[10px] text-amber-100/65">
                <span class="inline-flex items-center gap-1">Foes: ${fl.enemies.length} (${enemyIcons})</span>
                <span>•</span>
                <span class="${pwrColor} font-bold">Rec ${fmtNum(fl.recPower)}</span>
              </div>
              <div class="flex items-center gap-2 text-[10px] font-semibold">
                ${claimedWeekly
                  ? `<span class="text-amber-100/55 inline-flex items-center gap-1">Weekly claimed • Practice: ${renderUiIcon('gold', 'rq-icon-xs text-amber-300')} 100 ${renderUiIcon('xp', 'rq-icon-xs text-emerald-300')} 60</span>`
                  : `
                    <span class="text-amber-300 inline-flex items-center gap-0.5">${renderUiIcon('gold', 'rq-icon-xs')} ${fmtNum(fl.rewards.gold)}</span>
                    <span class="text-emerald-300 inline-flex items-center gap-0.5">${renderUiIcon('xp', 'rq-icon-xs')} ${fmtNum(fl.rewards.xp)}</span>
                    <span class="text-sky-300 inline-flex items-center gap-0.5">${renderUiIcon('gem', 'rq-icon-xs')} ${fmtNum(fl.rewards.gems)}</span>
                    ${fl.rewards.relicMinRarity ? `<span class="text-amber-200 inline-flex items-center gap-0.5">${renderUiIcon('chest', 'rq-icon-xs text-amber-300')} ${fl.rewards.relicMinRarity}+ Relic</span>` : ''}
                  `}
              </div>
            </div>

            <div class="shrink-0">
              ${clearedThisRun
                ? `<span class="spire-badge-cleared px-2.5 py-1 rounded-xl text-[10px] font-extrabold">✓ Cleared</span>`
                : isCurrent
                  ? `<button data-spire-floor="${fl.floor}" class="btn-spire-climb px-3 py-1.5 rounded-xl text-[11px] font-extrabold shrink-0 whitespace-nowrap inline-flex items-center gap-1 ${
                      canClimb ? 'btn-gold' : 'rq-btn-disabled'
                    }" ${canClimb ? '' : 'disabled'}>
                      ${status.pendingBuffs.length > 0 ? 'Pick Buff' : status.livingSquadCount === 0 ? 'Squad KO' : `${renderUiIcon('swords', 'rq-icon-xs')} Climb`}
                    </button>`
                  : `<span class="spire-badge-locked px-2.5 py-1 rounded-xl text-[10px] font-bold inline-flex items-center gap-1">${renderUiIcon('lock', 'rq-icon-xs')} F${fl.floor}</span>`
              }
            </div>
          </div>
        </div>
      `;

      if (clearedThisRun) clearedFloorCards.push(cardHTML);
      else if (isCurrent) currentFloorCards.push(cardHTML);
      else upcomingFloorCards.push(cardHTML);
    });

    const clearedFloorsDrawerHTML = clearedFloorCards.length > 0
      ? `
        <div class="spire-cleared-group">
          <button
            type="button"
            id="btn-spire-cleared-toggle"
            class="spire-cleared-toggle"
            aria-expanded="false"
            aria-controls="spire-cleared-floors-list"
          >
            <span class="inline-flex items-center gap-1.5 min-w-0">
              <span class="spire-cleared-check" aria-hidden="true">✓</span>
              <span class="truncate">Cleared Floors (${clearedFloorCards.length})</span>
            </span>
            <span class="spire-cleared-caret" aria-hidden="true">▾</span>
          </button>
          <div id="spire-cleared-floors-list" class="hidden spire-cleared-list space-y-2">
            ${clearedFloorCards.join('')}
          </div>
        </div>
      `
      : '';

    const endlessCardHTML = status.isEndlessActive && status.currentFloorDef
      ? (() => {
          const ef = status.currentFloorDef;
          const eWeather = getFieldWeatherById(ef.weatherId);
          const enemyIcons = [...new Set(ef.enemies.map((e) => CREATURE_MAP[e.templateId]?.element).filter(Boolean))].map((elId) => renderElementIcon(elId, 'rq-icon-xs')).join(' ');
          const pwrColor = squadPower >= ef.recPower ? 'text-emerald-300' : 'text-amber-300';
          const canClimb = status.pendingBuffs.length === 0 && status.livingSquadCount > 0;
          const claimedWeekly = Boolean(status.claimedFloors[String(ef.floor)]);
          return `
            <div id="spire-endless-card" class="spire-endless-card rq-panel-basalt rounded-2xl p-3 space-y-2 shadow-xl">
              <div class="flex items-center justify-between gap-2">
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <span class="px-1.5 py-0.5 rounded bg-amber-400 text-[#1c1104] text-[9.5px] font-black inline-flex items-center gap-0.5">${renderUiIcon('infinity', 'rq-icon-xs')} F${ef.floor}</span>
                    <span class="font-display text-xs font-extrabold text-amber-200 truncate">${ef.name}</span>
                    ${ef.isBoss ? '<span class="spire-boss-tag px-1.5 py-0.5 rounded text-[8px] font-extrabold uppercase">Endless Boss</span>' : ''}
                    ${ef.archetypeTag ? `<span class="spire-floor-badge px-1.5 py-0.2 rounded text-[8px] font-bold">${ef.archetypeTag}</span>` : ''}
                    <button
                      type="button"
                      data-explain="spire_endless_info"
                      aria-haspopup="dialog"
                      aria-label="Endless Mirror Spire scaling info"
                      title="Endless scaling & Relic drops (Tap to explain)"
                      class="spire-info-btn is-explain-trigger"
                    >i</button>
                  </div>
                  <div class="flex items-center gap-2 text-[10px] text-amber-100/75 mt-1 flex-wrap">
                    <span class="inline-flex items-center gap-1">Foes: ${ef.enemies.length} (${enemyIcons})</span>
                    <span>•</span>
                    <span class="${pwrColor} font-extrabold">Mirror PWR ${fmtNum(ef.recPower)}</span>
                    ${eWeather ? `<span class="px-1.5 py-0.2 rounded border text-[8px] font-bold inline-flex items-center gap-0.5 ${eWeather.badgeClass}">${renderIconGlyph(eWeather.icon, 'rq-icon-xs')} ${eWeather.name}</span>` : ''}
                  </div>
                  <div class="flex items-center gap-2 text-[10px] font-bold mt-1 flex-wrap">
                    ${claimedWeekly
                      ? `<span class="text-amber-100/55 inline-flex items-center gap-1">Weekly claimed • Practice: ${renderUiIcon('gold', 'rq-icon-xs text-amber-300')} 100 ${renderUiIcon('xp', 'rq-icon-xs text-emerald-300')} 60</span>`
                      : `
                        <span class="text-amber-300 inline-flex items-center gap-0.5">${renderUiIcon('shard', 'rq-icon-xs')} +${ef.rewards.universalShards || 6} Univ. Shards</span>
                        <span class="text-amber-200 inline-flex items-center gap-0.5">${renderUiIcon('gold', 'rq-icon-xs')} ${fmtNum(ef.rewards.gold)}</span>
                        <span class="text-sky-300 inline-flex items-center gap-0.5">${renderUiIcon('gem', 'rq-icon-xs')} ${fmtNum(ef.rewards.gems)}</span>
                        ${ef.rewards.relicMinRarity ? `<span class="text-rose-300 inline-flex items-center gap-0.5">${renderUiIcon('chest', 'rq-icon-xs')} ${ef.rewards.relicMinRarity}+ Relic</span>` : ''}
                      `}
                  </div>
                </div>
                <button data-spire-floor="${ef.floor}" class="btn-spire-climb px-3 py-2 rounded-xl text-[11px] font-extrabold shrink-0 inline-flex items-center gap-1 ${
                  canClimb ? 'btn-gold' : 'rq-btn-disabled'
                }" ${canClimb ? '' : 'disabled'}>
                  ${status.pendingBuffs.length > 0 ? 'Pick Buff' : status.livingSquadCount === 0 ? 'Squad KO' : `${renderUiIcon('swords', 'rq-icon-xs')} F${ef.floor}`}
                </button>
              </div>
            </div>
          `;
        })()
      : '';

    const currentFloorObj = status.isEndlessActive
      ? status.currentFloorDef
      : (SPIRE_FLOORS || []).find((f) => f.floor === status.currentFloor) || (SPIRE_FLOORS || [])[0];
    const currentWeather = currentFloorObj ? getFieldWeatherById(currentFloorObj.weatherId) : null;
    const canClimbCurrent = Boolean(currentFloorObj) && !status.runComplete && status.pendingBuffs.length === 0 && status.livingSquadCount > 0;
    const currentEnemyIcons = currentFloorObj
      ? currentFloorObj.enemies.slice(0, 6).map((e) => {
          const tpl = CREATURE_MAP[e.templateId];
          return `<div class="spire-enemy-portrait rq-portrait-stage w-9 h-9 rounded-lg overflow-hidden" data-element="${tpl?.element || 'fire'}" title="${tpl?.name || ''} Lv.${e.level}">${renderCreatureSVG(e.templateId, e.stars || 3, { bare: true })}</div>`;
        }).join('')
      : '';

    container.innerHTML = `
      <div class="split-pane">
        <!-- Left Pane: Spire Alerts + Basalt-Framed Scrollable Floor Ladder -->
        <div class="split-col gap-2">
          ${weeklyResetBannerHTML}
          ${floorJumpBannerHTML}
          ${pendingBannerHTML}
          <div class="spire-ladder-shell rq-well-recessed flex-1 min-h-0 rounded-2xl p-2 flex flex-col overflow-hidden">
            <div class="flex-1 min-h-0 scroll-area space-y-2 pr-1">
              ${endlessCardHTML}
              ${currentFloorCards.join('')}
              ${clearedFloorsDrawerHTML}
              ${upcomingFloorCards.join('')}
              ${!status.isEndlessActive ? `
                <div class="spire-endless-teaser rq-panel-basalt rounded-2xl p-3 flex items-center justify-between gap-2.5">
                  <div class="min-w-0">
                    <div class="text-[11px] font-extrabold uppercase tracking-wider text-amber-300 inline-flex items-center gap-1">${renderUiIcon('infinity', 'rq-icon-xs')} Endless Mirror Spire (Floors 16+)</div>
                    <div class="text-[11px] text-amber-100/75 leading-snug mt-0.5">
                      ${status.endlessUnlocked
                        ? `Unlocked! Clear Floor 15 to push past Best Endless F${Math.max(15, status.endlessBestFloor)}.`
                        : 'Clear Floor 15 to unlock infinitely scaling Mirror Squads!'}
                    </div>
                  </div>
                  <span class="rq-well-pill px-2.5 py-1 rounded-xl text-amber-200 text-[11px] font-extrabold shrink-0 inline-flex items-center gap-1">
                    ${status.endlessUnlocked ? `Best F${Math.max(15, status.endlessBestFloor)}` : `${renderUiIcon('lock', 'rq-icon-xs')} F16+`}
                  </span>
                </div>
              ` : ''}
            </div>
          </div>
        </div>

        <!-- Right Pane: Unified Single-Scroll Spire Run Inspector + Pinned Forged-Gold Climb CTA -->
        <div class="split-col rpg-panel rq-panel-basalt spire-inspector-pane rounded-2xl overflow-hidden shadow-xl">
          <div class="flex-1 min-h-0 scroll-area">
            <div class="inspector-banner banner-hero px-4 py-3 border-b border-amber-400/35 flex items-center justify-between gap-2">
              <div class="banner-art-layer" style="background-image: url('assets/ui/banner_spire.webp');"></div>
              <div class="banner-scrim-layer"></div>
              <div class="banner-fx-layer banner-fx-brass"></div>
              <div class="banner-content min-w-0">
                <div class="spire-banner-kicker text-[10px] font-extrabold uppercase tracking-wider text-amber-300 drop-shadow flex items-center gap-1 min-w-0 max-w-full overflow-hidden">
                  ${status.isEndlessActive
                    ? `${renderUiIcon('infinity', 'rq-icon-xs shrink-0')}<span class="truncate">Endless Mirror Spire</span>`
                    : `${renderUiIcon('spire', 'rq-icon-xs shrink-0')}<span class="truncate">Trial Tower</span>`}
                </div>
                <div class="spire-banner-heading drop-shadow">
                  <div class="spire-banner-floor-title font-display font-extrabold text-amber-100">${status.isEndlessActive ? `Floor ${status.currentFloor}` : `Floor ${status.currentFloor} / ${status.totalFloors}`}</div>
                  <div class="spire-banner-best font-sans font-bold text-amber-200/80">Best: F${status.bestFloor}</div>
                </div>
              </div>
              <div class="banner-content flex items-center gap-1.5 shrink-0">
                <button id="btn-spire-sanctuary" class="px-2 py-1 rounded-lg text-[11px] font-extrabold transition inline-flex items-center gap-1 ${
                  status.canUseSanctuary
                    ? 'btn-emerald'
                    : 'rq-btn-disabled'
                }" ${status.canUseSanctuary ? '' : 'disabled'} title="Once per run: heal all living squad members by +35% Max HP">
                  ${renderUiIcon('rest', 'rq-icon-xs')} ${status.sanctuaryUsed ? 'Used' : 'Rest +35%'}
                </button>
                <button id="btn-spire-reset-run" class="rq-btn-bronze px-2 py-1 rounded-lg text-[11px] font-extrabold" title="Start a fresh Floor 1 run">
                  ↺ New
                </button>
              </div>
            </div>

            <div class="inspector-body p-3.5 space-y-2.5">
              ${renderWeeklyAnomalyCardHTML(status.weeklyAnomaly, 'spire')}
              <!-- Active Squad Vitality -->
              <div class="space-y-1.5">
                <div class="flex items-center justify-between text-xs">
                  <span class="font-bold text-amber-100">Squad Vitality (${status.livingSquadCount}/${status.totalSquadCount} Ready)</span>
                  <button id="btn-spire-swap-squad" class="text-amber-300 hover:text-amber-200 font-extrabold">Swap Bench →</button>
                </div>
                <div class="spire-vitality-grid">
                  ${vitalityStripHTML}
                </div>
              </div>

              <!-- Active Run Blessings -->
              <div class="rq-well-recessed rounded-xl p-2.5 space-y-1.5">
                <div class="text-[11px] font-extrabold uppercase tracking-wider text-amber-200">
                  Active Blessings (${status.activeBuffs.length})
                </div>
                <div class="flex flex-wrap gap-1.5">
                  ${activeBuffsHTML}
                </div>
              </div>

              <!-- Current Floor Briefing -->
              ${currentFloorObj ? `
                <div class="rq-well-recessed rounded-xl p-2.5 space-y-2">
                  <div class="flex items-center justify-between gap-2">
                    <div class="font-extrabold text-xs text-amber-50 truncate">Next: F${currentFloorObj.floor} • ${currentFloorObj.name}</div>
                    ${currentWeather ? `<span class="px-2 py-0.5 rounded border text-[10px] font-bold shrink-0 inline-flex items-center gap-1 ${currentWeather.badgeClass}">${renderIconGlyph(currentWeather.icon, 'rq-icon-xs')} ${currentWeather.name}</span>` : ''}
                  </div>
                  <div class="flex items-center gap-1.5 flex-wrap">${currentEnemyIcons}</div>
                  <div class="text-[11px] text-amber-100/75 flex items-center justify-between">
                    <span>Recommended PWR: <b class="${squadPower >= currentFloorObj.recPower ? 'text-emerald-300' : 'text-amber-300'}">${fmtNum(currentFloorObj.recPower)}</b></span>
                    <span>Your PWR: <b class="text-amber-200">${fmtNum(squadPower)}</b></span>
                  </div>
                </div>
              ` : ''}
            </div>
          </div>

          <div class="inspector-footer spire-inspector-footer shrink-0 p-3">
            ${currentFloorObj ? `
              <button data-spire-floor="${currentFloorObj.floor}" class="btn-spire-climb w-full py-2 rounded-xl text-sm font-extrabold transition inline-flex items-center justify-center gap-1.5 ${
                canClimbCurrent ? 'rq-btn-forged-gold btn-cta-sheen' : 'rq-btn-disabled'
              }" ${canClimbCurrent ? '' : 'disabled'}>
                ${status.pendingBuffs.length > 0 ? `${renderUiIcon('xp', 'rq-icon-sm')} Pick Your Pending Blessing First` : status.livingSquadCount === 0 ? 'Squad KO — Swap Bench or Start New Run' : `${renderUiIcon('swords', 'rq-icon-sm')} Climb Floor ${currentFloorObj.floor}`}
              </button>
            ` : ''}
          </div>
        </div>
      </div>
    `;

    document.getElementById('btn-spire-swap-squad')?.addEventListener('click', () => {
      switchTab('squad');
    });

    bindWeeklyAnomalyToggle(container, SoundFX);

    document.getElementById('btn-spire-cleared-toggle')?.addEventListener('click', (ev) => {
      closeExplainPopover?.();
      SoundFX.playUiTab();
      const btn = ev.currentTarget;
      const list = document.getElementById('spire-cleared-floors-list');
      if (!list) return;
      const willOpen = list.classList.contains('hidden');
      list.classList.toggle('hidden', !willOpen);
      btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      const caret = btn.querySelector('.spire-cleared-caret');
      if (caret) caret.textContent = willOpen ? '▴' : '▾';
    });

    document.getElementById('btn-spire-sanctuary')?.addEventListener('click', () => {
      closeExplainPopover?.();
      const res = economy.useSpireSanctuaryRest();
      if (res.ok) {
        SoundFX.heal();
        showToast(`Sanctuary Rest healed ${res.healedCount} guardian${res.healedCount > 1 ? 's' : ''} (+35% HP)!`, 'success');
        renderSpireView(ctx);
      }
    });

    document.getElementById('btn-spire-reset-run')?.addEventListener('click', () => {
      closeExplainPopover?.();
      SoundFX.click();
      economy.resetSpireRun();
      showToast('Fresh Aether Spire run started at Floor 1!', 'info');
      renderSpireView(ctx);
    });

    document.getElementById('btn-spire-weekly-fresh')?.addEventListener('click', () => {
      closeExplainPopover?.();
      SoundFX.click();
      economy.resetSpireRun();
      showToast('New Weekly Spire Run started at Floor 1 — rewards ready!', 'success');
      renderSpireView(ctx);
    });

    document.getElementById('btn-spire-floor-jump')?.addEventListener('click', () => {
      closeExplainPopover?.();
      const res = economy.executeSpireFloorJump();
      if (res.ok) {
        SoundFX.victory();
        const parts = [];
        if (res.gold) parts.push(`+${fmtNum(res.gold)} Gold`);
        if (res.xp) parts.push(`+${fmtNum(res.xp)} XP`);
        if (res.gems) parts.push(`+${fmtNum(res.gems)} Gems`);
        if (res.universalShards) parts.push(`+${res.universalShards} Shards`);
        if (res.relics?.length) parts.push(`+${res.relics.length} Relic${res.relics.length > 1 ? 's' : ''}`);
        const rewardSummary = parts.length ? ` (${parts.join(' • ')})` : '';
        showToast(`Jumped to Spire F${res.jumpTarget}! Draft ${res.pendingBuffTotal} Blessings${rewardSummary}`, 'success');
        renderSpireView(ctx);
        openSpireBuffModal(ctx);
      }
    });

    document.getElementById('btn-spire-open-blessings')?.addEventListener('click', () => {
      SoundFX.click();
      openSpireBuffModal(ctx);
    });

    container.querySelectorAll('.btn-spire-climb').forEach((btn) => {
      btn.addEventListener('click', () => {
        const floorNum = Number(btn.dataset.spireFloor);
        SoundFX.playUiFight();
        startSpireFloor(floorNum);
      });
    });
  }

  function openSpireBuffModal(ctx) {
    const modal = document.getElementById('spire-buff-modal');
    const body = document.getElementById('spire-buff-modal-body');
    if (!modal || !body) return;

    const { economy, SoundFX, showToast, onSpireBuffPicked } = ctx;
    const status = economy.getSpireStatus();
    if (!status.pendingBuffs.length) {
      modal.classList.add('hidden');
      return;
    }

    const headingEl = modal.querySelector('h3');
    if (headingEl) {
      headingEl.textContent = status.pendingBuffTotal > 1
        ? `Choose 1 of 3 Blessings (${status.pendingBuffTotal} picks left)`
        : 'Choose 1 of 3 Blessings';
    }

    const catColors = {
      Offense: 'spire-cat-offense',
      Defense: 'spire-cat-defense',
      Tempo: 'spire-cat-tempo',
    };

    body.innerHTML = status.pendingBuffs.map((buff) => {
      const rarityKey = String(buff.rarity || RARITY.RARE).toLowerCase();
      const rStyle = RARITY_STYLES[buff.rarity] || RARITY_STYLES[RARITY.RARE];
      const catCls = catColors[buff.category] || 'spire-cat-tempo';
      return `
        <button data-pick-spire-buff="${buff.id}" data-rarity="${rarityKey}" class="btn-pick-spire-buff spire-blessing-card w-full text-left rounded-2xl p-3 transition flex items-center gap-3">
          <div class="spire-blessing-icon rq-well-recessed w-11 h-11 rounded-xl flex items-center justify-center text-amber-300 shrink-0">
            ${renderIconGlyph(buff.icon, 'rq-icon-lg')}
          </div>
          <div class="min-w-0 flex-1 space-y-1">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="spire-blessing-title text-xs font-extrabold text-amber-50">${buff.name}</span>
              <span class="px-1.5 py-0.2 rounded border text-[8px] font-extrabold ${rStyle.badge}">${buff.rarity}</span>
              <span class="spire-blessing-cat px-1.5 py-0.2 rounded border text-[8px] font-bold ${catCls}">${buff.category}</span>
            </div>
            <p class="spire-blessing-desc text-[10.5px] text-amber-100/80 leading-snug">${buff.description}</p>
          </div>
          <span class="spire-blessing-pick px-2.5 py-1 rounded-lg text-amber-200 font-extrabold text-[11px] shrink-0">Pick →</span>
        </button>
      `;
    }).join('');

    modal.classList.remove('hidden');

    body.querySelectorAll('.btn-pick-spire-buff').forEach((btn) => {
      btn.addEventListener('click', () => {
        const buffId = btn.dataset.pickSpireBuff;
        const res = economy.pickSpireBuff(buffId);
        if (res.ok) {
          SoundFX.victory();
          showToast(`Blessing gained: ${res.buff.name}!`, 'success');
          if (typeof onSpireBuffPicked === 'function') onSpireBuffPicked(res.buff);
          renderSpireView(ctx);
          if (res.hasMorePending) {
            openSpireBuffModal(ctx);
          } else {
            modal.classList.add('hidden');
          }
        }
      });
    });
  }

  function closeSpireBuffModal() {
    document.getElementById('spire-buff-modal')?.classList.add('hidden');
  }

  // ------------------------------------------------------------------------
  // AETHER ARENA VIEW & TOKEN SHOP MODAL
  // ------------------------------------------------------------------------

  function renderArenaView(ctx) {
    const container = document.getElementById('arena-view');
    if (!container) return;

    const { economy, SoundFX, fmtNum, showToast, startArenaMatch, renderFormationPresetBarHTML, bindFormationPresetBar } = ctx;
    const status = economy.getArenaStatus();
    const squadPower = economy.getSquadPower();

    const tierProgress = status.nextTier
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round(((status.rating - status.tier.minRating) / Math.max(1, status.nextTier.minRating - status.tier.minRating)) * 100)
          )
        )
      : 100;

    const chest = status.tier.dailyChest;
    const opponentsHTML = status.opponents.map((opp) => {
      const weather = getFieldWeatherById(opp.weatherId);
      const estPower = estimateEnemySquadPower(opp.squad);
      const pwrColor = squadPower >= estPower ? 'text-emerald-300' : 'text-amber-300';
      const icons = opp.squad.slice(0, 6).map((u) => {
        const tpl = CREATURE_MAP[u.templateId];
        return `<div class="arena-opp-icon rq-portrait-stage w-7 h-7 rounded-md overflow-hidden border border-amber-500/35 shrink-0" data-element="${tpl?.element || 'fire'}" title="${tpl?.name || ''} Lv.${u.level} ${u.stars}★">${renderCreatureSVG(u.templateId, u.stars, { bare: true })}</div>`;
      }).join('');
      const canFight = status.ticketsRemaining > 0;

      return `
        <div class="arena-opp-card rq-panel-basalt rounded-2xl p-3 space-y-2 transition">
          <div class="flex items-center justify-between gap-2 min-w-0">
            <div class="arena-opp-dossier-head flex items-center gap-2 min-w-0 flex-1">
              <span class="arena-vs-crest shrink-0" aria-hidden="true">
                <img src="assets/ui/crest_vs_swords.webp" alt="" draggable="false" class="arena-vs-crest-img" width="24" height="24" onerror="this.style.display='none';this.nextElementSibling.classList.remove('hidden');" />
                <span class="hidden text-amber-300">${renderUiIcon('swords', 'rq-icon-sm')}</span>
              </span>
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1.5 min-w-0">
                  <span class="text-xs font-extrabold text-amber-50 truncate">${opp.name}</span>
                  <span class="arena-opp-tag px-1.5 py-0.2 rounded text-[8.5px] font-extrabold shrink-0">${opp.tag}</span>
                </div>
                <div class="arena-opp-meta flex items-center flex-nowrap gap-x-1.5 text-[10px] text-amber-100/65 mt-0.5 min-w-0">
                  <span class="arena-opp-commander truncate">${opp.commander}</span>
                  <span class="shrink-0">•</span>
                  <span class="text-amber-300 font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-0.5">${renderUiIcon('trophy', 'rq-icon-xs')} ${opp.rating}</span>
                  <span class="shrink-0">•</span>
                  <span class="${pwrColor} font-bold whitespace-nowrap shrink-0">PWR ~${fmtNum(estPower)}</span>
                </div>
              </div>
            </div>
            <button data-arena-opponent="${opp.id}" class="btn-arena-fight px-3 py-1.5 rounded-xl text-[11px] font-extrabold shrink-0 whitespace-nowrap inline-flex items-center gap-1 ${
              canFight ? 'btn-gold' : 'rq-btn-disabled'
            }" ${canFight ? '' : 'disabled'}>
              ${renderUiIcon('swords', 'rq-icon-xs')} Fight
            </button>
          </div>

          <div class="arena-opp-footer flex items-center justify-between gap-2 pt-1.5 border-t border-amber-500/20 min-w-0">
            <div class="arena-opp-squad flex items-center gap-1 min-w-0 overflow-hidden">${icons}</div>
            ${weather ? `<span class="arena-opp-weather px-1.5 py-0.5 rounded border text-[8.5px] font-bold shrink-0 whitespace-nowrap inline-flex items-center gap-0.5 ${weather.badgeClass}" title="${weather.description}">${renderIconGlyph(weather.icon, 'rq-icon-xs')} ${weather.name}</span>` : ''}
          </div>
        </div>
      `;
    }).join('');

    container.innerHTML = `
      <div class="split-pane">
        <!-- Left Pane: Seeded Challengers Dossier List -->
        <div class="split-col gap-2">
          <div class="shrink-0 flex items-center justify-between gap-2 px-1 min-w-0">
            <div class="min-w-0 flex items-center gap-2">
              <span class="font-display text-xs font-extrabold text-amber-300 tracking-wider uppercase whitespace-nowrap">Arena Challengers</span>
            </div>
            <button id="btn-arena-refresh" class="rq-btn-bronze px-2.5 py-1.5 rounded-lg text-xs font-extrabold shrink-0 whitespace-nowrap">
              ↻ Refresh
            </button>
          </div>
          <div class="arena-challengers-shell rq-well-recessed flex-1 min-h-0 rounded-2xl p-2 flex flex-col overflow-hidden">
            <div class="flex-1 min-h-0 scroll-area space-y-2 pr-1">
              ${opponentsHTML}
            </div>
          </div>
        </div>

        <!-- Right Pane: Unified Single-Scroll Arena Rank Inspector + Daily Chest + Shop & Friend Duel -->
        <div class="split-col rpg-panel rq-panel-basalt arena-inspector-pane rounded-2xl overflow-hidden shadow-xl">
          <div class="flex-1 min-h-0 scroll-area">
            <div class="inspector-banner banner-hero px-4 py-3 border-b border-amber-400/35 flex items-center justify-between gap-2">
              <div class="banner-art-layer" style="background-image: url('assets/ui/banner_arena.webp');"></div>
              <div class="banner-scrim-layer"></div>
              <div class="banner-fx-layer banner-fx-brass"></div>
              <div class="banner-content space-y-0.5 min-w-0">
                <div class="flex items-center gap-2">
                  <span class="px-2 py-0.5 rounded-lg border text-xs font-extrabold inline-flex items-center gap-1 ${status.tier.badgeClass}">
                    ${renderIconGlyph(status.tier.icon, 'rq-icon-xs')} ${status.tier.name}
                  </span>
                  <span class="text-base font-extrabold text-amber-200 tabular-nums drop-shadow inline-flex items-center gap-1">${renderUiIcon('trophy', 'rq-icon-sm text-amber-300')} ${status.rating}</span>
                </div>
                <div class="text-xs text-amber-100/85 drop-shadow">
                  Record: <b class="text-emerald-300">${status.wins}W</b> / <b class="text-rose-300">${status.losses}L</b> • Best: <span class="inline-flex items-center gap-0.5">${renderUiIcon('trophy', 'rq-icon-xs text-amber-300')} ${status.bestRating}</span>
                </div>
              </div>
              <div class="banner-content flex flex-col items-end gap-1 shrink-0">
                <span class="rq-well-pill px-2 py-0.5 rounded-full text-amber-200 text-xs font-extrabold inline-flex items-center gap-1 tabular-nums" title="Arena Tokens">
                  ${renderUiIcon('token', 'rq-icon-xs text-amber-300')} ${fmtNum(status.tokens)}
                </span>
                <span class="rq-well-pill px-2 py-0.5 rounded-full text-amber-100 text-xs font-extrabold inline-flex items-center gap-1 tabular-nums" title="Daily Arena Challenges">
                  ${renderUiIcon('ticket', 'rq-icon-xs text-amber-300')} ${status.ticketsRemaining}/${status.maxTickets}
                </span>
              </div>
            </div>

            <div class="inspector-body p-3.5 space-y-2.5">
              ${status.rating < 1200 ? `
                <div class="arena-elo-shield rq-well-recessed inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-amber-200 text-[11px] font-extrabold">
                  ${renderUiIcon('shield', 'rq-icon-xs text-sky-300')} Bronze Rank Shield: 0 Rating Lost • +1.25× Win Climb
                </div>
              ` : ''}

              <div class="rq-well-recessed rounded-xl p-2.5 space-y-1.5">
                <div class="flex items-center justify-between text-xs text-amber-100/85 font-bold">
                  <span class="truncate inline-flex items-center gap-1">${status.nextTier ? `Next Tier: ${renderIconGlyph(status.nextTier.icon, 'rq-icon-xs text-amber-300')} ${status.nextTier.name} (${status.nextTier.minRating})` : `${renderUiIcon('crown', 'rq-icon-xs text-amber-300')} Top Sovereign Tier Reached!`}</span>
                  <span class="text-amber-200 shrink-0 ml-2 tabular-nums">${tierProgress}%</span>
                </div>
                <div class="arena-tier-track w-full h-2 rounded-full overflow-hidden">
                  <div class="arena-tier-fill h-full transition-all" style="width: ${tierProgress}%"></div>
                </div>
              </div>

              ${typeof renderFormationPresetBarHTML === 'function' ? `
                <div class="arena-presets-well rq-well-recessed rounded-xl px-2.5 py-2">
                  ${renderFormationPresetBarHTML({ showSave: false, compact: true })}
                </div>
              ` : ''}

              <div class="grid grid-cols-1 gap-2">
                <button id="btn-arena-daily-chest" class="arena-daily-chest-btn w-full py-2 px-3 rounded-xl text-xs font-extrabold transition inline-flex items-center justify-center gap-2 ${
                  status.dailyChestClaimed
                    ? 'is-claimed'
                    : 'is-ready ready-chest-glow ui-sheen ui-sheen-slow'
                }" ${status.dailyChestClaimed ? 'disabled' : ''}>
                  <span class="arena-chest-art shrink-0" aria-hidden="true">
                    <img src="assets/ui/chest_tier_epic.webp" alt="" draggable="false" class="arena-chest-img" width="22" height="22" onerror="this.style.display='none';this.nextElementSibling.classList.remove('hidden');" />
                    <span class="hidden">${renderUiIcon('chest', 'rq-icon-sm text-amber-300')}</span>
                  </span>
                  <span>${status.dailyChestClaimed
                    ? '✓ Daily Rank Chest Claimed'
                    : `Claim Daily Rank Chest (+${chest.gems} Gems • +${chest.tokens} Tokens)`}</span>
                </button>
                <button id="btn-arena-open-shop" class="rq-btn-bronze w-full py-2 px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-between gap-2">
                  <span class="inline-flex items-center gap-1.5">${renderUiIcon('shop', 'rq-icon-sm text-amber-300')} Open Arena Token Shop</span>
                  <span class="rq-well-pill px-2 py-0.5 rounded-md text-[10.5px] text-amber-200 inline-flex items-center gap-1 tabular-nums shrink-0">${renderUiIcon('token', 'rq-icon-xs text-amber-300')} ${fmtNum(status.tokens)}</span>
                </button>
                <button id="btn-arena-friend-duel" class="rq-btn-bronze w-full py-2 px-3 rounded-xl text-xs font-extrabold flex items-center justify-between gap-2">
                  <span class="inline-flex items-center gap-1.5 whitespace-nowrap">${renderUiIcon('duel', 'rq-icon-sm text-amber-300 shrink-0')} Friend Duel</span>
                  <span class="rq-well-pill px-2 py-0.5 rounded-md text-[10px] text-amber-200 shrink-0 whitespace-nowrap">0 Tickets</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    document.getElementById('btn-arena-daily-chest')?.addEventListener('click', () => {
      const res = economy.claimArenaDailyChest();
      if (res.ok) {
        SoundFX.playUiChime();
        showToast(`${res.tier.name} Chest: +${res.gems} Gems, +${res.tokens} Tokens, +${fmtNum(res.gold)} Gold!`, 'success');
        renderArenaView(ctx);
      }
    });

    document.getElementById('btn-arena-open-shop')?.addEventListener('click', () => {
      SoundFX.playUiTab();
      openArenaShopModal(ctx);
    });

    document.getElementById('btn-arena-friend-duel')?.addEventListener('click', () => {
      SoundFX.playUiTab();
      openFriendDuelModal(ctx);
    });

    document.getElementById('btn-arena-refresh')?.addEventListener('click', () => {
      SoundFX.playUiLatch();
      economy.refreshArenaOpponents();
      showToast('Refreshed Arena challengers!', 'info');
      renderArenaView(ctx);
    });

    if (typeof bindFormationPresetBar === 'function') {
      bindFormationPresetBar(container, () => renderArenaView(ctx));
    }

    container.querySelectorAll('.btn-arena-fight').forEach((btn) => {
      btn.addEventListener('click', () => {
        const opponentId = btn.dataset.arenaOpponent;
        SoundFX.playUiFight();
        startArenaMatch(opponentId);
      });
    });
  }

  let lastShopRelic = null;

  function openArenaShopModal(ctx) {
    lastShopRelic = null;
    document.getElementById('arena-shop-modal')?.classList.remove('hidden');
    renderArenaShopModal(ctx);
  }

  function closeArenaShopModal() {
    lastShopRelic = null;
    document.getElementById('arena-shop-modal')?.classList.add('hidden');
  }

  function renderArenaShopModal(ctx) {
    const body = document.getElementById('arena-shop-modal-body');
    const balEl = document.getElementById('arena-shop-tokens');
    if (!body) return;

    const { economy, SoundFX, fmtNum, showToast, renderRelicLootCardHTML } = ctx;
    const status = economy.getArenaStatus();
    if (balEl) balEl.innerHTML = `${renderUiIcon('token', 'rq-icon-xs text-amber-300')} ${fmtNum(status.tokens)} Tokens`;

    const relicBanner = lastShopRelic && typeof renderRelicLootCardHTML === 'function'
      ? `
        <div class="rq-well-recessed rounded-xl border border-amber-400/50 p-2.5 space-y-1.5">
          <div class="text-[10px] font-extrabold uppercase tracking-wider text-amber-300 inline-flex items-center gap-1">${renderUiIcon('chest', 'rq-icon-xs')} Relic Acquired!</div>
          ${renderRelicLootCardHTML(lastShopRelic)}
        </div>
      `
      : '';

    body.innerHTML = `
      ${relicBanner}
      ${status.shopItems.map((item) => {
        const periodLabel = item.period === 'weekly' ? 'this week' : 'today';
        return `
          <div class="arena-shop-row ${item.remaining > 0 ? '' : 'is-sold-out'} rounded-2xl p-3 flex items-center justify-between gap-2.5">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="arena-shop-icon rq-well-recessed w-9 h-9 rounded-xl flex items-center justify-center text-amber-300 shrink-0">${renderIconGlyph(item.icon, 'rq-icon-md')}</span>
              <div class="min-w-0">
                <div class="text-xs font-extrabold text-amber-50 truncate">${item.name}</div>
                <div class="text-[10px] text-amber-100/65 leading-snug">${item.description}</div>
                <div class="text-[9px] font-bold ${item.remaining > 0 ? 'text-amber-300/90' : 'text-amber-100/40'} mt-0.5">
                  Stock: ${item.remaining}/${item.limit} ${periodLabel}
                </div>
              </div>
            </div>
            <button data-buy-shop="${item.id}" class="btn-arena-buy px-3 py-1.5 rounded-xl text-[10.5px] font-extrabold shrink-0 inline-flex items-center gap-1 ${
              item.canBuy ? 'btn-gold' : 'rq-btn-disabled'
            }" ${item.canBuy ? '' : 'disabled'}>
              ${item.remaining === 0 ? 'Sold Out' : `${renderUiIcon('token', 'rq-icon-xs')} ${item.cost}`}
            </button>
          </div>
        `;
      }).join('')}
    `;

    body.querySelectorAll('.btn-arena-buy').forEach((btn) => {
      btn.addEventListener('click', () => {
        const itemId = btn.dataset.buyShop;
        const res = economy.purchaseArenaShopItem(itemId);
        if (res.ok) {
          SoundFX.victory();
          lastShopRelic = res.droppedRelic || null;
          showToast(`Purchased ${res.item.name}: ${res.rewardSummary}!`, 'success');
          renderArenaShopModal(ctx);
          renderArenaView(ctx);
        } else if (res.error === 'INSUFFICIENT_TOKENS') {
          showToast(`Need ${res.required} Arena Tokens!`, 'warn');
        }
      });
    });
  }

  // ------------------------------------------------------------------------
  // SUMMON WISHLIST PANEL (1 MYTHIC + UP TO 2 EPICS — 55% RATE-UP)
  // ------------------------------------------------------------------------

  function renderWishlistPanel(ctx) {
    const panel = document.getElementById('summon-wishlist-panel');
    if (!panel) return;

    const { economy, SoundFX, showToast } = ctx;
    const wl = economy.getWishlist();
    const mythics = (CREATURES || []).filter((c) => c.rarity === RARITY.MYTHIC && !c.isApex);
    const epics = (CREATURES || []).filter((c) => c.rarity === RARITY.EPIC);

    const renderChip = (c, selected, kind) => {
      const activeCls = kind === 'mythic'
        ? 'wl-chip-mythic is-selected'
        : 'wl-chip-epic is-selected';
      return `
        <button data-wl-kind="${kind}" data-wl-id="${c.id}" class="btn-wl-pick wl-chip-btn flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-extrabold transition ${
          selected ? activeCls : ''
        }" title="${selected ? 'Wishlisted (tap to clear)' : `Tap to wishlist ${c.name}`}">
          <span>${renderElementIcon(c.element, 'rq-icon-xs')}</span>
          <span class="truncate">${c.name}</span>
          ${selected ? `<span class="text-amber-200 inline-flex">${renderUiIcon('target', 'rq-icon-xs')}</span>` : ''}
        </button>
      `;
    };

    panel.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <div>
          <div class="text-[10.5px] font-extrabold text-amber-200 inline-flex items-center gap-1">${renderUiIcon('target', 'rq-icon-xs text-amber-300')} Summon Wishlist <span class="text-purple-300">(${wl.rateUpPct}% Rate-Up)</span></div>
          <div class="text-[9.5px] text-slate-400">Pick 1 Mythic &amp; up to 2 Epics • Universal Shards: <b class="text-amber-300 inline-flex items-center gap-0.5">${renderUiIcon('shard', 'rq-icon-xs')} ${economy.state.universalShards || 0}</b></div>
        </div>
      </div>
      <div class="space-y-1.5">
        <div class="flex items-center gap-1.5">
          <span class="text-[9px] font-extrabold uppercase text-amber-300 w-12 shrink-0">Mythic</span>
          <div class="flex flex-wrap gap-1 flex-1">
            ${mythics.map((c) => renderChip(c, wl.mythicId === c.id, 'mythic')).join('')}
          </div>
        </div>
        <div class="flex items-center gap-1.5">
          <span class="text-[9px] font-extrabold uppercase text-purple-300 w-12 shrink-0">Epics (${wl.epicIds.length}/2)</span>
          <div class="flex flex-wrap gap-1 flex-1">
            ${epics.map((c) => renderChip(c, wl.epicIds.includes(c.id), 'epic')).join('')}
          </div>
        </div>
      </div>
    `;

    panel.querySelectorAll('.btn-wl-pick').forEach((btn) => {
      btn.addEventListener('click', () => {
        SoundFX.playUiChime();
        const kind = btn.dataset.wlKind;
        const cid = btn.dataset.wlId;
        const c = CREATURE_MAP[cid];
        if (kind === 'mythic') {
          const res = economy.setWishlistMythic(cid);
          showToast(res.mythicId ? `Wishlisted Mythic: ${c?.name}` : 'Cleared Mythic wishlist.', 'info');
        } else {
          const res = economy.toggleWishlistEpic(cid);
          const picked = res.epicIds.includes(cid);
          showToast(picked ? `Wishlisted Epic: ${c?.name}` : `Removed ${c?.name} from Epic wishlist.`, 'info');
        }
        renderWishlistPanel(ctx);
      });
    });
  }

  // ------------------------------------------------------------------------
  // RELIQUARY CODEX & 6 ELEMENT TRIO BONDS MODAL
  // ------------------------------------------------------------------------

  let _codexActiveTab = 'bonds';

  function openCodexModal(ctx, options = {}) {
    if (options && (options.tab === 'bonds' || options.tab === 'pacts')) {
      _codexActiveTab = options.tab;
    } else {
      _codexActiveTab = 'bonds';
    }
    document.getElementById('codex-modal')?.classList.remove('hidden');
    renderCodexModal(ctx);
  }

  function closeCodexModal() {
    document.getElementById('codex-modal')?.classList.add('hidden');
  }

  function renderCodexModal(ctx) {
    const body = document.getElementById('codex-modal-body');
    const subtitle = document.getElementById('codex-subtitle');
    if (!body) return;

    const { economy, SoundFX, showToast } = ctx;
    const status = economy.getElementBondsStatus();
    const allPacts = Array.isArray(DUO_PACTS) ? DUO_PACTS : [];
    const roster = economy.state.roster || {};
    const formSet = new Set((economy.state.formation || []).filter(Boolean));
    const ownedPactCount = allPacts.filter((p) => p.members.every((m) => Boolean(roster[m]))).length;
    const activePactCount = allPacts.filter((p) => p.members.every((m) => formSet.has(m))).length;

    if (subtitle) {
      subtitle.textContent = _codexActiveTab === 'pacts'
        ? `${ownedPactCount}/${allPacts.length} Pairs Owned • ${activePactCount} Active in Squad`
        : `${status.ownedCreaturesCount}/${status.totalCreaturesCount} Guardians • ${status.unlockedCount}/6 Element Trio Bonds Active`;
    }

    const tabBarHTML = `
      <div class="codex-tab-bar rq-well-recessed p-1 rounded-xl" role="tablist" aria-label="Codex Views">
        <button type="button" role="tab" data-codex-tab="bonds" aria-selected="${_codexActiveTab === 'bonds' ? 'true' : 'false'}" class="codex-tab-btn rq-tab-forged ${_codexActiveTab === 'bonds' ? 'is-active' : ''}">
          ${renderUiIcon('codex', 'rq-icon-xs text-amber-300')}
          <span>Guardians &amp; Bonds (${status.ownedCreaturesCount}/${status.totalCreaturesCount})</span>
        </button>
        <button type="button" role="tab" data-codex-tab="pacts" aria-selected="${_codexActiveTab === 'pacts' ? 'true' : 'false'}" class="codex-tab-btn rq-tab-forged ${_codexActiveTab === 'pacts' ? 'is-active' : ''}">
          <img src="assets/ui/crest_aether_pact.webp" alt="" draggable="false" class="codex-pact-mini-crest" onerror="this.style.display='none'" />
          <span>Aether Pacts (${ownedPactCount}/${allPacts.length})</span>
        </button>
      </div>
    `;

    if (_codexActiveTab === 'pacts') {
      const apexPacts = allPacts.filter((p) => p.isApexPact);
      const classicPacts = allPacts.filter((p) => !p.isApexPact);

      const renderPactCards = (list) => list.map((pact) => {
        const [mAId, mBId] = pact.members;
        const mA = CREATURE_MAP[mAId];
        const mB = CREATURE_MAP[mBId];
        const ownA = roster[mAId] || null;
        const ownB = roster[mBId] || null;
        const bothOwned = Boolean(ownA && ownB);
        const isActive = pact.members.every((m) => formSet.has(m));
        const ownedNum = (ownA ? 1 : 0) + (ownB ? 1 : 0);

        const renderPairSlot = (tpl, ownedEntry) => {
          if (!tpl) return '';
          const dep = formSet.has(tpl.id);
          return `
            <div class="flex flex-col items-center gap-0.5 min-w-0">
              <div class="codex-pact-portrait rq-portrait-stage relative w-12 h-12 rounded-lg overflow-hidden border ${ownedEntry ? (tpl.isApex ? 'border-amber-300/75' : 'border-amber-400/45') : 'border-slate-700/80 grayscale opacity-60'}" data-element="${tpl.element}">
                ${renderCreatureSVG(tpl.id, ownedEntry?.stars || (tpl.isApex ? 5 : 1), { bare: true })}
                ${tpl.isApex ? '<span class="codex-pact-apex-pill">APEX</span>' : ''}
                ${dep ? '<span class="absolute top-0.5 right-0.5 z-10 w-2 h-2 rounded-full bg-emerald-400 ring-1 ring-slate-950" title="In Squad"></span>' : ''}
              </div>
              <span class="text-[9px] font-extrabold ${ownedEntry ? 'text-slate-100' : 'text-slate-500'} truncate max-w-[66px]">${tpl.name}</span>
            </div>
          `;
        };

        const statusBadge = isActive
          ? `<span class="px-1.5 py-0.5 rounded bg-amber-400/25 border border-amber-300/70 text-amber-100 text-[8.5px] font-black">✦ ACTIVE</span>`
          : bothOwned
            ? `<span class="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 text-[8.5px] font-extrabold">READY</span>`
            : `<span class="rq-well-pill px-1.5 py-0.5 rounded text-amber-100/55 text-[8.5px] font-bold">${ownedNum}/2 Owned</span>`;

        return `
          <div class="codex-pact-card ${isActive ? 'is-active' : bothOwned ? 'is-ready' : ''} ${pact.isApexPact ? 'is-apex' : ''}">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-1.5 min-w-0">
                <span class="text-xs leading-none text-amber-300">${renderIconGlyph(pact.icon, 'rq-icon-xs')}</span>
                <span class="text-[11px] font-extrabold ${isActive ? 'text-amber-200' : 'text-white'} truncate">${pact.name}</span>
              </div>
              <div class="shrink-0">${statusBadge}</div>
            </div>
            <div class="flex items-center justify-center gap-2 py-1">
              ${renderPairSlot(mA, ownA)}
              <div class="codex-pact-crest-link" aria-hidden="true">
                <img src="assets/ui/crest_aether_pact.webp" alt="" draggable="false" class="codex-pact-card-crest" onerror="this.style.display='none'" />
              </div>
              ${renderPairSlot(mB, ownB)}
            </div>
            <div class="text-[10px] font-extrabold text-amber-200 text-center leading-tight">${pact.short}</div>
            <p class="text-[9.5px] text-slate-300 leading-snug text-center">${pact.description}</p>
          </div>
        `;
      }).join('');

      body.innerHTML = `
        ${tabBarHTML}
        <div class="codex-section-panel is-apex rq-well-recessed rounded-2xl p-3 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <img src="assets/ui/crest_aether_pact.webp" alt="" draggable="false" class="codex-pact-header-crest" onerror="this.style.display='none'" />
              <div class="min-w-0">
                <div class="text-xs font-extrabold text-amber-200 inline-flex items-center gap-1">${renderUiIcon('crown', 'rq-icon-xs text-amber-300')} Apex Duo Pacts (6)</div>
                <div class="text-[9.5px] text-amber-100/70">Deploy an Apex Mythic alongside its bonded partner to unlock signature synergy</div>
              </div>
            </div>
            <span class="rq-well-pill px-2 py-0.5 rounded-full text-amber-200 text-[9px] font-extrabold shrink-0">${apexPacts.filter((p) => p.members.every((m) => Boolean(roster[m]))).length}/${apexPacts.length}</span>
          </div>
          <div class="codex-pact-grid">
            ${renderPactCards(apexPacts)}
          </div>
        </div>

        <div class="codex-section-panel rq-well-recessed rounded-2xl p-3 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <div>
              <div class="text-xs font-extrabold text-amber-100 inline-flex items-center gap-1">${renderUiIcon('swords', 'rq-icon-xs text-amber-300')} Classic Element Duo Pacts (6)</div>
              <div class="text-[9.5px] text-amber-100/65">Pair elemental allies to empower Burn, Shield, Thorns, Tempo, Healing &amp; Debuff squads</div>
            </div>
            <span class="rq-well-pill px-2 py-0.5 rounded-full text-amber-200 text-[9px] font-extrabold shrink-0">${classicPacts.filter((p) => p.members.every((m) => Boolean(roster[m]))).length}/${classicPacts.length}</span>
          </div>
          <div class="codex-pact-grid">
            ${renderPactCards(classicPacts)}
          </div>
        </div>
      `;

      body.querySelectorAll('[data-codex-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          SoundFX.playUiTab();
          _codexActiveTab = btn.dataset.codexTab || 'bonds';
          renderCodexModal(ctx);
        });
      });
      return;
    }

    body.innerHTML = tabBarHTML + status.bonds.map((bond) => {
      const el = ELEMENTS[bond.element] || ELEMENTS.fire;
      const bondBadgeHTML = bond.canClaim
        ? `<button data-claim-bond="${bond.element}" class="btn-claim-bond px-2.5 py-1 rounded-lg btn-gold text-[10px] font-extrabold animate-pulse inline-flex items-center gap-1">Claim +${renderUiIcon('gem', 'rq-icon-xs')} ${bond.milestoneGems}</button>`
        : bond.unlocked
          ? `<span class="px-2 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-400/45 text-emerald-300 text-[9.5px] font-extrabold">✓ +5% HP &amp; ATK</span>`
          : `<span class="rq-well-pill px-2 py-0.5 rounded-lg text-amber-100/55 text-[9.5px] font-bold">${bond.ownedCount}/3 Collected</span>`;

      const trioCards = bond.creatureIds.map((cid) => {
        const c = CREATURE_MAP[cid];
        const owned = economy.state.roster[cid];
        const rStyle = RARITY_STYLES[c.rarity] || RARITY_STYLES[RARITY.RARE];
        const awak = CREATURE_AWAKENINGS?.[cid];
        const starDisplay = owned ? `${'★'.repeat(owned.stars)}` : 'Unowned';
        return `
          <div class="codex-guardian-card rounded-xl p-2 border ${owned ? 'border-amber-500/35' : 'border-amber-500/15'} flex flex-col gap-1" data-rarity="${c.rarity.toLowerCase()}">
            <div class="codex-guardian-portrait rq-portrait-stage relative w-full aspect-square rounded-lg overflow-hidden ${owned ? (owned.stars >= 5 ? 'awakened-5star-aura' : '') : 'codex-silhouette'}" data-element="${c.element}">
              ${renderCreatureSVG(cid, owned ? owned.stars : 1, { bare: true })}
              ${!owned ? '<span class="rq-well-pill absolute bottom-1 inset-x-1 z-10 text-center py-0.5 rounded text-[7.5px] font-extrabold text-amber-100/60 uppercase">Unowned</span>' : ''}
            </div>
            <div class="leading-tight">
              <div class="text-[10px] font-extrabold ${owned ? 'text-white' : 'text-slate-500'} truncate">${c.name}</div>
              <div class="flex items-center justify-between text-[8px]">
                <span class="${owned ? rStyle.text : 'text-slate-600'} font-bold">${c.role}</span>
                <span class="${owned ? 'text-amber-300' : 'text-slate-600'} font-bold">${starDisplay}</span>
              </div>
              ${owned && awak?.lore ? `<p class="text-[8px] text-slate-400 leading-snug mt-1 line-clamp-2" title="${awak.lore}">${awak.lore}</p>` : ''}
              ${owned && awak?.passive3 ? `<div class="text-[7.5px] font-bold ${owned.stars >= 3 ? 'text-emerald-300' : 'text-slate-500'} truncate mt-0.5" title="3★ Passive — ${awak.passive3.name}: ${awak.passive3.description}">3★ ${awak.passive3.name}</div>` : ''}
            </div>
          </div>
        `;
      }).join('');

      return `
        <div class="codex-section-panel rq-well-recessed rounded-2xl ${bond.unlocked ? 'is-unlocked' : ''} p-3 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <div class="min-w-0">
              <div class="text-xs font-extrabold text-amber-50 flex items-center gap-1.5">
                <span>${renderElementIcon(bond.element, 'rq-icon-sm')}</span>
                <span>${bond.name}</span>
              </div>
              <div class="text-[9.5px] text-amber-100/65">Permanent ${el.name} Bonus: <b class="text-emerald-300">+5% HP</b> &amp; <b class="text-rose-300">+5% ATK</b></div>
            </div>
            <div class="shrink-0">${bondBadgeHTML}</div>
          </div>
          <div class="grid grid-cols-3 gap-1.5">
            ${trioCards}
          </div>
        </div>
      `;
    }).join('') + (() => {
      const wave2 = (CREATURES || []).filter((c) => c.wave === 2);
      if (wave2.length === 0) return '';
      const w2Cards = wave2.map((c) => {
        const owned = economy.state.roster[c.id];
        const awak = CREATURE_AWAKENINGS?.[c.id];
        const el = ELEMENTS[c.element] || ELEMENTS.light;
        const rStyle = RARITY_STYLES[c.rarity] || RARITY_STYLES[RARITY.EPIC];
        const starDisplay = owned ? '★'.repeat(owned.stars) : 'Locked';
        return `
          <div class="codex-guardian-card rounded-xl border ${owned ? 'border-amber-500/35' : 'border-amber-500/15'} p-1.5 flex flex-col gap-1 ${owned ? '' : 'opacity-65'}" data-rarity="${c.rarity.toLowerCase()}">
            <div class="codex-guardian-portrait rq-portrait-stage relative w-full aspect-square rounded-lg overflow-hidden ${owned ? '' : 'grayscale'}" data-element="${c.element}">
              ${renderCreatureSVG(c.id, owned?.stars || 1, { bare: true })}
              <span class="absolute top-1 left-1 z-10 px-1 py-0.2 rounded bg-amber-400/90 text-slate-950 text-[7px] font-extrabold">W2</span>
              ${!owned ? '<span class="rq-well-pill absolute bottom-1 inset-x-1 z-10 text-center py-0.5 rounded text-[7.5px] font-extrabold text-amber-100/60 uppercase">Unowned</span>' : ''}
            </div>
            <div class="leading-tight">
              <div class="text-[10px] font-extrabold ${owned ? 'text-white' : 'text-slate-400'} truncate inline-flex items-center gap-0.5">${renderElementIcon(c.element, 'rq-icon-xs')} <span class="truncate">${c.name}</span></div>
              <div class="flex items-center justify-between text-[8px]">
                <span class="${rStyle.text} font-bold">${c.title}</span>
                <span class="${owned ? 'text-amber-300' : 'text-slate-600'} font-bold">${starDisplay}</span>
              </div>
              ${awak?.passive3 ? `<div class="text-[7.5px] font-bold ${owned && owned.stars >= 3 ? 'text-emerald-300' : 'text-slate-400'} truncate mt-0.5" title="3★ Passive — ${awak.passive3.name}: ${awak.passive3.description}">3★ ${awak.passive3.name}</div>` : ''}
            </div>
          </div>
        `;
      }).join('');
      const wave3 = (CREATURES || []).filter((c) => c.wave === 3);
      const w3Section = wave3.length > 0
        ? `
          <div class="codex-section-panel is-apex rq-well-recessed rounded-2xl p-3 space-y-2">
            <div class="flex items-center justify-between gap-2">
              <div>
                <div class="text-xs font-extrabold text-amber-200 inline-flex items-center gap-1">${renderUiIcon('crown', 'rq-icon-xs text-amber-300')} Apex Mythics (Signature Interrupts)</div>
                <div class="text-[9.5px] text-amber-100/70">Featured on Apex Rate-Up Banner — Extra Turn, Ultimate Assist &amp; Auto-Revive</div>
              </div>
              <span class="rq-well-pill px-2 py-0.5 rounded-full text-amber-200 text-[9px] font-extrabold shrink-0">${wave3.filter((c) => economy.state.roster[c.id]).length}/${wave3.length}</span>
            </div>
            <div class="grid grid-cols-3 gap-1.5">
              ${wave3.map((c) => {
                const owned = economy.state.roster[c.id];
                const el = ELEMENTS[c.element] || ELEMENTS.light;
                const rStyle = RARITY_STYLES[c.rarity] || RARITY_STYLES[RARITY.MYTHIC];
                const starDisplay = owned ? '★'.repeat(owned.stars) : 'Apex';
                return `
                  <div class="codex-guardian-card rounded-xl border ${owned ? 'border-amber-400/45' : 'border-amber-500/25'} p-1.5 flex flex-col gap-1 ${owned ? '' : 'opacity-75'}" data-rarity="${c.rarity.toLowerCase()}">
                    <div class="codex-guardian-portrait rq-portrait-stage relative w-full aspect-square rounded-lg overflow-hidden ${owned ? '' : 'grayscale'}" data-element="${c.element}">
                      ${renderCreatureSVG(c.id, owned?.stars || 5, { bare: true })}
                      <span class="codex-pact-apex-pill">APEX</span>
                      ${!owned ? '<span class="rq-well-pill absolute bottom-1 inset-x-1 z-10 text-center py-0.5 rounded text-[7.5px] font-extrabold text-amber-100/60 uppercase">Unowned</span>' : ''}
                    </div>
                    <div class="leading-tight">
                      <div class="text-[10px] font-extrabold ${owned ? 'text-amber-200' : 'text-slate-300'} truncate inline-flex items-center gap-0.5">${renderElementIcon(c.element, 'rq-icon-xs')} <span class="truncate">${c.name}</span></div>
                      <div class="flex items-center justify-between text-[8px]">
                        <span class="${rStyle.text} font-bold truncate">${c.title}</span>
                        <span class="text-amber-300 font-bold shrink-0">${starDisplay}</span>
                      </div>
                      ${c.apexTrait ? `<div class="text-[7.5px] font-extrabold text-amber-200/90 truncate mt-0.5 inline-flex items-center gap-0.5" title="${c.apexTrait.name}: ${c.apexTrait.description}">${renderUiIcon('spark', 'rq-icon-xs text-amber-300')} ${c.apexTrait.name}</div>` : ''}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        `
        : '';

      return `
        <div class="codex-section-panel rq-well-recessed rounded-2xl p-3 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <div>
              <div class="text-xs font-extrabold text-amber-200 inline-flex items-center gap-1">${renderUiIcon('spark', 'rq-icon-xs text-amber-300')} Specialist Controllers</div>
              <div class="text-[9.5px] text-amber-100/65">6 Tactical Controllers — Affliction Detonator, Buff Strip, Counter, Shield Breaker, Tempo &amp; Heal Block</div>
            </div>
            <span class="rq-well-pill px-2 py-0.5 rounded-full text-amber-200 text-[9px] font-extrabold shrink-0">${wave2.filter((c) => economy.state.roster[c.id]).length}/6</span>
          </div>
          <div class="grid grid-cols-3 gap-1.5">
            ${w2Cards}
          </div>
        </div>
        ${w3Section}
      `;
    })();

    body.querySelectorAll('[data-codex-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        SoundFX.playUiTab();
        _codexActiveTab = btn.dataset.codexTab || 'bonds';
        renderCodexModal(ctx);
      });
    });

    body.querySelectorAll('.btn-claim-bond').forEach((btn) => {
      btn.addEventListener('click', () => {
        const elId = btn.dataset.claimBond;
        const res = economy.claimElementBondReward(elId);
        if (res.ok) {
          SoundFX.playUiChime();
          showToast(`${res.bond.name} Milestone: +${res.gems} Gems!`, 'success');
          renderCodexModal(ctx);
        }
      });
    });
  }

  // ------------------------------------------------------------------------
  // BONUS HOOK: POST-WIN 3-CARD FLIP MODAL
  // ------------------------------------------------------------------------

  let _activeCardFlipGuard = { picked: true, onDone: null };

  function openCardFlipModal(ctx, source = 'arena', chapter = 2, options = {}) {
    const modal = document.getElementById('card-flip-modal');
    const body = document.getElementById('card-flip-modal-body');
    const kicker = document.getElementById('card-flip-kicker');
    const closeBtn = document.getElementById('btn-close-card-flip-modal');
    if (!modal || !body) return;

    const { economy, SoundFX, showToast, renderRelicLootCardHTML, onCardFlipDone } = ctx;
    const cards = economy.generatePostWinCardPool(source, chapter);
    if (kicker) {
      kicker.innerHTML = source === 'spire_boss'
        ? `${renderUiIcon('crown', 'rq-icon-xs')} Spire Boss Victory Bonus`
        : source === 'arena'
          ? `${renderUiIcon('swords', 'rq-icon-xs')} Arena Victory Bonus`
          : `${renderUiIcon('card', 'rq-icon-xs')} Victory Bonus`;
    }

    const doneCallback = typeof options.onDone === 'function' ? options.onDone : onCardFlipDone;
    const claimedCallback = typeof options.onClaimed === 'function' ? options.onClaimed : null;
    const doneLabel = options.doneLabel
      || (source === 'spire_boss' ? 'Return to Spire Hub' : source === 'arena' ? 'Return to Arena Hub' : 'Return to Realms');

    let pickedIndex = null;
    let claimedResult = null;
    let doneCalled = false;

    const notifyDoneOnce = () => {
      if (doneCalled) return;
      doneCalled = true;
      _activeCardFlipGuard.onDone = null;
      if (typeof doneCallback === 'function') doneCallback(claimedResult);
    };

    _activeCardFlipGuard = { picked: false, onDone: notifyDoneOnce };
    modal.dataset.picked = '0';
    if (closeBtn) closeBtn.classList.add('hidden');

    const renderCards = () => {
      const relicHTML = claimedResult?.droppedRelic && typeof renderRelicLootCardHTML === 'function'
        ? `<div class="pt-1">${renderRelicLootCardHTML(claimedResult.droppedRelic)}</div>`
        : '';

      if (closeBtn) {
        closeBtn.classList.toggle('hidden', pickedIndex === null);
      }

      body.innerHTML = `
        <div class="grid grid-cols-3 gap-2">
          ${cards.map((card, idx) => {
            const isRevealed = pickedIndex !== null;
            const isChosen = pickedIndex === idx;
            const rStyle = RARITY_STYLES[card.rarity] || RARITY_STYLES[RARITY.RARE];
            if (!isRevealed) {
              return `
                <button data-flip-idx="${idx}" class="btn-flip-card rq-flip-card-back h-32 rounded-2xl transition flex flex-col items-center justify-center gap-1.5 p-2 shadow-lg cursor-pointer">
                  <div class="rq-flip-crest-wrap">
                    <img src="assets/ui/crest_dragon_emblem.webp" alt="" draggable="false" class="rq-flip-crest-img" width="44" height="44" onerror="this.style.display='none';this.nextElementSibling.classList.remove('hidden');" />
                    <span class="hidden text-2xl text-amber-300 animate-pulse">✦</span>
                  </div>
                  <span class="font-display text-[10px] font-extrabold tracking-widest text-amber-200 uppercase">Reliquary</span>
                  <span class="text-[9px] text-amber-300/90 font-bold">Tap to Flip</span>
                </button>
              `;
            }
            return `
              <div class="rq-flip-card-face h-32 rounded-2xl p-2 flex flex-col items-center justify-center text-center gap-1.5 transition ${
                isChosen ? 'is-chosen' : 'is-missed'
              }">
                <span class="text-[8px] font-extrabold uppercase px-1.5 py-0.2 rounded ${isChosen ? 'bg-amber-400 text-slate-950' : 'rq-well-pill text-amber-100/55'}">
                  ${isChosen ? 'CLAIMED!' : 'MISSED'}
                </span>
                <span class="text-amber-300 inline-flex items-center justify-center">${renderIconGlyph(card.icon, 'rq-icon-xl')}</span>
                <span class="text-[10.5px] font-extrabold ${isChosen ? 'text-amber-200' : 'text-amber-100/50'} leading-tight">${card.label}</span>
              </div>
            `;
          }).join('')}
        </div>
        ${relicHTML}
        ${pickedIndex !== null ? `
          <button id="btn-card-flip-done" class="rq-btn-forged-gold btn-cta-sheen w-full py-2.5 rounded-xl text-xs font-extrabold">
            ${doneLabel}
          </button>
        ` : `
          <p class="text-center text-[10px] text-amber-100/65">Pick 1 card to claim your bonus (Gold • Universal Shards • Epic+ Relic)</p>
        `}
      `;

      body.querySelectorAll('.btn-flip-card').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (pickedIndex !== null) return;
          const idx = Number(btn.dataset.flipIdx);
          const chosen = cards[idx];
          const res = economy.claimPostWinCard(chosen);
          if (res.ok) {
            pickedIndex = idx;
            claimedResult = res;
            _activeCardFlipGuard.picked = true;
            modal.dataset.picked = '1';
            if (claimedCallback) claimedCallback(res);
            SoundFX.victory();
            showToast(`🃏 Flipped Bonus: ${res.summary}!`, 'success');
            renderCards();
          }
        });
      });

      document.getElementById('btn-card-flip-done')?.addEventListener('click', () => {
        SoundFX.playUiClose();
        modal.classList.add('hidden');
        notifyDoneOnce();
      });
    };

    renderCards();
    modal.classList.remove('hidden');
  }

  function closeCardFlipModal(force = false) {
    if (!force && !_activeCardFlipGuard.picked) return false;
    document.getElementById('card-flip-modal')?.classList.add('hidden');
    if (force) {
      _activeCardFlipGuard = { picked: true, onDone: null };
      return true;
    }
    const cb = _activeCardFlipGuard.onDone;
    _activeCardFlipGuard.onDone = null;
    if (typeof cb === 'function') {
      cb();
    }
    return true;
  }

  // ------------------------------------------------------------------------
  // BONUS HOOK: OFFLINE RELIQUARY YIELD CHEST CARD (CAMPAIGN TOP)
  // ------------------------------------------------------------------------

  function renderIdleChestCardHTML(ctx) {
    const { economy, fmtNum } = ctx;
    const st = economy.getIdleChestStatus();
    const hrs = Math.floor(st.elapsedMinutes / 60);
    const mins = st.elapsedMinutes % 60;
    const timeLabel = hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;

    return `
      <div id="idle-chest-card" class="relative overflow-hidden rounded-xl border ${st.hasRedDot ? 'border-amber-400/65 bg-gradient-to-r from-[#282015] via-[#1c1813] to-[#141210] ready-chest-glow ui-sheen ui-sheen-slow' : 'rq-well-recessed'} px-2.5 py-1.5" title="Vault Spoils (${st.goldPerMin}g / ${st.xpPerMin}xp per min, caps at 12h)">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="inline-flex items-center text-amber-300 shrink-0">${renderUiIcon('chest', 'rq-icon-sm')}</span>
            <span class="text-[11px] font-extrabold text-amber-200 shrink-0">Spoils</span>
            <span class="rq-well-pill px-1.5 py-[1px] rounded text-[9px] text-amber-200 font-bold tabular-nums shrink-0">${timeLabel}/12h</span>
            <span class="text-[10.5px] font-bold text-amber-100/80 truncate tabular-nums inline-flex items-center gap-1">
              <span class="text-amber-300 inline-flex items-center gap-0.5">+${renderUiIcon('gold', 'rq-icon-xs')}${fmtNum(st.accruedGold)}</span>
              <span class="text-amber-200/40">•</span>
              <span class="text-emerald-300 inline-flex items-center gap-0.5">+${renderUiIcon('xp', 'rq-icon-xs')}${fmtNum(st.accruedXp)}</span>
            </span>
          </div>
          <button id="btn-claim-idle-chest" class="px-2.5 py-1 rounded-lg text-[10px] font-extrabold shrink-0 transition ${
            st.canClaim ? 'btn-gold btn-cta-sheen' : 'rq-btn-disabled'
          }" ${st.canClaim ? '' : 'disabled'}>
            ${st.canClaim ? 'Claim' : 'Gathering'}
          </button>
        </div>
        <div class="battle-bar-track absolute bottom-0 inset-x-0 h-[3px]">
          <div class="h-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all" style="width: ${Math.max(4, st.fillPct)}%"></div>
        </div>
      </div>
    `;
  }

  // ------------------------------------------------------------------------
  // MILESTONE 4: DEV BALANCE LAB MODAL (Headless Combat Simulator UI)
  // ------------------------------------------------------------------------

  const _balanceLabState = {
    trials: 100,
    running: false,
    lastCampaignReport: null,
    lastNightmareReport: null,
    lastMetaReport: null,
    activeView: 'campaign', // 'campaign' | 'nightmare' | 'meta'
  };

  function openBalanceLabModal(ctx) {
    const modal = document.getElementById('balance-lab-modal');
    if (!modal) return;
    renderBalanceLabModal(ctx);
    modal.classList.remove('hidden');
  }

  function closeBalanceLabModal() {
    document.getElementById('balance-lab-modal')?.classList.add('hidden');
  }

  function renderBalanceLabModal(ctx, progressText = '') {
    const body = document.getElementById('balance-lab-modal-body');
    if (!body) return;
    const { SoundFX, showToast, fmtNum } = ctx;
    const Lab = NS.BalanceLab;

    if (!Lab) {
      body.innerHTML = `<div class="text-xs text-rose-300 text-center py-6">BalanceLab engine not loaded.</div>`;
      return;
    }

    const statusBadge = (st) => {
      const map = {
        OK:    'bg-emerald-500/20 border-emerald-400/50 text-emerald-300',
        SPIKE: 'bg-rose-500/25 border-rose-400/60 text-rose-200',
        TIGHT: 'bg-amber-500/25 border-amber-400/60 text-amber-200',
        SLOW:  'bg-purple-500/25 border-purple-400/60 text-purple-200',
        FAST:  'bg-sky-500/20 border-sky-400/50 text-sky-200',
        EASY:  'bg-slate-700/80 border-slate-500/60 text-slate-200',
        OVER:  'bg-rose-500/25 border-rose-400/60 text-rose-200',
        UNDER: 'bg-amber-500/25 border-amber-400/60 text-amber-200',
      };
      return `<span class="px-1.5 py-0.2 rounded border text-[8.5px] font-extrabold ${map[st] || map.OK}">${st}</span>`;
    };

    const trialOpts = [50, 100, 200, 500].map((n) => `
      <button data-lab-trials="${n}" class="btn-lab-trials rq-tab-forged px-2 py-1 rounded-lg text-[10px] font-extrabold transition ${
        _balanceLabState.trials === n ? 'is-active' : ''
      }" ${_balanceLabState.running ? 'disabled' : ''}>${n}</button>
    `).join('');

    let resultsHTML = `
      <div class="rq-well-recessed rounded-xl p-4 text-center space-y-1.5">
        <div class="inline-flex items-center justify-center text-amber-300">${renderUiIcon('flask', 'rq-icon-xl')}</div>
        <div class="text-xs font-extrabold text-amber-200">Zero-Dependency Headless Simulator</div>
        <p class="text-[10.5px] text-amber-100/65 leading-relaxed">
          Runs live <b>BattleSession</b> simulations right in your browser to validate Campaign, Nightmare N1–N5, Spire F1–F15 Win %, TTK pacing, and equal-stat ${CREATURES.length}-Unit Arena Meta balance.
        </p>
      </div>
    `;

    if (_balanceLabState.running) {
      resultsHTML = `
        <div class="rq-well-recessed rounded-xl border border-amber-400/45 p-5 text-center space-y-2">
          <div class="inline-flex items-center justify-center text-amber-300 animate-spin">${renderUiIcon('settings', 'rq-icon-lg')}</div>
          <div class="text-xs font-extrabold text-amber-200">Running Headless Simulations...</div>
          <div id="balance-lab-progress" class="text-[10.5px] font-bold text-amber-300">${progressText || 'Initializing battles...'}</div>
        </div>
      `;
    } else if (
      (_balanceLabState.activeView === 'campaign' && _balanceLabState.lastCampaignReport) ||
      (_balanceLabState.activeView === 'nightmare' && _balanceLabState.lastNightmareReport)
    ) {
      const rep = _balanceLabState.activeView === 'nightmare'
        ? _balanceLabState.lastNightmareReport
        : _balanceLabState.lastCampaignReport;
      resultsHTML = `
        <div class="space-y-2">
          <div class="flex items-center justify-between text-[10px] px-1">
            <span class="font-bold text-amber-200 inline-flex items-center gap-1">${renderUiIcon('swords', 'rq-icon-xs text-amber-300')} ${fmtNum(rep.totalBattles)} battles in ${rep.durationMs}ms</span>
            <span class="font-bold ${rep.flaggedCount > 0 ? 'text-amber-300' : 'text-emerald-300'}">${rep.flaggedCount} flagged / ${rep.rows.length} stages</span>
          </div>
          <div class="rq-well-recessed rounded-xl overflow-hidden">
            <table class="w-full text-[9.5px] text-left">
              <thead class="bg-[#1b1612] text-amber-200/75 uppercase text-[8.5px]">
                <tr>
                  <th class="py-1.5 px-2">Stage</th>
                  <th class="py-1.5 px-1 text-right">0.9×</th>
                  <th class="py-1.5 px-1 text-right">1.0×</th>
                  <th class="py-1.5 px-1 text-right">1.1×</th>
                  <th class="py-1.5 px-1 text-right">TTK</th>
                  <th class="py-1.5 px-1.5 text-right">Flag</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-amber-500/15">
                ${rep.rows.map((r) => {
                  const w09 = r.ratios['0.9']?.winRate ?? 0;
                  const w10 = r.ratios['1.0']?.winRate ?? 0;
                  const w11 = r.ratios['1.1']?.winRate ?? 0;
                  const ttk = r.ratios['1.0']?.avgRounds ?? 0;
                  const ttkColor = ttk >= 3.5 && ttk <= 7.5 ? 'text-emerald-300' : 'text-amber-300';
                  return `
                    <tr class="hover:bg-amber-500/5">
                      <td class="py-1.5 px-2 font-bold text-amber-50 whitespace-nowrap">
                        ${r.isBoss ? `${renderUiIcon('crown', 'rq-icon-xs text-amber-300')} ` : ''}${r.id}
                        <div class="text-[8px] font-normal text-amber-100/50">Rec ${fmtNum(r.recPower)}</div>
                      </td>
                      <td class="py-1.5 px-1 text-right tabular-nums text-slate-300">${w09.toFixed(0)}%</td>
                      <td class="py-1.5 px-1 text-right tabular-nums font-extrabold ${w10 < 40 ? 'text-rose-300' : w10 > 85 ? 'text-emerald-300' : 'text-amber-200'}">${w10.toFixed(0)}%</td>
                      <td class="py-1.5 px-1 text-right tabular-nums text-slate-300">${w11.toFixed(0)}%</td>
                      <td class="py-1.5 px-1 text-right tabular-nums font-bold ${ttkColor}">${ttk.toFixed(1)}r</td>
                      <td class="py-1.5 px-1.5 text-right">${statusBadge(r.status)}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    } else if (_balanceLabState.activeView === 'meta' && _balanceLabState.lastMetaReport) {
      const rep = _balanceLabState.lastMetaReport;
      resultsHTML = `
        <div class="space-y-2">
          <div class="flex items-center justify-between text-[10px] px-1">
            <span class="font-bold text-amber-200 inline-flex items-center gap-1">${renderUiIcon('swords', 'rq-icon-xs text-amber-300')} ${fmtNum(rep.totalMatches)} 6v6 matches • Avg ${rep.avgRounds}r (${rep.durationMs}ms)</span>
            <span class="font-bold ${rep.flaggedCount > 0 ? 'text-amber-300' : 'text-emerald-300'}">${rep.flaggedCount} outliers</span>
          </div>
          <div class="rq-well-recessed rounded-xl overflow-hidden">
            <table class="w-full text-[9.5px] text-left">
              <thead class="bg-[#1b1612] text-amber-200/75 uppercase text-[8.5px]">
                <tr>
                  <th class="py-1.5 px-2">Guardian (Lv${rep.level} ${rep.stars}★)</th>
                  <th class="py-1.5 px-1 text-right">Win%</th>
                  <th class="py-1.5 px-1 text-right">MVP%</th>
                  <th class="py-1.5 px-1 text-right">Avg Dmg/Sup</th>
                  <th class="py-1.5 px-1.5 text-right">Flag</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-amber-500/15">
                ${rep.rows.map((u) => {
                  return `
                    <tr class="hover:bg-amber-500/5">
                      <td class="py-1.5 px-2 font-bold text-amber-50 whitespace-nowrap">
                        <span class="inline-flex items-center gap-1">${renderElementIcon(u.element, 'rq-icon-xs')} ${u.name}${u.isApex ? ' <span class="px-1 py-[0.5px] rounded bg-amber-400/25 border border-amber-300/60 text-amber-200 text-[7.5px] font-black">APEX</span>' : ''}</span>
                        <div class="text-[8px] font-normal text-amber-100/50">${u.role} • W${u.wave || 1} • ${u.matches}g</div>
                      </td>
                      <td class="py-1.5 px-1 text-right tabular-nums font-extrabold ${u.winRate >= 58 ? 'text-rose-300' : u.winRate <= 42 ? 'text-amber-300' : 'text-emerald-300'}">${u.winRate.toFixed(1)}%</td>
                      <td class="py-1.5 px-1 text-right tabular-nums text-amber-200 font-bold">${u.mvpRate.toFixed(0)}%</td>
                      <td class="py-1.5 px-1 text-right tabular-nums text-slate-300">${fmtNum(u.avgDamage)}${u.avgSupport > 0 ? ` / <span class="text-emerald-300">${fmtNum(u.avgSupport)}</span>` : ''}</td>
                      <td class="py-1.5 px-1.5 text-right">${statusBadge(u.status)}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    }

    const activeReport = _balanceLabState.activeView === 'meta'
      ? _balanceLabState.lastMetaReport
      : _balanceLabState.activeView === 'nightmare'
        ? _balanceLabState.lastNightmareReport
        : _balanceLabState.lastCampaignReport;

    body.innerHTML = `
      <div class="rq-well-recessed rounded-xl p-2.5 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[10px] font-extrabold uppercase tracking-wider text-amber-200/85">Trials / Unit Matches</span>
          <div class="flex items-center gap-1">${trialOpts}</div>
        </div>
        <div class="grid grid-cols-3 gap-1.5">
          <button id="btn-lab-run-campaign" class="rq-btn-bronze py-2 px-2 rounded-xl text-[10px] font-extrabold ${_balanceLabState.running ? 'opacity-50 cursor-not-allowed' : ''}" ${_balanceLabState.running ? 'disabled' : ''}>
            ▶ Story Curve
          </button>
          <button id="btn-lab-run-nightmare" class="btn-gold py-2 px-2 rounded-xl text-[10px] font-extrabold ${_balanceLabState.running ? 'opacity-50 cursor-not-allowed' : ''}" ${_balanceLabState.running ? 'disabled' : ''}>
            ▶ NM &amp; Spire F1–15
          </button>
          <button id="btn-lab-run-meta" class="rq-btn-bronze py-2 px-2 rounded-xl text-[10px] font-extrabold ${_balanceLabState.running ? 'opacity-50 cursor-not-allowed' : ''}" ${_balanceLabState.running ? 'disabled' : ''}>
            ▶ ${CREATURES.length}-Unit Meta
          </button>
        </div>
        ${(_balanceLabState.lastCampaignReport || _balanceLabState.lastNightmareReport || _balanceLabState.lastMetaReport) && !_balanceLabState.running ? `
          <div class="flex items-center justify-between gap-1.5 pt-1.5 border-t border-amber-500/20 flex-wrap">
            <div class="flex gap-1">
              <button id="btn-lab-tab-campaign" class="rq-tab-forged px-2.5 py-1 rounded-lg text-[9.5px] font-bold ${_balanceLabState.activeView === 'campaign' ? 'is-active' : ''}">Story</button>
              <button id="btn-lab-tab-nightmare" class="rq-tab-forged px-2.5 py-1 rounded-lg text-[9.5px] font-bold ${_balanceLabState.activeView === 'nightmare' ? 'is-active' : ''}">NM &amp; Spire</button>
              <button id="btn-lab-tab-meta" class="rq-tab-forged px-2.5 py-1 rounded-lg text-[9.5px] font-bold ${_balanceLabState.activeView === 'meta' ? 'is-active' : ''}">Unit Meta</button>
            </div>
            ${activeReport ? `
              <button id="btn-lab-copy-json" class="rq-btn-bronze px-2.5 py-1 rounded-lg text-[9.5px] font-extrabold inline-flex items-center gap-1">
                ${renderUiIcon('copy', 'rq-icon-xs text-amber-300')} Copy JSON
              </button>
            ` : ''}
          </div>
        ` : ''}
      </div>

      ${resultsHTML}
    `;

    body.querySelectorAll('.btn-lab-trials').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (_balanceLabState.running) return;
        SoundFX.click();
        _balanceLabState.trials = Number(btn.dataset.labTrials) || 100;
        renderBalanceLabModal(ctx);
      });
    });

    document.getElementById('btn-lab-tab-campaign')?.addEventListener('click', () => {
      SoundFX.click();
      _balanceLabState.activeView = 'campaign';
      renderBalanceLabModal(ctx);
    });
    document.getElementById('btn-lab-tab-nightmare')?.addEventListener('click', () => {
      SoundFX.click();
      _balanceLabState.activeView = 'nightmare';
      renderBalanceLabModal(ctx);
    });
    document.getElementById('btn-lab-tab-meta')?.addEventListener('click', () => {
      SoundFX.click();
      _balanceLabState.activeView = 'meta';
      renderBalanceLabModal(ctx);
    });

    document.getElementById('btn-lab-run-nightmare')?.addEventListener('click', async () => {
      if (_balanceLabState.running) return;
      SoundFX.click();
      _balanceLabState.running = true;
      _balanceLabState.activeView = 'nightmare';
      renderBalanceLabModal(ctx, 'Simulating Nightmare N1-1...');
      try {
        const report = await Lab.runNightmareSpireAuditSuite({
          trialsPerStage: _balanceLabState.trials,
          onProgress: (p) => {
            const el = document.getElementById('balance-lab-progress');
            if (el) el.textContent = `${p.completed}/${p.total} • ${p.label}`;
          },
        });
        _balanceLabState.lastNightmareReport = report;
        showToast(`NM & Spire F1–15: ${fmtNum(report.totalBattles)} battles (${report.flaggedCount} flagged)!`, 'success');
      } finally {
        _balanceLabState.running = false;
        renderBalanceLabModal(ctx);
      }
    });

    document.getElementById('btn-lab-run-campaign')?.addEventListener('click', async () => {
      if (_balanceLabState.running) return;
      SoundFX.click();
      _balanceLabState.running = true;
      _balanceLabState.activeView = 'campaign';
      renderBalanceLabModal(ctx, 'Simulating Chapter 1-1...');
      try {
        const report = await Lab.runCampaignSpireSuite({
          trialsPerStage: _balanceLabState.trials,
          onProgress: (p) => {
            const el = document.getElementById('balance-lab-progress');
            if (el) el.textContent = `${p.completed}/${p.total} • ${p.label}`;
          },
        });
        _balanceLabState.lastCampaignReport = report;
        showToast(`Simulated ${fmtNum(report.totalBattles)} battles (${report.flaggedCount} flagged)!`, 'success');
      } finally {
        _balanceLabState.running = false;
        renderBalanceLabModal(ctx);
      }
    });

    document.getElementById('btn-lab-run-meta')?.addEventListener('click', async () => {
      if (_balanceLabState.running) return;
      SoundFX.click();
      _balanceLabState.running = true;
      _balanceLabState.activeView = 'meta';
      renderBalanceLabModal(ctx, `Running ${CREATURES.length}-Unit 6v6 Round-Robin...`);
      try {
        const report = await Lab.runUnitMetaSuite({
          matchesPerUnit: _balanceLabState.trials,
          onProgress: (p) => {
            const el = document.getElementById('balance-lab-progress');
            if (el) el.textContent = `${p.label}`;
          },
        });
        _balanceLabState.lastMetaReport = report;
        showToast(`Meta Bench complete: ${fmtNum(report.totalMatches)} 6v6 matches!`, 'success');
      } finally {
        _balanceLabState.running = false;
        renderBalanceLabModal(ctx);
      }
    });

    document.getElementById('btn-lab-copy-json')?.addEventListener('click', async () => {
      SoundFX.click();
      const payload = JSON.stringify(activeReport, null, 2);
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(payload);
          showToast('Balance Lab JSON copied to clipboard!', 'success');
          return;
        }
      } catch {}
      showToast('Clipboard unavailable in this context; open DevTools to copy.', 'info');
    });
  }

  // ------------------------------------------------------------------------
  // MILESTONE 5A + 8: 3 ROTATING COLOSSAL WORLD BOSSES + STAGGER/BREAK BAR
  // ------------------------------------------------------------------------

  function renderWorldBossView(ctx) {
    const container = document.getElementById('worldboss-view');
    if (!container) return;

    const { economy, SoundFX, fmtNum, showToast, startWorldBossTrial, renderFormationPresetBarHTML, bindFormationPresetBar } = ctx;
    const status = economy.getWorldBossStatus();
    const cfg = status.activeBoss || WORLD_BOSS_CONFIG;
    if (!cfg) return;

    const roster = status.roster || WORLD_BOSS_ROSTER || [cfg];
    const weeklyBoss = status.weeklyBoss || cfg;
    const weather = getFieldWeatherById(cfg.weatherId);
    const bossElem = ELEMENTS[cfg.element] || ELEMENTS.water;
    const canChallenge = status.attemptsRemaining > 0;
    const nextGoalText = status.nextMilestone
      ? `Next Tier: ${renderIconGlyph(status.nextMilestone.icon, 'rq-icon-xs text-amber-300')} ${status.nextMilestone.name} (${fmtNum(status.nextMilestone.damageRequired)} DMG)`
      : `${renderUiIcon('crown', 'rq-icon-xs text-amber-300')} All Weekly Sovereign Milestones Unlocked!`;

    const themeByBoss = {
      aether_leviathan: {
        frameBorder: 'border-sky-400/80 shadow-sky-500/20',
        kickerColor: 'text-sky-300',
        elemTag: `${renderElementIcon(bossElem.id, 'rq-icon-xs')} ${bossElem.name}`,
        bannerUrl: 'assets/ui/banner_worldboss.webp',
        fxClass: 'banner-fx-brass',
      },
      pyroclast: {
        frameBorder: 'border-orange-400/85 shadow-orange-500/25',
        kickerColor: 'text-orange-300',
        elemTag: `${renderElementIcon(bossElem.id, 'rq-icon-xs')} ${bossElem.name}`,
        bannerUrl: 'assets/ui/banner_pyroclast_trial.webp',
        fxClass: 'banner-fx-ember',
      },
      aethel_nyx: {
        frameBorder: 'border-amber-300/85 shadow-amber-500/25',
        kickerColor: 'text-amber-300',
        elemTag: `${renderElementIcon('light', 'rq-icon-xs')}↔${renderElementIcon('shadow', 'rq-icon-xs')} Light / Shadow`,
        bannerUrl: 'assets/ui/banner_worldboss.webp',
        fxClass: 'banner-fx-brass',
      },
    };
    const theme = themeByBoss[cfg.id] || themeByBoss.aether_leviathan;

    const getWorldBossChestArt = (tierId) => {
      if (tierId === 'wb_diamond' || tierId === 'wb_sovereign') return 'assets/ui/chest_tier_grand.webp';
      if (tierId === 'wb_gold' || tierId === 'wb_platinum') return 'assets/ui/chest_tier_epic.webp';
      return 'assets/ui/chest_tier_bronze.webp';
    };

    const bossSubtitleEl = document.getElementById('realms-header-subtitle');
    if (bossSubtitleEl && !document.getElementById('worldboss-view')?.classList.contains('hidden')) {
      bossSubtitleEl.textContent = `10-round Damage Trial vs ${cfg.name} • Stagger Break & Weekly Chests`;
    }

    const switcherHTML = roster.map((b) => {
      const isSelected = b.id === cfg.id;
      const isWeekly = b.id === weeklyBoss.id;
      const iconHTML = b.mechanic === 'polarity_shift'
        ? renderUiIcon('polarity', 'rq-icon-xs text-amber-300')
        : (ELEMENTS[b.element] ? renderElementIcon(b.element, 'rq-icon-xs') : renderUiIcon('dragon', 'rq-icon-xs text-amber-300'));
      const shortName = b.id === 'aether_leviathan' ? 'Leviathan' : b.name;
      return `
        <button
          type="button"
          data-wb-select="${b.id}"
          class="btn-wb-select rq-tab-forged relative flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-xl text-[10px] font-extrabold transition ${
            isSelected ? 'is-active' : ''
          }"
          title="${b.name} — ${b.mechanicName}${isWeekly ? ' (This Week\'s Featured Boss)' : ' (Practice Switch)'}"
        >
          <span class="inline-flex">${iconHTML}</span>
          <span class="truncate">${shortName}</span>
          ${isWeekly ? '<span class="wb-weekly-badge px-1 py-[0.5px] rounded text-[7px] font-black leading-none shrink-0">WK</span>' : ''}
        </button>
      `;
    }).join('');

    const attemptPipsHTML = Array.from({ length: Math.max(1, status.maxAttempts || 3) }, (_, idx) => {
      const filled = idx < status.attemptsRemaining;
      return `<span class="wb-attempt-pip ${filled ? 'is-filled' : 'is-spent'}" aria-hidden="true"></span>`;
    }).join('');

    const phasesHTML = (cfg.phases || []).map((p) => `
      <div class="wb-phase-tile rq-well-recessed rounded-xl px-2 py-1.5 text-left ${p.badgeClass}">
        <div class="text-[9px] font-extrabold uppercase tracking-wider">Rd ${p.startRound}+ • Phase ${p.phase}</div>
        <div class="text-[8.5px] opacity-90 leading-tight mt-0.5">${p.phase === 1 ? 'Base Form' : p.phase === 2 ? '+25% ATK / +15% SPD' : '+55% ATK / +30% SPD'}</div>
      </div>
    `).join('');

    const claimAllHTML = status.claimableCount > 0
      ? `
        <button id="btn-wb-claim-all" class="wb-claim-all-cta ready-chest-glow ui-sheen w-full py-2 px-3 rounded-2xl text-amber-100 text-xs font-extrabold flex items-center justify-between gap-2 shadow-lg">
          <span class="inline-flex items-center gap-2 min-w-0">
            <img src="assets/ui/chest_tier_grand.webp" alt="" draggable="false" class="wb-claim-all-chest shrink-0" width="22" height="22" onerror="this.style.display='none';this.nextElementSibling.classList.remove('hidden');" />
            <span class="hidden">${renderUiIcon('chest', 'rq-icon-sm text-amber-300')}</span>
            <span class="truncate">${status.claimableCount} Weekly Milestone Chest${status.claimableCount > 1 ? 's' : ''} Ready!</span>
          </span>
          <span class="spire-banner-pill px-2.5 py-0.5 rounded-lg text-[10px] font-extrabold shrink-0">Claim All</span>
        </button>
      `
      : '';

    const milestonesHTML = status.milestones.map((m) => {
      const r = m.rewards || {};
      const chestSrc = getWorldBossChestArt(m.id);
      const rewardTags = [
        r.gems ? `<span class="text-sky-300 inline-flex items-center gap-0.5">${renderUiIcon('gem', 'rq-icon-xs')}${fmtNum(r.gems)}</span>` : '',
        r.universalShards ? `<span class="text-amber-300 inline-flex items-center gap-0.5">${renderUiIcon('shard', 'rq-icon-xs')}+${r.universalShards}</span>` : '',
        r.gold ? `<span class="text-amber-200 inline-flex items-center gap-0.5">${renderUiIcon('gold', 'rq-icon-xs')}${fmtNum(r.gold)}</span>` : '',
        r.relicMinRarity ? `<span class="${r.relicMinRarity === RARITY.MYTHIC ? 'text-rose-300' : 'text-amber-200'} font-extrabold inline-flex items-center gap-0.5">${renderUiIcon('chest', 'rq-icon-xs text-amber-300')}${r.relicMinRarity}</span>` : '',
      ].filter(Boolean).join(' ');

      const cardState = m.canClaim
        ? 'is-claimable ready-chest-glow ui-sheen ui-sheen-slow'
        : m.claimed
          ? 'is-claimed'
          : 'is-locked';

      return `
        <div class="wb-milestone-card ${cardState} rounded-xl p-2 flex flex-col justify-between gap-1.5 transition">
          <div class="flex items-start justify-between gap-1.5">
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="wb-chest-art shrink-0" aria-hidden="true">
                <img src="${chestSrc}" alt="" draggable="false" class="wb-chest-img" width="26" height="26" onerror="this.style.display='none';this.nextElementSibling.classList.remove('hidden');" />
                <span class="hidden text-amber-300">${renderIconGlyph(m.icon, 'rq-icon-sm')}</span>
              </span>
              <div class="min-w-0">
                <div class="text-[11px] font-extrabold text-amber-50 truncate leading-tight">${m.name}</div>
                <div class="text-[9px] font-extrabold text-amber-300 tabular-nums mt-0.5">${fmtNum(m.damageRequired)} DMG</div>
              </div>
            </div>
            <div class="shrink-0">
              ${m.claimed
                ? `<span class="spire-badge-cleared px-1.5 py-0.5 rounded-lg text-[9px] font-extrabold">✓</span>`
                : m.canClaim
                  ? `<button data-wb-tier="${m.id}" class="btn-wb-claim px-2 py-0.5 rounded-lg btn-gold text-[9.5px] font-extrabold">Claim</button>`
                  : `<span class="rq-well-pill px-1.5 py-0.5 rounded-md text-amber-100/70 text-[9px] font-bold tabular-nums">${m.pct}%</span>`
              }
            </div>
          </div>
          <div class="flex items-center gap-1.5 flex-wrap text-[9.5px] font-bold leading-tight">
            ${rewardTags}
          </div>
          ${!m.unlocked ? `
            <div class="wb-milestone-track w-full h-1.5 rounded-full overflow-hidden">
              <div class="wb-milestone-fill h-full" style="width:${m.pct}%"></div>
            </div>
          ` : ''}
        </div>
      `;
    }).join('');

    const prevBossId = container.dataset.lastBossId || '';
    const animateBossInspector = Boolean(prevBossId && prevBossId !== cfg.id);
    container.dataset.lastBossId = cfg.id;

    container.innerHTML = `
      <div class="split-pane">
        <!-- Left Pane: 3-Boss Rotation Switcher + Compact 2-Column Weekly Cumulative Damage Chests -->
        <div class="split-col gap-2">
          <div class="wb-switcher-well rq-well-recessed shrink-0 rounded-2xl p-2 space-y-1.5">
            <div class="flex items-center justify-between gap-2 px-1 text-[9.5px] font-extrabold uppercase tracking-wider">
              <span class="text-amber-200/85 truncate inline-flex items-center gap-1">${renderUiIcon('calendar', 'rq-icon-xs text-amber-300')} 3-Boss Rotation</span>
              ${status.isPracticeOverride ? '<span class="text-amber-300 truncate">Practice Switch</span>' : ''}
            </div>
            <div class="grid grid-cols-3 gap-1.5">
              ${switcherHTML}
            </div>
          </div>

          ${claimAllHTML}

          <div class="shrink-0 font-display text-[11px] font-extrabold text-amber-300 tracking-wider uppercase px-1">
            Weekly Cumulative Damage Chests
          </div>
          <div class="wb-milestones-shell rq-well-recessed flex-1 min-h-0 rounded-2xl p-2 flex flex-col overflow-hidden">
            <div class="flex-1 min-h-0 scroll-area pr-0.5">
              <div class="wb-milestones-grid grid grid-cols-2 gap-1.5 pb-1">
                ${milestonesHTML}
              </div>
            </div>
          </div>
        </div>

        <!-- Right Pane: Unified Single-Scroll World Boss Inspector + Pinned Forged Crimson-Gold Challenge CTA -->
        <div class="split-col rpg-panel rq-panel-basalt wb-inspector-pane ${animateBossInspector ? 'ui-inspector-enter' : ''} rounded-2xl overflow-hidden shadow-xl">
          <div class="flex-1 min-h-0 scroll-area">
            <div class="inspector-banner banner-hero px-4 py-3 border-b border-orange-400/35 flex items-center justify-between gap-2">
              <div class="banner-art-layer" style="background-image: url('${theme.bannerUrl || 'assets/ui/banner_worldboss.webp'}');"></div>
              <div class="banner-scrim-layer"></div>
              <div class="banner-fx-layer ${theme.fxClass || 'banner-fx-ember'}"></div>
              <div class="banner-content flex items-center gap-2 min-w-0 flex-1">
                <div class="wb-banner-portrait rq-portrait-stage w-14 h-14 rounded-xl overflow-hidden border-2 ${theme.frameBorder} shrink-0 shadow-lg" data-element="${cfg.element || 'fire'}">
                  ${renderCreatureSVG(cfg.spriteId || cfg.templateId, cfg.stars, { bare: true })}
                </div>
                <div class="min-w-0 flex-1 space-y-0.5">
                  <div class="text-[9.5px] font-extrabold uppercase tracking-wider whitespace-nowrap drop-shadow inline-flex items-center gap-1 ${theme.kickerColor}">
                    ${renderUiIcon('dragon', 'rq-icon-xs')} ${status.isPracticeOverride ? 'Practice Trial' : 'Weekly 10-Rd Trial'}
                  </div>
                  <div class="font-display text-base font-extrabold text-amber-200 leading-tight drop-shadow truncate">${cfg.name}</div>
                  <div class="flex items-center gap-1 text-[10.5px] text-amber-100/85 drop-shadow">
                    <span class="whitespace-nowrap truncate">${cfg.title}</span>
                    <span class="wb-meta-pill px-1 py-[0.5px] rounded text-[8.5px] font-extrabold text-amber-200 shrink-0">∞ HP</span>
                  </div>
                  <div class="flex items-center gap-1 flex-wrap pt-0.5">
                    <span class="wb-meta-pill px-1.5 py-[0.5px] rounded text-[9.5px] font-bold text-amber-100 inline-flex items-center gap-1">${theme.elemTag}</span>
                    ${weather ? `<span class="px-1.5 py-[0.5px] rounded border text-[9.5px] font-bold inline-flex items-center gap-1 ${weather.badgeClass}">${renderIconGlyph(weather.icon, 'rq-icon-xs')} ${weather.name}</span>` : ''}
                  </div>
                </div>
              </div>
              <div class="banner-content flex flex-col items-end gap-1 shrink-0">
                <span class="wb-attempts-pill rq-well-pill px-2 py-0.5 rounded-full text-amber-200 text-[10.5px] font-extrabold whitespace-nowrap inline-flex items-center gap-1.5 tabular-nums" title="Daily World Boss Attempts">
                  <span class="wb-attempts-pips inline-flex items-center gap-1">${attemptPipsHTML}</span>
                  <span>${status.attemptsRemaining}/${status.maxAttempts}</span>
                </span>
                <span class="text-[10.5px] font-bold text-amber-300 whitespace-nowrap tabular-nums drop-shadow">Best: ${fmtNum(status.bestDamage)}</span>
              </div>
            </div>

            <div class="inspector-body p-3.5 space-y-2.5">
              ${renderWeeklyAnomalyCardHTML(status.weeklyAnomaly, 'worldboss')}
              <!-- Signature Mechanic & Stagger/Break Bar Info -->
              <div class="rq-well-recessed rounded-xl p-2.5 space-y-1.5">
                <div class="text-xs font-extrabold text-amber-200 inline-flex items-center gap-1">${renderUiIcon('swords', 'rq-icon-xs text-amber-300')} Signature Mechanic — ${cfg.mechanicName}</div>
                <p class="text-[11px] text-amber-100/80 leading-snug">${cfg.mechanicDesc}</p>
                <div class="pt-1 border-t border-amber-500/20 text-[10px] text-amber-300/95 font-bold">
                  ${renderUiIcon('spark', 'rq-icon-xs')} Stagger (0→100): Weak +15 • Stun/Slow/DEF↓/Strip +20 → Break skips 1 Boss turn &amp; +35% DMG!
                </div>
              </div>

              <div class="grid grid-cols-3 gap-1.5">
                ${phasesHTML}
              </div>

              <!-- Weekly Cumulative Damage Progress -->
              <div class="rq-well-recessed rounded-xl p-2.5 space-y-1.5">
                <div class="flex items-center justify-between text-xs">
                  <span class="font-extrabold text-amber-200">Weekly Damage: ${fmtNum(status.weeklyDamage)}</span>
                  <span class="font-bold text-amber-300 tabular-nums">${status.overallPct}%</span>
                </div>
                <div class="wb-milestone-track w-full h-2 rounded-full overflow-hidden">
                  <div class="wb-milestone-fill h-full transition-all" style="width:${Math.max(2, status.overallPct)}%"></div>
                </div>
                <div class="text-[10.5px] text-amber-100/70 flex items-center justify-between gap-2">
                  <span class="truncate">${nextGoalText}</span>
                  <span class="shrink-0">Runs: ${status.runsThisWeek}</span>
                </div>
              </div>

              <p class="text-[10.5px] text-amber-100/70 text-center">
                ${renderUiIcon('tip', 'rq-icon-xs text-amber-300')} ${cfg.tipText || 'Single-target Strikers, DEF Shred & Controllers maximize Break Damage!'}
              </p>
            </div>
          </div>

          <div class="inspector-footer wb-inspector-footer shrink-0 p-3 space-y-2">
            ${typeof renderFormationPresetBarHTML === 'function' ? renderFormationPresetBarHTML({ showSave: false, compact: true }) : ''}
            <button id="btn-wb-challenge" class="w-full py-2 rounded-xl text-sm font-extrabold transition inline-flex items-center justify-center gap-1.5 ${
              canChallenge ? 'rq-btn-forged-crimson btn-cta-sheen' : 'rq-btn-disabled'
            }" ${canChallenge ? '' : 'disabled'}>
              ${canChallenge ? `${renderUiIcon('dragon', 'rq-icon-sm')} Challenge ${cfg.name} (10 Rounds)` : 'No Daily Attempts Left (Resets at Midnight)'}
            </button>
          </div>
        </div>
      </div>
    `;

    container.querySelectorAll('.btn-wb-select').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pickedId = btn.dataset.wbSelect;
        if (!pickedId || pickedId === cfg.id) return;
        SoundFX.playUiLatch();
        economy.setWorldBossPracticeOverride(pickedId === weeklyBoss.id ? null : pickedId);
        renderWorldBossView(ctx);
      });
    });

    bindWeeklyAnomalyToggle(container, SoundFX);

    if (typeof bindFormationPresetBar === 'function') {
      bindFormationPresetBar(container, () => renderWorldBossView(ctx));
    }

    document.getElementById('btn-wb-challenge')?.addEventListener('click', () => {
      SoundFX.playUiFight();
      if (typeof startWorldBossTrial === 'function') startWorldBossTrial();
    });

    document.getElementById('btn-wb-claim-all')?.addEventListener('click', () => {
      const res = economy.claimAllWorldBossTiers();
      if (res.ok) {
        SoundFX.playUiChime();
        const parts = [];
        if (res.gems) parts.push(`+${fmtNum(res.gems)} Gems`);
        if (res.universalShards) parts.push(`+${res.universalShards} Shards`);
        if (res.gold) parts.push(`+${fmtNum(res.gold)} Gold`);
        if (res.relics?.length) parts.push(`+${res.relics.length} Relic${res.relics.length > 1 ? 's' : ''}!`);
        showToast(`Claimed ${res.claimedCount} Boss Chests: ${parts.join(' • ')}`, 'success');
        renderWorldBossView(ctx);
      }
    });

    container.querySelectorAll('.btn-wb-claim').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = economy.claimWorldBossTier(btn.dataset.wbTier);
        if (res.ok) {
          SoundFX.playUiChime();
          const parts = [];
          if (res.gems) parts.push(`+${fmtNum(res.gems)} Gems`);
          if (res.universalShards) parts.push(`+${res.universalShards} Shards`);
          if (res.droppedRelic) parts.push(`+${res.droppedRelic.rarity} Relic!`);
          showToast(`${res.tier.name} Chest: ${parts.join(' • ')}`, 'success');
          renderWorldBossView(ctx);
        }
      });
    });
  }

  // ------------------------------------------------------------------------
  // MILESTONE 5B: OFFLINE FRIEND DUEL MODAL (ARDUEL Squad Challenge Codes)
  // ------------------------------------------------------------------------

  function escapeDuelHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const _friendDuelState = {
    commanderName: 'Reliquary Challenger',
    selectedWeatherId: 'clear',
    decodedChallenge: null,
    lastCodeInput: '',
    statusMessage: 'Paste a friend\'s ARDUEL code, load a showcase squad, or duel your own mirror!',
    statusTone: 'neutral', // 'neutral' | 'ok' | 'err'
  };

  function buildPresetChallenge(preset) {
    const units = (preset.units || []).map((u) => {
      const tpl = CREATURE_MAP[u.templateId];
      const levelMult = 1 + (u.level - 1) * 0.08;
      const starMult = STAR_MULTIPLIERS?.[u.stars]?.statMult ?? 1.0;
      const mult = levelMult * starMult;
      return {
        templateId: u.templateId,
        slot: u.slot,
        level: u.level,
        stars: u.stars,
        stats: {
          hp: Math.round(tpl.baseStats.hp * mult),
          atk: Math.round(tpl.baseStats.atk * mult),
          def: Math.round(tpl.baseStats.def * mult),
          spd: Math.round(tpl.baseStats.spd * (1 + (u.stars - 1) * 0.04)),
          critRate: tpl.baseStats.critRate,
          critDmg: tpl.baseStats.critDmg,
        },
      };
    });
    const power = units.reduce((sum, u) => {
      const cf = 1 + u.stats.critRate * Math.max(0, u.stats.critDmg - 1);
      return sum + Math.round(u.stats.hp * 0.19 + u.stats.atk * cf * 2.75 + u.stats.def * 1.65 + u.stats.spd * 1.4);
    }, 0);
    return {
      commander: `${preset.commander} (${preset.name})`,
      power,
      units,
    };
  }

  function openFriendDuelModal(ctx) {
    const modal = document.getElementById('friend-duel-modal');
    if (!modal) return;
    renderFriendDuelModal(ctx);
    modal.classList.remove('hidden');
  }

  function closeFriendDuelModal() {
    document.getElementById('friend-duel-modal')?.classList.add('hidden');
  }

  function renderFriendDuelModal(ctx) {
    const body = document.getElementById('friend-duel-modal-body');
    if (!body) return;

    const { economy, SoundFX, fmtNum, showToast, startFriendDuel } = ctx;
    const weatherOptions = [
      { id: 'clear', iconHtml: renderUiIcon('el_light', 'rq-icon-xs text-amber-300'), name: 'Clear Sky' },
      ...Object.values(FIELD_WEATHER || {}).map((w) => ({
        id: w.id,
        iconHtml: renderIconGlyph(w.icon, 'rq-icon-xs'),
        name: w.name,
      })),
    ];

    const statusCls = _friendDuelState.statusTone === 'ok'
      ? 'text-emerald-300 font-bold'
      : _friendDuelState.statusTone === 'err'
        ? 'text-rose-300 font-bold'
        : 'text-amber-100/65';

    const ch = _friendDuelState.decodedChallenge;
    const previewHTML = ch
      ? `
        <div id="friend-duel-preview-card" class="duel-preview-card rq-panel-basalt rounded-2xl p-3 space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <span class="duel-vs-crest shrink-0" aria-hidden="true">
                <img src="assets/ui/crest_vs_swords.webp" alt="" draggable="false" class="duel-vs-crest-img" width="28" height="28" onerror="this.style.display='none';this.nextElementSibling.classList.remove('hidden');" />
                <span class="hidden text-amber-300">${renderUiIcon('swords', 'rq-icon-md')}</span>
              </span>
              <div class="min-w-0">
                <div class="text-[9px] font-extrabold uppercase tracking-wider text-emerald-300">Challenger Ready</div>
                <div class="text-xs font-extrabold text-amber-50 truncate">${escapeDuelHtml(ch.commander)}</div>
              </div>
            </div>
            <span class="rq-well-pill px-2.5 py-0.5 rounded-lg text-amber-200 text-[10px] font-extrabold shrink-0 tabular-nums">
              PWR ${fmtNum(ch.power)}
            </span>
          </div>
          <div class="grid grid-cols-6 gap-1.5">
            ${ch.units.map((u) => {
              const tpl = CREATURE_MAP[u.templateId];
              return `
                <div class="rq-well-recessed rounded-lg p-1 text-center" title="${tpl?.name || ''} Lv.${u.level} ${u.stars}★">
                  <div class="rq-portrait-stage w-full aspect-square rounded overflow-hidden" data-element="${tpl?.element || 'light'}">${renderCreatureSVG(u.templateId, u.stars, { bare: true })}</div>
                  <div class="text-[7.5px] font-bold text-amber-200 leading-none mt-0.5">Lv${u.level}</div>
                </div>
              `;
            }).join('')}
          </div>
          <button id="btn-duel-launch" class="w-full py-2.5 rounded-xl rq-btn-forged-gold btn-cta-sheen text-xs font-extrabold inline-flex items-center justify-center gap-1.5">
            ${renderUiIcon('swords', 'rq-icon-sm')} Start Offline Duel (0 Tickets)
          </button>
        </div>
      `
      : '';

    body.innerHTML = `
      <!-- Step 1: Share Your Squad Code -->
      <div class="rq-well-recessed rounded-xl p-3 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[10px] font-extrabold uppercase tracking-wider text-amber-200">1. Share Your Active Squad</span>
          <span class="text-[9.5px] font-bold text-amber-300 tabular-nums">PWR ${fmtNum(economy.getSquadPower())}</span>
        </div>
        <div class="flex items-center gap-1.5">
          <input id="input-duel-commander" type="text" maxlength="24" value="${escapeDuelHtml(_friendDuelState.commanderName)}" placeholder="Your Challenger Name" class="rq-input-obsidian flex-1 min-w-0 rounded-lg px-2.5 py-1.5 text-[11px]" />
          <button id="btn-duel-copy-code" class="rq-btn-bronze shrink-0 px-3 py-1.5 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1">
            ${renderUiIcon('export', 'rq-icon-xs text-amber-300')} Copy Code
          </button>
        </div>
        <button id="btn-duel-mirror" class="rq-btn-bronze w-full py-1.5 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1.5">
          ${renderUiIcon('duel', 'rq-icon-xs text-amber-300')} Load My Own Squad (Mirror Match)
        </button>
      </div>

      <!-- Step 2: Paste Friend's Code or Pick Showcase -->
      <div class="rq-well-recessed rounded-xl p-3 space-y-2">
        <span class="text-[10px] font-extrabold uppercase tracking-wider text-amber-200">2. Challenge a Friend's ARDUEL Code</span>
        <textarea id="input-duel-code" rows="2" placeholder="Paste ARDUEL:... squad code here" class="rq-input-obsidian w-full rounded-lg px-2.5 py-1.5 text-[10px] font-mono resize-none">${escapeDuelHtml(_friendDuelState.lastCodeInput)}</textarea>
        <div class="flex items-center justify-between gap-2">
          <span id="friend-duel-status" class="text-[9.5px] ${statusCls} truncate">${escapeDuelHtml(_friendDuelState.statusMessage)}</span>
          <button id="btn-duel-decode" class="rq-btn-bronze shrink-0 px-3 py-1.5 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1">
            ${renderUiIcon('import', 'rq-icon-xs text-emerald-300')} Load Code
          </button>
        </div>

        <div class="pt-1.5 border-t border-amber-500/20 space-y-1.5">
          <div class="text-[9px] font-bold text-amber-100/65 uppercase tracking-wider">Or Try Featured Offline Builds:</div>
          <div class="grid grid-cols-3 gap-1.5">
            ${(FRIEND_DUEL_PRESETS || []).map((p) => `
              <button data-duel-preset="${p.id}" class="btn-duel-preset rq-tab-forged py-1.5 px-1.5 rounded-lg text-center transition">
                <div class="text-[9.5px] font-extrabold text-amber-200 truncate">${p.name}</div>
                <div class="text-[8px] text-amber-100/65 truncate">${p.tag}</div>
              </button>
            `).join('')}
          </div>
        </div>
      </div>

      <!-- Step 3: Weather Picker -->
      <div class="rq-well-recessed rounded-xl p-2.5 space-y-1.5">
        <span class="text-[10px] font-extrabold uppercase tracking-wider text-amber-200">3. Battlefield Weather</span>
        <div class="flex flex-wrap gap-1">
          ${weatherOptions.map((w) => `
            <button data-duel-weather="${w.id}" class="btn-duel-weather rq-tab-forged px-2 py-1 rounded-lg text-[9.5px] font-bold inline-flex items-center gap-1 transition ${
              _friendDuelState.selectedWeatherId === w.id ? 'is-active' : ''
            }">${w.iconHtml} <span>${w.name}</span></button>
          `).join('')}
        </div>
      </div>

      ${previewHTML}
    `;

    document.getElementById('input-duel-commander')?.addEventListener('input', (e) => {
      _friendDuelState.commanderName = e.target.value;
    });

    document.getElementById('btn-duel-copy-code')?.addEventListener('click', async () => {
      SoundFX.click();
      const res = economy.encodeSquadChallenge(_friendDuelState.commanderName);
      if (!res.ok) {
        showToast(res.message || 'Assign at least 1 guardian first!', 'warn');
        return;
      }
      _friendDuelState.lastCodeInput = res.code;
      let copied = false;
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(res.code);
          copied = true;
        }
      } catch {}
      _friendDuelState.statusTone = 'ok';
      _friendDuelState.statusMessage = copied
        ? `✓ Copied ARDUEL code (${res.code.length} chars, PWR ${fmtNum(res.power)})!`
        : `✓ Generated ARDUEL code (${res.code.length} chars) in box below!`;
      showToast(copied ? 'Squad ARDUEL code copied!' : 'Squad ARDUEL code generated!', 'success');
      renderFriendDuelModal(ctx);
    });

    document.getElementById('btn-duel-mirror')?.addEventListener('click', () => {
      SoundFX.click();
      const enc = economy.encodeSquadChallenge(_friendDuelState.commanderName || 'My Mirror');
      if (!enc.ok) {
        showToast(enc.message || 'Assign guardians in Squad first!', 'warn');
        return;
      }
      const dec = economy.decodeSquadChallenge(enc.code);
      if (dec.ok) {
        _friendDuelState.lastCodeInput = enc.code;
        _friendDuelState.decodedChallenge = dec.challenge;
        _friendDuelState.statusTone = 'ok';
        _friendDuelState.statusMessage = `✓ Loaded mirror squad (${dec.challenge.units.length} units, PWR ${fmtNum(dec.challenge.power)})!`;
        renderFriendDuelModal(ctx);
      }
    });

    document.getElementById('btn-duel-decode')?.addEventListener('click', () => {
      SoundFX.click();
      const raw = document.getElementById('input-duel-code')?.value || '';
      _friendDuelState.lastCodeInput = raw;
      const res = economy.decodeSquadChallenge(raw);
      if (!res.ok) {
        _friendDuelState.decodedChallenge = null;
        _friendDuelState.statusTone = 'err';
        _friendDuelState.statusMessage = `✕ ${res.message || res.error}`;
        showToast(res.message || 'Invalid ARDUEL code!', 'warn');
      } else {
        _friendDuelState.decodedChallenge = res.challenge;
        _friendDuelState.statusTone = 'ok';
        _friendDuelState.statusMessage = `✓ Loaded ${res.challenge.commander} (${res.challenge.units.length} units, PWR ${fmtNum(res.challenge.power)})!`;
        showToast(`Loaded ${res.challenge.commander}!`, 'success');
      }
      renderFriendDuelModal(ctx);
    });

    body.querySelectorAll('.btn-duel-preset').forEach((btn) => {
      btn.addEventListener('click', () => {
        SoundFX.playUiLatch();
        const preset = (FRIEND_DUEL_PRESETS || []).find((p) => p.id === btn.dataset.duelPreset);
        if (!preset) return;
        _friendDuelState.decodedChallenge = buildPresetChallenge(preset);
        _friendDuelState.selectedWeatherId = preset.weatherId || 'clear';
        _friendDuelState.statusTone = 'ok';
        _friendDuelState.statusMessage = `✓ Loaded showcase: ${preset.name} (${preset.tag})!`;
        renderFriendDuelModal(ctx);
      });
    });

    body.querySelectorAll('.btn-duel-weather').forEach((btn) => {
      btn.addEventListener('click', () => {
        SoundFX.playUiLatch();
        _friendDuelState.selectedWeatherId = btn.dataset.duelWeather;
        renderFriendDuelModal(ctx);
      });
    });

    document.getElementById('btn-duel-launch')?.addEventListener('click', () => {
      if (!_friendDuelState.decodedChallenge) return;
      SoundFX.playUiFight();
      closeFriendDuelModal();
      if (typeof startFriendDuel === 'function') {
        startFriendDuel(_friendDuelState.decodedChallenge, _friendDuelState.selectedWeatherId);
      }
    });
  }

  // ------------------------------------------------------------------------
  // MILESTONE 11.5: ASCENSION CELEBRATION MODAL (2★–5★ STAR-UP)
  // ------------------------------------------------------------------------

  function closeAscensionModal() {
    const modal = document.getElementById('ascension-celebration-modal');
    if (modal) modal.classList.add('hidden');
  }

  function openAscensionModal(ctx, payload = {}) {
    const shell = document.getElementById('app-shell') || document.body;
    const { SoundFX, fmtNum } = ctx || {};
    const {
      creature,
      prevStars = 1,
      newStars = 2,
      beforeStats = null,
      afterStats = null,
      beforePower = 0,
      afterPower = 0,
    } = payload;
    if (!shell || !creature) return;

    let modal = document.getElementById('ascension-celebration-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'ascension-celebration-modal';
      modal.className = 'hidden';
      modal.addEventListener('click', (e) => {
        if (e.target === modal) {
          SoundFX?.playUiClose?.();
          closeAscensionModal();
        }
      });
      shell.appendChild(modal);
    }

    const el = ELEMENTS[creature.element] || ELEMENTS.light;
    const awake = CREATURE_AWAKENINGS?.[creature.id] || null;
    const unlockedPassive3 = newStars === 3 && awake?.passive3 ? awake.passive3 : null;
    const unlockedAwakened5 = newStars === 5 && awake?.awakened5 ? awake.awakened5 : null;
    const fallbackCall = `window.AetherReliquary.Data._fallbackSprite(this,'${creature.id}',${newStars},true)`;

    const renderStatRow = (label, icon, prevVal, nextVal) => {
      const p = Math.round(Number(prevVal || 0));
      const n = Math.round(Number(nextVal || 0));
      const diff = n - p;
      return `
        <div class="rq-well-recessed flex items-center justify-between px-2.5 py-1.5 rounded-xl text-[11px]">
          <span class="font-bold text-amber-100/80">${icon} ${label}</span>
          <span class="font-extrabold tabular-nums text-white">
            <span class="text-amber-100/55">${fmtNum ? fmtNum(p) : p}</span>
            <span class="text-amber-300 mx-1">→</span>
            <span>${fmtNum ? fmtNum(n) : n}</span>
            ${diff > 0 ? `<span class="ml-1.5 text-emerald-300">+${fmtNum ? fmtNum(diff) : diff}</span>` : ''}
          </span>
        </div>
      `;
    };

    const starString = (count) => '★'.repeat(Math.max(1, count));
    const milestoneHTML = unlockedAwakened5
      ? `
        <div class="rounded-xl p-3 border border-amber-300/80 bg-gradient-to-r from-amber-500/20 via-orange-500/15 to-amber-500/20 text-left space-y-1">
          <div class="text-[9.5px] font-black uppercase tracking-widest text-amber-200 inline-flex items-center gap-1">${renderUiIcon('crown', 'rq-icon-xs')} 5★ Awakened Ultimate Unlocked!</div>
          <div class="text-xs font-extrabold text-white">${unlockedAwakened5.name}</div>
          <div class="text-[11px] text-amber-100/90 leading-snug">${unlockedAwakened5.description}</div>
        </div>
      `
      : unlockedPassive3
        ? `
          <div class="rounded-xl p-3 border border-amber-300/75 bg-gradient-to-r from-amber-500/18 via-emerald-500/12 to-amber-500/18 text-left space-y-1">
            <div class="text-[9.5px] font-black uppercase tracking-widest text-amber-200">✦ 3★ Passive Unlocked!</div>
            <div class="text-xs font-extrabold text-white">${unlockedPassive3.name}</div>
            <div class="text-[11px] text-amber-100/90 leading-snug">${unlockedPassive3.description}</div>
          </div>
        `
        : `
          <div class="rq-well-recessed rounded-xl px-3 py-2 border border-amber-400/35 text-center text-[11px] font-bold text-amber-200 inline-flex items-center justify-center gap-1">
            ${renderUiIcon('xp', 'rq-icon-xs')} Level Cap Expanded +15 • Base Stat Multiplier Upgraded!
          </div>
        `;

    modal.innerHTML = `
      <div class="ascension-card text-center space-y-3" role="dialog" aria-modal="true" aria-label="Ascension Complete">
        <div class="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-amber-500/20 border border-amber-300/65 text-[9.5px] font-black uppercase tracking-widest text-amber-200">
          ★ ASCENSION COMPLETE ★
        </div>

        <div class="ascension-sprite-stage">
          <div class="ascension-halo"></div>
          <img src="${typeof NS.Data.getCreatureSpritePath === 'function' ? NS.Data.getCreatureSpritePath(creature.id) : `assets/sprites/${creature.id}.webp`}" alt="${creature.name}" draggable="false" class="relative z-10 w-full h-full object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.88)]" onerror="${fallbackCall}" />
        </div>

        <div class="space-y-0.5">
          <h3 class="font-display text-lg font-extrabold text-white tracking-wide inline-flex items-center justify-center gap-1.5">${renderElementIcon(creature.element, 'rq-icon-sm')} ${creature.name}</h3>
          <div class="flex items-center justify-center gap-2 text-sm font-black tracking-widest">
            <span class="text-slate-400">${starString(prevStars)}</span>
            <span class="text-amber-300">→</span>
            <span class="text-amber-300 drop-shadow-[0_0_10px_rgba(251,191,36,0.85)]">${starString(newStars)}</span>
          </div>
        </div>

        ${beforeStats && afterStats ? `
          <div class="grid grid-cols-1 gap-1.5 text-left">
            ${renderStatRow('Power', renderUiIcon('spark', 'rq-icon-xs text-amber-300'), beforePower, afterPower)}
            <div class="grid grid-cols-2 gap-1.5">
              ${renderStatRow('HP', renderUiIcon('stat_hp', 'rq-icon-xs text-emerald-300'), beforeStats.hp, afterStats.hp)}
              ${renderStatRow('ATK', renderUiIcon('stat_atk', 'rq-icon-xs text-rose-300'), beforeStats.atk, afterStats.atk)}
              ${renderStatRow('DEF', renderUiIcon('stat_def', 'rq-icon-xs text-sky-300'), beforeStats.def, afterStats.def)}
              ${renderStatRow('SPD', renderUiIcon('stat_spd', 'rq-icon-xs text-amber-200'), beforeStats.spd, afterStats.spd)}
            </div>
          </div>
        ` : ''}

        ${milestoneHTML}

        <button id="btn-close-ascension-modal" type="button" class="w-full py-2.5 rounded-xl btn-gold text-xs font-extrabold tracking-wider uppercase">
          Continue
        </button>
      </div>
    `;

    modal.classList.remove('hidden');
    document.getElementById('btn-close-ascension-modal')?.addEventListener('click', () => {
      SoundFX?.playUiClose?.();
      closeAscensionModal();
    });
  }

  // ------------------------------------------------------------------------
  // AETHER RELIC FORGE MODAL (MILESTONE 20)
  // ------------------------------------------------------------------------

  const _relicForgeState = {
    setId: 'vampiric',
    rarity: RARITY.EPIC,
    slot: 'random',
    lastForged: null,
    justForged: false,
    onForged: null,
  };

  const FORGE_SET_BONUS_LINES = Object.freeze({
    vampiric: Object.freeze(['+12% ATK', '18% Lifesteal']),
    surge:    Object.freeze(['+8% SPD', '+35 Start Rage']),
    aegis:    Object.freeze(['+12% HP', '16% Start Shield']),
    ruin:     Object.freeze(['+12% CDMG', '+15% vs Debuffed']),
    fury:     Object.freeze(['+20% ATK', '+6% CRIT']),
    bastion:  Object.freeze(['+25% DEF', '+10% HP']),
    zephyr:   Object.freeze(['+15% SPD', '+10% ATK']),
    vitality: Object.freeze(['+22% HP', '+10% DEF']),
  });

  function getForgeCardBonusLines(setDef) {
    if (!setDef) return ['', ''];
    const mapped = FORGE_SET_BONUS_LINES[setDef.id];
    if (mapped) return mapped;
    const raw = String(setDef.bonusLabel || '');
    const parts = raw.split(/\s*[•&]\s*/).filter(Boolean);
    return parts.length >= 2 ? [parts[0], parts.slice(1).join(' ')] : [raw, ''];
  }

  function triggerRelicForgeAnvilFx() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const shell = document.querySelector('#relic-forge-modal .forge-modal-shell');
    if (!shell) return;
    shell.querySelectorAll(':scope > .forge-anvil-fx').forEach((n) => n.remove());

    const fx = document.createElement('div');
    fx.className = 'forge-anvil-fx';
    fx.setAttribute('aria-hidden', 'true');
    const sparks = [
      { dx: -68, dy: -46, d: 0, s: 1.0 },
      { dx: -44, dy: -66, d: 35, s: 0.9 },
      { dx: -16, dy: -74, d: 20, s: 1.1 },
      { dx: 18,  dy: -72, d: 15, s: 1.05 },
      { dx: 48,  dy: -62, d: 40, s: 0.95 },
      { dx: 72,  dy: -40, d: 10, s: 1.0 },
      { dx: -76, dy: -16, d: 45, s: 0.85 },
      { dx: 78,  dy: -14, d: 30, s: 0.85 },
      { dx: -34, dy: 28,  d: 50, s: 0.75 },
      { dx: 36,  dy: 26,  d: 25, s: 0.8 },
    ];
    const sparkNodes = sparks.map((sp) =>
      `<span class="forge-ember-spark" style="--spark-x:${sp.dx}px;--spark-y:${sp.dy}px;--spark-delay:${sp.d}ms;--spark-scale:${sp.s};"></span>`
    ).join('');
    fx.innerHTML = `
      <div class="forge-anvil-flash"></div>
      <div class="forge-ember-burst">
        <svg viewBox="0 0 120 120" class="forge-anvil-ring-svg" focusable="false">
          <circle cx="60" cy="60" r="34" fill="none" stroke="#f6d88b" stroke-width="3" stroke-dasharray="14 8" />
        </svg>
        ${sparkNodes}
      </div>
    `;
    shell.appendChild(fx);
    setTimeout(() => fx.remove(), 700);
  }

  function openRelicForgeModal(ctx, options = {}) {
    if (options.setId && RELIC_SETS[options.setId]) _relicForgeState.setId = options.setId;
    if (options.rarity === RARITY.EPIC || options.rarity === RARITY.MYTHIC) _relicForgeState.rarity = options.rarity;
    if (options.slot && (options.slot === 'random' || RELIC_SLOTS[options.slot])) _relicForgeState.slot = options.slot;
    _relicForgeState.lastForged = null;
    _relicForgeState.justForged = false;
    _relicForgeState.onForged = typeof options.onForged === 'function' ? options.onForged : null;
    _relicForgeState.closeExplainPopover = typeof ctx?.closeExplainPopover === 'function' ? ctx.closeExplainPopover : null;
    ctx?.closeExplainPopover?.();
    document.getElementById('relic-forge-modal')?.classList.remove('hidden');
    renderRelicForgeModal(ctx);
    ctx?.maybeShowModeIntro?.('forge', {
      anchorEl: document.querySelector('#relic-forge-modal .forge-modal-shell'),
      align: 'modal-top',
    });
  }

  function closeRelicForgeModal() {
    _relicForgeState.closeExplainPopover?.();
    document.getElementById('relic-forge-modal')?.classList.add('hidden');
  }

  function renderRelicForgeModal(ctx) {
    const body = document.getElementById('relic-forge-modal-body');
    if (!body || !ctx) return;

    const { economy, SoundFX, fmtNum, showToast } = ctx;
    const dust = Math.max(0, Math.floor(Number(economy.state.relicDust || 0)));
    const gold = Math.max(0, Math.floor(Number(economy.state.currencies.gold || 0)));
    const selectedSet = RELIC_SETS[_relicForgeState.setId] || RELIC_SETS.vampiric;
    const targetedSlot = _relicForgeState.slot !== 'random' && Boolean(RELIC_SLOTS[_relicForgeState.slot]);
    const recipe = economy.getRelicForgeRecipe(_relicForgeState.rarity, targetedSlot);
    const canAffordDust = dust >= recipe.dust;
    const canAffordGold = gold >= recipe.gold;
    const canForge = canAffordDust && canAffordGold;

    const allSets = Object.values(RELIC_SETS);
    const orderedSets = [
      ...allSets.filter((s) => s.isMechanical),
      ...allSets.filter((s) => !s.isMechanical),
    ];

    const isFreshForge = Boolean(_relicForgeState.justForged);
    _relicForgeState.justForged = false;

    const renderSetCards = (sets) => sets.map((s) => {
      const isSelected = s.id === selectedSet.id;
      const [bonusLine1, bonusLine2] = getForgeCardBonusLines(s);
      return `
        <button type="button" data-forge-set="${s.id}" class="forge-set-card ${isSelected ? 'is-selected' : ''}" title="${s.name} — ${s.bonusLabel}${s.mechanicalLabel ? ` (${s.mechanicalLabel})` : ''}">
          ${s.isMechanical ? '<span class="forge-set-tag">TRAIT</span>' : ''}
          ${renderRelicSetEmblemHTML(s.id, 'relic-emblem-md')}
          <div class="forge-set-name text-[10.5px] font-extrabold text-amber-100 leading-tight truncate max-w-full">${s.name}</div>
          <div class="forge-set-bonus">
            <span class="forge-bonus-line">${bonusLine1}</span>
            ${bonusLine2 ? `<span class="forge-bonus-line forge-bonus-line-sub">${bonusLine2}</span>` : ''}
          </div>
        </button>
      `;
    }).join('');

    const slotOptions = [
      { id: 'random', label: 'Random', icon: renderUiIcon('dice', 'rq-icon-xs'), sub: 'Low Cost' },
      ...RELIC_SLOT_ORDER.map((sid) => ({
        id: sid,
        label: RELIC_SLOTS[sid].name,
        icon: renderIconGlyph(RELIC_SLOTS[sid].icon, 'rq-icon-xs'),
        sub: RELIC_SLOTS[sid].statLabel,
      })),
    ];

    const unusedRares = economy.getSalvageableUnusedRares();
    const epicRecipe = economy.getRelicForgeRecipe(RARITY.EPIC, targetedSlot);
    const mythicRecipe = economy.getRelicForgeRecipe(RARITY.MYTHIC, targetedSlot);

    let lastForgedHTML = '';
    if (_relicForgeState.lastForged) {
      const lf = _relicForgeState.lastForged;
      const lfMain = getRelicMainStat(lf);
      const lfSubs = getRelicSubstats(lf);
      const lfStyle = RARITY_STYLES[lf.rarity] || RARITY_STYLES[RARITY.EPIC];
      const lfName = getRelicName(lf.setId, lf.slot);
      const lfSubSummary = lfSubs.map((s) => s.formatted).join(' • ');
      lastForgedHTML = `
        <div class="forge-result-pop forge-last-forged-strip${isFreshForge ? ' is-fresh-forge' : ''}">
          <div class="flex items-center gap-2 min-w-0">
            ${renderRelicSetEmblemHTML(lf.setId, 'relic-emblem-sm')}
            <div class="min-w-0">
              <div class="flex items-center gap-1.5 min-w-0">
                <span class="text-[10.5px] font-extrabold ${lfStyle.text} truncate">${lfName}</span>
                <span class="text-[9px] font-extrabold text-amber-200 shrink-0">+${fmtNum(lfMain.value)} ${lfMain.label}</span>
              </div>
              <div class="text-[9px] text-amber-100/70 truncate">${lfSubSummary || 'Added to Relic Vault'}</div>
            </div>
          </div>
          <span class="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/45 text-[8.5px] font-extrabold text-emerald-200 shrink-0">Vault ✓</span>
        </div>
      `;
    }

    const forgeBtnLabel = canForge
      ? `${renderUiIcon('relic', 'rq-icon-sm')} Forge ${_relicForgeState.rarity} ${selectedSet.name}${targetedSlot ? ` ${RELIC_SLOTS[_relicForgeState.slot].name}` : ''} • ${renderUiIcon('dust', 'rq-icon-xs')}${fmtNum(recipe.dust)} • ${renderUiIcon('gold', 'rq-icon-xs')}${fmtNum(recipe.gold)}`
      : !canAffordDust
        ? `Need ${renderUiIcon('dust', 'rq-icon-xs text-amber-300')}${fmtNum(recipe.dust - dust)} More Dust`
        : `Need ${renderUiIcon('gold', 'rq-icon-xs text-amber-300')}${fmtNum(recipe.gold - gold)} More Gold`;

    body.innerHTML = `
      <div class="forge-layout-grid">
        <!-- Left Column (~54%): Resource Bar + All 8 Relic Sets (4x2 Grid) -->
        <div class="forge-col-left">
          <div class="rq-well-recessed forge-resource-bar">
            <div class="flex items-center gap-2.5 min-w-0">
              <div class="flex items-center gap-1 shrink-0">
                <span class="text-amber-300">${renderUiIcon('dust', 'rq-icon-sm')}</span>
                <span id="forge-dust-balance" class="text-xs font-extrabold text-amber-200 tabular-nums">${fmtNum(dust)}</span>
                <span class="text-[9px] font-bold uppercase text-amber-100/55">Dust</span>
              </div>
              <span class="h-3.5 w-px bg-amber-500/25 shrink-0"></span>
              <div class="flex items-center gap-1 shrink-0">
                <span class="text-amber-300">${renderUiIcon('gold', 'rq-icon-sm')}</span>
                <span id="forge-gold-balance" class="text-xs font-extrabold text-amber-300 tabular-nums">${fmtNum(gold)}</span>
              </div>
            </div>
            ${unusedRares.count > 0 ? `
              <button id="btn-forge-salvage-rares" type="button" class="rq-btn-bronze px-2 py-1 rounded-md text-[9.5px] font-extrabold inline-flex items-center gap-1 shrink-0" title="Salvage ${unusedRares.count} unequipped Rare +0 Relics for +${fmtNum(unusedRares.totalDust)} Dust & +${fmtNum(unusedRares.totalGold)} Gold">
                ${renderUiIcon('salvage', 'rq-icon-xs text-amber-300')} Salvage ${unusedRares.count} (+${fmtNum(unusedRares.totalDust)})
              </button>
            ` : `
              <span class="text-[9.5px] text-amber-100/55 truncate">8 Relic Sets</span>
            `}
          </div>

          <div class="forge-set-grid">
            ${renderSetCards(orderedSets)}
          </div>
        </div>

        <!-- Right Column (~46%): Selected Set Summary + Rarity + Target Slot + Forge CTA -->
        <div class="forge-col-right">
          <div class="rq-well-recessed forge-selected-panel">
            <div class="forge-selected-header">
              ${renderRelicSetEmblemHTML(selectedSet.id, 'relic-emblem-lg')}
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="text-xs font-extrabold text-amber-50 truncate">${selectedSet.name} Set</span>
                  <span class="px-1.5 py-0.5 rounded border text-[8.5px] font-extrabold ${selectedSet.badgeClass}">
                    ${selectedSet.isMechanical ? '2pc Trait' : '2pc Stat'}
                  </span>
                </div>
                <div class="forge-selected-primary text-[10.5px] font-bold text-amber-200 leading-tight mt-0.5 truncate">${selectedSet.bonusLabel}</div>
                <div class="forge-selected-desc ${selectedSet.isMechanical ? 'text-amber-100/75' : 'text-amber-100/50'}">${selectedSet.mechanicalLabel || 'Classic 2pc stat bonus'}</div>
              </div>
            </div>

            <div class="forge-rarity-grid">
              <button type="button" data-forge-rarity="${RARITY.EPIC}" class="forge-option-btn rq-tab-forged ${_relicForgeState.rarity === RARITY.EPIC ? 'is-active' : ''}">
                <div class="inline-flex items-center justify-center gap-1 text-amber-100">${renderUiIcon('gem', 'rq-icon-xs text-purple-300')} EPIC <span class="opacity-70 font-bold">(2 Bonus)</span></div>
                <div class="text-[9px] opacity-85 mt-0.5 inline-flex items-center justify-center gap-1">${renderUiIcon('dust', 'rq-icon-xs text-amber-300')}${fmtNum(epicRecipe.dust)} • ${renderUiIcon('gold', 'rq-icon-xs text-amber-300')}${fmtNum(epicRecipe.gold)}</div>
              </button>
              <button type="button" data-forge-rarity="${RARITY.MYTHIC}" class="forge-option-btn rq-tab-forged ${_relicForgeState.rarity === RARITY.MYTHIC ? 'is-active' : ''}">
                <div class="inline-flex items-center justify-center gap-1 text-amber-100">${renderUiIcon('crown', 'rq-icon-xs text-amber-300')} MYTHIC <span class="opacity-70 font-bold">(3 Bonus)</span></div>
                <div class="text-[9px] opacity-85 mt-0.5 inline-flex items-center justify-center gap-1">${renderUiIcon('dust', 'rq-icon-xs text-amber-300')}${fmtNum(mythicRecipe.dust)} • ${renderUiIcon('gold', 'rq-icon-xs text-amber-300')}${fmtNum(mythicRecipe.gold)}</div>
              </button>
            </div>

            <div class="space-y-1">
              <div class="text-[9px] font-extrabold uppercase tracking-wider text-amber-200/75">Target Slot</div>
              <div class="forge-slot-grid">
                ${slotOptions.map((opt) => `
                  <button type="button" data-forge-slot="${opt.id}" class="forge-option-btn rq-tab-forged ${_relicForgeState.slot === opt.id ? 'is-active' : ''}" title="${opt.label} (${opt.sub})">
                    <div class="inline-flex items-center justify-center gap-0.5 max-w-full truncate">${opt.icon}<span class="truncate">${opt.label}</span></div>
                    <div class="text-[8px] opacity-75 truncate">${opt.sub}</div>
                  </button>
                `).join('')}
              </div>
            </div>
          </div>

          ${lastForgedHTML}

          <button id="btn-execute-relic-forge" type="button" class="w-full py-2 rounded-xl text-xs font-extrabold transition inline-flex items-center justify-center gap-1 shrink-0 ${
            canForge ? 'rq-btn-forged-gold btn-cta-sheen' : 'rq-btn-disabled'
          }" ${canForge ? '' : 'disabled'}>
            ${forgeBtnLabel}
          </button>
        </div>
      </div>
    `;

    body.querySelectorAll('[data-forge-set]').forEach((btn) => {
      btn.addEventListener('click', () => {
        SoundFX.playUiLatch();
        _relicForgeState.setId = btn.dataset.forgeSet;
        renderRelicForgeModal(ctx);
      });
    });

    body.querySelectorAll('[data-forge-rarity]').forEach((btn) => {
      btn.addEventListener('click', () => {
        SoundFX.playUiLatch();
        _relicForgeState.rarity = btn.dataset.forgeRarity;
        renderRelicForgeModal(ctx);
      });
    });

    body.querySelectorAll('[data-forge-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        SoundFX.playUiLatch();
        _relicForgeState.slot = btn.dataset.forgeSlot;
        renderRelicForgeModal(ctx);
      });
    });

    body.querySelector('#btn-forge-salvage-rares')?.addEventListener('click', () => {
      const sRes = economy.salvageUnusedRares();
      if (sRes.ok) {
        SoundFX.levelUp();
        showToast(`Salvaged ${sRes.count} Rare +0 for +${fmtNum(sRes.dustEarned)} Dust & +${fmtNum(sRes.goldEarned)} Gold!`, 'success');
        if (_relicForgeState.onForged) _relicForgeState.onForged();
        renderRelicForgeModal(ctx);
      }
    });

    body.querySelector('#btn-execute-relic-forge')?.addEventListener('click', () => {
      const res = economy.forgeRelic({
        setId: _relicForgeState.setId,
        rarity: _relicForgeState.rarity,
        slot: targetedSlot ? _relicForgeState.slot : null,
      });
      if (res.ok && res.relic) {
        SoundFX.victory();
        _relicForgeState.lastForged = res.relic;
        _relicForgeState.justForged = true;
        showToast(`Forged ${res.relic.rarity} ${getRelicName(res.relic.setId, res.relic.slot)}!`, 'success');
        if (_relicForgeState.onForged) _relicForgeState.onForged();
        renderRelicForgeModal(ctx);
      } else {
        SoundFX.click();
        showToast(res.error === 'INSUFFICIENT_DUST' ? 'Not enough Relic Dust!' : 'Not enough Gold!', 'warn');
      }
    });

    if (isFreshForge) {
      triggerRelicForgeAnvilFx();
    }
  }

  NS.ModesUI = {
    estimateEnemySquadPower,
    renderSpireView,
    openSpireBuffModal,
    closeSpireBuffModal,
    renderArenaView,
    openArenaShopModal,
    closeArenaShopModal,
    renderWishlistPanel,
    openCodexModal,
    closeCodexModal,
    renderCodexModal,
    openCardFlipModal,
    closeCardFlipModal,
    renderIdleChestCardHTML,
    openBalanceLabModal,
    closeBalanceLabModal,
    renderWorldBossView,
    openFriendDuelModal,
    closeFriendDuelModal,
    openAscensionModal,
    closeAscensionModal,
    openRelicForgeModal,
    closeRelicForgeModal,
    renderRelicForgeModal,
  };
})();
