(() => {
  'use strict';

  const NS = (window.AetherReliquary = window.AetherReliquary || {});
  const { getElementMultiplier, CREATURE_AWAKENINGS, getActiveDuoPacts } = NS.Data;

  // ========================================================================
  // MODULE 2: battleEngine.js — 6v6 Turn-Based Combat Engine (with Step API)
  // ========================================================================

  const RAGE_CONFIG = Object.freeze({
    MAX: 100,
    ON_ATTACK: 35,
    ON_HIT: 20,
    ON_HIT_BASE: 6,
    ON_HIT_PCT_SLOPE: 0.65,
    ON_KILL: 25,
  });

  const SYNERGY_RULES = Object.freeze({
    SAME_ELEMENT_2: Object.freeze({ threshold: 2, atkPct: 0.10, maxHpPct: 0 }),
    SAME_ELEMENT_3: Object.freeze({ threshold: 3, atkPct: 0.15, maxHpPct: 0.10 }),
    DISTINCT_ELEMENTS_4: Object.freeze({ threshold: 4, spdPct: 0.10 }),
  });

  function getUnitMaxRage(unit) {
    const raw = unit?.maxRage ?? unit?.ultimateSkill?.energyCost ?? RAGE_CONFIG.MAX;
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : RAGE_CONFIG.MAX;
  }

  function calculateTeamSynergy(units = []) {
    const elementCounts = {};
    for (const unit of units) {
      if (!unit || !unit.element) continue;
      elementCounts[unit.element] = (elementCounts[unit.element] || 0) + 1;
    }

    const entries = Object.entries(elementCounts);
    const distinctElements = entries.length;
    const maxSameCount = entries.reduce((max, [, count]) => Math.max(max, count), 0);
    const dominantElements =
      maxSameCount >= SYNERGY_RULES.SAME_ELEMENT_2.threshold
        ? entries.filter(([, count]) => count === maxSameCount).map(([el]) => el)
        : [];

    const bonuses = { atkPct: 0, maxHpPct: 0, spdPct: 0 };
    const auras = [];

    if (maxSameCount >= SYNERGY_RULES.SAME_ELEMENT_3.threshold) {
      bonuses.atkPct += SYNERGY_RULES.SAME_ELEMENT_3.atkPct;
      bonuses.maxHpPct += SYNERGY_RULES.SAME_ELEMENT_3.maxHpPct;
      auras.push({
        id: 'SAME_ELEMENT_3',
        kind: 'element',
        tier: 3,
        count: maxSameCount,
        elements: dominantElements,
        atkPct: SYNERGY_RULES.SAME_ELEMENT_3.atkPct,
        maxHpPct: SYNERGY_RULES.SAME_ELEMENT_3.maxHpPct,
      });
    } else if (maxSameCount >= SYNERGY_RULES.SAME_ELEMENT_2.threshold) {
      bonuses.atkPct += SYNERGY_RULES.SAME_ELEMENT_2.atkPct;
      auras.push({
        id: 'SAME_ELEMENT_2',
        kind: 'element',
        tier: 2,
        count: maxSameCount,
        elements: dominantElements,
        atkPct: SYNERGY_RULES.SAME_ELEMENT_2.atkPct,
        maxHpPct: 0,
      });
    }

    if (distinctElements >= SYNERGY_RULES.DISTINCT_ELEMENTS_4.threshold) {
      bonuses.spdPct += SYNERGY_RULES.DISTINCT_ELEMENTS_4.spdPct;
      auras.push({
        id: 'DISTINCT_ELEMENTS_4',
        kind: 'diversity',
        count: distinctElements,
        spdPct: SYNERGY_RULES.DISTINCT_ELEMENTS_4.spdPct,
      });
    }

    return {
      elementCounts,
      distinctElements,
      maxSameCount,
      dominantElements,
      bonuses,
      auras,
      hasSynergy: auras.length > 0,
    };
  }

  function applyTeamSynergy(units, synergy) {
    if (!synergy || !synergy.hasSynergy) return;
    const { atkPct, maxHpPct, spdPct } = synergy.bonuses;
    for (const unit of units) {
      unit.baseStats = { ...unit.stats };
      unit.appliedSynergy = { ...synergy.bonuses };
      if (maxHpPct > 0) {
        unit.stats.maxHp = Math.max(1, Math.round(unit.stats.maxHp * (1 + maxHpPct)));
        unit.hp = unit.stats.maxHp;
      }
      if (atkPct > 0) {
        unit.stats.atk = Math.max(1, Math.round(unit.stats.atk * (1 + atkPct)));
      }
      if (spdPct > 0) {
        unit.stats.spd = Math.max(1, Math.round(unit.stats.spd * (1 + spdPct)));
      }
    }
  }

  const TARGET_TYPES = Object.freeze({
    SINGLE_FRONT: 'SINGLE_FRONT',
    SINGLE_BACK: 'SINGLE_BACK',
    FRONT_ROW: 'FRONT_ROW',
    BACK_ROW: 'BACK_ROW',
    ALL_ENEMIES: 'ALL_ENEMIES',
    LOWEST_HP_ALLY: 'LOWEST_HP_ALLY',
    ALL_ALLIES: 'ALL_ALLIES',
    SELF: 'SELF',
  });

  const STATUS_TYPES = Object.freeze({
    BURN: 'BURN',
    POISON: 'POISON',
    SHOCK: 'SHOCK',
    SHIELD: 'SHIELD',
    STUN: 'STUN',
    HEAL: 'HEAL',
    ATK_UP: 'ATK_UP',
    ATK_DOWN: 'ATK_DOWN',
    DEF_UP: 'DEF_UP',
    DEF_DOWN: 'DEF_DOWN',
    SPD_UP: 'SPD_UP',
    SLOW: 'SLOW',
    TAUNT: 'TAUNT',
    DMG_REDUCE: 'DMG_REDUCE',
    THORNS: 'THORNS',
    COUNTER: 'COUNTER',
    HEAL_BLOCK: 'HEAL_BLOCK',
    CLEANSE: 'CLEANSE',
    IMMUNITY: 'IMMUNITY',
    ALLY_RAGE: 'ALLY_RAGE',
  });

  const DEBUFF_STATUSES = Object.freeze(new Set([
    STATUS_TYPES.BURN,
    STATUS_TYPES.POISON,
    STATUS_TYPES.SHOCK,
    STATUS_TYPES.STUN,
    STATUS_TYPES.ATK_DOWN,
    STATUS_TYPES.DEF_DOWN,
    STATUS_TYPES.SLOW,
    STATUS_TYPES.HEAL_BLOCK,
  ]));

  const BUFF_STATUSES = Object.freeze(new Set([
    STATUS_TYPES.IMMUNITY,
    STATUS_TYPES.SHIELD,
    STATUS_TYPES.TAUNT,
    STATUS_TYPES.COUNTER,
    STATUS_TYPES.THORNS,
    STATUS_TYPES.ATK_UP,
    STATUS_TYPES.DEF_UP,
    STATUS_TYPES.SPD_UP,
    STATUS_TYPES.DMG_REDUCE,
    STATUS_TYPES.HEAL,
  ]));

  const END_OF_TURN_STATUSES = Object.freeze(new Set([
    STATUS_TYPES.ATK_UP,
    STATUS_TYPES.ATK_DOWN,
    STATUS_TYPES.DEF_UP,
    STATUS_TYPES.DEF_DOWN,
    STATUS_TYPES.SPD_UP,
    STATUS_TYPES.SLOW,
    STATUS_TYPES.TAUNT,
    STATUS_TYPES.DMG_REDUCE,
    STATUS_TYPES.THORNS,
    STATUS_TYPES.COUNTER,
    STATUS_TYPES.HEAL_BLOCK,
    STATUS_TYPES.IMMUNITY,
  ]));

  function getEffectiveStat(unit, statKey) {
    const base = unit.stats?.[statKey] ?? 0;
    let up = 0;
    let down = 0;
    for (const st of unit.statuses || []) {
      if (statKey === 'atk') {
        if (st.type === STATUS_TYPES.ATK_UP) up += st.value || 0;
        if (st.type === STATUS_TYPES.ATK_DOWN) down += st.value || 0;
      } else if (statKey === 'def') {
        if (st.type === STATUS_TYPES.DEF_UP) up += st.value || 0;
        if (st.type === STATUS_TYPES.DEF_DOWN) down += st.value || 0;
      } else if (statKey === 'spd') {
        if (st.type === STATUS_TYPES.SPD_UP) up += st.value || 0;
        if (st.type === STATUS_TYPES.SLOW) down += st.value || 0;
      }
    }
    if (statKey === 'atk' && unit._aegisBastionAtkPct > 0 && (unit.shield || 0) > 0) {
      up += unit._aegisBastionAtkPct;
    }
    const mult = Math.max(0.25, 1 + up - down);
    const minVal = statKey === 'def' ? 0 : 1;
    return Math.max(minVal, Math.round(base * mult));
  }

  function createCombatant(blueprint, team) {
    const slot = blueprint.slot ?? 0;
    const rawMaxRage = Number(blueprint.maxRage ?? blueprint.ultimateSkill?.energyCost ?? RAGE_CONFIG.MAX);
    const maxRage = Number.isFinite(rawMaxRage) && rawMaxRage > 0 ? Math.round(rawMaxRage) : RAGE_CONFIG.MAX;
    const ultimateSkill = blueprint.ultimateSkill
      ? {
          ...blueprint.ultimateSkill,
          energyCost: blueprint.ultimateSkill.energyCost ?? maxRage,
        }
      : {
          name: 'Aether Burst',
          targetType: TARGET_TYPES.ALL_ENEMIES,
          multiplier: 1.6,
          energyCost: maxRage,
          effects: [],
        };

    const rawMaxHp = Number(blueprint.stats?.maxHp ?? blueprint.stats?.hp);
    const maxHp = Number.isFinite(rawMaxHp) && rawMaxHp > 0 ? Math.round(rawMaxHp) : 100;

    return {
      id: blueprint.id,
      templateId: blueprint.templateId,
      name: blueprint.name,
      stars: blueprint.stars ?? 1,
      level: blueprint.level ?? 1,
      role: blueprint.role ?? 'Striker',
      team,
      slot,
      row: slot < 3 ? 'FRONT' : 'BACK',
      element: blueprint.element ?? 'light',
      stats: {
        maxHp,
        atk: blueprint.stats.atk,
        def: blueprint.stats.def,
        spd: blueprint.stats.spd,
        critRate: blueprint.stats.critRate ?? 0.15,
        critDmg: blueprint.stats.critDmg ?? 1.5,
      },
      hp: maxHp,
      maxRage,
      rage: Math.min(maxRage, Math.max(0, blueprint.initialRage ?? 0)),
      shield: 0,
      alive: true,
      statuses: [],
      isBoss: Boolean(blueprint.isBoss),
      bossPassive: blueprint.bossPassive ? { ...blueprint.bossPassive } : null,
      bossPassives: Array.isArray(blueprint.bossPassives) && blueprint.bossPassives.length > 0
        ? blueprint.bossPassives.map((p) => ({ ...p }))
        : blueprint.bossPassive
          ? [{ ...blueprint.bossPassive }]
          : [],
      passive3: blueprint.passive3 ? { ...blueprint.passive3 } : null,
      awakened5: blueprint.awakened5 ? { ...blueprint.awakened5 } : null,
      apexTrait: blueprint.apexTrait ? { ...blueprint.apexTrait } : null,
      relicEffects: blueprint.relicEffects ? { ...blueprint.relicEffects } : null,
      bossTurnCount: 0,
      bossEnraged: false,
      bossTriggeredIds: {},
      basicSkill: blueprint.basicSkill ?? {
        name: 'Strike',
        targetType: TARGET_TYPES.SINGLE_FRONT,
        multiplier: 1.0,
        effects: [],
      },
      ultimateSkill,
    };
  }

  function getAliveByTeam(units, team) {
    return units.filter((u) => u.team === team && u.alive);
  }

  function getRowUnits(pool, row) {
    return pool.filter((u) => u.row === row).sort((a, b) => a.slot - b.slot);
  }

  function resolveTargets(actor, targetType, allUnits, preferredTargetId = null) {
    const enemyTeam = actor.team === 'A' ? 'B' : 'A';
    const enemies = getAliveByTeam(allUnits, enemyTeam);
    const allies = getAliveByTeam(allUnits, actor.team);

    if (enemies.length === 0 && !['SELF', 'LOWEST_HP_ALLY', 'ALL_ALLIES'].includes(targetType)) {
      return [];
    }

    // Enforce TAUNT for single-target enemy attacks before manual/default selection
    if (targetType === TARGET_TYPES.SINGLE_FRONT || targetType === TARGET_TYPES.SINGLE_BACK) {
      const taunters = enemies
        .filter((e) => e.statuses.some((s) => s.type === STATUS_TYPES.TAUNT))
        .sort((a, b) => a.slot - b.slot);
      if (taunters.length > 0) {
        if (preferredTargetId) {
          const chosenTaunter = taunters.find((e) => e.id === preferredTargetId);
          if (chosenTaunter) return [chosenTaunter];
        }
        return [taunters[0]];
      }

      // Allow player manual target override for single-enemy attacks
      if (preferredTargetId) {
        const chosen = enemies.find((e) => e.id === preferredTargetId);
        if (chosen) return [chosen];
      }
    }

    const frontEnemies = getRowUnits(enemies, 'FRONT');
    const backEnemies = getRowUnits(enemies, 'BACK');

    switch (targetType) {
      case TARGET_TYPES.SINGLE_FRONT: {
        const pool = frontEnemies.length > 0 ? frontEnemies : backEnemies;
        return pool.length > 0 ? [pool[0]] : [];
      }
      case TARGET_TYPES.SINGLE_BACK: {
        const pool = backEnemies.length > 0 ? backEnemies : frontEnemies;
        return pool.length > 0 ? [pool[0]] : [];
      }
      case TARGET_TYPES.FRONT_ROW:
        return frontEnemies.length > 0 ? frontEnemies : backEnemies;
      case TARGET_TYPES.BACK_ROW:
        return backEnemies.length > 0 ? backEnemies : frontEnemies;
      case TARGET_TYPES.ALL_ENEMIES:
        return enemies.sort((a, b) => a.slot - b.slot);
      case TARGET_TYPES.LOWEST_HP_ALLY: {
        if (allies.length === 0) return [];
        const sorted = [...allies].sort((a, b) => a.hp / a.stats.maxHp - b.hp / b.stats.maxHp);
        return [sorted[0]];
      }
      case TARGET_TYPES.ALL_ALLIES:
        return allies.sort((a, b) => a.slot - b.slot);
      case TARGET_TYPES.SELF:
        return [actor];
      default: {
        const pool = frontEnemies.length > 0 ? frontEnemies : backEnemies;
        return pool.length > 0 ? [pool[0]] : [];
      }
    }
  }

  const DAMAGE_CONFIG = Object.freeze({
    BASE_SCALE: 1.95,
    DEF_WEIGHT: 0.75,
    DEF_CONST_BASE: 120,
    DEF_CONST_PER_LEVEL: 14,
  });

  function aggregateRunBuffs(runBuffs = []) {
    const agg = {
      atkPct: 0,
      maxHpPct: 0,
      defPct: 0,
      spdPct: 0,
      critRate: 0,
      critDmg: 0,
      ultDmgPct: 0,
      dotDmgPct: 0,
      elemAdvBonus: 0,
      startShieldPct: 0,
      lifestealPct: 0,
      healOnKillPct: 0,
      dmgReducePct: 0,
      startImmunity: 0,
      healBoostPct: 0,
      startRage: 0,
      firstTurnSpdPct: 0,
      basicRageBonus: 0,
      startThornsPct: 0,
      chainPotencyPct: 0,
      interceptRageBonus: 0,
      interceptAtkBuffPct: 0,
      extraPactResonancePerRound: 0,
    };
    if (!Array.isArray(runBuffs)) return agg;
    for (const buff of runBuffs) {
      const eff = buff?.effect || buff;
      if (!eff || typeof eff !== 'object') continue;
      for (const key of Object.keys(agg)) {
        if (typeof eff[key] === 'number' && Number.isFinite(eff[key])) {
          agg[key] += eff[key];
        }
      }
    }
    return agg;
  }

  function applyFieldModifierToUnits(units, fieldModifier) {
    const effects = fieldModifier?.effects;
    if (!effects) return;
    const elemBuffs = effects.elementBuffs;
    const globalCritDmg = Number(effects.critDmgBonus || 0);
    for (const unit of units) {
      if (globalCritDmg > 0) {
        unit.stats.critDmg = Number((unit.stats.critDmg + globalCritDmg).toFixed(2));
      }
      const bonus = elemBuffs?.[unit.element];
      if (!bonus) continue;
      if (bonus.maxHpPct) {
        unit.stats.maxHp = Math.max(1, Math.round(unit.stats.maxHp * (1 + bonus.maxHpPct)));
        unit.hp = unit.stats.maxHp;
      }
      if (bonus.atkPct) unit.stats.atk = Math.max(1, Math.round(unit.stats.atk * (1 + bonus.atkPct)));
      if (bonus.defPct) unit.stats.def = Math.max(0, Math.round(unit.stats.def * (1 + bonus.defPct)));
      if (bonus.spdPct) unit.stats.spd = Math.max(1, Math.round(unit.stats.spd * (1 + bonus.spdPct)));
      if (bonus.critRate) unit.stats.critRate = Math.min(0.95, unit.stats.critRate + bonus.critRate);
      if (bonus.critDmg) unit.stats.critDmg = Number((unit.stats.critDmg + bonus.critDmg).toFixed(2));
    }
  }

  function applyRunBuffStatsToTeam(units, runMods) {
    if (!runMods) return;
    for (const unit of units) {
      if (runMods.maxHpPct > 0) {
        unit.stats.maxHp = Math.max(1, Math.round(unit.stats.maxHp * (1 + runMods.maxHpPct)));
        unit.hp = unit.stats.maxHp;
      }
      if (runMods.atkPct > 0) unit.stats.atk = Math.max(1, Math.round(unit.stats.atk * (1 + runMods.atkPct)));
      if (runMods.defPct > 0) unit.stats.def = Math.max(0, Math.round(unit.stats.def * (1 + runMods.defPct)));
      if (runMods.spdPct > 0) unit.stats.spd = Math.max(1, Math.round(unit.stats.spd * (1 + runMods.spdPct)));
      if (runMods.critRate > 0) unit.stats.critRate = Math.min(0.95, unit.stats.critRate + runMods.critRate);
      if (runMods.critDmg > 0) unit.stats.critDmg = Number((unit.stats.critDmg + runMods.critDmg).toFixed(2));
    }
  }

  function aggregateDuoPacts(pacts = []) {
    const mods = {
      burnDmgPct: 0,
      detonateDmgPct: 0,
      startShieldPct: 0,
      counterThornsPct: 0,
      healBoostPct: 0,
      frontDefPct: 0,
      shockDmgPct: 0,
      assistAllyRage: 0,
      teamAtkWhileShieldedPct: 0,
      shieldBoostPct: 0,
      regenBoostPct: 0,
      memberBonuses: Object.create(null),
    };
    const ensureMember = (memberId) => {
      if (!mods.memberBonuses[memberId]) {
        mods.memberBonuses[memberId] = {
          defPct: 0,
          spdPct: 0,
          critRate: 0,
          critDmg: 0,
          vsDebuffedPct: 0,
          executePct: 0,
          executeThreshold: 0.60,
          vsSlowDefDownPct: 0,
          lifestealPct: 0,
          vsPoisonHbPct: 0,
        };
      }
      return mods.memberBonuses[memberId];
    };
    for (const pact of pacts || []) {
      const e = pact?.effect;
      if (!e) continue;
      if (e.burnDmgPct) mods.burnDmgPct += e.burnDmgPct;
      if (e.detonateDmgPct) mods.detonateDmgPct += e.detonateDmgPct;
      if (e.startShieldPct) mods.startShieldPct += e.startShieldPct;
      if (e.counterThornsPct) mods.counterThornsPct += e.counterThornsPct;
      if (e.healBoostPct) mods.healBoostPct += e.healBoostPct;
      if (e.frontDefPct) mods.frontDefPct += e.frontDefPct;
      if (e.shockDmgPct) mods.shockDmgPct += e.shockDmgPct;
      if (e.assistAllyRage) mods.assistAllyRage += e.assistAllyRage;
      if (e.teamAtkWhileShieldedPct) mods.teamAtkWhileShieldedPct += e.teamAtkWhileShieldedPct;
      if (e.shieldBoostPct) mods.shieldBoostPct += e.shieldBoostPct;
      if (e.regenBoostPct) mods.regenBoostPct += e.regenBoostPct;
      for (const memberId of pact.members || []) {
        const mb = ensureMember(memberId);
        if (e.memberDefPct) mb.defPct += e.memberDefPct;
        if (e.memberSpdPct) mb.spdPct += e.memberSpdPct;
        if (e.memberCritRate) mb.critRate += e.memberCritRate;
        if (e.memberCritDmg) mb.critDmg += e.memberCritDmg;
        if (e.memberVsDebuffedPct) mb.vsDebuffedPct += e.memberVsDebuffedPct;
        if (e.memberExecutePct) {
          mb.executePct += e.memberExecutePct;
          mb.executeThreshold = Math.max(mb.executeThreshold, e.memberExecuteThreshold || 0.60);
        }
        if (e.memberVsSlowDefDownPct) mb.vsSlowDefDownPct += e.memberVsSlowDefDownPct;
        if (e.memberLifestealPct) mb.lifestealPct += e.memberLifestealPct;
        if (e.memberVsPoisonHbPct) mb.vsPoisonHbPct += e.memberVsPoisonHbPct;
      }
      if (e.specificBonuses && typeof e.specificBonuses === 'object') {
        for (const [specId, specBonus] of Object.entries(e.specificBonuses)) {
          if (!specBonus) continue;
          const mb = ensureMember(specId);
          if (specBonus.defPct) mb.defPct += specBonus.defPct;
          if (specBonus.spdPct) mb.spdPct += specBonus.spdPct;
          if (specBonus.critRate) mb.critRate += specBonus.critRate;
          if (specBonus.critDmg) mb.critDmg += specBonus.critDmg;
        }
      }
    }
    return mods;
  }

  function applyDuoPactStatsToTeam(units, pactMods) {
    if (!pactMods) return;
    for (const unit of units || []) {
      const mb = pactMods.memberBonuses?.[unit.templateId];
      if (pactMods.frontDefPct > 0 && unit.row === 'FRONT') {
        unit.stats.def = Math.max(0, Math.round(unit.stats.def * (1 + pactMods.frontDefPct)));
      }
      if (mb) {
        if (mb.defPct > 0) unit.stats.def = Math.max(0, Math.round(unit.stats.def * (1 + mb.defPct)));
        if (mb.spdPct > 0) unit.stats.spd = Math.max(1, Math.round(unit.stats.spd * (1 + mb.spdPct)));
        if (mb.critRate > 0) unit.stats.critRate = Math.min(0.95, Number((unit.stats.critRate + mb.critRate).toFixed(3)));
        if (mb.critDmg > 0) unit.stats.critDmg = Number((unit.stats.critDmg + mb.critDmg).toFixed(2));
      }
    }
  }

  function calculateDamage(attacker, defender, multiplier, rng = Math.random, combatMods = null) {
    const effAtk = getEffectiveStat(attacker, 'atk');
    const effDef = Math.max(0, getEffectiveStat(defender, 'def'));
    const defConstant = DAMAGE_CONFIG.DEF_CONST_BASE + DAMAGE_CONFIG.DEF_CONST_PER_LEVEL * (attacker.level || 1);
    const defenseMitigation = defConstant / (defConstant + effDef * DAMAGE_CONFIG.DEF_WEIGHT);
    let elementMultiplier = getElementMultiplier(attacker.element, defender.element);
    const anomalyEffects = attacker.team === 'A' ? combatMods?.anomalyEffects : null;
    if (elementMultiplier > 1 && attacker.team === 'A') {
      const advExtra = (combatMods?.runMods?.elemAdvBonus || 0) + (anomalyEffects?.elemAdvBonus || 0);
      if (advExtra > 0) {
        elementMultiplier = Number((elementMultiplier + advExtra).toFixed(2));
      }
    }
    let critRate = attacker.stats.critRate;
    let passiveDmgMult = 1.0;
    const p3 = attacker.passive3;
    if (p3) {
      if (p3.kind === 'dmg_vs_status' && Array.isArray(p3.statuses)) {
        const hasMatch = (defender.statuses || []).some((st) => p3.statuses.includes(st.type));
        if (hasMatch) passiveDmgMult += p3.value || 0;
      } else if (p3.kind === 'crit_vs_backline' && defender.row === 'BACK') {
        critRate = Math.min(0.95, critRate + (p3.value || 0));
      } else if (p3.kind === 'dmg_vs_high_hp' && defender.stats?.maxHp > 0) {
        if (defender.hp / defender.stats.maxHp >= (p3.threshold ?? 0.6)) {
          passiveDmgMult += p3.value || 0;
        }
      } else if (p3.kind === 'dmg_vs_low_hp' && defender.stats?.maxHp > 0) {
        if (defender.hp / defender.stats.maxHp <= (p3.threshold ?? 0.5)) {
          passiveDmgMult += p3.value || 0;
        }
      } else if (p3.kind === 'dmg_vs_debuffed') {
        const hasDebuff = (defender.statuses || []).some((st) => DEBUFF_STATUSES.has(st.type));
        if (hasDebuff) passiveDmgMult += p3.value || 0;
      } else if (p3.kind === 'crit_vs_low_hp' && defender.stats?.maxHp > 0) {
        if (defender.hp / defender.stats.maxHp <= (p3.threshold ?? 0.6)) {
          critRate = Math.min(0.95, critRate + (p3.value || 0));
        }
      }
    }

    if (combatMods?.targetHadShield && (combatMods?.shieldBonusPct || 0) > 0) {
      passiveDmgMult += combatMods.shieldBonusPct;
    }
    if (
      (combatMods?.executeBonusPct || 0) > 0 &&
      defender.stats?.maxHp > 0 &&
      defender.hp / defender.stats.maxHp <= (combatMods.executeThreshold ?? 0.5)
    ) {
      passiveDmgMult += combatMods.executeBonusPct;
    }
    if ((combatMods?.debuffScalePct || 0) > 0) {
      const debuffCount = (defender.statuses || []).filter((st) => DEBUFF_STATUSES.has(st.type)).length;
      if (debuffCount > 0) {
        const cap = combatMods.debuffScaleCap || 0.6;
        passiveDmgMult += Math.min(cap, debuffCount * combatMods.debuffScalePct);
      }
    }

    // Named Guardian Duo Pacts (Classic + Wave 3 Apex Mentor Pacts)
    const teamPactMod = combatMods?.pactMods?.[attacker.team];
    const atkPactMb = teamPactMod?.memberBonuses?.[attacker.templateId];
    if (atkPactMb) {
      if (atkPactMb.vsDebuffedPct > 0) {
        const hasDebuff = (defender.statuses || []).some((st) => DEBUFF_STATUSES.has(st.type));
        if (hasDebuff) passiveDmgMult += atkPactMb.vsDebuffedPct;
      }
      if (
        atkPactMb.executePct > 0 &&
        defender.stats?.maxHp > 0 &&
        defender.hp / defender.stats.maxHp <= (atkPactMb.executeThreshold ?? 0.6)
      ) {
        passiveDmgMult += atkPactMb.executePct;
      }
      if (atkPactMb.vsSlowDefDownPct > 0) {
        const hasSlowOrDef = (defender.statuses || []).some(
          (st) => st.type === STATUS_TYPES.SLOW || st.type === STATUS_TYPES.DEF_DOWN
        );
        if (hasSlowOrDef) passiveDmgMult += atkPactMb.vsSlowDefDownPct;
      }
      if (atkPactMb.vsPoisonHbPct > 0) {
        const hasPoisonOrHb = (defender.statuses || []).some(
          (st) => st.type === STATUS_TYPES.POISON || st.type === STATUS_TYPES.HEAL_BLOCK
        );
        if (hasPoisonOrHb) passiveDmgMult += atkPactMb.vsPoisonHbPct;
      }
    }
    if (teamPactMod?.teamAtkWhileShieldedPct > 0) {
      const pool = Array.isArray(combatMods?.allUnits) ? combatMods.allUnits : [attacker];
      const teamHasWard = pool.some(
        (u) => u && u.alive && u.team === attacker.team && (u.shield > 0 || (u.statuses || []).some((s) => s.type === STATUS_TYPES.IMMUNITY))
      );
      if (teamHasWard) passiveDmgMult += teamPactMod.teamAtkWhileShieldedPct;
    }

    // Mechanical Relic Set (Ruin 2pc): bonus damage vs debuffed targets
    if (attacker.relicEffects?.vsDebuffedPct > 0) {
      const hasDebuff = (defender.statuses || []).some((st) => DEBUFF_STATUSES.has(st.type));
      if (hasDebuff) passiveDmgMult += attacker.relicEffects.vsDebuffedPct;
    }

    // Phase 4B: Weekly Reliquary Anomaly direct combat scalers (Player Team A only)
    if (anomalyEffects) {
      if (anomalyEffects.shieldedCritRate > 0 && (attacker.shield || 0) > 0) {
        critRate = Math.min(0.98, critRate + anomalyEffects.shieldedCritRate);
      }
      if (anomalyEffects.firstTurnCritRate > 0 && combatMods?.round === 1) {
        critRate = Math.min(0.98, critRate + anomalyEffects.firstTurnCritRate);
      }
      if (
        anomalyEffects.executeDmgPct > 0 &&
        defender.stats?.maxHp > 0 &&
        defender.hp / defender.stats.maxHp <= (anomalyEffects.executeThreshold ?? 0.5)
      ) {
        passiveDmgMult += anomalyEffects.executeDmgPct;
      }
    }

    if (combatMods?.chainCritBonus > 0) {
      critRate = Math.min(0.98, critRate + combatMods.chainCritBonus);
    }

    const isCrit = Boolean(combatMods?.forceCrit) || rng() < critRate;
    let effectiveCritDmg = attacker.stats.critDmg + (combatMods?.critDmgBonus || 0);
    if (combatMods?.isUltimate && p3?.kind === 'ult_crit_dmg' && p3.value > 0) {
      effectiveCritDmg += p3.value;
    }
    const critMultiplier = isCrit ? effectiveCritDmg : 1.0;
    const variance = 0.95 + rng() * 0.1;

    const ultBonusMult =
      combatMods?.isUltimate && attacker.team === 'A' && combatMods?.runMods?.ultDmgPct > 0
        ? 1 + combatMods.runMods.ultDmgPct
        : 1.0;
    const chainPotencyMult = combatMods?.isUltimate && combatMods?.chainPotencyMult > 0
      ? combatMods.chainPotencyMult
      : 1.0;

    let dmgReduce = 0;
    for (const st of defender.statuses || []) {
      if (st.type === STATUS_TYPES.DMG_REDUCE) {
        dmgReduce += st.value || 0;
      }
    }
    if (defender.team === 'A' && combatMods?.runMods?.dmgReducePct > 0) {
      dmgReduce += combatMods.runMods.dmgReducePct;
    }
    const dmgReduceMult = Math.max(0.25, 1 - Math.min(0.75, dmgReduce));

    const brokenDmgMult = defender?.isColossalBoss && (defender.brokenTurns || 0) > 0 ? 1.35 : 1.0;

    const rawDamage =
      effAtk *
      multiplier *
      ultBonusMult *
      chainPotencyMult *
      passiveDmgMult *
      brokenDmgMult *
      DAMAGE_CONFIG.BASE_SCALE *
      defenseMitigation *
      elementMultiplier *
      critMultiplier *
      dmgReduceMult *
      variance;

    const finalDamage = Math.max(1, Math.round(rawDamage));
    const mitigationFactor = Math.max(0.05, defenseMitigation * dmgReduceMult);
    const unmitigatedDamage = Math.max(finalDamage, Math.round(rawDamage / mitigationFactor));
    const mitigated = Math.max(0, unmitigatedDamage - finalDamage);

    return {
      damage: finalDamage,
      mitigated,
      isCrit,
      elementMultiplier,
    };
  }

  function addRage(unit, amount) {
    const maxRage = getUnitMaxRage(unit);
    const before = unit.rage;
    unit.rage = Math.min(maxRage, Math.max(0, unit.rage + amount));
    return unit.rage - before;
  }

  function applyDamageToUnit(unit, amount) {
    let remaining = amount;
    let shieldAbsorbed = 0;

    if (unit.shield > 0) {
      shieldAbsorbed = Math.min(unit.shield, remaining);
      unit.shield -= shieldAbsorbed;
      remaining -= shieldAbsorbed;
      if (unit.shield <= 0) {
        unit.statuses = unit.statuses.filter((s) => s.type !== STATUS_TYPES.SHIELD);
      }
    }

    const hpDamage = Math.min(unit.hp, remaining);
    unit.hp = Math.max(0, unit.hp - hpDamage);

    if (unit.hp === 0) {
      unit.alive = false;
      unit.statuses = [];
      unit.shield = 0;
    }

    return { hpDamage, shieldAbsorbed, defeated: !unit.alive };
  }

  function applyHealToUnit(unit, amount) {
    if (!unit.alive) return 0;
    let effectiveAmount = Math.round(amount);
    if (effectiveAmount <= 0) return 0;
    const healBlock = (unit.statuses || []).find((s) => s.type === STATUS_TYPES.HEAL_BLOCK);
    if (healBlock) {
      const reduction = Math.max(0, Math.min(0.95, healBlock.value || 0.65));
      effectiveAmount = Math.max(1, Math.round(effectiveAmount * (1 - reduction)));
    }
    const before = unit.hp;
    unit.hp = Math.min(unit.stats.maxHp, unit.hp + effectiveAmount);
    return unit.hp - before;
  }

  function cleanseDebuffs(target, count = 1, priorityTypes = null) {
    if (!target.alive || !target.statuses.length) return [];
    const removed = [];
    const remaining = [];
    const prioSet = Array.isArray(priorityTypes) && priorityTypes.length > 0 ? new Set(priorityTypes) : null;

    if (prioSet) {
      // First pass: remove priority debuffs (e.g. STUN, SLOW)
      const afterPrio = [];
      for (const st of target.statuses) {
        if (removed.length < count && prioSet.has(st.type) && DEBUFF_STATUSES.has(st.type)) {
          removed.push(st.type);
        } else {
          afterPrio.push(st);
        }
      }
      for (const st of afterPrio) {
        if (removed.length < count && DEBUFF_STATUSES.has(st.type)) {
          removed.push(st.type);
        } else {
          remaining.push(st);
        }
      }
    } else {
      for (const st of target.statuses) {
        if (removed.length < count && DEBUFF_STATUSES.has(st.type)) {
          removed.push(st.type);
        } else {
          remaining.push(st);
        }
      }
    }
    target.statuses = remaining;
    return removed;
  }

  function stripBuffs(target, count = 1) {
    if (!target.alive || !target.statuses.length) return { removed: [], spdChanged: false };
    const priorityOrder = [
      STATUS_TYPES.IMMUNITY,
      STATUS_TYPES.SHIELD,
      STATUS_TYPES.TAUNT,
      STATUS_TYPES.COUNTER,
      STATUS_TYPES.ATK_UP,
      STATUS_TYPES.DEF_UP,
      STATUS_TYPES.SPD_UP,
      STATUS_TYPES.DMG_REDUCE,
      STATUS_TYPES.THORNS,
      STATUS_TYPES.HEAL,
    ];
    const removable = target.statuses
      .filter((s) => BUFF_STATUSES.has(s.type))
      .sort((a, b) => {
        const ia = priorityOrder.indexOf(a.type);
        const ib = priorityOrder.indexOf(b.type);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      });
    const toRemoveSet = new Set();
    const removed = [];
    for (const st of removable) {
      if (removed.length >= count) break;
      toRemoveSet.add(st);
      removed.push(st.type);
    }
    if (removed.length === 0) return { removed: [], spdChanged: false };

    target.statuses = target.statuses.filter((s) => !toRemoveSet.has(s));
    if (removed.includes(STATUS_TYPES.SHIELD)) {
      target.shield = 0;
    }
    return {
      removed,
      spdChanged: removed.includes(STATUS_TYPES.SPD_UP),
    };
  }

  function applyStatusEffect(target, effect, source, rng = Math.random, combatMods = null) {
    if (!target.alive) return null;
    let chance = effect.chance ?? 1.0;
    if (effect.type === STATUS_TYPES.STUN && combatMods?.weatherEffects?.stunChanceBonus) {
      chance = Math.min(1.0, chance + combatMods.weatherEffects.stunChanceBonus);
    }
    if (rng() > chance) return null;

    if (effect.type === STATUS_TYPES.CLEANSE) {
      const removed = cleanseDebuffs(target, effect.value || 1, effect.priorityTypes || null);
      return removed.length > 0 ? { type: STATUS_TYPES.CLEANSE, removed, value: removed.length } : null;
    }

    if (effect.type === STATUS_TYPES.ALLY_RAGE) {
      const gained = addRage(target, effect.value || 5);
      return gained > 0
        ? { type: STATUS_TYPES.ALLY_RAGE, value: gained, rageAfter: target.rage, maxRage: getUnitMaxRage(target) }
        : null;
    }

    if (
      DEBUFF_STATUSES.has(effect.type) &&
      target.statuses.some((s) => s.type === STATUS_TYPES.IMMUNITY)
    ) {
      return { type: effect.type, blocked: true, reason: 'IMMUNITY' };
    }

    // Colossal World Bosses are immune to hard-skip STUN — convert STUN attempts into +20 Stagger!
    if (effect.type === STATUS_TYPES.STUN && target.isColossalBoss) {
      return { type: STATUS_TYPES.STUN, bossStunConverted: true };
    }

    let value;
    if (effect.scaleWithTargetMaxHp != null) {
      value = Math.max(1, Math.round(target.stats.maxHp * effect.scaleWithTargetMaxHp));
      if (effect.bossMaxAtkCap != null && target.isBoss) {
        const cap = Math.max(1, Math.round(getEffectiveStat(source, 'atk') * effect.bossMaxAtkCap));
        value = Math.min(value, cap);
      }
    } else if (effect.scaleWithMaxHp != null) {
      value = Math.round(source.stats.maxHp * effect.scaleWithMaxHp);
    } else if (effect.scaleWithAtk != null) {
      value = Math.round(getEffectiveStat(source, 'atk') * effect.scaleWithAtk);
    } else {
      value = effect.value ?? 0;
    }

    // Apply Field Weather & Spire Blessing scalers to DoTs, Heals, and Shields
    if (
      effect.type === STATUS_TYPES.BURN ||
      effect.type === STATUS_TYPES.POISON ||
      effect.type === STATUS_TYPES.SHOCK
    ) {
      let dotMult = 1.0;
      if (effect.type === STATUS_TYPES.BURN && combatMods?.weatherEffects?.burnDmgMult) {
        dotMult *= combatMods.weatherEffects.burnDmgMult;
      }
      if (effect.type === STATUS_TYPES.BURN && source?.team && combatMods?.pactMods?.[source.team]?.burnDmgPct > 0) {
        dotMult *= 1 + combatMods.pactMods[source.team].burnDmgPct;
      }
      if (effect.type === STATUS_TYPES.SHOCK && source?.team && combatMods?.pactMods?.[source.team]?.shockDmgPct > 0) {
        dotMult *= 1 + combatMods.pactMods[source.team].shockDmgPct;
      }
      if (source?.team === 'A' && combatMods?.runMods?.dotDmgPct > 0) {
        dotMult *= 1 + combatMods.runMods.dotDmgPct;
      }
      if (source?.team === 'A' && combatMods?.anomalyEffects?.dotDmgPct > 0) {
        dotMult *= 1 + combatMods.anomalyEffects.dotDmgPct;
      }
      if (source?.passive3?.kind === 'dot_power' && source.passive3.value > 0) {
        dotMult *= 1 + source.passive3.value;
      }
      if (dotMult !== 1.0) value = Math.max(1, Math.round(value * dotMult));
    } else if (effect.type === STATUS_TYPES.DEF_DOWN) {
      if (source?.team === 'A' && combatMods?.anomalyEffects?.defDownBonusPct > 0) {
        value = Math.min(0.75, Number(((value || 0) + combatMods.anomalyEffects.defDownBonusPct).toFixed(3)));
      }
    } else if (effect.type === STATUS_TYPES.HEAL) {
      let healMult = combatMods?.weatherEffects?.healMult || 1.0;
      if (source?.team === 'A' && combatMods?.runMods?.healBoostPct > 0) {
        healMult *= 1 + combatMods.runMods.healBoostPct;
      }
      if (source?.team && combatMods?.pactMods?.[source.team]?.healBoostPct > 0) {
        healMult *= 1 + combatMods.pactMods[source.team].healBoostPct;
      }
      if (source?.team && combatMods?.pactMods?.[source.team]?.regenBoostPct > 0) {
        healMult *= 1 + combatMods.pactMods[source.team].regenBoostPct;
      }
      if (source?.passive3?.kind === 'heal_power' && source.passive3.value > 0) {
        healMult *= 1 + source.passive3.value;
      }
      if (combatMods?.isUltimate && combatMods?.chainPotencyMult > 1) {
        healMult *= combatMods.chainPotencyMult;
      }
      if (combatMods?.isUltimate && combatMods?.chainSupportBonus > 0) {
        healMult *= 1 + combatMods.chainSupportBonus;
      }
      if (healMult !== 1.0) value = Math.max(1, Math.round(value * healMult));
    } else if (effect.type === STATUS_TYPES.SHIELD) {
      let shieldMult = 1.0;
      if (source?.team === 'A' && combatMods?.runMods?.healBoostPct > 0) {
        shieldMult *= 1 + combatMods.runMods.healBoostPct;
      }
      if (source?.team === 'A' && combatMods?.anomalyEffects?.shieldBoostPct > 0) {
        shieldMult *= 1 + combatMods.anomalyEffects.shieldBoostPct;
      }
      if (source?.team && combatMods?.pactMods?.[source.team]?.shieldBoostPct > 0) {
        shieldMult *= 1 + combatMods.pactMods[source.team].shieldBoostPct;
      }
      if (combatMods?.isUltimate && combatMods?.chainPotencyMult > 1) {
        shieldMult *= combatMods.chainPotencyMult;
      }
      if (combatMods?.isUltimate && combatMods?.chainSupportBonus > 0) {
        shieldMult *= 1 + combatMods.chainSupportBonus;
      }
      if (shieldMult !== 1.0) {
        value = Math.max(1, Math.round(value * shieldMult));
      }
      target.shield += value;
    }

    const rageDrain = effect.rageDrain ?? 0;
    const justApplied = Boolean(
      !effect.skipJustApplied &&
      source &&
      target.id === source.id &&
      END_OF_TURN_STATUSES.has(effect.type)
    );
    const justAppliedStartTick = Boolean(
      effect.skipInitialStartTick &&
      !END_OF_TURN_STATUSES.has(effect.type)
    );
    const existing = target.statuses.find((s) => s.type === effect.type);
    if (existing) {
      existing.duration = Math.max(existing.duration, effect.duration ?? 1);
      existing.value = Math.max(existing.value, value);
      if (rageDrain > 0) existing.rageDrain = Math.max(existing.rageDrain || 0, rageDrain);
      if (justApplied) existing.justApplied = true;
    } else {
      target.statuses.push({
        type: effect.type,
        duration: effect.duration ?? 1,
        value,
        rageDrain,
        sourceId: source.id,
        justApplied,
        justAppliedStartTick,
      });
    }

    return { type: effect.type, duration: effect.duration ?? 1, value };
  }

  /**
   * Interactive BattleSession built on top of battleEngine.js rules.
   * Supports both Auto-Battle and Manual turn-by-turn skill selection.
   */
  class BattleSession {
    constructor(teamABlueprints, teamBBlueprints, options = {}) {
      this.maxRounds = options.maxRounds ?? 30;
      this.rng = options.rng ?? Math.random;
      this.fieldModifier = options.fieldModifier || null;
      this.weeklyAnomaly = options.weeklyAnomaly || null;
      this.anomalyEffects = this.weeklyAnomaly?.effects || null;
      this.resolveBuff = options.resolveBuff || null;
      this.runBuffs = Array.isArray(options.runBuffs) ? options.runBuffs : [];
      this.runMods = aggregateRunBuffs(this.runBuffs);
      this.combatMods = {
        weatherEffects: this.fieldModifier?.effects || null,
        runMods: this.runMods,
        anomalyEffects: this.anomalyEffects,
        round: 1,
      };
      this.worldBossMode = Boolean(options.worldBossMode);
      this.worldBossPhases = Array.isArray(options.worldBossPhases) ? options.worldBossPhases : [];
      this.worldBossMechanic = options.worldBossMechanic || 'maelstrom';
      this.worldBossPhase = 1;
      this._lastCoreSpawnRound = 0;
      this._lastPolarityShiftRound = 1;
      this._lastResonanceRound = 0;
      this.interruptQueue = [];
      this._nextActionIsInterrupt = false;
      this._roundExtraTurnUsed = new Set();
      this._roundAssistCounts = new Map();
      this._roundBastionUsed = new Set();
      this._roundEnemyUltRipUsed = new Set();
      this._roundDebuffAssistUsed = new Set();
      this._reviveUsedUnits = new Set();
      // Phase 3 Lite + 4C: Aether Chain Overdrive, Duo Pact Resonance & Boss Intercept state
      this.pvpSymmetricChain = Boolean(options.pvpSymmetricChain);
      this._ultChain = {
        team: null,
        count: 0,
        lastActorTemplateId: null,
        lastActorName: null,
        pactResonanceUsedRound: { A: 0, B: 0 },
        overdriveRageUsedRound: new Set(),
      };
      this._roundInterceptedTargets = new Set();
      this._actionDotRageGained = 0;
      this._actionInterceptSurgeTriggered = false;

      const teamA = teamABlueprints.map((bp) => createCombatant(bp, 'A'));
      const teamB = teamBBlueprints.map((bp) => createCombatant(bp, 'B'));
      if (this.worldBossMode) {
        for (const boss of teamB) {
          boss._wbBaseAtk = boss.stats.atk;
          boss._wbBaseSpd = boss.stats.spd;
          if (boss.isBoss) {
            boss.isColossalBoss = true;
            boss.stagger = 0;
            boss.staggerMax = 100;
            boss.staggerBreaks = 0;
            boss.brokenTurns = 0;
          }
        }
      }
      this.synergies = {
        A: calculateTeamSynergy(teamA),
        B: calculateTeamSynergy(teamB),
      };
      applyTeamSynergy(teamA, this.synergies.A);
      applyTeamSynergy(teamB, this.synergies.B);

      this.pacts = {
        A: typeof getActiveDuoPacts === 'function' ? getActiveDuoPacts(teamA) : [],
        B: typeof getActiveDuoPacts === 'function' ? getActiveDuoPacts(teamB) : [],
      };
      this.pactMods = {
        A: aggregateDuoPacts(this.pacts.A),
        B: aggregateDuoPacts(this.pacts.B),
      };
      this.combatMods.pactMods = this.pactMods;
      applyDuoPactStatsToTeam(teamA, this.pactMods.A);
      applyDuoPactStatsToTeam(teamB, this.pactMods.B);

      applyFieldModifierToUnits(teamA, this.fieldModifier);
      applyFieldModifierToUnits(teamB, this.fieldModifier);
      applyRunBuffStatsToTeam(teamA, this.runMods);

      // Apply optional Retry Resolve buff (+10% HP/ATK/DEF) to Team A after 2+ losses on a Campaign stage
      if (this.resolveBuff && typeof this.resolveBuff === 'object') {
        const rb = this.resolveBuff;
        for (const unit of teamA) {
          if (rb.hpPct > 0) {
            unit.stats.maxHp = Math.max(1, Math.round(unit.stats.maxHp * (1 + rb.hpPct)));
            unit.hp = unit.stats.maxHp;
          }
          if (rb.atkPct > 0) unit.stats.atk = Math.max(1, Math.round(unit.stats.atk * (1 + rb.atkPct)));
          if (rb.defPct > 0) unit.stats.def = Math.max(0, Math.round(unit.stats.def * (1 + rb.defPct)));
        }
      }

      // Apply optional PvP survival HP multiplier (e.g. 1.5× in Arena & Friend Duel) to both teams before carryState
      const rawHpMult = Number(options.hpMultiplier);
      this.hpMultiplier = Number.isFinite(rawHpMult) && rawHpMult > 0 ? rawHpMult : 1;
      if (this.hpMultiplier !== 1) {
        for (const unit of [...teamA, ...teamB]) {
          unit.stats.maxHp = Math.max(1, Math.round(unit.stats.maxHp * this.hpMultiplier));
          unit.hp = unit.stats.maxHp;
        }
      }

      // Apply carry-over HP & Rage for roguelike modes (e.g. Aether Spire)
      const carryState = options.carryState || null;
      if (carryState && typeof carryState === 'object') {
        for (const unit of teamA) {
          const entry = carryState[unit.templateId];
          if (!entry) continue;
          if (entry.alive === false || entry.hpPct <= 0) {
            unit.hp = 0;
            unit.alive = false;
            unit.rage = 0;
          } else {
            const clampedPct = Math.max(0.01, Math.min(1, Number(entry.hpPct) || 1));
            unit.hp = Math.max(1, Math.min(unit.stats.maxHp, Math.round(unit.stats.maxHp * clampedPct)));
            unit.rage = Math.min(getUnitMaxRage(unit), Math.max(0, Math.floor(Number(entry.rage) || 0)));
          }
        }
      }

      // Apply opening Spire run-blessing & Weekly Anomaly effects to living Team A units
      const openingStartRage = (this.runMods.startRage || 0) + (this.anomalyEffects?.startRage || 0);
      const openingFirstTurnSpd = (this.runMods.firstTurnSpdPct || 0) + (this.anomalyEffects?.firstTurnSpdPct || 0);
      for (const unit of teamA) {
        if (this.anomalyEffects?.shieldedAtkPct > 0) {
          unit._aegisBastionAtkPct = this.anomalyEffects.shieldedAtkPct;
        }
        if (!unit.alive) continue;
        if (openingStartRage > 0) {
          addRage(unit, openingStartRage);
        }
        if (this.runMods.startShieldPct > 0) {
          applyStatusEffect(
            unit,
            { type: STATUS_TYPES.SHIELD, scaleWithMaxHp: this.runMods.startShieldPct, duration: 2 },
            unit,
            this.rng,
            this.combatMods
          );
        }
        if (this.runMods.startImmunity > 0) {
          applyStatusEffect(
            unit,
            { type: STATUS_TYPES.IMMUNITY, duration: this.runMods.startImmunity, skipJustApplied: true },
            unit,
            this.rng,
            this.combatMods
          );
        }
        if (this.runMods.startThornsPct > 0) {
          applyStatusEffect(
            unit,
            { type: STATUS_TYPES.THORNS, value: this.runMods.startThornsPct, duration: 2, skipJustApplied: true },
            unit,
            this.rng,
            this.combatMods
          );
        }
        if (openingFirstTurnSpd > 0) {
          applyStatusEffect(
            unit,
            { type: STATUS_TYPES.SPD_UP, value: openingFirstTurnSpd, duration: 1, skipJustApplied: true },
            unit,
            this.rng,
            this.combatMods
          );
        }
      }

      this.units = [...teamA, ...teamB];
      this.combatMods.allUnits = this.units;

      // Apply opening Named Duo Pact team shields (e.g., Tidal Bulwark)
      for (const teamKey of ['A', 'B']) {
        const shieldPct = this.pactMods?.[teamKey]?.startShieldPct || 0;
        if (shieldPct > 0) {
          const teamList = teamKey === 'A' ? teamA : teamB;
          for (const unit of teamList) {
            if (!unit.alive) continue;
            applyStatusEffect(
              unit,
              { type: STATUS_TYPES.SHIELD, scaleWithMaxHp: shieldPct, duration: 2 },
              unit,
              this.rng,
              this.combatMods
            );
          }
        }
      }

      // Apply Mechanical Relic 2pc opening effects (Surge +Start Rage, Aegis +Opening Shield)
      for (const unit of this.units) {
        if (!unit.alive || !unit.relicEffects) continue;
        if (unit.relicEffects.startRage > 0) {
          addRage(unit, unit.relicEffects.startRage);
        }
        if (unit.relicEffects.startShieldPct > 0) {
          applyStatusEffect(
            unit,
            { type: STATUS_TYPES.SHIELD, scaleWithMaxHp: unit.relicEffects.startShieldPct, duration: 2 },
            unit,
            this.rng,
            this.combatMods
          );
        }
      }

      // Apply 3★ opening Signature Passives (Shield / Taunt / DEF Up / SPD Up / Thorns / Immunity)
      for (const unit of this.units) {
        if (!unit.alive || !unit.passive3) continue;
        const p3 = unit.passive3;
        if (p3.kind === 'start_shield') {
          applyStatusEffect(
            unit,
            { type: STATUS_TYPES.SHIELD, scaleWithMaxHp: p3.value || 0.15, duration: p3.duration || 2 },
            unit,
            this.rng,
            this.combatMods
          );
        } else if (p3.kind === 'opening_spd') {
          applyStatusEffect(
            unit,
            { type: STATUS_TYPES.SPD_UP, value: p3.value || 0.15, duration: p3.duration || 2, skipJustApplied: true },
            unit,
            this.rng,
            this.combatMods
          );
        } else if (p3.kind === 'opening_counter') {
          applyStatusEffect(
            unit,
            { type: STATUS_TYPES.COUNTER, value: p3.value || 0.65, duration: p3.duration || 1, skipJustApplied: true },
            unit,
            this.rng,
            this.combatMods
          );
        } else if (p3.kind === 'start_status' && p3.status && STATUS_TYPES[p3.status]) {
          applyStatusEffect(
            unit,
            {
              type: STATUS_TYPES[p3.status],
              value: p3.value ?? 1,
              duration: p3.duration || 1,
              skipJustApplied: true,
            },
            unit,
            this.rng,
            this.combatMods
          );
        }
      }
      this.combatStats = {};
      for (const unit of this.units) {
        this.combatStats[unit.id] = {
          unitId: unit.id,
          templateId: unit.templateId,
          name: unit.name,
          team: unit.team,
          slot: unit.slot,
          element: unit.element,
          role: unit.role,
          stars: unit.stars,
          level: unit.level,
          isBoss: unit.isBoss,
          damageDealt: 0,
          healingDone: 0,
          shieldGranted: 0,
          damageTaken: 0,
          damageMitigated: 0,
          kills: 0,
          crits: 0,
          ultimatesUsed: 0,
        };
      }
      this.round = 0;
      this.turnQueue = [];
      this.winner = null;
      this.currentActor = null;
      this.startNextRound();
    }

    _recordStat(unitId, key, delta) {
      if (!unitId || !delta) return;
      const entry = this.combatStats?.[unitId];
      if (!entry || typeof entry[key] !== 'number') return;
      entry[key] += delta;
    }

    getBattleSummary(team = 'A') {
      const teamUnits = this.units
        .filter((u) => u.team === team)
        .map((u) => {
          const st = this.combatStats[u.id] || {
            unitId: u.id,
            templateId: u.templateId,
            name: u.name,
            team: u.team,
            slot: u.slot,
            element: u.element,
            role: u.role,
            stars: u.stars,
            level: u.level,
            isBoss: u.isBoss,
            damageDealt: 0,
            healingDone: 0,
            shieldGranted: 0,
            damageTaken: 0,
            damageMitigated: 0,
            kills: 0,
            crits: 0,
            ultimatesUsed: 0,
          };
          const supportTotal = st.healingDone + st.shieldGranted;
          const mvpScore = st.damageDealt + st.healingDone * 1.15 + st.shieldGranted * 0.9 + st.kills * 150;
          return {
            ...st,
            alive: u.alive,
            hp: u.hp,
            maxHp: u.stats.maxHp,
            supportTotal,
            mvpScore,
          };
        })
        .sort((a, b) => {
          if (b.mvpScore !== a.mvpScore) return b.mvpScore - a.mvpScore;
          if (b.damageDealt !== a.damageDealt) return b.damageDealt - a.damageDealt;
          return a.slot - b.slot;
        });

      const maxDamage = teamUnits.reduce((m, u) => Math.max(m, u.damageDealt), 0);
      const maxHealing = teamUnits.reduce((m, u) => Math.max(m, u.healingDone), 0);
      const maxSupport = teamUnits.reduce((m, u) => Math.max(m, u.supportTotal), 0);
      const maxMitigated = teamUnits.reduce((m, u) => Math.max(m, u.damageMitigated || 0), 0);
      const maxTaken = teamUnits.reduce((m, u) => Math.max(m, u.damageTaken), 0);
      const mvpUnitId = teamUnits.length > 0 ? teamUnits[0].unitId : null;

      return {
        units: teamUnits,
        mvpUnitId,
        maxDamage,
        maxHealing,
        maxSupport,
        maxMitigated,
        maxTaken,
      };
    }

    exportTeamCarryState(team = 'A') {
      const carry = {};
      for (const unit of this.units) {
        if (unit.team !== team) continue;
        carry[unit.templateId] = {
          hp: unit.alive ? unit.hp : 0,
          maxHp: unit.stats.maxHp,
          hpPct: unit.alive ? Number((unit.hp / Math.max(1, unit.stats.maxHp)).toFixed(4)) : 0,
          rage: unit.alive ? unit.rage : 0,
          alive: unit.alive,
        };
      }
      return carry;
    }

    checkWinner() {
      const aAlive = getAliveByTeam(this.units, 'A').length;
      const bAlive = getAliveByTeam(this.units, 'B').length;
      if (aAlive === 0 && bAlive === 0) return 'DRAW';
      if (bAlive === 0) return 'A';
      if (aAlive === 0) return 'B';
      return null;
    }

    _sortBySpeed(list) {
      return list.sort((a, b) => {
        const spdDiff = getEffectiveStat(b, 'spd') - getEffectiveStat(a, 'spd');
        if (spdDiff !== 0) return spdDiff;
        if (a.team !== b.team) return a.team.localeCompare(b.team);
        return a.slot - b.slot;
      });
    }

    _resortTurnQueue() {
      this.turnQueue = this._sortBySpeed(this.turnQueue.filter((u) => u.alive));
    }

    _tickEndOfTurnStatuses(actor) {
      if (!actor || !actor.alive) return;
      let spdChanged = false;
      const nextStatuses = [];
      for (const status of actor.statuses) {
        if (!END_OF_TURN_STATUSES.has(status.type)) {
          nextStatuses.push(status);
          continue;
        }
        if (status.justApplied) {
          status.justApplied = false;
          nextStatuses.push(status);
          continue;
        }
        status.duration -= 1;
        if (status.duration > 0) {
          nextStatuses.push(status);
        } else if (status.type === STATUS_TYPES.SPD_UP || status.type === STATUS_TYPES.SLOW) {
          spdChanged = true;
        }
      }
      actor.statuses = nextStatuses;
      if (spdChanged) this._resortTurnQueue();
    }

    _applyInterceptSurgeBonus(actor, events) {
      if (!actor || actor.team !== 'A' || this._actionInterceptSurgeTriggered) return;
      const bonusRage = this.runMods?.interceptRageBonus || 0;
      const bonusAtk = this.runMods?.interceptAtkBuffPct || 0;
      if (bonusRage <= 0 && bonusAtk <= 0) return;
      this._actionInterceptSurgeTriggered = true;
      const livingAllies = getAliveByTeam(this.units, 'A');
      for (const ally of livingAllies) {
        if (bonusRage > 0) {
          const gained = addRage(ally, bonusRage);
          if (gained > 0) {
            events.push({
              type: 'RAGE_CHANGE',
              actorId: actor.id,
              targetId: ally.id,
              targetName: ally.name,
              source: 'INTERCEPT_SURGE',
              value: gained,
              rageAfter: ally.rage,
              maxRage: getUnitMaxRage(ally),
            });
          }
        }
        if (bonusAtk > 0) {
          const atkApplied = applyStatusEffect(
            ally,
            { type: STATUS_TYPES.ATK_UP, value: bonusAtk, duration: 2, skipJustApplied: true },
            actor,
            this.rng,
            this.combatMods
          );
          if (atkApplied && !atkApplied.blocked) {
            events.push({
              type: 'STATUS_APPLIED',
              actorId: actor.id,
              targetId: ally.id,
              status: STATUS_TYPES.ATK_UP,
              value: atkApplied.value,
              duration: atkApplied.duration,
              remainingShield: ally.shield,
            });
          }
        }
      }
    }

    _emitStatusResult(events, actor, target, applied, wasBossTelegraphing = false, prevIntentLabel = null) {
      if (!applied) return false;
      if (applied.bossStunConverted) {
        const stagRes = this._addWorldBossStagger(target, 20, 'STUN', events, actor, wasBossTelegraphing, prevIntentLabel);
        if (wasBossTelegraphing && target?.isBoss) {
          this._triggerBossIntercept(actor, target, 'STUN', prevIntentLabel, events);
        }
        if (actor?.team === 'A') {
          this._applyInterceptSurgeBonus(actor, events);
        }
        return stagRes;
      }
      if (applied.blocked) {
        events.push({
          type: 'STATUS_BLOCKED',
          actorId: actor.id,
          targetId: target.id,
          status: applied.type,
          reason: applied.reason,
        });
        return false;
      }
      if (applied.type === STATUS_TYPES.CLEANSE) {
        events.push({
          type: 'STATUS_CLEANSED',
          actorId: actor.id,
          targetId: target.id,
          removed: applied.removed,
          value: applied.value,
        });
        return applied.removed.includes(STATUS_TYPES.SLOW);
      }
      if (applied.type === STATUS_TYPES.ALLY_RAGE) {
        events.push({
          type: 'RAGE_CHANGE',
          actorId: actor.id,
          targetId: target.id,
          value: applied.value,
          rageAfter: applied.rageAfter,
          maxRage: applied.maxRage ?? getUnitMaxRage(target),
          source: 'ALLY_RAGE',
        });
        return false;
      }
      if (applied.type === STATUS_TYPES.SHIELD && applied.value > 0) {
        this._recordStat(actor?.id, 'shieldGranted', applied.value);
      }
      events.push({
        type: applied.type === STATUS_TYPES.SHIELD ? 'SHIELD_APPLIED' : 'STATUS_APPLIED',
        actorId: actor.id,
        targetId: target.id,
        status: applied.type,
        value: applied.value,
        duration: applied.duration,
        remainingShield: target.shield,
      });
      // Phase 4B: Wildfire & Blight — inflicting a DoT grants caster +6 Rage (strictly capped per action)
      if (
        actor?.team === 'A' &&
        actor.alive &&
        target?.team === 'B' &&
        this.anomalyEffects?.dotInflictRage > 0 &&
        (applied.type === STATUS_TYPES.BURN || applied.type === STATUS_TYPES.POISON || applied.type === STATUS_TYPES.SHOCK)
      ) {
        const cap = this.anomalyEffects.dotInflictRageCapPerAction ?? 18;
        const remainingCap = Math.max(0, cap - (this._actionDotRageGained || 0));
        const want = Math.min(remainingCap, this.anomalyEffects.dotInflictRage);
        if (want > 0) {
          const gained = addRage(actor, want);
          if (gained > 0) {
            this._actionDotRageGained = (this._actionDotRageGained || 0) + gained;
            events.push({
              type: 'RAGE_CHANGE',
              actorId: actor.id,
              targetId: actor.id,
              targetName: actor.name,
              source: 'ANOMALY_BLIGHT',
              value: gained,
              rageAfter: actor.rage,
              maxRage: getUnitMaxRage(actor),
            });
          }
        }
      }
      if (applied.type === STATUS_TYPES.STUN && actor?.team === 'A' && target?.team === 'B') {
        if (wasBossTelegraphing && target?.isBoss && !target.isColossalBoss) {
          this._triggerBossIntercept(actor, target, 'STUN', prevIntentLabel, events);
        }
        this._applyInterceptSurgeBonus(actor, events);
      }
      let spdChanged = applied.type === STATUS_TYPES.SPD_UP || applied.type === STATUS_TYPES.SLOW;
      if (
        target?.isColossalBoss &&
        (applied.type === STATUS_TYPES.SLOW || applied.type === STATUS_TYPES.DEF_DOWN)
      ) {
        if (this._addWorldBossStagger(target, 20, applied.type, events, actor, wasBossTelegraphing, prevIntentLabel)) {
          spdChanged = true;
        }
      }
      return spdChanged;
    }

    _canTeamChain(team) {
      return team === 'A' || Boolean(this.pvpSymmetricChain);
    }

    _getPactResonanceCap(team) {
      return 1 + (team === 'A' ? (this.runMods?.extraPactResonancePerRound || 0) : 0);
    }

    getUltChainState() {
      const countA = this._ultChain.pactResonanceUsedRound?.A || 0;
      const capA = this._getPactResonanceCap('A');
      return {
        team: this._ultChain.team,
        count: this._ultChain.count,
        lastActorTemplateId: this._ultChain.lastActorTemplateId,
        lastActorName: this._ultChain.lastActorName,
        pactResonanceCountTeamA: countA,
        pactResonanceCapTeamA: capA,
        pactResonanceUsedTeamA: countA >= capA,
      };
    }

    getActivePactBetween(team, tplIdA, tplIdB) {
      if (!tplIdA || !tplIdB || tplIdA === tplIdB) return null;
      const teamPacts = this.pacts?.[team] || [];
      return teamPacts.find((p) => Array.isArray(p?.members) && p.members.includes(tplIdA) && p.members.includes(tplIdB)) || null;
    }

    getReadyPactPartner(actor) {
      if (!actor || !actor.alive || !this._canTeamChain(actor.team)) return null;
      const usedCount = this._ultChain.pactResonanceUsedRound?.[actor.team] || 0;
      if (usedCount >= this._getPactResonanceCap(actor.team)) return null;
      const teamPacts = this.pacts?.[actor.team] || [];
      const matchingPacts = teamPacts.filter((p) => Array.isArray(p?.members) && p.members.includes(actor.templateId));
      if (matchingPacts.length === 0) return null;
      for (const pact of matchingPacts) {
        const partnerTplId = pact.members.find((m) => m !== actor.templateId);
        if (!partnerTplId) continue;
        const partner = this.units.find(
          (u) =>
            u.team === actor.team &&
            u.alive &&
            u.templateId === partnerTplId &&
            u.rage >= getUnitMaxRage(u) &&
            !(u.statuses || []).some((s) => s.type === STATUS_TYPES.STUN)
        );
        if (partner) return { partner, pact };
      }
      return null;
    }

    promoteReadyPactPartner(actor) {
      const match = this.getReadyPactPartner(actor);
      if (!match || !match.partner || !Array.isArray(this.turnQueue)) return null;
      const idx = this.turnQueue.findIndex((u) => u && u.id === match.partner.id && u.alive);
      if (idx === -1) return null;
      const [promoted] = this.turnQueue.splice(idx, 1);
      this.turnQueue.unshift(promoted);
      return match;
    }

    /**
     * Boss-Only Intent Telegraph (Phase 3 Lite 3B):
     * Strictly returns null for standard non-boss mobs so 6v6 stays clean on mobile.
     */
    getUnitIntent(unit) {
      if (!unit || !unit.alive || unit.team !== 'B' || !unit.isBoss || unit.isWorldBossAdd) {
        return null;
      }
      if ((unit.brokenTurns || 0) > 0) return null;
      if ((unit.statuses || []).some((s) => s.type === STATUS_TYPES.STUN)) return null;

      const maxRage = getUnitMaxRage(unit);
      if (unit.rage >= maxRage && unit.ultimateSkill) {
        const ult = unit.ultimateSkill;
        const effects = Array.isArray(ult.effects) ? ult.effects : [];
        const allyEffects = Array.isArray(ult.allyEffects) ? ult.allyEffects : [];
        const hasControl = effects.some((e) => e.type === STATUS_TYPES.STUN) ||
          effects.filter((e) => DEBUFF_STATUSES.has(e.type)).length >= 2;
        const isWard =
          (!ult.multiplier || ult.multiplier <= 0) ||
          ult.targetType === TARGET_TYPES.ALL_ALLIES ||
          Boolean(ult.healMaxHpPct || ult.healMultiplier) ||
          allyEffects.some((e) => e.type === STATUS_TYPES.SHIELD || e.type === STATUS_TYPES.IMMUNITY);
        const isAoe =
          ult.targetType === TARGET_TYPES.ALL_ENEMIES ||
          ult.targetType === TARGET_TYPES.FRONT_ROW ||
          ult.targetType === TARGET_TYPES.BACK_ROW;

        if (isWard && (!ult.multiplier || ult.multiplier <= 0.8)) {
          return {
            kind: 'ward_ult',
            label: 'WARD ULT',
            icon: 'shield',
            tone: 'amber',
            skillName: ult.name,
            detail: `Next Turn: ${ult.name} (Boss Ward / Sustain Ultimate)`,
          };
        }
        if (hasControl) {
          return {
            kind: 'ctrl_ult',
            label: 'CTRL ULT',
            icon: 'spark',
            tone: 'amber',
            skillName: ult.name,
            detail: `Next Turn: ${ult.name} (Control / Debuff Ultimate)`,
          };
        }
        if (isAoe) {
          return {
            kind: 'aoe_ult',
            label: 'AOE ULT',
            icon: 'flame',
            tone: 'crimson',
            skillName: ult.name,
            detail: `Next Turn: ${ult.name} (AoE Ultimate Strike)`,
          };
        }
        return {
          kind: 'boss_ult',
          label: 'BOSS ULT',
          icon: 'swords',
          tone: 'crimson',
          skillName: ult.name,
          detail: `Next Turn: ${ult.name} (Heavy Boss Ultimate)`,
        };
      }

      // Colossal World Boss next-round Phase Surge telegraph
      if (unit.isColossalBoss && this.worldBossMode) {
        const nextPhase = (this.worldBossPhases || []).find(
          (p) => p.phase > (this.worldBossPhase || 1) && p.startRound === this.round + 1
        );
        if (nextPhase) {
          return {
            kind: 'phase_surge',
            label: `PH.${nextPhase.phase} NEXT`,
            icon: 'crown',
            tone: 'amber',
            skillName: nextPhase.name || `Phase ${nextPhase.phase} Surge`,
            detail: `Next Round: Phase ${nextPhase.phase} Escalation (${nextPhase.name || 'Boss Surge'})`,
          };
        }
        return null;
      }

      // Campaign / Nightmare / Spire Boss periodic passive surge next turn (every 3rd turn)
      const passives = Array.isArray(unit.bossPassives) && unit.bossPassives.length > 0
        ? unit.bossPassives
        : (unit.bossPassive ? [unit.bossPassive] : []);
      const periodicWard = passives.find((p) => p && (p.id === 'tidal_aegis' || p.id === 'eclipse_dominion'));
      if (periodicWard && (unit.bossTurnCount || 0) % 3 === 2) {
        return {
          kind: 'boss_ward',
          label: 'BOSS WARD',
          icon: 'shield',
          tone: 'amber',
          skillName: periodicWard.name || 'Boss Ward',
          detail: `Next Turn: ${periodicWard.name || 'Boss Ward'} (Shield / Immunity Surge)`,
        };
      }

      return null;
    }

    _triggerBossIntercept(actor, boss, reason, intentLabel, events) {
      if (!actor || actor.team !== 'A' || !boss || boss.team !== 'B' || !boss.isBoss || boss.isWorldBossAdd) {
        return false;
      }
      if (this._roundInterceptedTargets.has(boss.id)) return false;
      this._roundInterceptedTargets.add(boss.id);

      const teamRageGain = 15;
      const livingAllies = getAliveByTeam(this.units, 'A');
      for (const ally of livingAllies) {
        const gained = addRage(ally, teamRageGain);
        if (gained > 0) {
          events.push({
            type: 'RAGE_CHANGE',
            actorId: actor.id,
            targetId: ally.id,
            targetName: ally.name,
            source: 'INTERCEPT',
            value: gained,
            rageAfter: ally.rage,
            maxRage: getUnitMaxRage(ally),
          });
        }
      }

      let staggerGain = 0;
      if (boss.isColossalBoss && (boss.brokenTurns || 0) === 0 && reason !== 'BOSS_BROKEN') {
        const beforeStag = boss.stagger || 0;
        this._addWorldBossStagger(boss, 10, 'INTERCEPT', events, actor, false, null);
        staggerGain = Math.max(0, (boss.stagger || 0) - beforeStag);
      }

      events.push({
        type: 'INTERCEPT_TRIGGER',
        actorId: actor.id,
        actorName: actor.name,
        targetId: boss.id,
        targetName: boss.name,
        reason,
        intentLabel: intentLabel || 'BOSS SURGE',
        teamRageGain: teamRageGain + (this.runMods?.interceptRageBonus || 0),
        staggerGain,
      });
      this._applyInterceptSurgeBonus(actor, events);
      return true;
    }

    _getColossalWorldBoss() {
      return this.units.find((u) => u.team === 'B' && u.isColossalBoss && u.alive) || null;
    }

    _addWorldBossStagger(boss, amount, reason, events, sourceActor = null, wasBossTelegraphing = false, prevIntentLabel = null) {
      if (!this.worldBossMode || !boss || !boss.alive || !boss.isColossalBoss) return false;
      if ((boss.brokenTurns || 0) > 0 || amount <= 0) return false;

      const max = boss.staggerMax || 100;
      const before = boss.stagger || 0;
      const preBreakIntent = wasBossTelegraphing ? { label: prevIntentLabel } : this.getUnitIntent(boss);
      boss.stagger = Math.min(max, before + Math.round(amount));
      const added = boss.stagger - before;
      if (added <= 0) return false;

      events.push({
        type: 'BOSS_STAGGER',
        targetId: boss.id,
        targetName: boss.name,
        amount: added,
        reason,
        stagger: boss.stagger,
        staggerMax: max,
      });

      if (boss.stagger >= max) {
        boss.brokenTurns = 1;
        boss.staggerBreaks = (boss.staggerBreaks || 0) + 1;
        const stripped = stripBuffs(boss, 99);
        events.push({
          type: 'BOSS_BROKEN',
          targetId: boss.id,
          targetName: boss.name,
          breaksCount: boss.staggerBreaks,
          bonusDmgPct: 35,
          strippedCount: stripped.removed.length,
          stagger: boss.stagger,
          staggerMax: max,
        });
        if (preBreakIntent && sourceActor?.team === 'A') {
          this._triggerBossIntercept(sourceActor, boss, 'BOSS_BROKEN', preBreakIntent.label, events);
        }
        if (stripped.spdChanged) {
          this._resortTurnQueue();
          return true;
        }
      }
      return false;
    }

    _onMoltenCoreDestroyed(events) {
      const boss = this._getColossalWorldBoss();
      if (boss) {
        this._addWorldBossStagger(boss, 25, 'CORE_DESTROYED', events);
      }
      const allies = getAliveByTeam(this.units, 'A');
      for (const ally of allies) {
        const gained = addRage(ally, 20);
        if (gained > 0) {
          events.push({
            type: 'RAGE_CHANGE',
            targetId: ally.id,
            targetName: ally.name,
            source: 'CORE_SHATTER',
            value: gained,
            rageAfter: ally.rage,
            maxRage: getUnitMaxRage(ally),
          });
        }
      }
    }

    _checkWorldBossMechanics(events) {
      if (!this.worldBossMode) return;
      const boss = this._getColossalWorldBoss();
      if (!boss) return;

      // Pyroclast: Summon 2 Molten Core adds (Slots 0 & 2) on Round 1, 5, 9
      if (
        this.worldBossMechanic === 'molten_cores' &&
        (this.round - 1) % 4 === 0 &&
        this._lastCoreSpawnRound !== this.round
      ) {
        this._lastCoreSpawnRound = this.round;
        const phaseScale = 1 + Math.max(0, (this.worldBossPhase || 1) - 1) * 0.25;
        let spawnedAny = false;
        for (const slot of [0, 2]) {
          const occupied = this.units.some((u) => u.team === 'B' && u.alive && u.slot === slot);
          if (occupied) continue;
          const coreBp = {
            id: `WB_CORE_${this.round}_${slot}`,
            templateId: 'boss_molten_core',
            name: 'Molten Core',
            element: 'fire',
            role: 'Add',
            level: boss.level || 30,
            stars: 3,
            slot,
            maxRage: 100,
            stats: {
              maxHp: Math.round(2400 * phaseScale),
              atk: Math.round(235 * (1 + Math.max(0, (this.worldBossPhase || 1) - 1) * 0.18)),
              def: 95,
              spd: 94,
              critRate: 0.08,
              critDmg: 1.4,
            },
            basicSkill: { name: 'Magma Charge', multiplier: 0, target: 'self', effects: [] },
            ultimateSkill: { name: 'Core Meltdown', multiplier: 1.35, target: 'all_enemies', energyCost: 100, effects: [] },
          };
          const coreUnit = createCombatant(coreBp, 'B');
          coreUnit.isWorldBossAdd = true;
          coreUnit.coreCountdown = 2;
          this.units.push(coreUnit);
          this.combatStats[coreUnit.id] = {
            unitId: coreUnit.id,
            templateId: coreUnit.templateId,
            name: coreUnit.name,
            team: 'B',
            element: coreUnit.element,
            role: coreUnit.role,
            stars: coreUnit.stars,
            isBoss: false,
            damageDealt: 0,
            damageTaken: 0,
            damageMitigated: 0,
            healingDone: 0,
            shieldGranted: 0,
            kills: 0,
            crits: 0,
            ultimatesUsed: 0,
          };
          this.turnQueue.push(coreUnit);
          spawnedAny = true;
          events.push({
            type: 'BOSS_SUMMON_ADD',
            actorId: boss.id,
            actorName: boss.name,
            addId: coreUnit.id,
            addName: coreUnit.name,
            slot,
            countdown: coreUnit.coreCountdown,
          });
        }
        if (spawnedAny) {
          this._resortTurnQueue();
        }
      }

      // Aethel-Nyx: Flip Astral Light <-> Umbral Shadow every 3 rounds (Rd 4, 7, 10)
      if (
        this.worldBossMechanic === 'polarity_shift' &&
        this.round >= 4 &&
        (this.round - 1) % 3 === 0 &&
        this._lastPolarityShiftRound !== this.round
      ) {
        this._lastPolarityShiftRound = this.round;
        boss.element = boss.element === 'light' ? 'shadow' : 'light';
        const polarityLabel = boss.element === 'light' ? '☀️ Astral Light' : '🌙 Umbral Shadow';
        const applied = applyStatusEffect(
          boss,
          { type: STATUS_TYPES.ATK_UP, value: 0.15, duration: 2 },
          boss,
          this.rng
        );
        if (applied) {
          const st = boss.statuses.find((s) => s.type === STATUS_TYPES.ATK_UP);
          if (st) st.justApplied = false;
        }
        events.push({
          type: 'BOSS_POLARITY_SHIFT',
          actorId: boss.id,
          actorName: boss.name,
          element: boss.element,
          polarityLabel,
        });
      }
    }

    getWorldBossDamage() {
      let total = 0;
      for (const u of this.units) {
        if (u.team === 'B') {
          total += this.combatStats?.[u.id]?.damageTaken || 0;
        }
      }
      return Math.round(total);
    }

    _checkWorldBossPhaseEscalation(events) {
      if (!this.worldBossMode || !this.worldBossPhases.length) return;
      let targetPhase = this.worldBossPhases[0];
      for (const p of this.worldBossPhases) {
        if (this.round >= (p.startRound || 1) && p.phase >= (targetPhase?.phase || 1)) {
          targetPhase = p;
        }
      }
      if (!targetPhase || targetPhase.phase <= this.worldBossPhase) return;

      this.worldBossPhase = targetPhase.phase;
      const bosses = getAliveByTeam(this.units, 'B').filter((u) => u.isColossalBoss || u.isBoss);
      let spdChanged = false;
      for (const boss of bosses) {
        const baseAtk = boss._wbBaseAtk || boss.stats.atk;
        const baseSpd = boss._wbBaseSpd || boss.stats.spd;
        boss.stats.atk = Math.max(1, Math.round(baseAtk * (targetPhase.atkMult || 1.0)));
        const nextSpd = Math.max(1, Math.round(baseSpd * (targetPhase.spdMult || 1.0)));
        if (nextSpd !== boss.stats.spd) {
          boss.stats.spd = nextSpd;
          spdChanged = true;
        }
        if (targetPhase.phase >= 3) {
          boss.bossEnraged = true;
        }
        if ((targetPhase.rageGain || 0) > 0) {
          addRage(boss, targetPhase.rageGain);
        }
        events.push({
          type: 'WORLD_BOSS_PHASE',
          phase: targetPhase.phase,
          name: targetPhase.name,
          summary: targetPhase.summary,
          actorId: boss.id,
          actorName: boss.name,
          element: boss.element,
          rageAfter: boss.rage,
          maxRage: getUnitMaxRage(boss),
        });
      }
      if (spdChanged) {
        this._resortTurnQueue();
      }
    }

    _triggerBossPassive(unit, trigger, events) {
      if (!unit || !unit.alive || !unit.isBoss) return false;
      const passives = Array.isArray(unit.bossPassives) && unit.bossPassives.length > 0
        ? unit.bossPassives
        : unit.bossPassive
          ? [unit.bossPassive]
          : [];
      if (passives.length === 0) return false;
      if (!unit.bossTriggeredIds) unit.bossTriggeredIds = {};
      let spdChanged = false;

      const applyBossBuff = (eff) => {
        const applied = applyStatusEffect(unit, eff, unit, this.rng);
        if (!applied) return;
        // If triggered off-turn (e.g., Enrage on taking enemy damage), don't skip the next end-of-turn tick
        if (this.currentActor?.id !== unit.id) {
          const st = unit.statuses.find((s) => s.type === eff.type);
          if (st) st.justApplied = false;
        }
        if (this._emitStatusResult(events, unit, unit, applied)) {
          spdChanged = true;
        }
      };

      if (trigger === 'TURN_START') {
        unit.bossTurnCount += 1;
        if (unit.bossTurnCount % 3 === 0) {
          for (const passive of passives) {
            if (passive.id === 'tidal_aegis') {
              events.push({
                type: 'BOSS_PASSIVE',
                actorId: unit.id,
                actorName: unit.name,
                element: unit.element,
                passiveId: passive.id,
                passiveName: passive.name,
                summary: '25% Shield & +25% DEF',
              });
              applyBossBuff({ type: STATUS_TYPES.SHIELD, scaleWithMaxHp: 0.25, duration: 2 });
              applyBossBuff({ type: STATUS_TYPES.DEF_UP, value: 0.25, duration: 2 });
            } else if (passive.id === 'eclipse_dominion') {
              events.push({
                type: 'BOSS_PASSIVE',
                actorId: unit.id,
                actorName: unit.name,
                element: unit.element,
                passiveId: passive.id,
                passiveName: passive.name,
                summary: '22% Shield & Immunity',
              });
              applyBossBuff({ type: STATUS_TYPES.SHIELD, scaleWithMaxHp: 0.22, duration: 2 });
              applyBossBuff({ type: STATUS_TYPES.IMMUNITY, duration: 1 });
            }
          }
        }
      } else if (trigger === 'ON_DAMAGE') {
        if (unit.hp <= unit.stats.maxHp * 0.5) {
          for (const passive of passives) {
            if (unit.bossTriggeredIds[passive.id]) continue;
            if (passive.id === 'molten_enrage') {
              unit.bossTriggeredIds[passive.id] = true;
              unit.bossEnraged = true;
              events.push({
                type: 'BOSS_PASSIVE',
                actorId: unit.id,
                actorName: unit.name,
                element: unit.element,
                passiveId: passive.id,
                passiveName: passive.name,
                summary: '+35% ATK & +25% SPD',
              });
              applyBossBuff({ type: STATUS_TYPES.ATK_UP, value: 0.35, duration: 3 });
              applyBossBuff({ type: STATUS_TYPES.SPD_UP, value: 0.25, duration: 3 });
            } else if (passive.id === 'overcharge') {
              unit.bossTriggeredIds[passive.id] = true;
              unit.bossEnraged = true;
              events.push({
                type: 'BOSS_PASSIVE',
                actorId: unit.id,
                actorName: unit.name,
                element: unit.element,
                passiveId: passive.id,
                passiveName: passive.name,
                summary: '+30% ATK, +30% SPD & +40 Rage',
              });
              applyBossBuff({ type: STATUS_TYPES.ATK_UP, value: 0.30, duration: 3 });
              applyBossBuff({ type: STATUS_TYPES.SPD_UP, value: 0.30, duration: 3 });
              const gained = addRage(unit, 40);
              if (gained > 0) {
                events.push({
                  type: 'RAGE_CHANGE',
                  actorId: unit.id,
                  targetId: unit.id,
                  value: gained,
                  rageAfter: unit.rage,
                  maxRage: getUnitMaxRage(unit),
                  source: 'BOSS_PASSIVE',
                });
              }
            } else if (passive.id === 'eclipse_dominion') {
              unit.bossTriggeredIds[passive.id] = true;
              unit.bossEnraged = true;
              events.push({
                type: 'BOSS_PASSIVE',
                actorId: unit.id,
                actorName: unit.name,
                element: unit.element,
                passiveId: passive.id,
                passiveName: passive.name,
                summary: 'Enraged +35% ATK',
              });
              applyBossBuff({ type: STATUS_TYPES.ATK_UP, value: 0.35, duration: 3 });
            }
          }
        }
      }

      if (spdChanged) {
        this._resortTurnQueue();
      }
      return spdChanged;
    }

    startNextRound() {
      if (this.round >= this.maxRounds) {
        this.winner = 'DRAW';
        this.turnQueue = [];
        return;
      }
      this.round += 1;
      this.combatMods.round = this.round;
      this._roundExtraTurnUsed.clear();
      this._roundAssistCounts.clear();
      this._roundBastionUsed.clear();
      this._roundEnemyUltRipUsed.clear();
      this._roundDebuffAssistUsed.clear();
      this._roundInterceptedTargets.clear();
      this._ultChain.team = null;
      this._ultChain.count = 0;
      this._ultChain.lastActorTemplateId = null;
      this._ultChain.lastActorName = null;
      this._ultChain.pactResonanceUsedRound = { A: 0, B: 0 };
      this._ultChain.overdriveRageUsedRound.clear();
      this.turnQueue = this._sortBySpeed(this.units.filter((u) => u.alive));
    }

    _checkReviveTrigger(fallenUnit) {
      if (!fallenUnit || fallenUnit.alive || fallenUnit.isWorldBossAdd) return false;
      const alreadyQueued = this.interruptQueue.some(
        (entry) => entry.type === 'REVIVE_TRIGGER' && entry.targetId === fallenUnit.id
      );
      if (alreadyQueued) return false;
      const guardian = getAliveByTeam(this.units, fallenUnit.team).find(
        (u) =>
          u.id !== fallenUnit.id &&
          u.apexTrait?.kind === 'rebirth_guardian' &&
          !this._reviveUsedUnits.has(u.id)
      );
      if (!guardian) return false;
      this._reviveUsedUnits.add(guardian.id);
      this.interruptQueue.unshift({
        type: 'REVIVE_TRIGGER',
        guardianId: guardian.id,
        targetId: fallenUnit.id,
      });
      return true;
    }

    _enqueueUltAssists(caster, preferredTargetId) {
      if (!caster || !caster.alive) return;
      const teammates = getAliveByTeam(this.units, caster.team).filter(
        (u) =>
          u.id !== caster.id &&
          u.apexTrait?.kind === 'ult_assist' &&
          !u.statuses.some((s) => s.type === STATUS_TYPES.STUN)
      );
      for (const ally of teammates) {
        const used = this._roundAssistCounts.get(ally.id) || 0;
        const cap = ally.apexTrait.maxPerRound || 2;
        if (used >= cap) continue;
        this._roundAssistCounts.set(ally.id, used + 1);
        this.interruptQueue.push({
          type: 'ASSIST_ATTACK',
          actorId: ally.id,
          sourceAllyId: caster.id,
          sourceAllyName: caster.name,
          preferredTargetId,
        });
      }
    }

    _checkBastionGuard(damagedUnit, prevHp) {
      if (!damagedUnit || !damagedUnit.alive || damagedUnit.isWorldBossAdd) return;
      const maxHp = Math.max(1, damagedUnit.stats?.maxHp || 1);
      const wardens = getAliveByTeam(this.units, damagedUnit.team).filter(
        (u) =>
          u.id !== damagedUnit.id &&
          u.apexTrait?.kind === 'bastion_guard' &&
          !this._roundBastionUsed.has(u.id) &&
          !u.statuses.some((s) => s.type === STATUS_TYPES.STUN)
      );
      for (const warden of wardens) {
        const thresh = warden.apexTrait.threshold ?? 0.5;
        if (prevHp / maxHp >= thresh && damagedUnit.hp / maxHp < thresh) {
          this._roundBastionUsed.add(warden.id);
          this.interruptQueue.push({
            type: 'BASTION_GUARD',
            actorId: warden.id,
            targetId: damagedUnit.id,
          });
        }
      }
    }

    _enqueueEnemyUltRipostes(caster) {
      if (!caster || !caster.alive) return;
      const enemyTeam = caster.team === 'A' ? 'B' : 'A';
      const rippers = getAliveByTeam(this.units, enemyTeam).filter(
        (u) =>
          u.apexTrait?.kind === 'enemy_ult_rip' &&
          !this._roundEnemyUltRipUsed.has(u.id) &&
          !u.statuses.some((s) => s.type === STATUS_TYPES.STUN)
      );
      for (const ripper of rippers) {
        this._roundEnemyUltRipUsed.add(ripper.id);
        this.interruptQueue.push({
          type: 'ENEMY_ULT_RIP',
          actorId: ripper.id,
          targetId: caster.id,
          sourceEnemyName: caster.name,
        });
      }
    }

    _enqueueDebuffAssists(sourceActor, targetUnit, statusType) {
      if (!sourceActor || !targetUnit || !targetUnit.alive || sourceActor.team === targetUnit.team) return;
      if (
        statusType !== STATUS_TYPES.BURN &&
        statusType !== STATUS_TYPES.POISON &&
        statusType !== STATUS_TYPES.DEF_DOWN
      ) {
        return;
      }
      const assassins = getAliveByTeam(this.units, sourceActor.team).filter(
        (u) =>
          u.id !== sourceActor.id &&
          u.apexTrait?.kind === 'debuff_assist' &&
          !this._roundDebuffAssistUsed.has(u.id) &&
          !u.statuses.some((s) => s.type === STATUS_TYPES.STUN)
      );
      for (const assassin of assassins) {
        this._roundDebuffAssistUsed.add(assassin.id);
        this.interruptQueue.push({
          type: 'DEBUFF_ASSIST',
          actorId: assassin.id,
          targetId: targetUnit.id,
          sourceAllyName: sourceActor.name,
        });
      }
    }

    _processNextInterrupt(events) {
      while (this.interruptQueue.length > 0) {
        const entry = this.interruptQueue.shift();

        if (entry.type === 'REVIVE_TRIGGER') {
          const guardian = this.units.find((u) => u.id === entry.guardianId);
          const target = this.units.find((u) => u.id === entry.targetId);
          if (!guardian || !guardian.alive || !target || target.alive) continue;

          const hpPct =
            (guardian.apexTrait?.reviveHpPct || 0.4) + (guardian.awakened5?.reviveHpBonus || 0);
          const restoredHp = Math.max(1, Math.round(target.stats.maxHp * hpPct));
          target.alive = true;
          target.hp = Math.min(target.stats.maxHp, restoredHp);
          target.shield = 0;
          target.statuses = [];

          const rageGranted = addRage(target, guardian.apexTrait?.reviveRage || 50);
          this._recordStat(guardian.id, 'healingDone', target.hp);

          events.push({
            type: 'INTERRUPT_REVIVE',
            actorId: guardian.id,
            actorName: guardian.name,
            targetId: target.id,
            targetName: target.name,
            value: target.hp,
            rageGranted,
            element: guardian.element,
            remainingHp: target.hp,
          });

          if (guardian.passive3?.kind === 'revive_shield') {
            const shieldRes = applyStatusEffect(
              target,
              { type: STATUS_TYPES.SHIELD, scaleWithMaxHp: guardian.passive3.value || 0.2, duration: 2 },
              guardian,
              this.rng,
              this.combatMods
            );
            this._emitStatusResult(events, guardian, target, shieldRes);
          }
          if (guardian.awakened5?.reviveAtkBuff > 0) {
            const atkRes = applyStatusEffect(
              target,
              { type: STATUS_TYPES.ATK_UP, value: guardian.awakened5.reviveAtkBuff, duration: 2, skipJustApplied: true },
              guardian,
              this.rng,
              this.combatMods
            );
            this._emitStatusResult(events, guardian, target, atkRes);
          }

          if (!this.turnQueue.includes(target)) {
            this.turnQueue.push(target);
            this._resortTurnQueue();
          }
          this.currentActor = guardian;
          return { handled: true, result: { actor: guardian, events, canAct: false } };
        }

        if (entry.type === 'ASSIST_ATTACK') {
          const assistant = this.units.find((u) => u.id === entry.actorId);
          if (!assistant || !assistant.alive) continue;
          if (assistant.statuses.some((s) => s.type === STATUS_TYPES.STUN)) continue;
          const targets = resolveTargets(assistant, TARGET_TYPES.SINGLE_FRONT, this.units, entry.preferredTargetId);
          if (targets.length === 0) continue;

          const target = targets[0];
          const mult =
            (assistant.apexTrait?.multiplier || 0.65) +
            (assistant.passive3?.kind === 'assist_power' ? assistant.passive3.value || 0.15 : 0);
          const shockChance = Math.min(
            1,
            (assistant.apexTrait?.shockChance || 0.5) + (assistant.awakened5?.assistShockBonus || 0)
          );

          this.currentActor = assistant;
          events.push({
            type: 'INTERRUPT_ASSIST',
            actorId: assistant.id,
            actorName: assistant.name,
            sourceAllyName: entry.sourceAllyName || 'Ally',
            targetId: target.id,
            targetName: target.name,
            element: assistant.element,
          });

          const { damage, mitigated, isCrit, elementMultiplier } = calculateDamage(
            assistant,
            target,
            mult,
            this.rng,
            this.combatMods
          );
          const { hpDamage, shieldAbsorbed, defeated } = applyDamageToUnit(target, damage);
          const totalHitDmg = hpDamage + shieldAbsorbed;
          this._recordStat(assistant.id, 'damageDealt', totalHitDmg);
          this._recordStat(target.id, 'damageTaken', totalHitDmg);
          this._recordStat(target.id, 'damageMitigated', (mitigated || 0) + (shieldAbsorbed || 0));
          if (isCrit) this._recordStat(assistant.id, 'crits', 1);
          if (defeated) this._recordStat(assistant.id, 'kills', 1);

          events.push({
            type: 'DAMAGE',
            actorId: assistant.id,
            targetId: target.id,
            targetName: target.name,
            skillName: 'Synaptic Assist',
            value: hpDamage,
            shieldAbsorbed,
            isCrit,
            elementMultiplier,
            remainingHp: target.hp,
            remainingShield: target.shield,
          });

          let spdChanged = false;
          if (defeated) {
            events.push({
              type: 'UNIT_DEFEATED',
              actorId: assistant.id,
              targetId: target.id,
              targetName: target.name,
            });
            if (target.isWorldBossAdd && assistant.team === 'A') {
              this._onMoltenCoreDestroyed(events);
            }
            this._checkReviveTrigger(target);
            if (assistant.alive && RAGE_CONFIG.ON_KILL > 0) {
              const killRage = addRage(assistant, RAGE_CONFIG.ON_KILL);
              if (killRage > 0) {
                events.push({
                  type: 'RAGE_CHANGE',
                  targetId: assistant.id,
                  targetName: assistant.name,
                  source: 'ON_KILL',
                  value: killRage,
                  rageAfter: assistant.rage,
                  maxRage: getUnitMaxRage(assistant),
                });
              }
            }
          } else {
            if (target.isColossalBoss && totalHitDmg > 0) {
              const staggerAmt = elementMultiplier > 1 ? 15 : 5;
              if (this._addWorldBossStagger(target, staggerAmt, elementMultiplier > 1 ? 'WEAKNESS' : 'HIT', events, assistant)) {
                spdChanged = true;
              }
            }
            const shockRes = applyStatusEffect(
              target,
              { type: STATUS_TYPES.SHOCK, scaleWithAtk: 0.35, rageDrain: 5, duration: 2, chance: shockChance },
              assistant,
              this.rng,
              this.combatMods
            );
            if (this._emitStatusResult(events, assistant, target, shockRes)) {
              spdChanged = true;
            }
            if (this._triggerBossPassive(target, 'ON_DAMAGE', events)) {
              spdChanged = true;
            }
          }

          const assistRage = addRage(assistant, 5);
          if (assistRage > 0) {
            events.push({
              type: 'RAGE_CHANGE',
              actorId: assistant.id,
              targetId: assistant.id,
              value: assistRage,
              rageAfter: assistant.rage,
              maxRage: getUnitMaxRage(assistant),
            });
          }

          // Tempest Relay Apex Pact: Synaptic Assist grants +10 Rage to the lowest-Rage ally
          const relayRageAmt = this.pactMods?.[assistant.team]?.assistAllyRage || 0;
          if (relayRageAmt > 0) {
            const livingAllies = getAliveByTeam(this.units, assistant.team);
            const needy = livingAllies.filter((u) => u.rage < getUnitMaxRage(u));
            const pool = needy.length > 0 ? needy : livingAllies;
            if (pool.length > 0) {
              const lowest = [...pool].sort((a, b) => a.rage / getUnitMaxRage(a) - b.rage / getUnitMaxRage(b))[0];
              const gainedRelay = addRage(lowest, relayRageAmt);
              if (gainedRelay > 0) {
                events.push({
                  type: 'RAGE_CHANGE',
                  actorId: assistant.id,
                  targetId: lowest.id,
                  targetName: lowest.name,
                  source: 'TEMPEST_RELAY',
                  value: gainedRelay,
                  rageAfter: lowest.rage,
                  maxRage: getUnitMaxRage(lowest),
                });
              }
            }
          }

          if (spdChanged) this._resortTurnQueue();
          this.winner = this.checkWinner();
          return { handled: true, result: { actor: assistant, events, canAct: false } };
        }

        if (entry.type === 'EXTRA_TURN') {
          const actor = this.units.find((u) => u.id === entry.actorId);
          if (!actor || !actor.alive) continue;
          if (actor.statuses.some((s) => s.type === STATUS_TYPES.STUN)) continue;
          const enemyTeam = actor.team === 'A' ? 'B' : 'A';
          if (getAliveByTeam(this.units, enemyTeam).length === 0) continue;

          this.currentActor = actor;
          this._nextActionIsInterrupt = true;
          let rageBonus = 0;
          if (actor.awakened5?.extraTurnRageBonus > 0) {
            rageBonus = addRage(actor, actor.awakened5.extraTurnRageBonus);
          }
          events.push({
            type: 'INTERRUPT_EXTRA_TURN',
            actorId: actor.id,
            actorName: actor.name,
            element: actor.element,
            rageBonus,
          });
          return { handled: true, result: { actor, events, canAct: true } };
        }

        if (entry.type === 'BASTION_GUARD') {
          const warden = this.units.find((u) => u.id === entry.actorId);
          const ally = this.units.find((u) => u.id === entry.targetId);
          if (!warden || !warden.alive || !ally || !ally.alive) continue;
          if (warden.statuses.some((s) => s.type === STATUS_TYPES.STUN)) continue;

          this.currentActor = warden;
          events.push({
            type: 'INTERRUPT_BASTION',
            actorId: warden.id,
            actorName: warden.name,
            targetId: ally.id,
            targetName: ally.name,
            element: warden.element,
          });

          let spdChanged = false;
          const tauntRes = applyStatusEffect(
            warden,
            { type: STATUS_TYPES.TAUNT, duration: 1, skipJustApplied: true },
            warden,
            this.rng,
            this.combatMods
          );
          if (this._emitStatusResult(events, warden, warden, tauntRes)) spdChanged = true;

          const shieldPct =
            (warden.apexTrait?.shieldPct || 0.16) +
            (warden.passive3?.kind === 'bastion_shield_cleanse' ? warden.passive3.value || 0.06 : 0);
          const shieldRes = applyStatusEffect(
            ally,
            { type: STATUS_TYPES.SHIELD, scaleWithMaxHp: shieldPct, duration: 2 },
            warden,
            this.rng,
            this.combatMods
          );
          if (this._emitStatusResult(events, warden, ally, shieldRes)) spdChanged = true;

          if (warden.passive3?.kind === 'bastion_shield_cleanse') {
            const cleanRes = applyStatusEffect(
              ally,
              { type: STATUS_TYPES.CLEANSE, value: 1 },
              warden,
              this.rng,
              this.combatMods
            );
            if (this._emitStatusResult(events, warden, ally, cleanRes)) spdChanged = true;
          }

          const guardRage = addRage(warden, 5);
          if (guardRage > 0) {
            events.push({
              type: 'RAGE_CHANGE',
              actorId: warden.id,
              targetId: warden.id,
              value: guardRage,
              rageAfter: warden.rage,
              maxRage: getUnitMaxRage(warden),
            });
          }

          if (spdChanged) this._resortTurnQueue();
          return { handled: true, result: { actor: warden, events, canAct: false } };
        }

        if (entry.type === 'ENEMY_ULT_RIP') {
          const ripper = this.units.find((u) => u.id === entry.actorId);
          const target = this.units.find((u) => u.id === entry.targetId);
          if (!ripper || !ripper.alive || !target || !target.alive) continue;
          if (ripper.statuses.some((s) => s.type === STATUS_TYPES.STUN)) continue;

          const mult =
            (ripper.apexTrait?.multiplier || 0.45) +
            (ripper.passive3?.kind === 'riptide_power' ? ripper.passive3.value || 0.15 : 0);

          this.currentActor = ripper;
          events.push({
            type: 'INTERRUPT_RIPTIDE',
            actorId: ripper.id,
            actorName: ripper.name,
            sourceEnemyName: entry.sourceEnemyName || target.name,
            targetId: target.id,
            targetName: target.name,
            element: ripper.element,
          });

          const { damage, mitigated, isCrit, elementMultiplier } = calculateDamage(
            ripper,
            target,
            mult,
            this.rng,
            this.combatMods
          );
          const { hpDamage, shieldAbsorbed, defeated } = applyDamageToUnit(target, damage);
          const totalHitDmg = hpDamage + shieldAbsorbed;
          this._recordStat(ripper.id, 'damageDealt', totalHitDmg);
          this._recordStat(target.id, 'damageTaken', totalHitDmg);
          this._recordStat(target.id, 'damageMitigated', (mitigated || 0) + (shieldAbsorbed || 0));
          if (isCrit) this._recordStat(ripper.id, 'crits', 1);
          if (defeated) this._recordStat(ripper.id, 'kills', 1);

          events.push({
            type: 'DAMAGE',
            actorId: ripper.id,
            targetId: target.id,
            targetName: target.name,
            skillName: 'Riptide Surge',
            value: hpDamage,
            shieldAbsorbed,
            isCrit,
            elementMultiplier,
            remainingHp: target.hp,
            remainingShield: target.shield,
          });

          let spdChanged = false;
          if (defeated) {
            events.push({
              type: 'UNIT_DEFEATED',
              actorId: ripper.id,
              targetId: target.id,
              targetName: target.name,
            });
            if (target.isWorldBossAdd && ripper.team === 'A') {
              this._onMoltenCoreDestroyed(events);
            }
            this._checkReviveTrigger(target);
          } else {
            const stripped = stripBuffs(target, 1);
            if (stripped.removed.length > 0) {
              if (stripped.spdChanged) spdChanged = true;
              events.push({
                type: 'BUFF_STRIPPED',
                actorId: ripper.id,
                targetId: target.id,
                targetName: target.name,
                removed: stripped.removed,
                value: stripped.removed.length,
                remainingShield: target.shield,
              });
              if (target.isColossalBoss) {
                if (this._addWorldBossStagger(target, 20, 'BUFF_STRIPPED', events)) spdChanged = true;
              }
            }
            const slowRes = applyStatusEffect(
              target,
              { type: STATUS_TYPES.SLOW, value: ripper.apexTrait?.slowValue || 0.2, duration: 2, chance: 0.85 },
              ripper,
              this.rng,
              this.combatMods
            );
            if (this._emitStatusResult(events, ripper, target, slowRes)) spdChanged = true;
            if (ripper.passive3?.kind === 'riptide_power' && (ripper.passive3.rageDrain || 0) > 0) {
              const drained = Math.min(target.rage, ripper.passive3.rageDrain);
              if (drained > 0) {
                target.rage -= drained;
                events.push({
                  type: 'RAGE_CHANGE',
                  actorId: ripper.id,
                  targetId: target.id,
                  value: -drained,
                  rageAfter: target.rage,
                  maxRage: getUnitMaxRage(target),
                });
              }
            }
            if (target.isColossalBoss && totalHitDmg > 0) {
              const staggerAmt = elementMultiplier > 1 ? 15 : 5;
              if (this._addWorldBossStagger(target, staggerAmt, elementMultiplier > 1 ? 'WEAKNESS' : 'HIT', events, ripper)) {
                spdChanged = true;
              }
            }
            if (this._triggerBossPassive(target, 'ON_DAMAGE', events)) spdChanged = true;
          }

          const ripRage = addRage(ripper, 5);
          if (ripRage > 0) {
            events.push({
              type: 'RAGE_CHANGE',
              actorId: ripper.id,
              targetId: ripper.id,
              value: ripRage,
              rageAfter: ripper.rage,
              maxRage: getUnitMaxRage(ripper),
            });
          }

          if (spdChanged) this._resortTurnQueue();
          this.winner = this.checkWinner();
          return { handled: true, result: { actor: ripper, events, canAct: false } };
        }

        if (entry.type === 'DEBUFF_ASSIST') {
          const assassin = this.units.find((u) => u.id === entry.actorId);
          const target = this.units.find((u) => u.id === entry.targetId);
          if (!assassin || !assassin.alive || !target || !target.alive) continue;
          if (assassin.statuses.some((s) => s.type === STATUS_TYPES.STUN)) continue;

          const mult = assassin.apexTrait?.multiplier || 0.5;
          const debuffCount = (target.statuses || []).filter((s) => DEBUFF_STATUSES.has(s.type)).length;
          const forceCrit = debuffCount >= (assassin.apexTrait?.autoCritDebuffs || 2);
          const critDmgBonus =
            assassin.passive3?.kind === 'ambush_crit_lifesteal' ? assassin.passive3.critDmgBonus || 0.15 : 0;

          this.currentActor = assassin;
          events.push({
            type: 'INTERRUPT_AMBUSH',
            actorId: assassin.id,
            actorName: assassin.name,
            sourceAllyName: entry.sourceAllyName || 'Ally',
            targetId: target.id,
            targetName: target.name,
            element: assassin.element,
          });

          const { damage, mitigated, isCrit, elementMultiplier } = calculateDamage(
            assassin,
            target,
            mult,
            this.rng,
            { ...this.combatMods, forceCrit, critDmgBonus }
          );
          const { hpDamage, shieldAbsorbed, defeated } = applyDamageToUnit(target, damage);
          const totalHitDmg = hpDamage + shieldAbsorbed;
          this._recordStat(assassin.id, 'damageDealt', totalHitDmg);
          this._recordStat(target.id, 'damageTaken', totalHitDmg);
          this._recordStat(target.id, 'damageMitigated', (mitigated || 0) + (shieldAbsorbed || 0));
          if (isCrit) this._recordStat(assassin.id, 'crits', 1);
          if (defeated) this._recordStat(assassin.id, 'kills', 1);

          events.push({
            type: 'DAMAGE',
            actorId: assassin.id,
            targetId: target.id,
            targetName: target.name,
            skillName: 'Phantom Ambush',
            value: hpDamage,
            shieldAbsorbed,
            isCrit,
            elementMultiplier,
            remainingHp: target.hp,
            remainingShield: target.shield,
          });

          const ambushPactLs = this.pactMods?.[assassin.team]?.memberBonuses?.[assassin.templateId]?.lifestealPct || 0;
          const ambushTotalLs =
            (assassin.passive3?.kind === 'ambush_crit_lifesteal' ? (assassin.passive3.lifestealPct || 0) : 0) +
            ambushPactLs;
          if (assassin.alive && hpDamage > 0 && ambushTotalLs > 0) {
            const lsHeal = applyHealToUnit(assassin, Math.max(1, Math.round(hpDamage * ambushTotalLs)));
            if (lsHeal > 0) {
              this._recordStat(assassin.id, 'healingDone', lsHeal);
              events.push({
                type: 'HEAL',
                actorId: assassin.id,
                targetId: assassin.id,
                targetName: assassin.name,
                skillName: ambushPactLs > 0 ? 'Event Eclipse' : 'Veil of Dread',
                value: lsHeal,
                remainingHp: assassin.hp,
              });
            }
          }

          let spdChanged = false;
          if (defeated) {
            events.push({
              type: 'UNIT_DEFEATED',
              actorId: assassin.id,
              targetId: target.id,
              targetName: target.name,
            });
            if (target.isWorldBossAdd && assassin.team === 'A') {
              this._onMoltenCoreDestroyed(events);
            }
            this._checkReviveTrigger(target);
            if (assassin.alive && RAGE_CONFIG.ON_KILL > 0) {
              const killRage = addRage(assassin, RAGE_CONFIG.ON_KILL);
              if (killRage > 0) {
                events.push({
                  type: 'RAGE_CHANGE',
                  targetId: assassin.id,
                  targetName: assassin.name,
                  source: 'ON_KILL',
                  value: killRage,
                  rageAfter: assassin.rage,
                  maxRage: getUnitMaxRage(assassin),
                });
              }
            }
          } else {
            if (target.isColossalBoss && totalHitDmg > 0) {
              const staggerAmt = elementMultiplier > 1 ? 15 : 5;
              if (this._addWorldBossStagger(target, staggerAmt, elementMultiplier > 1 ? 'WEAKNESS' : 'HIT', events, assassin)) {
                spdChanged = true;
              }
            }
            const hbRes = applyStatusEffect(
              target,
              { type: STATUS_TYPES.HEAL_BLOCK, value: 0.65, duration: 2, chance: 0.85 },
              assassin,
              this.rng,
              this.combatMods
            );
            if (this._emitStatusResult(events, assassin, target, hbRes)) spdChanged = true;
            if (this._triggerBossPassive(target, 'ON_DAMAGE', events)) spdChanged = true;
          }

          const ambRage = addRage(assassin, 5);
          if (ambRage > 0) {
            events.push({
              type: 'RAGE_CHANGE',
              actorId: assassin.id,
              targetId: assassin.id,
              value: ambRage,
              rageAfter: assassin.rage,
              maxRage: getUnitMaxRage(assassin),
            });
          }

          if (spdChanged) this._resortTurnQueue();
          this.winner = this.checkWinner();
          return { handled: true, result: { actor: assassin, events, canAct: false } };
        }
      }
      return { handled: false, result: null };
    }

    peekNextActor() {
      while (this.turnQueue.length > 0 && !this.turnQueue[0].alive) {
        this.turnQueue.shift();
      }
      if (this.turnQueue.length === 0) {
        this.startNextRound();
        if (this.winner) return null;
      }
      return this.turnQueue[0] || null;
    }

    getUpcomingOrder(limit = 8) {
      const upcoming = this.turnQueue.filter((u) => u.alive);
      if (upcoming.length >= limit) return upcoming.slice(0, limit);
      const nextRoundPool = this._sortBySpeed(this.units.filter((u) => u.alive));
      return [...upcoming, ...nextRoundPool].slice(0, limit);
    }

    _triggerResonanceBursts(events, currentTurnActorId = null) {
      if (this.round < 3 || this.round % 3 !== 0 || this._lastResonanceRound === this.round) return;
      this._lastResonanceRound = this.round;

      for (const team of ['A', 'B']) {
        const syn = this.synergies?.[team];
        if (!syn || !syn.hasSynergy) continue;
        const allies = getAliveByTeam(this.units, team);
        const enemies = getAliveByTeam(this.units, team === 'A' ? 'B' : 'A');
        if (allies.length === 0 || enemies.length === 0) continue;

        const lead = allies[0];
        const atkLead = allies.reduce(
          (best, u) => (getEffectiveStat(u, 'atk') > getEffectiveStat(best, 'atk') ? u : best),
          allies[0]
        );
        const has3Same = syn.auras.find((a) => a.id === 'SAME_ELEMENT_3');
        const has4Dist = syn.auras.find((a) => a.id === 'DISTINCT_ELEMENTS_4');

        if (has3Same && has3Same.elements?.length > 0) {
          const el = has3Same.elements[0];
          const burstMap = {
            fire:     { title: 'Inferno Resonance',  summary: 'Burns all foes (2t)' },
            water:    { title: 'Abyssal Resonance',  summary: 'Heals squad +12% Max HP' },
            nature:   { title: 'Verdant Resonance',  summary: 'Regen (2t) & -15% DMG (2t)' },
            electric: { title: 'Tempest Resonance',  summary: 'Shocks all foes (-5 Rage/t)' },
            light:    { title: 'Radiant Resonance',  summary: 'Grants 15% Max HP Shield' },
            shadow:   { title: 'Eclipse Resonance',  summary: 'Shreds foe DEF -20% (2t)' },
          };
          const meta = burstMap[el] || { title: 'Elemental Resonance', summary: 'Synergy surge!' };
          events.push({
            type: 'RESONANCE_BURST',
            team,
            auraId: 'SAME_ELEMENT_3',
            element: el,
            title: meta.title,
            summary: meta.summary,
          });

          if (el === 'fire') {
            for (const foe of enemies) {
              const applied = applyStatusEffect(
                foe,
                {
                  type: STATUS_TYPES.BURN,
                  scaleWithAtk: 0.45,
                  duration: 2,
                  skipInitialStartTick: foe.id === currentTurnActorId,
                },
                atkLead,
                this.rng,
                this.combatMods
              );
              this._emitStatusResult(events, atkLead, foe, applied);
            }
          } else if (el === 'water') {
            for (const ally of allies) {
              const healed = applyHealToUnit(ally, Math.round(ally.stats.maxHp * 0.12));
              if (healed > 0) {
                this._recordStat(lead.id, 'healingDone', healed);
                events.push({ type: 'HEAL', actorId: lead.id, targetId: ally.id, targetName: ally.name, value: healed, remainingHp: ally.hp });
              }
            }
          } else if (el === 'nature') {
            for (const ally of allies) {
              const r1 = applyStatusEffect(
                ally,
                {
                  type: STATUS_TYPES.HEAL,
                  scaleWithTargetMaxHp: 0.08,
                  duration: 2,
                  skipInitialStartTick: ally.id === currentTurnActorId,
                },
                lead,
                this.rng,
                this.combatMods
              );
              this._emitStatusResult(events, lead, ally, r1);
              const r2 = applyStatusEffect(
                ally,
                { type: STATUS_TYPES.DMG_REDUCE, value: 0.15, duration: 2, skipJustApplied: true },
                lead,
                this.rng,
                this.combatMods
              );
              this._emitStatusResult(events, lead, ally, r2);
            }
          } else if (el === 'electric') {
            for (const foe of enemies) {
              const applied = applyStatusEffect(
                foe,
                {
                  type: STATUS_TYPES.SHOCK,
                  scaleWithAtk: 0.35,
                  rageDrain: 5,
                  duration: 2,
                  skipInitialStartTick: foe.id === currentTurnActorId,
                },
                atkLead,
                this.rng,
                this.combatMods
              );
              this._emitStatusResult(events, atkLead, foe, applied);
            }
          } else if (el === 'light') {
            for (const ally of allies) {
              const applied = applyStatusEffect(ally, { type: STATUS_TYPES.SHIELD, scaleWithMaxHp: 0.15, duration: 2 }, lead, this.rng, this.combatMods);
              this._emitStatusResult(events, lead, ally, applied);
            }
          } else if (el === 'shadow') {
            for (const foe of enemies) {
              const applied = applyStatusEffect(foe, { type: STATUS_TYPES.DEF_DOWN, value: 0.2, duration: 2 }, atkLead, this.rng, this.combatMods);
              this._emitStatusResult(events, atkLead, foe, applied);
            }
          }
        } else if (has4Dist) {
          events.push({
            type: 'RESONANCE_BURST',
            team,
            auraId: 'DISTINCT_ELEMENTS_4',
            element: 'light',
            title: 'Prismatic Resonance',
            summary: '+15 Rage to entire squad',
          });
          for (const ally of allies) {
            const gained = addRage(ally, 15);
            if (gained > 0) {
              events.push({
                type: 'RAGE_CHANGE',
                actorId: lead.id,
                targetId: ally.id,
                value: gained,
                rageAfter: ally.rage,
                maxRage: getUnitMaxRage(ally),
                source: 'ALLY_RAGE',
              });
            }
          }
        }
      }
    }

    /**
     * Processes start-of-turn statuses for the next actor.
     * Returns { actor, events, canAct }
     */
    beginTurn() {
      const events = [];
      this.winner = this.checkWinner();
      if (this.winner) return { actor: null, events, canAct: false };

      this._nextActionIsInterrupt = false;
      const interruptOutcome = this._processNextInterrupt(events);
      if (interruptOutcome.handled) {
        return interruptOutcome.result;
      }

      const actor = this.peekNextActor();
      if (!actor) return { actor: null, events, canAct: false };

      this._checkWorldBossPhaseEscalation(events);
      this._checkWorldBossMechanics(events);
      this._triggerResonanceBursts(events, actor.id);

      this.turnQueue.shift();
      this.currentActor = actor;

      let isStunned = false;
      const nextStatuses = [];

      for (const status of actor.statuses) {
        if (END_OF_TURN_STATUSES.has(status.type)) {
          if (actor.alive) nextStatuses.push(status);
          continue;
        }

        if (status.justAppliedStartTick) {
          status.justAppliedStartTick = false;
          if (actor.alive) nextStatuses.push(status);
          continue;
        }

        if (
          (status.type === STATUS_TYPES.BURN ||
            status.type === STATUS_TYPES.POISON ||
            status.type === STATUS_TYPES.SHOCK) &&
          actor.alive
        ) {
          const res = applyDamageToUnit(actor, status.value);
          const totalDotDmg = res.hpDamage + res.shieldAbsorbed;
          if (totalDotDmg > 0) {
            this._recordStat(status.sourceId, 'damageDealt', totalDotDmg);
            this._recordStat(actor.id, 'damageTaken', totalDotDmg);
            if (res.shieldAbsorbed > 0) this._recordStat(actor.id, 'damageMitigated', res.shieldAbsorbed);
          }
          let rageDrained = 0;
          if (status.type === STATUS_TYPES.SHOCK && actor.alive && (status.rageDrain || 0) > 0) {
            const rageDelta = addRage(actor, -(status.rageDrain || 0));
            rageDrained = Math.max(0, -rageDelta);
          }
          events.push({
            type: 'STATUS_TICK',
            status: status.type,
            actorId: actor.id,
            targetId: actor.id,
            actorName: actor.name,
            value: res.hpDamage,
            shieldAbsorbed: res.shieldAbsorbed,
            rageDrained,
            rageAfter: actor.rage,
            maxRage: getUnitMaxRage(actor),
            remainingHp: actor.hp,
          });
          if (res.defeated) {
            this._recordStat(status.sourceId, 'kills', 1);
            events.push({ type: 'UNIT_DEFEATED', targetId: actor.id, targetName: actor.name });
            if (actor.isWorldBossAdd) {
              this._onMoltenCoreDestroyed(events);
            }
            this._checkReviveTrigger(actor);
          } else {
            this._triggerBossPassive(actor, 'ON_DAMAGE', events);
          }
        } else if (status.type === STATUS_TYPES.HEAL && actor.alive) {
          const healed = applyHealToUnit(actor, status.value);
          if (healed > 0) {
            this._recordStat(status.sourceId || actor.id, 'healingDone', healed);
          }
          events.push({
            type: 'STATUS_TICK',
            status: STATUS_TYPES.HEAL,
            actorId: actor.id,
            targetId: actor.id,
            actorName: actor.name,
            value: healed,
            remainingHp: actor.hp,
          });
        } else if (status.type === STATUS_TYPES.STUN) {
          isStunned = true;
        }

        status.duration -= 1;
        if (status.duration > 0 && actor.alive) {
          nextStatuses.push(status);
        } else if (status.type === STATUS_TYPES.SHIELD && status.duration <= 0) {
          actor.shield = 0;
        }
      }

      actor.statuses = nextStatuses;

      if (!actor.alive) {
        this.winner = this.checkWinner();
        return { actor, events, canAct: false };
      }

      if (actor.isColossalBoss && (actor.brokenTurns || 0) > 0) {
        actor.brokenTurns -= 1;
        if (actor.brokenTurns <= 0) {
          actor.stagger = 0;
          actor.staggerMax = (actor.staggerMax || 100) + 20;
        }
        this._tickEndOfTurnStatuses(actor);
        events.push({
          type: 'BOSS_BREAK_SKIP',
          actorId: actor.id,
          targetId: actor.id,
          actorName: actor.name,
          nextStaggerMax: actor.staggerMax,
        });
        return { actor, events, canAct: false };
      }

      if (isStunned) {
        this._tickEndOfTurnStatuses(actor);
        events.push({ type: 'STUN_SKIP', actorId: actor.id, targetId: actor.id, actorName: actor.name });
        return { actor, events, canAct: false };
      }

      this._triggerBossPassive(actor, 'TURN_START', events);

      return { actor, events, canAct: true };
    }

    /**
     * Executes the chosen skill (Basic or Ultimate) for the current actor.
     */
    executeActorAction(actor, useUltimate = false, preferredTargetId = null) {
      const events = [];
      const isInterruptAction = Boolean(this._nextActionIsInterrupt);
      this._nextActionIsInterrupt = false;

      // Pyroclast Molten Core Add Behavior: Charge on turn 1, Detonate AoE Burn on turn 2!
      if (actor.isWorldBossAdd) {
        actor.coreCountdown = Math.max(0, (actor.coreCountdown || 1) - 1);
        if (actor.coreCountdown > 0) {
          events.push({
            type: 'ACTION_START',
            actorId: actor.id,
            actorName: actor.name,
            skillName: 'Magma Charge',
            isUltimate: false,
            rageAfter: actor.rage,
            maxRage: getUnitMaxRage(actor),
          });
          events.push({
            type: 'CORE_CHARGE',
            actorId: actor.id,
            targetId: actor.id,
            actorName: actor.name,
            turnsLeft: actor.coreCountdown,
          });
          this._tickEndOfTurnStatuses(actor);
          return events;
        }

        // Core Detonation!
        events.push({
          type: 'ACTION_START',
          actorId: actor.id,
          actorName: actor.name,
          skillName: 'Core Meltdown',
          isUltimate: true,
          rageAfter: 0,
          maxRage: getUnitMaxRage(actor),
        });
        const targets = getAliveByTeam(this.units, 'A');
        for (const t of targets) {
          const { damage, mitigated, isCrit, elementMultiplier } = calculateDamage(actor, t, 1.35, this.rng, this.combatMods);
          const { hpDamage, shieldAbsorbed, defeated } = applyDamageToUnit(t, damage);
          const totalHit = hpDamage + shieldAbsorbed;
          this._recordStat(actor.id, 'damageDealt', totalHit);
          this._recordStat(t.id, 'damageTaken', totalHit);
          this._recordStat(t.id, 'damageMitigated', (mitigated || 0) + (shieldAbsorbed || 0));
          events.push({
            type: 'DAMAGE',
            actorId: actor.id,
            targetId: t.id,
            targetName: t.name,
            skillName: 'Core Meltdown',
            value: hpDamage,
            shieldAbsorbed,
            isCrit,
            elementMultiplier,
            remainingHp: t.hp,
            remainingShield: t.shield,
          });
          if (defeated) {
            events.push({ type: 'UNIT_DEFEATED', actorId: actor.id, targetId: t.id, targetName: t.name });
            this._checkReviveTrigger(t);
          } else {
            const burnApplied = applyStatusEffect(
              t,
              { type: STATUS_TYPES.BURN, chance: 0.65, duration: 2, scaleWithAtk: 0.25 },
              actor,
              this.rng,
              this.combatMods
            );
            this._emitStatusResult(events, actor, t, burnApplied);
          }
        }
        actor.hp = 0;
        actor.alive = false;
        events.push({ type: 'CORE_DETONATE', actorId: actor.id, targetId: actor.id, actorName: actor.name });
        events.push({ type: 'UNIT_DEFEATED', actorId: actor.id, targetId: actor.id, targetName: actor.name });
        this.winner = this.checkWinner();
        return events;
      }

      const actorMaxRage = getUnitMaxRage(actor);
      const canUlt = actor.rage >= actorMaxRage;
      const isUltimate = useUltimate && canUlt;
      const skill = isUltimate ? actor.ultimateSkill : actor.basicSkill;
      const targets = resolveTargets(actor, skill.targetType, this.units, preferredTargetId);

      if (targets.length === 0) {
        this.winner = this.checkWinner();
        return events;
      }

      let chainPotencyMult = 1.0;
      let chainCritBonus = 0;
      let chainSupportBonus = 0;
      let chainStaggerBonus = 0;
      let chainEvent = null;
      this._actionDotRageGained = 0;
      this._actionInterceptSurgeTriggered = false;

      if (!isInterruptAction) {
        if (isUltimate && this._canTeamChain(actor.team)) {
          const continuingChain = this._ultChain.team === actor.team && this._ultChain.count > 0;
          const prevTplId = continuingChain ? this._ultChain.lastActorTemplateId : null;
          const prevActorName = continuingChain ? this._ultChain.lastActorName : null;
          const nextCount = continuingChain ? this._ultChain.count + 1 : 1;

          this._ultChain.team = actor.team;
          this._ultChain.count = nextCount;
          this._ultChain.lastActorTemplateId = actor.templateId;
          this._ultChain.lastActorName = actor.name;

          if (nextCount >= 2) {
            const extraChainPct =
              (actor.team === 'A'
                ? (this.runMods?.chainPotencyPct || 0) + (this.anomalyEffects?.chainPotencyPct || 0)
                : 0) + (this.fieldModifier?.effects?.chainPotencyBonus || 0);
            const matchedPact = prevTplId
              ? this.getActivePactBetween(actor.team, prevTplId, actor.templateId)
              : null;
            const pactUsedCount = this._ultChain.pactResonanceUsedRound?.[actor.team] || 0;
            const triggerPactResonance = Boolean(
              matchedPact && pactUsedCount < this._getPactResonanceCap(actor.team)
            );
            if (triggerPactResonance) {
              this._ultChain.pactResonanceUsedRound[actor.team] = pactUsedCount + 1;
              const totalBonus = 0.35 + extraChainPct;
              chainPotencyMult = Number((1 + totalBonus).toFixed(4));
              chainStaggerBonus = 15;
              const isOffensiveUlt = (skill.multiplier || 0) > 0;
              if (isOffensiveUlt) chainCritBonus = 0.25;
              else chainSupportBonus = 0.25;
              chainEvent = {
                type: 'PACT_RESONANCE',
                team: actor.team,
                chainCount: nextCount,
                pactName: matchedPact.name,
                actorId: actor.id,
                actorName: actor.name,
                partnerName: prevActorName || '',
                bonusPct: Math.round(totalBonus * 100),
                critBonusPct: Math.round(chainCritBonus * 100),
                supportBonusPct: Math.round(chainSupportBonus * 100),
                teamRageGain: 0,
                staggerGain: chainStaggerBonus,
              };
            } else if (nextCount >= 3) {
              const totalBonus = 0.28 + extraChainPct;
              chainPotencyMult = Number((1 + totalBonus).toFixed(4));
              chainStaggerBonus = 10;
              let teamRageGain = 0;
              if (!this._ultChain.overdriveRageUsedRound.has(actor.team)) {
                this._ultChain.overdriveRageUsedRound.add(actor.team);
                teamRageGain = 10;
              }
              chainEvent = {
                type: 'CHAIN_OVERDRIVE',
                team: actor.team,
                chainCount: nextCount,
                pactName: null,
                actorId: actor.id,
                actorName: actor.name,
                partnerName: prevActorName || '',
                bonusPct: Math.round(totalBonus * 100),
                teamRageGain,
                staggerGain: chainStaggerBonus,
              };
            } else {
              const totalBonus = 0.15 + extraChainPct;
              chainPotencyMult = Number((1 + totalBonus).toFixed(4));
              chainStaggerBonus = 5;
              chainEvent = {
                type: 'CHAIN_OVERDRIVE',
                team: actor.team,
                chainCount: 2,
                pactName: null,
                actorId: actor.id,
                actorName: actor.name,
                partnerName: prevActorName || '',
                bonusPct: Math.round(totalBonus * 100),
                teamRageGain: 0,
                staggerGain: chainStaggerBonus,
              };
            }
          }
        } else {
          // Opposing team turn or non-Ult action breaks the active Ultimate chain
          this._ultChain.team = null;
          this._ultChain.count = 0;
          this._ultChain.lastActorTemplateId = null;
          this._ultChain.lastActorName = null;
        }
      }

      if (isUltimate) {
        actor.rage = 0;
        this._recordStat(actor.id, 'ultimatesUsed', 1);
      }

      const actionCombatMods = {
        ...this.combatMods,
        isUltimate,
        chainPotencyMult,
        chainCritBonus,
        chainSupportBonus,
      };

      events.push({
        type: 'ACTION_START',
        actorId: actor.id,
        actorName: actor.name,
        skillName: skill.name,
        isUltimate,
        targetType: skill.targetType,
        rageAfter: actor.rage,
        maxRage: actorMaxRage,
        chainCount: chainEvent ? chainEvent.chainCount : (isUltimate && this._canTeamChain(actor.team) ? this._ultChain.count : 0),
        isPactResonance: Boolean(chainEvent && chainEvent.type === 'PACT_RESONANCE'),
      });

      if (chainEvent) {
        events.push(chainEvent);
        if (chainEvent.teamRageGain > 0) {
          for (const ally of getAliveByTeam(this.units, actor.team)) {
            const gained = addRage(ally, chainEvent.teamRageGain);
            if (gained > 0) {
              events.push({
                type: 'RAGE_CHANGE',
                actorId: actor.id,
                targetId: ally.id,
                targetName: ally.name,
                source: 'CHAIN_OVERDRIVE',
                value: gained,
                rageAfter: ally.rage,
                maxRage: getUnitMaxRage(ally),
              });
            }
          }
        }
      }

      let totalDamageDealt = 0;
      let killsThisAction = 0;
      let spdChanged = false;
      const counteredThisAction = new Set();

      if (chainStaggerBonus > 0 && actor.team === 'A' && this.worldBossMode) {
        const wb = this._getColossalWorldBoss();
        if (wb && this._addWorldBossStagger(wb, chainStaggerBonus, chainEvent?.type || 'CHAIN_OVERDRIVE', events, actor)) {
          spdChanged = true;
        }
      }

      for (const target of targets) {
        if (!target.alive || !actor.alive) continue;
        const preTargetIntent = target.isBoss ? this.getUnitIntent(target) : null;

        if (skill.healMaxHpPct || skill.healMultiplier) {
          let healAmount = skill.healMaxHpPct
            ? Math.round(target.stats.maxHp * skill.healMaxHpPct)
            : Math.round(getEffectiveStat(actor, 'atk') * skill.healMultiplier);
          let healScale = this.fieldModifier?.effects?.healMult || 1.0;
          if (actor.team === 'A' && this.runMods.healBoostPct > 0) {
            healScale *= 1 + this.runMods.healBoostPct;
          }
          if (this.pactMods?.[actor.team]?.healBoostPct > 0) {
            healScale *= 1 + this.pactMods[actor.team].healBoostPct;
          }
          if (actor.passive3?.kind === 'heal_power' && actor.passive3.value > 0) {
            healScale *= 1 + actor.passive3.value;
          }
          if (
            actor.passive3?.kind === 'heal_low_hp_bonus' &&
            target.stats?.maxHp > 0 &&
            target.hp / target.stats.maxHp < (actor.passive3.threshold ?? 0.5)
          ) {
            healScale *= 1 + (actor.passive3.value || 0.2);
          }
          if (isUltimate && chainPotencyMult > 1) healScale *= chainPotencyMult;
          if (isUltimate && chainSupportBonus > 0) healScale *= 1 + chainSupportBonus;
          if (healScale !== 1.0) healAmount = Math.max(1, Math.round(healAmount * healScale));
          const actualHeal = applyHealToUnit(target, healAmount);
          if (actualHeal > 0) {
            this._recordStat(actor.id, 'healingDone', actualHeal);
          }
          events.push({
            type: 'HEAL',
            actorId: actor.id,
            targetId: target.id,
            targetName: target.name,
            skillName: skill.name,
            value: actualHeal,
            remainingHp: target.hp,
          });
        }

        if (skill.multiplier && skill.multiplier > 0) {
          const thornsStatus = target.statuses.find((s) => s.type === STATUS_TYPES.THORNS);
          const hadShield = target.shield > 0;

          // Voltpulse: Shatter enemy shields BEFORE dealing damage
          if (hadShield && skill.shatterBeforeDmg) {
            const shatteredAmt = target.shield;
            target.shield = 0;
            target.statuses = target.statuses.filter((s) => s.type !== STATUS_TYPES.SHIELD);
            this._recordStat(actor.id, 'damageDealt', shatteredAmt);
            this._recordStat(target.id, 'damageTaken', shatteredAmt);
            events.push({
              type: 'SHIELD_SHATTERED',
              actorId: actor.id,
              targetId: target.id,
              targetName: target.name,
              value: shatteredAmt,
              remainingShield: 0,
            });
          }

          const prevTargetHp = target.hp;
          const targetBelowExecThreshold = Boolean(
            actor.team === 'A' &&
            this.anomalyEffects?.executeLifestealPct > 0 &&
            target.stats?.maxHp > 0 &&
            prevTargetHp / target.stats.maxHp <= (this.anomalyEffects.executeThreshold ?? 0.5)
          );
          const { damage, mitigated, isCrit, elementMultiplier } = calculateDamage(
            actor,
            target,
            skill.multiplier,
            this.rng,
            {
              ...actionCombatMods,
              targetHadShield: hadShield,
              shieldBonusPct: skill.shieldBonusPct || 0,
              executeThreshold: skill.executeThreshold ?? 0.5,
              executeBonusPct: skill.executeBonusPct || 0,
              debuffScalePct: skill.debuffScalePct || 0,
              debuffScaleCap: skill.debuffScaleCap || 0.6,
            }
          );
          const { hpDamage, shieldAbsorbed, defeated } = applyDamageToUnit(target, damage);
          const totalHitDmg = hpDamage + shieldAbsorbed;
          totalDamageDealt += hpDamage;
          this._recordStat(actor.id, 'damageDealt', totalHitDmg);
          this._recordStat(target.id, 'damageTaken', totalHitDmg);
          this._recordStat(target.id, 'damageMitigated', (mitigated || 0) + (shieldAbsorbed || 0));
          if (isCrit) this._recordStat(actor.id, 'crits', 1);
          if (defeated) this._recordStat(actor.id, 'kills', 1);

          events.push({
            type: 'DAMAGE',
            actorId: actor.id,
            targetId: target.id,
            targetName: target.name,
            skillName: skill.name,
            value: hpDamage,
            shieldAbsorbed,
            isCrit,
            elementMultiplier,
            remainingHp: target.hp,
            remainingShield: target.shield,
          });

          // Phase 4B: Executioner's Oath direct-hit heal (clamped strictly to maxHp, never on DoTs/reflects)
          if (actor.alive && targetBelowExecThreshold && totalHitDmg > 0) {
            const execHealAmt = Math.max(1, Math.round(totalHitDmg * this.anomalyEffects.executeLifestealPct));
            const actualExecHeal = applyHealToUnit(actor, execHealAmt);
            if (actualExecHeal > 0) {
              this._recordStat(actor.id, 'healingDone', actualExecHeal);
              events.push({
                type: 'HEAL',
                actorId: actor.id,
                targetId: actor.id,
                targetName: actor.name,
                skillName: "Executioner's Oath",
                value: actualExecHeal,
                remainingHp: actor.hp,
              });
            }
          }

          if (defeated) {
            killsThisAction += 1;
            events.push({
              type: 'UNIT_DEFEATED',
              actorId: actor.id,
              targetId: target.id,
              targetName: target.name,
            });
            if (target.isWorldBossAdd && actor.team === 'A') {
              this._onMoltenCoreDestroyed(events);
            }
            this._checkReviveTrigger(target);
            if (actor.alive && RAGE_CONFIG.ON_KILL > 0) {
              const killRage = addRage(actor, RAGE_CONFIG.ON_KILL);
              if (killRage > 0) {
                events.push({
                  type: 'RAGE_CHANGE',
                  targetId: actor.id,
                  targetName: actor.name,
                  source: 'ON_KILL',
                  value: killRage,
                  rageAfter: actor.rage,
                  maxRage: getUnitMaxRage(actor),
                });
              }
            }
            if (actor.team === 'A' && target.team === 'B' && this.runMods.healOnKillPct > 0) {
              const livingAllies = getAliveByTeam(this.units, 'A');
              if (livingAllies.length > 0) {
                const lowest = [...livingAllies].sort((a, b) => a.hp / a.stats.maxHp - b.hp / b.stats.maxHp)[0];
                const killHeal = applyHealToUnit(lowest, Math.round(lowest.stats.maxHp * this.runMods.healOnKillPct));
                if (killHeal > 0) {
                  this._recordStat(actor.id, 'healingDone', killHeal);
                  events.push({
                    type: 'HEAL',
                    actorId: actor.id,
                    targetId: lowest.id,
                    targetName: lowest.name,
                    skillName: 'Soul Harvest',
                    value: killHeal,
                    remainingHp: lowest.hp,
                  });
                }
              }
            }
          } else {
            const pctLost = Math.min(100, (totalHitDmg / Math.max(1, target.stats.maxHp)) * 100);
            const onHitRage = Math.round(RAGE_CONFIG.ON_HIT_BASE + pctLost * RAGE_CONFIG.ON_HIT_PCT_SLOPE)
              + (this.fieldModifier?.effects?.onHitRageBonus || 0);
            const gained = addRage(target, onHitRage);
            if (gained > 0) {
              events.push({
                type: 'RAGE_CHANGE',
                targetId: target.id,
                value: gained,
                rageAfter: target.rage,
                maxRage: getUnitMaxRage(target),
              });
            }
            if (target.isColossalBoss && totalHitDmg > 0) {
              const weakExtra = actor.team === 'A' ? (this.anomalyEffects?.weaknessStaggerBonus || 0) : 0;
              const staggerAmt = elementMultiplier > 1 ? 15 + weakExtra : 5;
              if (this._addWorldBossStagger(target, staggerAmt, elementMultiplier > 1 ? 'WEAKNESS' : 'HIT', events, actor, Boolean(preTargetIntent), preTargetIntent?.label)) {
                spdChanged = true;
              }
            }
            if (this._triggerBossPassive(target, 'ON_DAMAGE', events)) {
              spdChanged = true;
            }
            if (!isInterruptAction) {
              this._checkBastionGuard(target, prevTargetHp);
            }
          }

          // Cinderhex: Detonate all active BURN / POISON / SHOCK stacks for remaining dmg * mult
          if (target.alive && actor.alive && skill.detonateDotsMult > 0) {
            const dotTypes = new Set([STATUS_TYPES.BURN, STATUS_TYPES.POISON, STATUS_TYPES.SHOCK]);
            const dots = target.statuses.filter((s) => dotTypes.has(s.type));
            if (dots.length > 0) {
              const pactDetMult = 1 + (this.pactMods?.[actor.team]?.detonateDmgPct || 0);
              let detonateRaw = dots.reduce(
                (sum, st) => sum + Math.round((st.value || 0) * Math.max(1, st.duration || 1) * skill.detonateDotsMult * pactDetMult),
                0
              );
              if (target.isBoss) {
                const bossCap = Math.max(1, Math.round(getEffectiveStat(actor, 'atk') * 5.0));
                detonateRaw = Math.min(detonateRaw, bossCap);
              }
              target.statuses = target.statuses.filter((s) => !dotTypes.has(s.type));
              const detRes = applyDamageToUnit(target, detonateRaw);
              const detTotal = detRes.hpDamage + detRes.shieldAbsorbed;
              totalDamageDealt += detRes.hpDamage;
              if (detTotal > 0) {
                this._recordStat(actor.id, 'damageDealt', detTotal);
                this._recordStat(target.id, 'damageTaken', detTotal);
                if (detRes.shieldAbsorbed > 0) this._recordStat(target.id, 'damageMitigated', detRes.shieldAbsorbed);
              }
              if (detRes.defeated) this._recordStat(actor.id, 'kills', 1);
              events.push({
                type: 'DOT_DETONATE',
                actorId: actor.id,
                targetId: target.id,
                targetName: target.name,
                stacksDetonated: dots.length,
                value: detRes.hpDamage,
                shieldAbsorbed: detRes.shieldAbsorbed,
                remainingHp: target.hp,
                remainingShield: target.shield,
              });
              if (detRes.defeated) {
                killsThisAction += 1;
                events.push({
                  type: 'UNIT_DEFEATED',
                  actorId: actor.id,
                  targetId: target.id,
                  targetName: target.name,
                });
                if (target.isWorldBossAdd && actor.team === 'A') {
                  this._onMoltenCoreDestroyed(events);
                }
                this._checkReviveTrigger(target);
                if (actor.alive && RAGE_CONFIG.ON_KILL > 0) {
                  const killRage = addRage(actor, RAGE_CONFIG.ON_KILL);
                  if (killRage > 0) {
                    events.push({
                      type: 'RAGE_CHANGE',
                      targetId: actor.id,
                      targetName: actor.name,
                      source: 'ON_KILL',
                      value: killRage,
                      rageAfter: actor.rage,
                      maxRage: getUnitMaxRage(actor),
                    });
                  }
                }
              } else if (this._triggerBossPassive(target, 'ON_DAMAGE', events)) {
                spdChanged = true;
              }
            }
          }

          // Frostveil: Buff Strip
          if (target.alive && actor.alive && skill.stripBuffCount > 0) {
            const stripChance = skill.stripChance ?? 1.0;
            if (this.rng() <= stripChance) {
              const stripped = stripBuffs(target, skill.stripBuffCount);
              if (stripped.removed.length > 0) {
                if (stripped.spdChanged) spdChanged = true;
                events.push({
                  type: 'BUFF_STRIPPED',
                  actorId: actor.id,
                  targetId: target.id,
                  targetName: target.name,
                  removed: stripped.removed,
                  value: stripped.removed.length,
                  remainingShield: target.shield,
                });
                if (target.isColossalBoss) {
                  if (this._addWorldBossStagger(target, 20, 'BUFF_STRIPPED', events, actor, Boolean(preTargetIntent), preTargetIntent?.label)) {
                    spdChanged = true;
                  }
                }
                if (preTargetIntent && target.isBoss) {
                  this._triggerBossIntercept(actor, target, 'BUFF_STRIPPED', preTargetIntent.label, events);
                }
              }
            }
          }

          if (thornsStatus && totalHitDmg > 0 && actor.alive && actor.id !== target.id) {
            const pactThornsMult = 1 + (this.pactMods?.[target.team]?.counterThornsPct || 0);
            const rawReflect = Math.max(1, Math.round(totalHitDmg * (thornsStatus.value || 0.25) * pactThornsMult));
            const nonLethalCap = Math.max(0, actor.hp + actor.shield - 1);
            const reflectAmt = Math.min(rawReflect, nonLethalCap);
            if (reflectAmt > 0) {
              const reflectRes = applyDamageToUnit(actor, reflectAmt);
              const totalReflect = reflectRes.hpDamage + reflectRes.shieldAbsorbed;
              if (totalReflect > 0) {
                this._recordStat(target.id, 'damageDealt', totalReflect);
                this._recordStat(actor.id, 'damageTaken', totalReflect);
                if (reflectRes.shieldAbsorbed > 0) this._recordStat(actor.id, 'damageMitigated', reflectRes.shieldAbsorbed);
              }
              events.push({
                type: 'THORNS_REFLECT',
                actorId: target.id,
                actorName: target.name,
                targetId: actor.id,
                targetName: actor.name,
                value: reflectRes.hpDamage,
                shieldAbsorbed: reflectRes.shieldAbsorbed,
                remainingHp: actor.hp,
                remainingShield: actor.shield,
              });
              if (this._triggerBossPassive(actor, 'ON_DAMAGE', events)) {
                spdChanged = true;
              }
            }
          }

          // Briarheart: Non-looping COUNTER stance retaliation whenever an ally is directly attacked
          if (totalHitDmg > 0 && actor.alive && actor.team !== target.team) {
            const counterHolders = getAliveByTeam(this.units, target.team).filter(
              (u) => !counteredThisAction.has(u.id) && u.statuses.some((s) => s.type === STATUS_TYPES.COUNTER)
            );
            for (const responder of counterHolders) {
              if (!actor.alive) break;
              counteredThisAction.add(responder.id);
              const cStatus = responder.statuses.find((s) => s.type === STATUS_TYPES.COUNTER);
              const pactCounterMult = 1 + (this.pactMods?.[responder.team]?.counterThornsPct || 0);
              const cMult = (cStatus?.value || 0.75) * pactCounterMult;
              const cCalc = calculateDamage(responder, actor, cMult, this.rng, this.combatMods);
              const cRes = applyDamageToUnit(actor, cCalc.damage);
              const cTotal = cRes.hpDamage + cRes.shieldAbsorbed;
              if (cTotal > 0) {
                this._recordStat(responder.id, 'damageDealt', cTotal);
                this._recordStat(actor.id, 'damageTaken', cTotal);
                this._recordStat(actor.id, 'damageMitigated', (cCalc.mitigated || 0) + (cRes.shieldAbsorbed || 0));
              }
              if (cCalc.isCrit) this._recordStat(responder.id, 'crits', 1);
              if (cRes.defeated) this._recordStat(responder.id, 'kills', 1);
              events.push({
                type: 'COUNTER_ATTACK',
                actorId: responder.id,
                actorName: responder.name,
                targetId: actor.id,
                targetName: actor.name,
                value: cRes.hpDamage,
                shieldAbsorbed: cRes.shieldAbsorbed,
                isCrit: cCalc.isCrit,
                elementMultiplier: cCalc.elementMultiplier,
                remainingHp: actor.hp,
                remainingShield: actor.shield,
              });
              if (cRes.defeated) {
                events.push({
                  type: 'UNIT_DEFEATED',
                  actorId: responder.id,
                  targetId: actor.id,
                  targetName: actor.name,
                });
                this._checkReviveTrigger(actor);
                if (responder.alive && RAGE_CONFIG.ON_KILL > 0) {
                  const killRage = addRage(responder, RAGE_CONFIG.ON_KILL);
                  if (killRage > 0) {
                    events.push({
                      type: 'RAGE_CHANGE',
                      targetId: responder.id,
                      targetName: responder.name,
                      source: 'ON_KILL',
                      value: killRage,
                      rageAfter: responder.rage,
                      maxRage: getUnitMaxRage(responder),
                    });
                  }
                }
              } else if (this._triggerBossPassive(actor, 'ON_DAMAGE', events)) {
                spdChanged = true;
              }
            }
          }
        }

        if (target.alive && actor.alive && Array.isArray(skill.effects)) {
          for (const effect of skill.effects) {
            const applied = applyStatusEffect(target, effect, actor, this.rng, actionCombatMods);
            if (this._emitStatusResult(events, actor, target, applied, Boolean(preTargetIntent), preTargetIntent?.label)) {
              spdChanged = true;
            }
            if (!isInterruptAction && applied?.applied) {
              this._enqueueDebuffAssists(actor, target, applied.status);
            }
          }
        }
      }

      // Self or Team secondary effects (e.g., Tank AoE + Self Shield/Taunt, Team Shield, Ally Rage, Lifesteal)
      if (actor.alive && skill.selfHealMaxHpPct) {
        let selfHealAmt = Math.round(actor.stats.maxHp * skill.selfHealMaxHpPct);
        let healScale = this.fieldModifier?.effects?.healMult || 1.0;
        if (actor.team === 'A' && this.runMods.healBoostPct > 0) healScale *= 1 + this.runMods.healBoostPct;
        if (this.pactMods?.[actor.team]?.healBoostPct > 0) healScale *= 1 + this.pactMods[actor.team].healBoostPct;
        if (isUltimate && chainPotencyMult > 1) healScale *= chainPotencyMult;
        if (isUltimate && chainSupportBonus > 0) healScale *= 1 + chainSupportBonus;
        if (healScale !== 1.0) selfHealAmt = Math.max(1, Math.round(selfHealAmt * healScale));
        const healed = applyHealToUnit(actor, selfHealAmt);
        if (healed > 0) {
          this._recordStat(actor.id, 'healingDone', healed);
          events.push({
            type: 'HEAL',
            actorId: actor.id,
            targetId: actor.id,
            value: healed,
            remainingHp: actor.hp,
          });
        }
      }

      const pactMemberLs = this.pactMods?.[actor.team]?.memberBonuses?.[actor.templateId]?.lifestealPct || 0;
      const effectiveLifesteal =
        (skill.lifestealPct || 0) +
        (actor.relicEffects?.lifestealPct || 0) +
        pactMemberLs +
        (actor.team === 'A' ? (this.runMods.lifestealPct || 0) : 0);
      if (actor.alive && effectiveLifesteal > 0 && totalDamageDealt > 0) {
        const healed = applyHealToUnit(actor, Math.round(totalDamageDealt * effectiveLifesteal));
        if (healed > 0) {
          this._recordStat(actor.id, 'healingDone', healed);
          events.push({
            type: 'HEAL',
            actorId: actor.id,
            targetId: actor.id,
            value: healed,
            remainingHp: actor.hp,
          });
        }
      }

      if (actor.alive && Array.isArray(skill.allyEffects) && skill.allyEffects.length > 0) {
        let allyTargets = [actor];
        if (skill.allyEffectTarget === 'ALL_ALLIES') {
          allyTargets = getAliveByTeam(this.units, actor.team);
        } else if (skill.allyEffectTarget === 'LOWEST_RAGE_ALLY') {
          const livingAllies = getAliveByTeam(this.units, actor.team);
          const teammates = livingAllies.filter((u) => u.id !== actor.id);
          const needyTeammates = teammates.filter((u) => u.rage < getUnitMaxRage(u));
          const needyAllies = livingAllies.filter((u) => u.rage < getUnitMaxRage(u));
          const candidates =
            needyTeammates.length > 0 ? needyTeammates : needyAllies.length > 0 ? needyAllies : livingAllies;
          const sorted = [...candidates].sort((a, b) => {
            const ratioDiff = a.rage / getUnitMaxRage(a) - b.rage / getUnitMaxRage(b);
            if (Math.abs(ratioDiff) > 1e-6) return ratioDiff;
            if (a.rage !== b.rage) return a.rage - b.rage;
            return a.slot - b.slot;
          });
          allyTargets = sorted.length > 0 ? [sorted[0]] : [];
        }
        for (const ally of allyTargets) {
          for (const eff of skill.allyEffects) {
            const applied = applyStatusEffect(ally, eff, actor, this.rng, actionCombatMods);
            if (this._emitStatusResult(events, actor, ally, applied)) {
              spdChanged = true;
            }
          }
        }
      }

      if (!isUltimate && actor.alive) {
        // 3★ Passive: Ampkit Overclock Conduit (+10 Rage to highest-ATK living ally on Basic Attack)
        if (actor.passive3?.kind === 'basic_highest_atk_rage') {
          const livingAllies = getAliveByTeam(this.units, actor.team);
          const teammates = livingAllies.filter((u) => u.id !== actor.id);
          const pool = teammates.length > 0 ? teammates : livingAllies;
          if (pool.length > 0) {
            const topAlly = [...pool].sort((a, b) => getEffectiveStat(b, 'atk') - getEffectiveStat(a, 'atk'))[0];
            const bonusRage = addRage(topAlly, actor.passive3.value || 10);
            if (bonusRage > 0) {
              events.push({
                type: 'RAGE_CHANGE',
                actorId: actor.id,
                targetId: topAlly.id,
                value: bonusRage,
                rageAfter: topAlly.rage,
                maxRage: getUnitMaxRage(topAlly),
                source: 'ALLY_RAGE',
              });
            }
          }
        }

        const basicRage =
          RAGE_CONFIG.ON_ATTACK +
          (actor.team === 'A' ? (this.runMods.basicRageBonus || 0) + (this.anomalyEffects?.basicRageBonus || 0) : 0);
        const gained = addRage(actor, basicRage);
        if (gained > 0) {
          events.push({
            type: 'RAGE_CHANGE',
            actorId: actor.id,
            targetId: actor.id,
            value: gained,
            rageAfter: actor.rage,
            maxRage: actorMaxRage,
          });
        }
      }

      if (spdChanged) {
        this._resortTurnQueue();
      }

      // Deterministic Interrupt Queue hooks (hard recursion cap: depth <= 1, never triggered from an interrupt action)
      if (!isInterruptAction && isUltimate && actor.alive) {
        this._enqueueUltAssists(actor, preferredTargetId);
        this._enqueueEnemyUltRipostes(actor);
        if (killsThisAction > 0 && (actor.awakened5?.ultKillRageBonus || 0) > 0) {
          const bonusRage = addRage(actor, actor.awakened5.ultKillRageBonus);
          if (bonusRage > 0) {
            events.push({
              type: 'RAGE_CHANGE',
              targetId: actor.id,
              targetName: actor.name,
              source: 'ON_KILL',
              value: bonusRage,
              rageAfter: actor.rage,
              maxRage: getUnitMaxRage(actor),
            });
          }
        }
        if (
          killsThisAction > 0 &&
          (skill.extraTurnOnKill || actor.apexTrait?.kind === 'extra_turn_on_ult_kill') &&
          !this._roundExtraTurnUsed.has(actor.id) &&
          getAliveByTeam(this.units, actor.team === 'A' ? 'B' : 'A').length > 0
        ) {
          this._roundExtraTurnUsed.add(actor.id);
          this.interruptQueue.push({
            type: 'EXTRA_TURN',
            actorId: actor.id,
          });
        }
      }

      this._tickEndOfTurnStatuses(actor);
      this.winner = this.checkWinner();
      return events;
    }
  }

  /**
   * Bridges a data.js creature template + scaled stats into a battleEngine.js blueprint.
   */
  function buildCombatBlueprint(creature, stats, slot, unitId, level = 1, stars = 1, options = {}) {
    const mapTarget = (t) => {
      if (t === 'single_back') return TARGET_TYPES.SINGLE_BACK;
      if (t === 'front_row') return TARGET_TYPES.FRONT_ROW;
      if (t === 'back_row') return TARGET_TYPES.BACK_ROW;
      if (t === 'all_enemies') return TARGET_TYPES.ALL_ENEMIES;
      if (t === 'all_allies') return TARGET_TYPES.ALL_ALLIES;
      if (t === 'lowest_ally') return TARGET_TYPES.LOWEST_HP_ALLY;
      return TARGET_TYPES.SINGLE_FRONT;
    };

    const convertSkill = (rawSkill, isUlt) => {
      const skill = {
        name: rawSkill.name,
        targetType: mapTarget(rawSkill.target),
        multiplier: rawSkill.multiplier || 0,
        energyCost: isUlt ? (rawSkill.energyCost ?? RAGE_CONFIG.MAX) : 0,
        healMultiplier: 0,
        healMaxHpPct: 0,
        selfHealMaxHpPct: 0,
        effects: [],
        allyEffects: [],
        allyEffectTarget: 'SELF',
        lifestealPct: 0,
        detonateDotsMult: 0,
        stripBuffCount: 0,
        stripChance: 1.0,
        shatterBeforeDmg: false,
        shieldBonusPct: 0,
        executeThreshold: 0.5,
        executeBonusPct: 0,
        debuffScalePct: 0,
        debuffScaleCap: 0.6,
        extraTurnOnKill: false,
      };

      const eff = rawSkill.effect;
      if (eff) {
        switch (eff.type) {
          case 'burn':
            skill.effects.push({
              type: STATUS_TYPES.BURN,
              scaleWithAtk: eff.value ? Number((eff.value * 5.5).toFixed(2)) : (isUlt ? 0.58 : 0.42),
              duration: eff.duration || 2,
              chance: eff.chance ?? 1,
            });
            break;
          case 'burn_and_team_ward':
            skill.effects.push({
              type: STATUS_TYPES.BURN,
              scaleWithAtk: eff.value ? Number((eff.value * 5.5).toFixed(2)) : 0.55,
              duration: eff.duration || 2,
              chance: eff.chance ?? 0.75,
            });
            if ((eff.atkDownChance || 0) > 0) {
              skill.effects.push({
                type: STATUS_TYPES.ATK_DOWN,
                value: eff.atkDownValue || 0.2,
                duration: eff.duration || 2,
                chance: eff.atkDownChance,
              });
            }
            skill.allyEffectTarget = 'ALL_ALLIES';
            if ((eff.shieldPct || 0) > 0) {
              skill.allyEffects.push({
                type: STATUS_TYPES.SHIELD,
                scaleWithMaxHp: eff.shieldPct,
                duration: eff.duration || 2,
              });
            }
            if ((eff.regenPct || 0) > 0) {
              skill.allyEffects.push({
                type: STATUS_TYPES.HEAL,
                scaleWithTargetMaxHp: eff.regenPct,
                duration: eff.duration || 2,
              });
            }
            break;
          case 'poison':
            skill.effects.push({
              type: STATUS_TYPES.POISON,
              scaleWithTargetMaxHp: eff.value || (isUlt ? 0.12 : 0.09),
              bossMaxAtkCap: 2.5,
              duration: eff.duration || 2,
              chance: eff.chance ?? 1,
            });
            break;
          case 'shock':
            skill.effects.push({
              type: STATUS_TYPES.SHOCK,
              scaleWithAtk: eff.value ? Number((eff.value * 5.0).toFixed(2)) : 0.35,
              rageDrain: eff.rageDrain ?? 5,
              duration: eff.duration || 2,
              chance: eff.chance ?? 1,
            });
            break;
          case 'stun':
            skill.effects.push({
              type: STATUS_TYPES.STUN,
              duration: eff.duration || 1,
              chance: eff.chance ?? 0.4,
            });
            break;
          case 'slow':
            skill.effects.push({
              type: STATUS_TYPES.SLOW,
              value: eff.value || 0.15,
              duration: eff.duration || 1,
              chance: eff.chance ?? 0.3,
            });
            break;
          case 'def_down':
            skill.effects.push({
              type: STATUS_TYPES.DEF_DOWN,
              value: eff.value || 0.3,
              duration: eff.duration || 2,
              chance: eff.chance ?? 0.5,
            });
            break;
          case 'atk_down':
            skill.effects.push({
              type: STATUS_TYPES.ATK_DOWN,
              value: eff.value || 0.2,
              duration: eff.duration || 2,
              chance: eff.chance ?? 0.5,
            });
            break;
          case 'ally_energy':
            skill.allyEffectTarget = 'LOWEST_RAGE_ALLY';
            skill.allyEffects.push({
              type: STATUS_TYPES.ALLY_RAGE,
              value: eff.value || 5,
            });
            break;
          case 'self_shield':
            skill.allyEffectTarget = 'SELF';
            skill.allyEffects.push({
              type: STATUS_TYPES.SHIELD,
              scaleWithMaxHp: eff.value || eff.shieldPct || 0.28,
              duration: eff.duration || 2,
            });
            break;
          case 'self_thorns_shield':
            skill.allyEffectTarget = 'SELF';
            skill.allyEffects.push(
              {
                type: STATUS_TYPES.SHIELD,
                scaleWithMaxHp: eff.shieldPct || eff.value || 0.3,
                duration: eff.duration || 2,
              },
              {
                type: STATUS_TYPES.THORNS,
                value: eff.thornsPct || 0.25,
                duration: eff.duration || 2,
              }
            );
            break;
          case 'taunt_and_def_up':
            skill.allyEffectTarget = 'SELF';
            skill.allyEffects.push(
              {
                type: STATUS_TYPES.TAUNT,
                duration: eff.duration || 2,
              },
              {
                type: STATUS_TYPES.DEF_UP,
                value: eff.defBuff || 0.45,
                duration: eff.duration || 2,
              }
            );
            break;
          case 'team_shield':
            if (skill.targetType === TARGET_TYPES.ALL_ALLIES) {
              skill.effects.push({
                type: STATUS_TYPES.SHIELD,
                scaleWithMaxHp: eff.value || 0.22,
                duration: eff.duration || 2,
              });
              skill.healMultiplier = 0.85;
            } else {
              skill.allyEffectTarget = 'ALL_ALLIES';
              skill.allyEffects.push({
                type: STATUS_TYPES.SHIELD,
                scaleWithMaxHp: eff.value || 0.2,
                duration: eff.duration || 2,
              });
            }
            break;
          case 'team_dmg_reduce':
            if (skill.targetType === TARGET_TYPES.ALL_ALLIES) {
              skill.effects.push({
                type: STATUS_TYPES.DMG_REDUCE,
                value: eff.value || 0.2,
                duration: eff.duration || 2,
              });
            } else {
              skill.allyEffectTarget = 'ALL_ALLIES';
              skill.allyEffects.push({
                type: STATUS_TYPES.DMG_REDUCE,
                value: eff.value || 0.2,
                duration: eff.duration || 2,
              });
            }
            break;
          case 'lowest_ally_heal': {
            const healPct = eff.value || 0.12;
            skill.healMaxHpPct = healPct;
            skill.effects.push({
              type: STATUS_TYPES.HEAL,
              scaleWithTargetMaxHp: Number((healPct * 0.45).toFixed(3)),
              duration: 2,
            });
            break;
          }
          case 'team_heal_and_cleanse': {
            const healPct = eff.healPct || 0.32;
            skill.healMaxHpPct = healPct;
            skill.effects.push(
              {
                type: STATUS_TYPES.HEAL,
                scaleWithTargetMaxHp: Number((healPct * 0.25).toFixed(3)),
                duration: eff.duration || 2,
              },
              { type: STATUS_TYPES.CLEANSE, value: eff.cleanse || 1 }
            );
            break;
          }
          case 'team_heal_and_immunity': {
            const healPct = eff.healPct || 0.28;
            skill.healMaxHpPct = healPct;
            skill.effects.push(
              {
                type: STATUS_TYPES.HEAL,
                scaleWithTargetMaxHp: Number((healPct * 0.22).toFixed(3)),
                duration: eff.duration || 2,
              },
              { type: STATUS_TYPES.IMMUNITY, duration: eff.duration || 2 }
            );
            break;
          }
          case 'team_atk_up_and_heal': {
            const healPct = eff.healPct || 0.18;
            skill.healMaxHpPct = healPct;
            skill.effects.push(
              {
                type: STATUS_TYPES.HEAL,
                scaleWithTargetMaxHp: Number((healPct * 0.25).toFixed(3)),
                duration: eff.duration || 2,
              },
              { type: STATUS_TYPES.ATK_UP, value: eff.atkBuff || 0.3, duration: eff.duration || 2 }
            );
            break;
          }
          case 'team_regen_and_spd': {
            const regenPct = eff.regenPct || 0.14;
            skill.healMaxHpPct = Number((regenPct * 0.55).toFixed(3));
            skill.effects.push(
              {
                type: STATUS_TYPES.HEAL,
                scaleWithTargetMaxHp: regenPct,
                duration: eff.duration || 2,
              },
              { type: STATUS_TYPES.SPD_UP, value: eff.spdBuff || 0.2, duration: eff.duration || 2 }
            );
            break;
          }
          case 'self_heal':
            skill.selfHealMaxHpPct = eff.value || 0.06;
            break;
          case 'lifesteal':
            skill.lifestealPct = eff.value || 0.3;
            break;
          // Wave 2 Specialist Mechanics
          case 'detonate_dots':
            skill.detonateDotsMult = eff.mult || 1.25;
            break;
          case 'strip_buffs':
            skill.stripBuffCount = eff.count || 1;
            skill.stripChance = eff.chance ?? 1.0;
            break;
          case 'strip_and_slow':
            skill.stripBuffCount = eff.stripCount || 2;
            skill.stripChance = 1.0;
            skill.effects.push({
              type: STATUS_TYPES.SLOW,
              chance: eff.slowChance ?? 0.75,
              value: eff.slowValue || 0.2,
              duration: eff.duration || 2,
            });
            if ((eff.atkDownChance || 0) > 0) {
              skill.effects.push({
                type: STATUS_TYPES.ATK_DOWN,
                chance: eff.atkDownChance,
                value: eff.atkDownValue || 0.2,
                duration: eff.duration || 2,
              });
            }
            break;
          case 'counter_stance':
            skill.allyEffectTarget = 'SELF';
            skill.allyEffects.push({
              type: STATUS_TYPES.COUNTER,
              value: eff.value || 0.75,
              duration: eff.duration || 2,
            });
            if ((eff.selfShieldPct || 0) > 0) {
              skill.allyEffects.push({
                type: STATUS_TYPES.SHIELD,
                scaleWithMaxHp: eff.selfShieldPct,
                duration: eff.duration || 2,
              });
            }
            break;
          case 'shield_breaker':
            skill.shieldBonusPct = eff.bonusPct || 0.8;
            skill.shatterBeforeDmg = Boolean(eff.shatterBeforeDmg);
            break;
          case 'shield_breaker_shock':
            skill.shieldBonusPct = eff.bonusPct || 0.4;
            skill.effects.push({
              type: STATUS_TYPES.SHOCK,
              chance: eff.shockChance ?? 0.35,
              scaleWithAtk: (eff.value || 0.08) * 4.5,
              rageDrain: 5,
              duration: eff.duration || 2,
            });
            break;
          case 'team_tempo_cleanse':
            skill.effects.push(
              { type: STATUS_TYPES.ALLY_RAGE, value: eff.rageValue || 35 },
              {
                type: STATUS_TYPES.CLEANSE,
                value: eff.cleanseCount || 2,
                priorityTypes: [STATUS_TYPES.STUN, STATUS_TYPES.SLOW],
              },
              { type: STATUS_TYPES.SPD_UP, value: eff.spdBuff || 0.2, duration: eff.duration || 2 }
            );
            if ((eff.shieldPct || 0) > 0) {
              skill.effects.push({
                type: STATUS_TYPES.SHIELD,
                scaleWithMaxHp: eff.shieldPct,
                duration: eff.duration || 2,
              });
            }
            break;
          case 'heal_block':
            skill.effects.push({
              type: STATUS_TYPES.HEAL_BLOCK,
              chance: eff.chance ?? 0.5,
              value: eff.value || 0.65,
              duration: eff.duration || 2,
            });
            break;
          case 'heal_block_and_poison':
            skill.effects.push(
              {
                type: STATUS_TYPES.HEAL_BLOCK,
                chance: eff.healBlockChance ?? 0.85,
                value: eff.healBlockValue || 0.65,
                duration: eff.duration || 2,
              },
              {
                type: STATUS_TYPES.POISON,
                chance: eff.poisonChance ?? 0.6,
                scaleWithTargetMaxHp: eff.poisonValue || 0.09,
                bossMaxAtkCap: 2.5,
                duration: eff.duration || 2,
              }
            );
            break;
          // Wave 3 Apex Mythic Mechanics
          case 'execute_bonus':
            skill.executeThreshold = eff.threshold ?? 0.5;
            skill.executeBonusPct = eff.bonusPct || 0.25;
            break;
          case 'extra_turn_on_kill':
            skill.extraTurnOnKill = true;
            if ((eff.bonusPct || 0) > 0) {
              skill.executeThreshold = eff.threshold ?? 0.6;
              skill.executeBonusPct = eff.bonusPct;
            }
            if ((eff.burnChance || 0) > 0) {
              skill.effects.push({
                type: STATUS_TYPES.BURN,
                scaleWithAtk: eff.value ? Number((eff.value * 5.0).toFixed(2)) : 0.4,
                duration: eff.duration || 2,
                chance: eff.burnChance,
              });
            }
            break;
          case 'shock_and_team_spd':
            skill.effects.push({
              type: STATUS_TYPES.SHOCK,
              scaleWithAtk: eff.shockValue ? Number((eff.shockValue * 5.0).toFixed(2)) : 0.4,
              rageDrain: 5,
              duration: eff.duration || 2,
              chance: eff.shockChance ?? 0.6,
            });
            skill.allyEffectTarget = 'ALL_ALLIES';
            skill.allyEffects.push({
              type: STATUS_TYPES.SPD_UP,
              value: eff.spdBuff || 0.15,
              duration: eff.duration || 2,
            });
            break;
          case 'lowest_ally_heal_cleanse':
            skill.healMaxHpPct = eff.value || 0.13;
            skill.effects.push({ type: STATUS_TYPES.CLEANSE, value: eff.cleanse || 1 });
            break;
          case 'team_heal_shield_immunity':
            skill.healMaxHpPct = eff.healPct || 0.24;
            skill.effects.push(
              {
                type: STATUS_TYPES.SHIELD,
                scaleWithMaxHp: eff.shieldPct || 0.16,
                duration: eff.duration || 2,
              },
              { type: STATUS_TYPES.IMMUNITY, duration: 1 }
            );
            break;
          // Wave 3 Apex Mythic Trio (Nature, Water, Shadow)
          case 'self_thorns':
            skill.allyEffectTarget = 'SELF';
            skill.allyEffects.push({
              type: STATUS_TYPES.THORNS,
              value: eff.value || 0.2,
              duration: eff.duration || 2,
            });
            break;
          case 'taunt_counter_team_ward':
            skill.effects.push(
              { type: STATUS_TYPES.DMG_REDUCE, value: eff.dmgReduce || 0.2, duration: eff.duration || 2 },
              { type: STATUS_TYPES.HEAL, scaleWithTargetMaxHp: eff.regenPct || 0.07, duration: eff.duration || 2 }
            );
            skill.allyEffectTarget = 'SELF';
            skill.allyEffects.push(
              { type: STATUS_TYPES.TAUNT, duration: eff.duration || 2 },
              { type: STATUS_TYPES.COUNTER, value: 0.75, duration: eff.duration || 2 }
            );
            break;
          case 'slow_and_strip':
            skill.stripBuffCount = eff.stripCount || 1;
            skill.stripChance = eff.stripChance ?? 0.45;
            skill.effects.push({
              type: STATUS_TYPES.SLOW,
              value: eff.slowValue || 0.18,
              duration: eff.duration || 2,
              chance: eff.slowChance ?? 0.55,
            });
            break;
          case 'aoe_strip_def_down_slow':
            skill.stripBuffCount = eff.stripCount || 1;
            skill.stripChance = 1.0;
            skill.effects.push(
              {
                type: STATUS_TYPES.DEF_DOWN,
                value: eff.defDownValue || 0.25,
                duration: eff.duration || 2,
                chance: eff.defDownChance ?? 0.65,
              },
              {
                type: STATUS_TYPES.SLOW,
                value: eff.slowValue || 0.2,
                duration: eff.duration || 2,
                chance: eff.slowChance ?? 0.55,
              }
            );
            break;
          case 'debuff_scale_poison':
            skill.debuffScalePct = eff.perDebuffPct || 0.15;
            skill.debuffScaleCap = eff.maxBonusPct || 0.45;
            skill.effects.push({
              type: STATUS_TYPES.POISON,
              scaleWithTargetMaxHp: eff.poisonValue || 0.07,
              bossMaxAtkCap: 2.5,
              duration: eff.duration || 2,
              chance: eff.poisonChance ?? 0.5,
            });
            break;
          case 'single_detonate_heal_block':
            skill.debuffScalePct = eff.perDebuffPct || 0.2;
            skill.debuffScaleCap = eff.maxBonusPct || 0.6;
            skill.detonateDotsMult = eff.detonateMult || 1.15;
            skill.effects.push({
              type: STATUS_TYPES.HEAL_BLOCK,
              value: 0.65,
              duration: eff.duration || 2,
              chance: eff.healBlockChance ?? 0.9,
            });
            break;
          default:
            break;
        }
      }
      return skill;
    };

    const awakening = CREATURE_AWAKENINGS?.[creature.id] || null;
    const passive3 = stars >= 3 && awakening?.passive3 ? awakening.passive3 : null;
    const awakened5 = stars >= 5 && awakening?.awakened5 ? awakening.awakened5 : null;

    const basicSkill = convertSkill(creature.basicAttack, false);
    const ultimateSkill = convertSkill(creature.ultimate, true);

    // Apply 3★ skill-level passives
    if (passive3?.kind === 'basic_ally_rage_bonus') {
      for (const eff of basicSkill.allyEffects) {
        if (eff.type === STATUS_TYPES.ALLY_RAGE) {
          eff.value = (eff.value || 5) + (passive3.value || 5);
        }
      }
    } else if (passive3?.kind === 'lifesteal_bonus') {
      basicSkill.lifestealPct = (basicSkill.lifestealPct || 0) + (passive3.value || 0.15);
    }

    // Apply 5★ Awakened Ultimate upgrades
    if (awakened5) {
      if (awakened5.name) ultimateSkill.name = awakened5.name;
      if (awakened5.ultDmgMult && ultimateSkill.multiplier > 0) {
        ultimateSkill.multiplier = Number((ultimateSkill.multiplier * awakened5.ultDmgMult).toFixed(2));
      }
      if (awakened5.ultStripCount && ultimateSkill.stripBuffCount > 0) {
        ultimateSkill.stripBuffCount = Math.max(ultimateSkill.stripBuffCount, awakened5.ultStripCount);
      }
      if (awakened5.ultTeamShieldPct > 0) {
        ultimateSkill.effects.push({
          type: STATUS_TYPES.SHIELD,
          scaleWithMaxHp: awakened5.ultTeamShieldPct,
          duration: 2,
        });
      }
      if (awakened5.ultHealMult) {
        if (ultimateSkill.healMaxHpPct > 0) {
          ultimateSkill.healMaxHpPct = Number((ultimateSkill.healMaxHpPct * awakened5.ultHealMult).toFixed(3));
        }
        if (ultimateSkill.healMultiplier > 0) {
          ultimateSkill.healMultiplier = Number((ultimateSkill.healMultiplier * awakened5.ultHealMult).toFixed(2));
        }
        for (const eff of ultimateSkill.effects) {
          if (eff.type === STATUS_TYPES.HEAL && eff.scaleWithTargetMaxHp != null) {
            eff.scaleWithTargetMaxHp = Number((eff.scaleWithTargetMaxHp * awakened5.ultHealMult).toFixed(3));
          }
        }
      }
      const allUltEffects = [...ultimateSkill.effects, ...ultimateSkill.allyEffects];
      for (const eff of allUltEffects) {
        if (awakened5.statusChanceBonus && eff.chance != null) {
          eff.chance = Math.min(1.0, Number((eff.chance + awakened5.statusChanceBonus).toFixed(2)));
        }
        if (awakened5.shieldBonusPct && eff.type === STATUS_TYPES.SHIELD && eff.scaleWithMaxHp != null) {
          eff.scaleWithMaxHp = Number((eff.scaleWithMaxHp + awakened5.shieldBonusPct).toFixed(2));
        }
        if (awakened5.thornsBonusPct && eff.type === STATUS_TYPES.THORNS) {
          eff.value = Number(((eff.value || 0.25) + awakened5.thornsBonusPct).toFixed(2));
        }
        if (
          awakened5.buffValueBonus &&
          [STATUS_TYPES.ATK_UP, STATUS_TYPES.DEF_UP, STATUS_TYPES.SPD_UP, STATUS_TYPES.DMG_REDUCE].includes(eff.type)
        ) {
          eff.value = Number(((eff.value || 0) + awakened5.buffValueBonus).toFixed(2));
        }
        if (awakened5.cleanseBonus && eff.type === STATUS_TYPES.CLEANSE) {
          eff.value = (eff.value || 1) + awakened5.cleanseBonus;
        }
        if (awakened5.durationBonus && eff.type === STATUS_TYPES.IMMUNITY) {
          eff.duration = (eff.duration || 2) + awakened5.durationBonus;
        }
        if (awakened5.counterBonusPct && eff.type === STATUS_TYPES.COUNTER) {
          eff.value = Number(((eff.value || 0.75) + awakened5.counterBonusPct).toFixed(2));
        }
        if (awakened5.rageBonus && eff.type === STATUS_TYPES.ALLY_RAGE) {
          eff.value = (eff.value || 35) + awakened5.rageBonus;
        }
      }
      if (awakened5.detonateMultBonus && ultimateSkill.detonateDotsMult > 0) {
        ultimateSkill.detonateDotsMult = Number((ultimateSkill.detonateDotsMult + awakened5.detonateMultBonus).toFixed(2));
      }
      if (awakened5.stripBonus && ultimateSkill.stripBuffCount > 0) {
        ultimateSkill.stripBuffCount += awakened5.stripBonus;
      }
      if (awakened5.shieldBonusPct && ultimateSkill.shieldBonusPct > 0) {
        ultimateSkill.shieldBonusPct = Number((ultimateSkill.shieldBonusPct + awakened5.shieldBonusPct).toFixed(2));
      }
    }

    return {
      id: unitId,
      templateId: creature.id,
      name: creature.name,
      element: creature.element,
      role: creature.role,
      level,
      stars,
      slot,
      maxRage: creature.ultimate?.energyCost ?? RAGE_CONFIG.MAX,
      isBoss: Boolean(options.isBoss),
      bossPassive: options.bossPassive || null,
      bossPassives: Array.isArray(options.bossPassives) ? options.bossPassives : null,
      passive3,
      awakened5,
      apexTrait: creature.apexTrait || null,
      relicEffects: options.relicEffects ? { ...options.relicEffects } : null,
      stats: {
        maxHp: stats.hp,
        atk: stats.atk,
        def: stats.def,
        spd: stats.spd,
        critRate: stats.critRate ?? creature.baseStats.critRate,
        critDmg: stats.critDmg ?? creature.baseStats.critDmg,
      },
      basicSkill,
      ultimateSkill,
    };
  }

  NS.BattleEngine = {
    RAGE_CONFIG,
    SYNERGY_RULES,
    TARGET_TYPES,
    STATUS_TYPES,
    DEBUFF_STATUSES,
    getUnitMaxRage,
    calculateTeamSynergy,
    applyTeamSynergy,
    getEffectiveStat,
    createCombatant,
    getAliveByTeam,
    getRowUnits,
    resolveTargets,
    calculateDamage,
    addRage,
    applyDamageToUnit,
    applyHealToUnit,
    cleanseDebuffs,
    applyStatusEffect,
    BattleSession,
    buildCombatBlueprint,
  };
})();
