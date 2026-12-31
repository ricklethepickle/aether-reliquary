(() => {
  'use strict';

  const NS = (window.AetherReliquary = window.AetherReliquary || {});
  const {
    CREATURES,
    RARITY,
    ELEMENTS,
    ELEMENT_MATRIX,
    STAR_MULTIPLIERS,
    CAMPAIGN_STAGES,
    RELIC_SLOT_ORDER,
    RELIC_SLOTS,
    RELIC_SETS,
    RELIC_SUBSTAT_DEFS,
    RELIC_CONFIG,
    RELIC_DROP_RATES_BY_CHAPTER,
    getRelicMainStat,
    generateRelicSubstats,
    getRelicSubstats,
    getRelicSalvageValue,
    getRelicSalvageDust,
    DAILY_TASKS,
    DAILY_LIVENESS_CHESTS,
    CHECKIN_REWARDS,
    SPIRE_BUFFS,
    SPIRE_BUFF_MAP,
    SPIRE_FLOORS,
    WEEKLY_ANOMALIES,
    getWeeklyAnomalyForWeek,
    ENDLESS_MIRROR_TEMPLATES,
    generateEndlessSpireFloor,
    APEX_BANNER_ROSTER,
    getFeaturedApexForWeek,
    ARENA_TIERS,
    getArenaTierForRating,
    ARENA_OPPONENTS,
    ARENA_SHOP_ITEMS,
    ELEMENT_BONDS,
    WORLD_BOSS_CONFIG,
    WORLD_BOSS_ROSTER,
    getWorldBossForWeek,
    NIGHTMARE_CAMPAIGN_STAGES,
    CHAPTER_STAR_CHESTS,
  } = NS.Data;

  // ========================================================================
  // MODULE 3: economy.js — Gacha, Progression, Formation & Persistence
  // ========================================================================

  const STORAGE_KEY = 'aether_reliquary_save_v2';

  const ECONOMY_CONFIG = Object.freeze({
    FORMATION_SIZE: 6,
    PITY_THRESHOLD: 50,
    APEX_PITY_THRESHOLD: 80,
    APEX_FEATURED_RATE: 0.5,
    MAX_STARS: 5,
    BASE_LEVEL_CAP: 20,
    LEVEL_CAP_PER_STAR: 15,
    DAILY_SWEEP_LIMIT: 10,
    DAILY_ARENA_TICKETS: 5,
    DAILY_WORLD_BOSS_ATTEMPTS: 3,
    ARENA_START_RATING: 1000,
    ARENA_NEWBIE_SHIELD_CEILING: 1200,
    ARENA_NEWBIE_WIN_BOOST: 1.25,
    PULL_MILESTONES: Object.freeze([
      Object.freeze({ id: 'm10', pullsRequired: 10, icon: '🌟', label: '+15 Univ. Shards', universalShards: 15 }),
      Object.freeze({ id: 'm25', pullsRequired: 25, icon: '🎁', label: 'Epic+ Relic', relicMinRarity: RARITY.EPIC }),
      Object.freeze({ id: 'm50', pullsRequired: 50, icon: '🌟', label: '+30 Univ. Shards', universalShards: 30 }),
      Object.freeze({ id: 'm80', pullsRequired: 80, icon: '💎', label: 'Mythic Relic', relicMinRarity: RARITY.MYTHIC }),
      Object.freeze({ id: 'm120', pullsRequired: 120, icon: '👑', label: 'Mythic Selector', mythicSelector: true }),
    ]),
    WISHLIST_RATE_UP: 0.55,
    WISHLIST_MAX_EPICS: 2,
    UNIT_RESET_FREE_MAX_LEVEL: 20,
    UNIT_RESET_GEM_COST: 50,
    SUMMON_COST: Object.freeze({ SINGLE: 100, TEN: 900 }),
    RARITY_RATES: Object.freeze({
      [RARITY.RARE]: 0.60,
      [RARITY.EPIC]: 0.30,
      [RARITY.MYTHIC]: 0.10,
    }),
    DUPLICATE_SHARD_YIELD: Object.freeze({
      [RARITY.RARE]: 20,
      [RARITY.EPIC]: 30,
      [RARITY.MYTHIC]: 50,
    }),
    STAR_UP_COSTS: Object.freeze({
      1: 20,
      2: 40,
      3: 80,
      4: 150,
    }),
    STARTING_CURRENCIES: Object.freeze({
      gold: 2500,
      xp: 1200,
      gems: 1500,
    }),
    STARTER_CREATURE_IDS: Object.freeze([
      'nature_tank_ironbark',
      'fire_striker_pyrolynx',
      'light_support_lumina',
    ]),
    STARTER_RELICS: Object.freeze([
      Object.freeze({ slot: 'weapon', setId: 'fury', rarity: RARITY.RARE, level: 0, substats: Object.freeze([Object.freeze({ id: 'critRate', baseValue: 0.035 })]) }),
      Object.freeze({ slot: 'charm', setId: 'fury', rarity: RARITY.RARE, level: 0, substats: Object.freeze([Object.freeze({ id: 'atkPct', baseValue: 0.045 })]) }),
      Object.freeze({ slot: 'armor', setId: 'bastion', rarity: RARITY.RARE, level: 0, substats: Object.freeze([Object.freeze({ id: 'hpPct', baseValue: 0.055 })]) }),
      Object.freeze({ slot: 'core', setId: 'bastion', rarity: RARITY.RARE, level: 0, substats: Object.freeze([Object.freeze({ id: 'defPct', baseValue: 0.055 })]) }),
    ]),
  });

  function getLocalDateKey(now = new Date()) {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function getLocalWeekKey(now = new Date()) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const dayNum = d.getDay() || 7;
    d.setDate(d.getDate() + 4 - dayNum);
    const yearStart = new Date(d.getFullYear(), 0, 1);
    const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
    return `${d.getFullYear()}-W${String(weekNo).padStart(2, '0')}`;
  }

  function getStarStatMultiplier(stars) {
    const clamped = Math.max(1, Math.min(ECONOMY_CONFIG.MAX_STARS, Math.floor(Number(stars) || 1)));
    return STAR_MULTIPLIERS?.[clamped]?.statMult ?? (1 + (clamped - 1) * 0.25);
  }

  function createSafeStorage() {
    try {
      if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
        const testKey = '__aether_storage_test__';
        globalThis.localStorage.setItem(testKey, '1');
        globalThis.localStorage.removeItem(testKey);
        return globalThis.localStorage;
      }
    } catch {}
    const memory = new Map();
    return {
      getItem: (k) => (memory.has(k) ? memory.get(k) : null),
      setItem: (k, v) => memory.set(k, String(v)),
      removeItem: (k) => memory.delete(k),
    };
  }

  function computeSaveChecksum(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  }

  function utf8ToBase64(str) {
    if (typeof btoa !== 'function') return str;
    if (typeof TextEncoder !== 'undefined') {
      const bytes = new TextEncoder().encode(str);
      let bin = '';
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      return btoa(bin);
    }
    return btoa(unescape(encodeURIComponent(str)));
  }

  function base64ToUtf8(b64) {
    if (typeof atob !== 'function') return b64;
    const bin = atob(b64);
    if (typeof TextDecoder !== 'undefined') {
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new TextDecoder().decode(bytes);
    }
    return decodeURIComponent(escape(bin));
  }

  class EconomyManager {
    constructor({ catalog = CREATURES, storageKey = STORAGE_KEY, rng = Math.random } = {}) {
      this.storage = createSafeStorage();
      this.storageKey = storageKey;
      this.rng = rng;
      this.listeners = new Set();
      this._relicSeq = 0;

      this.catalogMap = new Map();
      this.poolByRarity = {
        [RARITY.RARE]: [],
        [RARITY.EPIC]: [],
        [RARITY.MYTHIC]: [],
      };
      this.allMythicsPool = [];
      this.apexPool = [];

      for (const creature of catalog) {
        this.catalogMap.set(creature.id, creature);
        if (creature.rarity === RARITY.MYTHIC) {
          this.allMythicsPool.push(creature);
          if (creature.isApex) {
            this.apexPool.push(creature);
            continue; // Keep Apex Mythics exclusive to the Apex Rate-Up Banner
          }
        }
        if (this.poolByRarity[creature.rarity]) {
          this.poolByRarity[creature.rarity].push(creature);
        }
      }

      this.state = this.loadState();
    }

    createInitialState() {
      const today = getLocalDateKey();
      const weekKey = getLocalWeekKey();
      const state = {
        version: 2,
        currencies: { ...ECONOMY_CONFIG.STARTING_CURRENCIES },
        pityCounter: 0,
        apexPityCounter: 0,
        apexGuaranteedNext: false,
        totalPulls: 0,
        roster: {},
        shards: {},
        formation: Array(ECONOMY_CONFIG.FORMATION_SIZE).fill(null),
        formationPresets: {
          story: Array(ECONOMY_CONFIG.FORMATION_SIZE).fill(null),
          boss: Array(ECONOMY_CONFIG.FORMATION_SIZE).fill(null),
          arena: Array(ECONOMY_CONFIG.FORMATION_SIZE).fill(null),
        },
        activeFormationPreset: 'story',
        relics: [],
        relicDust: 0,
        equippedRelics: {},
        relicPresets: {
          loadout_1: { weapon: null, armor: null, charm: null, core: null },
          loadout_2: { weapon: null, armor: null, charm: null, core: null },
          loadout_3: { weapon: null, armor: null, charm: null, core: null },
        },
        pullHistory: [],
        campaign: {
          cleared: {}, // { stageId: stars (1..3) }
          highestUnlockedIndex: 0,
        },
        sweeps: {
          dateKey: today,
          remaining: ECONOMY_CONFIG.DAILY_SWEEP_LIMIT,
        },
        dailies: {
          dateKey: today,
          progress: {},
          claimed: {},
          livenessClaimed: {},
        },
        dailyCheckIn: {
          lastClaimDateKey: null,
          claimedDays: 0,
          totalClaims: 0,
        },
        dailyFreeSummon: {
          dateKey: today,
          used: false,
        },
        spire: {
          weekKey,
          currentFloor: 1,
          bestFloor: 0,
          endlessBestFloor: 0,
          claimedFloors: {},
          activeBuffIds: [],
          pendingBuffChoices: [],
          pendingJumpBlessings: 0,
          unitCarry: {},
          sanctuaryUsed: false,
        },
        arena: {
          dateKey: today,
          weekKey,
          rating: ECONOMY_CONFIG.ARENA_START_RATING,
          bestRating: ECONOMY_CONFIG.ARENA_START_RATING,
          tokens: 0,
          wins: 0,
          losses: 0,
          ticketsRemaining: ECONOMY_CONFIG.DAILY_ARENA_TICKETS,
          dailyChestClaimed: false,
          matchupIds: [],
          shopDailyPurchased: {},
          shopWeeklyPurchased: {},
        },
        wishlist: {
          mythicId: null,
          epicIds: [],
        },
        universalShards: 0,
        pullMilestonesClaimed: {},
        firstTenPullDone: false,
        codexClaimedBonds: {},
        idleChest: {
          lastClaimAt: Date.now() - 5 * 60000,
        },
        stageFailStreaks: {},
        worldBoss: {
          weekKey,
          dateKey: today,
          attemptsRemaining: ECONOMY_CONFIG.DAILY_WORLD_BOSS_ATTEMPTS,
          bestDamage: 0,
          weeklyDamage: 0,
          runsThisWeek: 0,
          claimedTiers: {},
          bossRotationOverride: null,
        },
        nightmare: {
          cleared: {},
          highestUnlockedIndex: 0,
        },
        campaignChapterChests: {},
        seenStoryBeats: {},
        seenModeIntros: {},
        ftue: {
          skipped: false,
          completed: false,
          claimedBonus: false,
        },
      };
      this._grantStarterSquad(state);
      state.formationPresets.story = [...state.formation];
      this._grantStarterRelics(state);
      state.arena.matchupIds = this._rollArenaMatchups(state.arena.rating);
      return state;
    }

    _createRelicUid(prefix = 'rel') {
      this._relicSeq += 1;
      return `${prefix}_${Date.now().toString(36)}_${this._relicSeq}_${Math.floor(this.rng() * 10000).toString(36)}`;
    }

    _grantStarterRelics(targetState) {
      const now = Date.now();
      ECONOMY_CONFIG.STARTER_RELICS.forEach((tpl, idx) => {
        targetState.relics.push({
          uid: `rel_starter_${idx + 1}`,
          slot: tpl.slot,
          setId: tpl.setId,
          rarity: tpl.rarity,
          level: tpl.level,
          substats: Array.isArray(tpl.substats)
            ? tpl.substats.map((s) => ({ id: s.id, baseValue: s.baseValue }))
            : generateRelicSubstats(tpl.slot, tpl.rarity, this.rng),
          locked: false,
          acquiredAt: now + idx,
        });
      });
    }

    _grantStarterSquad(targetState) {
      const starters = ECONOMY_CONFIG.STARTER_CREATURE_IDS.filter((id) => this.catalogMap.has(id));
      const chosenIds = starters.length === 3 ? starters : Array.from(this.catalogMap.keys()).slice(0, 3);
      // Place Tank in front slot 0, Striker in back slot 3, Support in back slot 4 (clean RPG default)
      const starterSlots = [0, 3, 4];
      chosenIds.forEach((id, idx) => {
        if (!targetState.roster[id]) {
          targetState.roster[id] = { id, level: 1, stars: 1, acquiredAt: Date.now() };
        }
        targetState.formation[starterSlots[idx]] = id;
      });
    }

    loadState() {
      try {
        const raw = this.storage.getItem(this.storageKey);
        if (!raw) {
          const fresh = this.createInitialState();
          this._persist(fresh);
          return fresh;
        }
        return this._hydrateState(JSON.parse(raw));
      } catch {
        const fresh = this.createInitialState();
        this._persist(fresh);
        return fresh;
      }
    }

    _hydrateState(raw) {
      const today = getLocalDateKey();
      const weekKey = getLocalWeekKey();
      const rawSweepsSameDay = raw?.sweeps && raw.sweeps.dateKey === today;
      const rawDailiesSameDay = raw?.dailies && raw.dailies.dateKey === today;
      const rawSpireSameWeek = raw?.spire && raw.spire.weekKey === weekKey;
      const rawArenaSameDay = raw?.arena && raw.arena.dateKey === today;
      const rawArenaSameWeek = raw?.arena && raw.arena.weekKey === weekKey;

      const hydratedProgress = {};
      if (rawDailiesSameDay && raw.dailies.progress && typeof raw.dailies.progress === 'object') {
        for (const [k, v] of Object.entries(raw.dailies.progress)) {
          const num = Math.max(0, Math.floor(Number(v) || 0));
          if (num > 0) hydratedProgress[k] = num;
        }
      }
      const hydratedClaimed = {};
      if (rawDailiesSameDay && raw.dailies.claimed && typeof raw.dailies.claimed === 'object') {
        for (const [k, v] of Object.entries(raw.dailies.claimed)) {
          if (v) hydratedClaimed[k] = true;
        }
      }
      const hydratedLivenessClaimed = {};
      if (rawDailiesSameDay && raw.dailies.livenessClaimed && typeof raw.dailies.livenessClaimed === 'object') {
        for (const [k, v] of Object.entries(raw.dailies.livenessClaimed)) {
          if (v) hydratedLivenessClaimed[k] = true;
        }
      }

      const maxSpireFloor = (SPIRE_FLOORS?.length || 15) + 1;
      const spireClaimedFloors = {};
      if (rawSpireSameWeek && raw.spire.claimedFloors && typeof raw.spire.claimedFloors === 'object') {
        for (const [k, v] of Object.entries(raw.spire.claimedFloors)) {
          if (v) spireClaimedFloors[k] = true;
        }
      }
      const hydratedActiveBuffs = Array.isArray(raw?.spire?.activeBuffIds)
        ? raw.spire.activeBuffIds.filter((id) => Boolean(SPIRE_BUFF_MAP?.[id]))
        : [];
      const hydratedPendingBuffs = Array.isArray(raw?.spire?.pendingBuffChoices)
        ? raw.spire.pendingBuffChoices.filter((id) => Boolean(SPIRE_BUFF_MAP?.[id])).slice(0, 3)
        : [];
      const hydratedCarry = {};
      if (raw?.spire?.unitCarry && typeof raw.spire.unitCarry === 'object') {
        for (const [cid, entry] of Object.entries(raw.spire.unitCarry)) {
          if (!this.catalogMap.has(cid) || !entry || typeof entry !== 'object') continue;
          const alive = entry.alive !== false && Number(entry.hpPct) > 0;
          hydratedCarry[cid] = {
            hpPct: alive ? Math.max(0.01, Math.min(1, Number(entry.hpPct) || 1)) : 0,
            rage: alive ? Math.max(0, Math.min(100, Math.floor(Number(entry.rage) || 0))) : 0,
            alive,
          };
        }
      }

      const opponentIdSet = new Set((ARENA_OPPONENTS || []).map((o) => o.id));
      const arenaRating = Math.max(
        ECONOMY_CONFIG.ARENA_START_RATING,
        Math.floor(Number(raw?.arena?.rating ?? ECONOMY_CONFIG.ARENA_START_RATING))
      );
      const hydratedMatchups = Array.isArray(raw?.arena?.matchupIds)
        ? raw.arena.matchupIds.filter((id) => opponentIdSet.has(id)).slice(0, 3)
        : [];
      const hydratedShopDaily = {};
      if (rawArenaSameDay && raw.arena.shopDailyPurchased && typeof raw.arena.shopDailyPurchased === 'object') {
        for (const [k, v] of Object.entries(raw.arena.shopDailyPurchased)) {
          const n = Math.max(0, Math.floor(Number(v) || 0));
          if (n > 0) hydratedShopDaily[k] = n;
        }
      }
      const hydratedShopWeekly = {};
      if (rawArenaSameWeek && raw.arena.shopWeeklyPurchased && typeof raw.arena.shopWeeklyPurchased === 'object') {
        for (const [k, v] of Object.entries(raw.arena.shopWeeklyPurchased)) {
          const n = Math.max(0, Math.floor(Number(v) || 0));
          if (n > 0) hydratedShopWeekly[k] = n;
        }
      }

      const base = {
        version: 2,
        currencies: {
          gold: Number(raw?.currencies?.gold ?? ECONOMY_CONFIG.STARTING_CURRENCIES.gold),
          xp: Number(raw?.currencies?.xp ?? ECONOMY_CONFIG.STARTING_CURRENCIES.xp),
          gems: Number(raw?.currencies?.gems ?? ECONOMY_CONFIG.STARTING_CURRENCIES.gems),
        },
        pityCounter: Math.max(0, Math.min(ECONOMY_CONFIG.PITY_THRESHOLD - 1, Number(raw?.pityCounter ?? 0))),
        apexPityCounter: Math.max(0, Math.min(ECONOMY_CONFIG.APEX_PITY_THRESHOLD - 1, Number(raw?.apexPityCounter ?? 0))),
        apexGuaranteedNext: Boolean(raw?.apexGuaranteedNext),
        totalPulls: Math.max(0, Number(raw?.totalPulls ?? 0)),
        roster: {},
        shards: raw?.shards && typeof raw.shards === 'object' ? { ...raw.shards } : {},
        formation: Array(ECONOMY_CONFIG.FORMATION_SIZE).fill(null),
        formationPresets: {
          story: Array(ECONOMY_CONFIG.FORMATION_SIZE).fill(null),
          boss: Array(ECONOMY_CONFIG.FORMATION_SIZE).fill(null),
          arena: Array(ECONOMY_CONFIG.FORMATION_SIZE).fill(null),
        },
        activeFormationPreset: 'story',
        relics: [],
        relicDust: 0,
        equippedRelics: {},
        relicPresets: {
          loadout_1: { weapon: null, armor: null, charm: null, core: null },
          loadout_2: { weapon: null, armor: null, charm: null, core: null },
          loadout_3: { weapon: null, armor: null, charm: null, core: null },
        },
        pullHistory: Array.isArray(raw?.pullHistory) ? raw.pullHistory.slice(0, 50) : [],
        campaign: (() => {
          const validIds = new Set(CAMPAIGN_STAGES.map((s) => s.id));
          const cleared = {};
          if (raw?.campaign?.cleared && typeof raw.campaign.cleared === 'object') {
            for (const [sid, stars] of Object.entries(raw.campaign.cleared)) {
              if (!validIds.has(sid)) continue;
              const n = Math.floor(Number(stars) || 0);
              if (n > 0) cleared[sid] = Math.max(1, Math.min(3, n));
            }
          }
          let highestUnlockedIndex = Math.max(
            0,
            Math.min(Math.max(0, CAMPAIGN_STAGES.length - 1), Math.floor(Number(raw?.campaign?.highestUnlockedIndex ?? 0)))
          );
          // Phase 4A: v1.6 saves with 4-3 actually cleared auto-unlock 5-1 (index 12)
          if (Boolean(cleared['4-3']) && CAMPAIGN_STAGES.length > 12) {
            highestUnlockedIndex = Math.max(highestUnlockedIndex, 12);
          }
          return { cleared, highestUnlockedIndex };
        })(),
        sweeps: {
          dateKey: today,
          remaining: rawSweepsSameDay
            ? Math.max(0, Math.min(ECONOMY_CONFIG.DAILY_SWEEP_LIMIT, Math.floor(Number(raw.sweeps.remaining ?? ECONOMY_CONFIG.DAILY_SWEEP_LIMIT))))
            : ECONOMY_CONFIG.DAILY_SWEEP_LIMIT,
        },
        dailies: {
          dateKey: today,
          progress: hydratedProgress,
          claimed: hydratedClaimed,
          livenessClaimed: hydratedLivenessClaimed,
        },
        spire: {
          weekKey,
          currentFloor: Math.max(1, Math.min(999, Math.floor(Number(raw?.spire?.currentFloor || 1)))),
          bestFloor: Math.max(0, Math.min(999, Math.floor(Number(raw?.spire?.bestFloor || 0)))),
          endlessBestFloor: Math.max(
            0,
            Math.min(
              999,
              Math.floor(
                Number(
                  raw?.spire?.endlessBestFloor ??
                    (Number(raw?.spire?.bestFloor || 0) >= 16 ? Number(raw.spire.bestFloor) : 0)
                )
              )
            )
          ),
          claimedFloors: spireClaimedFloors,
          activeBuffIds: hydratedActiveBuffs,
          pendingBuffChoices: hydratedPendingBuffs,
          pendingJumpBlessings: Math.max(0, Math.min(15, Math.floor(Number(raw?.spire?.pendingJumpBlessings || 0)))),
          unitCarry: hydratedCarry,
          sanctuaryUsed: Boolean(raw?.spire?.sanctuaryUsed),
        },
        arena: {
          dateKey: today,
          weekKey,
          rating: arenaRating,
          bestRating: Math.max(arenaRating, Math.floor(Number(raw?.arena?.bestRating ?? arenaRating))),
          tokens: Math.max(0, Math.floor(Number(raw?.arena?.tokens || 0))),
          wins: Math.max(0, Math.floor(Number(raw?.arena?.wins || 0))),
          losses: Math.max(0, Math.floor(Number(raw?.arena?.losses || 0))),
          ticketsRemaining: rawArenaSameDay
            ? Math.max(0, Math.min(ECONOMY_CONFIG.DAILY_ARENA_TICKETS, Math.floor(Number(raw.arena.ticketsRemaining ?? ECONOMY_CONFIG.DAILY_ARENA_TICKETS))))
            : ECONOMY_CONFIG.DAILY_ARENA_TICKETS,
          dailyChestClaimed: rawArenaSameDay ? Boolean(raw.arena.dailyChestClaimed) : false,
          matchupIds: hydratedMatchups.length === 3 ? hydratedMatchups : this._rollArenaMatchups(arenaRating),
          shopDailyPurchased: hydratedShopDaily,
          shopWeeklyPurchased: hydratedShopWeekly,
        },
        wishlist: {
          mythicId: (() => {
            const mId = raw?.wishlist?.mythicId;
            const c = mId ? this.catalogMap.get(mId) : null;
            return c && c.rarity === RARITY.MYTHIC ? mId : null;
          })(),
          epicIds: Array.isArray(raw?.wishlist?.epicIds)
            ? [...new Set(raw.wishlist.epicIds)].filter((id) => {
                const c = this.catalogMap.get(id);
                return c && c.rarity === RARITY.EPIC;
              }).slice(0, ECONOMY_CONFIG.WISHLIST_MAX_EPICS)
            : [],
        },
        universalShards: Math.max(0, Math.floor(Number(raw?.universalShards || 0))),
        relicDust: Math.max(0, Math.floor(Number(raw?.relicDust || 0))),
        pullMilestonesClaimed: (() => {
          const out = {};
          if (raw?.pullMilestonesClaimed && typeof raw.pullMilestonesClaimed === 'object') {
            for (const [k, v] of Object.entries(raw.pullMilestonesClaimed)) {
              if (v) out[k] = true;
            }
          }
          return out;
        })(),
        firstTenPullDone: typeof raw?.firstTenPullDone === 'boolean'
          ? raw.firstTenPullDone
          : Math.max(0, Number(raw?.totalPulls ?? 0)) >= 10,
        codexClaimedBonds: (() => {
          const out = {};
          if (raw?.codexClaimedBonds && typeof raw.codexClaimedBonds === 'object') {
            for (const [el, v] of Object.entries(raw.codexClaimedBonds)) {
              if (v) out[el] = true;
            }
          }
          return out;
        })(),
        idleChest: {
          lastClaimAt: (() => {
            const ts = Number(raw?.idleChest?.lastClaimAt);
            if (Number.isFinite(ts) && ts > 0 && ts <= Date.now()) return ts;
            return Date.now() - 15 * 60000; // Welcome bonus yield on first migration
          })(),
        },
        stageFailStreaks: (() => {
          const out = {};
          if (raw?.stageFailStreaks && typeof raw.stageFailStreaks === 'object') {
            for (const [sid, count] of Object.entries(raw.stageFailStreaks)) {
              const n = Math.max(0, Math.floor(Number(count) || 0));
              if (n > 0) out[sid] = n;
            }
          }
          return out;
        })(),
        campaignChapterChests: (() => {
          const out = {};
          if (raw?.campaignChapterChests && typeof raw.campaignChapterChests === 'object') {
            for (const [k, v] of Object.entries(raw.campaignChapterChests)) {
              if (v) out[k] = true;
            }
          }
          return out;
        })(),
        seenStoryBeats: (() => {
          const out = {};
          if (raw?.seenStoryBeats && typeof raw.seenStoryBeats === 'object') {
            for (const [k, v] of Object.entries(raw.seenStoryBeats)) {
              if (v) out[k] = true;
            }
          }
          return out;
        })(),
        dailyCheckIn: (() => {
          const rawCi = raw?.dailyCheckIn;
          const lastClaimDateKey = typeof rawCi?.lastClaimDateKey === 'string' && rawCi.lastClaimDateKey.length > 0
            ? rawCi.lastClaimDateKey
            : null;
          const claimedDays = Math.max(0, Math.min(7, Math.floor(Number(rawCi?.claimedDays) || 0)));
          const totalClaims = Math.max(0, Math.floor(Number(rawCi?.totalClaims) || 0));
          return { lastClaimDateKey, claimedDays, totalClaims };
        })(),
        dailyFreeSummon: (() => {
          const rawFs = raw?.dailyFreeSummon;
          const dateKey = typeof rawFs?.dateKey === 'string' && rawFs.dateKey.length > 0
            ? rawFs.dateKey
            : today;
          const used = dateKey === today ? Boolean(rawFs?.used) : false;
          return { dateKey: today, used };
        })(),
      };

      // Keep only valid catalog creatures in roster
      if (raw?.roster && typeof raw.roster === 'object') {
        for (const [id, entry] of Object.entries(raw.roster)) {
          if (this.catalogMap.has(id)) {
            base.roster[id] = {
              id,
              level: Math.max(1, Number(entry.level || 1)),
              stars: Math.max(1, Math.min(5, Number(entry.stars || 1))),
              acquiredAt: entry.acquiredAt || Date.now(),
            };
          }
        }
      }

      if (Array.isArray(raw?.formation)) {
        const seen = new Set();
        for (let i = 0; i < ECONOMY_CONFIG.FORMATION_SIZE; i++) {
          const id = raw.formation[i];
          if (id && base.roster[id] && this.catalogMap.has(id) && !seen.has(id)) {
            base.formation[i] = id;
            seen.add(id);
          }
        }
      }

      if (Object.keys(base.roster).length === 0) {
        this._grantStarterSquad(base);
      }

      // Safely hydrate relics (grant 4 starter Rare relics when migrating pre-relic saves)
      const validRarities = new Set(Object.values(RARITY));
      const relicByUid = new Map();
      if (Array.isArray(raw?.relics)) {
        for (const item of raw.relics) {
          if (!item || typeof item !== 'object') continue;
          const uid = typeof item.uid === 'string' && item.uid.trim() ? item.uid.trim() : null;
          if (!uid || relicByUid.has(uid)) continue;
          if (!RELIC_SLOTS[item.slot] || !RELIC_SETS[item.setId]) continue;
          const rarity = validRarities.has(item.rarity) ? item.rarity : RARITY.RARE;
          const level = Math.max(0, Math.min(RELIC_CONFIG.MAX_LEVEL, Math.floor(Number(item.level || 0))));
          const validSubstats = Array.isArray(item.substats)
            ? item.substats
                .filter((s) => s && RELIC_SUBSTAT_DEFS[s.id] && Number.isFinite(Number(s.baseValue)) && Number(s.baseValue) > 0)
                .map((s) => ({ id: s.id, baseValue: Number(s.baseValue) }))
            : [];
          const substats = validSubstats.length > 0
            ? validSubstats
            : getRelicSubstats({ uid, slot: item.slot, setId: item.setId, rarity }, 0)
                .map((s) => ({ id: s.id, baseValue: s.value }));
          const hydrated = {
            uid,
            slot: item.slot,
            setId: item.setId,
            rarity,
            level,
            substats,
            locked: Boolean(item.locked),
            acquiredAt: Number(item.acquiredAt) || Date.now(),
          };
          base.relics.push(hydrated);
          relicByUid.set(uid, hydrated);
        }
      } else {
        this._grantStarterRelics(base);
        for (const r of base.relics) {
          relicByUid.set(r.uid, r);
        }
      }

      // Safely hydrate equippedRelics (valid creature, matching slot, unique relic UID)
      if (raw?.equippedRelics && typeof raw.equippedRelics === 'object') {
        const claimedUids = new Set();
        for (const [creatureId, slotsObj] of Object.entries(raw.equippedRelics)) {
          if (!base.roster[creatureId] || !slotsObj || typeof slotsObj !== 'object') continue;
          const cleanSlots = { weapon: null, armor: null, charm: null, core: null };
          let hasAny = false;
          for (const slot of RELIC_SLOT_ORDER) {
            const uid = slotsObj[slot];
            if (typeof uid !== 'string' || claimedUids.has(uid)) continue;
            const relic = relicByUid.get(uid);
            if (!relic || relic.slot !== slot) continue;
            cleanSlots[slot] = uid;
            claimedUids.add(uid);
            hasAny = true;
          }
          if (hasAny) {
            base.equippedRelics[creatureId] = cleanSlots;
          }
        }
      }

      // Safely hydrate World Boss state (backwards-compatible)
      const wbToday = getLocalDateKey();
      const wbWeek = getLocalWeekKey();
      const rawWb = raw?.worldBoss;
      if (rawWb && typeof rawWb === 'object') {
        const sameWeek = rawWb.weekKey === wbWeek;
        const sameDay = rawWb.dateKey === wbToday;
        const validTierIds = new Set((WORLD_BOSS_CONFIG?.milestones || []).map((m) => m.id));
        const cleanClaimed = {};
        if (sameWeek && rawWb.claimedTiers && typeof rawWb.claimedTiers === 'object') {
          for (const [tid, val] of Object.entries(rawWb.claimedTiers)) {
            if (validTierIds.has(tid) && val) cleanClaimed[tid] = true;
          }
        }
        const validBossIds = new Set((WORLD_BOSS_ROSTER || []).map((b) => b.id));
        const cleanOverride = typeof rawWb.bossRotationOverride === 'string' && validBossIds.has(rawWb.bossRotationOverride)
          ? rawWb.bossRotationOverride
          : null;
        base.worldBoss = {
          weekKey: wbWeek,
          dateKey: wbToday,
          attemptsRemaining: sameDay
            ? Math.max(0, Math.min(ECONOMY_CONFIG.DAILY_WORLD_BOSS_ATTEMPTS, Math.floor(Number(rawWb.attemptsRemaining ?? ECONOMY_CONFIG.DAILY_WORLD_BOSS_ATTEMPTS))))
            : ECONOMY_CONFIG.DAILY_WORLD_BOSS_ATTEMPTS,
          bestDamage: Math.max(0, Math.floor(Number(rawWb.bestDamage || 0))),
          weeklyDamage: sameWeek ? Math.max(0, Math.floor(Number(rawWb.weeklyDamage || 0))) : 0,
          runsThisWeek: sameWeek ? Math.max(0, Math.floor(Number(rawWb.runsThisWeek || 0))) : 0,
          claimedTiers: cleanClaimed,
          bossRotationOverride: cleanOverride,
        };
      } else {
        base.worldBoss = {
          weekKey: wbWeek,
          dateKey: wbToday,
          attemptsRemaining: ECONOMY_CONFIG.DAILY_WORLD_BOSS_ATTEMPTS,
          bestDamage: 0,
          weeklyDamage: 0,
          runsThisWeek: 0,
          claimedTiers: {},
        };
      }

      // Safely hydrate Nightmare Campaign state (backwards-compatible)
      const rawNm = raw?.nightmare;
      const nmStages = NIGHTMARE_CAMPAIGN_STAGES || [];
      const validNmIds = new Set(nmStages.map((s) => s.id));
      const cleanNmCleared = {};
      if (rawNm?.cleared && typeof rawNm.cleared === 'object') {
        for (const [sid, stars] of Object.entries(rawNm.cleared)) {
          if (validNmIds.has(sid)) {
            cleanNmCleared[sid] = Math.max(1, Math.min(3, Math.floor(Number(stars) || 1)));
          }
        }
      }
      let highestNmIdx = Math.max(
        0,
        Math.min(
          Math.max(0, nmStages.length - 1),
          Math.floor(Number(rawNm?.highestUnlockedIndex || 0))
        )
      );
      // Phase 4A: v1.6 saves with N4-3 actually cleared auto-unlock N5-1 (index 12)
      if (Boolean(cleanNmCleared['N4-3']) && nmStages.length > 12) {
        highestNmIdx = Math.max(highestNmIdx, 12);
      }
      base.nightmare = {
        cleared: cleanNmCleared,
        highestUnlockedIndex: highestNmIdx,
      };

      // Safely hydrate FTUE state (veteran saves auto-complete; brand-new saves show 4-step guide)
      const rawFtue = raw?.ftue;
      if (rawFtue && typeof rawFtue === 'object') {
        base.ftue = {
          skipped: Boolean(rawFtue.skipped),
          completed: Boolean(rawFtue.completed),
          claimedBonus: Boolean(rawFtue.claimedBonus),
        };
      } else {
        const isVeteran = (base.totalPulls || 0) > 0 || Object.keys(base.campaign?.cleared || {}).length > 0;
        base.ftue = {
          skipped: false,
          completed: isVeteran,
          claimedBonus: isVeteran,
        };
      }

      // Safely hydrate one-time mode welcome cards (fresh saves see intros; veteran saves auto-seed modes already played)
      const modeIntroKeys = ['summon', 'spire', 'forge', 'arena', 'worldboss'];
      const rawIntros = raw?.seenModeIntros;
      if (rawIntros && typeof rawIntros === 'object') {
        base.seenModeIntros = {};
        for (const mk of modeIntroKeys) {
          if (rawIntros[mk]) base.seenModeIntros[mk] = true;
        }
      } else {
        const clearedMap = base.campaign?.cleared || {};
        const isFreshSave = (base.totalPulls || 0) === 0 && Object.keys(clearedMap).length === 0;
        base.seenModeIntros = isFreshSave
          ? {}
          : {
              summon: (base.totalPulls || 0) > 0,
              spire: (base.spire?.bestFloor || 0) > 0 || (base.spire?.currentFloor || 1) > 1,
              forge: (base.relicDust || 0) > 0 || (base.relics?.length || 0) > 4 || Boolean(clearedMap['2-1']),
              arena:
                (base.arena?.wins || 0) > 0 ||
                (base.arena?.losses || 0) > 0 ||
                (base.arena?.rating || ECONOMY_CONFIG.ARENA_START_RATING) !== ECONOMY_CONFIG.ARENA_START_RATING,
              worldboss: (base.worldBoss?.bestDamage || 0) > 0 || (base.worldBoss?.runsThisWeek || 0) > 0,
            };
      }

      // Safely hydrate Squad Formation Presets (Story / Boss / Arena — backwards-compatible)
      const presetIds = ['story', 'boss', 'arena'];
      const rawPresets = raw?.formationPresets && typeof raw.formationPresets === 'object' ? raw.formationPresets : null;
      base.formationPresets = {};
      for (const pid of presetIds) {
        const rawEntry = rawPresets ? rawPresets[pid] : null;
        const rawArr = Array.isArray(rawEntry) ? rawEntry : Array.isArray(rawEntry?.slots) ? rawEntry.slots : null;
        const cleanSlots = Array(ECONOMY_CONFIG.FORMATION_SIZE).fill(null);
        if (rawArr) {
          const seen = new Set();
          for (let i = 0; i < ECONOMY_CONFIG.FORMATION_SIZE; i++) {
            const cid = rawArr[i];
            if (typeof cid === 'string' && base.roster[cid] && !seen.has(cid)) {
              cleanSlots[i] = cid;
              seen.add(cid);
            }
          }
        } else if (pid === 'story' && !rawPresets) {
          for (let i = 0; i < ECONOMY_CONFIG.FORMATION_SIZE; i++) {
            cleanSlots[i] = base.formation[i] || null;
          }
        }
        base.formationPresets[pid] = cleanSlots;
      }
      base.activeFormationPreset = presetIds.includes(raw?.activeFormationPreset) ? raw.activeFormationPreset : 'story';

      // Safely hydrate Relic Loadout Presets (3 saved 4-slot loadouts — validates against owned relicByUid)
      const relicPresetIds = ['loadout_1', 'loadout_2', 'loadout_3'];
      const rawRelicPresets = raw?.relicPresets && typeof raw.relicPresets === 'object' ? raw.relicPresets : null;
      base.relicPresets = {};
      for (const rpid of relicPresetIds) {
        const rawEntry = rawRelicPresets ? rawRelicPresets[rpid] : null;
        const rawSlots = rawEntry && typeof rawEntry === 'object' ? (rawEntry.slots || rawEntry) : null;
        const cleanSlots = { weapon: null, armor: null, charm: null, core: null };
        if (rawSlots && typeof rawSlots === 'object') {
          for (const slot of RELIC_SLOT_ORDER) {
            const uid = rawSlots[slot];
            if (typeof uid !== 'string') continue;
            const relic = relicByUid.get(uid);
            if (relic && relic.slot === slot) {
              cleanSlots[slot] = uid;
            }
          }
        }
        base.relicPresets[rpid] = cleanSlots;
      }

      return base;
    }

    saveState() {
      this._persist(this.state);
      this._notify();
      return { ok: true };
    }

    _persist(stateObj) {
      try {
        this.storage.setItem(this.storageKey, JSON.stringify(stateObj));
      } catch {}
    }

    resetState() {
      this.storage.removeItem(this.storageKey);
      this.state = this.createInitialState();
      this._persist(this.state);
      this._notify();
      return { ok: true };
    }

    subscribe(fn) {
      this.listeners.add(fn);
      return () => this.listeners.delete(fn);
    }

    _notify() {
      for (const fn of this.listeners) {
        try { fn(this.state); } catch {}
      }
    }

    getFreeDailySummonStatus(now = new Date()) {
      const today = getLocalDateKey(now);
      const fs = this.state.dailyFreeSummon;
      const used = Boolean(fs && fs.dateKey === today && fs.used);
      return {
        dateKey: today,
        used,
        available: !used,
      };
    }

    summonSingle(now = new Date()) {
      const freeStatus = this.getFreeDailySummonStatus(now);
      if (freeStatus.available) {
        return this._executeSummon(1, 0, { usedFreeDaily: true, dateKey: freeStatus.dateKey });
      }
      return this._executeSummon(1, ECONOMY_CONFIG.SUMMON_COST.SINGLE);
    }

    summonTen() {
      return this._executeSummon(10, ECONOMY_CONFIG.SUMMON_COST.TEN);
    }

    getApexBannerStatus() {
      const weekKey = getLocalWeekKey();
      const featuredEntry = getFeaturedApexForWeek
        ? getFeaturedApexForWeek(weekKey)
        : (APEX_BANNER_ROSTER?.[0] || null);
      const featuredCreature = featuredEntry ? this.catalogMap.get(featuredEntry.id) || null : null;
      const pity = Math.max(0, Math.floor(Number(this.state.apexPityCounter || 0)));
      const threshold = ECONOMY_CONFIG.APEX_PITY_THRESHOLD || 80;
      const roster = (APEX_BANNER_ROSTER || [])
        .map((entry) => ({
          ...entry,
          creature: this.catalogMap.get(entry.id) || null,
          isFeatured: entry.id === featuredEntry?.id,
          owned: Boolean(this.state.roster[entry.id]),
        }))
        .filter((e) => e.creature);
      return {
        weekKey,
        featuredEntry,
        featuredCreature,
        pityCounter: pity,
        pityThreshold: threshold,
        pullsUntilPity: Math.max(1, threshold - pity),
        guaranteedNext: Boolean(this.state.apexGuaranteedNext),
        roster,
      };
    }

    summonApexSingle() {
      return this._executeApexSummon(1, ECONOMY_CONFIG.SUMMON_COST.SINGLE);
    }

    summonApexTen() {
      return this._executeApexSummon(10, ECONOMY_CONFIG.SUMMON_COST.TEN);
    }

    _executeApexSummon(count, gemCost) {
      if (this.state.currencies.gems < gemCost) {
        return { ok: false, error: 'INSUFFICIENT_GEMS', required: gemCost, available: this.state.currencies.gems };
      }
      const status = this.getApexBannerStatus();
      const featuredCreature = status.featuredCreature || this.apexPool[0] || this.poolByRarity[RARITY.MYTHIC][0];
      if (!featuredCreature) {
        return { ok: false, error: 'APEX_BANNER_UNAVAILABLE' };
      }

      this.state.currencies.gems -= gemCost;
      const results = [];
      const threshold = ECONOMY_CONFIG.APEX_PITY_THRESHOLD || 80;

      if (count === 10) {
        let simPity = this.state.apexPityCounter || 0;
        const planned = [];
        for (let i = 0; i < 10; i++) {
          const hitPity = simPity + 1 >= threshold;
          const rarity = hitPity ? RARITY.MYTHIC : this._rollRarity();
          simPity = rarity === RARITY.MYTHIC ? 0 : simPity + 1;
          planned.push({ rarity, triggeredPity: hitPity });
        }
        // 0% dead ongoing 10x pulls: upgrade slot 10 to Epic if all 10 rolled Rare
        const hasEpicOrMythic = planned.some((p) => p.rarity === RARITY.EPIC || p.rarity === RARITY.MYTHIC);
        if (!hasEpicOrMythic) {
          planned[9] = { rarity: RARITY.EPIC, triggeredPity: false, guaranteedEpicBucket: true };
        }
        for (const slot of planned) {
          results.push(this._performApexSingleRoll(featuredCreature, slot.rarity, slot.triggeredPity));
        }
      } else {
        for (let i = 0; i < count; i++) {
          results.push(this._performApexSingleRoll(featuredCreature));
        }
      }

      const historyEntries = results.map((r) => ({
        creatureId: r.creature.id,
        rarity: r.rarity,
        isDuplicate: r.isDuplicate,
        shardsGranted: r.shardsGranted,
        triggeredPity: r.triggeredPity,
        featuredHit: Boolean(r.featuredHit),
        banner: 'apex',
        timestamp: Date.now(),
      })).reverse();

      this.state.pullHistory = [...historyEntries, ...this.state.pullHistory].slice(0, 50);
      this._recordDailyProgressInternal('summon', count);
      this.saveState();
      return {
        ok: true,
        banner: 'apex',
        cost: gemCost,
        pulls: results,
        pityCounter: this.state.apexPityCounter,
        pityThreshold: threshold,
        pullsUntilPity: threshold - this.state.apexPityCounter,
        guaranteedNext: Boolean(this.state.apexGuaranteedNext),
        remainingGems: this.state.currencies.gems,
        pullMilestones: this.getPullMilestonesStatus(),
      };
    }

    _performApexSingleRoll(featuredCreature, forcedRarity = null, forcedPityFlag = null) {
      const threshold = ECONOMY_CONFIG.APEX_PITY_THRESHOLD || 80;
      this.state.totalPulls += 1;
      const triggeredPity = forcedPityFlag !== null
        ? Boolean(forcedPityFlag)
        : (this.state.apexPityCounter + 1 >= threshold);
      const rarity = forcedRarity || (triggeredPity ? RARITY.MYTHIC : this._rollRarity());
      this.state.apexPityCounter = rarity === RARITY.MYTHIC ? 0 : this.state.apexPityCounter + 1;

      let blueprint = null;
      let featuredHit = false;

      if (rarity === RARITY.MYTHIC) {
        const wonFeatured = Boolean(this.state.apexGuaranteedNext) || this.rng() < ECONOMY_CONFIG.APEX_FEATURED_RATE;
        if (wonFeatured) {
          blueprint = featuredCreature;
          featuredHit = true;
          this.state.apexGuaranteedNext = false;
        } else {
          const offBannerPool = this.allMythicsPool.filter((c) => c.id !== featuredCreature.id);
          blueprint = offBannerPool.length > 0
            ? offBannerPool[Math.floor(this.rng() * offBannerPool.length)]
            : featuredCreature;
          this.state.apexGuaranteedNext = true;
        }
      } else {
        const pool = this.poolByRarity[rarity];
        blueprint = pool[Math.floor(this.rng() * pool.length)];
      }

      const alreadyOwned = Boolean(this.state.roster[blueprint.id]);
      let shardsGranted = 0;
      let convertedToUniversal = false;
      if (alreadyOwned) {
        shardsGranted = ECONOMY_CONFIG.DUPLICATE_SHARD_YIELD[rarity];
        if (this.state.roster[blueprint.id].stars >= ECONOMY_CONFIG.MAX_STARS) {
          this.state.universalShards = (this.state.universalShards || 0) + shardsGranted;
          convertedToUniversal = true;
        } else {
          this.state.shards[blueprint.id] = (this.state.shards[blueprint.id] || 0) + shardsGranted;
        }
      } else {
        this.state.roster[blueprint.id] = { id: blueprint.id, level: 1, stars: 1, acquiredAt: Date.now() };
      }

      return {
        creature: blueprint,
        rarity,
        isNew: !alreadyOwned,
        isDuplicate: alreadyOwned,
        shardsGranted,
        convertedToUniversal,
        wishlistedHit: false,
        featuredHit,
        isApex: Boolean(blueprint.isApex),
        totalShards: this.state.shards[blueprint.id] || 0,
        triggeredPity,
        pityAfterPull: this.state.apexPityCounter,
      };
    }

    _executeSummon(count, gemCost, options = {}) {
      const usedFreeDaily = Boolean(options && options.usedFreeDaily && count === 1 && gemCost === 0);
      if (!usedFreeDaily && this.state.currencies.gems < gemCost) {
        return { ok: false, error: 'INSUFFICIENT_GEMS', required: gemCost, available: this.state.currencies.gems };
      }
      if (usedFreeDaily) {
        const today = options.dateKey || getLocalDateKey();
        this.state.dailyFreeSummon = { dateKey: today, used: true };
      } else {
        this.state.currencies.gems -= gemCost;
      }
      const results = [];

      if (count === 10) {
        const isCuratedFirstTen = !this.state.firstTenPullDone && (this.state.totalPulls || 0) === 0;
        let simPity = this.state.pityCounter || 0;
        const planned = [];
        for (let i = 0; i < 10; i++) {
          const hitPity = simPity + 1 >= ECONOMY_CONFIG.PITY_THRESHOLD;
          const rarity = hitPity ? RARITY.MYTHIC : this._rollRarity();
          simPity = rarity === RARITY.MYTHIC ? 0 : simPity + 1;
          planned.push({ rarity, triggeredPity: hitPity });
        }

        if (isCuratedFirstTen) {
          // Curated 1st 10x: guarantee >=1 Mythic + >=2 Epics (respecting Wishlist)
          if (!planned.some((p) => p.rarity === RARITY.MYTHIC)) {
            planned[9] = { rarity: RARITY.MYTHIC, triggeredPity: false, guaranteedStarter: true };
          }
          let epicCount = planned.filter((p) => p.rarity === RARITY.EPIC).length;
          for (let i = planned.length - 1; i >= 0 && epicCount < 2; i--) {
            if (planned[i].rarity === RARITY.RARE) {
              planned[i] = { rarity: RARITY.EPIC, triggeredPity: false, guaranteedStarter: true };
              epicCount += 1;
            }
          }
        } else {
          // 0% dead ongoing 10x pulls: if all 10 rolled Rare, upgrade slot 10 to Epic
          const hasEpicOrMythic = planned.some((p) => p.rarity === RARITY.EPIC || p.rarity === RARITY.MYTHIC);
          if (!hasEpicOrMythic) {
            planned[9] = { rarity: RARITY.EPIC, triggeredPity: false, guaranteedEpicBucket: true };
          }
        }

        this.state.firstTenPullDone = true;
        for (const slot of planned) {
          results.push(this._performSingleRoll(slot.rarity, slot.triggeredPity));
        }
      } else {
        for (let i = 0; i < count; i++) {
          results.push(this._performSingleRoll());
        }
      }

      const historyEntries = results.map((r) => ({
        creatureId: r.creature.id,
        rarity: r.rarity,
        isDuplicate: r.isDuplicate,
        shardsGranted: r.shardsGranted,
        triggeredPity: r.triggeredPity,
        timestamp: Date.now(),
      })).reverse();

      this.state.pullHistory = [...historyEntries, ...this.state.pullHistory].slice(0, 50);
      this._recordDailyProgressInternal('summon', count);
      this.saveState();
      return {
        ok: true,
        cost: gemCost,
        usedFreeDaily,
        pulls: results,
        pityCounter: this.state.pityCounter,
        pullsUntilPity: ECONOMY_CONFIG.PITY_THRESHOLD - this.state.pityCounter,
        remainingGems: this.state.currencies.gems,
        pullMilestones: this.getPullMilestonesStatus(),
      };
    }

    _performSingleRoll(forcedRarity = null, forcedPityFlag = null) {
      this.state.totalPulls += 1;
      const triggeredPity = forcedPityFlag !== null
        ? Boolean(forcedPityFlag)
        : (this.state.pityCounter + 1 >= ECONOMY_CONFIG.PITY_THRESHOLD);
      const rarity = forcedRarity || (triggeredPity ? RARITY.MYTHIC : this._rollRarity());
      this.state.pityCounter = rarity === RARITY.MYTHIC ? 0 : this.state.pityCounter + 1;

      const pool = this.poolByRarity[rarity];
      let blueprint = null;
      let wishlistedHit = false;

      if (rarity === RARITY.MYTHIC && this.state.wishlist?.mythicId) {
        const target = pool.find((c) => c.id === this.state.wishlist.mythicId);
        if (target && this.rng() < ECONOMY_CONFIG.WISHLIST_RATE_UP) {
          blueprint = target;
          wishlistedHit = true;
        } else if (target && pool.length > 1) {
          const others = pool.filter((c) => c.id !== target.id);
          blueprint = others[Math.floor(this.rng() * others.length)];
        }
      } else if (rarity === RARITY.EPIC && Array.isArray(this.state.wishlist?.epicIds) && this.state.wishlist.epicIds.length > 0) {
        const targets = pool.filter((c) => this.state.wishlist.epicIds.includes(c.id));
        if (targets.length > 0 && this.rng() < ECONOMY_CONFIG.WISHLIST_RATE_UP) {
          blueprint = targets[Math.floor(this.rng() * targets.length)];
          wishlistedHit = true;
        } else if (targets.length > 0 && targets.length < pool.length) {
          const others = pool.filter((c) => !this.state.wishlist.epicIds.includes(c.id));
          blueprint = others[Math.floor(this.rng() * others.length)];
        }
      }
      if (!blueprint) {
        blueprint = pool[Math.floor(this.rng() * pool.length)];
      }

      const alreadyOwned = Boolean(this.state.roster[blueprint.id]);

      let shardsGranted = 0;
      let convertedToUniversal = false;
      if (alreadyOwned) {
        shardsGranted = ECONOMY_CONFIG.DUPLICATE_SHARD_YIELD[rarity];
        if (this.state.roster[blueprint.id].stars >= ECONOMY_CONFIG.MAX_STARS) {
          this.state.universalShards = (this.state.universalShards || 0) + shardsGranted;
          convertedToUniversal = true;
        } else {
          this.state.shards[blueprint.id] = (this.state.shards[blueprint.id] || 0) + shardsGranted;
        }
      } else {
        this.state.roster[blueprint.id] = { id: blueprint.id, level: 1, stars: 1, acquiredAt: Date.now() };
      }

      return {
        creature: blueprint,
        rarity,
        isNew: !alreadyOwned,
        isDuplicate: alreadyOwned,
        shardsGranted,
        convertedToUniversal,
        wishlistedHit,
        totalShards: this.state.shards[blueprint.id] || 0,
        triggeredPity,
        pityAfterPull: this.state.pityCounter,
      };
    }

    _rollRarity() {
      const roll = this.rng();
      const mythicCutoff = ECONOMY_CONFIG.RARITY_RATES[RARITY.MYTHIC];
      const epicCutoff = mythicCutoff + ECONOMY_CONFIG.RARITY_RATES[RARITY.EPIC];
      if (roll < mythicCutoff) return RARITY.MYTHIC;
      if (roll < epicCutoff) return RARITY.EPIC;
      return RARITY.RARE;
    }

    getLevelCap(stars) {
      return ECONOMY_CONFIG.BASE_LEVEL_CAP + stars * ECONOMY_CONFIG.LEVEL_CAP_PER_STAR;
    }

    getLevelUpCost(currentLevel) {
      const n = Math.max(0, currentLevel - 1);
      return {
        gold: Math.round(80 + 45 * n + 6 * n * n),
        xp: Math.round(50 + 35 * n + 5 * n * n),
      };
    }

    getStarUpCost(currentStars) {
      if (currentStars >= ECONOMY_CONFIG.MAX_STARS) return null;
      return ECONOMY_CONFIG.STAR_UP_COSTS[currentStars] ?? null;
    }

    getRelicByUid(relicUid) {
      if (!relicUid || !Array.isArray(this.state.relics)) return null;
      return this.state.relics.find((r) => r.uid === relicUid) || null;
    }

    getRelicOwner(relicUid) {
      if (!relicUid || !this.state.equippedRelics) return null;
      for (const [creatureId, slots] of Object.entries(this.state.equippedRelics)) {
        if (!slots) continue;
        for (const slot of RELIC_SLOT_ORDER) {
          if (slots[slot] === relicUid) return creatureId;
        }
      }
      return null;
    }

    getEquippedRelics(creatureId) {
      const slots = this.state.equippedRelics?.[creatureId] || null;
      const result = { weapon: null, armor: null, charm: null, core: null };
      if (!slots) return result;
      for (const slot of RELIC_SLOT_ORDER) {
        const uid = slots[slot];
        result[slot] = uid ? this.getRelicByUid(uid) : null;
      }
      return result;
    }

    getActiveRelicSets(creatureId) {
      const equipped = this.getEquippedRelics(creatureId);
      const counts = {};
      for (const slot of RELIC_SLOT_ORDER) {
        const relic = equipped[slot];
        if (!relic) continue;
        counts[relic.setId] = (counts[relic.setId] || 0) + 1;
      }
      const active = [];
      for (const [setId, count] of Object.entries(counts)) {
        if (count >= RELIC_CONFIG.SET_PIECE_REQUIREMENT && RELIC_SETS[setId]) {
          active.push({ setId, count, set: RELIC_SETS[setId] });
        }
      }
      return active;
    }

    getActiveRelicEffects(creatureId) {
      const effects = {
        lifestealPct: 0,
        startRage: 0,
        startShieldPct: 0,
        vsDebuffedPct: 0,
      };
      const activeSets = this.getActiveRelicSets(creatureId);
      for (const entry of activeSets) {
        const mech = entry.set?.mechanicalEffect;
        if (!mech) continue;
        if (mech.lifestealPct > 0) effects.lifestealPct += mech.lifestealPct;
        if (mech.startRage > 0) effects.startRage += mech.startRage;
        if (mech.startShieldPct > 0) effects.startShieldPct += mech.startShieldPct;
        if (mech.vsDebuffedPct > 0) effects.vsDebuffedPct += mech.vsDebuffedPct;
      }
      return effects;
    }

    getCreatureRelicBonuses(creatureId) {
      const equipped = this.getEquippedRelics(creatureId);
      const flat = { hp: 0, atk: 0, def: 0, spd: 0, critRate: 0, critDmg: 0 };
      const pct = { hp: 0, atk: 0, def: 0, spd: 0 };

      for (const slot of RELIC_SLOT_ORDER) {
        const relic = equipped[slot];
        if (!relic) continue;
        const main = getRelicMainStat(relic);
        if (flat[main.stat] !== undefined) {
          flat[main.stat] += main.value;
        }
        const subs = getRelicSubstats(relic);
        for (const sub of subs) {
          if (sub.stat === 'critRate' || sub.stat === 'critDmg') {
            flat[sub.stat] += sub.value;
          } else if (sub.kind === 'pct' && pct[sub.stat] !== undefined) {
            pct[sub.stat] += sub.value;
          } else if (flat[sub.stat] !== undefined) {
            flat[sub.stat] += sub.value;
          }
        }
      }

      const activeSets = this.getActiveRelicSets(creatureId);
      for (const entry of activeSets) {
        const bonusList = Array.isArray(entry.set.bonuses) && entry.set.bonuses.length > 0
          ? entry.set.bonuses
          : [{ stat: entry.set.stat, kind: 'pct', value: entry.set.bonusPct }];
        for (const bonus of bonusList) {
          if (bonus.stat === 'critRate' || bonus.stat === 'critDmg') {
            flat[bonus.stat] += bonus.value;
          } else if (bonus.kind === 'pct' && pct[bonus.stat] !== undefined) {
            pct[bonus.stat] += bonus.value;
          } else if (flat[bonus.stat] !== undefined) {
            flat[bonus.stat] += bonus.value;
          }
        }
      }

      return { flat, pct, activeSets, equipped };
    }

    getRelicEnhanceCost(relicOrUid) {
      const relic = typeof relicOrUid === 'string' ? this.getRelicByUid(relicOrUid) : relicOrUid;
      if (!relic || relic.level >= RELIC_CONFIG.MAX_LEVEL) return null;
      const baseGold = RELIC_CONFIG.ENHANCE_BASE_GOLD[relic.rarity] ?? RELIC_CONFIG.ENHANCE_BASE_GOLD[RARITY.RARE];
      return Math.round(baseGold * (1 + relic.level * RELIC_CONFIG.ENHANCE_GOLD_STEP_MULT));
    }

    equipRelic(creatureId, relicUid) {
      if (!this.state.roster[creatureId]) return { ok: false, error: 'CREATURE_NOT_OWNED' };
      const relic = this.getRelicByUid(relicUid);
      if (!relic) return { ok: false, error: 'RELIC_NOT_FOUND' };

      const slot = relic.slot;
      const previousOwner = this.getRelicOwner(relicUid);

      if (previousOwner === creatureId && this.state.equippedRelics[creatureId]?.[slot] === relicUid) {
        return { ok: true, slot, previousOwner, replacedUid: null, unchanged: true };
      }

      // Automatically unequip from previous holder for seamless swapping
      if (previousOwner && this.state.equippedRelics[previousOwner]) {
        this.state.equippedRelics[previousOwner][slot] = null;
      }

      if (!this.state.equippedRelics[creatureId]) {
        this.state.equippedRelics[creatureId] = { weapon: null, armor: null, charm: null, core: null };
      }
      const replacedUid = this.state.equippedRelics[creatureId][slot] || null;
      this.state.equippedRelics[creatureId][slot] = relicUid;

      this.saveState();
      return { ok: true, slot, previousOwner, replacedUid };
    }

    unequipRelic(creatureId, slot) {
      if (!RELIC_SLOTS[slot]) return { ok: false, error: 'INVALID_SLOT' };
      const slots = this.state.equippedRelics?.[creatureId];
      if (!slots || !slots[slot]) return { ok: false, error: 'SLOT_EMPTY' };

      const removedUid = slots[slot];
      slots[slot] = null;
      this.saveState();
      return { ok: true, slot, removedUid };
    }

    enhanceRelic(relicUid) {
      const relic = this.getRelicByUid(relicUid);
      if (!relic) return { ok: false, error: 'RELIC_NOT_FOUND' };
      if (relic.level >= RELIC_CONFIG.MAX_LEVEL) return { ok: false, error: 'MAX_LEVEL_REACHED' };

      const cost = this.getRelicEnhanceCost(relic);
      if (this.state.currencies.gold < cost) {
        return { ok: false, error: 'INSUFFICIENT_GOLD', required: cost, available: this.state.currencies.gold };
      }

      this.state.currencies.gold -= cost;
      relic.level += 1;
      this._recordDailyProgressInternal('enhance_relic', 1);
      this.saveState();
      return { ok: true, relic, newLevel: relic.level, cost };
    }

    getSalvageableUnusedByRarity(rarity) {
      const equippedUids = new Set();
      for (const slots of Object.values(this.state.equippedRelics || {})) {
        if (!slots) continue;
        for (const slot of RELIC_SLOT_ORDER) {
          if (slots[slot]) equippedUids.add(slots[slot]);
        }
      }
      const relics = (this.state.relics || []).filter(
        (r) => r && !r.locked && r.rarity === rarity && Number(r.level || 0) === 0 && !equippedUids.has(r.uid)
      );
      const totalGold = relics.reduce((sum, r) => sum + getRelicSalvageValue(r), 0);
      const totalDust = relics.reduce((sum, r) => sum + getRelicSalvageDust(r), 0);
      return { relics, count: relics.length, totalGold, totalDust };
    }

    getSalvageableUnusedRares() {
      return this.getSalvageableUnusedByRarity(RARITY.RARE);
    }

    getSalvageableUnusedEpics() {
      return this.getSalvageableUnusedByRarity(RARITY.EPIC);
    }

    _pruneRelicUidsFromPresets(removedUidSet) {
      if (!removedUidSet || removedUidSet.size === 0 || !this.state.relicPresets) return;
      for (const slots of Object.values(this.state.relicPresets)) {
        if (!slots || typeof slots !== 'object') continue;
        for (const slot of RELIC_SLOT_ORDER) {
          if (slots[slot] && removedUidSet.has(slots[slot])) {
            slots[slot] = null;
          }
        }
      }
    }

    toggleRelicLock(relicUid) {
      const relic = this.getRelicByUid(relicUid);
      if (!relic) return { ok: false, error: 'RELIC_NOT_FOUND' };
      relic.locked = !relic.locked;
      this.saveState();
      return { ok: true, relic, locked: relic.locked };
    }

    getRelicPresets() {
      const defs = [
        { id: 'loadout_1', name: 'Set 1', icon: '⚔️' },
        { id: 'loadout_2', name: 'Set 2', icon: '🛡️' },
        { id: 'loadout_3', name: 'Set 3', icon: '🐉' },
      ];
      if (!this.state.relicPresets || typeof this.state.relicPresets !== 'object') {
        this.state.relicPresets = {
          loadout_1: { weapon: null, armor: null, charm: null, core: null },
          loadout_2: { weapon: null, armor: null, charm: null, core: null },
          loadout_3: { weapon: null, armor: null, charm: null, core: null },
        };
      }
      return defs.map((def) => {
        const rawSlots = this.state.relicPresets[def.id] || { weapon: null, armor: null, charm: null, core: null };
        const slots = {};
        let filledCount = 0;
        for (const slot of RELIC_SLOT_ORDER) {
          const uid = rawSlots[slot];
          const relic = uid ? this.getRelicByUid(uid) : null;
          slots[slot] = relic && relic.slot === slot ? uid : null;
          if (slots[slot]) filledCount += 1;
        }
        return { ...def, slots, filledCount };
      });
    }

    saveRelicPreset(presetId, creatureId) {
      const validIds = ['loadout_1', 'loadout_2', 'loadout_3'];
      if (!validIds.includes(presetId)) return { ok: false, error: 'INVALID_PRESET' };
      if (!this.state.roster[creatureId]) return { ok: false, error: 'CREATURE_NOT_OWNED' };
      const equipped = this.state.equippedRelics?.[creatureId] || {};
      const clean = { weapon: null, armor: null, charm: null, core: null };
      let filledCount = 0;
      for (const slot of RELIC_SLOT_ORDER) {
        const uid = equipped[slot];
        const relic = uid ? this.getRelicByUid(uid) : null;
        if (relic && relic.slot === slot) {
          clean[slot] = uid;
          filledCount += 1;
        }
      }
      if (filledCount === 0) return { ok: false, error: 'NO_RELICS_EQUIPPED' };
      if (!this.state.relicPresets || typeof this.state.relicPresets !== 'object') {
        this.state.relicPresets = {};
      }
      this.state.relicPresets[presetId] = clean;
      this.saveState();
      return { ok: true, presetId, filledCount };
    }

    applyRelicPreset(presetId, creatureId) {
      const validIds = ['loadout_1', 'loadout_2', 'loadout_3'];
      if (!validIds.includes(presetId)) return { ok: false, error: 'INVALID_PRESET' };
      if (!this.state.roster[creatureId]) return { ok: false, error: 'CREATURE_NOT_OWNED' };
      const preset = this.getRelicPresets().find((p) => p.id === presetId);
      if (!preset || preset.filledCount === 0) return { ok: false, error: 'PRESET_EMPTY' };

      let equippedCount = 0;
      for (const slot of RELIC_SLOT_ORDER) {
        const uid = preset.slots[slot];
        if (!uid) continue;
        const res = this.equipRelic(creatureId, uid);
        if (res.ok) equippedCount += 1;
      }
      return { ok: true, preset, equippedCount };
    }

    salvageRelic(relicUid) {
      const idx = (this.state.relics || []).findIndex((r) => r.uid === relicUid);
      if (idx === -1) return { ok: false, error: 'RELIC_NOT_FOUND' };
      if (this.state.relics[idx]?.locked) return { ok: false, error: 'RELIC_LOCKED' };
      if (this.getRelicOwner(relicUid)) return { ok: false, error: 'RELIC_EQUIPPED' };

      const [removed] = this.state.relics.splice(idx, 1);
      this._pruneRelicUidsFromPresets(new Set([relicUid]));
      const goldEarned = getRelicSalvageValue(removed);
      const dustEarned = getRelicSalvageDust(removed);
      this.state.currencies.gold += goldEarned;
      this.state.relicDust = (this.state.relicDust || 0) + dustEarned;
      this.saveState();
      return { ok: true, relic: removed, goldEarned, dustEarned, totalDust: this.state.relicDust };
    }

    salvageUnusedRares() {
      const { relics, count, totalGold, totalDust } = this.getSalvageableUnusedRares();
      if (count === 0) return { ok: false, error: 'NO_UNUSED_RARES', count: 0, goldEarned: 0, dustEarned: 0 };

      const removeSet = new Set(relics.map((r) => r.uid));
      this.state.relics = this.state.relics.filter((r) => !removeSet.has(r.uid));
      this._pruneRelicUidsFromPresets(removeSet);
      this.state.currencies.gold += totalGold;
      this.state.relicDust = (this.state.relicDust || 0) + totalDust;
      this.saveState();
      return { ok: true, count, goldEarned: totalGold, dustEarned: totalDust, totalDust: this.state.relicDust };
    }

    salvageUnusedEpics() {
      const { relics, count, totalGold, totalDust } = this.getSalvageableUnusedEpics();
      if (count === 0) return { ok: false, error: 'NO_UNUSED_EPICS', count: 0, goldEarned: 0, dustEarned: 0 };

      const removeSet = new Set(relics.map((r) => r.uid));
      this.state.relics = this.state.relics.filter((r) => !removeSet.has(r.uid));
      this._pruneRelicUidsFromPresets(removeSet);
      this.state.currencies.gold += totalGold;
      this.state.relicDust = (this.state.relicDust || 0) + totalDust;
      this.saveState();
      return { ok: true, count, goldEarned: totalGold, dustEarned: totalDust, totalDust: this.state.relicDust };
    }

    getRelicForgeRecipe(rarity = RARITY.EPIC, targetedSlot = false) {
      const recipes = RELIC_CONFIG.FORGE_RECIPES || {};
      const key = `${rarity === RARITY.MYTHIC ? 'mythic' : 'epic'}_${targetedSlot ? 'slot' : 'random'}`;
      return recipes[key] || recipes.epic_random;
    }

    forgeRelic({ setId, rarity = RARITY.EPIC, slot = null } = {}) {
      if (!RELIC_SETS[setId]) return { ok: false, error: 'INVALID_SET' };
      const targetedSlot = Boolean(slot && RELIC_SLOTS[slot]);
      const recipe = this.getRelicForgeRecipe(rarity, targetedSlot);
      if (!recipe) return { ok: false, error: 'INVALID_RECIPE' };

      const availableDust = Math.max(0, Math.floor(Number(this.state.relicDust || 0)));
      if (availableDust < recipe.dust) {
        return { ok: false, error: 'INSUFFICIENT_DUST', required: recipe.dust, available: availableDust };
      }
      if (this.state.currencies.gold < recipe.gold) {
        return { ok: false, error: 'INSUFFICIENT_GOLD', required: recipe.gold, available: this.state.currencies.gold };
      }

      this.state.relicDust = availableDust - recipe.dust;
      this.state.currencies.gold -= recipe.gold;

      const chosenSlot = targetedSlot
        ? slot
        : RELIC_SLOT_ORDER[Math.floor(this.rng() * RELIC_SLOT_ORDER.length)];

      const relic = {
        uid: this._createRelicUid('rel'),
        slot: chosenSlot,
        setId,
        rarity: recipe.rarity,
        level: 0,
        substats: generateRelicSubstats(chosenSlot, recipe.rarity, this.rng),
        locked: false,
        acquiredAt: Date.now(),
      };
      this.state.relics.push(relic);
      this.saveState();
      return {
        ok: true,
        relic,
        dustSpent: recipe.dust,
        goldSpent: recipe.gold,
        dustRemaining: this.state.relicDust,
      };
    }

    autoEquipSquadRelics() {
      const deployedIds = (this.state.formation || []).filter((id) => Boolean(id && this.state.roster[id]));
      if (deployedIds.length === 0) return { ok: false, error: 'EMPTY_FORMATION', updatedUnits: 0, totalChangedSlots: 0 };

      // Prioritize Strikers -> Controllers -> Tanks -> Supports so carries claim best role-matched gear first
      const rolePriority = { Striker: 0, Controller: 1, Tank: 2, Support: 3 };
      const ordered = [...deployedIds].sort((a, b) => {
        const bpA = this.catalogMap.get(a);
        const bpB = this.catalogMap.get(b);
        return (rolePriority[bpA?.role] ?? 4) - (rolePriority[bpB?.role] ?? 4);
      });

      let updatedUnits = 0;
      let totalChangedSlots = 0;
      for (const id of ordered) {
        const res = this.autoEquipBestRelics(id);
        if (res.ok && res.changedSlots > 0) {
          updatedUnits += 1;
          totalChangedSlots += res.changedSlots;
        }
      }
      return { ok: true, updatedUnits, totalChangedSlots };
    }

    autoEquipBestRelics(creatureId) {
      const owned = this.state.roster[creatureId];
      const blueprint = this.catalogMap.get(creatureId);
      if (!owned || !blueprint) return { ok: false, error: 'CREATURE_NOT_OWNED' };

      const roleWeightsMap = {
        Striker: { hp: 0.10, atk: 3.4, def: 0.7, spd: 1.6, critRate: 950, critDmg: 420 },
        Tank:    { hp: 0.34, atk: 1.1, def: 3.1, spd: 1.0, critRate: 180, critDmg: 90 },
        Support: { hp: 0.24, atk: 2.3, def: 1.5, spd: 2.6, critRate: 220, critDmg: 100 },
      };
      const weights = roleWeightsMap[blueprint.role] || roleWeightsMap.Striker;

      const levelMult = 1 + (owned.level - 1) * 0.08;
      const starMult = getStarStatMultiplier(owned.stars);
      const totalMult = levelMult * starMult;
      const baseStats = {
        hp: blueprint.baseStats.hp * totalMult,
        atk: blueprint.baseStats.atk * totalMult,
        def: blueprint.baseStats.def * totalMult,
        spd: blueprint.baseStats.spd * (1 + (owned.stars - 1) * 0.05),
        critRate: blueprint.baseStats.critRate + (owned.stars - 1) * 0.015,
        critDmg: blueprint.baseStats.critDmg + (owned.stars - 1) * 0.05,
      };

      // Map UIDs equipped on OTHER creatures so we never steal teammates' gear
      const otherEquippedUids = new Set();
      for (const [ownerId, slots] of Object.entries(this.state.equippedRelics || {})) {
        if (ownerId === creatureId || !slots) continue;
        for (const slot of RELIC_SLOT_ORDER) {
          if (slots[slot]) otherEquippedUids.add(slots[slot]);
        }
      }

      const scoreSingleRelic = (relic) => {
        const main = getRelicMainStat(relic);
        let sc = (weights[main.stat] || 1) * main.value;
        for (const sub of getRelicSubstats(relic)) {
          if (sub.stat === 'critRate' || sub.stat === 'critDmg') {
            sc += (weights[sub.stat] || 0) * sub.value;
          } else if (sub.kind === 'pct') {
            sc += (weights[sub.stat] || 1) * (baseStats[sub.stat] || 0) * sub.value;
          } else {
            sc += (weights[sub.stat] || 1) * sub.value;
          }
        }
        return sc;
      };

      const currentEquipped = this.getEquippedRelics(creatureId);
      const slotCandidates = {};

      for (const slot of RELIC_SLOT_ORDER) {
        const available = (this.state.relics || [])
          .filter((r) => r && r.slot === slot && !otherEquippedUids.has(r.uid))
          .map((r) => ({ relic: r, singleScore: scoreSingleRelic(r) }))
          .sort((a, b) => b.singleScore - a.singleScore);

        if (available.length === 0) {
          slotCandidates[slot] = [null];
          continue;
        }

        // Keep top overall + best relic per setId (up to 6 candidates/slot) to capture optimal 2pc sets quickly
        const picked = [];
        const pickedUids = new Set();
        const addCandidate = (relic) => {
          if (!relic || pickedUids.has(relic.uid)) return;
          picked.push(relic);
          pickedUids.add(relic.uid);
        };

        if (currentEquipped[slot]) addCandidate(currentEquipped[slot]);
        addCandidate(available[0].relic);
        const seenSets = new Set();
        for (const item of available) {
          if (!seenSets.has(item.relic.setId)) {
            seenSets.add(item.relic.setId);
            addCandidate(item.relic);
          }
          if (picked.length >= 6) break;
        }
        slotCandidates[slot] = picked;
      }

      const scoreLoadout = (combo) => {
        const flat = { hp: 0, atk: 0, def: 0, spd: 0, critRate: 0, critDmg: 0 };
        const pct = { hp: 0, atk: 0, def: 0, spd: 0 };
        const setCounts = {};

        for (const relic of combo) {
          if (!relic) continue;
          setCounts[relic.setId] = (setCounts[relic.setId] || 0) + 1;
          const main = getRelicMainStat(relic);
          if (flat[main.stat] !== undefined) flat[main.stat] += main.value;
          for (const sub of getRelicSubstats(relic)) {
            if (sub.stat === 'critRate' || sub.stat === 'critDmg') {
              flat[sub.stat] += sub.value;
            } else if (sub.kind === 'pct' && pct[sub.stat] !== undefined) {
              pct[sub.stat] += sub.value;
            } else if (flat[sub.stat] !== undefined) {
              flat[sub.stat] += sub.value;
            }
          }
        }

        let mechanicalBonusScore = 0;
        for (const [setId, count] of Object.entries(setCounts)) {
          if (count < RELIC_CONFIG.SET_PIECE_REQUIREMENT || !RELIC_SETS[setId]) continue;
          const setDef = RELIC_SETS[setId];
          const bonusList = setDef.bonuses || [{ stat: setDef.stat, kind: 'pct', value: setDef.bonusPct }];
          for (const bonus of bonusList) {
            if (bonus.stat === 'critRate' || bonus.stat === 'critDmg') {
              flat[bonus.stat] += bonus.value;
            } else if (bonus.kind === 'pct' && pct[bonus.stat] !== undefined) {
              pct[bonus.stat] += bonus.value;
            } else if (flat[bonus.stat] !== undefined) {
              flat[bonus.stat] += bonus.value;
            }
          }
          const mech = setDef.mechanicalEffect;
          if (mech) {
            const role = blueprint.role || 'Striker';
            if (mech.lifestealPct > 0) {
              mechanicalBonusScore += baseStats.atk * (role === 'Striker' ? 0.55 : role === 'Controller' ? 0.35 : 0.25);
            }
            if (mech.startRage > 0) {
              mechanicalBonusScore += baseStats.spd * (role === 'Controller' || role === 'Support' ? 1.4 : 0.95);
            }
            if (mech.startShieldPct > 0) {
              mechanicalBonusScore += baseStats.hp * (role === 'Tank' ? 0.08 : role === 'Support' ? 0.065 : 0.045);
            }
            if (mech.vsDebuffedPct > 0) {
              mechanicalBonusScore += baseStats.atk * (role === 'Striker' || role === 'Controller' ? 0.52 : 0.18);
            }
          }
        }

        const hp = (baseStats.hp + flat.hp) * (1 + pct.hp);
        const atk = (baseStats.atk + flat.atk) * (1 + pct.atk);
        const def = (baseStats.def + flat.def) * (1 + pct.def);
        const spd = (baseStats.spd + flat.spd) * (1 + pct.spd);
        const critRate = Math.min(0.95, baseStats.critRate + flat.critRate);
        const critDmg = baseStats.critDmg + flat.critDmg;

        return (
          hp * weights.hp +
          atk * weights.atk +
          def * weights.def +
          spd * weights.spd +
          critRate * weights.critRate +
          critDmg * weights.critDmg +
          mechanicalBonusScore
        );
      };

      const curCombo = RELIC_SLOT_ORDER.map((s) => currentEquipped[s] || null);
      let bestCombo = curCombo;
      let bestScore = scoreLoadout(curCombo);

      for (const w of slotCandidates.weapon) {
        for (const a of slotCandidates.armor) {
          for (const c of slotCandidates.charm) {
            for (const o of slotCandidates.core) {
              const combo = [w, a, c, o];
              const sc = scoreLoadout(combo);
              if (sc > bestScore + 1e-6) {
                bestScore = sc;
                bestCombo = combo;
              }
            }
          }
        }
      }

      if (!this.state.equippedRelics[creatureId]) {
        this.state.equippedRelics[creatureId] = { weapon: null, armor: null, charm: null, core: null };
      }

      let changedSlots = 0;
      RELIC_SLOT_ORDER.forEach((slot, idx) => {
        const nextUid = bestCombo[idx]?.uid || null;
        if (this.state.equippedRelics[creatureId][slot] !== nextUid) {
          this.state.equippedRelics[creatureId][slot] = nextUid;
          changedSlots += 1;
        }
      });

      if (changedSlots > 0) {
        this.saveState();
      }
      return {
        ok: true,
        changedSlots,
        activeSets: this.getActiveRelicSets(creatureId),
      };
    }

    grantRandomRelic(chapter = 1, options = {}) {
      const clampedChapter = Math.max(1, Math.min(5, Math.floor(Number(chapter) || 1)));
      const table = RELIC_DROP_RATES_BY_CHAPTER[clampedChapter] || RELIC_DROP_RATES_BY_CHAPTER[1];

      const roll = this.rng();
      let rarity;
      if (options.minRarity === RARITY.MYTHIC) {
        rarity = RARITY.MYTHIC;
      } else if (options.minRarity === RARITY.EPIC) {
        rarity = roll < 0.25 ? RARITY.MYTHIC : RARITY.EPIC;
      } else {
        const mythicCut = table[RARITY.MYTHIC] || 0;
        const epicCut = mythicCut + (table[RARITY.EPIC] || 0);
        rarity = roll < mythicCut ? RARITY.MYTHIC : roll < epicCut ? RARITY.EPIC : RARITY.RARE;
      }

      const slot = RELIC_SLOT_ORDER[Math.floor(this.rng() * RELIC_SLOT_ORDER.length)];
      const setIds = Object.keys(RELIC_SETS);
      const setId = setIds[Math.floor(this.rng() * setIds.length)];

      const relic = {
        uid: this._createRelicUid('rel'),
        slot,
        setId,
        rarity,
        level: 0,
        substats: generateRelicSubstats(slot, rarity, this.rng),
        locked: false,
        acquiredAt: Date.now(),
      };
      this.state.relics.push(relic);
      if (!options.skipSave) {
        this.saveState();
      }
      return relic;
    }

    getCreatureStats(creatureId) {
      const owned = this.state.roster[creatureId];
      const blueprint = this.catalogMap.get(creatureId);
      if (!owned || !blueprint) return null;
      const levelMult = 1 + (owned.level - 1) * 0.08;
      const starMult = getStarStatMultiplier(owned.stars);
      const totalMult = levelMult * starMult;

      const baseHp = blueprint.baseStats.hp * totalMult;
      const baseAtk = blueprint.baseStats.atk * totalMult;
      const baseDef = blueprint.baseStats.def * totalMult;
      const baseSpd = blueprint.baseStats.spd * (1 + (owned.stars - 1) * 0.05);

      const { flat, pct } = this.getCreatureRelicBonuses(creatureId);
      const bondBonus = this.getElementBondBonus(blueprint.element);

      return {
        hp: Math.round((baseHp + flat.hp) * (1 + pct.hp + bondBonus.hpPct)),
        atk: Math.round((baseAtk + flat.atk) * (1 + pct.atk + bondBonus.atkPct)),
        def: Math.round((baseDef + flat.def) * (1 + pct.def)),
        spd: Math.round((baseSpd + flat.spd) * (1 + pct.spd)),
        critRate: Math.min(0.95, Number((blueprint.baseStats.critRate + (owned.stars - 1) * 0.015 + flat.critRate).toFixed(3))),
        critDmg: Number((blueprint.baseStats.critDmg + (owned.stars - 1) * 0.05 + flat.critDmg).toFixed(2)),
      };
    }

    getCreaturePower(creatureId) {
      const s = this.getCreatureStats(creatureId);
      if (!s) return 0;
      const critFactor = 1 + Math.max(0, s.critRate) * Math.max(0, s.critDmg - 1);
      return Math.round(s.hp * 0.19 + s.atk * critFactor * 2.75 + s.def * 1.65 + s.spd * 1.4);
    }

    getSquadPower() {
      return this.state.formation.reduce((sum, id) => sum + (id ? this.getCreaturePower(id) : 0), 0);
    }

    levelUpCreature(creatureId, levels = 1) {
      const owned = this.state.roster[creatureId];
      if (!owned) return { ok: false, error: 'CREATURE_NOT_OWNED' };
      const levelCap = this.getLevelCap(owned.stars);
      if (owned.level >= levelCap) return { ok: false, error: 'LEVEL_CAP_REACHED' };

      const targetSteps = Math.min(Math.max(1, Math.floor(levels)), levelCap - owned.level);
      let totalGold = 0;
      let totalXp = 0;
      for (let i = 0; i < targetSteps; i++) {
        const c = this.getLevelUpCost(owned.level + i);
        totalGold += c.gold;
        totalXp += c.xp;
      }
      if (this.state.currencies.gold < totalGold) return { ok: false, error: 'INSUFFICIENT_GOLD', required: totalGold };
      if (this.state.currencies.xp < totalXp) return { ok: false, error: 'INSUFFICIENT_XP', required: totalXp };

      this.state.currencies.gold -= totalGold;
      this.state.currencies.xp -= totalXp;
      owned.level += targetSteps;
      this._recordDailyProgressInternal('level_up', 1);
      this.saveState();
      return { ok: true, newLevel: owned.level };
    }

    getUnitInvestedResources(level) {
      const targetLevel = Math.max(1, Math.floor(Number(level) || 1));
      let gold = 0;
      let xp = 0;
      for (let l = 1; l < targetLevel; l++) {
        const c = this.getLevelUpCost(l);
        gold += c.gold;
        xp += c.xp;
      }
      return { gold, xp };
    }

    getResetCreaturePreview(creatureId) {
      const owned = this.state.roster[creatureId];
      if (!owned) return { ok: false, error: 'CREATURE_NOT_OWNED', canReset: false };
      if (owned.level <= 1) {
        return {
          ok: true,
          canReset: false,
          level: owned.level,
          isFree: true,
          gemCost: 0,
          refundGold: 0,
          refundXp: 0,
        };
      }
      const invested = this.getUnitInvestedResources(owned.level);
      const isFree = owned.level <= ECONOMY_CONFIG.UNIT_RESET_FREE_MAX_LEVEL;
      const gemCost = isFree ? 0 : ECONOMY_CONFIG.UNIT_RESET_GEM_COST;
      return {
        ok: true,
        canReset: true,
        level: owned.level,
        isFree,
        gemCost,
        canAfford: this.state.currencies.gems >= gemCost,
        refundGold: invested.gold,
        refundXp: invested.xp,
      };
    }

    resetCreatureLevel(creatureId) {
      const owned = this.state.roster[creatureId];
      if (!owned) return { ok: false, error: 'CREATURE_NOT_OWNED' };
      if (owned.level <= 1) return { ok: false, error: 'ALREADY_LEVEL_ONE' };

      const preview = this.getResetCreaturePreview(creatureId);
      if (preview.gemCost > 0 && this.state.currencies.gems < preview.gemCost) {
        return {
          ok: false,
          error: 'INSUFFICIENT_GEMS',
          required: preview.gemCost,
          available: this.state.currencies.gems,
        };
      }

      const previousLevel = owned.level;
      if (preview.gemCost > 0) {
        this.state.currencies.gems -= preview.gemCost;
      }
      owned.level = 1;
      this.state.currencies.gold += preview.refundGold;
      this.state.currencies.xp += preview.refundXp;
      this.saveState();

      return {
        ok: true,
        previousLevel,
        refundGold: preview.refundGold,
        refundXp: preview.refundXp,
        gemCost: preview.gemCost,
      };
    }

    starUpCreature(creatureId) {
      const owned = this.state.roster[creatureId];
      if (!owned) return { ok: false, error: 'CREATURE_NOT_OWNED' };
      if (owned.stars >= ECONOMY_CONFIG.MAX_STARS) return { ok: false, error: 'MAX_STARS_REACHED' };
      const shardCost = this.getStarUpCost(owned.stars);
      const available = this.state.shards[creatureId] || 0;
      if (available < shardCost) return { ok: false, error: 'INSUFFICIENT_SHARDS', required: shardCost, available };

      this.state.shards[creatureId] = available - shardCost;
      owned.stars += 1;
      this.saveState();
      return { ok: true, newStars: owned.stars };
    }

    getFormationPresets() {
      const defs = [
        { id: 'story', name: 'Story', icon: '🗺️' },
        { id: 'boss', name: 'Boss', icon: '🐉' },
        { id: 'arena', name: 'Arena', icon: '⚔️' },
      ];
      if (!this.state.formationPresets || typeof this.state.formationPresets !== 'object') {
        this.state.formationPresets = {
          story: [...this.state.formation],
          boss: Array(ECONOMY_CONFIG.FORMATION_SIZE).fill(null),
          arena: Array(ECONOMY_CONFIG.FORMATION_SIZE).fill(null),
        };
      }
      return defs.map((def) => {
        const rawSlots = Array.isArray(this.state.formationPresets[def.id])
          ? this.state.formationPresets[def.id]
          : Array(ECONOMY_CONFIG.FORMATION_SIZE).fill(null);
        const seen = new Set();
        const slots = Array(ECONOMY_CONFIG.FORMATION_SIZE).fill(null);
        let filledCount = 0;
        let power = 0;
        for (let i = 0; i < ECONOMY_CONFIG.FORMATION_SIZE; i++) {
          const cid = rawSlots[i];
          if (typeof cid === 'string' && this.state.roster[cid] && !seen.has(cid)) {
            slots[i] = cid;
            seen.add(cid);
            filledCount += 1;
            power += this.getCreaturePower(cid);
          }
        }
        const matchesCurrent = slots.every((cid, idx) => (this.state.formation[idx] || null) === cid);
        return {
          ...def,
          slots,
          filledCount,
          power,
          isActive: this.state.activeFormationPreset === def.id,
          matchesCurrent,
        };
      });
    }

    saveFormationPreset(presetId) {
      if (!['story', 'boss', 'arena'].includes(presetId)) return { ok: false, error: 'INVALID_PRESET' };
      const filledCount = this.state.formation.filter(Boolean).length;
      if (filledCount === 0) return { ok: false, error: 'EMPTY_FORMATION' };
      if (!this.state.formationPresets || typeof this.state.formationPresets !== 'object') {
        this.state.formationPresets = {};
      }
      this.state.formationPresets[presetId] = [...this.state.formation];
      this.state.activeFormationPreset = presetId;
      this.saveState();
      return { ok: true, presetId, filledCount };
    }

    applyFormationPreset(presetId) {
      if (!['story', 'boss', 'arena'].includes(presetId)) return { ok: false, error: 'INVALID_PRESET' };
      const preset = this.getFormationPresets().find((p) => p.id === presetId);
      if (!preset || preset.filledCount === 0) return { ok: false, error: 'PRESET_EMPTY' };
      this.state.formation = [...preset.slots];
      this.state.activeFormationPreset = presetId;
      this.saveState();
      return { ok: true, preset, power: this.getSquadPower() };
    }

    assignFormationSlot(slotIndex, creatureId) {
      if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= ECONOMY_CONFIG.FORMATION_SIZE) {
        return { ok: false, error: 'INVALID_SLOT_INDEX' };
      }
      if (creatureId === null) {
        this.state.formation[slotIndex] = null;
        this.saveState();
        return { ok: true };
      }
      if (!this.state.roster[creatureId]) return { ok: false, error: 'CREATURE_NOT_OWNED' };

      const existingSlot = this.state.formation.indexOf(creatureId);
      if (existingSlot !== -1 && existingSlot !== slotIndex) {
        const displaced = this.state.formation[slotIndex];
        this.state.formation[slotIndex] = creatureId;
        this.state.formation[existingSlot] = displaced;
      } else {
        this.state.formation[slotIndex] = creatureId;
      }
      this.saveState();
      return { ok: true };
    }

    swapFormationSlots(slotA, slotB) {
      const tmp = this.state.formation[slotA];
      this.state.formation[slotA] = this.state.formation[slotB];
      this.state.formation[slotB] = tmp;
      this.saveState();
      return { ok: true };
    }

    autoFillBestFormation() {
      const ownedList = Object.keys(this.state.roster)
        .map((id) => ({ id, role: this.catalogMap.get(id).role, power: this.getCreaturePower(id) }))
        .sort((a, b) => b.power - a.power)
        .slice(0, 6);

      const tanks = ownedList.filter((u) => u.role === 'Tank');
      const others = ownedList.filter((u) => u.role !== 'Tank');
      const ordered = [...tanks, ...others];

      const nextForm = Array(6).fill(null);
      // Place tanks front first (0,1,2), then remaining fill back (3,4,5) and front
      const frontPriority = [0, 1, 2, 3, 4, 5];
      const backPriority = [3, 4, 5, 0, 1, 2];

      tanks.forEach((u) => {
        const slot = frontPriority.find((s) => nextForm[s] === null);
        if (slot !== undefined) nextForm[slot] = u.id;
      });
      others.forEach((u) => {
        const slot = backPriority.find((s) => nextForm[s] === null);
        if (slot !== undefined) nextForm[slot] = u.id;
      });

      this.state.formation = nextForm;
      this.saveState();
    }

    getActiveSquad() {
      return this.state.formation.map((creatureId, slotIndex) => {
        if (!creatureId) return { slotIndex, empty: true, creature: null };
        const owned = this.state.roster[creatureId];
        const blueprint = this.catalogMap.get(creatureId);
        return {
          slotIndex,
          empty: false,
          creature: {
            ...blueprint,
            ...owned,
            shards: this.state.shards[creatureId] || 0,
            levelCap: this.getLevelCap(owned.stars),
            stats: this.getCreatureStats(creatureId),
            relicEffects: this.getActiveRelicEffects(creatureId),
          },
        };
      });
    }

    grantCurrencies({ gold = 0, xp = 0, gems = 0, relicDust = 0 } = {}) {
      this.state.currencies.gold += Math.max(0, Math.floor(gold));
      this.state.currencies.xp += Math.max(0, Math.floor(xp));
      this.state.currencies.gems += Math.max(0, Math.floor(gems));
      if (relicDust > 0) {
        this.state.relicDust = (this.state.relicDust || 0) + Math.floor(relicDust);
      }
      this.saveState();
    }

    recordStageClear(stageIndex, stageId, starsEarned) {
      const prev = this.state.campaign.cleared[stageId] || 0;
      const isFirstClear = prev === 0;
      if (starsEarned > prev) {
        this.state.campaign.cleared[stageId] = starsEarned;
      }
      if (stageIndex + 1 > this.state.campaign.highestUnlockedIndex) {
        this.state.campaign.highestUnlockedIndex = Math.min(CAMPAIGN_STAGES.length - 1, stageIndex + 1);
      }
      if (this.state.stageFailStreaks && this.state.stageFailStreaks[stageId]) {
        delete this.state.stageFailStreaks[stageId];
      }
      this._recordDailyProgressInternal('win_battles', 1);
      this.saveState();
      return isFirstClear;
    }

    recordStageFailure(stageId) {
      if (!stageId) return 0;
      if (!this.state.stageFailStreaks) this.state.stageFailStreaks = {};
      this.state.stageFailStreaks[stageId] = (this.state.stageFailStreaks[stageId] || 0) + 1;
      this.saveState();
      return this.state.stageFailStreaks[stageId];
    }

    getStageFailStreak(stageId) {
      return this.state.stageFailStreaks?.[stageId] || 0;
    }

    // ======================================================================
    // DAILY RESET, 3★ CAMPAIGN SWEEP, DAILY MISSIONS & RED-DOT MANAGER
    // ======================================================================

    ensureDailyState(persistOnChange = true) {
      const today = getLocalDateKey();
      const weekKey = getLocalWeekKey();
      let changed = false;
      if (!this.state.sweeps || this.state.sweeps.dateKey !== today) {
        this.state.sweeps = {
          dateKey: today,
          remaining: ECONOMY_CONFIG.DAILY_SWEEP_LIMIT,
        };
        changed = true;
      }
      if (!this.state.dailies || this.state.dailies.dateKey !== today) {
        this.state.dailies = {
          dateKey: today,
          progress: {},
          claimed: {},
          livenessClaimed: {},
        };
        changed = true;
      } else if (!this.state.dailies.livenessClaimed || typeof this.state.dailies.livenessClaimed !== 'object') {
        this.state.dailies.livenessClaimed = {};
        changed = true;
      }
      if (!this.state.dailyFreeSummon || this.state.dailyFreeSummon.dateKey !== today) {
        this.state.dailyFreeSummon = { dateKey: today, used: false };
        changed = true;
      }
      if (!this.state.dailyCheckIn || typeof this.state.dailyCheckIn !== 'object') {
        this.state.dailyCheckIn = { lastClaimDateKey: null, claimedDays: 0, totalClaims: 0 };
        changed = true;
      } else if (this.state.dailyCheckIn.claimedDays >= 7 && this.state.dailyCheckIn.lastClaimDateKey !== today) {
        this.state.dailyCheckIn.claimedDays = 0;
        changed = true;
      }
      if (!this.state.spire) {
        this.state.spire = {
          weekKey,
          currentFloor: 1,
          bestFloor: 0,
          endlessBestFloor: 0,
          claimedFloors: {},
          activeBuffIds: [],
          pendingBuffChoices: [],
          pendingJumpBlessings: 0,
          unitCarry: {},
          sanctuaryUsed: false,
        };
        changed = true;
      } else {
        if (typeof this.state.spire.endlessBestFloor !== 'number') {
          this.state.spire.endlessBestFloor = this.state.spire.bestFloor >= 16 ? this.state.spire.bestFloor : 0;
          changed = true;
        }
        if (this.state.spire.weekKey !== weekKey) {
          this.state.spire.weekKey = weekKey;
          this.state.spire.claimedFloors = {};
          changed = true;
        }
      }
      if (!this.state.arena) {
        this.state.arena = {
          dateKey: today,
          weekKey,
          rating: ECONOMY_CONFIG.ARENA_START_RATING,
          bestRating: ECONOMY_CONFIG.ARENA_START_RATING,
          tokens: 0,
          wins: 0,
          losses: 0,
          ticketsRemaining: ECONOMY_CONFIG.DAILY_ARENA_TICKETS,
          dailyChestClaimed: false,
          matchupIds: this._rollArenaMatchups(ECONOMY_CONFIG.ARENA_START_RATING),
          shopDailyPurchased: {},
          shopWeeklyPurchased: {},
        };
        changed = true;
      } else {
        if (this.state.arena.dateKey !== today) {
          this.state.arena.dateKey = today;
          this.state.arena.ticketsRemaining = ECONOMY_CONFIG.DAILY_ARENA_TICKETS;
          this.state.arena.dailyChestClaimed = false;
          this.state.arena.shopDailyPurchased = {};
          changed = true;
        }
        if (this.state.arena.weekKey !== weekKey) {
          this.state.arena.weekKey = weekKey;
          this.state.arena.shopWeeklyPurchased = {};
          changed = true;
        }
      }
      if (!this.state.worldBoss) {
        this.state.worldBoss = {
          weekKey,
          dateKey: today,
          attemptsRemaining: ECONOMY_CONFIG.DAILY_WORLD_BOSS_ATTEMPTS,
          bestDamage: 0,
          weeklyDamage: 0,
          runsThisWeek: 0,
          claimedTiers: {},
          bossRotationOverride: null,
        };
        changed = true;
      } else {
        if (this.state.worldBoss.dateKey !== today) {
          this.state.worldBoss.dateKey = today;
          this.state.worldBoss.attemptsRemaining = ECONOMY_CONFIG.DAILY_WORLD_BOSS_ATTEMPTS;
          changed = true;
        }
        if (this.state.worldBoss.weekKey !== weekKey) {
          this.state.worldBoss.weekKey = weekKey;
          this.state.worldBoss.weeklyDamage = 0;
          this.state.worldBoss.runsThisWeek = 0;
          this.state.worldBoss.claimedTiers = {};
          changed = true;
        }
      }
      if (!this.state.nightmare) {
        this.state.nightmare = { cleared: {}, highestUnlockedIndex: 0 };
        changed = true;
      }
      if (changed && persistOnChange) {
        this._persist(this.state);
      }
      return changed;
    }

    _recordDailyProgressInternal(taskId, delta = 1) {
      if (!taskId || delta <= 0) return;
      this.ensureDailyState(false);
      const current = this.state.dailies.progress[taskId] || 0;
      this.state.dailies.progress[taskId] = current + Math.floor(delta);
    }

    getSweepStatus() {
      this.ensureDailyState(true);
      return {
        remaining: this.state.sweeps.remaining,
        max: ECONOMY_CONFIG.DAILY_SWEEP_LIMIT,
        dateKey: this.state.sweeps.dateKey,
      };
    }

    sweepStage(stageId, count = 1) {
      this.ensureDailyState(true);
      const stage = CAMPAIGN_STAGES.find((s) => s.id === stageId);
      if (!stage) return { ok: false, error: 'STAGE_NOT_FOUND' };

      const stars = this.state.campaign.cleared[stageId] || 0;
      if (stars < 3) return { ok: false, error: 'STAGE_NOT_THREE_STAR', stars };

      const remaining = this.state.sweeps.remaining;
      if (remaining < 1) return { ok: false, error: 'NO_SWEEP_TICKETS', remaining: 0 };

      const requested = Math.max(1, Math.floor(Number(count) || 1));
      const runs = Math.min(requested, remaining);

      // Economy guard: Sweeps pay Gold + XP + Relic Drop Rolls, NEVER repeatable Gems
      const totalGold = stage.rewards.gold * runs;
      const totalXp = stage.rewards.xp * runs;
      const relicsDropped = [];

      for (let i = 0; i < runs; i++) {
        relicsDropped.push(this.grantRandomRelic(stage.chapter, { skipSave: true }));
      }

      this.state.currencies.gold += totalGold;
      this.state.currencies.xp += totalXp;
      this.state.sweeps.remaining -= runs;
      this._recordDailyProgressInternal('win_battles', runs);
      this.saveState();

      return {
        ok: true,
        stage,
        runs,
        totalGold,
        totalXp,
        relicsDropped,
        remainingSweeps: this.state.sweeps.remaining,
      };
    }

    getPullMilestonesStatus() {
      const totalPulls = Math.max(0, Math.floor(Number(this.state.totalPulls || 0)));
      const claimedMap = this.state.pullMilestonesClaimed || {};
      const defs = ECONOMY_CONFIG.PULL_MILESTONES || [];
      let claimableCount = 0;
      const milestones = defs.map((m) => {
        const unlocked = totalPulls >= m.pullsRequired;
        const claimed = Boolean(claimedMap[m.id]);
        const canClaim = unlocked && !claimed;
        if (canClaim) claimableCount += 1;
        return {
          ...m,
          unlocked,
          claimed,
          canClaim,
        };
      });
      const maxPulls = defs.length > 0 ? defs[defs.length - 1].pullsRequired : 120;
      const nextMilestone = milestones.find((m) => !m.unlocked) || null;
      return {
        totalPulls,
        maxPulls,
        pct: Math.min(100, Math.round((totalPulls / Math.max(1, maxPulls)) * 100)),
        milestones,
        claimableCount,
        nextMilestone,
        allClaimed: milestones.length > 0 && milestones.every((m) => m.claimed),
      };
    }

    claimPullMilestone(milestoneId, chosenMythicId = null) {
      const status = this.getPullMilestonesStatus();
      const milestone = status.milestones.find((m) => m.id === milestoneId);
      if (!milestone) return { ok: false, error: 'MILESTONE_NOT_FOUND' };
      if (!milestone.unlocked) return { ok: false, error: 'MILESTONE_LOCKED' };
      if (milestone.claimed) return { ok: false, error: 'ALREADY_CLAIMED' };

      if (!this.state.pullMilestonesClaimed) this.state.pullMilestonesClaimed = {};

      let universalShards = 0;
      let droppedRelic = null;
      let selectedGuardian = null;
      let shardsGranted = 0;
      let convertedToUniversal = false;

      if (milestone.mythicSelector) {
        const mythicPool = this.poolByRarity[RARITY.MYTHIC] || [];
        const chosen = mythicPool.find((c) => c.id === chosenMythicId);
        if (!chosen) return { ok: false, error: 'MYTHIC_SELECTION_REQUIRED', mythicPool };
        selectedGuardian = chosen;
        const alreadyOwned = Boolean(this.state.roster[chosen.id]);
        if (alreadyOwned) {
          shardsGranted = ECONOMY_CONFIG.DUPLICATE_SHARD_YIELD[RARITY.MYTHIC];
          if (this.state.roster[chosen.id].stars >= ECONOMY_CONFIG.MAX_STARS) {
            this.state.universalShards = (this.state.universalShards || 0) + shardsGranted;
            convertedToUniversal = true;
          } else {
            this.state.shards[chosen.id] = (this.state.shards[chosen.id] || 0) + shardsGranted;
          }
        } else {
          this.state.roster[chosen.id] = { id: chosen.id, level: 1, stars: 1, acquiredAt: Date.now() };
        }
      } else {
        if (milestone.universalShards > 0) {
          universalShards = milestone.universalShards;
          this.state.universalShards = (this.state.universalShards || 0) + universalShards;
        }
        if (milestone.relicMinRarity) {
          const highestChapter = CAMPAIGN_STAGES[this.state.campaign.highestUnlockedIndex]?.chapter || 2;
          droppedRelic = this.grantRandomRelic(highestChapter, {
            minRarity: milestone.relicMinRarity,
            skipSave: true,
          });
        }
      }

      this.state.pullMilestonesClaimed[milestone.id] = true;
      this.saveState();
      return {
        ok: true,
        milestone,
        universalShards,
        droppedRelic,
        selectedGuardian,
        shardsGranted,
        convertedToUniversal,
      };
    }

    getDailyTasksStatus() {
      this.ensureDailyState(true);
      const taskDefs = Array.isArray(DAILY_TASKS) ? DAILY_TASKS : [];
      const chestDefs = Array.isArray(DAILY_LIVENESS_CHESTS) ? DAILY_LIVENESS_CHESTS : [];
      const progressMap = this.state.dailies.progress || {};
      const claimedMap = this.state.dailies.claimed || {};
      const livenessClaimedMap = this.state.dailies.livenessClaimed || {};

      let completedBaseCount = 0;
      let livenessPoints = 0;
      let maxLivenessPoints = 0;
      let claimableTasksCount = 0;

      const tasks = taskDefs.map((def) => {
        const pts = Math.max(0, Math.floor(Number(def.points) || 25));
        maxLivenessPoints += pts;
        const progress = Math.min(def.target, progressMap[def.id] || 0);
        const completed = progress >= def.target;
        const claimed = Boolean(claimedMap[def.id]);
        const canClaim = completed && !claimed;
        if (completed) {
          completedBaseCount += 1;
          livenessPoints += pts;
        }
        if (canClaim) claimableTasksCount += 1;
        return {
          ...def,
          points: pts,
          progress,
          completed,
          claimed,
          canClaim,
        };
      });

      let claimableChestsCount = 0;
      const chests = chestDefs.map((ch) => {
        const unlocked = livenessPoints >= ch.pointsRequired;
        const claimed = Boolean(livenessClaimedMap[ch.id]);
        const canClaim = unlocked && !claimed;
        if (canClaim) claimableChestsCount += 1;
        return {
          ...ch,
          unlocked,
          claimed,
          canClaim,
        };
      });

      const livenessGoal = chestDefs.length > 0 ? chestDefs[chestDefs.length - 1].pointsRequired : 100;
      const claimableCount = claimableTasksCount + claimableChestsCount;

      return {
        dateKey: this.state.dailies.dateKey,
        tasks,
        chests,
        totalTasksCount: tasks.length,
        completedBaseCount,
        livenessPoints,
        livenessGoal,
        maxLivenessPoints,
        livenessPct: Math.min(100, Math.round((livenessPoints / Math.max(1, livenessGoal)) * 100)),
        claimableTasksCount,
        claimableChestsCount,
        claimableCount,
        allClaimed: tasks.length > 0 && tasks.every((t) => t.claimed) && chests.every((c) => c.claimed),
      };
    }

    _applyDailyTaskClaim(task) {
      const rewards = task.rewards || {};
      const gold = Math.max(0, Math.floor(rewards.gold || 0));
      const xp = Math.max(0, Math.floor(rewards.xp || 0));
      const gems = Math.max(0, Math.floor(rewards.gems || 0));
      const universalShards = Math.max(0, Math.floor(rewards.universalShards || 0));

      this.state.currencies.gold += gold;
      this.state.currencies.xp += xp;
      this.state.currencies.gems += gems;
      if (universalShards > 0) {
        this.state.universalShards = (this.state.universalShards || 0) + universalShards;
      }

      let droppedRelic = null;
      if (task.rewardRelic?.minRarity) {
        const highestChapter = CAMPAIGN_STAGES[this.state.campaign.highestUnlockedIndex]?.chapter || 1;
        droppedRelic = this.grantRandomRelic(highestChapter, {
          minRarity: task.rewardRelic.minRarity,
          skipSave: true,
        });
      }

      this.state.dailies.claimed[task.id] = true;
      return { gold, xp, gems, universalShards, droppedRelic };
    }

    _applyDailyLivenessChestClaim(chest) {
      const rewards = chest.rewards || {};
      const gold = Math.max(0, Math.floor(rewards.gold || 0));
      const xp = Math.max(0, Math.floor(rewards.xp || 0));
      const gems = Math.max(0, Math.floor(rewards.gems || 0));
      const universalShards = Math.max(0, Math.floor(rewards.universalShards || 0));

      this.state.currencies.gold += gold;
      this.state.currencies.xp += xp;
      this.state.currencies.gems += gems;
      if (universalShards > 0) {
        this.state.universalShards = (this.state.universalShards || 0) + universalShards;
      }

      let droppedRelic = null;
      if (chest.rewardRelic?.minRarity) {
        const highestChapter = CAMPAIGN_STAGES[this.state.campaign.highestUnlockedIndex]?.chapter || 1;
        droppedRelic = this.grantRandomRelic(highestChapter, {
          minRarity: chest.rewardRelic.minRarity,
          skipSave: true,
        });
      }

      if (!this.state.dailies.livenessClaimed) this.state.dailies.livenessClaimed = {};
      this.state.dailies.livenessClaimed[chest.id] = true;
      return { gold, xp, gems, universalShards, droppedRelic };
    }

    claimDailyTask(taskId) {
      const status = this.getDailyTasksStatus();
      const task = status.tasks.find((t) => t.id === taskId);
      if (!task) return { ok: false, error: 'TASK_NOT_FOUND' };
      if (task.claimed) return { ok: false, error: 'ALREADY_CLAIMED' };
      if (!task.completed) return { ok: false, error: 'TASK_INCOMPLETE' };

      const payout = this._applyDailyTaskClaim(task);
      this.saveState();
      return { ok: true, task, ...payout };
    }

    claimDailyLivenessChest(chestId) {
      const status = this.getDailyTasksStatus();
      const chest = status.chests.find((c) => c.id === chestId);
      if (!chest) return { ok: false, error: 'CHEST_NOT_FOUND' };
      if (chest.claimed) return { ok: false, error: 'ALREADY_CLAIMED' };
      if (!chest.unlocked) return { ok: false, error: 'CHEST_LOCKED' };

      const payout = this._applyDailyLivenessChestClaim(chest);
      this.saveState();
      return { ok: true, chest, ...payout };
    }

    claimAllDailyTasks() {
      const status = this.getDailyTasksStatus();
      const claimableTasks = status.tasks.filter((t) => t.canClaim);
      const claimableChests = status.chests.filter((c) => c.canClaim);
      const totalClaimable = claimableTasks.length + claimableChests.length;
      if (totalClaimable === 0) return { ok: false, error: 'NOTHING_TO_CLAIM', claimedCount: 0 };

      let totalGold = 0;
      let totalXp = 0;
      let totalGems = 0;
      let totalUniversalShards = 0;
      const relicsDropped = [];

      for (const task of claimableTasks) {
        const payout = this._applyDailyTaskClaim(task);
        totalGold += payout.gold;
        totalXp += payout.xp;
        totalGems += payout.gems;
        totalUniversalShards += payout.universalShards || 0;
        if (payout.droppedRelic) relicsDropped.push(payout.droppedRelic);
      }

      for (const chest of claimableChests) {
        const payout = this._applyDailyLivenessChestClaim(chest);
        totalGold += payout.gold;
        totalXp += payout.xp;
        totalGems += payout.gems;
        totalUniversalShards += payout.universalShards || 0;
        if (payout.droppedRelic) relicsDropped.push(payout.droppedRelic);
      }

      this.saveState();
      return {
        ok: true,
        claimedCount: totalClaimable,
        totalGold,
        totalXp,
        totalGems,
        totalUniversalShards,
        relicsDropped,
      };
    }

    getRedDots() {
      const dailyStatus = this.getDailyTasksStatus();
      const activeIds = this.state.formation.filter(Boolean);
      const activeSet = new Set(activeIds);
      const ownedIds = Object.keys(this.state.roster);

      const canFillFormation = activeIds.length < ECONOMY_CONFIG.FORMATION_SIZE && ownedIds.length > activeIds.length;

      // Active-formation-only Squad tab red dot (`mustInBattleCards`): benched Rares won't keep Squad dot stuck on
      const canStarUpIds = [];
      const benchStarUpIds = [];
      for (const id of ownedIds) {
        const owned = this.state.roster[id];
        const cost = this.getStarUpCost(owned.stars);
        if (cost !== null && (this.state.shards[id] || 0) >= cost) {
          if (activeSet.has(id)) {
            canStarUpIds.push(id);
          } else {
            benchStarUpIds.push(id);
          }
        }
      }

      // Check if any unit in active formation has an empty Relic slot with an unequipped matching Relic in bag
      const equippedUids = new Set();
      for (const slots of Object.values(this.state.equippedRelics || {})) {
        if (!slots) continue;
        for (const slot of RELIC_SLOT_ORDER) {
          if (slots[slot]) equippedUids.add(slots[slot]);
        }
      }
      const unequippedSlots = new Set();
      for (const relic of this.state.relics || []) {
        if (relic && !equippedUids.has(relic.uid)) {
          unequippedSlots.add(relic.slot);
        }
      }

      const emptyGearUnitIds = [];
      if (unequippedSlots.size > 0) {
        for (const id of activeIds) {
          const equipped = this.getEquippedRelics(id);
          const hasFillableEmptySlot = RELIC_SLOT_ORDER.some((slot) => !equipped[slot] && unequippedSlots.has(slot));
          if (hasFillableEmptySlot) {
            emptyGearUnitIds.push(id);
          }
        }
      }

      const unlocks = this.getModeUnlocks();
      const spireStatus = this.getSpireStatus();
      const arenaStatus = this.getArenaStatus();
      const codexStatus = this.getElementBondsStatus();
      const idleStatus = this.getIdleChestStatus();
      const wbStatus = this.getWorldBossStatus();
      const pullMilestonesStatus = this.getPullMilestonesStatus();
      const checkInStatus = this.getDailyCheckInStatus();
      const freeSummonStatus = this.getFreeDailySummonStatus();
      const spireDot = unlocks.spire && (spireStatus.pendingBuffs.length > 0 || spireStatus.weeklyResetReady);
      const arenaDot = unlocks.arena && !arenaStatus.dailyChestClaimed;
      const worldBossDot = unlocks.worldboss && wbStatus.claimableCount > 0;
      const codexDot = codexStatus.claimableCount > 0;
      const idleDot = idleStatus.hasRedDot;
      const pullMilestoneDot = pullMilestonesStatus.claimableCount > 0;
      const chapterChestsCount = this.getClaimableChapterChestCount();
      const chapterChestDot = chapterChestsCount > 0;
      const checkInDot = Boolean(checkInStatus.canClaim);
      const freeSummonDot = Boolean(freeSummonStatus.available);
      const totalDailiesCount = dailyStatus.claimableCount + (checkInDot ? 1 : 0);

      return {
        squad: canFillFormation || canStarUpIds.length > 0 || emptyGearUnitIds.length > 0 || codexDot,
        summon: freeSummonDot || this.state.currencies.gems >= ECONOMY_CONFIG.SUMMON_COST.TEN || pullMilestoneDot,
        freeDailySummon: freeSummonDot,
        campaign: spireDot || arenaDot || worldBossDot || chapterChestDot,
        spire: spireDot,
        arena: arenaDot,
        worldBoss: worldBossDot,
        codex: codexDot,
        idleChest: idleDot,
        chapterChests: chapterChestDot,
        chapterChestsCount,
        pullMilestones: pullMilestoneDot,
        checkIn: checkInDot,
        dailies: totalDailiesCount > 0,
        dailiesCount: totalDailiesCount,
        details: {
          canFillFormation,
          canStarUpIds,
          benchStarUpIds,
          emptyGearUnitIds,
        },
      };
    }

    // ======================================================================
    // 7-DAY RELIQUARY CHECK-IN TRACK (Local Timezone, Repeatable Weekly)
    // ======================================================================

    getDailyCheckInStatus(now = new Date()) {
      const today = getLocalDateKey(now);
      const defs = Array.isArray(CHECKIN_REWARDS) ? CHECKIN_REWARDS : [];
      if (!this.state.dailyCheckIn || typeof this.state.dailyCheckIn !== 'object') {
        this.state.dailyCheckIn = { lastClaimDateKey: null, claimedDays: 0, totalClaims: 0 };
      }
      const ci = this.state.dailyCheckIn;
      const claimedToday = ci.lastClaimDateKey === today;
      // On Day 7 claim, keep all 7 days marked Claimed for the rest of today;
      // on the next calendar day, roll cleanly back to Day 1 ready to claim.
      let effectiveClaimedDays = Math.max(0, Math.min(defs.length || 7, Math.floor(Number(ci.claimedDays) || 0)));
      if (!claimedToday && effectiveClaimedDays >= (defs.length || 7)) {
        effectiveClaimedDays = 0;
      }
      const canClaim = !claimedToday && defs.length > 0;
      const nextDayIndex = canClaim ? effectiveClaimedDays : -1;
      const activeDayDef = canClaim ? defs[nextDayIndex] : null;

      const days = defs.map((def, idx) => {
        let state = 'upcoming';
        if (idx < effectiveClaimedDays) {
          state = 'claimed';
        } else if (canClaim && idx === nextDayIndex) {
          state = 'ready';
        }
        return {
          ...def,
          index: idx,
          state,
        };
      });

      return {
        today,
        claimedToday,
        canClaim,
        claimedDays: effectiveClaimedDays,
        totalDays: defs.length || 7,
        nextDayIndex,
        activeDayNumber: activeDayDef ? activeDayDef.day : effectiveClaimedDays,
        activeDayDef,
        totalClaims: Math.max(0, Math.floor(Number(ci.totalClaims) || 0)),
        days,
      };
    }

    claimDailyCheckIn(now = new Date()) {
      const status = this.getDailyCheckInStatus(now);
      if (!status.canClaim || !status.activeDayDef) {
        return { ok: false, error: 'ALREADY_CLAIMED_TODAY', status };
      }
      const def = status.activeDayDef;
      const r = def.rewards || {};
      const gold = Number(r.gold || 0);
      const xp = Number(r.xp || 0);
      const gems = Number(r.gems || 0);
      const universalShards = Number(r.universalShards || 0);
      const relicDust = Number(r.relicDust || 0);

      if (gold > 0) this.state.currencies.gold += gold;
      if (xp > 0) this.state.currencies.xp += xp;
      if (gems > 0) this.state.currencies.gems += gems;
      if (universalShards > 0) this.state.universalShards = (this.state.universalShards || 0) + universalShards;
      if (relicDust > 0) this.state.relicDust = (this.state.relicDust || 0) + relicDust;

      let droppedRelic = null;
      if (def.rewardRelic) {
        const chapter = Math.min(5, Math.max(1, Math.floor((this.state.campaign?.highestUnlockedIndex || 0) / 3) + 1));
        droppedRelic = this.grantRandomRelic(chapter, {
          minRarity: def.rewardRelic.minRarity || RARITY.EPIC,
          skipSave: true,
        });
      }

      this.state.dailyCheckIn = {
        lastClaimDateKey: status.today,
        claimedDays: status.claimedDays + 1,
        totalClaims: status.totalClaims + 1,
      };
      this.saveState();

      return {
        ok: true,
        dayDef: def,
        gold,
        xp,
        gems,
        universalShards,
        relicDust,
        droppedRelic,
        status: this.getDailyCheckInStatus(now),
      };
    }

    // ======================================================================
    // AETHER SPIRE — 15-FLOOR ROGUELIKE TOWER
    // ======================================================================

    _rollSpireBuffChoices(activeBuffIds = []) {
      const ownedSet = new Set(activeBuffIds);
      const unowned = (SPIRE_BUFFS || []).filter((b) => !ownedSet.has(b.id));
      const pool = unowned.length >= 3 ? [...unowned] : [...(SPIRE_BUFFS || [])];
      const picks = [];
      while (picks.length < 3 && pool.length > 0) {
        const idx = Math.floor(this.rng() * pool.length);
        picks.push(pool.splice(idx, 1)[0].id);
      }
      return picks;
    }

    getTop6RosterPower() {
      const ownedPowers = Object.keys(this.state.roster || {})
        .map((id) => this.getCreaturePower(id))
        .sort((a, b) => b - a)
        .slice(0, 6);
      if (ownedPowers.length === 0) return 24000;
      const sum = ownedPowers.reduce((acc, p) => acc + p, 0);
      // Scale up to 6-unit equivalent if player owns fewer than 6 guardians
      const avg = sum / ownedPowers.length;
      return Math.round(avg * 6);
    }

    getSpireFloorDef(floorNum) {
      const f = Math.max(1, Math.floor(Number(floorNum) || 1));
      const baseCount = SPIRE_FLOORS?.length || 15;
      if (f <= baseCount) {
        return (SPIRE_FLOORS || []).find((fl) => fl.floor === f) || null;
      }
      if (typeof generateEndlessSpireFloor === 'function') {
        const weekKey = this.state.spire?.weekKey || getLocalWeekKey();
        return generateEndlessSpireFloor(f, this.getTop6RosterPower(), weekKey);
      }
      return null;
    }

    getWeeklyAnomaly(weekKey = null) {
      const key = weekKey || this.state?.spire?.weekKey || this.state?.worldBoss?.weekKey || getLocalWeekKey();
      return typeof getWeeklyAnomalyForWeek === 'function' ? getWeeklyAnomalyForWeek(key) : null;
    }

    getSpireStatus() {
      this.ensureDailyState(true);
      const sp = this.state.spire;
      const totalFloors = SPIRE_FLOORS?.length || 15;
      const endlessUnlocked = (sp.bestFloor || 0) >= totalFloors || sp.currentFloor > totalFloors;
      const isEndlessActive = sp.currentFloor > totalFloors;
      const runComplete = false; // Endless Mirror Spire continues infinitely from F16+!
      const currentFloorDef = this.getSpireFloorDef(sp.currentFloor);
      const activeBuffs = (sp.activeBuffIds || []).map((id) => SPIRE_BUFF_MAP?.[id]).filter(Boolean);
      const pendingBuffs = (sp.pendingBuffChoices || []).map((id) => SPIRE_BUFF_MAP?.[id]).filter(Boolean);

      const squadIds = this.state.formation.filter(Boolean);
      const livingSquadCount = squadIds.filter((cid) => {
        const c = sp.unitCarry?.[cid];
        return !c || (c.alive !== false && c.hpPct > 0);
      }).length;
      const hasDamagedLiving = Object.values(sp.unitCarry || {}).some((c) => c && c.alive !== false && c.hpPct > 0 && c.hpPct < 0.99);
      const claimedCount = Object.keys(sp.claimedFloors || {}).filter((k) => Number(k) <= totalFloors).length;
      const weeklyResetReady = Boolean(isEndlessActive && claimedCount < totalFloors);
      const cappedBestForJump = Math.min(totalFloors, sp.bestFloor || 0);
      const floorJumpTarget = Math.max(1, cappedBestForJump - 4);
      const canFloorJump = sp.currentFloor === 1 && cappedBestForJump >= 6 && pendingBuffs.length === 0;
      const pendingJumpBlessings = Math.max(0, Math.floor(Number(sp.pendingJumpBlessings || 0)));

      return {
        weekKey: sp.weekKey,
        weeklyAnomaly: this.getWeeklyAnomaly(sp.weekKey),
        currentFloor: sp.currentFloor,
        totalFloors,
        bestFloor: sp.bestFloor,
        endlessBestFloor: sp.endlessBestFloor || 0,
        endlessUnlocked,
        isEndlessActive,
        top6Power: this.getTop6RosterPower(),
        runComplete,
        weeklyResetReady,
        canFloorJump,
        floorJumpTarget,
        pendingJumpBlessings,
        pendingBuffTotal: (pendingBuffs.length > 0 ? 1 : 0) + pendingJumpBlessings,
        unclaimedFloorsCount: Math.max(0, totalFloors - claimedCount),
        currentFloorDef,
        claimedFloors: sp.claimedFloors || {},
        activeBuffs,
        pendingBuffs,
        unitCarry: sp.unitCarry || {},
        sanctuaryUsed: Boolean(sp.sanctuaryUsed),
        canUseSanctuary: !sp.sanctuaryUsed && hasDamagedLiving,
        livingSquadCount,
        totalSquadCount: squadIds.length,
      };
    }

    executeSpireFloorJump() {
      this.ensureDailyState(true);
      const sp = this.state.spire;
      const totalFloors = SPIRE_FLOORS?.length || 15;
      const cappedBest = Math.min(totalFloors, sp.bestFloor || 0);
      if (sp.currentFloor !== 1 || cappedBest < 6) {
        return { ok: false, error: 'FLOOR_JUMP_UNAVAILABLE' };
      }
      if ((sp.pendingBuffChoices || []).length > 0) {
        return { ok: false, error: 'PENDING_BLESSING_ACTIVE' };
      }

      const jumpTarget = Math.min(totalFloors, Math.max(2, cappedBest - 4));
      const skippedCount = jumpTarget - 1;
      let gold = 0;
      let xp = 0;
      let gems = 0;
      let universalShards = 0;
      const relics = [];
      let weeklyClaimedFloors = 0;

      for (let f = 1; f < jumpTarget; f++) {
        const floorDef = this.getSpireFloorDef(f);
        if (!floorDef) continue;
        if (!sp.claimedFloors[String(f)]) {
          sp.claimedFloors[String(f)] = true;
          weeklyClaimedFloors += 1;
          gold += floorDef.rewards.gold || 0;
          xp += floorDef.rewards.xp || 0;
          gems += floorDef.rewards.gems || 0;
          universalShards += floorDef.rewards.universalShards || 0;
          if (floorDef.rewards.relicMinRarity) {
            const rel = this.grantRandomRelic(floorDef.chapter || 2, {
              minRarity: floorDef.rewards.relicMinRarity,
              skipSave: true,
            });
            if (rel) relics.push(rel);
          }
        }
      }

      this.state.currencies.gold += gold;
      this.state.currencies.xp += xp;
      this.state.currencies.gems += gems;
      if (universalShards > 0) {
        this.state.universalShards = (this.state.universalShards || 0) + universalShards;
      }

      sp.currentFloor = jumpTarget;
      sp.unitCarry = {};
      sp.pendingBuffChoices = this._rollSpireBuffChoices(sp.activeBuffIds);
      sp.pendingJumpBlessings = Math.max(0, skippedCount - 1);
      this.saveState();

      return {
        ok: true,
        jumpTarget,
        skippedCount,
        weeklyClaimedFloors,
        gold,
        xp,
        gems,
        universalShards,
        relics,
        pendingBuffTotal: skippedCount,
      };
    }

    recordSpireFloorResult(floorNum, won, carrySnapshot = {}) {
      this.ensureDailyState(true);
      const sp = this.state.spire;
      const floorDef = this.getSpireFloorDef(floorNum);
      if (!floorDef) return { ok: false, error: 'FLOOR_NOT_FOUND' };

      if (carrySnapshot && typeof carrySnapshot === 'object') {
        for (const [cid, entry] of Object.entries(carrySnapshot)) {
          if (!this.catalogMap.has(cid) || !entry) continue;
          const alive = entry.alive !== false && Number(entry.hpPct) > 0;
          sp.unitCarry[cid] = {
            hpPct: alive ? Math.max(0.01, Math.min(1, Number(entry.hpPct) || 1)) : 0,
            rage: alive ? Math.max(0, Math.min(100, Math.floor(Number(entry.rage) || 0))) : 0,
            alive,
          };
        }
      }

      if (!won) {
        this.saveState();
        return { ok: true, won: false, floorDef };
      }

      const totalFloors = SPIRE_FLOORS?.length || 15;
      sp.bestFloor = Math.max(sp.bestFloor || 0, floorNum);
      if (floorNum > totalFloors) {
        sp.endlessBestFloor = Math.max(sp.endlessBestFloor || 0, floorNum);
      }
      const isWeeklyFirst = !sp.claimedFloors[String(floorNum)];
      let gold = 100;
      let xp = 60;
      let gems = 0;
      let universalShards = 0;
      let droppedRelic = null;

      if (isWeeklyFirst) {
        sp.claimedFloors[String(floorNum)] = true;
        gold = floorDef.rewards.gold || 0;
        xp = floorDef.rewards.xp || 0;
        gems = floorDef.rewards.gems || 0;
        universalShards = floorDef.rewards.universalShards || 0;
        if (floorDef.rewards.relicMinRarity) {
          droppedRelic = this.grantRandomRelic(floorDef.chapter || 2, {
            minRarity: floorDef.rewards.relicMinRarity,
            skipSave: true,
          });
        }
      }

      this.state.currencies.gold += gold;
      this.state.currencies.xp += xp;
      this.state.currencies.gems += gems;
      if (universalShards > 0) {
        this.state.universalShards = (this.state.universalShards || 0) + universalShards;
      }
      this._recordDailyProgressInternal('win_battles', 1);

      sp.currentFloor = floorNum + 1;
      const unlockedEndlessNow = floorNum === totalFloors;
      sp.pendingBuffChoices = this._rollSpireBuffChoices(sp.activeBuffIds);

      this.saveState();
      return {
        ok: true,
        won: true,
        floorDef,
        isEndless: floorNum > totalFloors,
        unlockedEndlessNow,
        isWeeklyFirst,
        gold,
        xp,
        gems,
        universalShards,
        droppedRelic,
        pendingBuffChoices: sp.pendingBuffChoices.map((id) => SPIRE_BUFF_MAP?.[id]).filter(Boolean),
        runComplete: false,
      };
    }

    pickSpireBuff(buffId) {
      this.ensureDailyState(true);
      const sp = this.state.spire;
      if (!sp.pendingBuffChoices.includes(buffId)) {
        return { ok: false, error: 'INVALID_BUFF_CHOICE' };
      }
      const buff = SPIRE_BUFF_MAP?.[buffId];
      if (!buff) return { ok: false, error: 'BUFF_NOT_FOUND' };

      sp.activeBuffIds.push(buffId);
      if ((sp.pendingJumpBlessings || 0) > 0) {
        sp.pendingJumpBlessings -= 1;
        sp.pendingBuffChoices = this._rollSpireBuffChoices(sp.activeBuffIds);
      } else {
        sp.pendingBuffChoices = [];
      }
      this.saveState();
      return {
        ok: true,
        buff,
        hasMorePending: sp.pendingBuffChoices.length > 0,
        remainingPicks: (sp.pendingBuffChoices.length > 0 ? 1 : 0) + (sp.pendingJumpBlessings || 0),
      };
    }

    useSpireSanctuaryRest() {
      this.ensureDailyState(true);
      const sp = this.state.spire;
      if (sp.sanctuaryUsed) return { ok: false, error: 'ALREADY_USED' };
      let healedCount = 0;
      for (const entry of Object.values(sp.unitCarry || {})) {
        if (entry && entry.alive !== false && entry.hpPct > 0 && entry.hpPct < 1) {
          entry.hpPct = Math.min(1, Number((entry.hpPct + 0.35).toFixed(4)));
          healedCount += 1;
        }
      }
      if (healedCount === 0) return { ok: false, error: 'NO_DAMAGED_UNITS' };
      sp.sanctuaryUsed = true;
      this.saveState();
      return { ok: true, healedCount };
    }

    resetSpireRun() {
      this.ensureDailyState(true);
      const sp = this.state.spire;
      sp.currentFloor = 1;
      sp.activeBuffIds = [];
      sp.pendingBuffChoices = [];
      sp.pendingJumpBlessings = 0;
      sp.unitCarry = {};
      sp.sanctuaryUsed = false;
      this.saveState();
      return { ok: true };
    }

    // ======================================================================
    // AETHER ARENA — SEEDED AI LADDER & TOKEN SHOP
    // ======================================================================

    _rollArenaMatchups(playerRating = 1000) {
      const list = Array.isArray(ARENA_OPPONENTS) ? [...ARENA_OPPONENTS] : [];
      if (list.length <= 3) return list.map((o) => o.id);

      const sorted = list.sort((a, b) => Math.abs(a.rating - playerRating) - Math.abs(b.rating - playerRating));
      const band = sorted.slice(0, Math.min(8, sorted.length));
      // Pick 3 distinct challengers spanning lower, near, and higher ratings
      const byRating = [...band].sort((a, b) => a.rating - b.rating);
      const lowPool = byRating.slice(0, 3);
      const midPool = byRating.slice(2, Math.min(6, byRating.length));
      const highPool = byRating.slice(Math.max(0, byRating.length - 3));

      const chosen = [];
      const pickFrom = (arr) => {
        const avail = arr.filter((o) => !chosen.includes(o.id));
        if (avail.length === 0) return;
        chosen.push(avail[Math.floor(this.rng() * avail.length)].id);
      };
      pickFrom(lowPool);
      pickFrom(midPool);
      pickFrom(highPool);
      while (chosen.length < 3) {
        const rest = sorted.filter((o) => !chosen.includes(o.id));
        if (rest.length === 0) break;
        chosen.push(rest[0].id);
      }
      return chosen.sort((a, b) => {
        const oa = ARENA_OPPONENTS.find((x) => x.id === a)?.rating || 0;
        const ob = ARENA_OPPONENTS.find((x) => x.id === b)?.rating || 0;
        return oa - ob;
      });
    }

    getArenaStatus() {
      this.ensureDailyState(true);
      const ar = this.state.arena;
      const tier = getArenaTierForRating(ar.rating);
      const tierIdx = ARENA_TIERS.findIndex((t) => t.id === tier.id);
      const nextTier = tierIdx >= 0 && tierIdx < ARENA_TIERS.length - 1 ? ARENA_TIERS[tierIdx + 1] : null;
      const oppMap = Object.fromEntries((ARENA_OPPONENTS || []).map((o) => [o.id, o]));
      const opponents = (ar.matchupIds || []).map((id) => oppMap[id]).filter(Boolean);

      const shopItems = (ARENA_SHOP_ITEMS || []).map((item) => {
        const purchased = item.period === 'weekly'
          ? (ar.shopWeeklyPurchased[item.id] || 0)
          : (ar.shopDailyPurchased[item.id] || 0);
        const remaining = Math.max(0, item.limit - purchased);
        return {
          ...item,
          purchased,
          remaining,
          canBuy: remaining > 0 && ar.tokens >= item.cost,
        };
      });

      return {
        rating: ar.rating,
        bestRating: ar.bestRating,
        tier,
        nextTier,
        tokens: ar.tokens,
        wins: ar.wins,
        losses: ar.losses,
        ticketsRemaining: ar.ticketsRemaining,
        maxTickets: ECONOMY_CONFIG.DAILY_ARENA_TICKETS,
        dailyChestClaimed: Boolean(ar.dailyChestClaimed),
        opponents,
        shopItems,
      };
    }

    refreshArenaOpponents() {
      this.ensureDailyState(true);
      this.state.arena.matchupIds = this._rollArenaMatchups(this.state.arena.rating);
      this.saveState();
      return { ok: true, matchupIds: this.state.arena.matchupIds };
    }

    recordArenaBattleResult(opponentId, won) {
      this.ensureDailyState(true);
      const ar = this.state.arena;
      const opponent = (ARENA_OPPONENTS || []).find((o) => o.id === opponentId);
      if (!opponent) return { ok: false, error: 'OPPONENT_NOT_FOUND' };
      if ((ar.ticketsRemaining || 0) <= 0) {
        return {
          ok: false,
          error: 'NO_ARENA_TICKETS',
          opponent,
          ratingDelta: 0,
          newRating: ar.rating,
          tier: getArenaTierForRating(ar.rating),
          tokensEarned: 0,
          goldEarned: 0,
          ticketsRemaining: 0,
        };
      }

      ar.ticketsRemaining = Math.max(0, ar.ticketsRemaining - 1);
      const diff = opponent.rating - ar.rating;
      const tierIdx = Math.max(0, ARENA_TIERS.findIndex((t) => t.id === getArenaTierForRating(ar.rating).id));

      let ratingDelta = 0;
      let tokensEarned = 0;
      let goldEarned = 0;
      const newbieShieldActive = ar.rating < ECONOMY_CONFIG.ARENA_NEWBIE_SHIELD_CEILING;
      let eloShieldProtected = false;
      let newbieBoostApplied = false;

      if (won) {
        let baseDelta = Math.max(25, Math.min(48, Math.round(32 + diff * 0.08)));
        if (newbieShieldActive) {
          baseDelta = Math.round(baseDelta * ECONOMY_CONFIG.ARENA_NEWBIE_WIN_BOOST);
          newbieBoostApplied = true;
        }
        ratingDelta = baseDelta;
        ar.rating += ratingDelta;
        ar.bestRating = Math.max(ar.bestRating, ar.rating);
        ar.wins += 1;
        tokensEarned = 45 + tierIdx * 8 + (diff > 40 ? 10 : 0);
        goldEarned = 320 + tierIdx * 100;
        this._recordDailyProgressInternal('win_battles', 1);
        ar.matchupIds = this._rollArenaMatchups(ar.rating);
      } else {
        if (newbieShieldActive) {
          ratingDelta = 0;
          eloShieldProtected = true;
        } else {
          const nextRating = Math.max(ECONOMY_CONFIG.ARENA_START_RATING, ar.rating - 10);
          ratingDelta = nextRating - ar.rating;
          ar.rating = nextRating;
        }
        ar.losses += 1;
        tokensEarned = 15;
        goldEarned = 120;
      }

      this._recordDailyProgressInternal('fight_arena_boss', 1);
      ar.tokens += tokensEarned;
      this.state.currencies.gold += goldEarned;
      this.saveState();

      return {
        ok: true,
        won,
        opponent,
        ratingDelta,
        newRating: ar.rating,
        tier: getArenaTierForRating(ar.rating),
        tokensEarned,
        goldEarned,
        eloShieldProtected,
        newbieBoostApplied,
        ticketsRemaining: ar.ticketsRemaining,
      };
    }

    claimArenaDailyChest() {
      this.ensureDailyState(true);
      const ar = this.state.arena;
      if (ar.dailyChestClaimed) return { ok: false, error: 'ALREADY_CLAIMED' };
      const tier = getArenaTierForRating(ar.rating);
      const chest = tier.dailyChest;

      ar.dailyChestClaimed = true;
      ar.tokens += chest.tokens;
      this.state.currencies.gems += chest.gems;
      this.state.currencies.gold += chest.gold;
      this.saveState();

      return {
        ok: true,
        tier,
        gems: chest.gems,
        tokens: chest.tokens,
        gold: chest.gold,
      };
    }

    purchaseArenaShopItem(itemId) {
      this.ensureDailyState(true);
      const ar = this.state.arena;
      const item = (ARENA_SHOP_ITEMS || []).find((x) => x.id === itemId);
      if (!item) return { ok: false, error: 'ITEM_NOT_FOUND' };

      const bucket = item.period === 'weekly' ? ar.shopWeeklyPurchased : ar.shopDailyPurchased;
      const bought = bucket[item.id] || 0;
      if (bought >= item.limit) return { ok: false, error: 'LIMIT_REACHED' };
      if (ar.tokens < item.cost) return { ok: false, error: 'INSUFFICIENT_TOKENS', required: item.cost, available: ar.tokens };

      ar.tokens -= item.cost;
      bucket[item.id] = bought + 1;

      let droppedRelic = null;
      let shardCreature = null;
      let rewardSummary = '';

      if (item.reward.type === 'currency') {
        const g = item.reward.gold || 0;
        const x = item.reward.xp || 0;
        const dm = item.reward.gems || 0;
        this.state.currencies.gold += g;
        this.state.currencies.xp += x;
        this.state.currencies.gems += dm;
        const parts = [];
        if (g) parts.push(`+🪙 ${g.toLocaleString()} Gold`);
        if (x) parts.push(`+✨ ${x.toLocaleString()} XP`);
        if (dm) parts.push(`+💎 ${dm} Gems`);
        rewardSummary = parts.join(' ');
      } else if (item.reward.type === 'relic') {
        const highestChapter = CAMPAIGN_STAGES[this.state.campaign.highestUnlockedIndex]?.chapter || 2;
        droppedRelic = this.grantRandomRelic(highestChapter, {
          minRarity: item.reward.minRarity,
          skipSave: true,
        });
        rewardSummary = `${droppedRelic.rarity} Relic`;
      } else if (item.reward.type === 'universal_shards') {
        const amount = item.reward.amount || 15;
        this.state.universalShards = (this.state.universalShards || 0) + amount;
        rewardSummary = `+${amount} Universal Aether Shards`;
      } else if (item.reward.type === 'owned_shards') {
        const ownedIds = Object.keys(this.state.roster);
        const targetId = ownedIds[Math.floor(this.rng() * ownedIds.length)];
        const amount = item.reward.amount || 15;
        if (targetId) {
          if (this.state.roster[targetId].stars >= ECONOMY_CONFIG.MAX_STARS) {
            this.state.universalShards = (this.state.universalShards || 0) + amount;
            rewardSummary = `+${amount} Universal Shards (5★ overflow)`;
          } else {
            this.state.shards[targetId] = (this.state.shards[targetId] || 0) + amount;
            shardCreature = this.catalogMap.get(targetId) || null;
            rewardSummary = `+${amount} ${shardCreature?.name || 'Guardian'} Shards`;
          }
        }
      }

      this.saveState();
      return {
        ok: true,
        item,
        rewardSummary,
        droppedRelic,
        shardCreature,
        remainingTokens: ar.tokens,
      };
    }

    // ======================================================================
    // SUMMON WISHLIST, UNIVERSAL SHARDS & RELIQUARY CODEX ELEMENT BONDS
    // ======================================================================

    getWishlist() {
      return {
        mythicId: this.state.wishlist?.mythicId || null,
        epicIds: Array.isArray(this.state.wishlist?.epicIds) ? [...this.state.wishlist.epicIds] : [],
        rateUpPct: Math.round(ECONOMY_CONFIG.WISHLIST_RATE_UP * 100),
      };
    }

    setWishlistMythic(creatureId) {
      if (!this.state.wishlist) this.state.wishlist = { mythicId: null, epicIds: [] };
      if (!creatureId || this.state.wishlist.mythicId === creatureId) {
        this.state.wishlist.mythicId = null;
        this.saveState();
        return { ok: true, mythicId: null };
      }
      const c = this.catalogMap.get(creatureId);
      if (!c || c.rarity !== RARITY.MYTHIC || c.isApex) return { ok: false, error: 'INVALID_MYTHIC' };
      this.state.wishlist.mythicId = creatureId;
      this.saveState();
      return { ok: true, mythicId: creatureId };
    }

    toggleWishlistEpic(creatureId) {
      if (!this.state.wishlist) this.state.wishlist = { mythicId: null, epicIds: [] };
      const c = this.catalogMap.get(creatureId);
      if (!c || c.rarity !== RARITY.EPIC) return { ok: false, error: 'INVALID_EPIC' };

      const list = [...(this.state.wishlist.epicIds || [])];
      const idx = list.indexOf(creatureId);
      if (idx !== -1) {
        list.splice(idx, 1);
      } else {
        if (list.length >= ECONOMY_CONFIG.WISHLIST_MAX_EPICS) {
          list.shift();
        }
        list.push(creatureId);
      }
      this.state.wishlist.epicIds = list;
      this.saveState();
      return { ok: true, epicIds: list };
    }

    convertUniversalShards(creatureId, amount = 1) {
      const owned = this.state.roster[creatureId];
      if (!owned) return { ok: false, error: 'CREATURE_NOT_OWNED' };
      if (owned.stars >= ECONOMY_CONFIG.MAX_STARS) return { ok: false, error: 'MAX_STARS_REACHED' };

      const available = this.state.universalShards || 0;
      const toSpend = Math.min(available, Math.max(1, Math.floor(Number(amount) || 1)));
      if (toSpend <= 0) return { ok: false, error: 'INSUFFICIENT_UNIVERSAL_SHARDS', available: 0 };

      this.state.universalShards -= toSpend;
      this.state.shards[creatureId] = (this.state.shards[creatureId] || 0) + toSpend;
      this.saveState();
      return {
        ok: true,
        converted: toSpend,
        newCreatureShards: this.state.shards[creatureId],
        remainingUniversal: this.state.universalShards,
      };
    }

    getElementBondBonus(element) {
      const bond = (ELEMENT_BONDS || []).find((b) => b.element === element);
      if (!bond) return { hpPct: 0, atkPct: 0, active: false };
      const unlocked = bond.creatureIds.every((id) => Boolean(this.state.roster[id]));
      return unlocked
        ? { hpPct: bond.hpPct, atkPct: bond.atkPct, active: true }
        : { hpPct: 0, atkPct: 0, active: false };
    }

    getElementBondsStatus() {
      const claimedMap = this.state.codexClaimedBonds || {};
      let unlockedCount = 0;
      let claimableCount = 0;
      const bonds = (ELEMENT_BONDS || []).map((bond) => {
        const ownedCount = bond.creatureIds.filter((id) => Boolean(this.state.roster[id])).length;
        const unlocked = ownedCount >= bond.creatureIds.length;
        const claimed = Boolean(claimedMap[bond.element]);
        const canClaim = unlocked && !claimed;
        if (unlocked) unlockedCount += 1;
        if (canClaim) claimableCount += 1;
        return {
          ...bond,
          ownedCount,
          totalCount: bond.creatureIds.length,
          unlocked,
          claimed,
          canClaim,
        };
      });
      return {
        bonds,
        unlockedCount,
        claimableCount,
        ownedCreaturesCount: Object.keys(this.state.roster).length,
        totalCreaturesCount: this.catalogMap.size,
      };
    }

    claimElementBondReward(element) {
      const status = this.getElementBondsStatus();
      const bond = status.bonds.find((b) => b.element === element);
      if (!bond) return { ok: false, error: 'BOND_NOT_FOUND' };
      if (!bond.unlocked) return { ok: false, error: 'BOND_LOCKED' };
      if (bond.claimed) return { ok: false, error: 'ALREADY_CLAIMED' };

      if (!this.state.codexClaimedBonds) this.state.codexClaimedBonds = {};
      this.state.codexClaimedBonds[element] = true;
      this.state.currencies.gems += bond.milestoneGems;
      this.saveState();
      return { ok: true, bond, gems: bond.milestoneGems };
    }

    // ======================================================================
    // BONUS HIGH-ROI HOOKS: CULTIVATION SWAP, IDLE CHEST, COUNTER HINTS & 3-CARD FLIP
    // ======================================================================

    swapCreatureProgression(idA, idB) {
      if (!idA || !idB || idA === idB) return { ok: false, error: 'INVALID_SWAP_TARGET' };
      const unitA = this.state.roster[idA];
      const unitB = this.state.roster[idB];
      if (!unitA || !unitB) return { ok: false, error: 'CREATURE_NOT_OWNED' };

      const capA = this.getLevelCap(unitA.stars);
      const capB = this.getLevelCap(unitB.stars);
      const rawNextA = unitB.level;
      const rawNextB = unitA.level;
      const nextA = Math.min(capA, rawNextA);
      const nextB = Math.min(capB, rawNextB);

      let overflowGold = 0;
      let overflowXp = 0;
      if (rawNextA > nextA) {
        const full = this.getUnitInvestedResources(rawNextA);
        const kept = this.getUnitInvestedResources(nextA);
        overflowGold += Math.max(0, full.gold - kept.gold);
        overflowXp += Math.max(0, full.xp - kept.xp);
      }
      if (rawNextB > nextB) {
        const full = this.getUnitInvestedResources(rawNextB);
        const kept = this.getUnitInvestedResources(nextB);
        overflowGold += Math.max(0, full.gold - kept.gold);
        overflowXp += Math.max(0, full.xp - kept.xp);
      }

      unitA.level = nextA;
      unitB.level = nextB;

      // Swap equipped Relics cleanly between the two guardians
      const relicsA = this.state.equippedRelics[idA] ? { ...this.state.equippedRelics[idA] } : null;
      const relicsB = this.state.equippedRelics[idB] ? { ...this.state.equippedRelics[idB] } : null;
      if (relicsB) this.state.equippedRelics[idA] = relicsB;
      else delete this.state.equippedRelics[idA];
      if (relicsA) this.state.equippedRelics[idB] = relicsA;
      else delete this.state.equippedRelics[idB];

      if (overflowGold > 0) this.state.currencies.gold += overflowGold;
      if (overflowXp > 0) this.state.currencies.xp += overflowXp;

      this.saveState();
      return {
        ok: true,
        idA,
        idB,
        levelA: unitA.level,
        levelB: unitB.level,
        overflowGold,
        overflowXp,
      };
    }

    getIdleChestStatus(nowMs = Date.now()) {
      const lastClaimAt = Number(this.state.idleChest?.lastClaimAt) || nowMs;
      const maxMinutes = 12 * 60; // 12-hour offline cap
      const elapsedMinutes = Math.max(0, Math.min(maxMinutes, Math.floor((nowMs - lastClaimAt) / 60000)));
      const stageTier = Math.max(0, Number(this.state.campaign?.highestUnlockedIndex || 0));
      const goldPerMin = 8 + stageTier * 4;
      const xpPerMin = 6 + stageTier * 3;
      const accruedGold = elapsedMinutes * goldPerMin;
      const accruedXp = elapsedMinutes * xpPerMin;

      return {
        lastClaimAt,
        elapsedMinutes,
        maxMinutes,
        fillPct: Math.min(100, Math.round((elapsedMinutes / maxMinutes) * 100)),
        goldPerMin,
        xpPerMin,
        accruedGold,
        accruedXp,
        canClaim: elapsedMinutes >= 1 && (accruedGold > 0 || accruedXp > 0),
        hasRedDot: elapsedMinutes >= 15,
      };
    }

    claimIdleChest(nowMs = Date.now()) {
      const status = this.getIdleChestStatus(nowMs);
      if (!status.canClaim) return { ok: false, error: 'NOTHING_ACCRUED', status };

      this.state.currencies.gold += status.accruedGold;
      this.state.currencies.xp += status.accruedXp;
      this.state.idleChest = { lastClaimAt: nowMs };
      this._recordDailyProgressInternal('claim_idle', 1);
      this.saveState();
      return {
        ok: true,
        gold: status.accruedGold,
        xp: status.accruedXp,
        elapsedMinutes: status.elapsedMinutes,
      };
    }

    // ======================================================================
    // CAMPAIGN CHAPTER STAR MILESTONE CHESTS & STORY BEATS
    // ======================================================================

    getChapterStarChests(chapter, isNightmare = false) {
      const chNum = Math.max(1, Math.min(5, Math.floor(Number(chapter) || 1)));
      const diffKey = isNightmare ? 'nightmare' : 'normal';
      const stages = (isNightmare ? (NIGHTMARE_CAMPAIGN_STAGES || []) : CAMPAIGN_STAGES).filter(
        (s) => Number(s.chapter) === chNum
      );
      const cleared = isNightmare ? (this.state.nightmare?.cleared || {}) : (this.state.campaign?.cleared || {});
      const stars = stages.reduce((sum, st) => sum + Math.max(0, Math.min(3, Math.floor(Number(cleared[st.id] || 0)))), 0);
      const maxStars = stages.length * 3;
      const defs = CHAPTER_STAR_CHESTS?.[diffKey]?.[chNum] || [];
      const claimedMap = this.state.campaignChapterChests || {};
      const unlocked = !isNightmare || this.isNightmareUnlocked();

      const tiers = defs.map((def) => {
        const key = `${isNightmare ? 'nm' : 'norm'}_${chNum}_${def.threshold}`;
        const claimed = Boolean(claimedMap[key]);
        const canClaim = unlocked && !claimed && stars >= def.threshold;
        return {
          ...def,
          key,
          claimed,
          canClaim,
        };
      });

      return {
        chapter: chNum,
        isNightmare: Boolean(isNightmare),
        stars,
        maxStars,
        tiers,
        claimableCount: tiers.filter((t) => t.canClaim).length,
      };
    }

    getClaimableChapterChestCount() {
      let total = 0;
      for (let ch = 1; ch <= 5; ch++) {
        total += this.getChapterStarChests(ch, false).claimableCount;
        if (this.isNightmareUnlocked()) {
          total += this.getChapterStarChests(ch, true).claimableCount;
        }
      }
      return total;
    }

    claimChapterStarChest(chapter, threshold, isNightmare = false) {
      const status = this.getChapterStarChests(chapter, isNightmare);
      const tier = status.tiers.find((t) => t.threshold === Number(threshold));
      if (!tier) return { ok: false, error: 'INVALID_TIER' };
      if (tier.claimed) return { ok: false, error: 'ALREADY_CLAIMED' };
      if (!tier.canClaim) return { ok: false, error: 'INSUFFICIENT_STARS', required: tier.threshold, current: status.stars };

      if (!this.state.campaignChapterChests) this.state.campaignChapterChests = {};
      this.state.campaignChapterChests[tier.key] = true;

      const gold = tier.gold || 0;
      const xp = tier.xp || 0;
      const gems = tier.gems || 0;
      const universalShards = tier.universalShards || 0;
      if (gold > 0) this.state.currencies.gold += gold;
      if (xp > 0) this.state.currencies.xp += xp;
      if (gems > 0) this.state.currencies.gems += gems;
      if (universalShards > 0) {
        this.state.universalShards = (this.state.universalShards || 0) + universalShards;
      }

      let droppedRelic = null;
      if (tier.relicMinRarity) {
        droppedRelic = this.grantRandomRelic(status.chapter, {
          minRarity: tier.relicMinRarity,
          skipSave: true,
        });
      }

      this.saveState();
      return {
        ok: true,
        chapter: status.chapter,
        threshold: tier.threshold,
        isNightmare: status.isNightmare,
        gold,
        xp,
        gems,
        universalShards,
        droppedRelic,
      };
    }

    hasSeenStoryBeat(stageId) {
      return Boolean(this.state.seenStoryBeats && this.state.seenStoryBeats[String(stageId)]);
    }

    markStoryBeatSeen(stageId) {
      if (!stageId) return;
      if (!this.state.seenStoryBeats) this.state.seenStoryBeats = {};
      if (this.state.seenStoryBeats[String(stageId)]) return;
      this.state.seenStoryBeats[String(stageId)] = true;
      this.saveState();
    }

    getCounterHintForEnemies(enemies = []) {
      if (!Array.isArray(enemies) || enemies.length === 0) return null;
      const counts = {};
      for (const e of enemies) {
        const tpl = this.catalogMap.get(e.templateId || e.id);
        if (tpl?.element) counts[tpl.element] = (counts[tpl.element] || 0) + 1;
      }
      const dominantEl = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0];
      if (!dominantEl) return null;

      // Find element(s) with > 1.0 multiplier against dominantEl
      const counterElements = Object.keys(ELEMENT_MATRIX || {}).filter(
        (atkEl) => (ELEMENT_MATRIX[atkEl]?.[dominantEl] ?? 1.0) > 1.0
      );
      const bestCounterEl = counterElements[0] || null;
      if (!bestCounterEl) return null;

      const domName = ELEMENTS?.[dominantEl]?.name || dominantEl;
      const ctrInfo = ELEMENTS?.[bestCounterEl];
      const ownedCounters = Object.keys(this.state.roster)
        .map((id) => this.catalogMap.get(id))
        .filter((c) => c && c.element === bestCounterEl)
        .sort((a, b) => this.getCreaturePower(b.id) - this.getCreaturePower(a.id));

      if (ownedCounters.length > 0) {
        const names = ownedCounters.slice(0, 2).map((c) => c.name).join(' & ');
        return `Counter Tip: Deploy ${ctrInfo?.name || bestCounterEl} guardians (${names}) against ${domName} foes (+30% DMG).`;
      }
      return `Counter Tip: ${ctrInfo?.name || bestCounterEl} guardians deal +30% DMG against ${domName} foes — try Summon or Relic upgrades.`;
    }

    getDefeatDiagnosis({ mode = 'campaign', enemies = [], recPower = 0, failStreak = 0 } = {}) {
      const activeIds = (this.state.formation || []).filter(Boolean);
      const activeSet = new Set(activeIds);
      const ownedIds = Object.keys(this.state.roster || {});
      const benchIds = ownedIds.filter((id) => !activeSet.has(id));
      const squadPower = this.getSquadPower();
      const isSpire = mode === 'spire';
      const supportsResolve = mode === 'campaign' || mode === 'nightmare';
      const recPowerRelevant = recPower > 0 && (mode === 'campaign' || mode === 'nightmare' || mode === 'spire');

      // 1. Spire Vitality: fallen deployed guardians -> swap healthy bench or use Sanctuary Rest
      if (isSpire) {
        const spireStatus = this.getSpireStatus();
        const carry = spireStatus.unitCarry || {};
        const isAliveInSpire = (id) => {
          const c = carry[id];
          return !c || (c.alive !== false && (c.hpPct ?? 1) > 0);
        };
        const koActiveCount = activeIds.filter((id) => !isAliveInSpire(id)).length;
        const healthyBench = benchIds
          .filter((id) => isAliveInSpire(id))
          .sort((a, b) => this.getCreaturePower(b) - this.getCreaturePower(a));
        if (koActiveCount > 0 && healthyBench.length > 0) {
          const bestSub = this.catalogMap.get(healthyBench[0]);
          return {
            kind: 'spire_swap_bench',
            icon: 'shield',
            title: `${koActiveCount} Fallen Guardian${koActiveCount > 1 ? 's' : ''} in Spire`,
            text: `Swap in healthy bench allies like ${bestSub?.name || 'your strongest reserve'} to continue climbing.`,
            cta: `Inspect ${bestSub?.name || 'Bench'} →`,
            action: 'open_squad',
            targetId: healthyBench[0],
          };
        }
        if (!spireStatus.sanctuaryUsed) {
          return {
            kind: 'spire_sanctuary',
            icon: 'rest',
            title: 'Sanctuary Rest Available',
            text: 'Use Sanctuary Rest (+35% HP heal) on the Spire Hub before attempting this floor again.',
            cta: 'Spire Hub →',
            action: 'return_spire',
          };
        }
      }

      // 2. Open Formation Slots (non-Spire)
      if (!isSpire && activeIds.length < ECONOMY_CONFIG.FORMATION_SIZE && benchIds.length > 0) {
        const openSlots = Math.min(ECONOMY_CONFIG.FORMATION_SIZE - activeIds.length, benchIds.length);
        return {
          kind: 'autofill_squad',
          icon: 'autobest',
          title: `${openSlots} Open Squad Slot${openSlots > 1 ? 's' : ''}`,
          text: `You fought with ${activeIds.length}/${ECONOMY_CONFIG.FORMATION_SIZE} guardians while ${benchIds.length} waited on the bench.`,
          cta: 'Auto-Fill Squad',
          action: 'inplace_autofill',
        };
      }

      // 3. Empty Relic Slots with unequipped Relics in bag
      const equippedUids = new Set();
      for (const slots of Object.values(this.state.equippedRelics || {})) {
        if (!slots) continue;
        for (const slot of RELIC_SLOT_ORDER) {
          if (slots[slot]) equippedUids.add(slots[slot]);
        }
      }
      const unequippedBySlot = {};
      for (const relic of this.state.relics || []) {
        if (relic && !equippedUids.has(relic.uid)) {
          unequippedBySlot[relic.slot] = (unequippedBySlot[relic.slot] || 0) + 1;
        }
      }
      let emptyFillableCount = 0;
      for (const id of activeIds) {
        const eq = this.getEquippedRelics(id);
        for (const slot of RELIC_SLOT_ORDER) {
          if (!eq[slot] && (unequippedBySlot[slot] || 0) > 0) {
            emptyFillableCount += 1;
          }
        }
      }
      if (emptyFillableCount > 0) {
        return {
          kind: 'autoequip_relics',
          icon: 'relic',
          title: `${emptyFillableCount} Open Relic Slot${emptyFillableCount > 1 ? 's' : ''}`,
          text: 'Unequipped Relics in your bag can immediately boost your active squad before retrying.',
          cta: 'Auto-Equip Relics',
          action: 'inplace_autoequip',
        };
      }

      // 4. Ready Star-Up on Deployed Squad
      for (const id of activeIds) {
        const owned = this.state.roster[id];
        if (!owned) continue;
        const cost = this.getStarUpCost(owned.stars);
        if (cost !== null && (this.state.shards[id] || 0) >= cost) {
          const tpl = this.catalogMap.get(id);
          return {
            kind: 'star_up',
            icon: 'star',
            title: `${tpl?.name || 'Guardian'} Ready to Ascend`,
            text: `You have enough shards for ${owned.stars + 1}★ (+25% base stats & higher level cap).`,
            cta: `Ascend ${tpl?.name || 'Guardian'} →`,
            action: 'open_squad_upgrade',
            targetId: id,
          };
        }
      }

      // 5. Elemental Counter Available on Bench
      if (Array.isArray(enemies) && enemies.length > 0) {
        const counts = {};
        for (const e of enemies) {
          const tpl = this.catalogMap.get(e.templateId || e.id);
          if (tpl?.element) counts[tpl.element] = (counts[tpl.element] || 0) + 1;
        }
        const dominantEl = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0];
        if (dominantEl) {
          const counterEls = Object.keys(ELEMENT_MATRIX || {}).filter(
            (atkEl) => (ELEMENT_MATRIX[atkEl]?.[dominantEl] ?? 1.0) > 1.0
          );
          const bestCounterEl = counterEls[0] || null;
          if (bestCounterEl) {
            const benchCounters = benchIds
              .map((id) => this.catalogMap.get(id))
              .filter((c) => c && c.element === bestCounterEl)
              .sort((a, b) => this.getCreaturePower(b.id) - this.getCreaturePower(a.id));
            if (benchCounters.length > 0) {
              const pick = benchCounters[0];
              const domName = ELEMENTS?.[dominantEl]?.name || dominantEl;
              const ctrName = ELEMENTS?.[bestCounterEl]?.name || bestCounterEl;
              return {
                kind: 'counter_bench',
                icon: `el_${bestCounterEl}`,
                title: `Deploy ${ctrName} Counter`,
                text: `${pick.name} deals +30% elemental damage against this ${domName}-heavy lineup.`,
                cta: `Inspect ${pick.name} →`,
                action: 'open_squad',
                targetId: pick.id,
              };
            }
          }
        }
      }

      // 6. Power Gap + Affordable Level-Up on Lowest Deployed Guardian
      if (recPowerRelevant && squadPower < recPower && activeIds.length > 0) {
        const sortedLowest = [...activeIds]
          .map((id) => ({ id, owned: this.state.roster[id], tpl: this.catalogMap.get(id) }))
          .filter((x) => x.owned && x.tpl)
          .sort((a, b) => a.owned.level - b.owned.level);
        const lowest = sortedLowest[0];
        if (lowest) {
          const cap = this.getLevelCap(lowest.owned.stars);
          const cost = this.getLevelUpCost(lowest.owned.level);
          if (lowest.owned.level < cap && this.state.currencies.gold >= cost.gold && this.state.currencies.xp >= cost.xp) {
            return {
              kind: 'level_lowest',
              icon: 'xp',
              title: `Level Up ${lowest.tpl.name} (Lv.${lowest.owned.level})`,
              text: `Squad PWR is below recommended (${squadPower.toLocaleString()} vs ${recPower.toLocaleString()}). You have Gold & XP ready.`,
              cta: `Upgrade ${lowest.tpl.name} →`,
              action: 'open_squad_upgrade',
              targetId: lowest.id,
            };
          }
        }
      }

      // 7. Clean Fallback (no raw emojis; Retry Resolve only where applicable)
      const counterTip = this.getCounterHintForEnemies(enemies);
      return {
        kind: 'fallback',
        icon: supportsResolve && failStreak >= 2 ? 'flame' : 'target',
        title: supportsResolve && failStreak >= 2 ? 'Retry Resolve Ready' : 'Tactical Tip',
        text: counterTip || (
          mode === 'arena'
            ? 'Adjust Front/Back placement, swap elemental counters, or enhance Relics in Squad.'
            : 'Level up your squad, enhance Relics, or adjust Front/Back formation before retrying.'
        ),
        cta: null,
        action: null,
      };
    }

    generatePostWinCardPool(source = 'arena', chapter = 2) {
      const isBoss = source === 'spire_boss';
      const cards = [
        {
          id: 'card_gold',
          kind: 'gold',
          icon: '🪙',
          label: `${isBoss ? '900' : '450'} Gold`,
          rarity: RARITY.RARE,
          amount: isBoss ? 900 : 450,
        },
        {
          id: 'card_univ',
          kind: 'universal_shards',
          icon: '🌟',
          label: `+${isBoss ? '15' : '8'} Univ. Shards`,
          rarity: RARITY.EPIC,
          amount: isBoss ? 15 : 8,
        },
        {
          id: 'card_relic',
          kind: 'relic',
          icon: '🎁',
          label: 'Epic+ Relic',
          rarity: RARITY.MYTHIC,
          minRarity: RARITY.EPIC,
          chapter: Math.max(1, Math.min(5, Number(chapter) || 2)),
        },
      ];
      // Fisher-Yates shuffle with this.rng
      for (let i = cards.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        const tmp = cards[i];
        cards[i] = cards[j];
        cards[j] = tmp;
      }
      return cards;
    }

    claimPostWinCard(card) {
      if (!card) return { ok: false, error: 'INVALID_CARD' };
      let droppedRelic = null;
      let summary = '';
      if (card.kind === 'gold') {
        this.state.currencies.gold += card.amount || 450;
        summary = `+🪙 ${(card.amount || 450).toLocaleString()} Gold`;
      } else if (card.kind === 'universal_shards') {
        this.state.universalShards = (this.state.universalShards || 0) + (card.amount || 8);
        summary = `+🌟 ${card.amount || 8} Universal Shards`;
      } else if (card.kind === 'relic') {
        droppedRelic = this.grantRandomRelic(card.chapter || 2, {
          minRarity: card.minRarity || RARITY.EPIC,
          skipSave: true,
        });
        summary = `${droppedRelic.rarity} Relic`;
      }
      this.saveState();
      return { ok: true, card, droppedRelic, summary };
    }

    // ======================================================================
    // MILESTONE 4: SAVE EXPORT / IMPORT (AR2 Checksummed Code + JSON)
    // ======================================================================

    exportSaveCode() {
      const json = JSON.stringify(this.state);
      const checksum = computeSaveChecksum(json);
      const encoded = utf8ToBase64(json);
      return `AR2:${checksum}:${encoded}`;
    }

    exportSaveBundle() {
      const code = this.exportSaveCode();
      const json = JSON.stringify(this.state, null, 2);
      const filename = `aether-reliquary-save-${getLocalDateKey()}.json`;
      return {
        code,
        json,
        filename,
        summary: {
          rosterCount: Object.keys(this.state.roster || {}).length,
          clearedCount: Object.keys(this.state.campaign?.cleared || {}).length,
          gold: this.state.currencies?.gold || 0,
          xp: this.state.currencies?.xp || 0,
          gems: this.state.currencies?.gems || 0,
        },
      };
    }

    validateSaveCode(rawInput) {
      if (typeof rawInput !== 'string') {
        return { ok: false, error: 'EMPTY_INPUT', message: 'Paste a backup code or choose a saved file first.' };
      }
      const trimmed = rawInput.trim();
      if (!trimmed) {
        return { ok: false, error: 'EMPTY_INPUT', message: 'Backup code is empty.' };
      }

      let jsonText = trimmed;
      if (trimmed.startsWith('AR2:')) {
        const parts = trimmed.split(':');
        if (parts.length !== 3 || !parts[1] || !parts[2]) {
          return { ok: false, error: 'MALFORMED_CODE', message: 'Unrecognized AR2 backup code format.' };
        }
        const expectedChecksum = parts[1].toLowerCase();
        try {
          jsonText = base64ToUtf8(parts[2].replace(/\s+/g, ''));
        } catch {
          return { ok: false, error: 'DECODE_FAILED', message: 'Could not read that backup code.' };
        }
        const actualChecksum = computeSaveChecksum(jsonText);
        if (actualChecksum !== expectedChecksum) {
          return {
            ok: false,
            error: 'CHECKSUM_MISMATCH',
            message: 'Backup code looks incomplete or altered — please copy the full code.',
          };
        }
      } else if (!trimmed.startsWith('{')) {
        // Also accept raw Base64-encoded JSON save payloads
        try {
          const decoded = base64ToUtf8(trimmed.replace(/\s+/g, ''));
          if (decoded && decoded.trim().startsWith('{')) {
            jsonText = decoded.trim();
          }
        } catch {
          return { ok: false, error: 'DECODE_FAILED', message: 'Unrecognized backup code or save file.' };
        }
      }

      let parsed;
      try {
        parsed = JSON.parse(jsonText);
      } catch {
        return { ok: false, error: 'INVALID_JSON', message: 'Save file appears damaged or unreadable.' };
      }

      if (
        !parsed ||
        typeof parsed !== 'object' ||
        Array.isArray(parsed) ||
        (!parsed.currencies && !parsed.roster && parsed.version !== 2)
      ) {
        return { ok: false, error: 'INVALID_SAVE_SHAPE', message: 'Unrecognized Aether Reliquary save file.' };
      }

      let hydrated;
      try {
        hydrated = this._hydrateState(parsed);
      } catch {
        return { ok: false, error: 'HYDRATION_FAILED', message: 'Save data could not be verified.' };
      }

      return {
        ok: true,
        hydrated,
        summary: {
          rosterCount: Object.keys(hydrated.roster || {}).length,
          clearedCount: Object.keys(hydrated.campaign?.cleared || {}).length,
          gold: hydrated.currencies?.gold || 0,
          xp: hydrated.currencies?.xp || 0,
          gems: hydrated.currencies?.gems || 0,
        },
      };
    }

    importSaveCode(rawInput) {
      const check = this.validateSaveCode(rawInput);
      if (!check.ok) return check;

      this.state = check.hydrated;
      this.ensureDailyState(false);
      this.saveState();

      return {
        ok: true,
        summary: {
          rosterCount: Object.keys(this.state.roster || {}).length,
          clearedCount: Object.keys(this.state.campaign?.cleared || {}).length,
          gold: this.state.currencies.gold,
          xp: this.state.currencies.xp,
          gems: this.state.currencies.gems,
        },
      };
    }

    // ======================================================================
    // MILESTONE 5A: WEEKLY DAMAGE-TRIAL WORLD BOSS ("AETHER LEVIATHAN")
    // ======================================================================

    getActiveWorldBossConfig() {
      this.ensureDailyState(true);
      const wb = this.state.worldBoss;
      if (typeof getWorldBossForWeek === 'function') {
        return getWorldBossForWeek(wb.weekKey, wb.bossRotationOverride || null);
      }
      return WORLD_BOSS_CONFIG;
    }

    setWorldBossPracticeOverride(bossId = null) {
      this.ensureDailyState(true);
      if (bossId === null || bossId === '') {
        this.state.worldBoss.bossRotationOverride = null;
        this.saveState();
        return { ok: true, activeBoss: this.getActiveWorldBossConfig(), isPracticeOverride: false };
      }
      const match = (WORLD_BOSS_ROSTER || []).find((b) => b.id === bossId);
      if (!match) return { ok: false, error: 'INVALID_BOSS_ID' };
      const weeklyBoss = typeof getWorldBossForWeek === 'function'
        ? getWorldBossForWeek(this.state.worldBoss.weekKey, null)
        : WORLD_BOSS_CONFIG;
      this.state.worldBoss.bossRotationOverride = match.id === weeklyBoss?.id ? null : match.id;
      this.saveState();
      return {
        ok: true,
        activeBoss: this.getActiveWorldBossConfig(),
        isPracticeOverride: Boolean(this.state.worldBoss.bossRotationOverride),
      };
    }

    getWorldBossStatus() {
      this.ensureDailyState(true);
      const wb = this.state.worldBoss;
      const weeklyBoss = typeof getWorldBossForWeek === 'function'
        ? getWorldBossForWeek(wb.weekKey, null)
        : WORLD_BOSS_CONFIG;
      const activeBoss = typeof getWorldBossForWeek === 'function'
        ? getWorldBossForWeek(wb.weekKey, wb.bossRotationOverride || null)
        : WORLD_BOSS_CONFIG;
      const cfg = activeBoss || WORLD_BOSS_CONFIG || { dailyAttempts: 3, milestones: [] };
      const milestones = (cfg.milestones || []).map((m) => {
        const unlocked = wb.weeklyDamage >= m.damageRequired;
        const claimed = Boolean(wb.claimedTiers?.[m.id]);
        return {
          ...m,
          unlocked,
          claimed,
          canClaim: unlocked && !claimed,
          pct: Math.min(100, Math.round((wb.weeklyDamage / Math.max(1, m.damageRequired)) * 100)),
        };
      });
      const claimableCount = milestones.filter((m) => m.canClaim).length;
      const maxTierDmg = milestones.length > 0 ? milestones[milestones.length - 1].damageRequired : 500000;
      const nextMilestone = milestones.find((m) => !m.unlocked) || null;
      return {
        weekKey: wb.weekKey,
        weeklyAnomaly: this.getWeeklyAnomaly(wb.weekKey),
        activeBoss,
        weeklyBoss,
        roster: WORLD_BOSS_ROSTER || [cfg],
        bossRotationOverride: wb.bossRotationOverride || null,
        isPracticeOverride: Boolean(wb.bossRotationOverride && weeklyBoss && wb.bossRotationOverride !== weeklyBoss.id),
        attemptsRemaining: wb.attemptsRemaining,
        maxAttempts: cfg.dailyAttempts || ECONOMY_CONFIG.DAILY_WORLD_BOSS_ATTEMPTS,
        bestDamage: wb.bestDamage,
        weeklyDamage: wb.weeklyDamage,
        runsThisWeek: wb.runsThisWeek,
        milestones,
        claimableCount,
        nextMilestone,
        overallPct: Math.min(100, Math.round((wb.weeklyDamage / Math.max(1, maxTierDmg)) * 100)),
      };
    }

    recordWorldBossAttempt(totalDamage) {
      this.ensureDailyState(true);
      const wb = this.state.worldBoss;
      if ((wb.attemptsRemaining || 0) <= 0) {
        return { ok: false, error: 'NO_WORLD_BOSS_ATTEMPTS', attemptsRemaining: 0 };
      }
      const dmg = Math.max(0, Math.round(Number(totalDamage) || 0));
      const prevBest = wb.bestDamage || 0;
      const prevWeekly = wb.weeklyDamage || 0;

      wb.attemptsRemaining = Math.max(0, wb.attemptsRemaining - 1);
      wb.runsThisWeek = (wb.runsThisWeek || 0) + 1;
      wb.weeklyDamage = prevWeekly + dmg;
      const isNewRecord = dmg > prevBest;
      if (isNewRecord) wb.bestDamage = dmg;

      // Participation payout scaled smoothly by damage dealt
      const gold = Math.min(1800, 350 + Math.round(dmg / 140));
      const xp = Math.min(1200, 250 + Math.round(dmg / 200));
      this.state.currencies.gold += gold;
      this.state.currencies.xp += xp;
      this._recordDailyProgressInternal('win_battles', 1);
      this._recordDailyProgressInternal('fight_arena_boss', 1);

      const newlyUnlocked = (WORLD_BOSS_CONFIG?.milestones || []).filter(
        (m) => prevWeekly < m.damageRequired && wb.weeklyDamage >= m.damageRequired
      );

      this.saveState();
      return {
        ok: true,
        damageDealt: dmg,
        isNewRecord,
        bestDamage: wb.bestDamage,
        weeklyDamage: wb.weeklyDamage,
        attemptsRemaining: wb.attemptsRemaining,
        gold,
        xp,
        newlyUnlocked,
      };
    }

    _grantWorldBossTierReward(tier) {
      const r = tier.rewards || {};
      const gold = r.gold || 0;
      const xp = r.xp || 0;
      const gems = r.gems || 0;
      const universalShards = r.universalShards || 0;
      this.state.currencies.gold += gold;
      this.state.currencies.xp += xp;
      this.state.currencies.gems += gems;
      if (universalShards > 0) {
        this.state.universalShards = (this.state.universalShards || 0) + universalShards;
      }
      let droppedRelic = null;
      if (r.relicMinRarity) {
        droppedRelic = this.grantRandomRelic(4, { minRarity: r.relicMinRarity, skipSave: true });
      }
      this.state.worldBoss.claimedTiers[tier.id] = true;
      return { gold, xp, gems, universalShards, droppedRelic };
    }

    claimWorldBossTier(tierId) {
      this.ensureDailyState(true);
      const status = this.getWorldBossStatus();
      const tier = status.milestones.find((m) => m.id === tierId);
      if (!tier) return { ok: false, error: 'TIER_NOT_FOUND' };
      if (!tier.unlocked) return { ok: false, error: 'TIER_LOCKED' };
      if (tier.claimed) return { ok: false, error: 'ALREADY_CLAIMED' };

      const payout = this._grantWorldBossTierReward(tier);
      this.saveState();
      return { ok: true, tier, ...payout };
    }

    claimAllWorldBossTiers() {
      this.ensureDailyState(true);
      const status = this.getWorldBossStatus();
      const claimable = status.milestones.filter((m) => m.canClaim);
      if (claimable.length === 0) return { ok: false, error: 'NOTHING_TO_CLAIM', claimedCount: 0 };

      let gold = 0;
      let xp = 0;
      let gems = 0;
      let universalShards = 0;
      const relics = [];
      for (const tier of claimable) {
        const p = this._grantWorldBossTierReward(tier);
        gold += p.gold;
        xp += p.xp;
        gems += p.gems;
        universalShards += p.universalShards;
        if (p.droppedRelic) relics.push(p.droppedRelic);
      }
      this.saveState();
      return { ok: true, claimedCount: claimable.length, gold, xp, gems, universalShards, relics };
    }

    // ======================================================================
    // MILESTONE 5B: OFFLINE FRIEND DUEL (ARDUEL Checksummed Squad Codec)
    // ======================================================================

    _sanitizeCommanderName(raw, fallback = 'Aether Challenger') {
      const cleaned = String(raw ?? '')
        .replace(/[<>"'&]/g, '')
        .replace(/[\u0000-\u001F\u007F]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 24);
      return cleaned || fallback;
    }

    encodeSquadChallenge(commanderName = 'Aether Challenger') {
      const squad = this.getActiveSquad().filter((s) => !s.empty && s.creature);
      if (squad.length === 0) {
        return { ok: false, error: 'EMPTY_SQUAD', message: 'Assign at least 1 guardian in your Squad first.' };
      }
      const cleanName = this._sanitizeCommanderName(commanderName, 'Aether Challenger');
      const payload = {
        v: 1,
        c: cleanName,
        p: this.getSquadPower(),
        u: squad.map((s) => ({
          id: s.creature.id,
          sl: s.slotIndex,
          lv: s.creature.level,
          st: s.creature.stars,
          hp: s.creature.stats.hp,
          ak: s.creature.stats.atk,
          df: s.creature.stats.def,
          sp: s.creature.stats.spd,
          cr: Number((s.creature.stats.critRate || 0.1).toFixed(3)),
          cd: Number((s.creature.stats.critDmg || 1.5).toFixed(2)),
        })),
      };
      const json = JSON.stringify(payload);
      const checksum = computeSaveChecksum(json);
      const code = `ARDUEL:${checksum}:${utf8ToBase64(json)}`;
      return { ok: true, code, commander: cleanName, power: payload.p, unitCount: payload.u.length };
    }

    decodeSquadChallenge(rawInput) {
      if (typeof rawInput !== 'string' || !rawInput.trim()) {
        return { ok: false, error: 'EMPTY_CODE', message: 'Paste an ARDUEL:... squad code first.' };
      }
      const trimmed = rawInput.trim();
      if (!trimmed.startsWith('ARDUEL:')) {
        return { ok: false, error: 'BAD_PREFIX', message: 'Squad challenge code must start with ARDUEL:.' };
      }
      const parts = trimmed.split(':');
      if (parts.length !== 3 || !parts[1] || !parts[2]) {
        return { ok: false, error: 'MALFORMED', message: 'Malformed ARDUEL code format.' };
      }
      let jsonText;
      try {
        jsonText = base64ToUtf8(parts[2].replace(/\s+/g, ''));
      } catch {
        return { ok: false, error: 'DECODE_FAILED', message: 'Could not read that squad code.' };
      }
      if (computeSaveChecksum(jsonText) !== parts[1].toLowerCase()) {
        return { ok: false, error: 'CHECKSUM_MISMATCH', message: 'Squad code looks incomplete or altered — please copy the full code.' };
      }
      let parsed;
      try {
        parsed = JSON.parse(jsonText);
      } catch {
        return { ok: false, error: 'INVALID_JSON', message: 'Squad code appears damaged or incomplete.' };
      }
      if (!parsed || !Array.isArray(parsed.u) || parsed.u.length === 0) {
        return { ok: false, error: 'NO_UNITS', message: 'Squad code contains no valid guardians.' };
      }

      const usedSlots = new Set();
      const units = [];
      for (const rawUnit of parsed.u.slice(0, ECONOMY_CONFIG.FORMATION_SIZE)) {
        if (!rawUnit || !this.catalogMap.has(rawUnit.id)) continue;
        const tpl = this.catalogMap.get(rawUnit.id);
        let slot = Math.max(0, Math.min(5, Math.floor(Number(rawUnit.sl) || 0)));
        while (usedSlots.has(slot) && usedSlots.size < 6) slot = (slot + 1) % 6;
        usedSlots.add(slot);

        const level = Math.max(1, Math.min(95, Math.floor(Number(rawUnit.lv) || 1)));
        const stars = Math.max(1, Math.min(5, Math.floor(Number(rawUnit.st) || 1)));
        const hp = Math.max(100, Math.min(500000, Math.round(Number(rawUnit.hp) || tpl.baseStats.hp)));
        const atk = Math.max(20, Math.min(60000, Math.round(Number(rawUnit.ak) || tpl.baseStats.atk)));
        const def = Math.max(10, Math.min(40000, Math.round(Number(rawUnit.df) || tpl.baseStats.def)));
        const spd = Math.max(30, Math.min(450, Math.round(Number(rawUnit.sp) || tpl.baseStats.spd)));
        const critRate = Math.max(0.02, Math.min(0.95, Number(rawUnit.cr) || tpl.baseStats.critRate));
        const critDmg = Math.max(1.25, Math.min(3.5, Number(rawUnit.cd) || tpl.baseStats.critDmg));

        units.push({
          templateId: rawUnit.id,
          slot,
          level,
          stars,
          stats: { hp, atk, def, spd, critRate, critDmg },
        });
      }

      if (units.length === 0) {
        return { ok: false, error: 'NO_VALID_UNITS', message: 'No recognized guardians found in squad code.' };
      }

      const computedPower = units.reduce((sum, u) => {
        const cf = 1 + u.stats.critRate * Math.max(0, u.stats.critDmg - 1);
        return sum + Math.round(u.stats.hp * 0.19 + u.stats.atk * cf * 2.75 + u.stats.def * 1.65 + u.stats.spd * 1.4);
      }, 0);

      return {
        ok: true,
        challenge: {
          commander: this._sanitizeCommanderName(parsed.c, 'Friend Squad'),
          power: computedPower,
          units,
        },
      };
    }

    // ======================================================================
    // MILESTONE 16C: PROGRESSIVE MODE UNLOCKS (Backwards-Compatible)
    // ======================================================================

    getModeUnlocks() {
      const cleared = this.state.campaign?.cleared || {};
      const highestIdx = Math.max(0, Number(this.state.campaign?.highestUnlockedIndex) || 0);
      const hasCleared = (stageId) => Boolean(cleared[stageId]);

      const spireUnlocked =
        hasCleared('1-3') ||
        highestIdx >= 3 ||
        (this.state.spire?.bestFloor || 0) > 0 ||
        (this.state.spire?.currentFloor || 1) > 1;

      const forgeUnlocked =
        hasCleared('2-1') ||
        highestIdx >= 4 ||
        (this.state.relicDust || 0) > 0 ||
        (this.state.relics?.length || 0) > 4;

      const arenaUnlocked =
        hasCleared('2-2') ||
        highestIdx >= 5 ||
        (this.state.arena?.wins || 0) > 0 ||
        (this.state.arena?.losses || 0) > 0 ||
        (this.state.arena?.rating || ECONOMY_CONFIG.ARENA_START_RATING) !== ECONOMY_CONFIG.ARENA_START_RATING;

      const worldBossUnlocked =
        hasCleared('3-1') ||
        highestIdx >= 7 ||
        (this.state.worldBoss?.bestDamage || 0) > 0 ||
        (this.state.worldBoss?.runsThisWeek || 0) > 0;

      return {
        campaign: true,
        spire: spireUnlocked,
        forge: forgeUnlocked,
        arena: arenaUnlocked,
        worldboss: worldBossUnlocked,
        nightmare: this.isNightmareUnlocked(),
        requirements: {
          spire: '1-3',
          forge: '2-1',
          arena: '2-2',
          worldboss: '3-1',
          nightmare: '4-3',
        },
      };
    }

    hasSeenModeIntro(modeKey) {
      if (!modeKey) return true;
      return Boolean(this.state.seenModeIntros?.[modeKey]);
    }

    markModeIntroSeen(modeKey) {
      if (!modeKey) return false;
      if (!this.state.seenModeIntros || typeof this.state.seenModeIntros !== 'object') {
        this.state.seenModeIntros = {};
      }
      if (this.state.seenModeIntros[modeKey]) return false;
      this.state.seenModeIntros[modeKey] = true;
      this.saveState();
      return true;
    }

    // ======================================================================
    // MILESTONE 5C: NIGHTMARE CAMPAIGN MODE (Chapters 1–4 Remix)
    // ======================================================================

    isNightmareUnlocked() {
      return Boolean(this.state.campaign?.cleared?.['4-3']);
    }

    recordNightmareStageClear(stageIndex, stageId, starsEarned = 3) {
      const prev = this.state.nightmare.cleared[stageId] || 0;
      const isFirstClear = prev === 0;
      this.state.nightmare.cleared[stageId] = Math.max(prev, Math.min(3, Math.max(1, starsEarned)));
      const nmStages = NIGHTMARE_CAMPAIGN_STAGES || [];
      if (stageIndex + 1 > this.state.nightmare.highestUnlockedIndex && stageIndex + 1 < nmStages.length) {
        this.state.nightmare.highestUnlockedIndex = stageIndex + 1;
      }
      if (this.state.stageFailStreaks?.[stageId]) {
        delete this.state.stageFailStreaks[stageId];
      }
      this._recordDailyProgressInternal('win_battles', 1);
      this.saveState();
      return isFirstClear;
    }

    sweepNightmareStage(stageId, count = 1) {
      this.ensureDailyState(true);
      const stage = (NIGHTMARE_CAMPAIGN_STAGES || []).find((s) => s.id === stageId);
      if (!stage) return { ok: false, error: 'STAGE_NOT_FOUND' };
      if (!this.isNightmareUnlocked()) return { ok: false, error: 'NIGHTMARE_LOCKED' };
      const clearedStars = this.state.nightmare?.cleared?.[stageId] || 0;
      if (clearedStars < 3) return { ok: false, error: 'REQUIRES_3_STARS' };

      const reqCount = Math.max(1, Math.floor(Number(count) || 1));
      const available = this.state.sweeps.remaining;
      if (available <= 0) return { ok: false, error: 'NO_SWEEPS_REMAINING', remaining: 0 };

      const actualCount = Math.min(reqCount, available);
      const totalGold = stage.rewards.gold * actualCount;
      const totalXp = stage.rewards.xp * actualCount;

      this.state.sweeps.remaining -= actualCount;
      this.state.currencies.gold += totalGold;
      this.state.currencies.xp += totalXp;

      const relics = [];
      for (let i = 0; i < actualCount; i++) {
        relics.push(
          this.grantRandomRelic(stage.chapter, {
            minRarity: stage.relicMinRarity || RARITY.EPIC,
            skipSave: true,
          })
        );
      }

      this._recordDailyProgressInternal('win_battles', actualCount);
      this.saveState();

      return {
        ok: true,
        stage,
        count: actualCount,
        runs: actualCount,
        totalGold,
        totalXp,
        totalGems: 0,
        relics,
        relicsDropped: relics,
        remainingSweeps: this.state.sweeps.remaining,
        maxSweeps: ECONOMY_CONFIG.DAILY_SWEEP_LIMIT,
      };
    }

    // ======================================================================
    // MILESTONE 6: GUIDED 4-STEP FIRST-TIME USER EXPERIENCE (FTUE)
    // ======================================================================

    getFtueStatus() {
      if (!this.state.ftue) {
        this.state.ftue = { skipped: false, completed: false, claimedBonus: false };
      }
      const ftue = this.state.ftue;
      const cleared = this.state.campaign?.cleared || {};
      const hasEquippedRelic = Object.values(this.state.equippedRelics || {}).some(
        (slots) => slots && RELIC_SLOT_ORDER.some((slot) => Boolean(slots[slot]))
      );

      const steps = [
        {
          id: 'clear_1_1',
          stepNum: 1,
          title: 'Clear Stage 1-1',
          hint: 'Tap Fight to win your first battle!',
          cta: 'Battle 1-1',
          action: 'battle_1_1',
          done: Boolean(cleared['1-1']),
        },
        {
          id: 'first_summon',
          stepNum: 2,
          title: 'Summon New Guardians',
          hint: 'Visit Summon and do a 10× (or 1×) Pull!',
          cta: 'Summon →',
          action: 'summon',
          done: (this.state.totalPulls || 0) >= 1,
        },
        {
          id: 'equip_relic',
          stepNum: 3,
          title: 'Equip a Relic',
          hint: 'Open any Guardian in Squad and tap Auto-Equip!',
          cta: 'Squad →',
          action: 'squad',
          done: hasEquippedRelic,
        },
        {
          id: 'clear_1_3',
          stepNum: 4,
          title: 'Challenge Boss 1-3',
          hint: 'Defeat the Volcanic Sovereign on Stage 1-3!',
          cta: 'Boss 1-3 →',
          action: 'battle_1_3',
          done: Boolean(cleared['1-3']),
        },
      ];

      const completedCount = steps.filter((s) => s.done).length;
      const allDone = completedCount === steps.length;
      const activeStep = steps.find((s) => !s.done) || null;
      const readyToGraduate = allDone && !ftue.claimedBonus;
      const visible = !ftue.skipped && !ftue.completed;

      return {
        visible,
        skipped: Boolean(ftue.skipped),
        completed: Boolean(ftue.completed),
        claimedBonus: Boolean(ftue.claimedBonus),
        readyToGraduate,
        completedCount,
        totalSteps: steps.length,
        activeStep,
        steps,
      };
    }

    skipFtue() {
      if (!this.state.ftue) this.state.ftue = { skipped: true, completed: false, claimedBonus: false };
      this.state.ftue.skipped = true;
      this.saveState();
      return { ok: true };
    }

    reopenFtueGuide() {
      if (!this.state.ftue) this.state.ftue = { skipped: false, completed: false, claimedBonus: false };
      this.state.ftue.skipped = false;
      this.state.ftue.completed = false;
      this.saveState();
      return { ok: true };
    }

    claimFtueGraduationBonus() {
      const status = this.getFtueStatus();
      if (!status.readyToGraduate) {
        return { ok: false, error: 'NOT_READY' };
      }
      this.state.currencies.gems += 150;
      this.state.currencies.gold += 500;
      this.state.ftue.claimedBonus = true;
      this.state.ftue.completed = true;
      this.saveState();
      return { ok: true, gems: 150, gold: 500 };
    }
  }

  NS.Economy = {
    STORAGE_KEY,
    ECONOMY_CONFIG,
    computeSaveChecksum,
    createSafeStorage,
    EconomyManager,
  };
})();
