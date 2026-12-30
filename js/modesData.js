(() => {
  'use strict';

  const NS = (window.AetherReliquary = window.AetherReliquary || {});
  const { RARITY } = NS.Data;

  // ========================================================================
  // MODULE 1B: modesData.js — Weather, Aether Spire & Aether Arena Data
  // ========================================================================

  const FIELD_WEATHER = Object.freeze({
    volcanic_heat: Object.freeze({
      id: 'volcanic_heat',
      chapter: 1,
      name: 'Volcanic Heat',
      icon: '🔥',
      short: 'Fire +15% ATK • Burn +20%',
      description: 'Fire units gain +15% ATK and all Burn ticks deal +20% damage.',
      badgeClass: 'border-orange-400/50 bg-orange-500/20 text-orange-200',
      effects: Object.freeze({
        elementBuffs: Object.freeze({ fire: Object.freeze({ atkPct: 0.15 }) }),
        burnDmgMult: 1.2,
      }),
    }),
    abyssal_tide: Object.freeze({
      id: 'abyssal_tide',
      chapter: 2,
      name: 'Abyssal Tide',
      icon: '🌊',
      short: 'Water +15% DEF • Heal +15%',
      description: 'Water units gain +15% DEF and all Healing is increased by +15%.',
      badgeClass: 'border-sky-400/50 bg-sky-500/20 text-sky-200',
      effects: Object.freeze({
        elementBuffs: Object.freeze({ water: Object.freeze({ defPct: 0.15 }) }),
        healMult: 1.15,
      }),
    }),
    static_storm: Object.freeze({
      id: 'static_storm',
      chapter: 3,
      name: 'Static Storm',
      icon: '⚡',
      short: 'Elec/Nat +12% SPD • Stun +10%',
      description: 'Electric & Nature units gain +12% SPD and Stun chance increases by +10%.',
      badgeClass: 'border-yellow-400/50 bg-yellow-500/20 text-yellow-200',
      effects: Object.freeze({
        elementBuffs: Object.freeze({
          electric: Object.freeze({ spdPct: 0.12 }),
          nature: Object.freeze({ spdPct: 0.12 }),
        }),
        stunChanceBonus: 0.1,
      }),
    }),
    eclipse_veil: Object.freeze({
      id: 'eclipse_veil',
      chapter: 4,
      name: 'Eclipse Veil',
      icon: '🌑',
      short: 'Light/Shadow +15% CRIT • +10 Hit Rage',
      description: 'Light & Shadow units gain +15% Crit Rate and all units gain +10 bonus Rage when hit.',
      badgeClass: 'border-purple-400/50 bg-purple-500/20 text-purple-200',
      effects: Object.freeze({
        elementBuffs: Object.freeze({
          light: Object.freeze({ critRate: 0.15 }),
          shadow: Object.freeze({ critRate: 0.15 }),
        }),
        onHitRageBonus: 10,
      }),
    }),
    aether_convergence: Object.freeze({
      id: 'aether_convergence',
      chapter: 5,
      name: 'Aether Convergence',
      icon: '✨',
      short: 'All +10% CDMG • Chains +10%',
      description: 'All units gain +10% Crit DMG, and Aether Chain Overdrive & Duo Pact Resonance gain +10% extra potency.',
      badgeClass: 'border-amber-300/60 bg-amber-500/20 text-amber-100',
      effects: Object.freeze({
        critDmgBonus: 0.10,
        chainPotencyBonus: 0.10,
      }),
    }),
  });

  const FIELD_WEATHER_BY_CHAPTER = Object.freeze({
    1: FIELD_WEATHER.volcanic_heat,
    2: FIELD_WEATHER.abyssal_tide,
    3: FIELD_WEATHER.static_storm,
    4: FIELD_WEATHER.eclipse_veil,
    5: FIELD_WEATHER.aether_convergence,
  });

  function getFieldWeatherByChapter(chapter) {
    return FIELD_WEATHER_BY_CHAPTER[Number(chapter)] || null;
  }

  function getFieldWeatherById(id) {
    return id ? (FIELD_WEATHER[id] || null) : null;
  }

  // ========================================================================
  // AETHER SPIRE — 18 Roguelike Run Blessings (Offense / Defense / Tempo)
  // ========================================================================

  const SPIRE_BUFFS = Object.freeze([
    // Offense (6)
    Object.freeze({
      id: 'spire_keen_edge',
      name: 'Keen Edge',
      category: 'Offense',
      rarity: RARITY.RARE,
      icon: '🎯',
      description: 'All allies gain +20% Crit Rate.',
      effect: Object.freeze({ critRate: 0.2 }),
    }),
    Object.freeze({
      id: 'spire_crimson_might',
      name: 'Crimson Might',
      category: 'Offense',
      rarity: RARITY.RARE,
      icon: '⚔️',
      description: 'All allies gain +18% ATK.',
      effect: Object.freeze({ atkPct: 0.18 }),
    }),
    Object.freeze({
      id: 'spire_cataclysm_core',
      name: 'Cataclysm Core',
      category: 'Offense',
      rarity: RARITY.EPIC,
      icon: '💥',
      description: 'Ally Ultimates deal +30% bonus damage.',
      effect: Object.freeze({ ultDmgPct: 0.3 }),
    }),
    Object.freeze({
      id: 'spire_blight_catalyst',
      name: 'Blight Catalyst',
      category: 'Offense',
      rarity: RARITY.EPIC,
      icon: '☠️',
      description: 'Burn, Poison & Shock effects deal +50% damage.',
      effect: Object.freeze({ dotDmgPct: 0.5 }),
    }),
    Object.freeze({
      id: 'spire_prism_breaker',
      name: 'Prism Breaker',
      category: 'Offense',
      rarity: RARITY.EPIC,
      icon: '🌈',
      description: 'Elemental Advantage bonus increases by +20% (1.3× → 1.5×).',
      effect: Object.freeze({ elemAdvBonus: 0.2 }),
    }),
    Object.freeze({
      id: 'spire_sovereign_fury',
      name: 'Sovereign Fury',
      category: 'Offense',
      rarity: RARITY.MYTHIC,
      icon: '👑',
      description: 'All allies gain +15% ATK, +12% Crit Rate & +30% Crit DMG.',
      effect: Object.freeze({ atkPct: 0.15, critRate: 0.12, critDmg: 0.3 }),
    }),

    // Defense (6)
    Object.freeze({
      id: 'spire_aegis_protocol',
      name: 'Aegis Protocol',
      category: 'Defense',
      rarity: RARITY.RARE,
      icon: '🛡️',
      description: 'All allies start every battle with a 20% Max HP Shield (2 turns).',
      effect: Object.freeze({ startShieldPct: 0.2 }),
    }),
    Object.freeze({
      id: 'spire_titan_hull',
      name: 'Titan Hull',
      category: 'Defense',
      rarity: RARITY.RARE,
      icon: '🏰',
      description: 'All allies gain +18% Max HP & +15% DEF.',
      effect: Object.freeze({ maxHpPct: 0.18, defPct: 0.15 }),
    }),
    Object.freeze({
      id: 'spire_blood_siphon',
      name: 'Blood Siphon',
      category: 'Defense',
      rarity: RARITY.EPIC,
      icon: '🩸',
      description: 'All allies gain +14% Lifesteal on direct attacks.',
      effect: Object.freeze({ lifestealPct: 0.14 }),
    }),
    Object.freeze({
      id: 'spire_soul_harvest',
      name: 'Soul Harvest',
      category: 'Defense',
      rarity: RARITY.EPIC,
      icon: '💚',
      description: 'Whenever an enemy is defeated, heal the lowest-HP ally for 14% Max HP.',
      effect: Object.freeze({ healOnKillPct: 0.14 }),
    }),
    Object.freeze({
      id: 'spire_living_ward',
      name: 'Living Ward',
      category: 'Defense',
      rarity: RARITY.EPIC,
      icon: '🌿',
      description: 'All allies take 15% less incoming attack damage.',
      effect: Object.freeze({ dmgReducePct: 0.15 }),
    }),
    Object.freeze({
      id: 'spire_sanctuary_blessing',
      name: 'Sanctuary Blessing',
      category: 'Defense',
      rarity: RARITY.MYTHIC,
      icon: '✨',
      description: 'Start battles with 1-turn Debuff Immunity & +25% stronger Healing/Shields.',
      effect: Object.freeze({ startImmunity: 1, healBoostPct: 0.25 }),
    }),

    // Tempo (6)
    Object.freeze({
      id: 'spire_aether_surge',
      name: 'Aether Surge',
      category: 'Tempo',
      rarity: RARITY.EPIC,
      icon: '⚡',
      description: 'All allies start every battle with +35 Rage.',
      effect: Object.freeze({ startRage: 35 }),
    }),
    Object.freeze({
      id: 'spire_gale_stride',
      name: 'Gale Stride',
      category: 'Tempo',
      rarity: RARITY.RARE,
      icon: '💨',
      description: 'All allies gain +15% SPD.',
      effect: Object.freeze({ spdPct: 0.15 }),
    }),
    Object.freeze({
      id: 'spire_ambush_vanguard',
      name: 'Ambush Vanguard',
      category: 'Tempo',
      rarity: RARITY.RARE,
      icon: '🦅',
      description: 'All allies gain +25% SPD during Round 1.',
      effect: Object.freeze({ firstTurnSpdPct: 0.25 }),
    }),
    Object.freeze({
      id: 'spire_dynamo_feedback',
      name: 'Dynamo Feedback',
      category: 'Tempo',
      rarity: RARITY.EPIC,
      icon: '🔋',
      description: 'Allies gain +10 bonus Rage whenever they use Basic Attack.',
      effect: Object.freeze({ basicRageBonus: 10 }),
    }),
    Object.freeze({
      id: 'spire_thorn_carapace',
      name: 'Thorn Carapace',
      category: 'Tempo',
      rarity: RARITY.EPIC,
      icon: '✴️',
      description: 'All allies start battles with 2-turn Thorns (reflects 20% dmg).',
      effect: Object.freeze({ startThornsPct: 0.2 }),
    }),
    Object.freeze({
      id: 'spire_chronos_crest',
      name: 'Chronos Crest',
      category: 'Tempo',
      rarity: RARITY.MYTHIC,
      icon: '⏳',
      description: 'All allies gain +12% SPD, +25 Starting Rage & +15% Crit Rate.',
      effect: Object.freeze({ spdPct: 0.12, startRage: 25, critRate: 0.15 }),
    }),
    // Phase 4: Chain Overdrive, Pact Resonance & Boss Intercept Synergy Blessings (3)
    Object.freeze({
      id: 'spire_chain_conduit',
      name: 'Chain Conduit',
      category: 'Tempo',
      rarity: RARITY.EPIC,
      icon: '⚡',
      description: 'Aether Chain 2×/3× & Duo Pact Resonance gain +20% extra potency.',
      effect: Object.freeze({ chainPotencyPct: 0.20 }),
    }),
    Object.freeze({
      id: 'spire_intercept_surge',
      name: 'Intercept Surge',
      category: 'Offense',
      rarity: RARITY.EPIC,
      icon: '🎯',
      description: 'Boss Intercepts & successful Stuns grant +10 extra Team Rage & +15% ATK Up (2t) to allies.',
      effect: Object.freeze({ interceptRageBonus: 10, interceptAtkBuffPct: 0.15 }),
    }),
    Object.freeze({
      id: 'spire_apex_resonance',
      name: 'Apex Resonance',
      category: 'Offense',
      rarity: RARITY.MYTHIC,
      icon: '👑',
      description: 'Duo Pact Resonance can trigger up to 2× per round & boosts Squad Crit DMG by +25%.',
      effect: Object.freeze({ extraPactResonancePerRound: 1, critDmg: 0.25 }),
    }),
  ]);

  const SPIRE_BUFF_MAP = Object.freeze(Object.fromEntries(SPIRE_BUFFS.map((b) => [b.id, b])));

  // ========================================================================
  // PHASE 4B: WEEKLY RELIQUARY ANOMALIES (6-WEEK ROTATING TACTICAL BOONS)
  // Scoped strictly to Player Squad (Team A) in Aether Spire & World Boss
  // ========================================================================

  const WEEKLY_ANOMALIES = Object.freeze([
    Object.freeze({
      id: 'anomaly_resonance',
      weekSlot: 1,
      name: 'Resonance Surge',
      icon: 'spark',
      short: 'Chains & Pacts +15% • Start +20 Rage',
      description: 'Squad Aether Chains & Duo Pact Resonance gain +15% extra potency, and all allies start battle with +20 Rage.',
      tip: 'Pair Duo Pact partners and chain Ultimates in Semi-Auto for explosive Turn-1 bursts!',
      effects: Object.freeze({
        chainPotencyPct: 0.15,
        startRage: 20,
      }),
    }),
    Object.freeze({
      id: 'anomaly_shatterpoint',
      weekSlot: 2,
      name: 'Shatterpoint Eclipse',
      icon: 'swords',
      short: 'Weakness +15% DMG & +8 Stagger • DEF↓ +10%',
      description: 'Squad Elemental Advantage hits deal +15% extra DMG & +8 bonus World Boss Stagger; squad DEF Down shreds +10% more DEF.',
      tip: 'Bring elemental counters and DEF-shredding guardians (Riptide, Vespera, Thalassor) to break bosses fast!',
      effects: Object.freeze({
        elemAdvBonus: 0.15,
        weaknessStaggerBonus: 8,
        defDownBonusPct: 0.10,
      }),
    }),
    Object.freeze({
      id: 'anomaly_blight',
      weekSlot: 3,
      name: 'Wildfire & Blight',
      icon: 'flame',
      short: 'Burn/Poison/Shock +30% DMG • +6 Rage',
      description: 'Squad Burn, Poison & Shock effects deal +30% damage, and inflicting one grants the caster +6 Rage (max +18 per cast).',
      tip: 'Deploy Burn/Poison/Shock squads (Pyrolynx, Cinderhex, Thornmaw, Noctyss) to cycle Ultimates rapidly!',
      effects: Object.freeze({
        dotDmgPct: 0.30,
        dotInflictRage: 6,
        dotInflictRageCapPerAction: 18,
      }),
    }),
    Object.freeze({
      id: 'anomaly_aegis',
      weekSlot: 4,
      name: 'Aegis Bastion',
      icon: 'shield',
      short: 'Shields +25% • Shielded +12% ATK & +10% CRIT',
      description: 'Squad Shields are +25% stronger, and allies acting while Shielded gain +12% ATK and +10% Crit Rate.',
      tip: 'Bring Shield tanks & supports (Aegisoul, Glacishell, Sylvaroth, Aegis Relic set) to turn defense into offense!',
      effects: Object.freeze({
        shieldBoostPct: 0.25,
        shieldedAtkPct: 0.12,
        shieldedCritRate: 0.10,
      }),
    }),
    Object.freeze({
      id: 'anomaly_chrono',
      weekSlot: 5,
      name: 'Chrono Overclock',
      icon: 'stat_spd',
      short: 'Rd 1: +15% SPD & +15% CRIT • Basics +10 Rage',
      description: 'During Round 1, all allies gain +15% SPD & +15% Crit Rate; squad Basic Attacks grant +10 bonus Rage all battle.',
      tip: 'Outspeed opening waves and race to an early 2×/3× Aether Chain before the boss acts!',
      effects: Object.freeze({
        firstTurnSpdPct: 0.15,
        firstTurnCritRate: 0.15,
        basicRageBonus: 10,
      }),
    }),
    Object.freeze({
      id: 'anomaly_execution',
      weekSlot: 6,
      name: "Executioner's Oath",
      icon: 'skull',
      short: 'vs ≤50% HP: +22% DMG & 10% Lifesteal',
      description: 'Squad direct attacks against targets at ≤50% HP deal +22% bonus damage and heal the attacker for 10% of damage dealt.',
      tip: 'Slot Finishers (Ashreaper, Nyxblade, Noctyss) to snowball wounded targets and sustain through Spire climbs!',
      effects: Object.freeze({
        executeThreshold: 0.50,
        executeDmgPct: 0.22,
        executeLifestealPct: 0.10,
      }),
    }),
  ]);

  function getWeeklyAnomalyForWeek(weekKey = '') {
    const m = /^(\d{4})-W(\d{1,2})$/i.exec(String(weekKey || '').trim());
    const weekIdx = m ? (Number(m[1]) * 53 + Number(m[2])) : 0;
    return WEEKLY_ANOMALIES[Math.abs(weekIdx) % WEEKLY_ANOMALIES.length] || WEEKLY_ANOMALIES[0];
  }

  // ========================================================================
  // AETHER SPIRE — 15 Escalating Floors (Boss Floors: 5, 10, 15)
  // ========================================================================

  const SPIRE_FLOORS = Object.freeze([
    {
      floor: 1, name: 'Ember Threshold', chapter: 1, weatherId: 'volcanic_heat', recPower: 2400,
      rewards: { gold: 350, xp: 240, gems: 30 },
      enemies: [
        { templateId: 'nature_tank_ironbark', slot: 0, level: 2, stars: 1, scale: 0.74 },
        { templateId: 'fire_support_emberling', slot: 4, level: 2, stars: 1, scale: 0.74 },
        { templateId: 'electric_support_ampkit', slot: 5, level: 2, stars: 1, scale: 0.74 },
      ],
    },
    {
      floor: 2, name: 'Scorched Stair', chapter: 1, weatherId: 'volcanic_heat', recPower: 3300,
      rewards: { gold: 440, xp: 300, gems: 35 },
      enemies: [
        { templateId: 'fire_tank_ignisaur', slot: 1, level: 3, stars: 1, scale: 0.78 },
        { templateId: 'electric_tank_voltgolem', slot: 0, level: 3, stars: 1, scale: 0.78 },
        { templateId: 'fire_striker_pyrolynx', slot: 3, level: 3, stars: 1, scale: 0.78 },
        { templateId: 'fire_support_emberling', slot: 4, level: 3, stars: 1, scale: 0.78 },
      ],
    },
    {
      floor: 3, name: 'Cinder Gallery', chapter: 1, weatherId: 'volcanic_heat', recPower: 4300,
      rewards: { gold: 540, xp: 380, gems: 40 },
      enemies: [
        { templateId: 'water_tank_glacishell', slot: 0, level: 4, stars: 1, scale: 0.76 },
        { templateId: 'fire_tank_ignisaur', slot: 1, level: 4, stars: 1, scale: 0.76 },
        { templateId: 'fire_striker_pyrolynx', slot: 3, level: 4, stars: 1, scale: 0.76 },
        { templateId: 'shadow_support_vespera', slot: 4, level: 4, stars: 1, scale: 0.76 },
        { templateId: 'light_support_lumina', slot: 5, level: 4, stars: 1, scale: 0.76 },
      ],
    },
    {
      floor: 4, name: 'Magma Conduit', chapter: 1, weatherId: 'volcanic_heat', recPower: 5400,
      rewards: { gold: 660, xp: 460, gems: 45 },
      enemies: [
        { templateId: 'nature_tank_ironbark', slot: 0, level: 5, stars: 2, scale: 0.74 },
        { templateId: 'fire_tank_ignisaur', slot: 1, level: 5, stars: 1, scale: 0.74 },
        { templateId: 'nature_striker_thornmaw', slot: 3, level: 5, stars: 1, scale: 0.74 },
        { templateId: 'fire_striker_pyrolynx', slot: 4, level: 5, stars: 1, scale: 0.74 },
        { templateId: 'fire_support_emberling', slot: 5, level: 5, stars: 1, scale: 0.74 },
      ],
    },
    {
      floor: 5, name: 'Caldera Warden', chapter: 1, weatherId: 'volcanic_heat', isBoss: true, recPower: 6800,
      boss: {
        title: 'Spire Forge Warden',
        passiveId: 'molten_enrage',
        passiveName: 'Molten Enrage',
        passiveDesc: 'At ≤50% HP, enrages for +35% ATK & +25% SPD (3 turns).',
      },
      rewards: { gold: 950, xp: 680, gems: 120, universalShards: 10, relicMinRarity: RARITY.EPIC },
      enemies: [
        { templateId: 'fire_tank_ignisaur', slot: 1, level: 7, stars: 2, scale: 0.74, isBossUnit: true },
        { templateId: 'water_tank_glacishell', slot: 0, level: 6, stars: 2, scale: 0.71 },
        { templateId: 'fire_striker_pyrolynx', slot: 3, level: 6, stars: 2, scale: 0.71 },
        { templateId: 'shadow_support_vespera', slot: 4, level: 6, stars: 2, scale: 0.71 },
        { templateId: 'fire_support_emberling', slot: 5, level: 6, stars: 2, scale: 0.71 },
      ],
    },
    {
      floor: 6, name: 'Sunken Archway', chapter: 2, weatherId: 'abyssal_tide', recPower: 8000,
      rewards: { gold: 1050, xp: 760, gems: 50 },
      enemies: [
        { templateId: 'water_tank_glacishell', slot: 0, level: 8, stars: 2, scale: 0.74 },
        { templateId: 'shadow_tank_dreadmaw', slot: 2, level: 8, stars: 2, scale: 0.74 },
        { templateId: 'water_striker_riptide', slot: 3, level: 8, stars: 2, scale: 0.74 },
        { templateId: 'water_support_coralia', slot: 4, level: 8, stars: 2, scale: 0.74 },
        { templateId: 'nature_support_sylphbud', slot: 5, level: 8, stars: 2, scale: 0.74 },
      ],
    },
    {
      floor: 7, name: 'Tidal Sanctum', chapter: 2, weatherId: 'abyssal_tide', recPower: 9300,
      rewards: { gold: 1200, xp: 880, gems: 55 },
      enemies: [
        { templateId: 'water_tank_glacishell', slot: 0, level: 10, stars: 2, scale: 0.74 },
        { templateId: 'light_tank_aegisoul', slot: 1, level: 10, stars: 2, scale: 0.74 },
        { templateId: 'water_striker_riptide', slot: 3, level: 10, stars: 2, scale: 0.74 },
        { templateId: 'electric_striker_sparkwing', slot: 4, level: 10, stars: 2, scale: 0.74 },
        { templateId: 'water_support_coralia', slot: 5, level: 10, stars: 2, scale: 0.74 },
      ],
    },
    {
      floor: 8, name: 'Stormbridge', chapter: 3, weatherId: 'static_storm', recPower: 10800,
      rewards: { gold: 1380, xp: 1020, gems: 60 },
      enemies: [
        { templateId: 'electric_tank_voltgolem', slot: 0, level: 11, stars: 2, scale: 0.88 },
        { templateId: 'nature_tank_ironbark', slot: 1, level: 11, stars: 2, scale: 0.88 },
        { templateId: 'electric_striker_sparkwing', slot: 3, level: 11, stars: 2, scale: 0.88 },
        { templateId: 'nature_striker_thornmaw', slot: 4, level: 11, stars: 2, scale: 0.88 },
        { templateId: 'electric_support_ampkit', slot: 5, level: 11, stars: 2, scale: 0.88 },
      ],
    },
    {
      floor: 9, name: 'Overclock Hall', chapter: 3, weatherId: 'static_storm', recPower: 12400,
      rewards: { gold: 1550, xp: 1160, gems: 65 },
      enemies: [
        { templateId: 'electric_tank_voltgolem', slot: 0, level: 13, stars: 2, scale: 0.82 },
        { templateId: 'nature_tank_ironbark', slot: 1, level: 13, stars: 2, scale: 0.82 },
        { templateId: 'light_tank_aegisoul', slot: 2, level: 13, stars: 2, scale: 0.82 },
        { templateId: 'electric_striker_sparkwing', slot: 3, level: 13, stars: 2, scale: 0.82 },
        { templateId: 'nature_striker_thornmaw', slot: 4, level: 13, stars: 2, scale: 0.82 },
        { templateId: 'nature_support_sylphbud', slot: 5, level: 13, stars: 2, scale: 0.82 },
      ],
    },
    {
      floor: 10, name: 'Tempest Apex', chapter: 3, weatherId: 'static_storm', isBoss: true, recPower: 14200,
      boss: {
        title: 'Spire Storm Arbiter',
        passiveId: 'overcharge',
        passiveName: 'Storm Overcharge',
        passiveDesc: 'At ≤50% HP, surges with +30% ATK, +30% SPD & +40 Rage.',
      },
      rewards: { gold: 2100, xp: 1550, gems: 180, universalShards: 15, relicMinRarity: RARITY.EPIC },
      enemies: [
        { templateId: 'electric_tank_voltgolem', slot: 0, level: 15, stars: 3, scale: 0.72 },
        { templateId: 'nature_tank_ironbark', slot: 1, level: 15, stars: 3, scale: 0.72 },
        { templateId: 'water_tank_glacishell', slot: 2, level: 14, stars: 3, scale: 0.72 },
        { templateId: 'electric_striker_sparkwing', slot: 3, level: 16, stars: 3, scale: 0.76, isBossUnit: true },
        { templateId: 'nature_striker_thornmaw', slot: 4, level: 15, stars: 3, scale: 0.72 },
        { templateId: 'electric_support_ampkit', slot: 5, level: 15, stars: 3, scale: 0.72 },
      ],
    },
    {
      floor: 11, name: 'Umbral Ascent', chapter: 4, weatherId: 'eclipse_veil', recPower: 15800,
      rewards: { gold: 2250, xp: 1700, gems: 70 },
      enemies: [
        { templateId: 'shadow_tank_dreadmaw', slot: 0, level: 17, stars: 3, scale: 0.70 },
        { templateId: 'light_tank_aegisoul', slot: 1, level: 17, stars: 3, scale: 0.70 },
        { templateId: 'fire_tank_ignisaur', slot: 2, level: 17, stars: 3, scale: 0.70 },
        { templateId: 'shadow_striker_nyxblade', slot: 3, level: 17, stars: 3, scale: 0.70 },
        { templateId: 'shadow_support_vespera', slot: 4, level: 17, stars: 3, scale: 0.70 },
        { templateId: 'light_support_lumina', slot: 5, level: 17, stars: 3, scale: 0.70 },
      ],
    },
    {
      floor: 12, name: 'Radiant Observatory', chapter: 4, weatherId: 'eclipse_veil', recPower: 17500,
      rewards: { gold: 2450, xp: 1850, gems: 75 },
      enemies: [
        { templateId: 'light_tank_aegisoul', slot: 0, level: 19, stars: 3, scale: 0.80 },
        { templateId: 'water_tank_glacishell', slot: 1, level: 19, stars: 3, scale: 0.80 },
        { templateId: 'fire_tank_ignisaur', slot: 2, level: 19, stars: 3, scale: 0.80 },
        { templateId: 'light_striker_solaris', slot: 3, level: 19, stars: 3, scale: 0.80 },
        { templateId: 'water_striker_riptide', slot: 4, level: 19, stars: 3, scale: 0.80 },
        { templateId: 'water_support_coralia', slot: 5, level: 19, stars: 3, scale: 0.80 },
      ],
    },
    {
      floor: 13, name: 'Venom & Flame', chapter: 1, weatherId: 'volcanic_heat', recPower: 19200,
      rewards: { gold: 2700, xp: 2050, gems: 80 },
      enemies: [
        { templateId: 'fire_tank_ignisaur', slot: 0, level: 21, stars: 3, scale: 0.82 },
        { templateId: 'nature_tank_ironbark', slot: 1, level: 21, stars: 3, scale: 0.82 },
        { templateId: 'electric_tank_voltgolem', slot: 2, level: 21, stars: 3, scale: 0.82 },
        { templateId: 'fire_striker_pyrolynx', slot: 3, level: 21, stars: 3, scale: 0.82 },
        { templateId: 'nature_striker_thornmaw', slot: 4, level: 21, stars: 3, scale: 0.82 },
        { templateId: 'electric_support_ampkit', slot: 5, level: 21, stars: 3, scale: 0.82 },
      ],
    },
    {
      floor: 14, name: 'Twilight Antechamber', chapter: 4, weatherId: 'eclipse_veil', recPower: 21000,
      rewards: { gold: 3000, xp: 2300, gems: 90 },
      enemies: [
        { templateId: 'light_tank_aegisoul', slot: 0, level: 23, stars: 3, scale: 0.80 },
        { templateId: 'shadow_tank_dreadmaw', slot: 1, level: 23, stars: 3, scale: 0.80 },
        { templateId: 'water_tank_glacishell', slot: 2, level: 23, stars: 3, scale: 0.80 },
        { templateId: 'light_striker_solaris', slot: 3, level: 23, stars: 4, scale: 0.80 },
        { templateId: 'shadow_striker_nyxblade', slot: 4, level: 23, stars: 4, scale: 0.80 },
        { templateId: 'water_support_coralia', slot: 5, level: 23, stars: 3, scale: 0.80 },
      ],
    },
    {
      floor: 15, name: 'Aether Pinnacle', chapter: 4, weatherId: 'eclipse_veil', isBoss: true, recPower: 23500,
      boss: {
        title: 'Sovereign of the Spire',
        passiveId: 'eclipse_dominion',
        passiveName: 'Eclipse Dominion',
        passiveDesc: 'Every 3rd turn gains Shield & Immunity; at ≤50% HP enrages (+35% ATK).',
      },
      rewards: { gold: 4200, xp: 3200, gems: 300, universalShards: 25, relicMinRarity: RARITY.MYTHIC },
      enemies: [
        { templateId: 'fire_tank_ignisaur', slot: 0, level: 25, stars: 4, scale: 0.90 },
        { templateId: 'light_tank_aegisoul', slot: 1, level: 25, stars: 4, scale: 0.90 },
        { templateId: 'shadow_tank_dreadmaw', slot: 2, level: 25, stars: 4, scale: 0.90 },
        { templateId: 'light_striker_solaris', slot: 3, level: 26, stars: 4, scale: 0.92 },
        { templateId: 'shadow_striker_nyxblade', slot: 4, level: 26, stars: 4, scale: 0.94, isBossUnit: true },
        { templateId: 'water_support_coralia', slot: 5, level: 25, stars: 4, scale: 0.90 },
      ],
    },
  ]);

  // ========================================================================
  // AETHER ARENA — 6 Tiers, 24 Themed AI Squads & Token Shop
  // ========================================================================

  const ARENA_TIERS = Object.freeze([
    Object.freeze({
      id: 'bronze', name: 'Bronze', icon: '🥉', minRating: 1000,
      badgeClass: 'bg-amber-900/40 border-amber-600/50 text-amber-300',
      dailyChest: Object.freeze({ gems: 30, tokens: 40, gold: 400 }),
    }),
    Object.freeze({
      id: 'silver', name: 'Silver', icon: '🥈', minRating: 1200,
      badgeClass: 'bg-slate-600/35 border-slate-400/50 text-slate-200',
      dailyChest: Object.freeze({ gems: 45, tokens: 65, gold: 700 }),
    }),
    Object.freeze({
      id: 'gold', name: 'Gold', icon: '🥇', minRating: 1450,
      badgeClass: 'bg-amber-500/25 border-amber-400/60 text-amber-200',
      dailyChest: Object.freeze({ gems: 60, tokens: 90, gold: 1000 }),
    }),
    Object.freeze({
      id: 'platinum', name: 'Platinum', icon: '💠', minRating: 1700,
      badgeClass: 'bg-cyan-500/25 border-cyan-400/55 text-cyan-200',
      dailyChest: Object.freeze({ gems: 80, tokens: 120, gold: 1400 }),
    }),
    Object.freeze({
      id: 'diamond', name: 'Diamond', icon: '💎', minRating: 1950,
      badgeClass: 'bg-indigo-500/25 border-indigo-400/60 text-indigo-200',
      dailyChest: Object.freeze({ gems: 100, tokens: 150, gold: 1900 }),
    }),
    Object.freeze({
      id: 'sovereign', name: 'Aether Sovereign', icon: '👑', minRating: 2200,
      badgeClass: 'bg-purple-500/30 border-amber-300/75 text-amber-200',
      dailyChest: Object.freeze({ gems: 125, tokens: 190, gold: 2600 }),
    }),
  ]);

  function getArenaTierForRating(rating) {
    const r = Number(rating) || 1000;
    let best = ARENA_TIERS[0];
    for (const tier of ARENA_TIERS) {
      if (r >= tier.minRating) best = tier;
    }
    return best;
  }

  const ARENA_OPPONENTS = Object.freeze([
    // BRONZE (1000–1180)
    {
      id: 'arena_b1', name: 'Cinder Scouts', commander: 'Warden Kael', tierId: 'bronze', rating: 1010, chapter: 1, weatherId: 'volcanic_heat', tag: 'Starter Fire',
      squad: [
        { templateId: 'nature_tank_ironbark', slot: 0, level: 2, stars: 1, scale: 0.78 },
        { templateId: 'fire_striker_pyrolynx', slot: 3, level: 2, stars: 1, scale: 0.78 },
        { templateId: 'fire_support_emberling', slot: 4, level: 2, stars: 1, scale: 0.78 },
      ],
    },
    {
      id: 'arena_b2', name: 'Tidepool Guard', commander: 'Initiate Mira', tierId: 'bronze', rating: 1060, chapter: 2, weatherId: 'abyssal_tide', tag: 'Water Sustain',
      squad: [
        { templateId: 'water_tank_glacishell', slot: 0, level: 3, stars: 1, scale: 0.8 },
        { templateId: 'water_striker_riptide', slot: 3, level: 3, stars: 1, scale: 0.8 },
        { templateId: 'light_support_lumina', slot: 4, level: 3, stars: 1, scale: 0.8 },
        { templateId: 'electric_support_ampkit', slot: 5, level: 2, stars: 1, scale: 0.8 },
      ],
    },
    {
      id: 'arena_b3', name: 'Bramble Pack', commander: 'Ranger Orin', tierId: 'bronze', rating: 1120, chapter: 3, weatherId: 'static_storm', tag: 'Nature Poison',
      squad: [
        { templateId: 'nature_tank_ironbark', slot: 0, level: 4, stars: 1, scale: 0.82 },
        { templateId: 'electric_tank_voltgolem', slot: 1, level: 4, stars: 1, scale: 0.82 },
        { templateId: 'nature_striker_thornmaw', slot: 3, level: 4, stars: 1, scale: 0.82 },
        { templateId: 'nature_support_sylphbud', slot: 4, level: 4, stars: 1, scale: 0.82 },
      ],
    },
    {
      id: 'arena_b4', name: 'Dusk Stalkers', commander: 'Hexer Nyx', tierId: 'bronze', rating: 1170, chapter: 4, weatherId: 'eclipse_veil', tag: 'Shadow Burn',
      squad: [
        { templateId: 'shadow_tank_dreadmaw', slot: 0, level: 5, stars: 1, scale: 0.85 },
        { templateId: 'fire_tank_ignisaur', slot: 1, level: 5, stars: 1, scale: 0.85 },
        { templateId: 'fire_striker_pyrolynx', slot: 3, level: 5, stars: 1, scale: 0.85 },
        { templateId: 'shadow_support_vespera', slot: 4, level: 5, stars: 1, scale: 0.85 },
      ],
    },

    // SILVER (1220–1420)
    {
      id: 'arena_s1', name: 'Inferno Cleave', commander: 'Pyromancer Sol', tierId: 'silver', rating: 1230, chapter: 1, weatherId: 'volcanic_heat', tag: '3-Fire Aura',
      squad: [
        { templateId: 'fire_tank_ignisaur', slot: 0, level: 6, stars: 2, scale: 0.88 },
        { templateId: 'nature_tank_ironbark', slot: 1, level: 6, stars: 1, scale: 0.88 },
        { templateId: 'fire_striker_pyrolynx', slot: 3, level: 6, stars: 2, scale: 0.88 },
        { templateId: 'fire_support_emberling', slot: 4, level: 6, stars: 2, scale: 0.88 },
        { templateId: 'electric_support_ampkit', slot: 5, level: 6, stars: 1, scale: 0.88 },
      ],
    },
    {
      id: 'arena_s2', name: 'Static Shock', commander: 'Coilmaster Vex', tierId: 'silver', rating: 1290, chapter: 3, weatherId: 'static_storm', tag: '3-Electric Stun',
      squad: [
        { templateId: 'electric_tank_voltgolem', slot: 0, level: 7, stars: 2, scale: 0.9 },
        { templateId: 'light_tank_aegisoul', slot: 1, level: 7, stars: 2, scale: 0.9 },
        { templateId: 'electric_striker_sparkwing', slot: 3, level: 7, stars: 2, scale: 0.9 },
        { templateId: 'electric_support_ampkit', slot: 4, level: 7, stars: 2, scale: 0.9 },
        { templateId: 'light_support_lumina', slot: 5, level: 7, stars: 1, scale: 0.9 },
      ],
    },
    {
      id: 'arena_s3', name: 'Stall Tide', commander: 'Oracle Nerissa', tierId: 'silver', rating: 1350, chapter: 2, weatherId: 'abyssal_tide', tag: 'Double Healer',
      squad: [
        { templateId: 'water_tank_glacishell', slot: 0, level: 8, stars: 2, scale: 0.92 },
        { templateId: 'nature_tank_ironbark', slot: 1, level: 8, stars: 2, scale: 0.92 },
        { templateId: 'water_striker_riptide', slot: 3, level: 8, stars: 2, scale: 0.92 },
        { templateId: 'water_support_coralia', slot: 4, level: 8, stars: 2, scale: 0.92 },
        { templateId: 'light_support_lumina', slot: 5, level: 8, stars: 2, scale: 0.92 },
      ],
    },
    {
      id: 'arena_s4', name: 'Venom Coil', commander: 'Botanist Lyra', tierId: 'silver', rating: 1410, chapter: 3, weatherId: 'static_storm', tag: 'Triple Affliction',
      squad: [
        { templateId: 'nature_tank_ironbark', slot: 0, level: 9, stars: 2, scale: 0.94 },
        { templateId: 'fire_tank_ignisaur', slot: 1, level: 9, stars: 2, scale: 0.94 },
        { templateId: 'nature_striker_thornmaw', slot: 3, level: 9, stars: 2, scale: 0.94 },
        { templateId: 'fire_striker_pyrolynx', slot: 4, level: 9, stars: 2, scale: 0.94 },
        { templateId: 'electric_support_ampkit', slot: 5, level: 9, stars: 2, scale: 0.94 },
      ],
    },

    // GOLD (1470–1670)
    {
      id: 'arena_g1', name: 'Blitz Backline', commander: 'Assassin Riven', tierId: 'gold', rating: 1480, chapter: 4, weatherId: 'eclipse_veil', tag: 'Backline Snipers',
      squad: [
        { templateId: 'electric_tank_voltgolem', slot: 0, level: 11, stars: 2, scale: 0.98 },
        { templateId: 'shadow_tank_dreadmaw', slot: 1, level: 11, stars: 2, scale: 0.98 },
        { templateId: 'electric_striker_sparkwing', slot: 3, level: 11, stars: 2, scale: 0.98 },
        { templateId: 'shadow_striker_nyxblade', slot: 4, level: 11, stars: 2, scale: 0.98 },
        { templateId: 'nature_support_sylphbud', slot: 5, level: 11, stars: 2, scale: 0.98 },
      ],
    },
    {
      id: 'arena_g2', name: 'Solar Phalanx', commander: 'Paladin Aurelius', tierId: 'gold', rating: 1540, chapter: 4, weatherId: 'eclipse_veil', tag: '3-Light Shield',
      squad: [
        { templateId: 'light_tank_aegisoul', slot: 0, level: 12, stars: 2, scale: 1.0 },
        { templateId: 'water_tank_glacishell', slot: 1, level: 12, stars: 2, scale: 1.0 },
        { templateId: 'fire_tank_ignisaur', slot: 2, level: 12, stars: 2, scale: 1.0 },
        { templateId: 'light_striker_solaris', slot: 3, level: 12, stars: 2, scale: 1.0 },
        { templateId: 'light_support_lumina', slot: 4, level: 12, stars: 2, scale: 1.0 },
        { templateId: 'water_support_coralia', slot: 5, level: 12, stars: 2, scale: 1.0 },
      ],
    },
    {
      id: 'arena_g3', name: 'Abyssal Crusher', commander: 'Captain Mael', tierId: 'gold', rating: 1600, chapter: 2, weatherId: 'abyssal_tide', tag: '3-Water Vortex',
      squad: [
        { templateId: 'water_tank_glacishell', slot: 0, level: 13, stars: 2, scale: 1.02 },
        { templateId: 'shadow_tank_dreadmaw', slot: 1, level: 13, stars: 2, scale: 1.02 },
        { templateId: 'nature_tank_ironbark', slot: 2, level: 13, stars: 2, scale: 1.02 },
        { templateId: 'water_striker_riptide', slot: 3, level: 13, stars: 3, scale: 1.02 },
        { templateId: 'water_support_coralia', slot: 4, level: 13, stars: 2, scale: 1.02 },
        { templateId: 'fire_support_emberling', slot: 5, level: 13, stars: 2, scale: 1.02 },
      ],
    },
    {
      id: 'arena_g4', name: 'Prism Vanguard', commander: 'Tactician Aria', tierId: 'gold', rating: 1660, chapter: 3, weatherId: 'static_storm', tag: '6-Element SPD',
      squad: [
        { templateId: 'fire_tank_ignisaur', slot: 0, level: 14, stars: 3, scale: 1.04 },
        { templateId: 'water_tank_glacishell', slot: 1, level: 14, stars: 2, scale: 1.04 },
        { templateId: 'nature_tank_ironbark', slot: 2, level: 14, stars: 2, scale: 1.04 },
        { templateId: 'electric_striker_sparkwing', slot: 3, level: 14, stars: 3, scale: 1.04 },
        { templateId: 'light_striker_solaris', slot: 4, level: 14, stars: 2, scale: 1.04 },
        { templateId: 'shadow_support_vespera', slot: 5, level: 14, stars: 2, scale: 1.04 },
      ],
    },

    // PLATINUM (1720–1920)
    {
      id: 'arena_p1', name: 'Iron Thorns', commander: 'Bastion Lord', tierId: 'platinum', rating: 1730, chapter: 3, weatherId: 'static_storm', tag: 'Thorns + DMG↓',
      squad: [
        { templateId: 'electric_tank_voltgolem', slot: 0, level: 16, stars: 3, scale: 1.06 },
        { templateId: 'nature_tank_ironbark', slot: 1, level: 16, stars: 3, scale: 1.06 },
        { templateId: 'light_tank_aegisoul', slot: 2, level: 16, stars: 3, scale: 1.06 },
        { templateId: 'nature_striker_thornmaw', slot: 3, level: 16, stars: 3, scale: 1.06 },
        { templateId: 'water_support_coralia', slot: 4, level: 16, stars: 3, scale: 1.06 },
        { templateId: 'nature_support_sylphbud', slot: 5, level: 16, stars: 3, scale: 1.06 },
      ],
    },
    {
      id: 'arena_p2', name: 'Volcanic Surge', commander: 'Ash Commander', tierId: 'platinum', rating: 1790, chapter: 1, weatherId: 'volcanic_heat', tag: 'Burn Cleave',
      squad: [
        { templateId: 'fire_tank_ignisaur', slot: 0, level: 17, stars: 3, scale: 1.08 },
        { templateId: 'shadow_tank_dreadmaw', slot: 1, level: 17, stars: 3, scale: 1.08 },
        { templateId: 'electric_tank_voltgolem', slot: 2, level: 17, stars: 3, scale: 1.08 },
        { templateId: 'fire_striker_pyrolynx', slot: 3, level: 17, stars: 3, scale: 1.08 },
        { templateId: 'light_striker_solaris', slot: 4, level: 17, stars: 3, scale: 1.08 },
        { templateId: 'fire_support_emberling', slot: 5, level: 17, stars: 3, scale: 1.08 },
      ],
    },
    {
      id: 'arena_p3', name: 'Nightfall Syndicate', commander: 'Shade Queen', tierId: 'platinum', rating: 1850, chapter: 4, weatherId: 'eclipse_veil', tag: '3-Shadow Stun',
      squad: [
        { templateId: 'shadow_tank_dreadmaw', slot: 0, level: 18, stars: 3, scale: 1.1 },
        { templateId: 'light_tank_aegisoul', slot: 1, level: 18, stars: 3, scale: 1.1 },
        { templateId: 'water_tank_glacishell', slot: 2, level: 18, stars: 3, scale: 1.1 },
        { templateId: 'shadow_striker_nyxblade', slot: 3, level: 18, stars: 3, scale: 1.1 },
        { templateId: 'shadow_support_vespera', slot: 4, level: 18, stars: 3, scale: 1.1 },
        { templateId: 'water_support_coralia', slot: 5, level: 18, stars: 3, scale: 1.1 },
      ],
    },
    {
      id: 'arena_p4', name: 'Tempest Blitz', commander: 'Volt Admiral', tierId: 'platinum', rating: 1910, chapter: 3, weatherId: 'static_storm', tag: 'Speed Lock',
      squad: [
        { templateId: 'electric_tank_voltgolem', slot: 0, level: 19, stars: 3, scale: 1.12 },
        { templateId: 'fire_tank_ignisaur', slot: 1, level: 19, stars: 3, scale: 1.12 },
        { templateId: 'nature_tank_ironbark', slot: 2, level: 19, stars: 3, scale: 1.12 },
        { templateId: 'electric_striker_sparkwing', slot: 3, level: 19, stars: 3, scale: 1.12 },
        { templateId: 'shadow_striker_nyxblade', slot: 4, level: 19, stars: 3, scale: 1.12 },
        { templateId: 'electric_support_ampkit', slot: 5, level: 19, stars: 3, scale: 1.12 },
      ],
    },

    // DIAMOND (1980–2160)
    {
      id: 'arena_d1', name: 'Immortal Reef', commander: 'High Tide', tierId: 'diamond', rating: 1990, chapter: 2, weatherId: 'abyssal_tide', tag: 'Tidal Sustain',
      squad: [
        { templateId: 'water_tank_glacishell', slot: 0, level: 21, stars: 3, scale: 1.14 },
        { templateId: 'light_tank_aegisoul', slot: 1, level: 21, stars: 3, scale: 1.14 },
        { templateId: 'nature_tank_ironbark', slot: 2, level: 21, stars: 3, scale: 1.14 },
        { templateId: 'water_striker_riptide', slot: 3, level: 21, stars: 4, scale: 1.14 },
        { templateId: 'water_support_coralia', slot: 4, level: 21, stars: 3, scale: 1.14 },
        { templateId: 'light_support_lumina', slot: 5, level: 21, stars: 3, scale: 1.14 },
      ],
    },
    {
      id: 'arena_d2', name: 'Plague & Ash', commander: 'Blight Archon', tierId: 'diamond', rating: 2050, chapter: 1, weatherId: 'volcanic_heat', tag: 'Blight & Ash',
      squad: [
        { templateId: 'fire_tank_ignisaur', slot: 0, level: 22, stars: 3, scale: 1.16 },
        { templateId: 'electric_tank_voltgolem', slot: 1, level: 22, stars: 3, scale: 1.16 },
        { templateId: 'nature_tank_ironbark', slot: 2, level: 22, stars: 3, scale: 1.16 },
        { templateId: 'fire_striker_pyrolynx', slot: 3, level: 22, stars: 4, scale: 1.16 },
        { templateId: 'nature_striker_thornmaw', slot: 4, level: 22, stars: 4, scale: 1.16 },
        { templateId: 'shadow_support_vespera', slot: 5, level: 22, stars: 3, scale: 1.16 },
      ],
    },
    {
      id: 'arena_d3', name: 'Dawn & Dusk', commander: 'Twin Arbiters', tierId: 'diamond', rating: 2110, chapter: 4, weatherId: 'eclipse_veil', tag: 'Dual Mythic Strikers',
      squad: [
        { templateId: 'light_tank_aegisoul', slot: 0, level: 23, stars: 4, scale: 1.18 },
        { templateId: 'shadow_tank_dreadmaw', slot: 1, level: 23, stars: 3, scale: 1.18 },
        { templateId: 'fire_tank_ignisaur', slot: 2, level: 23, stars: 3, scale: 1.18 },
        { templateId: 'light_striker_solaris', slot: 3, level: 23, stars: 4, scale: 1.18 },
        { templateId: 'shadow_striker_nyxblade', slot: 4, level: 23, stars: 4, scale: 1.18 },
        { templateId: 'water_support_coralia', slot: 5, level: 23, stars: 3, scale: 1.18 },
      ],
    },
    {
      id: 'arena_d4', name: 'Storm Citadel', commander: 'Grand Dynamo', tierId: 'diamond', rating: 2170, chapter: 3, weatherId: 'static_storm', tag: 'Control Lock',
      squad: [
        { templateId: 'electric_tank_voltgolem', slot: 0, level: 24, stars: 4, scale: 1.18 },
        { templateId: 'light_tank_aegisoul', slot: 1, level: 24, stars: 4, scale: 1.18 },
        { templateId: 'water_tank_glacishell', slot: 2, level: 24, stars: 3, scale: 1.18 },
        { templateId: 'electric_striker_sparkwing', slot: 3, level: 24, stars: 4, scale: 1.18 },
        { templateId: 'water_striker_riptide', slot: 4, level: 24, stars: 4, scale: 1.18 },
        { templateId: 'nature_support_sylphbud', slot: 5, level: 24, stars: 4, scale: 1.18 },
      ],
    },

    // AETHER SOVEREIGN (2240–2480)
    {
      id: 'arena_v1', name: 'Caldera Royals', commander: 'Emperor Ignis', tierId: 'sovereign', rating: 2250, chapter: 1, weatherId: 'volcanic_heat', tag: 'Mythic Fire',
      squad: [
        { templateId: 'fire_tank_ignisaur', slot: 0, level: 26, stars: 4, scale: 1.2 },
        { templateId: 'light_tank_aegisoul', slot: 1, level: 26, stars: 4, scale: 1.2 },
        { templateId: 'nature_tank_ironbark', slot: 2, level: 26, stars: 4, scale: 1.2 },
        { templateId: 'fire_striker_pyrolynx', slot: 3, level: 26, stars: 4, scale: 1.2 },
        { templateId: 'light_striker_solaris', slot: 4, level: 26, stars: 4, scale: 1.2 },
        { templateId: 'water_support_coralia', slot: 5, level: 26, stars: 4, scale: 1.2 },
      ],
    },
    {
      id: 'arena_v2', name: 'Leviathan Court', commander: 'Empress Coralia', tierId: 'sovereign', rating: 2330, chapter: 2, weatherId: 'abyssal_tide', tag: 'Fortress Sustain',
      squad: [
        { templateId: 'water_tank_glacishell', slot: 0, level: 27, stars: 4, scale: 1.22 },
        { templateId: 'fire_tank_ignisaur', slot: 1, level: 27, stars: 4, scale: 1.22 },
        { templateId: 'electric_tank_voltgolem', slot: 2, level: 27, stars: 4, scale: 1.22 },
        { templateId: 'water_striker_riptide', slot: 3, level: 27, stars: 4, scale: 1.22 },
        { templateId: 'water_support_coralia', slot: 4, level: 27, stars: 4, scale: 1.22 },
        { templateId: 'light_support_lumina', slot: 5, level: 27, stars: 4, scale: 1.22 },
      ],
    },
    {
      id: 'arena_v3', name: 'Eclipse Council', commander: 'Lord Umbra', tierId: 'sovereign', rating: 2410, chapter: 4, weatherId: 'eclipse_veil', tag: 'Eclipse Apex',
      squad: [
        { templateId: 'light_tank_aegisoul', slot: 0, level: 28, stars: 4, scale: 1.24 },
        { templateId: 'shadow_tank_dreadmaw', slot: 1, level: 28, stars: 4, scale: 1.24 },
        { templateId: 'fire_tank_ignisaur', slot: 2, level: 28, stars: 4, scale: 1.24 },
        { templateId: 'light_striker_solaris', slot: 3, level: 28, stars: 4, scale: 1.24 },
        { templateId: 'shadow_striker_nyxblade', slot: 4, level: 28, stars: 4, scale: 1.24 },
        { templateId: 'water_support_coralia', slot: 5, level: 28, stars: 4, scale: 1.24 },
      ],
    },
    {
      id: 'arena_v4', name: 'Reliquary Pantheon', commander: 'Grand Sovereign', tierId: 'sovereign', rating: 2500, chapter: 4, weatherId: 'eclipse_veil', tag: 'Peak 5★',
      squad: [
        { templateId: 'fire_tank_ignisaur', slot: 0, level: 30, stars: 5, scale: 1.24 },
        { templateId: 'light_tank_aegisoul', slot: 1, level: 30, stars: 4, scale: 1.24 },
        { templateId: 'electric_tank_voltgolem', slot: 2, level: 30, stars: 4, scale: 1.24 },
        { templateId: 'light_striker_solaris', slot: 3, level: 30, stars: 5, scale: 1.24 },
        { templateId: 'shadow_striker_nyxblade', slot: 4, level: 30, stars: 5, scale: 1.24 },
        { templateId: 'water_support_coralia', slot: 5, level: 30, stars: 5, scale: 1.24 },
      ],
    },
  ]);

  const ARENA_SHOP_ITEMS = Object.freeze([
    Object.freeze({
      id: 'shop_xp_tome',
      name: 'Aether XP Tome',
      icon: '✨',
      description: 'Grants +1,200 Aether XP for leveling guardians.',
      cost: 60,
      period: 'daily',
      limit: 3,
      reward: Object.freeze({ type: 'currency', xp: 1200 }),
    }),
    Object.freeze({
      id: 'shop_gold_pouch',
      name: 'Arena Gold Vault',
      icon: '🪙',
      description: 'Grants +1,800 Gold for upgrades & relic enhancing.',
      cost: 60,
      period: 'daily',
      limit: 3,
      reward: Object.freeze({ type: 'currency', gold: 1800 }),
    }),
    Object.freeze({
      id: 'shop_universal_shards',
      name: 'Universal Aether Shards',
      icon: '🌟',
      description: 'Grants +15 Universal Shards (convert 1:1 into any owned guardian).',
      cost: 110,
      period: 'daily',
      limit: 2,
      reward: Object.freeze({ type: 'universal_shards', amount: 15 }),
    }),
    Object.freeze({
      id: 'shop_shards_pack',
      name: 'Guardian Shard Pack',
      icon: '✦',
      description: 'Grants +15 Shards for a random owned guardian.',
      cost: 100,
      period: 'daily',
      limit: 2,
      reward: Object.freeze({ type: 'owned_shards', amount: 15 }),
    }),
    Object.freeze({
      id: 'shop_epic_relic',
      name: 'Epic+ Relic Box',
      icon: '🎁',
      description: 'Guarantees a random Epic (75%) or Mythic (25%) Relic.',
      cost: 140,
      period: 'daily',
      limit: 2,
      reward: Object.freeze({ type: 'relic', minRarity: RARITY.EPIC }),
    }),
    Object.freeze({
      id: 'shop_gem_cache',
      name: 'Aether Gem Cache',
      icon: '💎',
      description: 'Grants +150 Aether Gems for Conjuration summons.',
      cost: 180,
      period: 'weekly',
      limit: 2,
      reward: Object.freeze({ type: 'currency', gems: 150 }),
    }),
    Object.freeze({
      id: 'shop_mythic_relic',
      name: 'Mythic Relic Coffer',
      icon: '👑',
      description: 'Guarantees a random Mythic Relic with 3 bonus stats.',
      cost: 320,
      period: 'weekly',
      limit: 1,
      reward: Object.freeze({ type: 'relic', minRarity: RARITY.MYTHIC }),
    }),
  ]);

  // ========================================================================
  // 3★ SIGNATURE PASSIVES, 5★ AWAKENED ULTIMATES & CODEX LORE (ALL 18)
  // ========================================================================

  const CREATURE_AWAKENINGS = Object.freeze({
    // FIRE
    fire_tank_ignisaur: Object.freeze({
      lore: 'Forged in the deepest vents of the Ashen Caldera, Ignisaur absorbs volcanic tremors inside its obsidian plates.',
      passive3: Object.freeze({
        name: 'Molten Mantle',
        description: 'Starts battle with a 15% Max HP Shield (2 turns).',
        kind: 'start_shield',
        value: 0.15,
        duration: 2,
      }),
      awakened5: Object.freeze({
        name: 'Caldera Aegis+',
        description: 'Ultimate deals +15% DMG and grants a 42% Max HP Shield.',
        ultDmgMult: 1.15,
        shieldBonusPct: 0.07,
      }),
    }),
    fire_striker_pyrolynx: Object.freeze({
      lore: 'A desert-flame predator whose superheated claws leave glowing trails through volcanic haze.',
      passive3: Object.freeze({
        name: 'Cinder Predator',
        description: 'Deals +20% bonus damage to Burning targets.',
        kind: 'dmg_vs_status',
        statuses: Object.freeze(['BURN']),
        value: 0.2,
      }),
      awakened5: Object.freeze({
        name: 'Solar Pounce+',
        description: 'Ultimate deals +15% DMG and guarantees Burn (100% chance).',
        ultDmgMult: 1.15,
        statusChanceBonus: 0.3,
      }),
    }),
    fire_support_emberling: Object.freeze({
      lore: 'A cheerful hearth spirit that shelters weary allies and kindles their strength back to fighting form.',
      passive3: Object.freeze({
        name: 'Warmth Cascade',
        description: 'Basic Attack restores +5 additional Rage (+10 total) to the lowest-Rage ally.',
        kind: 'basic_ally_rage_bonus',
        value: 5,
      }),
      awakened5: Object.freeze({
        name: 'Blazing Chorus+',
        description: 'Ultimate heals +15% stronger and grants +40% ATK Up (up from +30%).',
        ultHealMult: 1.15,
        buffValueBonus: 0.1,
      }),
    }),

    // WATER
    water_tank_glacishell: Object.freeze({
      lore: 'Centuries beneath the crushing Abyssal Trench fused glacial crystal into an impenetrable living fortress.',
      passive3: Object.freeze({
        name: 'Glacial Bulwark',
        description: 'Starts battle with +25% DEF Up (2 turns).',
        kind: 'start_status',
        status: 'DEF_UP',
        value: 0.25,
        duration: 2,
      }),
      awakened5: Object.freeze({
        name: 'Permafrost Fortress+',
        description: 'Ultimate deals +15% DMG and raises DEF Up to +60%.',
        ultDmgMult: 1.15,
        buffValueBonus: 0.15,
      }),
    }),
    water_striker_riptide: Object.freeze({
      lore: 'Slices through abyssal currents faster than sound, tearing armor apart with pressurized water jets.',
      passive3: Object.freeze({
        name: 'Undertow Shred',
        description: 'Deals +18% bonus damage against targets with DEF Down or Slow.',
        kind: 'dmg_vs_status',
        statuses: Object.freeze(['DEF_DOWN', 'SLOW']),
        value: 0.18,
      }),
      awakened5: Object.freeze({
        name: 'Maelstrom Barrage+',
        description: 'Ultimate deals +15% DMG and increases DEF Down chance by +25%.',
        ultDmgMult: 1.15,
        statusChanceBonus: 0.25,
      }),
    }),
    water_support_coralia: Object.freeze({
      lore: 'Oracle of the luminous reefs; her bioluminescent songs wash away curses and mend fatal wounds.',
      passive3: Object.freeze({
        name: 'Tidal Grace',
        description: 'All direct Heals and Regeneration cast by Coralia are +18% stronger.',
        kind: 'heal_power',
        value: 0.18,
      }),
      awakened5: Object.freeze({
        name: 'Oceanic Sanctuary+',
        description: 'Ultimate heals +15% more and cleanses 2 debuffs (up from 1).',
        ultHealMult: 1.15,
        cleanseBonus: 1,
      }),
    }),

    // NATURE
    nature_tank_ironbark: Object.freeze({
      lore: 'An ageless guardian awakened when the Verdant Storm threatened the sacred canopy.',
      passive3: Object.freeze({
        name: 'Sentinel Roots',
        description: 'Starts battle with 1-turn Taunt to shield backline allies from opening burst.',
        kind: 'start_status',
        status: 'TAUNT',
        value: 1,
        duration: 1,
      }),
      awakened5: Object.freeze({
        name: 'Overgrowth Ward+',
        description: 'Ultimate deals +15% DMG and strengthens team DMG Reduce to 28%.',
        ultDmgMult: 1.15,
        buffValueBonus: 0.08,
      }),
    }),
    nature_striker_thornmaw: Object.freeze({
      lore: 'Camouflaged among razor vines, Thornmaw patiently weakens armored titans with corrosive sap.',
      passive3: Object.freeze({
        name: 'Venom Resonance',
        description: 'Deals +20% bonus damage to Poisoned targets.',
        kind: 'dmg_vs_status',
        statuses: Object.freeze(['POISON']),
        value: 0.2,
      }),
      awakened5: Object.freeze({
        name: 'Predator Bloom+',
        description: 'Ultimate deals +15% DMG and guarantees Poison (100% chance).',
        ultDmgMult: 1.15,
        statusChanceBonus: 0.2,
      }),
    }),
    nature_support_sylphbud: Object.freeze({
      lore: 'Drifts on emerald tailwinds, scattering revitalizing spores that accelerate an entire formation.',
      passive3: Object.freeze({
        name: 'Bloom Momentum',
        description: 'Starts battle with +15% SPD Up (2 turns) to cast tempo buffs early.',
        kind: 'start_status',
        status: 'SPD_UP',
        value: 0.15,
        duration: 2,
      }),
      awakened5: Object.freeze({
        name: 'Verdant Renewal+',
        description: 'Ultimate healing/regen is +15% stronger and grants +28% SPD Up.',
        ultHealMult: 1.15,
        buffValueBonus: 0.08,
      }),
    }),

    // ELECTRIC
    electric_tank_voltgolem: Object.freeze({
      lore: 'An ancient Reliquary automaton powered by captured lightning; every blow against its chassis arcs back.',
      passive3: Object.freeze({
        name: 'Static Guard',
        description: 'Starts battle with 2-turn Thorns (reflects 15% of direct attack damage).',
        kind: 'start_status',
        status: 'THORNS',
        value: 0.15,
        duration: 2,
      }),
      awakened5: Object.freeze({
        name: 'Faraday Cage+',
        description: 'Ultimate deals +15% DMG and boosts Thorns reflection to 35%.',
        ultDmgMult: 1.15,
        thornsBonusPct: 0.1,
      }),
    }),
    electric_striker_sparkwing: Object.freeze({
      lore: 'Rides high-altitude squalls before diving straight past frontlines to strike exposed casters.',
      passive3: Object.freeze({
        name: 'Apex Ambush',
        description: 'Gains +15% Crit Rate when attacking Backline targets.',
        kind: 'crit_vs_backline',
        value: 0.15,
      }),
      awakened5: Object.freeze({
        name: 'Tempest Rail+',
        description: 'Ultimate deals +15% DMG and boosts Stun chance by +20%.',
        ultDmgMult: 1.15,
        statusChanceBonus: 0.2,
      }),
    }),
    electric_support_ampkit: Object.freeze({
      lore: 'A mischievous circuit fox whose twin tails siphon static energy straight into allied ultimates.',
      passive3: Object.freeze({
        name: 'Overclock Conduit',
        description: 'Basic Attack grants +10 Rage to the highest-ATK living ally.',
        kind: 'basic_highest_atk_rage',
        value: 10,
      }),
      awakened5: Object.freeze({
        name: 'Overclock Surge+',
        description: 'Ultimate shields & heals +20% stronger across the squad.',
        ultHealMult: 1.2,
        shieldBonusPct: 0.06,
      }),
    }),

    // LIGHT
    light_tank_aegisoul: Object.freeze({
      lore: 'Sworn sentinel of the Astral Sanctum; its radiant halo turns aside curses and hexes alike.',
      passive3: Object.freeze({
        name: 'Solar Ward',
        description: 'Starts battle with 1-turn Debuff Immunity.',
        kind: 'start_status',
        status: 'IMMUNITY',
        value: 1,
        duration: 1,
      }),
      awakened5: Object.freeze({
        name: 'Halo Bastion+',
        description: 'Ultimate deals +15% DMG and increases team Shield to 30% Max HP.',
        ultDmgMult: 1.15,
        shieldBonusPct: 0.06,
      }),
    }),
    light_striker_solaris: Object.freeze({
      lore: 'Wields refracted dawnlight capable of cleaving straight through heavy vanguard formations.',
      passive3: Object.freeze({
        name: 'Radiant Execution',
        description: 'Deals +18% bonus damage to targets above 60% HP.',
        kind: 'dmg_vs_high_hp',
        threshold: 0.6,
        value: 0.18,
      }),
      awakened5: Object.freeze({
        name: 'Supernova Lance+',
        description: 'Ultimate deals +15% DMG and guarantees Burn (100% chance).',
        ultDmgMult: 1.15,
        statusChanceBonus: 0.25,
      }),
    }),
    light_support_lumina: Object.freeze({
      lore: 'Channels starlight from the Eclipse Reliquary to rescue guardians on the brink of collapse.',
      passive3: Object.freeze({
        name: 'Astral Mending',
        description: 'Heals +20% more when the target ally is below 50% HP.',
        kind: 'heal_low_hp_bonus',
        threshold: 0.5,
        value: 0.2,
      }),
      awakened5: Object.freeze({
        name: 'Celestial Grace+',
        description: 'Ultimate heals +15% stronger and extends Immunity to 3 turns.',
        ultHealMult: 1.15,
        durationBonus: 1,
      }),
    }),

    // SHADOW
    shadow_tank_dreadmaw: Object.freeze({
      lore: 'A ravenous husk bound by Reliquary chains that sustains itself by devouring incoming aggression.',
      passive3: Object.freeze({
        name: 'Abyssal Drain',
        description: 'Increases Basic Attack Lifesteal by +15% (30% → 45%).',
        kind: 'lifesteal_bonus',
        value: 0.15,
      }),
      awakened5: Object.freeze({
        name: 'Eclipse Shroud+',
        description: 'Ultimate deals +15% DMG and boosts self Shield to 38% Max HP.',
        ultDmgMult: 1.15,
        shieldBonusPct: 0.08,
      }),
    }),
    shadow_striker_nyxblade: Object.freeze({
      lore: 'Steps between twilight silhouettes to finish wounded backline mages before they can recover.',
      passive3: Object.freeze({
        name: 'Phantom Finisher',
        description: 'Deals +22% bonus damage to targets below 50% HP.',
        kind: 'dmg_vs_low_hp',
        threshold: 0.5,
        value: 0.22,
      }),
      awakened5: Object.freeze({
        name: 'Nightfall Execution+',
        description: 'Ultimate deals +15% DMG and boosts Stun chance by +20%.',
        ultDmgMult: 1.15,
        statusChanceBonus: 0.2,
      }),
    }),
    shadow_support_vespera: Object.freeze({
      lore: 'Weaves lingering twilight curses that erode enemy vanguards turn after relentless turn.',
      passive3: Object.freeze({
        name: 'Hex Amplify',
        description: 'Burn, Poison & Shock inflicted by Vespera deal +25% bonus damage.',
        kind: 'dot_power',
        value: 0.25,
      }),
      awakened5: Object.freeze({
        name: 'Twilight Curse+',
        description: 'Ultimate deals +15% DMG and guarantees Burn (100% chance).',
        ultDmgMult: 1.15,
        statusChanceBonus: 0.25,
      }),
    }),
    // Wave 2 Specialists (6 Controllers)
    fire_controller_cinderhex: Object.freeze({
      lore: 'Kindles volatile runes across the battlefield, turning lingering embers and toxins into catastrophic chain explosions.',
      passive3: Object.freeze({
        name: 'Wildfire Catalyst',
        description: 'Burn, Poison & Shock inflicted by Cinderhex deal +25% bonus damage.',
        kind: 'dot_power',
        value: 0.25,
      }),
      awakened5: Object.freeze({
        name: 'Cataclysm Detonation+',
        description: 'Ultimate deals +15% DMG and detonates active Burn, Poison & Shock for 145% remaining damage.',
        ultDmgMult: 1.15,
        detonateMultBonus: 0.2,
      }),
    }),
    water_controller_frostveil: Object.freeze({
      lore: 'A serene glacial judge whose crystalline veil unravels enemy barriers, taunts, and wards in an instant.',
      passive3: Object.freeze({
        name: 'Shattered Frost',
        description: 'Starts battle with +15% SPD for 2 turns to strip enemy defenses first.',
        kind: 'opening_spd',
        value: 0.15,
        duration: 2,
      }),
      awakened5: Object.freeze({
        name: 'Absolute Zero Purge+',
        description: 'Ultimate deals +15% DMG, strips +1 bonus buff, and boosts Slow chance by +20%.',
        ultDmgMult: 1.15,
        stripBonus: 1,
        statusChanceBonus: 0.2,
      }),
    }),
    nature_controller_briarheart: Object.freeze({
      lore: 'Entwined in living iron-thorns, Briarheart answers every strike against its pack with an immediate counter-lash.',
      passive3: Object.freeze({
        name: 'Bramble Guard',
        description: 'Starts battle in 1-turn Counter stance (45% ATK retaliation when allies are attacked).',
        kind: 'opening_counter',
        value: 0.45,
        duration: 1,
      }),
      awakened5: Object.freeze({
        name: 'Sovereign Bramble+',
        description: 'Ultimate deals +15% DMG and boosts Counter retaliation to 70% ATK.',
        ultDmgMult: 1.15,
        counterBonusPct: 0.15,
      }),
    }),
    electric_controller_voltpulse: Object.freeze({
      lore: 'Channels hyper-focused plasma lances built to overload shields and punish fortified enemy walls.',
      passive3: Object.freeze({
        name: 'Static Overload',
        description: 'Ultimates gain +25% bonus Critical Damage.',
        kind: 'ult_crit_dmg',
        value: 0.25,
      }),
      awakened5: Object.freeze({
        name: 'Hyperbreaker Surge+',
        description: 'Ultimate deals +15% DMG and boosts bonus damage vs shielded foes to +100%.',
        ultDmgMult: 1.15,
        shieldBonusPct: 0.2,
      }),
    }),
    light_controller_solstride: Object.freeze({
      lore: 'Bends sunlit chronomancy across allies, snapping them free of Stuns and accelerating their Ultimates.',
      passive3: Object.freeze({
        name: 'Dawn Accelerator',
        description: 'Basic Attack restores +5 extra Rage (+20 total) to an ally.',
        kind: 'basic_ally_rage_bonus',
        value: 5,
      }),
      awakened5: Object.freeze({
        name: 'Astral Overdrive+',
        description: 'Ultimate grants +45 Rage (+10 bonus) and cleanses +1 extra debuff.',
        rageBonus: 10,
        cleanseBonus: 1,
      }),
    }),
    shadow_controller_umbravex: Object.freeze({
      lore: 'Drapes the arena in necrotic blight that seals enemy recovery and turns sustain squads to dust.',
      passive3: Object.freeze({
        name: 'Wither Curse',
        description: 'Deals +20% bonus damage to enemies suffering any debuff.',
        kind: 'dmg_vs_debuffed',
        value: 0.2,
      }),
      awakened5: Object.freeze({
        name: 'Oblivion Blight+',
        description: 'Ultimate deals +15% DMG and guarantees Heal Block (100% chance).',
        ultDmgMult: 1.15,
        statusChanceBonus: 0.15,
      }),
    }),
    // Wave 3 Apex Mythics
    fire_striker_ashreaper: Object.freeze({
      lore: 'Forged in the core of a dying star, Ashreaper hunts weakened foes and chains relentless execution strikes the instant one falls.',
      passive3: Object.freeze({
        name: 'Cinder Momentum',
        description: 'Gains +15% Crit Rate against targets below 60% HP.',
        kind: 'crit_vs_low_hp',
        threshold: 0.6,
        value: 0.15,
      }),
      awakened5: Object.freeze({
        name: 'Reaper\'s Eclipse+',
        description: 'Ultimate deals +15% DMG and grants +20 Rage when Extra Turn triggers.',
        ultDmgMult: 1.15,
        extraTurnRageBonus: 20,
      }),
    }),
    electric_controller_voltchimera: Object.freeze({
      lore: 'A living storm-engine wired to its pack\'s aether flow, unleashing blinding lightning follow-ups every time an ally unleashes an Ultimate.',
      passive3: Object.freeze({
        name: 'Overclocked Reflex',
        description: 'Synaptic Assist strikes deal +10% bonus multiplier (60% ATK).',
        kind: 'assist_power',
        value: 0.1,
      }),
      awakened5: Object.freeze({
        name: 'Tempest Feedback+',
        description: 'Ultimate deals +15% DMG and boosts Assist Shock chance by +15%.',
        ultDmgMult: 1.15,
        assistShockBonus: 0.15,
      }),
    }),
    light_support_seraphael: Object.freeze({
      lore: 'Archon of the First Dawn whose six crystalline wings pull a fallen comrade back from the brink with surging celestial light.',
      passive3: Object.freeze({
        name: 'Sanctified Vow',
        description: 'Celestial Rebirth also shields the revived ally for 12% Max HP (2t).',
        kind: 'revive_shield',
        value: 0.12,
      }),
      awakened5: Object.freeze({
        name: 'Aegis of Dawn+',
        description: 'Revive restores 45% Max HP (+10%) and grants +15% ATK Up (2t).',
        reviveHpBonus: 0.1,
        reviveAtkBuff: 0.15,
      }),
    }),
    nature_tank_sylvaroth: Object.freeze({
      lore: 'An ancient colossus awakened from the roots of the World-Tree, raising living emerald bastions the instant an ally falters.',
      passive3: Object.freeze({
        name: 'Heartwood Vigor',
        description: 'Rooted Bastion shield grows to 22% Max HP (+6%) and cleanses 1 debuff from the saved ally.',
        kind: 'bastion_shield_cleanse',
        value: 0.06,
      }),
      awakened5: Object.freeze({
        name: 'Canopy Sanctuary+',
        description: 'Ultimate also grants a 10% Max HP Shield (2t) to all allies.',
        ultTeamShieldPct: 0.1,
      }),
    }),
    water_controller_thalassor: Object.freeze({
      lore: 'Sovereign of the Hadal Rift who shatters enemy momentum with crushing abyssal currents whenever a foe dares unleash an Ultimate.',
      passive3: Object.freeze({
        name: 'Crushing Depth',
        description: 'Riptide Surge deals +15% ATK bonus multiplier (70% ATK) and drains 10 Rage from the enemy caster.',
        kind: 'riptide_power',
        value: 0.15,
        rageDrain: 10,
      }),
      awakened5: Object.freeze({
        name: 'Maelstrom Deluge+',
        description: 'Ultimate deals +15% DMG and strips up to 2 buffs from every enemy.',
        ultDmgMult: 1.15,
        ultStripCount: 2,
      }),
    }),
    shadow_striker_noctyss: Object.freeze({
      lore: 'A twin-bladed shadow born during a blood eclipse, darting out of the dark to carve apart afflicted enemies in a single flash.',
      passive3: Object.freeze({
        name: 'Veil of Dread',
        description: 'Phantom Ambush gains +15% Crit DMG and restores 15% of ambush damage dealt as HP.',
        kind: 'ambush_crit_lifesteal',
        critDmgBonus: 0.15,
        lifestealPct: 0.15,
      }),
      awakened5: Object.freeze({
        name: 'Event Horizon+',
        description: 'Ultimate deals +15% DMG and grants +25 Rage on KO.',
        ultDmgMult: 1.15,
        ultKillRageBonus: 25,
      }),
    }),
  });

  // ========================================================================
  // RELIQUARY CODEX — 6 ELEMENT TRIO BONDS (+5% HP & +5% ATK + 100 Gems)
  // ========================================================================

  const ELEMENT_BONDS = Object.freeze([
    Object.freeze({
      element: 'fire',
      name: 'Caldera Flame Trio',
      creatureIds: Object.freeze(['fire_tank_ignisaur', 'fire_striker_pyrolynx', 'fire_support_emberling']),
      hpPct: 0.05,
      atkPct: 0.05,
      milestoneGems: 100,
    }),
    Object.freeze({
      element: 'water',
      name: 'Abyssal Tide Trio',
      creatureIds: Object.freeze(['water_tank_glacishell', 'water_striker_riptide', 'water_support_coralia']),
      hpPct: 0.05,
      atkPct: 0.05,
      milestoneGems: 100,
    }),
    Object.freeze({
      element: 'nature',
      name: 'Verdant Canopy Trio',
      creatureIds: Object.freeze(['nature_tank_ironbark', 'nature_striker_thornmaw', 'nature_support_sylphbud']),
      hpPct: 0.05,
      atkPct: 0.05,
      milestoneGems: 100,
    }),
    Object.freeze({
      element: 'electric',
      name: 'Tempest Dynamo Trio',
      creatureIds: Object.freeze(['electric_tank_voltgolem', 'electric_striker_sparkwing', 'electric_support_ampkit']),
      hpPct: 0.05,
      atkPct: 0.05,
      milestoneGems: 100,
    }),
    Object.freeze({
      element: 'light',
      name: 'Astral Dawn Trio',
      creatureIds: Object.freeze(['light_tank_aegisoul', 'light_striker_solaris', 'light_support_lumina']),
      hpPct: 0.05,
      atkPct: 0.05,
      milestoneGems: 100,
    }),
    Object.freeze({
      element: 'shadow',
      name: 'Eclipse Dusk Trio',
      creatureIds: Object.freeze(['shadow_tank_dreadmaw', 'shadow_striker_nyxblade', 'shadow_support_vespera']),
      hpPct: 0.05,
      atkPct: 0.05,
      milestoneGems: 100,
    }),
  ]);

  // ========================================================================
  // MILESTONE 5A + 8: 3 ROTATING COLOSSAL WORLD BOSSES (WEEKLY DAMAGE TRIAL)
  // ========================================================================

  const WORLD_BOSS_MILESTONES = Object.freeze([
    Object.freeze({
      id: 'wb_bronze',
      name: 'Bronze',
      icon: '🥉',
      damageRequired: 25000,
      rewards: Object.freeze({ gold: 1200, xp: 800, gems: 80, universalShards: 0, relicMinRarity: null }),
    }),
    Object.freeze({
      id: 'wb_silver',
      name: 'Silver',
      icon: '🥈',
      damageRequired: 60000,
      rewards: Object.freeze({ gold: 1800, xp: 1200, gems: 120, universalShards: 8, relicMinRarity: null }),
    }),
    Object.freeze({
      id: 'wb_gold',
      name: 'Gold',
      icon: '🥇',
      damageRequired: 120000,
      rewards: Object.freeze({ gold: 2500, xp: 1800, gems: 160, universalShards: 12, relicMinRarity: RARITY.EPIC }),
    }),
    Object.freeze({
      id: 'wb_platinum',
      name: 'Platinum',
      icon: '💠',
      damageRequired: 220000,
      rewards: Object.freeze({ gold: 3500, xp: 2400, gems: 220, universalShards: 18, relicMinRarity: RARITY.EPIC }),
    }),
    Object.freeze({
      id: 'wb_diamond',
      name: 'Diamond',
      icon: '💎',
      damageRequired: 350000,
      rewards: Object.freeze({ gold: 5000, xp: 3200, gems: 300, universalShards: 25, relicMinRarity: RARITY.MYTHIC }),
    }),
    Object.freeze({
      id: 'wb_sovereign',
      name: 'Sovereign',
      icon: '👑',
      damageRequired: 500000,
      rewards: Object.freeze({ gold: 7500, xp: 4500, gems: 450, universalShards: 35, relicMinRarity: RARITY.MYTHIC }),
    }),
  ]);

  const WORLD_BOSS_ROSTER = Object.freeze([
    // Week 1: Aether Leviathan (Water — Maelstrom Escalation)
    Object.freeze({
      id: 'aether_leviathan',
      weekSlot: 1,
      name: 'Aether Leviathan',
      title: 'Primordial Rift Sovereign',
      templateId: 'water_striker_riptide',
      spriteId: 'boss_aether_leviathan',
      element: 'water',
      role: 'Boss',
      chapter: 2,
      weatherId: 'abyssal_tide',
      mechanic: 'maelstrom',
      mechanicName: 'Raging Maelstrom',
      mechanicDesc: '3-Phase tidal escalation with AoE Slow. Electric strikers & debuff Controllers rapidly fill its Stagger Bar!',
      tipText: '⚡ Electric Strikers (Sparkwing), DEF Shred (Riptide, Vespera) & Controllers fill Stagger fast for +35% Break Damage!',
      level: 30,
      stars: 4,
      maxRounds: 10,
      dailyAttempts: 3,
      bossStats: Object.freeze({
        hp: 999999,
        atk: 305,
        def: 205,
        spd: 110,
        critRate: 0.14,
        critDmg: 1.55,
      }),
      basicAttack: Object.freeze({
        name: 'Abyssal Lash',
        multiplier: 1.05,
        target: 'single_enemy',
        description: 'Crashes a tidal tendril onto a front-line guardian for 105% ATK damage.',
        effect: { type: 'slow', chance: 0.35, duration: 1, value: 0.15 },
      }),
      ultimate: Object.freeze({
        name: 'Tidal Cataclysm',
        energyCost: 100,
        multiplier: 1.45,
        target: 'all_enemies',
        description: 'Engulfs the entire squad in primordial currents for 145% ATK damage and 35% Slow.',
        effect: { type: 'slow', chance: 0.35, duration: 1, value: 0.18 },
      }),
      phases: Object.freeze([
        Object.freeze({
          phase: 1,
          startRound: 1,
          name: 'Phase 1: Awakening Current',
          summary: 'Standard Leviathan form — build Stagger & apply DEF Shred!',
          atkMult: 1.0,
          spdMult: 1.0,
          rageGain: 0,
          badgeClass: 'bg-sky-500/20 border-sky-400/50 text-sky-200',
        }),
        Object.freeze({
          phase: 2,
          startRound: 4,
          name: 'Phase 2: Raging Maelstrom',
          summary: '+25% ATK & +15% SPD — shield and break through AoE surges!',
          atkMult: 1.25,
          spdMult: 1.15,
          rageGain: 15,
          badgeClass: 'bg-amber-500/20 border-amber-400/60 text-amber-200',
        }),
        Object.freeze({
          phase: 3,
          startRound: 7,
          name: 'Phase 3: Abyssal Overdrive',
          summary: '+55% ATK, +30% SPD & +25 Rage — all-out final damage rush!',
          atkMult: 1.55,
          spdMult: 1.30,
          rageGain: 25,
          badgeClass: 'bg-rose-500/25 border-rose-400/70 text-rose-200',
        }),
      ]),
      milestones: WORLD_BOSS_MILESTONES,
    }),

    // Week 2: Pyroclast, Molten Behemoth (Fire — Destructible Molten Cores)
    Object.freeze({
      id: 'pyroclast',
      weekSlot: 2,
      name: 'Pyroclast',
      title: 'Molten Behemoth',
      templateId: 'fire_tank_ignisaur',
      spriteId: 'boss_pyroclast',
      element: 'fire',
      role: 'Boss',
      chapter: 1,
      weatherId: 'volcanic_heat',
      mechanic: 'molten_cores',
      mechanicName: 'Molten Core Surge',
      mechanicDesc: 'Summons 2 Molten Core adds every 4 rounds. Destroy a Core within 2 turns for +25 Boss Stagger & +20 Squad Rage before it detonates!',
      tipText: '💧 Water units (Riptide, Frostveil, Coralia) counter Pyroclast — burst Molten Cores early for +25 Stagger & +20 Team Rage!',
      level: 30,
      stars: 4,
      maxRounds: 10,
      dailyAttempts: 3,
      bossStats: Object.freeze({
        hp: 999999,
        atk: 315,
        def: 195,
        spd: 104,
        critRate: 0.14,
        critDmg: 1.55,
      }),
      basicAttack: Object.freeze({
        name: 'Magma Cleave',
        multiplier: 1.10,
        target: 'single_enemy',
        description: 'Smashes a front-line guardian with molten obsidian for 110% ATK and 45% Burn.',
        effect: { type: 'burn', chance: 0.45, duration: 2, atkRatio: 0.24 },
      }),
      ultimate: Object.freeze({
        name: 'Caldera Eruption',
        energyCost: 100,
        multiplier: 1.48,
        target: 'all_enemies',
        description: 'Shatters the arena floor for 148% ATK AoE Fire damage and 45% Burn (2t).',
        effect: { type: 'burn', chance: 0.45, duration: 2, atkRatio: 0.26 },
      }),
      phases: Object.freeze([
        Object.freeze({
          phase: 1,
          startRound: 1,
          name: 'Phase 1: Magma Awakening',
          summary: 'Summons 2 Molten Cores — shatter them for Stagger & Squad Rage!',
          atkMult: 1.0,
          spdMult: 1.0,
          rageGain: 0,
          badgeClass: 'bg-orange-500/20 border-orange-400/55 text-orange-200',
        }),
        Object.freeze({
          phase: 2,
          startRound: 4,
          name: 'Phase 2: Superheated Mantle',
          summary: '+25% ATK & +15% SPD — new Molten Cores erupt on Round 5!',
          atkMult: 1.25,
          spdMult: 1.15,
          rageGain: 15,
          badgeClass: 'bg-amber-500/20 border-amber-400/60 text-amber-200',
        }),
        Object.freeze({
          phase: 3,
          startRound: 7,
          name: 'Phase 3: Volcanic Meltdown',
          summary: '+55% ATK, +30% SPD & +25 Rage — final eruption rush!',
          atkMult: 1.55,
          spdMult: 1.30,
          rageGain: 25,
          badgeClass: 'bg-rose-500/25 border-rose-400/70 text-rose-200',
        }),
      ]),
      milestones: WORLD_BOSS_MILESTONES,
    }),

    // Week 3: Aethel-Nyx, Polarity Wyrm (Light ↔ Shadow Polarity Flip)
    Object.freeze({
      id: 'aethel_nyx',
      weekSlot: 3,
      name: 'Aethel-Nyx',
      title: 'Polarity Wyrm',
      templateId: 'light_striker_solaris',
      spriteId: 'boss_aethel_nyx',
      element: 'light',
      role: 'Boss',
      chapter: 4,
      weatherId: 'eclipse_veil',
      mechanic: 'polarity_shift',
      mechanicName: 'Astral ↔ Umbral Shift',
      mechanicDesc: 'Flips element polarity (☀️ Light ↔ 🌙 Shadow) every 3 rounds and surges ATK — strip its surge or hit its opposite element for massive Stagger!',
      tipText: '☀️/🌙 Pair Light & Shadow attackers (Solaris, Nyxblade) or Buff Strip (Frostveil) to break Aethel-Nyx after every polarity flip!',
      level: 30,
      stars: 4,
      maxRounds: 10,
      dailyAttempts: 3,
      bossStats: Object.freeze({
        hp: 999999,
        atk: 310,
        def: 200,
        spd: 115,
        critRate: 0.16,
        critDmg: 1.60,
      }),
      basicAttack: Object.freeze({
        name: 'Eclipse Fang',
        multiplier: 1.08,
        target: 'single_enemy',
        description: 'Strikes with twin-star energy for 108% ATK damage and 35% DEF Down.',
        effect: { type: 'def_down', chance: 0.35, duration: 1, value: 0.2 },
      }),
      ultimate: Object.freeze({
        name: 'Twin-Star Singularity',
        energyCost: 100,
        multiplier: 1.48,
        target: 'all_enemies',
        description: 'Collapses Light & Shadow across the squad for 148% ATK AoE damage and 35% ATK Down.',
        effect: { type: 'atk_down', chance: 0.35, duration: 1, value: 0.18 },
      }),
      phases: Object.freeze([
        Object.freeze({
          phase: 1,
          startRound: 1,
          name: 'Phase 1: Astral Zenith',
          summary: 'Begins in ☀️ Astral Light — Shadow hits deal +15 Stagger!',
          atkMult: 1.0,
          spdMult: 1.0,
          rageGain: 0,
          badgeClass: 'bg-amber-400/20 border-amber-300/60 text-amber-200',
        }),
        Object.freeze({
          phase: 2,
          startRound: 4,
          name: 'Phase 2: Umbral Eclipse',
          summary: 'Flips to 🌙 Umbral Shadow (+25% ATK / +15% SPD) — Light hits shred Stagger!',
          atkMult: 1.25,
          spdMult: 1.15,
          rageGain: 15,
          badgeClass: 'bg-purple-500/25 border-purple-400/65 text-purple-200',
        }),
        Object.freeze({
          phase: 3,
          startRound: 7,
          name: 'Phase 3: Radiant Singularity',
          summary: 'Flips back to ☀️ Light (+55% ATK / +30% SPD & +25 Rage) — break & burst!',
          atkMult: 1.55,
          spdMult: 1.30,
          rageGain: 25,
          badgeClass: 'bg-rose-500/25 border-rose-400/70 text-rose-200',
        }),
      ]),
      milestones: WORLD_BOSS_MILESTONES,
    }),
  ]);

  const WORLD_BOSS_CONFIG = WORLD_BOSS_ROSTER[0];

  function getWorldBossForWeek(weekKey = '', overrideId = null) {
    if (overrideId) {
      const match = WORLD_BOSS_ROSTER.find((b) => b.id === overrideId);
      if (match) return match;
    }
    const m = /^(\d{4})-W(\d{1,2})$/i.exec(String(weekKey || '').trim());
    const weekIdx = m ? (Number(m[1]) * 53 + Number(m[2])) : 0;
    return WORLD_BOSS_ROSTER[Math.abs(weekIdx) % WORLD_BOSS_ROSTER.length] || WORLD_BOSS_ROSTER[0];
  }

  // ========================================================================
  // MILESTONE 5B: OFFLINE FRIEND DUEL FEATURED SHOWCASE PRESETS
  // ========================================================================

  const FRIEND_DUEL_PRESETS = Object.freeze([
    Object.freeze({
      id: 'preset_ember_blitz',
      commander: 'Duelist Kael',
      name: 'Inferno Blitz',
      tag: 'Fire Burst',
      weatherId: 'volcanic_heat',
      units: Object.freeze([
        { templateId: 'fire_tank_ignisaur', slot: 0, level: 18, stars: 3 },
        { templateId: 'nature_tank_ironbark', slot: 1, level: 18, stars: 3 },
        { templateId: 'fire_striker_pyrolynx', slot: 3, level: 20, stars: 3 },
        { templateId: 'fire_support_emberling', slot: 4, level: 18, stars: 3 },
        { templateId: 'electric_striker_sparkwing', slot: 5, level: 19, stars: 3 },
      ]),
    }),
    Object.freeze({
      id: 'preset_tidal_wall',
      commander: 'Archon Lyra',
      name: 'Abyssal Fortress',
      tag: 'Sustain Control',
      weatherId: 'abyssal_tide',
      units: Object.freeze([
        { templateId: 'water_tank_glacishell', slot: 0, level: 22, stars: 3 },
        { templateId: 'light_tank_aegisoul', slot: 1, level: 22, stars: 3 },
        { templateId: 'water_striker_riptide', slot: 3, level: 23, stars: 3 },
        { templateId: 'water_support_coralia', slot: 4, level: 22, stars: 3 },
        { templateId: 'light_support_lumina', slot: 5, level: 22, stars: 3 },
      ]),
    }),
    Object.freeze({
      id: 'preset_eclipse_apex',
      commander: 'Grandmaster Vex',
      name: 'Eclipse Dominion',
      tag: 'Endgame Crit',
      weatherId: 'eclipse_veil',
      units: Object.freeze([
        { templateId: 'light_tank_aegisoul', slot: 0, level: 30, stars: 4 },
        { templateId: 'shadow_tank_dreadmaw', slot: 1, level: 30, stars: 4 },
        { templateId: 'electric_tank_voltgolem', slot: 2, level: 30, stars: 4 },
        { templateId: 'light_striker_solaris', slot: 3, level: 32, stars: 4 },
        { templateId: 'shadow_striker_nyxblade', slot: 4, level: 32, stars: 4 },
        { templateId: 'water_support_coralia', slot: 5, level: 30, stars: 4 },
      ]),
    }),
  ]);

  // ========================================================================
  // MILESTONE 5C: NIGHTMARE CAMPAIGN MODE (Chapters 1–4 Remix, Lv. 28–45)
  // ========================================================================

  const NIGHTMARE_WEATHER = Object.freeze({
    nm_volcanic_heat: Object.freeze({
      id: 'nm_volcanic_heat',
      chapter: 1,
      name: 'Cataclysmic Heat',
      icon: '🌋',
      badgeClass: 'bg-orange-600/25 border-orange-400/70 text-orange-200',
      description: 'Nightmare Weather: Fire deals +22% DMG & Burn ticks deal +35% DMG.',
      effects: Object.freeze({ elementDmgBonus: Object.freeze({ fire: 0.22 }), burnDmgMult: 1.35 }),
    }),
    nm_abyssal_tide: Object.freeze({
      id: 'nm_abyssal_tide',
      chapter: 2,
      name: 'Maelstrom Deluge',
      icon: '🌊',
      badgeClass: 'bg-sky-600/25 border-sky-400/70 text-sky-200',
      description: 'Nightmare Weather: All Healing +28% & Water gains +15% DEF.',
      effects: Object.freeze({ healMult: 1.28, elementDefBonus: Object.freeze({ water: 0.15 }) }),
    }),
    nm_static_storm: Object.freeze({
      id: 'nm_static_storm',
      chapter: 3,
      name: 'Hyperstatic Tempest',
      icon: '⛈️',
      badgeClass: 'bg-yellow-600/25 border-yellow-300/70 text-yellow-200',
      description: 'Nightmare Weather: Electric & Nature +14% SPD; Stun chance +15%.',
      effects: Object.freeze({ elementSpdBonus: Object.freeze({ electric: 0.14, nature: 0.14 }), stunChanceBonus: 0.15 }),
    }),
    nm_eclipse_veil: Object.freeze({
      id: 'nm_eclipse_veil',
      chapter: 4,
      name: 'Total Eclipse',
      icon: '🌑',
      badgeClass: 'bg-purple-600/25 border-purple-300/70 text-purple-200',
      description: 'Nightmare Weather: Light & Shadow +12% Crit Rate; all Crits +20% Crit DMG.',
      effects: Object.freeze({ elementCritBonus: Object.freeze({ light: 0.12, shadow: 0.12 }), critDmgBonus: 0.2 }),
    }),
    nm_aether_convergence: Object.freeze({
      id: 'nm_aether_convergence',
      chapter: 5,
      name: 'Apex Convergence',
      icon: '✨',
      badgeClass: 'bg-amber-600/25 border-amber-300/75 text-amber-100',
      description: 'Nightmare Weather: All Units +18% Crit DMG • Chains & Pacts +15% • +10 On-Hit Rage.',
      effects: Object.freeze({ critDmgBonus: 0.18, chainPotencyBonus: 0.15, onHitRageBonus: 10 }),
    }),
  });

  const NIGHTMARE_WEATHER_BY_CHAPTER = Object.freeze({
    1: NIGHTMARE_WEATHER.nm_volcanic_heat,
    2: NIGHTMARE_WEATHER.nm_abyssal_tide,
    3: NIGHTMARE_WEATHER.nm_static_storm,
    4: NIGHTMARE_WEATHER.nm_eclipse_veil,
    5: NIGHTMARE_WEATHER.nm_aether_convergence,
  });

  function getNightmareWeatherByChapter(chapter) {
    return NIGHTMARE_WEATHER_BY_CHAPTER[Number(chapter)] || NIGHTMARE_WEATHER.nm_volcanic_heat;
  }

  const NIGHTMARE_CAMPAIGN_STAGES = Object.freeze([
    // Nightmare Chapter 1: Ashen Caldera Remix
    {
      id: 'N1-1', chapter: 1, chapterName: 'Ashen Caldera (NM)', name: 'Cinder Crucible', isNightmare: true,
      recPower: 26000, relicMinRarity: RARITY.EPIC,
      rewards: { gold: 3800, xp: 3000, gems: 90 }, firstClearGems: 300,
      enemies: [
        { templateId: 'fire_tank_ignisaur', slot: 0, level: 28, stars: 4, scale: 0.90 },
        { templateId: 'nature_tank_ironbark', slot: 1, level: 28, stars: 4, scale: 0.90 },
        { templateId: 'fire_striker_pyrolynx', slot: 3, level: 28, stars: 4, scale: 0.90 },
        { templateId: 'fire_support_emberling', slot: 4, level: 28, stars: 4, scale: 0.90 },
        { templateId: 'electric_support_ampkit', slot: 5, level: 28, stars: 4, scale: 0.90 },
      ],
    },
    {
      id: 'N1-2', chapter: 1, chapterName: 'Ashen Caldera (NM)', name: 'Inferno Gorge', isNightmare: true,
      recPower: 29500, relicMinRarity: RARITY.EPIC,
      rewards: { gold: 4200, xp: 3300, gems: 100 }, firstClearGems: 320,
      enemies: [
        { templateId: 'fire_tank_ignisaur', slot: 0, level: 30, stars: 4, scale: 0.92 },
        { templateId: 'electric_tank_voltgolem', slot: 1, level: 30, stars: 4, scale: 0.92 },
        { templateId: 'fire_striker_pyrolynx', slot: 3, level: 30, stars: 4, scale: 0.92 },
        { templateId: 'electric_striker_sparkwing', slot: 4, level: 30, stars: 4, scale: 0.92 },
        { templateId: 'fire_support_emberling', slot: 5, level: 30, stars: 4, scale: 0.92 },
      ],
    },
    {
      id: 'N1-3', chapter: 1, chapterName: 'Ashen Caldera (NM)', name: 'Magma Sanctum', isNightmare: true, isBoss: true,
      boss: {
        title: 'Cataclysm Sovereign',
        passiveId: 'molten_enrage',
        passiveName: 'Molten Enrage + Tidal Aegis',
        passiveDesc: 'Dual Passive: Enrages at ≤50% HP (+35% ATK/+25% SPD) AND raises 25% Shield/+25% DEF every 3 turns.',
        passives: [
          { id: 'molten_enrage', name: 'Molten Enrage', desc: 'At ≤50% HP, enrages for +35% ATK & +25% SPD (3t).' },
          { id: 'tidal_aegis', name: 'Tidal Aegis', desc: 'Every 3rd turn, raises 25% Max HP Shield & +25% DEF (2t).' },
        ],
      },
      recPower: 33500, relicMinRarity: RARITY.EPIC, firstClearUniversalShards: 15,
      rewards: { gold: 5000, xp: 3900, gems: 130 }, firstClearGems: 500,
      enemies: [
        { templateId: 'fire_tank_ignisaur', slot: 1, level: 32, stars: 4, scale: 0.94, isBossUnit: true },
        { templateId: 'water_tank_glacishell', slot: 0, level: 31, stars: 4, scale: 0.91 },
        { templateId: 'shadow_tank_dreadmaw', slot: 2, level: 31, stars: 4, scale: 0.91 },
        { templateId: 'fire_striker_pyrolynx', slot: 3, level: 32, stars: 4, scale: 0.91 },
        { templateId: 'fire_support_emberling', slot: 4, level: 31, stars: 4, scale: 0.91 },
        { templateId: 'shadow_support_vespera', slot: 5, level: 31, stars: 4, scale: 0.91 },
      ],
    },

    // Nightmare Chapter 2: Abyssal Trench Remix
    {
      id: 'N2-1', chapter: 2, chapterName: 'Abyssal Trench (NM)', name: 'Crushing Depths', isNightmare: true,
      recPower: 36500, relicMinRarity: RARITY.EPIC,
      rewards: { gold: 5400, xp: 4200, gems: 110 }, firstClearGems: 350,
      enemies: [
        { templateId: 'water_tank_glacishell', slot: 0, level: 33, stars: 4, scale: 0.94 },
        { templateId: 'nature_tank_ironbark', slot: 1, level: 33, stars: 4, scale: 0.94 },
        { templateId: 'water_striker_riptide', slot: 3, level: 34, stars: 4, scale: 0.94 },
        { templateId: 'water_support_coralia', slot: 4, level: 33, stars: 4, scale: 0.94 },
        { templateId: 'nature_support_sylphbud', slot: 5, level: 33, stars: 4, scale: 0.94 },
      ],
    },
    {
      id: 'N2-2', chapter: 2, chapterName: 'Abyssal Trench (NM)', name: 'Vortex Abyss', isNightmare: true,
      recPower: 39500, relicMinRarity: RARITY.EPIC,
      rewards: { gold: 5900, xp: 4600, gems: 120 }, firstClearGems: 380,
      enemies: [
        { templateId: 'water_tank_glacishell', slot: 0, level: 35, stars: 4, scale: 0.95 },
        { templateId: 'shadow_tank_dreadmaw', slot: 1, level: 35, stars: 4, scale: 0.95 },
        { templateId: 'water_striker_riptide', slot: 3, level: 36, stars: 4, scale: 0.95 },
        { templateId: 'electric_striker_sparkwing', slot: 4, level: 36, stars: 4, scale: 0.95 },
        { templateId: 'water_support_coralia', slot: 5, level: 35, stars: 4, scale: 0.95 },
      ],
    },
    {
      id: 'N2-3', chapter: 2, chapterName: 'Abyssal Trench (NM)', name: 'Sovereign Trench', isNightmare: true, isBoss: true,
      boss: {
        title: 'Maelstrom Bulwark',
        passiveId: 'tidal_aegis',
        passiveName: 'Tidal Aegis + Storm Overcharge',
        passiveDesc: 'Dual Passive: Raises 25% Shield/+25% DEF every 3 turns AND surges +30% ATK/+30% SPD/+40 Rage at ≤50% HP.',
        passives: [
          { id: 'tidal_aegis', name: 'Tidal Aegis', desc: 'Every 3rd turn, raises 25% Max HP Shield & +25% DEF (2t).' },
          { id: 'overcharge', name: 'Storm Overcharge', desc: 'At ≤50% HP, surges +30% ATK, +30% SPD & +40 Rage.' },
        ],
      },
      recPower: 43000, relicMinRarity: RARITY.EPIC, firstClearUniversalShards: 20,
      rewards: { gold: 6600, xp: 5200, gems: 150 }, firstClearGems: 550,
      enemies: [
        { templateId: 'water_tank_glacishell', slot: 0, level: 37, stars: 4, scale: 0.96, isBossUnit: true },
        { templateId: 'light_tank_aegisoul', slot: 1, level: 37, stars: 4, scale: 0.93 },
        { templateId: 'shadow_tank_dreadmaw', slot: 2, level: 36, stars: 4, scale: 0.93 },
        { templateId: 'water_striker_riptide', slot: 3, level: 37, stars: 4, scale: 0.93 },
        { templateId: 'water_support_coralia', slot: 4, level: 37, stars: 4, scale: 0.93 },
        { templateId: 'shadow_support_vespera', slot: 5, level: 36, stars: 4, scale: 0.93 },
      ],
    },

    // Nightmare Chapter 3: Verdant Storm Remix
    {
      id: 'N3-1', chapter: 3, chapterName: 'Verdant Storm (NM)', name: 'Venom Spire', isNightmare: true,
      recPower: 46000, relicMinRarity: RARITY.EPIC,
      rewards: { gold: 7100, xp: 5600, gems: 130 }, firstClearGems: 400,
      enemies: [
        { templateId: 'nature_tank_ironbark', slot: 0, level: 38, stars: 5, scale: 0.88 },
        { templateId: 'electric_tank_voltgolem', slot: 1, level: 38, stars: 5, scale: 0.88 },
        { templateId: 'nature_striker_thornmaw', slot: 3, level: 39, stars: 5, scale: 0.88 },
        { templateId: 'electric_striker_sparkwing', slot: 4, level: 39, stars: 5, scale: 0.88 },
        { templateId: 'nature_support_sylphbud', slot: 5, level: 38, stars: 5, scale: 0.88 },
      ],
    },
    {
      id: 'N3-2', chapter: 3, chapterName: 'Verdant Storm (NM)', name: 'Volt Canopy', isNightmare: true,
      recPower: 49500, relicMinRarity: RARITY.EPIC,
      rewards: { gold: 7700, xp: 6100, gems: 140 }, firstClearGems: 420,
      enemies: [
        { templateId: 'electric_tank_voltgolem', slot: 0, level: 40, stars: 5, scale: 0.86 },
        { templateId: 'nature_tank_ironbark', slot: 1, level: 40, stars: 5, scale: 0.86 },
        { templateId: 'light_tank_aegisoul', slot: 2, level: 40, stars: 5, scale: 0.86 },
        { templateId: 'electric_striker_sparkwing', slot: 3, level: 40, stars: 5, scale: 0.86 },
        { templateId: 'nature_striker_thornmaw', slot: 4, level: 40, stars: 5, scale: 0.86 },
        { templateId: 'electric_support_ampkit', slot: 5, level: 40, stars: 5, scale: 0.86 },
      ],
    },
    {
      id: 'N3-3', chapter: 3, chapterName: 'Verdant Storm (NM)', name: 'Cyclone Throne', isNightmare: true, isBoss: true,
      boss: {
        title: 'Apex Stormlord',
        passiveId: 'overcharge',
        passiveName: 'Storm Overcharge + Eclipse Dominion',
        passiveDesc: 'Dual Passive: Surges +30% ATK/+30% SPD/+40 Rage at ≤50% HP AND gains 22% Shield + Immunity every 3 turns.',
        passives: [
          { id: 'overcharge', name: 'Storm Overcharge', desc: 'At ≤50% HP, surges +30% ATK, +30% SPD & +40 Rage.' },
          { id: 'eclipse_dominion', name: 'Eclipse Dominion', desc: 'Every 3rd turn gains Shield & Immunity; enrages at ≤50% HP.' },
        ],
      },
      recPower: 52500, relicMinRarity: RARITY.EPIC, firstClearUniversalShards: 25,
      rewards: { gold: 8400, xp: 6700, gems: 170 }, firstClearGems: 650,
      enemies: [
        { templateId: 'electric_tank_voltgolem', slot: 0, level: 41, stars: 5, scale: 0.88 },
        { templateId: 'nature_tank_ironbark', slot: 1, level: 41, stars: 5, scale: 0.88 },
        { templateId: 'fire_tank_ignisaur', slot: 2, level: 41, stars: 5, scale: 0.88 },
        { templateId: 'electric_striker_sparkwing', slot: 3, level: 42, stars: 5, scale: 0.91, isBossUnit: true },
        { templateId: 'nature_striker_thornmaw', slot: 4, level: 41, stars: 5, scale: 0.88 },
        { templateId: 'nature_support_sylphbud', slot: 5, level: 41, stars: 5, scale: 0.88 },
      ],
    },

    // Nightmare Chapter 4: Eclipse Reliquary Remix
    {
      id: 'N4-1', chapter: 4, chapterName: 'Eclipse Reliquary (NM)', name: 'Dusk Citadel', isNightmare: true,
      recPower: 55000, relicMinRarity: RARITY.EPIC,
      rewards: { gold: 9000, xp: 7200, gems: 150 }, firstClearGems: 480,
      enemies: [
        { templateId: 'light_tank_aegisoul', slot: 0, level: 42, stars: 5, scale: 0.90 },
        { templateId: 'shadow_tank_dreadmaw', slot: 1, level: 42, stars: 5, scale: 0.90 },
        { templateId: 'fire_tank_ignisaur', slot: 2, level: 42, stars: 5, scale: 0.90 },
        { templateId: 'shadow_striker_nyxblade', slot: 3, level: 43, stars: 5, scale: 0.90 },
        { templateId: 'light_support_lumina', slot: 4, level: 42, stars: 5, scale: 0.90 },
        { templateId: 'shadow_support_vespera', slot: 5, level: 42, stars: 5, scale: 0.90 },
      ],
    },
    {
      id: 'N4-2', chapter: 4, chapterName: 'Eclipse Reliquary (NM)', name: 'Celestial Rift', isNightmare: true,
      recPower: 57000, relicMinRarity: RARITY.EPIC,
      rewards: { gold: 9800, xp: 7800, gems: 165 }, firstClearGems: 520,
      enemies: [
        { templateId: 'light_tank_aegisoul', slot: 0, level: 43, stars: 5, scale: 0.91 },
        { templateId: 'shadow_tank_dreadmaw', slot: 1, level: 43, stars: 5, scale: 0.91 },
        { templateId: 'water_tank_glacishell', slot: 2, level: 43, stars: 5, scale: 0.91 },
        { templateId: 'light_striker_solaris', slot: 3, level: 44, stars: 5, scale: 0.91 },
        { templateId: 'shadow_striker_nyxblade', slot: 4, level: 44, stars: 5, scale: 0.91 },
        { templateId: 'water_support_coralia', slot: 5, level: 43, stars: 5, scale: 0.91 },
      ],
    },
    {
      id: 'N4-3', chapter: 4, chapterName: 'Eclipse Reliquary (NM)', name: 'Throne of Eternity', isNightmare: true, isBoss: true,
      boss: {
        title: 'Eternal Sovereign',
        passiveId: 'eclipse_dominion',
        passiveName: 'Eclipse Dominion + Molten Enrage',
        passiveDesc: 'Dual Passive: Gains 22% Shield & Immunity every 3 turns AND double-enrages at ≤50% HP (+35% ATK & +25% SPD).',
        passives: [
          { id: 'eclipse_dominion', name: 'Eclipse Dominion', desc: 'Every 3rd turn gains Shield & Immunity; enrages at ≤50% HP.' },
          { id: 'molten_enrage', name: 'Molten Enrage', desc: 'At ≤50% HP, enrages for +35% ATK & +25% SPD (3t).' },
        ],
      },
      recPower: 60000, relicMinRarity: RARITY.MYTHIC, firstClearUniversalShards: 35,
      rewards: { gold: 12000, xp: 9500, gems: 220 }, firstClearGems: 1200,
      enemies: [
        { templateId: 'fire_tank_ignisaur', slot: 0, level: 44, stars: 5, scale: 0.92 },
        { templateId: 'light_tank_aegisoul', slot: 1, level: 44, stars: 5, scale: 0.92 },
        { templateId: 'shadow_tank_dreadmaw', slot: 2, level: 44, stars: 5, scale: 0.92 },
        { templateId: 'light_striker_solaris', slot: 3, level: 45, stars: 5, scale: 0.94 },
        { templateId: 'shadow_striker_nyxblade', slot: 4, level: 45, stars: 5, scale: 0.96, isBossUnit: true },
        { templateId: 'water_support_coralia', slot: 5, level: 44, stars: 5, scale: 0.92 },
      ],
    },

    // Nightmare Chapter 5: Sovereign Citadel Remix
    {
      id: 'N5-1', chapter: 5, chapterName: 'Sovereign Citadel (NM)', name: 'Bastion of Controllers', isNightmare: true,
      recPower: 64000, relicMinRarity: RARITY.EPIC,
      rewards: { gold: 13000, xp: 10200, gems: 230 }, firstClearGems: 620,
      enemies: [
        { templateId: 'nature_controller_briarheart', slot: 0, level: 46, stars: 5, scale: 0.91 },
        { templateId: 'water_controller_frostveil', slot: 1, level: 46, stars: 5, scale: 0.91 },
        { templateId: 'electric_controller_voltpulse', slot: 2, level: 46, stars: 5, scale: 0.91 },
        { templateId: 'fire_controller_cinderhex', slot: 3, level: 47, stars: 5, scale: 0.92 },
        { templateId: 'light_controller_solstride', slot: 4, level: 46, stars: 5, scale: 0.91 },
        { templateId: 'shadow_controller_umbravex', slot: 5, level: 47, stars: 5, scale: 0.92 },
      ],
    },
    {
      id: 'N5-2', chapter: 5, chapterName: 'Sovereign Citadel (NM)', name: 'Hall of Echoes', isNightmare: true,
      recPower: 68000, relicMinRarity: RARITY.EPIC,
      rewards: { gold: 14200, xp: 11200, gems: 250 }, firstClearGems: 680,
      enemies: [
        { templateId: 'nature_tank_sylvaroth', slot: 0, level: 48, stars: 5, scale: 0.92 },
        { templateId: 'water_controller_thalassor', slot: 1, level: 48, stars: 5, scale: 0.92 },
        { templateId: 'fire_controller_cinderhex', slot: 2, level: 48, stars: 5, scale: 0.92 },
        { templateId: 'shadow_striker_noctyss', slot: 3, level: 49, stars: 5, scale: 0.93 },
        { templateId: 'light_controller_solstride', slot: 4, level: 48, stars: 5, scale: 0.92 },
        { templateId: 'light_support_seraphael', slot: 5, level: 48, stars: 5, scale: 0.92 },
      ],
    },
    {
      id: 'N5-3', chapter: 5, chapterName: 'Sovereign Citadel (NM)', name: 'Apex Ascendant', isNightmare: true, isBoss: true,
      boss: {
        title: 'Apex Ascendant',
        passiveId: 'overcharge',
        passiveName: 'Storm Overcharge + Eclipse Dominion',
        passiveDesc: 'Dual Passive: Surges +30% ATK/+30% SPD/+40 Rage at ≤50% HP AND gains 22% Shield & Immunity every 3 turns.',
        passives: [
          { id: 'overcharge', name: 'Storm Overcharge', desc: 'At ≤50% HP, surges +30% ATK, +30% SPD & +40 Rage.' },
          { id: 'eclipse_dominion', name: 'Eclipse Dominion', desc: 'Every 3rd turn gains Shield & Immunity; enrages at ≤50% HP.' },
        ],
      },
      recPower: 72000, relicMinRarity: RARITY.MYTHIC, firstClearUniversalShards: 45,
      rewards: { gold: 16500, xp: 13000, gems: 300 }, firstClearGems: 1500,
      enemies: [
        { templateId: 'nature_tank_sylvaroth', slot: 0, level: 49, stars: 5, scale: 0.93 },
        { templateId: 'water_controller_thalassor', slot: 1, level: 49, stars: 5, scale: 0.93 },
        { templateId: 'fire_striker_ashreaper', slot: 2, level: 49, stars: 5, scale: 0.93 },
        { templateId: 'electric_controller_voltchimera', slot: 3, level: 50, stars: 5, scale: 0.96, isBossUnit: true },
        { templateId: 'shadow_striker_noctyss', slot: 4, level: 50, stars: 5, scale: 0.94 },
        { templateId: 'light_support_seraphael', slot: 5, level: 49, stars: 5, scale: 0.93 },
      ],
    },
  ]);

  // ========================================================================
  // MILESTONE 9: FEATURED RATE-UP APEX BANNER & ENDLESS MIRROR SPIRE (F16+)
  // ========================================================================

  const APEX_BANNER_ROSTER = Object.freeze([
    Object.freeze({
      id: 'fire_striker_ashreaper',
      weekSlot: 1,
      tagline: 'Reset Executioner • Extra Turn on Ult KO',
      accentClass: 'from-[#3a1216] via-[#21132e] to-[#0d1022] border-orange-400/60',
      badgeClass: 'bg-orange-500/25 border-orange-400/60 text-orange-200',
      interruptBadge: '🔥 EXTRA TURN',
    }),
    Object.freeze({
      id: 'electric_controller_voltchimera',
      weekSlot: 2,
      tagline: 'Follow-Up Conduit • Assists on Ally Ultimates',
      accentClass: 'from-[#101c42] via-[#1c173d] to-[#0c1022] border-cyan-400/60',
      badgeClass: 'bg-cyan-500/25 border-cyan-400/60 text-cyan-200',
      interruptBadge: '⚡ ASSIST STRIKE',
    }),
    Object.freeze({
      id: 'light_support_seraphael',
      weekSlot: 3,
      tagline: 'Rebirth Guardian • Auto-Revives 1st Fallen Ally',
      accentClass: 'from-[#322410] via-[#1e1836] to-[#0d1022] border-amber-300/65',
      badgeClass: 'bg-amber-500/25 border-amber-300/65 text-amber-100',
      interruptBadge: '☀️ AUTO-REVIVE',
    }),
    Object.freeze({
      id: 'nature_tank_sylvaroth',
      weekSlot: 4,
      tagline: 'Rooted Bastion • Intercepts with Taunt & Shield',
      accentClass: 'from-[#0d2b1f] via-[#152420] to-[#0b1210] border-emerald-400/60',
      badgeClass: 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200',
      interruptBadge: '🌿 BASTION GUARD',
    }),
    Object.freeze({
      id: 'water_controller_thalassor',
      weekSlot: 5,
      tagline: 'Riptide Surge • Punishes Enemy Ults with Strip & Slow',
      accentClass: 'from-[#0a2338] via-[#111e33] to-[#0a1018] border-sky-400/60',
      badgeClass: 'bg-sky-500/25 border-sky-400/60 text-sky-200',
      interruptBadge: '💧 RIPTIDE SURGE',
    }),
    Object.freeze({
      id: 'shadow_striker_noctyss',
      weekSlot: 6,
      tagline: 'Phantom Ambush • Strikes Debuffed Foes & Detonates DoTs',
      accentClass: 'from-[#28103a] via-[#1b1128] to-[#0e0b14] border-purple-400/60',
      badgeClass: 'bg-purple-500/25 border-purple-400/60 text-purple-200',
      interruptBadge: '🌙 PHANTOM AMBUSH',
    }),
  ]);

  function getFeaturedApexForWeek(weekKey, overrideId = null) {
    if (overrideId) {
      const match = APEX_BANNER_ROSTER.find((a) => a.id === overrideId);
      if (match) return match;
    }
    const raw = String(weekKey || '2026-W01');
    const parts = raw.split('-W');
    const yearNum = Number(parts[0]) || 2026;
    const weekNum = Number(parts[1]) || 1;
    const idx = Math.abs(yearNum * 53 + weekNum) % APEX_BANNER_ROSTER.length;
    return APEX_BANNER_ROSTER[idx] || APEX_BANNER_ROSTER[0];
  }

  const ENDLESS_MIRROR_TEMPLATES = Object.freeze([
    Object.freeze({
      id: 'endless_inferno_detonate',
      name: 'Inferno Mirror',
      tag: 'Burn & Execution',
      chapter: 1,
      weatherId: 'volcanic_heat',
      bossTitle: 'Mirror Ash Sovereign',
      bossPassive: { id: 'molten_enrage', name: 'Molten Enrage', desc: 'At ≤50% HP, enrages for +35% ATK & +25% SPD (3t).' },
      slots: Object.freeze([
        { templateId: 'fire_tank_ignisaur', slot: 0 },
        { templateId: 'nature_controller_briarheart', slot: 1 },
        { templateId: 'fire_controller_cinderhex', slot: 3 },
        { templateId: 'fire_striker_ashreaper', slot: 4, bossSlot: true },
        { templateId: 'fire_striker_pyrolynx', slot: 2 },
        { templateId: 'fire_support_emberling', slot: 5 },
      ]),
    }),
    Object.freeze({
      id: 'endless_tidal_purge',
      name: 'Glacial Mirror',
      tag: 'Strip & Sustain',
      chapter: 2,
      weatherId: 'abyssal_tide',
      bossTitle: 'Mirror Abyssal Warden',
      bossPassive: { id: 'tidal_aegis', name: 'Tidal Aegis', desc: 'Every 3rd turn gains 22% Max HP Shield & 1-turn Immunity.' },
      slots: Object.freeze([
        { templateId: 'water_tank_glacishell', slot: 0, bossSlot: true },
        { templateId: 'light_tank_aegisoul', slot: 1 },
        { templateId: 'water_controller_frostveil', slot: 2 },
        { templateId: 'water_striker_riptide', slot: 3 },
        { templateId: 'water_support_coralia', slot: 4 },
        { templateId: 'light_support_seraphael', slot: 5 },
      ]),
    }),
    Object.freeze({
      id: 'endless_tempest_assist',
      name: 'Tempest Mirror',
      tag: 'Assist & Shock',
      chapter: 3,
      weatherId: 'static_storm',
      bossTitle: 'Mirror Storm Chimera',
      bossPassive: { id: 'overcharge', name: 'Storm Overcharge', desc: 'At ≤50% HP, surges +30% ATK, +30% SPD & +40 Rage.' },
      slots: Object.freeze([
        { templateId: 'electric_tank_voltgolem', slot: 0 },
        { templateId: 'nature_tank_ironbark', slot: 1 },
        { templateId: 'electric_controller_voltpulse', slot: 2 },
        { templateId: 'electric_controller_voltchimera', slot: 3, bossSlot: true },
        { templateId: 'electric_striker_sparkwing', slot: 4 },
        { templateId: 'light_controller_solstride', slot: 5 },
      ]),
    }),
    Object.freeze({
      id: 'endless_eclipse_blight',
      name: 'Eclipse Mirror',
      tag: 'Heal Block & Burst',
      chapter: 4,
      weatherId: 'eclipse_veil',
      bossTitle: 'Mirror Eclipse Oracle',
      bossPassive: { id: 'eclipse_dominion', name: 'Eclipse Dominion', desc: 'Every 3rd turn gains Shield & Immunity; enrages at ≤50% HP.' },
      slots: Object.freeze([
        { templateId: 'shadow_tank_dreadmaw', slot: 0 },
        { templateId: 'light_tank_aegisoul', slot: 1 },
        { templateId: 'shadow_controller_umbravex', slot: 3, bossSlot: true },
        { templateId: 'shadow_striker_nyxblade', slot: 4 },
        { templateId: 'shadow_support_vespera', slot: 2 },
        { templateId: 'light_support_lumina', slot: 5 },
      ]),
    }),
    Object.freeze({
      id: 'endless_radiant_rebirth',
      name: 'Celestial Mirror',
      tag: 'Rebirth & Tempo',
      chapter: 4,
      weatherId: 'eclipse_veil',
      bossTitle: 'Mirror Dawn Archon',
      bossPassive: { id: 'eclipse_dominion', name: 'Eclipse Dominion', desc: 'Every 3rd turn gains Shield & Immunity; enrages at ≤50% HP.' },
      slots: Object.freeze([
        { templateId: 'light_tank_aegisoul', slot: 0 },
        { templateId: 'nature_controller_briarheart', slot: 1 },
        { templateId: 'light_striker_solaris', slot: 3, bossSlot: true },
        { templateId: 'light_controller_solstride', slot: 4 },
        { templateId: 'light_support_seraphael', slot: 5 },
        { templateId: 'water_controller_frostveil', slot: 2 },
      ]),
    }),
    Object.freeze({
      id: 'endless_apex_triad',
      name: 'Sovereign Mirror',
      tag: 'Apex Interrupt Triad',
      chapter: 3,
      weatherId: 'static_storm',
      bossTitle: 'Mirror Apex Triad',
      bossPassive: { id: 'overcharge', name: 'Storm Overcharge', desc: 'At ≤50% HP, surges +30% ATK, +30% SPD & +40 Rage.' },
      slots: Object.freeze([
        { templateId: 'fire_tank_ignisaur', slot: 0 },
        { templateId: 'water_tank_glacishell', slot: 1 },
        { templateId: 'shadow_controller_umbravex', slot: 2 },
        { templateId: 'fire_striker_ashreaper', slot: 3, bossSlot: true },
        { templateId: 'electric_controller_voltchimera', slot: 4 },
        { templateId: 'light_support_seraphael', slot: 5 },
      ]),
    }),
  ]);

  function generateEndlessSpireFloor(floorNum, top6SquadPower = 26000, weekKey = '2026-W01') {
    const f = Math.max(16, Math.floor(Number(floorNum) || 16));
    const offset = f - 16;
    const weekHash = String(weekKey || '2026-W01')
      .split('')
      .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    const tpl = ENDLESS_MIRROR_TEMPLATES[(offset + weekHash) % ENDLESS_MIRROR_TEMPLATES.length];
    const isBoss = f % 5 === 0;
    const basePower = Math.max(24000, Number(top6SquadPower) || 26000);
    // Dynamic scaling formula: Top-6 Power * (0.95 + 0.06 * (floor - 16))
    const targetPower = Math.round(basePower * (0.95 + 0.06 * offset));

    // Estimate raw base power of the 6-unit template at Lv.1 1★
    const CREATURE_MAP_REF = NS.Data?.CREATURE_MAP || {};
    const STAR_REF = NS.Data?.STAR_MULTIPLIERS || {};
    const stars = Math.min(5, 3 + Math.floor(offset / 4));
    const level = Math.min(50, 26 + offset * 2);
    const levelMult = 1 + (level - 1) * 0.08;
    const starMult = STAR_REF[stars]?.statMult ?? 1.0;

    let rawSquadPower = 0;
    for (const s of tpl.slots) {
      const c = CREATURE_MAP_REF[s.templateId];
      if (!c) continue;
      const mult = levelMult * starMult;
      const hp = c.baseStats.hp * mult;
      const atk = c.baseStats.atk * mult;
      const def = c.baseStats.def * mult;
      const spd = c.baseStats.spd * (1 + (stars - 1) * 0.04);
      const cf = 1 + c.baseStats.critRate * Math.max(0, c.baseStats.critDmg - 1);
      rawSquadPower += hp * 0.19 + atk * cf * 2.75 + def * 1.65 + spd * 1.4;
    }

    const scale = Math.max(0.45, Math.min(2.2, Number((targetPower / Math.max(1, rawSquadPower)).toFixed(3))));
    const enemies = tpl.slots.map((s) => ({
      templateId: s.templateId,
      slot: s.slot,
      level,
      stars,
      scale: isBoss && s.bossSlot ? Number((scale * 1.06).toFixed(3)) : scale,
      isBossUnit: Boolean(isBoss && s.bossSlot),
    }));

    return {
      floor: f,
      isEndless: true,
      isBoss,
      name: `${tpl.name} ${offset + 1}`,
      archetypeTag: tpl.tag,
      chapter: tpl.chapter,
      weatherId: tpl.weatherId,
      recPower: targetPower,
      boss: isBoss
        ? {
            title: tpl.bossTitle,
            passiveId: tpl.bossPassive.id,
            passiveName: tpl.bossPassive.name,
            passiveDesc: tpl.bossPassive.desc,
          }
        : null,
      rewards: {
        gold: 2800 + offset * 250,
        xp: 2100 + offset * 180,
        gems: isBoss ? 120 : 40,
        universalShards: 6 + Math.floor(offset / 2) * 2 + (isBoss ? 6 : 0),
        relicMinRarity: isBoss ? (f >= 25 ? RARITY.MYTHIC : RARITY.EPIC) : null,
      },
      enemies,
    };
  }

  // ========================================================================
  // ANIMATED CAMPAIGN REALM MAP, CHAPTER STAR CHESTS, STORY BEATS & DUO PACTS
  // ========================================================================

  const CAMPAIGN_MAP_CHAPTERS = Object.freeze({
    1: Object.freeze({
      chapter: 1,
      name: 'Ashen Caldera',
      tagline: 'Scorched ash-wastes beneath a sky of tarnished brass.',
      backdrop: 'assets/backdrops/chapter_1.webp',
      particleTheme: 'ember',
      accent: '#fb923c',
      glow: 'rgba(249, 115, 22, 0.55)',
      nodes: Object.freeze([
        Object.freeze({ x: 19, y: 62 }),
        Object.freeze({ x: 50, y: 44 }),
        Object.freeze({ x: 81, y: 54 }),
      ]),
    }),
    2: Object.freeze({
      chapter: 2,
      name: 'Abyssal Trench',
      tagline: 'Sunken vaults guarded by tidal leviathans and ancient wards.',
      backdrop: 'assets/backdrops/chapter_2.webp',
      particleTheme: 'abyss',
      accent: '#38bdf8',
      glow: 'rgba(56, 189, 248, 0.55)',
      nodes: Object.freeze([
        Object.freeze({ x: 19, y: 40 }),
        Object.freeze({ x: 50, y: 64 }),
        Object.freeze({ x: 81, y: 44 }),
      ]),
    }),
    3: Object.freeze({
      chapter: 3,
      name: 'Verdant Storm',
      tagline: 'Sky-canopy citadels crackling with living lightning.',
      backdrop: 'assets/backdrops/chapter_3.webp',
      particleTheme: 'storm',
      accent: '#facc15',
      glow: 'rgba(250, 204, 21, 0.52)',
      nodes: Object.freeze([
        Object.freeze({ x: 19, y: 60 }),
        Object.freeze({ x: 50, y: 43 }),
        Object.freeze({ x: 81, y: 54 }),
      ]),
    }),
    4: Object.freeze({
      chapter: 4,
      name: 'Eclipse Reliquary',
      tagline: 'The astral spire where Light and Shadow converge.',
      backdrop: 'assets/backdrops/chapter_4.webp',
      particleTheme: 'eclipse',
      accent: '#c084fc',
      glow: 'rgba(192, 132, 252, 0.58)',
      nodes: Object.freeze([
        Object.freeze({ x: 19, y: 44 }),
        Object.freeze({ x: 50, y: 62 }),
        Object.freeze({ x: 81, y: 38 }),
      ]),
    }),
    5: Object.freeze({
      chapter: 5,
      name: 'Sovereign Citadel',
      tagline: 'Gilded sky-coliseum housing the Reliquary\'s prized Apex specimens.',
      backdrop: 'assets/backdrops/realm_tempest_citadel.webp',
      particleTheme: 'citadel',
      accent: '#f2cf7e',
      glow: 'rgba(242, 207, 126, 0.62)',
      nodes: Object.freeze([
        Object.freeze({ x: 19, y: 52 }),
        Object.freeze({ x: 50, y: 38 }),
        Object.freeze({ x: 81, y: 48 }),
      ]),
    }),
  });

  const CHAPTER_STAR_CHESTS = Object.freeze({
    normal: Object.freeze({
      1: Object.freeze([
        Object.freeze({ threshold: 3, label: '3★', icon: '🎁', gold: 900, xp: 600 }),
        Object.freeze({ threshold: 6, label: '6★', icon: '💠', gold: 1200, relicMinRarity: RARITY.EPIC }),
        Object.freeze({ threshold: 9, label: '9★', icon: '👑', gems: 250, universalShards: 12 }),
      ]),
      2: Object.freeze([
        Object.freeze({ threshold: 3, label: '3★', icon: '🎁', gold: 1600, xp: 1100 }),
        Object.freeze({ threshold: 6, label: '6★', icon: '💠', gold: 2000, relicMinRarity: RARITY.EPIC }),
        Object.freeze({ threshold: 9, label: '9★', icon: '👑', gems: 320, universalShards: 16 }),
      ]),
      3: Object.freeze([
        Object.freeze({ threshold: 3, label: '3★', icon: '🎁', gold: 2600, xp: 1900 }),
        Object.freeze({ threshold: 6, label: '6★', icon: '💠', gold: 3200, relicMinRarity: RARITY.EPIC }),
        Object.freeze({ threshold: 9, label: '9★', icon: '👑', gems: 420, universalShards: 20 }),
      ]),
      4: Object.freeze([
        Object.freeze({ threshold: 3, label: '3★', icon: '🎁', gold: 3800, xp: 2800 }),
        Object.freeze({ threshold: 6, label: '6★', icon: '💠', gold: 4500, relicMinRarity: RARITY.MYTHIC }),
        Object.freeze({ threshold: 9, label: '9★', icon: '👑', gems: 600, universalShards: 30 }),
      ]),
      5: Object.freeze([
        Object.freeze({ threshold: 3, label: '3★', icon: '🎁', gold: 5200, xp: 3800 }),
        Object.freeze({ threshold: 6, label: '6★', icon: '💠', gold: 6200, relicMinRarity: RARITY.MYTHIC }),
        Object.freeze({ threshold: 9, label: '9★', icon: '👑', gems: 800, universalShards: 40 }),
      ]),
    }),
    nightmare: Object.freeze({
      1: Object.freeze([
        Object.freeze({ threshold: 3, label: '3★', icon: '🔥', gold: 4200, xp: 3000 }),
        Object.freeze({ threshold: 6, label: '6★', icon: '💠', gold: 5000, relicMinRarity: RARITY.EPIC }),
        Object.freeze({ threshold: 9, label: '9★', icon: '👑', gems: 400, universalShards: 22 }),
      ]),
      2: Object.freeze([
        Object.freeze({ threshold: 3, label: '3★', icon: '🔥', gold: 5200, xp: 3800 }),
        Object.freeze({ threshold: 6, label: '6★', icon: '💠', gold: 6000, relicMinRarity: RARITY.MYTHIC }),
        Object.freeze({ threshold: 9, label: '9★', icon: '👑', gems: 500, universalShards: 26 }),
      ]),
      3: Object.freeze([
        Object.freeze({ threshold: 3, label: '3★', icon: '🔥', gold: 6400, xp: 4600 }),
        Object.freeze({ threshold: 6, label: '6★', icon: '💠', gold: 7400, relicMinRarity: RARITY.MYTHIC }),
        Object.freeze({ threshold: 9, label: '9★', icon: '👑', gems: 600, universalShards: 32 }),
      ]),
      4: Object.freeze([
        Object.freeze({ threshold: 3, label: '3★', icon: '🔥', gold: 8000, xp: 5800 }),
        Object.freeze({ threshold: 6, label: '6★', icon: '💠', gold: 9000, relicMinRarity: RARITY.MYTHIC }),
        Object.freeze({ threshold: 9, label: '9★', icon: '👑', gems: 850, universalShards: 45 }),
      ]),
      5: Object.freeze([
        Object.freeze({ threshold: 3, label: '3★', icon: '🔥', gold: 10000, xp: 7500 }),
        Object.freeze({ threshold: 6, label: '6★', icon: '💠', gold: 11500, relicMinRarity: RARITY.MYTHIC }),
        Object.freeze({ threshold: 9, label: '9★', icon: '👑', gems: 1100, universalShards: 60 }),
      ]),
    }),
  });

  const CAMPAIGN_STORY_BEATS = Object.freeze({
    '1-1': Object.freeze({
      chapter: 1,
      title: 'Waking Under Brass Skies',
      beats: Object.freeze([
        Object.freeze({
          speakerId: 'fire_striker_pyrolynx',
          speakerName: 'Pyrolynx',
          speakerTitle: 'Cinder Fang',
          side: 'left',
          mood: 'ally',
          line: 'My hunting grounds are gone—just ash-stone under a sky of tarnished brass. The air is splitting open ahead, and whatever\'s crawling out smells like blood.',
        }),
        Object.freeze({
          speakerId: 'nature_tank_ironbark',
          speakerName: 'Ironbark',
          speakerTitle: 'Ancient Sentinel',
          side: 'left',
          mood: 'ally',
          line: 'Save your questions until we\'re still breathing, cat. Hold behind my roots—tear through them or get ground to splinters.',
        }),
      ]),
    }),
    '1-3': Object.freeze({
      chapter: 1,
      title: 'The Molten Throne',
      beats: Object.freeze([
        Object.freeze({
          speakerId: 'fire_tank_ignisaur',
          speakerName: 'Ignisaur',
          speakerTitle: 'Molten Bastion',
          side: 'right',
          mood: 'boss',
          line: 'I don\'t know what dragged me out of the deep vents, and I don\'t care. This scorched ridge is mine now, and every stranger climbing it burns.',
        }),
        Object.freeze({
          speakerId: 'fire_striker_pyrolynx',
          speakerName: 'Pyrolynx',
          speakerTitle: 'Cinder Fang',
          side: 'left',
          mood: 'ally',
          line: 'Big fossil\'s trapped here same as us, and he\'s blocking the only ridge out of this furnace. Break his footing and take the pass.',
        }),
      ]),
    }),
    '2-1': Object.freeze({
      chapter: 2,
      title: 'Clockwork Tides',
      beats: Object.freeze([
        Object.freeze({
          speakerId: 'light_support_lumina',
          speakerName: 'Lumina',
          speakerTitle: 'Starlight Oracle',
          side: 'left',
          mood: 'ally',
          line: 'One ridge past the ash and the air flipped straight to crushing sea-salt on a clock. Look closer—those hunters still wear the claw-marks we carved into them an hour ago.',
        }),
        Object.freeze({
          speakerId: 'water_striker_riptide',
          speakerName: 'Riptide',
          speakerTitle: 'Razor Current',
          side: 'right',
          mood: 'boss',
          line: 'I drowned with ash in my gills an hour ago and woke up cold in this trench. If killing you is what stops the loop, I\'ll take your throats first.',
        }),
      ]),
    }),
    '2-3': Object.freeze({
      chapter: 2,
      title: 'The Frozen Vault',
      beats: Object.freeze([
        Object.freeze({
          speakerId: 'water_tank_glacishell',
          speakerName: 'Glacishell',
          speakerTitle: 'Abyssal Bulwark',
          side: 'right',
          mood: 'boss',
          line: 'Three times the tide has dragged me back to guard this same stone arch. Crack my shell if you must—the waters will only stitch me whole before the next turn of the brass sky.',
        }),
        Object.freeze({
          speakerId: 'electric_controller_voltpulse',
          speakerName: 'Voltpulse',
          speakerTitle: 'Aegis Breaker',
          side: 'left',
          mood: 'ally',
          line: 'Something\'s resetting these trenches like clockwork, and it hates anyone peeking past the gate. Stand back—I\'m splitting that frost-plate open.',
        }),
      ]),
    }),
    '3-1': Object.freeze({
      chapter: 3,
      title: 'Bones of Extinct Ages',
      beats: Object.freeze([
        Object.freeze({
          speakerId: 'nature_support_sylphbud',
          speakerName: 'Sylphbud',
          speakerTitle: 'Spore Weaver',
          side: 'left',
          mood: 'ally',
          line: 'These roots are tangled around bronze fangs, sunken crowns, and fossil horns from ages that never shared a sky. None of us belong to the same century.',
        }),
        Object.freeze({
          speakerId: 'nature_striker_thornmaw',
          speakerName: 'Thornmaw',
          speakerTitle: 'Venom Stalker',
          side: 'right',
          mood: 'boss',
          line: 'Took you long enough to smell the glass, little sprout. This isn\'t a jungle—it\'s a trophy case, and only the sharpest fangs stay on the shelf.',
        }),
      ]),
    }),
    '3-3': Object.freeze({
      chapter: 3,
      title: 'Glass Above the Storm',
      beats: Object.freeze([
        Object.freeze({
          speakerId: 'electric_striker_sparkwing',
          speakerName: 'Sparkwing',
          speakerTitle: 'Thunder Talon',
          side: 'right',
          mood: 'boss',
          line: 'I climbed straight past the thunderheads until my beak slammed into cold, seamless glass. If we\'re caged up here to bleed, I\'d rather be the one holding the sky.',
        }),
        Object.freeze({
          speakerId: 'light_support_lumina',
          speakerName: 'Lumina',
          speakerTitle: 'Starlight Oracle',
          side: 'left',
          mood: 'ally',
          line: 'A display vault built to pit extinct kings against each other in endless sport. Clip her wings—the seal beyond this storm is the only seam we haven\'t tested.',
        }),
      ]),
    }),
    '4-1': Object.freeze({
      chapter: 4,
      title: 'Keepers of the Seal',
      beats: Object.freeze([
        Object.freeze({
          speakerId: 'shadow_support_vespera',
          speakerName: 'Vespera',
          speakerTitle: 'Hex Weaver',
          side: 'right',
          mood: 'boss',
          line: 'Turn back while you still remember what a real horizon looked like. Every scar on my wings came from clawing past this arch.',
        }),
        Object.freeze({
          speakerId: 'light_striker_solaris',
          speakerName: 'Solaris',
          speakerTitle: 'Dawnblade',
          side: 'left',
          mood: 'ally',
          line: 'If something caged us beneath this glass, it waits on the far side of your seal. I would rather burn at its throat than spend eternity in a jar.',
        }),
      ]),
    }),
    '4-3': Object.freeze({
      chapter: 4,
      title: 'No Way Out',
      beats: Object.freeze([
        Object.freeze({
          speakerId: 'shadow_striker_nyxblade',
          speakerName: 'Nyxblade',
          speakerTitle: 'Phantom Reaper',
          side: 'right',
          mood: 'boss',
          line: 'We broke this seal twice before your pack ever woke up, radiant fool. There is no exit behind it—only a grander coliseum floating above the dark.',
        }),
        Object.freeze({
          speakerId: 'light_striker_solaris',
          speakerName: 'Solaris',
          speakerTitle: 'Dawnblade',
          side: 'left',
          mood: 'ally',
          line: 'Then we climb into that grander coliseum. Every cage has a latch, and we\'re tearing this one off its hinges.',
        }),
      ]),
    }),
    '5-1': Object.freeze({
      chapter: 5,
      title: 'The Sky-Vault',
      beats: Object.freeze([
        Object.freeze({
          speakerId: 'light_support_seraphael',
          speakerName: 'Seraphael',
          speakerTitle: 'Dawn Seraph',
          side: 'left',
          mood: 'ally',
          line: 'These gilded pillars were never built to house a god. Look at the frost-forged shackles bolted into the stonework—they were cast to display giants.',
        }),
        Object.freeze({
          speakerId: 'water_controller_frostveil',
          speakerName: 'Frostveil',
          speakerTitle: 'Glacial Arbiter',
          side: 'right',
          mood: 'boss',
          line: 'We were plucked from dead eras before your kind even had a name. Cross this floor only if you can bear what sits in the throne room.',
        }),
      ]),
    }),
    '5-3': Object.freeze({
      chapter: 5,
      title: 'Throne of the Apex',
      beats: Object.freeze([
        Object.freeze({
          speakerId: 'electric_controller_voltchimera',
          speakerName: 'Voltchimera',
          speakerTitle: 'Storm Conduit',
          side: 'right',
          mood: 'boss',
          line: 'You tore through four realms expecting a jailer, didn\'t you? Look at the storm-chains welded to my ribs—I\'m just the prized trophy they saved for last!',
        }),
        Object.freeze({
          speakerId: 'light_support_seraphael',
          speakerName: 'Seraphael',
          speakerTitle: 'Dawn Seraph',
          side: 'left',
          mood: 'ally',
          line: 'Another sovereign crowned to bleed for unseen eyes. Bring it down cleanly, or the vault will leave us all in chains.',
        }),
      ]),
    }),
    '5-3-finale': Object.freeze({
      chapter: 5,
      postVictory: true,
      badgeLabel: 'Stage 5-3 • Aftermath',
      completeLabel: '✓ Continue',
      title: 'Cracks in the Glass',
      beats: Object.freeze([
        Object.freeze({
          speakerId: 'electric_controller_voltchimera',
          speakerName: 'Voltchimera',
          speakerTitle: 'Storm Conduit',
          side: 'right',
          mood: 'boss',
          line: 'Heh... look up. You finally gave them a fight worth leaning in for.',
        }),
        Object.freeze({
          speakerId: 'light_support_seraphael',
          speakerName: 'Seraphael',
          speakerTitle: 'Dawn Seraph',
          side: 'left',
          mood: 'ally',
          cueElement: 'void',
          line: 'The brass sky is cracking like thin glass. Something vast is peering down through the rift... and it\'s smiling.',
        }),
        Object.freeze({
          speakerId: 'fire_striker_pyrolynx',
          speakerName: 'Pyrolynx',
          speakerTitle: 'Cinder Fang',
          side: 'left',
          mood: 'ally',
          line: 'Let it grin. The floor\'s already folding back into darker, crueler halls—bare your fangs, because the real hunt just started.',
        }),
      ]),
    }),
  });

  const DUO_PACTS = Object.freeze([
    Object.freeze({
      id: 'pact_pyre_resonance',
      name: 'Pyre Resonance',
      icon: '🔥',
      element: 'fire',
      members: Object.freeze(['fire_striker_pyrolynx', 'fire_controller_cinderhex']),
      short: '+18% Burn & Detonate DMG',
      description: 'Deploying Pyrolynx & Cinderhex together amplifies all squad Burn ticks and Pyre Detonations by +18%.',
      effect: Object.freeze({ burnDmgPct: 0.18, detonateDmgPct: 0.18 }),
    }),
    Object.freeze({
      id: 'pact_tidal_bulwark',
      name: 'Tidal Bulwark',
      icon: '🌊',
      element: 'water',
      members: Object.freeze(['water_tank_glacishell', 'water_support_coralia']),
      short: 'Start Battle +10% HP Shield',
      description: 'Deploying Glacishell & Coralia together wraps the entire squad in a 10% Max HP Shield (2 turns) at battle start.',
      effect: Object.freeze({ startShieldPct: 0.10 }),
    }),
    Object.freeze({
      id: 'pact_briar_bastion',
      name: 'Briar Bastion',
      icon: '🌿',
      element: 'nature',
      members: Object.freeze(['nature_tank_ironbark', 'nature_controller_briarheart']),
      short: '+25% Thorns/Counter • +8% DEF',
      description: 'Deploying Ironbark & Briarheart together boosts both guardians\' DEF by +8% and empowers squad Thorns & Counter hits by +25%.',
      effect: Object.freeze({ memberDefPct: 0.08, counterThornsPct: 0.25 }),
    }),
    Object.freeze({
      id: 'pact_storm_circuit',
      name: 'Storm Circuit',
      icon: '⚡',
      element: 'electric',
      members: Object.freeze(['electric_striker_sparkwing', 'electric_controller_voltpulse']),
      short: 'Duo +10% SPD & +10% CRIT',
      description: 'Deploying Sparkwing & Voltpulse together supercharges both with +10% SPD and +10% Crit Rate.',
      effect: Object.freeze({ memberSpdPct: 0.10, memberCritRate: 0.10 }),
    }),
    Object.freeze({
      id: 'pact_sanctuary_oath',
      name: 'Sanctuary Oath',
      icon: '☀️',
      element: 'light',
      members: Object.freeze(['light_tank_aegisoul', 'light_support_lumina']),
      short: '+15% Healing • Front +10% DEF',
      description: 'Deploying Aegisoul & Lumina together increases squad Healing by +15% and grants Front Row allies +10% DEF.',
      effect: Object.freeze({ healBoostPct: 0.15, frontDefPct: 0.10 }),
    }),
    Object.freeze({
      id: 'pact_eclipse_stalkers',
      name: 'Eclipse Stalkers',
      icon: '🌙',
      element: 'shadow',
      members: Object.freeze(['shadow_striker_nyxblade', 'shadow_controller_umbravex']),
      short: 'Duo +15% DMG vs Debuffed',
      description: 'Deploying Nyxblade & Umbravex together causes both to deal +15% bonus damage against debuffed enemies.',
      effect: Object.freeze({ memberVsDebuffedPct: 0.15 }),
    }),
    // ===================== 6 WAVE 3 APEX MENTOR PACTS (MILESTONE 21) =====================
    Object.freeze({
      id: 'pact_cinder_execution',
      name: 'Cinder Execution',
      icon: '🔥',
      element: 'fire',
      isApexPact: true,
      members: Object.freeze(['fire_striker_ashreaper', 'fire_tank_ignisaur']),
      short: 'Duo +15% Execute • Ashreaper +10% CDMG',
      description: 'Deploying Ashreaper & Ignisaur together grants both +15% DMG vs foes below 60% HP and boosts Ashreaper\'s Crit DMG by +10%.',
      effect: Object.freeze({
        memberExecutePct: 0.15,
        memberExecuteThreshold: 0.60,
        specificBonuses: Object.freeze({
          fire_striker_ashreaper: Object.freeze({ critDmg: 0.10 }),
        }),
      }),
    }),
    Object.freeze({
      id: 'pact_tempest_relay',
      name: 'Tempest Relay',
      icon: '⚡',
      element: 'electric',
      isApexPact: true,
      members: Object.freeze(['electric_controller_voltchimera', 'electric_support_ampkit']),
      short: '+15% Shock DMG • Assist +10 Ally Rage',
      description: 'Deploying Voltchimera & Ampkit together amplifies squad Shock damage by +15%, and Synaptic Assist grants +10 Rage to the lowest-Rage ally.',
      effect: Object.freeze({ shockDmgPct: 0.15, assistAllyRage: 10 }),
    }),
    Object.freeze({
      id: 'pact_dawn_covenant',
      name: 'Dawn Covenant',
      icon: '☀️',
      element: 'light',
      isApexPact: true,
      members: Object.freeze(['light_support_seraphael', 'light_striker_solaris']),
      short: 'Team +10% DMG w/ Ward • Solaris +12% CRIT',
      description: 'Deploying Seraphael & Solaris together boosts squad DMG by +10% while any ally holds Shield or Immunity, and grants Solaris +12% Crit Rate.',
      effect: Object.freeze({
        teamAtkWhileShieldedPct: 0.10,
        specificBonuses: Object.freeze({
          light_striker_solaris: Object.freeze({ critRate: 0.12 }),
        }),
      }),
    }),
    Object.freeze({
      id: 'pact_world_tree_canopy',
      name: 'World-Tree Canopy',
      icon: '🌿',
      element: 'nature',
      isApexPact: true,
      members: Object.freeze(['nature_tank_sylvaroth', 'nature_support_sylphbud']),
      short: '+15% Squad Shields & Regen',
      description: 'Deploying Sylvaroth & Sylphbud together increases all squad Shield strength and Regeneration healing by +15%.',
      effect: Object.freeze({ shieldBoostPct: 0.15, regenBoostPct: 0.15 }),
    }),
    Object.freeze({
      id: 'pact_abyssal_undertow',
      name: 'Abyssal Undertow',
      icon: '🌊',
      element: 'water',
      isApexPact: true,
      members: Object.freeze(['water_controller_thalassor', 'water_striker_riptide']),
      short: 'Duo +8% SPD • +15% vs Slow/DEF Down',
      description: 'Deploying Thalassor & Riptide together grants both +8% SPD and +15% bonus damage against Slowed or DEF-Down foes.',
      effect: Object.freeze({ memberSpdPct: 0.08, memberVsSlowDefDownPct: 0.15 }),
    }),
    Object.freeze({
      id: 'pact_event_eclipse',
      name: 'Event Eclipse',
      icon: '🌙',
      element: 'shadow',
      isApexPact: true,
      members: Object.freeze(['shadow_striker_noctyss', 'shadow_tank_dreadmaw']),
      short: 'Duo +12% Lifesteal • +12% vs Poison/HB',
      description: 'Deploying Noctyss & Dreadmaw together grants both +12% Lifesteal and +12% bonus damage against Poisoned or Heal-Blocked foes.',
      effect: Object.freeze({ memberLifestealPct: 0.12, memberVsPoisonHbPct: 0.12 }),
    }),
  ]);

  function getActiveDuoPacts(unitsOrIds = []) {
    const idSet = new Set();
    for (const item of unitsOrIds || []) {
      if (!item) continue;
      if (typeof item === 'string') idSet.add(item);
      else if (item.templateId) idSet.add(item.templateId);
      else if (item.id) idSet.add(item.id);
    }
    return DUO_PACTS.filter((pact) => pact.members.every((m) => idSet.has(m)));
  }

  Object.assign(NS.Data, {
    FIELD_WEATHER,
    FIELD_WEATHER_BY_CHAPTER,
    getFieldWeatherByChapter,
    getFieldWeatherById,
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
    CREATURE_AWAKENINGS,
    ELEMENT_BONDS,
    WORLD_BOSS_CONFIG,
    WORLD_BOSS_ROSTER,
    WORLD_BOSS_MILESTONES,
    getWorldBossForWeek,
    FRIEND_DUEL_PRESETS,
    NIGHTMARE_WEATHER,
    NIGHTMARE_WEATHER_BY_CHAPTER,
    getNightmareWeatherByChapter,
    NIGHTMARE_CAMPAIGN_STAGES,
    CAMPAIGN_MAP_CHAPTERS,
    CHAPTER_STAR_CHESTS,
    CAMPAIGN_STORY_BEATS,
    DUO_PACTS,
    getActiveDuoPacts,
  });
})();
