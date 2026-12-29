(() => {
  'use strict';

  const NS = (window.AetherReliquary = window.AetherReliquary || {});
  const {
    CREATURES,
    CREATURE_MAP,
    STAR_MULTIPLIERS,
    CAMPAIGN_STAGES,
    NIGHTMARE_CAMPAIGN_STAGES,
    SPIRE_FLOORS,
    SPIRE_BUFFS,
    getFieldWeatherByChapter,
    getFieldWeatherById,
    getNightmareWeatherByChapter,
  } = NS.Data;
  const { BattleSession, buildCombatBlueprint, getUnitMaxRage } = NS.BattleEngine;

  // ========================================================================
  // MODULE 3B: balanceLab.js — 100% DOM-Free Headless Balance Simulator
  // ========================================================================

  function createSeededRng(seed = 20260417) {
    let t = seed >>> 0;
    return function nextRng() {
      t += 0x6D2B79F5;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  function computeStatsFromTemplate(tpl, level, stars, scale = 1.0) {
    const lv = Math.max(1, Number(level) || 1);
    const clampedStars = Math.max(1, Math.min(5, Math.floor(Number(stars) || 1)));
    const levelMult = 1 + (lv - 1) * 0.08;
    const starMult = STAR_MULTIPLIERS?.[clampedStars]?.statMult ?? 1.0;
    const mult = levelMult * starMult * (scale ?? 1.0);
    return {
      hp: Math.max(1, Math.round(tpl.baseStats.hp * mult)),
      atk: Math.max(1, Math.round(tpl.baseStats.atk * mult)),
      def: Math.max(1, Math.round(tpl.baseStats.def * mult)),
      spd: Math.max(1, Math.round(tpl.baseStats.spd * (1 + (clampedStars - 1) * 0.04))),
      critRate: tpl.baseStats.critRate,
      critDmg: tpl.baseStats.critDmg,
    };
  }

  function estimateStatsPower(stats) {
    const critFactor = 1 + (stats.critRate || 0.1) * Math.max(0, (stats.critDmg || 1.5) - 1);
    return Math.round(stats.hp * 0.19 + stats.atk * critFactor * 2.75 + stats.def * 1.65 + stats.spd * 1.4);
  }

  function buildEnemyBlueprints(encounter) {
    return (encounter.enemies || []).map((e, idx) => {
      const tpl = CREATURE_MAP[e.templateId];
      const stats = computeStatsFromTemplate(tpl, e.level, e.stars, e.scale ?? 1.0);
      const isBossUnit = Boolean(encounter.isBoss && e.isBossUnit);
      const bossPassive = isBossUnit && encounter.boss
        ? {
            id: encounter.boss.passiveId,
            name: encounter.boss.passiveName,
            desc: encounter.boss.passiveDesc,
            title: encounter.boss.title,
          }
        : null;
      const bossPassives = isBossUnit && Array.isArray(encounter.boss?.passives) && encounter.boss.passives.length > 0
        ? encounter.boss.passives
        : null;
      return buildCombatBlueprint(
        tpl,
        stats,
        e.slot,
        `SIM_E_${idx}_${e.templateId}`,
        e.level,
        e.stars,
        { isBoss: isBossUnit, bossPassive, bossPassives }
      );
    });
  }

  function pickShuffled(arr, count, rng) {
    const copy = [...arr];
    const out = [];
    while (out.length < count && copy.length > 0) {
      const idx = Math.floor(rng() * copy.length);
      out.push(copy.splice(idx, 1)[0]);
    }
    return out;
  }

  /**
   * Builds a realistic role-balanced player squad scaled to hit `targetPower`.
   * Mirrors natural progression: 3 units for early Ch.1, 4–5 for mid Ch.1, 6 for Ch.2+.
   */
  function buildScaledPlayerSquad(targetPower, rng) {
    const tanks = CREATURES.filter((c) => c.role === 'Tank');
    const supports = CREATURES.filter((c) => c.role === 'Support');
    const strikers = CREATURES.filter((c) => c.role === 'Striker');
    const controllers = CREATURES.filter((c) => c.role === 'Controller');

    let squadSize = 6;
    if (targetPower < 1650) squadSize = 3;
    else if (targetPower < 2150) squadSize = 4;

    const chosen = [];
    const usedIds = new Set();
    const pushUnique = (pool, count) => {
      const avail = pool.filter((c) => !usedIds.has(c.id));
      for (const c of pickShuffled(avail, count, rng)) {
        usedIds.add(c.id);
        chosen.push(c);
      }
    };

    if (squadSize === 3) {
      // Realistic starter trio structure: 1 Tank, 1 Striker, 1 Support
      pushUnique(tanks, 1);
      pushUnique(strikers, 1);
      pushUnique(supports, 1);
    } else if (squadSize === 4) {
      pushUnique(tanks, 1);
      pushUnique(strikers, 2);
      pushUnique(supports, 1);
    } else {
      // Balanced 6-unit squad: 2 Front (Tanks/Controllers), 4 Back (2 Strikers, 1 Support, 1 Controller/Striker)
      pushUnique(tanks, 2);
      pushUnique(supports, 1);
      pushUnique(strikers, 2);
      pushUnique([...controllers, ...strikers], 1);
    }

    // Assign Front (0..2) for Tanks, Back (3..5) for Strikers/Supports/Controllers
    const frontSlots = [0, 1, 2];
    const backSlots = [3, 4, 5];
    const slotted = [];
    for (const c of chosen) {
      let slot;
      if (c.role === 'Tank' && frontSlots.length > 0) {
        slot = frontSlots.shift();
      } else if (backSlots.length > 0) {
        slot = backSlots.shift();
      } else {
        slot = frontSlots.shift();
      }
      slotted.push({ tpl: c, slot });
    }

    // Choose realistic Star tier based on targetPower (matches Campaign, Spire & Nightmare milestone pacing)
    let stars = 1;
    if (targetPower >= 26000) stars = 5;
    else if (targetPower >= 14000) stars = 4;
    else if (targetPower >= 6800) stars = 3;
    else if (targetPower >= 3000) stars = 2;

    // Solve for level so raw squad power is close to targetPower, then apply small relic-equivalent scale
    const powerAtLevel = (lv) =>
      slotted.reduce((sum, item) => sum + estimateStatsPower(computeStatsFromTemplate(item.tpl, lv, stars, 1.0)), 0);

    const maxCap = 20 + (stars - 1) * 15;
    let bestLv = 1;
    let bestDiff = Infinity;
    for (let lv = 1; lv <= maxCap; lv++) {
      const p = powerAtLevel(lv);
      const diff = Math.abs(p - targetPower);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestLv = lv;
      }
    }
    const rawPwr = Math.max(1, powerAtLevel(bestLv));
    // Clamp relic-equivalent multiplier to realistic bounds [0.85, 1.48] (5★+5 endgame relics)
    const relicScale = Math.max(0.85, Math.min(1.48, targetPower / rawPwr));

    return slotted.map((item, idx) => {
      const stats = computeStatsFromTemplate(item.tpl, bestLv, stars, relicScale);
      return buildCombatBlueprint(
        item.tpl,
        stats,
        item.slot,
        `SIM_P_${idx}_${item.tpl.id}`,
        bestLv,
        stars
      );
    });
  }

  function simulateSingleBattle(teamABps, teamBBps, options = {}) {
    const session = new BattleSession(teamABps, teamBBps, {
      maxRounds: options.maxRounds ?? 30,
      rng: options.rng ?? Math.random,
      fieldModifier: options.fieldModifier || null,
      runBuffs: options.runBuffs || [],
      hpMultiplier: options.hpMultiplier ?? 1,
    });

    let guard = 0;
    while (!session.winner && guard < 1200) {
      guard += 1;
      const { actor, canAct } = session.beginTurn();
      if (session.winner) break;
      if (!canAct || !actor) continue;
      const useUlt = actor.rage >= getUnitMaxRage(actor);
      session.executeActorAction(actor, useUlt, null);
    }

    const winner = session.winner || 'DRAW';
    const summaryA = session.getBattleSummary('A');
    const summaryB = session.getBattleSummary('B');
    const survivingA = session.units.filter((u) => u.team === 'A' && u.alive).length;

    return {
      winner,
      rounds: session.round,
      survivingA,
      summaryA,
      summaryB,
    };
  }

  function classifyEncounterRow(row) {
    const r09 = row.ratios['0.9'];
    const r10 = row.ratios['1.0'];
    const r11 = row.ratios['1.1'];
    if (!r10) return { status: 'OK', note: 'Nominal' };

    if (r10.winRate < 40) {
      return { status: 'SPIKE', note: `Hard spike (${r10.winRate.toFixed(0)}% @ 1.0×)` };
    }
    if (r10.avgRounds > 9.0) {
      return { status: 'SLOW', note: `Long TTK (${r10.avgRounds.toFixed(1)} rds)` };
    }
    if (r10.avgRounds < 2.6 && row.id !== '1-1') {
      return { status: 'FAST', note: `Fast TTK (${r10.avgRounds.toFixed(1)} rds)` };
    }
    if (r09 && r09.winRate > 95 && row.id !== '1-1' && row.id !== '1-2') {
      return { status: 'EASY', note: `Very easy (${r09.winRate.toFixed(0)}% @ 0.9×)` };
    }
    if (r11 && r11.winRate < 65) {
      return { status: 'TIGHT', note: `Tight @ 1.1× (${r11.winRate.toFixed(0)}%)` };
    }
    return { status: 'OK', note: 'Target curve' };
  }

  /**
   * Suite 1 — Campaign (1-1..4-3) & Spire Bosses (F5, F10, F15) Curve Benchmark
   */
  async function runCampaignSpireSuite({
    trialsPerStage = 100,
    ratios = [0.9, 1.0, 1.1],
    seed = 202604,
    onProgress = null,
    yieldChunk = true,
  } = {}) {
    const rng = createSeededRng(seed);
    const encounters = [];

    for (const st of CAMPAIGN_STAGES || []) {
      encounters.push({
        id: st.id,
        mode: 'Campaign',
        name: st.name,
        isBoss: Boolean(st.isBoss),
        recPower: st.recPower,
        weather: getFieldWeatherByChapter(st.chapter),
        spireBlessingCount: 0,
        encounter: st,
      });
    }

    for (const floorNum of [5, 10, 15]) {
      const fl = (SPIRE_FLOORS || []).find((f) => f.floor === floorNum);
      if (!fl) continue;
      encounters.push({
        id: `Spire F${fl.floor}`,
        mode: 'Spire',
        name: fl.name,
        isBoss: true,
        recPower: fl.recPower,
        weather: getFieldWeatherById(fl.weatherId) || getFieldWeatherByChapter(fl.chapter),
        spireBlessingCount: floorNum === 5 ? 3 : floorNum === 10 ? 6 : 9,
        encounter: fl,
      });
    }

    const rows = [];
    const startedAt = Date.now();

    for (let i = 0; i < encounters.length; i++) {
      const item = encounters[i];
      const ratioStats = {};

      for (const ratio of ratios) {
        const key = ratio.toFixed(1);
        let wins = 0;
        let draws = 0;
        let totalRounds = 0;
        let totalSurvivors = 0;
        const targetPower = Math.round(item.recPower * ratio);

        for (let t = 0; t < trialsPerStage; t++) {
          const playerBps = buildScaledPlayerSquad(targetPower, rng);
          const enemyBps = buildEnemyBlueprints(item.encounter);
          const runBuffs = item.spireBlessingCount > 0
            ? pickShuffled(SPIRE_BUFFS || [], item.spireBlessingCount, rng)
            : [];
          const res = simulateSingleBattle(playerBps, enemyBps, {
            maxRounds: 30,
            rng,
            fieldModifier: item.weather,
            runBuffs,
          });
          if (res.winner === 'A') wins += 1;
          else if (res.winner === 'DRAW') draws += 1;
          totalRounds += res.rounds;
          totalSurvivors += res.survivingA;
        }

        ratioStats[key] = {
          winRate: (wins / trialsPerStage) * 100,
          drawRate: (draws / trialsPerStage) * 100,
          avgRounds: totalRounds / trialsPerStage,
          avgSurvivors: totalSurvivors / trialsPerStage,
        };
      }

      const row = {
        id: item.id,
        mode: item.mode,
        name: item.name,
        isBoss: item.isBoss,
        recPower: item.recPower,
        weatherName: item.weather ? `${item.weather.icon} ${item.weather.name}` : 'None',
        ratios: ratioStats,
      };
      const verdict = classifyEncounterRow(row);
      row.status = verdict.status;
      row.note = verdict.note;
      rows.push(row);

      if (typeof onProgress === 'function') {
        onProgress({
          completed: i + 1,
          total: encounters.length,
          label: `${item.id} (${item.name})`,
        });
      }
      if (yieldChunk) {
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }

    const durationMs = Date.now() - startedAt;
    const flagged = rows.filter((r) => r.status !== 'OK');
    return {
      suite: 'CAMPAIGN_SPIRE_CURVE',
      trialsPerStage,
      ratios,
      totalBattles: encounters.length * ratios.length * trialsPerStage,
      durationMs,
      flaggedCount: flagged.length,
      rows,
    };
  }

  /**
   * Suite 1B — Nightmare Campaign (N1-1..N4-3) & Full Aether Spire (F1..F15) Audit
   */
  async function runNightmareSpireAuditSuite({
    trialsPerStage = 60,
    ratios = [0.9, 1.0, 1.1],
    seed = 202613,
    onProgress = null,
    yieldChunk = true,
  } = {}) {
    const rng = createSeededRng(seed);
    const encounters = [];

    for (const st of NIGHTMARE_CAMPAIGN_STAGES || []) {
      encounters.push({
        id: st.id,
        mode: 'Nightmare',
        name: st.name,
        isBoss: Boolean(st.isBoss),
        recPower: st.recPower,
        weather: typeof getNightmareWeatherByChapter === 'function'
          ? getNightmareWeatherByChapter(st.chapter)
          : getFieldWeatherByChapter(st.chapter),
        spireBlessingCount: 0,
        encounter: st,
      });
    }

    for (const fl of SPIRE_FLOORS || []) {
      encounters.push({
        id: `Spire F${fl.floor}`,
        mode: 'Spire',
        name: fl.name,
        isBoss: Boolean(fl.isBoss),
        recPower: fl.recPower,
        weather: getFieldWeatherById(fl.weatherId) || getFieldWeatherByChapter(fl.chapter),
        spireBlessingCount: Math.max(0, Math.min(9, Math.floor((fl.floor - 1) * 0.65))),
        encounter: fl,
      });
    }

    const rows = [];
    const startedAt = Date.now();

    for (let i = 0; i < encounters.length; i++) {
      const item = encounters[i];
      const ratioStats = {};

      for (const ratio of ratios) {
        const key = ratio.toFixed(1);
        let wins = 0;
        let draws = 0;
        let totalRounds = 0;
        let totalSurvivors = 0;
        const targetPower = Math.round(item.recPower * ratio);

        for (let t = 0; t < trialsPerStage; t++) {
          const playerBps = buildScaledPlayerSquad(targetPower, rng);
          const enemyBps = buildEnemyBlueprints(item.encounter);
          const runBuffs = item.spireBlessingCount > 0
            ? pickShuffled(SPIRE_BUFFS || [], item.spireBlessingCount, rng)
            : [];
          const res = simulateSingleBattle(playerBps, enemyBps, {
            maxRounds: 30,
            rng,
            fieldModifier: item.weather,
            runBuffs,
          });
          if (res.winner === 'A') wins += 1;
          else if (res.winner === 'DRAW') draws += 1;
          totalRounds += res.rounds;
          totalSurvivors += res.survivingA;
        }

        ratioStats[key] = {
          winRate: (wins / trialsPerStage) * 100,
          drawRate: (draws / trialsPerStage) * 100,
          avgRounds: totalRounds / trialsPerStage,
          avgSurvivors: totalSurvivors / trialsPerStage,
        };
      }

      const row = {
        id: item.id,
        mode: item.mode,
        name: item.name,
        isBoss: item.isBoss,
        recPower: item.recPower,
        weatherName: item.weather ? `${item.weather.icon} ${item.weather.name}` : 'None',
        ratios: ratioStats,
      };
      const verdict = classifyEncounterRow(row);
      row.status = verdict.status;
      row.note = verdict.note;
      rows.push(row);

      if (typeof onProgress === 'function') {
        onProgress({
          completed: i + 1,
          total: encounters.length,
          label: `${item.id} (${item.name})`,
        });
      }
      if (yieldChunk) {
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }

    const durationMs = Date.now() - startedAt;
    const flagged = rows.filter((r) => r.status !== 'OK');
    return {
      suite: 'NIGHTMARE_SPIRE_AUDIT',
      trialsPerStage,
      ratios,
      totalBattles: encounters.length * ratios.length * trialsPerStage,
      durationMs,
      flaggedCount: flagged.length,
      rows,
    };
  }

  /**
   * Builds an equal-level, equal-star, no-relic 6-unit Arena team featuring `anchorCreature`.
   */
  function buildArenaMetaTeam(anchorCreature, level, stars, rng, teamTag) {
    const others = CREATURES.filter((c) => c.id !== anchorCreature.id);
    const chosen = [anchorCreature];
    const used = new Set([anchorCreature.id]);

    const needRole = (role, targetCount) => {
      const have = chosen.filter((c) => c.role === role).length;
      const missing = Math.max(0, targetCount - have);
      if (missing <= 0) return;
      const pool = others.filter((c) => c.role === role && !used.has(c.id));
      for (const c of pickShuffled(pool, missing, rng)) {
        used.add(c.id);
        chosen.push(c);
      }
    };

    // Role-balanced 6-unit shell: >=1 Tank, >=1 Support, >=2 Strikers, rest random flex
    needRole('Tank', 2);
    needRole('Support', 1);
    needRole('Striker', 2);
    while (chosen.length < 6) {
      const rem = others.filter((c) => !used.has(c.id));
      if (rem.length === 0) break;
      const pick = rem[Math.floor(rng() * rem.length)];
      used.add(pick.id);
      chosen.push(pick);
    }

    const frontSlots = [0, 1, 2];
    const backSlots = [3, 4, 5];
    // Place Tanks up front first, then other roles in back
    const ordered = [
      ...chosen.filter((c) => c.role === 'Tank'),
      ...chosen.filter((c) => c.role !== 'Tank'),
    ];

    return ordered.map((tpl, idx) => {
      let slot;
      if (tpl.role === 'Tank' && frontSlots.length > 0) slot = frontSlots.shift();
      else if (backSlots.length > 0) slot = backSlots.shift();
      else slot = frontSlots.shift();

      const stats = computeStatsFromTemplate(tpl, level, stars, 1.0);
      return buildCombatBlueprint(
        tpl,
        stats,
        slot,
        `${teamTag}_${idx}_${tpl.id}`,
        level,
        stars
      );
    });
  }

  /**
   * Suite 2 — Equal-Stat (Lv.25, 3★, No Relics) 18-Unit Arena Meta & MVP Benchmark
   */
  async function runUnitMetaSuite({
    matchesPerUnit = 60,
    level = 25,
    stars = 3,
    seed = 202605,
    onProgress = null,
    yieldChunk = true,
  } = {}) {
    const rng = createSeededRng(seed);
    const statsById = {};
    for (const c of CREATURES) {
      statsById[c.id] = {
        id: c.id,
        name: c.name,
        element: c.element,
        role: c.role,
        rarity: c.rarity,
        wave: c.wave || 1,
        isApex: Boolean(c.isApex),
        matches: 0,
        wins: 0,
        draws: 0,
        mvpCount: 0,
        totalDamage: 0,
        totalHealing: 0,
        totalShield: 0,
        totalKills: 0,
      };
    }

    // Total 6v6 matches needed so every unit averages >= matchesPerUnit appearances
    const totalMatches = Math.max(18, Math.ceil((CREATURES.length * matchesPerUnit) / 12));
    const startedAt = Date.now();
    let totalRounds = 0;

    const chunkSize = 18;
    for (let m = 0; m < totalMatches; m++) {
      // Anchor Team A & Team B on rotating creatures so participation is tightly balanced
      const anchorA = CREATURES[m % CREATURES.length];
      const anchorB = CREATURES[(m + 7 + Math.floor(m / CREATURES.length)) % CREATURES.length];
      const teamABps = buildArenaMetaTeam(anchorA, level, stars, rng, 'MA');
      const teamBBps = buildArenaMetaTeam(anchorB, level, stars, rng, 'MB');

      const res = simulateSingleBattle(teamABps, teamBBps, {
        maxRounds: 30,
        rng,
        fieldModifier: null,
        hpMultiplier: 1.5,
      });
      totalRounds += res.rounds;

      const recordTeam = (summary, teamKey) => {
        const won = res.winner === teamKey;
        const draw = res.winner === 'DRAW';
        for (const u of summary.units || []) {
          const rec = statsById[u.templateId];
          if (!rec) continue;
          rec.matches += 1;
          if (won) rec.wins += 1;
          else if (draw) rec.draws += 1;
          if (won && summary.mvpUnitId === u.unitId) rec.mvpCount += 1;
          rec.totalDamage += u.damageDealt || 0;
          rec.totalHealing += u.healingDone || 0;
          rec.totalShield += u.shieldGranted || 0;
          rec.totalKills += u.kills || 0;
        }
      };

      recordTeam(res.summaryA, 'A');
      recordTeam(res.summaryB, 'B');

      if ((m + 1) % chunkSize === 0 || m === totalMatches - 1) {
        if (typeof onProgress === 'function') {
          onProgress({
            completed: m + 1,
            total: totalMatches,
            label: `Match ${m + 1}/${totalMatches}`,
          });
        }
        if (yieldChunk) {
          await new Promise((resolve) => setTimeout(resolve, 0));
        }
      }
    }

    const rows = Object.values(statsById)
      .map((rec) => {
        const denom = Math.max(1, rec.matches);
        const winRate = (rec.wins / denom) * 100;
        const mvpRate = (rec.mvpCount / denom) * 100;
        let status = 'OK';
        if (winRate >= 58 || mvpRate >= 30) status = 'OVER';
        else if (winRate <= 42) status = 'UNDER';
        return {
          id: rec.id,
          name: rec.name,
          element: rec.element,
          role: rec.role,
          rarity: rec.rarity,
          wave: rec.wave,
          isApex: rec.isApex,
          matches: rec.matches,
          winRate,
          mvpRate,
          avgDamage: Math.round(rec.totalDamage / denom),
          avgSupport: Math.round((rec.totalHealing + rec.totalShield) / denom),
          avgKills: Number((rec.totalKills / denom).toFixed(2)),
          status,
        };
      })
      .sort((a, b) => b.winRate - a.winRate || b.mvpRate - a.mvpRate);

    return {
      suite: 'ARENA_UNIT_META',
      level,
      stars,
      totalMatches,
      avgRounds: Number((totalRounds / Math.max(1, totalMatches)).toFixed(2)),
      durationMs: Date.now() - startedAt,
      flaggedCount: rows.filter((r) => r.status !== 'OK').length,
      rows,
    };
  }

  NS.BalanceLab = {
    createSeededRng,
    computeStatsFromTemplate,
    estimateStatsPower,
    buildEnemyBlueprints,
    buildScaledPlayerSquad,
    simulateSingleBattle,
    runCampaignSpireSuite,
    runNightmareSpireAuditSuite,
    runUnitMetaSuite,
  };
})();
