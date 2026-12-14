// All drawing: the moonlit sky, the tiled board with its terrain, unit
// silhouettes distinct per class, highlights, the side panel (unit card,
// damage preview, turn order, log, buttons), and every screen — title,
// draft, win, lose, help. Text is plain ASCII; icons are drawn shapes.

import { BOARD, DIFFICULTIES, PALETTE as P, PANEL, TERRAIN, VIEW } from './config.js';
import { key, tileCenter } from './board.js';
import { allUnits, living } from './world.js';

export const LAYOUT = {
  endTurn: { x: PANEL.x + 16, y: 612, w: 160, h: 44 },
  wait: { x: PANEL.x + 188, y: 612, w: 80, h: 44 },
  undo: { x: PANEL.x + 280, y: 612, w: 72, h: 44 },
  difficultyCards: [0, 1, 2].map((i) => ({ x: 250 + i * 270, y: 470, w: 240, h: 118 })),
  draftCards: [0, 1, 2].map((i) => ({ x: 190 + i * 310, y: 270, w: 280, h: 230 })),
  again: { x: 490, y: 622, w: 300, h: 50 },
};

const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = 'system-ui, "Segoe UI", sans-serif';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'left', font = SANS, weight = '') {
  ctx.font = `${weight} ${size}px ${font}`.trim();
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

export function drawSky(ctx, time, moonX = 1080, moonY = 120, moonR = 74) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, P.skyTop);
  grad.addColorStop(0.55, P.skyMid);
  grad.addColorStop(1, P.skyLow);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Stars, fixed pattern so screenshots are deterministic.
  ctx.fillStyle = 'rgba(242,231,207,0.8)';
  for (let i = 0; i < 90; i++) {
    const sx = (i * 173 + 41) % VIEW.width;
    const sy = (i * 97 + 13) % 380;
    const tw = 0.5 + 0.5 * Math.sin(time / 900 + i);
    ctx.globalAlpha = 0.25 + 0.55 * tw;
    ctx.fillRect(sx, sy, i % 7 === 0 ? 3 : 2, i % 7 === 0 ? 3 : 2);
  }
  ctx.globalAlpha = 1;
  // The full moon with a soft halo.
  const halo = ctx.createRadialGradient(moonX, moonY, moonR * 0.6, moonX, moonY, moonR * 2.4);
  halo.addColorStop(0, 'rgba(244,234,210,0.35)');
  halo.addColorStop(1, 'rgba(244,234,210,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(moonX - moonR * 2.4, moonY - moonR * 2.4, moonR * 4.8, moonR * 4.8);
  ctx.fillStyle = P.moon;
  ctx.beginPath();
  ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = P.moonShade;
  for (const [dx, dy, r] of [[-0.3, -0.2, 0.16], [0.25, 0.3, 0.12], [0.1, -0.45, 0.09], [-0.45, 0.35, 0.1]]) {
    ctx.beginPath();
    ctx.arc(moonX + dx * moonR, moonY + dy * moonR, r * moonR, 0, Math.PI * 2);
    ctx.fill();
  }
  // Distant rooftops along the horizon.
  ctx.fillStyle = P.farRoof;
  const roofs = [[-40, 600, 300, 90], [220, 640, 260, 70], [760, 620, 320, 80], [1040, 590, 300, 100]];
  for (const [x, y, w, h] of roofs) {
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x + w * 0.18, y);
    ctx.lineTo(x + w * 0.82, y);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
    ctx.fill();
  }
}

// One unit silhouette. Class reads from the headgear and the weapon:
// ronin topknot + katana, yari tall spear, yumi great bow, kunoichi hood
// + kunai, monk shaved head + staff, ashigaru conical hat, ninja mask,
// brute broad shoulders, warlord horned helm and cape.
export function drawUnit(ctx, unit, px, py, scale = 1, time = 0) {
  const bob = Math.sin(time / 480 + unit.uid * 1.7) * 1.6;
  const s = scale * (unit.boss ? 1.38 : unit.kind === 'brute' ? 1.18 : 1);
  const body = unit.side === 'player' ? P.player : unit.boss ? P.boss : P.enemy;
  const dark = unit.side === 'player' ? P.playerDark : P.enemyDark;
  const trim = unit.side === 'player' ? P.playerTrim : P.enemyTrim;
  const face = unit.side === 'player' ? 1 : -1;
  ctx.save();
  ctx.translate(px, py + bob);
  ctx.scale(s * face, s);
  // Ground shadow.
  ctx.fillStyle = 'rgba(8,10,28,0.45)';
  ctx.beginPath();
  ctx.ellipse(0, 30, 24, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  if (unit.boss) { // cape
    ctx.fillStyle = '#5c1626';
    ctx.beginPath();
    ctx.moveTo(-14, -22);
    ctx.lineTo(-30, 30);
    ctx.lineTo(6, 30);
    ctx.lineTo(-4, -18);
    ctx.closePath();
    ctx.fill();
  }
  // Kimono body: a tapered trapezoid with a belt.
  const shoulder = unit.kind === 'brute' || unit.boss ? 19 : 14;
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-shoulder, -14);
  ctx.lineTo(shoulder, -14);
  ctx.lineTo(shoulder + 5, 28);
  ctx.lineTo(-shoulder - 5, 28);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = dark;
  ctx.fillRect(-shoulder - 2, 4, (shoulder + 2) * 2, 6);
  ctx.strokeStyle = trim;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-8, -14);
  ctx.lineTo(2, 4);
  ctx.lineTo(10, -14);
  ctx.stroke();
  // Head.
  ctx.fillStyle = '#e8c39a';
  ctx.beginPath();
  ctx.arc(0, -24, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#241d2e';
  const kind = unit.kind;
  if (kind === 'ronin') {
    ctx.beginPath(); ctx.arc(0, -28, 10, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(-2, -42, 4, 9); // topknot
    ctx.beginPath(); ctx.arc(0, -43, 3.4, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'yari') {
    ctx.beginPath(); ctx.arc(0, -27, 10.5, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.fillRect(6, -34, 5, 16); // ponytail
  } else if (kind === 'yumi') {
    ctx.beginPath(); ctx.arc(0, -27, 10.5, Math.PI * 0.9, Math.PI * 2.1); ctx.fill();
    ctx.fillStyle = P.gold;
    ctx.beginPath(); ctx.arc(9, -32, 3, 0, Math.PI * 2); ctx.fill(); // hair pin
  } else if (kind === 'kunoichi' || kind === 'ninja') {
    ctx.fillStyle = kind === 'kunoichi' ? '#274b63' : '#1d1d2b';
    ctx.beginPath(); ctx.arc(0, -24, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e8c39a';
    ctx.fillRect(0, -28, 10, 5); // eye slit
    ctx.fillStyle = '#241d2e';
    ctx.fillRect(4, -26.5, 3, 2.4);
  } else if (kind === 'monk') {
    ctx.fillStyle = '#d9a877';
    ctx.beginPath(); ctx.arc(0, -27, 10, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillStyle = P.gold;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(-9 + i * 6, -13, 2.6, 0, Math.PI * 2); ctx.fill(); }
  } else if (kind === 'ashigaru' || kind === 'archer') {
    ctx.fillStyle = '#a8874f';
    ctx.beginPath();
    ctx.moveTo(-17, -27); ctx.lineTo(17, -27); ctx.lineTo(0, -42);
    ctx.closePath(); ctx.fill(); // conical hat
  } else if (kind === 'brute') {
    ctx.beginPath(); ctx.arc(0, -28, 10, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillStyle = P.paper;
    ctx.beginPath(); ctx.moveTo(-6, -16); ctx.lineTo(-3, -10); ctx.lineTo(-1, -16); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(6, -16); ctx.lineTo(3, -10); ctx.lineTo(1, -16); ctx.closePath(); ctx.fill();
  } else if (kind === 'warlord') {
    ctx.fillStyle = '#3a2b3f';
    ctx.beginPath(); ctx.arc(0, -26, 12, Math.PI, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = P.gold;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-9, -32); ctx.quadraticCurveTo(-24, -48, -18, -58); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(9, -32); ctx.quadraticCurveTo(24, -48, 18, -58); ctx.stroke();
    ctx.fillStyle = P.gold;
    ctx.beginPath(); ctx.arc(0, -36, 4, 0, Math.PI * 2); ctx.fill();
  }
  // Weapons, held toward the facing side.
  ctx.lineCap = 'round';
  if (kind === 'ronin') {
    ctx.strokeStyle = '#dfe6f2'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(12, 2); ctx.lineTo(34, -20); ctx.stroke();
    ctx.strokeStyle = '#241d2e'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(6, 8); ctx.lineTo(13, 1); ctx.stroke();
  } else if (kind === 'yari' || kind === 'ashigaru') {
    ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(14, 26); ctx.lineTo(20, -38); ctx.stroke();
    ctx.fillStyle = '#dfe6f2';
    ctx.beginPath(); ctx.moveTo(17, -38); ctx.lineTo(23, -38); ctx.lineTo(20, -50); ctx.closePath(); ctx.fill();
  } else if (kind === 'yumi' || kind === 'archer') {
    ctx.strokeStyle = '#a8743c'; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.arc(16, -8, 30, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(242,231,207,0.85)'; ctx.lineWidth = 1.6;
    const bx = 16 + 30 * Math.cos(1.25);
    const by = 30 * Math.sin(1.25);
    ctx.beginPath(); ctx.moveTo(bx, -8 - by); ctx.lineTo(bx, -8 + by); ctx.stroke();
  } else if (kind === 'kunoichi' || kind === 'ninja') {
    ctx.fillStyle = '#dfe6f2';
    ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(28, -6); ctx.lineTo(14, 8); ctx.closePath(); ctx.fill();
  } else if (kind === 'monk') {
    ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(15, 28); ctx.lineTo(15, -34); ctx.stroke();
    ctx.strokeStyle = P.gold; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(15, -40, 6, 0, Math.PI * 2); ctx.stroke();
  } else if (kind === 'brute') {
    ctx.strokeStyle = '#5c4630'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(16, 6); ctx.lineTo(30, -22); ctx.stroke(); // club
  } else if (kind === 'warlord') {
    ctx.strokeStyle = '#dfe6f2'; ctx.lineWidth = 4.4;
    ctx.beginPath(); ctx.moveTo(14, 4); ctx.lineTo(42, -26); ctx.stroke();
    ctx.strokeStyle = P.gold; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(8, 10); ctx.lineTo(15, 3); ctx.stroke();
  }
  ctx.restore();
}

function drawHpBar(ctx, unit, px, py) {
  const w = unit.boss ? 64 : 52;
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = 'rgba(10,12,32,0.78)';
  rr(ctx, px - w / 2 - 1, py - 1, w + 2, 9, 3);
  ctx.fill();
  ctx.fillStyle = frac > 0.5 ? P.good : frac > 0.25 ? P.gold : P.bad;
  if (frac > 0) {
    rr(ctx, px - w / 2, py, w * frac, 7, 3);
    ctx.fill();
  }
  text(ctx, `${unit.hp}`, px, py + 3.5, 9, '#10142e', 'center', SANS, 'bold');
}

function drawTile(ctx, world, x, y, time) {
  const px = BOARD.x + x * BOARD.tile;
  const py = BOARD.y + y * BOARD.tile;
  const t = world.battle.map[y][x];
  ctx.fillStyle = (x + y) % 2 === 0 ? P.tileA : P.tileB;
  ctx.fillRect(px, py, BOARD.tile, BOARD.tile);
  // Tile rows: curved roof-tile stripes.
  ctx.strokeStyle = 'rgba(20,26,58,0.55)';
  ctx.lineWidth = 2;
  for (let i = 1; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(px + 3, py + i * 21);
    ctx.quadraticCurveTo(px + BOARD.tile / 2, py + i * 21 + 6, px + BOARD.tile - 3, py + i * 21);
    ctx.stroke();
  }
  ctx.strokeStyle = P.tileEdge;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(px + 0.75, py + 0.75, BOARD.tile - 1.5, BOARD.tile - 1.5);
  const cx = px + BOARD.tile / 2;
  const cy = py + BOARD.tile / 2;
  if (t === 'R') {
    ctx.fillStyle = P.ridge;
    rr(ctx, px + 6, cy - 9, BOARD.tile - 12, 18, 8);
    ctx.fill();
    ctx.fillStyle = P.ridgeTop;
    rr(ctx, px + 6, cy - 9, BOARD.tile - 12, 7, 4);
    ctx.fill();
    text(ctx, '+2 DEF', cx, cy + 24, 11, P.ridgeTop, 'center', SANS, 'bold');
  } else if (t === '#') {
    ctx.fillStyle = P.chimney;
    rr(ctx, px + 16, py + 10, BOARD.tile - 32, BOARD.tile - 20, 4);
    ctx.fill();
    ctx.fillStyle = P.chimneyTop;
    rr(ctx, px + 11, py + 5, BOARD.tile - 22, 15, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(30,18,16,0.65)';
    rr(ctx, px + 24, py + 9, BOARD.tile - 48, 8, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(60,30,24,0.6)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(px + 16, py + 34 + i * 14);
      ctx.lineTo(px + BOARD.tile - 16, py + 34 + i * 14);
      ctx.stroke();
    }
    // Drifting smoke.
    ctx.fillStyle = 'rgba(220,224,240,0.35)';
    for (let i = 0; i < 3; i++) {
      const drift = ((time / 1400 + i * 0.33 + x * 0.17) % 1);
      ctx.beginPath();
      ctx.arc(cx + drift * 16, py + 2 - drift * 22, 5 + drift * 8, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (t === '~') {
    ctx.fillStyle = P.wet;
    rr(ctx, px + 5, py + 8, BOARD.tile - 10, BOARD.tile - 16, 12);
    ctx.fill();
    ctx.strokeStyle = P.wetShine;
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 2; i++) {
      const wy = py + 26 + i * 26 + Math.sin(time / 700 + x + y) * 2;
      ctx.beginPath();
      ctx.moveTo(px + 16, wy);
      ctx.quadraticCurveTo(cx, wy - 6, px + BOARD.tile - 16, wy);
      ctx.stroke();
    }
    text(ctx, 'WET', cx, py + BOARD.tile - 11, 10, P.wetShine, 'center', SANS, 'bold');
  } else if (t === 'S') {
    ctx.strokeStyle = P.shrine;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(px + 18, py + BOARD.tile - 14);
    ctx.lineTo(px + 18, py + 26);
    ctx.moveTo(px + BOARD.tile - 18, py + BOARD.tile - 14);
    ctx.lineTo(px + BOARD.tile - 18, py + 26);
    ctx.stroke();
    ctx.fillStyle = P.shrine;
    rr(ctx, px + 8, py + 14, BOARD.tile - 16, 9, 4);
    ctx.fill();
    rr(ctx, px + 14, py + 30, BOARD.tile - 28, 7, 3);
    ctx.fill();
    text(ctx, 'MEND', cx, py + BOARD.tile - 10, 10, '#ff9a86', 'center', SANS, 'bold');
  } else if (t === 'B') {
    ctx.strokeStyle = '#6b543a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - 16, py + BOARD.tile - 8);
    ctx.lineTo(cx - 16, py + 8);
    ctx.stroke();
    ctx.fillStyle = P.banner;
    const wave = Math.sin(time / 420 + x) * 3;
    ctx.beginPath();
    ctx.moveTo(cx - 16, py + 10);
    ctx.quadraticCurveTo(cx + 8, py + 14 + wave, cx + 26, py + 20 + wave);
    ctx.quadraticCurveTo(cx + 8, py + 34 + wave, cx - 16, py + 38);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = P.ink;
    ctx.beginPath();
    ctx.arc(cx + 2, py + 24 + wave * 0.6, 6, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, '+2 ATK', cx + 6, py + BOARD.tile - 11, 11, P.banner, 'center', SANS, 'bold');
  }
}

function drawButton(ctx, rect, label, enabled, accent) {
  ctx.fillStyle = enabled ? (accent ? P.shrine : '#2c3568') : 'rgba(40,46,84,0.6)';
  rr(ctx, rect.x, rect.y, rect.w, rect.h, 9);
  ctx.fill();
  ctx.strokeStyle = enabled ? (accent ? '#ff9a86' : P.panelEdge) : 'rgba(74,84,140,0.5)';
  ctx.lineWidth = 2;
  rr(ctx, rect.x, rect.y, rect.w, rect.h, 9);
  ctx.stroke();
  text(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1, 17,
    enabled ? P.paper : P.dim, 'center', SANS, 'bold');
}

function drawPanel(ctx, world, view) {
  const x = PANEL.x;
  ctx.fillStyle = P.panelBg;
  rr(ctx, x, 76, PANEL.width, 596, 12);
  ctx.fill();
  ctx.strokeStyle = P.panelEdge;
  ctx.lineWidth = 2;
  rr(ctx, x, 76, PANEL.width, 596, 12);
  ctx.stroke();
  const ix = x + 16;
  const iw = PANEL.width - 32;
  text(ctx, world.battle.name, ix, 96, 19, P.paper, 'left', SERIF, 'bold');
  const phaseText = world.phase === 'player' ? 'YOUR PHASE' : 'ENEMY PHASE';
  text(ctx, `Turn ${world.turn}   ·   ${phaseText}   ·   Foes left ${living(world, 'enemy').length}`,
    ix, 120, 14, world.phase === 'player' ? P.good : P.bad, 'left', SANS, 'bold');

  // Unit card: the selected retainer, else whoever is hovered.
  const focus = view.focusUnit;
  let cy = 136;
  ctx.fillStyle = 'rgba(52,62,112,0.55)';
  rr(ctx, ix, cy, iw, 108, 9);
  ctx.fill();
  if (focus) {
    const swatch = focus.side === 'player' ? P.player : P.enemy;
    ctx.fillStyle = swatch;
    rr(ctx, ix + 10, cy + 10, 14, 14, 4);
    ctx.fill();
    text(ctx, `${focus.name} — ${focus.title}`, ix + 32, cy + 18, 17, P.paper, 'left', SANS, 'bold');
    const hpFrac = Math.max(0, focus.hp / focus.maxHp);
    ctx.fillStyle = 'rgba(10,12,32,0.8)';
    rr(ctx, ix + 10, cy + 34, iw - 20, 13, 5);
    ctx.fill();
    ctx.fillStyle = hpFrac > 0.5 ? P.good : hpFrac > 0.25 ? P.gold : P.bad;
    if (hpFrac > 0) { rr(ctx, ix + 10, cy + 34, (iw - 20) * hpFrac, 13, 5); ctx.fill(); }
    text(ctx, `HP ${focus.hp} / ${focus.maxHp}`, ix + iw / 2, cy + 41, 12, '#10142e', 'center', SANS, 'bold');
    text(ctx, `ATK ${focus.atk}   DEF ${focus.def}   MOV ${focus.mov}   RNG ${focus.range[0]}-${focus.range[1]}   CRIT ${focus.crit}%`,
      ix + 10, cy + 62, 14.5, P.paperDim, 'left', SANS, 'bold');
    wrapText(ctx, focus.ability, ix + 10, cy + 82, iw - 20, 13.5, P.dim, 2);
    if (focus.side === 'player' && focus.hp > 0) {
      const state = focus.acted ? 'Done for this turn' : focus.moved ? 'Moved — strike, mend, or Wait' : 'Ready';
      text(ctx, state, ix + iw - 10, cy + 18, 12.5, focus.acted ? P.dim : P.good, 'right', SANS, 'bold');
    }
  } else {
    text(ctx, 'Select a retainer', ix + 10, cy + 24, 16, P.paper, 'left', SANS, 'bold');
    wrapText(ctx, 'Blue tiles are where they can move. Red rings are foes they can strike. Hover a foe to preview damage before you commit.',
      ix + 10, cy + 52, iw - 20, 13.5, P.dim, 3);
  }
  cy += 116;

  // Damage preview, or the hovered tile's terrain.
  ctx.fillStyle = 'rgba(52,62,112,0.55)';
  rr(ctx, ix, cy, iw, 78, 9);
  ctx.fill();
  if (view.preview && view.previewTarget) {
    const pv = view.preview;
    const sel = view.selectedUnit;
    text(ctx, `STRIKE PREVIEW`, ix + 10, cy + 16, 12, P.gold, 'left', SANS, 'bold');
    text(ctx, `${sel.name} -> ${view.previewTarget.name}`, ix + iw - 10, cy + 16, 13, P.paper, 'right', SANS, 'bold');
    text(ctx, `Hit ${pv.hit}%   Damage ${pv.dmgLo}-${pv.dmgHi}   Crit ${pv.crit}% (${pv.critDmg})`,
      ix + 10, cy + 40, 15, P.paper, 'left', SANS, 'bold');
    let line2 = pv.lethal ? 'This can finish them.' : pv.cover ? 'Cover! Chimney blocks the line (-20 hit).' : 'No counter from this range.';
    if (pv.counter) {
      line2 = `Counter: hit ${pv.counter.hit}%, damage ${pv.counter.dmgLo}-${pv.counter.dmgHi}${pv.counter.lethal ? ' — LETHAL RISK' : ''}`;
    }
    text(ctx, line2, ix + 10, cy + 64, 13.5, pv.counter && pv.counter.lethal ? P.bad : P.dim, 'left');
  } else if (view.hoverTile) {
    const info = TERRAIN[world.battle.map[view.hoverTile.y][view.hoverTile.x]];
    text(ctx, info.name.toUpperCase(), ix + 10, cy + 16, 12, P.gold, 'left', SANS, 'bold');
    wrapText(ctx, info.blurb, ix + 10, cy + 42, iw - 20, 13.5, P.paperDim, 2);
  } else {
    text(ctx, 'TERRAIN', ix + 10, cy + 16, 12, P.gold, 'left', SANS, 'bold');
    wrapText(ctx, 'Ridge +2 DEF · chimney cover · wet tiles slow · shrine mends · banner +2 ATK.',
      ix + 10, cy + 42, iw - 20, 13.5, P.paperDim, 2);
  }
  cy += 88;

  // Turn order: retainers first, then foes; done units dim with a tick.
  text(ctx, 'TURN ORDER', ix, cy + 8, 12, P.gold, 'left', SANS, 'bold');
  cy += 20;
  const order = [...world.party, ...world.foes];
  const rows = Math.min(order.length, 12);
  for (let i = 0; i < rows; i++) {
    const u = order[i];
    const ry = cy + i * 15;
    if (view.selectedUnit && u.uid === view.selectedUnit.uid) {
      ctx.fillStyle = 'rgba(90,170,255,0.22)';
      rr(ctx, ix - 4, ry - 8, iw + 8, 16, 4);
      ctx.fill();
    }
    ctx.fillStyle = u.hp <= 0 ? '#565d80' : u.side === 'player' ? P.player : P.enemy;
    ctx.beginPath();
    ctx.arc(ix + 6, ry, 5, 0, Math.PI * 2);
    ctx.fill();
    const label = u.side === 'player' ? `${u.name} (${u.title.split(' ').pop()})` : u.title;
    text(ctx, label, ix + 18, ry, 13, u.hp <= 0 ? '#565d80' : P.paperDim, 'left');
    text(ctx, u.hp <= 0 ? 'fallen' : `HP ${u.hp}`, ix + iw - 64, ry, 12.5, u.hp <= 0 ? '#565d80' : P.dim, 'right');
    const mark = u.hp <= 0 ? 'x' : u.acted ? 'done' : 'ready';
    text(ctx, mark, ix + iw, ry, 12.5, u.acted || u.hp <= 0 ? '#565d80' : P.good, 'right', SANS, 'bold');
  }
  cy += rows * 15 + 6;

  // Last three log lines.
  ctx.strokeStyle = 'rgba(74,84,140,0.6)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(ix, cy);
  ctx.lineTo(ix + iw, cy);
  ctx.stroke();
  const lines = world.log.slice(-3);
  lines.forEach((line, i) => {
    text(ctx, line.length > 52 ? `${line.slice(0, 51)}...` : line, ix, cy + 14 + i * 17, 12.5, P.dim, 'left');
  });

  drawButton(ctx, LAYOUT.endTurn, 'END TURN', world.phase === 'player' && !view.busy, true);
  drawButton(ctx, LAYOUT.wait, 'Wait', !!view.selectedUnit && !view.selectedUnit.acted && !view.busy, false);
  drawButton(ctx, LAYOUT.undo, 'Undo', !!world.undoFrom && !view.busy, false);
}

function wrapText(ctx, str, x, y, maxWidth, size, color, maxLines) {
  ctx.font = `${size}px ${SANS}`;
  const words = str.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else line = trial;
  }
  if (line) lines.push(line);
  lines.slice(0, maxLines).forEach((l, i) => {
    text(ctx, l, x, y + i * (size + 4), size, color, 'left');
  });
  return Math.min(lines.length, maxLines);
}

function drawTopBar(ctx, world) {
  ctx.fillStyle = 'rgba(14,18,42,0.92)';
  ctx.fillRect(0, 0, VIEW.width, 64);
  ctx.strokeStyle = P.panelEdge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 64);
  ctx.lineTo(VIEW.width, 64);
  ctx.stroke();
  text(ctx, 'ROOFTOP RONIN', 24, 33, 24, P.paper, 'left', SERIF, 'bold');
  text(ctx, `Battle ${world.battleIndex + 1} of 5`, 330, 33, 16, P.gold, 'left', SANS, 'bold');
  // Battle progress pips.
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i < world.battleIndex ? P.good : i === world.battleIndex ? P.gold : '#3a4270';
    ctx.beginPath();
    ctx.arc(478 + i * 26, 33, 8, 0, Math.PI * 2);
    ctx.fill();
  }
  text(ctx, `Kills ${world.stats.kills}   Turns ${world.stats.turns}`, 640, 33, 15, P.paperDim, 'left', SANS, 'bold');
  text(ctx, `${world.difficulty.name}   ·   ${world.muted ? 'Muted (M)' : 'Sound on (M)'}   ·   Help (H)`,
    VIEW.width - 24, 33, 14, P.dim, 'right');
}

function drawBossBar(ctx, world) {
  const boss = world.foes.find((u) => u.boss && u.hp > 0);
  if (!boss) return;
  const x = BOARD.x + 90;
  const w = BOARD.cols * BOARD.tile - 180;
  ctx.fillStyle = 'rgba(14,18,42,0.88)';
  rr(ctx, x - 12, BOARD.y - 6, w + 24, 34, 9);
  ctx.fill();
  text(ctx, boss.enraged ? 'WARLORD KAGETSU — ENRAGED' : 'WARLORD KAGETSU', x, BOARD.y + 5, 14, '#ffb3a0', 'left', SANS, 'bold');
  ctx.fillStyle = 'rgba(10,12,32,0.85)';
  rr(ctx, x, BOARD.y + 14, w, 9, 4);
  ctx.fill();
  ctx.fillStyle = P.shrine;
  rr(ctx, x, BOARD.y + 14, w * Math.max(0, boss.hp / boss.maxHp), 9, 4);
  ctx.fill();
  text(ctx, `${boss.hp} / ${boss.maxHp}`, x + w, BOARD.y + 5, 13, P.paper, 'right', SANS, 'bold');
}

export function drawBattle(ctx, world, view) {
  drawSky(ctx, view.time, 1150, 86, 52);
  drawTopBar(ctx, world);
  ctx.save();
  if (view.shake > 0) {
    ctx.translate((Math.random() - 0.5) * view.shake, (Math.random() - 0.5) * view.shake);
  }
  // Board frame.
  ctx.fillStyle = '#1a2048';
  rr(ctx, BOARD.x - 8, BOARD.y - 8, BOARD.cols * BOARD.tile + 16, BOARD.rows * BOARD.tile + 16, 12);
  ctx.fill();
  for (let y = 0; y < BOARD.rows; y++) {
    for (let x = 0; x < BOARD.cols; x++) drawTile(ctx, world, x, y, view.time);
  }
  // Move highlights.
  if (view.reachable) {
    for (const node of view.reachable.values()) {
      if (view.selectedUnit && node.x === view.selectedUnit.x && node.y === view.selectedUnit.y) continue;
      const px = BOARD.x + node.x * BOARD.tile;
      const py = BOARD.y + node.y * BOARD.tile;
      ctx.fillStyle = P.moveBlue;
      rr(ctx, px + 4, py + 4, BOARD.tile - 8, BOARD.tile - 8, 9);
      ctx.fill();
      ctx.strokeStyle = P.moveEdge;
      ctx.lineWidth = 2;
      rr(ctx, px + 4, py + 4, BOARD.tile - 8, BOARD.tile - 8, 9);
      ctx.stroke();
    }
  }
  // Attack / heal target rings.
  for (const target of view.attackTargets || []) {
    const { px, py } = tileCenter(target.x, target.y);
    ctx.strokeStyle = '#ff5a40';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(px, py + 2, 34 + Math.sin(view.time / 220) * 2.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = P.attackRed;
    ctx.beginPath();
    ctx.arc(px, py + 2, 34, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const target of view.healTargets || []) {
    const { px, py } = tileCenter(target.x, target.y);
    ctx.strokeStyle = '#6ee6a0';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(px, py + 2, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = P.healGreen;
    ctx.beginPath();
    ctx.arc(px, py + 2, 34, 0, Math.PI * 2);
    ctx.fill();
  }
  if (view.hoverTile) {
    const px = BOARD.x + view.hoverTile.x * BOARD.tile;
    const py = BOARD.y + view.hoverTile.y * BOARD.tile;
    ctx.strokeStyle = 'rgba(242,231,207,0.85)';
    ctx.lineWidth = 2.5;
    rr(ctx, px + 2, py + 2, BOARD.tile - 4, BOARD.tile - 4, 8);
    ctx.stroke();
  }
  // Units, back row first so front rows overlap naturally.
  const units = allUnits(world).filter((u) => u.hp > 0)
    .sort((a, b) => a.y - b.y);
  for (const unit of units) {
    const pos = view.displayPos.get(unit.uid) || tileCenter(unit.x, unit.y);
    if (view.selectedUnit && unit.uid === view.selectedUnit.uid) {
      ctx.strokeStyle = P.gold;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(pos.px, pos.py + 30, 32, 11, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.save();
    if (unit.side === 'player' && unit.acted && world.phase === 'player') ctx.globalAlpha = 0.55;
    drawUnit(ctx, unit, pos.px, pos.py - 2, 0.92, view.time);
    ctx.restore();
    drawHpBar(ctx, unit, pos.px, pos.py + 34);
    if (unit.side === 'player') {
      text(ctx, unit.name, pos.px, pos.py - 56, 13, P.paper, 'center', SANS, 'bold');
    }
  }
  ctx.restore();
  drawBossBar(ctx, world);
  drawPanel(ctx, world, view);
  // Hint strip under the board.
  text(ctx, 'Click a retainer, then a blue tile to move. Click a red-ringed foe to strike, a green-ringed ally to mend. Enter = end turn · Tab = next ready · Esc = pause',
    BOARD.x, 700, 13.5, P.dim, 'left');
  // Floating combat text.
  for (const f of view.floats) {
    const age = (view.time - f.t0) / 1150;
    if (age < 0 || age > 1) continue;
    ctx.save();
    ctx.globalAlpha = 1 - age * age;
    text(ctx, f.text, f.px, f.py - age * 46, f.size || 21, f.color, 'center', SANS, 'bold');
    ctx.restore();
  }
  // Centre banner (phase changes, boss surges).
  if (view.banner) {
    const age = (view.time - view.banner.t0) / 1600;
    if (age >= 0 && age <= 1) {
      ctx.save();
      ctx.globalAlpha = age < 0.15 ? age / 0.15 : age > 0.75 ? (1 - age) / 0.25 : 1;
      const bw = 400;
      const bx = BOARD.x + 36;
      ctx.fillStyle = 'rgba(14,18,42,0.88)';
      rr(ctx, bx, 322, bw, 50, 12);
      ctx.fill();
      ctx.strokeStyle = P.gold;
      ctx.lineWidth = 2.5;
      rr(ctx, bx, 322, bw, 50, 12);
      ctx.stroke();
      text(ctx, view.banner.text, bx + bw / 2, 348, 25, P.paper, 'center', SERIF, 'bold');
      ctx.restore();
    }
  }
}

export function drawTitle(ctx, world, view) {
  drawSky(ctx, view.time, 1020, 150, 108);
  // Layered rooftops the warband stands on.
  const ridge = (y, color, amp) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, VIEW.height);
    ctx.lineTo(0, y + amp);
    for (let x = 0; x <= VIEW.width; x += 160) {
      ctx.lineTo(x + 80, y);
      ctx.lineTo(x + 160, y + amp);
    }
    ctx.lineTo(VIEW.width, VIEW.height);
    ctx.closePath();
    ctx.fill();
  };
  ridge(560, P.farRoof, 46);
  ridge(630, P.nearRoof, 40);
  ctx.fillStyle = 'rgba(10,13,34,0.45)';
  ctx.fillRect(0, 0, VIEW.width, 470);
  text(ctx, 'ROOFTOP', VIEW.width / 2, 128, 92, P.paper, 'center', SERIF, 'bold');
  text(ctx, 'R O N I N', VIEW.width / 2, 212, 92, P.gold, 'center', SERIF, 'bold');
  ctx.strokeStyle = P.shrine;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(VIEW.width / 2 - 300, 262);
  ctx.lineTo(VIEW.width / 2 + 300, 262);
  ctx.stroke();
  text(ctx, 'Turn-based tactics across the moonlit rooftops', VIEW.width / 2, 296, 24, P.paperDim, 'center', SERIF);
  text(ctx, 'Five retainers. Five battles. One warlord waiting on the keep roof.',
    VIEW.width / 2, 332, 18, P.dim, 'center');
  text(ctx, 'Choose your night — keys 1, 2, 3 or click:', VIEW.width / 2, 436, 17, P.paper, 'center', SANS, 'bold');
  DIFFICULTIES.forEach((d, i) => {
    const card = LAYOUT.difficultyCards[i];
    const chosen = world.difficulty.id === d.id;
    ctx.fillStyle = chosen ? 'rgba(120,52,40,0.92)' : 'rgba(24,30,64,0.92)';
    rr(ctx, card.x, card.y, card.w, card.h, 12);
    ctx.fill();
    ctx.strokeStyle = chosen ? P.gold : P.panelEdge;
    ctx.lineWidth = chosen ? 3.5 : 2;
    rr(ctx, card.x, card.y, card.w, card.h, 12);
    ctx.stroke();
    text(ctx, `${i + 1}  ${d.name.toUpperCase()}`, card.x + card.w / 2, card.y + 34, 26, P.paper, 'center', SERIF, 'bold');
    wrapTextCentered(ctx, d.blurb, card.x + card.w / 2, card.y + 68, card.w - 32, 14.5, P.paperDim);
  });
  // The warband silhouetted on the near ridge.
  const lineup = world.party;
  lineup.forEach((u, i) => {
    drawUnit(ctx, u, 330 + i * 155, 648 - (i % 2) * 14, 1.05, view.time + i * 300);
  });
  text(ctx, 'Mouse: select, move, strike   ·   Enter: end turn   ·   Tab: next ready   ·   M: mute   ·   H: help',
    VIEW.width / 2, 706, 14, P.dim, 'center');
}

function wrapTextCentered(ctx, str, cx, y, maxWidth, size, color) {
  ctx.font = `${size}px ${SANS}`;
  const words = str.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else line = trial;
  }
  if (line) lines.push(line);
  lines.forEach((l, i) => text(ctx, l, cx, y + i * (size + 5), size, color, 'center'));
}

export function drawDraft(ctx, world, view) {
  drawBattle(ctx, world, { ...view, reachable: null, attackTargets: [], healTargets: [], preview: null });
  ctx.fillStyle = 'rgba(8,10,28,0.78)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  text(ctx, `BATTLE ${world.battleIndex + 1} WON`, VIEW.width / 2, 150, 52, P.paper, 'center', SERIF, 'bold');
  text(ctx, 'The warband mends its wounds. Draft one upgrade for the road ahead (keys 1-3):',
    VIEW.width / 2, 202, 19, P.paperDim, 'center');
  world.draftChoices.forEach((upgrade, i) => {
    const card = LAYOUT.draftCards[i];
    ctx.fillStyle = 'rgba(28,34,72,0.97)';
    rr(ctx, card.x, card.y, card.w, card.h, 14);
    ctx.fill();
    ctx.strokeStyle = P.gold;
    ctx.lineWidth = 2.5;
    rr(ctx, card.x, card.y, card.w, card.h, 14);
    ctx.stroke();
    // A simple drawn emblem per card slot: blade, shield, sandal.
    drawEmblem(ctx, i, card.x + card.w / 2, card.y + 58);
    text(ctx, `${i + 1}  ${upgrade.name.toUpperCase()}`, card.x + card.w / 2, card.y + 122, 21, P.paper, 'center', SERIF, 'bold');
    wrapTextCentered(ctx, upgrade.text, card.x + card.w / 2, card.y + 156, card.w - 44, 16, P.paperDim);
  });
  const partyLine = world.party.map((u) => `${u.name} ${u.hp}/${u.maxHp}`).join('    ');
  text(ctx, partyLine, VIEW.width / 2, 556, 16, P.dim, 'center', SANS, 'bold');
}

function drawEmblem(ctx, slot, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);
  if (slot === 0) { // crossed blades
    ctx.strokeStyle = '#dfe6f2';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-26, 22); ctx.lineTo(26, -26); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(26, 22); ctx.lineTo(-26, -26); ctx.stroke();
    ctx.strokeStyle = P.gold;
    ctx.beginPath(); ctx.moveTo(-30, 28); ctx.lineTo(-20, 18); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(30, 28); ctx.lineTo(20, 18); ctx.stroke();
  } else if (slot === 1) { // shield
    ctx.fillStyle = P.player;
    ctx.beginPath();
    ctx.moveTo(0, -30);
    ctx.lineTo(26, -18);
    ctx.lineTo(26, 8);
    ctx.quadraticCurveTo(26, 28, 0, 36);
    ctx.quadraticCurveTo(-26, 28, -26, 8);
    ctx.lineTo(-26, -18);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = P.gold;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = P.gold;
    ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill();
  } else { // rising sun over a ridge
    ctx.fillStyle = P.gold;
    ctx.beginPath(); ctx.arc(0, 6, 20, Math.PI, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = P.paper;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-34, 22); ctx.lineTo(-12, 8); ctx.lineTo(10, 22); ctx.lineTo(34, 8);
    ctx.stroke();
  }
  ctx.restore();
}

function drawStar(ctx, cx, cy, r, filled) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? r : r * 0.45;
    const px = cx + Math.cos(angle) * rad;
    const py = cy + Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  if (filled) {
    ctx.fillStyle = P.gold;
    ctx.fill();
  }
  ctx.strokeStyle = P.gold;
  ctx.lineWidth = 2.5;
  ctx.stroke();
}

export function drawEnd(ctx, world, view) {
  const won = world.screen === 'win';
  drawSky(ctx, view.time, 1080, 130, won ? 92 : 76);
  ctx.fillStyle = 'rgba(10,13,34,0.45)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  text(ctx, won ? 'THE KEEP ROOF IS YOURS' : 'THE ROOFS ARE LOST', VIEW.width / 2, 76, 52,
    won ? P.paper : '#ffb3a0', 'center', SERIF, 'bold');
  text(ctx, won
    ? 'Kagetsu falls beneath the full moon. The city sleeps safe tonight.'
    : 'Your retainers scatter across the tiles. The night belongs to Kagetsu.',
  VIEW.width / 2, 118, 19, P.paperDim, 'center', SERIF);
  if (won) {
    const stars = world.result ? world.result.stars : 1;
    for (let i = 0; i < 3; i++) drawStar(ctx, VIEW.width / 2 - 70 + i * 70, 168, 28, i < stars);
  }
  // Stats table.
  const sx = VIEW.width / 2 - 300;
  const rows = [
    ['Battles won', `${world.stats.battlesWon} of 5`],
    ['Foes felled', `${world.stats.kills}`],
    ['Turns taken', `${world.stats.turns}`],
    ['Damage dealt', `${world.stats.damage}`],
    ['Critical strikes', `${world.stats.crits}`],
    ['Wounds mended', `${world.stats.heals}`],
    ['Retainers fallen', `${world.stats.falls}`],
    ['Upgrades drafted', `${world.upgradesTaken.length} (${world.upgradesTaken.join(', ') || 'none'})`],
  ];
  ctx.fillStyle = 'rgba(20,26,56,0.92)';
  rr(ctx, sx, 208, 600, rows.length * 30 + 20, 12);
  ctx.fill();
  ctx.strokeStyle = P.panelEdge;
  ctx.lineWidth = 2;
  rr(ctx, sx, 208, 600, rows.length * 30 + 20, 12);
  ctx.stroke();
  rows.forEach(([label, value], i) => {
    const ry = 233 + i * 30;
    text(ctx, label, sx + 28, ry, 16, P.dim, 'left');
    const shown = value.length > 44 ? `${value.slice(0, 43)}...` : value;
    text(ctx, shown, sx + 572, ry, 15.5, P.paper, 'right', SANS, 'bold');
  });
  // The warband, standing or fallen.
  world.party.forEach((u, i) => {
    ctx.save();
    if (u.hp <= 0) ctx.globalAlpha = 0.35;
    drawUnit(ctx, u, 360 + i * 140, 536, 0.9, view.time + i * 250);
    ctx.restore();
    text(ctx, `${u.name} ${Math.max(0, u.hp)}/${u.maxHp}`, 360 + i * 140, 584, 13,
      u.hp > 0 ? P.paperDim : '#565d80', 'center', SANS, 'bold');
  });
  drawButton(ctx, LAYOUT.again, won ? 'PLAY AGAIN  (R)' : 'TRY THE NIGHT AGAIN  (R)', true, true);
}

export function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(8,10,28,0.82)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const x = 290;
  const y = 96;
  const w = 700;
  ctx.fillStyle = 'rgba(22,28,60,0.98)';
  rr(ctx, x, y, w, 520, 14);
  ctx.fill();
  ctx.strokeStyle = P.gold;
  ctx.lineWidth = 2.5;
  rr(ctx, x, y, w, 520, 14);
  ctx.stroke();
  text(ctx, 'HOW TO HOLD A ROOF', VIEW.width / 2, y + 44, 32, P.paper, 'center', SERIF, 'bold');
  const lines = [
    'Each turn your five retainers act in any order, then the foes answer.',
    'Click a retainer: blue tiles show where they can move, red rings the',
    'foes they can strike from there. Hover a foe to preview hit chance,',
    'damage, crit, and the counter you would take. Click to commit.',
    '',
    'Gen the monk mends allies within 2 tiles (green rings) instead of',
    'striking, and neighbours of his gain +1 defence.',
    '',
    'Terrain matters: ridge beams +2 DEF and +10 hit, chimneys block and',
    'give cover (-20 to be hit), wet tiles cost 2 to cross and -10 hit,',
    'shrine tiles mend 4 HP each phase, war banners grant +2 ATK.',
    '',
    'Win all five battles; draft one warband upgrade between each.',
    'Keys: Enter end turn, Tab next ready, U undo move, M mute, H help.',
    '',
    'Press H or Esc to return.',
  ];
  lines.forEach((line, i) => {
    text(ctx, line, x + 44, y + 96 + i * 27, 16.5, P.paperDim, 'left');
  });
}
