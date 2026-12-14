// World simulation: the campaign state, battle setup, damage maths with
// previews, attack/heal resolution, the foe AI, and the between-battle
// upgrade draft. Every action returns a list of events so the renderer can
// animate what already happened; the autopilot runs the same code headless.

import {
  BATTLES, DIFFICULTIES, FOES, PLAYER_STARTS, RETAINERS, RULES, UPGRADES,
} from './config.js';
import {
  attackTilesFrom, dist, hasCover, inRange, key, reachableTiles, terrainAt,
} from './board.js';
import { makeRng } from './random.js';

let nextUnitId = 1;

function makeRetainer(spec) {
  return {
    uid: nextUnitId++, side: 'player', kind: spec.id, name: spec.name,
    title: spec.title, ability: spec.ability, healer: !!spec.healer,
    base: { hp: spec.hp, atk: spec.atk, def: spec.def, mov: spec.mov, crit: spec.crit, dodge: spec.dodge },
    range: spec.range.slice(), x: 0, y: 0, hp: spec.hp, maxHp: spec.hp,
    atk: spec.atk, def: spec.def, mov: spec.mov, crit: spec.crit, dodge: spec.dodge,
    acted: false, moved: false, boss: false,
  };
}

function makeFoe(kind, x, y, scale) {
  const spec = FOES[kind];
  const hp = Math.round(spec.hp * scale);
  return {
    uid: nextUnitId++, side: 'enemy', kind, name: spec.title, title: spec.title,
    ability: spec.ability, healer: false, boss: !!spec.boss,
    base: { hp, atk: spec.atk, def: spec.def, mov: spec.mov, crit: spec.crit, dodge: spec.dodge },
    range: spec.range.slice(), x, y, hp, maxHp: hp,
    atk: Math.round(spec.atk * (0.9 + scale * 0.1)), def: spec.def,
    mov: spec.mov, crit: spec.crit, dodge: spec.dodge,
    acted: false, moved: false, enraged: false, summoned: false,
  };
}

export function createWorld(seed, difficultyId) {
  const difficulty = DIFFICULTIES.find((d) => d.id === difficultyId) || DIFFICULTIES[1];
  return {
    seed, difficulty, rng: makeRng(seed),
    screen: 'title', // title | battle | draft | win | lose
    party: RETAINERS.map(makeRetainer),
    bonus: { atk: 0, def: 0, mov: 0, hp: 0, crit: 0, heal: 0, hit: 0, ward: 0 },
    battleIndex: 0, battle: null, foes: [],
    turn: 1, phase: 'player', selectedUid: null, undoFrom: null,
    log: [], draftChoices: [], upgradesTaken: [],
    stats: { kills: 0, turns: 0, damage: 0, crits: 0, heals: 0, falls: 0, battlesWon: 0 },
    result: null, helpOpen: false, muted: false,
  };
}

export function allUnits(world) {
  return [...world.party, ...world.foes];
}

export function living(world, side) {
  return allUnits(world).filter((u) => u.side === side && u.hp > 0);
}

export function unitByUid(world, uid) {
  return allUnits(world).find((u) => u.uid === uid) || null;
}

function refreshPartyStats(world) {
  for (const u of world.party) {
    u.atk = u.base.atk + world.bonus.atk;
    u.def = u.base.def + world.bonus.def;
    u.mov = u.base.mov + world.bonus.mov;
    u.crit = u.base.crit + world.bonus.crit;
  }
}

export function startBattle(world, index) {
  world.battleIndex = index;
  const spec = BATTLES[index];
  world.battle = { name: spec.name, intro: spec.intro, map: spec.map };
  refreshPartyStats(world);
  world.party.forEach((u, i) => {
    const [x, y] = PLAYER_STARTS[i];
    u.x = x; u.y = y; u.acted = false; u.moved = false;
  });
  world.foes = spec.foes.map(([kind, x, y]) => makeFoe(kind, x, y, world.difficulty.foeScale));
  world.turn = 1;
  world.phase = 'player';
  world.selectedUid = null;
  world.undoFrom = null;
  world.screen = 'battle';
  pushLog(world, spec.intro);
}

export function pushLog(world, text) {
  world.log.push(text);
  if (world.log.length > 40) world.log.shift();
}

// --- damage maths -------------------------------------------------------

function terrainDef(world, unit) {
  return terrainAt(world.battle, unit.x, unit.y) === 'R' ? 2 : 0;
}

function monkAura(world, unit) {
  if (unit.side !== 'player' || unit.kind === 'monk') return 0;
  const monk = world.party.find((u) => u.kind === 'monk' && u.hp > 0);
  return monk && dist(monk, unit) === 1 ? 1 : 0;
}

export function effectiveDef(world, unit) {
  return unit.def + terrainDef(world, unit) + monkAura(world, unit);
}

export function effectiveAtk(world, unit) {
  return unit.atk + (terrainAt(world.battle, unit.x, unit.y) === 'B' ? 2 : 0);
}

function hitChance(world, attacker, defender) {
  let hit = RULES.baseHit + (attacker.side === 'player' ? world.bonus.hit : 0);
  const from = terrainAt(world.battle, attacker.x, attacker.y);
  if (from === 'R') hit += 10;
  if (from === '~') hit -= 10;
  if (hasCover(world.battle, defender, attacker)) hit -= RULES.coverPenalty;
  hit -= defender.dodge;
  return Math.max(35, Math.min(100, hit));
}

function critChance(world, attacker, defender) {
  let crit = attacker.crit;
  if (defender.side === 'player') crit -= world.bonus.ward;
  return Math.max(0, crit);
}

function baseDamage(world, attacker, defender) {
  return Math.max(1, effectiveAtk(world, attacker) - effectiveDef(world, defender));
}

// What the player sees before committing: hit, damage band, crit, counter.
export function previewAttack(world, attacker, defender) {
  const dmg = baseDamage(world, attacker, defender);
  const preview = {
    hit: hitChance(world, attacker, defender),
    dmgLo: Math.max(1, dmg - 1), dmgHi: dmg + 1,
    crit: critChance(world, attacker, defender),
    critDmg: Math.round(dmg * 1.6),
    lethal: dmg + 1 >= defender.hp,
    cover: hasCover(world.battle, defender, attacker),
    counter: null,
  };
  if (defender.hp > dmg && inRange(defender, defender, attacker)) {
    const cd = baseDamage(world, defender, attacker);
    preview.counter = {
      hit: hitChance(world, defender, attacker),
      dmgLo: Math.max(1, cd - 1), dmgHi: cd + 1,
      crit: critChance(world, defender, attacker),
      lethal: cd + 1 >= attacker.hp,
    };
  }
  return preview;
}

function strikeOnce(world, attacker, defender, events, isCounter) {
  const hit = hitChance(world, attacker, defender);
  if (!world.rng.chance(hit)) {
    const reason = hasCover(world.battle, defender, attacker)
      ? 'cover behind the chimney'
      : defender.dodge >= 15 ? 'too quick to pin down' : 'the tiles shifted underfoot';
    events.push({ type: 'strike', attacker, defender, hit: false, crit: false, dmg: 0, reason, counter: isCounter });
    pushLog(world, `${attacker.name} misses ${defender.name} — ${reason}.`);
    return;
  }
  const crit = world.rng.chance(critChance(world, attacker, defender));
  let dmg = baseDamage(world, attacker, defender) + world.rng.int(-1, 1);
  if (crit) dmg = Math.round(dmg * 1.6);
  dmg = Math.max(1, dmg);
  defender.hp = Math.max(0, defender.hp - dmg);
  if (attacker.side === 'player') {
    world.stats.damage += dmg;
    if (crit) world.stats.crits += 1;
  }
  events.push({ type: 'strike', attacker, defender, hit: true, crit, dmg, counter: isCounter });
  pushLog(world, `${attacker.name} hits ${defender.name} for ${dmg}${crit ? ' — CRIT!' : ''}.`);
  if (defender.hp <= 0) {
    events.push({ type: 'death', unit: defender });
    if (defender.side === 'enemy') world.stats.kills += 1;
    else world.stats.falls += 1;
    pushLog(world, defender.side === 'enemy' ? `${defender.name} falls from the roof!` : `${defender.name} is down!`);
  }
  maybeBossSurge(world, defender, events);
}

function maybeBossSurge(world, unit, events) {
  if (!unit.boss || unit.hp <= 0) return;
  if (!unit.enraged && unit.hp <= unit.maxHp / 2) {
    unit.enraged = true;
    unit.atk += 3;
    events.push({ type: 'banner', text: 'KAGETSU ENRAGES  +3 ATK' });
    pushLog(world, 'Kagetsu enrages: +3 attack!');
  }
  if (!unit.summoned && unit.hp <= unit.maxHp / 2) {
    unit.summoned = true;
    const spots = [[unit.x - 1, unit.y - 1], [unit.x - 1, unit.y + 1], [unit.x, unit.y - 2], [unit.x, unit.y + 2]];
    let placed = 0;
    for (const [x, y] of spots) {
      if (placed >= 2) break;
      if (x < 0 || y < 0 || x > 9 || y > 6) continue;
      if (terrainAt(world.battle, x, y) === '#') continue;
      if (allUnits(world).some((u) => u.hp > 0 && u.x === x && u.y === y)) continue;
      const ninja = makeFoe('ninja', x, y, world.difficulty.foeScale);
      ninja.acted = true;
      world.foes.push(ninja);
      placed += 1;
    }
    if (placed) {
      events.push({ type: 'banner', text: 'KAGETSU CALLS HIS NINJA' });
      pushLog(world, 'Kagetsu calls two ninja to the keep roof!');
    }
  }
}

// Resolve a full attack including the defender's counter if it survives
// and the attacker stands inside its range.
export function resolveAttack(world, attacker, defender) {
  const events = [];
  strikeOnce(world, attacker, defender, events, false);
  if (defender.hp > 0 && attacker.hp > 0 && inRange(defender, defender, attacker)) {
    strikeOnce(world, defender, attacker, events, true);
  }
  attacker.acted = true;
  return events;
}

export function resolveHeal(world, monk, ally) {
  const amount = RULES.healAmount + world.bonus.heal;
  const healed = Math.min(amount, ally.maxHp - ally.hp);
  ally.hp += healed;
  monk.acted = true;
  world.stats.heals += 1;
  pushLog(world, `${monk.name} mends ${ally.name} for ${healed}.`);
  return [{ type: 'heal', monk, ally, amount: healed }];
}

export function moveUnit(world, unit, node) {
  const events = [{ type: 'move', unit, path: node.path }];
  unit.x = node.x;
  unit.y = node.y;
  unit.moved = true;
  return events;
}

// --- battle flow --------------------------------------------------------

export function battleOutcome(world) {
  if (living(world, 'player').length === 0) return 'lost';
  if (living(world, 'enemy').length === 0) return 'won';
  return null;
}

export function finishBattle(world) {
  const outcome = battleOutcome(world);
  if (!outcome) return null;
  if (outcome === 'lost') {
    world.screen = 'lose';
    world.result = { won: false };
    return 'lost';
  }
  world.stats.battlesWon += 1;
  if (world.battleIndex >= BATTLES.length - 1) {
    world.screen = 'win';
    world.result = { won: true, stars: starRating(world) };
    return 'win';
  }
  // Mend between battles; the fallen are carried to the next roof.
  for (const u of world.party) {
    if (u.hp <= 0) u.hp = Math.round(u.maxHp * RULES.reviveFraction);
    else u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * RULES.betweenBattleHeal));
  }
  world.draftChoices = world.rng.shuffle(UPGRADES).slice(0, 3);
  world.screen = 'draft';
  return 'draft';
}

export function starRating(world) {
  const alive = living(world, 'player').length;
  let stars = 1;
  if (alive >= 4) stars += 1;
  if (world.stats.turns <= RULES.parTurns && alive === 5) stars += 1;
  return stars;
}

export function chooseUpgrade(world, upgradeId) {
  const upgrade = UPGRADES.find((u) => u.id === upgradeId);
  if (upgrade) {
    upgrade.apply(world);
    world.upgradesTaken.push(upgrade.name);
    pushLog(world, `Upgrade drafted: ${upgrade.name}.`);
  }
  startBattle(world, world.battleIndex + 1);
}

function startPhase(world, side) {
  world.phase = side;
  world.selectedUid = null;
  world.undoFrom = null;
  for (const u of living(world, side)) {
    u.acted = false;
    u.moved = false;
    if (terrainAt(world.battle, u.x, u.y) === 'S' && u.hp < u.maxHp) {
      u.hp = Math.min(u.maxHp, u.hp + RULES.shrineHeal);
      pushLog(world, `The shrine mends ${u.name} for ${RULES.shrineHeal}.`);
    }
  }
}

export function endPlayerPhase(world) {
  world.stats.turns += 1;
  startPhase(world, 'enemy');
  pushLog(world, `— Enemy phase, turn ${world.turn} —`);
}

// One foe acts; returns its events, or null when the enemy phase is over
// and the next player phase has begun. Main animates these one by one.
export function enemyStep(world) {
  const foe = living(world, 'enemy').find((u) => !u.acted);
  if (!foe) {
    world.turn += 1;
    startPhase(world, 'player');
    pushLog(world, `— Your phase, turn ${world.turn} —`);
    return null;
  }
  return takeAiTurn(world, foe, 'foe');
}

// --- AI -----------------------------------------------------------------

// Tiles the opposing side could strike next phase, with rough incoming
// damage. Used to keep fragile units out of the worst squares.
function threatMap(world, side) {
  const threat = new Map();
  const units = allUnits(world);
  for (const foe of living(world, side === 'player' ? 'enemy' : 'player')) {
    const reach = reachableTiles(world.battle, foe, units);
    const struck = new Set();
    for (const node of reach.values()) {
      for (const k of attackTilesFrom(foe, node.x, node.y)) struck.add(k);
    }
    for (const k of struck) {
      threat.set(k, (threat.get(k) || 0) + Math.max(1, foe.atk - 2));
    }
  }
  return threat;
}

// Pick one unit's whole turn: where to stand and whom to strike (or mend).
// style: 'good' (autopilot), 'foe' (enemy AI), 'sloppy' (balance foil).
export function chooseAction(world, unit, style) {
  const units = allUnits(world);
  const reach = reachableTiles(world.battle, unit, units);
  const foes = living(world, unit.side === 'player' ? 'enemy' : 'player');
  const allies = living(world, unit.side);
  const threat = style === 'sloppy' ? new Map() : threatMap(world, unit.side);
  let best = null;

  const consider = (score, node, target, kind) => {
    if (!best || score > best.score) best = { score, node, target, kind };
  };

  for (const node of reach.values()) {
    const tile = terrainAt(world.battle, node.x, node.y);
    let ground = 0;
    if (style !== 'sloppy') {
      if (tile === 'R') ground += 6;
      if (tile === 'B') ground += 5;
      if (tile === 'S' && unit.hp < unit.maxHp - 3) ground += 5;
      if (tile === '~') ground -= 4;
      const incoming = threat.get(key(node.x, node.y)) || 0;
      const fragility = unit.hp <= 12 ? 1.5 : 0.55;
      ground -= incoming * fragility * 0.45;
      if (incoming >= unit.hp) ground -= 26;
    }
    // Strike options from this square.
    for (const foe of foes) {
      if (!inRange(unit, node, foe)) continue;
      const ghost = { ...unit, x: node.x, y: node.y };
      const dmg = Math.max(1, effectiveAtk(world, ghost) - effectiveDef(world, foe));
      const hit = hitChance(world, ghost, foe) / 100;
      let score = ground + dmg * hit * 2.1;
      if (dmg >= foe.hp) score += 34; // finish them
      else if (dmg >= foe.hp - 2) score += 10;
      score += (1 - foe.hp / foe.maxHp) * 7; // focus the wounded
      if (foe.boss) score += 4;
      if (style !== 'sloppy' && foe.hp > dmg && inRange(foe, foe, ghost)) {
        const counter = Math.max(1, effectiveAtk(world, foe) - effectiveDef(world, ghost));
        score -= counter * (hitChance(world, foe, ghost) / 100) * 1.7;
        if (counter >= unit.hp) score -= 30;
      }
      if (style === 'sloppy') score += world.rng.range(0, 16);
      consider(score, node, foe, 'attack');
    }
    // Mend options for the monk.
    if (unit.healer) {
      for (const ally of allies) {
        if (ally === unit || ally.hp >= ally.maxHp) continue;
        const d = Math.abs(ally.x - node.x) + Math.abs(ally.y - node.y);
        if (d < 1 || d > 2) continue;
        const missing = ally.maxHp - ally.hp;
        let score = ground + Math.min(missing, RULES.healAmount + world.bonus.heal) * 2.4;
        if (ally.hp <= ally.maxHp * 0.35) score += 16;
        if (style === 'sloppy') score -= 60; // the sloppy pilot forgets to heal
        consider(score, node, ally, 'heal');
      }
    }
    // Approach: no strike from here, but closing distance has value.
    if (foes.length) {
      const nearest = Math.min(...foes.map((f) => Math.abs(f.x - node.x) + Math.abs(f.y - node.y)));
      let score = ground - nearest * 2.2;
      if (unit.range[0] >= 2 && nearest < 2) score -= 14; // archers keep their distance
      if (style === 'sloppy') score += world.rng.range(0, 10) - nearest * 1.2;
      consider(score, node, null, 'move');
    }
  }
  return best;
}

export function takeAiTurn(world, unit, style) {
  const events = [];
  const action = chooseAction(world, unit, style);
  if (!action) {
    unit.acted = true;
    return events;
  }
  if (action.node.x !== unit.x || action.node.y !== unit.y) {
    events.push(...moveUnit(world, unit, action.node));
  }
  if (action.kind === 'attack' && action.target.hp > 0) {
    events.push(...resolveAttack(world, unit, action.target));
  } else if (action.kind === 'heal' && action.target.hp > 0) {
    events.push(...resolveHeal(world, unit, action.target));
  } else {
    unit.acted = true;
  }
  return events;
}
