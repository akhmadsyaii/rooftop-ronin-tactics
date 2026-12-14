// Autopilot pilots and deterministic screenshot scenes. The good pilot
// plays the same AI the foes use, plus sensible drafting; the sloppy pilot
// charges in, never heals, and drafts at random. Their win/loss split over
// seeds is the balance proof. Shot scenes stage real battle states so the
// screenshots show the game itself, mid-decision.

import { reachableTiles, inRange } from './board.js';
import {
  allUnits, battleOutcome, chooseUpgrade, createWorld, endPlayerPhase,
  enemyStep, finishBattle, living, previewAttack, startBattle, takeAiTurn,
} from './world.js';

const DRAFT_PRIORITY = ['blades', 'armor', 'medic', 'vitality', 'eyes', 'banner', 'sandals', 'cloaks', 'secondwind'];

export function runAutopilot(seed, difficultyId, style) {
  const world = createWorld(seed, difficultyId);
  startBattle(world, 0);
  let guard = 0;
  while (world.screen === 'battle' || world.screen === 'draft') {
    if (++guard > 400) break;
    if (world.screen === 'draft') {
      const choice = style === 'sloppy'
        ? world.draftChoices[world.rng.int(0, world.draftChoices.length - 1)]
        : world.draftChoices.slice().sort(
          (a, b) => DRAFT_PRIORITY.indexOf(a.id) - DRAFT_PRIORITY.indexOf(b.id))[0];
      chooseUpgrade(world, choice.id);
      continue;
    }
    if (world.turn > 40) { // a stalled battle counts as a loss
      world.screen = 'lose';
      break;
    }
    for (const unit of living(world, 'player')) {
      if (battleOutcome(world)) break;
      if (!unit.acted) takeAiTurn(world, unit, style);
    }
    if (!battleOutcome(world)) {
      endPlayerPhase(world);
      let events;
      do {
        events = enemyStep(world);
      } while (events && !battleOutcome(world));
    }
    if (battleOutcome(world)) finishBattle(world);
  }
  return {
    won: world.screen === 'win',
    battlesWon: world.stats.battlesWon,
    turns: world.stats.turns,
    kills: world.stats.kills,
    partyAlive: living(world, 'player').length,
    world,
  };
}

export function balanceReport() {
  const report = {};
  for (const style of ['good', 'sloppy']) {
    const runs = [];
    for (let seed = 1; seed <= 8; seed++) {
      const r = runAutopilot(seed, 'warrior', style);
      runs.push({ seed, won: r.won, battles: r.battlesWon, turns: r.turns, kills: r.kills });
    }
    report[style] = runs;
  }
  return report;
}

function place(world, unit, x, y, hp) {
  unit.x = x;
  unit.y = y;
  if (hp !== undefined) unit.hp = hp;
}

function stageView(world, selected, target, floats, bannerText) {
  const reachable = reachableTiles(world.battle, selected, allUnits(world));
  const attackTargets = living(world, 'enemy').filter((f) => inRange(selected, selected, f));
  return {
    reachable,
    attackTargets,
    healTargets: [],
    selectedUnit: selected,
    focusUnit: selected,
    preview: target ? previewAttack(world, selected, target) : null,
    previewTarget: target,
    hoverTile: target ? { x: target.x, y: target.y } : null,
    floats,
    banner: bannerText ? { text: bannerText, t0: 0, staged: true } : null,
  };
}

export function buildShotScene(name, seed) {
  if (name === 'title') {
    return { world: createWorld(seed, 'warrior'), view: {} };
  }
  if (name === 'win') {
    // A real autopilot victory, so the results screen shows true stats.
    for (let s = seed; s < seed + 24; s++) {
      const r = runAutopilot(s, 'warrior', 'good');
      if (r.won) return { world: r.world, view: {} };
    }
    const r = runAutopilot(seed, 'novice', 'good');
    return { world: r.world, view: {} };
  }
  const world = createWorld(seed, 'warrior');
  if (name === 'boss') {
    startBattle(world, 4);
    world.turn = 3;
    world.stats.kills = 21;
    world.stats.turns = 24;
    const [ronin, yari, yumi, kunoichi, monk] = world.party;
    place(world, ronin, 5, 3, 18);
    place(world, yari, 7, 2, 21);
    place(world, yumi, 5, 1, 19);
    place(world, kunoichi, 7, 4, 13);
    place(world, monk, 5, 5, 22);
    const warlord = world.foes.find((f) => f.boss);
    place(world, warlord, 8, 3, 38);
    warlord.enraged = true;
    warlord.atk += 3;
    const brute = world.foes.find((f) => f.kind === 'brute');
    place(world, brute, 7, 1, 24);
    world.log = [
      'Kagetsu enrages: +3 attack!',
      'Rin hits Warlord Kagetsu for 9 — CRIT!',
      'Gen mends Jin for 11.',
    ];
    const floats = [
      { px: 724, py: 300, text: 'CRIT -14', color: '#ffd166', t0: -260, size: 24 },
      { px: 556, py: 470, text: '+11', color: '#7ee2a0', t0: -420, size: 21 },
    ];
    return { world, view: stageView(world, yari, warlord, floats, 'FINAL BATTLE') };
  }
  // Default: a busy mid-battle decision on the wet quarter (battle 3).
  startBattle(world, 2);
  world.turn = 4;
  world.stats.kills = 9;
  world.stats.turns = 11;
  const [ronin, yari, yumi, kunoichi, monk] = world.party;
  place(world, ronin, 4, 3, 19);
  place(world, yari, 3, 2, 25);
  place(world, yumi, 2, 4, 16);
  place(world, kunoichi, 3, 5, 14);
  place(world, monk, 2, 3, 22);
  yumi.acted = true;
  const ninja = world.foes[0];
  place(world, ninja, 5, 3, 11);
  const brute = world.foes[1];
  place(world, brute, 6, 2, 31);
  place(world, world.foes[2], 8, 3, 20);
  place(world, world.foes[3], 8, 1, 16);
  place(world, world.foes[4], 8, 5, 18);
  place(world, world.foes[5], 8, 6, 15);
  world.log = [
    'Aoi hits Rooftop Archer for 8.',
    'Ninja misses Rin — too quick to pin down.',
    'Sayo hits Oni Brute for 6.',
  ];
  const floats = [
    { px: 640, py: 250, text: '-6', color: '#ffb3a0', t0: -300, size: 22 },
    { px: 318, py: 486, text: 'MISS', color: '#9aa3c7', t0: -520, size: 20 },
  ];
  return { world, view: stageView(world, ronin, ninja, floats, null) };
}
