(() => {
  'use strict';

  const NS = (window.AetherReliquary = window.AetherReliquary || {});
  const {
    ELEMENTS,
    ELEMENT_MATRIX,
    getElementMultiplier,
    STAR_MULTIPLIERS,
    RARITY,
    RARITY_STYLES,
    CREATURES,
    CREATURE_MAP,
    getCreatureSpritePath,
    renderCreatureSVG,
    CAMPAIGN_STAGES,
    RELIC_SLOT_ORDER,
    RELIC_SLOTS,
    RELIC_SETS,
    RELIC_CONFIG,
    getRelicName,
    getRelicMainStat,
    getRelicSubstats,
    getRelicSalvageValue,
    getRelicSalvageDust,
    renderRelicSetEmblemHTML,
    renderUiIcon,
    renderElementIcon,
    renderIconGlyph,
    getFieldWeatherByChapter,
    getFieldWeatherById,
    SPIRE_FLOORS,
    ARENA_OPPONENTS,
    CREATURE_AWAKENINGS,
    WORLD_BOSS_CONFIG,
    NIGHTMARE_CAMPAIGN_STAGES,
    getNightmareWeatherByChapter,
    DUO_PACTS,
    getActiveDuoPacts,
  } = NS.Data;
  const ModesUI = NS.ModesUI;
  const CampaignMap = NS.CampaignMap;
  const BattleVfx = NS.BattleVfx;
  const SoundFX = NS.SoundFX;
  const BgmPlayer = NS.BgmPlayer;
  const {
    RAGE_CONFIG,
    TARGET_TYPES,
    STATUS_TYPES,
    getUnitMaxRage,
    getEffectiveStat,
    BattleSession,
    buildCombatBlueprint,
  } = NS.BattleEngine;
  const {
    ECONOMY_CONFIG,
    EconomyManager,
  } = NS.Economy;

  // Audio engines (SoundFX & BgmPlayer) are provided by js/soundFx.js.

  // ========================================================================
  // APPLICATION STATE & CONTROLLERS
  // ========================================================================

  const ELEM_QUICKREF_STORAGE_KEY = 'aether_reliquary_elem_ref_dismissed_v1';
  const BATTLE_PREFS_STORAGE_KEY = 'aether_reliquary_battle_prefs_v1';

  const readElemQuickRefDismissed = () => {
    try {
      return localStorage.getItem(ELEM_QUICKREF_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  };

  const readBattlePrefs = () => {
    try {
      const raw = localStorage.getItem(BATTLE_PREFS_STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  };

  const saveBattlePrefs = () => {
    try {
      localStorage.setItem(
        BATTLE_PREFS_STORAGE_KEY,
        JSON.stringify({
          speedMult: AppState.speedMult,
          autoMode: AppState.autoMode,
          sfxEnabled: Boolean(SoundFX.enabled),
          sfxVolume: Math.round(SoundFX.volume * 100) / 100,
          musicEnabled: Boolean(BgmPlayer.enabled),
          musicVolume: Math.round(BgmPlayer.volume * 100) / 100,
        })
      );
    } catch {}
  };

  const savedBattlePrefs = readBattlePrefs();
  if (typeof savedBattlePrefs.sfxEnabled === 'boolean') {
    SoundFX.enabled = savedBattlePrefs.sfxEnabled;
  }
  if (typeof savedBattlePrefs.sfxVolume === 'number' && Number.isFinite(savedBattlePrefs.sfxVolume)) {
    SoundFX.setVolume(savedBattlePrefs.sfxVolume);
  }
  if (typeof savedBattlePrefs.musicEnabled === 'boolean') {
    BgmPlayer.enabled = savedBattlePrefs.musicEnabled;
  }
  if (typeof savedBattlePrefs.musicVolume === 'number' && Number.isFinite(savedBattlePrefs.musicVolume)) {
    BgmPlayer.volume = Math.max(0, Math.min(1, savedBattlePrefs.musicVolume));
  }
  const initialSpeedMult = [1, 2, 3].includes(Number(savedBattlePrefs.speedMult))
    ? Number(savedBattlePrefs.speedMult)
    : 1;
  const initialAutoMode = ['semi', 'auto', 'manual'].includes(savedBattlePrefs.autoMode)
    ? savedBattlePrefs.autoMode
    : 'semi';

  const economy = new EconomyManager({ catalog: CREATURES });

  const AppState = {
    activeTab: 'campaign',
    viewportScale: 1,
    selectedStageIndex: Math.min(economy.state.campaign.highestUnlockedIndex, CAMPAIGN_STAGES.length - 1),
    elemQuickRefDismissed: readElemQuickRefDismissed(),
    // Battle runtime
    battleSession: null,
    battleStatus: 'IDLE', // 'IDLE' | 'RUNNING' | 'WAITING_INPUT' | 'ENDED'
    battleRunToken: 0,
    realmEntryToken: 0,
    realmEntryActive: false,
    autoMode: initialAutoMode, // 'semi' (Tap-to-Ult) | 'auto' | 'manual'
    autoBattle: initialAutoMode !== 'manual',
    ultComboQueue: [], // Player unit IDs tapped in combo order
    lastKnownSquadPower: economy.getSquadPower(),
    pwrDeltaState: null,
    speedMult: initialSpeedMult,
    selectedEnemyTargetId: null,
    hoveredEnemyId: null,
    inspectingBattleUnitId: null,
    resultStatsTab: 'damage',
    resultStatsExpanded: false,
    battleLogEntries: [],
    battleLogOpen: false,
    // Squad runtime
    selectedFormationSlot: null,
    rosterFilter: 'all',
    inspectingCreatureId: null,
    squadInspectorTab: 'overview', // 'overview' | 'upgrade' | 'relics'
    selectedRelicSlot: null,
    confirmingUnitReset: false,
    swappingCultivation: false,
    // Utility drawer runtime
    utilityDrawerOpen: false,
    // Sweep & Dailies runtime
    lastSweptStageId: null,
    lastDailyBonusRelic: null,
    // Realms & Battle Mode runtime
    realmsSubTab: 'campaign', // 'campaign' | 'spire' | 'worldboss' | 'arena'
    campaignDifficulty: 'normal', // 'normal' | 'nightmare'
    selectedNightmareIndex: Math.min(
      economy.state.nightmare?.highestUnlockedIndex || 0,
      Math.max(0, (NIGHTMARE_CAMPAIGN_STAGES?.length || 1) - 1)
    ),
    battleContext: {
      mode: 'campaign', // 'campaign' | 'nightmare' | 'spire' | 'worldboss' | 'arena' | 'friend_duel'
      returnSubTab: 'campaign',
      stageIndex: 0,
      spireFloor: null,
      arenaOpponentId: null,
      duelChallenge: null,
      duelWeatherId: 'clear',
      bossMeta: null,
      hasResolveBuff: false,
    },
    // Summon runtime
    summonBannerTab: 'standard', // 'standard' | 'apex'
    summonDetailTab: 'wishlist', // 'wishlist' | 'milestones' | 'history'
    revealSkipped: false,
    lastSummonCount: 10,
    // Combat Juice preference
    hapticsEnabled: true,
    // Animated Campaign Map active chapter tab (1..4)
    campaignMapChapter: 1,
    // Phase 1 session-only UX toggles (never persisted to save schema)
    nextGoalDismissed: false,
    campBossPassiveExpanded: false,
    sanctuaryMoreExpanded: false,
    // Living Title Screen (once per page load / session)
    titleDismissed: false,
    titleDismissing: false,
  };

  if (SoundFX && typeof SoundFX.setSpeedStateProvider === 'function') {
    SoundFX.setSpeedStateProvider(() => AppState.activeTab === 'battle' && Number(AppState.speedMult) >= 2);
  }

  // ========================================================================
  // UI HELPERS (Toasts, Formatting, Delays)
  // ========================================================================

  const $ = (id) => document.getElementById(id);

  function fmtNum(n) {
    if (n >= 100000) return `${(n / 1000).toFixed(1)}k`;
    return Math.floor(n).toLocaleString();
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms / AppState.speedMult));
  }

  function triggerHaptic(ms = 25) {
    try {
      if (AppState.hapticsEnabled !== false && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(ms);
      }
    } catch {}
  }

  BattleVfx.init({
    getState: () => AppState,
    setSelectedEnemyTargetId: (unitId) => { AppState.selectedEnemyTargetId = unitId; },
    SoundFX,
    sleep,
    fmtNum,
    triggerHaptic,
    setBattleTicker,
    appendBattleLog,
    refreshAllUnitVisuals,
    renderTurnOrderBar,
    renderBattleArenaFull,
    syncWorldBossFlankSlots,
  });

  const {
    resetPopupStagger,
    ensureBattleVfxLayer,
    cacheBattleSlotCoords,
    invalidateSlotCoordCache,
    triggerArenaShake,
    showBossIntroBanner,
    animateEvents,
  } = BattleVfx;

  function showToast(message, tone = 'info') {
    const container = $('toast-container');
    const tones = {
      info: 'rq-toast-info',
      success: 'rq-toast-success',
      warn: 'rq-toast-warn',
      error: 'rq-toast-error',
    };
    const el = document.createElement('div');
    el.className = `rq-toast px-3.5 py-2 rounded-xl border text-xs font-bold shadow-xl transition-all duration-300 opacity-0 translate-y-[-6px] ${tones[tone] || tones.info}`;
    el.textContent = message;
    container.appendChild(el);
    requestAnimationFrame(() => {
      el.classList.remove('opacity-0', 'translate-y-[-6px]');
    });
    setTimeout(() => {
      el.classList.add('opacity-0', 'translate-y-[-8px]');
      setTimeout(() => el.remove(), 260);
    }, 2100);
  }

  function setUtilityDrawerOpen(open) {
    AppState.utilityDrawerOpen = Boolean(open);
    $('utility-drawer')?.classList.toggle('hidden', !AppState.utilityDrawerOpen);
    $('utility-drawer-backdrop')?.classList.toggle('hidden', !AppState.utilityDrawerOpen);
    if (AppState.utilityDrawerOpen) {
      closeExplainPopover();
      renderUtilityDrawerSummary();
    }
  }

  function renderUtilityDrawerSummary() {
    const dustPill = $('utility-relic-dust-pill');
    if (dustPill) {
      const dustVal = Math.max(0, Math.floor(Number(economy.state.relicDust || 0)));
      dustPill.innerHTML = `${renderUiIcon('dust', 'rq-icon-xs text-amber-300')} ${fmtNum(dustVal)} Dust`;
    }
    const container = $('utility-red-dot-summary');
    if (!container) return;
    const dots = economy.getRedDots();
    const items = [];

    if (dots.checkIn) {
      items.push({ action: 'dailies', icon: 'calendar', label: '7-Day Check-In reward ready', tone: 'amber' });
    }
    if (dots.freeDailySummon) {
      items.push({ action: 'free_summon', icon: 'star', label: 'Free Daily Standard Summon ready', tone: 'amber' });
    }
    if (dots.dailiesCount > (dots.checkIn ? 1 : 0)) {
      const missionReadyCount = dots.dailiesCount - (dots.checkIn ? 1 : 0);
      items.push({ action: 'dailies', icon: 'missions', label: `${missionReadyCount} Daily Mission${missionReadyCount > 1 ? 's' : ''} ready`, tone: 'amber' });
    }
    if (dots.codex) {
      items.push({ action: 'codex', icon: 'codex', label: 'Reliquary Codex reward ready', tone: 'purple' });
    }
    if (dots.summon && !dots.freeDailySummon) {
      items.push({ action: 'summon', icon: 'star', label: 'Summon pull or milestone ready', tone: 'sky' });
    }
    if (dots.squad) {
      items.push({ action: 'squad', icon: 'shield', label: 'Guardian Star-Up or Relic slot open', tone: 'emerald' });
    }
    if (dots.chapterChestsCount > 0) {
      items.push({ action: 'campaign', icon: 'chest', label: `${dots.chapterChestsCount} Chapter Star Chest${dots.chapterChestsCount > 1 ? 's' : ''} ready`, tone: 'amber' });
    }
    if (dots.worldBoss) {
      items.push({ action: 'worldboss', icon: 'dragon', label: 'World Boss trial or chest ready', tone: 'amber' });
    }
    if (dots.spire) {
      items.push({ action: 'spire', icon: 'spire', label: 'Aether Spire blessing or reset ready', tone: 'purple' });
    }
    if (dots.arena) {
      items.push({ action: 'arena', icon: 'swords', label: 'Arena Rank Chest ready to claim', tone: 'amber' });
    }

    if (items.length === 0) {
      container.innerHTML = `<div class="text-[11px] text-amber-100/55">All claimable rewards collected.</div>`;
      return;
    }

    container.innerHTML = items.map((it) => `
      <button type="button" data-utility-jump="${it.action}" class="btn-utility-jump utility-jump-row w-full px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 text-left transition">
        <span class="text-[11px] font-bold text-amber-50 truncate inline-flex items-center gap-1.5">${renderUiIcon(it.icon, 'rq-icon-sm text-amber-300')} <span class="truncate">${it.label}</span></span>
        <span class="text-[10px] font-extrabold text-amber-300 shrink-0">Go →</span>
      </button>
    `).join('');

    container.querySelectorAll('.btn-utility-jump').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.utilityJump;
        setUtilityDrawerOpen(false);
        if (act === 'dailies') {
          SoundFX.playUiTab();
          openDailiesModal();
        } else if (act === 'codex') {
          SoundFX.playUiTab();
          ModesUI?.openCodexModal(getModesUiContext());
        } else if (act === 'free_summon') {
          SoundFX.playUiTab();
          AppState.summonBannerTab = 'standard';
          switchTab('summon');
        } else if (act === 'summon') {
          SoundFX.playUiTab();
          switchTab('summon');
        } else if (act === 'squad') {
          switchTab('squad');
        } else if (act === 'campaign' || act === 'worldboss' || act === 'spire' || act === 'arena') {
          switchTab('campaign');
          switchRealmsSubTab(act);
        }
      });
    });
  }

  function flashPowerDelta(prevPwr, nextPwr) {
    if (!Number.isFinite(prevPwr) || !Number.isFinite(nextPwr) || prevPwr <= 0 || prevPwr === nextPwr) return;
    if (AppState.activeTab === 'battle') return;
    const shell = $('app-shell');
    if (!shell) return;

    const prevState = AppState.pwrDeltaState;
    const basePwr = prevState ? prevState.startPwr : prevPwr;
    if (prevState?.timer) clearTimeout(prevState.timer);

    const delta = nextPwr - basePwr;
    if (delta === 0) {
      $('pwr-delta-pill')?.remove();
      AppState.pwrDeltaState = null;
      return;
    }

    $('pwr-delta-pill')?.remove();
    const pill = document.createElement('div');
    pill.id = 'pwr-delta-pill';
    pill.className = delta > 0 ? 'is-positive' : 'is-negative';
    const arrow = delta > 0 ? '▲' : '▼';
    const sign = delta > 0 ? '+' : '';
    pill.innerHTML = `
      ${renderUiIcon('spark', 'rq-icon-sm text-amber-300')}
      <span>PWR ${fmtNum(basePwr)} → ${fmtNum(nextPwr)}</span>
      <span class="pwr-delta-val">${arrow} ${sign}${fmtNum(delta)}</span>
    `;
    shell.appendChild(pill);

    const timer = setTimeout(() => {
      if (pill.parentElement) pill.remove();
      if (AppState.pwrDeltaState?.timer === timer) {
        AppState.pwrDeltaState = null;
      }
    }, 1580);
    AppState.pwrDeltaState = { startPwr: basePwr, timer };
  }

  function updateHeaderAndBadges() {
    const { gold, xp, gems } = economy.state.currencies;
    $('res-gold').textContent = fmtNum(gold);
    $('res-xp').textContent = fmtNum(xp);
    $('res-gems').textContent = fmtNum(gems);
    const nextPower = economy.getSquadPower();
    $('header-power').textContent = `PWR ${fmtNum(nextPower)}`;
    if (nextPower !== AppState.lastKnownSquadPower) {
      const prevPower = AppState.lastKnownSquadPower;
      AppState.lastKnownSquadPower = nextPower;
      flashPowerDelta(prevPower, nextPower);
    }

    const dots = economy.getRedDots();
    $('badge-squad')?.classList.toggle('hidden', !dots.squad);
    $('badge-summon')?.classList.toggle('hidden', !dots.summon);
    $('badge-campaign')?.classList.toggle('hidden', !dots.campaign);
    $('badge-sub-spire')?.classList.toggle('hidden', !dots.spire);
    $('badge-sub-boss')?.classList.toggle('hidden', !dots.worldBoss);
    $('badge-sub-arena')?.classList.toggle('hidden', !dots.arena);
    $('badge-codex')?.classList.toggle('hidden', !dots.codex);
    $('badge-dailies')?.classList.toggle('hidden', !dots.dailies);

    const unlocks = economy.getModeUnlocks ? economy.getModeUnlocks() : { forge: true, requirements: {} };
    const forgeUnlocked = Boolean(unlocks.forge);
    const forgeReq = unlocks.requirements?.forge || '2-1';
    const minForgeRecipe = economy.getRelicForgeRecipe
      ? economy.getRelicForgeRecipe(RARITY.EPIC, false)
      : { dust: 60, gold: 450 };
    const relicDustVal = Math.max(0, Math.floor(Number(economy.state.relicDust || 0)));
    const canForgeRelic = forgeUnlocked && relicDustVal >= (minForgeRecipe?.dust || 60) && gold >= (minForgeRecipe?.gold || 450);
    $('badge-forge')?.classList.toggle('hidden', !canForgeRelic);
    const navForgeBtn = $('nav-btn-forge');
    if (navForgeBtn) {
      navForgeBtn.classList.toggle('is-mode-locked', !forgeUnlocked);
      navForgeBtn.setAttribute('aria-disabled', forgeUnlocked ? 'false' : 'true');
      navForgeBtn.title = !forgeUnlocked
        ? `Clear Stage ${forgeReq} to unlock Relic Forge`
        : canForgeRelic
          ? `Aether Relic Forge (${fmtNum(relicDustVal)} Dust — Ready to Forge!)`
          : `Aether Relic Forge (${fmtNum(relicDustVal)} / ${minForgeRecipe?.dust || 60} Dust)`;
      let lockPip = navForgeBtn.querySelector('.nav-forge-lock-pip');
      if (!forgeUnlocked) {
        if (!lockPip) {
          lockPip = document.createElement('span');
          lockPip.className = 'nav-forge-lock-pip';
          lockPip.setAttribute('aria-hidden', 'true');
          lockPip.innerHTML = renderUiIcon('lock', 'rq-icon-xs');
          navForgeBtn.appendChild(lockPip);
        }
      } else if (lockPip) {
        lockPip.remove();
      }
    }
    const drawerForgeBtn = $('btn-open-relic-forge');
    if (drawerForgeBtn) {
      drawerForgeBtn.classList.toggle('is-mode-locked', !forgeUnlocked);
      drawerForgeBtn.setAttribute('aria-disabled', forgeUnlocked ? 'false' : 'true');
      drawerForgeBtn.title = forgeUnlocked
        ? 'Aether Relic Forge'
        : `Clear Stage ${forgeReq} to unlock Relic Forge`;
    }

    const ftue = economy.getFtueStatus();
    const utilityAlertCount =
      (dots.dailiesCount || 0) +
      (dots.codex ? 1 : 0) +
      (ftue.visible && ftue.readyToGraduate ? 1 : 0);
    const utilBadge = $('badge-utility-summary');
    if (utilBadge) {
      utilBadge.textContent = utilityAlertCount > 9 ? '9+' : String(utilityAlertCount);
      utilBadge.classList.toggle('hidden', utilityAlertCount <= 0);
    }

    const dailiesBtn = $('btn-open-dailies');
    if (dailiesBtn) {
      dailiesBtn.title = dots.dailiesCount > 0
        ? `Daily Missions (${dots.dailiesCount} ready to claim!)`
        : 'Daily Missions';
    }
    renderHubNextGoalBar();
    renderFtueBanner();
    renderUtilityDrawerSummary();
    syncRealmsSubTabLocks();
  }

  // ========================================================================
  // REUSABLE TAP-TO-EXPLAIN POPOVER & FIRST-VISIT MODE INTRO CARDS (v1.9.5)
  // ========================================================================

  const EXPLAIN_COPY = Object.freeze({
    pwr: {
      title: 'Squad Power (PWR)',
      body: 'Total strength of your active Squad from levels, stars, and Relics. Compare it against a stage\'s Recommended Power.',
    },
    gold: {
      title: 'Gold',
      body: 'Earned from battles, sweeps, and chests. Used to level up Guardians and craft or enhance Relics.',
    },
    xp: {
      title: 'Aether XP',
      body: 'Spent in the Squad tab to level up Guardians and raise their base stats.',
    },
    gems: {
      title: 'Aether Gems',
      body: 'Earned from stage clears, star chests, and dailies. Used to Summon new Guardians.',
    },
    sweeps: {
      title: 'Daily Sweep Tickets',
      body: 'Battles are free. Spend a Sweep Ticket to instantly collect rewards from any 3★ cleared stage (refills to 10 daily).',
    },
    stars: {
      title: 'Campaign Stars',
      body: 'Win with zero KOs to earn 3★ on a stage. Unlock Chapter Star Chests at 3★, 6★, and 9★ in each chapter.',
    },
    stat_hp: {
      title: 'Health (HP)',
      body: 'Total damage this Guardian can take before falling in battle.',
    },
    stat_atk: {
      title: 'Attack (ATK)',
      body: 'Scales this Guardian\'s Basic, Skill, and Ultimate damage, plus Burn and Poison ticks.',
    },
    stat_def: {
      title: 'Defense (DEF)',
      body: 'Reduces incoming damage from enemy attacks.',
    },
    stat_spd: {
      title: 'Speed (SPD)',
      body: 'Sets turn order. Faster Guardians act earlier each round.',
    },
    stat_crt: {
      title: 'Crit Rate (CRT)',
      body: 'Chance for this Guardian\'s attacks to land a Critical Hit.',
    },
    stat_cdm: {
      title: 'Crit Damage (CDM)',
      body: 'Damage multiplier on Critical Hits (for example, 150% deals 1.5× normal damage).',
    },
    formation_rows: {
      title: 'Frontline vs. Backline',
      body: 'Frontline slots (F1–F3) soak up front-row hits for tanks and bruisers. Backline slots (B1–B3) shield fragile strikers and healers.',
    },
  });

  const WEATHER_EXPLAIN_COPY = Object.freeze({
    volcanic_heat: {
      title: 'Volcanic Heat (Ch. 1)',
      body: 'Fire Guardians gain +15% Attack, and Burn effects deal +20% extra damage each turn.',
    },
    abyssal_tide: {
      title: 'Abyssal Tide (Ch. 2)',
      body: 'Water Guardians gain +15% Defense, and all healing restores +15% more HP.',
    },
    static_storm: {
      title: 'Static Storm (Ch. 3)',
      body: 'Electric and Nature Guardians gain +12% Speed, and Stun effects have +10% higher chance to land.',
    },
    eclipse_veil: {
      title: 'Eclipse Veil (Ch. 4)',
      body: 'Light and Shadow Guardians gain +15% Crit Rate, and every unit gains +10 bonus Rage when hit.',
    },
    aether_convergence: {
      title: 'Aether Convergence (Ch. 5)',
      body: 'Every unit gains +10% Crit Damage, and back-to-back Ultimate Chains and Duo Pacts hit 10% harder.',
    },
  });

  const MODE_INTRO_COPY = Object.freeze({
    summon: {
      title: 'Welcome to Aether Summon',
      body: 'Spend Aether Gems to recruit new Guardians. Duplicates become Shards for Star-Ups, with a guaranteed Mythic within 50 pulls.',
    },
    spire: {
      title: 'Welcome to Aether Spire',
      body: 'Climb a 15-floor roguelike gauntlet where HP and Rage carry over between fights and every clear grants a stackable Blessing.',
    },
    forge: {
      title: 'Welcome to Relic Forge',
      body: 'Break down spare Relics into Dust, then forge the exact Epic or Mythic set pieces your Squad needs.',
    },
    arena: {
      title: 'Welcome to Aether Arena',
      body: 'Pit your 6-Guardian squad against rival teams to climb divisions, claim daily Arena chests, or trade offline Friend Duel codes.',
    },
    worldboss: {
      title: 'Welcome to World Boss Trial',
      body: 'Bring your strongest single-target squad for a 10-round raid. Break the boss\'s Stagger bar, shatter Molten Cores, and unlock weekly chests.',
    },
  });

  const _explainState = {
    open: false,
    anchorEl: null,
    key: null,
    introMode: null,
    suppressDocClick: false,
    suppressTimerId: null,
  };

  function closeExplainPopover() {
    const pop = $('rq-explain-popover');
    if (pop) {
      pop.classList.add('hidden');
      pop.classList.remove('is-intro', 'is-lock');
    }
    const pendingIntro = _explainState.introMode;
    _explainState.open = false;
    _explainState.anchorEl = null;
    _explainState.key = null;
    _explainState.introMode = null;
    if (pendingIntro) {
      economy.markModeIntroSeen(pendingIntro);
    }
  }

  const ENEMY_COUNTER_LABEL = Object.freeze({
    fire: 'Water',
    water: 'Electric',
    electric: 'Nature',
    nature: 'Fire',
    light: 'Shadow',
    shadow: 'Light',
  });

  const ENEMY_ROLE_TIP = Object.freeze({
    Tank: 'High-DEF frontline protector',
    Striker: 'High-burst attacker — focus early',
    Support: 'Heals or buffs allies — disrupt early',
    Controller: 'Applies debuffs or control — bring Cleanse or Speed',
  });

  function resolveExplainEntry(key) {
    if (!key) return null;
    if (EXPLAIN_COPY[key]) return EXPLAIN_COPY[key];
    if (key.startsWith('weather:')) {
      const wid = key.slice('weather:'.length);
      if (WEATHER_EXPLAIN_COPY[wid]) return WEATHER_EXPLAIN_COPY[wid];
      const w = getFieldWeatherById?.(wid);
      if (w) return { title: w.name, body: w.description };
    }
    if (key.startsWith('enemy:')) {
      const parts = key.split(':');
      const templateId = parts[1];
      const level = Number(parts[2]) || 1;
      const stars = Number(parts[3]) || 3;
      const isBoss = parts[4] === '1';
      const tpl = CREATURE_MAP[templateId];
      if (tpl) {
        const elName = ELEMENTS?.[tpl.element]?.name || tpl.element;
        const weakTo = ENEMY_COUNTER_LABEL[tpl.element] || 'Element advantage';
        const roleTip = ENEMY_ROLE_TIP[tpl.role] || 'Tactical enemy Guardian';
        const sigText = tpl.apexTrait?.name
          ? `Apex: ${tpl.apexTrait.name}.`
          : `${roleTip}. Ult: ${tpl.ultimate?.name || 'Special'}.`;
        return {
          title: `${tpl.name}${isBoss ? ' (Boss)' : ''} • ${stars}★`,
          body: `${elName} ${tpl.role} (Lv.${level}) — ${sigText} Weak to ${weakTo} (+30% DMG).`,
          iconHtml: renderElementIcon(tpl.element, 'rq-icon-xs shrink-0'),
        };
      }
    }
    if (key.startsWith('rec_pwr:')) {
      const recPwr = Number(key.slice('rec_pwr:'.length)) || 0;
      const squadPwr = economy.getSquadPower();
      const diff = squadPwr - recPwr;
      return {
        title: 'Recommended Power',
        body: diff >= 0
          ? `Your Squad (${fmtNum(squadPwr)}) meets the ${fmtNum(recPwr)} target (+${fmtNum(diff)}). Ready for battle.`
          : `Your Squad (${fmtNum(squadPwr)}) is ${fmtNum(Math.abs(diff))} below the ${fmtNum(recPwr)} target. Level up Guardians or equip Relics in Squad.`,
        iconHtml: renderUiIcon('swords', 'rq-icon-xs text-amber-300 shrink-0'),
      };
    }
    if (key.startsWith('spire_unit:')) {
      const unitId = key.slice('spire_unit:'.length);
      const tpl = CREATURE_MAP[unitId];
      if (tpl) {
        const spireStatus = economy.getSpireStatus();
        const carry = spireStatus?.unitCarry?.[unitId];
        const alive = !carry || (carry.alive !== false && carry.hpPct > 0);
        const rawHp = carry ? Math.round((carry.hpPct || 0) * 100) : 100;
        const hpPct = alive ? Math.max(1, Math.min(100, rawHp)) : 0;
        const rage = carry ? Math.max(0, Math.min(100, Math.round(carry.rage || 0))) : 0;
        const statusTag = !alive ? 'KO' : rage >= 100 ? 'Ult Ready' : 'Ready';
        const hint = !alive
          ? 'Fallen this run. Swap Bench in Squad or start a New Run.'
          : hpPct < 100
            ? 'HP & Rage persist across floors. Use Rest +35% to heal.'
            : rage >= 100
              ? 'Full HP with Ultimate charged for the next floor.'
              : 'Full HP — ready to climb.';
        return {
          title: `${tpl.name} • ${statusTag}`,
          body: `HP: ${alive ? `${hpPct}%` : '0% (KO)'} • Rage: ${rage}/100 — ${hint}`,
          iconHtml: renderElementIcon(tpl.element, 'rq-icon-xs shrink-0'),
        };
      }
    }
    if (key === 'spire_endless_info') {
      const top6 = economy.getTop6RosterPower ? economy.getTop6RosterPower() : economy.getSquadPower();
      return {
        title: 'Endless Mirror Spire',
        body: `Scales to your Top-6 Squad Power (${fmtNum(top6)}). Every 5th floor drops a guaranteed Epic or Mythic Relic!`,
        iconHtml: renderUiIcon('infinity', 'rq-icon-xs text-amber-300 shrink-0'),
      };
    }
    return null;
  }

  // ========================================================================
  // ULTRA-SHORT MOBILE BROWSER VIEWPORT SCALE FLOOR (v1.9.9)
  // ========================================================================

  const SHORT_VP_THRESHOLD_H = 375;
  const SHORT_VP_LOGICAL_H = 393;
  const SHORT_VP_MIN_SCALE = 0.62;

  function getUsableViewportSize() {
    const vv = typeof window !== 'undefined' && window.visualViewport
      && Math.abs((window.visualViewport.scale || 1) - 1) < 0.05
      ? window.visualViewport
      : null;
    const w = Math.round((vv && vv.width > 0 ? vv.width : window.innerWidth) || 1280);
    const h = Math.round((vv && vv.height > 0 ? vv.height : window.innerHeight) || 720);
    return { w, h };
  }

  function syncViewportScaleFloor() {
    const shell = $('app-shell');
    const root = document.documentElement;
    if (!shell || !root) return;

    const prevScale = AppState.viewportScale || 1;
    const { w, h } = getUsableViewportSize();
    const isShort = w > h && h > 0 && h < SHORT_VP_THRESHOLD_H;

    if (!isShort) {
      root.classList.remove('is-short-viewport');
      shell.classList.remove('is-short-viewport');
      root.style.setProperty('--vp-scale', '1');
      root.style.removeProperty('--app-h');
      root.style.removeProperty('--app-w');
      AppState.viewportScale = 1;
    } else {
      const scale = Math.max(SHORT_VP_MIN_SCALE, Math.min(1, h / SHORT_VP_LOGICAL_H));
      // Floor logicalW so logicalW * scale never exceeds viewport width or clips the right border
      const logicalW = Math.floor(w / scale);
      root.style.setProperty('--vp-scale', scale.toFixed(4));
      root.style.setProperty('--app-h', `${SHORT_VP_LOGICAL_H}px`);
      root.style.setProperty('--app-w', `${logicalW}px`);
      root.classList.add('is-short-viewport');
      shell.classList.add('is-short-viewport');
      AppState.viewportScale = scale;
    }

    if (Math.abs((AppState.viewportScale || 1) - prevScale) > 0.001 && _explainState.open) {
      closeExplainPopover();
    }
  }

  function positionExplainPopover(anchorEl, align = 'anchor') {
    const pop = $('rq-explain-popover');
    const shell = $('app-shell');
    if (!pop || !shell) return;

    const shellRect = shell.getBoundingClientRect();
    const scale = shell.clientWidth > 0 && shellRect.width > 0
      ? (shellRect.width / shell.clientWidth)
      : (AppState.viewportScale || 1);
    const shellW = shell.clientWidth || (shellRect.width / scale);
    const shellH = shell.clientHeight || (shellRect.height / scale);
    const shellStyle = window.getComputedStyle(shell);
    const safeL = parseFloat(shellStyle.getPropertyValue('--safe-l')) || 0;
    const safeR = parseFloat(shellStyle.getPropertyValue('--safe-r')) || 0;
    const padX = 10;
    const padY = 8;
    const minLeft = safeL + padX;
    const maxRight = shellW - safeR - padX;

    const popW = pop.offsetWidth || 260;
    const popH = pop.offsetHeight || 76;

    let left = (shellW - popW) / 2;
    let top = 52;

    if (align === 'modal-top' && anchorEl && anchorEl.getBoundingClientRect) {
      const r = anchorEl.getBoundingClientRect();
      const relLeft = (r.left - shellRect.left) / scale;
      const relTop = (r.top - shellRect.top) / scale;
      const relW = r.width / scale;
      left = relLeft + (relW - popW) / 2;
      top = relTop + 44;
    } else if (align === 'top-center') {
      const workspace = $('app-workspace');
      if (workspace) {
        const wr = workspace.getBoundingClientRect();
        left = ((wr.left - shellRect.left) / scale) + ((wr.width / scale) - popW) / 2;
        top = ((wr.top - shellRect.top) / scale) + 52;
      } else {
        left = (shellW - popW) / 2;
        top = 52;
      }
    } else if (anchorEl && anchorEl.getBoundingClientRect) {
      const r = anchorEl.getBoundingClientRect();
      const relLeft = (r.left - shellRect.left) / scale;
      const relTop = (r.top - shellRect.top) / scale;
      const relBottom = (r.bottom - shellRect.top) / scale;
      const relW = r.width / scale;

      left = relLeft + (relW - popW) / 2;
      const belowTop = relBottom + 7;
      const aboveTop = relTop - popH - 7;
      if (belowTop + popH <= shellH - padY) {
        top = belowTop;
      } else if (aboveTop >= padY) {
        top = aboveTop;
      } else {
        top = Math.max(padY, shellH - popH - padY);
      }
    }

    const clampedLeft = Math.max(minLeft, Math.min(left, maxRight - popW));
    const clampedTop = Math.max(padY, Math.min(top, shellH - popH - padY));
    pop.style.left = `${Math.round(clampedLeft)}px`;
    pop.style.top = `${Math.round(clampedTop)}px`;
  }

  function openExplainPopover(opts = {}) {
    const pop = $('rq-explain-popover');
    const titleEl = $('rq-explain-title');
    const bodyEl = $('rq-explain-body');
    const footerEl = $('rq-explain-footer');
    if (!pop || !titleEl || !bodyEl) return false;

    const {
      key = null,
      title = '',
      body = '',
      anchorEl = null,
      variant = 'explain',
      introMode = null,
      align = 'anchor',
      iconHtml = '',
    } = opts;

    // Toggle off if tapping the exact same explain trigger again
    if (
      variant === 'explain' &&
      _explainState.open &&
      !_explainState.introMode &&
      key &&
      _explainState.key === key &&
      _explainState.anchorEl === anchorEl
    ) {
      closeExplainPopover();
      return false;
    }

    // If replacing an active intro card, mark the previous intro seen first
    if (_explainState.open && _explainState.introMode && _explainState.introMode !== introMode) {
      economy.markModeIntroSeen(_explainState.introMode);
    }

    titleEl.innerHTML = iconHtml ? `${iconHtml}<span>${title}</span>` : title;
    bodyEl.textContent = body;
    pop.classList.remove('hidden', 'is-intro', 'is-lock');
    if (variant === 'intro') pop.classList.add('is-intro');
    if (variant === 'lock') pop.classList.add('is-lock');
    if (footerEl) footerEl.classList.toggle('hidden', variant !== 'intro');

    _explainState.open = true;
    _explainState.anchorEl = anchorEl;
    _explainState.key = key;
    _explainState.introMode = variant === 'intro' ? introMode : null;

    // Prevent the opening click from bubbling into the document outside-click listener on the same tick
    _explainState.suppressDocClick = true;
    if (_explainState.suppressTimerId) window.clearTimeout(_explainState.suppressTimerId);
    _explainState.suppressTimerId = window.setTimeout(() => {
      _explainState.suppressDocClick = false;
      _explainState.suppressTimerId = null;
    }, 0);

    positionExplainPopover(anchorEl, align);
    return true;
  }

  function showModeLockedPopover(modeKey, anchorEl) {
    const unlocks = economy.getModeUnlocks ? economy.getModeUnlocks() : { requirements: {} };
    const req = unlocks.requirements?.[modeKey] || '1-3';
    const modeNames = {
      spire: 'Aether Spire',
      forge: 'Relic Forge',
      arena: 'Aether Arena',
      worldboss: 'World Boss Trial',
      nightmare: 'Nightmare Realms',
    };
    const name = modeNames[modeKey] || 'this mode';
    const msg = `Clear Stage ${req} to unlock ${name}.`;
    if (anchorEl && anchorEl.getBoundingClientRect && anchorEl.getBoundingClientRect().width > 0) {
      openExplainPopover({
        key: `lock:${modeKey}`,
        variant: 'lock',
        title: `${name} Locked`,
        body: msg,
        anchorEl,
        iconHtml: renderUiIcon('lock', 'rq-icon-xs text-amber-300 shrink-0'),
      });
    } else {
      showToast(msg, 'warn');
    }
  }

  function maybeShowModeIntro(modeKey, opts = {}) {
    if (!modeKey || !MODE_INTRO_COPY[modeKey]) return false;
    if (economy.hasSeenModeIntro && economy.hasSeenModeIntro(modeKey)) return false;
    const copy = MODE_INTRO_COPY[modeKey];
    return openExplainPopover({
      key: `intro:${modeKey}`,
      variant: 'intro',
      introMode: modeKey,
      title: copy.title,
      body: copy.body,
      anchorEl: opts.anchorEl || null,
      align: opts.align || (opts.anchorEl ? 'anchor' : 'top-center'),
      iconHtml: renderUiIcon('spark', 'rq-icon-xs text-amber-300 shrink-0'),
    });
  }

  function syncRealmsSubTabLocks() {
    const unlocks = economy.getModeUnlocks ? economy.getModeUnlocks() : { campaign: true, spire: true, worldboss: true, arena: true, requirements: {} };
    const meta = {
      campaign: { icon: 'map', label: 'Story', name: 'Campaign Story' },
      spire: { icon: 'spire', label: 'Spire', name: 'Aether Spire', badgeId: 'badge-sub-spire' },
      worldboss: { icon: 'dragon', label: 'Boss', name: 'World Boss Trial', badgeId: 'badge-sub-boss' },
      arena: { icon: 'swords', label: 'Arena', name: 'Aether Arena', badgeId: 'badge-sub-arena' },
    };
    document.querySelectorAll('.realms-sub-btn').forEach((btn) => {
      const key = btn.dataset.realmsSub;
      const info = meta[key];
      if (!info) return;
      const unlocked = key === 'campaign' ? true : Boolean(unlocks[key]);
      const req = unlocks.requirements?.[key] || '';
      btn.classList.toggle('is-mode-locked', !unlocked);
      btn.setAttribute('aria-disabled', unlocked ? 'false' : 'true');
      btn.title = unlocked ? info.name : `Clear Stage ${req} to unlock ${info.name}`;
      const badgeEl = info.badgeId ? $(info.badgeId) : null;
      const badgeWasHidden = badgeEl ? badgeEl.classList.contains('hidden') : true;
      btn.innerHTML = `${renderUiIcon(unlocked ? info.icon : 'lock', 'rq-icon-sm')} <span>${info.label}</span>${
        info.badgeId ? `<span id="${info.badgeId}" class="${!unlocked || badgeWasHidden ? 'hidden ' : ''}realms-sub-dot notif-dot-alive"></span>` : ''
      }`;
    });
  }

  function computeNextGoal() {
    const ftue = economy.getFtueStatus();
    if (ftue.visible) {
      if (ftue.readyToGraduate) {
        return {
          mode: 'ftue',
          kind: 'ftue_graduate',
          icon: 'chest',
          kicker: 'First Steps Complete',
          text: 'Claim Starter Bonus (+150 Gems & +500 Gold)',
          cta: 'Claim',
          ctaVariant: 'gold',
          ftue,
        };
      }
      if (ftue.activeStep) {
        const s = ftue.activeStep;
        return {
          mode: 'ftue',
          kind: s.action,
          icon: 'guide',
          kicker: `Step ${s.stepNum}/${ftue.totalSteps}`,
          text: `${s.title} — ${s.hint}`,
          cta: s.cta,
          ctaVariant: 'gold',
          ftue,
        };
      }
    }

    const dots = economy.getRedDots();
    const unlocks = economy.getModeUnlocks ? economy.getModeUnlocks() : { campaign: true, spire: false, worldboss: false, arena: false };

    // 0. 7-Day Reliquary Check-In (Post-FTUE only — FTUE Steps 1-4 already returned above)
    const checkInStatus = economy.getDailyCheckInStatus ? economy.getDailyCheckInStatus() : null;
    if (checkInStatus && checkInStatus.canClaim && checkInStatus.activeDayDef) {
      const def = checkInStatus.activeDayDef;
      return {
        mode: 'smart',
        kind: 'claim_checkin',
        icon: def.icon || 'calendar',
        kicker: `Day ${def.day} Check-In`,
        text: `Claim today's Check-In reward: ${def.label}`,
        cta: 'Claim',
        ctaVariant: 'gold',
      };
    }

    // 1. Claimable Chapter Star Chest
    if (dots.chapterChestsCount > 0) {
      let targetChapter = 1;
      let targetIsNightmare = false;
      for (let ch = 1; ch <= 5; ch++) {
        if ((economy.getChapterStarChests(ch, false)?.claimableCount || 0) > 0) {
          targetChapter = ch;
          targetIsNightmare = false;
          break;
        }
      }
      if (economy.isNightmareUnlocked() && (economy.getChapterStarChests(targetChapter, false)?.claimableCount || 0) === 0) {
        for (let ch = 1; ch <= 5; ch++) {
          if ((economy.getChapterStarChests(ch, true)?.claimableCount || 0) > 0) {
            targetChapter = ch;
            targetIsNightmare = true;
            break;
          }
        }
      }
      return {
        mode: 'smart',
        kind: 'chapter_chest',
        icon: 'chest',
        kicker: 'Reward Ready',
        text: `${dots.chapterChestsCount} Chapter Star Chest${dots.chapterChestsCount > 1 ? 's' : ''} ready to claim (Ch.${targetChapter})`,
        cta: 'Open',
        ctaVariant: 'gold',
        chapter: targetChapter,
        isNightmare: targetIsNightmare,
      };
    }

    // 2. Free Daily Standard Summon
    const freeSummonStatus = economy.getFreeDailySummonStatus ? economy.getFreeDailySummonStatus() : null;
    if (freeSummonStatus && freeSummonStatus.available) {
      return {
        mode: 'smart',
        kind: 'free_summon',
        icon: 'star',
        kicker: 'Free Summon',
        text: '1 Free Daily Standard Summon ready (0 Gems)',
        cta: 'Summon →',
        ctaVariant: 'gold',
      };
    }

    // 3. Claimable Daily Missions / Liveness Chests
    if (dots.dailiesCount > 0) {
      return {
        mode: 'smart',
        kind: 'dailies',
        icon: 'missions',
        kicker: 'Daily Reward',
        text: `${dots.dailiesCount} Daily Mission reward${dots.dailiesCount > 1 ? 's' : ''} ready to claim`,
        cta: 'Claim',
        ctaVariant: 'gold',
      };
    }

    // 3. Reliquary Yield Chest ready
    const idleStatus = economy.getIdleChestStatus ? economy.getIdleChestStatus() : null;
    if (idleStatus && idleStatus.hasRedDot) {
      const yieldGold = Math.max(0, Number(idleStatus.accruedGold ?? idleStatus.gold ?? 0) || 0);
      const yieldXp = Math.max(0, Number(idleStatus.accruedXp ?? idleStatus.xp ?? 0) || 0);
      return {
        mode: 'smart',
        kind: 'claim_yield',
        icon: 'hourglass',
        kicker: 'Spoils Ready',
        text: `Vault Spoils has ${fmtNum(yieldGold)} Gold & ${fmtNum(yieldXp)} XP waiting`,
        cta: 'Collect',
        ctaVariant: 'gold',
      };
    }

    // 4. Weekly World Boss attempts available
    const wbStatus = unlocks.worldboss && economy.getWorldBossStatus ? economy.getWorldBossStatus() : null;
    if (wbStatus && wbStatus.attemptsRemaining > 0) {
      return {
        mode: 'smart',
        kind: 'worldboss',
        icon: 'dragon',
        kicker: 'Boss Trial',
        text: `${wbStatus.bossName || 'World Boss'} — ${wbStatus.attemptsRemaining} trial attempt${wbStatus.attemptsRemaining > 1 ? 's' : ''} left today`,
        cta: 'Boss →',
        ctaVariant: 'steel',
      };
    }

    // 5. Daily Arena tickets available
    const arenaStatus = unlocks.arena && economy.getArenaStatus ? economy.getArenaStatus() : null;
    if (arenaStatus && arenaStatus.ticketsRemaining > 0) {
      return {
        mode: 'smart',
        kind: 'arena',
        icon: 'swords',
        kicker: 'Aether Arena',
        text: `${arenaStatus.ticketsRemaining} Arena ticket${arenaStatus.ticketsRemaining > 1 ? 's' : ''} ready for rank climb`,
        cta: 'Arena →',
        ctaVariant: 'steel',
      };
    }

    // 6. Next uncleared Story or Nightmare stage
    const nextStoryIdx = CAMPAIGN_STAGES.findIndex((s) => !economy.state.campaign?.cleared?.[s.id]);
    if (nextStoryIdx !== -1 && nextStoryIdx <= (economy.state.campaign?.highestUnlockedIndex || 0)) {
      const nextSt = CAMPAIGN_STAGES[nextStoryIdx];
      return {
        mode: 'smart',
        kind: 'push_story',
        icon: 'map',
        kicker: 'Next Stage',
        text: `Push Stage ${nextSt.id}: ${nextSt.name} (Ch.${nextSt.chapter})`,
        cta: `Stage ${nextSt.id}`,
        ctaVariant: 'gold',
        stageIndex: nextStoryIdx,
      };
    }

    if (economy.isNightmareUnlocked()) {
      const nmStages = NIGHTMARE_CAMPAIGN_STAGES || [];
      const nextNmIdx = nmStages.findIndex((s) => !economy.state.nightmare?.cleared?.[s.id]);
      if (nextNmIdx !== -1 && nextNmIdx <= (economy.state.nightmare?.highestUnlockedIndex || 0)) {
        const nextNm = nmStages[nextNmIdx];
        return {
          mode: 'smart',
          kind: 'push_nightmare',
          icon: 'flame',
          kicker: 'Nightmare',
          text: `Challenge Nightmare ${nextNm.id}: ${nextNm.name}`,
          cta: `${nextNm.id} →`,
          ctaVariant: 'gold',
          stageIndex: nextNmIdx,
        };
      }
    }

    // 7. Aether Spire push fallback
    if (unlocks.spire) {
      const spireFloor = economy.state.spire?.currentFloor || 1;
      return {
        mode: 'smart',
        kind: 'spire',
        icon: 'spire',
        kicker: 'Aether Spire',
        text: `Climb Floor ${spireFloor} for Relic Dust & Run Blessings`,
        cta: 'Spire →',
        ctaVariant: 'steel',
      };
    }

    return null;
  }

  function renderHubNextGoalBar() {
    const bar = $('hub-next-goal-bar');
    if (!bar) return;

    if (AppState.nextGoalDismissed) {
      bar.classList.add('hidden');
      bar.innerHTML = '';
      return;
    }

    const goal = computeNextGoal();
    // v1.9.4: Keep Hub Next Goal strip exclusively for active new-player FTUE Steps 1-4;
    // post-FTUE Check-In & Free Summon alerts remain surfaced via Menu badge & Summon rail pip.
    if (!goal || goal.mode !== 'ftue') {
      bar.classList.add('hidden');
      bar.innerHTML = '';
      return;
    }

    const dotsHTML = goal.mode === 'ftue' && goal.ftue?.steps
      ? `<span class="hub-goal-dots" aria-hidden="true">${goal.ftue.steps.map((s) => {
          const isCur = goal.ftue.activeStep?.id === s.id;
          return `<span class="hub-goal-dot ${s.done ? 'is-done' : isCur ? 'is-current' : ''}"></span>`;
        }).join('')}</span>`
      : '';

    const ctaCls = goal.ctaVariant === 'gold' ? 'btn-gold' : 'btn-steel text-amber-200';

    bar.innerHTML = `
      <div class="hub-goal-inner">
        <div class="hub-goal-copy">
          <span class="hub-goal-kicker">
            ${renderUiIcon(goal.icon, 'rq-icon-xs text-amber-300')}
            <span>${goal.kicker}</span>
          </span>
          ${dotsHTML}
          <span class="hub-goal-text">${goal.text}</span>
        </div>
        <div class="hub-goal-actions">
          <button type="button" id="btn-hub-goal-go" class="${ctaCls} hub-goal-cta">${goal.cta}</button>
          <button type="button" id="btn-hub-goal-dismiss" class="hub-goal-dismiss" title="Hide Next Goal bar for this session" aria-label="Dismiss Next Goal">✕</button>
        </div>
      </div>
    `;
    bar.classList.remove('hidden');

    $('btn-hub-goal-dismiss')?.addEventListener('click', () => {
      SoundFX.playUiClose();
      AppState.nextGoalDismissed = true;
      renderHubNextGoalBar();
      renderFtueBanner();
    });

    $('btn-hub-goal-go')?.addEventListener('click', () => {
      const k = goal.kind;
      if (k === 'ftue_graduate') {
        const res = economy.claimFtueGraduationBonus();
        if (res.ok) {
          SoundFX.playUiChime();
          showToast(`Starter Bonus claimed: +${res.gems} Gems & +${res.gold} Gold!`, 'success');
        }
        return;
      }
      if (k === 'battle_1_1') {
        SoundFX.playUiFight();
        enterRealmBattle({ mode: 'campaign', stageIndex: 0, returnSubTab: 'campaign' });
        return;
      }
      if (k === 'battle_1_3') {
        SoundFX.playUiFight();
        const idx13 = CAMPAIGN_STAGES.findIndex((s) => s.id === '1-3');
        enterRealmBattle({ mode: 'campaign', stageIndex: idx13 >= 0 ? idx13 : 2, allowLocked: true, returnSubTab: 'campaign' });
        return;
      }
      if (k === 'summon') {
        SoundFX.playUiTab();
        switchTab('summon');
        return;
      }
      if (k === 'squad') {
        SoundFX.playUiTab();
        switchTab('squad');
        return;
      }
      if (k === 'claim_checkin') {
        const res = economy.claimDailyCheckIn ? economy.claimDailyCheckIn() : { ok: false };
        if (res.ok) {
          SoundFX.playUiChime();
          const rewardText = formatCheckInClaimSummary(res);
          showToast(`Day ${res.dayDef.day} Check-In claimed: ${rewardText}`, 'success');
          if (!$('dailies-modal')?.classList.contains('hidden')) renderDailiesModal();
          if (AppState.activeTab === 'summon') renderSummonScreen();
          if (AppState.activeTab === 'squad') renderSquadScreen();
        }
        return;
      }
      if (k === 'free_summon') {
        SoundFX.playUiTab();
        AppState.summonBannerTab = 'standard';
        switchTab('summon');
        return;
      }
      if (k === 'dailies') {
        SoundFX.playUiTab();
        openDailiesModal();
        return;
      }
      if (k === 'claim_yield') {
        const res = economy.claimIdleChest ? economy.claimIdleChest() : { ok: false };
        if (res.ok) {
          SoundFX.playUiChime();
          showToast(`Vault Spoils claimed: +${fmtNum(res.gold)} Gold & +${fmtNum(res.xp)} XP!`, 'success');
          if (AppState.activeTab === 'campaign' && AppState.realmsSubTab === 'campaign') {
            renderCampaignScreen({ preserveChapter: true });
          }
        }
        return;
      }
      if (k === 'chapter_chest') {
        SoundFX.playUiTab();
        AppState.campaignDifficulty = goal.isNightmare ? 'nightmare' : 'normal';
        AppState.campaignMapChapter = goal.chapter || 1;
        switchTab('campaign');
        switchRealmsSubTab('campaign');
        return;
      }
      if (k === 'worldboss' || k === 'arena' || k === 'spire') {
        SoundFX.playUiTab();
        switchTab('campaign');
        switchRealmsSubTab(k);
        return;
      }
      if (k === 'push_story') {
        SoundFX.playUiTab();
        AppState.campaignDifficulty = 'normal';
        AppState.selectedStageIndex = goal.stageIndex ?? 0;
        const st = CAMPAIGN_STAGES[AppState.selectedStageIndex];
        if (st?.chapter) AppState.campaignMapChapter = st.chapter;
        switchTab('campaign');
        switchRealmsSubTab('campaign');
        return;
      }
      if (k === 'push_nightmare') {
        SoundFX.playUiTab();
        AppState.campaignDifficulty = 'nightmare';
        AppState.selectedNightmareIndex = goal.stageIndex ?? 0;
        const st = (NIGHTMARE_CAMPAIGN_STAGES || [])[AppState.selectedNightmareIndex];
        if (st?.chapter) AppState.campaignMapChapter = st.chapter;
        switchTab('campaign');
        switchRealmsSubTab('campaign');
      }
    });
  }

  function renderFtueBanner() {
    const banner = $('ftue-banner');
    if (!banner) return;
    const st = economy.getFtueStatus();
    // Deduplicate: hide drawer FTUE banner while the Hub Next Goal bar is already showing FTUE
    const hubBarShowingFtue = Boolean(
      !AppState.nextGoalDismissed &&
      st.visible &&
      (st.readyToGraduate || st.activeStep)
    );
    if (!st.visible || hubBarShowingFtue) {
      banner.classList.add('hidden');
      banner.innerHTML = '';
      return;
    }

    const dotsHTML = st.steps.map((s) => {
      const isCurrent = st.activeStep?.id === s.id;
      return `<span class="w-2 h-2 rounded-full ${
        s.done
          ? 'bg-emerald-400'
          : isCurrent
            ? 'bg-amber-300 ring-2 ring-amber-300/40 animate-pulse'
            : 'bg-slate-700'
      }" title="Step ${s.stepNum}: ${s.title}"></span>`;
    }).join('');

    if (st.readyToGraduate) {
      banner.innerHTML = `
        <div class="flex items-center justify-between gap-2">
          <div class="min-w-0">
            <div class="flex items-center gap-1.5">
              <span class="text-[9px] font-extrabold uppercase tracking-wider text-emerald-300 inline-flex items-center gap-1">${renderUiIcon('guide', 'rq-icon-xs')} First Steps Complete!</span>
              <div class="flex items-center gap-1">${dotsHTML}</div>
            </div>
            <div class="text-[10.5px] font-bold text-amber-100 truncate">Claim your Starter Bonus (+${renderUiIcon('gem', 'rq-icon-xs text-sky-300')} 150 &amp; +${renderUiIcon('gold', 'rq-icon-xs text-amber-300')} 500)!</div>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <button id="btn-ftue-graduate" class="px-2.5 py-1 rounded-lg btn-gold text-[10px] font-extrabold animate-pulse inline-flex items-center gap-1">Claim ${renderUiIcon('chest', 'rq-icon-xs')}</button>
            <button id="btn-ftue-skip" class="rq-btn-bronze px-1.5 py-1 rounded-lg text-[9.5px] font-bold" title="Dismiss Guide">✕</button>
          </div>
        </div>
      `;
    } else if (st.activeStep) {
      const step = st.activeStep;
      banner.innerHTML = `
        <div class="flex items-center justify-between gap-2">
          <div class="min-w-0">
            <div class="flex items-center gap-1.5">
              <span class="text-[9px] font-extrabold uppercase tracking-wider text-amber-300 inline-flex items-center gap-1">${renderUiIcon('guide', 'rq-icon-xs')} Step ${step.stepNum}/${st.totalSteps}</span>
              <div class="flex items-center gap-1">${dotsHTML}</div>
            </div>
            <div class="text-[10.5px] font-extrabold text-white truncate">${step.title} <span class="font-normal text-slate-300">• ${step.hint}</span></div>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <button id="btn-ftue-go" data-ftue-action="${step.action}" class="px-2.5 py-1 rounded-lg btn-gold text-[10px] font-extrabold">${step.cta}</button>
            <button id="btn-ftue-skip" class="rq-btn-bronze px-1.5 py-1 rounded-lg text-[9px] font-bold" title="Skip Tutorial">Skip</button>
          </div>
        </div>
      `;
    } else {
      banner.innerHTML = `
        <div class="flex items-center justify-between gap-2">
          <div class="min-w-0">
            <div class="flex items-center gap-1.5">
              <span class="text-[9px] font-extrabold uppercase tracking-wider text-emerald-300 inline-flex items-center gap-1">${renderUiIcon('guide', 'rq-icon-xs')} Starter Guide (4/4 Done)</span>
              <div class="flex items-center gap-1">${dotsHTML}</div>
            </div>
            <div class="text-[10.5px] font-bold text-amber-100/80 truncate">All 4 Starter Guide milestones complete — ready for Spire, Boss &amp; Arena!</div>
          </div>
          <button id="btn-ftue-skip" class="rq-btn-bronze shrink-0 px-2.5 py-1 rounded-lg text-[10px] font-extrabold">Dismiss</button>
        </div>
      `;
    }

    banner.classList.remove('hidden');

    $('btn-ftue-skip')?.addEventListener('click', () => {
      SoundFX.playUiClose();
      economy.skipFtue();
      showToast('Starter Guide dismissed (reopen anytime in Settings).', 'info');
    });

    $('btn-ftue-graduate')?.addEventListener('click', () => {
      const res = economy.claimFtueGraduationBonus();
      if (res.ok) {
        SoundFX.playUiChime();
        showToast(`Starter Bonus claimed: +${res.gems} Gems & +${res.gold} Gold!`, 'success');
      }
    });

    $('btn-ftue-go')?.addEventListener('click', (e) => {
      const action = e.currentTarget.dataset.ftueAction;
      setUtilityDrawerOpen(false);
      if (action === 'battle_1_1') {
        SoundFX.playUiFight();
        enterRealmBattle({ mode: 'campaign', stageIndex: 0, returnSubTab: 'campaign' });
      } else if (action === 'summon') {
        switchTab('summon');
      } else if (action === 'squad') {
        switchTab('squad');
      } else if (action === 'battle_1_3') {
        SoundFX.playUiFight();
        const idx13 = CAMPAIGN_STAGES.findIndex((s) => s.id === '1-3');
        enterRealmBattle({ mode: 'campaign', stageIndex: idx13 >= 0 ? idx13 : 2, allowLocked: true, returnSubTab: 'campaign' });
      }
    });
  }

  // ========================================================================
  // TAB NAVIGATION, REALMS STAGING HUB & REALM-ENTRY ORCHESTRATOR
  // ========================================================================

  const MAX_BATTLE_LOG_ENTRIES = 80;

  function canSkipCurrentBattle() {
    const session = AppState.battleSession;
    if (!session || session.winner) return false;
    if (AppState.battleStatus !== 'RUNNING' && AppState.battleStatus !== 'WAITING_INPUT') return false;
    const ctx = AppState.battleContext || {};
    const mode = ctx.mode || 'campaign';
    if (mode === 'arena' || mode === 'friend_duel') return true;
    if (mode === 'campaign') {
      const stage = CAMPAIGN_STAGES[ctx.stageIndex ?? AppState.selectedStageIndex];
      return Boolean(stage && (economy.state.campaign?.cleared?.[stage.id] || 0) > 0);
    }
    if (mode === 'nightmare') {
      const nmStage = (NIGHTMARE_CAMPAIGN_STAGES || [])[ctx.stageIndex ?? AppState.selectedNightmareIndex];
      return Boolean(nmStage && (economy.state.nightmare?.cleared?.[nmStage.id] || 0) > 0);
    }
    if (mode === 'spire') {
      const bestFloor = economy.state.spire?.bestFloor || 0;
      return Boolean(ctx.spireFloor && ctx.spireFloor < bestFloor);
    }
    return false;
  }

  function skipCurrentBattle() {
    const session = AppState.battleSession;
    if (!session || !canSkipCurrentBattle()) return;
    SoundFX.click();
    // Invalidate any pending animation timers / async turn loops
    AppState.battleRunToken += 1;
    ensureBattleVfxLayer(true);
    const skillBanner = $('skill-banner-container');
    if (skillBanner) skillBanner.innerHTML = '';
    closeBattleUnitInspector();
    setBattleLogOpen(false);

    // If paused mid-turn waiting for manual player input, resolve the current actor first
    if (AppState.battleStatus === 'WAITING_INPUT' && session.currentActor && session.currentActor.alive && !session.winner) {
      const cur = session.currentActor;
      const useUlt = cur.rage >= getUnitMaxRage(cur);
      const preferredTarget = cur.team === 'A' ? AppState.selectedEnemyTargetId : null;
      session.executeActorAction(cur, useUlt, preferredTarget);
    }

    let guard = 0;
    while (!session.winner && guard < 1200) {
      guard += 1;
      const { actor, canAct } = session.beginTurn();
      if (session.winner) break;
      if (!canAct || !actor) continue;
      const useUlt = actor.rage >= getUnitMaxRage(actor);
      const preferredTarget = actor.team === 'A' ? AppState.selectedEnemyTargetId : null;
      session.executeActorAction(actor, useUlt, preferredTarget);
    }

    refreshAllUnitVisuals();
    renderTurnOrderBar();
    appendBattleLog(`Battle skipped — resolved in Round ${session.round}`, '⏭️', 'neutral');
    finishBattle(session.winner || 'DRAW');
  }

  function setBattleTicker(text) {
    const clean = text || '';
    const docked = $('battle-ticker');
    if (docked) docked.textContent = clean;
    const floating = $('battle-floating-ticker');
    if (floating) {
      floating.textContent = clean;
      const showFloating = AppState.battleStatus === 'RUNNING' && Boolean(clean);
      floating.classList.toggle('hidden', !showFloating);
    }
  }

  function updateBattleLiveChrome() {
    const isActiveCombat = Boolean(
      AppState.battleSession &&
      (AppState.battleStatus === 'RUNNING' || AppState.battleStatus === 'WAITING_INPUT')
    );
    const collapseBottomDock = Boolean(
      AppState.battleSession &&
      (AppState.battleStatus === 'RUNNING' || AppState.battleStatus === 'ENDED')
    );
    const showUltDock = Boolean(AppState.battleSession && AppState.battleStatus === 'RUNNING');
    const arena = $('battle-arena');
    arena?.classList.toggle('combat-active', isActiveCombat);
    arena?.classList.toggle('has-ult-dock', showUltDock);
    $('view-battle')?.classList.toggle('is-bottom-dock-collapsed', collapseBottomDock);
    renderUltPortraitDock();
    const floating = $('battle-floating-ticker');
    if (floating) {
      const showFloating = AppState.battleStatus === 'RUNNING' && Boolean(floating.textContent);
      floating.classList.toggle('hidden', !showFloating);
    }
    $('badge-battle-live')?.classList.toggle('hidden', !isActiveCombat);
    $('btn-battle-skip')?.classList.toggle('hidden', !canSkipCurrentBattle());
    $('utility-battle-section')?.classList.toggle('hidden', !AppState.battleSession);
    const staging = $('battle-staging-panel');
    if (staging) {
      const showStaging = AppState.activeTab === 'battle' && !AppState.battleSession && !AppState.realmEntryActive;
      staging.classList.toggle('hidden', !showStaging);
      if (showStaging) renderBattleStagingPanel();
    }
  }

  function setBattleLogOpen(open) {
    AppState.battleLogOpen = Boolean(open);
    const drawer = $('battle-log-drawer');
    const toggle = $('btn-battle-log-toggle');
    if (drawer) {
      drawer.classList.toggle('hidden', !AppState.battleLogOpen);
      if (AppState.battleLogOpen) {
        closeBattleUnitInspector();
        const card = drawer.querySelector('.battle-log-card');
        if (card) {
          card.classList.remove('battle-log-enter');
          void card.offsetWidth;
          card.classList.add('battle-log-enter');
        }
        renderBattleLogDrawer();
      }
    }
    if (toggle) {
      toggle.setAttribute('aria-expanded', AppState.battleLogOpen ? 'true' : 'false');
      toggle.classList.toggle('border-amber-400/75', AppState.battleLogOpen);
      toggle.classList.toggle('bg-amber-500/20', AppState.battleLogOpen);
    }
  }

  function resetBattleLog() {
    AppState.battleLogEntries = [];
    resetPopupStagger();
    setBattleLogOpen(false);
    const countEl = $('battle-log-count');
    if (countEl) countEl.textContent = '0';
    const listEl = $('battle-log-list');
    if (listEl) {
      listEl.innerHTML = '<div class="text-slate-400 text-center py-3 text-[11px]">Combat events will appear here once battle begins.</div>';
    }
  }

  function appendBattleLog(text, icon = '⚔️', tone = 'neutral') {
    if (!text) return;
    const round = AppState.battleSession?.round || 1;
    AppState.battleLogEntries.push({
      round,
      icon,
      text,
      tone,
    });
    if (AppState.battleLogEntries.length > MAX_BATTLE_LOG_ENTRIES) {
      AppState.battleLogEntries.shift();
    }
    const countEl = $('battle-log-count');
    if (countEl) countEl.textContent = String(AppState.battleLogEntries.length);
    if (AppState.battleLogOpen) {
      renderBattleLogDrawer();
    }
  }

  function renderBattleLogDrawer() {
    const listEl = $('battle-log-list');
    if (!listEl) return;
    if (!AppState.battleLogEntries.length) {
      listEl.innerHTML = '<div class="text-slate-400 text-center py-3 text-[11px]">No combat actions logged yet.</div>';
      return;
    }

    const toneCls = {
      neutral: 'battle-log-row is-neutral',
      damage: 'battle-log-row is-damage',
      crit: 'battle-log-row is-crit',
      heal: 'battle-log-row is-heal',
      shield: 'battle-log-row is-shield',
      taunt: 'battle-log-row is-taunt',
      status: 'battle-log-row is-status',
      boss: 'battle-log-row is-boss',
      ko: 'battle-log-row is-ko',
    };

    listEl.innerHTML = AppState.battleLogEntries.map((entry) => `
      <div class="flex items-start gap-1.5 rounded-lg border px-2 py-1 leading-snug ${toneCls[entry.tone] || toneCls.neutral}">
        <span class="battle-log-round-badge shrink-0 px-1 py-[0.5px] rounded text-[9px] font-extrabold tabular-nums mt-[1px]">R${entry.round}</span>
        <span class="shrink-0 text-amber-300 leading-snug mt-[1px]">${renderIconGlyph(entry.icon, 'rq-icon-xs')}</span>
        <span class="min-w-0 flex-1 break-words">${entry.text}</span>
      </div>
    `).join('');

    listEl.scrollTop = listEl.scrollHeight;
  }

  function renderElementQuickRefPillHTML(inline = false) {
    if (AppState.elemQuickRefDismissed) return '';
    return `
      <div class="elem-quickref-pill${inline ? ' is-inline-prep' : ''}" data-elem-quickref="1">
        <div class="elem-quickref-chain">
          <span class="inline-flex items-center gap-0.5 whitespace-nowrap">${renderElementIcon('fire', 'rq-icon-xs')} &gt; ${renderElementIcon('nature', 'rq-icon-xs')} &gt; ${renderElementIcon('electric', 'rq-icon-xs')} &gt; ${renderElementIcon('water', 'rq-icon-xs')} &gt; ${renderElementIcon('fire', 'rq-icon-xs')}</span>
          <span class="text-amber-400/50">•</span>
          <span class="inline-flex items-center gap-0.5 whitespace-nowrap">${renderElementIcon('light', 'rq-icon-xs')} ↔ ${renderElementIcon('shadow', 'rq-icon-xs')}</span>
          <span class="text-[9px] text-amber-200/85 font-bold whitespace-nowrap">(+30% / -20%)</span>
        </div>
        <button type="button" class="elem-quickref-dismiss" data-dismiss-elem-ref="1" title="Dismiss Element Quick-Ref" aria-label="Dismiss Element Quick-Ref">✕</button>
      </div>
    `;
  }

  function bindElementQuickRefDismiss(rootEl) {
    if (!rootEl) return;
    rootEl.querySelectorAll('[data-dismiss-elem-ref]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        SoundFX.click();
        AppState.elemQuickRefDismissed = true;
        try {
          localStorage.setItem(ELEM_QUICKREF_STORAGE_KEY, '1');
        } catch {}
        document.querySelectorAll('[data-elem-quickref]').forEach((el) => el.remove());
      });
    });
  }

  function getSafeCampaignStageIndex(requestedIndex, isNightmare = false) {
    const stages = isNightmare ? (NIGHTMARE_CAMPAIGN_STAGES || []) : CAMPAIGN_STAGES;
    if (!stages.length) return 0;
    const rawHighest = isNightmare
      ? economy.state.nightmare?.highestUnlockedIndex
      : economy.state.campaign?.highestUnlockedIndex;
    const highestUnlocked = Math.max(
      0,
      Math.min(stages.length - 1, Math.floor(Number(rawHighest || 0)))
    );
    const parsed = Number(requestedIndex);
    const idx = Number.isFinite(parsed) ? Math.floor(parsed) : highestUnlocked;
    if (idx < 0 || idx > highestUnlocked) return highestUnlocked;
    return idx;
  }

  function renderBattleStagingPanel() {
    const panel = $('battle-staging-panel');
    if (!panel) return;
    const safeStageIdx = getSafeCampaignStageIndex(AppState.selectedStageIndex, false);
    const stage = CAMPAIGN_STAGES[safeStageIdx] || CAMPAIGN_STAGES[0];
    const weather = getFieldWeatherByChapter(stage.chapter);
    const activeSquadCount = economy.state.formation.filter(Boolean).length;
    const squadPower = economy.getSquadPower();
    const failStreak = economy.getStageFailStreak(stage.id);

    panel.innerHTML = `
      <div class="rq-modal-shell w-full max-w-[360px] rounded-2xl p-4 shadow-2xl space-y-3 text-center">
        <div class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/40 text-[10px] font-extrabold uppercase tracking-widest text-amber-200">
          ${renderUiIcon('map', 'rq-icon-xs')} Battle Preparation
        </div>
        <div class="space-y-1">
          <h3 class="font-display text-base font-extrabold text-white tracking-wide">Stage ${stage.id}: ${stage.name}</h3>
          <p class="text-[11px] text-slate-300">
            Chapter ${stage.chapter} • ${stage.chapterName}
          </p>
        </div>
        <div class="flex items-center justify-center gap-1.5 flex-wrap">
          ${weather ? `<span class="px-2 py-0.5 rounded-full border text-[10px] font-extrabold inline-flex items-center gap-1 ${weather.badgeClass}">${renderIconGlyph(weather.icon, 'rq-icon-xs')} ${weather.name}</span>` : ''}
          ${stage.isBoss && stage.boss ? `<span class="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/50 text-rose-200 text-[10px] font-extrabold inline-flex items-center gap-1">${renderUiIcon('crown', 'rq-icon-xs')} ${stage.boss.title}</span>` : ''}
          <span class="rq-well-pill px-2 py-0.5 rounded-full text-[10px] font-bold text-amber-100">Squad ${activeSquadCount}/6 • PWR ${fmtNum(squadPower)}</span>
        </div>
        ${renderElementQuickRefPillHTML(false)}
        ${failStreak >= 2 ? `
          <div class="rounded-xl bg-emerald-500/15 border border-emerald-400/45 px-2.5 py-1.5 text-[10.5px] font-extrabold text-emerald-200 inline-flex items-center justify-center gap-1 w-full">
            ${renderUiIcon('flame', 'rq-icon-xs text-amber-300')} Retry Resolve Ready (+10% HP/ATK/DEF)
          </div>
        ` : ''}
        <div class="grid grid-cols-2 gap-2 pt-1">
          <button id="btn-staging-browse-realms" type="button" class="rq-btn-bronze py-2.5 px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1">
            ${renderUiIcon('map', 'rq-icon-xs text-amber-300')} Browse Realms
          </button>
          <button id="btn-staging-enter-stage" type="button" class="rq-btn-forged-gold py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1" ${activeSquadCount > 0 ? '' : 'disabled'}>
            ${renderUiIcon('swords', 'rq-icon-xs')} Enter ${stage.id}
          </button>
        </div>
      </div>
    `;

    bindElementQuickRefDismiss(panel);

    $('btn-staging-browse-realms')?.addEventListener('click', () => {
      SoundFX.playUiTab();
      returnToRealms('campaign');
    });
    $('btn-staging-enter-stage')?.addEventListener('click', () => {
      SoundFX.playUiFight();
      const launchIdx = getSafeCampaignStageIndex(AppState.selectedStageIndex, false);
      AppState.selectedStageIndex = launchIdx;
      enterRealmBattle({
        mode: 'campaign',
        stageIndex: launchIdx,
        useResolveBuff: failStreak >= 2,
        returnSubTab: 'campaign',
      });
    });
  }

  function syncIdleBattlePreviewIfMounted() {
    if (AppState.battleStatus === 'IDLE' && AppState.battleSession && AppState.battleContext?.mode === 'campaign') {
      setupBattlePreviewForStage(getSafeCampaignStageIndex(AppState.selectedStageIndex, false), false);
    } else if (AppState.activeTab === 'battle' && !AppState.battleSession && !AppState.realmEntryActive) {
      renderBattleStagingPanel();
    }
  }

  let _victoryStarTimers = [];

  function clearVictoryStarTimers() {
    while (_victoryStarTimers.length > 0) {
      clearTimeout(_victoryStarTimers.pop());
    }
  }

  function renderVictoryStarsStamped(starsEarned, opts = {}) {
    clearVictoryStarTimers();
    const host = $('result-stars');
    if (!host) return () => {};
    const earned = Math.max(0, Math.min(3, Math.floor(Number(starsEarned) || 0)));
    const reduceMotion = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    host.innerHTML = [1, 2, 3].map((i) => {
      const isEarned = i <= earned;
      const cls = isEarned
        ? (reduceMotion ? 'victory-star-slot is-earned is-stamped' : 'victory-star-slot is-earned')
        : 'victory-star-slot is-unearned';
      return `<span class="${cls}" data-star-index="${i}"><span class="victory-star-flare" aria-hidden="true"></span><span class="victory-star-glyph">★</span></span>`;
    }).join('');

    const startStamps = () => {
      clearVictoryStarTimers();
      if (reduceMotion) return;
      for (let i = 1; i <= earned; i++) {
        const delayMs = 220 + (i - 1) * 250;
        const tid = setTimeout(() => {
          const slot = host.querySelector(`[data-star-index="${i}"]`);
          if (!slot || !slot.isConnected) return;
          slot.classList.add('is-stamped');
          if (typeof SoundFX?.playVictoryStar === 'function') {
            SoundFX.playVictoryStar(i);
          } else {
            SoundFX?.playUiChime?.();
          }
        }, delayMs);
        _victoryStarTimers.push(tid);
      }
    };

    if (!opts.deferStart) {
      startStamps();
    }
    return startStamps;
  }

  function teardownBattleState() {
    clearVictoryStarTimers();
    BattleVfx?.resetActiveDashes?.();
    AppState.battleRunToken += 1;
    AppState.realmEntryToken += 1;
    AppState.realmEntryActive = false;
    AppState.battleSession = null;
    AppState.battleStatus = 'IDLE';
    AppState.selectedEnemyTargetId = null;
    AppState.hoveredEnemyId = null;
    closeBattleUnitInspector();
    resetBattleLog();
    $('battle-result-overlay')?.classList.add('hidden');
    $('realm-entry-overlay')?.classList.add('hidden');
    $('world-boss-hud')?.classList.add('hidden');
    ModesUI?.closeCardFlipModal(true);
    updateBattleLiveChrome();
  }

  function returnToRealms(subTabOverride = null, afterReturn = null) {
    const targetSub = subTabOverride || AppState.battleContext?.returnSubTab || AppState.realmsSubTab || 'campaign';
    teardownBattleState();
    switchTab('campaign', { silent: true });
    switchRealmsSubTab(targetSub);
    updateHeaderAndBadges();
    if (typeof afterReturn === 'function') {
      afterReturn();
    }
  }

  function exitBattleToTab(targetTab) {
    teardownBattleState();
    switchTab(targetTab, { silent: true });
    updateHeaderAndBadges();
  }

  function triggerEnterAnim(el, cls) {
    if (!el || !cls) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  function switchTab(tabName, options = {}) {
    if (!options.silent && tabName !== 'battle') SoundFX.playUiTab();
    closeExplainPopover();
    const prevTab = AppState.activeTab;
    AppState.activeTab = tabName;
    if (AppState.utilityDrawerOpen) setUtilityDrawerOpen(false);
    $('app-shell')?.classList.toggle('is-battle-fullscreen', tabName === 'battle');

    ['battle', 'squad', 'summon', 'campaign'].forEach((t) => {
      $(`view-${t}`).classList.toggle('hidden', t !== tabName);
    });

    if (tabName !== 'battle' && tabName !== prevTab) {
      triggerEnterAnim($(`view-${tabName}`), 'ui-view-enter');
    }

    document.querySelectorAll('.nav-btn[data-tab]').forEach((btn) => {
      const active = btn.dataset.tab === tabName;
      btn.classList.toggle('is-active-tab', active);
      btn.classList.toggle('text-slate-400', !active);
    });

    if (tabName !== 'battle') {
      closeBattleUnitInspector();
      setBattleLogOpen(false);
    }
    if (tabName !== 'campaign') {
      CampaignMap?.stopParticles?.();
    }
    if (tabName === 'squad') renderSquadScreen();
    if (tabName === 'summon') {
      renderSummonScreen();
      if (!options.silent) {
        maybeShowModeIntro('summon', { anchorEl: $('summon-banner-tabs') || $('view-summon'), align: 'top-center' });
      }
    }
    if (tabName === 'campaign') renderActiveRealmsView();
    if (tabName === 'battle') {
      updateBattleLiveChrome();
      if (!options.skipBgm && AppState.battleStatus !== 'ENDED') {
        BgmPlayer.play(resolveBattleBgmTrack(), { fadeSec: 0.85 });
      }
    } else if (!options.skipBgm) {
      BgmPlayer.play('menu', { fadeSec: 0.85 });
    }
  }

  function getModesUiContext() {
    return {
      economy,
      SoundFX,
      fmtNum,
      showToast,
      switchTab,
      returnToRealms,
      closeExplainPopover,
      maybeShowModeIntro,
      renderRelicLootCardHTML,
      renderFormationPresetBarHTML,
      bindFormationPresetBar,
      startSpireFloor: (floorNum) => {
        enterRealmBattle({ mode: 'spire', spireFloor: floorNum, returnSubTab: 'spire' });
      },
      startWorldBossTrial: () => {
        enterRealmBattle({ mode: 'worldboss', returnSubTab: 'worldboss' });
      },
      startArenaMatch: (opponentId) => {
        enterRealmBattle({ mode: 'arena', arenaOpponentId: opponentId, returnSubTab: 'arena' });
      },
      startFriendDuel: (challenge, weatherId = 'clear') => {
        enterRealmBattle({ mode: 'friend_duel', duelChallenge: challenge, duelWeatherId: weatherId, returnSubTab: 'arena' });
      },
      onSpireBuffPicked: () => {
        updateHeaderAndBadges();
        if (AppState.activeTab === 'campaign' && AppState.realmsSubTab === 'spire') {
          renderActiveRealmsView();
        }
      },
      onCardFlipDone: () => {
        returnToRealms(AppState.battleContext?.returnSubTab || 'campaign');
      },
    };
  }

  function switchRealmsSubTab(subTab, options = {}) {
    const prevSub = AppState.realmsSubTab;
    const requested = ['campaign', 'spire', 'worldboss', 'arena'].includes(subTab) ? subTab : 'campaign';
    const unlocks = economy.getModeUnlocks ? economy.getModeUnlocks() : { campaign: true, spire: true, worldboss: true, arena: true, requirements: {} };
    if (requested !== 'campaign' && !unlocks[requested]) {
      const lockedAnchor = options.anchorEl || document.querySelector(`.realms-sub-btn[data-realms-sub="${requested}"]`);
      showModeLockedPopover(requested, lockedAnchor);
      if (prevSub && prevSub !== requested && (prevSub === 'campaign' || unlocks[prevSub])) {
        syncRealmsSubTabLocks();
        return;
      }
      AppState.realmsSubTab = 'campaign';
    } else {
      closeExplainPopover();
      AppState.realmsSubTab = requested;
    }
    const sub = AppState.realmsSubTab;

    $('campaign-list')?.classList.toggle('hidden', sub !== 'campaign');
    $('spire-view')?.classList.toggle('hidden', sub !== 'spire');
    $('worldboss-view')?.classList.toggle('hidden', sub !== 'worldboss');
    $('arena-view')?.classList.toggle('hidden', sub !== 'arena');
    $('campaign-header-badges')?.classList.toggle('invisible', sub !== 'campaign');
    $('campaign-header-badges')?.classList.toggle('pointer-events-none', sub !== 'campaign');

    if (sub !== prevSub) {
      const targetViewId = sub === 'campaign' ? 'campaign-list' : `${sub}-view`;
      triggerEnterAnim($(targetViewId), 'ui-view-enter');
    }

    const titleMap = {
      campaign: [
        AppState.campaignDifficulty === 'nightmare' ? 'NIGHTMARE REALMS' : 'CAMPAIGN REALMS',
        AppState.campaignDifficulty === 'nightmare'
          ? 'Lv. 28–50 Nightmare • Dual Boss Passives & Guaranteed Epic/Mythic Relics'
          : 'Clear stages to earn Gold, XP & Aether Gems',
      ],
      spire: ['AETHER SPIRE', '15-floor gauntlet • HP, Rage & Blessings carry across floors'],
      worldboss: [
        'WORLD BOSS TRIAL',
        `10-round Damage Trial vs ${economy.getActiveWorldBossConfig?.()?.name || 'World Boss'} • Stagger Break & Weekly Chests`,
      ],
      arena: ['AETHER ARENA', 'Challenge rival squads or share offline ARDUEL Friend Codes'],
    };
    const [title, subtitle] = titleMap[sub];
    if ($('realms-header-title')) $('realms-header-title').textContent = title;
    if ($('realms-header-subtitle')) $('realms-header-subtitle').textContent = subtitle;

    const subThemeClasses = {
      campaign: ['bg-amber-500/25', 'border-amber-400/70', 'text-amber-200', 'shadow-sm'],
      spire: ['bg-amber-500/25', 'border-amber-400/70', 'text-amber-200', 'shadow-sm'],
      worldboss: ['bg-rose-500/25', 'border-rose-400/70', 'text-rose-200', 'shadow-sm'],
      arena: ['bg-orange-500/25', 'border-amber-400/75', 'text-amber-100', 'shadow-sm'],
    };
    const allThemeTokens = [...new Set(Object.values(subThemeClasses).flat())];

    document.querySelectorAll('.realms-sub-btn').forEach((btn) => {
      const key = btn.dataset.realmsSub;
      const active = key === sub;
      btn.classList.remove(...allThemeTokens, 'border-transparent', 'text-slate-400');
      btn.classList.toggle('is-active', active);
      if (active) {
        btn.classList.add(...(subThemeClasses[key] || subThemeClasses.campaign));
      } else {
        btn.classList.add('border-transparent', 'text-slate-400');
      }
    });

    renderActiveRealmsView();

    if (sub !== 'campaign' && AppState.activeTab === 'campaign' && !options.silent) {
      const subBtn = document.querySelector(`.realms-sub-btn[data-realms-sub="${sub}"]`);
      maybeShowModeIntro(sub, { anchorEl: subBtn, align: subBtn ? 'anchor' : 'top-center' });
    }
  }

  function renderActiveRealmsView() {
    const sub = AppState.realmsSubTab || 'campaign';
    if (sub !== 'campaign') {
      CampaignMap?.stopParticles?.();
    }
    if (sub === 'spire') {
      ModesUI?.renderSpireView(getModesUiContext());
    } else if (sub === 'worldboss') {
      ModesUI?.renderWorldBossView(getModesUiContext());
    } else if (sub === 'arena') {
      ModesUI?.renderArenaView(getModesUiContext());
    } else {
      renderCampaignScreen();
    }
  }

  // ========================================================================
  // BATTLE SCREEN ENGINE & RENDERING
  // ========================================================================

  function buildEnemyBlueprintsForStage(stage) {
    return stage.enemies.map((e, idx) => {
      const template = CREATURE_MAP[e.templateId];
      const levelMult = 1 + (e.level - 1) * 0.08;
      const clampedStars = Math.max(1, Math.min(5, Math.floor(Number(e.stars) || 1)));
      const starMult = STAR_MULTIPLIERS[clampedStars]?.statMult ?? 1.0;
      const mult = levelMult * starMult * (e.scale ?? 1.0);
      const stats = {
        hp: Math.round(template.baseStats.hp * mult),
        atk: Math.round(template.baseStats.atk * mult),
        def: Math.round(template.baseStats.def * mult),
        spd: Math.round(template.baseStats.spd * (1 + (e.stars - 1) * 0.04)),
        critRate: template.baseStats.critRate,
        critDmg: template.baseStats.critDmg,
      };
      const isBossUnit = Boolean(stage.isBoss && e.isBossUnit);
      const bossPassive = isBossUnit && stage.boss
        ? {
            id: stage.boss.passiveId,
            name: stage.boss.passiveName,
            desc: stage.boss.passiveDesc,
            title: stage.boss.title,
          }
        : null;
      const bossPassives = isBossUnit && Array.isArray(stage.boss?.passives) && stage.boss.passives.length > 0
        ? stage.boss.passives
        : null;
      return buildCombatBlueprint(template, stats, e.slot, `E_${idx}_${e.templateId}`, e.level, e.stars, {
        isBoss: isBossUnit,
        bossPassive,
        bossPassives,
      });
    });
  }

  function buildPlayerBlueprints() {
    const squad = economy.getActiveSquad();
    return squad
      .filter((s) => !s.empty && s.creature)
      .map((s) =>
        buildCombatBlueprint(
          s.creature,
          s.creature.stats,
          s.slotIndex,
          `P_${s.slotIndex}_${s.creature.id}`,
          s.creature.level,
          s.creature.stars,
          { relicEffects: s.creature.relicEffects }
        )
      );
  }

  const BACKDROP_READABILITY_SCRIM =
    'radial-gradient(ellipse 92% 86% at 50% 54%, rgba(10, 9, 8, 0.14) 0%, rgba(10, 9, 8, 0.56) 100%), linear-gradient(180deg, rgba(10, 9, 8, 0.50) 0%, rgba(10, 9, 8, 0.24) 52%, rgba(10, 9, 8, 0.58) 100%)';
  const REALM_ENTRY_SCRIM =
    'linear-gradient(180deg, rgba(10, 9, 8, 0.68) 0%, rgba(14, 12, 11, 0.54) 48%, rgba(10, 9, 8, 0.90) 100%)';

  const BACKDROP_MANIFEST = Object.freeze({
    chapter_1: {
      candidates: ['assets/backdrops/chapter_1.webp', 'assets/backdrops/chapter_1.jpg'],
      widescreen: true,
      fallbackTheme: 'caldera',
    },
    chapter_2: {
      candidates: ['assets/backdrops/chapter_2.webp', 'assets/backdrops/chapter_2.jpg'],
      widescreen: true,
      fallbackTheme: 'abyss',
    },
    chapter_3: {
      candidates: ['assets/backdrops/chapter_3.webp', 'assets/backdrops/chapter_3.jpg'],
      widescreen: true,
      fallbackTheme: 'verdant',
    },
    chapter_4: {
      candidates: ['assets/backdrops/chapter_4.webp', 'assets/backdrops/chapter_4.jpg'],
      widescreen: true,
      fallbackTheme: 'eclipse',
    },
    chapter_5: {
      candidates: ['assets/backdrops/realm_tempest_citadel.webp', 'assets/backdrops/realm_tempest_citadel.jpg', 'assets/backdrops/chapter_3.webp'],
      widescreen: true,
      fallbackTheme: 'tempest',
    },
    boss_pyroclast_caldera: {
      candidates: ['assets/backdrops/boss_pyroclast_caldera.webp', 'assets/backdrops/boss_pyroclast_caldera.jpg', 'assets/backdrops/chapter_1.webp'],
      widescreen: true,
      fallbackTheme: 'caldera',
    },
    boss_leviathan_trench: {
      candidates: ['assets/backdrops/boss_leviathan_trench.webp', 'assets/backdrops/boss_leviathan_trench.jpg', 'assets/backdrops/chapter_2.webp'],
      widescreen: true,
      fallbackTheme: 'abyss',
    },
    boss_aethel_nyx_reliquary: {
      candidates: ['assets/backdrops/boss_aethel_nyx_reliquary.webp', 'assets/backdrops/boss_aethel_nyx_reliquary.jpg', 'assets/backdrops/chapter_4.webp'],
      widescreen: true,
      fallbackTheme: 'eclipse',
    },
    realm_tempest_citadel: {
      candidates: ['assets/backdrops/realm_tempest_citadel.webp', 'assets/backdrops/realm_tempest_citadel.jpg', 'assets/backdrops/chapter_3.webp'],
      widescreen: true,
      fallbackTheme: 'tempest',
    },
    hub_reliquary_sanctum: {
      candidates: ['assets/backdrops/hub_reliquary_sanctum.webp', 'assets/backdrops/hub_reliquary_sanctum.jpg'],
      widescreen: true,
      fallbackTheme: 'sanctum',
    },
    sanctuary_dragon_vault: {
      candidates: ['assets/backdrops/sanctuary_dragon_vault.webp', 'assets/backdrops/sanctuary_dragon_vault.jpg'],
      widescreen: true,
      fallbackTheme: 'sanctum',
    },
    summon_monolith_altar: {
      candidates: ['assets/backdrops/summon_monolith_altar.webp', 'assets/backdrops/summon_monolith_altar.jpg'],
      widescreen: true,
      fallbackTheme: 'eclipse',
    },
    title_reliquary_vault: {
      candidates: ['assets/backdrops/title_reliquary_vault.webp', 'assets/backdrops/title_reliquary_vault.jpg'],
      widescreen: true,
      fallbackTheme: 'sanctum',
    },
  });

  const chapterBackdropCache = new Map(); // backdropKey -> resolved URL string | 'missing'
  let backdropRequestToken = 0;

  function normalizeBackdropSpec(keyOrChapter) {
    if (typeof keyOrChapter === 'string' && BACKDROP_MANIFEST[keyOrChapter]) {
      return { key: keyOrChapter, ...BACKDROP_MANIFEST[keyOrChapter] };
    }
    const chapterKey = Number(keyOrChapter);
    if (!Number.isFinite(chapterKey) || chapterKey <= 0) return null;
    const manifestKey = `chapter_${chapterKey}`;
    if (BACKDROP_MANIFEST[manifestKey]) {
      return { key: manifestKey, ...BACKDROP_MANIFEST[manifestKey] };
    }
    return {
      key: manifestKey,
      candidates: [
        `assets/backdrops/chapter_${chapterKey}.webp`,
        `assets/backdrops/chapter_${chapterKey}.jpg`,
        `assets/backdrops/chapter_${chapterKey}.png`,
      ],
      widescreen: true,
      fallbackTheme: chapterKey === 1
        ? 'caldera'
        : chapterKey === 2
          ? 'abyss'
          : chapterKey === 3
            ? 'verdant'
            : chapterKey === 4
              ? 'eclipse'
              : 'sanctum',
    };
  }

  function resolveStageBackdropKey(stage) {
    if (!stage) return 1;
    if (stage.chapter === 5 || stage.id === '3-3' || stage.id === 'N3-3') return 'realm_tempest_citadel';
    return stage.chapter || 1;
  }

  function resolveWorldBossBackdropKey(cfg) {
    if (!cfg) return 'boss_leviathan_trench';
    if (cfg.id === 'pyroclast') return 'boss_pyroclast_caldera';
    if (cfg.id === 'aether_leviathan') return 'boss_leviathan_trench';
    if (cfg.id === 'aethel_nyx') return 'boss_aethel_nyx_reliquary';
    return cfg.chapter || 2;
  }

  function resolveSpireBackdropKey(floorDef) {
    if (!floorDef) return 1;
    if (floorDef.chapter === 3 || floorDef.weatherId === 'static_storm') return 'realm_tempest_citadel';
    return floorDef.chapter || 1;
  }

  function resolveArenaBackdropKey(opp) {
    if (!opp) return 4;
    if (opp.id === 'arena_d4' || opp.id === 'arena_p4' || opp.weatherId === 'static_storm') {
      return 'realm_tempest_citadel';
    }
    return opp.chapter || 4;
  }

  function clearChapterBackdrop(arena) {
    if (!arena) return;
    arena.classList.remove('has-chapter-backdrop', 'is-widescreen-backdrop');
    arena.style.backgroundImage = '';
    delete arena.dataset.backdropChapter;
    delete arena.dataset.backdropKey;
  }

  function resolveChapterBackdropUrl(keyOrChapter) {
    const spec = normalizeBackdropSpec(keyOrChapter);
    if (!spec) return Promise.resolve(null);

    const cached = chapterBackdropCache.get(spec.key);
    if (cached && cached !== 'missing') return Promise.resolve(cached);
    if (cached === 'missing') return Promise.resolve(null);

    const candidates = spec.candidates;

    return new Promise((resolve) => {
      const tryCandidate = (idx) => {
        if (idx >= candidates.length) {
          chapterBackdropCache.set(spec.key, 'missing');
          resolve(null);
          return;
        }
        const url = candidates[idx];
        const probe = new Image();
        probe.onload = () => {
          chapterBackdropCache.set(spec.key, url);
          resolve(url);
        };
        probe.onerror = () => tryCandidate(idx + 1);
        probe.src = url;
      };
      tryCandidate(0);
    });
  }

  function preloadImageAsset(url) {
    if (!url) return Promise.resolve(false);
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(true);
      img.onerror = () => resolve(false);
      img.src = url;
    });
  }

  function hydrateShrineBackdrops() {
    const shell = $('app-shell');
    if (!shell) return;
    const toCssUrl = (relPath) => `url("../${String(relPath).replace(/^\.\//, '')}")`;
    resolveChapterBackdropUrl('sanctuary_dragon_vault').then((url) => {
      if (url) {
        shell.style.setProperty('--sanctuary-vault-bg', toCssUrl(url));
        shell.dataset.hasSanctuaryVault = '1';
      }
    });
    resolveChapterBackdropUrl('summon_monolith_altar').then((url) => {
      if (url) {
        shell.style.setProperty('--summon-altar-bg', toCssUrl(url));
        shell.dataset.hasSummonAltar = '1';
      }
    });
    resolveChapterBackdropUrl('title_reliquary_vault').then((url) => {
      if (url) {
        shell.style.setProperty('--title-vault-bg', toCssUrl(url));
        shell.dataset.hasTitleVault = '1';
      }
    });
  }

  // ========================================================================
  // LIVING IN-ENGINE BLACK VELVET TITLE SCREEN (v1.9.6)
  // ========================================================================

  const TITLE_ICONIC_LINEUP = Object.freeze([
    'shadow_striker_nyxblade',
    'fire_controller_cinderhex',
    'electric_controller_voltchimera',
    'light_support_seraphael',
  ]);

  function isReturningPlayerSave() {
    const campCleared = Object.keys(economy.state.campaign?.cleared || {}).length;
    if (campCleared > 0) return true;
    const nmCleared = Object.keys(economy.state.nightmare?.cleared || {}).length;
    if (nmCleared > 0) return true;
    if ((economy.state.totalPulls || 0) > 0) return true;
    const rosterList = Object.values(economy.state.roster || {});
    if (rosterList.length > 3) return true;
    if (rosterList.some((u) => Number(u?.level || 1) > 1 || Number(u?.awakening || 0) > 0)) return true;
    if (economy.state.ftue?.completed || economy.state.ftue?.claimedBonus) return true;
    return false;
  }

  function getTitleScreenLineup(returning) {
    if (!returning) {
      return {
        left: [
          { id: TITLE_ICONIC_LINEUP[0], stars: 5, depth: 'outer', delay: '-0.4s', dur: '4.4s' },
          { id: TITLE_ICONIC_LINEUP[1], stars: 5, depth: 'inner', delay: '-1.6s', dur: '3.9s' },
        ],
        right: [
          { id: TITLE_ICONIC_LINEUP[2], stars: 5, depth: 'inner', delay: '-0.9s', dur: '4.1s' },
          { id: TITLE_ICONIC_LINEUP[3], stars: 5, depth: 'outer', delay: '-2.2s', dur: '4.6s' },
        ],
      };
    }

    const rarityRank = { [RARITY.MYTHIC]: 3, [RARITY.EPIC]: 2, [RARITY.RARE]: 1 };
    const seen = new Set();
    const deployedIds = (economy.state.formation || []).filter((id) => {
      if (!id || seen.has(id) || !CREATURE_MAP[id]) return false;
      seen.add(id);
      return true;
    });

    const ranked = deployedIds
      .map((id, idx) => {
        const c = CREATURE_MAP[id];
        const owned = economy.state.roster?.[id];
        return {
          id,
          stars: Number(owned?.stars || c?.baseStars || 3),
          score: (rarityRank[c?.rarity] || 1) * 10000 + Number(owned?.level || 1) * 100 + Number(owned?.stars || 3) * 20 - idx,
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 4);

    if (ranked.length === 0) {
      return getTitleScreenLineup(false);
    }

    const left = [];
    const right = [];
    if (ranked[0]) left.push({ id: ranked[0].id, stars: ranked[0].stars, depth: 'inner', delay: '-1.4s', dur: '3.9s' });
    if (ranked[1]) right.push({ id: ranked[1].id, stars: ranked[1].stars, depth: 'inner', delay: '-0.7s', dur: '4.1s' });
    if (ranked[2]) left.unshift({ id: ranked[2].id, stars: ranked[2].stars, depth: 'outer', delay: '-0.3s', dur: '4.5s' });
    if (ranked[3]) right.push({ id: ranked[3].id, stars: ranked[3].stars, depth: 'outer', delay: '-2.1s', dur: '4.6s' });

    return { left, right };
  }

  function renderTitleGuardianWingHTML(entries) {
    return entries.map((entry) => {
      const c = CREATURE_MAP[entry.id];
      if (!c) return '';
      return `
        <div class="title-guardian is-${entry.depth}" data-guardian-id="${c.id}" data-element="${c.element}" style="--title-float-dur: ${entry.dur}; --title-float-delay: ${entry.delay};">
          <div class="title-guardian-sprite">
            ${renderCreatureSVG(c.id, entry.stars, { bare: true })}
          </div>
        </div>
      `;
    }).join('');
  }

  function renderTitleScreen() {
    const overlay = $('title-screen-overlay');
    if (!overlay || AppState.titleDismissed) return;

    const returning = isReturningPlayerSave();
    const lineup = getTitleScreenLineup(returning);
    const leftHost = $('title-flank-left');
    const rightHost = $('title-flank-right');

    if (leftHost) {
      leftHost.classList.toggle('is-single-unit', lineup.left.length === 1);
      leftHost.innerHTML = renderTitleGuardianWingHTML(lineup.left);
    }
    if (rightHost) {
      rightHost.classList.toggle('is-single-unit', lineup.right.length === 1);
      rightHost.innerHTML = renderTitleGuardianWingHTML(lineup.right);
    }

    const enterBtn = $('btn-title-enter');
    if (enterBtn) {
      enterBtn.textContent = returning ? 'Continue' : 'Begin Journey';
    }

    const statusEl = $('title-save-status');
    if (statusEl) {
      if (returning) {
        const hiIdx = Math.min(
          Math.max(0, Number(economy.state.campaign?.highestUnlockedIndex || 0)),
          Math.max(0, CAMPAIGN_STAGES.length - 1)
        );
        const chapter = CAMPAIGN_STAGES[hiIdx]?.chapter || 1;
        const pwr = economy.getSquadPower();
        statusEl.textContent = `Ch.${chapter} • PWR ${fmtNum(pwr)}`;
        statusEl.classList.remove('hidden');
      } else {
        statusEl.textContent = '';
        statusEl.classList.add('hidden');
      }
    }

    overlay.classList.remove('hidden', 'is-dismissing');
  }

  function dismissTitleScreen({ immediate = false } = {}) {
    const overlay = $('title-screen-overlay');
    if (!overlay || AppState.titleDismissed || AppState.titleDismissing) return;

    AppState.titleDismissing = true;

    if (immediate) {
      AppState.titleDismissed = true;
      AppState.titleDismissing = false;
      overlay.classList.remove('is-dismissing');
      overlay.classList.add('hidden');
      return;
    }

    // Unlock WebAudio & iOS Safari playback synchronously inside the user gesture
    SoundFX.unlock();
    BgmPlayer.unlock();
    SoundFX.playUiChime();
    if (BgmPlayer.enabled && BgmPlayer.volume > 0) {
      BgmPlayer.play('menu', { fadeSec: 0.95 });
    }

    overlay.classList.add('is-dismissing');
    setTimeout(() => {
      AppState.titleDismissed = true;
      AppState.titleDismissing = false;
      overlay.classList.remove('is-dismissing');
      overlay.classList.add('hidden');
    }, 300);
  }

  function applyArenaBackdrop(keyOrChapter) {
    const arena = $('battle-arena');
    if (!arena) return;

    const spec = normalizeBackdropSpec(keyOrChapter);
    if (!spec) {
      clearChapterBackdrop(arena);
      delete arena.dataset.backdropTheme;
      return;
    }

    arena.dataset.backdropTheme = spec.fallbackTheme;
    const token = ++backdropRequestToken;
    const applyLoadedUrl = (targetArena, url) => {
      const isWidescreen = Boolean(spec.widescreen);
      targetArena.style.backgroundImage = `${BACKDROP_READABILITY_SCRIM}, url("${url}")`;
      targetArena.classList.toggle('is-widescreen-backdrop', isWidescreen);
      targetArena.classList.toggle('has-chapter-backdrop', !isWidescreen);
      targetArena.dataset.backdropChapter = String(keyOrChapter);
      targetArena.dataset.backdropKey = spec.key;
    };

    const cached = chapterBackdropCache.get(spec.key);
    if (cached && cached !== 'missing') {
      applyLoadedUrl(arena, cached);
      return;
    }
    if (cached === 'missing') {
      clearChapterBackdrop(arena);
      return;
    }

    clearChapterBackdrop(arena);
    resolveChapterBackdropUrl(keyOrChapter).then((url) => {
      if (token !== backdropRequestToken) return;
      const currentArena = $('battle-arena');
      if (!currentArena) return;
      if (!url) {
        clearChapterBackdrop(currentArena);
        return;
      }
      applyLoadedUrl(currentArena, url);
    });
  }

  function applyChapterBackdrop(chapter) {
    applyArenaBackdrop(chapter);
  }

  function buildRealmEntryMeta(descriptor) {
    const mode = descriptor.mode || 'campaign';
    if (mode === 'worldboss') {
      const wbStatus = economy.getWorldBossStatus();
      const cfg = wbStatus.activeBoss || WORLD_BOSS_CONFIG;
      if (!cfg) return null;
      if (wbStatus.attemptsRemaining <= 0) {
        showToast('No World Boss attempts left today! Resets at midnight.', 'warn');
        return null;
      }
      const playerBps = buildPlayerBlueprints();
      if (!playerBps.length) {
        showToast('Assign at least 1 guardian in Squad first!', 'warn');
        switchTab('squad');
        return null;
      }
      const weather = getFieldWeatherById(cfg.weatherId) || getFieldWeatherByChapter(cfg.chapter || 2);
      const preloadSprites = [`assets/sprites/${cfg.spriteId || cfg.templateId}.webp`];
      if (cfg.mechanic === 'molten_cores') {
        preloadSprites.push('assets/sprites/boss_molten_core.webp');
      }
      return {
        mode,
        returnSubTab: 'worldboss',
        chapter: cfg.chapter || 2,
        backdropKey: resolveWorldBossBackdropKey(cfg),
        weather,
        modeKicker: `${renderUiIcon('dragon', 'rq-icon-xs')} ${wbStatus.isPracticeOverride ? 'WORLD BOSS PRACTICE TRIAL' : 'WORLD BOSS DAMAGE TRIAL'}`,
        stageLabel: `${cfg.name} (10 Rounds)`,
        bossLabel: `${renderUiIcon('crown', 'rq-icon-xs')} ${cfg.title} • ${cfg.mechanicName || '3-Phase Escalation'}`,
        isBossEncounter: true,
        preloadSprites,
        useResolveBuff: false,
      };
    }

    if (mode === 'spire') {
      const floorDef = economy.getSpireFloorDef(descriptor.spireFloor);
      if (!floorDef) return null;
      const spireStatus = economy.getSpireStatus();
      if (spireStatus.pendingBuffs.length > 0) {
        showToast('Pick your Run Blessing before climbing the next floor!', 'warn');
        switchTab('campaign', { silent: true });
        switchRealmsSubTab('spire');
        ModesUI?.openSpireBuffModal(getModesUiContext());
        return null;
      }
      const livingBps = buildPlayerBlueprints().filter((bp) => {
        const carry = spireStatus.unitCarry?.[bp.templateId];
        return !carry || (carry.alive !== false && carry.hpPct > 0);
      });
      if (!livingBps.length) {
        showToast('All deployed guardians are KO in Spire! Swap bench units or start a New Run.', 'warn');
        switchTab('campaign', { silent: true });
        switchRealmsSubTab('spire');
        return null;
      }
      const weather = getFieldWeatherById(floorDef.weatherId) || getFieldWeatherByChapter(floorDef.chapter || 1);
      return {
        mode,
        returnSubTab: 'spire',
        chapter: floorDef.chapter || 1,
        backdropKey: resolveSpireBackdropKey(floorDef),
        weather,
        modeKicker: floorDef.isEndless
          ? `${renderUiIcon('infinity', 'rq-icon-xs')} ENDLESS MIRROR SPIRE • F${floorDef.floor}`
          : `${renderUiIcon('spire', 'rq-icon-xs')} AETHER SPIRE • FLOOR ${floorDef.floor}`,
        stageLabel: floorDef.name,
        bossLabel: floorDef.isBoss && floorDef.boss
          ? `${renderUiIcon('crown', 'rq-icon-xs')} ${floorDef.boss.title} • ${floorDef.boss.passiveName}`
          : floorDef.archetypeTag
            ? `${renderUiIcon('infinity', 'rq-icon-xs')} Mirror Archetype: ${floorDef.archetypeTag}`
            : null,
        isBossEncounter: Boolean(floorDef.isBoss),
        useResolveBuff: false,
      };
    }

    if (mode === 'arena') {
      const opp = (ARENA_OPPONENTS || []).find((o) => o.id === descriptor.arenaOpponentId);
      if (!opp) return null;
      const arenaStatus = economy.getArenaStatus();
      if (arenaStatus.ticketsRemaining <= 0) {
        showToast('No Arena challenges left today! Resets at midnight.', 'warn');
        return null;
      }
      if (!buildPlayerBlueprints().length) {
        showToast('Deploy at least 1 Guardian in Squad first.', 'warn');
        switchTab('squad');
        return null;
      }
      const weather = getFieldWeatherById(opp.weatherId) || getFieldWeatherByChapter(opp.chapter || 4);
      return {
        mode,
        returnSubTab: 'arena',
        chapter: opp.chapter || 4,
        backdropKey: resolveArenaBackdropKey(opp),
        weather,
        modeKicker: `${renderUiIcon('swords', 'rq-icon-xs')} AETHER ARENA • ${renderUiIcon('trophy', 'rq-icon-xs')} ${opp.rating}`,
        stageLabel: `${opp.commander}'s ${opp.name}`,
        bossLabel: opp.tag ? `Challenger Style: ${opp.tag}` : null,
        isBossEncounter: false,
        useResolveBuff: false,
      };
    }

    if (mode === 'friend_duel') {
      const challenge = descriptor.duelChallenge;
      if (!challenge || !Array.isArray(challenge.units) || !challenge.units.length) return null;
      if (!buildPlayerBlueprints().length) {
        showToast('Deploy at least 1 Guardian in Squad first.', 'warn');
        switchTab('squad');
        return null;
      }
      const weatherId = descriptor.duelWeatherId || 'clear';
      const weather = weatherId !== 'clear' ? getFieldWeatherById(weatherId) : null;
      return {
        mode,
        returnSubTab: 'arena',
        chapter: weather?.chapter || 4,
        weather,
        modeKicker: `${renderUiIcon('duel', 'rq-icon-xs')} OFFLINE FRIEND DUEL`,
        stageLabel: `vs ${challenge.commander}`,
        bossLabel: `Opponent PWR ${fmtNum(challenge.power)} • 0 Tickets`,
        isBossEncounter: false,
        useResolveBuff: false,
      };
    }

    if (mode === 'nightmare') {
      const nmStages = NIGHTMARE_CAMPAIGN_STAGES || [];
      if (!nmStages.length) return null;
      if (!economy.isNightmareUnlocked()) {
        showToast('Clear Normal Stage 4-3 to unlock Nightmare Campaign!', 'warn');
        return null;
      }
      if (!buildPlayerBlueprints().length) {
        showToast('Deploy at least 1 Guardian in Squad first.', 'warn');
        switchTab('squad');
        return null;
      }
      const idx = getSafeCampaignStageIndex(descriptor.stageIndex ?? AppState.selectedNightmareIndex, true);
      const stage = nmStages[idx];
      const failStreak = economy.getStageFailStreak(stage.id);
      const useResolve = Boolean(descriptor.useResolveBuff && failStreak >= 2);
      const weather = getNightmareWeatherByChapter(stage.chapter);
      return {
        mode,
        returnSubTab: 'campaign',
        stageIndex: idx,
        chapter: stage.chapter || 1,
        backdropKey: resolveStageBackdropKey(stage),
        weather,
        modeKicker: `${renderUiIcon('flame', 'rq-icon-xs text-rose-300')} NIGHTMARE ${stage.id} • CHAPTER ${stage.chapter}`,
        stageLabel: stage.name,
        bossLabel: stage.isBoss && stage.boss ? `${renderUiIcon('crown', 'rq-icon-xs')} ${stage.boss.title} • ${stage.boss.passiveName}` : null,
        isBossEncounter: Boolean(stage.isBoss),
        useResolveBuff: useResolve,
      };
    }

    // Default: Normal Campaign
    if (!buildPlayerBlueprints().length) {
      showToast('Deploy at least 1 Guardian in Squad first.', 'warn');
      switchTab('squad');
      return null;
    }
    const idx = descriptor.allowLocked
      ? Math.max(0, Math.min(CAMPAIGN_STAGES.length - 1, descriptor.stageIndex ?? AppState.selectedStageIndex))
      : getSafeCampaignStageIndex(descriptor.stageIndex ?? AppState.selectedStageIndex, false);
    const stage = CAMPAIGN_STAGES[idx];
    const failStreak = economy.getStageFailStreak(stage.id);
    const useResolve = Boolean(descriptor.useResolveBuff && failStreak >= 2);
    const weather = getFieldWeatherByChapter(stage.chapter);
    return {
      mode: 'campaign',
      returnSubTab: 'campaign',
      stageIndex: idx,
      chapter: stage.chapter || 1,
      backdropKey: resolveStageBackdropKey(stage),
      weather,
      modeKicker: `${renderUiIcon('map', 'rq-icon-xs')} STAGE ${stage.id} • CHAPTER ${stage.chapter}`,
      stageLabel: stage.name,
      bossLabel: stage.isBoss && stage.boss ? `${renderUiIcon('crown', 'rq-icon-xs')} ${stage.boss.title} • ${stage.boss.passiveName}` : null,
      isBossEncounter: Boolean(stage.isBoss),
      useResolveBuff: useResolve,
    };
  }

  function resetViewportScroll() {
    try { window.scrollTo(0, 0); } catch {}
    if (document.documentElement) document.documentElement.scrollLeft = 0;
    if (document.body) document.body.scrollLeft = 0;
    const shell = $('app-shell');
    if (shell) shell.scrollLeft = 0;
    const battleView = $('view-battle');
    if (battleView) battleView.scrollLeft = 0;
  }

  function formatCheckInClaimSummary(res) {
    if (!res) return '';
    const parts = [];
    if (res.gold) parts.push(`+${fmtNum(res.gold)} Gold`);
    if (res.xp) parts.push(`+${fmtNum(res.xp)} XP`);
    if (res.gems) parts.push(`+${fmtNum(res.gems)} Gems`);
    if (res.universalShards) parts.push(`+${fmtNum(res.universalShards)} Univ. Shards`);
    if (res.relicDust) parts.push(`+${fmtNum(res.relicDust)} Relic Dust`);
    if (res.droppedRelic) {
      const rName = typeof getRelicName === 'function'
        ? getRelicName(res.droppedRelic.setId, res.droppedRelic.slot)
        : `${res.droppedRelic.rarity} Relic`;
      parts.push(`${res.droppedRelic.rarity} ${rName}`);
    }
    return parts.join(', ');
  }

  function renderDefeatCoachCard(containerEl, context = {}, appliedNote = null) {
    if (!containerEl) return;
    const diag = economy.getDefeatDiagnosis ? economy.getDefeatDiagnosis(context) : null;
    if (!diag) {
      containerEl.innerHTML = '';
      return;
    }

    const appliedBadgeHTML = appliedNote
      ? `<div class="defeat-coach-gain">${renderUiIcon('spark', 'rq-icon-xs text-emerald-300')} <span>${appliedNote}</span></div>`
      : '';

    const ctaHTML = diag.cta && diag.action
      ? `<button type="button" id="btn-defeat-coach-action" class="defeat-coach-btn btn-gold shrink-0">${diag.cta}</button>`
      : '';

    containerEl.innerHTML = `
      <div class="defeat-coach-card">
        ${appliedBadgeHTML}
        <div class="defeat-coach-row">
          <div class="defeat-coach-icon">${renderUiIcon(diag.icon || 'target', 'rq-icon-md text-amber-300')}</div>
          <div class="defeat-coach-copy">
            <div class="defeat-coach-title">${diag.title}</div>
            <div class="defeat-coach-text">${diag.text}</div>
          </div>
          ${ctaHTML}
        </div>
      </div>
    `;

    containerEl.querySelector('#btn-defeat-coach-action')?.addEventListener('click', () => {
      const act = diag.action;
      if (act === 'inplace_autoequip') {
        const beforePwr = economy.getSquadPower();
        const res = economy.autoEquipSquadRelics ? economy.autoEquipSquadRelics() : { ok: false };
        const gain = economy.getSquadPower() - beforePwr;
        if (res.ok && (res.equippedCount > 0 || gain > 0)) {
          SoundFX.playUiChime();
          const note = `Auto-equipped ${res.equippedCount || 1} Relic${(res.equippedCount || 1) > 1 ? 's' : ''}${gain > 0 ? ` (+${fmtNum(gain)} PWR)` : ''} — ready to Retry!`;
          showToast(note, 'success');
          updateHeaderAndBadges();
          renderDefeatCoachCard(containerEl, context, note);
        } else {
          SoundFX.playUiTab();
          exitBattleToTab('squad');
        }
        return;
      }
      if (act === 'inplace_autofill') {
        const beforePwr = economy.getSquadPower();
        const res = economy.autoFillBestFormation ? economy.autoFillBestFormation() : { ok: false };
        const gain = economy.getSquadPower() - beforePwr;
        if (res.ok) {
          SoundFX.playUiChime();
          const note = `Squad filled to ${economy.state.formation.filter(Boolean).length}/6${gain > 0 ? ` (+${fmtNum(gain)} PWR)` : ''} — ready to Retry!`;
          showToast(note, 'success');
          updateHeaderAndBadges();
          renderDefeatCoachCard(containerEl, context, note);
        } else {
          SoundFX.playUiTab();
          exitBattleToTab('squad');
        }
        return;
      }
      if (act === 'open_squad' || act === 'open_squad_upgrade') {
        SoundFX.playUiTab();
        if (diag.targetId && economy.state.roster?.[diag.targetId]) {
          AppState.inspectingCreatureId = diag.targetId;
        }
        AppState.squadInspectorTab = act === 'open_squad_upgrade' ? 'upgrade' : 'overview';
        exitBattleToTab('squad');
        return;
      }
      if (act === 'return_spire') {
        SoundFX.playUiTab();
        returnToRealms('spire');
      }
    });
  }

  async function enterRealmBattle(descriptor = {}) {
    const meta = buildRealmEntryMeta(descriptor);
    if (!meta) return;

    resetViewportScroll();
    const entryToken = ++AppState.realmEntryToken;
    AppState.battleRunToken += 1; // Cancel any previous running combat loop
    AppState.realmEntryActive = true;
    AppState.battleSession = null;
    AppState.battleStatus = 'IDLE';

    closeBattleUnitInspector();
    resetBattleLog();
    $('battle-result-overlay')?.classList.add('hidden');
    $('battle-staging-panel')?.classList.add('hidden');

    switchTab('battle', { silent: true, skipBgm: true });
    resetViewportScroll();
    BgmPlayer.play(
      meta.isBossEncounter ? 'boss' : 'battle',
      { fadeSec: 0.85 }
    );

    const overlay = $('realm-entry-overlay');
    const backdropTarget = meta.backdropKey ?? meta.chapter;
    const backdropSpec = normalizeBackdropSpec(backdropTarget);
    const cachedBg = backdropSpec ? chapterBackdropCache.get(backdropSpec.key) : null;
    const initialBgUrl = cachedBg && cachedBg !== 'missing'
      ? cachedBg
      : (backdropSpec?.candidates?.[0] || `assets/backdrops/chapter_${meta.chapter}.webp`);

    if (overlay) {
      overlay.style.backgroundImage = `${REALM_ENTRY_SCRIM}, url("${initialBgUrl}")`;
      const weatherPillHTML = meta.weather
        ? `<div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-extrabold shadow-lg ${meta.weather.badgeClass}">
            <span class="inline-flex items-center gap-1">${renderIconGlyph(meta.weather.icon, 'rq-icon-xs')} ${meta.weather.name}</span>
          </div>
          <p class="text-[10.5px] text-slate-300 max-w-[300px] leading-snug">${meta.weather.description}</p>`
        : `<div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-amber-400/40 bg-amber-500/15 text-amber-200 text-[11px] font-extrabold shadow-lg">
            <span class="inline-flex items-center gap-1">${renderUiIcon('xp', 'rq-icon-xs')} Clear Skies</span>
          </div>`;

      overlay.innerHTML = `
        <div class="realm-entry-show rq-modal-shell w-full max-w-[360px] rounded-2xl backdrop-blur-md p-5 text-center space-y-3">
          <div class="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[10px] font-extrabold tracking-widest uppercase">
            ${meta.modeKicker}
          </div>
          <div class="space-y-1">
            <h2 class="font-display text-xl font-extrabold text-white tracking-wide drop-shadow">${meta.stageLabel}</h2>
            ${meta.bossLabel ? `<div class="text-xs font-extrabold text-amber-300 inline-flex items-center justify-center gap-1">${meta.bossLabel}</div>` : ''}
          </div>
          <div class="flex flex-col items-center gap-1.5">
            ${weatherPillHTML}
          </div>
          ${meta.useResolveBuff ? `
            <div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/60 text-emerald-200 text-[10.5px] font-extrabold">
              ${renderUiIcon('flame', 'rq-icon-xs text-amber-300')} Retry Resolve Active: +10% HP / ATK / DEF
            </div>
          ` : ''}
          <div class="pt-1 space-y-1.5">
            <div class="rq-well-recessed w-full h-1.5 rounded-full overflow-hidden">
              <div class="realm-entry-bar-fill h-full rounded-full bg-gradient-to-r from-amber-500 via-amber-300 to-yellow-200"></div>
            </div>
            <div class="text-[9.5px] font-bold uppercase tracking-widest text-amber-100/65">
              Entering Realm… <span class="text-amber-100/45">(Tap to skip)</span>
            </div>
          </div>
        </div>
      `;
      overlay.dataset.realmEntry = 'active';
      overlay.classList.remove('hidden');
    }

    const preDecodeBattleSprites = (timeoutMs = 1200) => {
      const imgs = Array.from(document.querySelectorAll('#player-grid img, #enemy-grid img'));
      if (imgs.length === 0) return Promise.resolve();
      const tasks = imgs.map((img) => {
        const waitLoad = img.complete
          ? Promise.resolve()
          : new Promise((resolve) => {
              img.addEventListener('load', resolve, { once: true });
              img.addEventListener('error', resolve, { once: true });
            });
        return waitLoad.then(() => {
          if (typeof img.decode === 'function') {
            return img.decode().catch(() => {});
          }
          return undefined;
        });
      });
      return Promise.race([
        Promise.all(tasks),
        new Promise((resolve) => setTimeout(resolve, timeoutMs)),
      ]);
    };

    const autoStart = descriptor.autoStart !== false;

    // Mount all active battle sprites behind the loading overlay so they can decode before Turn 1
    if (meta.mode === 'worldboss') {
      setupWorldBossBattle(false);
    } else if (meta.mode === 'spire') {
      setupSpireBattle(descriptor.spireFloor, false);
    } else if (meta.mode === 'arena') {
      setupArenaBattle(descriptor.arenaOpponentId, false);
    } else if (meta.mode === 'friend_duel') {
      setupFriendDuelBattle(descriptor.duelChallenge, descriptor.duelWeatherId || 'clear', false);
    } else if (meta.mode === 'nightmare') {
      setupNightmareBattle(meta.stageIndex, false, { useResolveBuff: meta.useResolveBuff });
    } else {
      setupBattlePreviewForStage(meta.stageIndex, false, { useResolveBuff: meta.useResolveBuff });
    }

    // If setup aborted (e.g. empty squad or missing ticket), dismiss loading overlay immediately
    if (AppState.activeTab !== 'battle' || !AppState.battleSession) {
      AppState.realmEntryActive = false;
      if (overlay) {
        delete overlay.dataset.realmEntry;
        overlay.classList.add('hidden');
      }
      return;
    }

    const preloadTasks = [resolveChapterBackdropUrl(backdropTarget), preDecodeBattleSprites(1200)];
    if (meta.preloadSprite) preloadTasks.push(preloadImageAsset(meta.preloadSprite));
    if (Array.isArray(meta.preloadSprites)) {
      meta.preloadSprites.forEach((src) => preloadTasks.push(preloadImageAsset(src)));
    }

    const holdMs = AppState.speedMult >= 2 ? 750 : 950;
    let skipResolve = null;
    let skipArmed = false;
    const onSkip = () => {
      if (skipArmed && skipResolve) skipResolve();
    };
    const armTimer = setTimeout(() => {
      skipArmed = true;
    }, 220);
    overlay?.addEventListener('click', onSkip);

    await Promise.all([
      Promise.all(preloadTasks),
      new Promise((resolve) => {
        skipResolve = resolve;
        setTimeout(resolve, holdMs);
      }),
    ]);

    clearTimeout(armTimer);
    overlay?.removeEventListener('click', onSkip);
    if (entryToken !== AppState.realmEntryToken) return;

    AppState.realmEntryActive = false;

    if (overlay && entryToken === AppState.realmEntryToken) {
      delete overlay.dataset.realmEntry;
      overlay.classList.add('hidden');
    }
    updateBattleLiveChrome();
    if (autoStart && AppState.battleSession && AppState.activeTab === 'battle') {
      startBattleLoop();
    }
  }

  function setupBattlePreviewForStage(stageIndex, autoStart = false, options = {}) {
    AppState.battleRunToken += 1; // Cancel any running combat loop
    AppState.selectedStageIndex = Math.max(0, Math.min(CAMPAIGN_STAGES.length - 1, stageIndex));
    const stage = CAMPAIGN_STAGES[AppState.selectedStageIndex];
    const fieldModifier = getFieldWeatherByChapter(stage.chapter);
    const failStreak = economy.getStageFailStreak(stage.id);
    const resolveBuff = options.useResolveBuff && failStreak >= 2
      ? { hpPct: 0.1, atkPct: 0.1, defPct: 0.1 }
      : null;

    AppState.battleContext = {
      mode: 'campaign',
      returnSubTab: 'campaign',
      stageIndex: AppState.selectedStageIndex,
      spireFloor: null,
      arenaOpponentId: null,
      bossMeta: stage.isBoss && stage.boss ? { isBoss: true, boss: stage.boss } : null,
      hasResolveBuff: Boolean(resolveBuff),
    };

    applyArenaBackdrop(resolveStageBackdropKey(stage));

    $('battle-result-overlay').classList.add('hidden');
    $('battle-staging-panel')?.classList.add('hidden');
    $('battle-stage-tag').textContent = stage.id;
    $('battle-stage-name').textContent = stage.name;
    $('battle-round-badge').textContent = 'Rd 1';
    if ($('enemy-side-label')) $('enemy-side-label').textContent = stage.isBoss ? 'Boss Vanguard' : 'Enemy Vanguard';

    const playerBps = buildPlayerBlueprints();
    const enemyBps = buildEnemyBlueprintsForStage(stage);

    // Milestone 16C: Immediate Stage 1-1 Ultimate Showcase on first-ever clear
    let ultShowcaseName = null;
    if (stage.id === '1-1' && !(economy.state.campaign?.cleared?.['1-1']) && playerBps.length > 0) {
      const showcaseBp =
        playerBps.find((bp) => bp.templateId === 'fire_striker_pyrolynx') ||
        playerBps.find((bp) => bp.role === 'Striker') ||
        playerBps[0];
      if (showcaseBp) {
        showcaseBp.initialRage = 100;
        ultShowcaseName = showcaseBp.name;
      }
    }

    AppState.battleSession = new BattleSession(playerBps, enemyBps, {
      maxRounds: 30,
      fieldModifier,
      resolveBuff,
    });
    AppState.battleStatus = 'IDLE';
    AppState.selectedEnemyTargetId = null;
    AppState.hoveredEnemyId = null;
    closeBattleUnitInspector();
    resetBattleLog();

    renderBattleArenaFull();
    ensureBattleVfxLayer(true);
    renderBattleSynergyBadge();
    renderTurnOrderBar();
    renderBattleActionDock();
    const readyText = playerBps.length > 0
      ? (ultShowcaseName
          ? `${ultShowcaseName}'s Ultimate is READY! Tap its glowing portrait or hit AUTO to unleash.`
          : stage.isBoss && stage.boss
            ? `Boss ${stage.id}: ${stage.boss.title} • ${stage.boss.passiveName}`
            : `Stage ${stage.id} • ${fieldModifier ? fieldModifier.name : `${playerBps.length} vs ${enemyBps.length}`}`)
      : 'Deploy Guardians in Squad to fight.';
    setBattleTicker(readyText);
    appendBattleLog(readyText, stage.isBoss ? '👑' : '🗺️', stage.isBoss ? 'boss' : 'neutral');
    if (resolveBuff) {
      appendBattleLog('Retry Resolve active: +10% Squad HP, ATK & DEF!', '🔥', 'heal');
    }
    updateBattleLiveChrome();

    if (autoStart) {
      startBattleLoop();
    }
  }

  function setupSpireBattle(floorNum, autoStart = false) {
    const floorDef = economy.getSpireFloorDef(floorNum);
    if (!floorDef) return;

    const spireStatus = economy.getSpireStatus();
    if (spireStatus.pendingBuffs.length > 0) {
      showToast('Pick your Run Blessing before climbing the next floor!', 'warn');
      switchTab('campaign');
      switchRealmsSubTab('spire');
      ModesUI?.openSpireBuffModal(getModesUiContext());
      return;
    }

    const rawPlayerBps = buildPlayerBlueprints();
    // Filter out units already KO'd in this Spire run so living bench swaps fight cleanly
    const playerBps = rawPlayerBps.filter((bp) => {
      const carry = spireStatus.unitCarry?.[bp.templateId];
      return !carry || (carry.alive !== false && carry.hpPct > 0);
    });
    if (playerBps.length === 0) {
      showToast('All deployed guardians are KO in Spire! Swap bench units or start a New Run.', 'warn');
      switchTab('campaign');
      switchRealmsSubTab('spire');
      return;
    }

    AppState.battleRunToken += 1;
    const fieldModifier = getFieldWeatherById(floorDef.weatherId) || getFieldWeatherByChapter(floorDef.chapter);
    const weeklyAnomaly = spireStatus.weeklyAnomaly || economy.getWeeklyAnomaly();
    AppState.battleContext = {
      mode: 'spire',
      returnSubTab: 'spire',
      stageIndex: AppState.selectedStageIndex,
      spireFloor: floorDef.floor,
      arenaOpponentId: null,
      weeklyAnomaly,
      bossMeta: floorDef.isBoss && floorDef.boss ? { isBoss: true, chapter: floorDef.chapter, label: `Spire F${floorDef.floor}`, boss: floorDef.boss } : null,
    };

    applyArenaBackdrop(resolveSpireBackdropKey(floorDef));

    $('battle-result-overlay').classList.add('hidden');
    $('battle-staging-panel')?.classList.add('hidden');
    closeBattleAnomalyPopover();
    $('battle-stage-tag').textContent = floorDef.isEndless ? `∞ F${floorDef.floor}` : `SPIRE F${floorDef.floor}`;
    $('battle-stage-name').textContent = floorDef.name;
    $('battle-round-badge').textContent = 'Rd 1';
    if ($('enemy-side-label')) {
      $('enemy-side-label').textContent = floorDef.isBoss
        ? (floorDef.isEndless ? 'Endless Boss' : 'Spire Boss')
        : (floorDef.isEndless ? 'Mirror Squad' : 'Spire Guardians');
    }

    const enemyBps = buildEnemyBlueprintsForStage(floorDef);
    AppState.battleSession = new BattleSession(playerBps, enemyBps, {
      maxRounds: 30,
      fieldModifier,
      weeklyAnomaly,
      runBuffs: spireStatus.activeBuffs,
      carryState: spireStatus.unitCarry,
    });
    AppState.battleStatus = 'IDLE';
    AppState.selectedEnemyTargetId = null;
    AppState.hoveredEnemyId = null;
    closeBattleUnitInspector();
    resetBattleLog();

    renderBattleArenaFull();
    ensureBattleVfxLayer(true);
    renderBattleSynergyBadge();
    renderTurnOrderBar();
    renderBattleActionDock();
    const spireText = floorDef.isBoss && floorDef.boss
      ? `Spire Boss F${floorDef.floor}: ${floorDef.boss.title} • ${floorDef.boss.passiveName}`
      : `Spire Floor ${floorDef.floor}: ${floorDef.name} • ${spireStatus.activeBuffs.length} Blessing${spireStatus.activeBuffs.length === 1 ? '' : 's'}`;
    setBattleTicker(spireText);
    appendBattleLog(spireText, floorDef.isBoss ? '👑' : '🗼', floorDef.isBoss ? 'boss' : 'neutral');
    if (weeklyAnomaly) {
      appendBattleLog(`Weekly Boon — ${weeklyAnomaly.name}: ${weeklyAnomaly.short}`, '✦', 'heal');
    }
    updateBattleLiveChrome();

    if (autoStart) {
      startBattleLoop();
    }
  }

  function setupArenaBattle(opponentId, autoStart = false) {
    const opp = (ARENA_OPPONENTS || []).find((o) => o.id === opponentId);
    if (!opp) return;

    const arenaStatus = economy.getArenaStatus();
    if (arenaStatus.ticketsRemaining <= 0) {
      showToast('No Arena challenges left today! Resets at midnight.', 'warn');
      return;
    }

    const playerBps = buildPlayerBlueprints();
    if (playerBps.length === 0) {
      showToast('Deploy at least 1 Guardian in Squad first.', 'warn');
      switchTab('squad');
      return;
    }

    AppState.battleRunToken += 1;
    const fieldModifier = getFieldWeatherById(opp.weatherId) || getFieldWeatherByChapter(opp.chapter || 1);
    AppState.battleContext = {
      mode: 'arena',
      returnSubTab: 'arena',
      stageIndex: AppState.selectedStageIndex,
      spireFloor: null,
      arenaOpponentId: opp.id,
      bossMeta: null,
    };

    applyArenaBackdrop(resolveArenaBackdropKey(opp));

    $('battle-result-overlay').classList.add('hidden');
    $('battle-staging-panel')?.classList.add('hidden');
    $('battle-stage-tag').textContent = 'ARENA';
    $('battle-stage-name').textContent = `${opp.name} (${opp.rating} Rating)`;
    $('battle-round-badge').textContent = 'Rd 1';
    if ($('enemy-side-label')) $('enemy-side-label').textContent = 'Arena Rival';

    const enemyBps = buildEnemyBlueprintsForStage({ enemies: opp.squad, isBoss: false });
    AppState.battleSession = new BattleSession(playerBps, enemyBps, {
      maxRounds: 30,
      fieldModifier,
      hpMultiplier: 1.5,
      pvpSymmetricChain: true,
    });
    AppState.battleStatus = 'IDLE';
    AppState.selectedEnemyTargetId = null;
    AppState.hoveredEnemyId = null;
    closeBattleUnitInspector();
    resetBattleLog();

    renderBattleArenaFull();
    ensureBattleVfxLayer(true);
    renderBattleSynergyBadge();
    renderTurnOrderBar();
    renderBattleActionDock();
    const arenaText = `Arena vs ${opp.commander}'s ${opp.name} (${opp.tag})`;
    setBattleTicker(arenaText);
    appendBattleLog(arenaText, '⚔️', 'neutral');
    updateBattleLiveChrome();

    if (autoStart) {
      startBattleLoop();
    }
  }

  function setupWorldBossBattle(autoStart = false) {
    const wbStatus = economy.getWorldBossStatus();
    const cfg = wbStatus.activeBoss || WORLD_BOSS_CONFIG;
    if (!cfg) return;

    if (wbStatus.attemptsRemaining <= 0) {
      showToast('No World Boss attempts left today! Resets at midnight.', 'warn');
      return;
    }

    const playerBps = buildPlayerBlueprints();
    if (playerBps.length === 0) {
      showToast('Deploy at least 1 Guardian in Squad first.', 'warn');
      switchTab('squad');
      return;
    }

    AppState.battleRunToken += 1;
    const fieldModifier = getFieldWeatherById(cfg.weatherId) || getFieldWeatherByChapter(cfg.chapter || 2);
    const weeklyAnomaly = wbStatus.weeklyAnomaly || economy.getWeeklyAnomaly();
    AppState.battleContext = {
      mode: 'worldboss',
      returnSubTab: 'worldboss',
      stageIndex: AppState.selectedStageIndex,
      spireFloor: null,
      arenaOpponentId: null,
      duelChallenge: null,
      duelWeatherId: 'clear',
      weeklyAnomaly,
      worldBossConfig: cfg,
      bossMeta: {
        isBoss: true,
        boss: {
          title: cfg.title,
          passiveId: 'world_boss_escalation',
          passiveName: cfg.mechanicName || '3-Phase Escalation',
          passiveDesc: cfg.mechanicDesc || 'Escalates at Round 4 & Round 7. Fill Stagger Bar to trigger Break (+35% DMG)!',
        },
      },
    };

    applyArenaBackdrop(resolveWorldBossBackdropKey(cfg));

    $('battle-result-overlay').classList.add('hidden');
    $('battle-staging-panel')?.classList.add('hidden');
    closeBattleAnomalyPopover();
    $('battle-stage-tag').textContent = 'BOSS';
    $('battle-stage-name').textContent = `${cfg.name} (${cfg.maxRounds || 10} Rds)`;
    $('battle-round-badge').textContent = `Rd 1/${cfg.maxRounds || 10}`;
    if ($('enemy-side-label')) $('enemy-side-label').textContent = 'Colossal World Boss';

    const baseTemplate = CREATURE_MAP[cfg.templateId] || CREATURES[0];
    const bossTemplate = {
      ...baseTemplate,
      id: cfg.spriteId || cfg.templateId,
      name: cfg.name,
      element: cfg.element,
      role: 'Boss',
      basicAttack: cfg.basicAttack,
      ultimate: cfg.ultimate,
    };
    const bossBp = buildCombatBlueprint(
      bossTemplate,
      { ...cfg.bossStats },
      1,
      `WB_${cfg.id}`,
      cfg.level,
      cfg.stars,
      {
        isBoss: true,
        bossPassive: {
          id: 'world_boss_escalation',
          name: cfg.mechanicName || '3-Phase Escalation',
          desc: cfg.mechanicDesc || 'Phase 2 (Rd 4): +25% ATK/+15% SPD • Overdrive (Rd 7): +55% ATK/+30% SPD. Fill Stagger Bar for Break (+35% DMG)!',
          title: cfg.title,
        },
      }
    );

    AppState.battleSession = new BattleSession(playerBps, [bossBp], {
      maxRounds: cfg.maxRounds || 10,
      fieldModifier,
      weeklyAnomaly,
      worldBossMode: true,
      worldBossPhases: cfg.phases,
      worldBossMechanic: cfg.mechanic || 'maelstrom',
    });
    AppState.battleStatus = 'IDLE';
    AppState.selectedEnemyTargetId = bossBp.id;
    AppState.hoveredEnemyId = null;
    closeBattleUnitInspector();
    resetBattleLog();

    renderBattleArenaFull();
    ensureBattleVfxLayer(true);
    renderBattleSynergyBadge();
    renderTurnOrderBar();
    renderBattleActionDock();
    const wbText = `${cfg.name} Trial: ${cfg.mechanicName} • Fill Stagger Bar for +35% Break DMG!`;
    setBattleTicker(wbText);
    appendBattleLog(wbText, '🐉', 'boss');
    if (weeklyAnomaly) {
      appendBattleLog(`Weekly Boon — ${weeklyAnomaly.name}: ${weeklyAnomaly.short}`, '✦', 'heal');
    }
    updateBattleLiveChrome();

    if (autoStart) {
      startBattleLoop();
    }
  }

  function setupFriendDuelBattle(challenge, weatherId = 'clear', autoStart = false) {
    if (!challenge || !Array.isArray(challenge.units) || challenge.units.length === 0) return;

    const playerBps = buildPlayerBlueprints();
    if (playerBps.length === 0) {
      showToast('Deploy at least 1 Guardian in Squad first.', 'warn');
      switchTab('squad');
      return;
    }

    AppState.battleRunToken += 1;
    const fieldModifier = weatherId && weatherId !== 'clear' ? getFieldWeatherById(weatherId) : null;
    const chapterBg = fieldModifier?.chapter || 4;
    AppState.battleContext = {
      mode: 'friend_duel',
      returnSubTab: 'arena',
      stageIndex: AppState.selectedStageIndex,
      spireFloor: null,
      arenaOpponentId: null,
      duelChallenge: challenge,
      duelWeatherId: weatherId || 'clear',
      bossMeta: null,
    };

    applyChapterBackdrop(chapterBg);

    $('battle-result-overlay').classList.add('hidden');
    $('battle-staging-panel')?.classList.add('hidden');
    $('battle-stage-tag').textContent = 'DUEL';
    $('battle-stage-name').textContent = `${challenge.commander} (PWR ${fmtNum(challenge.power)})`;
    $('battle-round-badge').textContent = 'Rd 1';
    if ($('enemy-side-label')) $('enemy-side-label').textContent = 'Friend Squad';

    const enemyBps = challenge.units.map((u, idx) => {
      const tpl = CREATURE_MAP[u.templateId];
      return buildCombatBlueprint(
        tpl,
        { ...u.stats },
        u.slot,
        `FD_${idx}_${u.templateId}`,
        u.level,
        u.stars
      );
    });

    AppState.battleSession = new BattleSession(playerBps, enemyBps, {
      maxRounds: 30,
      fieldModifier,
      hpMultiplier: 1.5,
      pvpSymmetricChain: true,
    });
    AppState.battleStatus = 'IDLE';
    AppState.selectedEnemyTargetId = null;
    AppState.hoveredEnemyId = null;
    closeBattleUnitInspector();
    resetBattleLog();

    renderBattleArenaFull();
    ensureBattleVfxLayer(true);
    renderBattleSynergyBadge();
    renderTurnOrderBar();
    renderBattleActionDock();
    const duelText = `Offline Friend Duel vs ${challenge.commander} (Free)`;
    setBattleTicker(duelText);
    appendBattleLog(duelText, '🤝', 'neutral');
    updateBattleLiveChrome();

    if (autoStart) {
      startBattleLoop();
    }
  }

  function setupNightmareBattle(stageIndex, autoStart = false, options = {}) {
    const nmStages = NIGHTMARE_CAMPAIGN_STAGES || [];
    if (!nmStages.length) return;
    if (!economy.isNightmareUnlocked()) {
      showToast('Clear Normal Stage 4-3 to unlock Nightmare Campaign!', 'warn');
      return;
    }

    AppState.battleRunToken += 1;
    AppState.selectedNightmareIndex = Math.max(0, Math.min(nmStages.length - 1, stageIndex));
    const stage = nmStages[AppState.selectedNightmareIndex];
    const fieldModifier = getNightmareWeatherByChapter(stage.chapter);
    const failStreak = economy.getStageFailStreak(stage.id);
    const resolveBuff = options.useResolveBuff && failStreak >= 2
      ? { hpPct: 0.1, atkPct: 0.1, defPct: 0.1 }
      : null;

    AppState.battleContext = {
      mode: 'nightmare',
      returnSubTab: 'campaign',
      stageIndex: AppState.selectedNightmareIndex,
      spireFloor: null,
      arenaOpponentId: null,
      duelChallenge: null,
      duelWeatherId: 'clear',
      bossMeta: stage.isBoss && stage.boss ? { isBoss: true, boss: stage.boss } : null,
      hasResolveBuff: Boolean(resolveBuff),
    };

    applyArenaBackdrop(resolveStageBackdropKey(stage));

    $('battle-result-overlay').classList.add('hidden');
    $('battle-staging-panel')?.classList.add('hidden');
    $('battle-stage-tag').innerHTML = `<span class="inline-flex items-center gap-1">${renderUiIcon('flame', 'rq-icon-xs text-rose-300')} ${stage.id}</span>`;
    $('battle-stage-name').textContent = stage.name;
    $('battle-round-badge').textContent = 'Rd 1';
    if ($('enemy-side-label')) $('enemy-side-label').textContent = stage.isBoss ? 'Nightmare Boss' : 'Nightmare Foes';

    const playerBps = buildPlayerBlueprints();
    const enemyBps = buildEnemyBlueprintsForStage(stage);
    AppState.battleSession = new BattleSession(playerBps, enemyBps, {
      maxRounds: 30,
      fieldModifier,
      resolveBuff,
    });
    AppState.battleStatus = 'IDLE';
    AppState.selectedEnemyTargetId = null;
    AppState.hoveredEnemyId = null;
    closeBattleUnitInspector();
    resetBattleLog();

    renderBattleArenaFull();
    ensureBattleVfxLayer(true);
    renderBattleSynergyBadge();
    renderTurnOrderBar();
    renderBattleActionDock();
    const nmText = stage.isBoss && stage.boss
      ? `NIGHTMARE BOSS ${stage.id}: ${stage.boss.title} (${stage.boss.passiveName})`
      : `Nightmare ${stage.id}: ${stage.name} • Guaranteed ${stage.relicMinRarity}+ Relic`;
    setBattleTicker(nmText);
    appendBattleLog(nmText, '🔥', stage.isBoss ? 'boss' : 'neutral');
    if (resolveBuff) {
      appendBattleLog('Retry Resolve active: +10% Squad HP, ATK & DEF!', '🔥', 'heal');
    }
    updateBattleLiveChrome();

    if (autoStart) {
      startBattleLoop();
    }
  }

  function getStatusInspectorDetail(st, unit) {
    const pct = Math.round((st.value || 0) * 100);
    switch (st.type) {
      case STATUS_TYPES.BURN:
        return { icon: renderUiIcon('el_fire', 'rq-icon-2xs'), name: 'Burn', badge: 'bg-orange-600/85 text-white', desc: `Deals ${fmtNum(st.value || 0)} dmg at start of turn` };
      case STATUS_TYPES.POISON:
        return { icon: renderUiIcon('skull', 'rq-icon-2xs'), name: 'Poison', badge: 'bg-lime-600/90 text-slate-950', desc: `Deals ${fmtNum(st.value || 0)} Max-HP dmg at start of turn` };
      case STATUS_TYPES.SHOCK:
        return { icon: renderUiIcon('el_electric', 'rq-icon-2xs'), name: 'Shock', badge: 'bg-yellow-500/90 text-slate-950', desc: `Deals ${fmtNum(st.value || 0)} dmg & drains ${st.rageDrain || 5} Rage at start of turn` };
      case STATUS_TYPES.SHIELD:
        return { icon: renderUiIcon('shield', 'rq-icon-2xs'), name: 'Shield', badge: 'bg-sky-500/85 text-white', desc: `Absorbs up to ${fmtNum(unit?.shield || st.value || 0)} incoming dmg` };
      case STATUS_TYPES.STUN:
        return { icon: renderUiIcon('spark', 'rq-icon-2xs'), name: 'Stun', badge: 'bg-yellow-400/95 text-slate-950', desc: 'Unable to act on next turn' };
      case STATUS_TYPES.HEAL:
        return { icon: renderUiIcon('heart', 'rq-icon-2xs'), name: 'Regen', badge: 'bg-emerald-500/85 text-white', desc: `Restores ${fmtNum(st.value || 0)} HP at start of turn` };
      case STATUS_TYPES.ATK_UP:
        return { icon: `${renderUiIcon('swords', 'rq-icon-2xs')}↑`, name: 'ATK Up', badge: 'bg-rose-500/85 text-white', desc: `+${pct}% effective ATK` };
      case STATUS_TYPES.ATK_DOWN:
        return { icon: `${renderUiIcon('swords', 'rq-icon-2xs')}↓`, name: 'ATK Down', badge: 'bg-rose-900/95 text-rose-200', desc: `-${pct}% effective ATK` };
      case STATUS_TYPES.DEF_UP:
        return { icon: `${renderUiIcon('shield', 'rq-icon-2xs')}↑`, name: 'DEF Up', badge: 'bg-blue-500/85 text-white', desc: `+${pct}% effective DEF` };
      case STATUS_TYPES.DEF_DOWN:
        return { icon: renderUiIcon('def_down', 'rq-icon-2xs'), name: 'DEF Down', badge: 'bg-purple-700/95 text-purple-100', desc: `-${pct}% effective DEF` };
      case STATUS_TYPES.SPD_UP:
        return { icon: `${renderUiIcon('stat_spd', 'rq-icon-2xs')}↑`, name: 'SPD Up', badge: 'bg-cyan-500/85 text-slate-950', desc: `+${pct}% effective SPD (turn order boosted)` };
      case STATUS_TYPES.SLOW:
        return { icon: renderUiIcon('slow', 'rq-icon-2xs'), name: 'Slow', badge: 'bg-indigo-700/95 text-indigo-100', desc: `-${pct}% effective SPD (turn order delayed)` };
      case STATUS_TYPES.TAUNT:
        return { icon: renderUiIcon('target', 'rq-icon-2xs'), name: 'Taunt', badge: 'bg-amber-500/95 text-slate-950', desc: 'Forces enemy single-target attacks onto this unit' };
      case STATUS_TYPES.DMG_REDUCE:
        return { icon: renderUiIcon('el_nature', 'rq-icon-2xs'), name: 'DMG Reduce', badge: 'bg-emerald-700/90 text-emerald-100', desc: `Reduces incoming attack dmg by ${pct}%` };
      case STATUS_TYPES.THORNS:
        return { icon: renderUiIcon('autobest', 'rq-icon-2xs'), name: 'Thorns', badge: 'bg-amber-600/90 text-white', desc: `Reflects ${pct}% of direct attack dmg back to attacker` };
      case STATUS_TYPES.COUNTER:
        return { icon: renderUiIcon('counter', 'rq-icon-2xs'), name: 'Counter', badge: 'bg-emerald-500/95 text-slate-950', desc: `Retaliates for ${pct}% ATK whenever an ally is attacked` };
      case STATUS_TYPES.HEAL_BLOCK:
        return { icon: renderUiIcon('heal_block', 'rq-icon-2xs'), name: 'Heal Block', badge: 'bg-fuchsia-800/95 text-fuchsia-100', desc: `Reduces incoming healing by ${pct}%` };
      case STATUS_TYPES.IMMUNITY:
        return { icon: renderUiIcon('xp', 'rq-icon-2xs'), name: 'Immunity', badge: 'bg-amber-200/95 text-slate-950', desc: 'Blocks all incoming debuffs' };
      default:
        return { icon: renderUiIcon('star', 'rq-icon-2xs'), name: st.type, badge: 'bg-slate-700 text-slate-100', desc: 'Active combat effect' };
    }
  }

  function syncInspectedUnitHighlight() {
    document.querySelectorAll('#battle-stage .unit-tile.is-inspected').forEach((el) => {
      el.classList.remove('is-inspected');
    });
    if (AppState.inspectingBattleUnitId) {
      $(`unit-tile-${AppState.inspectingBattleUnitId}`)?.classList.add('is-inspected');
    }
  }

  function closeBattleUnitInspector() {
    AppState.inspectingBattleUnitId = null;
    syncInspectedUnitHighlight();
    const panel = $('battle-unit-inspector');
    if (panel) {
      panel.classList.add('hidden');
      panel.classList.remove('battle-inspector-enter');
      panel.innerHTML = '';
      delete panel.dataset.lastMarkup;
    }
  }

  function openBattleUnitInspector(unitId) {
    if (!unitId || !AppState.battleSession) return;
    if (AppState.inspectingBattleUnitId === unitId) {
      closeBattleUnitInspector();
      return;
    }
    setBattleLogOpen(false);
    AppState.inspectingBattleUnitId = unitId;
    syncInspectedUnitHighlight();
    renderBattleUnitInspector(true);
  }

  function renderBattleUnitInspector(animateOpen = false) {
    const panel = $('battle-unit-inspector');
    const session = AppState.battleSession;
    const unitId = AppState.inspectingBattleUnitId;
    if (!panel || !session || !unitId) {
      if (panel) panel.classList.add('hidden');
      return;
    }

    const unit = session.units.find((u) => u.id === unitId);
    if (!unit) {
      closeBattleUnitInspector();
      return;
    }

    const el = ELEMENTS[unit.element] || ELEMENTS.light;
    const template = CREATURE_MAP[unit.templateId];
    const maxRage = getUnitMaxRage(unit);
    const hpPct = Math.max(0, Math.min(100, (unit.hp / unit.stats.maxHp) * 100));
    const shieldPct = Math.max(0, Math.min(100, (unit.shield / unit.stats.maxHp) * 100));
    const ragePct = Math.max(0, Math.min(100, (unit.rage / maxRage) * 100));

    const effAtk = getEffectiveStat(unit, 'atk');
    const effDef = getEffectiveStat(unit, 'def');
    const effSpd = getEffectiveStat(unit, 'spd');
    const critPct = Math.round((unit.stats.critRate || 0) * 100);
    const cdmgPct = Math.round((unit.stats.critDmg || 1.5) * 100);

    const fmtEffStat = (label, eff, base) => {
      const diff = eff - base;
      const cls = diff > 0 ? 'text-emerald-300' : diff < 0 ? 'text-rose-300' : 'text-amber-50';
      const arrow = diff > 0 ? '▲' : diff < 0 ? '▼' : '';
      return `
        <div class="rq-well-recessed rounded-lg px-1.5 py-1 text-center">
          <div class="text-[8px] font-bold text-amber-100/60 uppercase">${label}</div>
          <div class="text-[11px] font-extrabold tabular-nums ${cls}">${fmtNum(eff)}${arrow ? `<span class="text-[8px] ml-0.5">${arrow}</span>` : ''}</div>
        </div>
      `;
    };

    const bossIntent = typeof session.getUnitIntent === 'function' ? session.getUnitIntent(unit) : null;
    const bossIntentHTML = bossIntent
      ? `
        <div class="battle-intent-banner ${bossIntent.tone === 'crimson' ? 'is-crimson' : 'is-amber'}">
          <span class="battle-intent-kicker">${renderUiIcon(bossIntent.icon || 'spark', 'rq-icon-xs')} Incoming Next Turn</span>
          <span class="battle-intent-detail">${bossIntent.detail}</span>
        </div>
      `
      : '';

    let bossPassiveHTML = '';
    if (unit.isColossalBoss && unit.bossPassive) {
      const isBroken = (unit.brokenTurns || 0) > 0;
      const stag = unit.stagger || 0;
      const stagMax = unit.staggerMax || 100;
      const cadenceText = isBroken
        ? `${renderUiIcon('spark', 'rq-icon-2xs')} BROKEN (+35% DMG!)`
        : `Phase ${session.worldBossPhase || 1}/3 • ${renderUiIcon('spark', 'rq-icon-2xs')} ${stag}/${stagMax}`;
      bossPassiveHTML = `
        <div class="rounded-xl bg-gradient-to-r from-rose-950/85 via-[#24101d]/90 to-amber-950/75 border ${isBroken ? 'border-amber-300' : 'border-amber-400/50'} px-2.5 py-2 space-y-1">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[9.5px] font-extrabold text-amber-300 uppercase tracking-wider inline-flex items-center gap-1">${renderUiIcon('crown', 'rq-icon-xs')} ${unit.bossPassive.name}</span>
            <span class="px-1.5 py-0.5 rounded-full ${isBroken ? 'bg-amber-400 text-slate-950' : 'bg-rose-500/25 border border-rose-400/50 text-rose-200'} text-[8px] font-extrabold shrink-0 inline-flex items-center gap-0.5">${cadenceText}</span>
          </div>
          <p class="text-[10px] text-rose-100/90 leading-snug">${unit.bossPassive.desc}</p>
          <div class="text-[9px] text-amber-200/90 font-bold">${renderUiIcon('spark', 'rq-icon-2xs')} Stagger: Weak +15 • Stun/Slow/DEF↓/Strip +20 • Breaks: ${unit.staggerBreaks || 0}</div>
        </div>
      `;
    } else if (unit.isWorldBossAdd) {
      bossPassiveHTML = `
        <div class="rounded-xl bg-gradient-to-r from-orange-950/90 to-rose-950/85 border border-orange-400/60 px-2.5 py-2 space-y-0.5">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[9.5px] font-extrabold text-orange-300 uppercase tracking-wider inline-flex items-center gap-1">${renderUiIcon('bomb', 'rq-icon-xs')} Molten Core Add</span>
            <span class="px-1.5 py-0.5 rounded-full bg-orange-500/30 border border-orange-300/60 text-[8.5px] font-extrabold text-orange-100 shrink-0">Detonates in ${unit.coreCountdown || 1}t</span>
          </div>
          <p class="text-[10px] text-orange-100/90 leading-snug">Destroy before countdown hits 0 to inflict <b>+25 Boss Stagger</b> &amp; grant <b>+20 Rage</b> to all allies!</p>
        </div>
      `;
    } else if (unit.isBoss && unit.bossPassive) {
      const pid = unit.bossPassive.id;
      let cadenceText = unit.bossEnraged ? `${renderUiIcon('spark', 'rq-icon-2xs')} ENRAGED ACTIVE` : 'Triggers at ≤50% HP';
      if (pid === 'tidal_aegis') {
        const turnsLeft = 3 - (unit.bossTurnCount % 3);
        cadenceText = `Triggers every 3 turns (${turnsLeft}t left)`;
      } else if (pid === 'eclipse_dominion') {
        const turnsLeft = 3 - (unit.bossTurnCount % 3);
        cadenceText = `${unit.bossEnraged ? `${renderUiIcon('spark', 'rq-icon-2xs')} ENRAGED • ` : ''}Shield/Immunity in ${turnsLeft}t`;
      }
      bossPassiveHTML = `
        <div class="rounded-xl bg-gradient-to-r from-rose-950/85 via-[#24101d]/90 to-amber-950/75 border border-amber-400/50 px-2.5 py-2 space-y-0.5">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[9.5px] font-extrabold text-amber-300 uppercase tracking-wider inline-flex items-center gap-1">${renderUiIcon('crown', 'rq-icon-xs')} ${unit.bossPassive.name}</span>
            <span class="px-1.5 py-0.5 rounded-full bg-rose-500/25 border border-rose-400/50 text-[8px] font-extrabold text-rose-200 shrink-0 inline-flex items-center gap-0.5">${cadenceText}</span>
          </div>
          <p class="text-[10px] text-rose-100/90 leading-snug">${unit.bossPassive.desc}</p>
        </div>
      `;
    }

    const statuses = unit.statuses || [];
    const statusesHTML = statuses.length > 0
      ? `<div class="space-y-1 max-h-[82px] overflow-y-auto scroll-area pr-0.5">
          ${statuses.map((st) => {
            const info = getStatusInspectorDetail(st, unit);
            return `
              <div class="rq-well-recessed flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-[9.5px]">
                <div class="flex items-center gap-1.5 min-w-0">
                  <span class="px-1.5 py-0.5 rounded text-[8.5px] font-extrabold shrink-0 inline-flex items-center gap-1 ${info.badge}">${info.icon} ${info.name}</span>
                  <span class="text-amber-50/85 truncate">${info.desc}</span>
                </div>
                <span class="text-[9px] font-extrabold text-amber-300 shrink-0 tabular-nums">${st.duration}t</span>
              </div>
            `;
          }).join('')}
        </div>`
      : `<div class="text-[9.5px] text-amber-100/55 italic px-1">No active buffs or debuffs</div>`;

    const teamBadge = unit.isBoss
      ? `<span class="px-1.5 py-0.5 rounded bg-rose-500/25 border border-amber-400/60 text-amber-300 text-[8px] font-extrabold inline-flex items-center gap-0.5">${renderUiIcon('crown', 'rq-icon-2xs')} BOSS</span>`
      : unit.team === 'A'
        ? '<span class="px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/50 text-sky-300 text-[8px] font-extrabold">ALLY</span>'
        : '<span class="px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-400/50 text-rose-300 text-[8px] font-extrabold">FOE</span>';

    const basicDesc = template?.basicAttack?.description || '';
    const ultDesc = template?.ultimate?.description || '';

    const nextMarkup = `
      <div class="rq-panel-basalt battle-inspector-card rounded-2xl p-2.5 space-y-2 text-left">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            <div class="rq-portrait-stage battle-inspector-portrait rq-well-recessed svg-box w-9 h-9 rounded-lg overflow-hidden shrink-0" data-element="${unit.element}">
              ${renderCreatureSVG(unit.templateId, unit.stars, { bare: true })}
            </div>
            <div class="min-w-0 leading-tight">
              <div class="flex items-center gap-1.5 flex-wrap">
                ${teamBadge}
                <span class="font-display text-xs font-extrabold text-white truncate inline-flex items-center gap-1">${renderElementIcon(unit.element, 'rq-icon-xs')} ${unit.name}</span>
                <span class="text-[9.5px] font-bold text-amber-300">Lv${unit.level}</span>
                ${!unit.alive ? '<span class="px-1 rounded bg-rose-950/90 border border-rose-500/45 text-rose-300 text-[8px] font-extrabold">KO</span>' : ''}
              </div>
              <div class="text-[9px] text-amber-100/65 font-semibold">${el.name} • ${unit.role} • ${unit.row === 'FRONT' ? 'Front Row' : 'Back Row'} • ${'★'.repeat(unit.stars)}</div>
            </div>
          </div>
          <button id="btn-close-battle-inspector" class="rq-modal-close rq-btn-bronze w-8 h-8 rounded-lg text-amber-200 hover:text-white flex items-center justify-center text-xs font-bold shrink-0" title="Close Inspector">✕</button>
        </div>

        <!-- Live HP / Shield & Rage -->
        <div class="grid grid-cols-2 gap-2">
          <div class="space-y-0.5">
            <div class="flex items-center justify-between text-[9px] font-bold">
              <span class="text-emerald-300">HP${unit.shield > 0 ? ` <span class="text-sky-300 inline-flex items-center gap-0.5">(+${fmtNum(unit.shield)} ${renderUiIcon('shield', 'rq-icon-2xs')})</span>` : ''}</span>
              <span class="text-amber-50/90 tabular-nums">${fmtNum(unit.hp)} / ${fmtNum(unit.stats.maxHp)}</span>
            </div>
            <div class="battle-bar-track relative w-full h-1.5 rounded-full overflow-hidden">
              <div class="h-full bg-gradient-to-r from-emerald-400 to-emerald-600" style="width:${hpPct}%"></div>
              <div class="absolute inset-y-0 left-0 bg-sky-300/80" style="width:${shieldPct}%"></div>
            </div>
          </div>
          <div class="space-y-0.5">
            <div class="flex items-center justify-between text-[9px] font-bold">
              <span class="text-amber-300">Rage</span>
              <span class="text-amber-50/90 tabular-nums">${unit.rage} / ${maxRage}</span>
            </div>
            <div class="battle-bar-track w-full h-1.5 rounded-full overflow-hidden">
              <div class="h-full bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-200" style="width:${ragePct}%"></div>
            </div>
          </div>
        </div>

        <!-- Effective Stats -->
        <div class="grid grid-cols-5 gap-1">
          ${fmtEffStat('ATK', effAtk, unit.stats.atk)}
          ${fmtEffStat('DEF', effDef, unit.stats.def)}
          ${fmtEffStat('SPD', effSpd, unit.stats.spd)}
          <div class="rq-well-recessed rounded-lg px-1.5 py-1 text-center">
            <div class="text-[8px] font-bold text-amber-100/60 uppercase">CRIT</div>
            <div class="text-[11px] font-extrabold text-amber-200 tabular-nums">${critPct}%</div>
          </div>
          <div class="rq-well-recessed rounded-lg px-1.5 py-1 text-center">
            <div class="text-[8px] font-bold text-amber-100/60 uppercase">CDMG</div>
            <div class="text-[11px] font-extrabold text-amber-200 tabular-nums">${cdmgPct}%</div>
          </div>
        </div>

        ${bossIntentHTML}
        ${bossPassiveHTML}

        <!-- Active Statuses -->
        <div class="space-y-1">
          <div class="text-[8.5px] font-extrabold uppercase tracking-wider text-amber-200/75">Active Statuses (${statuses.length})</div>
          ${statusesHTML}
        </div>

        <!-- Compact Skills Preview -->
        <div class="grid grid-cols-2 gap-1.5 pt-1 border-t border-amber-500/20 text-[9px]">
          <div class="rq-well-recessed rounded-lg p-1.5">
            <div class="font-extrabold text-amber-100 truncate">Basic: ${unit.basicSkill.name}</div>
            ${basicDesc ? `<div class="text-amber-100/65 leading-tight line-clamp-2 mt-0.5">${basicDesc}</div>` : ''}
          </div>
          <div class="rq-well-recessed rounded-lg border-amber-400/35 p-1.5">
            <div class="font-extrabold text-amber-300 truncate">★ Ult: ${unit.ultimateSkill.name}</div>
            ${ultDesc ? `<div class="text-amber-100/65 leading-tight line-clamp-2 mt-0.5">${ultDesc}</div>` : ''}
          </div>
        </div>
      </div>
    `;

    panel.classList.remove('hidden');
    if (animateOpen) {
      panel.classList.remove('battle-inspector-enter');
      void panel.offsetWidth;
      panel.classList.add('battle-inspector-enter');
    } else if (panel.dataset.lastMarkup === nextMarkup) {
      return;
    }

    const prevStatusScroll = panel.querySelector('.scroll-area')?.scrollTop || 0;
    panel.dataset.lastMarkup = nextMarkup;
    panel.innerHTML = nextMarkup;
    const nextStatusScrollEl = panel.querySelector('.scroll-area');
    if (nextStatusScrollEl && prevStatusScroll > 0) {
      nextStatusScrollEl.scrollTop = prevStatusScroll;
    }

    const closeBtn = $('btn-close-battle-inspector');
    if (closeBtn) {
      closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        SoundFX.click();
        closeBattleUnitInspector();
      });
    }
  }

  function renderStatusChipsHTML(statuses, options = {}) {
    const list = statuses || [];
    if (!list.length) return '';
    const compact = Boolean(options.compact);
    const maxVisible = compact ? 3 : list.length;
    const visible = list.slice(0, maxVisible);
    const overflow = list.length - visible.length;

    const chips = visible.map((st) => {
      if (st.type === STATUS_TYPES.BURN) return `<span class="inline-flex items-center gap-[1px] px-1 rounded bg-orange-600/95 text-white text-[8.5px] font-extrabold shadow-sm" title="Burn">${renderUiIcon('el_fire', 'rq-icon-2xs')}${st.duration}</span>`;
      if (st.type === STATUS_TYPES.POISON) return `<span class="inline-flex items-center gap-[1px] px-1 rounded bg-lime-600/95 text-slate-950 text-[8.5px] font-extrabold shadow-sm" title="Poison">${renderUiIcon('skull', 'rq-icon-2xs')}${st.duration}</span>`;
      if (st.type === STATUS_TYPES.SHOCK) return `<span class="inline-flex items-center gap-[1px] px-1 rounded bg-yellow-500/95 text-slate-950 text-[8.5px] font-extrabold shadow-sm" title="Shock">${renderUiIcon('el_electric', 'rq-icon-2xs')}${st.duration}</span>`;
      if (st.type === STATUS_TYPES.SHIELD) return `<span class="inline-flex items-center gap-[1px] px-1 rounded bg-sky-500/95 text-white text-[8.5px] font-extrabold shadow-sm" title="Shield">${renderUiIcon('shield', 'rq-icon-2xs')}${st.duration}</span>`;
      if (st.type === STATUS_TYPES.STUN) return `<span class="inline-flex items-center gap-[1px] px-1 rounded bg-yellow-400/95 text-black text-[8.5px] font-extrabold shadow-sm" title="Stun">${renderUiIcon('spark', 'rq-icon-2xs')}${st.duration}</span>`;
      if (st.type === STATUS_TYPES.HEAL) return `<span class="inline-flex items-center gap-[1px] px-1 rounded bg-emerald-500/95 text-white text-[8.5px] font-extrabold shadow-sm" title="Regen">${renderUiIcon('heart', 'rq-icon-2xs')}${st.duration}</span>`;
      if (st.type === STATUS_TYPES.ATK_UP) return `<span class="inline-flex items-center gap-[1px] px-1 rounded bg-rose-500/95 text-white text-[8.5px] font-extrabold shadow-sm" title="ATK Up">${renderUiIcon('swords', 'rq-icon-2xs')}↑${st.duration}</span>`;
      if (st.type === STATUS_TYPES.ATK_DOWN) return `<span class="inline-flex items-center gap-[1px] px-1 rounded bg-rose-900/95 text-rose-200 text-[8.5px] font-extrabold shadow-sm" title="ATK Down">${renderUiIcon('swords', 'rq-icon-2xs')}↓${st.duration}</span>`;
      if (st.type === STATUS_TYPES.DEF_UP) return `<span class="inline-flex items-center gap-[1px] px-1 rounded bg-blue-500/95 text-white text-[8.5px] font-extrabold shadow-sm" title="DEF Up">${renderUiIcon('shield', 'rq-icon-2xs')}↑${st.duration}</span>`;
      if (st.type === STATUS_TYPES.DEF_DOWN) return `<span class="inline-flex items-center gap-[1px] px-1 rounded bg-purple-700/95 text-purple-100 text-[8.5px] font-extrabold shadow-sm" title="DEF Down">${renderUiIcon('def_down', 'rq-icon-2xs')}${st.duration}</span>`;
      if (st.type === STATUS_TYPES.SPD_UP) return `<span class="inline-flex items-center gap-[1px] px-1 rounded bg-cyan-500/95 text-slate-950 text-[8.5px] font-extrabold shadow-sm" title="SPD Up">${renderUiIcon('stat_spd', 'rq-icon-2xs')}↑${st.duration}</span>`;
      if (st.type === STATUS_TYPES.SLOW) return `<span class="inline-flex items-center gap-[1px] px-1 rounded bg-indigo-700/95 text-indigo-100 text-[8.5px] font-extrabold shadow-sm" title="Slow">${renderUiIcon('slow', 'rq-icon-2xs')}${st.duration}</span>`;
      if (st.type === STATUS_TYPES.TAUNT) return `<span class="inline-flex items-center gap-[1px] px-1.5 rounded bg-amber-400 text-slate-950 text-[9px] font-black ring-1 ring-amber-100/90 shadow" title="Taunt">${renderUiIcon('target', 'rq-icon-2xs')}${st.duration}</span>`;
      if (st.type === STATUS_TYPES.DMG_REDUCE) return `<span class="inline-flex items-center gap-[1px] px-1 rounded bg-emerald-700/95 text-emerald-100 text-[8.5px] font-extrabold shadow-sm" title="DMG Reduce">${renderUiIcon('el_nature', 'rq-icon-2xs')}${st.duration}</span>`;
      if (st.type === STATUS_TYPES.THORNS) return `<span class="inline-flex items-center gap-[1px] px-1 rounded bg-amber-600/95 text-white text-[8.5px] font-extrabold shadow-sm" title="Thorns">${renderUiIcon('autobest', 'rq-icon-2xs')}${st.duration}</span>`;
      if (st.type === STATUS_TYPES.COUNTER) return `<span class="inline-flex items-center gap-[1px] px-1 rounded bg-emerald-500/95 text-slate-950 text-[8.5px] font-extrabold shadow-sm" title="Counter">${renderUiIcon('counter', 'rq-icon-2xs')}${st.duration}</span>`;
      if (st.type === STATUS_TYPES.HEAL_BLOCK) return `<span class="inline-flex items-center gap-[1px] px-1 rounded bg-fuchsia-800/95 text-fuchsia-100 text-[8.5px] font-extrabold shadow-sm" title="Heal Block">${renderUiIcon('heal_block', 'rq-icon-2xs')}${st.duration}</span>`;
      if (st.type === STATUS_TYPES.IMMUNITY) return `<span class="inline-flex items-center gap-[1px] px-1 rounded bg-amber-200/95 text-slate-950 text-[8.5px] font-extrabold shadow-sm" title="Immunity">${renderUiIcon('xp', 'rq-icon-2xs')}${st.duration}</span>`;
      return '';
    }).join('');

    const overflowHTML = overflow > 0
      ? `<span class="status-overflow-chip px-1 rounded text-[8px] font-extrabold" title="${overflow} more status effect${overflow > 1 ? 's' : ''} (tap to inspect)">+${overflow}</span>`
      : '';
    return chips + overflowHTML;
  }

  function closeBattleAnomalyPopover() {
    const pop = $('battle-anomaly-popover');
    const pill = $('battle-anomaly-pill');
    if (pop) pop.classList.add('hidden');
    if (pill) {
      pill.setAttribute('aria-expanded', 'false');
      pill.classList.remove('is-open');
    }
  }

  function renderBattleSynergyBadge() {
    const session = AppState.battleSession;
    const drawerSlot = $('battle-synergy-drawer-slot');
    const weatherPill = $('battle-weather-pill');
    const anomalyPill = $('battle-anomaly-pill');
    if (!session) {
      if (weatherPill) weatherPill.classList.add('hidden');
      if (anomalyPill) anomalyPill.classList.add('hidden');
      closeBattleAnomalyPopover();
      return;
    }

    const formatAuraText = (aura) => {
      if (aura.kind === 'element') {
        const icons = aura.elements.map((e) => renderElementIcon(e, 'rq-icon-xs')).join('');
        const names = aura.elements.map((e) => ELEMENTS[e]?.name || e).join('/');
        const statText = aura.tier >= 3 ? '+15% ATK · +10% HP' : '+10% ATK';
        return {
          short: `${icons}×${aura.count} ${statText}`,
          title: `${aura.count}× ${names} (${statText})`,
        };
      }
      return {
        short: `${renderUiIcon('star', 'rq-icon-xs')} ${aura.count} Elem +10% SPD`,
        title: `${aura.count} Distinct Elements (+10% SPD)`,
      };
    };

    const playerSyn = session.synergies?.A;
    const enemySyn = session.synergies?.B;

    let playerHTML = '';
    if (playerSyn && playerSyn.hasSynergy) {
      playerHTML = playerSyn.auras.map((aura) => {
        const info = formatAuraText(aura);
        const cls = aura.kind === 'diversity'
          ? 'bg-cyan-500/15 border-cyan-400/40 text-cyan-200'
          : 'bg-amber-500/15 border-amber-400/40 text-amber-200';
        return `<span class="inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[10px] font-extrabold leading-none ${cls}" title="Squad Aura: ${info.title}">${info.short}</span>`;
      }).join('');
    } else {
      playerHTML = `<span class="rq-well-pill inline-flex items-center gap-1 px-2 py-1 rounded-md text-amber-100/60 text-[10px] font-bold leading-none" title="Squad Synergies: 2+ same element (+10% ATK), 3+ same element (+15% ATK & +10% Max HP), 4+ distinct elements (+10% SPD)">✦ No Squad Aura</span>`;
    }

    let enemyHTML = '';
    if (enemySyn && enemySyn.hasSynergy) {
      const parts = enemySyn.auras.map(formatAuraText);
      const shortCombined = parts.map((p) => p.short).join(' • ');
      const titleCombined = parts.map((p) => p.title).join(' | ');
      enemyHTML = `<span id="enemy-synergy-badge" class="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-rose-400/40 bg-rose-500/15 text-rose-200 text-[10px] font-extrabold leading-none" title="Enemy Aura: ${titleCombined}">Foe: ${shortCombined}</span>`;
    }

    const weather = session.fieldModifier;
    const weatherHTML = weather
      ? `<span id="battle-weather-badge" class="inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[10px] font-extrabold leading-none ${weather.badgeClass}" title="Field Weather — ${weather.name}: ${weather.description}">${renderIconGlyph(weather.icon, 'rq-icon-xs')} ${weather.name}</span>`
      : '';

    const runBuffs = session.runBuffs || [];
    const spireBuffHTML = runBuffs.length > 0
      ? `<span id="battle-spire-buffs-badge" class="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-amber-400/55 bg-amber-500/20 text-amber-200 text-[10px] font-extrabold leading-none" title="Active Spire Blessings: ${runBuffs.map((b) => `${b.name} (${b.description})`).join(' | ')}">${renderUiIcon('xp', 'rq-icon-xs')} ${runBuffs.length} Blessing${runBuffs.length > 1 ? 's' : ''}</span>`
      : '';

    const resolveHTML = session.resolveBuff
      ? `<span id="battle-resolve-badge" class="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-emerald-400/55 bg-emerald-500/20 text-emerald-200 text-[10px] font-extrabold leading-none" title="Retry Resolve active: +10% Max HP, +10% ATK & +10% DEF for this attempt!">${renderUiIcon('flame', 'rq-icon-xs text-amber-300')} +10% Resolve</span>`
      : '';

    const pvpHpHTML = (session.hpMultiplier || 1) > 1
      ? `<span id="battle-pvp-hp-badge" class="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-emerald-400/55 bg-emerald-500/18 text-emerald-200 text-[10px] font-extrabold leading-none" title="PvP Survival Scaling: All guardians have ${session.hpMultiplier}× Max HP for tactical multi-Ult battles!">${renderUiIcon('shield', 'rq-icon-xs')} ${session.hpMultiplier}× PvP HP</span>`
      : '';

    const wbBoss = session.worldBossMode
      ? session.units.find((u) => u.team === 'B' && u.isColossalBoss)
      : null;
    const wbStaggerTag = wbBoss
      ? ((wbBoss.brokenTurns || 0) > 0 ? ` • ${renderUiIcon('spark', 'rq-icon-xs')} BROKEN!` : ` • ${renderUiIcon('spark', 'rq-icon-xs')}${wbBoss.stagger || 0}/${wbBoss.staggerMax || 100}`)
      : '';
    const wbBadgeHTML = session.worldBossMode
      ? `<span id="battle-boss-damage-badge" class="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-rose-400/60 bg-rose-500/20 text-amber-100 text-[10px] font-extrabold leading-none tabular-nums" title="World Boss Damage & Stagger Progress">${renderUiIcon('dragon', 'rq-icon-xs text-amber-300')} Ph.${session.worldBossPhase || 1} • ${renderUiIcon('spark', 'rq-icon-xs text-amber-300')} ${fmtNum(session.getWorldBossDamage())}${wbStaggerTag}</span>`
      : '';

    const activePacts = session.pacts?.A || [];
    const pactHTML = activePacts.map((p) =>
      `<span class="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-amber-300/65 bg-amber-500/20 text-amber-100 text-[10px] font-extrabold leading-none" title="Aether Pact — ${p.name}: ${p.description}"><img src="assets/ui/crest_aether_pact.webp" alt="" class="codex-pact-mini-crest" onerror="this.style.display='none'" />${renderIconGlyph(p.icon, 'rq-icon-xs')} ${p.name}</span>`
    ).join('');

    if (drawerSlot) {
      drawerSlot.innerHTML = `${wbBadgeHTML}${pvpHpHTML}${weatherHTML}${resolveHTML}${pactHTML}${playerHTML}${spireBuffHTML}${enemyHTML}`;
    }

    const anomaly = session.weeklyAnomaly || null;
    if (anomalyPill) {
      if (anomaly) {
        anomalyPill.className = 'battle-anomaly-pill';
        anomalyPill.innerHTML = `${renderUiIcon(anomaly.icon || 'spark', 'rq-icon-xs text-amber-300')}<span class="battle-anomaly-pill-text">${anomaly.name}</span>`;
        anomalyPill.title = `Weekly Boon — ${anomaly.name}: ${anomaly.short}`;
      } else {
        anomalyPill.className = 'hidden battle-anomaly-pill';
        closeBattleAnomalyPopover();
      }
    }

    // Compact top-right indicator pill (Weather icon only — World Boss DMG & Phase live in pinned #world-boss-hud)
    if (weatherPill) {
      if (weather) {
        weatherPill.className = `px-2 py-1 rounded-lg border text-[11px] font-extrabold shrink-0 inline-flex items-center justify-center ${weather.badgeClass}`;
        weatherPill.innerHTML = renderIconGlyph(weather.icon, 'rq-icon-sm');
        weatherPill.title = `Field Weather — ${weather.name}: ${weather.description}`;
      } else {
        weatherPill.className = 'hidden';
      }
    }
  }

  function getStatusSignature(statuses, compact) {
    const list = statuses || [];
    if (!list.length) return compact ? 'C:' : 'F:';
    let sig = compact ? 'C:' : 'F:';
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      sig += `${s.type}:${s.turns}:${s.value || 0}|`;
    }
    return sig;
  }

  function renderWorldBossHud() {
    const hud = $('world-boss-hud');
    const session = AppState.battleSession;
    if (!hud) return;
    if (!session || !session.worldBossMode) {
      hud.classList.add('hidden');
      if (hud.dataset.builtBossId) {
        hud.dataset.builtBossId = '';
        hud.dataset.bossUnitId = '';
        hud.innerHTML = '';
      }
      return;
    }

    const boss =
      session.units.find((u) => u.team === 'B' && u.isColossalBoss) ||
      session.units.find((u) => u.team === 'B' && u.isBoss);
    if (!boss) {
      hud.classList.add('hidden');
      return;
    }

    const el = ELEMENTS[boss.element] || ELEMENTS.fire;
    const hpPct = Math.max(0, Math.min(100, (boss.hp / Math.max(1, boss.stats.maxHp)) * 100));
    const shieldPct = Math.max(0, Math.min(100, (boss.shield / Math.max(1, boss.stats.maxHp)) * 100));
    const maxRage = getUnitMaxRage(boss);
    const ragePct = Math.max(0, Math.min(100, (boss.rage / maxRage) * 100));
    const rageReady = boss.rage >= maxRage && boss.alive;
    const isBroken = (boss.brokenTurns || 0) > 0;
    const stagVal = boss.stagger || 0;
    const stagMax = boss.staggerMax || 100;
    const stagPct = isBroken ? 100 : Math.max(0, Math.min(100, (stagVal / Math.max(1, stagMax)) * 100));
    const phaseNum = session.worldBossPhase || 1;
    const totalDmg = session.getWorldBossDamage();
    const statusSig = getStatusSignature(boss.statuses, false);
    const phaseCls = phaseNum >= 3
      ? 'wb-phase-p3'
      : phaseNum === 2
        ? 'wb-phase-p2'
        : 'wb-phase-p1';

    const wbIntent = typeof session.getUnitIntent === 'function' ? session.getUnitIntent(boss) : null;
    const wbIntentKey = wbIntent ? `${wbIntent.kind}:${wbIntent.label}` : '';
    const wbIntentCls = wbIntent?.tone === 'crimson' ? 'is-crimson' : 'is-amber';

    hud.classList.remove('hidden');
    hud.classList.toggle('is-broken', isBroken);

    // Build World Boss HUD skeleton once per boss encounter, then patch in-place during combat
    if (hud.dataset.builtBossId !== boss.id) {
      const statusChips = renderStatusChipsHTML(boss.statuses, { compact: false });
      hud.dataset.builtBossId = boss.id;
      hud.dataset.bossUnitId = boss.id;
      hud.dataset.lastBossHpPct = String(hpPct);
      hud.innerHTML = `
        <div class="wb-hud-stack space-y-1">
          <div class="wb-hud-header-row flex items-center justify-between gap-2 text-[11px] leading-none">
            <div class="flex items-center gap-1.5 min-w-0">
              <span id="wb-hud-elem" data-el="${boss.element}" class="inline-flex items-center shrink-0" title="${el.name}">${renderElementIcon(boss.element, 'rq-icon-sm')}</span>
              <span class="font-display font-extrabold text-amber-200 truncate inline-flex items-center gap-1">${renderUiIcon('crown', 'rq-icon-xs text-amber-300')} <span class="truncate">${boss.name}</span></span>
              <span class="text-[10px] font-bold text-amber-100/65 shrink-0">Lv${boss.level}</span>
              <span id="wb-hud-phase" class="wb-phase-pill px-1.5 py-[1px] rounded border text-[9px] font-extrabold shrink-0 ${phaseCls}">Ph.${phaseNum}/3</span>
              <span id="wb-hud-intent" data-intent-key="${wbIntentKey}" class="wb-hud-intent-pill ${wbIntentCls} ${wbIntent ? '' : 'hidden'}" title="${wbIntent?.detail || ''}">${wbIntent ? `${renderUiIcon(wbIntent.icon || 'spark', 'rq-icon-2xs')}<span>${wbIntent.label}</span>` : ''}</span>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <span id="wb-hud-dmg" class="wb-dmg-pill px-1.5 py-[1px] rounded text-amber-200 text-[10px] font-extrabold tabular-nums inline-flex items-center gap-0.5">${renderUiIcon('spark', 'rq-icon-2xs text-amber-300')} <span id="wb-hud-dmg-val">${fmtNum(totalDmg)}</span></span>
              <span class="wb-info-pip w-4 h-4 rounded-full text-amber-200 text-[9px] font-black flex items-center justify-center">ⓘ</span>
            </div>
          </div>

          <div class="wb-hud-bars-row flex items-center gap-2">
            <div class="wb-hp-track flex-1 relative h-[7px] rounded-full overflow-hidden" title="Boss HP (Infinite Trial Pool)">
              <div id="wb-hp-trail" class="hp-trail-fill" style="width:${hpPct}%"></div>
              <div id="wb-hp-fill" class="hp-main-fill h-full bg-gradient-to-r from-rose-500 via-orange-400 to-amber-300" style="width:${hpPct}%"></div>
              <div id="wb-shield-fill" class="hp-shield-fill absolute inset-y-0 left-0 bg-sky-300/85 transition-all duration-300" style="width:${shieldPct}%"></div>
            </div>
            <div id="wb-rage-wrap" class="flex items-center gap-1 shrink-0 w-[86px]" title="Boss Rage ${boss.rage}/${maxRage}">
              <div id="wb-rage-track" class="wb-rage-track flex-1 h-[5px] rounded-full overflow-hidden ${rageReady ? 'rage-ready' : ''}">
                <div id="wb-rage-fill" class="h-full bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-200 transition-all duration-300" style="width:${ragePct}%"></div>
              </div>
              <span id="wb-rage-text" class="text-[8.5px] font-extrabold tabular-nums ${rageReady ? 'text-amber-200' : 'text-amber-400/90'}">${boss.rage}/${maxRage}</span>
            </div>
          </div>

          <div class="wb-hud-stagger-row">
            <div id="wb-stagger-wrap" class="wb-stagger-bar-wrap ${isBroken ? 'is-broken' : ''}" title="Stagger Bar: Reach 100% to Break Boss (skips 1 turn & +35% DMG taken)">
              <div class="wb-stagger-track">
                <div id="wb-stagger-fill" class="wb-stagger-fill" style="width:${stagPct}%"></div>
              </div>
              <span id="wb-stagger-text" class="wb-stagger-text inline-flex items-center justify-center gap-1">
                ${renderUiIcon('spark', 'rq-icon-2xs')}<span id="wb-stagger-label">${isBroken ? 'BROKEN +35% DMG!' : `STAGGER ${stagVal}/${stagMax}`}</span>
              </span>
            </div>

            <div id="wb-hud-statuses" data-status-key="${statusSig}" class="wb-hud-statuses-inline flex flex-wrap items-center gap-1 pt-0.5 ${statusChips ? '' : 'hidden'}">${statusChips}</div>
          </div>
        </div>
      `;
      return;
    }

    // In-place patch path (zero innerHTML rebuilds mid-turn)
    const prevHpPct = hud.dataset.lastBossHpPct !== undefined ? parseFloat(hud.dataset.lastBossHpPct) : hpPct;
    hud.dataset.lastBossHpPct = String(hpPct);

    const elemEl = $('wb-hud-elem');
    if (elemEl && elemEl.dataset.el !== boss.element) {
      elemEl.dataset.el = boss.element;
      elemEl.innerHTML = renderElementIcon(boss.element, 'rq-icon-sm');
      elemEl.title = el.name;
    }
    const phaseEl = $('wb-hud-phase');
    if (phaseEl) {
      const nextPhaseText = `Ph.${phaseNum}/3`;
      if (phaseEl.textContent !== nextPhaseText) phaseEl.textContent = nextPhaseText;
      const nextPhaseClass = `wb-phase-pill px-1.5 py-[1px] rounded border text-[9px] font-extrabold shrink-0 ${phaseCls}`;
      if (phaseEl.className !== nextPhaseClass) phaseEl.className = nextPhaseClass;
    }
    const dmgValEl = $('wb-hud-dmg-val');
    if (dmgValEl) {
      const nextDmgText = fmtNum(totalDmg);
      if (dmgValEl.textContent !== nextDmgText) dmgValEl.textContent = nextDmgText;
    }
    const hpTrail = $('wb-hp-trail');
    if (hpTrail) {
      if (hpPct > prevHpPct) {
        hpTrail.classList.add('is-instant');
        hpTrail.style.width = `${hpPct}%`;
        requestAnimationFrame(() => hpTrail.classList.remove('is-instant'));
      } else if (hpPct < prevHpPct) {
        hpTrail.classList.remove('is-instant');
        hpTrail.style.width = `${hpPct}%`;
      }
    }
    const hpFill = $('wb-hp-fill');
    if (hpFill) hpFill.style.width = `${hpPct}%`;
    const shieldFill = $('wb-shield-fill');
    if (shieldFill) shieldFill.style.width = `${shieldPct}%`;

    const rageWrap = $('wb-rage-wrap');
    if (rageWrap) rageWrap.title = `Boss Rage ${boss.rage}/${maxRage}`;
    const rageTrack = $('wb-rage-track');
    if (rageTrack) rageTrack.classList.toggle('rage-ready', rageReady);
    const rageFill = $('wb-rage-fill');
    if (rageFill) rageFill.style.width = `${ragePct}%`;
    const rageText = $('wb-rage-text');
    if (rageText) {
      const nextRageText = `${boss.rage}/${maxRage}`;
      if (rageText.textContent !== nextRageText) rageText.textContent = nextRageText;
      rageText.classList.toggle('text-amber-200', rageReady);
      rageText.classList.toggle('text-amber-400/90', !rageReady);
    }

    const stagWrap = $('wb-stagger-wrap');
    if (stagWrap) stagWrap.classList.toggle('is-broken', isBroken);
    const stagFill = $('wb-stagger-fill');
    if (stagFill) stagFill.style.width = `${stagPct}%`;
    const stagLabel = $('wb-stagger-label');
    if (stagLabel) {
      const nextStagText = isBroken ? 'BROKEN +35% DMG!' : `STAGGER ${stagVal}/${stagMax}`;
      if (stagLabel.textContent !== nextStagText) stagLabel.textContent = nextStagText;
    }

    const wbIntentEl = $('wb-hud-intent');
    if (wbIntentEl && wbIntentEl.dataset.intentKey !== wbIntentKey) {
      wbIntentEl.dataset.intentKey = wbIntentKey;
      wbIntentEl.className = `wb-hud-intent-pill ${wbIntentCls} ${wbIntent ? '' : 'hidden'}`;
      wbIntentEl.title = wbIntent?.detail || '';
      wbIntentEl.innerHTML = wbIntent ? `${renderUiIcon(wbIntent.icon || 'spark', 'rq-icon-2xs')}<span>${wbIntent.label}</span>` : '';
    }

    const statusWrap = $('wb-hud-statuses');
    if (statusWrap && statusWrap.dataset.statusKey !== statusSig) {
      statusWrap.dataset.statusKey = statusSig;
      const statusChips = renderStatusChipsHTML(boss.statuses, { compact: false });
      statusWrap.innerHTML = statusChips;
      statusWrap.classList.toggle('hidden', !statusChips);
    }
  }

  function renderUnitSlotHTML(unit, isEnemy, slotIndex = 0, options = {}) {
    const isColossal = Boolean(options.colossal);
    const isWbAdd = Boolean(options.worldBossAdd || unit?.isWorldBossAdd);
    const rowType = slotIndex >= 3 ? 'back' : 'front';
    const laneIndex = slotIndex % 3;
    if (!unit) {
      return `
        <div class="arena-slot" data-slot="${slotIndex}" data-row="${rowType}" data-lane="${laneIndex}">
          <div class="arena-empty-pad"></div>
        </div>`;
    }

    const el = ELEMENTS[unit.element] || ELEMENTS.light;
    const hpPct = Math.max(0, Math.min(100, (unit.hp / unit.stats.maxHp) * 100));
    const shieldPct = Math.max(0, Math.min(100, (unit.shield / unit.stats.maxHp) * 100));
    const maxRage = getUnitMaxRage(unit);
    const ragePct = Math.max(0, Math.min(100, (unit.rage / maxRage) * 100));
    const rageReady = unit.rage >= maxRage && unit.alive;
    const isSelectedTarget = isEnemy && AppState.selectedEnemyTargetId === unit.id && unit.alive;
    const isActiveActor = AppState.battleSession?.currentActor?.id === unit.id && AppState.battleStatus !== 'IDLE' && unit.alive;
    const hasTaunt = (unit.statuses || []).some((s) => s.type === STATUS_TYPES.TAUNT);
    const useCompactStatuses = AppState.battleStatus !== 'IDLE' && !isActiveActor && !isSelectedTarget && !unit.isBoss && !isColossal && !isWbAdd && !hasTaunt;
    const isBroken = isColossal && (unit.brokenTurns || 0) > 0;
    const isInspected = AppState.inspectingBattleUnitId === unit.id;

    const hpColor = isColossal
      ? 'from-sky-400 via-cyan-400 to-amber-300'
      : isWbAdd
        ? 'from-orange-400 via-amber-500 to-rose-500'
        : hpPct > 55
          ? 'from-emerald-400 to-emerald-600'
          : hpPct > 25
            ? 'from-amber-400 to-amber-600'
            : 'from-rose-400 to-rose-600';
    const statusIcons = renderStatusChipsHTML(unit.statuses, { compact: useCompactStatuses });

    const bossTitleAttr = unit.isBoss && unit.bossPassive
      ? ` title="Boss Passive — ${unit.bossPassive.name}: ${unit.bossPassive.desc}"`
      : isWbAdd
        ? ` title="Molten Core — Destroy in ${unit.coreCountdown || 1}t for +25 Boss Stagger & +20 Team Rage!"`
        : '';

    const coreCountdownHTML = isWbAdd && unit.alive
      ? `<span id="core-countdown-${unit.id}" class="wb-core-countdown inline-flex items-center gap-0.5 ${unit.coreCountdown <= 1 ? 'is-urgent' : ''}" title="Detonates in ${unit.coreCountdown} turn(s)!">${renderUiIcon('bomb', 'rq-icon-2xs')}<span id="core-countdown-val-${unit.id}">${unit.coreCountdown}T</span></span>`
      : '';

    const underHudHTML = isColossal
      ? ''
      : `
        <!-- Compact Feet-Overlay Micro-HUD: HP + Rage + Element always visible; Nameplate & numeric Rage shown on active/target/boss/inspect -->
        <div class="unit-under-hud">
          <div class="unit-foot-label">
            ${unit.isBoss ? `${renderUiIcon('crown', 'rq-icon-2xs text-amber-300')} ` : ''}${unit.name} <span class="unit-level-tag text-slate-400 font-semibold">Lv${unit.level}</span>
          </div>
          <div class="unit-hud-capsule">
            <span id="unit-elem-icon-${unit.id}" data-el="${unit.element}" class="inline-flex items-center justify-center leading-none shrink-0" title="${el.name}">${renderElementIcon(unit.element, 'rq-icon-xs')}</span>
            <div class="flex-1 min-w-0 space-y-[2px]">
              <div class="relative w-full h-[5.5px] rounded-full bg-slate-950/90 border border-slate-700/80 overflow-hidden">
                <div id="hp-trail-${unit.id}" class="hp-trail-fill" data-hp-pct="${hpPct}" style="width:${hpPct}%"></div>
                <div id="hp-fill-${unit.id}" class="hp-main-fill h-full bg-gradient-to-r ${hpColor}" style="width:${hpPct}%"></div>
                <div id="shield-fill-${unit.id}" class="hp-shield-fill absolute inset-y-0 left-0 bg-sky-300/85 transition-all duration-300" style="width:${shieldPct}%"></div>
              </div>
              <div class="flex items-center gap-1" title="Rage ${unit.rage}/${maxRage}">
                <div class="flex-1 h-[3.5px] rounded-full bg-slate-950/90 border border-slate-800/90 overflow-hidden ${rageReady ? 'rage-ready' : ''}" data-max-rage="${maxRage}">
                  <div id="rage-fill-${unit.id}" class="h-full bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-200 transition-all duration-300" style="width:${ragePct}%"></div>
                </div>
                <span id="rage-text-${unit.id}" class="unit-rage-text text-[8px] font-extrabold leading-none tabular-nums shrink-0 ${rageReady ? 'text-amber-200' : 'text-amber-400/90'}">${unit.rage}/${maxRage}</span>
              </div>
            </div>
          </div>
          <div id="status-bar-${unit.id}" data-status-key="${getStatusSignature(unit.statuses, useCompactStatuses)}" class="unit-status-strip">
            ${statusIcons}
          </div>
        </div>
      `;

    return `
      <div
        id="unit-tile-${unit.id}"
        data-unit-id="${unit.id}"
        data-team="${unit.team}"
        data-slot="${slotIndex}"
        data-row="${rowType}"
        data-lane="${laneIndex}"
        ${unit.isBoss ? 'data-boss="true"' : ''}
        ${isColossal ? 'data-colossal="true"' : ''}
        ${isWbAdd ? 'data-wb-add="true"' : ''}
        ${bossTitleAttr}
        class="unit-tile arena-slot cursor-pointer ${unit.isBoss ? 'is-boss' : ''} ${
          isColossal ? 'is-colossal-boss' : ''
        } ${isWbAdd ? 'is-wb-add' : ''} ${isBroken ? 'boss-broken' : ''} ${
          unit.stars >= 5 && unit.alive ? 'is-awakened-5star' : ''
        } ${
          rageReady && !isColossal ? 'is-rage-ready' : ''
        } ${
          unit.isBoss && unit.bossEnraged && unit.alive ? 'boss-enraged' : ''
        } ${
          !unit.alive ? 'opacity-25 grayscale' : ''
        } ${isSelectedTarget ? 'is-targeted' : ''} ${isActiveActor ? 'active-actor' : ''} ${isInspected ? 'is-inspected' : ''}"
      >
        <!-- 2.5D Ground Shadow & Glowing Ground Aura Ring -->
        <div class="unit-ground-shadow"></div>
        <div class="unit-ground-ring"></div>

        <!-- Borderless Sprite Stage (Badges & Inspect Pill anchored cleanly relative to sprite) -->
        <div class="unit-sprite-stage">
          <div id="dash-rig-${unit.id}" class="unit-dash-rig">
            <div id="sprite-wrap-${unit.id}" class="svg-box unit-sprite-box ${unit.alive ? 'sprite-idle' : ''}">
              <div class="unit-sprite-facing">
                ${renderCreatureSVG(unit.templateId, unit.stars, true)}
              </div>
            </div>
          </div>
          ${coreCountdownHTML}
          ${!isColossal ? `<span id="rage-ready-badge-${unit.id}" class="unit-rage-ready-badge inline-flex items-center gap-0.5 ${rageReady ? '' : 'hidden'}">${renderUiIcon('spark', 'rq-icon-2xs')} READY</span>` : ''}
          <span id="active-badge-${unit.id}" class="unit-active-badge ${isActiveActor ? '' : 'hidden'}">TURN</span>
          ${isEnemy ? `<span id="target-badge-${unit.id}" class="unit-target-badge ${isSelectedTarget ? '' : 'hidden'}">TARGET</span>` : ''}
          ${isEnemy && !isColossal && unit.isBoss ? `<span id="intent-badge-${unit.id}" data-intent-key="" class="unit-intent-pill hidden"></span>` : ''}
          ${isEnemy && !isColossal ? `<button type="button" id="inspect-pill-${unit.id}" data-inspect-pill="${unit.id}" class="unit-inspect-pill shrink-0 w-5 h-5 rounded-full flex items-center justify-center leading-none p-0 ${unit.isBoss || isSelectedTarget ? '' : 'hidden'}" title="Inspect ${unit.name}">i</button>` : ''}
          ${isEnemy ? `<span id="elem-adv-${unit.id}" class="elem-adv-badge hidden"></span>` : ''}
        </div>

        ${underHudHTML}
      </div>
    `;
  }

  function bindEnemyTileEvents(tile) {
    if (!tile) return;
    const uid = tile.dataset.unitId;
    const statusBar = $(`status-bar-${uid}`);
    if (statusBar) {
      statusBar.addEventListener('click', (e) => {
        e.stopPropagation();
        SoundFX.click();
        openBattleUnitInspector(uid);
      });
    }
    const inspectPill = $(`inspect-pill-${uid}`);
    if (inspectPill) {
      inspectPill.addEventListener('click', (e) => {
        e.stopPropagation();
        SoundFX.click();
        openBattleUnitInspector(uid);
      });
    }
    tile.addEventListener('click', (e) => {
      e.stopPropagation();
      const session = AppState.battleSession;
      const unit = session?.units.find((u) => u.id === uid);
      if (!unit) return;
      SoundFX.click();
      if (AppState.battleStatus === 'IDLE' || AppState.battleStatus === 'ENDED' || !unit.alive) {
        openBattleUnitInspector(uid);
        return;
      }
      AppState.selectedEnemyTargetId = AppState.selectedEnemyTargetId === uid ? null : uid;
      refreshAllUnitVisuals();
      if (AppState.battleStatus === 'WAITING_INPUT') {
        renderBattleActionDock();
      }
    });
    tile.addEventListener('mouseenter', () => {
      const session = AppState.battleSession;
      const unit = session?.units.find((u) => u.id === uid);
      if (!unit || !unit.alive) return;
      AppState.hoveredEnemyId = uid;
      updateElementAdvantageIndicators();
      if (AppState.battleStatus === 'WAITING_INPUT') {
        renderBattleActionDock();
      }
    });
    tile.addEventListener('mouseleave', () => {
      if (AppState.hoveredEnemyId === uid) {
        AppState.hoveredEnemyId = null;
        updateElementAdvantageIndicators();
        if (AppState.battleStatus === 'WAITING_INPUT') {
          renderBattleActionDock();
        }
      }
    });
  }

  // Patch ONLY the flanking World Boss add slots mid-combat without rebuilding #player-grid or the Boss tile
  function syncWorldBossFlankSlots() {
    const session = AppState.battleSession;
    const enemyGrid = $('enemy-grid');
    if (!session || !session.worldBossMode || !enemyGrid) return;
    const leftHost = enemyGrid.querySelector('.wb-flank-left');
    const rightHost = enemyGrid.querySelector('.wb-flank-right');
    if (!leftHost || !rightHost) {
      renderBattleArenaFull();
      return;
    }

    const livingAdds = session.units.filter((u) => u.team === 'B' && u.isWorldBossAdd && u.alive);
    enemyGrid.classList.toggle('world-boss-has-adds', livingAdds.length > 0);
    const leftAdd = livingAdds.find((u) => u.slot === 0) || null;
    const rightAdd = livingAdds.find((u) => u.slot === 2) || livingAdds.find((u) => u !== leftAdd) || null;

    let changed = false;
    const syncSlot = (host, addUnit) => {
      const currentTile = host.querySelector('.unit-tile');
      const currentId = currentTile ? currentTile.dataset.unitId : '';
      const targetId = addUnit ? addUnit.id : '';
      if (currentId === targetId) return;
      changed = true;
      host.innerHTML = addUnit ? renderUnitSlotHTML(addUnit, true, addUnit.slot, { worldBossAdd: true }) : '';
      const newTile = host.querySelector('.unit-tile');
      if (newTile) bindEnemyTileEvents(newTile);
    };

    syncSlot(leftHost, leftAdd);
    syncSlot(rightHost, rightAdd);

    if (changed) {
      invalidateSlotCoordCache();
      requestAnimationFrame(() => cacheBattleSlotCoords());
    }
  }

  function renderBattleArenaFull() {
    const session = AppState.battleSession;
    if (!session) return;

    // Reset cached dock/turn-bar/boss-hud signatures on fresh battle setup
    const dock = $('ult-portrait-dock');
    if (dock) dock.dataset.sessionSig = '';
    const turnBar = $('turn-order-bar');
    if (turnBar) turnBar.dataset.orderSig = '';
    const wbHud = $('world-boss-hud');
    if (wbHud) wbHud.dataset.builtBossId = '';

    // Player Left 2x3 (2 cols x 3 rows): Back [3,4,5] in left col, Front [0,1,2] in right col (center-facing)
    const playerOrder = [3, 0, 4, 1, 5, 2];
    const playerBySlot = Object.fromEntries(session.units.filter((u) => u.team === 'A').map((u) => [u.slot, u]));
    $('player-grid').innerHTML = playerOrder.map((s) => renderUnitSlotHTML(playerBySlot[s], false, s)).join('');

    // Enemy Right 2x3 (or Asymmetric Colossal World Boss Showcase + optional Molten Core Adds)
    const enemyGrid = $('enemy-grid');
    const battleStage = $('battle-stage');
    if (session.worldBossMode) {
      battleStage?.classList.add('is-world-boss-stage');
      enemyGrid.classList.add('world-boss-grid');
      enemyGrid.dataset.bossMechanic = session.worldBossMechanic || 'maelstrom';
      const bossUnit =
        session.units.find((u) => u.team === 'B' && u.isColossalBoss) ||
        session.units.find((u) => u.team === 'B' && u.isBoss) ||
        session.units.find((u) => u.team === 'B');
      const livingAdds = session.units.filter((u) => u.team === 'B' && u.isWorldBossAdd && u.alive);
      enemyGrid.classList.toggle('world-boss-has-adds', livingAdds.length > 0);
      const leftAdd = livingAdds.find((u) => u.slot === 0) || null;
      const rightAdd = livingAdds.find((u) => u.slot === 2) || livingAdds.find((u) => u !== leftAdd) || null;
      const leftFlankHTML = `<div class="wb-flank-slot wb-flank-left">${leftAdd ? renderUnitSlotHTML(leftAdd, true, leftAdd.slot, { worldBossAdd: true }) : ''}</div>`;
      const bossHTML = `<div class="wb-boss-center">${bossUnit ? renderUnitSlotHTML(bossUnit, true, bossUnit.slot, { colossal: true }) : ''}</div>`;
      const rightFlankHTML = `<div class="wb-flank-slot wb-flank-right">${rightAdd ? renderUnitSlotHTML(rightAdd, true, rightAdd.slot, { worldBossAdd: true }) : ''}</div>`;
      enemyGrid.innerHTML = leftFlankHTML + bossHTML + rightFlankHTML;
    } else {
      battleStage?.classList.remove('is-world-boss-stage');
      enemyGrid.classList.remove('world-boss-grid', 'world-boss-has-adds');
      delete enemyGrid.dataset.bossMechanic;
      const enemyOrder = [0, 3, 1, 4, 2, 5];
      const enemyBySlot = Object.fromEntries(session.units.filter((u) => u.team === 'B').map((u) => [u.slot, u]));
      enemyGrid.innerHTML = enemyOrder.map((s) => renderUnitSlotHTML(enemyBySlot[s], true, s)).join('');
    }

    ensureBattleVfxLayer(false);
    renderWorldBossHud();
    updateAliveCounters();

    // Bind tap-to-inspect on player tiles & status strips
    $('player-grid').querySelectorAll('.unit-tile').forEach((tile) => {
      const uid = tile.dataset.unitId;
      tile.addEventListener('click', (e) => {
        e.stopPropagation();
        SoundFX.click();
        openBattleUnitInspector(uid);
      });
    });

    // Bind tap-to-target, tap-to-inspect (IDLE/ENDED, status chips, info pill) and hover preview on enemy tiles
    $('enemy-grid').querySelectorAll('.unit-tile').forEach((tile) => {
      bindEnemyTileEvents(tile);
    });

    // Warm the 12-slot coordinate cache on the next layout frame
    invalidateSlotCoordCache();
    requestAnimationFrame(() => cacheBattleSlotCoords());
  }

  function updateElementAdvantageIndicators() {
    const session = AppState.battleSession;
    if (!session) return;

    const isManualPlayerTurn =
      AppState.battleStatus === 'WAITING_INPUT' &&
      session.currentActor &&
      session.currentActor.team === 'A' &&
      session.currentActor.alive;
    const actor = isManualPlayerTurn ? session.currentActor : null;
    const livingEnemies = session.units.filter((u) => u.team === 'B' && u.alive);
    const taunters = livingEnemies.filter((e) => (e.statuses || []).some((s) => s.type === STATUS_TYPES.TAUNT));
    const hasEnemyTaunt = taunters.length > 0;

    for (const unit of session.units) {
      if (unit.team !== 'B') continue;
      const badge = $(`elem-adv-${unit.id}`);
      const tile = $(`unit-tile-${unit.id}`);
      if (!badge) continue;

      if (tile) {
        tile.classList.remove('target-preview-valid', 'taunt-lock-ring');
      }

      if (!actor || !unit.alive) {
        badge.className = 'elem-adv-badge hidden';
        badge.textContent = '';
        continue;
      }

      const isTaunting = hasEnemyTaunt && (unit.statuses || []).some((s) => s.type === STATUS_TYPES.TAUNT);
      if (tile) {
        if (isTaunting) {
          tile.classList.add('taunt-lock-ring');
        } else if (!hasEnemyTaunt) {
          tile.classList.add('target-preview-valid');
        }
      }

      const mult = getElementMultiplier(actor.element, unit.element);
      const isFocused = AppState.hoveredEnemyId === unit.id || AppState.selectedEnemyTargetId === unit.id;

      if (isTaunting) {
        const multTag = mult > 1 ? ` ▲${mult}×` : mult < 1 ? ` ▼${mult}×` : '';
        badge.innerHTML = `<span class="inline-flex items-center gap-0.5">${renderUiIcon('lock', 'rq-icon-2xs')} TAUNT${multTag}</span>`;
        badge.title = `Taunt Lock active — single-target attacks are forced onto ${unit.name}`;
        badge.className = 'elem-adv-badge elem-adv-taunt elem-adv-emphasized';
      } else if (mult > 1) {
        badge.textContent = `▲ ${mult}×`;
        badge.title = `${ELEMENTS[actor.element]?.name || actor.element} vs ${ELEMENTS[unit.element]?.name || unit.element}: Super Effective (${mult}×)`;
        badge.className = `elem-adv-badge elem-adv-strong ${isFocused ? 'elem-adv-emphasized' : 'elem-adv-subtle'}`;
      } else if (mult < 1) {
        badge.textContent = `▼ ${mult}×`;
        badge.title = `${ELEMENTS[actor.element]?.name || actor.element} vs ${ELEMENTS[unit.element]?.name || unit.element}: Resisted (${mult}×)`;
        badge.className = `elem-adv-badge elem-adv-weak ${isFocused ? 'elem-adv-emphasized' : 'elem-adv-subtle'}`;
      } else {
        badge.className = 'elem-adv-badge hidden';
        badge.textContent = '';
      }
    }
  }

  function updateAliveCounters() {
    const session = AppState.battleSession;
    if (!session) return;
    const eTotal = session.units.filter((u) => u.team === 'B');
    const pTotal = session.units.filter((u) => u.team === 'A');
    $('enemy-alive-count').textContent = session.worldBossMode
      ? `Ph.${session.worldBossPhase || 1}`
      : `${eTotal.filter((u) => u.alive).length}/${eTotal.length}`;
    $('player-alive-count').textContent = `${pTotal.filter((u) => u.alive).length}/${pTotal.length}`;
    $('battle-round-badge').textContent = `Rd ${session.round}/${session.maxRounds}`;
  }

  function refreshAllUnitVisuals() {
    const session = AppState.battleSession;
    if (!session) return;
    updateAliveCounters();
    updateBattleLiveChrome();
    renderUltPortraitDock();

    for (const unit of session.units) {
      const tile = $(`unit-tile-${unit.id}`);
      if (!tile) continue;

      const hpPct = Math.max(0, Math.min(100, (unit.hp / unit.stats.maxHp) * 100));
      const shieldPct = Math.max(0, Math.min(100, (unit.shield / unit.stats.maxHp) * 100));
      const maxRage = getUnitMaxRage(unit);
      const ragePct = Math.max(0, Math.min(100, (unit.rage / maxRage) * 100));
      const rageReady = unit.rage >= maxRage && unit.alive;
      const isActive = session.currentActor?.id === unit.id && AppState.battleStatus !== 'IDLE' && unit.alive;
      const isTargeted = unit.team === 'B' && AppState.selectedEnemyTargetId === unit.id && unit.alive;
      const isColossal = Boolean(session.worldBossMode && unit.isColossalBoss);
      const isWbAdd = Boolean(unit.isWorldBossAdd);
      const hasTaunt = (unit.statuses || []).some((s) => s.type === STATUS_TYPES.TAUNT);
      const useCompactStatuses = AppState.battleStatus !== 'IDLE' && !isActive && !isTargeted && !unit.isBoss && !isColossal && !isWbAdd && !hasTaunt;

      const hpTrail = $(`hp-trail-${unit.id}`);
      const hpFill = $(`hp-fill-${unit.id}`);
      const shieldFill = $(`shield-fill-${unit.id}`);
      const rageFill = $(`rage-fill-${unit.id}`);
      const rageText = $(`rage-text-${unit.id}`);
      const statusBar = $(`status-bar-${unit.id}`);
      const activeBadge = $(`active-badge-${unit.id}`);
      const elemIconEl = $(`unit-elem-icon-${unit.id}`);

      if (elemIconEl) {
        const elDef = ELEMENTS[unit.element] || ELEMENTS.light;
        if (elemIconEl.dataset.el !== unit.element) {
          elemIconEl.dataset.el = unit.element;
          elemIconEl.innerHTML = renderElementIcon(unit.element, 'rq-icon-xs');
          elemIconEl.title = elDef.name;
        }
      }

      if (hpTrail) {
        const prevPct = parseFloat(hpTrail.dataset.hpPct ?? String(hpPct));
        if (hpPct > prevPct) {
          hpTrail.classList.add('is-instant');
          hpTrail.style.width = `${hpPct}%`;
          requestAnimationFrame(() => hpTrail.classList.remove('is-instant'));
        } else if (hpPct < prevPct) {
          hpTrail.classList.remove('is-instant');
          hpTrail.style.width = `${hpPct}%`;
        }
        hpTrail.dataset.hpPct = String(hpPct);
      }
      if (hpFill) {
        const nextHpWidth = `${hpPct}%`;
        if (hpFill.style.width !== nextHpWidth) hpFill.style.width = nextHpWidth;
        const nextHpClass = `hp-main-fill h-full bg-gradient-to-r ${
          isColossal
            ? 'from-sky-400 via-cyan-400 to-amber-300'
            : isWbAdd
              ? 'from-orange-400 via-amber-500 to-rose-500'
              : hpPct > 55
                ? 'from-emerald-400 to-emerald-600'
                : hpPct > 25
                  ? 'from-amber-400 to-amber-600'
                  : 'from-rose-400 to-rose-600'
        }`;
        if (hpFill.className !== nextHpClass) hpFill.className = nextHpClass;
      }
      if (shieldFill) {
        const nextShieldWidth = `${shieldPct}%`;
        if (shieldFill.style.width !== nextShieldWidth) shieldFill.style.width = nextShieldWidth;
      }
      if (rageFill) {
        const nextRageWidth = `${ragePct}%`;
        if (rageFill.style.width !== nextRageWidth) rageFill.style.width = nextRageWidth;
        rageFill.parentElement.classList.toggle('rage-ready', rageReady);
        if (rageFill.parentElement.parentElement) {
          const nextTitle = `Rage ${unit.rage}/${maxRage}`;
          if (rageFill.parentElement.parentElement.title !== nextTitle) {
            rageFill.parentElement.parentElement.title = nextTitle;
          }
        }
      }
      if (rageText) {
        const nextRageText = `${unit.rage}/${maxRage}`;
        if (rageText.textContent !== nextRageText) rageText.textContent = nextRageText;
        rageText.classList.toggle('text-amber-200', rageReady);
        rageText.classList.toggle('text-amber-400/90', !rageReady);
      }

      if (isColossal) {
        const isBroken = (unit.brokenTurns || 0) > 0;
        tile.classList.toggle('boss-broken', isBroken);
      }

      if (isWbAdd) {
        const cdEl = $(`core-countdown-${unit.id}`);
        const cdValEl = $(`core-countdown-val-${unit.id}`);
        if (cdEl) {
          const nextCd = `${unit.coreCountdown || 0}T`;
          if (cdValEl && cdValEl.textContent !== nextCd) cdValEl.textContent = nextCd;
          cdEl.classList.toggle('is-urgent', (unit.coreCountdown || 0) <= 1);
        }
      }

      if (statusBar) {
        const nextStatusSig = getStatusSignature(unit.statuses, useCompactStatuses);
        if (statusBar.dataset.statusKey !== nextStatusSig) {
          statusBar.dataset.statusKey = nextStatusSig;
          statusBar.innerHTML = renderStatusChipsHTML(unit.statuses, { compact: useCompactStatuses });
        }
      }

      tile.classList.toggle('active-actor', isActive);
      tile.classList.toggle('is-inspected', AppState.inspectingBattleUnitId === unit.id);
      tile.classList.toggle('is-awakened-5star', unit.stars >= 5 && unit.alive);
      tile.classList.toggle('is-rage-ready', rageReady && !isColossal);
      const readyBadge = $(`rage-ready-badge-${unit.id}`);
      if (readyBadge) readyBadge.classList.toggle('hidden', !(rageReady && !isColossal));
      if (activeBadge) activeBadge.classList.toggle('hidden', !isActive);
      if (unit.isBoss) {
        tile.classList.toggle('boss-enraged', Boolean(unit.bossEnraged && unit.alive));
      }

      if (!unit.alive) {
        tile.classList.add('opacity-25', 'grayscale');
        tile.classList.remove('is-targeted', 'is-reacting');
        const wrap = $(`sprite-wrap-${unit.id}`);
        if (wrap) wrap.classList.remove('sprite-idle');
      } else {
        tile.classList.remove('opacity-25', 'grayscale');
        const wrap = $(`sprite-wrap-${unit.id}`);
        if (wrap) wrap.classList.add('sprite-idle');
      }

      if (unit.team === 'B') {
        tile.classList.toggle('is-targeted', isTargeted);
        const badge = $(`target-badge-${unit.id}`);
        if (badge) badge.classList.toggle('hidden', !isTargeted);
        const pill = $(`inspect-pill-${unit.id}`);
        if (pill) {
          pill.classList.toggle('hidden', !(unit.isBoss || isTargeted));
        }
        if (unit.isBoss && !isColossal) {
          const intentEl = $(`intent-badge-${unit.id}`);
          if (intentEl) {
            const intent = typeof session.getUnitIntent === 'function' ? session.getUnitIntent(unit) : null;
            const nextKey = intent ? `${intent.kind}:${intent.label}` : '';
            if (intentEl.dataset.intentKey !== nextKey) {
              intentEl.dataset.intentKey = nextKey;
              intentEl.className = `unit-intent-pill ${intent?.tone === 'crimson' ? 'is-crimson' : 'is-amber'} ${intent ? '' : 'hidden'}`;
              intentEl.title = intent?.detail || '';
              intentEl.innerHTML = intent ? `${renderUiIcon(intent.icon || 'spark', 'rq-icon-2xs')}<span>${intent.label}</span>` : '';
            }
          }
        }
      }
    }
    updateElementAdvantageIndicators();
    renderWorldBossHud();
    if (session.worldBossMode) {
      const wbBadge = $('battle-boss-damage-badge');
      const wbBoss = session.units.find((u) => u.team === 'B' && u.isColossalBoss);
      if (wbBadge) {
        const stagPart = wbBoss
          ? ((wbBoss.brokenTurns || 0) > 0 ? ' • BROKEN!' : ` • Stagger ${wbBoss.stagger || 0}/${wbBoss.staggerMax || 100}`)
          : '';
        wbBadge.textContent = `Ph.${session.worldBossPhase || 1} • ${fmtNum(session.getWorldBossDamage())} DMG${stagPart}`;
      }
    }
    if (AppState.inspectingBattleUnitId) {
      renderBattleUnitInspector(false);
    }
  }

  function getTurnOrderDisplayLimit() {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
    if (vw <= 740) return 5;
    if (vh <= 500 || vw <= 900) return 6;
    return 8;
  }

  function renderTurnOrderBar() {
    const session = AppState.battleSession;
    if (!session) return;
    const bar = $('turn-order-bar');
    if (!bar) return;
    const maxSlots = getTurnOrderDisplayLimit();
    const upcoming = session.getUpcomingOrder(maxSlots);
    const current = session.currentActor && session.currentActor.alive && AppState.battleStatus !== 'IDLE'
      ? [session.currentActor, ...upcoming.filter((u) => u.id !== session.currentActor.id)].slice(0, maxSlots)
      : upcoming.slice(0, maxSlots);

    const orderSig = `${maxSlots}:${AppState.battleStatus !== 'IDLE' ? 'A' : 'I'}:${current.map((u) => `${u.id}:${u.stars}`).join('|')}`;
    if (bar.dataset.orderSig === orderSig) return;
    bar.dataset.orderSig = orderSig;

    bar.innerHTML = current.map((u, idx) => {
      const isCurrent = idx === 0 && AppState.battleStatus !== 'IDLE';
      const teamCls = u.team === 'A' ? 'is-ally' : 'is-enemy';
      return `
        <button type="button" data-inspect-unit="${u.id}" title="Inspect ${u.name}" class="turn-order-chip ${teamCls} ${isCurrent ? 'is-current' : ''} relative shrink-0 flex items-center justify-center rounded-lg transition cursor-pointer">
          <div class="turn-order-portrait svg-box overflow-hidden">
            ${renderCreatureSVG(u.templateId, u.stars, { bare: true })}
          </div>
          <span class="turn-order-team-bar" aria-hidden="true"></span>
          ${isCurrent ? '<span class="turn-order-now-pill">NOW</span>' : ''}
        </button>
      `;
    }).join('');
  }

  function ensureUltPortraitDock() {
    const arena = $('battle-arena');
    if (!arena) return null;
    let dock = $('ult-portrait-dock');
    if (!dock) {
      dock = document.createElement('div');
      dock.id = 'ult-portrait-dock';
      dock.className = 'hidden';
      arena.appendChild(dock);
    }
    return dock;
  }

  function promoteQueuedUltsInTurnQueue(session) {
    if (!session || !Array.isArray(AppState.ultComboQueue)) return;
    AppState.ultComboQueue = AppState.ultComboQueue.filter((uid) => {
      const u = session.units.find((unit) => unit.id === uid);
      return Boolean(u && u.team === 'A' && u.alive && u.rage >= getUnitMaxRage(u));
    });
    if (AppState.ultComboQueue.length === 0 || !Array.isArray(session.turnQueue)) return;

    const promoted = [];
    for (const uid of AppState.ultComboQueue) {
      const idx = session.turnQueue.findIndex((u) => u && u.id === uid && u.alive);
      if (idx !== -1) {
        const [unit] = session.turnQueue.splice(idx, 1);
        promoted.push(unit);
      }
    }
    if (promoted.length > 0) {
      session.turnQueue.unshift(...promoted);
      renderTurnOrderBar();
    }
  }

  function queuePortraitUltimate(unitId) {
    const session = AppState.battleSession;
    if (!session || !unitId) return;
    const unit = session.units.find((u) => u.id === unitId && u.team === 'A');
    if (!unit || !unit.alive) return;

    const maxRage = getUnitMaxRage(unit);
    if (unit.rage < maxRage) {
      SoundFX.click();
      openBattleUnitInspector(unit.id);
      return;
    }

    if (AppState.battleStatus === 'WAITING_INPUT' && session.currentActor?.id === unit.id) {
      handleManualAction(true);
      return;
    }

    const existingIdx = AppState.ultComboQueue.indexOf(unit.id);
    if (existingIdx !== -1) {
      AppState.ultComboQueue.splice(existingIdx, 1);
      SoundFX.click();
    } else {
      AppState.ultComboQueue.push(unit.id);
      SoundFX.interrupt();
      triggerHaptic(15);
    }
    promoteQueuedUltsInTurnQueue(session);
    renderUltPortraitDock();
  }

  function renderUltPortraitDock() {
    const dock = ensureUltPortraitDock();
    if (!dock) return;
    const session = AppState.battleSession;
    const shouldShow = Boolean(session && AppState.battleStatus === 'RUNNING');
    dock.classList.toggle('hidden', !shouldShow);
    if (!shouldShow) return;

    const allies = session.units
      .filter((u) => u.team === 'A')
      .sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0));

    const sessionSig = allies.map((u) => `${u.id}:${u.templateId}:${u.stars}`).join('|');

    // Build ally portrait DOM buttons once per battle session, then patch widths/classes/badges in place
    if (dock.dataset.sessionSig !== sessionSig) {
      dock.dataset.sessionSig = sessionSig;
      dock.innerHTML = `
        <div id="ult-dock-break-pill" class="ult-dock-break-pill hidden">
          ${renderUiIcon('spark', 'rq-icon-2xs')}
          <span>BREAK +35% • CHAIN ULTS</span>
        </div>
        <div class="ult-dock-row">
          ${allies.map((u) => {
            const stars = Math.max(1, Math.min(5, Number(u.stars || 3)));
            const fallbackCall = `window.AetherReliquary.Data._fallbackSprite(this,'${u.templateId}',${stars},true)`;
            const spriteSrc = typeof getCreatureSpritePath === 'function'
              ? getCreatureSpritePath(u.templateId)
              : `assets/sprites/${u.templateId}.webp`;
            return `
              <button type="button" id="ult-dock-btn-${u.id}" data-ult-unit="${u.id}" class="ult-dock-btn">
                <span id="ult-dock-elem-${u.id}" data-el="${u.element}" class="ult-dock-elem inline-flex items-center justify-center">${renderElementIcon(u.element, 'rq-icon-2xs')}</span>
                <span id="ult-dock-ready-${u.id}" class="ult-dock-ready-tag hidden">★ ULT</span>
                <span id="ult-dock-pact-${u.id}" class="ult-dock-pact-tag hidden">✦ PACT</span>
                <span id="ult-dock-queue-${u.id}" class="ult-dock-queue-badge hidden"></span>
                <div class="ult-dock-sprite">
                  <img src="${spriteSrc}" alt="${u.name}" draggable="false" onerror="${fallbackCall}" />
                </div>
                <div class="ult-dock-bars">
                  <div class="ult-dock-bar-track"><div id="ult-dock-hp-${u.id}" class="ult-dock-hp-fill" style="width:100%"></div></div>
                  <div class="ult-dock-bar-track"><div id="ult-dock-rage-${u.id}" class="ult-dock-rage-fill" style="width:0%"></div></div>
                </div>
              </button>
            `;
          }).join('')}
        </div>
      `;

      dock.querySelectorAll('.ult-dock-btn').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          queuePortraitUltimate(btn.dataset.ultUnit);
        });
      });
    }

    // Determine Pact Resonance anchor template ID (last queued ally OR last ulted ally in active Team A chain)
    const chainState = typeof session.getUltChainState === 'function' ? session.getUltChainState() : null;
    const pactUsedRound = Boolean(chainState?.pactResonanceUsedTeamA);
    let pactAnchorTplId = null;
    if (!pactUsedRound) {
      if (AppState.ultComboQueue.length > 0) {
        const lastQueuedId = AppState.ultComboQueue[AppState.ultComboQueue.length - 1];
        const lastQueuedUnit = allies.find((a) => a.id === lastQueuedId && a.alive);
        if (lastQueuedUnit) pactAnchorTplId = lastQueuedUnit.templateId;
      } else if (chainState && chainState.team === 'A' && chainState.count > 0 && chainState.lastActorTemplateId) {
        pactAnchorTplId = chainState.lastActorTemplateId;
      }
    }

    let anyAllyUltReady = false;
    for (let i = 0; i < allies.length; i++) {
      const u = allies[i];
      const btn = $(`ult-dock-btn-${u.id}`);
      if (!btn) continue;
      const maxRage = getUnitMaxRage(u);
      const hpPct = u.stats?.maxHp > 0 ? Math.max(0, Math.min(100, Math.round((u.hp / u.stats.maxHp) * 100))) : 0;
      const ragePct = maxRage > 0 ? Math.max(0, Math.min(100, Math.round((u.rage / maxRage) * 100))) : 0;
      const isReady = u.alive && u.rage >= maxRage;
      if (isReady) anyAllyUltReady = true;
      const queueIdx = isReady ? AppState.ultComboQueue.indexOf(u.id) : -1;
      const isQueued = queueIdx !== -1;
      const isActive = session.currentActor?.id === u.id && u.alive;
      const matchedPact = isReady && !isQueued && pactAnchorTplId && typeof session.getActivePactBetween === 'function'
        ? session.getActivePactBetween('A', pactAnchorTplId, u.templateId)
        : null;
      const isPactLink = Boolean(matchedPact);

      btn.classList.toggle('is-ko', !u.alive);
      btn.classList.toggle('is-active-turn', isActive);
      btn.classList.toggle('is-ult-ready', isReady);
      btn.classList.toggle('is-ult-queued', isQueued);
      btn.classList.toggle('is-pact-link', isPactLink);
      const nextTitle = `${u.name} (${u.rage}/${maxRage} Rage${isPactLink ? ` — Tap for ${matchedPact.name} Pact Resonance!` : isReady ? ' — Tap to fire Ultimate!' : ''})`;
      if (btn.title !== nextTitle) btn.title = nextTitle;

      const elemEl = $(`ult-dock-elem-${u.id}`);
      if (elemEl && elemEl.dataset.el !== u.element) {
        elemEl.dataset.el = u.element;
        elemEl.innerHTML = renderElementIcon(u.element, 'rq-icon-2xs');
      }

      const readyTag = $(`ult-dock-ready-${u.id}`);
      if (readyTag) readyTag.classList.toggle('hidden', !(isReady && !isQueued && !isPactLink));

      const pactTag = $(`ult-dock-pact-${u.id}`);
      if (pactTag) pactTag.classList.toggle('hidden', !isPactLink);

      const queueTag = $(`ult-dock-queue-${u.id}`);
      if (queueTag) {
        queueTag.classList.toggle('hidden', !isQueued);
        if (isQueued) {
          const nextQ = `#${queueIdx + 1}`;
          if (queueTag.textContent !== nextQ) queueTag.textContent = nextQ;
        }
      }

      const hpEl = $(`ult-dock-hp-${u.id}`);
      if (hpEl) {
        const w = `${hpPct}%`;
        if (hpEl.style.width !== w) hpEl.style.width = w;
      }
      const rageEl = $(`ult-dock-rage-${u.id}`);
      if (rageEl) {
        const w = `${ragePct}%`;
        if (rageEl.style.width !== w) rageEl.style.width = w;
      }
    }

    // World Boss Break Window Cue (only in SEMI mode when Colossal Boss is Broken & an ally has 100% Rage)
    const wbBoss = session.worldBossMode
      ? session.units.find((u) => u.team === 'B' && u.isColossalBoss && u.alive)
      : null;
    const showBreakWindow = Boolean(
      wbBoss &&
      (wbBoss.brokenTurns || 0) > 0 &&
      AppState.autoMode === 'semi' &&
      anyAllyUltReady
    );
    dock.classList.toggle('is-break-window', showBreakWindow);
    const breakPill = $('ult-dock-break-pill');
    if (breakPill) breakPill.classList.toggle('hidden', !showBreakWindow);
  }

  function renderBattleActionDock() {
    const dock = $('battle-action-dock');
    const stage = CAMPAIGN_STAGES[AppState.selectedStageIndex];

    if (AppState.battleStatus === 'IDLE') {
      const hasUnits = economy.state.formation.some(Boolean);
      dock.innerHTML = `
        <div class="flex items-center gap-2 min-w-0 flex-wrap justify-end">
          ${renderElementQuickRefPillHTML(true)}
          <div class="text-xs text-slate-300 leading-tight text-right">
            <div class="font-bold text-amber-200">Stage ${stage.id}: ${stage.name}</div>
            <div class="text-[11px] text-slate-400">Rec. PWR ${fmtNum(stage.recPower)} • Rewards: ${renderUiIcon('gold', 'rq-icon-xs text-amber-300')}${stage.rewards.gold} ${renderUiIcon('gem', 'rq-icon-xs text-sky-300')}${stage.rewards.gems}</div>
          </div>
        </div>
        <button id="btn-start-fight" class="rq-btn-forged-gold py-2 rounded-xl font-extrabold text-xs tracking-wider uppercase shrink-0 inline-flex items-center gap-1" ${hasUnits ? '' : 'disabled'}>
          ${renderUiIcon('swords', 'rq-icon-sm')} Fight
        </button>
      `;
      bindElementQuickRefDismiss(dock);
      const btn = $('btn-start-fight');
      if (btn) btn.addEventListener('click', () => { SoundFX.click(); startBattleLoop(); });
      return;
    }

    if (AppState.battleStatus === 'WAITING_INPUT' && AppState.battleSession?.currentActor) {
      const actor = AppState.battleSession.currentActor;
      const maxRage = getUnitMaxRage(actor);
      const ultReady = actor.rage >= maxRage;
      const livingEnemies = AppState.battleSession.units.filter((u) => u.team === 'B' && u.alive);
      const taunter = livingEnemies.find((e) => (e.statuses || []).some((s) => s.type === STATUS_TYPES.TAUNT));
      const focusEnemyId = AppState.hoveredEnemyId || AppState.selectedEnemyTargetId;
      const focusEnemy = focusEnemyId
        ? AppState.battleSession.units.find((u) => u.id === focusEnemyId && u.team === 'B' && u.alive)
        : null;
      let matchupHint = 'Click an enemy to focus, or cast a skill';
      if (taunter) {
        matchupHint = `<span class="inline-flex items-center gap-1 px-1.5 py-[1px] rounded bg-amber-400 text-slate-950 font-black">${renderUiIcon('lock', 'rq-icon-2xs')} TAUNTED → ${taunter.name}</span>`;
      } else if (focusEnemy) {
        const mult = getElementMultiplier(actor.element, focusEnemy.element);
        if (mult > 1) {
          matchupHint = `vs ${focusEnemy.name}: <b class="text-emerald-300">▲ ${mult}× Super Effective</b>`;
        } else if (mult < 1) {
          matchupHint = `vs ${focusEnemy.name}: <b class="text-rose-300">▼ ${mult}× Resisted</b>`;
        } else {
          matchupHint = `vs ${focusEnemy.name}: <span class="text-slate-300">1.0× Neutral</span>`;
        }
      }
      dock.innerHTML = `
        <div class="min-w-0 text-right">
          <div class="text-xs font-extrabold text-amber-300 truncate inline-flex items-center justify-end gap-1">${renderElementIcon(actor.element, 'rq-icon-xs')} ${actor.name}'s Turn</div>
          <div class="text-[11px] text-slate-400 truncate">${matchupHint}</div>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <button id="btn-manual-basic" class="rq-btn-bronze battle-manual-skill-btn px-3.5 py-1.5 rounded-xl text-xs font-extrabold leading-tight">
            <div>${actor.basicSkill.name}</div>
            <div class="text-[10px] text-amber-200/80">+${RAGE_CONFIG.ON_ATTACK} Rage</div>
          </button>
          <button id="btn-manual-ult" class="btn-gold battle-manual-skill-btn px-3.5 py-1.5 rounded-xl text-xs font-extrabold leading-tight ${ultReady ? 'rage-ready' : ''}" ${ultReady ? '' : 'disabled'}>
            <div>★ ${actor.ultimateSkill.name}</div>
            <div class="text-[10px] opacity-90">${ultReady ? 'READY!' : `${actor.rage}/${maxRage} Rage`}</div>
          </button>
        </div>
      `;
      $('btn-manual-basic').addEventListener('click', () => handleManualAction(false));
      $('btn-manual-ult').addEventListener('click', () => handleManualAction(true));
      return;
    }

    if (AppState.battleStatus === 'RUNNING') {
      dock.innerHTML = `
        <div class="flex items-center gap-2 text-xs text-slate-200 font-semibold">
          <span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
          <span>${AppState.autoBattle ? 'Auto-Battle Active' : 'Resolving Turn...'}</span>
        </div>
        <span class="text-[11px] text-slate-400 font-semibold hidden md:inline">Toggle AUTO off for manual skills</span>
      `;
      return;
    }

    dock.innerHTML = `<div class="text-xs text-slate-400 font-bold">Battle Complete</div>`;
  }

  function resolveBattleBgmTrack() {
    const session = AppState.battleSession;
    const isBossFight = Boolean(
      session?.worldBossMode ||
      AppState.battleContext?.bossMeta?.isBoss ||
      session?.units?.some((u) => u.team === 'B' && (u.isBoss || u.isColossalBoss))
    );
    return isBossFight ? 'boss' : 'battle';
  }

  async function startBattleLoop() {
    const aliveInSession = AppState.battleSession?.units.filter((u) => u.team === 'A' && u.alive) || [];
    if (aliveInSession.length === 0) {
      showToast('Deploy at least 1 living Guardian in Squad first.', 'warn');
      switchTab('squad');
      return;
    }

    const runToken = ++AppState.battleRunToken;
    AppState.ultComboQueue = [];
    AppState.battleStatus = 'RUNNING';
    BgmPlayer.play(resolveBattleBgmTrack(), { fadeSec: 0.75 });
    updateBattleLiveChrome();
    updateElementAdvantageIndicators();
    renderBattleActionDock();
    // Cache all 12 unit slot coordinates once after battle live chrome settles so turns do zero layout reads
    cacheBattleSlotCoords();

    const activePacts = AppState.battleSession?.pacts?.A || [];
    if (activePacts.length > 0) {
      activePacts.forEach((p) => {
        BattleVfx?.spawnCombatCallout?.({
          icon: p.icon || '✦',
          iconImg: 'assets/ui/crest_aether_pact.webp',
          title: `${p.isApexPact ? 'APEX PACT' : 'AETHER PACT'}: ${p.name.toUpperCase()}`,
          sub: p.short,
          variant: 'callout-pact',
          durationMs: 1650,
        });
      });
      setBattleTicker(`✦ Aether Pact Active: ${activePacts.map((p) => `${p.name} (${p.short})`).join(' • ')}`);
    }

    const bossSource = AppState.battleContext?.bossMeta || CAMPAIGN_STAGES[AppState.selectedStageIndex];
    const bossUnit = AppState.battleSession?.units.find((u) => u.isBoss && u.alive);
    if (bossSource?.isBoss && bossSource.boss && bossUnit) {
      SoundFX.ultimate();
      triggerArenaShake();
      setBattleTicker(`BOSS: ${bossUnit.name} — ${bossSource.boss.title} (${bossSource.boss.passiveName})`);
      showBossIntroBanner(bossSource, bossUnit);
      await sleep(1150);
      if (runToken !== AppState.battleRunToken) return;
    }

    await stepNextBattleTurn(runToken);
  }

  async function stepNextBattleTurn(runToken) {
    const session = AppState.battleSession;
    if (!session || runToken !== AppState.battleRunToken) return;

    while (!session.winner && runToken === AppState.battleRunToken) {
      promoteQueuedUltsInTurnQueue(session);
      const { actor, events: startEvents, canAct } = session.beginTurn();
      renderTurnOrderBar();
      refreshAllUnitVisuals();

      if (startEvents.length > 0) {
        await animateEvents(startEvents, actor, runToken);
      }
      if (runToken !== AppState.battleRunToken) return;
      if (session.winner) break;
      if (!canAct || !actor) {
        await sleep(180);
        continue;
      }

      // Pause for manual input if Player turn & Manual mode
      if (actor.team === 'A' && AppState.autoMode === 'manual') {
        AppState.battleStatus = 'WAITING_INPUT';
        setBattleTicker(`Choose ${actor.name}'s action!`);
        updateBattleLiveChrome();
        updateElementAdvantageIndicators();
        renderBattleActionDock();
        return;
      }

      // Semi-Auto Tap-to-Ult vs Full Auto vs Enemy AI
      let useUlt = false;
      const canUlt = actor.rage >= getUnitMaxRage(actor);
      if (actor.team === 'A') {
        const queuedIdx = AppState.ultComboQueue.indexOf(actor.id);
        if (queuedIdx !== -1) {
          AppState.ultComboQueue.splice(queuedIdx, 1);
          useUlt = canUlt;
        } else {
          useUlt = AppState.autoMode === 'auto' && canUlt;
        }
        renderUltPortraitDock();
      } else {
        useUlt = canUlt;
      }
      const preferredTarget = actor.team === 'A' ? AppState.selectedEnemyTargetId : null;
      const actionEvents = session.executeActorAction(actor, useUlt, preferredTarget);
      // Full-Auto Smart Pact Chaining: prioritize ready Duo Pact partner next so Full-Auto organically triggers Pact Resonance
      if (actor.team === 'A' && useUlt && AppState.autoMode === 'auto' && !session.winner && typeof session.promoteReadyPactPartner === 'function') {
        const promoted = session.promoteReadyPactPartner(actor);
        if (promoted) {
          renderTurnOrderBar();
        }
      }
      await animateEvents(actionEvents, actor, runToken);
      if (runToken !== AppState.battleRunToken) return;

      await sleep(260);
    }

    if (runToken === AppState.battleRunToken && session.winner) {
      finishBattle(session.winner);
    }
  }

  async function handleManualAction(useUltimate) {
    if (AppState.battleStatus !== 'WAITING_INPUT' || !AppState.battleSession) return;
    SoundFX.click();
    const runToken = AppState.battleRunToken;
    const session = AppState.battleSession;
    const actor = session.currentActor;

    AppState.battleStatus = 'RUNNING';
    BgmPlayer.play(resolveBattleBgmTrack(), { fadeSec: 0.75 });
    updateBattleLiveChrome();
    updateElementAdvantageIndicators();
    renderBattleActionDock();

    const actionEvents = session.executeActorAction(actor, useUltimate, AppState.selectedEnemyTargetId);
    await animateEvents(actionEvents, actor, runToken);
    if (runToken !== AppState.battleRunToken) return;

    await sleep(260);
    if (session.winner) {
      finishBattle(session.winner);
    } else {
      stepNextBattleTurn(runToken);
    }
  }

  function renderBattleResultStats(session) {
    const container = $('result-battle-stats');
    if (!container || !session || typeof session.getBattleSummary !== 'function') return;

    const summary = session.getBattleSummary('A');
    if (!summary.units || summary.units.length === 0) {
      container.innerHTML = '';
      return;
    }

    const activeTab = ['damage', 'healing', 'mitigated'].includes(AppState.resultStatsTab)
      ? AppState.resultStatsTab
      : 'damage';
    const tabs = [
      { id: 'damage', label: `${renderUiIcon('swords', 'rq-icon-xs')} Damage` },
      { id: 'healing', label: `${renderUiIcon('heart', 'rq-icon-xs text-emerald-300')} Healing` },
      { id: 'mitigated', label: `${renderUiIcon('shield', 'rq-icon-xs text-sky-300')} Mitigated` },
    ];

    const getTabValue = (u) =>
      activeTab === 'damage'
        ? (u.damageDealt || 0)
        : activeTab === 'healing'
          ? (u.healingDone || 0)
          : (u.damageMitigated || 0);

    const sortedUnits = [...summary.units].sort((a, b) => {
      const diff = getTabValue(b) - getTabValue(a);
      if (diff !== 0) return diff;
      if (b.mvpScore !== a.mvpScore) return b.mvpScore - a.mvpScore;
      return a.slot - b.slot;
    });

    const teamMetricTotal = sortedUnits.reduce((sum, u) => sum + getTabValue(u), 0);
    const maxVal = Math.max(
      1,
      activeTab === 'damage'
        ? (summary.maxDamage || 0)
        : activeTab === 'healing'
          ? (summary.maxHealing || 0)
          : (summary.maxMitigated || 0)
    );

    const barGradient =
      activeTab === 'damage'
        ? 'from-amber-400 via-orange-500 to-rose-500'
        : activeTab === 'healing'
          ? 'from-emerald-400 to-teal-300'
          : 'from-sky-400 via-amber-300 to-amber-500';

    const rowsHTML = sortedUnits
      .map((u) => {
        const el = ELEMENTS[u.element] || ELEMENTS.light;
        const isMvp = u.unitId === summary.mvpUnitId && u.mvpScore > 0;
        const val = getTabValue(u);
        const pct = val > 0 ? Math.max(4, Math.min(100, Math.round((val / maxVal) * 100))) : 0;
        const sharePct = teamMetricTotal > 0 && val > 0 ? Math.max(1, Math.round((val / teamMetricTotal) * 100)) : 0;

        let subHint = '';
        if (activeTab === 'damage') {
          const tags = [];
          if (u.kills > 0) tags.push(`${u.kills} KO`);
          if (u.crits > 0) tags.push(`${u.crits} Crit`);
          if (u.ultimatesUsed > 0) tags.push(`${u.ultimatesUsed} Ult`);
          subHint = tags.join(' · ');
        } else if (activeTab === 'healing') {
          const parts = [];
          if (u.shieldGranted > 0) parts.push(`${renderUiIcon('shield', 'rq-icon-xs text-sky-300')} +${fmtNum(u.shieldGranted)} Shield`);
          if (u.ultimatesUsed > 0) parts.push(`${u.ultimatesUsed} Ult`);
          subHint = parts.join(' · ');
        } else {
          const parts = [];
          if (u.damageTaken > 0) parts.push(`Taken ${fmtNum(u.damageTaken)}`);
          if (u.shieldGranted > 0) parts.push(`Shielded ${fmtNum(u.shieldGranted)}`);
          subHint = parts.join(' · ');
        }

        return `
          <div class="battle-telemetry-row flex items-center gap-2 rounded-lg px-2 py-1 ${
            isMvp ? 'is-mvp' : ''
          }">
            <div class="rq-portrait-stage battle-telemetry-portrait rq-well-recessed svg-box w-7 h-7 rounded-md overflow-hidden shrink-0 ${u.alive ? '' : 'opacity-45 grayscale'}" data-element="${u.element}">
              ${renderCreatureSVG(u.templateId, u.stars, { bare: true })}
            </div>
            <div class="flex-1 min-w-0 space-y-0.5">
              <div class="flex items-center justify-between gap-1 text-[10px] leading-none">
                <div class="flex items-center gap-1 min-w-0">
                  <span class="font-bold text-amber-50 truncate inline-flex items-center gap-1">${renderElementIcon(u.element, 'rq-icon-xs')} <span class="truncate">${u.name}</span></span>
                  ${isMvp ? `<span class="px-1 py-[1px] rounded bg-amber-400 text-slate-950 text-[7.5px] font-black tracking-wide shrink-0 inline-flex items-center gap-0.5">${renderUiIcon('crown', 'rq-icon-xs')} MVP</span>` : ''}
                  ${!u.alive ? '<span class="text-[8px] text-rose-400 font-bold shrink-0">KO</span>' : ''}
                </div>
                <span class="font-extrabold tabular-nums text-amber-50 shrink-0">
                  ${fmtNum(val)}${sharePct > 0 ? `<span class="ml-1 text-[8.5px] font-bold text-amber-100/60">${sharePct}%</span>` : ''}
                </span>
              </div>
              <div class="battle-telemetry-track w-full h-1.5 rounded-full overflow-hidden">
                <div class="telemetry-bar-fill h-full rounded-full bg-gradient-to-r ${barGradient}" style="width:${pct}%"></div>
              </div>
              ${subHint ? `<div class="text-[8px] font-semibold text-amber-100/60 leading-none truncate">${subHint}</div>` : ''}
            </div>
          </div>
        `;
      })
      .join('');

    const isExpanded = Boolean(AppState.resultStatsExpanded);
    const mvpUnit = summary.units.find((u) => u.unitId === summary.mvpUnitId) || summary.units[0];
    const mvpTag = mvpUnit
      ? `<span class="text-[10.5px] font-bold text-amber-100/80 truncate inline-flex items-center gap-1">${renderUiIcon('crown', 'rq-icon-xs text-amber-300')} MVP: <b class="text-amber-200">${mvpUnit.name}</b></span>`
      : '';

    container.innerHTML = `
      <div class="rq-well-recessed battle-telemetry-box rounded-xl overflow-hidden">
        <button type="button" id="btn-toggle-battle-report" aria-expanded="${isExpanded ? 'true' : 'false'}" class="battle-telemetry-toggle w-full px-3 py-2 flex items-center justify-between gap-2 transition text-left">
          <div class="flex items-center gap-2 min-w-0">
            <span class="text-[11px] font-extrabold uppercase tracking-wider text-amber-200 shrink-0 inline-flex items-center gap-1">${renderUiIcon('telemetry', 'rq-icon-xs text-amber-300')} Battle Report</span>
            ${mvpTag}
          </div>
          <span class="rq-btn-bronze px-2 py-0.5 rounded-md text-[10px] font-extrabold text-amber-200 shrink-0">
            ${isExpanded ? 'Hide ▴' : 'Details ▾'}
          </span>
        </button>
        ${isExpanded ? `
          <div class="px-2.5 pb-2.5 pt-1.5 border-t border-amber-500/20 space-y-2">
            <div class="flex items-center justify-between gap-1.5 flex-wrap">
              <span class="text-[9.5px] font-bold text-amber-100/65 tabular-nums">Team Total: <b class="text-amber-200">${fmtNum(teamMetricTotal)}</b></span>
              <div class="flex items-center gap-1">
                ${tabs
                  .map(
                    (t) => `
                  <button type="button" data-stats-tab="${t.id}" class="result-stats-tab-btn rq-tab-forged ${activeTab === t.id ? 'is-active' : ''} px-2 py-1 rounded-md text-[10px] font-extrabold whitespace-nowrap">${t.label}</button>`
                  )
                  .join('')}
              </div>
            </div>
            <div class="space-y-1.5 max-h-[152px] overflow-y-auto scroll-area pr-0.5">
              ${rowsHTML}
            </div>
          </div>
        ` : ''}
      </div>
    `;

    $('btn-toggle-battle-report')?.addEventListener('click', () => {
      SoundFX.click();
      AppState.resultStatsExpanded = !AppState.resultStatsExpanded;
      renderBattleResultStats(session);
    });

    container.querySelectorAll('.result-stats-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        SoundFX.click();
        AppState.resultStatsTab = btn.dataset.statsTab;
        renderBattleResultStats(session);
      });
    });
  }

  function finishBattle(winner) {
    AppState.battleStatus = 'ENDED';
    BgmPlayer.play('menu', { fadeSec: 1.1 });
    AppState.resultStatsTab = 'damage';
    AppState.resultStatsExpanded = false;
    closeBattleUnitInspector();
    setBattleLogOpen(false);
    updateBattleLiveChrome();
    renderBattleActionDock();
    const stage = CAMPAIGN_STAGES[AppState.selectedStageIndex];
    const session = AppState.battleSession;
    const playerUnits = session.units.filter((u) => u.team === 'A');
    const alivePlayers = playerUnits.filter((u) => u.alive).length;
    const casualties = playerUnits.length - alivePlayers;

    clearVictoryStarTimers();
    const isVictory = winner === 'A';
    const overlay = $('battle-result-overlay');
    const mode = AppState.battleContext?.mode || 'campaign';
    const willPlayPostVictoryFinale = Boolean(
      isVictory &&
      mode === 'campaign' &&
      stage &&
      stage.id === '5-3' &&
      !economy.hasSeenStoryBeat('5-3-finale') &&
      CampaignMap?.getStoryBeatForStage?.('5-3-finale')
    );
    if (willPlayPostVictoryFinale) {
      overlay.classList.add('hidden');
    } else {
      overlay.classList.remove('hidden');
    }
    renderBattleResultStats(session);

    // Update custom Victory / Defeat crest & themed result frame
    const crestWrap = $('result-crest-wrap');
    const crestImg = $('result-crest-img');
    const resultCard = overlay.firstElementChild;
    const useVictoryTheme = isVictory || mode === 'worldboss';
    if (crestWrap && crestImg) {
      crestImg.src = useVictoryTheme ? 'assets/ui/crest_victory.webp' : 'assets/ui/crest_defeat.webp';
      crestWrap.classList.remove('hidden');
    }
    if (resultCard) {
      resultCard.classList.toggle('is-victory', useVictoryTheme);
      resultCard.classList.toggle('is-defeat', !useVictoryTheme);
    }

    // -------- WORLD BOSS DAMAGE-TRIAL RESULT FLOW --------
    if (mode === 'worldboss') {
      const wbCfg = AppState.battleContext?.worldBossConfig || economy.getActiveWorldBossConfig?.() || WORLD_BOSS_CONFIG;
      const wbBoss = session.units.find((u) => u.team === 'B' && u.isColossalBoss);
      const breakCount = wbBoss?.staggerBreaks || 0;
      const totalDmg = session.getWorldBossDamage();
      const res = economy.recordWorldBossAttempt(totalDmg);
      if (!res.ok) {
        showToast('No World Boss attempts remaining today.', 'warn');
        returnToRealms('worldboss');
        return;
      }
      SoundFX.victory();
      const newlyCount = res.newlyUnlocked?.length || 0;
      $('result-badge').className = 'inline-block px-3 py-1 rounded-full text-[11px] font-extrabold tracking-widest uppercase bg-amber-500/20 border border-amber-400/60 text-amber-200';
      $('result-badge').innerHTML = res.isNewRecord
        ? `${renderUiIcon('star', 'rq-icon-xs')} NEW PERSONAL RECORD ${renderUiIcon('star', 'rq-icon-xs')}`
        : `${renderUiIcon('dragon', 'rq-icon-xs')} ${wbCfg.name.toUpperCase()} • PHASE ${session.worldBossPhase || 1}`;
      $('result-title').textContent = 'TRIAL COMPLETE';
      $('result-stars').innerHTML = `<span class="text-xl font-extrabold text-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,0.65)] inline-flex items-center gap-1.5">${renderUiIcon('spark', 'rq-icon-md')} ${fmtNum(res.damageDealt)} DMG</span>`;
      $('result-subtitle').textContent = `${wbCfg.name} • ${session.round}/${wbCfg.maxRounds || 10} rds • ${breakCount} Break${breakCount === 1 ? '' : 's'} • Weekly: ${fmtNum(res.weeklyDamage)} DMG (${res.attemptsRemaining} left).`;
      $('result-rewards').innerHTML = `
        <div class="text-center">
          <div class="text-amber-300">${renderUiIcon('gold', 'rq-icon-sm')}</div>
          <div class="text-xs font-extrabold text-amber-300">+${fmtNum(res.gold)}</div>
          <div class="text-[9px] text-slate-400">Gold</div>
        </div>
        <div class="text-center">
          <div class="text-emerald-300">${renderUiIcon('xp', 'rq-icon-sm')}</div>
          <div class="text-xs font-extrabold text-emerald-300">+${fmtNum(res.xp)}</div>
          <div class="text-[9px] text-slate-400">XP</div>
        </div>
        <div class="text-center">
          <div class="text-amber-200">${renderUiIcon('trophy', 'rq-icon-sm')}</div>
          <div class="text-xs font-extrabold text-amber-200">${fmtNum(res.bestDamage)}</div>
          <div class="text-[9px] text-amber-100/60">Best Run</div>
        </div>
        ${newlyCount > 0 ? `
          <div class="col-span-3 text-[10.5px] font-extrabold text-amber-200 bg-amber-500/15 border border-amber-400/45 rounded-lg py-1 px-2">
            ${renderUiIcon('chest', 'rq-icon-xs text-amber-300')} Unlocked ${newlyCount} Weekly Milestone Chest${newlyCount > 1 ? 's' : ''}: ${res.newlyUnlocked.map((m) => `${renderIconGlyph(m.icon, 'rq-icon-xs')} ${m.name}`).join(', ')}!
          </div>
        ` : ''}
      `;
      $('result-actions').innerHTML = `
        ${res.attemptsRemaining > 0 ? '<button id="btn-res-wb-retry" class="rq-btn-bronze flex-1 py-2.5 rounded-xl text-xs font-extrabold whitespace-nowrap">Retry Trial ↻</button>' : ''}
        <button id="btn-res-wb-return" class="rq-btn-forged-gold flex-1 py-2.5 rounded-xl text-xs font-extrabold whitespace-nowrap inline-flex items-center justify-center gap-1.5">${newlyCount > 0 ? `${renderUiIcon('chest', 'rq-icon-sm')} Claim Chests` : '← Realms'}</button>
      `;
      $('btn-res-wb-retry')?.addEventListener('click', () => {
        SoundFX.playUiFight();
        enterRealmBattle({ mode: 'worldboss', returnSubTab: 'worldboss' });
      });
      $('btn-res-wb-return')?.addEventListener('click', () => {
        SoundFX.playUiClose();
        returnToRealms('worldboss');
      });
      return;
    }

    // -------- OFFLINE FRIEND DUEL RESULT FLOW --------
    if (mode === 'friend_duel') {
      const challenge = AppState.battleContext.duelChallenge;
      const weatherId = AppState.battleContext.duelWeatherId || 'clear';
      if (isVictory) SoundFX.victory(); else SoundFX.defeat();

      $('result-badge').className = isVictory
        ? 'inline-block px-3 py-1 rounded-full text-[11px] font-extrabold tracking-widest uppercase bg-amber-500/20 border border-amber-400/60 text-amber-200'
        : 'inline-block px-3 py-1 rounded-full text-[11px] font-extrabold tracking-widest uppercase bg-rose-500/20 border border-rose-400/50 text-rose-300';
      $('result-badge').innerHTML = isVictory ? `${renderUiIcon('duel', 'rq-icon-xs')} FRIEND DUEL VICTORY` : `${renderUiIcon('duel', 'rq-icon-xs')} FRIEND DUEL DEFEAT`;
      $('result-title').textContent = isVictory ? 'VICTORY' : 'DEFEAT';
      $('result-stars').innerHTML = `<span class="text-sm font-extrabold ${isVictory ? 'text-amber-300' : 'text-rose-300'}">vs ${challenge?.commander || 'Friend Squad'}</span>`;
      $('result-subtitle').textContent = `Completed in ${session.round} round${session.round === 1 ? '' : 's'} • Offline Exhibition (0 Arena Tickets used, Rating unchanged).`;
      $('result-rewards').innerHTML = `
        <div class="col-span-3 text-[11px] text-amber-100/80">
          ${alivePlayers}/${playerUnits.length} of your guardians survived • Opponent PWR: <b class="text-amber-300">${fmtNum(challenge?.power || 0)}</b>
        </div>
      `;
      $('result-actions').innerHTML = `
        <button id="btn-res-duel-rematch" class="flex-1 py-2.5 rounded-xl btn-gold text-xs font-extrabold whitespace-nowrap">Rematch ↻</button>
        <button id="btn-res-duel-change" class="flex-1 py-2.5 rounded-xl rq-btn-bronze text-xs font-extrabold whitespace-nowrap inline-flex items-center justify-center gap-1">${renderUiIcon('duel', 'rq-icon-sm text-amber-300')} Change Code</button>
        <button id="btn-res-duel-arena" class="px-3 py-2.5 rounded-xl rq-btn-bronze text-xs font-extrabold whitespace-nowrap">Arena</button>
      `;
      $('btn-res-duel-rematch')?.addEventListener('click', () => {
        SoundFX.playUiFight();
        enterRealmBattle({ mode: 'friend_duel', duelChallenge: challenge, duelWeatherId: weatherId, returnSubTab: 'arena' });
      });
      $('btn-res-duel-change')?.addEventListener('click', () => {
        SoundFX.playUiClose();
        returnToRealms('arena', () => ModesUI?.openFriendDuelModal(getModesUiContext()));
      });
      $('btn-res-duel-arena')?.addEventListener('click', () => {
        SoundFX.playUiClose();
        returnToRealms('arena');
      });
      return;
    }

    // -------- NIGHTMARE CAMPAIGN RESULT FLOW --------
    if (mode === 'nightmare') {
      const nmStages = NIGHTMARE_CAMPAIGN_STAGES || [];
      const nmStage = nmStages[AppState.selectedNightmareIndex];
      if (isVictory && nmStage) {
        SoundFX.victory();
        const starsEarned = casualties === 0 ? 3 : casualties === 1 ? 2 : 1;
        const isFirstClear = economy.recordNightmareStageClear(AppState.selectedNightmareIndex, nmStage.id, starsEarned);
        const totalGems = nmStage.rewards.gems + (isFirstClear ? nmStage.firstClearGems : 0);
        economy.grantCurrencies({ gold: nmStage.rewards.gold, xp: nmStage.rewards.xp, gems: totalGems });

        let firstUnivShards = 0;
        if (isFirstClear && (nmStage.firstClearUniversalShards || 0) > 0) {
          firstUnivShards = nmStage.firstClearUniversalShards;
          economy.state.universalShards = (economy.state.universalShards || 0) + firstUnivShards;
          economy.saveState();
        }

        const droppedRelic = economy.grantRandomRelic(nmStage.chapter, {
          minRarity: nmStage.relicMinRarity || RARITY.EPIC,
        });

        $('result-badge').className = 'inline-block px-3 py-1 rounded-full text-[11px] font-extrabold tracking-widest uppercase bg-rose-500/25 border border-rose-400/65 text-rose-200';
        $('result-badge').innerHTML = isFirstClear ? `${renderUiIcon('flame', 'rq-icon-xs text-rose-300')} NIGHTMARE ${nmStage.id} FIRST CLEAR!` : `${renderUiIcon('flame', 'rq-icon-xs text-rose-300')} NIGHTMARE ${nmStage.id} CLEARED`;
        $('result-title').textContent = 'VICTORY';
        renderVictoryStarsStamped(starsEarned);
        $('result-subtitle').textContent = `Nightmare cleared in ${session.round} round${session.round === 1 ? '' : 's'} with ${alivePlayers}/${playerUnits.length} guardians standing.`;
        $('result-rewards').innerHTML = `
          <div class="text-center">
            <div class="text-amber-300">${renderUiIcon('gold', 'rq-icon-sm')}</div>
            <div class="text-xs font-extrabold text-amber-300">+${fmtNum(nmStage.rewards.gold)}</div>
            <div class="text-[9px] text-slate-400">Gold</div>
          </div>
          <div class="text-center">
            <div class="text-emerald-300">${renderUiIcon('xp', 'rq-icon-sm')}</div>
            <div class="text-xs font-extrabold text-emerald-300">+${fmtNum(nmStage.rewards.xp)}</div>
            <div class="text-[9px] text-slate-400">XP</div>
          </div>
          <div class="text-center">
            <div class="text-sky-300">${renderUiIcon('gem', 'rq-icon-sm')}</div>
            <div class="text-xs font-extrabold text-sky-300">+${fmtNum(totalGems)}</div>
            <div class="text-[9px] text-slate-400">${isFirstClear ? 'Gems + 1st' : 'Gems'}</div>
          </div>
          ${firstUnivShards > 0 ? `<div class="col-span-3 text-[10.5px] font-extrabold text-amber-200 bg-amber-500/15 border border-amber-400/35 rounded-lg py-1">${renderUiIcon('shard', 'rq-icon-xs text-amber-300')} Boss First Clear: +${firstUnivShards} Universal Shards</div>` : ''}
          <div class="col-span-3 mt-1 pt-2 border-t border-amber-500/20 text-left">${renderRelicLootCardHTML(droppedRelic)}</div>
        `;
        const hasNextNm = AppState.selectedNightmareIndex + 1 < nmStages.length;
        $('result-actions').innerHTML = `
          <button id="btn-res-nm-map" class="px-3 py-2.5 rounded-xl rq-btn-bronze text-xs font-extrabold whitespace-nowrap">← Realms</button>
          <button id="btn-res-nm-rematch" class="flex-1 py-2.5 rounded-xl rq-btn-bronze text-xs font-extrabold whitespace-nowrap">Rematch</button>
          ${hasNextNm
            ? '<button id="btn-res-nm-next" class="flex-1 py-2.5 rounded-xl btn-gold text-xs font-extrabold whitespace-nowrap">Next →</button>'
            : ''}
        `;
        $('btn-res-nm-rematch')?.addEventListener('click', () => {
          SoundFX.playUiFight();
          enterRealmBattle({ mode: 'nightmare', stageIndex: AppState.selectedNightmareIndex, returnSubTab: 'campaign' });
        });
        $('btn-res-nm-next')?.addEventListener('click', () => {
          SoundFX.playUiFight();
          enterRealmBattle({ mode: 'nightmare', stageIndex: AppState.selectedNightmareIndex + 1, returnSubTab: 'campaign' });
        });
        $('btn-res-nm-map')?.addEventListener('click', () => {
          SoundFX.playUiClose();
          returnToRealms('campaign');
        });
      } else if (nmStage) {
        SoundFX.defeat();
        const failStreak = economy.recordStageFailure(nmStage.id);
        economy.grantCurrencies({ gold: Math.round(nmStage.rewards.gold * 0.2), xp: Math.round(nmStage.rewards.xp * 0.25) });

        $('result-badge').className = 'inline-block px-3 py-1 rounded-full text-[11px] font-extrabold tracking-widest uppercase bg-rose-500/20 border border-rose-400/50 text-rose-300';
        $('result-badge').innerHTML = `${renderUiIcon('flame', 'rq-icon-xs text-rose-300')} NIGHTMARE ${nmStage.id} FAILED`;
        $('result-title').textContent = 'DEFEAT';
        $('result-stars').innerHTML = '<span class="text-slate-700">★ ★ ★</span>';
        $('result-subtitle').textContent = `Nightmare ${nmStage.id} • Consolation +${fmtNum(Math.round(nmStage.rewards.gold * 0.2))} Gold & +${fmtNum(Math.round(nmStage.rewards.xp * 0.25))} XP`;
        $('result-rewards').innerHTML = `
          <div class="col-span-3 space-y-1.5 text-left">
            <div id="defeat-coach-host"></div>
            ${failStreak >= 2 ? `<div class="text-[10px] font-extrabold text-emerald-300 bg-emerald-500/15 border border-emerald-400/40 rounded-lg py-1 px-2 text-center">${renderUiIcon('flame', 'rq-icon-xs text-amber-300')} Retry Resolve Unlocked (${failStreak} losses): Retry with +10% Squad HP/ATK/DEF!</div>` : ''}
          </div>
        `;
        renderDefeatCoachCard($('defeat-coach-host'), {
          mode: 'nightmare',
          enemies: nmStage.enemies,
          recPower: nmStage.recPower,
          failStreak,
        });
        $('result-actions').innerHTML = `
          <button id="btn-res-nm-realms" class="px-3 py-2.5 rounded-xl rq-btn-bronze text-xs font-extrabold whitespace-nowrap">← Realms</button>
          <button id="btn-res-nm-squad" class="flex-1 py-2.5 rounded-xl rq-btn-bronze text-xs font-extrabold whitespace-nowrap">Squad</button>
          ${failStreak >= 2
            ? `<button id="btn-res-nm-retry-resolve" class="flex-1 py-2.5 rounded-xl rq-btn-emerald text-xs font-extrabold whitespace-nowrap inline-flex items-center justify-center gap-1">${renderUiIcon('flame', 'rq-icon-xs')} Retry (+10%)</button>`
            : '<button id="btn-res-nm-retry" class="flex-1 py-2.5 rounded-xl btn-gold text-xs font-extrabold whitespace-nowrap">Retry ↻</button>'}
        `;
        $('btn-res-nm-realms')?.addEventListener('click', () => {
          SoundFX.playUiClose();
          returnToRealms('campaign');
        });
        $('btn-res-nm-squad')?.addEventListener('click', () => {
          SoundFX.playUiClose();
          exitBattleToTab('squad');
        });
        $('btn-res-nm-retry')?.addEventListener('click', () => {
          SoundFX.playUiFight();
          enterRealmBattle({ mode: 'nightmare', stageIndex: AppState.selectedNightmareIndex, returnSubTab: 'campaign' });
        });
        $('btn-res-nm-retry-resolve')?.addEventListener('click', () => {
          SoundFX.playUiFight();
          showToast('+10% Squad Resolve active for Nightmare attempt!', 'success');
          enterRealmBattle({ mode: 'nightmare', stageIndex: AppState.selectedNightmareIndex, useResolveBuff: true, returnSubTab: 'campaign' });
        });
      }
      return;
    }

    // -------- AETHER SPIRE RESULT FLOW --------
    if (mode === 'spire') {
      const floorNum = AppState.battleContext.spireFloor || 1;
      const carrySnapshot = session.exportTeamCarryState('A');
      const res = economy.recordSpireFloorResult(floorNum, isVictory, carrySnapshot);

      if (isVictory && res.ok) {
        SoundFX.victory();
        const starsEarned = casualties === 0 ? 3 : casualties === 1 ? 2 : 1;
        $('result-badge').className = res.isEndless
          ? 'inline-block px-3 py-1 rounded-full text-[11px] font-extrabold tracking-widest uppercase bg-amber-500/25 border border-amber-300/70 text-amber-200'
          : 'inline-block px-3 py-1 rounded-full text-[11px] font-extrabold tracking-widest uppercase bg-amber-500/20 border border-amber-400/60 text-amber-200';
        $('result-badge').innerHTML = res.unlockedEndlessNow
          ? `${renderUiIcon('infinity', 'rq-icon-xs')} ENDLESS MIRROR SPIRE UNLOCKED! ${renderUiIcon('infinity', 'rq-icon-xs')}`
          : res.isEndless
            ? `${renderUiIcon('infinity', 'rq-icon-xs')} ENDLESS SPIRE F${floorNum} CLEARED`
            : `${renderUiIcon('spire', 'rq-icon-xs')} SPIRE FLOOR ${floorNum} CLEARED`;
        $('result-title').textContent = 'VICTORY';
        renderVictoryStarsStamped(starsEarned);
        $('result-subtitle').textContent = `Cleared in ${session.round} round${session.round === 1 ? '' : 's'} • ${alivePlayers}/${playerUnits.length} surviving (HP & Rage carried over).`;

        const univHTML = res.universalShards > 0
          ? `<div class="col-span-3 text-[10.5px] font-extrabold text-amber-200 bg-amber-500/15 border border-amber-400/35 rounded-lg py-1">${renderUiIcon('shard', 'rq-icon-xs text-amber-300')} Boss Bonus: +${res.universalShards} Universal Aether Shards</div>`
          : '';
        const relicHTML = res.droppedRelic
          ? `<div class="col-span-3 mt-1 pt-2 border-t border-amber-500/20 text-left">${renderRelicLootCardHTML(res.droppedRelic)}</div>`
          : '';
        $('result-rewards').innerHTML = `
          <div class="text-center">
            <div class="text-amber-300">${renderUiIcon('gold', 'rq-icon-sm')}</div>
            <div class="text-xs font-extrabold text-amber-300">+${fmtNum(res.gold)}</div>
            <div class="text-[9px] text-slate-400">${res.isWeeklyFirst ? 'Gold' : 'Practice'}</div>
          </div>
          <div class="text-center">
            <div class="text-emerald-300">${renderUiIcon('xp', 'rq-icon-sm')}</div>
            <div class="text-xs font-extrabold text-emerald-300">+${fmtNum(res.xp)}</div>
            <div class="text-[9px] text-slate-400">XP</div>
          </div>
          <div class="text-center">
            <div class="text-sky-300">${renderUiIcon('gem', 'rq-icon-sm')}</div>
            <div class="text-xs font-extrabold text-sky-300">+${fmtNum(res.gems)}</div>
            <div class="text-[9px] text-slate-400">${res.isWeeklyFirst ? 'Weekly Gems' : 'Claimed'}</div>
          </div>
          ${univHTML}
          ${relicHTML}
        `;

        const hasBlessingPick = res.pendingBuffChoices && res.pendingBuffChoices.length > 0;
        const isSpireBoss = Boolean(res.floorDef?.isBoss);
        let spireFlipClaimed = !isSpireBoss;
        $('result-actions').innerHTML = `
          ${isSpireBoss ? `<button id="btn-res-card-flip" class="flex-1 py-2.5 rounded-xl btn-gold btn-cta-sheen arena-flip-primary text-xs font-extrabold whitespace-nowrap"><span class="inline-flex items-center justify-center gap-1.5"><span class="inline-flex items-center gap-1">${renderUiIcon('card', 'rq-icon-sm')} Boss Flip!</span><span class="arena-flip-free-badge">FREE</span></span></button>` : ''}
          <button id="btn-res-spire-return" class="flex-1 py-2.5 rounded-xl rq-btn-bronze ${isSpireBoss ? 'arena-flip-gated' : ''} text-xs font-extrabold whitespace-nowrap">Spire Hub</button>
          ${hasBlessingPick
            ? `<button id="btn-res-spire-pick" class="flex-1 py-2.5 rounded-xl ${isSpireBoss ? 'rq-btn-bronze arena-flip-gated' : 'btn-gold'} text-xs font-extrabold whitespace-nowrap inline-flex items-center justify-center gap-1">${renderUiIcon('xp', 'rq-icon-sm')} Pick Blessing</button>`
            : ''}
        `;
        const syncSpireResultActions = () => {
          const flipBtn = $('btn-res-card-flip');
          const returnBtn = $('btn-res-spire-return');
          const pickBtn = $('btn-res-spire-pick');
          if (flipBtn && spireFlipClaimed) {
            flipBtn.disabled = true;
            flipBtn.className = 'flex-1 py-2.5 rounded-xl rq-btn-disabled text-xs font-extrabold whitespace-nowrap cursor-default';
            flipBtn.textContent = '✓ Flipped';
          }
          if (returnBtn && spireFlipClaimed) {
            returnBtn.className = hasBlessingPick
              ? 'flex-1 py-2.5 rounded-xl rq-btn-bronze text-xs font-extrabold whitespace-nowrap'
              : 'flex-1 py-2.5 rounded-xl btn-gold text-xs font-extrabold whitespace-nowrap';
          }
          if (pickBtn && spireFlipClaimed) {
            pickBtn.className = 'flex-1 py-2.5 rounded-xl btn-gold text-xs font-extrabold whitespace-nowrap inline-flex items-center justify-center gap-1';
          }
        };
        const launchSpireBossFlip = (proceedToBlessing) => {
          const goBlessing = Boolean(proceedToBlessing && hasBlessingPick);
          SoundFX.playUiLatch();
          ModesUI?.openCardFlipModal(getModesUiContext(), 'spire_boss', res.floorDef?.chapter || 2, {
            doneLabel: goBlessing ? 'Return to Spire & Pick Blessing →' : 'Return to Spire Hub',
            onClaimed: () => {
              spireFlipClaimed = true;
              syncSpireResultActions();
            },
            onDone: () => {
              returnToRealms('spire', goBlessing ? () => ModesUI?.openSpireBuffModal(getModesUiContext()) : null);
            },
          });
        };
        $('btn-res-card-flip')?.addEventListener('click', () => {
          if (spireFlipClaimed) return;
          launchSpireBossFlip(hasBlessingPick);
        });
        $('btn-res-spire-return').addEventListener('click', () => {
          if (!spireFlipClaimed) {
            launchSpireBossFlip(false);
            return;
          }
          SoundFX.playUiClose();
          returnToRealms('spire');
        });
        $('btn-res-spire-pick')?.addEventListener('click', () => {
          if (!spireFlipClaimed) {
            launchSpireBossFlip(true);
            return;
          }
          SoundFX.playUiClose();
          returnToRealms('spire', () => ModesUI?.openSpireBuffModal(getModesUiContext()));
        });
      } else {
        SoundFX.defeat();
        $('result-badge').className = 'inline-block px-3 py-1 rounded-full text-[11px] font-extrabold tracking-widest uppercase bg-rose-500/20 border border-rose-400/50 text-rose-300';
        $('result-badge').innerHTML = `${renderUiIcon('spire', 'rq-icon-xs')} SPIRE FLOOR ${floorNum} FAILED`;
        $('result-title').textContent = 'DEFEAT';
        $('result-stars').innerHTML = '<span class="text-slate-700">★ ★ ★</span>';
        $('result-subtitle').textContent = 'Fallen guardians remain KO for this Spire run until you start a New Run.';
        $('result-rewards').innerHTML = `
          <div class="col-span-3 text-left">
            <div id="defeat-coach-host"></div>
          </div>
        `;
        renderDefeatCoachCard($('defeat-coach-host'), {
          mode: 'spire',
          enemies: res.floorDef?.enemies || [],
          recPower: res.floorDef?.recPower || 0,
        });
        $('result-actions').innerHTML = `
          <button id="btn-res-spire-squad" class="flex-1 py-2.5 rounded-xl rq-btn-bronze text-xs font-extrabold whitespace-nowrap">Swap Bench</button>
          <button id="btn-res-spire-back" class="flex-1 py-2.5 rounded-xl rq-btn-forged-gold text-xs font-extrabold whitespace-nowrap">Return to Spire</button>
        `;
        $('btn-res-spire-squad').addEventListener('click', () => {
          SoundFX.playUiClose();
          exitBattleToTab('squad');
        });
        $('btn-res-spire-back').addEventListener('click', () => {
          SoundFX.playUiClose();
          returnToRealms('spire');
        });
      }
      return;
    }

    // -------- AETHER ARENA RESULT FLOW --------
    if (mode === 'arena') {
      const oppId = AppState.battleContext.arenaOpponentId;
      const res = economy.recordArenaBattleResult(oppId, isVictory);
      if (!res.ok) {
        if (res.error === 'NO_ARENA_TICKETS') {
          showToast('No Arena tickets remaining today — result not recorded.', 'warn');
        }
        returnToRealms('arena');
        return;
      }
      if (isVictory) SoundFX.victory(); else SoundFX.defeat();

      const deltaText = res.ratingDelta >= 0 ? `+${res.ratingDelta}` : `${res.ratingDelta}`;
      $('result-badge').className = isVictory
        ? 'inline-block px-3 py-1 rounded-full text-[11px] font-extrabold tracking-widest uppercase bg-amber-500/20 border border-amber-400/60 text-amber-200'
        : 'inline-block px-3 py-1 rounded-full text-[11px] font-extrabold tracking-widest uppercase bg-rose-500/20 border border-rose-400/50 text-rose-300';
      $('result-badge').innerHTML = isVictory ? `${renderUiIcon('swords', 'rq-icon-xs')} ARENA VICTORY • ${renderIconGlyph(res.tier.icon, 'rq-icon-xs')} ${res.tier.name}` : `${renderUiIcon('swords', 'rq-icon-xs')} ARENA DEFEAT`;
      $('result-title').textContent = isVictory ? 'VICTORY' : 'DEFEAT';
      $('result-stars').innerHTML = `<span class="text-base font-extrabold ${isVictory ? 'text-amber-300' : 'text-rose-300'} inline-flex items-center gap-1">${renderUiIcon('trophy', 'rq-icon-sm')} ${res.newRating} (${deltaText})</span>`;
      $('result-subtitle').textContent = `vs ${res.opponent?.name || 'Challenger'} • Completed in ${session.round} round${session.round === 1 ? '' : 's'} (${res.ticketsRemaining} battles left today).`;
      $('result-rewards').innerHTML = `
        <div class="text-center">
          <div class="text-amber-300">${renderUiIcon('trophy', 'rq-icon-sm')}</div>
          <div class="text-xs font-extrabold ${res.ratingDelta >= 0 ? 'text-emerald-300' : 'text-rose-300'}">${deltaText}</div>
          <div class="text-[9px] text-slate-400">Rating</div>
        </div>
        <div class="text-center">
          <div class="text-amber-300">${renderUiIcon('token', 'rq-icon-sm')}</div>
          <div class="text-xs font-extrabold text-amber-300">+${fmtNum(res.tokensEarned)}</div>
          <div class="text-[9px] text-slate-400">Arena Tokens</div>
        </div>
        <div class="text-center">
          <div class="text-amber-200">${renderUiIcon('gold', 'rq-icon-sm')}</div>
          <div class="text-xs font-extrabold text-amber-200">+${fmtNum(res.goldEarned)}</div>
          <div class="text-[9px] text-slate-400">Gold</div>
        </div>
        ${res.eloShieldProtected ? `
          <div class="col-span-3 text-[10px] font-extrabold text-sky-200 bg-sky-500/15 border border-sky-400/45 rounded-lg py-1 px-2">
            ${renderUiIcon('shield', 'rq-icon-xs text-sky-300')} Bronze Rank Shield Active: 0 Rating Lost below 1,200!
          </div>
        ` : res.newbieBoostApplied ? `
          <div class="col-span-3 text-[10px] font-extrabold text-emerald-200 bg-emerald-500/15 border border-emerald-400/45 rounded-lg py-1 px-2">
            ${renderUiIcon('spark', 'rq-icon-xs text-emerald-300')} Bronze Climb Boost (+1.25× Rating toward Silver)!
          </div>
        ` : ''}
        ${!isVictory ? '<div id="defeat-coach-host" class="col-span-3 text-left"></div>' : ''}
      `;
      if (!isVictory) {
        renderDefeatCoachCard($('defeat-coach-host'), {
          mode: 'arena',
          enemies: res.opponent?.units || [],
          recPower: 0,
        });
      }
      let arenaFlipClaimed = !isVictory;
      $('result-actions').innerHTML = `
        ${isVictory ? `<button id="btn-res-card-flip" class="flex-1 py-2.5 rounded-xl btn-gold btn-cta-sheen arena-flip-primary text-xs font-extrabold whitespace-nowrap"><span class="inline-flex items-center justify-center gap-1.5"><span class="inline-flex items-center gap-1">${renderUiIcon('card', 'rq-icon-sm')} Bonus Flip!</span><span class="arena-flip-free-badge">FREE</span></span></button>` : ''}
        <button id="btn-res-arena-shop" class="flex-1 py-2.5 rounded-xl rq-btn-bronze ${isVictory ? 'arena-flip-gated' : ''} text-xs font-extrabold whitespace-nowrap inline-flex items-center justify-center gap-1">${renderUiIcon('shop', 'rq-icon-sm text-amber-300')} Shop</button>
        <button id="btn-res-arena-back" class="flex-1 py-2.5 rounded-xl ${isVictory ? 'rq-btn-bronze arena-flip-gated' : 'btn-gold'} text-xs font-extrabold whitespace-nowrap inline-flex items-center justify-center gap-1">${renderUiIcon('swords', 'rq-icon-sm')} Arena</button>
      `;
      const syncArenaResultActions = () => {
        const flipBtn = $('btn-res-card-flip');
        const shopBtn = $('btn-res-arena-shop');
        const backBtn = $('btn-res-arena-back');
        if (flipBtn && arenaFlipClaimed) {
          flipBtn.disabled = true;
          flipBtn.className = 'flex-1 py-2.5 rounded-xl rq-btn-disabled text-xs font-extrabold whitespace-nowrap cursor-default';
          flipBtn.textContent = '✓ Flipped';
        }
        if (shopBtn && arenaFlipClaimed) {
          shopBtn.className = 'flex-1 py-2.5 rounded-xl rq-btn-bronze text-xs font-extrabold whitespace-nowrap inline-flex items-center justify-center gap-1';
        }
        if (backBtn && arenaFlipClaimed) {
          backBtn.className = 'flex-1 py-2.5 rounded-xl btn-gold text-xs font-extrabold whitespace-nowrap inline-flex items-center justify-center gap-1';
        }
      };
      const launchArenaBonusFlip = (proceedToShop = false) => {
        SoundFX.playUiLatch();
        ModesUI?.openCardFlipModal(getModesUiContext(), 'arena', res.opponent?.chapter || 2, {
          doneLabel: proceedToShop ? 'Continue to Arena Shop' : 'Return to Arena Hub',
          onClaimed: () => {
            arenaFlipClaimed = true;
            syncArenaResultActions();
          },
          onDone: () => {
            if (proceedToShop) {
              returnToRealms('arena', () => ModesUI?.openArenaShopModal(getModesUiContext()));
            } else {
              returnToRealms('arena');
            }
          },
        });
      };
      $('btn-res-card-flip')?.addEventListener('click', () => {
        if (arenaFlipClaimed) return;
        launchArenaBonusFlip(false);
      });
      $('btn-res-arena-shop').addEventListener('click', () => {
        if (!arenaFlipClaimed) {
          launchArenaBonusFlip(true);
          return;
        }
        SoundFX.playUiClose();
        returnToRealms('arena', () => ModesUI?.openArenaShopModal(getModesUiContext()));
      });
      $('btn-res-arena-back').addEventListener('click', () => {
        if (!arenaFlipClaimed) {
          launchArenaBonusFlip(false);
          return;
        }
        SoundFX.playUiClose();
        returnToRealms('arena');
      });
      return;
    }

    if (isVictory) {
      SoundFX.victory();
      const starsEarned = casualties === 0 ? 3 : casualties === 1 ? 2 : 1;
      const isFirstClear = economy.recordStageClear(AppState.selectedStageIndex, stage.id, starsEarned);
      if (isFirstClear) {
        if (stage.id === '1-3') showToast('Aether Spire unlocked in Realms!', 'success');
        else if (stage.id === '2-1') showToast('Aether Relic Forge unlocked!', 'success');
        else if (stage.id === '2-2') showToast('Aether Arena unlocked in Realms!', 'success');
        else if (stage.id === '3-1') showToast('World Boss Trial unlocked in Realms!', 'success');
      }
      const totalGems = stage.rewards.gems + (isFirstClear ? stage.firstClearGems : 0);

      economy.grantCurrencies({
        gold: stage.rewards.gold,
        xp: stage.rewards.xp,
        gems: totalGems,
      });

      const droppedRelic = economy.grantRandomRelic(stage.chapter);
      const dropSlotDef = RELIC_SLOTS[droppedRelic.slot];
      const dropSetDef = RELIC_SETS[droppedRelic.setId];
      const dropMainStat = getRelicMainStat(droppedRelic);
      const dropSubstats = getRelicSubstats(droppedRelic);
      const dropSubText = dropSubstats.map((s) => s.formatted).join(' • ');
      const dropRStyle = RARITY_STYLES[droppedRelic.rarity] || RARITY_STYLES[RARITY.RARE];
      const dropName = getRelicName(droppedRelic.setId, droppedRelic.slot);

      $('result-badge').className = 'inline-block px-3 py-1 rounded-full text-[11px] font-extrabold tracking-widest uppercase bg-emerald-500/20 border border-emerald-400/50 text-emerald-300';
      $('result-badge').textContent = isFirstClear ? '★ FIRST CLEAR BONUS ★' : `STAGE ${stage.id} CLEARED`;
      $('result-title').textContent = 'VICTORY';
      const triggerCampaignStarStamps = renderVictoryStarsStamped(starsEarned, { deferStart: willPlayPostVictoryFinale });
      $('result-subtitle').textContent = `Completed in ${session.round} round${session.round === 1 ? '' : 's'} with ${alivePlayers}/${playerUnits.length} guardians standing.`;

      $('result-rewards').innerHTML = `
        <div class="text-center">
          <div class="text-amber-300">${renderUiIcon('gold', 'rq-icon-sm')}</div>
          <div class="text-xs font-extrabold text-amber-300">+${fmtNum(stage.rewards.gold)}</div>
          <div class="text-[9px] text-slate-400">Gold</div>
        </div>
        <div class="text-center">
          <div class="text-emerald-300">${renderUiIcon('xp', 'rq-icon-sm')}</div>
          <div class="text-xs font-extrabold text-emerald-300">+${fmtNum(stage.rewards.xp)}</div>
          <div class="text-[9px] text-slate-400">XP</div>
        </div>
        <div class="text-center">
          <div class="text-sky-300">${renderUiIcon('gem', 'rq-icon-sm')}</div>
          <div class="text-xs font-extrabold text-sky-300">+${fmtNum(totalGems)}</div>
          <div class="text-[9px] text-slate-400">${isFirstClear ? 'Gems + Bonus' : 'Gems'}</div>
        </div>
        <div id="result-relic-drop" class="col-span-3 mt-1 pt-2 border-t border-amber-500/20 text-left">
          ${renderRelicLootCardHTML(droppedRelic)}
        </div>
      `;

      const hasNext = AppState.selectedStageIndex + 1 < CAMPAIGN_STAGES.length;
      $('result-actions').innerHTML = `
        <button id="btn-res-campaign" class="px-3 py-2.5 rounded-xl rq-btn-bronze text-xs font-extrabold whitespace-nowrap">← Realms</button>
        <button id="btn-res-rematch" class="flex-1 py-2.5 rounded-xl rq-btn-bronze text-xs font-extrabold whitespace-nowrap">Rematch</button>
        ${hasNext
          ? '<button id="btn-res-next" class="flex-1 py-2.5 rounded-xl btn-gold text-xs font-extrabold whitespace-nowrap">Next Stage →</button>'
          : ''}
      `;
      $('btn-res-campaign')?.addEventListener('click', () => {
        SoundFX.playUiClose();
        returnToRealms('campaign');
      });
      $('btn-res-rematch').addEventListener('click', () => {
        SoundFX.playUiFight();
        enterRealmBattle({ mode: 'campaign', stageIndex: AppState.selectedStageIndex, returnSubTab: 'campaign' });
      });
      if (hasNext) {
        $('btn-res-next').addEventListener('click', () => {
          const nextIdx = AppState.selectedStageIndex + 1;
          const nextStage = CAMPAIGN_STAGES[nextIdx];
          const launchNext = () => enterRealmBattle({ mode: 'campaign', stageIndex: nextIdx, returnSubTab: 'campaign' });
          if (nextStage && CampaignMap?.getStoryBeatForStage?.(nextStage.id) && !economy.hasSeenStoryBeat(nextStage.id)) {
            SoundFX.playUiTab();
            CampaignMap.openStoryDialogue(nextStage.id, { SoundFX, economy, onComplete: launchNext });
          } else {
            SoundFX.playUiFight();
            launchNext();
          }
        });
      }
      if (willPlayPostVictoryFinale) {
        CampaignMap.openStoryDialogue('5-3-finale', {
          SoundFX,
          economy,
          onComplete: () => {
            overlay.classList.remove('hidden');
            triggerCampaignStarStamps();
          },
        });
      }
    } else {
      SoundFX.defeat();
      const failStreak = economy.recordStageFailure(stage.id);
      // Consolation XP for trying
      const consGold = Math.round(stage.rewards.gold * 0.2);
      const consXp = Math.round(stage.rewards.xp * 0.25);
      economy.grantCurrencies({ gold: consGold, xp: consXp });

      $('result-badge').className = 'inline-block px-3 py-1 rounded-full text-[11px] font-extrabold tracking-widest uppercase bg-rose-500/20 border border-rose-400/50 text-rose-300';
      $('result-badge').textContent = winner === 'DRAW' ? 'ROUND LIMIT REACHED' : `STAGE ${stage.id} FAILED`;
      $('result-title').textContent = 'DEFEAT';
      $('result-stars').innerHTML = '<span class="text-slate-700">★ ★ ★</span>';
      $('result-subtitle').textContent = `Battle Experience: +${fmtNum(consGold)} Gold • +${fmtNum(consXp)} XP`;
      $('result-rewards').innerHTML = `
        <div class="col-span-3 space-y-1.5 text-left">
          <div id="defeat-coach-host"></div>
          ${failStreak >= 2 ? `<div class="text-[10px] font-extrabold text-emerald-300 bg-emerald-500/15 border border-emerald-400/40 rounded-lg py-1 px-2 text-center">${renderUiIcon('flame', 'rq-icon-xs text-amber-300')} Retry Resolve Unlocked (${failStreak} losses): Retry with +10% Squad HP/ATK/DEF!</div>` : ''}
        </div>
      `;
      renderDefeatCoachCard($('defeat-coach-host'), {
        mode: 'campaign',
        enemies: stage.enemies,
        recPower: stage.recPower,
        failStreak,
      });
      $('result-actions').innerHTML = `
        <button id="btn-res-realms" class="px-3 py-2.5 rounded-xl rq-btn-bronze text-xs font-extrabold whitespace-nowrap">← Realms</button>
        <button id="btn-res-squad" class="flex-1 py-2.5 rounded-xl rq-btn-bronze text-xs font-extrabold whitespace-nowrap">Squad</button>
        ${failStreak >= 2
          ? `<button id="btn-res-retry-resolve" class="flex-1 py-2.5 rounded-xl rq-btn-emerald text-xs font-extrabold whitespace-nowrap inline-flex items-center justify-center gap-1">${renderUiIcon('flame', 'rq-icon-xs')} Retry (+10%)</button>`
          : '<button id="btn-res-retry" class="flex-1 py-2.5 rounded-xl btn-gold text-xs font-extrabold whitespace-nowrap">Retry ↻</button>'}
      `;
      $('btn-res-realms')?.addEventListener('click', () => {
        SoundFX.playUiClose();
        returnToRealms('campaign');
      });
      $('btn-res-squad').addEventListener('click', () => {
        SoundFX.playUiClose();
        exitBattleToTab('squad');
      });
      $('btn-res-retry')?.addEventListener('click', () => {
        SoundFX.playUiFight();
        enterRealmBattle({ mode: 'campaign', stageIndex: AppState.selectedStageIndex, returnSubTab: 'campaign' });
      });
      $('btn-res-retry-resolve')?.addEventListener('click', () => {
        SoundFX.playUiFight();
        showToast('+10% Squad Resolve active for this attempt!', 'success');
        enterRealmBattle({ mode: 'campaign', stageIndex: AppState.selectedStageIndex, useResolveBuff: true, returnSubTab: 'campaign' });
      });
    }
  }

  // ========================================================================
  // SQUAD SCREEN (Tap-to-Assign 3x2 Formation + Roster + Upgrades)
  // ========================================================================

  function renderFormationPresetBarHTML(options = {}) {
    const { showSave = false, compact = false, inlineHeader = false } = options;
    const presets = economy.getFormationPresets();
    const activePreset = presets.find((p) => p.isActive) || presets[0];
    return `
      <div class="formation-presets-bar ${inlineHeader ? 'is-inline-header' : ''} flex items-center justify-between gap-1.5 flex-wrap ${compact ? 'text-[10px]' : 'text-[10.5px]'}" data-formation-presets="1">
        <span class="preset-bar-label text-[9.5px] font-extrabold uppercase tracking-wider text-amber-200/85 shrink-0">${compact ? 'Team:' : 'Presets:'}</span>
        <div class="preset-pills-group flex items-center gap-1 flex-wrap flex-1 justify-end min-w-0">
          ${presets.map((p) => {
            const isActiveMatch = p.isActive && p.matchesCurrent && p.filledCount > 0;
            const isActiveSlot = p.isActive;
            const isPresetActive = isActiveMatch || isActiveSlot;
            const countHint = p.filledCount > 0 ? `${p.filledCount}/6` : 'Empty';
            return `
              <div class="preset-pill-wrap inline-flex items-center rounded-lg overflow-hidden border ${
                isPresetActive ? 'is-preset-active' : 'is-preset-inactive'
              }">
                <button type="button" data-preset-apply="${p.id}" class="btn-preset-apply px-2 py-1 font-extrabold transition whitespace-nowrap inline-flex items-center justify-center gap-1 ${
                  isPresetActive ? 'text-amber-50' : 'text-amber-100/75 hover:text-amber-100'
                }" title="${p.filledCount > 0 ? `Load ${p.name} team (${p.filledCount}/6 • PWR ${fmtNum(p.power)})` : `Save current squad into ${p.name}`}">
                  <span class="preset-pill-icon">${renderIconGlyph(p.icon, 'rq-icon-xs text-amber-300')}</span><span class="preset-pill-name">${p.name}</span> <span class="preset-count-hint text-[8.5px] opacity-80">${countHint}</span>
                </button>
                ${showSave ? `
                  <button type="button" data-preset-save="${p.id}" class="btn-preset-save btn-preset-save-per px-1.5 py-1 border-l border-amber-500/25 text-[9.5px] font-bold text-amber-200 hover:bg-amber-500/25 transition inline-flex items-center justify-center" title="Save current squad to ${p.name} preset">
                    ${renderUiIcon('save', 'rq-icon-xs')}
                  </button>
                ` : ''}
              </div>
            `;
          }).join('')}
          ${showSave && inlineHeader && activePreset ? `
            <button type="button" data-preset-save="${activePreset.id}" class="btn-preset-save btn-preset-save-active rq-btn-bronze rounded-lg text-amber-200 transition shrink-0 inline-flex items-center justify-center" title="Save current squad to active ${activePreset.name} preset" aria-label="Save ${activePreset.name} preset">
              ${renderUiIcon('save', 'rq-icon-sm text-amber-300')}
            </button>
          ` : ''}
        </div>
      </div>
    `;
  }

  function bindFormationPresetBar(rootEl, onChanged = null) {
    if (!rootEl) return;
    rootEl.querySelectorAll('.btn-preset-apply').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.presetApply;
        const res = economy.applyFormationPreset(pid);
        if (res.ok) {
          SoundFX.playUiLatch();
          showToast(`Loaded ${res.preset.name} Preset (${res.preset.filledCount}/6 • PWR ${fmtNum(res.power)})`, 'success');
          AppState.selectedFormationSlot = null;
          syncIdleBattlePreviewIfMounted();
          if (typeof onChanged === 'function') onChanged();
        } else if (res.error === 'PRESET_EMPTY') {
          const saveRes = economy.saveFormationPreset(pid);
          if (saveRes.ok) {
            SoundFX.playUiChime();
            showToast(`Saved current squad into ${pid.toUpperCase()} preset!`, 'success');
            if (typeof onChanged === 'function') onChanged();
          } else {
            showToast('Deploy at least 1 Guardian before saving a preset.', 'warn');
          }
        }
      });
    });

    rootEl.querySelectorAll('.btn-preset-save').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const pid = btn.dataset.presetSave;
        const res = economy.saveFormationPreset(pid);
        if (res.ok) {
          SoundFX.playUiChime();
          showToast(`Saved ${res.filledCount}/6 squad to ${pid.toUpperCase()} preset!`, 'success');
          if (typeof onChanged === 'function') onChanged();
        } else {
          showToast('Deploy at least 1 Guardian before saving a preset.', 'warn');
        }
      });
    });
  }

  function renderSquadScreen(options = {}) {
    const rosterScrollEl = document.querySelector('#squad-left-pane .squad-roster-scroll');
    const savedRosterScrollTop = options.resetRosterScroll ? 0 : (rosterScrollEl ? rosterScrollEl.scrollTop : 0);
    const squad = economy.getActiveSquad();
    const activeCount = squad.filter((s) => !s.empty).length;
    const redDots = economy.getRedDots();
    const starUpSet = new Set(redDots.details?.canStarUpIds || []);
    const emptyGearSet = new Set(redDots.details?.emptyGearUnitIds || []);
    const activeIds = squad.filter((s) => !s.empty && s.creature).map((s) => s.creature.id);
    const activePacts = typeof getActiveDuoPacts === 'function' ? getActiveDuoPacts(activeIds) : [];
    $('squad-count-label').innerHTML = activePacts.length > 0
      ? `<span>${activeCount}/6</span><span class="squad-pact-text"> • ${activePacts.map((p) => `${renderIconGlyph(p.icon, 'rq-icon-xs')} ${p.name}`).join(' · ')}</span>`
      : `<span>${activeCount}/6</span><span class="squad-pact-text"> Active</span>`;
    $('squad-count-label').title = activePacts.length > 0
      ? activePacts.map((p) => `${p.name}: ${p.description}`).join(' | ')
      : `${activeCount} of 6 formation slots active`;
    const swapPill = $('squad-swap-pill');
    if (swapPill) {
      if (AppState.selectedFormationSlot !== null) {
        const sIdx = AppState.selectedFormationSlot;
        const sLbl = sIdx < 3 ? `F${sIdx + 1}` : `B${sIdx - 2}`;
        swapPill.textContent = `Swap ${sLbl}`;
        swapPill.classList.remove('hidden');
      } else {
        swapPill.classList.add('hidden');
      }
    }

    // Ensure a valid default inspected guardian for the right-hand split pane
    const allOwnedIds = Object.keys(economy.state.roster);
    if (!AppState.inspectingCreatureId || !economy.state.roster[AppState.inspectingCreatureId]) {
      const firstActive = squad.find((s) => !s.empty && s.creature)?.creature?.id;
      AppState.inspectingCreatureId = firstActive || allOwnedIds[0] || null;
    }

    // Render 6 Formation Icon-Only Tiles (F1–F3 Antique Gold Front | Divider | B1–B3 Bronze Back)
    const renderFormationTile = (slot) => {
      const isSelected = AppState.selectedFormationSlot === slot.slotIndex;
      const isFront = slot.slotIndex < 3;
      const rowLabel = isFront ? `F${slot.slotIndex + 1}` : `B${slot.slotIndex - 2}`;
      const rowAccentBorder = isFront ? 'border-amber-500/45 hover:border-amber-400' : 'border-stone-500/45 hover:border-amber-300/70';
      const rowBadgeColor = isFront ? 'text-amber-200 border border-amber-400/45' : 'text-stone-200 border border-stone-500/50';

      if (slot.empty) {
        return `
          <button type="button" data-slot="${slot.slotIndex}" title="Empty ${rowLabel} (${isFront ? 'Front Row' : 'Back Row'}) — Click to assign" class="squad-slot-btn squad-slot-tile is-empty ${isFront ? 'is-front-slot' : 'is-back-slot'} ${
            isSelected ? 'is-slot-selected' : ''
          } transition">
            <span class="squad-slot-badge top-0.5 left-0.5 ${rowBadgeColor}">${rowLabel}</span>
            <span class="text-base font-bold text-amber-200/40">${isSelected ? '✦' : '+'}</span>
          </button>
        `;
      }

      const c = slot.creature;
      const el = ELEMENTS[c.element];
      const hasActionDot = starUpSet.has(c.id) || emptyGearSet.has(c.id);
      const isInspected = AppState.inspectingCreatureId === c.id;
      const dotTitle = starUpSet.has(c.id)
        ? 'Ready to Star-Up!'
        : 'Empty Relic slot (spare gear available)';
      return `
        <button type="button" data-slot="${slot.slotIndex}" data-creature-id="${c.id}" data-element="${c.element}" title="${c.name} Lv.${c.level} (${rowLabel} • ${isFront ? 'Front' : 'Back'}) — Click to inspect or swap" class="squad-slot-btn squad-slot-tile ${isFront ? 'is-front-slot' : 'is-back-slot'} cursor-pointer transition ${
          isSelected
            ? 'is-slot-selected'
            : isInspected
              ? 'is-slot-inspected'
              : ''
        }">
          ${hasActionDot ? `<span class="pointer-events-none absolute -bottom-1 -right-1 z-10 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-[#11100f] animate-pulse" title="${dotTitle}"></span>` : ''}
          <span class="squad-slot-badge top-0.5 left-0.5 ${rowBadgeColor}">${rowLabel}</span>
          <span class="squad-slot-badge top-0.5 right-0.5 text-amber-300 border border-amber-400/35">Lv${c.level}</span>
          <div class="squad-slot-portrait rq-portrait-stage svg-box w-full h-full rounded-[8px] overflow-hidden" data-element="${c.element}" data-rarity="${c.rarity.toLowerCase()}">
            ${renderCreatureSVG(c.id, c.stars, { bare: true })}
          </div>
          <span class="squad-slot-elem" data-element="${c.element}" title="${el.name}">${renderElementIcon(c.element, 'rq-icon-xs')}</span>
        </button>
      `;
    };

    const frontSlotsHTML = squad.slice(0, 3).map(renderFormationTile).join('');
    const backSlotsHTML = squad.slice(3, 6).map(renderFormationTile).join('');
    const presetBarHost = $('squad-presets-host');
    if (presetBarHost) {
      presetBarHost.innerHTML = renderFormationPresetBarHTML({ showSave: true, compact: false, inlineHeader: true });
      bindFormationPresetBar(presetBarHost, () => renderSquadScreen());
    }

    $('squad-formation-grid').innerHTML = `
      <div class="squad-slot-group" aria-label="Front Row F1 to F3">${frontSlotsHTML}</div>
      <div class="squad-row-divider" aria-hidden="true"></div>
      <div class="squad-slot-group" aria-label="Back Row B1 to B3">${backSlotsHTML}</div>
    `;

    // Bind Formation Slot clicks (inspect + two-click swap/assign; removal lives on right Sanctuary panel)
    $('squad-formation-grid').querySelectorAll('.squad-slot-btn').forEach((el) => {
      el.addEventListener('click', () => {
        SoundFX.playUiLatch();
        const idx = Number(el.dataset.slot);
        const occupant = economy.state.formation[idx];
        if (occupant) {
          AppState.inspectingCreatureId = occupant;
          AppState.selectedRelicSlot = null;
          AppState.confirmingUnitReset = false;
          AppState.swappingCultivation = false;
        }
        if (AppState.selectedFormationSlot === null) {
          AppState.selectedFormationSlot = idx;
        } else if (AppState.selectedFormationSlot === idx) {
          AppState.selectedFormationSlot = null;
        } else {
          economy.swapFormationSlots(AppState.selectedFormationSlot, idx);
          AppState.selectedFormationSlot = null;
          showToast('Formation slots swapped!', 'info');
          syncIdleBattlePreviewIfMounted();
        }
        renderSquadScreen();
      });
    });

    // Render Element + Pacts Filter Medallions (8 Faceted Antique-Brass chips; Pacts icon-only on mobile landscape)
    const filters = ['all', 'fire', 'water', 'nature', 'electric', 'light', 'shadow', 'pacts'];
    $('roster-element-filters').innerHTML = filters.map((f) => {
      const active = AppState.rosterFilter === f;
      const isAll = f === 'all';
      const isPacts = f === 'pacts';
      const elDef = isAll || isPacts ? null : ELEMENTS[f];
      const ariaName = isAll ? 'All Elements' : isPacts ? 'Duo Pact Partners' : elDef.name;
      const innerHTML = isAll
        ? `<span class="roster-filter-icon">${renderUiIcon('star', 'rq-icon-xs')}</span><span class="roster-filter-all-label">All</span>`
        : isPacts
          ? `<span class="roster-filter-icon">${renderUiIcon('pact', 'rq-icon-sm')}</span><span class="roster-filter-name">Pacts</span>`
          : `<span class="roster-filter-icon">${renderElementIcon(f, 'rq-icon-sm')}</span><span class="roster-filter-name">${elDef.name}</span>`;
      const clsKind = isAll ? 'is-all' : isPacts ? 'is-pacts' : 'is-elem';
      return `
        <button type="button" data-filter="${f}" data-element="${f}" title="${ariaName}" aria-label="${ariaName}" class="roster-filter-btn ${clsKind} ${active ? 'is-active' : ''} shrink-0 inline-flex items-center justify-center gap-1 transition">${innerHTML}</button>
      `;
    }).join('');

    $('roster-element-filters').querySelectorAll('.roster-filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        SoundFX.playUiLatch();
        AppState.rosterFilter = btn.dataset.filter;
        renderSquadScreen({ resetRosterScroll: true });
      });
    });

    // Build Duo Pact partner index for 'pacts' filter (Priority 1: partners of deployed squad; Priority 2: any owned Pact pair)
    const deployedSet = new Set(economy.state.formation.filter(Boolean));
    const ownedSet = new Set(allOwnedIds);
    const pactMatchInfo = new Map(); // creatureId -> { tier: 1 | 2, pactNames: string[], partnerNames: string[] }
    for (const pact of DUO_PACTS || []) {
      const members = pact?.members || [];
      if (members.length < 2) continue;
      for (const cid of members) {
        if (!ownedSet.has(cid)) continue;
        const others = members.filter((m) => m !== cid);
        const hasDeployedPartner = others.some((m) => deployedSet.has(m));
        const hasOwnedPartner = others.some((m) => ownedSet.has(m));
        if (!hasDeployedPartner && !hasOwnedPartner) continue;
        const tier = hasDeployedPartner ? 1 : 2;
        const existing = pactMatchInfo.get(cid) || { tier: 2, pactNames: [], partnerNames: [] };
        existing.tier = Math.min(existing.tier, tier);
        if (!existing.pactNames.includes(pact.name)) existing.pactNames.push(pact.name);
        for (const oid of others) {
          const oname = CREATURE_MAP[oid]?.name;
          if (oname && !existing.partnerNames.includes(oname)) existing.partnerNames.push(oname);
        }
        pactMatchInfo.set(cid, existing);
      }
    }

    // Render Owned Roster Cards (4 columns desktop, 3 columns compact mobile landscape)
    const isPactsFilter = AppState.rosterFilter === 'pacts';
    const ownedIds = allOwnedIds
      .filter((id) => {
        if (AppState.rosterFilter === 'all') return true;
        if (isPactsFilter) return pactMatchInfo.has(id);
        return CREATURE_MAP[id].element === AppState.rosterFilter;
      })
      .sort((a, b) => {
        if (isPactsFilter) {
          const ta = pactMatchInfo.get(a)?.tier ?? 9;
          const tb = pactMatchInfo.get(b)?.tier ?? 9;
          if (ta !== tb) return ta - tb;
        }
        return economy.getCreaturePower(b) - economy.getCreaturePower(a);
      });

    if (ownedIds.length === 0) {
      $('squad-roster-grid').innerHTML = `
        <div class="roster-empty-msg text-center py-8 text-xs text-slate-400">
          ${isPactsFilter
            ? 'No owned Duo Pact pairs yet. Summon more guardians or check the <b>Codex</b>!'
            : 'No guardians of this element yet. Visit <b>Summon</b>!'}
        </div>`;
    } else {
      $('squad-roster-grid').innerHTML = ownedIds.map((id) => {
        const c = CREATURE_MAP[id];
        const owned = economy.state.roster[id];
        const shards = economy.state.shards[id] || 0;
        const starCost = economy.getStarUpCost(owned.stars);
        const canAscend = starCost !== null && shards >= starCost;
        const slotIdx = economy.state.formation.indexOf(id);
        const inSquad = slotIdx !== -1;
        const isInspected = AppState.inspectingCreatureId === id;
        const rStyle = RARITY_STYLES[c.rarity];
        const el = ELEMENTS[c.element];
        const pInfo = pactMatchInfo.get(id);
        const showPactChip = Boolean(pInfo && (isPactsFilter || (!inSquad && pInfo.tier === 1)));
        const pactTooltip = pInfo ? `Duo Pact (${pInfo.pactNames.join(', ')}) with ${pInfo.partnerNames.join(', ')}` : '';

        return `
          <div data-creature-id="${id}" data-rarity="${c.rarity.toLowerCase()}" class="roster-card relative rounded-xl ${
            AppState.selectedFormationSlot !== null
              ? 'is-swap-target'
              : isInspected
                ? 'is-inspected'
                : ''
          } p-2 flex flex-col gap-1 cursor-pointer hover:brightness-110 transition">
            <div class="svg-box roster-card-portrait rq-portrait-stage w-full aspect-square rounded-lg" data-element="${c.element}" data-rarity="${c.rarity.toLowerCase()}">
              ${inSquad ? `<span class="roster-corner-badge is-slot">${slotIdx < 3 ? `F${slotIdx + 1}` : `B${slotIdx - 2}`}</span>` : ''}
              ${canAscend ? `<span class="roster-corner-badge is-starup animate-pulse">★UP</span>` : ''}
              ${renderCreatureSVG(id, owned.stars, { bare: true })}
              ${showPactChip ? `<span class="roster-pact-chip ${pInfo.tier === 1 ? 'is-live' : ''}" title="${pactTooltip}">PACT</span>` : ''}
              <span class="roster-star-chip">${owned.stars}★</span>
            </div>

            <div class="roster-card-meta leading-tight">
              <div class="flex items-center justify-between gap-1">
                <span class="text-[10.5px] font-extrabold text-amber-50 truncate min-w-0">${c.name}</span>
                <span class="text-[9.5px] font-bold text-amber-300 shrink-0 tabular-nums">Lv${owned.level}</span>
              </div>
              <div class="roster-card-subrow flex items-center justify-between gap-1 text-[9px] text-amber-100/65 mt-0.5">
                <span class="truncate min-w-0 inline-flex items-center gap-1">${renderElementIcon(c.element, 'rq-icon-xs')} <span class="truncate">${c.role}</span></span>
                <span class="${rStyle.text} font-bold shrink-0">${c.rarity}</span>
              </div>
            </div>
          </div>
        `;
      }).join('');

      // Bind Roster Card interactions (select for right inspector, or assign if slot selected)
      $('squad-roster-grid').querySelectorAll('.roster-card').forEach((card) => {
        card.addEventListener('click', () => {
          SoundFX.playUiLatch();
          const cid = card.dataset.creatureId;
          if (AppState.selectedFormationSlot !== null) {
            economy.assignFormationSlot(AppState.selectedFormationSlot, cid);
            showToast(`Assigned ${CREATURE_MAP[cid].name} to Slot ${AppState.selectedFormationSlot + 1}!`, 'success');
            AppState.selectedFormationSlot = null;
            AppState.inspectingCreatureId = cid;
            syncIdleBattlePreviewIfMounted();
            renderSquadScreen();
          } else {
            AppState.inspectingCreatureId = cid;
            AppState.selectedRelicSlot = null;
            AppState.confirmingUnitReset = false;
            AppState.swappingCultivation = false;
            // Fast-path: update selection rings in place so the roster never rebuilds or snaps scroll
            $('squad-roster-grid').querySelectorAll('.roster-card').forEach((el) => {
              el.classList.toggle('is-inspected', el.dataset.creatureId === cid);
            });
            $('squad-formation-grid').querySelectorAll('.squad-slot-btn').forEach((el) => {
              el.classList.toggle('is-slot-inspected', el.dataset.creatureId === cid);
            });
            renderSquadInlineInspector();
          }
        });
      });
    }

    if (rosterScrollEl) {
      rosterScrollEl.scrollTop = savedRosterScrollTop;
    }

    renderSquadInlineInspector();
  }

  function renderSquadInlineInspector() {
    const container = $('squad-inline-inspector');
    const titleEl = $('squad-inspector-title');
    if (!container) return;

    const id = AppState.inspectingCreatureId;
    if (!id || !economy.state.roster[id]) {
      if (titleEl) titleEl.textContent = 'Select a Guardian';
      container.innerHTML = `<div class="text-center py-10 text-xs text-slate-400">Select any guardian from your formation or roster to inspect stats, skills, upgrades, and relics.</div>`;
      return;
    }

    const c = CREATURE_MAP[id];
    const el = ELEMENTS[c.element];
    if (titleEl) {
      titleEl.innerHTML = `<span class="sanctuary-title-stack"><span class="sanctuary-title-main">${renderElementIcon(c.element, 'rq-icon-sm')} <span class="truncate">${c.name}</span></span><span class="sanctuary-title-sub truncate">${c.title}</span></span>`;
    }

    // Dynamically tint Guardian Sanctuary banner aura with selected guardian's element
    const inspHeader = $('squad-inspector-header');
    if (inspHeader) {
      const hex = el?.color || '#cfa152';
      inspHeader.style.borderBottomColor = `${hex}66`;
      const fxEl = $('squad-inspector-fx');
      if (fxEl) {
        fxEl.style.background = `radial-gradient(ellipse 48% 78% at 84% 48%, ${hex}48 0%, transparent 72%), radial-gradient(ellipse 32% 52% at 62% 76%, rgba(242, 207, 126, 0.16) 0%, transparent 70%)`;
      }
    }

    const changedGuardian = container.dataset.lastCreatureId !== id;
    const savedInspectorScrollTop = changedGuardian ? 0 : container.scrollTop;
    if (changedGuardian) {
      AppState.sanctuaryMoreExpanded = false;
    }
    container.dataset.lastCreatureId = id;

    renderCreatureDetailsInto(container, id, {
      useTabs: true,
      onRefresh: () => {
        renderSquadScreen();
        if (!$('creature-modal')?.classList.contains('hidden')) renderCreatureModal();
      },
    });

    container.scrollTop = savedInspectorScrollTop;

    if (changedGuardian) {
      triggerEnterAnim(container, 'ui-inspector-enter');
    }
  }

  // ========================================================================
  // CREATURE INSPECT & UPGRADE MODAL (Level Up + Star Ascension + Assign)
  // ========================================================================

  function openCreatureModal(creatureId) {
    AppState.inspectingCreatureId = creatureId;
    AppState.selectedRelicSlot = null;
    AppState.confirmingUnitReset = false;
    AppState.swappingCultivation = false;
    $('creature-modal').classList.remove('hidden');
    renderCreatureModal();
  }

  function renderRelicSectionHTML(creatureId) {
    const equipped = economy.getEquippedRelics(creatureId);
    const activeSets = economy.getActiveRelicSets(creatureId);
    const activeSlot = AppState.selectedRelicSlot;
    const rarityRank = { [RARITY.MYTHIC]: 3, [RARITY.EPIC]: 2, [RARITY.RARE]: 1 };

    const setBadgesHTML = activeSets.length > 0
      ? activeSets.map(({ set }) => `
          <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[9px] font-extrabold ${set.badgeClass}">
            ${renderRelicSetEmblemHTML(set.id, 'relic-emblem-xs')}
            <span>${set.name} 2pc ${set.bonusLabel}</span>
          </span>
        `).join('')
      : `<span class="text-[9px] text-amber-100/60">Equip 2 matching relics for Set Bonus</span>`;

    const slotsHTML = RELIC_SLOT_ORDER.map((slotId) => {
      const slotDef = RELIC_SLOTS[slotId];
      const relic = equipped[slotId];
      const isSelected = activeSlot === slotId;

      if (!relic) {
        return `
          <button data-relic-slot="${slotId}" class="relic-slot-btn is-empty relative rounded-xl p-1.5 flex flex-col items-center justify-between h-[72px] transition ${
            isSelected ? 'is-selected' : ''
          }">
            <span class="text-[8px] font-bold uppercase tracking-wider text-amber-100/60">${slotDef.name}</span>
            <span class="text-base opacity-50 text-amber-200">${renderIconGlyph(slotDef.icon, 'rq-icon-md')}</span>
            <span class="text-[9px] font-bold text-amber-100/45">+ ${slotDef.statLabel}</span>
          </button>
        `;
      }

      const rStyle = RARITY_STYLES[relic.rarity] || RARITY_STYLES[RARITY.RARE];
      const mainStat = getRelicMainStat(relic);
      const rarityKey = String(relic.rarity || RARITY.RARE).toLowerCase();

      return `
        <button data-relic-slot="${slotId}" data-rarity="${rarityKey}" class="relic-slot-btn is-equipped relative rounded-xl p-1.5 flex flex-col items-center justify-between h-[72px] transition ${
          isSelected ? 'is-selected' : ''
        }">
          <div class="w-full flex items-center justify-between text-[8px] leading-none">
            <span class="font-bold text-amber-100/80 truncate">${slotDef.name}</span>
            <span class="font-extrabold text-amber-300">+${relic.level}</span>
          </div>
          <div class="relic-slot-emblem-stage">
            ${renderRelicSetEmblemHTML(relic.setId, 'relic-emblem-slot')}
            <span class="relic-slot-type-pip text-amber-200" title="${slotDef.name}">${renderIconGlyph(slotDef.icon, 'rq-icon-xs')}</span>
          </div>
          <div class="text-[9px] font-extrabold ${rStyle.text} leading-none">+${mainStat.value} ${mainStat.label}</div>
        </button>
      `;
    }).join('');

    let pickerHTML = '';
    if (activeSlot && RELIC_SLOTS[activeSlot]) {
      const slotDef = RELIC_SLOTS[activeSlot];
      const currentRelic = equipped[activeSlot];
      const slotRelics = (economy.state.relics || [])
        .filter((r) => r.slot === activeSlot)
        .sort((a, b) => {
          const aCur = currentRelic && a.uid === currentRelic.uid ? 1 : 0;
          const bCur = currentRelic && b.uid === currentRelic.uid ? 1 : 0;
          if (bCur !== aCur) return bCur - aCur;
          const rDiff = (rarityRank[b.rarity] || 0) - (rarityRank[a.rarity] || 0);
          if (rDiff !== 0) return rDiff;
          if (b.level !== a.level) return b.level - a.level;
          return (b.acquiredAt || 0) - (a.acquiredAt || 0);
        });

      let currentCardHTML = '';
      if (currentRelic) {
        const setDef = RELIC_SETS[currentRelic.setId];
        const rStyle = RARITY_STYLES[currentRelic.rarity] || RARITY_STYLES[RARITY.RARE];
        const mainStat = getRelicMainStat(currentRelic);
        const subStats = getRelicSubstats(currentRelic);
        const isMax = currentRelic.level >= RELIC_CONFIG.MAX_LEVEL;
        const nextStat = isMax ? null : getRelicMainStat(currentRelic, currentRelic.level + 1);
        const nextSubStats = isMax ? null : getRelicSubstats(currentRelic, currentRelic.level + 1);
        const subBadgesHTML = subStats.length > 0
          ? `<div class="flex flex-wrap gap-1 mt-1">${subStats.map((s, idx) => {
              const nextSub = nextSubStats?.[idx];
              const nextHint = nextSub && nextSub.formatted !== s.formatted
                ? ` <span class="text-amber-300">→ ${nextSub.formatted.split(' ')[0]}</span>`
                : '';
              return `<span class="relic-substat-chip px-1.5 py-0.5 rounded text-[8.5px] font-bold">${s.formatted}${nextHint}</span>`;
            }).join('')}</div>`
          : '';
        const enhanceCost = economy.getRelicEnhanceCost(currentRelic);
        const canEnhance = !isMax && enhanceCost !== null && economy.state.currencies.gold >= enhanceCost;

        currentCardHTML = `
          <div class="relic-current-card rq-panel-basalt rounded-xl p-2 space-y-1.5" data-rarity="${String(currentRelic.rarity || RARITY.RARE).toLowerCase()}">
            <div class="flex items-center justify-between gap-2">
              <div class="min-w-0">
                <div class="flex items-center gap-1.5 flex-wrap">
                  ${renderRelicSetEmblemHTML(currentRelic.setId, 'relic-emblem-sm')}
                  <span class="text-[11px] font-extrabold text-amber-50 truncate">${getRelicName(currentRelic.setId, currentRelic.slot)}</span>
                  <span class="px-1 py-0.2 rounded border text-[8px] font-extrabold ${rStyle.badge}">${currentRelic.rarity} +${currentRelic.level}</span>
                </div>
                <div class="text-[9px] text-amber-100/80 mt-0.5">
                  <b class="text-emerald-300">+${mainStat.value} ${mainStat.label}</b>${nextStat ? ` <span class="text-amber-300">→ +${nextStat.value}</span>` : ' <span class="text-amber-300">(MAX)</span>'}
                  • <span class="text-amber-100/60">${setDef.name} (${setDef.bonusLabel})</span>
                </div>
                ${subBadgesHTML}
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <button data-lock-uid="${currentRelic.uid}" class="btn-relic-lock rq-btn-bronze px-1.5 py-1 rounded-lg text-[10px] font-extrabold transition ${
                  currentRelic.locked ? 'is-relic-locked text-amber-200' : 'text-amber-100/65 hover:text-amber-200'
                }" title="${currentRelic.locked ? 'Locked (protected from salvage) — Click to unlock' : 'Lock relic to prevent accidental salvage'}">
                  ${renderUiIcon(currentRelic.locked ? 'lock' : 'unlock', 'rq-icon-xs')}
                </button>
                <button data-unequip-slot="${activeSlot}" class="btn-relic-unequip px-2 py-1 rounded-lg bg-rose-500/20 border border-rose-400/45 text-[10px] font-extrabold text-rose-200 hover:bg-rose-500/30 transition">
                  Unequip
                </button>
              </div>
            </div>
            <button data-enhance-uid="${currentRelic.uid}" class="btn-relic-enhance w-full py-1.5 rounded-lg text-[10px] font-extrabold transition inline-flex items-center justify-center gap-1 ${
              isMax ? 'rq-btn-disabled' : 'btn-gold'
            }" ${canEnhance ? '' : 'disabled'}>
              ${isMax ? '★ Max Enhancement (+5)' : `Enhance +1 (${renderUiIcon('gold', 'rq-icon-xs')} ${fmtNum(enhanceCost)} Gold)`}
            </button>
          </div>
        `;
      }

      const otherRelics = slotRelics.filter((r) => !currentRelic || r.uid !== currentRelic.uid);
      const listHTML = otherRelics.length > 0
        ? otherRelics.map((relic) => {
            const setDef = RELIC_SETS[relic.setId];
            const rStyle = RARITY_STYLES[relic.rarity] || RARITY_STYLES[RARITY.RARE];
            const mainStat = getRelicMainStat(relic);
            const subText = getRelicSubstats(relic).map((s) => s.formatted).join(' • ');
            const ownerId = economy.getRelicOwner(relic.uid);
            const ownerName = ownerId && CREATURE_MAP[ownerId] ? CREATURE_MAP[ownerId].name : null;
            const isMax = relic.level >= RELIC_CONFIG.MAX_LEVEL;
            const enhanceCost = economy.getRelicEnhanceCost(relic);
            const canEnhance = !isMax && enhanceCost !== null && economy.state.currencies.gold >= enhanceCost;
            const salvageGold = !ownerId ? getRelicSalvageValue(relic) : 0;
            const salvageDust = !ownerId ? getRelicSalvageDust(relic) : 0;
            const isSwap = Boolean(currentRelic || ownerName);

            return `
              <div class="relic-inv-row flex items-center justify-between gap-2 rounded-lg px-2 py-1.5">
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-1.5 flex-wrap">
                    ${renderRelicSetEmblemHTML(relic.setId, 'relic-emblem-sm')}
                    <span class="text-[10px] font-extrabold text-amber-50 truncate">${getRelicName(relic.setId, relic.slot)}</span>
                    <span class="px-1 rounded border text-[8px] font-extrabold ${rStyle.badge}">${relic.rarity} +${relic.level}</span>
                    ${ownerName ? `<span class="px-1 rounded bg-amber-500/20 text-amber-300 text-[8px] font-bold">On ${ownerName}</span>` : ''}
                  </div>
                  <div class="text-[9px] text-amber-100/65">
                    <b class="text-emerald-300">+${mainStat.value} ${mainStat.label}</b> • ${setDef.name} 2pc ${setDef.bonusLabel}
                  </div>
                  ${subText ? `<div class="text-[8.5px] font-bold text-amber-200/85 truncate">${subText}</div>` : ''}
                </div>
                <div class="flex items-center gap-1 shrink-0">
                  <button data-lock-uid="${relic.uid}" class="btn-relic-lock rq-btn-bronze px-1.5 py-1 rounded-lg text-[9px] font-extrabold transition ${
                    relic.locked ? 'is-relic-locked text-amber-200' : 'text-amber-100/65 hover:text-amber-200'
                  }" title="${relic.locked ? 'Locked (salvage protected) — Click to unlock' : 'Lock relic to protect from salvage'}">
                    ${renderUiIcon(relic.locked ? 'lock' : 'unlock', 'rq-icon-xs')}
                  </button>
                  ${!ownerId ? (
                    relic.locked
                      ? `<span class="rq-well-pill px-1.5 py-1 rounded-lg text-amber-300/75 text-[8.5px] font-extrabold inline-flex items-center gap-0.5" title="Unlock relic to salvage">${renderUiIcon('lock', 'rq-icon-xs')} Safe</span>`
                      : `<button data-salvage-uid="${relic.uid}" class="btn-relic-salvage px-1.5 py-1 rounded-lg bg-rose-500/15 border border-rose-400/35 text-rose-200 text-[9px] font-extrabold hover:bg-rose-500/30 transition inline-flex items-center gap-0.5" title="Salvage for +${fmtNum(salvageGold)} Gold &amp; +${fmtNum(salvageDust)} Relic Dust">
                          ${renderUiIcon('salvage', 'rq-icon-xs')}+${fmtNum(salvageGold)}
                        </button>`
                  ) : ''}
                  ${!isMax ? `
                    <button data-enhance-uid="${relic.uid}" class="btn-relic-enhance rq-btn-bronze px-1.5 py-1 rounded-lg text-amber-200 text-[9px] font-extrabold transition disabled:opacity-40 inline-flex items-center gap-0.5" ${canEnhance ? '' : 'disabled'} title="Enhance +1 for ${fmtNum(enhanceCost)} Gold">
                      +1 ${renderUiIcon('gold', 'rq-icon-xs text-amber-300')}${fmtNum(enhanceCost)}
                    </button>
                  ` : ''}
                  <button data-equip-uid="${relic.uid}" class="btn-relic-equip px-2 py-1 rounded-lg text-[10px] font-extrabold ${
                    isSwap ? 'rq-btn-bronze' : 'btn-gold'
                  }">
                    ${isSwap ? 'Swap' : 'Equip'}
                  </button>
                </div>
              </div>
            `;
          }).join('')
        : (!currentRelic
            ? `<div class="text-center py-2.5 text-[10px] text-amber-100/55">No ${slotDef.name} relics owned yet. Clear Campaign stages for drops!</div>`
            : `<div class="text-center py-1 text-[9px] text-amber-100/55">No other ${slotDef.name} relics in inventory.</div>`);

      pickerHTML = `
        <div id="relic-inline-picker" class="rq-well-recessed rounded-xl p-2.5 space-y-2">
          <div class="flex items-center justify-between">
            <span class="text-[11px] font-extrabold text-amber-200 inline-flex items-center gap-1">${renderIconGlyph(slotDef.icon, 'rq-icon-xs text-amber-300')} ${slotDef.name} Relics (${slotDef.statLabel})</span>
            <button id="btn-close-relic-picker" class="rq-btn-bronze px-1.5 py-0.5 rounded text-[10px] font-bold text-amber-200 hover:text-white">✕</button>
          </div>
          ${currentCardHTML}
          <div class="space-y-1.5 max-h-40 overflow-y-auto scroll-area">
            ${listHTML}
          </div>
        </div>
      `;
    }

    const unusedRares = economy.getSalvageableUnusedRares();
    const unusedEpics = typeof economy.getSalvageableUnusedEpics === 'function'
      ? economy.getSalvageableUnusedEpics()
      : { count: 0, totalGold: 0 };
    const relicPresets = economy.getRelicPresets();
    const relicPresetsHTML = `
      <div id="relic-presets-bar" class="flex items-center justify-between gap-1.5 flex-wrap pt-1.5 border-t border-amber-500/20">
        <span class="text-[9.5px] font-extrabold uppercase tracking-wider text-amber-200/75 shrink-0">Loadouts:</span>
        <div class="flex items-center gap-1 flex-wrap justify-end">
          ${relicPresets.map((rp) => `
            <div class="relic-loadout-pill inline-flex items-center rounded-lg overflow-hidden">
              <button type="button" data-relic-preset-apply="${rp.id}" class="btn-relic-preset-apply px-2 py-0.5 text-[9.5px] font-extrabold inline-flex items-center gap-1 ${
                rp.filledCount > 0 ? 'text-amber-200 hover:bg-amber-500/20' : 'text-amber-100/60 hover:text-amber-100'
              } transition" title="${rp.filledCount > 0 ? `Equip ${rp.name} (${rp.filledCount}/4 relics)` : `Save current equipped relics into ${rp.name}`}">
                ${renderIconGlyph(rp.icon, 'rq-icon-xs text-amber-300')} ${rp.name} <span class="text-[8px] opacity-75">${rp.filledCount}/4</span>
              </button>
              <button type="button" data-relic-preset-save="${rp.id}" class="btn-relic-preset-save px-1.5 py-0.5 border-l border-amber-500/25 text-[9px] text-amber-300/90 hover:bg-amber-500/25 transition inline-flex items-center justify-center" title="Save equipped relics to ${rp.name}">
                ${renderUiIcon('save', 'rq-icon-xs')}
              </button>
            </div>
          `).join('')}
        </div>
      </div>
    `;

    const relicDustVal = Math.max(0, Math.floor(Number(economy.state.relicDust || 0)));

    return `
      <div id="modal-relics-section" class="rq-well-recessed rounded-xl p-3 space-y-2">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <div class="flex items-center gap-1.5">
            <span class="text-xs font-bold text-amber-200">Relics</span>
            <span class="rq-well-pill px-1.5 py-0.5 rounded text-[9px] font-extrabold text-amber-200 tabular-nums inline-flex items-center gap-1" title="Relic Dust earned from salvaging unused Relics — spend in the Relic Forge">${renderUiIcon('dust', 'rq-icon-xs text-amber-300')} ${fmtNum(relicDustVal)}</span>
          </div>
          <div class="flex items-center gap-1 flex-wrap">
            <button id="btn-relic-forge-open" class="px-2 py-1 rounded-lg btn-gold text-[9.5px] font-extrabold transition inline-flex items-center gap-1" title="Forge targeted Trait &amp; Classic Relics with Dust">
              ${renderUiIcon('relic', 'rq-icon-xs')} Forge
            </button>
            <button id="btn-relic-auto-equip" class="rq-btn-bronze px-2 py-1 rounded-lg text-[9.5px] font-extrabold inline-flex items-center gap-1" title="Equip strongest unequipped relics for this creature's role">
              ${renderUiIcon('spark', 'rq-icon-xs text-amber-300')} Auto-Equip
            </button>
            <button id="btn-relic-salvage-rares" class="rq-btn-bronze px-2 py-1 rounded-lg text-[9.5px] font-extrabold disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1" ${unusedRares.count > 0 ? '' : 'disabled'} title="Salvage all unlocked unequipped Rare +0 relics for Gold &amp; Relic Dust">
              ${renderUiIcon('salvage', 'rq-icon-xs text-amber-300')} Rare +0${unusedRares.count > 0 ? ` (${unusedRares.count} • +${fmtNum(unusedRares.totalDust)})` : ''}
            </button>
            <button id="btn-relic-salvage-epics" class="rq-btn-bronze px-2 py-1 rounded-lg text-[9.5px] font-extrabold disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1" ${unusedEpics.count > 0 ? '' : 'disabled'} title="Salvage all unlocked unequipped Epic +0 relics for Gold &amp; Relic Dust">
              ${renderUiIcon('salvage', 'rq-icon-xs text-amber-300')} Epic +0${unusedEpics.count > 0 ? ` (${unusedEpics.count} • +${fmtNum(unusedEpics.totalDust)})` : ''}
            </button>
          </div>
        </div>
        ${relicPresetsHTML}
        <div id="modal-relic-set-badges" class="flex items-center gap-1 flex-wrap">
          ${setBadgesHTML}
        </div>
        <div id="modal-relic-slots" class="grid grid-cols-4 gap-1.5">
          ${slotsHTML}
        </div>
        ${pickerHTML}
      </div>
    `;
  }

  function renderCreatureModal() {
    const id = AppState.inspectingCreatureId;
    if (!id || !economy.state.roster[id]) return;
    const c = CREATURE_MAP[id];
    const el = ELEMENTS[c.element];
    $('modal-el-badge').innerHTML = `<span class="inline-flex items-center gap-1">${renderElementIcon(c.element, 'rq-icon-xs')} ${el.name}</span>`;
    $('modal-el-badge').style.background = `${el.color}30`;
    $('modal-el-badge').style.color = el.secondary;
    $('modal-creature-name').textContent = `${c.name} — ${c.title}`;
    renderCreatureDetailsInto($('creature-modal-body'), id, {
      useTabs: false,
      onRefresh: () => {
        renderCreatureModal();
        renderSquadScreen();
      },
    });
  }

  function renderCreatureDetailsInto(containerEl, id, options = {}) {
    if (!containerEl || !id || !economy.state.roster[id]) return;
    const useTabs = Boolean(options.useTabs);
    const onRefresh = options.onRefresh || (() => renderSquadScreen());
    const activeTab = useTabs ? (AppState.squadInspectorTab || 'overview') : 'all';

    const c = CREATURE_MAP[id];
    const owned = economy.state.roster[id];
    const stats = economy.getCreatureStats(id);
    const power = economy.getCreaturePower(id);
    const levelCap = economy.getLevelCap(owned.stars);
    const lvCost1 = economy.getLevelUpCost(owned.level);
    const shards = economy.state.shards[id] || 0;
    const starCost = economy.getStarUpCost(owned.stars);
    const el = ELEMENTS[c.element];
    const rStyle = RARITY_STYLES[c.rarity];
    const inSlot = economy.state.formation.indexOf(id);

    const steps5 = Math.min(5, Math.max(0, levelCap - owned.level));
    let gold5 = 0, xp5 = 0;
    for (let i = 0; i < steps5; i++) {
      const step = economy.getLevelUpCost(owned.level + i);
      gold5 += step.gold;
      xp5 += step.xp;
    }

    const canLv1 = owned.level < levelCap && economy.state.currencies.gold >= lvCost1.gold && economy.state.currencies.xp >= lvCost1.xp;
    const canLv5 = steps5 > 0 && economy.state.currencies.gold >= gold5 && economy.state.currencies.xp >= xp5;
    const canStar = starCost !== null && shards >= starCost;
    const resetPreview = economy.getResetCreaturePreview(id);
    if (!resetPreview.canReset) AppState.confirmingUnitReset = false;
    const curStarMult = STAR_MULTIPLIERS[owned.stars]?.statMult ?? 1.0;
    const nextStarMult = STAR_MULTIPLIERS[owned.stars + 1]?.statMult ?? curStarMult;
    const nextStarGainPct = Math.round(((nextStarMult / curStarMult) - 1) * 100);
    const eqRelicsCount = Object.values(economy.getEquippedRelics(id)).filter(Boolean).length;

    const tabsHTML = useTabs ? `
      <div class="rq-well-recessed grid grid-cols-3 gap-1 p-1 rounded-xl">
        <button type="button" data-sq-tab="overview" class="btn-sq-tab rq-tab-forged py-1.5 rounded-lg text-xs font-extrabold transition ${
          activeTab === 'overview' ? 'is-active' : ''
        }">Skills &amp; Info</button>
        <button type="button" data-sq-tab="upgrade" class="btn-sq-tab rq-tab-forged relative py-1.5 rounded-lg text-xs font-extrabold transition ${
          activeTab === 'upgrade' ? 'is-active' : ''
        }">Upgrade${canStar ? ' ★' : ''}</button>
        <button type="button" data-sq-tab="relics" class="btn-sq-tab rq-tab-forged py-1.5 rounded-lg text-xs font-extrabold transition ${
          activeTab === 'relics' ? 'is-active' : ''
        }">Relics (${eqRelicsCount}/4)</button>
      </div>
    ` : '';

    const showOverview = activeTab === 'all' || activeTab === 'overview';
    const showUpgrade = activeTab === 'all' || activeTab === 'upgrade';
    const showRelics = activeTab === 'all' || activeTab === 'relics';

    containerEl.innerHTML = `
      <div class="flex items-center gap-3.5">
        <div class="sanctuary-portrait-box rq-portrait-stage svg-box shrink-0 sprite-idle rounded-2xl shadow-lg" data-element="${c.element}" data-rarity="${c.rarity.toLowerCase()}">
          ${renderCreatureSVG(id, owned.stars, { bare: true })}
          <span class="rq-shrine-arch-frame" aria-hidden="true"></span>
        </div>
        <div class="flex-1 min-w-0 space-y-1.5">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${rStyle.badge} ${c.rarity === RARITY.MYTHIC || c.rarity === RARITY.RARE ? 'ui-sheen ui-sheen-slow' : ''}">${c.rarity}</span>
            <span class="sanctuary-role-pill rq-well-pill px-2 py-0.5 rounded-md text-[10px] font-bold text-amber-100 inline-flex items-center gap-1">${renderElementIcon(c.element, 'rq-icon-xs')} ${c.role}</span>
            <span class="text-xs font-extrabold text-amber-300 tabular-nums">PWR ${fmtNum(power)}</span>
          </div>
          <div class="flex items-center justify-between gap-2 text-xs font-bold text-amber-100">
            <span>Lv <span class="text-amber-300">${owned.level}</span>/${levelCap} <span class="sanctuary-star-track" aria-label="${owned.stars} of 5 stars"><span class="sanctuary-star-filled">${'★'.repeat(owned.stars)}</span><span class="sanctuary-star-empty">${'★'.repeat(5 - owned.stars)}</span></span></span>
            <button data-role="quick-assign" class="px-2.5 py-1 rounded-lg text-[11px] font-extrabold ${
              inSlot !== -1
                ? 'bg-rose-500/20 border border-rose-400/45 text-rose-200 hover:bg-rose-500/30'
                : 'bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 hover:bg-emerald-500/30'
            } transition">
              ${inSlot !== -1 ? `Remove (${inSlot < 3 ? `F${inSlot + 1}` : `B${inSlot - 2}`})` : 'Quick Deploy'}
            </button>
          </div>

          <div class="sanctuary-stat-grid grid grid-cols-3 gap-1.5 text-[11px] pt-0.5 tabular-nums">
            <div data-explain="stat_hp" role="button" tabindex="0" aria-haspopup="dialog" title="Health (Tap to explain)" class="sanctuary-stat-tablet is-explain-trigger"><span class="sanctuary-stat-label">${renderUiIcon('stat_hp', 'rq-icon-xs rq-icon-brass')}HP</span><b class="text-emerald-300 shrink-0">${fmtNum(stats.hp)}</b></div>
            <div data-explain="stat_atk" role="button" tabindex="0" aria-haspopup="dialog" title="Attack (Tap to explain)" class="sanctuary-stat-tablet is-explain-trigger"><span class="sanctuary-stat-label">${renderUiIcon('stat_atk', 'rq-icon-xs rq-icon-brass')}ATK</span><b class="text-rose-300 shrink-0">${fmtNum(stats.atk)}</b></div>
            <div data-explain="stat_def" role="button" tabindex="0" aria-haspopup="dialog" title="Defense (Tap to explain)" class="sanctuary-stat-tablet is-explain-trigger"><span class="sanctuary-stat-label">${renderUiIcon('stat_def', 'rq-icon-xs rq-icon-brass')}DEF</span><b class="text-sky-300 shrink-0">${fmtNum(stats.def)}</b></div>
            <div data-explain="stat_spd" role="button" tabindex="0" aria-haspopup="dialog" title="Speed (Tap to explain)" class="sanctuary-stat-tablet is-explain-trigger"><span class="sanctuary-stat-label">${renderUiIcon('stat_spd', 'rq-icon-xs rq-icon-brass')}SPD</span><b class="text-amber-200 shrink-0">${stats.spd}</b></div>
            <div data-explain="stat_crt" role="button" tabindex="0" aria-haspopup="dialog" title="Crit Rate (Tap to explain)" class="sanctuary-stat-tablet is-explain-trigger"><span class="sanctuary-stat-label">${renderUiIcon('stat_crt', 'rq-icon-xs rq-icon-brass')}CRT</span><b class="text-yellow-300 shrink-0">${Math.round(stats.critRate * 100)}%</b></div>
            <div data-explain="stat_cdm" role="button" tabindex="0" aria-haspopup="dialog" title="Crit Damage (Tap to explain)" class="sanctuary-stat-tablet is-explain-trigger"><span class="sanctuary-stat-label">${renderUiIcon('stat_cdm', 'rq-icon-xs rq-icon-brass')}CDM</span><b class="text-orange-300 shrink-0">${Math.round(stats.critDmg * 100)}%</b></div>
          </div>
        </div>
      </div>

      <div class="rq-dragon-divider" aria-hidden="true"></div>
      ${tabsHTML}

      ${showRelics ? renderRelicSectionHTML(id) : ''}

      ${showUpgrade ? `
        <div class="rq-well-recessed rounded-xl p-3 space-y-2">
          <div class="flex items-center justify-between gap-1.5 text-xs font-bold flex-wrap">
            <div class="flex items-center gap-1.5">
              <span class="text-amber-100">Level Up</span>
              ${Object.keys(economy.state.roster).length >= 2 ? `
                <button data-role="swap-toggle" class="rq-tab-forged px-2 py-0.5 rounded-md text-[10px] font-extrabold transition ${
                  AppState.swappingCultivation ? 'is-active' : ''
                }" title="1-Tap Cultivation Swap: exchange Level &amp; equipped Relics with another guardian">
                  ⇄ Swap
                </button>
              ` : ''}
              ${resetPreview.canReset ? `
                <button data-role="reset-toggle" class="rq-tab-forged px-2 py-0.5 rounded-md text-[10px] font-extrabold transition ${
                  AppState.confirmingUnitReset ? 'is-active' : ''
                }" title="Reset to Lv. 1 and refund 100% Gold &amp; XP">
                  ↺ Reset
                </button>
              ` : ''}
            </div>
            <span class="text-[11px] text-amber-100/65 shrink-0">${owned.level >= levelCap ? 'Ascend ★ to raise cap' : `Next: ${renderUiIcon('gold', 'rq-icon-xs text-amber-300')}${fmtNum(lvCost1.gold)} ${renderUiIcon('xp', 'rq-icon-xs text-emerald-300')}${fmtNum(lvCost1.xp)}`}</span>
          </div>
          ${AppState.swappingCultivation ? (() => {
            const candidates = Object.keys(economy.state.roster)
              .filter((otherId) => otherId !== id)
              .map((otherId) => ({
                id: otherId,
                tpl: CREATURE_MAP[otherId],
                owned: economy.state.roster[otherId],
                relicCount: Object.values(economy.getEquippedRelics(otherId)).filter(Boolean).length,
              }))
              .sort((a, b) => b.owned.level - a.owned.level || b.relicCount - a.relicCount);
            return `
              <div class="sanctuary-subdrawer rq-panel-basalt rounded-xl p-2.5 space-y-1.5">
                <div class="flex items-center justify-between text-[11px] font-extrabold text-amber-200">
                  <span>⇄ Swap Level &amp; Relics with ${c.name} (Lv.${owned.level})</span>
                  <button data-role="swap-close" class="rq-btn-bronze px-1.5 py-0.5 rounded text-[10px] text-amber-200 hover:text-white">✕</button>
                </div>
                <div class="space-y-1 max-h-36 overflow-y-auto scroll-area pr-0.5">
                  ${candidates.map((cand) => {
                    return `
                      <button data-swap-target="${cand.id}" class="btn-cultivation-swap relic-inv-row w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left transition">
                        <span class="text-xs font-bold text-amber-50 truncate inline-flex items-center gap-1">${renderElementIcon(cand.tpl.element, 'rq-icon-xs')} ${cand.tpl.name} <span class="text-amber-300">Lv.${cand.owned.level}</span></span>
                        <span class="text-[10px] font-bold text-amber-100/65 shrink-0">${cand.relicCount} Relics • <b class="text-amber-300">Swap →</b></span>
                      </button>
                    `;
                  }).join('')}
                </div>
              </div>
            `;
          })() : ''}
          ${AppState.confirmingUnitReset && resetPreview.canReset ? `
            <div class="sanctuary-subdrawer rq-panel-basalt rounded-xl p-2.5 space-y-2">
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-extrabold text-amber-200">Reset ${c.name} (Lv.${owned.level} → Lv.1)?</span>
                <span class="px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
                  resetPreview.isFree
                    ? 'bg-emerald-500/20 border border-emerald-400/45 text-emerald-300'
                    : 'bg-sky-500/20 border border-sky-400/45 text-sky-200'
                }">${resetPreview.isFree ? 'FREE (≤ Lv.20)' : `${renderUiIcon('gem', 'rq-icon-xs')} ${resetPreview.gemCost} Gems`}</span>
              </div>
              <div class="rq-well-recessed flex items-center justify-between text-[11px] rounded-lg px-2.5 py-1.5">
                <span class="text-amber-100/70 font-semibold">100% Refund:</span>
                <span class="font-extrabold space-x-2">
                  <span class="text-amber-300">+${renderUiIcon('gold', 'rq-icon-xs')} ${fmtNum(resetPreview.refundGold)}</span>
                  <span class="text-emerald-300">+${renderUiIcon('xp', 'rq-icon-xs')} ${fmtNum(resetPreview.refundXp)}</span>
                </span>
              </div>
              <div class="grid grid-cols-2 gap-1.5">
                <button data-role="reset-cancel" class="rq-btn-bronze py-1.5 rounded-lg text-xs font-bold">Cancel</button>
                <button data-role="reset-confirm" class="py-1.5 rounded-lg text-xs font-extrabold transition ${
                  resetPreview.canAfford ? 'btn-gold' : 'rq-btn-disabled'
                }" ${resetPreview.canAfford ? '' : 'disabled'}>
                  ${resetPreview.isFree ? 'Confirm Free Reset' : `Confirm (${renderUiIcon('gem', 'rq-icon-xs')} ${resetPreview.gemCost})`}
                </button>
              </div>
            </div>
          ` : ''}
          <div class="grid grid-cols-2 gap-2">
            <button data-role="lv1" class="py-2 rounded-xl text-xs font-extrabold ${canLv1 ? 'rq-btn-bronze' : 'rq-btn-disabled'}" ${canLv1 ? '' : 'disabled'}>
              Level Up +1
            </button>
            <button data-role="lv5" class="py-2 rounded-xl text-xs font-extrabold ${canLv5 ? 'btn-gold' : 'rq-btn-disabled'}" ${canLv5 ? '' : 'disabled'}>
              Level Up +${steps5 || 5}
            </button>
          </div>
        </div>

        <div class="rq-well-recessed rounded-xl p-3 space-y-2">
          <div class="flex items-center justify-between text-xs font-bold">
            <span class="text-amber-200">Star Ascension (${owned.stars}★ → ${Math.min(5, owned.stars + 1)}★)</span>
            <span class="text-xs text-amber-300 font-extrabold tabular-nums">${starCost ? `${shards} / ${starCost} Shards` : 'MAX ★'}</span>
          </div>
          <div class="sanctuary-ascension-track w-full h-2 rounded-full overflow-hidden">
            <div class="sanctuary-ascension-fill h-full transition-all" style="width: ${starCost ? Math.min(100, (shards / starCost) * 100) : 100}%"></div>
          </div>
          ${starCost && (economy.state.universalShards || 0) > 0 ? (() => {
            const uShards = economy.state.universalShards || 0;
            const needed = Math.max(0, starCost - shards);
            const fillAmt = Math.min(uShards, needed > 0 ? needed : uShards);
            return `
              <div class="flex items-center justify-between gap-1.5 rounded-lg bg-amber-500/10 border border-amber-400/35 px-2.5 py-1.5 text-[11px]">
                <span class="text-amber-200 font-bold truncate inline-flex items-center gap-1">${renderUiIcon('shard', 'rq-icon-xs text-amber-300')} Universal: <b>${uShards}</b></span>
                <div class="flex items-center gap-1 shrink-0">
                  <button data-conv-univ="1" class="btn-conv-univ rq-btn-bronze px-2 py-0.5 rounded font-extrabold">+1</button>
                  ${uShards >= 5 ? '<button data-conv-univ="5" class="btn-conv-univ rq-btn-bronze px-2 py-0.5 rounded font-extrabold">+5</button>' : ''}
                  ${fillAmt > 1 ? `<button data-conv-univ="${fillAmt}" class="btn-conv-univ btn-gold px-2 py-0.5 rounded font-extrabold">+${fillAmt}</button>` : ''}
                </div>
              </div>
            `;
          })() : ''}
          <button data-role="starup" class="w-full py-2 rounded-xl text-xs font-extrabold ${
            canStar ? 'rq-btn-forged-gold btn-cta-sheen' : 'rq-btn-disabled'
          }" ${canStar ? '' : 'disabled'}>
            ${starCost ? (canStar ? `★ Ascend to ${owned.stars + 1}★ (+${nextStarGainPct}% Stats & +15 Cap)` : `Need ${starCost - shards} More Shards`) : '★ Maximum Ascension Reached'}
          </button>
        </div>
      ` : ''}

      ${showOverview ? `
        <div class="space-y-2 text-xs">
          ${c.apexTrait ? `
            <div class="sanctuary-skill-card is-apex rounded-xl p-2.5">
              <div class="flex items-center justify-between gap-2">
                <span class="font-extrabold text-amber-200 inline-flex items-center gap-1">${renderUiIcon('crown', 'rq-icon-xs text-amber-300')} Apex Interrupt • ${c.apexTrait.name}</span>
                <span class="px-1.5 py-0.2 rounded bg-amber-400 text-[#1c1104] text-[9px] font-black">INNATE</span>
              </div>
              <p class="text-amber-100/85 text-[11px] mt-0.5 leading-snug">${c.apexTrait.description}</p>
            </div>
          ` : ''}
          <div class="sanctuary-skill-card is-basic rounded-xl p-2.5">
            <div class="font-extrabold text-amber-100 inline-flex items-center gap-1.5">${renderUiIcon('swords', 'rq-icon-xs rq-icon-brass')} Basic • ${c.basicAttack.name}</div>
            <p class="text-amber-100/75 text-[11px] mt-0.5 leading-snug">${c.basicAttack.description}</p>
          </div>
          <div class="sanctuary-skill-card is-ultimate rounded-xl p-2.5">
            <div class="font-extrabold text-amber-300 inline-flex items-center gap-1.5">${renderUiIcon('star', 'rq-icon-xs text-amber-300')} Ultimate • ${owned.stars >= 5 && CREATURE_AWAKENINGS?.[id]?.awakened5?.name ? CREATURE_AWAKENINGS[id].awakened5.name : c.ultimate.name} (${c.ultimate.energyCost ?? RAGE_CONFIG.MAX} Rage)</div>
            <p class="text-amber-100/75 text-[11px] mt-0.5 leading-snug">${c.ultimate.description}</p>
          </div>
          ${(CREATURE_AWAKENINGS?.[id]?.passive3 || CREATURE_AWAKENINGS?.[id]?.awakened5 || (DUO_PACTS || []).some((p) => p.members.includes(id))) ? `
            <button type="button" class="sanctuary-more-toggle rq-btn-bronze w-full px-2.5 py-1.5 rounded-lg text-[10.5px] font-extrabold text-amber-200 flex items-center justify-between gap-2" aria-expanded="${AppState.sanctuaryMoreExpanded ? 'true' : 'false'}">
              <span>Passives, Awakening &amp; Aether Pact</span>
              <span class="sanctuary-more-caret">${AppState.sanctuaryMoreExpanded ? 'Hide ▴' : 'Details ▾'}</span>
            </button>
          ` : ''}
          <div class="sanctuary-secondary-skills space-y-2 ${AppState.sanctuaryMoreExpanded ? 'is-expanded' : ''}">
          ${CREATURE_AWAKENINGS?.[id]?.passive3 ? `
            <div class="sanctuary-skill-card is-passive rounded-xl p-2.5 ${owned.stars >= 3 ? 'is-unlocked' : 'is-locked opacity-75'}">
              <div class="flex items-center justify-between gap-2">
                <span class="font-extrabold inline-flex items-center gap-1.5 ${owned.stars >= 3 ? 'text-emerald-300' : 'text-amber-100/60'}">${renderUiIcon('autobest', 'rq-icon-xs')} 3★ Passive • ${CREATURE_AWAKENINGS[id].passive3.name}</span>
                <span class="px-1.5 py-0.2 rounded text-[9px] font-extrabold inline-flex items-center gap-0.5 ${owned.stars >= 3 ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40' : 'rq-well-pill text-amber-100/60'}">${owned.stars >= 3 ? 'ACTIVE' : `${renderUiIcon('lock', 'rq-icon-xs')} 3★`}</span>
              </div>
              <p class="text-amber-100/75 text-[11px] mt-0.5 leading-snug">${CREATURE_AWAKENINGS[id].passive3.description}</p>
            </div>
          ` : ''}
          ${CREATURE_AWAKENINGS?.[id]?.awakened5 ? `
            <div class="sanctuary-skill-card is-awakened rounded-xl p-2.5 ${owned.stars >= 5 ? 'is-unlocked awakened-5star-aura' : 'is-locked opacity-75'}">
              <div class="flex items-center justify-between gap-2">
                <span class="font-extrabold inline-flex items-center gap-1.5 ${owned.stars >= 5 ? 'text-amber-200' : 'text-amber-100/60'}">${renderUiIcon('crown', 'rq-icon-xs')} 5★ Awakened • ${CREATURE_AWAKENINGS[id].awakened5.name}</span>
                <span class="px-1.5 py-0.2 rounded text-[9px] font-extrabold inline-flex items-center gap-0.5 ${owned.stars >= 5 ? 'bg-amber-400/25 text-amber-200 border border-amber-300/50' : 'rq-well-pill text-amber-100/60'}">${owned.stars >= 5 ? 'AWAKENED' : `${renderUiIcon('lock', 'rq-icon-xs')} 5★`}</span>
              </div>
              <p class="text-amber-100/75 text-[11px] mt-0.5 leading-snug">${CREATURE_AWAKENINGS[id].awakened5.description}</p>
            </div>
          ` : ''}
          ${(() => {
            const pact = (DUO_PACTS || []).find((p) => p.members.includes(id));
            if (!pact) return '';
            const partnerId = pact.members.find((m) => m !== id);
            const partner = CREATURE_MAP[partnerId];
            const formSet = new Set((economy.state.formation || []).filter(Boolean));
            const isActive = pact.members.every((m) => formSet.has(m));
            const partnerOwned = economy.state.roster?.[partnerId] || null;
            const partnerDeployed = formSet.has(partnerId);
            return `
              <div class="pact-inspector-card rounded-xl p-2.5 border ${isActive ? 'is-active' : ''}">
                <div class="flex items-start gap-2.5">
                  <div class="sanctuary-pact-portrait rq-portrait-stage relative w-11 h-11 rounded-lg overflow-hidden shrink-0 border ${partnerOwned ? 'border-amber-400/60' : 'border-stone-700/80 grayscale opacity-70'}" data-element="${partner?.element || 'light'}">
                    ${partner ? renderCreatureSVG(partnerId, partnerOwned?.stars || (partner.isApex ? 5 : 1), { bare: true }) : ''}
                    ${partnerDeployed ? '<span class="absolute top-0.5 right-0.5 z-10 w-2 h-2 rounded-full bg-emerald-400 ring-1 ring-[#0d0c0b]" title="Deployed in Squad"></span>' : ''}
                  </div>
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center justify-between gap-1.5 flex-wrap">
                      <span class="inline-flex items-center gap-1 font-extrabold ${isActive ? 'text-amber-200' : 'text-amber-300/90'}">
                        <img src="assets/ui/crest_aether_pact.webp" alt="" draggable="false" class="codex-pact-mini-crest" onerror="this.style.display='none'" />
                        <span>${pact.name}</span>
                        ${pact.isApexPact ? '<span class="px-1 py-0.2 rounded bg-amber-400/20 border border-amber-300/55 text-[8px] font-black text-amber-200 uppercase">APEX</span>' : ''}
                      </span>
                      <span class="px-1.5 py-0.2 rounded text-[8.5px] font-extrabold ${
                        isActive
                          ? 'bg-amber-400/25 text-amber-100 border border-amber-300/60'
                          : partnerOwned
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/35'
                            : 'rq-well-pill text-amber-100/60'
                      }">${isActive ? '✦ ACTIVE' : partnerOwned ? `Pair w/ ${partner?.name || 'Partner'}` : `Needs ${partner?.name || 'Partner'}`}</span>
                    </div>
                    <p class="text-amber-100/75 text-[10.5px] mt-0.5 leading-snug">${pact.description}</p>
                    <div class="flex items-center justify-between gap-2 mt-1.5">
                      ${partnerOwned ? `
                        <button type="button" data-pact-jump="${partnerId}" class="btn-pact-jump-partner rq-btn-bronze px-2 py-0.5 rounded-md text-[9.5px] font-extrabold text-amber-200">
                          Inspect ${partner?.name || 'Partner'} →
                        </button>
                      ` : `
                        <span class="text-[9.5px] font-bold text-amber-100/60 inline-flex items-center gap-1">${partner?.isApex ? `${renderUiIcon('crown', 'rq-icon-xs text-amber-300')} Featured on Apex Banner` : `${renderUiIcon('xp', 'rq-icon-xs text-amber-300')} Obtain via Summon`}</span>
                      `}
                      <button type="button" class="btn-open-codex-pacts rq-btn-bronze px-2 py-0.5 rounded-md text-[9px] font-bold text-amber-100/85 inline-flex items-center gap-1">
                        ${renderUiIcon('codex', 'rq-icon-xs text-amber-300')} All ${(DUO_PACTS || []).length} Pacts
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            `;
          })()}
          </div>
        </div>
      ` : ''}
    `;

    // Wire progressive-disclosure sub-tabs
    containerEl.querySelectorAll('.btn-sq-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        SoundFX.playUiTab();
        AppState.squadInspectorTab = btn.dataset.sqTab || 'overview';
        onRefresh();
      });
    });

    containerEl.querySelector('.sanctuary-more-toggle')?.addEventListener('click', (ev) => {
      SoundFX.playUiTab();
      AppState.sanctuaryMoreExpanded = !AppState.sanctuaryMoreExpanded;
      const wrap = containerEl.querySelector('.sanctuary-secondary-skills');
      wrap?.classList.toggle('is-expanded', AppState.sanctuaryMoreExpanded);
      ev.currentTarget.setAttribute('aria-expanded', AppState.sanctuaryMoreExpanded ? 'true' : 'false');
      const caret = ev.currentTarget.querySelector('.sanctuary-more-caret');
      if (caret) caret.textContent = AppState.sanctuaryMoreExpanded ? 'Hide ▴' : 'Details ▾';
    });

    // Wire Aether Pact partner jump & Codex Pact gallery shortcut
    containerEl.querySelectorAll('.btn-pact-jump-partner').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.dataset.pactJump;
        if (!targetId || !economy.state.roster[targetId]) return;
        SoundFX.playUiLatch();
        AppState.inspectingCreatureId = targetId;
        AppState.selectedRelicSlot = null;
        AppState.swappingCultivation = false;
        AppState.confirmingUnitReset = false;
        if ($('creature-modal') && !$('creature-modal').classList.contains('hidden')) {
          renderCreatureModal();
        } else {
          renderSquadScreen();
        }
      });
    });

    containerEl.querySelectorAll('.btn-open-codex-pacts').forEach((btn) => {
      btn.addEventListener('click', () => {
        SoundFX.playUiTab();
        ModesUI?.openCodexModal(getModesUiContext(), { tab: 'pacts' });
      });
    });

    // Wire Relic Slot Picker, Equip/Swap, Unequip & Enhance
    containerEl.querySelectorAll('.relic-slot-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        SoundFX.playUiLatch();
        const slotId = btn.dataset.relicSlot;
        AppState.selectedRelicSlot = AppState.selectedRelicSlot === slotId ? null : slotId;
        onRefresh();
      });
    });

    containerEl.querySelector('#btn-close-relic-picker')?.addEventListener('click', () => {
      SoundFX.playUiClose();
      AppState.selectedRelicSlot = null;
      onRefresh();
    });

    containerEl.querySelectorAll('.btn-relic-equip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uid = btn.dataset.equipUid;
        const relic = economy.getRelicByUid(uid);
        const res = economy.equipRelic(id, uid);
        if (res.ok && relic) {
          SoundFX.levelUp();
          showToast(`Equipped ${getRelicName(relic.setId, relic.slot)} +${relic.level} on ${c.name}!`, 'success');
          syncIdleBattlePreviewIfMounted();
          onRefresh();
        }
      });
    });

    containerEl.querySelectorAll('.btn-relic-unequip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slotId = btn.dataset.unequipSlot;
        const res = economy.unequipRelic(id, slotId);
        if (res.ok) {
          SoundFX.click();
          showToast(`Unequipped ${RELIC_SLOTS[slotId].name} relic.`, 'info');
          syncIdleBattlePreviewIfMounted();
          onRefresh();
        }
      });
    });

    containerEl.querySelectorAll('.btn-relic-enhance').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uid = btn.dataset.enhanceUid;
        const res = economy.enhanceRelic(uid);
        if (res.ok) {
          SoundFX.levelUp();
          showToast(`${getRelicName(res.relic.setId, res.relic.slot)} enhanced to +${res.newLevel}!`, 'success');
          syncIdleBattlePreviewIfMounted();
          onRefresh();
        } else if (res.error === 'INSUFFICIENT_GOLD') {
          showToast(`Need ${fmtNum(res.required)} Gold to enhance!`, 'warn');
        }
      });
    });

    containerEl.querySelector('#btn-relic-forge-open')?.addEventListener('click', (ev) => {
      const unlocks = economy.getModeUnlocks ? economy.getModeUnlocks() : { forge: true };
      if (!unlocks.forge) {
        SoundFX.playUiLatch();
        showModeLockedPopover('forge', ev.currentTarget);
        return;
      }
      SoundFX.click();
      ModesUI?.openRelicForgeModal(getModesUiContext(), {
        onForged: () => {
          onRefresh();
          renderUtilityDrawerSummary();
        },
      });
    });

    containerEl.querySelector('#btn-relic-auto-equip')?.addEventListener('click', () => {
      const res = economy.autoEquipBestRelics(id);
      if (res.ok) {
        if (res.changedSlots > 0) {
          SoundFX.levelUp();
          showToast(`Auto-equipped ${res.changedSlots} best relic${res.changedSlots > 1 ? 's' : ''} on ${c.name}!`, 'success');
          syncIdleBattlePreviewIfMounted();
          onRefresh();
        } else {
          SoundFX.click();
          showToast(`${c.name} already wears the strongest available relics!`, 'info');
        }
      }
    });

    containerEl.querySelector('#btn-relic-salvage-rares')?.addEventListener('click', () => {
      const res = economy.salvageUnusedRares();
      if (res.ok) {
        SoundFX.levelUp();
        showToast(`Salvaged ${res.count} Rare +0 for +${fmtNum(res.dustEarned)} Dust & +${fmtNum(res.goldEarned)} Gold!`, 'success');
        onRefresh();
      } else {
        SoundFX.click();
        showToast('No unequipped Rare +0 relics to salvage.', 'info');
      }
    });

    containerEl.querySelector('#btn-relic-salvage-epics')?.addEventListener('click', () => {
      const res = typeof economy.salvageUnusedEpics === 'function' ? economy.salvageUnusedEpics() : { ok: false };
      if (res.ok) {
        SoundFX.levelUp();
        showToast(`Salvaged ${res.count} Epic +0 for +${fmtNum(res.dustEarned)} Dust & +${fmtNum(res.goldEarned)} Gold!`, 'success');
        onRefresh();
      } else {
        SoundFX.click();
        showToast('No unlocked unequipped Epic +0 relics to salvage.', 'info');
      }
    });

    containerEl.querySelectorAll('.btn-relic-lock').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const uid = btn.dataset.lockUid;
        const res = economy.toggleRelicLock(uid);
        if (res.ok) {
          SoundFX.click();
          showToast(res.locked ? 'Relic locked (salvage protected).' : 'Relic unlocked.', 'info');
          onRefresh();
        }
      });
    });

    containerEl.querySelectorAll('.btn-relic-preset-apply').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.relicPresetApply;
        const res = economy.applyRelicPreset(pid, id);
        if (res.ok) {
          SoundFX.levelUp();
          showToast(`Equipped ${res.preset.name} (${res.equippedCount} relics) on ${c.name}!`, 'success');
          syncIdleBattlePreviewIfMounted();
          onRefresh();
        } else if (res.error === 'PRESET_EMPTY') {
          const saveRes = economy.saveRelicPreset(pid, id);
          if (saveRes.ok) {
            SoundFX.levelUp();
            showToast(`Saved ${c.name}'s ${saveRes.filledCount} equipped relic(s) to ${pid.replace('_', ' ')}!`, 'success');
            onRefresh();
          } else {
            showToast(`Equip at least 1 relic on ${c.name} first to save a loadout.`, 'warn');
          }
        }
      });
    });

    containerEl.querySelectorAll('.btn-relic-preset-save').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const pid = btn.dataset.relicPresetSave;
        const res = economy.saveRelicPreset(pid, id);
        if (res.ok) {
          SoundFX.levelUp();
          showToast(`Saved ${res.filledCount} relic(s) to Loadout!`, 'success');
          onRefresh();
        } else {
          showToast(`Equip at least 1 relic on ${c.name} first to save a loadout.`, 'warn');
        }
      });
    });

    containerEl.querySelectorAll('.btn-relic-salvage').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uid = btn.dataset.salvageUid;
        const res = economy.salvageRelic(uid);
        if (res.ok && res.relic) {
          SoundFX.click();
          showToast(`Salvaged ${getRelicName(res.relic.setId, res.relic.slot)} +${res.relic.level} for +${fmtNum(res.dustEarned)} Dust & +${fmtNum(res.goldEarned)} Gold!`, 'success');
          onRefresh();
        } else if (res.error === 'RELIC_LOCKED') {
          SoundFX.click();
          showToast('Unlock this relic before salvaging.', 'warn');
        }
      });
    });

    containerEl.querySelector('[data-role="lv1"]')?.addEventListener('click', () => {
      const res = economy.levelUpCreature(id, 1);
      if (res.ok) {
        SoundFX.levelUp();
        showToast(`${c.name} reached Level ${res.newLevel}!`, 'success');
        syncIdleBattlePreviewIfMounted();
        onRefresh();
      } else {
        showToast(res.error === 'INSUFFICIENT_GOLD' ? 'Not enough Gold!' : res.error === 'INSUFFICIENT_XP' ? 'Not enough XP!' : 'Level cap reached!', 'warn');
      }
    });

    containerEl.querySelector('[data-role="lv5"]')?.addEventListener('click', () => {
      const res = economy.levelUpCreature(id, 5);
      if (res.ok) {
        SoundFX.levelUp();
        showToast(`${c.name} surged to Level ${res.newLevel}!`, 'success');
        syncIdleBattlePreviewIfMounted();
        onRefresh();
      } else {
        showToast('Not enough resources for +5 levels.', 'warn');
      }
    });

    containerEl.querySelector('[data-role="swap-toggle"]')?.addEventListener('click', () => {
      SoundFX.click();
      AppState.swappingCultivation = !AppState.swappingCultivation;
      if (AppState.swappingCultivation) AppState.confirmingUnitReset = false;
      onRefresh();
    });

    containerEl.querySelector('[data-role="swap-close"]')?.addEventListener('click', () => {
      SoundFX.click();
      AppState.swappingCultivation = false;
      onRefresh();
    });

    containerEl.querySelectorAll('.btn-cultivation-swap').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.dataset.swapTarget;
        const targetTpl = CREATURE_MAP[targetId];
        const res = economy.swapCreatureProgression(id, targetId);
        if (res.ok) {
          SoundFX.victory();
          AppState.swappingCultivation = false;
          const overflowNote = (res.overflowGold > 0 || res.overflowXp > 0)
            ? ` (Cap overflow refunded: +${fmtNum(res.overflowGold)} Gold, +${fmtNum(res.overflowXp)} XP)`
            : '';
          showToast(`⇄ Swapped Level & Relics between ${c.name} (Lv.${res.levelA}) & ${targetTpl?.name} (Lv.${res.levelB})!${overflowNote}`, 'success');
          syncIdleBattlePreviewIfMounted();
          onRefresh();
        }
      });
    });

    containerEl.querySelector('[data-role="reset-toggle"]')?.addEventListener('click', () => {
      SoundFX.click();
      AppState.confirmingUnitReset = !AppState.confirmingUnitReset;
      if (AppState.confirmingUnitReset) AppState.swappingCultivation = false;
      onRefresh();
    });

    containerEl.querySelector('[data-role="reset-cancel"]')?.addEventListener('click', () => {
      SoundFX.click();
      AppState.confirmingUnitReset = false;
      onRefresh();
    });

    containerEl.querySelector('[data-role="reset-confirm"]')?.addEventListener('click', () => {
      const res = economy.resetCreatureLevel(id);
      if (res.ok) {
        SoundFX.levelUp();
        AppState.confirmingUnitReset = false;
        showToast(`↺ ${c.name} reset to Lv.1! Refunded +${fmtNum(res.refundGold)} Gold & +${fmtNum(res.refundXp)} XP`, 'success');
        syncIdleBattlePreviewIfMounted();
        onRefresh();
      } else if (res.error === 'INSUFFICIENT_GEMS') {
        showToast(`Need ${res.required} Gems to reset above Lv.${ECONOMY_CONFIG.UNIT_RESET_FREE_MAX_LEVEL}!`, 'warn');
      }
    });

    containerEl.querySelectorAll('.btn-conv-univ').forEach((btn) => {
      btn.addEventListener('click', () => {
        const amt = Number(btn.dataset.convUniv) || 1;
        const res = economy.convertUniversalShards(id, amt);
        if (res.ok) {
          SoundFX.levelUp();
          showToast(`Converted +${res.converted} Universal Shards into ${c.name} Shards!`, 'success');
          onRefresh();
        }
      });
    });

    containerEl.querySelector('[data-role="starup"]')?.addEventListener('click', () => {
      const prevStars = owned.stars;
      const beforeStats = economy.getCreatureStats(id);
      const beforePower = economy.getCreaturePower(id);
      const res = economy.starUpCreature(id);
      if (res.ok) {
        const afterStats = economy.getCreatureStats(id);
        const afterPower = economy.getCreaturePower(id);
        SoundFX.ascend();
        showToast(`★ ${c.name} ascended to ${res.newStars}★!`, 'success');
        syncIdleBattlePreviewIfMounted();
        onRefresh();
        ModesUI?.openAscensionModal(getModesUiContext(), {
          creature: c,
          prevStars,
          newStars: res.newStars,
          beforeStats,
          afterStats,
          beforePower,
          afterPower,
        });
      } else {
        showToast('Not enough shards to ascend!', 'warn');
      }
    });

    containerEl.querySelector('[data-role="quick-assign"]')?.addEventListener('click', () => {
      SoundFX.click();
      if (inSlot !== -1) {
        economy.assignFormationSlot(inSlot, null);
        showToast(`Removed ${c.name} from Slot ${inSlot + 1}.`, 'info');
      } else {
        const preferredOrder = c.role === 'Tank' ? [0, 1, 2, 3, 4, 5] : [3, 4, 5, 0, 1, 2];
        const emptySlot = preferredOrder.find((idx) => economy.state.formation[idx] === null);
        if (emptySlot === undefined) {
          showToast('Formation is full! Click a slot on the left to swap.', 'warn');
          return;
        }
        economy.assignFormationSlot(emptySlot, id);
        showToast(`Deployed ${c.name} to Slot ${emptySlot + 1}!`, 'success');
      }
      syncIdleBattlePreviewIfMounted();
      onRefresh();
    });
  }

  function closeCreatureModal() {
    AppState.inspectingCreatureId = null;
    AppState.selectedRelicSlot = null;
    AppState.confirmingUnitReset = false;
    AppState.swappingCultivation = false;
    $('creature-modal').classList.add('hidden');
  }

  // ========================================================================
  // SUMMON SCREEN & ANIMATED 10X REVEAL MODAL
  // ========================================================================

  function closeMythicSelectorModal() {
    $('mythic-selector-modal')?.classList.add('hidden');
  }

  function openMythicSelectorModal(milestoneId = 'm120') {
    const modal = $('mythic-selector-modal');
    const body = $('mythic-selector-modal-body');
    if (!modal || !body) return;

    const mythics = CREATURES.filter((c) => c.rarity === RARITY.MYTHIC);
    body.innerHTML = `
      <p class="text-[11px] text-slate-300 leading-snug">
        Choose any <b>Mythic Guardian</b> below. Unowned guardians join your roster immediately; owned Mythics grant <b>+50 Shards</b> (or <b>+50 Universal Shards</b> if already 5★).
      </p>
      <div class="grid grid-cols-1 gap-2">
        ${mythics.map((m) => {
          const el = ELEMENTS[m.element] || ELEMENTS.light;
          const owned = economy.state.roster[m.id];
          const statusBadge = !owned
            ? '<span class="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-[9px] font-extrabold">NEW GUARDIAN</span>'
            : owned.stars >= ECONOMY_CONFIG.MAX_STARS
              ? '<span class="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[9px] font-extrabold">+50 Univ. Shards</span>'
              : `<span class="px-1.5 py-0.5 rounded bg-purple-500/20 border border-purple-400/50 text-purple-200 text-[9px] font-extrabold">Owned ${owned.stars}★ • +50 Shards</span>`;
          return `
            <button type="button" data-select-mythic="${m.id}" class="btn-pick-mythic-selector mythic-selector-row w-full text-left rounded-2xl p-2.5 transition flex items-center gap-2.5 shadow">
              <div class="rq-portrait-stage mythic-selector-portrait svg-box w-12 h-12 rounded-xl overflow-hidden shrink-0" data-element="${m.element}">${renderCreatureSVG(m.id, 5, { bare: true })}</div>
              <div class="min-w-0 flex-1 space-y-0.5">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="text-xs font-extrabold text-amber-200 inline-flex items-center gap-1">${renderElementIcon(m.element, 'rq-icon-xs')} ${m.name}</span>
                  <span class="text-[9px] font-bold text-amber-100/60">${m.role}</span>
                </div>
                <div class="text-[10px] text-slate-300 truncate">${m.ultimate?.name || 'Ultimate'}: ${m.ultimate?.description || ''}</div>
                <div class="pt-0.5">${statusBadge}</div>
              </div>
              <span class="px-2.5 py-1.5 rounded-xl btn-gold text-[10px] font-extrabold shrink-0">Pick</span>
            </button>
          `;
        }).join('')}
      </div>
    `;

    body.querySelectorAll('.btn-pick-mythic-selector').forEach((btn) => {
      btn.addEventListener('click', () => {
        const chosenId = btn.dataset.selectMythic;
        const res = economy.claimPullMilestone(milestoneId, chosenId);
        if (res.ok) {
          SoundFX.playUiChime();
          closeMythicSelectorModal();
          const detail = res.shardsGranted > 0
            ? (res.convertedToUniversal ? `+${res.shardsGranted} Universal Shards` : `+${res.shardsGranted} ${res.selectedGuardian.name} Shards`)
            : `Recruited ${res.selectedGuardian.name}!`;
          showToast(`Mythic Selector claimed: ${detail}`, 'success');
          renderSummonScreen();
          renderSquadScreen();
        }
      });
    });

    modal.classList.remove('hidden');
  }

  function renderPullMilestonesTrack() {
    const container = $('summon-pull-milestones');
    if (!container) return;
    const ms = economy.getPullMilestonesStatus();
    const nextHint = ms.nextMilestone
      ? `${ms.nextMilestone.pullsRequired - ms.totalPulls} pulls to ${ms.nextMilestone.label}`
      : ms.claimableCount > 0
        ? `${ms.claimableCount} reward${ms.claimableCount > 1 ? 's' : ''} ready!`
        : `${renderUiIcon('crown', 'rq-icon-xs text-amber-300')} All Claimed`;

    container.innerHTML = `
      <div class="flex items-center justify-between gap-2 text-[10px] font-bold">
        <span class="text-amber-300 uppercase tracking-wider shrink-0">Pull Milestones</span>
        <span class="text-amber-200 font-extrabold truncate">${ms.totalPulls} / ${ms.maxPulls} • <span class="text-amber-100/70 font-semibold">${nextHint}</span></span>
      </div>
      <div class="summon-pity-track w-full h-2 rounded-full overflow-hidden">
        <div class="summon-pity-fill h-full transition-all duration-300" style="width:${ms.pct}%"></div>
      </div>
      <div class="summon-milestones-grid grid grid-cols-5 gap-1">
        ${ms.milestones.map((m) => {
          const stateCls = m.claimed
            ? 'is-claimed'
            : m.canClaim
              ? 'is-claimable animate-pulse cursor-pointer'
              : 'is-locked';
          const shortLbl = m.claimed
            ? 'Done'
            : m.canClaim
              ? 'Claim!'
              : m.label.replace('Univ. ', '');
          return `
            <button type="button" data-pull-milestone="${m.id}" class="btn-pull-milestone summon-milestone-tile rounded-xl border px-1 py-1.5 flex flex-col items-center justify-center gap-0.5 text-center transition min-w-0 ${stateCls}" ${m.canClaim ? '' : 'disabled'} title="${m.pullsRequired} Pulls: ${m.label}">
              <span class="text-xs leading-none">${m.claimed ? '✓' : renderIconGlyph(m.icon, 'rq-icon-sm text-amber-300')}</span>
              <span class="text-[8.5px] font-extrabold leading-none tabular-nums">${m.pullsRequired}×</span>
              <span class="summon-milestone-label w-full">${shortLbl}</span>
            </button>
          `;
        }).join('')}
      </div>
    `;

    container.querySelectorAll('.btn-pull-milestone').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.pullMilestone;
        const target = ms.milestones.find((x) => x.id === id);
        if (!target || !target.canClaim) return;
        if (target.mythicSelector) {
          SoundFX.playUiLatch();
          openMythicSelectorModal(target.id);
          return;
        }
        const res = economy.claimPullMilestone(target.id);
        if (res.ok) {
          SoundFX.playUiChime();
          const rewardMsg = res.droppedRelic
            ? `${res.droppedRelic.rarity} Relic (${getRelicName(res.droppedRelic.setId, res.droppedRelic.slot)})!`
            : `+${res.universalShards} Universal Shards!`;
          showToast(`${target.pullsRequired}-Pull Milestone: ${rewardMsg}`, 'success');
          renderSummonScreen();
        }
      });
    });
  }

  function renderSummonScreen() {
    const { pityCounter, totalPulls, pullHistory, roster, currencies, firstTenPullDone } = economy.state;
    const activeBanner = AppState.summonBannerTab === 'apex' ? 'apex' : 'standard';
    const isApexTab = activeBanner === 'apex';

    // Update Banner Tab Pills (Forged Bronze Tabs)
    document.querySelectorAll('.summon-banner-tab').forEach((btn) => {
      const active = btn.dataset.summonBanner === activeBanner;
      btn.classList.toggle('is-active', active);
      btn.classList.toggle('is-nightmare', active && btn.dataset.summonBanner === 'apex');
    });

    $('summon-standard-banner')?.classList.toggle('hidden', isApexTab);
    $('summon-apex-banner')?.classList.toggle('hidden', !isApexTab);

    // Progressive-disclosure right-pane sub-tabs (Wishlist only applies to Standard Banner)
    if (isApexTab && AppState.summonDetailTab === 'wishlist') {
      AppState.summonDetailTab = 'milestones';
    }
    const detailTab = AppState.summonDetailTab || 'wishlist';
    document.querySelectorAll('.summon-detail-tab').forEach((btn) => {
      const tabKey = btn.dataset.summonDetail;
      const isWishlistBtn = tabKey === 'wishlist';
      btn.classList.toggle('opacity-40', isApexTab && isWishlistBtn);
      btn.disabled = Boolean(isApexTab && isWishlistBtn);
      const active = tabKey === detailTab;
      btn.classList.toggle('is-active', active);
    });

    $('summon-wishlist-panel')?.classList.toggle('hidden', isApexTab || detailTab !== 'wishlist');
    $('summon-pull-milestones')?.classList.toggle('hidden', detailTab !== 'milestones');
    $('summon-history-panel')?.classList.toggle('hidden', detailTab !== 'history');

    const pityPct = Math.min(100, (pityCounter / ECONOMY_CONFIG.PITY_THRESHOLD) * 100);
    const remain = ECONOMY_CONFIG.PITY_THRESHOLD - pityCounter;

    $('summon-pity-text').textContent = `${pityCounter} / ${ECONOMY_CONFIG.PITY_THRESHOLD}`;
    $('summon-pity-bar').style.width = `${pityPct}%`;
    $('summon-pity-remain').textContent = `${remain} to Mythic`;
    $('summon-roster-progress').textContent = `${Object.keys(roster).length} / ${CREATURES.length}`;
    $('summon-total-pulls').textContent = `Total: ${totalPulls}`;

    const standardPoolCount = CREATURES.filter((c) => !c.isApex).length;
    const hintEl = $('summon-guarantee-hint');
    if (hintEl) {
      hintEl.innerHTML = !firstTenPullDone && totalPulls === 0
        ? `<b class="text-amber-300">★ First 10× Guarantee:</b> At least 1 Mythic + 2 Epics (respects Wishlist)!`
        : `Summon ${standardPoolCount} Reliquary guardians • <b class="text-amber-300">Every 10× Pull guarantees an Epic+!</b>`;
    }

    // Render Featured Standard Mythic Preview (exclude Wave 3 Apex so banner stays distinct)
    const standardMythics = CREATURES.filter((c) => c.rarity === RARITY.MYTHIC && !c.isApex);
    $('summon-featured-preview').innerHTML = standardMythics.map((m) => `
      <div class="summon-featured-card flex flex-col items-center gap-1.5 rounded-2xl p-2 w-[124px] shadow-md shrink-0">
        <div class="summon-featured-sprite rq-portrait-stage svg-box w-24 h-24 rounded-xl sprite-idle" data-element="${m.element}">${renderCreatureSVG(m.id, 5, { bare: true })}</div>
        <span class="summon-featured-name text-[11px] font-extrabold text-amber-200 truncate w-full text-center">${m.name}</span>
      </div>
    `).join('');

    // Render Featured Apex Rate-Up Banner
    const apexBox = $('summon-apex-banner');
    if (apexBox) {
      const apex = economy.getApexBannerStatus();
      const fc = apex.featuredCreature;
      const fe = apex.featuredEntry;
      if (fc && fe) {
        const el = ELEMENTS[fc.element] || ELEMENTS.fire;
        const apexPityPct = Math.min(100, (apex.pityCounter / apex.pityThreshold) * 100);
        const ownedFeatured = Boolean(roster[fc.id]);
        apexBox.className = `${isApexTab ? '' : 'hidden '}rpg-panel rpg-panel-crimson rq-frame-bronze banner-hero flex-1 min-h-0 relative rounded-2xl shadow-xl flex flex-col`;
        apexBox.style.backgroundImage = '';
        apexBox.innerHTML = `
          <div class="banner-art-layer" style="background-image: url('assets/ui/banner_summon_apex.webp');"></div>
          <div class="banner-scrim-layer is-vertical-showcase"></div>
          <div class="banner-fx-layer banner-fx-ember"></div>
          <div class="summon-shrine-arch" aria-hidden="true"></div>
          <div class="summon-banner-scroll scroll-area p-4 flex flex-col justify-between gap-2.5">
          <div class="banner-content flex items-center justify-between gap-2">
            <span class="ui-sheen ui-sheen-slow px-2.5 py-0.5 rounded-full border text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1 ${fe.badgeClass}">
              ${renderUiIcon('crown', 'rq-icon-xs')} Weekly Apex Rate-Up
            </span>
            <span class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${
              apex.guaranteedNext
                ? 'bg-emerald-500/25 border-emerald-300/70 text-emerald-200 ready-chest-glow'
                : 'rq-well-pill text-amber-200'
            }">
              ${apex.guaranteedNext ? '★ NEXT MYTHIC GUARANTEED!' : '50/50 Featured Rate-Up'}
            </span>
          </div>

          <div class="banner-content flex items-center gap-3.5">
            <div class="apex-hero-portrait rq-portrait-stage svg-box w-32 h-32 rounded-2xl shrink-0 mythic-glow" data-element="${fc.element}">
              ${renderCreatureSVG(fc.id, 5, { bare: true })}
            </div>
            <div class="min-w-0 flex-1 space-y-1.5">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="font-display text-xl font-extrabold text-white inline-flex items-center gap-1.5">${renderElementIcon(fc.element, 'rq-icon-md')} ${fc.name}</span>
                ${ownedFeatured ? '<span class="px-2 py-0.5 rounded bg-emerald-500/25 border border-emerald-400/50 text-emerald-200 text-[9px] font-extrabold">OWNED</span>' : '<span class="ui-sheen ui-sheen-slow px-2 py-0.5 rounded bg-amber-400 text-slate-950 text-[9px] font-black">APEX</span>'}
              </div>
              <div class="text-xs font-bold text-amber-200">${fc.title} • ${fc.role}</div>
              <div class="rq-well-recessed rounded-xl px-3 py-2 space-y-1">
                <div class="text-[11px] font-black text-amber-300">${fe.interruptBadge} • ${fc.apexTrait?.name || 'Apex Trait'}</div>
                <p class="text-[11px] text-amber-50/80 leading-snug">${fc.apexTrait?.description || fc.ultimate?.description || ''}</p>
              </div>
            </div>
          </div>

          <!-- 6-Element Apex Weekly Rotation Preview -->
          <div class="banner-content apex-rotation-grid grid grid-cols-3 gap-1.5">
            ${apex.roster.map((entry) => {
              const c = entry.creature;
              return `
                <div class="apex-rotation-tile rounded-xl border p-1.5 flex items-center gap-1.5 min-w-0 ${
                  entry.isFeatured ? 'is-featured' : ''
                }">
                  <div class="apex-rotation-thumb rq-portrait-stage svg-box w-10 h-10 rounded-lg overflow-hidden shrink-0" data-element="${c.element}">${renderCreatureSVG(c.id, 5, { bare: true })}</div>
                  <div class="apex-rotation-info min-w-0 flex-1 leading-tight">
                    <div class="apex-rotation-name text-[10px] font-extrabold ${entry.isFeatured ? 'text-amber-200' : 'text-slate-200'} flex items-center gap-0.5 min-w-0">${renderElementIcon(c.element, 'rq-icon-2xs shrink-0')} <span class="apex-rotation-name-text">${c.name}</span></div>
                    <div class="apex-rotation-sub text-[9px] font-bold ${entry.isFeatured ? 'text-emerald-300' : 'text-amber-100/50'}">${entry.isFeatured ? '★ Rate-Up' : `Wk ${entry.weekSlot}`}</div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>

          <!-- Apex 80-Pull Pity Bar -->
          <div class="summon-pity-box rq-well-recessed banner-content rounded-xl p-2.5 space-y-1.5">
            <div class="flex items-center justify-between text-xs font-bold">
              <span class="text-amber-300 inline-flex items-center gap-1">${renderUiIcon('crown', 'rq-icon-xs')} APEX FEATURED PITY</span>
              <span id="apex-pity-text" class="text-amber-100 tabular-nums">${apex.pityCounter} / ${apex.pityThreshold}</span>
            </div>
            <div class="summon-pity-track w-full h-2.5 rounded-full overflow-hidden">
              <div class="summon-pity-fill h-full transition-all duration-300" style="width:${apexPityPct}%"></div>
            </div>
            <div class="flex items-center justify-between text-[11px] text-amber-100/75">
              <span>50% Featured on Mythic • Miss → 100% Next</span>
              <span class="text-amber-200 font-extrabold">${apex.pullsUntilPity} to Pity</span>
            </div>
          </div>
          </div>
        `;
      }
    }

    renderPullMilestonesTrack();

    // Render Wishlist Panel (Standard Banner only)
    if (!isApexTab) {
      ModesUI?.renderWishlistPanel(getModesUiContext());
    }

    // Free Daily Standard Summon CTA (strictly Standard tab; De-Blued Forged Bronze paid state)
    const freeDailyStatus = economy.getFreeDailySummonStatus ? economy.getFreeDailySummonStatus() : { available: false };
    const isFreeSingleReady = !isApexTab && Boolean(freeDailyStatus.available);
    const btn1 = $('btn-summon-1');
    if (btn1) {
      btn1.classList.toggle('btn-gold', isFreeSingleReady);
      btn1.classList.toggle('btn-cta-sheen', isFreeSingleReady);
      btn1.classList.toggle('rq-btn-bronze', !isFreeSingleReady);
      btn1.classList.remove('btn-aether');
      btn1.classList.toggle('opacity-60', !isFreeSingleReady && currencies.gems < ECONOMY_CONFIG.SUMMON_COST.SINGLE);
      btn1.innerHTML = isFreeSingleReady
        ? `<span class="font-extrabold text-sm tracking-wide">FREE DAILY</span><span class="text-xs font-bold opacity-95 inline-flex items-center gap-1">${renderUiIcon('star', 'rq-icon-sm')} 0 Gems • Daily</span>`
        : `<span class="font-extrabold text-sm tracking-wide">SUMMON 1×</span><span class="text-xs font-bold opacity-90 inline-flex items-center gap-1">${renderUiIcon('gem', 'rq-icon-sm text-sky-300')} ${ECONOMY_CONFIG.SUMMON_COST.SINGLE} Gems</span>`;
    }
    $('btn-summon-10').classList.toggle('opacity-60', currencies.gems < ECONOMY_CONFIG.SUMMON_COST.TEN);

    // Render Pull History
    if (!pullHistory || pullHistory.length === 0) {
      $('summon-history-list').innerHTML = `
        <div class="text-center py-4 text-[11px] text-amber-100/55">
          No summons yet. Use your starting ${renderUiIcon('gem', 'rq-icon-xs text-sky-300')} Gems for a 10× pull!
        </div>`;
    } else {
      $('summon-history-list').innerHTML = pullHistory.slice(0, 20).map((entry) => {
        const c = CREATURE_MAP[entry.creatureId];
        if (!c) return '';
        const rStyle = RARITY_STYLES[entry.rarity] || RARITY_STYLES[RARITY.RARE];
        return `
          <div class="summon-history-row flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[11px]">
            <div class="flex items-center gap-1.5 min-w-0">
              <span>${renderElementIcon(c.element, 'rq-icon-xs')}</span>
              <span class="font-bold text-amber-50 truncate">${c.name}</span>
              <span class="px-1.5 py-0.5 rounded text-[8px] font-extrabold border ${rStyle.badge}">${entry.rarity}</span>
              ${entry.featuredHit ? `<span class="px-1 rounded bg-amber-300 text-slate-950 text-[8px] font-black inline-flex items-center gap-0.5">${renderUiIcon('crown', 'rq-icon-xs')} APEX</span>` : ''}
              ${entry.triggeredPity ? '<span class="px-1 rounded bg-amber-400 text-black text-[8px] font-extrabold">PITY</span>' : ''}
            </div>
            <span class="text-[10px] font-bold shrink-0 ${entry.isDuplicate ? 'text-purple-300' : 'text-emerald-300'}">
              ${entry.isDuplicate ? `+${entry.shardsGranted || ECONOMY_CONFIG.DUPLICATE_SHARD_YIELD[entry.rarity]} Shards` : 'NEW!'}
            </span>
          </div>
        `;
      }).join('');
    }
  }

  async function executeSummonFlow(count) {
    const isApex = AppState.summonBannerTab === 'apex';
    const res = isApex
      ? (count === 10 ? economy.summonApexTen() : economy.summonApexSingle())
      : (count === 10 ? economy.summonTen() : economy.summonSingle());
    if (!res.ok) {
      SoundFX.click();
      showToast(`Need ${res.required} Gems (you have ${res.available}). Clear Campaign stages!`, 'warn');
      return;
    }

    AppState.lastSummonCount = count;
    AppState.revealSkipped = false;
    renderSummonScreen();
    if (AppState.activeTab === 'squad') renderSquadScreen();

    const modal = $('summon-reveal-modal');
    const gridWrap = $('summon-reveal-grid');
    const footer = $('summon-reveal-footer');
    const skipBtn = $('btn-skip-reveal');

    modal.classList.remove('hidden');
    skipBtn.classList.remove('hidden');
    footer.innerHTML = '';

    const isMulti = res.pulls.length > 1;
    const pityMax = res.pityThreshold || ECONOMY_CONFIG.PITY_THRESHOLD;
    const bannerPrefix = isApex ? 'Apex ' : '';
    $('reveal-subtitle').textContent = isMulti
      ? `${bannerPrefix}Revealing 10 Guardians • Pity: ${res.pityCounter}/${pityMax}`
      : `${res.usedFreeDaily ? 'Free Daily ' : bannerPrefix}Single Summon • Pity: ${res.pityCounter}/${pityMax}`;

    // 0.8s Aether Core Summon Beam Telegraph (Blue -> Purple -> crackling Gold Mythic)
    const highestRarity = res.pulls.some((p) => p.rarity === RARITY.MYTHIC)
      ? RARITY.MYTHIC
      : res.pulls.some((p) => p.rarity === RARITY.EPIC)
        ? RARITY.EPIC
        : RARITY.RARE;
    if (!AppState.revealSkipped) {
      const beamTierClass = highestRarity === RARITY.MYTHIC
        ? 'beam-tier-mythic'
        : highestRarity === RARITY.EPIC
          ? 'beam-tier-epic'
          : 'beam-tier-rare';
      const beamLabel = highestRarity === RARITY.MYTHIC
        ? '★ MYTHIC AETHER SURGE ★'
        : highestRarity === RARITY.EPIC
          ? '✦ EPIC RESONANCE ✦'
          : '✦ AETHER CORE CHARGING ✦';
      const mythicSparks = highestRarity === RARITY.MYTHIC
        ? `
          <div class="summon-beam-spark" style="--spark-rot: -26deg;"></div>
          <div class="summon-beam-spark" style="--spark-rot: 26deg;"></div>
          <div class="summon-beam-spark" style="--spark-rot: -62deg;"></div>
          <div class="summon-beam-spark" style="--spark-rot: 62deg;"></div>
        `
        : '';
      gridWrap.innerHTML = `
        <div id="summon-beam-stage" class="summon-beam-stage ${beamTierClass}" data-beam-rarity="${highestRarity}">
          <div class="summon-beam-pillar"></div>
          <div class="summon-beam-ring"></div>
          <div class="summon-beam-ring ring-delay"></div>
          ${mythicSparks}
          <div class="summon-beam-core"></div>
          <div class="summon-beam-label">${beamLabel}</div>
        </div>
      `;
      SoundFX.summonBeam(highestRarity);
      const beamMs = isMulti ? 800 : 480;
      const beamStart = Date.now();
      while (!AppState.revealSkipped && Date.now() - beamStart < beamMs) {
        await new Promise((r) => setTimeout(r, 40));
      }
    }

    gridWrap.innerHTML = `<div id="reveal-cards-inner" class="${
      isMulti ? 'summon-reveal-multi grid grid-cols-5 gap-3 w-full max-w-[980px] my-auto' : 'summon-reveal-single flex items-center justify-center w-full'
    }"></div>`;

    const cardsContainer = $('reveal-cards-inner');
    const buildCardHTML = (pull) => {
      const c = pull.creature;
      const rStyle = RARITY_STYLES[pull.rarity];
      const isMythic = pull.rarity === RARITY.MYTHIC;
      const isEpic = pull.rarity === RARITY.EPIC;
      const starDisplay = isMythic ? 5 : isEpic ? 4 : 3;
      const rarityKey = String(pull.rarity || 'RARE').toLowerCase();

      return `
        <div class="summon-reveal-card card-reveal-pop relative rounded-2xl ${isMythic ? 'mythic-glow' : ''} ${
          isMulti ? 'is-multi p-2.5 flex flex-col items-center text-center gap-1.5' : 'is-single p-6 w-[280px] flex flex-col items-center text-center gap-2.5'
        }" data-rarity="${rarityKey}">
          ${pull.featuredHit ? `<span class="absolute -top-2 left-2 z-10 px-1.5 py-0.5 rounded bg-gradient-to-r from-amber-300 to-orange-400 text-slate-950 text-[8.5px] font-black shadow inline-flex items-center gap-0.5">${renderUiIcon('crown', 'rq-icon-xs')} APEX!</span>` : pull.triggeredPity ? '<span class="absolute -top-2 left-2 z-10 px-1.5 py-0.5 rounded bg-amber-400 text-black text-[8.5px] font-extrabold shadow">PITY ★</span>' : ''}
          ${pull.wishlistedHit ? `<span class="absolute -top-2 right-12 z-10 px-1.5 py-0.5 rounded bg-purple-400 text-slate-950 text-[8.5px] font-extrabold shadow inline-flex items-center gap-0.5">${renderUiIcon('target', 'rq-icon-xs')} WISH</span>` : ''}
          <span class="absolute top-1.5 right-1.5 z-10 px-1.5 py-0.5 rounded text-[8.5px] font-extrabold inline-flex items-center gap-0.5 ${
            pull.isNew ? 'bg-emerald-400 text-slate-950' : pull.convertedToUniversal ? 'bg-amber-400/30 border border-amber-300/60 text-amber-200' : 'bg-purple-500/30 border border-purple-400/50 text-purple-200'
          }">${pull.isNew ? 'NEW!' : pull.convertedToUniversal ? `+${pull.shardsGranted} ${renderUiIcon('shard', 'rq-icon-xs')}` : `+${pull.shardsGranted} ✦`}</span>

          <div class="summon-reveal-portrait rq-portrait-stage svg-box ${isMulti ? 'w-24 h-24 mt-2' : 'w-40 h-40'} shrink-0 rounded-xl overflow-hidden" data-element="${c.element}">
            ${renderCreatureSVG(c.id, starDisplay, { bare: true })}
          </div>

          <div class="min-w-0 w-full">
            <div class="summon-reveal-meta text-[9.5px] font-extrabold tracking-wider ${rStyle.text} inline-flex items-center justify-center gap-1">${pull.rarity} • ${renderElementIcon(c.element, 'rq-icon-xs')} ${c.role}</div>
            <div class="summon-reveal-name font-display ${isMulti ? 'text-xs' : 'text-lg'} font-extrabold text-amber-50 truncate">${c.name}</div>
            <div class="summon-reveal-title text-[9.5px] text-amber-100/60 truncate">${c.title}</div>
          </div>
        </div>
      `;
    };

    // Staggered animated reveal with instant Skip support
    for (let i = 0; i < res.pulls.length; i++) {
      const pull = res.pulls[i];
      const wrapper = document.createElement('div');
      wrapper.innerHTML = buildCardHTML(pull);
      cardsContainer.appendChild(wrapper.firstElementChild);

      if (!AppState.revealSkipped) {
        SoundFX.summonCard(pull.rarity);
        await new Promise((r) => setTimeout(r, pull.rarity === RARITY.MYTHIC ? 340 : 150));
      }
    }

    if (AppState.revealSkipped) {
      const bestRarity = res.pulls.some((p) => p.rarity === RARITY.MYTHIC)
        ? RARITY.MYTHIC
        : res.pulls.some((p) => p.rarity === RARITY.EPIC)
          ? RARITY.EPIC
          : RARITY.RARE;
      SoundFX.summonCard(bestRarity);
    }

    skipBtn.classList.add('hidden');

    const againCost = isMulti ? ECONOMY_CONFIG.SUMMON_COST.TEN : ECONOMY_CONFIG.SUMMON_COST.SINGLE;
    const canAgain = economy.state.currencies.gems >= againCost;
    footer.innerHTML = `
      <button id="btn-reveal-squad" class="rq-btn-bronze flex-1 py-2.5 rounded-xl text-xs font-extrabold">
        Go to Squad
      </button>
      <button id="btn-reveal-again" class="rq-btn-forged-gold btn-cta-sheen flex-1 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1" ${canAgain ? '' : 'disabled'}>
        Again (${isMulti ? '10×' : '1×'} • ${renderUiIcon('gem', 'rq-icon-xs')}${againCost})
      </button>
      <button id="btn-reveal-done" class="rq-btn-bronze px-5 py-2.5 rounded-xl text-xs font-extrabold">
        Done
      </button>
    `;

    $('btn-reveal-done').addEventListener('click', () => {
      SoundFX.playUiClose();
      modal.classList.add('hidden');
    });
    $('btn-reveal-squad').addEventListener('click', () => {
      modal.classList.add('hidden');
      switchTab('squad');
    });
    $('btn-reveal-again').addEventListener('click', () => {
      SoundFX.click();
      executeSummonFlow(isMulti ? 10 : 1);
    });
  }

  // ========================================================================
  // CAMPAIGN SCREEN
  // ========================================================================

  function renderCampaignScreen(options = {}) {
    const isNightmare = AppState.campaignDifficulty === 'nightmare';
    const nmUnlocked = economy.isNightmareUnlocked();
    const activeStages = isNightmare ? (NIGHTMARE_CAMPAIGN_STAGES || []) : CAMPAIGN_STAGES;
    const progressBucket = isNightmare ? (economy.state.nightmare || { cleared: {}, highestUnlockedIndex: 0 }) : economy.state.campaign;
    const { cleared, highestUnlockedIndex } = progressBucket;
    const totalStars = Object.values(cleared).reduce((sum, s) => sum + Number(s || 0), 0);
    $('campaign-total-stars').textContent = totalStars;
    const totalStarsMaxEl = $('campaign-total-stars-max');
    if (totalStarsMaxEl) totalStarsMaxEl.textContent = activeStages.length * 3;

    if (AppState.realmsSubTab === 'campaign') {
      if ($('realms-header-title')) {
        $('realms-header-title').innerHTML = isNightmare
          ? `<span class="inline-flex items-center gap-1.5">${renderUiIcon('flame', 'rq-icon-sm text-rose-400')} NIGHTMARE REALMS</span>`
          : 'CAMPAIGN REALMS';
      }
      if ($('realms-header-subtitle')) {
        $('realms-header-subtitle').textContent = isNightmare
          ? 'Lv. 28–50 Nightmare • Dual Boss Passives & Guaranteed Epic/Mythic Relics'
          : 'Explore chapters, claim Star Chests & forge your squad';
      }
    }

    const sweepStatus = economy.getSweepStatus();
    const sweepCounterEl = $('campaign-sweep-count');
    if (sweepCounterEl) {
      sweepCounterEl.textContent = `${sweepStatus.remaining}/${sweepStatus.max}`;
    }

    const squadPower = economy.getSquadPower();

    // Ensure valid inspected/selected stage index
    let selIdx = isNightmare ? AppState.selectedNightmareIndex : AppState.selectedStageIndex;
    if (selIdx < 0 || selIdx >= activeStages.length) {
      selIdx = Math.min(highestUnlockedIndex, Math.max(0, activeStages.length - 1));
    }
    const selectedStage = activeStages[selIdx] || activeStages[0];

    // Sync active chapter to selected stage unless the user explicitly clicked a chapter tab
    if (!options.preserveChapter && selectedStage?.chapter) {
      AppState.campaignMapChapter = selectedStage.chapter;
    }
    const activeChapter = Math.max(1, Math.min(5, Number(AppState.campaignMapChapter) || selectedStage?.chapter || 1));
    const mainContentEl = $('main-content');
    if (mainContentEl) mainContentEl.dataset.chapter = String(activeChapter);

    // Build Right-Pane Selected Stage Inspector
    const st = selectedStage;
    const stUnlocked = Boolean(st) && (!isNightmare || nmUnlocked) && selIdx <= highestUnlockedIndex;
    const stStars = st ? (cleared[st.id] || 0) : 0;
    const stCanSweep = stUnlocked && stStars >= 3;
    const hasTickets = sweepStatus.remaining > 0;
    const multiCount = Math.min(5, Math.max(2, sweepStatus.remaining));
    const stWeather = st ? (isNightmare ? getNightmareWeatherByChapter(st.chapter) : getFieldWeatherByChapter(st.chapter)) : null;
    const stPowerMet = Boolean(st) && squadPower >= st.recPower;
    const stHasStory = Boolean(stUnlocked && !isNightmare && st && CampaignMap?.getStoryBeatForStage?.(st.id));
    const stHasFinale = Boolean(stUnlocked && !isNightmare && st && st.id === '5-3' && stStars > 0 && CampaignMap?.getStoryBeatForStage?.('5-3-finale'));
    const stEnemyPreviews = st ? st.enemies.slice(0, 6).map((e) => {
      const tpl = CREATURE_MAP[e.templateId];
      const enemyStars = e.stars || 3;
      const enemyLevel = e.level || 1;
      const elKey = tpl?.element || 'fire';
      const elName = ELEMENTS?.[elKey]?.name || elKey;
      const isBossUnit = Boolean(e.isBossUnit);
      return `
        <button
          type="button"
          data-explain="enemy:${e.templateId}:${enemyLevel}:${enemyStars}:${isBossUnit ? '1' : '0'}"
          aria-haspopup="dialog"
          aria-label="${tpl?.name || e.templateId}, ${elName} ${tpl?.role || ''}, ${enemyStars} stars${isBossUnit ? ', Boss' : ''}"
          title="${tpl?.name || e.templateId} Lv.${enemyLevel} (${enemyStars}★) — Tap to inspect"
          class="camp-enemy-tile rq-well-recessed is-explain-trigger ${isBossUnit ? 'is-boss-unit' : ''}"
        >
          <div class="camp-enemy-avatar rq-portrait-stage svg-box" data-element="${elKey}">
            ${renderCreatureSVG(e.templateId, enemyStars, { bare: true })}
          </div>
          <span class="camp-enemy-el-chip" aria-hidden="true">${renderElementIcon(elKey, 'rq-icon-2xs')}</span>
          ${isBossUnit ? `<span class="camp-enemy-boss-pip" aria-hidden="true">${renderUiIcon('crown', 'rq-icon-2xs')}</span>` : ''}
          <span class="camp-enemy-star-chip" aria-hidden="true">${enemyStars}★</span>
        </button>
      `;
    }).join('') : '';

    const isWidescreenStageBanner = Boolean(st && (st.chapter === 5 || st.id === '3-3' || st.id === 'N3-3'));
    const stBannerBg = isWidescreenStageBanner
      ? 'assets/backdrops/realm_tempest_citadel.webp'
      : `assets/backdrops/chapter_${st?.chapter || 1}.webp`;
    const stBannerFxClass = isNightmare || st?.chapter === 1
      ? 'banner-fx-ember'
      : st?.chapter === 3
        ? 'banner-fx-storm'
        : 'banner-fx-brass';
    const prevStageKey = $('campaign-list')?.dataset?.lastStageId || '';
    const nextStageKey = st ? `${isNightmare ? 'nm' : 'norm'}:${st.id}` : '';
    const animateStageInspector = Boolean(nextStageKey && prevStageKey && prevStageKey !== nextStageKey);
    if (animateStageInspector) {
      AppState.campBossPassiveExpanded = false;
    }
    const inspectorHTML = st ? `
      <div id="campaign-inspector-pane" class="split-col rpg-panel rq-panel-basalt ${isNightmare ? 'rpg-panel-crimson' : 'rpg-panel-gold'} ${animateStageInspector ? 'ui-inspector-enter' : ''} rounded-2xl overflow-hidden">
        <!-- Unified Single-Scroll Stage Banner + Details Body -->
        <div class="flex-1 min-h-0 scroll-area">
          <div class="inspector-banner banner-hero relative px-4 py-3 border-b border-amber-400/25">
            <div class="banner-art-layer" style="background-image: url('${stBannerBg}');"></div>
            <div class="banner-scrim-layer"></div>
            <div class="banner-fx-layer ${stBannerFxClass}"></div>
            <div class="banner-content flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="camp-stage-code-badge px-2 py-0.5 rounded-md ${isNightmare ? 'bg-rose-950/90 border-rose-400/60 text-rose-200' : 'bg-amber-500/25 border-amber-400/50 text-amber-200'} border text-xs font-extrabold">${st.id}</span>
                  <span class="camp-inspector-ch-label text-[11px] font-bold text-slate-200 drop-shadow">Chapter ${st.chapter} • ${st.chapterName}</span>
                  ${st.isBoss ? `<span class="ui-sheen ui-sheen-slow px-2 py-0.5 rounded-full bg-rose-500/25 border border-rose-400/60 text-rose-200 text-[10px] font-extrabold uppercase inline-flex items-center gap-1">${renderUiIcon('crown', 'rq-icon-xs')} ${isNightmare ? 'Dual Boss' : 'Boss Stage'}</span>` : ''}
                </div>
                <h3 class="font-display text-base font-extrabold text-white tracking-wide mt-0.5 drop-shadow truncate">${st.name}</h3>
              </div>
              <div class="flex items-center gap-2 shrink-0">
                ${stHasStory ? `
                  <button type="button" id="btn-replay-stage-story" data-story-stage="${st.id}" class="btn-steel px-2 py-0.5 rounded-lg text-[10px] font-extrabold text-amber-200 inline-flex items-center gap-1" title="View Stage Story Scene">
                    ${renderUiIcon('codex', 'rq-icon-xs text-amber-300')} Story
                  </button>
                ` : ''}
                ${stHasFinale ? `
                  <button type="button" id="btn-replay-stage-finale" class="btn-steel px-2 py-0.5 rounded-lg text-[10px] font-extrabold text-amber-200 inline-flex items-center gap-1" title="Replay Stage 5-3 Finale Scene">
                    ${renderUiIcon('spark', 'rq-icon-xs text-amber-300')} Finale
                  </button>
                ` : ''}
                <div class="camp-inspector-stars text-base tracking-widest drop-shadow">
                  ${[1, 2, 3].map((n) => `<span class="${n <= stStars ? 'text-amber-300' : 'text-slate-600'}">★</span>`).join('')}
                </div>
              </div>
            </div>
            <div class="camp-banner-pills-row banner-content mt-1.5">
              ${stWeather ? `
                <div data-explain="weather:${stWeather.id}" role="button" tabindex="0" aria-haspopup="dialog" class="camp-weather-pill is-explain-trigger px-2 py-0.5 rounded-lg border text-[10.5px] font-bold ${stWeather.badgeClass}" title="${stWeather.name} (Tap for effect)">
                  <span class="camp-weather-name-wrap inline-flex items-center gap-1 min-w-0">${renderIconGlyph(stWeather.icon, 'rq-icon-xs shrink-0')} <span class="truncate">${stWeather.name}</span></span>
                  <span class="camp-weather-cue-text">• Tap for effect</span>
                  <span class="camp-weather-info-mark" aria-hidden="true">i</span>
                </div>
              ` : '<span></span>'}
              <button
                type="button"
                data-explain="rec_pwr:${st.recPower}"
                aria-haspopup="dialog"
                class="camp-rec-pwr-pill is-explain-trigger ${stPowerMet ? 'is-met' : 'is-under'}"
                title="Recommended Power ${fmtNum(st.recPower)} vs Your Squad ${fmtNum(squadPower)} (Tap for details)"
              >
                <span class="camp-rec-pwr-label">Rec. PWR</span>
                <span class="camp-rec-pwr-val tabular-nums">${fmtNum(st.recPower)}</span>
              </button>
            </div>
          </div>

          <div class="inspector-body p-3.5 space-y-2.5">
            ${st.isBoss && st.boss ? `
              <div class="camp-boss-passive-card rq-well-recessed rounded-xl p-2.5 text-xs">
                <div class="flex items-center justify-between gap-2">
                  <div class="font-extrabold text-amber-300 inline-flex items-center gap-1 min-w-0 truncate">${renderUiIcon('crown', 'rq-icon-xs shrink-0')} <span class="truncate">${st.boss.title} — ${st.boss.passiveName}</span></div>
                  <button type="button" class="camp-boss-passive-toggle rq-btn-bronze shrink-0 px-2 py-0.5 rounded-md text-[9.5px] font-extrabold text-amber-200" aria-expanded="${AppState.campBossPassiveExpanded ? 'true' : 'false'}">${AppState.campBossPassiveExpanded ? 'Hide ▴' : 'Details ▾'}</button>
                </div>
                <p class="camp-boss-passive-desc text-[11px] text-rose-100/90 mt-0.5 leading-snug ${AppState.campBossPassiveExpanded ? 'is-expanded' : ''}">${st.boss.passiveDesc}</p>
              </div>
            ` : ''}

            <!-- Enemy Lineup Preview (Portrait-First 6-Tile Strip) -->
            <div class="camp-enemies-block space-y-1.5">
              <div class="flex items-center justify-between gap-2">
                <div class="camp-enemies-label text-[11px] font-extrabold uppercase tracking-wider text-amber-200/80">Enemy Formation (${st.enemies.length})</div>
                <span class="camp-enemies-hint text-[9.5px] font-semibold text-amber-100/50">Tap unit to inspect</span>
              </div>
              <div class="camp-enemies-grid">
                ${stEnemyPreviews}
              </div>
            </div>

            <!-- Rewards Summary -->
            <div class="camp-rewards-well rq-well-recessed rounded-xl p-2.5 space-y-1">
              <div class="text-[11px] font-extrabold uppercase tracking-wider text-amber-200/80">Victory Rewards</div>
              <div class="flex items-center gap-3 flex-wrap text-xs font-bold text-slate-100">
                <span class="inline-flex items-center gap-1">${renderUiIcon('gold', 'rq-icon-xs text-amber-300')} ${fmtNum(st.rewards.gold)} Gold</span>
                <span class="inline-flex items-center gap-1">${renderUiIcon('xp', 'rq-icon-xs text-emerald-300')} ${fmtNum(st.rewards.xp)} XP</span>
                <span class="inline-flex items-center gap-1">${renderUiIcon('gem', 'rq-icon-xs text-sky-300')} ${st.rewards.gems}${stStars === 0 ? ` <b class="text-amber-300">(+${st.firstClearGems} 1st Clear)</b>` : ''}</span>
                ${stStars === 0 && st.firstClearUniversalShards ? `<span class="text-amber-300 inline-flex items-center gap-1">${renderUiIcon('shard', 'rq-icon-xs')} +${st.firstClearUniversalShards} Univ.</span>` : ''}
                ${st.relicMinRarity ? `<span class="px-2 py-0.5 rounded border text-[10px] font-extrabold ${st.relicMinRarity === RARITY.MYTHIC ? 'bg-amber-500/20 border-amber-400/60 text-amber-200' : 'bg-purple-500/20 border-purple-400/50 text-purple-200'}">${st.relicMinRarity}+ Relic</span>` : ''}
              </div>
            </div>
          </div>
        </div>

        <!-- Pinned Primary Action CTAs + Dismissible Element Quick-Ref + 1-Tap Team Presets -->
        <div class="inspector-footer camp-inspector-footer shrink-0 p-3 flex flex-col gap-1.5 relative">
          <div class="camp-footer-meta-row flex items-center justify-between gap-1.5 w-full relative">
            <div class="flex-1 min-w-0">${renderFormationPresetBarHTML({ showSave: false, compact: true })}</div>
            <button type="button" id="btn-camp-elem-tip" class="camp-elem-tip-toggle rq-btn-bronze shrink-0" aria-expanded="false" aria-controls="camp-elem-tip-popover" title="Elemental Advantage Chart">?</button>
            <div id="camp-elem-tip-popover" class="hidden camp-elem-tip-popover rq-panel-basalt" role="dialog" aria-label="Elemental Advantage Chart">
              <div class="flex items-center justify-between gap-2 mb-1">
                <span class="text-[9.5px] font-extrabold uppercase tracking-wider text-amber-200">Elemental Advantage</span>
                <button type="button" class="camp-elem-tip-close text-[10px] font-black text-amber-200/80 hover:text-white px-1" aria-label="Close">✕</button>
              </div>
              <div class="flex items-center gap-1.5 flex-wrap text-[10px] font-bold text-slate-100">
                <span class="inline-flex items-center gap-0.5 whitespace-nowrap">${renderElementIcon('fire', 'rq-icon-xs')} &gt; ${renderElementIcon('nature', 'rq-icon-xs')} &gt; ${renderElementIcon('electric', 'rq-icon-xs')} &gt; ${renderElementIcon('water', 'rq-icon-xs')} &gt; ${renderElementIcon('fire', 'rq-icon-xs')}</span>
                <span class="text-amber-400/60">•</span>
                <span class="inline-flex items-center gap-0.5 whitespace-nowrap">${renderElementIcon('light', 'rq-icon-xs')} ↔ ${renderElementIcon('shadow', 'rq-icon-xs')}</span>
                <span class="text-[9.5px] text-amber-300 font-extrabold">(+30% / -20%)</span>
              </div>
            </div>
          </div>
          <div class="camp-footer-quickref-desktop">${renderElementQuickRefPillHTML(false)}</div>
          <div class="flex items-center gap-2 w-full">
          ${stCanSweep ? `
            <button data-sweep-stage="${st.id}" data-sweep-count="1" data-sweep-nm="${isNightmare ? '1' : '0'}" class="campaign-sweep-btn px-3 py-2 rounded-xl text-xs font-extrabold transition inline-flex items-center justify-center gap-1 ${
              hasTickets
                ? 'rq-btn-bronze text-amber-100'
                : 'bg-slate-900/80 border border-slate-800 text-slate-500 cursor-not-allowed'
            }" ${hasTickets ? '' : 'disabled'} title="Instant 3★ Sweep (Gold + XP + Relic Drop)">
              ${renderUiIcon('spark', 'rq-icon-xs text-amber-300')} Sweep
            </button>
            ${sweepStatus.remaining >= 2 ? `
              <button data-sweep-stage="${st.id}" data-sweep-count="${multiCount}" data-sweep-nm="${isNightmare ? '1' : '0'}" class="campaign-sweep-btn rq-btn-bronze px-2.5 py-2 rounded-xl text-xs font-extrabold text-amber-200 transition" title="Sweep ${multiCount}× instantly">
                ×${multiCount}
              </button>
            ` : ''}
          ` : ''}
          <button data-stage-index="${selIdx}" data-stage-nm="${isNightmare ? '1' : '0'}" class="campaign-play-btn flex-1 py-2 rounded-xl text-sm font-extrabold inline-flex items-center justify-center gap-1.5 ${
            stUnlocked ? (isNightmare ? 'rq-btn-forged-crimson btn-cta-sheen' : 'rq-btn-forged-gold btn-cta-sheen') : 'rq-well-recessed text-slate-500 cursor-not-allowed'
          }" ${stUnlocked ? '' : 'disabled'}>
            ${stUnlocked ? `${renderUiIcon('swords', 'rq-icon-sm')} Enter Stage ${st.id}` : `${renderUiIcon('lock', 'rq-icon-sm')} Clear Previous Stage to Unlock`}
          </button>
          </div>
        </div>
      </div>
    ` : '';

    const listEl = $('campaign-list');
    if (listEl) listEl.dataset.lastStageId = nextStageKey;

    const bindInspectorEvents = () => {
      const inspEl = $('campaign-inspector-pane') || listEl;
      if (!inspEl) return;
      bindElementQuickRefDismiss(inspEl);
      bindFormationPresetBar(inspEl, () => renderCampaignScreen({ preserveChapter: true }));

      inspEl.querySelector('#btn-replay-stage-story')?.addEventListener('click', (ev) => {
        if (!stUnlocked) return;
        const storyStageId = ev.currentTarget.dataset.storyStage;
        SoundFX.click();
        CampaignMap?.openStoryDialogue?.(storyStageId, { SoundFX, economy });
      });

      inspEl.querySelector('#btn-replay-stage-finale')?.addEventListener('click', () => {
        if (!stUnlocked || stStars <= 0) return;
        SoundFX.click();
        CampaignMap?.openStoryDialogue?.('5-3-finale', { SoundFX, economy });
      });

      const elemTipBtn = inspEl.querySelector('#btn-camp-elem-tip');
      const elemTipPop = inspEl.querySelector('#camp-elem-tip-popover');
      const closeElemTip = () => {
        if (!elemTipPop) return;
        elemTipPop.classList.add('hidden');
        elemTipBtn?.setAttribute('aria-expanded', 'false');
      };
      elemTipBtn?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        SoundFX.click();
        if (!elemTipPop) return;
        const willOpen = elemTipPop.classList.contains('hidden');
        elemTipPop.classList.toggle('hidden', !willOpen);
        elemTipBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      });
      elemTipPop?.querySelector('.camp-elem-tip-close')?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        SoundFX.playUiClose();
        closeElemTip();
      });
      if (!AppState._campElemTipOutsideBound) {
        AppState._campElemTipOutsideBound = true;
        document.addEventListener('click', (ev) => {
          const pop = $('camp-elem-tip-popover');
          const toggleBtn = $('btn-camp-elem-tip');
          if (!pop || pop.classList.contains('hidden')) return;
          if (ev.target.closest('#camp-elem-tip-popover') || ev.target.closest('#btn-camp-elem-tip')) return;
          pop.classList.add('hidden');
          toggleBtn?.setAttribute('aria-expanded', 'false');
        });
      }

      inspEl.querySelector('.camp-boss-passive-toggle')?.addEventListener('click', (ev) => {
        SoundFX.playUiTab();
        AppState.campBossPassiveExpanded = !AppState.campBossPassiveExpanded;
        const desc = inspEl.querySelector('.camp-boss-passive-desc');
        desc?.classList.toggle('is-expanded', AppState.campBossPassiveExpanded);
        ev.currentTarget.setAttribute('aria-expanded', AppState.campBossPassiveExpanded ? 'true' : 'false');
        ev.currentTarget.textContent = AppState.campBossPassiveExpanded ? 'Hide ▴' : 'Details ▾';
      });

      inspEl.querySelectorAll('.campaign-play-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.stageIndex);
          const isNm = btn.dataset.stageNm === '1';
          const maxUnlocked = isNm
            ? (economy.state.nightmare?.highestUnlockedIndex || 0)
            : (economy.state.campaign?.highestUnlockedIndex || 0);
          if ((isNm && !economy.isNightmareUnlocked()) || idx > maxUnlocked) return;
          const stageObj = (isNm ? (NIGHTMARE_CAMPAIGN_STAGES || []) : CAMPAIGN_STAGES)[idx];
          const launch = () => enterRealmBattle({
            mode: isNm ? 'nightmare' : 'campaign',
            stageIndex: idx,
            returnSubTab: 'campaign',
          });
          if (!isNm && stageObj && CampaignMap?.getStoryBeatForStage?.(stageObj.id) && !economy.hasSeenStoryBeat(stageObj.id)) {
            SoundFX.playUiTab();
            CampaignMap.openStoryDialogue(stageObj.id, { SoundFX, economy, onComplete: launch });
          } else {
            SoundFX.playUiFight();
            launch();
          }
        });
      });

      inspEl.querySelectorAll('.campaign-sweep-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const stageId = btn.dataset.sweepStage;
          const count = Number(btn.dataset.sweepCount) || 1;
          const isNm = btn.dataset.sweepNm === '1';
          executeStageSweep(stageId, count, isNm);
        });
      });
    };

    // Fast zero-flicker update when only changing selected stage within the same active map chapter
    if (options.inPlaceMapUpdate && listEl?.querySelector('.camp-map-viewport') && listEl.querySelector('#campaign-inspector-pane')) {
      const existingInsp = listEl.querySelector('#campaign-inspector-pane');
      const wrap = document.createElement('div');
      wrap.innerHTML = inspectorHTML.trim();
      if (wrap.firstElementChild) {
        existingInsp.replaceWith(wrap.firstElementChild);
      }
      CampaignMap?.updateNodeSelectionInPlace?.(listEl, selIdx);
      bindInspectorEvents();
      return;
    }

    const normalHighestUnlocked = economy.state.campaign?.highestUnlockedIndex || 0;
    const showDiffToggle = Boolean(nmUnlocked || normalHighestUnlocked >= 9 || isNightmare);

    const leftPaneHTML = CampaignMap?.renderCampaignMapLeftPaneHTML
      ? CampaignMap.renderCampaignMapLeftPaneHTML({
          economy,
          isNightmare,
          nmUnlocked,
          showDiffToggle,
          activeStages,
          cleared,
          highestUnlockedIndex,
          selIdx,
          activeChapter,
          squadPower,
          fmtNum,
        })
      : '';

    listEl.innerHTML = `
      <div class="split-pane">
        ${leftPaneHTML}
        ${inspectorHTML}
      </div>
    `;

    if (AppState.activeTab === 'campaign' && AppState.realmsSubTab === 'campaign') {
      CampaignMap?.mountParticlesIn?.(listEl, isNightmare);
    }

    bindInspectorEvents();

    listEl.querySelectorAll('.btn-camp-diff').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        const wantNm = btn.dataset.campDiff === 'nightmare';
        if (wantNm && !economy.isNightmareUnlocked()) {
          ev.stopPropagation();
          SoundFX.playUiLatch();
          showModeLockedPopover('nightmare', btn);
          return;
        }
        closeExplainPopover();
        SoundFX.playUiTab();
        AppState.campaignDifficulty = wantNm ? 'nightmare' : 'normal';
        renderCampaignScreen();
      });
    });

    listEl.querySelectorAll('.camp-ch-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        closeExplainPopover();
        SoundFX.playUiTab();
        const ch = Number(btn.dataset.mapChapter) || 1;
        AppState.campaignMapChapter = ch;
        // Select the highest unlocked stage in this chapter (or first stage if locked preview)
        const chStages = activeStages
          .map((s, idx) => ({ ...s, idx }))
          .filter((s) => s.chapter === ch);
        if (chStages.length > 0) {
          let pick = chStages[0].idx;
          for (const s of chStages) {
            if ((!isNightmare || nmUnlocked) && s.idx <= highestUnlockedIndex) {
              pick = s.idx;
            }
          }
          if (isNightmare) AppState.selectedNightmareIndex = pick;
          else AppState.selectedStageIndex = pick;
        }
        renderCampaignScreen({ preserveChapter: true });
      });
    });

    listEl.querySelectorAll('.campaign-select-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        closeExplainPopover();
        SoundFX.playUiLatch();
        const idx = Number(btn.dataset.selectStage);
        if (isNightmare) AppState.selectedNightmareIndex = idx;
        else AppState.selectedStageIndex = idx;
        renderCampaignScreen({ preserveChapter: true, inPlaceMapUpdate: true });
      });
    });

    listEl.querySelectorAll('.camp-chest-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ch = Number(btn.dataset.claimChChest);
        const threshold = Number(btn.dataset.chestThreshold);
        const isNm = btn.dataset.chestNm === '1';
        const res = economy.claimChapterStarChest(ch, threshold, isNm);
        if (!res.ok) return;
        SoundFX.playUiChime();
        const parts = [];
        if (res.gold) parts.push(`+${fmtNum(res.gold)} Gold`);
        if (res.xp) parts.push(`+${fmtNum(res.xp)} XP`);
        if (res.gems) parts.push(`+${res.gems} Gems`);
        if (res.universalShards) parts.push(`+${res.universalShards} Univ. Shards`);
        if (res.droppedRelic) parts.push(`+${getRelicName(res.droppedRelic.setId, res.droppedRelic.slot)} (${res.droppedRelic.rarity})`);
        showToast(`Ch.${ch} ${threshold}★ Chest claimed! ${parts.join(' • ')}`, 'success');
        updateHeaderAndBadges();
        renderCampaignScreen({ preserveChapter: true });
      });
    });

    $('btn-claim-idle-chest')?.addEventListener('click', () => {
      const res = economy.claimIdleChest();
      if (res.ok) {
        SoundFX.playUiChime();
        showToast(`Vault Spoils claimed (${res.elapsedMinutes}m): +${fmtNum(res.gold)} Gold & +${fmtNum(res.xp)} XP!`, 'success');
        updateHeaderAndBadges();
        renderCampaignScreen({ preserveChapter: true });
      }
    });
  }

  function executeStageSweep(stageId, count = 1, isNightmare = false) {
    const res = isNightmare ? economy.sweepNightmareStage(stageId, count) : economy.sweepStage(stageId, count);
    if (!res.ok) {
      SoundFX.click();
      if (res.error === 'NO_SWEEP_TICKETS') {
        showToast('No Sweep Tickets left today! Resets at midnight.', 'warn');
      } else if (res.error === 'STAGE_NOT_THREE_STAR') {
        showToast('Earn 3★ on this stage first to unlock Sweep!', 'warn');
      }
      return;
    }

    SoundFX.victory();
    AppState.lastSweptStageId = stageId;
    renderCampaignScreen();
    openSweepResultModal(res);
  }

  function renderRelicLootCardHTML(relic) {
    const slotDef = RELIC_SLOTS[relic.slot];
    const setDef = RELIC_SETS[relic.setId];
    const mainStat = getRelicMainStat(relic);
    const subs = getRelicSubstats(relic).map((s) => s.formatted).join(' • ');
    const rStyle = RARITY_STYLES[relic.rarity] || RARITY_STYLES[RARITY.RARE];
    const name = getRelicName(relic.setId, relic.slot);

    return `
      <div class="rq-well-recessed relic-loot-card flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 border ${rStyle.border}">
        <div class="flex items-center gap-2.5 min-w-0">
          <div class="relic-slot-emblem-stage shrink-0">
            ${renderRelicSetEmblemHTML(relic.setId, 'relic-emblem-md')}
            <span class="relic-slot-type-pip text-amber-200" title="${slotDef.name}">${renderIconGlyph(slotDef.icon, 'rq-icon-xs')}</span>
          </div>
          <div class="min-w-0">
            <div class="flex items-center gap-1.5">
              <span class="px-1.5 py-0.2 rounded border text-[8px] font-extrabold ${rStyle.badge}">${relic.rarity}</span>
              <span class="text-[11px] font-extrabold text-white truncate">${name}</span>
            </div>
            <div class="text-[9.5px] text-slate-400 truncate">${setDef.name} Set${setDef.isMechanical ? ` (${setDef.bonusLabel})` : ''}${subs ? ` • ${subs}` : ''}</div>
          </div>
        </div>
        <div class="text-right shrink-0">
          <div class="text-[11px] font-extrabold text-amber-200">+${fmtNum(mainStat.value)}</div>
          <div class="text-[8.5px] font-bold text-slate-400 uppercase">${mainStat.label}</div>
        </div>
      </div>
    `;
  }

  function openSweepResultModal(res) {
    const modal = $('sweep-result-modal');
    if (!modal || !res) return;

    $('sweep-modal-title').textContent = `Stage ${res.stage.id} ${res.stage.name} ×${res.runs}`;
    const salvageInfo = economy.getSalvageableUnusedRares();
    const rarityRank = { [RARITY.MYTHIC]: 3, [RARITY.EPIC]: 2, [RARITY.RARE]: 1 };
    const sortedRelics = [...res.relicsDropped].sort((a, b) => (rarityRank[b.rarity] || 0) - (rarityRank[a.rarity] || 0));

    $('sweep-modal-body').innerHTML = `
      <div class="rq-well-recessed grid grid-cols-2 gap-2 rounded-xl p-3">
        <div class="text-center">
          <div class="text-amber-300">${renderUiIcon('gold', 'rq-icon-sm')}</div>
          <div class="text-sm font-extrabold text-amber-300">+${fmtNum(res.totalGold)}</div>
          <div class="text-[9.5px] text-amber-100/60">Gold Earned</div>
        </div>
        <div class="text-center">
          <div class="text-emerald-300">${renderUiIcon('xp', 'rq-icon-sm')}</div>
          <div class="text-sm font-extrabold text-emerald-300">+${fmtNum(res.totalXp)}</div>
          <div class="text-[9.5px] text-amber-100/60">Aether XP</div>
        </div>
        <div class="col-span-2 text-center text-[9.5px] text-amber-100/65 pt-1.5 border-t border-amber-500/20">
          ${renderUiIcon('ticket', 'rq-icon-xs text-amber-300')} <b class="text-amber-200">${res.remainingSweeps}/${ECONOMY_CONFIG.DAILY_SWEEP_LIMIT}</b> Sweeps left today • Earn ${renderUiIcon('gem', 'rq-icon-xs text-sky-300')} Gems via First Clears &amp; Daily Missions
        </div>
      </div>

      <div class="space-y-1.5">
        <div class="flex items-center justify-between">
          <span class="text-[10px] font-extrabold uppercase tracking-wider text-amber-200">Relic Drops (${sortedRelics.length})</span>
          ${salvageInfo.count > 0 ? `
            <button id="btn-sweep-salvage-rares" class="px-2 py-0.5 rounded-md bg-rose-500/15 border border-rose-400/35 text-rose-200 text-[9.5px] font-extrabold hover:bg-rose-500/25 transition inline-flex items-center gap-1">
              ${renderUiIcon('salvage', 'rq-icon-xs')} Salvage ${salvageInfo.count} Rare +0 (+${renderUiIcon('gold', 'rq-icon-xs')}${fmtNum(salvageInfo.totalGold)})
            </button>
          ` : ''}
        </div>
        <div class="space-y-1.5 max-h-56 overflow-y-auto scroll-area pr-0.5">
          ${sortedRelics.map((r) => renderRelicLootCardHTML(r)).join('')}
        </div>
      </div>
    `;

    const canAgain = res.remainingSweeps > 0;
    const againCount = Math.min(res.runs, res.remainingSweeps);
    $('sweep-modal-footer').innerHTML = `
      ${canAgain ? `
        <button id="btn-sweep-again" class="flex-1 py-2 rounded-xl rq-btn-bronze text-amber-100 text-xs font-extrabold transition inline-flex items-center justify-center gap-1">
          ${renderUiIcon('spark', 'rq-icon-xs text-amber-300')} Sweep Again (×${againCount})
        </button>
      ` : ''}
      <button id="btn-sweep-done" class="flex-1 py-2 rounded-xl btn-gold text-xs font-extrabold">
        Done
      </button>
    `;

    modal.classList.remove('hidden');

    const btnSalvage = $('btn-sweep-salvage-rares');
    if (btnSalvage) {
      btnSalvage.addEventListener('click', () => {
        const sRes = economy.salvageUnusedRares();
        if (sRes.ok) {
          SoundFX.levelUp();
          showToast(`Salvaged ${sRes.count} Rare +0 for +${fmtNum(sRes.dustEarned)} Dust & +${fmtNum(sRes.goldEarned)} Gold!`, 'success');
          btnSalvage.remove();
        }
      });
    }

    const btnAgain = $('btn-sweep-again');
    if (btnAgain) {
      btnAgain.addEventListener('click', () => {
        executeStageSweep(res.stage.id, againCount);
      });
    }

    $('btn-sweep-done')?.addEventListener('click', () => {
      SoundFX.click();
      closeSweepResultModal();
    });
  }

  function closeSweepResultModal() {
    $('sweep-result-modal')?.classList.add('hidden');
  }

  // ========================================================================
  // DAILY MISSIONS MODAL
  // ========================================================================

  function openDailiesModal() {
    AppState.lastDailyBonusRelic = null;
    $('dailies-modal')?.classList.remove('hidden');
    renderDailiesModal();
  }

  function closeDailiesModal() {
    AppState.lastDailyBonusRelic = null;
    $('dailies-modal')?.classList.add('hidden');
  }

  function renderDailiesModal() {
    const status = economy.getDailyTasksStatus();
    const subtitle = $('dailies-subtitle');
    if (subtitle) {
      subtitle.textContent = `${status.livenessPoints}/${status.livenessGoal} Activity pts (${status.completedBaseCount}/${status.totalTasksCount} tasks) • Resets daily`;
    }

    const claimAllBtn = $('btn-claim-all-dailies');
    if (claimAllBtn) {
      claimAllBtn.classList.toggle('hidden', status.claimableCount < 1);
      claimAllBtn.textContent = status.claimableCount > 1 ? `Claim All (${status.claimableCount})` : 'Claim All';
    }

    const bonusBannerHTML = AppState.lastDailyBonusRelic
      ? `
        <div class="rounded-xl bg-amber-500/10 border border-amber-400/45 p-2.5 space-y-1.5">
          <div class="text-[10px] font-extrabold uppercase tracking-wider text-amber-300 inline-flex items-center gap-1">${renderUiIcon('crown', 'rq-icon-xs')} Grand Activity Relic Earned!</div>
          ${renderRelicLootCardHTML(AppState.lastDailyBonusRelic)}
        </div>
      `
      : '';

    const livenessChestArtMap = {
      liveness_40: 'assets/ui/chest_tier_bronze.webp',
      liveness_70: 'assets/ui/chest_tier_epic.webp',
      liveness_100: 'assets/ui/chest_tier_grand.webp',
    };
    const livenessCardHTML = `
      <div class="liveness-card rq-well-recessed rounded-2xl p-3 space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <div>
            <div class="text-[9.5px] font-extrabold uppercase tracking-wider text-amber-300 inline-flex items-center gap-1">${renderUiIcon('flame', 'rq-icon-xs')} Daily Activity Chests</div>
            <div class="text-[10px] text-amber-100/70">Finish any 4 of ${status.totalTasksCount} tasks (100/${status.maxLivenessPoints} pts) — skip Summon anytime!</div>
          </div>
          <span class="rq-well-pill px-2 py-0.5 rounded-full text-amber-200 text-[11px] font-extrabold shrink-0 tabular-nums">
            ${status.livenessPoints} pts
          </span>
        </div>

        <div class="summon-pity-track w-full h-2 rounded-full overflow-hidden">
          <div class="summon-pity-fill h-full transition-all duration-300" style="width:${status.livenessPct}%"></div>
        </div>

        <div class="grid grid-cols-3 gap-1.5">
          ${(status.chests || []).map((ch, idx) => {
            const rewardSummary = [
              ch.rewards?.gems ? `${renderUiIcon('gem', 'rq-icon-xs text-sky-300')}${ch.rewards.gems}` : '',
              ch.rewards?.gold ? `${renderUiIcon('gold', 'rq-icon-xs text-amber-300')}${fmtNum(ch.rewards.gold)}` : '',
              ch.rewards?.xp ? `${renderUiIcon('xp', 'rq-icon-xs text-emerald-300')}${fmtNum(ch.rewards.xp)}` : '',
              ch.rewards?.universalShards ? `${renderUiIcon('shard', 'rq-icon-xs text-amber-300')}+${ch.rewards.universalShards}` : '',
              ch.rewardRelic ? `${renderUiIcon('chest', 'rq-icon-xs text-purple-300')}Epic+` : '',
            ].filter(Boolean).join(' ');
            const chestImg = livenessChestArtMap[ch.id] || (idx === 0 ? 'assets/ui/chest_tier_bronze.webp' : idx === 1 ? 'assets/ui/chest_tier_epic.webp' : 'assets/ui/chest_tier_grand.webp');
            const cls = ch.claimed
              ? 'is-claimed'
              : ch.canClaim
                ? 'is-claimable ready-chest-glow ui-sheen cursor-pointer'
                : 'is-locked';
            return `
              <button type="button" data-claim-liveness="${ch.id}" class="btn-claim-liveness liveness-chest-tile rounded-xl border px-2 py-2 flex flex-col items-center justify-center gap-0.5 text-center transition ${cls}" ${ch.canClaim ? '' : 'disabled'}>
                <span class="liveness-chest-art">
                  <img src="${chestImg}" alt="${ch.name}" class="liveness-chest-img" width="28" height="28" onerror="this.style.display='none';this.nextElementSibling.classList.remove('hidden');" />
                  <span class="hidden">${renderIconGlyph(ch.icon, 'rq-icon-sm text-amber-300')}</span>
                  ${ch.claimed ? '<span class="liveness-chest-check">✓</span>' : ''}
                </span>
                <span class="text-[9.5px] font-extrabold tabular-nums">${ch.pointsRequired} pts</span>
                <span class="text-[8px] font-bold leading-tight truncate w-full">${ch.claimed ? 'Claimed' : ch.canClaim ? 'Tap Claim!' : rewardSummary}</span>
              </button>
            `;
          }).join('')}
        </div>
      </div>
    `;

    const checkIn = economy.getDailyCheckInStatus ? economy.getDailyCheckInStatus() : null;
    const checkInCardHTML = checkIn ? `
      <div class="checkin-card rq-well-recessed rounded-2xl p-2.5 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <div class="min-w-0">
            <div class="text-[9.5px] font-extrabold uppercase tracking-wider text-amber-300 inline-flex items-center gap-1">${renderUiIcon('calendar', 'rq-icon-xs text-amber-300')} 7-Day Reliquary Check-In</div>
            <div class="text-[10px] text-amber-100/70 truncate">${checkIn.canClaim ? `Day ${checkIn.activeDayNumber} ready — ${checkIn.activeDayDef?.label || ''}` : (checkIn.claimedDays >= 7 ? 'Cycle complete! Day 1 unlocks tomorrow.' : `Day ${checkIn.claimedDays}/7 claimed today — return tomorrow!`)}</div>
          </div>
          ${checkIn.canClaim
            ? `<button type="button" id="btn-claim-checkin" class="btn-gold btn-cta-sheen px-3 py-1 rounded-lg text-[10.5px] font-extrabold shrink-0">Claim Day ${checkIn.activeDayNumber}</button>`
            : `<span class="px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[9.5px] font-extrabold shrink-0">✓ Done</span>`}
        </div>
        <div class="checkin-grid">
          ${checkIn.days.map((d) => {
            const tileCls = d.state === 'claimed'
              ? 'is-claimed'
              : d.state === 'ready'
                ? 'is-ready'
                : 'is-upcoming';
            const iconHTML = d.isGrand
              ? `<span class="checkin-grand-art">
                   <img src="assets/ui/chest_tier_grand.webp" alt="Day 7 Grand Chest" class="checkin-grand-img" width="22" height="22" onerror="this.style.display='none';this.nextElementSibling.classList.remove('hidden');" />
                   <span class="hidden">${renderUiIcon('crown', 'rq-icon-sm')}</span>
                   ${d.state === 'claimed' ? '<span class="liveness-chest-check">✓</span>' : ''}
                 </span>`
              : (d.state === 'claimed' ? '✓' : renderUiIcon(d.icon, 'rq-icon-sm'));
            return `
              <button type="button" class="checkin-tile ${tileCls} ${d.isGrand ? 'is-grand' : ''}" data-checkin-day="${d.day}" ${d.state === 'ready' ? '' : 'disabled'} title="Day ${d.day}: ${d.label}">
                <span class="checkin-day-tag">D${d.day}</span>
                <span class="checkin-icon">${iconHTML}</span>
                <span class="checkin-label">${d.state === 'claimed' ? 'Claimed' : d.shortLabel}</span>
              </button>
            `;
          }).join('')}
        </div>
      </div>
    ` : '';

    $('dailies-modal-body').innerHTML = `
      ${bonusBannerHTML}
      ${checkInCardHTML}
      ${livenessCardHTML}
      ${status.tasks.map((task) => {
        const pct = Math.min(100, Math.round((task.progress / task.target) * 100));
        const rewardPills = [`<span class="text-amber-200 font-extrabold">+${task.points} pts</span>`];
        if (task.rewards?.gold) rewardPills.push(`<span class="text-amber-300 inline-flex items-center gap-0.5">${renderUiIcon('gold', 'rq-icon-xs')} ${fmtNum(task.rewards.gold)}</span>`);
        if (task.rewards?.xp) rewardPills.push(`<span class="text-emerald-300 inline-flex items-center gap-0.5">${renderUiIcon('xp', 'rq-icon-xs')} ${fmtNum(task.rewards.xp)}</span>`);
        if (task.rewards?.gems) rewardPills.push(`<span class="text-sky-300 inline-flex items-center gap-0.5">${renderUiIcon('gem', 'rq-icon-xs')} ${fmtNum(task.rewards.gems)}</span>`);
        if (task.rewardRelic) rewardPills.push(`<span class="text-purple-300 inline-flex items-center gap-0.5">${renderUiIcon('chest', 'rq-icon-xs')} Epic+ Relic</span>`);

        let actionHTML = '';
        if (task.claimed) {
          actionHTML = `<span class="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[10px] font-extrabold shrink-0">✓ Claimed</span>`;
        } else if (task.canClaim) {
          actionHTML = `<button data-claim-daily="${task.id}" class="btn-claim-daily px-3 py-1.5 rounded-xl btn-gold btn-cta-sheen text-[10.5px] font-extrabold shrink-0">Claim</button>`;
        } else if (task.goTab) {
          actionHTML = `<button data-go-tab="${task.goTab}" ${task.goSubTab ? `data-go-sub="${task.goSubTab}"` : ''} class="btn-go-daily rq-btn-bronze px-2.5 py-1.5 rounded-xl text-[10px] font-extrabold shrink-0 transition">Go →</button>`;
        } else {
          actionHTML = `<span class="rq-well-pill px-2 py-1 rounded-lg text-amber-100/60 text-[10px] font-bold shrink-0">${task.progress}/${task.target}</span>`;
        }

        return `
          <div class="daily-task-card rounded-2xl border p-3 space-y-2 transition ${
            task.canClaim
              ? 'is-claimable'
              : task.claimed
                ? 'is-claimed'
                : ''
          }">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2 min-w-0">
                <span class="rq-well-recessed w-8 h-8 rounded-xl flex items-center justify-center text-amber-300 shrink-0">${renderIconGlyph(task.icon, 'rq-icon-md')}</span>
                <div class="min-w-0">
                  <div class="text-xs font-extrabold text-amber-50 truncate">${task.title}</div>
                  <div class="text-[10px] text-amber-100/60 truncate">${task.description}</div>
                </div>
              </div>
              ${actionHTML}
            </div>
            <div class="space-y-1">
              <div class="flex items-center justify-between text-[10px] font-bold">
                <div class="flex items-center gap-2 flex-wrap">${rewardPills.join('')}</div>
                <span class="${task.completed ? 'text-emerald-300' : 'text-amber-100/60'}">${task.progress}/${task.target}</span>
              </div>
              <div class="summon-pity-track w-full h-1.5 rounded-full overflow-hidden">
                <div class="h-full transition-all duration-300 ${
                  task.claimed ? 'bg-emerald-500/60' : task.completed ? 'bg-gradient-to-r from-amber-400 to-emerald-400' : 'summon-pity-fill'
                }" style="width: ${pct}%"></div>
              </div>
            </div>
          </div>
        `;
      }).join('')}
    `;

    const handleCheckInClaim = () => {
      const res = economy.claimDailyCheckIn ? economy.claimDailyCheckIn() : { ok: false };
      if (res.ok) {
        SoundFX.playUiChime();
        if (res.droppedRelic) AppState.lastDailyBonusRelic = res.droppedRelic;
        const summary = formatCheckInClaimSummary(res);
        showToast(`Day ${res.dayDef.day} Check-In: ${summary}`, 'success');
        renderDailiesModal();
        if (AppState.activeTab === 'summon') renderSummonScreen();
        if (AppState.activeTab === 'squad') renderSquadScreen();
      }
    };
    $('dailies-modal-body').querySelector('#btn-claim-checkin')?.addEventListener('click', handleCheckInClaim);
    $('dailies-modal-body').querySelector('.checkin-tile.is-ready')?.addEventListener('click', handleCheckInClaim);

    $('dailies-modal-body').querySelectorAll('.btn-claim-liveness').forEach((btn) => {
      btn.addEventListener('click', () => {
        const chestId = btn.dataset.claimLiveness;
        const res = economy.claimDailyLivenessChest(chestId);
        if (res.ok) {
          SoundFX.playUiChime();
          if (res.droppedRelic) AppState.lastDailyBonusRelic = res.droppedRelic;
          const parts = [];
          if (res.gold) parts.push(`+${fmtNum(res.gold)} Gold`);
          if (res.xp) parts.push(`+${fmtNum(res.xp)} XP`);
          if (res.gems) parts.push(`+${fmtNum(res.gems)} Gems`);
          if (res.universalShards) parts.push(`+${res.universalShards} Shards`);
          if (res.droppedRelic) parts.push(`+${res.droppedRelic.rarity} Relic!`);
          showToast(`${res.chest.name}: ${parts.join(' • ')}`, 'success');
          renderDailiesModal();
          if (AppState.activeTab === 'summon') renderSummonScreen();
          if (AppState.activeTab === 'squad') renderSquadScreen();
        }
      });
    });

    $('dailies-modal-body').querySelectorAll('.btn-claim-daily').forEach((btn) => {
      btn.addEventListener('click', () => {
        const taskId = btn.dataset.claimDaily;
        const res = economy.claimDailyTask(taskId);
        if (res.ok) {
          SoundFX.playUiChime();
          if (res.droppedRelic) {
            AppState.lastDailyBonusRelic = res.droppedRelic;
          }
          const parts = [];
          if (res.gold) parts.push(`+${fmtNum(res.gold)} Gold`);
          if (res.xp) parts.push(`+${fmtNum(res.xp)} XP`);
          if (res.gems) parts.push(`+${fmtNum(res.gems)} Gems`);
          if (res.droppedRelic) parts.push(`+${res.droppedRelic.rarity} Relic!`);
          showToast(`Daily claimed: ${parts.join(' • ')}`, 'success');
          renderDailiesModal();
          if (AppState.activeTab === 'summon') renderSummonScreen();
          if (AppState.activeTab === 'squad') renderSquadScreen();
        }
      });
    });

    $('dailies-modal-body').querySelectorAll('.btn-go-daily').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetTab = btn.dataset.goTab;
        const targetSub = btn.dataset.goSub;
        closeDailiesModal();
        if (targetTab) switchTab(targetTab);
        if (targetTab === 'campaign' && targetSub) switchRealmsSubTab(targetSub);
      });
    });
  }

  // ========================================================================
  // INITIALIZATION & GLOBAL EVENT BINDING
  // ========================================================================

  function wireGlobalHandlers() {
    // Left Nav Tabs (exclude direct-action plaques like #nav-btn-forge)
    document.querySelectorAll('.nav-btn[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Slide-Over Utility Drawer
    $('btn-open-utility-drawer')?.addEventListener('click', () => {
      if (AppState.utilityDrawerOpen) SoundFX.playUiClose();
      else SoundFX.playUiTab();
      setUtilityDrawerOpen(!AppState.utilityDrawerOpen);
    });
    $('btn-close-utility-drawer')?.addEventListener('click', () => {
      SoundFX.playUiClose();
      setUtilityDrawerOpen(false);
    });
    $('utility-drawer-backdrop')?.addEventListener('click', () => {
      SoundFX.playUiClose();
      setUtilityDrawerOpen(false);
    });

    // Audio Mixer Popover & Settings Volume Controls (Synced + Persisted)
    const audioPopover = $('audio-mixer-popover');
    const setAudioPopoverOpen = (open) => {
      if (!audioPopover) return;
      audioPopover.classList.toggle('hidden', !open);
      const expanded = open ? 'true' : 'false';
      $('btn-sfx-toggle')?.setAttribute('aria-expanded', expanded);
      $('btn-battle-sfx-toggle')?.setAttribute('aria-expanded', expanded);
    };

    const syncAudioControlsUI = () => {
      const bgmPct = Math.round(BgmPlayer.volume * 100);
      const sfxPct = Math.round(SoundFX.volume * 100);
      const bgmMuted = !BgmPlayer.enabled || bgmPct === 0;
      const sfxMuted = !SoundFX.enabled || sfxPct === 0;
      const allMuted = bgmMuted && sfxMuted;
      const headerIconHTML = renderUiIcon(allMuted ? 'mute' : 'sound', 'rq-icon-md');
      const battleHeaderIconHTML = renderUiIcon(allMuted ? 'mute' : 'sound', 'rq-icon-sm');

      if ($('sfx-icon')) $('sfx-icon').innerHTML = headerIconHTML;
      if ($('battle-sfx-icon')) $('battle-sfx-icon').innerHTML = battleHeaderIconHTML;
      if ($('title-audio-icon')) $('title-audio-icon').innerHTML = battleHeaderIconHTML;
      const titleAudioBtn = $('btn-title-audio-toggle');
      if (titleAudioBtn) {
        titleAudioBtn.classList.toggle('is-muted', allMuted);
        titleAudioBtn.setAttribute('aria-pressed', allMuted ? 'true' : 'false');
        titleAudioBtn.title = allMuted ? 'Unmute Audio' : 'Mute Audio';
      }

      const bgmIconHTML = renderUiIcon(bgmMuted ? 'mute' : 'music', 'rq-icon-sm');
      const sfxIconHTML = renderUiIcon(sfxMuted ? 'mute' : 'sound', 'rq-icon-sm');

      ['btn-popover-bgm-mute', 'btn-settings-bgm-mute'].forEach((id) => {
        const el = $(id);
        if (!el) return;
        el.innerHTML = bgmIconHTML;
        el.classList.toggle('is-muted', bgmMuted);
      });
      ['btn-popover-sfx-mute', 'btn-settings-sfx-mute'].forEach((id) => {
        const el = $(id);
        if (!el) return;
        el.innerHTML = sfxIconHTML;
        el.classList.toggle('is-muted', sfxMuted);
      });

      ['slider-popover-bgm', 'slider-settings-bgm'].forEach((id) => {
        const el = $(id);
        if (!el) return;
        el.value = String(bgmPct);
        el.style.setProperty('--slider-pct', `${bgmPct}%`);
        el.classList.toggle('is-muted', bgmMuted);
      });
      ['slider-popover-sfx', 'slider-settings-sfx'].forEach((id) => {
        const el = $(id);
        if (!el) return;
        el.value = String(sfxPct);
        el.style.setProperty('--slider-pct', `${sfxPct}%`);
        el.classList.toggle('is-muted', sfxMuted);
      });

      ['val-popover-bgm', 'val-settings-bgm'].forEach((id) => {
        if ($(id)) $(id).textContent = `${bgmPct}%`;
      });
      ['val-popover-sfx', 'val-settings-sfx'].forEach((id) => {
        if ($(id)) $(id).textContent = `${sfxPct}%`;
      });
    };
    syncAudioControlsUI();

    const toggleAudioPopover = (e) => {
      e.stopPropagation();
      const willOpen = audioPopover?.classList.contains('hidden');
      if (willOpen && AppState.utilityDrawerOpen) setUtilityDrawerOpen(false);
      setAudioPopoverOpen(Boolean(willOpen));
      SoundFX.click();
    };
    $('btn-sfx-toggle')?.addEventListener('click', toggleAudioPopover);
    $('btn-battle-sfx-toggle')?.addEventListener('click', toggleAudioPopover);
    $('btn-title-audio-toggle')?.addEventListener('click', () => {
      const bgmMuted = !BgmPlayer.enabled || Math.round(BgmPlayer.volume * 100) === 0;
      const sfxMuted = !SoundFX.enabled || Math.round(SoundFX.volume * 100) === 0;
      const allMuted = bgmMuted && sfxMuted;
      if (allMuted) {
        if (BgmPlayer.volume <= 0) BgmPlayer.setVolume(0.55);
        if (SoundFX.volume <= 0) SoundFX.setVolume(0.75);
        SoundFX.enabled = true;
        BgmPlayer.setEnabled(true);
        SoundFX.unlock();
        BgmPlayer.unlock();
        SoundFX.click();
      } else {
        BgmPlayer.setEnabled(false);
        SoundFX.enabled = false;
      }
      syncAudioControlsUI();
      saveBattlePrefs();
    });
    $('btn-title-enter')?.addEventListener('click', () => {
      dismissTitleScreen();
    });
    document.addEventListener('keydown', (e) => {
      if (AppState.titleDismissed || AppState.titleDismissing) return;
      const overlay = $('title-screen-overlay');
      if (!overlay || overlay.classList.contains('hidden')) return;
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const active = document.activeElement;
      if (active && active !== document.body && active !== $('btn-title-enter')) {
        return;
      }
      e.preventDefault();
      dismissTitleScreen();
    });
    $('btn-close-audio-popover')?.addEventListener('click', () => {
      SoundFX.playUiClose();
      setAudioPopoverOpen(false);
    });

    // Close Audio Mixer Popover when clicking outside or pressing Escape
    document.addEventListener('click', (e) => {
      if (!audioPopover || audioPopover.classList.contains('hidden')) return;
      if (audioPopover.contains(e.target)) return;
      if ($('btn-sfx-toggle')?.contains(e.target) || $('btn-battle-sfx-toggle')?.contains(e.target)) return;
      setAudioPopoverOpen(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && audioPopover && !audioPopover.classList.contains('hidden')) {
        setAudioPopoverOpen(false);
      }
    });

    const toggleBgmMute = () => {
      if (!BgmPlayer.enabled && BgmPlayer.volume <= 0) {
        BgmPlayer.setVolume(0.55);
      }
      BgmPlayer.setEnabled(!BgmPlayer.enabled);
      syncAudioControlsUI();
      saveBattlePrefs();
      SoundFX.click();
      showToast(BgmPlayer.enabled ? 'Music enabled' : 'Music muted', 'info');
    };
    const toggleSfxMute = () => {
      if (!SoundFX.enabled && SoundFX.volume <= 0) {
        SoundFX.setVolume(0.75);
      }
      SoundFX.enabled = !SoundFX.enabled;
      syncAudioControlsUI();
      saveBattlePrefs();
      if (SoundFX.enabled) SoundFX.click();
      showToast(SoundFX.enabled ? 'Sound FX enabled' : 'Sound FX muted', 'info');
    };

    ['btn-popover-bgm-mute', 'btn-settings-bgm-mute'].forEach((id) => {
      $(id)?.addEventListener('click', toggleBgmMute);
    });
    ['btn-popover-sfx-mute', 'btn-settings-sfx-mute'].forEach((id) => {
      $(id)?.addEventListener('click', toggleSfxMute);
    });

    const handleBgmSliderInput = (e) => {
      const pct = Math.max(0, Math.min(100, Number(e.target.value) || 0));
      const nextVol = pct / 100;
      if (pct > 0 && !BgmPlayer.enabled) {
        BgmPlayer.enabled = true;
      }
      BgmPlayer.setVolume(nextVol);
      syncAudioControlsUI();
      saveBattlePrefs();
    };
    const handleSfxSliderInput = (e) => {
      const pct = Math.max(0, Math.min(100, Number(e.target.value) || 0));
      const nextVol = pct / 100;
      if (pct > 0 && !SoundFX.enabled) {
        SoundFX.enabled = true;
      }
      SoundFX.setVolume(nextVol);
      syncAudioControlsUI();
      saveBattlePrefs();
    };

    ['slider-popover-bgm', 'slider-settings-bgm'].forEach((id) => {
      $(id)?.addEventListener('input', handleBgmSliderInput);
    });
    ['slider-popover-sfx', 'slider-settings-sfx'].forEach((id) => {
      $(id)?.addEventListener('input', handleSfxSliderInput);
      $(id)?.addEventListener('change', () => {
        if (SoundFX.enabled && SoundFX.volume > 0) SoundFX.click();
      });
    });

    // Pinned World Boss Top Raid HUD (click or keyboard to inspect colossal boss)
    const inspectWorldBossFromHud = (e) => {
      const uid = $('world-boss-hud')?.dataset?.bossUnitId;
      if (!uid) return;
      e.stopPropagation();
      SoundFX.click();
      openBattleUnitInspector(uid);
    };
    $('world-boss-hud')?.addEventListener('click', inspectWorldBossFromHud);
    $('world-boss-hud')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        inspectWorldBossFromHud(e);
      }
    });

    // Battle: 3-State Combat Mode Toggle (SEMI Tap-to-Ult -> AUTO -> MANUAL)
    const syncAutoModeButton = () => {
      const btn = $('btn-auto-toggle');
      if (!btn) return;
      AppState.autoBattle = AppState.autoMode !== 'manual';
      if (AppState.autoMode === 'semi') {
        btn.className = 'btn-gold px-2.5 py-1 rounded-lg text-xs font-extrabold tracking-wide flex items-center gap-1.5';
        btn.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-amber-950 inline-block"></span> SEMI';
        btn.title = 'Semi-Auto: Basics auto-play, tap glowing portraits to fire Ultimates in combo order';
      } else if (AppState.autoMode === 'auto') {
        btn.className = 'rq-btn-emerald px-2.5 py-1 rounded-lg text-xs font-extrabold tracking-wide flex items-center gap-1.5';
        btn.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-emerald-200 inline-block"></span> AUTO';
        btn.title = 'Full Auto: Basics and Ultimates auto-play';
      } else {
        btn.className = 'rq-btn-bronze px-2.5 py-1 rounded-lg text-xs font-extrabold tracking-wide flex items-center gap-1.5 text-amber-100';
        btn.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-amber-400/80 inline-block"></span> MANUAL';
        btn.title = 'Manual: Pause on every player turn';
      }
    };
    syncAutoModeButton();

    $('btn-auto-toggle').addEventListener('click', () => {
      SoundFX.click();
      AppState.autoMode = AppState.autoMode === 'semi'
        ? 'auto'
        : AppState.autoMode === 'auto'
          ? 'manual'
          : 'semi';
      syncAutoModeButton();
      saveBattlePrefs();
      // If currently paused in Manual and switched to SEMI/AUTO, immediately resume
      if (AppState.autoMode !== 'manual' && AppState.battleStatus === 'WAITING_INPUT' && AppState.battleSession?.currentActor) {
        const actor = AppState.battleSession.currentActor;
        const useUlt = AppState.autoMode === 'auto' && actor.rage >= getUnitMaxRage(actor);
        handleManualAction(useUlt);
      }
      renderUltPortraitDock();
    });

    // Battle: 1x / 2x / 3x Speed Toggle (Persisted in localStorage)
    const syncSpeedButton = () => {
      const btn = $('btn-speed-toggle');
      if (!btn) return;
      btn.textContent = `${AppState.speedMult}x`;
      if (AppState.speedMult === 3) {
        btn.className = 'btn-speed-3x px-2.5 py-1 rounded-lg text-xs font-extrabold';
        btn.title = 'Combat Speed: 3x Turbo (click for 1x)';
      } else if (AppState.speedMult === 2) {
        btn.className = 'btn-gold px-2.5 py-1 rounded-lg text-xs font-extrabold';
        btn.title = 'Combat Speed: 2x Fast (click for 3x)';
      } else {
        btn.className = 'btn-steel px-2 py-1 rounded-lg text-xs font-extrabold text-amber-200';
        btn.title = 'Combat Speed: 1x Normal (click for 2x)';
      }
    };
    syncSpeedButton();

    $('btn-speed-toggle').addEventListener('click', () => {
      SoundFX.click();
      AppState.speedMult = AppState.speedMult === 1 ? 2 : AppState.speedMult === 2 ? 3 : 1;
      syncSpeedButton();
      saveBattlePrefs();
    });

    // Battle: Return to Realms Staging Hub
    $('btn-battle-return-realms')?.addEventListener('click', () => {
      SoundFX.playUiClose();
      returnToRealms();
    });

    // Battle: Instant Skip Button (Arena, Friend Duel, cleared Campaign/Nightmare, Spire < bestFloor)
    $('btn-battle-skip')?.addEventListener('click', () => {
      skipCurrentBattle();
    });

    // Battle: Weekly Anomaly Popover Toggle (Spire & World Boss Only)
    $('battle-anomaly-pill')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const pop = $('battle-anomaly-popover');
      const pill = $('battle-anomaly-pill');
      const session = AppState.battleSession;
      const anomaly = session?.weeklyAnomaly;
      if (!pop || !pill || !anomaly) return;
      const willOpen = pop.classList.contains('hidden');
      if (!willOpen) {
        SoundFX.playUiClose();
        closeBattleAnomalyPopover();
        return;
      }
      SoundFX.playUiLatch();
      setBattleLogOpen(false);
      closeBattleUnitInspector();
      const weather = session.fieldModifier;
      pop.innerHTML = `
        <div class="battle-anomaly-pop-head">
          <span class="battle-anomaly-pop-title">${renderUiIcon(anomaly.icon || 'spark', 'rq-icon-xs text-amber-300')} ${anomaly.name}</span>
          <button type="button" id="btn-close-battle-anomaly-pop" class="battle-anomaly-pop-close rq-btn-bronze" aria-label="Close">✕</button>
        </div>
        <div class="battle-anomaly-pop-kicker">Weekly Reliquary Boon (Your Squad)</div>
        <p class="battle-anomaly-pop-desc">${anomaly.description}</p>
        ${anomaly.tip ? `<div class="battle-anomaly-pop-tip">${renderUiIcon('tip', 'rq-icon-xs text-amber-300')} <span>${anomaly.tip}</span></div>` : ''}
        ${weather ? `<div class="battle-anomaly-pop-weather">${renderIconGlyph(weather.icon, 'rq-icon-xs')} <b>${weather.name}:</b> ${weather.short || weather.description}</div>` : ''}
      `;
      pop.classList.remove('hidden');
      pill.setAttribute('aria-expanded', 'true');
      pill.classList.add('is-open');
      $('btn-close-battle-anomaly-pop')?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        SoundFX.playUiClose();
        closeBattleAnomalyPopover();
      });
    });

    // Battle: Detailed Combat Log Drawer Toggle
    $('btn-battle-log-toggle')?.addEventListener('click', (e) => {
      e.stopPropagation();
      closeBattleAnomalyPopover();
      if (AppState.battleLogOpen) SoundFX.playUiClose();
      else SoundFX.playUiLatch();
      setBattleLogOpen(!AppState.battleLogOpen);
    });
    $('btn-close-battle-log')?.addEventListener('click', () => {
      SoundFX.playUiClose();
      setBattleLogOpen(false);
    });

    // Battle: Restart Current Stage / Mode
    $('btn-battle-restart').addEventListener('click', () => {
      SoundFX.playUiFight();
      const ctx = AppState.battleContext || {};
      const mode = ctx.mode || 'campaign';
      if (mode === 'spire' && ctx.spireFloor) {
        enterRealmBattle({ mode: 'spire', spireFloor: ctx.spireFloor, returnSubTab: 'spire' });
      } else if (mode === 'worldboss') {
        enterRealmBattle({ mode: 'worldboss', returnSubTab: 'worldboss' });
      } else if (mode === 'friend_duel' && ctx.duelChallenge) {
        enterRealmBattle({ mode: 'friend_duel', duelChallenge: ctx.duelChallenge, duelWeatherId: ctx.duelWeatherId, returnSubTab: 'arena' });
      } else if (mode === 'nightmare') {
        enterRealmBattle({ mode: 'nightmare', stageIndex: AppState.selectedNightmareIndex, useResolveBuff: Boolean(ctx.hasResolveBuff), returnSubTab: 'campaign' });
      } else if (mode === 'arena' && ctx.arenaOpponentId) {
        enterRealmBattle({ mode: 'arena', arenaOpponentId: ctx.arenaOpponentId, returnSubTab: 'arena' });
      } else {
        enterRealmBattle({ mode: 'campaign', stageIndex: AppState.selectedStageIndex, useResolveBuff: Boolean(ctx.hasResolveBuff), returnSubTab: 'campaign' });
      }
    });

    // Battle: Tap Turn-Order portrait to inspect any unit (ally, foe, or boss)
    $('turn-order-bar').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-inspect-unit]');
      if (!btn) return;
      e.stopPropagation();
      SoundFX.click();
      setBattleLogOpen(false);
      openBattleUnitInspector(btn.dataset.inspectUnit);
    });

    // Battle: Dismiss unit inspector, anomaly popover, or combat log drawer when tapping empty arena space or pressing Escape
    $('battle-arena').addEventListener('click', (e) => {
      if (!$('battle-anomaly-popover')?.classList.contains('hidden') && !e.target.closest('#battle-anomaly-popover') && !e.target.closest('#battle-anomaly-pill')) {
        closeBattleAnomalyPopover();
      }
      if (AppState.battleLogOpen && !e.target.closest('#battle-log-drawer') && !e.target.closest('#btn-battle-log-toggle')) {
        setBattleLogOpen(false);
      }
      if (!AppState.inspectingBattleUnitId) return;
      if (e.target.closest('#battle-unit-inspector') || e.target.closest('.unit-tile') || e.target.closest('#world-boss-hud')) return;
      closeBattleUnitInspector();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (_explainState.open) closeExplainPopover();
        closeBattleAnomalyPopover();
        if (AppState.utilityDrawerOpen) setUtilityDrawerOpen(false);
        if (AppState.battleLogOpen) setBattleLogOpen(false);
        if (AppState.inspectingBattleUnitId) closeBattleUnitInspector();
      }
    });

    // Global Delegated Tap-to-Explain Popover Triggers & Outside-Tap Dismiss (v1.9.5)
    const triggerExplainFromElement = (triggerEl) => {
      if (!triggerEl) return;
      const key = triggerEl.dataset.explain;
      const entry = resolveExplainEntry(key);
      if (!entry) return;
      SoundFX.playUiLatch();
      openExplainPopover({
        key,
        variant: 'explain',
        title: entry.title,
        body: entry.body,
        iconHtml: entry.iconHtml || '',
        anchorEl: triggerEl,
      });
    };

    $('app-shell')?.addEventListener('click', (e) => {
      const trigger = e.target.closest('[data-explain]');
      if (!trigger) return;
      e.stopPropagation();
      triggerExplainFromElement(trigger);
    });

    $('app-shell')?.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const trigger = e.target.closest('[data-explain]');
      if (!trigger || trigger.tagName === 'BUTTON') return;
      e.preventDefault();
      triggerExplainFromElement(trigger);
    });

    $('btn-close-explain-popover')?.addEventListener('click', (e) => {
      e.stopPropagation();
      SoundFX.playUiClose();
      closeExplainPopover();
    });

    $('btn-ack-explain-popover')?.addEventListener('click', (e) => {
      e.stopPropagation();
      SoundFX.playUiClose();
      closeExplainPopover();
    });

    document.addEventListener('click', (e) => {
      if (!_explainState.open || _explainState.suppressDocClick) return;
      if (e.target.closest('#rq-explain-popover')) return;
      if (e.target.closest('[data-explain]')) return;
      closeExplainPopover();
    });

    window.addEventListener('resize', () => {
      if (_explainState.open) closeExplainPopover();
    });

    // Reliquary Codex Modal
    $('btn-open-codex')?.addEventListener('click', () => {
      SoundFX.playUiTab();
      setUtilityDrawerOpen(false);
      ModesUI?.openCodexModal(getModesUiContext());
    });
    $('btn-close-codex-modal')?.addEventListener('click', () => {
      SoundFX.playUiClose();
      ModesUI?.closeCodexModal();
    });
    $('codex-modal')?.addEventListener('click', (e) => {
      if (e.target === $('codex-modal')) {
        SoundFX.playUiClose();
        ModesUI?.closeCodexModal();
      }
    });

    // Squad: Auto-Best & Go to Battle
    $('btn-auto-equip-squad-relics')?.addEventListener('click', () => {
      const res = typeof economy.autoEquipSquadRelics === 'function' ? economy.autoEquipSquadRelics() : { ok: false };
      if (!res.ok) {
        SoundFX.click();
        showToast('Deploy at least 1 guardian in your Squad first.', 'info');
        return;
      }
      if (res.totalChangedSlots > 0) {
        SoundFX.levelUp();
        syncIdleBattlePreviewIfMounted();
        renderSquadScreen();
        showToast(
          `Auto-equipped ${res.totalChangedSlots} Relic${res.totalChangedSlots > 1 ? 's' : ''} across ${res.updatedUnits} Guardian${res.updatedUnits > 1 ? 's' : ''}!`,
          'success'
        );
      } else {
        SoundFX.click();
        showToast('Your active Squad already wears the strongest available Relics!', 'info');
      }
    });

    $('btn-dismiss-rotate-overlay')?.addEventListener('click', () => {
      document.body.classList.add('allow-portrait-mode');
    });

    $('btn-autofill-squad').addEventListener('click', () => {
      SoundFX.click();
      economy.autoFillBestFormation();
      AppState.selectedFormationSlot = null;
      syncIdleBattlePreviewIfMounted();
      renderSquadScreen();
      showToast('Optimized strongest Front/Back formation!', 'success');
    });

    $('btn-go-battle-from-squad').addEventListener('click', () => {
      SoundFX.playUiFight();
      if (AppState.battleSession && (AppState.battleStatus === 'RUNNING' || AppState.battleStatus === 'WAITING_INPUT')) {
        switchTab('battle', { silent: true, skipBgm: true });
        BgmPlayer.play(resolveBattleBgmTrack(), { fadeSec: 0.85 });
      } else {
        const safeStageIdx = getSafeCampaignStageIndex(AppState.selectedStageIndex, false);
        AppState.selectedStageIndex = safeStageIdx;
        enterRealmBattle({
          mode: 'campaign',
          stageIndex: safeStageIdx,
          returnSubTab: 'campaign',
        });
      }
    });

    // Summon: Banner Switcher + Progressive-Disclosure Detail Tabs + 1x & 10x Buttons + Skip Reveal
    document.querySelectorAll('.summon-banner-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextBanner = btn.dataset.summonBanner === 'apex' ? 'apex' : 'standard';
        if (AppState.summonBannerTab === nextBanner) return;
        SoundFX.playUiChime();
        AppState.summonBannerTab = nextBanner;
        renderSummonScreen();
      });
    });
    document.querySelectorAll('.summon-detail-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextTab = btn.dataset.summonDetail || 'wishlist';
        if (AppState.summonDetailTab === nextTab) return;
        SoundFX.playUiTab();
        AppState.summonDetailTab = nextTab;
        renderSummonScreen();
      });
    });
    $('btn-summon-1').addEventListener('click', () => executeSummonFlow(1));
    $('btn-summon-10').addEventListener('click', () => executeSummonFlow(10));
    $('btn-skip-reveal').addEventListener('click', () => {
      SoundFX.click();
      AppState.revealSkipped = true;
    });

    // Creature Modal Close
    $('btn-close-creature-modal').addEventListener('click', () => {
      SoundFX.playUiClose();
      closeCreatureModal();
    });
    $('creature-modal').addEventListener('click', (e) => {
      if (e.target === $('creature-modal')) {
        SoundFX.playUiClose();
        closeCreatureModal();
      }
    });

    // Daily Missions Modal
    $('btn-open-dailies').addEventListener('click', () => {
      SoundFX.playUiTab();
      setUtilityDrawerOpen(false);
      openDailiesModal();
    });
    $('btn-close-dailies-modal').addEventListener('click', () => {
      SoundFX.playUiClose();
      closeDailiesModal();
    });
    $('dailies-modal').addEventListener('click', (e) => {
      if (e.target === $('dailies-modal')) {
        SoundFX.playUiClose();
        closeDailiesModal();
      }
    });
    $('btn-claim-all-dailies').addEventListener('click', () => {
      const res = economy.claimAllDailyTasks();
      if (res.ok) {
        SoundFX.playUiChime();
        if (res.relicsDropped.length > 0) {
          AppState.lastDailyBonusRelic = res.relicsDropped[0];
        }
        const parts = [];
        if (res.totalGold) parts.push(`+${fmtNum(res.totalGold)} Gold`);
        if (res.totalXp) parts.push(`+${fmtNum(res.totalXp)} XP`);
        if (res.totalGems) parts.push(`+${fmtNum(res.totalGems)} Gems`);
        if (res.totalUniversalShards) parts.push(`+${res.totalUniversalShards} Shards`);
        if (res.relicsDropped.length > 0) parts.push(`+${res.relicsDropped[0].rarity} Relic!`);
        showToast(`Claimed ${res.claimedCount} dailies: ${parts.join(' • ')}`, 'success');
        renderDailiesModal();
        if (AppState.activeTab === 'summon') renderSummonScreen();
        if (AppState.activeTab === 'squad') renderSquadScreen();
      }
    });

    // Mythic Selector Modal Close
    $('btn-close-mythic-selector-modal')?.addEventListener('click', () => {
      SoundFX.playUiClose();
      closeMythicSelectorModal();
    });
    $('mythic-selector-modal')?.addEventListener('click', (e) => {
      if (e.target === $('mythic-selector-modal')) {
        SoundFX.playUiClose();
        closeMythicSelectorModal();
      }
    });

    // Realms 4-Mode Switcher (Story / Spire / Boss / Arena)
    document.querySelectorAll('.realms-sub-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        SoundFX.playUiTab();
        switchRealmsSubTab(btn.dataset.realmsSub, { anchorEl: btn });
      });
    });

    // Spire Blessing Picker Modal Close
    $('btn-close-spire-buff-modal')?.addEventListener('click', () => {
      SoundFX.playUiClose();
      ModesUI?.closeSpireBuffModal();
    });
    $('spire-buff-modal')?.addEventListener('click', (e) => {
      if (e.target === $('spire-buff-modal')) {
        SoundFX.playUiClose();
        ModesUI?.closeSpireBuffModal();
      }
    });

    // Post-Win 3-Card Flip Modal Close (guarded until a card is flipped)
    $('btn-close-card-flip-modal')?.addEventListener('click', () => {
      if (ModesUI?.closeCardFlipModal()) SoundFX.playUiClose();
    });
    $('card-flip-modal')?.addEventListener('click', (e) => {
      if (e.target === $('card-flip-modal')) {
        if (ModesUI?.closeCardFlipModal()) SoundFX.playUiClose();
      }
    });

    // Arena Shop Modal Close
    $('btn-close-arena-shop-modal')?.addEventListener('click', () => {
      SoundFX.playUiClose();
      ModesUI?.closeArenaShopModal();
    });
    $('arena-shop-modal')?.addEventListener('click', (e) => {
      if (e.target === $('arena-shop-modal')) {
        SoundFX.playUiClose();
        ModesUI?.closeArenaShopModal();
      }
    });

    // Relic Forge Modal Open & Close (shared by #nav-btn-forge rail plaque and #btn-open-relic-forge drawer tile)
    const openRelicForgeFromChrome = (ev) => {
      const unlocks = economy.getModeUnlocks ? economy.getModeUnlocks() : { forge: true };
      if (!unlocks.forge) {
        SoundFX.playUiLatch();
        showModeLockedPopover('forge', ev?.currentTarget || $('nav-btn-forge'));
        return;
      }
      SoundFX.playUiTab();
      setUtilityDrawerOpen(false);
      ModesUI?.openRelicForgeModal(getModesUiContext(), {
        onForged: () => {
          updateHeaderAndBadges();
          if (AppState.activeTab === 'squad') renderSquadScreen();
        },
      });
    };
    $('nav-btn-forge')?.addEventListener('click', openRelicForgeFromChrome);
    $('btn-open-relic-forge')?.addEventListener('click', openRelicForgeFromChrome);
    $('btn-close-relic-forge-modal')?.addEventListener('click', () => {
      SoundFX.playUiClose();
      ModesUI?.closeRelicForgeModal();
    });
    $('relic-forge-modal')?.addEventListener('click', (e) => {
      if (e.target === $('relic-forge-modal')) {
        SoundFX.playUiClose();
        ModesUI?.closeRelicForgeModal();
      }
    });

    // Offline Friend Duel Modal Close
    $('btn-close-friend-duel-modal')?.addEventListener('click', () => {
      SoundFX.playUiClose();
      ModesUI?.closeFriendDuelModal();
    });
    $('friend-duel-modal')?.addEventListener('click', (e) => {
      if (e.target === $('friend-duel-modal')) {
        SoundFX.playUiClose();
        ModesUI?.closeFriendDuelModal();
      }
    });

    // 3★ Campaign Sweep Results Modal
    $('btn-close-sweep-modal').addEventListener('click', () => {
      SoundFX.playUiClose();
      closeSweepResultModal();
    });
    $('sweep-result-modal').addEventListener('click', (e) => {
      if (e.target === $('sweep-result-modal')) {
        SoundFX.playUiClose();
        closeSweepResultModal();
      }
    });

    // Haptics Toggle & Starter Guide Replay in Settings
    $('btn-toggle-haptics')?.addEventListener('click', () => {
      SoundFX.click();
      AppState.hapticsEnabled = !AppState.hapticsEnabled;
      const btn = $('btn-toggle-haptics');
      if (btn) btn.innerHTML = `${renderUiIcon('haptics', `rq-icon-xs ${AppState.hapticsEnabled ? 'text-amber-300' : 'text-slate-500'}`)} Haptics: ${AppState.hapticsEnabled ? 'ON' : 'OFF'}`;
      if (AppState.hapticsEnabled) triggerHaptic(20);
      showToast(`Mobile Haptics ${AppState.hapticsEnabled ? 'enabled' : 'disabled'}.`, 'info');
    });
    $('btn-replay-ftue')?.addEventListener('click', () => {
      SoundFX.playUiTab();
      AppState.nextGoalDismissed = false;
      economy.reopenFtueGuide();
      closeSettingsModal();
      setUtilityDrawerOpen(false);
      switchTab('campaign');
      switchRealmsSubTab('campaign');
      renderHubNextGoalBar();
      renderFtueBanner();
      showToast('Starter Guide reopened on the Realms hub!', 'info');
    });

    // Dev Balance Lab Modal
    $('btn-open-balance-lab')?.addEventListener('click', () => {
      SoundFX.playUiTab();
      $('reset-modal').classList.add('hidden');
      ModesUI?.openBalanceLabModal(getModesUiContext());
    });
    $('btn-close-balance-lab-modal')?.addEventListener('click', () => {
      SoundFX.playUiClose();
      ModesUI?.closeBalanceLabModal();
    });
    $('balance-lab-modal')?.addEventListener('click', (e) => {
      if (e.target === $('balance-lab-modal')) {
        SoundFX.playUiClose();
        ModesUI?.closeBalanceLabModal();
      }
    });

    // Settings / Save Transfer / Reset Modal + Gated Dev Mode (?dev=1 or 5-tap header)
    let devModeUnlocked = false;
    try {
      devModeUnlocked = new URLSearchParams(window.location.search).get('dev') === '1';
    } catch (_) {
      devModeUnlocked = false;
    }
    let devHeaderTapCount = 0;
    let devHeaderTapTimer = null;
    const syncDevToolsVisibility = () => {
      $('settings-dev-tools')?.classList.toggle('hidden', !devModeUnlocked);
      $('settings-dev-badge')?.classList.toggle('hidden', !devModeUnlocked);
    };
    syncDevToolsVisibility();

    $('settings-dev-trigger')?.addEventListener('click', () => {
      if (devModeUnlocked) return;
      devHeaderTapCount += 1;
      if (devHeaderTapTimer) clearTimeout(devHeaderTapTimer);
      devHeaderTapTimer = setTimeout(() => {
        devHeaderTapCount = 0;
        devHeaderTapTimer = null;
      }, 3000);
      if (devHeaderTapCount >= 5) {
        devHeaderTapCount = 0;
        if (devHeaderTapTimer) {
          clearTimeout(devHeaderTapTimer);
          devHeaderTapTimer = null;
        }
        devModeUnlocked = true;
        syncDevToolsVisibility();
        SoundFX.levelUp();
        showToast('Dev Mode unlocked.', 'success');
      }
    });

    let resetConfirmArmed = false;
    let pendingImportPayload = null;
    const clearPendingImportConfirm = () => {
      pendingImportPayload = null;
      $('save-import-confirm-bar')?.classList.add('hidden');
      const sumEl = $('save-import-confirm-summary');
      if (sumEl) sumEl.textContent = '';
    };
    const resetSettingsModalUi = () => {
      resetConfirmArmed = false;
      clearPendingImportConfirm();
      syncDevToolsVisibility();
      const btnReset = $('btn-confirm-reset');
      if (btnReset) btnReset.textContent = 'Reset All Progress';
      $('save-export-fallback-wrap')?.classList.add('hidden');
      const exportOut = $('save-export-output');
      if (exportOut) exportOut.value = '';
      const statusEl = $('save-transfer-status');
      if (statusEl) {
        statusEl.textContent = 'Verified before replacing your current progress.';
        statusEl.className = 'text-[11px] text-slate-400 truncate';
      }
    };
    const closeSettingsModal = () => {
      $('reset-modal').classList.add('hidden');
      resetSettingsModalUi();
    };
    const refreshAllViewsAfterSaveChange = () => {
      AppState.lastKnownSquadPower = economy.getSquadPower();
      ModesUI?.closeAscensionModal?.();
      AppState.selectedStageIndex = Math.min(
        economy.state.campaign.highestUnlockedIndex || 0,
        CAMPAIGN_STAGES.length - 1
      );
      AppState.selectedNightmareIndex = Math.min(
        economy.state.nightmare?.highestUnlockedIndex || 0,
        Math.max(0, (NIGHTMARE_CAMPAIGN_STAGES?.length || 1) - 1)
      );
      AppState.selectedFormationSlot = null;
      teardownBattleState();
      updateHeaderAndBadges();
      renderSquadScreen();
      renderSummonScreen();
      renderActiveRealmsView();
      switchTab('campaign', { silent: true });
    };
    const stageImportForConfirmation = (rawText) => {
      const statusEl = $('save-transfer-status');
      const check = typeof economy.validateSaveCode === 'function'
        ? economy.validateSaveCode(rawText)
        : { ok: false, message: 'Save validator unavailable.' };
      if (!check.ok) {
        clearPendingImportConfirm();
        if (statusEl) {
          statusEl.textContent = `✕ ${check.message || check.error}`;
          statusEl.className = 'text-[11px] text-rose-300 font-bold truncate';
        }
        showToast(check.message || 'Invalid save code — local progress untouched.', 'warn');
        return;
      }
      pendingImportPayload = rawText;
      const s = check.summary;
      const sumEl = $('save-import-confirm-summary');
      if (sumEl) {
        sumEl.textContent = `Overwrite current save with backup (${s.rosterCount} guardians • ${s.clearedCount} stages • ${fmtNum(s.gems)} Gems)?`;
      }
      $('save-import-confirm-bar')?.classList.remove('hidden');
      if (statusEl) {
        statusEl.textContent = '✓ Save code valid — confirm below to load.';
        statusEl.className = 'text-[11px] text-amber-200 font-bold truncate';
      }
    };
    const commitPendingImport = () => {
      if (!pendingImportPayload) return;
      const payload = pendingImportPayload;
      clearPendingImportConfirm();
      const statusEl = $('save-transfer-status');
      const res = economy.importSaveCode(payload);
      if (!res.ok) {
        if (statusEl) {
          statusEl.textContent = `✕ ${res.message || res.error}`;
          statusEl.className = 'text-[11px] text-rose-300 font-bold truncate';
        }
        showToast(res.message || 'Invalid save code!', 'warn');
        return;
      }
      SoundFX.victory();
      if ($('save-transfer-input')) $('save-transfer-input').value = '';
      if (statusEl) {
        statusEl.textContent = `✓ Loaded (${res.summary.rosterCount} units, ${res.summary.clearedCount} stages)!`;
        statusEl.className = 'text-[11px] text-emerald-300 font-bold truncate';
      }
      refreshAllViewsAfterSaveChange();
      closeSettingsModal();
      showToast(`Save loaded! (${res.summary.rosterCount} Guardians • ${fmtNum(res.summary.gems)} Gems)`, 'success');
    };

    $('btn-open-reset-modal').addEventListener('click', () => {
      SoundFX.playUiTab();
      setUtilityDrawerOpen(false);
      resetSettingsModalUi();
      $('reset-modal').classList.remove('hidden');
    });
    $('btn-close-reset-modal').addEventListener('click', () => {
      SoundFX.playUiClose();
      closeSettingsModal();
    });
    $('btn-close-reset-modal-x')?.addEventListener('click', () => {
      SoundFX.playUiClose();
      closeSettingsModal();
    });
    $('reset-modal').addEventListener('click', (e) => {
      if (e.target === $('reset-modal')) {
        SoundFX.playUiClose();
        closeSettingsModal();
      }
    });

    $('save-export-output')?.addEventListener('focus', (e) => {
      e.target.select();
    });
    $('save-export-output')?.addEventListener('click', (e) => {
      e.target.select();
    });

    $('save-transfer-input')?.addEventListener('input', () => {
      if (pendingImportPayload) {
        clearPendingImportConfirm();
        const statusEl = $('save-transfer-status');
        if (statusEl) {
          statusEl.textContent = 'Verified before replacing your current progress.';
          statusEl.className = 'text-[11px] text-slate-400 truncate';
        }
      }
    });

    $('btn-export-save-code')?.addEventListener('click', async () => {
      SoundFX.click();
      const code = economy.exportSaveCode();
      const wrap = $('save-export-fallback-wrap');
      const output = $('save-export-output');
      const lenEl = $('save-export-length');
      const statusEl = $('save-transfer-status');
      if (wrap) wrap.classList.remove('hidden');
      if (output) {
        output.value = code;
        output.focus();
        output.select();
        try { output.setSelectionRange(0, code.length); } catch {}
      }
      if (lenEl) lenEl.textContent = `${code.length} chars`;

      let copied = false;
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(code);
          copied = true;
        }
      } catch {}
      if (!copied && output && typeof document.execCommand === 'function') {
        try {
          output.focus();
          output.select();
          copied = Boolean(document.execCommand('copy'));
        } catch {}
      }
      if (statusEl) {
        statusEl.textContent = copied
          ? `✓ Copied! (${code.length} chars — backup shown above)`
          : `✓ Backup ready above — tap & copy manually.`;
        statusEl.className = 'text-[11px] text-sky-300 font-bold truncate';
      }
      showToast(copied ? 'Save code copied to clipboard.' : 'Backup code ready — tap box to copy!', 'success');
    });

    $('btn-download-save-json')?.addEventListener('click', () => {
      SoundFX.click();
      const bundle = economy.exportSaveBundle();
      const blob = new Blob([bundle.json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = bundle.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      const statusEl = $('save-transfer-status');
      if (statusEl) {
        statusEl.textContent = `✓ Downloaded ${bundle.filename}`;
        statusEl.className = 'text-[11px] text-amber-300 font-bold truncate';
      }
      showToast(`Downloaded ${bundle.filename}`, 'success');
    });

    $('btn-upload-save-json')?.addEventListener('click', () => {
      SoundFX.click();
      $('input-upload-save-file')?.click();
    });
    $('input-upload-save-file')?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        stageImportForConfirmation(String(reader.result || ''));
      };
      reader.onerror = () => {
        showToast('Could not read selected file.', 'warn');
      };
      reader.readAsText(file);
    });

    $('btn-import-save-code')?.addEventListener('click', () => {
      SoundFX.click();
      const val = $('save-transfer-input')?.value || '';
      stageImportForConfirmation(val);
    });
    $('btn-confirm-import-save')?.addEventListener('click', () => {
      SoundFX.click();
      commitPendingImport();
    });
    $('btn-cancel-import-save')?.addEventListener('click', () => {
      SoundFX.click();
      clearPendingImportConfirm();
      const statusEl = $('save-transfer-status');
      if (statusEl) {
        statusEl.textContent = 'Import cancelled — local save unchanged.';
        statusEl.className = 'text-[11px] text-slate-400 truncate';
      }
    });

    $('btn-claim-supply').addEventListener('click', () => {
      SoundFX.levelUp();
      economy.grantCurrencies({ gold: 1000, xp: 600, gems: 900, relicDust: 180 });
      closeSettingsModal();
      showToast('Supply claimed: +1000 Gold, +600 XP, +900 Gems, +180 Dust!', 'success');
      renderUtilityDrawerSummary();
      if (AppState.activeTab === 'summon') renderSummonScreen();
      if (AppState.activeTab === 'squad') renderSquadScreen();
    });
    $('btn-confirm-reset').addEventListener('click', () => {
      SoundFX.click();
      if (!resetConfirmArmed) {
        resetConfirmArmed = true;
        $('btn-confirm-reset').textContent = 'Confirm: Tap Again to Permanently Wipe Save';
        return;
      }
      economy.resetState();
      closeSettingsModal();
      refreshAllViewsAfterSaveChange();
      showToast('Save data reset to starter squad.', 'info');
    });

    // Keep top bar & badges synchronized with economy state
    economy.subscribe(() => {
      updateHeaderAndBadges();
    });

    // Re-evaluate short-viewport scale floor and responsive turn-order cap on resize/orientation/toolbar changes
    const handleViewportChange = () => {
      syncViewportScaleFloor();
      if (AppState.battleSession && AppState.activeTab === 'battle') {
        renderTurnOrderBar();
      }
    };
    window.addEventListener('resize', handleViewportChange, { passive: true });
    window.addEventListener('orientationchange', () => {
      handleViewportChange();
      setTimeout(handleViewportChange, 120);
    }, { passive: true });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', handleViewportChange, { passive: true });
    }
  }

  // Apply short-viewport scale floor and hydrate the Title Screen synchronously on defer boot
  // so the vault backdrop and flanking guardians never wait behind external fonts / window.load
  syncViewportScaleFloor();
  hydrateShrineBackdrops();
  renderTitleScreen();

  window.addEventListener('load', () => {
    syncViewportScaleFloor();
    wireGlobalHandlers();
    if ($('app-shell')?.dataset?.hasTitleVault !== '1') {
      hydrateShrineBackdrops();
    }
    updateHeaderAndBadges();
    renderSquadScreen();
    renderSummonScreen();
    switchTab('campaign', { silent: true });
    switchRealmsSubTab('campaign');
    resetBattleLog();
    updateBattleLiveChrome();
    if (!AppState.titleDismissed && !$('title-flank-left')?.children.length) {
      renderTitleScreen();
    }

    // Auto-open Dev Balance Lab when ?dev=1 is present in URL
    try {
      const params = new URLSearchParams(window.location.search || '');
      if (params.get('dev') === '1') {
        dismissTitleScreen({ immediate: true });
        ModesUI?.openBalanceLabModal(getModesUiContext());
      }
    } catch {}

    // Register lightweight PWA Service Worker on http/https only (file:// stays clean with 0 errors)
    try {
      if (
        'serviceWorker' in navigator &&
        (window.location.protocol === 'http:' || window.location.protocol === 'https:')
      ) {
        let swReloading = false;
        let userRequestedReload = false;
        let pendingWaitingWorker = null;
        const triggerGuardedReload = () => {
          if (swReloading) return;
          swReloading = true;
          window.location.reload();
        };
        const showPwaUpdateBanner = (waitingWorker) => {
          if (waitingWorker) pendingWaitingWorker = waitingWorker;
          const banner = $('pwa-update-banner');
          if (!banner) return;
          banner.classList.remove('hidden');
          const btnReload = $('btn-pwa-reload');
          if (btnReload) {
            btnReload.onclick = () => {
              SoundFX.click();
              if (swReloading) return;
              userRequestedReload = true;
              if (pendingWaitingWorker) {
                try { pendingWaitingWorker.postMessage({ type: 'SKIP_WAITING' }); } catch {}
                // Fallback if controllerchange already fired or doesn't fire within 600ms
                setTimeout(triggerGuardedReload, 600);
              } else {
                triggerGuardedReload();
              }
            };
          }
          const btnClose = $('btn-close-pwa-banner');
          if (btnClose) {
            btnClose.onclick = () => {
              SoundFX.click();
              banner.classList.add('hidden');
            };
          }
        };

        const hadController = Boolean(navigator.serviceWorker.controller);
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (userRequestedReload) {
            triggerGuardedReload();
          } else if (hadController && !swReloading) {
            showPwaUpdateBanner(null);
          }
        });

        navigator.serviceWorker.register('./sw.js').then((reg) => {
          if (reg.waiting && hadController) {
            showPwaUpdateBanner(reg.waiting);
          }
          reg.addEventListener('updatefound', () => {
            const newWorker = reg.installing;
            if (!newWorker) return;
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                showPwaUpdateBanner(newWorker);
              }
            });
          });
          // Re-check for fresh SW versions whenever an iOS Home-Screen PWA resumes
          document.addEventListener('visibilitychange', () => {
            if (!document.hidden) {
              reg.update().catch(() => {});
            }
          });
        }).catch(() => {});
      }
    } catch {}
  });
})();
