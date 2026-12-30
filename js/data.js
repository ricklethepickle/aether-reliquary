(() => {
  'use strict';

  const NS = (window.AetherReliquary = window.AetherReliquary || {});

  // ========================================================================
  // MODULE 1: data.js — Elements, 18 Creatures & Procedural SVG Renderer
  // ========================================================================

  const ELEMENTS = {
    fire: {
      id: 'fire', name: 'Fire', icon: '🔥',
      color: '#ff5733', secondary: '#ffb833', glow: '#ff3b00', bg: '#2b0f0a',
    },
    water: {
      id: 'water', name: 'Water', icon: '💧',
      color: '#2196f3', secondary: '#64e9ff', glow: '#00b0ff', bg: '#081e2e',
    },
    nature: {
      id: 'nature', name: 'Nature', icon: '🌿',
      color: '#2ecc71', secondary: '#a8ff78', glow: '#00e676', bg: '#0b2616',
    },
    electric: {
      id: 'electric', name: 'Electric', icon: '⚡',
      color: '#f1c40f', secondary: '#fff59d', glow: '#ffd600', bg: '#292205',
    },
    light: {
      id: 'light', name: 'Light', icon: '☀️',
      color: '#f5f0c4', secondary: '#ffe082', glow: '#fff9c4', bg: '#262317',
    },
    shadow: {
      id: 'shadow', name: 'Shadow', icon: '🌙',
      color: '#9b59b6', secondary: '#e056fd', glow: '#aa00ff', bg: '#1c0b24',
    },
  };

  /**
   * 6-Element Advantage Matrix
   * Fire > Nature > Electric > Water > Fire (1.30x advantage, 0.80x disadvantage)
   * Light <-> Shadow (1.30x mutual advantage)
   */
  const ELEMENT_MATRIX = {
    fire:     { fire: 1.0, water: 0.8,  nature: 1.3,  electric: 1.0,  light: 1.0, shadow: 1.0 },
    water:    { fire: 1.3, water: 1.0,  nature: 1.0,  electric: 0.8,  light: 1.0, shadow: 1.0 },
    nature:   { fire: 0.8, water: 1.0,  nature: 1.0,  electric: 1.3,  light: 1.0, shadow: 1.0 },
    electric: { fire: 1.0, water: 1.3,  nature: 0.8,  electric: 1.0,  light: 1.0, shadow: 1.0 },
    light:    { fire: 1.0, water: 1.0,  nature: 1.0,  electric: 1.0,  light: 1.0, shadow: 1.3 },
    shadow:   { fire: 1.0, water: 1.0,  nature: 1.0,  electric: 1.0,  light: 1.3, shadow: 1.0 },
  };

  function getElementMultiplier(attackerElement, defenderElement) {
    return ELEMENT_MATRIX[attackerElement]?.[defenderElement] ?? 1.0;
  }

  const STAR_MULTIPLIERS = {
    1: { statMult: 1.0,  label: 'Common',    borderColor: '#90a4ae', glowOpacity: 0.25 },
    2: { statMult: 1.2,  label: 'Uncommon',  borderColor: '#4caf50', glowOpacity: 0.38 },
    3: { statMult: 1.45, label: 'Rare',      borderColor: '#29b6f6', glowOpacity: 0.52 },
    4: { statMult: 1.75, label: 'Epic',      borderColor: '#ab47bc', glowOpacity: 0.68 },
    5: { statMult: 2.15, label: 'Legendary', borderColor: '#ffd54f', glowOpacity: 0.88 },
  };

  const RARITY = Object.freeze({
    RARE: 'RARE',
    EPIC: 'EPIC',
    MYTHIC: 'MYTHIC',
  });

  const RARITY_STYLES = {
    [RARITY.RARE]:   { label: 'RARE',   badge: 'bg-sky-500/20 text-sky-300 border-sky-400/40',       border: 'border-sky-400/45',    text: 'text-sky-300' },
    [RARITY.EPIC]:   { label: 'EPIC',   badge: 'bg-purple-500/25 text-purple-200 border-purple-400/50', border: 'border-purple-400/60', text: 'text-purple-300' },
    [RARITY.MYTHIC]: { label: 'MYTHIC', badge: 'bg-amber-400/25 text-amber-200 border-amber-300/70', border: 'border-amber-300/80',  text: 'text-amber-300' },
  };

  // 18 Creatures from data.js enriched with balanced gacha rarities (8 Rare, 6 Epic, 4 Mythic)
  const CREATURES = [
    // ===================== FIRE =====================
    {
      id: 'fire_tank_ignisaur',
      name: 'Ignisaur',
      title: 'Molten Bastion',
      element: 'fire',
      role: 'Tank',
      rarity: RARITY.MYTHIC,
      baseStats: { hp: 1380, atk: 112, def: 145, spd: 78, critRate: 0.08, critDmg: 1.5 },
      basicAttack: {
        name: 'Magma Slam',
        vfxArchetype: 'dash_slash',
        multiplier: 1.0,
        target: 'single_enemy',
        description: 'Slams a target with a volcanic claw for 100% ATK damage and 25% Burn chance.',
        effect: { type: 'burn', chance: 0.25, duration: 2, value: 0.08 },
      },
      ultimate: {
        name: 'Caldera Aegis',
        vfxArchetype: 'sky_drop',
        energyCost: 100,
        multiplier: 1.4,
        target: 'all_enemies',
        description: 'Erupts for 140% ATK damage to all enemies and grants self a 35% Max HP shield.',
        effect: { type: 'self_shield', value: 0.35, duration: 2 },
      },
      visual: {
        bodyShape: 'armored_quadruped', headShape: 'horned_crest', accentShape: 'magma_plates', eyeStyle: 'fierce',
        primaryColor: '#b71c1c', secondaryColor: '#ff7043', accentColor: '#ffca28',
      },
    },
    {
      id: 'fire_striker_pyrolynx',
      name: 'Pyrolynx',
      title: 'Cinder Fang',
      element: 'fire',
      role: 'Striker',
      rarity: RARITY.EPIC,
      baseStats: { hp: 980, atk: 174, def: 84, spd: 124, critRate: 0.23, critDmg: 1.75 },
      basicAttack: {
        name: 'Flare Rake',
        vfxArchetype: 'dash_slash',
        multiplier: 1.05,
        target: 'single_enemy',
        description: 'Slashes rapidly with superheated claws for 105% ATK damage with a 30% Burn chance.',
        effect: { type: 'burn', chance: 0.3, duration: 2, value: 0.08 },
      },
      ultimate: {
        name: 'Solar Pounce',
        vfxArchetype: 'dash_slash',
        energyCost: 90,
        multiplier: 2.85,
        target: 'single_enemy',
        description: 'Dives in a blazing arc for 285% ATK damage, searing the target with Burn.',
        effect: { type: 'burn', chance: 0.85, duration: 2, value: 0.1 },
      },
      visual: {
        bodyShape: 'sleek_feline', headShape: 'pointed_ears', accentShape: 'flame_tail', eyeStyle: 'slit',
        primaryColor: '#e64a19', secondaryColor: '#ffab40', accentColor: '#fff176',
      },
    },
    {
      id: 'fire_support_emberling',
      name: 'Emberling',
      title: 'Hearth Keeper',
      element: 'fire',
      role: 'Support',
      rarity: RARITY.RARE,
      baseStats: { hp: 1060, atk: 118, def: 102, spd: 112, critRate: 0.1, critDmg: 1.5 },
      basicAttack: {
        name: 'Kindle Spark',
        vfxArchetype: 'projectile_volley',
        multiplier: 0.95,
        target: 'single_enemy',
        description: 'Launches a dancing ember for 95% ATK damage and restores 8 Rage to an ally.',
        effect: { type: 'ally_energy', value: 8 },
      },
      ultimate: {
        name: 'Blazing Chorus',
        vfxArchetype: 'support_aura',
        energyCost: 100,
        multiplier: 0,
        target: 'all_allies',
        description: 'Heals all allies (20% Max HP) and grants +30% ATK & Regeneration for 2 turns.',
        effect: { type: 'team_atk_up_and_heal', atkBuff: 0.3, healPct: 0.2, duration: 2 },
      },
      visual: {
        bodyShape: 'floating_wisp', headShape: 'lantern_halo', accentShape: 'orbiting_sparks', eyeStyle: 'bright',
        primaryColor: '#ff6f00', secondaryColor: '#ffd54f', accentColor: '#ffffff',
      },
    },

    // ===================== WATER =====================
    {
      id: 'water_tank_glacishell',
      name: 'Glacishell',
      title: 'Abyssal Bulwark',
      element: 'water',
      role: 'Tank',
      rarity: RARITY.RARE,
      baseStats: { hp: 1440, atk: 104, def: 152, spd: 72, critRate: 0.06, critDmg: 1.5 },
      basicAttack: {
        name: 'Tidal Ram',
        vfxArchetype: 'dash_slash',
        multiplier: 1.0,
        target: 'single_enemy',
        description: 'Charges with a frosted carapace for 100% ATK damage.',
        effect: { type: 'slow', chance: 0.3, duration: 1, value: 0.15 },
      },
      ultimate: {
        name: 'Permafrost Fortress',
        vfxArchetype: 'sky_drop',
        energyCost: 100,
        multiplier: 1.2,
        target: 'all_enemies',
        description: 'Deals 120% ATK damage to all foes and raises a frosted self-shield.',
        effect: { type: 'taunt_and_def_up', defBuff: 0.45, duration: 2 },
      },
      visual: {
        bodyShape: 'shelled_titan', headShape: 'ice_visor', accentShape: 'crystal_spikes', eyeStyle: 'visor',
        primaryColor: '#0d47a1', secondaryColor: '#4fc3f7', accentColor: '#e1f5fe',
      },
    },
    {
      id: 'water_striker_riptide',
      name: 'Riptide',
      title: 'Razor Current',
      element: 'water',
      role: 'Striker',
      rarity: RARITY.EPIC,
      baseStats: { hp: 950, atk: 162, def: 86, spd: 120, critRate: 0.2, critDmg: 1.7 },
      basicAttack: {
        name: 'Jet Lance',
        vfxArchetype: 'projectile_volley',
        multiplier: 1.05,
        target: 'single_enemy',
        description: 'Pierces a foe with pressurized water for 105% ATK damage.',
        effect: null,
      },
      ultimate: {
        name: 'Maelstrom Barrage',
        vfxArchetype: 'beam_sweep',
        energyCost: 95,
        multiplier: 1.85,
        target: 'all_enemies',
        description: 'Unleashes a swirling vortex dealing 185% ATK damage to all enemies and shredding DEF by 30%.',
        effect: { type: 'def_down', chance: 0.5, value: 0.3, duration: 2 },
      },
      visual: {
        bodyShape: 'serpentine_fin', headShape: 'shark_crest', accentShape: 'wave_fins', eyeStyle: 'fierce',
        primaryColor: '#0277bd', secondaryColor: '#26c6da', accentColor: '#80deea',
      },
    },
    {
      id: 'water_support_coralia',
      name: 'Coralia',
      title: 'Tide Mender',
      element: 'water',
      role: 'Support',
      rarity: RARITY.MYTHIC,
      baseStats: { hp: 1080, atk: 108, def: 108, spd: 105, critRate: 0.08, critDmg: 1.5 },
      basicAttack: {
        name: 'Dewdrop Pulse',
        vfxArchetype: 'support_aura',
        multiplier: 0,
        target: 'lowest_ally',
        description: 'Mends the lowest-HP ally with soothing tides and grants Regeneration.',
        effect: { type: 'lowest_ally_heal', value: 0.085 },
      },
      ultimate: {
        name: 'Oceanic Sanctuary',
        vfxArchetype: 'support_aura',
        energyCost: 100,
        multiplier: 0,
        target: 'all_allies',
        description: 'Restores 21% Max HP to all allies, cleanses 1 debuff, and grants 2-turn Regeneration.',
        effect: { type: 'team_heal_and_cleanse', healPct: 0.21, cleanse: 1 },
      },
      visual: {
        bodyShape: 'jelly_bell', headShape: 'coral_crown', accentShape: 'flowing_tentacles', eyeStyle: 'serene',
        primaryColor: '#00838f', secondaryColor: '#80cbc4', accentColor: '#f48fb1',
      },
    },

    // ===================== NATURE =====================
    {
      id: 'nature_tank_ironbark',
      name: 'Ironbark',
      title: 'Ancient Sentinel',
      element: 'nature',
      role: 'Tank',
      rarity: RARITY.RARE,
      baseStats: { hp: 1480, atk: 106, def: 142, spd: 70, critRate: 0.07, critDmg: 1.5 },
      basicAttack: {
        name: 'Root Crush',
        vfxArchetype: 'dash_slash',
        multiplier: 1.0,
        target: 'single_enemy',
        description: 'Strikes with gnarled limbs for 100% ATK damage and regenerates self HP.',
        effect: { type: 'self_heal', value: 0.06 },
      },
      ultimate: {
        name: 'Overgrowth Ward',
        vfxArchetype: 'sky_drop',
        energyCost: 100,
        multiplier: 1.3,
        target: 'all_enemies',
        description: 'Entangles foes for 130% ATK damage and grants all allies 20% Damage Reduction for 2 turns.',
        effect: { type: 'team_dmg_reduce', value: 0.2, duration: 2 },
      },
      visual: {
        bodyShape: 'golem_trunk', headShape: 'antler_crown', accentShape: 'leaf_canopy', eyeStyle: 'glowing',
        primaryColor: '#1b5e20', secondaryColor: '#66bb6a', accentColor: '#cddc39',
      },
    },
    {
      id: 'nature_striker_thornmaw',
      name: 'Thornmaw',
      title: 'Venom Stalker',
      element: 'nature',
      role: 'Striker',
      rarity: RARITY.EPIC,
      baseStats: { hp: 990, atk: 168, def: 86, spd: 122, critRate: 0.22, critDmg: 1.72 },
      basicAttack: {
        name: 'Bramble Lash',
        vfxArchetype: 'dash_slash',
        multiplier: 1.0,
        target: 'single_enemy',
        description: 'Whips a target for 100% ATK damage with a 40% chance to inflict Poison (9% Max HP/turn).',
        effect: { type: 'poison', chance: 0.4, duration: 2, value: 0.09 },
      },
      ultimate: {
        name: 'Predator Bloom',
        vfxArchetype: 'dash_slash',
        energyCost: 90,
        multiplier: 2.5,
        target: 'single_enemy',
        description: 'Devours the target for 250% ATK damage and inflicts potent Poison (12% Max HP/turn).',
        effect: { type: 'poison', chance: 0.85, duration: 2, value: 0.12 },
      },
      visual: {
        bodyShape: 'mantis_blade', headShape: 'petal_hood', accentShape: 'thorn_wings', eyeStyle: 'slit',
        primaryColor: '#2e7d32', secondaryColor: '#aed581', accentColor: '#ec407a',
      },
    },
    {
      id: 'nature_support_sylphbud',
      name: 'Sylphbud',
      title: 'Spore Weaver',
      element: 'nature',
      role: 'Support',
      rarity: RARITY.RARE,
      baseStats: { hp: 1140, atk: 112, def: 112, spd: 118, critRate: 0.1, critDmg: 1.5 },
      basicAttack: {
        name: 'Pollen Dart',
        vfxArchetype: 'projectile_volley',
        multiplier: 0.95,
        target: 'single_enemy',
        description: 'Fires a glowing seed for 95% ATK damage with a 75% chance to lower target ATK by 25% for 2 turns.',
        effect: { type: 'atk_down', chance: 0.75, value: 0.25, duration: 2 },
      },
      ultimate: {
        name: 'Verdant Renewal',
        vfxArchetype: 'support_aura',
        energyCost: 85,
        multiplier: 0,
        target: 'all_allies',
        description: 'Heals all allies and grants +25% SPD & potent Regeneration (19% Max HP/turn) for 2 turns.',
        effect: { type: 'team_regen_and_spd', regenPct: 0.19, spdBuff: 0.25, duration: 2 },
      },
      visual: {
        bodyShape: 'sprite_blossom', headShape: 'leaf_ears', accentShape: 'butterfly_wings', eyeStyle: 'bright',
        primaryColor: '#43a047', secondaryColor: '#dce775', accentColor: '#ffeb3b',
      },
    },

    // ===================== ELECTRIC =====================
    {
      id: 'electric_tank_voltgolem',
      name: 'Voltgolem',
      title: 'Dynamo Core',
      element: 'electric',
      role: 'Tank',
      rarity: RARITY.RARE,
      baseStats: { hp: 1360, atk: 116, def: 144, spd: 84, critRate: 0.09, critDmg: 1.5 },
      basicAttack: {
        name: 'Static Knuckle',
        vfxArchetype: 'dash_slash',
        multiplier: 1.0,
        target: 'single_enemy',
        description: 'Delivers a magnetized punch for 100% ATK damage with 25% Stun chance.',
        effect: { type: 'stun', chance: 0.25, duration: 1 },
      },
      ultimate: {
        name: 'Faraday Cage',
        vfxArchetype: 'sky_drop',
        energyCost: 100,
        multiplier: 1.35,
        target: 'all_enemies',
        description: 'Shocks all foes for 135% ATK damage and grants self a 30% Max HP Shield + Thorns (25% reflect) for 2 turns.',
        effect: { type: 'self_thorns_shield', shieldPct: 0.3, duration: 2 },
      },
      visual: {
        bodyShape: 'mech_colossus', headShape: 'coil_helm', accentShape: 'tesla_arcs', eyeStyle: 'visor',
        primaryColor: '#f57f17', secondaryColor: '#ffee58', accentColor: '#00e5ff',
      },
    },
    {
      id: 'electric_striker_sparkwing',
      name: 'Sparkwing',
      title: 'Thunder Talon',
      element: 'electric',
      role: 'Striker',
      rarity: RARITY.EPIC,
      baseStats: { hp: 890, atk: 172, def: 78, spd: 134, critRate: 0.25, critDmg: 1.8 },
      basicAttack: {
        name: 'Arc Dive',
        vfxArchetype: 'dash_slash',
        multiplier: 1.05,
        target: 'single_back',
        description: 'Strikes a backline target at lightning speed for 105% ATK damage.',
        effect: null,
      },
      ultimate: {
        name: 'Tempest Rail',
        vfxArchetype: 'sky_drop',
        energyCost: 90,
        multiplier: 2.45,
        target: 'single_back',
        description: 'Calls down a focused thunderbolt for 245% ATK damage with a 35% Stun chance.',
        effect: { type: 'stun', chance: 0.35, duration: 1 },
      },
      visual: {
        bodyShape: 'avian_raptor', headShape: 'crest_beak', accentShape: 'bolt_wings', eyeStyle: 'fierce',
        primaryColor: '#fbc02d', secondaryColor: '#fff59d', accentColor: '#29b6f6',
      },
    },
    {
      id: 'electric_support_ampkit',
      name: 'Ampkit',
      title: 'Circuit Fox',
      element: 'electric',
      role: 'Support',
      rarity: RARITY.RARE,
      baseStats: { hp: 1020, atk: 122, def: 96, spd: 126, critRate: 0.12, critDmg: 1.5 },
      basicAttack: {
        name: 'Jolt Tap',
        vfxArchetype: 'projectile_volley',
        multiplier: 0.95,
        target: 'single_enemy',
        description: 'Zaps a foe for 95% ATK damage with 35% chance to inflict Shock (damage over time & -5 Rage/turn).',
        effect: { type: 'shock', chance: 0.35, duration: 2, value: 0.07 },
      },
      ultimate: {
        name: 'Overclock Surge',
        vfxArchetype: 'support_aura',
        energyCost: 95,
        multiplier: 0,
        target: 'all_allies',
        description: 'Shields all allies (25% Max HP) and restores vital energy across the squad.',
        effect: { type: 'team_shield', value: 0.25, duration: 2 },
      },
      visual: {
        bodyShape: 'sleek_feline', headShape: 'antenna_ears', accentShape: 'twin_bolt_tails', eyeStyle: 'bright',
        primaryColor: '#f9a825', secondaryColor: '#fff176', accentColor: '#40c4ff',
      },
    },

    // ===================== LIGHT =====================
    {
      id: 'light_tank_aegisoul',
      name: 'Aegisoul',
      title: 'Radiant Warden',
      element: 'light',
      role: 'Tank',
      rarity: RARITY.EPIC,
      baseStats: { hp: 1420, atk: 110, def: 150, spd: 76, critRate: 0.08, critDmg: 1.5 },
      basicAttack: {
        name: 'Sunlit Bash',
        vfxArchetype: 'dash_slash',
        multiplier: 1.0,
        target: 'single_enemy',
        description: 'Strikes with a golden shield for 100% ATK damage with 25% Stun chance.',
        effect: { type: 'stun', chance: 0.25, duration: 1 },
      },
      ultimate: {
        name: 'Halo Bastion',
        vfxArchetype: 'beam_sweep',
        energyCost: 100,
        multiplier: 1.25,
        target: 'all_enemies',
        description: 'Deals 125% ATK damage and shields all allies with golden radiance.',
        effect: { type: 'team_shield', value: 0.21, duration: 2 },
      },
      visual: {
        bodyShape: 'armored_knight', headShape: 'sun_helm', accentShape: 'radiant_halo', eyeStyle: 'glowing',
        primaryColor: '#d4af37', secondaryColor: '#fff8e1', accentColor: '#ffffff',
      },
    },
    {
      id: 'light_striker_solaris',
      name: 'Solaris',
      title: 'Dawnblade',
      element: 'light',
      role: 'Striker',
      rarity: RARITY.MYTHIC,
      baseStats: { hp: 930, atk: 174, def: 86, spd: 128, critRate: 0.26, critDmg: 1.8 },
      basicAttack: {
        name: 'Prism Slash',
        vfxArchetype: 'dash_slash',
        multiplier: 1.1,
        target: 'single_enemy',
        description: 'Cuts with refracted light for 110% ATK damage.',
        effect: null,
      },
      ultimate: {
        name: 'Supernova Lance',
        vfxArchetype: 'beam_sweep',
        energyCost: 95,
        multiplier: 2.65,
        target: 'single_enemy',
        description: 'Pierces a target with starlight for 265% ATK damage and searing radiance.',
        effect: { type: 'burn', chance: 0.8, duration: 2, value: 0.12 },
      },
      visual: {
        bodyShape: 'avian_raptor', headShape: 'crown_crest', accentShape: 'angelic_wings', eyeStyle: 'fierce',
        primaryColor: '#fbc02d', secondaryColor: '#fffde7', accentColor: '#ffab00',
      },
    },
    {
      id: 'light_support_lumina',
      name: 'Lumina',
      title: 'Starlight Oracle',
      element: 'light',
      role: 'Support',
      rarity: RARITY.RARE,
      baseStats: { hp: 1100, atk: 114, def: 106, spd: 109, critRate: 0.1, critDmg: 1.5 },
      basicAttack: {
        name: 'Gleam Ray',
        vfxArchetype: 'support_aura',
        multiplier: 0,
        target: 'lowest_ally',
        description: 'Channels starlight to heal the lowest-HP ally and leave gentle Regeneration.',
        effect: { type: 'lowest_ally_heal', value: 0.09 },
      },
      ultimate: {
        name: 'Celestial Grace',
        vfxArchetype: 'support_aura',
        energyCost: 100,
        multiplier: 0,
        target: 'all_allies',
        description: 'Heals all allies (21% Max HP) and grants Debuff Immunity & Regeneration for 2 turns.',
        effect: { type: 'team_heal_and_immunity', healPct: 0.21, duration: 2 },
      },
      visual: {
        bodyShape: 'floating_wisp', headShape: 'star_diadem', accentShape: 'star_rings', eyeStyle: 'serene',
        primaryColor: '#ffe082', secondaryColor: '#ffffff', accentColor: '#80d8ff',
      },
    },

    // ===================== SHADOW =====================
    {
      id: 'shadow_tank_dreadmaw',
      name: 'Dreadmaw',
      title: 'Abyssal Husk',
      element: 'shadow',
      role: 'Tank',
      rarity: RARITY.RARE,
      baseStats: { hp: 1520, atk: 132, def: 154, spd: 82, critRate: 0.08, critDmg: 1.5 },
      basicAttack: {
        name: 'Void Bite',
        vfxArchetype: 'dash_slash',
        multiplier: 1.15,
        target: 'single_enemy',
        description: 'Bites for 115% ATK damage and siphons 45% of damage dealt back as HP.',
        effect: { type: 'lifesteal', value: 0.45 },
      },
      ultimate: {
        name: 'Eclipse Shroud',
        vfxArchetype: 'sky_drop',
        energyCost: 90,
        multiplier: 1.65,
        target: 'all_enemies',
        description: 'Deals 165% ATK damage to all enemies and envelops self in a 40% Max HP void shield.',
        effect: { type: 'self_shield', value: 0.40, duration: 2 },
      },
      visual: {
        bodyShape: 'shelled_titan', headShape: 'horned_crest', accentShape: 'void_tendrils', eyeStyle: 'cyclops',
        primaryColor: '#4a148c', secondaryColor: '#9c27b0', accentColor: '#e040fb',
      },
    },
    {
      id: 'shadow_striker_nyxblade',
      name: 'Nyxblade',
      title: 'Phantom Reaper',
      element: 'shadow',
      role: 'Striker',
      rarity: RARITY.MYTHIC,
      baseStats: { hp: 900, atk: 178, def: 80, spd: 132, critRate: 0.28, critDmg: 1.85 },
      basicAttack: {
        name: 'Umbral Cut',
        vfxArchetype: 'dash_slash',
        multiplier: 1.1,
        target: 'single_back',
        description: 'Slices a backline foe from the shadows for 110% ATK damage.',
        effect: null,
      },
      ultimate: {
        name: 'Nightfall Execution',
        vfxArchetype: 'dash_slash',
        energyCost: 90,
        multiplier: 2.75,
        target: 'single_back',
        description: 'Executes a backline target for 275% ATK damage with a 50% Stun chance.',
        effect: { type: 'stun', chance: 0.5, duration: 1 },
      },
      visual: {
        bodyShape: 'mantis_blade', headShape: 'hooded_wraith', accentShape: 'shadow_scythes', eyeStyle: 'slit',
        primaryColor: '#311b92', secondaryColor: '#7c4dff', accentColor: '#ff4081',
      },
    },
    {
      id: 'shadow_support_vespera',
      name: 'Vespera',
      title: 'Hex Weaver',
      element: 'shadow',
      role: 'Support',
      rarity: RARITY.EPIC,
      baseStats: { hp: 1120, atk: 134, def: 108, spd: 120, critRate: 0.11, critDmg: 1.5 },
      basicAttack: {
        name: 'Dusk Bolt',
        vfxArchetype: 'projectile_volley',
        multiplier: 1.0,
        target: 'single_enemy',
        description: 'Fires a cursed orb for 100% ATK damage with a 60% Curse Burn chance.',
        effect: { type: 'burn', chance: 0.6, duration: 2, value: 0.09 },
      },
      ultimate: {
        name: 'Twilight Curse',
        vfxArchetype: 'sky_drop',
        energyCost: 95,
        multiplier: 1.08,
        target: 'all_enemies',
        description: 'Deals 108% ATK to all foes with Abyssal Burn & ATK Down (-20%), while siphoning a 10% Shield & Regen onto all allies.',
        effect: { type: 'burn_and_team_ward', chance: 0.7, duration: 2, value: 0.08, atkDownChance: 0.45, atkDownValue: 0.2, shieldPct: 0.1, regenPct: 0.04 },
      },
      visual: {
        bodyShape: 'sprite_blossom', headShape: 'crescent_horns', accentShape: 'bat_wings', eyeStyle: 'glowing',
        primaryColor: '#6a1b9a', secondaryColor: '#ba68c8', accentColor: '#00e5ff',
      },
    },

    // ===================== WAVE 2 SPECIALISTS (6 CONTROLLERS) =====================
    {
      id: 'fire_controller_cinderhex',
      name: 'Cinderhex',
      title: 'Pyre Detonator',
      element: 'fire',
      role: 'Controller',
      rarity: RARITY.MYTHIC,
      wave: 2,
      baseStats: { hp: 1080, atk: 162, def: 96, spd: 122, critRate: 0.18, critDmg: 1.65 },
      basicAttack: {
        name: 'Ember Sigil',
        vfxArchetype: 'projectile_volley',
        multiplier: 1.06,
        target: 'single_enemy',
        description: 'Brands a target for 106% ATK damage with a 62% chance to inflict Burn (2 turns).',
        effect: { type: 'burn', chance: 0.62, duration: 2, value: 0.09 },
      },
      ultimate: {
        name: 'Pyre Detonation',
        vfxArchetype: 'sky_drop',
        energyCost: 95,
        multiplier: 1.48,
        target: 'all_enemies',
        description: 'Scorches all foes for 148% ATK and instantly detonates all active Burn, Poison & Shock stacks for 130% of their remaining damage!',
        effect: { type: 'detonate_dots', mult: 1.3 },
      },
      visual: {
        bodyShape: 'floating_wisp', headShape: 'horned_crest', accentShape: 'flame_tail', eyeStyle: 'glowing',
        primaryColor: '#d84315', secondaryColor: '#ff6e40', accentColor: '#ffea00',
      },
    },
    {
      id: 'water_controller_frostveil',
      name: 'Frostveil',
      title: 'Glacial Arbiter',
      element: 'water',
      role: 'Controller',
      rarity: RARITY.EPIC,
      wave: 2,
      baseStats: { hp: 1140, atk: 162, def: 108, spd: 122, critRate: 0.15, critDmg: 1.55 },
      basicAttack: {
        name: 'Rime Shard',
        vfxArchetype: 'projectile_volley',
        multiplier: 1.05,
        target: 'single_enemy',
        description: 'Pierces a target for 105% ATK damage with a 60% chance to strip 1 enemy buff.',
        effect: { type: 'strip_buffs', chance: 0.6, count: 1 },
      },
      ultimate: {
        name: 'Glacial Purge',
        vfxArchetype: 'sky_drop',
        energyCost: 95,
        multiplier: 1.56,
        target: 'all_enemies',
        description: 'Deals 156% ATK to all foes, strips up to 2 enemy buffs, and inflicts Slow & ATK Down (-20%, 2t).',
        effect: { type: 'strip_and_slow', stripCount: 2, slowValue: 0.2, slowChance: 0.75, atkDownChance: 0.55, atkDownValue: 0.2, duration: 2 },
      },
      visual: {
        bodyShape: 'serpentine_fin', headShape: 'ice_visor', accentShape: 'crystal_spikes', eyeStyle: 'serene',
        primaryColor: '#006064', secondaryColor: '#26c6da', accentColor: '#e0f7fa',
      },
    },
    {
      id: 'nature_controller_briarheart',
      name: 'Briarheart',
      title: 'Thorn Sentinel',
      element: 'nature',
      role: 'Controller',
      rarity: RARITY.EPIC,
      wave: 2,
      baseStats: { hp: 1350, atk: 142, def: 136, spd: 106, critRate: 0.13, critDmg: 1.55 },
      basicAttack: {
        name: 'Briar Whip',
        vfxArchetype: 'dash_slash',
        multiplier: 1.05,
        target: 'single_enemy',
        description: 'Lashes a foe for 105% ATK damage with a 45% chance to inflict ATK Down (-20%, 2t).',
        effect: { type: 'atk_down', chance: 0.45, value: 0.2, duration: 2 },
      },
      ultimate: {
        name: 'Thornwall Stance',
        vfxArchetype: 'beam_sweep',
        energyCost: 95,
        multiplier: 1.48,
        target: 'front_row',
        description: 'Strikes front-row foes for 148% ATK, raises a 22% Max HP Shield, and enters Counter stance (2t, 72% ATK retaliation).',
        effect: { type: 'counter_stance', value: 0.72, selfShieldPct: 0.22, duration: 2 },
      },
      visual: {
        bodyShape: 'golem_trunk', headShape: 'petal_hood', accentShape: 'thorn_wings', eyeStyle: 'fierce',
        primaryColor: '#2e7d32', secondaryColor: '#81c784', accentColor: '#ff8a65',
      },
    },
    {
      id: 'electric_controller_voltpulse',
      name: 'Voltpulse',
      title: 'Aegis Breaker',
      element: 'electric',
      role: 'Controller',
      rarity: RARITY.EPIC,
      wave: 2,
      baseStats: { hp: 1000, atk: 145, def: 94, spd: 118, critRate: 0.18, critDmg: 1.65 },
      basicAttack: {
        name: 'Arc Piercer',
        vfxArchetype: 'projectile_volley',
        multiplier: 1.04,
        target: 'single_enemy',
        description: 'Fires a focused arc for 104% ATK (+38% vs shielded foes) with 35% Shock chance.',
        effect: { type: 'shield_breaker_shock', bonusPct: 0.38, shockChance: 0.35, duration: 2, value: 0.08 },
      },
      ultimate: {
        name: 'Aegis Shatter',
        vfxArchetype: 'beam_sweep',
        energyCost: 100,
        multiplier: 1.34,
        target: 'all_enemies',
        description: 'Shatters all enemy shields BEFORE dealing 134% ATK damage (+55% bonus damage to shielded targets)!',
        effect: { type: 'shield_breaker', bonusPct: 0.55, shatterBeforeDmg: true },
      },
      visual: {
        bodyShape: 'sleek_feline', headShape: 'antenna_ears', accentShape: 'bolt_wings', eyeStyle: 'visor',
        primaryColor: '#f57f17', secondaryColor: '#ffee58', accentColor: '#00e5ff',
      },
    },
    {
      id: 'light_controller_solstride',
      name: 'Solstride',
      title: 'Chrono Herald',
      element: 'light',
      role: 'Controller',
      rarity: RARITY.MYTHIC,
      wave: 2,
      baseStats: { hp: 1110, atk: 126, def: 110, spd: 124, critRate: 0.12, critDmg: 1.5 },
      basicAttack: {
        name: 'Sunbeam Pulse',
        vfxArchetype: 'projectile_volley',
        multiplier: 0.95,
        target: 'single_enemy',
        description: 'Fires a radiant lance for 95% ATK damage and restores +15 Rage to an ally.',
        effect: { type: 'ally_energy', value: 15 },
      },
      ultimate: {
        name: 'Chrono Halo',
        vfxArchetype: 'support_aura',
        energyCost: 100,
        multiplier: 0,
        target: 'all_allies',
        description: 'Grants all allies +28 Rage, a 12% Max HP Shield, cleanses Stun & Slow, and boosts team SPD by +20% (2t).',
        effect: { type: 'team_tempo_cleanse', rageValue: 28, shieldPct: 0.12, cleanseCount: 2, spdBuff: 0.2, duration: 2 },
      },
      visual: {
        bodyShape: 'avian_raptor', headShape: 'sun_helm', accentShape: 'angelic_wings', eyeStyle: 'bright',
        primaryColor: '#ffb300', secondaryColor: '#fff59d', accentColor: '#80d8ff',
      },
    },
    {
      id: 'shadow_controller_umbravex',
      name: 'Umbravex',
      title: 'Blight Oracle',
      element: 'shadow',
      role: 'Controller',
      rarity: RARITY.MYTHIC,
      wave: 2,
      baseStats: { hp: 1050, atk: 138, def: 100, spd: 115, critRate: 0.16, critDmg: 1.65 },
      basicAttack: {
        name: 'Siphon Hex',
        vfxArchetype: 'projectile_volley',
        multiplier: 1.0,
        target: 'single_enemy',
        description: 'Curses a foe for 100% ATK with 40% chance to inflict Heal Block (-55% healing, 2t).',
        effect: { type: 'heal_block', chance: 0.4, value: 0.55, duration: 2 },
      },
      ultimate: {
        name: 'Blight Eclipse',
        vfxArchetype: 'beam_sweep',
        energyCost: 100,
        multiplier: 1.32,
        target: 'all_enemies',
        description: 'Deals 132% ATK to all foes, inflicting Heal Block (-55% healing, 2t) and Poison (6% Max HP/t).',
        effect: { type: 'heal_block_and_poison', healBlockChance: 0.75, healBlockValue: 0.55, poisonChance: 0.5, poisonValue: 0.06, duration: 2 },
      },
      visual: {
        bodyShape: 'sprite_blossom', headShape: 'hooded_wraith', accentShape: 'void_tendrils', eyeStyle: 'cyclops',
        primaryColor: '#4a148c', secondaryColor: '#ab47bc', accentColor: '#76ff03',
      },
    },

    // ===================== WAVE 3: APEX MYTHICS (INTERRUPT QUEUE) =====================
    {
      id: 'fire_striker_ashreaper',
      name: 'Ashreaper',
      title: 'Cinder Executioner',
      element: 'fire',
      role: 'Striker',
      rarity: RARITY.MYTHIC,
      wave: 3,
      isApex: true,
      apexTrait: {
        kind: 'extra_turn_on_ult_kill',
        name: 'Executioner Reset',
        description: 'Scoring a KO with Ultimate grants an immediate Extra Turn (1/round).',
      },
      baseStats: { hp: 1050, atk: 184, def: 90, spd: 126, critRate: 0.25, critDmg: 1.75 },
      basicAttack: {
        name: 'Ashen Cleave',
        vfxArchetype: 'dash_slash',
        multiplier: 1.08,
        target: 'single_enemy',
        description: 'Slashes a foe for 108% ATK damage (+25% bonus vs enemies below 55% HP).',
        effect: { type: 'execute_bonus', threshold: 0.55, bonusPct: 0.25 },
      },
      ultimate: {
        name: 'Reaper\'s Eclipse',
        vfxArchetype: 'dash_slash',
        energyCost: 95,
        multiplier: 2.6,
        target: 'single_enemy',
        description: 'Executes a single foe for 260% ATK (+25% vs <60% HP). On KO, triggers an immediate EXTRA TURN (1/round)!',
        effect: { type: 'extra_turn_on_kill', threshold: 0.6, bonusPct: 0.25, burnChance: 0.6, duration: 2, value: 0.08 },
      },
      visual: {
        bodyShape: 'armored_beast', headShape: 'horned_crest', accentShape: 'flame_tail', eyeStyle: 'fierce',
        primaryColor: '#b71c1c', secondaryColor: '#ff6f00', accentColor: '#ffd54f',
      },
    },
    {
      id: 'electric_controller_voltchimera',
      name: 'Voltchimera',
      title: 'Storm Conduit',
      element: 'electric',
      role: 'Controller',
      rarity: RARITY.MYTHIC,
      wave: 3,
      isApex: true,
      apexTrait: {
        kind: 'ult_assist',
        name: 'Synaptic Assist',
        multiplier: 0.35,
        shockChance: 0.25,
        maxPerRound: 1,
        description: 'Whenever an ally casts an Ultimate, fires an immediate 35% ATK Electric Assist Strike + Shock (1/round).',
      },
      baseStats: { hp: 965, atk: 128, def: 96, spd: 112, critRate: 0.14, critDmg: 1.55 },
      basicAttack: {
        name: 'Volt Fang',
        vfxArchetype: 'dash_slash',
        multiplier: 0.95,
        target: 'single_enemy',
        description: 'Strikes a target for 95% ATK with a 35% chance to inflict Shock (2t).',
        effect: { type: 'shock', chance: 0.35, duration: 2, value: 0.07 },
      },
      ultimate: {
        name: 'Tempest Feedback',
        vfxArchetype: 'beam_sweep',
        energyCost: 100,
        multiplier: 1.1,
        target: 'all_enemies',
        description: 'Blasts all foes for 110% ATK (40% Shock 2t) and boosts squad SPD by +10% (2t).',
        effect: { type: 'shock_and_team_spd', shockChance: 0.4, shockValue: 0.07, spdBuff: 0.1, duration: 2 },
      },
      visual: {
        bodyShape: 'sleek_feline', headShape: 'horned_crest', accentShape: 'bolt_wings', eyeStyle: 'glowing',
        primaryColor: '#1a237e', secondaryColor: '#ffd600', accentColor: '#00e5ff',
      },
    },
    {
      id: 'light_support_seraphael',
      name: 'Seraphael',
      title: 'Dawn Seraph',
      element: 'light',
      role: 'Support',
      rarity: RARITY.MYTHIC,
      wave: 3,
      isApex: true,
      apexTrait: {
        kind: 'rebirth_guardian',
        name: 'Celestial Rebirth',
        reviveHpPct: 0.24,
        reviveRage: 20,
        description: 'Automatically revives the first fallen ally at 24% Max HP + 20 Rage (once per battle).',
      },
      baseStats: { hp: 1100, atk: 106, def: 108, spd: 105, critRate: 0.08, critDmg: 1.5 },
      basicAttack: {
        name: 'Radiant Grace',
        vfxArchetype: 'support_aura',
        multiplier: 0,
        target: 'lowest_ally',
        description: 'Restores 7.5% Max HP to the lowest-HP ally and cleanses 1 debuff.',
        effect: { type: 'lowest_ally_heal_cleanse', value: 0.075, cleanse: 1 },
      },
      ultimate: {
        name: 'Aegis of Dawn',
        vfxArchetype: 'support_aura',
        energyCost: 100,
        multiplier: 0,
        target: 'all_allies',
        description: 'Heals all allies for 11% Max HP, grants a 9% Max HP Shield (2t), and bestows Immunity (1t).',
        effect: { type: 'team_heal_shield_immunity', healPct: 0.11, shieldPct: 0.09, duration: 2 },
      },
      visual: {
        bodyShape: 'avian_raptor', headShape: 'sun_helm', accentShape: 'radiant_halo', eyeStyle: 'serene',
        primaryColor: '#f59e0b', secondaryColor: '#fef3c7', accentColor: '#ffffff',
      },
    },
    {
      id: 'nature_tank_sylvaroth',
      name: 'Sylvaroth',
      title: 'World-Tree Warden',
      element: 'nature',
      role: 'Tank',
      rarity: RARITY.MYTHIC,
      wave: 3,
      isApex: true,
      apexTrait: {
        kind: 'bastion_guard',
        name: 'Rooted Bastion',
        threshold: 0.5,
        shieldPct: 0.13,
        maxPerRound: 1,
        description: 'When any ally drops below 50% HP, immediately intercepts with Taunt (1t) and a 13% Max HP Shield on them (1/round).',
      },
      baseStats: { hp: 1300, atk: 102, def: 132, spd: 98, critRate: 0.08, critDmg: 1.5 },
      basicAttack: {
        name: 'Briar Slam',
        vfxArchetype: 'dash_slash',
        multiplier: 0.92,
        target: 'single_enemy',
        description: 'Crushes a front foe for 92% ATK and grants self Thorns (20% reflect, 2t).',
        effect: { type: 'self_thorns', value: 0.2, duration: 2 },
      },
      ultimate: {
        name: 'Canopy Sanctuary',
        vfxArchetype: 'support_aura',
        energyCost: 100,
        multiplier: 0,
        target: 'all_allies',
        description: 'Gains Taunt (2t) & Counter (2t), and blesses all allies with DMG Reduce 16% (2t) & Regen (5% HP, 2t).',
        effect: { type: 'taunt_counter_team_ward', dmgReduce: 0.16, regenPct: 0.05, duration: 2 },
      },
      visual: {
        bodyShape: 'hulking_golem', headShape: 'horned_crest', accentShape: 'vine_crown', eyeStyle: 'glowing',
        primaryColor: '#1b4332', secondaryColor: '#34d399', accentColor: '#f2cf7e',
      },
    },
    {
      id: 'water_controller_thalassor',
      name: 'Thalassor',
      title: 'Abyssal Tidebreaker',
      element: 'water',
      role: 'Controller',
      rarity: RARITY.MYTHIC,
      wave: 3,
      isApex: true,
      apexTrait: {
        kind: 'enemy_ult_rip',
        name: 'Riptide Surge',
        multiplier: 0.34,
        slowValue: 0.16,
        maxPerRound: 1,
        description: 'Whenever an enemy casts an Ultimate, interrupts with a 34% ATK Tidal Riposte that strips 1 buff & inflicts Slow (2t) (1/round).',
      },
      baseStats: { hp: 1040, atk: 126, def: 106, spd: 110, critRate: 0.14, critDmg: 1.55 },
      basicAttack: {
        name: 'Undertow Lash',
        vfxArchetype: 'projectile_volley',
        multiplier: 0.94,
        target: 'single_enemy',
        description: 'Whips a foe for 94% ATK (55% Slow -16% SPD 2t, 40% chance to strip 1 buff).',
        effect: { type: 'slow_and_strip', slowChance: 0.55, slowValue: 0.16, stripChance: 0.4, stripCount: 1, duration: 2 },
      },
      ultimate: {
        name: 'Maelstrom Deluge',
        vfxArchetype: 'sky_drop',
        energyCost: 100,
        multiplier: 1.05,
        target: 'all_enemies',
        description: 'Crashes tidal pillars on all foes for 105% ATK (50% DEF Down 2t, 45% Slow 2t) and strips 1 buff from each.',
        effect: { type: 'aoe_strip_def_down_slow', defDownChance: 0.5, defDownValue: 0.18, slowChance: 0.45, slowValue: 0.16, stripCount: 1, duration: 2 },
      },
      visual: {
        bodyShape: 'serpent_drake', headShape: 'horned_crest', accentShape: 'tidal_fins', eyeStyle: 'glowing',
        primaryColor: '#0c4a6e', secondaryColor: '#38bdf8', accentColor: '#f2cf7e',
      },
    },
    {
      id: 'shadow_striker_noctyss',
      name: 'Noctyss',
      title: 'Eclipse Phantom',
      element: 'shadow',
      role: 'Striker',
      rarity: RARITY.MYTHIC,
      wave: 3,
      isApex: true,
      apexTrait: {
        kind: 'debuff_assist',
        name: 'Phantom Ambush',
        multiplier: 0.5,
        autoCritDebuffs: 2,
        maxPerRound: 1,
        description: 'Whenever an ally inflicts Burn, Poison, or DEF Down, darts in for a 50% ATK Ambush (auto-Crits at ≥2 debuffs) + Heal Block (2t) (1/round).',
      },
      baseStats: { hp: 1010, atk: 180, def: 88, spd: 124, critRate: 0.24, critDmg: 1.75 },
      basicAttack: {
        name: 'Nightfall Shiv',
        vfxArchetype: 'dash_slash',
        multiplier: 1.02,
        target: 'single_enemy',
        description: 'Strikes for 102% ATK (+15% DMG per debuff, max +45%) with 50% chance to inflict Poison (2t).',
        effect: { type: 'debuff_scale_poison', perDebuffPct: 0.15, maxBonusPct: 0.45, poisonChance: 0.5, poisonValue: 0.07, duration: 2 },
      },
      ultimate: {
        name: 'Event Horizon',
        vfxArchetype: 'dash_slash',
        energyCost: 95,
        multiplier: 2.45,
        target: 'single_enemy',
        description: 'Executes a foe for 245% ATK (+20% DMG per debuff, max +60%), inflicts Heal Block (2t), and detonates all active Burn, Poison & Shock effects!',
        effect: { type: 'single_detonate_heal_block', perDebuffPct: 0.2, maxBonusPct: 0.6, detonateMult: 1.15, healBlockChance: 0.9, duration: 2 },
      },
      visual: {
        bodyShape: 'sleek_feline', headShape: 'horned_crest', accentShape: 'shadow_crescent', eyeStyle: 'fierce',
        primaryColor: '#2e1065', secondaryColor: '#c084fc', accentColor: '#f43f5e',
      },
    },
  ];

  const CREATURE_MAP = Object.fromEntries(CREATURES.map((c) => [c.id, c]));

  // ========================================================================
  // PROCEDURAL SVG SPRITE GENERATOR (from data.js with unique instance UIDs)
  // ========================================================================
  let svgInstanceCounter = 0;

  function renderElementalAura(element, uid, starLevel) {
    const el = ELEMENTS[element] || ELEMENTS.fire;
    const ringOpacity = 0.22 + starLevel * 0.08;
    switch (element) {
      case 'fire':
        return `<g opacity="${ringOpacity}">
          <path d="M100,24 C122,48 148,58 144,98 C142,128 124,154 100,162 C76,154 58,128 56,98 C52,58 78,48 100,24 Z" fill="url(#aura_${uid})" />
          <path d="M52,135 Q40,102 60,72 Q58,100 72,115 Z" fill="${el.secondary}" opacity="0.55" />
          <path d="M148,135 Q160,102 140,72 Q142,100 128,115 Z" fill="${el.secondary}" opacity="0.55" />
        </g>`;
      case 'water':
        return `<g opacity="${ringOpacity}">
          <circle cx="100" cy="104" r="62" fill="url(#aura_${uid})" />
          <path d="M36,122 Q68,104 100,122 T164,122" fill="none" stroke="${el.secondary}" stroke-width="3" opacity="0.6" />
          <circle cx="54" cy="64" r="5" fill="${el.secondary}" opacity="0.65" />
          <circle cx="148" cy="76" r="4" fill="${el.secondary}" opacity="0.65" />
          <circle cx="136" cy="52" r="3" fill="#ffffff" opacity="0.6" />
        </g>`;
      case 'nature':
        return `<g opacity="${ringOpacity}">
          <circle cx="100" cy="102" r="60" fill="url(#aura_${uid})" />
          <path d="M44,120 Q52,78 82,66 Q66,94 64,122 Z" fill="${el.secondary}" opacity="0.45" />
          <path d="M156,120 Q148,78 118,66 Q134,94 136,122 Z" fill="${el.secondary}" opacity="0.45" />
        </g>`;
      case 'electric':
        return `<g opacity="${ringOpacity}">
          <circle cx="100" cy="100" r="58" fill="url(#aura_${uid})" />
          <polyline points="42,68 62,82 50,96 70,114" fill="none" stroke="${el.secondary}" stroke-width="3" stroke-linecap="round" />
          <polyline points="158,68 138,82 150,96 130,114" fill="none" stroke="${el.secondary}" stroke-width="3" stroke-linecap="round" />
        </g>`;
      case 'light':
        return `<g opacity="${ringOpacity}">
          <circle cx="100" cy="100" r="64" fill="url(#aura_${uid})" />
          <polygon points="100,26 108,82 164,100 108,118 100,174 92,118 36,100 92,82" fill="${el.secondary}" opacity="0.32" />
        </g>`;
      case 'shadow':
      default:
        return `<g opacity="${ringOpacity}">
          <circle cx="100" cy="102" r="62" fill="url(#aura_${uid})" />
          <path d="M40,140 Q32,88 68,54 Q52,96 64,132 Z" fill="${el.secondary}" opacity="0.45" />
          <path d="M160,140 Q168,88 132,54 Q148,96 136,132 Z" fill="${el.secondary}" opacity="0.45" />
        </g>`;
    }
  }

  function renderAccentLayer(accentShape, secondary, accent) {
    switch (accentShape) {
      case 'magma_plates':
        return `<polygon points="62,84 44,68 58,108" fill="${accent}" /><polygon points="138,84 156,68 142,108" fill="${accent}" /><polygon points="88,74 100,52 112,74" fill="${secondary}" />`;
      case 'flame_tail':
        return `<path d="M126,134 Q166,124 162,82 Q150,96 142,84 Q144,112 120,124 Z" fill="${secondary}" /><path d="M132,128 Q154,118 152,96 Q142,108 128,120 Z" fill="${accent}" />`;
      case 'orbiting_sparks':
        return `<ellipse cx="100" cy="108" rx="58" ry="22" fill="none" stroke="${secondary}" stroke-width="2.5" stroke-dasharray="6 5" transform="rotate(-14 100 108)" /><circle cx="48" cy="96" r="6" fill="${accent}" /><circle cx="152" cy="116" r="5" fill="${secondary}" />`;
      case 'crystal_spikes':
        return `<polygon points="56,96 36,74 62,116" fill="${accent}" /><polygon points="144,96 164,74 138,116" fill="${accent}" /><polygon points="78,76 66,46 92,70" fill="${secondary}" /><polygon points="122,76 134,46 108,70" fill="${secondary}" />`;
      case 'wave_fins':
        return `<path d="M64,98 Q32,84 38,126 Q56,124 68,116 Z" fill="${secondary}" /><path d="M136,98 Q168,84 162,126 Q144,124 132,116 Z" fill="${secondary}" />`;
      case 'flowing_tentacles':
        return `<path d="M74,124 Q64,148 76,164" fill="none" stroke="${secondary}" stroke-width="5" stroke-linecap="round" /><path d="M92,128 Q88,152 96,168" fill="none" stroke="${accent}" stroke-width="5" stroke-linecap="round" /><path d="M108,128 Q114,152 106,168" fill="none" stroke="${accent}" stroke-width="5" stroke-linecap="round" /><path d="M126,124 Q136,148 124,164" fill="none" stroke="${secondary}" stroke-width="5" stroke-linecap="round" />`;
      case 'leaf_canopy':
        return `<ellipse cx="66" cy="72" rx="22" ry="14" fill="${secondary}" transform="rotate(-24 66 72)" /><ellipse cx="134" cy="72" rx="22" ry="14" fill="${secondary}" transform="rotate(24 134 72)" /><ellipse cx="100" cy="60" rx="24" ry="13" fill="${accent}" />`;
      case 'thorn_wings':
        return `<polygon points="74,102 32,68 48,116 74,118" fill="${secondary}" /><polygon points="126,102 168,68 152,116 126,118" fill="${secondary}" /><polygon points="44,86 28,84 44,98" fill="${accent}" /><polygon points="156,86 172,84 156,98" fill="${accent}" />`;
      case 'butterfly_wings':
        return `<path d="M80,104 C44,64 32,102 64,116 C40,124 54,150 82,124 Z" fill="${secondary}" /><path d="M120,104 C156,64 168,102 136,116 C160,124 146,150 118,124 Z" fill="${secondary}" /><circle cx="58" cy="96" r="5" fill="${accent}" /><circle cx="142" cy="96" r="5" fill="${accent}" />`;
      case 'tesla_arcs':
        return `<rect x="44" y="84" width="12" height="34" rx="4" fill="${secondary}" /><rect x="144" y="84" width="12" height="34" rx="4" fill="${secondary}" /><polyline points="50,82 62,62 76,74" fill="none" stroke="${accent}" stroke-width="3" /><polyline points="150,82 138,62 124,74" fill="none" stroke="${accent}" stroke-width="3" />`;
      case 'bolt_wings':
        return `<polygon points="78,100 30,66 56,102 38,122 78,116" fill="${secondary}" /><polygon points="122,100 170,66 144,102 162,122 122,116" fill="${secondary}" /><polyline points="42,84 62,98" stroke="${accent}" stroke-width="3" /><polyline points="158,84 138,98" stroke="${accent}" stroke-width="3" />`;
      case 'twin_bolt_tails':
        return `<polyline points="122,130 148,112 138,102 164,84" fill="none" stroke="${secondary}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" /><polyline points="78,130 52,112 62,102 36,84" fill="none" stroke="${accent}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" />`;
      case 'radiant_halo':
        return `<circle cx="100" cy="70" r="34" fill="none" stroke="${accent}" stroke-width="4" opacity="0.85" /><circle cx="100" cy="70" r="42" fill="none" stroke="${secondary}" stroke-width="2" stroke-dasharray="8 6" />`;
      case 'angelic_wings':
        return `<path d="M78,104 C44,58 28,82 44,114 C36,126 56,136 80,122 Z" fill="${secondary}" /><path d="M122,104 C156,58 172,82 156,114 C164,126 144,136 120,122 Z" fill="${secondary}" />`;
      case 'star_rings':
        return `<ellipse cx="100" cy="102" rx="60" ry="20" fill="none" stroke="${secondary}" stroke-width="2.5" transform="rotate(20 100 102)" /><ellipse cx="100" cy="102" rx="60" ry="20" fill="none" stroke="${accent}" stroke-width="2" transform="rotate(-20 100 102)" />`;
      case 'void_tendrils':
        return `<path d="M62,126 Q34,114 40,80" fill="none" stroke="${secondary}" stroke-width="6" stroke-linecap="round" /><path d="M138,126 Q166,114 160,80" fill="none" stroke="${secondary}" stroke-width="6" stroke-linecap="round" /><circle cx="40" cy="80" r="5" fill="${accent}" /><circle cx="160" cy="80" r="5" fill="${accent}" />`;
      case 'shadow_scythes':
        return `<path d="M72,104 Q30,72 44,132 Q54,110 76,116 Z" fill="${accent}" /><path d="M128,104 Q170,72 156,132 Q146,110 124,116 Z" fill="${accent}" />`;
      case 'bat_wings':
      default:
        return `<path d="M78,102 L34,74 L46,112 L58,104 L68,120 Z" fill="${secondary}" /><path d="M122,102 L166,74 L154,112 L142,104 L132,120 Z" fill="${secondary}" />`;
    }
  }

  function renderBodyLayer(bodyShape, uid, secondary) {
    switch (bodyShape) {
      case 'armored_quadruped':
        return `<rect x="60" y="96" width="80" height="48" rx="18" fill="url(#body_${uid})" /><rect x="64" y="132" width="18" height="26" rx="6" fill="url(#body_${uid})" /><rect x="118" y="132" width="18" height="26" rx="6" fill="url(#body_${uid})" /><path d="M74,108 L126,108 L118,132 L82,132 Z" fill="${secondary}" opacity="0.45" />`;
      case 'sleek_feline':
        return `<path d="M76,102 Q100,88 124,102 L132,146 Q100,156 68,146 Z" fill="url(#body_${uid})" /><path d="M88,108 L112,108 L106,138 L94,138 Z" fill="${secondary}" opacity="0.5" />`;
      case 'floating_wisp':
        return `<path d="M74,106 Q100,84 126,106 Q130,138 100,162 Q70,138 74,106 Z" fill="url(#body_${uid})" /><circle cx="100" cy="122" r="12" fill="${secondary}" opacity="0.6" />`;
      case 'shelled_titan':
        return `<ellipse cx="100" cy="122" rx="44" ry="34" fill="url(#body_${uid})" /><path d="M62,122 Q100,98 138,122" fill="none" stroke="${secondary}" stroke-width="5" /><rect x="68" y="144" width="20" height="16" rx="6" fill="url(#body_${uid})" /><rect x="112" y="144" width="20" height="16" rx="6" fill="url(#body_${uid})" />`;
      case 'serpentine_fin':
        return `<path d="M84,96 Q116,96 118,122 Q120,148 84,158 Q68,142 82,128 Q94,116 84,96 Z" fill="url(#body_${uid})" /><path d="M92,106 Q108,116 96,138" fill="none" stroke="${secondary}" stroke-width="4" stroke-linecap="round" />`;
      case 'jelly_bell':
        return `<path d="M64,118 C64,78 136,78 136,118 Q100,132 64,118 Z" fill="url(#body_${uid})" /><path d="M76,112 C84,94 116,94 124,112" fill="none" stroke="${secondary}" stroke-width="4" opacity="0.65" />`;
      case 'golem_trunk':
        return `<path d="M64,96 L136,96 L128,154 L72,154 Z" fill="url(#body_${uid})" /><rect x="52" y="100" width="16" height="44" rx="7" fill="url(#body_${uid})" /><rect x="132" y="100" width="16" height="44" rx="7" fill="url(#body_${uid})" /><polygon points="100,108 112,124 100,140 88,124" fill="${secondary}" opacity="0.7" />`;
      case 'mantis_blade':
        return `<polygon points="100,92 124,114 114,154 86,154 76,114" fill="url(#body_${uid})" /><polygon points="100,104 110,122 100,142 90,122" fill="${secondary}" opacity="0.6" />`;
      case 'sprite_blossom':
        return `<path d="M78,104 Q100,92 122,104 L134,146 Q100,158 66,146 Z" fill="url(#body_${uid})" /><path d="M84,114 Q100,134 116,114" fill="none" stroke="${secondary}" stroke-width="4" />`;
      case 'mech_colossus':
        return `<polygon points="66,94 134,94 142,126 122,154 78,154 58,126" fill="url(#body_${uid})" /><circle cx="100" cy="122" r="14" fill="${secondary}" opacity="0.85" />`;
      case 'avian_raptor':
        return `<path d="M80,98 Q100,88 120,98 L112,148 L100,160 L88,148 Z" fill="url(#body_${uid})" /><polygon points="100,104 110,126 100,138 90,126" fill="${secondary}" opacity="0.65" />`;
      case 'armored_knight':
      default:
        return `<path d="M68,94 L132,94 L124,154 L76,154 Z" fill="url(#body_${uid})" /><path d="M82,102 L118,102 L100,146 Z" fill="${secondary}" opacity="0.65" />`;
    }
  }

  function renderHeadLayer(headShape, uid, secondary, accent) {
    switch (headShape) {
      case 'horned_crest':
        return `<polygon points="74,64 56,38 84,56" fill="${accent}" /><polygon points="126,64 144,38 116,56" fill="${accent}" /><rect x="72" y="54" width="56" height="44" rx="16" fill="url(#body_${uid})" />`;
      case 'pointed_ears':
        return `<polygon points="74,64 66,34 90,56" fill="url(#body_${uid})" /><polygon points="126,64 134,34 110,56" fill="url(#body_${uid})" /><circle cx="100" cy="76" r="24" fill="url(#body_${uid})" />`;
      case 'lantern_halo':
        return `<circle cx="100" cy="74" r="24" fill="url(#body_${uid})" /><path d="M84,54 Q100,34 116,54" fill="none" stroke="${accent}" stroke-width="4" stroke-linecap="round" />`;
      case 'ice_visor':
        return `<polygon points="70,64 100,44 130,64 124,96 76,96" fill="url(#body_${uid})" /><polygon points="84,52 100,36 116,52" fill="${accent}" />`;
      case 'shark_crest':
        return `<polygon points="92,54 100,30 112,56" fill="${secondary}" /><ellipse cx="100" cy="76" rx="26" ry="22" fill="url(#body_${uid})" />`;
      case 'coral_crown':
        return `<path d="M80,58 L74,40 M92,54 L90,34 M108,54 L110,34 M120,58 L126,40" stroke="${accent}" stroke-width="4.5" stroke-linecap="round" /><circle cx="100" cy="78" r="23" fill="url(#body_${uid})" />`;
      case 'antler_crown':
        return `<path d="M78,58 L62,36 M68,46 L56,48 M122,58 L138,36 M132,46 L144,48" stroke="${secondary}" stroke-width="5" stroke-linecap="round" /><rect x="74" y="54" width="52" height="44" rx="14" fill="url(#body_${uid})" />`;
      case 'petal_hood':
        return `<path d="M68,78 Q100,36 132,78 Q100,104 68,78 Z" fill="${accent}" /><circle cx="100" cy="78" r="21" fill="url(#body_${uid})" />`;
      case 'leaf_ears':
        return `<ellipse cx="68" cy="64" rx="14" ry="7" fill="${secondary}" transform="rotate(-30 68 64)" /><ellipse cx="132" cy="64" rx="14" ry="7" fill="${secondary}" transform="rotate(30 132 64)" /><circle cx="100" cy="76" r="22" fill="url(#body_${uid})" />`;
      case 'coil_helm':
        return `<rect x="74" y="52" width="52" height="44" rx="10" fill="url(#body_${uid})" /><line x1="100" y1="52" x2="100" y2="34" stroke="${accent}" stroke-width="4" /><circle cx="100" cy="34" r="6" fill="${secondary}" />`;
      case 'crest_beak':
        return `<polygon points="82,58 100,34 118,58" fill="${secondary}" /><circle cx="100" cy="74" r="22" fill="url(#body_${uid})" /><polygon points="94,82 106,82 100,94" fill="${accent}" />`;
      case 'antenna_ears':
        return `<polygon points="78,62 66,36 92,56" fill="url(#body_${uid})" /><polygon points="122,62 134,36 108,56" fill="url(#body_${uid})" /><circle cx="66" cy="36" r="4" fill="${accent}" /><circle cx="134" cy="36" r="4" fill="${accent}" /><circle cx="100" cy="76" r="22" fill="url(#body_${uid})" />`;
      case 'sun_helm':
        return `<polygon points="74,56 84,36 100,48 116,36 126,56" fill="${accent}" /><rect x="76" y="54" width="48" height="42" rx="12" fill="url(#body_${uid})" />`;
      case 'crown_crest':
        return `<polygon points="76,58 84,36 100,48 116,36 124,58" fill="${accent}" /><circle cx="100" cy="74" r="22" fill="url(#body_${uid})" />`;
      case 'star_diadem':
        return `<circle cx="100" cy="76" r="22" fill="url(#body_${uid})" /><polygon points="100,40 104,50 114,52 104,56 100,66 96,56 86,52 96,50" fill="${accent}" />`;
      case 'hooded_wraith':
        return `<path d="M72,94 Q72,44 100,40 Q128,44 128,94 Z" fill="url(#body_${uid})" /><ellipse cx="100" cy="76" rx="18" ry="15" fill="#12051f" />`;
      case 'crescent_horns':
      default:
        return `<path d="M74,60 Q62,40 82,42" fill="none" stroke="${accent}" stroke-width="5" stroke-linecap="round" /><path d="M126,60 Q138,40 118,42" fill="none" stroke="${accent}" stroke-width="5" stroke-linecap="round" /><circle cx="100" cy="76" r="22" fill="url(#body_${uid})" />`;
    }
  }

  function renderEyes(eyeStyle, accentColor) {
    switch (eyeStyle) {
      case 'fierce':
        return `<polygon points="82,72 95,77 84,82" fill="${accentColor}" /><polygon points="118,72 105,77 116,82" fill="${accentColor}" /><circle cx="88" cy="77" r="2" fill="#111" /><circle cx="112" cy="77" r="2" fill="#111" />`;
      case 'slit':
        return `<ellipse cx="88" cy="76" rx="6" ry="4.5" fill="${accentColor}" /><ellipse cx="112" cy="76" rx="6" ry="4.5" fill="${accentColor}" /><rect x="87" y="72" width="2" height="8" rx="1" fill="#111" /><rect x="111" y="72" width="2" height="8" rx="1" fill="#111" />`;
      case 'visor':
        return `<rect x="80" y="71" width="40" height="9" rx="4.5" fill="#111" /><rect x="84" y="73.5" width="32" height="4" rx="2" fill="${accentColor}" />`;
      case 'serene':
        return `<path d="M82,77 Q88,71 94,77" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" /><path d="M106,77 Q112,71 118,77" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" />`;
      case 'cyclops':
        return `<ellipse cx="100" cy="76" rx="11" ry="8" fill="#111" /><circle cx="100" cy="76" r="5.5" fill="${accentColor}" /><circle cx="102" cy="74" r="2" fill="#ffffff" />`;
      case 'glowing':
        return `<circle cx="88" cy="76" r="5" fill="${accentColor}" /><circle cx="112" cy="76" r="5" fill="${accentColor}" /><circle cx="88" cy="76" r="2.2" fill="#ffffff" /><circle cx="112" cy="76" r="2.2" fill="#ffffff" />`;
      case 'bright':
      default:
        return `<circle cx="89" cy="76" r="5.5" fill="#111" /><circle cx="111" cy="76" r="5.5" fill="#111" /><circle cx="91" cy="74" r="2.2" fill="#ffffff" /><circle cx="113" cy="74" r="2.2" fill="#ffffff" />`;
    }
  }

  function renderStarBorder(starLevel) {
    const clamped = Math.max(1, Math.min(5, Math.floor(starLevel)));
    const tier = STAR_MULTIPLIERS[clamped];
    const strokeWidth = 3 + clamped * 0.6;
    const starSpacing = 18;
    const startX = 100 - ((clamped - 1) * starSpacing) / 2;

    let starsMarkup = '';
    for (let i = 0; i < clamped; i++) {
      const cx = startX + i * starSpacing;
      const cy = 184;
      starsMarkup += `<polygon points="${cx},${cy - 7} ${cx + 2.2},${cy - 2.2} ${cx + 7.2},${cy - 1.5} ${cx + 3.4},${cy + 2} ${cx + 4.4},${cy + 7} ${cx},${cy + 4.5} ${cx - 4.4},${cy + 7} ${cx - 3.4},${cy + 2} ${cx - 7.2},${cy - 1.5} ${cx - 2.2},${cy - 2.2}" fill="${tier.borderColor}" stroke="#1a1a1a" stroke-width="0.9" />`;
    }

    const cornerOrnaments = clamped >= 4
      ? `<polygon points="10,24 10,10 24,10" fill="none" stroke="${tier.borderColor}" stroke-width="2.5" /><polygon points="190,24 190,10 176,10" fill="none" stroke="${tier.borderColor}" stroke-width="2.5" /><polygon points="10,176 10,190 24,190" fill="none" stroke="${tier.borderColor}" stroke-width="2.5" /><polygon points="190,176 190,190 176,190" fill="none" stroke="${tier.borderColor}" stroke-width="2.5" />`
      : '';

    return `
      <rect x="6" y="6" width="188" height="188" rx="18" fill="none" stroke="${tier.borderColor}" stroke-width="${strokeWidth}" />
      ${cornerOrnaments}
      <rect x="${startX - 14}" y="173" width="${(clamped - 1) * starSpacing + 28}" height="22" rx="11" fill="#0d0d14" opacity="0.82" stroke="${tier.borderColor}" stroke-width="1.2" />
      ${starsMarkup}`;
  }

  const missingSpriteCache = new Set();

  function renderProceduralCreatureSVG(templateId, starLevel = 1, battleMode = false) {
    const creature = CREATURE_MAP[templateId];
    if (!creature) return '';
    const clampedStar = Math.max(1, Math.min(5, Math.floor(starLevel)));
    const el = ELEMENTS[creature.element] || ELEMENTS.fire;
    const v = creature.visual;
    // Unique per-render ID prevents gradient/filter collisions across hidden tabs & duplicate cards
    const uid = `${creature.id}_s${clampedStar}_n${++svgInstanceCounter}`;

    const bgDef = battleMode ? '' : `
        <radialGradient id="bg_${uid}" cx="50%" cy="45%" r="60%">
          <stop offset="0%" stop-color="${el.color}" stop-opacity="0.35" />
          <stop offset="100%" stop-color="${el.bg}" stop-opacity="1" />
        </radialGradient>`;
    const bgRect = battleMode ? '' : `<rect x="6" y="6" width="188" height="188" rx="18" fill="url(#bg_${uid})" />`;
    const starBorder = battleMode ? '' : renderStarBorder(clampedStar);

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" role="img" aria-label="${creature.name}">
      <defs>${bgDef}
        <radialGradient id="aura_${uid}" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="${el.glow}" stop-opacity="0.9" />
          <stop offset="70%" stop-color="${el.color}" stop-opacity="0.35" />
          <stop offset="100%" stop-color="${el.color}" stop-opacity="0" />
        </radialGradient>
        <linearGradient id="body_${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${v.secondaryColor}" />
          <stop offset="55%" stop-color="${v.primaryColor}" />
          <stop offset="100%" stop-color="#14141c" />
        </linearGradient>
        <filter id="shadow_${uid}" x="-15%" y="-15%" width="130%" height="130%">
          <feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="#000000" flood-opacity="0.55" />
        </filter>
      </defs>
      ${bgRect}
      ${renderElementalAura(creature.element, uid, clampedStar)}
      <g filter="url(#shadow_${uid})">
        ${renderAccentLayer(v.accentShape, v.secondaryColor, v.accentColor)}
        ${renderBodyLayer(v.bodyShape, uid, v.secondaryColor)}
        ${renderHeadLayer(v.headShape, uid, v.secondaryColor, v.accentColor)}
        ${renderEyes(v.eyeStyle, v.accentColor)}
      </g>
      ${starBorder}
    </svg>`;
  }

  const BOSS_SPRITE_MAP = Object.freeze({
    boss_aether_leviathan: Object.freeze({
      id: 'boss_aether_leviathan',
      name: 'Aether Leviathan',
      element: 'water',
      fallbackId: 'water_striker_riptide',
    }),
    boss_pyroclast: Object.freeze({
      id: 'boss_pyroclast',
      name: 'Pyroclast',
      element: 'fire',
      fallbackId: 'fire_tank_ignisaur',
    }),
    boss_aethel_nyx: Object.freeze({
      id: 'boss_aethel_nyx',
      name: 'Aethel-Nyx',
      element: 'light',
      fallbackId: 'light_striker_solaris',
    }),
    boss_molten_core: Object.freeze({
      id: 'boss_molten_core',
      name: 'Molten Core',
      element: 'fire',
      fallbackId: 'fire_support_emberling',
    }),
  });

  function _fallbackSprite(imgEl, templateId, starLevel = 1, battleMode = false) {
    if (!imgEl) return;
    if (!imgEl.dataset.pngTried && /\.webp(\?|$)/i.test(imgEl.getAttribute('src') || '')) {
      imgEl.dataset.pngTried = '1';
      imgEl.src = `assets/sprites/${templateId}.png`;
      return;
    }
    imgEl.onerror = null;
    missingSpriteCache.add(templateId);
    const target = !battleMode ? (imgEl.closest('.creature-sprite-frame') || imgEl) : imgEl;
    if (!target || !target.parentNode) return;
    const bossMeta = BOSS_SPRITE_MAP[templateId];
    const fallbackId = bossMeta ? bossMeta.fallbackId : templateId;
    target.outerHTML = renderProceduralCreatureSVG(fallbackId, starLevel, Boolean(battleMode));
  }

  function getCreatureSpritePath(templateId) {
    const creature = CREATURE_MAP[templateId] || BOSS_SPRITE_MAP[templateId];
    const ext = creature?.spriteExt || 'webp';
    return `assets/sprites/${templateId}.${ext}`;
  }

  function renderCreatureSVG(templateId, starLevel = 1, battleModeOrOpts = false) {
    const creature = CREATURE_MAP[templateId] || BOSS_SPRITE_MAP[templateId];
    if (!creature) return '';
    const clampedStar = Math.max(1, Math.min(5, Math.floor(starLevel)));
    const isOptsObj = battleModeOrOpts !== null && typeof battleModeOrOpts === 'object';
    const isBattleMode = battleModeOrOpts === true || Boolean(isOptsObj && battleModeOrOpts.battleMode);
    const isBareMode = Boolean(isOptsObj && (battleModeOrOpts.bare || battleModeOrOpts.portraitOnly));
    const omitFrame = isBattleMode || isBareMode;

    if (creature.useProceduralSvg || missingSpriteCache.has(templateId)) {
      return renderProceduralCreatureSVG(creature.fallbackId || templateId, clampedStar, omitFrame);
    }

    const src = getCreatureSpritePath(templateId);
    const onErrorAttr = `window.AetherReliquary.Data._fallbackSprite(this,'${templateId}',${clampedStar},${omitFrame ? 'true' : 'false'})`;

    if (isBattleMode) {
      return `<img src="${src}" alt="${creature.name}" draggable="false" class="w-full h-full object-contain" style="filter: drop-shadow(0 4px 4px rgba(0,0,0,0.55));" onerror="${onErrorAttr}" />`;
    }

    if (isBareMode) {
      return `<img src="${src}" alt="${creature.name}" draggable="false" class="sprite-bare-img w-full h-full object-contain select-none" onerror="${onErrorAttr}" />`;
    }

    const el = ELEMENTS[creature.element] || ELEMENTS.fire;
    const tier = STAR_MULTIPLIERS[clampedStar] || STAR_MULTIPLIERS[1];
    const borderPx = clampedStar >= 4 ? '2.5px' : '2px';
    const cornerDots = clampedStar >= 4
      ? `<span class="pointer-events-none absolute top-[3%] left-[3%] w-1.5 h-1.5 border-t-2 border-l-2" style="border-color: ${tier.borderColor};"></span><span class="pointer-events-none absolute top-[3%] right-[3%] w-1.5 h-1.5 border-t-2 border-r-2" style="border-color: ${tier.borderColor};"></span><span class="pointer-events-none absolute bottom-[3%] left-[3%] w-1.5 h-1.5 border-b-2 border-l-2" style="border-color: ${tier.borderColor};"></span><span class="pointer-events-none absolute bottom-[3%] right-[3%] w-1.5 h-1.5 border-b-2 border-r-2" style="border-color: ${tier.borderColor};"></span>`
      : '';

    return `<div class="creature-sprite-frame relative w-full h-full rounded-[9%] overflow-hidden select-none" style="background: radial-gradient(circle at 50% 45%, ${el.color}59 0%, ${el.bg} 100%); border: ${borderPx} solid ${tier.borderColor}; box-shadow: inset 0 0 10px ${tier.borderColor}44;">
      ${cornerDots}
      <div class="w-full h-full p-[6%] pb-[14%] flex items-center justify-center">
        <img src="${src}" alt="${creature.name}" draggable="false" class="w-full h-full object-contain" style="filter: drop-shadow(0 3px 4px rgba(0,0,0,0.55));" onerror="${onErrorAttr}" />
      </div>
      <div class="pointer-events-none absolute bottom-[3%] left-1/2 -translate-x-1/2 px-1 py-[1px] rounded-full bg-[#0d0d14]/85 text-[7px] leading-none tracking-tighter whitespace-nowrap" style="border: 1px solid ${tier.borderColor}; color: ${tier.borderColor};">${'★'.repeat(clampedStar)}</div>
    </div>`;
  }

  // ========================================================================
  // CAMPAIGN DEFINITION (4 Chapters × 3 Stages = 12 Playable Encounters)
  // ========================================================================

  const CAMPAIGN_STAGES = [
    // Chapter 1: Ashen Caldera
    {
      id: '1-1', chapter: 1, chapterName: 'Ashen Caldera', name: 'Cinder Outskirts',
      recPower: 2200, rewards: { gold: 320, xp: 200, gems: 40 }, firstClearGems: 150,
      enemies: [
        { templateId: 'fire_support_emberling', slot: 1, level: 1, stars: 1, scale: 0.72 },
        { templateId: 'nature_tank_ironbark',   slot: 0, level: 1, stars: 1, scale: 0.72 },
        { templateId: 'electric_support_ampkit',slot: 4, level: 1, stars: 1, scale: 0.72 },
      ],
    },
    {
      id: '1-2', chapter: 1, chapterName: 'Ashen Caldera', name: 'Scorched Ravine',
      recPower: 3100, rewards: { gold: 420, xp: 280, gems: 50 }, firstClearGems: 180,
      enemies: [
        { templateId: 'fire_tank_ignisaur',     slot: 1, level: 2, stars: 1, scale: 0.78 },
        { templateId: 'fire_striker_pyrolynx',  slot: 3, level: 2, stars: 1, scale: 0.78 },
        { templateId: 'fire_support_emberling', slot: 4, level: 2, stars: 1, scale: 0.78 },
        { templateId: 'electric_tank_voltgolem',slot: 0, level: 2, stars: 1, scale: 0.78 },
      ],
    },
    {
      id: '1-3', chapter: 1, chapterName: 'Ashen Caldera', name: 'Molten Throne', isBoss: true,
      boss: {
        title: 'Volcanic Sovereign',
        passiveId: 'molten_enrage',
        passiveName: 'Molten Enrage',
        passiveDesc: 'At ≤50% HP, enrages for +35% ATK & +25% SPD (3 turns).',
      },
      recPower: 4200, rewards: { gold: 600, xp: 400, gems: 70 }, firstClearGems: 300,
      enemies: [
        { templateId: 'fire_tank_ignisaur',     slot: 1, level: 4, stars: 2, scale: 0.82, isBossUnit: true },
        { templateId: 'water_tank_glacishell',  slot: 0, level: 3, stars: 1, scale: 0.80 },
        { templateId: 'fire_striker_pyrolynx',  slot: 3, level: 3, stars: 1, scale: 0.80 },
        { templateId: 'fire_support_emberling', slot: 4, level: 3, stars: 1, scale: 0.80 },
        { templateId: 'shadow_support_vespera', slot: 5, level: 3, stars: 1, scale: 0.80 },
      ],
    },

    // Chapter 2: Abyssal Trench
    {
      id: '2-1', chapter: 2, chapterName: 'Abyssal Trench', name: 'Coral Shallows',
      recPower: 5200, rewards: { gold: 720, xp: 520, gems: 60 }, firstClearGems: 200,
      enemies: [
        { templateId: 'water_tank_glacishell',  slot: 0, level: 5, stars: 1, scale: 0.77 },
        { templateId: 'water_tank_glacishell',  slot: 2, level: 5, stars: 1, scale: 0.77 },
        { templateId: 'water_striker_riptide',  slot: 3, level: 5, stars: 1, scale: 0.77 },
        { templateId: 'water_support_coralia',  slot: 4, level: 5, stars: 1, scale: 0.77 },
        { templateId: 'nature_support_sylphbud',slot: 5, level: 5, stars: 1, scale: 0.77 },
      ],
    },
    {
      id: '2-2', chapter: 2, chapterName: 'Abyssal Trench', name: 'Riptide Cavern',
      recPower: 6400, rewards: { gold: 880, xp: 640, gems: 70 }, firstClearGems: 220,
      enemies: [
        { templateId: 'water_tank_glacishell',  slot: 1, level: 6, stars: 2, scale: 0.68 },
        { templateId: 'shadow_tank_dreadmaw',   slot: 0, level: 6, stars: 1, scale: 0.68 },
        { templateId: 'water_striker_riptide',  slot: 3, level: 6, stars: 2, scale: 0.68 },
        { templateId: 'water_support_coralia',  slot: 4, level: 6, stars: 1, scale: 0.68 },
        { templateId: 'electric_striker_sparkwing', slot: 5, level: 6, stars: 1, scale: 0.68 },
      ],
    },
    {
      id: '2-3', chapter: 2, chapterName: 'Abyssal Trench', name: 'Leviathan Vault', isBoss: true,
      boss: {
        title: 'Abyssal Bulwark',
        passiveId: 'tidal_aegis',
        passiveName: 'Tidal Aegis',
        passiveDesc: 'Every 3rd turn, raises a 25% Max HP Shield & +25% DEF (2 turns).',
      },
      recPower: 7800, rewards: { gold: 1100, xp: 800, gems: 90 }, firstClearGems: 350,
      enemies: [
        { templateId: 'water_tank_glacishell',  slot: 0, level: 8, stars: 2, scale: 0.64, isBossUnit: true },
        { templateId: 'nature_tank_ironbark',   slot: 1, level: 8, stars: 2, scale: 0.62 },
        { templateId: 'shadow_tank_dreadmaw',   slot: 2, level: 7, stars: 2, scale: 0.62 },
        { templateId: 'water_striker_riptide',  slot: 3, level: 8, stars: 2, scale: 0.62 },
        { templateId: 'water_support_coralia',  slot: 4, level: 8, stars: 2, scale: 0.62 },
        { templateId: 'shadow_support_vespera', slot: 5, level: 7, stars: 2, scale: 0.62 },
      ],
    },

    // Chapter 3: Verdant Storm
    {
      id: '3-1', chapter: 3, chapterName: 'Verdant Storm', name: 'Thornwood Spire',
      recPower: 9400, rewards: { gold: 1300, xp: 980, gems: 80 }, firstClearGems: 250,
      enemies: [
        { templateId: 'nature_tank_ironbark',   slot: 0, level: 10, stars: 2, scale: 0.72 },
        { templateId: 'electric_tank_voltgolem',slot: 2, level: 10, stars: 2, scale: 0.72 },
        { templateId: 'nature_striker_thornmaw',slot: 3, level: 10, stars: 2, scale: 0.72 },
        { templateId: 'nature_support_sylphbud',slot: 4, level: 10, stars: 2, scale: 0.72 },
        { templateId: 'electric_support_ampkit',slot: 5, level: 10, stars: 2, scale: 0.72 },
      ],
    },
    {
      id: '3-2', chapter: 3, chapterName: 'Verdant Storm', name: 'Static Canopy',
      recPower: 11200, rewards: { gold: 1550, xp: 1180, gems: 90 }, firstClearGems: 280,
      enemies: [
        { templateId: 'electric_tank_voltgolem',slot: 0, level: 12, stars: 2, scale: 0.71 },
        { templateId: 'nature_tank_ironbark',   slot: 1, level: 12, stars: 2, scale: 0.71 },
        { templateId: 'light_tank_aegisoul',    slot: 2, level: 12, stars: 2, scale: 0.71 },
        { templateId: 'electric_striker_sparkwing', slot: 3, level: 12, stars: 2, scale: 0.71 },
        { templateId: 'nature_striker_thornmaw',slot: 4, level: 12, stars: 2, scale: 0.71 },
        { templateId: 'electric_support_ampkit',slot: 5, level: 12, stars: 2, scale: 0.71 },
      ],
    },
    {
      id: '3-3', chapter: 3, chapterName: 'Verdant Storm', name: 'Tempest Citadel', isBoss: true,
      boss: {
        title: 'Storm Sovereign',
        passiveId: 'overcharge',
        passiveName: 'Storm Overcharge',
        passiveDesc: 'At ≤50% HP, surges with +30% ATK, +30% SPD & +40 Rage.',
      },
      recPower: 13500, rewards: { gold: 1900, xp: 1450, gems: 120 }, firstClearGems: 450,
      enemies: [
        { templateId: 'electric_tank_voltgolem',slot: 0, level: 14, stars: 3, scale: 0.69 },
        { templateId: 'nature_tank_ironbark',   slot: 1, level: 14, stars: 3, scale: 0.69 },
        { templateId: 'fire_tank_ignisaur',     slot: 2, level: 14, stars: 2, scale: 0.72 },
        { templateId: 'electric_striker_sparkwing', slot: 3, level: 15, stars: 3, scale: 0.72, isBossUnit: true },
        { templateId: 'nature_striker_thornmaw',slot: 4, level: 14, stars: 3, scale: 0.69 },
        { templateId: 'nature_support_sylphbud',slot: 5, level: 14, stars: 3, scale: 0.69 },
      ],
    },

    // Chapter 4: Eclipse Reliquary
    {
      id: '4-1', chapter: 4, chapterName: 'Eclipse Reliquary', name: 'Twilight Bastion',
      recPower: 16200, rewards: { gold: 2200, xp: 1700, gems: 110 }, firstClearGems: 320,
      enemies: [
        { templateId: 'light_tank_aegisoul',    slot: 0, level: 17, stars: 3, scale: 0.68 },
        { templateId: 'shadow_tank_dreadmaw',   slot: 1, level: 17, stars: 3, scale: 0.68 },
        { templateId: 'fire_tank_ignisaur',     slot: 2, level: 17, stars: 3, scale: 0.68 },
        { templateId: 'shadow_striker_nyxblade',slot: 3, level: 17, stars: 3, scale: 0.68 },
        { templateId: 'light_support_lumina',   slot: 4, level: 17, stars: 3, scale: 0.68 },
        { templateId: 'shadow_support_vespera', slot: 5, level: 17, stars: 3, scale: 0.68 },
      ],
    },
    {
      id: '4-2', chapter: 4, chapterName: 'Eclipse Reliquary', name: 'Astral Sanctum',
      recPower: 19500, rewards: { gold: 2600, xp: 2100, gems: 130 }, firstClearGems: 360,
      enemies: [
        { templateId: 'light_tank_aegisoul',    slot: 0, level: 20, stars: 3, scale: 0.80 },
        { templateId: 'shadow_tank_dreadmaw',   slot: 1, level: 20, stars: 3, scale: 0.80 },
        { templateId: 'water_tank_glacishell',  slot: 2, level: 20, stars: 3, scale: 0.80 },
        { templateId: 'light_striker_solaris',  slot: 3, level: 20, stars: 3, scale: 0.80 },
        { templateId: 'shadow_striker_nyxblade',slot: 4, level: 20, stars: 3, scale: 0.80 },
        { templateId: 'water_support_coralia',  slot: 5, level: 20, stars: 3, scale: 0.80 },
      ],
    },
    {
      id: '4-3', chapter: 4, chapterName: 'Eclipse Reliquary', name: 'Crown of Aether', isBoss: true,
      boss: {
        title: 'Eclipse Sovereign',
        passiveId: 'eclipse_dominion',
        passiveName: 'Eclipse Dominion',
        passiveDesc: 'Every 3rd turn gains Shield & Immunity; at ≤50% HP enrages (+35% ATK).',
      },
      recPower: 24000, rewards: { gold: 3400, xp: 2800, gems: 180 }, firstClearGems: 900,
      enemies: [
        { templateId: 'fire_tank_ignisaur',     slot: 0, level: 24, stars: 4, scale: 0.74 },
        { templateId: 'light_tank_aegisoul',    slot: 1, level: 24, stars: 4, scale: 0.74 },
        { templateId: 'shadow_tank_dreadmaw',   slot: 2, level: 24, stars: 4, scale: 0.74 },
        { templateId: 'light_striker_solaris',  slot: 3, level: 25, stars: 4, scale: 0.76 },
        { templateId: 'shadow_striker_nyxblade',slot: 4, level: 25, stars: 4, scale: 0.78, isBossUnit: true },
        { templateId: 'water_support_coralia',  slot: 5, level: 24, stars: 4, scale: 0.74 },
      ],
    },

    // Chapter 5: Sovereign Citadel (Wave 2 Controllers & Wave 3 Apex Mythics)
    {
      id: '5-1', chapter: 5, chapterName: 'Sovereign Citadel', name: 'Citadel Gate',
      recPower: 26500, rewards: { gold: 3800, xp: 3100, gems: 190 }, firstClearGems: 420,
      enemies: [
        { templateId: 'nature_controller_briarheart', slot: 0, level: 27, stars: 4, scale: 0.85 },
        { templateId: 'water_controller_frostveil',   slot: 1, level: 27, stars: 4, scale: 0.85 },
        { templateId: 'electric_controller_voltpulse',slot: 2, level: 27, stars: 4, scale: 0.85 },
        { templateId: 'fire_controller_cinderhex',    slot: 3, level: 28, stars: 4, scale: 0.85 },
        { templateId: 'light_controller_solstride',   slot: 4, level: 27, stars: 4, scale: 0.85 },
        { templateId: 'shadow_controller_umbravex',   slot: 5, level: 28, stars: 4, scale: 0.85 },
      ],
    },
    {
      id: '5-2', chapter: 5, chapterName: 'Sovereign Citadel', name: 'Vault of Echoes',
      recPower: 30000, rewards: { gold: 4300, xp: 3500, gems: 210 }, firstClearGems: 460,
      enemies: [
        { templateId: 'nature_tank_sylvaroth',        slot: 0, level: 29, stars: 4, scale: 0.95 },
        { templateId: 'water_controller_thalassor',   slot: 1, level: 29, stars: 4, scale: 0.95 },
        { templateId: 'fire_controller_cinderhex',    slot: 2, level: 29, stars: 4, scale: 0.95 },
        { templateId: 'shadow_striker_noctyss',       slot: 3, level: 30, stars: 4, scale: 0.95 },
        { templateId: 'light_controller_solstride',   slot: 4, level: 29, stars: 4, scale: 0.95 },
        { templateId: 'light_support_seraphael',      slot: 5, level: 29, stars: 4, scale: 0.95 },
      ],
    },
    {
      id: '5-3', chapter: 5, chapterName: 'Sovereign Citadel', name: 'Throne of the Apex', isBoss: true,
      boss: {
        title: 'Sovereign Storm-Engine',
        passiveId: 'overcharge',
        passiveName: 'Storm Overcharge',
        passiveDesc: 'At ≤50% HP, surges with +30% ATK, +30% SPD & +40 Rage.',
      },
      recPower: 34000, rewards: { gold: 5200, xp: 4200, gems: 260 }, firstClearGems: 1100,
      enemies: [
        { templateId: 'nature_tank_sylvaroth',          slot: 0, level: 31, stars: 4, scale: 0.96 },
        { templateId: 'water_controller_thalassor',     slot: 1, level: 31, stars: 4, scale: 0.96 },
        { templateId: 'fire_striker_ashreaper',         slot: 2, level: 31, stars: 4, scale: 0.96 },
        { templateId: 'electric_controller_voltchimera',slot: 3, level: 32, stars: 4, scale: 1.00, isBossUnit: true },
        { templateId: 'shadow_striker_noctyss',         slot: 4, level: 31, stars: 4, scale: 0.96 },
        { templateId: 'light_support_seraphael',        slot: 5, level: 31, stars: 4, scale: 0.96 },
      ],
    },
  ];

  // ========================================================================
  // RELICS (EQUIPMENT) — 4 Slots, 4 2-Piece Sets, 3 Rarities, +0 to +5
  // ========================================================================

  const RELIC_SLOT_ORDER = Object.freeze(['weapon', 'armor', 'charm', 'core']);

  const RELIC_SLOTS = Object.freeze({
    weapon: Object.freeze({
      id: 'weapon',
      name: 'Weapon',
      stat: 'atk',
      statLabel: 'ATK',
      icon: '⚔️',
      baseByRarity: Object.freeze({
        [RARITY.RARE]: 32,
        [RARITY.EPIC]: 54,
        [RARITY.MYTHIC]: 86,
      }),
    }),
    armor: Object.freeze({
      id: 'armor',
      name: 'Armor',
      stat: 'def',
      statLabel: 'DEF',
      icon: '🛡️',
      baseByRarity: Object.freeze({
        [RARITY.RARE]: 28,
        [RARITY.EPIC]: 48,
        [RARITY.MYTHIC]: 76,
      }),
    }),
    charm: Object.freeze({
      id: 'charm',
      name: 'Charm',
      stat: 'spd',
      statLabel: 'SPD',
      icon: '🪶',
      baseByRarity: Object.freeze({
        [RARITY.RARE]: 10,
        [RARITY.EPIC]: 17,
        [RARITY.MYTHIC]: 26,
      }),
    }),
    core: Object.freeze({
      id: 'core',
      name: 'Core',
      stat: 'hp',
      statLabel: 'HP',
      icon: '💠',
      baseByRarity: Object.freeze({
        [RARITY.RARE]: 260,
        [RARITY.EPIC]: 440,
        [RARITY.MYTHIC]: 700,
      }),
    }),
  });

  const RELIC_SETS = Object.freeze({
    fury: Object.freeze({
      id: 'fury',
      name: 'Fury',
      icon: '🔥',
      stat: 'atk',
      bonusPct: 0.20,
      bonuses: Object.freeze([
        Object.freeze({ stat: 'atk', kind: 'pct', value: 0.20 }),
        Object.freeze({ stat: 'critRate', kind: 'pct', value: 0.06 }),
      ]),
      bonusLabel: '+20% ATK & +6% CRIT',
      badgeClass: 'bg-rose-500/20 border-rose-400/45 text-rose-200',
      accent: '#fb7185',
    }),
    bastion: Object.freeze({
      id: 'bastion',
      name: 'Bastion',
      icon: '🏰',
      stat: 'def',
      bonusPct: 0.25,
      bonuses: Object.freeze([
        Object.freeze({ stat: 'def', kind: 'pct', value: 0.25 }),
        Object.freeze({ stat: 'hp', kind: 'pct', value: 0.10 }),
      ]),
      bonusLabel: '+25% DEF & +10% HP',
      badgeClass: 'bg-sky-500/20 border-sky-400/45 text-sky-200',
      accent: '#38bdf8',
    }),
    zephyr: Object.freeze({
      id: 'zephyr',
      name: 'Zephyr',
      icon: '🌪️',
      stat: 'spd',
      bonusPct: 0.15,
      bonuses: Object.freeze([
        Object.freeze({ stat: 'spd', kind: 'pct', value: 0.15 }),
        Object.freeze({ stat: 'atk', kind: 'pct', value: 0.10 }),
      ]),
      bonusLabel: '+15% SPD & +10% ATK',
      badgeClass: 'bg-cyan-500/20 border-cyan-400/45 text-cyan-200',
      accent: '#22d3ee',
    }),
    vitality: Object.freeze({
      id: 'vitality',
      name: 'Vitality',
      icon: '💚',
      stat: 'hp',
      bonusPct: 0.22,
      bonuses: Object.freeze([
        Object.freeze({ stat: 'hp', kind: 'pct', value: 0.22 }),
        Object.freeze({ stat: 'def', kind: 'pct', value: 0.10 }),
      ]),
      bonusLabel: '+22% HP & +10% DEF',
      badgeClass: 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200',
      accent: '#34d399',
    }),
    vampiric: Object.freeze({
      id: 'vampiric',
      name: 'Vampiric',
      icon: '🩸',
      isMechanical: true,
      stat: 'atk',
      bonusPct: 0.12,
      bonuses: Object.freeze([
        Object.freeze({ stat: 'atk', kind: 'pct', value: 0.12 }),
      ]),
      mechanicalEffect: Object.freeze({ lifestealPct: 0.18 }),
      mechanicalLabel: '18% Lifesteal on skill hits',
      bonusLabel: '+12% ATK • 18% Lifesteal',
      badgeClass: 'bg-rose-500/20 border-rose-400/55 text-rose-200',
      accent: '#f43f5e',
    }),
    surge: Object.freeze({
      id: 'surge',
      name: 'Surge',
      icon: '⚡',
      isMechanical: true,
      stat: 'spd',
      bonusPct: 0.08,
      bonuses: Object.freeze([
        Object.freeze({ stat: 'spd', kind: 'pct', value: 0.08 }),
      ]),
      mechanicalEffect: Object.freeze({ startRage: 35 }),
      mechanicalLabel: '+35 Starting Rage at battle start',
      bonusLabel: '+8% SPD • +35 Start Rage',
      badgeClass: 'bg-amber-500/20 border-amber-400/55 text-amber-200',
      accent: '#f59e0b',
    }),
    aegis: Object.freeze({
      id: 'aegis',
      name: 'Aegis',
      icon: '🛡️',
      isMechanical: true,
      stat: 'hp',
      bonusPct: 0.12,
      bonuses: Object.freeze([
        Object.freeze({ stat: 'hp', kind: 'pct', value: 0.12 }),
      ]),
      mechanicalEffect: Object.freeze({ startShieldPct: 0.16 }),
      mechanicalLabel: '16% Max HP Shield (2t) at battle start',
      bonusLabel: '+12% HP • 16% Start Shield',
      badgeClass: 'bg-yellow-500/20 border-yellow-300/55 text-yellow-100',
      accent: '#f2cf7e',
    }),
    ruin: Object.freeze({
      id: 'ruin',
      name: 'Ruin',
      icon: '💀',
      isMechanical: true,
      stat: 'critDmg',
      bonusPct: 0.12,
      bonuses: Object.freeze([
        Object.freeze({ stat: 'critDmg', kind: 'pct', value: 0.12 }),
      ]),
      mechanicalEffect: Object.freeze({ vsDebuffedPct: 0.15 }),
      mechanicalLabel: '+15% DMG vs debuffed enemies',
      bonusLabel: '+12% CDMG • +15% vs Debuffed',
      badgeClass: 'bg-purple-500/20 border-purple-400/55 text-purple-200',
      accent: '#c084fc',
    }),
  });

  const RELIC_SUBSTAT_DEFS = Object.freeze({
    atkPct: Object.freeze({
      id: 'atkPct',
      stat: 'atk',
      kind: 'pct',
      label: 'ATK',
      baseByRarity: Object.freeze({ [RARITY.RARE]: 0.04, [RARITY.EPIC]: 0.06, [RARITY.MYTHIC]: 0.09 }),
    }),
    hpPct: Object.freeze({
      id: 'hpPct',
      stat: 'hp',
      kind: 'pct',
      label: 'HP',
      baseByRarity: Object.freeze({ [RARITY.RARE]: 0.05, [RARITY.EPIC]: 0.08, [RARITY.MYTHIC]: 0.11 }),
    }),
    defPct: Object.freeze({
      id: 'defPct',
      stat: 'def',
      kind: 'pct',
      label: 'DEF',
      baseByRarity: Object.freeze({ [RARITY.RARE]: 0.05, [RARITY.EPIC]: 0.08, [RARITY.MYTHIC]: 0.11 }),
    }),
    spd: Object.freeze({
      id: 'spd',
      stat: 'spd',
      kind: 'flat',
      label: 'SPD',
      baseByRarity: Object.freeze({ [RARITY.RARE]: 3, [RARITY.EPIC]: 5, [RARITY.MYTHIC]: 7 }),
    }),
    critRate: Object.freeze({
      id: 'critRate',
      stat: 'critRate',
      kind: 'pct',
      label: 'CRIT',
      baseByRarity: Object.freeze({ [RARITY.RARE]: 0.03, [RARITY.EPIC]: 0.05, [RARITY.MYTHIC]: 0.075 }),
    }),
    critDmg: Object.freeze({
      id: 'critDmg',
      stat: 'critDmg',
      kind: 'pct',
      label: 'CDMG',
      baseByRarity: Object.freeze({ [RARITY.RARE]: 0.06, [RARITY.EPIC]: 0.10, [RARITY.MYTHIC]: 0.15 }),
    }),
  });

  const RELIC_SUBSTAT_COUNTS = Object.freeze({
    [RARITY.RARE]: 1,
    [RARITY.EPIC]: 2,
    [RARITY.MYTHIC]: 3,
  });

  const RELIC_SLOT_SUBSTAT_POOL = Object.freeze({
    weapon: Object.freeze(['critRate', 'critDmg', 'atkPct', 'spd', 'hpPct']),
    armor: Object.freeze(['hpPct', 'defPct', 'spd', 'atkPct', 'critRate']),
    charm: Object.freeze(['critRate', 'critDmg', 'atkPct', 'hpPct', 'defPct']),
    core: Object.freeze(['atkPct', 'defPct', 'spd', 'critRate', 'critDmg', 'hpPct']),
  });

  const RELIC_TEMPLATES = Object.freeze({
    fury: Object.freeze({
      weapon: 'Fury Blade',
      armor: 'Fury Plate',
      charm: 'Fury Talisman',
      core: 'Fury Heart',
    }),
    bastion: Object.freeze({
      weapon: 'Bastion Halberd',
      armor: 'Bastion Aegis',
      charm: 'Bastion Sigil',
      core: 'Bastion Core',
    }),
    zephyr: Object.freeze({
      weapon: 'Zephyr Fang',
      armor: 'Zephyr Cloak',
      charm: 'Zephyr Plume',
      core: 'Zephyr Prism',
    }),
    vitality: Object.freeze({
      weapon: 'Vitality Glaive',
      armor: 'Vitality Mail',
      charm: 'Vitality Pendant',
      core: 'Vitality Seed',
    }),
    vampiric: Object.freeze({
      weapon: 'Bloodfang Blade',
      armor: 'Crimson Shroud',
      charm: 'Sanguine Chalice',
      core: 'Vampiric Heart',
    }),
    surge: Object.freeze({
      weapon: 'Surge Katana',
      armor: 'Kinetic Vest',
      charm: 'Dynamo Coil',
      core: 'Tempest Core',
    }),
    aegis: Object.freeze({
      weapon: 'Aegis Lance',
      armor: 'Sanctum Plate',
      charm: 'Bulwark Crest',
      core: 'Sanctuary Orb',
    }),
    ruin: Object.freeze({
      weapon: 'Ruin Scythe',
      armor: 'Hexed Mantle',
      charm: 'Cursed Sigil',
      core: 'Eclipse Core',
    }),
  });

  const RELIC_CONFIG = Object.freeze({
    MAX_LEVEL: 5,
    LEVEL_SCALING_PER_STEP: 0.22,
    SUBSTAT_SCALING_PER_STEP: 0.16,
    SET_PIECE_REQUIREMENT: 2,
    ENHANCE_BASE_GOLD: Object.freeze({
      [RARITY.RARE]: 100,
      [RARITY.EPIC]: 170,
      [RARITY.MYTHIC]: 280,
    }),
    ENHANCE_GOLD_STEP_MULT: 0.55,
    SALVAGE_BASE_GOLD: Object.freeze({
      [RARITY.RARE]: 60,
      [RARITY.EPIC]: 140,
      [RARITY.MYTHIC]: 320,
    }),
    SALVAGE_DUST_BY_RARITY: Object.freeze({
      [RARITY.RARE]: 15,
      [RARITY.EPIC]: 35,
      [RARITY.MYTHIC]: 75,
    }),
    SALVAGE_ENHANCE_REFUND_RATIO: 0.5,
    FORGE_RECIPES: Object.freeze({
      epic_random: Object.freeze({ id: 'epic_random', rarity: RARITY.EPIC, dust: 60, gold: 450, targetedSlot: false, label: 'Epic Random Slot' }),
      epic_slot: Object.freeze({ id: 'epic_slot', rarity: RARITY.EPIC, dust: 90, gold: 650, targetedSlot: true, label: 'Epic Chosen Slot' }),
      mythic_random: Object.freeze({ id: 'mythic_random', rarity: RARITY.MYTHIC, dust: 160, gold: 1200, targetedSlot: false, label: 'Mythic Random Slot' }),
      mythic_slot: Object.freeze({ id: 'mythic_slot', rarity: RARITY.MYTHIC, dust: 220, gold: 1600, targetedSlot: true, label: 'Mythic Chosen Slot' }),
    }),
  });

  const RELIC_DROP_RATES_BY_CHAPTER = Object.freeze({
    1: Object.freeze({ [RARITY.RARE]: 0.82, [RARITY.EPIC]: 0.16, [RARITY.MYTHIC]: 0.02 }),
    2: Object.freeze({ [RARITY.RARE]: 0.60, [RARITY.EPIC]: 0.33, [RARITY.MYTHIC]: 0.07 }),
    3: Object.freeze({ [RARITY.RARE]: 0.38, [RARITY.EPIC]: 0.45, [RARITY.MYTHIC]: 0.17 }),
    4: Object.freeze({ [RARITY.RARE]: 0.20, [RARITY.EPIC]: 0.50, [RARITY.MYTHIC]: 0.30 }),
    5: Object.freeze({ [RARITY.RARE]: 0.10, [RARITY.EPIC]: 0.50, [RARITY.MYTHIC]: 0.40 }),
  });

  function getRelicName(setId, slotId) {
    const named = RELIC_TEMPLATES[setId]?.[slotId];
    if (named) return named;
    const setObj = RELIC_SETS[setId];
    const slotObj = RELIC_SLOTS[slotId];
    return `${setObj?.name || 'Aether'} ${slotObj?.name || 'Relic'}`;
  }

  function getRelicMainStat(relic, levelOverride = null) {
    if (!relic) return { stat: 'atk', label: 'ATK', value: 0 };
    const slotDef = RELIC_SLOTS[relic.slot];
    if (!slotDef) return { stat: 'atk', label: 'ATK', value: 0 };
    const base = slotDef.baseByRarity[relic.rarity] ?? slotDef.baseByRarity[RARITY.RARE];
    const lvl = Math.max(0, Math.min(RELIC_CONFIG.MAX_LEVEL, Number(levelOverride ?? relic.level ?? 0)));
    const value = Math.round(base * (1 + lvl * RELIC_CONFIG.LEVEL_SCALING_PER_STEP));
    return {
      stat: slotDef.stat,
      label: slotDef.statLabel,
      value,
    };
  }

  function _createSeededRng(seedStr) {
    let h = 2166136261 >>> 0;
    const str = String(seedStr || 'aether_relic');
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return () => {
      h += 0x6D2B79F5;
      let t = Math.imul(h ^ (h >>> 15), 1 | h);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function generateRelicSubstats(slot, rarity = RARITY.RARE, rng = Math.random) {
    const count = RELIC_SUBSTAT_COUNTS[rarity] ?? 1;
    const pool = [...(RELIC_SLOT_SUBSTAT_POOL[slot] || Object.keys(RELIC_SUBSTAT_DEFS))];
    const chosen = [];

    for (let i = 0; i < count && pool.length > 0; i++) {
      const idx = Math.floor(rng() * pool.length);
      const subId = pool.splice(idx, 1)[0];
      const def = RELIC_SUBSTAT_DEFS[subId];
      if (!def) continue;
      const base = def.baseByRarity[rarity] ?? def.baseByRarity[RARITY.RARE];
      const variance = 0.92 + rng() * 0.16;
      const baseValue = def.kind === 'flat'
        ? Math.max(1, Math.round(base * variance))
        : Number((base * variance).toFixed(3));
      chosen.push({ id: subId, baseValue });
    }
    return chosen;
  }

  function formatRelicSubstatValue(def, value) {
    if (!def) return '';
    if (def.kind === 'flat') return `+${Math.round(value)} ${def.label}`;
    const pct = value * 100;
    const pctText = Number.isInteger(Number(pct.toFixed(1))) ? String(Math.round(pct)) : pct.toFixed(1);
    return `+${pctText}% ${def.label}`;
  }

  function getRelicSubstats(relic, levelOverride = null) {
    if (!relic) return [];
    const lvl = Math.max(0, Math.min(RELIC_CONFIG.MAX_LEVEL, Number(levelOverride ?? relic.level ?? 0)));
    const scale = 1 + lvl * RELIC_CONFIG.SUBSTAT_SCALING_PER_STEP;

    const rawList = Array.isArray(relic.substats) && relic.substats.length > 0
      ? relic.substats
      : generateRelicSubstats(relic.slot, relic.rarity, _createSeededRng(relic.uid || `${relic.setId}_${relic.slot}`));

    const results = [];
    for (const entry of rawList) {
      const def = RELIC_SUBSTAT_DEFS[entry?.id];
      if (!def) continue;
      const baseVal = Number(entry.baseValue);
      if (!Number.isFinite(baseVal) || baseVal <= 0) continue;
      const scaledVal = def.kind === 'flat'
        ? Math.max(1, Math.round(baseVal * scale))
        : Number((baseVal * scale).toFixed(4));
      results.push({
        id: def.id,
        stat: def.stat,
        kind: def.kind,
        label: def.label,
        value: scaledVal,
        formatted: formatRelicSubstatValue(def, scaledVal),
      });
    }
    return results;
  }

  function getRelicSalvageValue(relic) {
    if (!relic) return 0;
    const baseSalvage = RELIC_CONFIG.SALVAGE_BASE_GOLD[relic.rarity] ?? RELIC_CONFIG.SALVAGE_BASE_GOLD[RARITY.RARE];
    const enhanceBase = RELIC_CONFIG.ENHANCE_BASE_GOLD[relic.rarity] ?? RELIC_CONFIG.ENHANCE_BASE_GOLD[RARITY.RARE];
    const lvl = Math.max(0, Math.min(RELIC_CONFIG.MAX_LEVEL, Math.floor(Number(relic.level || 0))));
    let investedGold = 0;
    for (let step = 0; step < lvl; step++) {
      investedGold += Math.round(enhanceBase * (1 + step * RELIC_CONFIG.ENHANCE_GOLD_STEP_MULT));
    }
    return Math.round(baseSalvage + investedGold * RELIC_CONFIG.SALVAGE_ENHANCE_REFUND_RATIO);
  }

  function getRelicSalvageDust(relic) {
    if (!relic) return 0;
    const baseDust = RELIC_CONFIG.SALVAGE_DUST_BY_RARITY[relic.rarity] ?? RELIC_CONFIG.SALVAGE_DUST_BY_RARITY[RARITY.RARE];
    const lvl = Math.max(0, Math.min(RELIC_CONFIG.MAX_LEVEL, Math.floor(Number(relic.level || 0))));
    return baseDust + lvl * 5;
  }

  function getRelicSetEmblemPath(setId) {
    return `assets/ui/relics/relic_${setId}.webp`;
  }

  function renderRelicSetEmblemHTML(setId, sizeClass = 'w-5 h-5') {
    const setDef = RELIC_SETS[setId];
    if (!setDef) return '';
    const src = getRelicSetEmblemPath(setId);
    const safeIcon = renderIconGlyph(setDef.icon || 'relic', 'rq-icon-brass');
    return `<span class="relic-emblem-wrap inline-flex items-center justify-center shrink-0 ${sizeClass}" title="${setDef.name} Set"><img src="${src}" alt="${setDef.name}" draggable="false" class="relic-emblem-img w-full h-full object-contain" onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.style.display='inline-flex';" /><span class="relic-emblem-fallback items-center justify-center leading-none" style="display:none;">${safeIcon}</span></span>`;
  }

  // ========================================================================
  // SHARED ANTIQUE-BRASS INLINE SVG ICON REGISTRY (Draconic Obsidian & Runic Gold)
  // Crisp viewBox="0 0 24 24" SVGs using currentColor (zero duplicate gradient IDs).
  // ========================================================================

  const UI_ICONS = Object.freeze({
    // --- 6 Faceted Element Emblems ---
    el_fire: '<path fill="currentColor" d="M12.6 2.2c.5 3.1-1.9 4.9-2.8 6.8-.7 1.5.1 2.7 1 3.3-.2-1.8.9-3.4 2.4-4.6 2.9 2.1 4.6 5.2 4.3 8.4-.3 3.1-2.8 5.7-5.8 5.7s-5.7-2.4-5.9-5.6c-.2-3.4 1.8-6.4 4.1-9.2 1.1-1.4 2.3-2.9 2.7-4.8Z"/><path fill="#0d0c0b" fill-opacity="0.45" d="M12 13.4c1.4 1.3 2.1 2.6 1.9 4.1-.2 1.4-1.2 2.4-2.3 2.4-1.2 0-2.1-1-2.1-2.3 0-1.6 1-2.9 2.5-4.2Z"/>',
    el_water: '<path fill="currentColor" d="M12 2.3 6.2 10.6a7.1 7.1 0 0 0-1.3 4.1C4.9 18.7 8.1 21.8 12 21.8s7.1-3.1 7.1-7.1c0-1.5-.5-2.9-1.3-4.1L12 2.3Z"/><path fill="none" stroke="#0d0c0b" stroke-opacity="0.45" stroke-width="1.6" stroke-linecap="round" d="M8.8 14.5c.3 2.1 1.8 3.4 3.7 3.6"/><path fill="#ffffff" fill-opacity="0.35" d="M12 5.3 9.3 10.5l2.7 1.5 2.7-1.5L12 5.3Z"/>',
    el_nature: '<path fill="currentColor" d="M19.8 4.2C12.2 4.4 6.1 8.4 4.8 16.2l-1.5 3.4 1.6 1.1 2.4-2.6c6.8 1.4 12.6-3.7 12.5-13.9Z"/><path fill="none" stroke="#0d0c0b" stroke-opacity="0.52" stroke-width="1.7" stroke-linecap="round" d="M7.2 17.2c3.3-3.4 6.5-6.4 9.8-9.2M10.4 14l3.5.3M12.6 11.7l.2-3"/>',
    el_electric: '<path fill="currentColor" d="M13.8 2 5.2 13.1h5.6L9.4 22l9.4-11.5h-5.6L13.8 2Z"/><path fill="#ffffff" fill-opacity="0.28" d="M12.8 5.2 8.2 11.4h3.2l1.4-6.2Z"/>',
    el_light: '<path fill="currentColor" d="M12 2 14.2 7.5 19.7 5.3 16.8 10.5 22 12l-5.2 1.5 2.9 5.2-5.5-2.2L12 22l-2.2-5.5-5.5 2.2 2.9-5.2L2 12l5.2-1.5-2.9-5.2 5.5 2.2L12 2Z"/><polygon fill="#0d0c0b" fill-opacity="0.4" points="12 8.6 15.4 12 12 15.4 8.6 12"/>',
    el_shadow: '<path fill="currentColor" d="M15.8 3.2A9.1 9.1 0 1 0 20.8 16a7.3 7.3 0 0 1-8.5-9.8c.5-1.1 1.7-2.2 3.5-3Z"/><polygon fill="currentColor" points="18.2 5.5 19.2 8 21.7 9 19.2 10 18.2 12.5 17.2 10 14.7 9 17.2 8"/>',

    // --- Currencies & Loot ---
    gold: '<polygon fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" points="8 3 16 3 21 8 21 16 16 21 8 21 3 16 3 8"/><polygon fill="currentColor" points="12 7.2 16 12 12 16.8 8 12"/>',
    xp: '<path fill="currentColor" d="M12 2.4 14.4 9.6 21.6 12l-7.2 2.4L12 21.6l-2.4-7.2L2.4 12l7.2-2.4L12 2.4Z"/><circle fill="currentColor" cx="18.5" cy="5.5" r="1.4"/><circle fill="currentColor" cx="5.5" cy="18.5" r="1.2"/>',
    gem: '<polygon fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" points="12 2.2 19.2 8.2 16.4 21.4 7.6 21.4 4.8 8.2"/><path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" d="M4.8 8.2h14.4M12 2.2 8.8 8.2 12 21.4l3.2-13.2L12 2.2Z"/>',
    dust: '<path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M9.5 3h5M10.5 3v4.4L5.8 16.8a3 3 0 0 0 2.7 4.2h7a3 3 0 0 0 2.7-4.2L13.5 7.4V3"/><path fill="currentColor" fill-opacity="0.35" d="M7.8 15.2h8.4l1.2 2.4a1.6 1.6 0 0 1-1.4 2.4H8a1.6 1.6 0 0 1-1.4-2.4l1.2-2.4Z"/><circle fill="currentColor" cx="12" cy="12.4" r="1"/>',
    ticket: '<path fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M4 7.5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2.4a2.1 2.1 0 0 0 0 4.2v2.4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2.4a2.1 2.1 0 0 0 0-4.2V7.5Z"/><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="2 2.2" d="M9.5 6.2v11.6"/><polygon fill="currentColor" points="14.8 9.2 16.8 12 14.8 14.8 12.8 12"/>',
    token: '<circle fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.8" cx="12" cy="12" r="8.8"/><polygon fill="currentColor" points="12 6.4 13.7 10 17.6 10.5 14.7 13.1 15.5 17 12 15.1 8.5 17 9.3 13.1 6.4 10.5 10.3 10"/>',
    shard: '<polygon fill="currentColor" fill-opacity="0.26" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" points="12 2 18.2 9.4 12 22 5.8 9.4"/><path fill="none" stroke="currentColor" stroke-width="1.4" d="M12 2v20M5.8 9.4h12.4"/>',
    chest: '<path fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M3.5 9.5 6 5.5h12l2.5 4v9a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5v-9Z"/><path fill="none" stroke="currentColor" stroke-width="1.8" d="M3.5 10.5h17"/><rect fill="currentColor" x="10.2" y="9.2" width="3.6" height="4.2" rx="0.8"/>',

    // --- Navigation & Modes ---
    map: '<polygon fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" points="3.2 6.2 9 3.6 15 6.2 20.8 3.6 20.8 17.8 15 20.4 9 17.8 3.2 20.4"/><path fill="none" stroke="currentColor" stroke-width="1.6" d="M9 3.6v14.2M15 6.2v14.2"/>',
    spire: '<path fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M12 2.2 15.6 8l-1.1 13H9.5L8.4 8 12 2.2Z"/><path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" d="M6.5 21h11M9.4 12.2h5.2M9.2 16.5h5.6"/><circle fill="currentColor" cx="12" cy="7.5" r="1.2"/>',
    dragon: '<path fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M5 5.5 9 8.2 12 4l3 4.2 4-2.7-1.6 6.4L20 15l-4.2 1.8L12 21l-3.8-4.2L4 15l2.6-3.1L5 5.5Z"/><path fill="currentColor" d="M9.6 12.2 11.4 13l-1.3 1.1-.5-1.9Zm4.8 0-.5 1.9-1.3-1.1 1.8-.8Z"/>',
    swords: '<path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M4.5 4.5 15.5 15.5M19.5 4.5 8.5 15.5M13.5 17.5 17.5 13.5M6.5 13.5 10.5 17.5M16.2 16.2 19.5 19.5M7.8 16.2 4.5 19.5M4.5 4.5l3.8.6M19.5 4.5l-3.8.6"/>',
    shield: '<path fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M12 2.6 19.5 5.5v6.2c0 4.8-3.2 8.2-7.5 9.8-4.3-1.6-7.5-5-7.5-9.8V5.5L12 2.6Z"/><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" d="M12 6.2v11.2M8.8 10.2h6.4"/>',
    crown: '<path fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M3.2 17.2 5 7.8l4.4 4L12 5.4l2.6 6.4 4.4-4 1.8 9.4H3.2Z"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M4.5 20.2h15"/>',
    star: '<polygon fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" points="12 2.6 14.9 8.6 21.4 9.5 16.7 14 17.8 20.5 12 17.4 6.2 20.5 7.3 14 2.6 9.5 9.1 8.6"/>',
    infinity: '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M8.2 16.2c-2.4 0-4.2-1.8-4.2-4.2s1.8-4.2 4.2-4.2c2.8 0 4.8 8.4 7.6 8.4 2.4 0 4.2-1.8 4.2-4.2s-1.8-4.2-4.2-4.2c-2.8 0-4.8 8.4-7.6 8.4Z"/>',

    // --- Actions & Chrome ---
    relic: '<path fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M4 9h16l-2.4 4.5H6.4L4 9Z"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M8.5 13.5 7 19.5h10l-1.5-6M9 5.5h6M12 5.5V9"/>',
    autobest: '<path fill="currentColor" d="M11 2.5 13.1 8.9 19.5 11l-6.4 2.1L11 19.5l-2.1-6.4L2.5 11l6.4-2.1L11 2.5Z"/><path fill="currentColor" d="M18.6 14.8 19.4 17l2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z"/>',
    save: '<circle fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.8" cx="12" cy="11.2" r="7.2"/><polygon fill="currentColor" points="12 7.2 15.4 11.2 12 15.2 8.6 11.2"/><path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" d="M9.4 17.6 8 21.5l4-1.6 4 1.6-1.4-3.9"/>',
    scroll: '<path fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M7.5 4h10a2.5 2.5 0 0 1 0 5h-1v9a2.5 2.5 0 0 1-2.5 2.5h-7a2.5 2.5 0 0 1 0-5h1V6.5A2.5 2.5 0 0 1 7.5 4Z"/><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" d="M10.5 9h3.5M10.5 12.5h3.5"/>',
    target: '<circle fill="none" stroke="currentColor" stroke-width="1.8" cx="12" cy="12" r="7.5"/><polygon fill="currentColor" points="12 9 15 12 12 15 9 12"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M12 2.2v3M12 18.8v3M2.2 12h3M18.8 12h3"/>',
    trophy: '<path fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M7 4h10v5.5a5 5 0 0 1-10 0V4Z"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M7 6H4.2a2.2 2.2 0 0 0 0 4.4H7M17 6h2.8a2.2 2.2 0 0 1 0 4.4H17M12 14.5V19M8.2 20.2h7.6"/>',
    shop: '<path fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M4 9.5 5.8 4.5h12.4L20 9.5a2.6 2.6 0 0 1-5.2 0 2.6 2.6 0 0 1-5.6 0 2.6 2.6 0 0 1-5.2 0Z"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M5.5 12v7.8h13V12M10 19.8v-4.6h4v4.6"/>',
    card: '<rect fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.8" x="5.5" y="3" width="13" height="18" rx="2.2"/><polygon fill="currentColor" points="12 7.8 15.2 12 12 16.2 8.8 12"/>',
    telemetry: '<path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M4 19.5h16"/><rect fill="currentColor" x="5.5" y="12" width="3" height="7.5" rx="0.8"/><rect fill="currentColor" x="10.5" y="7.5" width="3" height="12" rx="0.8"/><rect fill="currentColor" x="15.5" y="4.5" width="3" height="15" rx="0.8"/>',
    lock: '<rect fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.8" x="5.2" y="10.5" width="13.6" height="9.8" rx="2.2"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M8.4 10.5V7.6a3.6 3.6 0 0 1 7.2 0v2.9"/><circle fill="currentColor" cx="12" cy="15.2" r="1.4"/>',
    unlock: '<rect fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.8" x="5.2" y="10.5" width="13.6" height="9.8" rx="2.2"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M8.4 10.5V7.4a3.6 3.6 0 0 1 6.8-1.6"/><circle fill="currentColor" cx="12" cy="15.2" r="1.4"/>',
    sound: '<path fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M4.2 9.4h3.6l4.7-4v13.2l-4.7-4H4.2V9.4Z"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M15.8 8.6a4.8 4.8 0 0 1 0 6.8M18.4 6.2a8 8 0 0 1 0 11.6"/>',
    mute: '<path fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M4.2 9.4h3.6l4.7-4v13.2l-4.7-4H4.2V9.4Z"/><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" d="M15.6 9.4 20.4 14.6M20.4 9.4 15.6 14.6"/>',
    music: '<path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M10 17.5V6.2l9-1.8v11.2"/><circle fill="currentColor" cx="7.5" cy="17.8" r="2.6"/><circle fill="currentColor" cx="16.5" cy="15.8" r="2.6"/>',
    menu: '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M4.5 6.5h15M4.5 12h15M4.5 17.5h15"/>',
    skip: '<polygon fill="currentColor" points="4.5 6 12.5 12 4.5 18"/><polygon fill="currentColor" points="12.5 6 18.8 12 12.5 18"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M19.8 6v12"/>',
    settings: '<circle fill="none" stroke="currentColor" stroke-width="1.8" cx="12" cy="12" r="3.4"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7"/><circle fill="none" stroke="currentColor" stroke-width="1.4" stroke-opacity="0.55" cx="12" cy="12" r="6.8"/>',
    codex: '<path fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M5 4.2h11.5A2.5 2.5 0 0 1 19 6.7v13.1H7.2A2.2 2.2 0 0 1 5 17.6V4.2Z"/><path fill="none" stroke="currentColor" stroke-width="1.6" d="M8.2 4.2v15.6M11.5 9h4.5M11.5 12.5h4.5"/>',
    missions: '<rect fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.8" x="5" y="4.5" width="14" height="16" rx="2"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M9 4.5V3h6v1.5M8.8 10h6.4M8.8 13.8h6.4M8.8 17.2h4"/>',
    duel: '<path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M4.5 17.5 12 4.2l7.5 13.3H4.5Z"/><path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" d="M9.5 11.5 14.5 16.5M14.5 11.5 9.5 16.5"/>',
    pact: '<circle fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.8" cx="9" cy="12" r="5.2"/><circle fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.8" cx="15" cy="12" r="5.2"/><polygon fill="currentColor" points="12 9.4 13.6 12 12 14.6 10.4 12"/>',
    rest: '<path fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M12 3.4c2.8 2.6 4.4 5.2 4.2 8.1a4.2 4.2 0 1 1-8.4 0c-.2-2.9 1.4-5.5 4.2-8.1Z"/><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" d="M5.5 19.6 18.5 16.8M5.5 16.8 18.5 19.6"/>',
    hourglass: '<path fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M6.5 3.5h11M6.5 20.5h11M7.8 3.5v3.2L12 12l4.2-5.3V3.5M7.8 20.5v-3.2L12 12l4.2 5.3v3.2"/>',
    salvage: '<path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M7.5 7.5A6.5 6.5 0 0 1 17.8 8M18 4.8v3.4h-3.4M16.5 16.5A6.5 6.5 0 0 1 6.2 16M6 19.2v-3.4h3.4"/>',
    calendar: '<rect fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.8" x="4" y="5.5" width="16" height="14.5" rx="2"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M8 3.5v3M16 3.5v3M4 10h16"/><polygon fill="currentColor" points="12 12.2 14.5 15 12 17.8 9.5 15"/>',
    spark: '<path fill="currentColor" d="M13.6 2.4 5.8 12.8h5.2L9.8 21.6l8.4-10.8h-5.1l.5-8.4Z"/>',
    flame: '<path fill="currentColor" d="M12.4 2.4c.7 3.2-1.7 5-2.6 6.8-.6 1.2 0 2.5.9 3.1-.1-1.7 1-3.1 2.4-4.2 2.7 2 4.4 5 4.1 8.1-.3 3-2.6 5.4-5.4 5.4s-5.4-2.3-5.6-5.3c-.2-3.3 1.7-6.1 3.8-8.9 1-1.4 2-2.9 2.4-5Z"/>',
    heart: '<path fill="currentColor" fill-opacity="0.26" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M12 20.2s-7.5-4.7-7.5-10.2A4.4 4.4 0 0 1 12 6.8a4.4 4.4 0 0 1 7.5 3.2c0 5.5-7.5 10.2-7.5 10.2Z"/>',
    dice: '<polygon fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" points="12 2.6 20 7.2 20 16.8 12 21.4 4 16.8 4 7.2"/><circle fill="currentColor" cx="9.2" cy="10.2" r="1.2"/><circle fill="currentColor" cx="14.8" cy="13.8" r="1.2"/><circle fill="currentColor" cx="12" cy="12" r="1.2"/>',
    flask: '<path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M9 3.5h6M10.5 3.5v5L5.8 17.2a2.5 2.5 0 0 0 2.2 3.6h8a2.5 2.5 0 0 0 2.2-3.6L13.5 8.5v-5"/><path fill="currentColor" fill-opacity="0.32" d="M7.6 15.2h8.8l1.2 2.2a1.4 1.4 0 0 1-1.2 2.1H7.6a1.4 1.4 0 0 1-1.2-2.1l1.2-2.2Z"/>',
    guide: '<path fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M12 4.5 21 9l-9 4.5L3 9l9-4.5Z"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M6.5 11v5.2c0 1.4 2.5 2.8 5.5 2.8s5.5-1.4 5.5-2.8V11"/>',
    haptics: '<rect fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.8" x="8.2" y="4" width="7.6" height="16" rx="1.8"/><path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" d="M5 8.5v7M19 8.5v7M2.6 10.5v3M21.4 10.5v3"/>',
    export: '<rect fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.8" x="6" y="4" width="12" height="16" rx="2"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M9.2 9.5h5.6M9.2 13h5.6M9.2 16.2h3.4"/>',
    import: '<path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M12 4v10.5M8.5 11.2 12 14.8l3.5-3.6M5 16.5v2.2a1.3 1.3 0 0 0 1.3 1.3h11.4a1.3 1.3 0 0 0 1.3-1.3v-2.2"/>',
    folder: '<path fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M3.8 6.5h5.6l2 2.2h8.8v9.8a1.5 1.5 0 0 1-1.5 1.5H5.3a1.5 1.5 0 0 1-1.5-1.5V6.5Z"/>',
    tip: '<path fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M12 3.5a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.2h5c0-.8.4-1.6 1.1-2.2A6 6 0 0 0 12 3.5Z"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M9.8 19.8h4.4"/>',
    polarity: '<circle fill="none" stroke="currentColor" stroke-width="1.8" cx="12" cy="12" r="8.5"/><path fill="currentColor" d="M12 3.5a8.5 8.5 0 0 1 0 17 4.25 4.25 0 0 1 0-8.5 4.25 4.25 0 0 0 0-8.5Z"/><circle fill="#0d0c0b" cx="12" cy="7.8" r="1.4"/><circle fill="currentColor" cx="12" cy="16.2" r="1.4"/>',
    skull: '<path fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M12 3.5c-4.5 0-7.6 3.1-7.6 7.1 0 2.4 1.2 4.3 2.8 5.4V19a1.5 1.5 0 0 0 1.5 1.5h6.6a1.5 1.5 0 0 0 1.5-1.5v-3c1.6-1.1 2.8-3 2.8-5.4 0-4-3.1-7.1-7.6-7.1Z"/><circle fill="currentColor" cx="9.4" cy="11.2" r="1.4"/><circle fill="currentColor" cx="14.6" cy="11.2" r="1.4"/><path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" d="M10.4 17.5v2.6M13.6 17.5v2.6"/>',
    levelup: '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M12 19V5.5M6.8 10.6 12 5.4l5.2 5.2"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M7.5 19.5h9"/>',
    weapon: '<path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M18.5 3.5 14 4.8 6.4 12.4l5.2 5.2 7.6-7.6L18.5 3.5Z"/><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" d="M5.5 13.5 10.5 18.5M4.5 19.5l3-3"/>',
    armor: '<path fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M8 4.2 4 6.5l1.5 4.2 2-.8V19.5h9V9.9l2 .8L20 6.5l-4-2.3-2 2.2h-4L8 4.2Z"/>',
    charm: '<circle fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.8" cx="12" cy="13.5" r="6"/><polygon fill="currentColor" points="12 3.2 14.8 6.8 12 8.2 9.2 6.8"/>',
    boots: '<path fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M7.5 4.5h5v7.8l5.5 2.4a2 2 0 0 1 1.2 1.8v2.5H5.5v-5.5l2-9Z"/>',

    // --- Guardian Sanctuary 6 Stat Micro-Icons ---
    stat_hp: '<path fill="currentColor" fill-opacity="0.3" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" d="M12 20s-7.2-4.6-7.2-9.8A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 7.2 3.2c0 5.2-7.2 9.8-7.2 9.8Z"/>',
    stat_atk: '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M19 4 8.5 14.5M14.5 4H19v4.5M6.5 12.5l5 5M4.5 19.5l3.5-3.5"/>',
    stat_def: '<path fill="currentColor" fill-opacity="0.25" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" d="M12 3 19 5.8v5.8c0 4.5-3 7.8-7 9.4-4-1.6-7-4.9-7-9.4V5.8L12 3Z"/>',
    stat_spd: '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 9h10.5a3 3 0 1 0-2.6-4.4M3 13.5h14.5a2.6 2.6 0 1 1-2.2 4M6 18h6.5"/>',
    stat_crt: '<circle fill="none" stroke="currentColor" stroke-width="1.9" cx="12" cy="12" r="6.8"/><polygon fill="currentColor" points="12 9 15 12 12 15 9 12"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M12 2.5v2.7M12 18.8v2.7M2.5 12h2.7M18.8 12h2.7"/>',
    stat_cdm: '<path fill="currentColor" d="M12 2.4 14.5 8.5 21 7.2 16.6 12l4.4 4.8-6.5-1.3L12 21.6l-2.5-6.1L3 16.8 7.4 12 3 7.2l6.5 1.3L12 2.4Z"/>',

    // --- Combat Status Micro-Icons ---
    def_down: '<path fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M12 2.6 19.2 5.4v6.1c0 4.6-3.1 8-7.2 9.6-4.1-1.6-7.2-5-7.2-9.6V5.4L12 2.6Z"/><path fill="none" stroke="#080706" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" d="M13.2 6.2 10.2 11.4h3.2L10.6 17"/>',
    slow: '<path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M6.5 4h11M6.5 20h11M8 4v3.4L12 12l4-4.6V4M8 20v-3.4L12 12l4 4.6V20"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M18.5 10v6.5M16.5 14.5l2 2 2-2"/>',
    counter: '<path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M19 5 9.5 14.5M14.5 5H19v4.5M7 12l5 5M5 19l3-3"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M4.5 10.5A7.2 7.2 0 0 1 11.5 4.2"/>',
    heal_block: '<path fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M12 19.6s-6.8-4.2-6.8-9.3A4 4 0 0 1 12 7.2a4 4 0 0 1 6.8 3.1c0 5.1-6.8 9.3-6.8 9.3Z"/><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" d="M4.5 4.5 19.5 19.5"/>',
    bomb: '<circle fill="currentColor" fill-opacity="0.25" stroke="currentColor" stroke-width="1.8" cx="11" cy="14" r="6.5"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M15.2 9.2 17.5 6.8"/><path fill="currentColor" d="M18.6 3.2 19.5 5.4l2.2.9-2.2.9-.9 2.2-.9-2.2-2.2-.9 2.2-.9.9-2.2Z"/>',
  });

  const EMOJI_TO_UI_ICON = Object.freeze({
    '🔥': 'el_fire',
    '💧': 'el_water',
    '🌊': 'el_water',
    '🌿': 'el_nature',
    '⚡': 'el_electric',
    '⛈️': 'el_electric',
    '☀️': 'el_light',
    '🌙': 'el_shadow',
    '🌑': 'el_shadow',
    '🪙': 'gold',
    '✨': 'xp',
    '💎': 'gem',
    '💠': 'gem',
    '⚗️': 'dust',
    '🎟️': 'ticket',
    '🏅': 'token',
    '🥇': 'trophy',
    '🥈': 'token',
    '🥉': 'token',
    '🌟': 'shard',
    '🎁': 'chest',
    '🧰': 'chest',
    '🗺️': 'map',
    '🗼': 'spire',
    '🏰': 'spire',
    '🐉': 'dragon',
    '⚔️': 'swords',
    '🗡️': 'weapon',
    '🛡️': 'shield',
    '👑': 'crown',
    '♾️': 'infinity',
    '💾': 'save',
    '📜': 'scroll',
    '🎯': 'target',
    '🏆': 'trophy',
    '🏪': 'shop',
    '🃏': 'card',
    '📊': 'telemetry',
    '🔒': 'lock',
    '🔓': 'unlock',
    '🔊': 'sound',
    '🔇': 'mute',
    '🎵': 'music',
    '⚙️': 'settings',
    '📖': 'codex',
    '📋': 'missions',
    '⚒️': 'relic',
    '🔨': 'relic',
    '🤝': 'duel',
    '🏕️': 'rest',
    '⏳': 'hourglass',
    '♻': 'salvage',
    '🗑️': 'salvage',
    '🗓️': 'calendar',
    '💥': 'spark',
    '🌋': 'flame',
    '🌪️': 'stat_spd',
    '💨': 'stat_spd',
    '🪶': 'stat_spd',
    '🦅': 'stat_spd',
    '💚': 'heart',
    '❤️': 'stat_hp',
    '🩸': 'flame',
    '💀': 'skull',
    '☠️': 'skull',
    '🎲': 'dice',
    '🧪': 'flask',
    '🎓': 'guide',
    '📳': 'haptics',
    '📂': 'folder',
    '📥': 'import',
    '💡': 'tip',
    '☯️': 'polarity',
    '⬆️': 'levelup',
    '🔋': 'spark',
    '🌈': 'star',
    '✴️': 'autobest',
    '✦': 'autobest',
    '🟣': 'gem',
    '🟡': 'gold',
    '💍': 'charm',
    '🥾': 'boots',
    '⏭': 'skip',
    '🌩️': 'el_electric',
    '💔': 'def_down',
    '🐌': 'slow',
    '🤺': 'counter',
    '🚫': 'heal_block',
    '💣': 'bomb',
  });

  function renderUiIcon(key, extraClass = '') {
    const body = UI_ICONS[key] || UI_ICONS.star;
    const cls = extraClass ? `rq-icon ${extraClass}` : 'rq-icon';
    return `<svg viewBox="0 0 24 24" class="${cls}" aria-hidden="true" focusable="false">${body}</svg>`;
  }

  function renderElementIcon(elementId, extraClass = '') {
    const id = ELEMENTS[elementId] ? elementId : 'fire';
    const elCls = `rq-icon-el-${id}${extraClass ? ` ${extraClass}` : ''}`;
    return renderUiIcon(`el_${id}`, elCls);
  }

  function renderIconGlyph(glyphOrKey, extraClass = '') {
    if (!glyphOrKey) return renderUiIcon('star', extraClass);
    if (UI_ICONS[glyphOrKey]) return renderUiIcon(glyphOrKey, extraClass);
    const mapped = EMOJI_TO_UI_ICON[String(glyphOrKey).trim()];
    if (mapped) {
      const autoColor = mapped.startsWith('el_') ? `rq-icon-${mapped.replace('_', '-')}` : '';
      const cls = [autoColor, extraClass].filter(Boolean).join(' ');
      return renderUiIcon(mapped, cls);
    }
    return renderUiIcon('star', extraClass);
  }

  // ========================================================================
  // DAILY MISSIONS — 6 Oversubscribed Tasks (25 pts each = 150 pts) + 3 Liveness Chests (40/70/100)
  // ========================================================================

  const DAILY_TASKS = Object.freeze([
    Object.freeze({
      id: 'win_battles',
      title: 'Win 2 Battles',
      description: 'Clear or Sweep 2 Campaign, Spire, or Arena battles',
      icon: '⚔️',
      target: 2,
      points: 25,
      goTab: 'campaign',
      rewards: Object.freeze({ gold: 500, xp: 300, gems: 0 }),
    }),
    Object.freeze({
      id: 'level_up',
      title: 'Level Up a Guardian',
      description: 'Raise any guardian by at least 1 level',
      icon: '⬆️',
      target: 1,
      points: 25,
      goTab: 'squad',
      rewards: Object.freeze({ gold: 400, xp: 0, gems: 30 }),
    }),
    Object.freeze({
      id: 'enhance_relic',
      title: 'Enhance a Relic',
      description: 'Enhance any Relic on the Squad screen',
      icon: '🔨',
      target: 1,
      points: 25,
      goTab: 'squad',
      rewards: Object.freeze({ gold: 500, xp: 0, gems: 30 }),
    }),
    Object.freeze({
      id: 'fight_arena_boss',
      title: 'Fight 1 Arena or Boss',
      description: 'Complete 1 Aether Arena or World Boss battle',
      icon: '🐉',
      target: 1,
      points: 25,
      goTab: 'campaign',
      goSubTab: 'arena',
      rewards: Object.freeze({ gold: 400, xp: 250, gems: 30 }),
    }),
    Object.freeze({
      id: 'claim_idle',
      title: 'Claim Reliquary Yield',
      description: 'Collect your offline Reliquary Yield chest in Realms',
      icon: '🎁',
      target: 1,
      points: 25,
      goTab: 'campaign',
      goSubTab: 'campaign',
      rewards: Object.freeze({ gold: 350, xp: 200, gems: 25 }),
    }),
    Object.freeze({
      id: 'summon',
      title: 'Summon 1×',
      description: 'Perform 1 Conjuration summon (optional for the grand daily chest)',
      icon: '✨',
      target: 1,
      points: 25,
      goTab: 'summon',
      rewards: Object.freeze({ gold: 0, xp: 0, gems: 50 }),
    }),
  ]);

  const DAILY_LIVENESS_CHESTS = Object.freeze([
    Object.freeze({
      id: 'liveness_40',
      pointsRequired: 40,
      name: 'Bronze Chest',
      icon: '🧰',
      rewards: Object.freeze({ gold: 600, xp: 0, gems: 40, universalShards: 0 }),
    }),
    Object.freeze({
      id: 'liveness_70',
      pointsRequired: 70,
      name: 'Silver Chest',
      icon: '🎁',
      rewards: Object.freeze({ gold: 0, xp: 500, gems: 60, universalShards: 5 }),
    }),
    Object.freeze({
      id: 'liveness_100',
      pointsRequired: 100,
      name: 'Aether Grand Chest',
      icon: '👑',
      rewards: Object.freeze({ gold: 0, xp: 0, gems: 120, universalShards: 0 }),
      rewardRelic: Object.freeze({ minRarity: RARITY.EPIC }),
    }),
  ]);

  const CHECKIN_REWARDS = Object.freeze([
    Object.freeze({
      day: 1,
      id: 'checkin_d1',
      label: '1.2k Gold + 600 XP',
      shortLabel: '1.2k / 600',
      icon: 'gold',
      rewards: Object.freeze({ gold: 1200, xp: 600, gems: 0, universalShards: 0, relicDust: 0 }),
    }),
    Object.freeze({
      day: 2,
      id: 'checkin_d2',
      label: '100 Gems',
      shortLabel: '100 Gems',
      icon: 'gem',
      rewards: Object.freeze({ gold: 0, xp: 0, gems: 100, universalShards: 0, relicDust: 0 }),
    }),
    Object.freeze({
      day: 3,
      id: 'checkin_d3',
      label: '10 Univ. Shards',
      shortLabel: '10 Shards',
      icon: 'shard',
      rewards: Object.freeze({ gold: 0, xp: 0, gems: 0, universalShards: 10, relicDust: 0 }),
    }),
    Object.freeze({
      day: 4,
      id: 'checkin_d4',
      label: '80 Relic Dust',
      shortLabel: '80 Dust',
      icon: 'dust',
      rewards: Object.freeze({ gold: 0, xp: 0, gems: 0, universalShards: 0, relicDust: 80 }),
    }),
    Object.freeze({
      day: 5,
      id: 'checkin_d5',
      label: '150 Gems',
      shortLabel: '150 Gems',
      icon: 'gem',
      rewards: Object.freeze({ gold: 0, xp: 0, gems: 150, universalShards: 0, relicDust: 0 }),
    }),
    Object.freeze({
      day: 6,
      id: 'checkin_d6',
      label: 'Epic+ Relic',
      shortLabel: 'Epic+ Relic',
      icon: 'relic',
      rewards: Object.freeze({ gold: 0, xp: 0, gems: 0, universalShards: 0, relicDust: 0 }),
      rewardRelic: Object.freeze({ minRarity: RARITY.EPIC }),
    }),
    Object.freeze({
      day: 7,
      id: 'checkin_d7',
      label: '300 Gems + 15 Shards',
      shortLabel: '300 + 15',
      icon: 'crown',
      isGrand: true,
      rewards: Object.freeze({ gold: 0, xp: 0, gems: 300, universalShards: 15, relicDust: 0 }),
    }),
  ]);

  NS.Data = {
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
    renderProceduralCreatureSVG,
    _fallbackSprite,
    CAMPAIGN_STAGES,
    RELIC_SLOT_ORDER,
    RELIC_SLOTS,
    RELIC_SETS,
    RELIC_SUBSTAT_DEFS,
    RELIC_SUBSTAT_COUNTS,
    RELIC_TEMPLATES,
    RELIC_CONFIG,
    RELIC_DROP_RATES_BY_CHAPTER,
    getRelicName,
    getRelicMainStat,
    generateRelicSubstats,
    getRelicSubstats,
    getRelicSalvageValue,
    getRelicSalvageDust,
    getRelicSetEmblemPath,
    renderRelicSetEmblemHTML,
    UI_ICONS,
    EMOJI_TO_UI_ICON,
    renderUiIcon,
    renderElementIcon,
    renderIconGlyph,
    DAILY_TASKS,
    DAILY_LIVENESS_CHESTS,
    CHECKIN_REWARDS,
  };
})();
