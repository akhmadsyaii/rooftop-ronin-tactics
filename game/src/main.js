// Boot and interaction: owns the canvas loop, turns clicks and keys into
// world actions, animates the events those actions return (moves along
// their path, lunges, floating damage, banners), runs the enemy phase one
// foe at a time, and provides the ?shot= and ?selftest=1 modes.

import { DIFFICULTIES } from './config.js';
import { inRange, reachableTiles, tileAtPixel, tileCenter, unitAt } from './board.js';
import {
  allUnits, battleOutcome, chooseUpgrade, createWorld, endPlayerPhase,
  enemyStep, finishBattle, living, moveUnit, previewAttack, resolveAttack,
  resolveHeal, startBattle, unitByUid,
} from './world.js';
import {
  LAYOUT, drawBattle, drawDraft, drawEnd, drawHelp, drawTitle,
} from './render.js';
import { attachInput, insideRect } from './input.js';
import { isMuted, setMuted, sfx, unlockAudio } from './audio.js';
import { balanceReport, buildShotScene } from './shots.js';
import { seedFromQuery } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = seedFromQuery(location.search);

let world = createWorld(seed, 'warrior');
const view = {
  time: 0, hoverTile: null, floats: [], banner: null, shake: 0,
  displayPos: new Map(), busy: false,
  reachable: null, attackTargets: [], healTargets: [],
  selectedUnit: null, focusUnit: null, preview: null, previewTarget: null,
};
let jobs = [];
let enemyQueueActive = false;

function refreshSelection() {
  const sel = world.selectedUid ? unitByUid(world, world.selectedUid) : null;
  view.selectedUnit = sel && sel.hp > 0 && !sel.acted ? sel : null;
  if (view.selectedUnit) {
    view.reachable = view.selectedUnit.moved
      ? null
      : reachableTiles(world.battle, view.selectedUnit, allUnits(world));
    view.attackTargets = living(world, 'enemy')
      .filter((f) => inRange(view.selectedUnit, view.selectedUnit, f));
    view.healTargets = view.selectedUnit.healer
      ? living(world, 'player').filter((a) => a !== view.selectedUnit
        && a.hp < a.maxHp
        && Math.abs(a.x - view.selectedUnit.x) + Math.abs(a.y - view.selectedUnit.y) <= 2)
      : [];
  } else {
    view.reachable = null;
    view.attackTargets = [];
    view.healTargets = [];
  }
  updatePreview();
}

function updatePreview() {
  view.preview = null;
  view.previewTarget = null;
  const sel = view.selectedUnit;
  if (!sel || !view.hoverTile) return;
  const target = unitAt(allUnits(world), view.hoverTile.x, view.hoverTile.y);
  if (target && target.side === 'enemy' && inRange(sel, sel, target)) {
    view.preview = previewAttack(world, sel, target);
    view.previewTarget = target;
  }
}

function addFloat(unit, textValue, color, size = 21) {
  const pos = view.displayPos.get(unit.uid) || tileCenter(unit.x, unit.y);
  view.floats.push({ px: pos.px, py: pos.py - 44, text: textValue, color, size, t0: view.time });
}

function showBanner(textValue) {
  view.banner = { text: textValue, t0: view.time };
}

// Turn world events into animation jobs played back in order.
function enqueueEvents(events) {
  for (const ev of events) {
    if (ev.type === 'move') {
      jobs.push({ kind: 'move', unit: ev.unit, path: ev.path, t0: null, dur: 110 * (ev.path.length - 1) + 60 });
      sfx.move();
    } else if (ev.type === 'strike') {
      jobs.push({ kind: 'strike', ev, t0: null, dur: 340 });
    } else if (ev.type === 'heal') {
      jobs.push({ kind: 'heal', ev, t0: null, dur: 420 });
    } else if (ev.type === 'death') {
      jobs.push({ kind: 'death', ev, t0: null, dur: 380 });
    } else if (ev.type === 'banner') {
      jobs.push({ kind: 'banner', text: ev.text, t0: null, dur: 1100 });
    }
  }
}

function playStrike(ev) {
  const atk = ev.attacker;
  const def = ev.defender;
  const from = tileCenter(atk.x, atk.y);
  const to = tileCenter(def.x, def.y);
  view.displayPos.set(atk.uid, {
    px: from.px + (to.px - from.px) * 0.32,
    py: from.py + (to.py - from.py) * 0.32,
  });
  if (!ev.hit) {
    sfx.miss();
    addFloat(def, 'MISS', '#9aa3c7', 20);
  } else if (ev.crit) {
    sfx.crit();
    view.shake = 7;
    addFloat(def, `CRIT -${ev.dmg}`, '#ffd166', 26);
  } else {
    sfx.hit();
    view.shake = 3.5;
    addFloat(def, `-${ev.dmg}`, def.side === 'player' ? '#ff9a86' : '#ffb3a0', 22);
  }
}

function afterAction() {
  refreshSelection();
  if (battleOutcome(world) && !jobs.length) {
    const result = finishBattle(world);
    if (result === 'win') { sfx.win(); showBanner('VICTORY'); }
    else if (result === 'lost') { sfx.lose(); showBanner('DEFEAT'); }
    else if (result === 'draft') sfx.draft();
    enemyQueueActive = false;
    view.busy = false;
    return true;
  }
  return false;
}

function runEnemyPhase() {
  if (afterAction()) return;
  const events = enemyStep(world);
  if (events === null) {
    enemyQueueActive = false;
    view.busy = false;
    sfx.turn();
    showBanner(`YOUR PHASE — TURN ${world.turn}`);
    refreshSelection();
    return;
  }
  enqueueEvents(events);
  jobs.push({ kind: 'then', fn: runEnemyPhase, t0: null, dur: 30 });
}

function beginEnemyPhase() {
  world.selectedUid = null;
  world.undoFrom = null;
  endPlayerPhase(world);
  view.busy = true;
  enemyQueueActive = true;
  showBanner('ENEMY PHASE');
  sfx.turn();
  refreshSelection();
  jobs.push({ kind: 'then', fn: runEnemyPhase, t0: null, dur: 650 });
}

function selectUnit(unit) {
  world.selectedUid = unit ? unit.uid : null;
  if (unit) sfx.select();
  refreshSelection();
}

function playerAct(events) {
  world.undoFrom = null;
  enqueueEvents(events);
  view.busy = true;
  jobs.push({
    kind: 'then', t0: null, dur: 60,
    fn: () => {
      view.busy = false;
      if (afterAction()) return;
      const ready = living(world, 'player').filter((u) => !u.acted);
      if (!ready.length) beginEnemyPhase();
      else {
        const next = ready[0];
        selectUnit(next);
      }
    },
  });
}

function onBattleClick(px, py) {
  if (view.busy || world.phase !== 'player') return;
  if (insideRect(px, py, LAYOUT.endTurn)) { beginEnemyPhase(); return; }
  const sel = view.selectedUnit;
  if (insideRect(px, py, LAYOUT.wait)) {
    if (sel) { sel.acted = true; playerAct([]); }
    return;
  }
  if (insideRect(px, py, LAYOUT.undo)) {
    if (sel && world.undoFrom) {
      sel.x = world.undoFrom.x;
      sel.y = world.undoFrom.y;
      sel.moved = false;
      world.undoFrom = null;
      view.displayPos.delete(sel.uid);
      refreshSelection();
    }
    return;
  }
  const tile = tileAtPixel(px, py);
  if (!tile) return;
  const clicked = unitAt(allUnits(world), tile.x, tile.y);
  if (sel && clicked && clicked.side === 'enemy' && inRange(sel, sel, clicked)) {
    sfx.swing();
    playerAct(resolveAttack(world, sel, clicked));
    return;
  }
  if (sel && clicked && view.healTargets.includes(clicked)) {
    playerAct(resolveHeal(world, sel, clicked));
    return;
  }
  if (clicked && clicked.side === 'player' && clicked.hp > 0 && !clicked.acted) {
    world.undoFrom = null;
    selectUnit(clicked);
    return;
  }
  if (sel && !sel.moved && view.reachable) {
    const node = view.reachable.get(`${tile.x},${tile.y}`);
    if (node && (node.x !== sel.x || node.y !== sel.y)) {
      world.undoFrom = { x: sel.x, y: sel.y };
      view.busy = true;
      enqueueEvents(moveUnit(world, sel, node));
      jobs.push({
        kind: 'then', t0: null, dur: 40,
        fn: () => { view.busy = false; refreshSelection(); },
      });
      return;
    }
  }
  if (!clicked) selectUnit(null);
}

function newCampaign(difficultyId) {
  world = createWorld(seed, difficultyId);
  jobs = [];
  view.floats = [];
  view.displayPos.clear();
  startBattle(world, 0);
  showBanner('BATTLE 1 — MARKET ROOFS');
  sfx.turn();
  const first = living(world, 'player')[0];
  selectUnit(first);
}

function onClick({ px, py }) {
  unlockAudio();
  if (world.helpOpen) { world.helpOpen = false; return; }
  if (world.screen === 'title') {
    const idx = LAYOUT.difficultyCards.findIndex((c) => insideRect(px, py, c));
    if (idx >= 0) newCampaign(DIFFICULTIES[idx].id);
    return;
  }
  if (world.screen === 'draft') {
    const idx = LAYOUT.draftCards.findIndex((c) => insideRect(px, py, c));
    if (idx >= 0 && world.draftChoices[idx]) {
      chooseUpgrade(world, world.draftChoices[idx].id);
      sfx.draft();
      showBanner(world.battle.name.toUpperCase());
      selectUnit(living(world, 'player')[0]);
    }
    return;
  }
  if (world.screen === 'win' || world.screen === 'lose') {
    if (insideRect(px, py, LAYOUT.again)) {
      world = createWorld(seed, world.difficulty.id);
      view.displayPos.clear();
      view.floats = [];
    }
    return;
  }
  if (world.screen === 'battle') onBattleClick(px, py);
}

function onMove({ px, py }) {
  view.hoverTile = tileAtPixel(px, py);
  if (world.screen === 'battle') {
    const hovered = view.hoverTile
      ? unitAt(allUnits(world), view.hoverTile.x, view.hoverTile.y)
      : null;
    view.focusUnit = view.selectedUnit || hovered;
    updatePreview();
  }
}

function onKey(key) {
  unlockAudio();
  if (key === 'm') {
    setMuted(!isMuted());
    world.muted = isMuted();
    return;
  }
  if (key === 'h') { world.helpOpen = !world.helpOpen; return; }
  if (world.helpOpen) {
    if (key === 'Escape') world.helpOpen = false;
    return;
  }
  if (world.screen === 'title') {
    const idx = ['1', '2', '3'].indexOf(key);
    if (idx >= 0) newCampaign(DIFFICULTIES[idx].id);
    return;
  }
  if (world.screen === 'draft') {
    const idx = ['1', '2', '3'].indexOf(key);
    if (idx >= 0 && world.draftChoices[idx]) {
      chooseUpgrade(world, world.draftChoices[idx].id);
      sfx.draft();
      showBanner(world.battle.name.toUpperCase());
      selectUnit(living(world, 'player')[0]);
    }
    return;
  }
  if (world.screen === 'win' || world.screen === 'lose') {
    if (key === 'r' || key === 'Enter') {
      world = createWorld(seed, world.difficulty.id);
      view.displayPos.clear();
      view.floats = [];
    }
    return;
  }
  if (world.screen !== 'battle' || view.busy || world.phase !== 'player') return;
  if (key === 'Enter' || key === ' ') { beginEnemyPhase(); return; }
  if (key === 'Escape') { selectUnit(null); return; }
  if (key === 'Tab') {
    const ready = living(world, 'player').filter((u) => !u.acted);
    if (!ready.length) return;
    const cur = ready.findIndex((u) => u.uid === world.selectedUid);
    world.undoFrom = null;
    selectUnit(ready[(cur + 1) % ready.length]);
    return;
  }
  if (key === 'u' && view.selectedUnit && world.undoFrom) {
    const sel = view.selectedUnit;
    sel.x = world.undoFrom.x;
    sel.y = world.undoFrom.y;
    sel.moved = false;
    world.undoFrom = null;
    view.displayPos.delete(sel.uid);
    refreshSelection();
  }
}

function stepJobs(now) {
  if (!jobs.length) return;
  const job = jobs[0];
  if (job.t0 === null) {
    job.t0 = now;
    if (job.kind === 'strike') { sfx.swing(); playStrike(job.ev); }
    if (job.kind === 'heal') {
      sfx.heal();
      addFloat(job.ev.ally, `+${job.ev.amount}`, '#7ee2a0', 22);
    }
    if (job.kind === 'death') {
      sfx.death();
      addFloat(job.ev.unit, 'FALLEN', '#f2e7cf', 20);
      view.displayPos.delete(job.ev.unit.uid);
    }
    if (job.kind === 'banner') { showBanner(job.text); sfx.boss(); }
  }
  const t = Math.min(1, (now - job.t0) / job.dur);
  if (job.kind === 'move') {
    const path = job.path;
    const total = path.length - 1;
    const at = t * total;
    const i = Math.min(total - 1, Math.floor(at));
    const frac = at - i;
    const a = tileCenter(path[i].x, path[i].y);
    const b = tileCenter(path[i + 1].x, path[i + 1].y);
    view.displayPos.set(job.unit.uid, {
      px: a.px + (b.px - a.px) * frac,
      py: a.py + (b.py - a.py) * frac - Math.sin(frac * Math.PI) * 7,
    });
  }
  if (t >= 1) {
    jobs.shift();
    if (job.kind === 'move') view.displayPos.delete(job.unit.uid);
    if (job.kind === 'strike') view.displayPos.delete(job.ev.attacker.uid);
    if (job.kind === 'then') job.fn();
  }
}

function frame(now) {
  view.time = now;
  stepJobs(now);
  view.floats = view.floats.filter((f) => now - f.t0 < 1200);
  if (view.shake > 0) view.shake = Math.max(0, view.shake - 0.55);
  if (world.screen === 'title') drawTitle(ctx, world, view);
  else if (world.screen === 'battle') drawBattle(ctx, world, view);
  else if (world.screen === 'draft') drawDraft(ctx, world, view);
  else drawEnd(ctx, world, view);
  if (world.helpOpen) drawHelp(ctx);
  requestAnimationFrame(frame);
}

// --- modes ---------------------------------------------------------------

if (params.get('selftest') === '1') {
  const report = balanceReport();
  const summary = Object.fromEntries(Object.entries(report).map(([style, runs]) => [
    style,
    {
      wins: runs.filter((r) => r.won).length,
      runs: runs.map((r) => `seed${r.seed}:${r.won ? 'WIN' : `b${r.battles}`}/t${r.turns}`),
    },
  ]));
  const el = document.getElementById('status');
  el.textContent = `SELFTEST ${JSON.stringify(summary)}`;
  document.title = `SELFTEST good=${summary.good.wins}/8 sloppy=${summary.sloppy.wins}/8`;
  window.__ronin = { report };
} else if (params.get('shot')) {
  const scene = buildShotScene(params.get('shot'), seed);
  world = scene.world;
  Object.assign(view, scene.view);
  if (scene.view.banner && scene.view.banner.staged) {
    view.banner = { text: scene.view.banner.text, t0: 0 };
  }
  view.floats = (scene.view.floats || []).map((f) => ({ ...f, t0: f.t0 }));
  // Freeze time at a lively moment so highlights and smoke are visible.
  const frozen = 1000;
  view.time = frozen;
  view.floats = view.floats.map((f) => ({ ...f, t0: frozen + f.t0 }));
  if (view.banner) view.banner.t0 = frozen - 300;
  if (world.screen === 'title') drawTitle(ctx, world, view);
  else if (world.screen === 'win' || world.screen === 'lose') drawEnd(ctx, world, view);
  else drawBattle(ctx, world, view);
  window.__ronin = { world, view };
} else {
  attachInput(canvas, { onClick, onMove, onKey });
  window.__ronin = { get world() { return world; }, view };
  requestAnimationFrame(frame);
}
