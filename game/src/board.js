// Board geometry: tiles, terrain lookups, movement reach (Dijkstra over
// terrain costs), attack rings, and the cover rule. Pure functions over a
// battle state — no drawing, no randomness.

import { BOARD, TERRAIN } from './config.js';

export const key = (x, y) => `${x},${y}`;
export const inside = (x, y) => x >= 0 && y >= 0 && x < BOARD.cols && y < BOARD.rows;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function terrainAt(battle, x, y) {
  if (!inside(x, y)) return '#';
  return battle.map[y][x];
}

export function terrainInfo(battle, x, y) {
  return TERRAIN[terrainAt(battle, x, y)];
}

export function unitAt(units, x, y) {
  return units.find((u) => u.hp > 0 && u.x === x && u.y === y) || null;
}

// Cover: standing beside a chimney makes you harder to hit. The attacker
// standing beside the same chimney negates it — you can see around your own.
export function hasCover(battle, defender, attacker) {
  const beside = (u) => [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .some(([dx, dy]) => terrainAt(battle, u.x + dx, u.y + dy) === '#');
  return beside(defender) && !(attacker && beside(attacker));
}

// Every tile a unit can end its move on, with the cheapest path to each.
// Allies may be passed through but not stopped on; foes block outright.
export function reachableTiles(battle, unit, units) {
  const budget = unit.mov;
  const best = new Map();
  const startKey = key(unit.x, unit.y);
  best.set(startKey, { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] });
  const queue = [best.get(startKey)];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (cur.cost > best.get(key(cur.x, cur.y)).cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inside(nx, ny)) continue;
      const step = terrainInfo(battle, nx, ny).cost;
      if (step >= 99) continue;
      const occupant = unitAt(units, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + step;
      if (cost > budget) continue;
      const k = key(nx, ny);
      if (!best.has(k) || cost < best.get(k).cost) {
        const node = { x: nx, y: ny, cost, path: [...cur.path, { x: nx, y: ny }] };
        best.set(k, node);
        queue.push(node);
      }
    }
  }
  // You cannot end a move standing on an ally.
  for (const [k, node] of [...best]) {
    const occupant = unitAt(units, node.x, node.y);
    if (occupant && occupant !== unit) best.delete(k);
  }
  return best;
}

// Tiles a unit could strike from a given square, as a set of keys.
export function attackTilesFrom(unit, x, y) {
  const out = new Set();
  const [lo, hi] = unit.range;
  for (let tx = 0; tx < BOARD.cols; tx++) {
    for (let ty = 0; ty < BOARD.rows; ty++) {
      const d = Math.abs(tx - x) + Math.abs(ty - y);
      if (d >= lo && d <= hi) out.add(key(tx, ty));
    }
  }
  return out;
}

export function inRange(unit, from, target) {
  const d = Math.abs(target.x - from.x) + Math.abs(target.y - from.y);
  return d >= unit.range[0] && d <= unit.range[1];
}

export function tileCenter(x, y) {
  return {
    px: BOARD.x + x * BOARD.tile + BOARD.tile / 2,
    py: BOARD.y + y * BOARD.tile + BOARD.tile / 2,
  };
}

export function tileAtPixel(px, py) {
  const x = Math.floor((px - BOARD.x) / BOARD.tile);
  const y = Math.floor((py - BOARD.y) / BOARD.tile);
  return inside(x, y) ? { x, y } : null;
}
