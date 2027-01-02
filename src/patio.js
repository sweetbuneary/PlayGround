// Patio de la casa: geometría, fondo pre-renderizado y ambiente animado.

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;

export function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const OUT = '#2a1c22';

function rrFill(ctx, x, y, w, h, r, fill, stroke = null, lw = 2.5) {
  rr(ctx, x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

export function computeLayout(W, H, touchLike = false) {
  const mobile = W < 760;
  const short = H < 560;
  const u = clamp(Math.min(W, H * 1.15) / 700, 0.68, 1.12);
  const wallH = short ? 88 : mobile ? 154 : Math.min(174, H * 0.235);
  const side = mobile || short ? 12 : 22;
  const bottomInset = short ? (touchLike ? 86 : 28) : mobile ? 158 : touchLike ? 148 : 34;
  const topPad = short ? 8 : 10;
  const bounds = {
    x: side,
    y: wallH + topPad,
    w: W - side * 2,
    h: Math.max(150, H - wallH - topPad - bottomInset),
  };
  bounds.right = bounds.x + bounds.w;
  bounds.bottom = bounds.y + bounds.h;

  const doorW = 90 * u;
  const doorH = Math.min(108 * u, (short ? wallH - 10 : wallH - 30));
  const door = { x: W / 2 - doorW / 2, y: wallH - 10 - doorH, w: doorW, h: doorH };
  const target = { x: W / 2, y: bounds.y + 10 * u, r: 23 * u };

  const spots = {
    crack: { x: bounds.x + Math.min(bounds.w * 0.17, 135 * u), y: bounds.y + 14 * u },
    pot: { x: bounds.x + 27 * u, y: bounds.y + bounds.h * 0.57 },
    grill: { x: bounds.right - 48 * u, y: bounds.y + bounds.h * 0.36 },
    drain: { x: bounds.right - 58 * u, y: bounds.bottom - 27 * u },
  };
  const winOffset = clamp(W * 0.27, doorW * 0.5 + 74 * u, Math.max(doorW * 0.5 + 60 * u, W / 2 - 72 * u));
  const winW = 62 * u;
  const winH = 54 * u;
  const winTop = Math.max(short ? 8 : 20, wallH - winH - 58 * u);
  const windows = [-1, 1].map((s) => ({ x: W / 2 + s * winOffset - winW / 2, y: winTop, w: winW, h: winH, side: s }));

  // luces colgantes: dos guirnaldas a los lados de la puerta
  const bulbs = [];
  const colors = ['#ffd24a', '#ff6a45', '#58d6c4', '#ffd24a', '#ff8ab0'];
  for (const s of [-1, 1]) {
    const x0 = s < 0 ? 8 : W - 8;
    const x1 = W / 2 + s * (doorW / 2 + 34 * u);
    const y0 = Math.max(16, wallH * 0.2);
    const y1 = Math.max(20, wallH * 0.34);
    const count = W < 520 ? 4 : 5;
    ctxBulbCurve(ctxDummy, x0, y0, x1, y1, (x, y, t, i) => {
      if (i > 0 && i < count) bulbs.push({ x, y: y + 5 * u, color: colors[(bulbs.length + 1) % colors.length], r: 4.4 * u });
    }, count);
  }

  return {
    W, H, u, mobile, short, touchLike, wallH, bounds, door, target, spots, windows, bulbs,
    winOffset, winW, winH, winTop, doorW, doorH,
    solids: [
      { x: spots.pot.x + 22 * u, y: spots.pot.y, r: 21 * u },
      { x: spots.grill.x + 22 * u, y: spots.grill.y, r: 25 * u },
    ],
    smoke: { x: spots.grill.x + 18 * u, y: spots.grill.y - 34 * u },
    butterflies: [
      { cx: bounds.x + bounds.w * 0.2, cy: bounds.y + bounds.h * 0.3, rx: 44 * u, ry: 26 * u, ph: 0.3, color: '#ff829f' },
      { cx: bounds.x + bounds.w * 0.84, cy: bounds.y + bounds.h * 0.68, rx: 36 * u, ry: 22 * u, ph: 2.1, color: '#ffd24a' },
    ],
    lamps: [
      { x: door.x - 22 * u, y: door.y + 28 * u },
      { x: door.x + door.w + 22 * u, y: door.y + 28 * u },
    ],
  };
}

// Curva auxiliar para guirnaldas (no necesita contexto real).
function ctxBulbCurve(_ctx, x0, y0, x1, y1, cb, count = 5) {
  const cx = (x0 + x1) / 2;
  const cy = Math.max(y0, y1) + 30;
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const mt = 1 - t;
    cb(mt * mt * x0 + 2 * mt * t * cx + t * t * x1, mt * mt * y0 + 2 * mt * t * cy + t * t * y1, t, i);
  }
}
const ctxDummy = null;

function swag(ctx, x0, y0, x1, y1, sag, lw = 2) {
  const cx = (x0 + x1) / 2;
  const cy = Math.max(y0, y1) + sag;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(cx, cy, x1, y1);
  ctx.strokeStyle = OUT; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.stroke();
}

function drawAzulejo(ctx, x, y, w, h, r, u) {
  rrFill(ctx, x, y, w, h, 4 * u, '#f4ecd9', '#2c5f86', 1.5 * u);
  const cx = x + w / 2, cy = y + h / 2;
  const s = Math.min(w, h) * 0.33;
  ctx.save();
  ctx.translate(cx, cy);
  rr(ctx, -s * 0.9, -s * 0.9, s * 1.8, s * 1.8, s * 0.18);
  ctx.strokeStyle = '#d8a53a'; ctx.lineWidth = 1.3 * u; ctx.stroke();
  for (let k = 0; k < 4; k++) {
    ctx.save();
    ctx.rotate(k * Math.PI / 2 + Math.PI / 4);
    ctx.beginPath();
    ctx.ellipse(0, -s * 0.48, s * 0.26, s * 0.5, 0, 0, TAU);
    ctx.fillStyle = k % 2 ? '#3b82b0' : '#2c5f86'; ctx.fill();
    ctx.restore();
  }
  ctx.beginPath(); ctx.arc(0, 0, s * 0.3, 0, TAU);
  ctx.fillStyle = '#f4c44c'; ctx.fill(); ctx.strokeStyle = '#2c5f86'; ctx.lineWidth = 1.2 * u; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, s * 0.1, 0, TAU); ctx.fillStyle = '#fff7e6'; ctx.fill();
  ctx.restore();
}

function drawFlower(ctx, x, y, r, petal, center = '#ffd24a') {
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * TAU;
    ctx.beginPath();
    ctx.ellipse(x + Math.cos(a) * r * 0.72, y + Math.sin(a) * r * 0.72, r * 0.62, r * 0.44, a, 0, TAU);
    ctx.fillStyle = petal; ctx.fill();
  }
  ctx.beginPath(); ctx.arc(x, y, r * 0.38, 0, TAU); ctx.fillStyle = center; ctx.fill();
}

function drawLeafCluster(ctx, x, y, r, rnd, colors = ['#3f7f3c', '#4f9547', '#2f6a34', '#68a84e']) {
  for (let i = 0; i < 7; i++) {
    const a = rnd() * TAU, d = rnd() * r * 0.8;
    ctx.save();
    ctx.translate(x + Math.cos(a) * d, y + Math.sin(a) * d);
    ctx.rotate(rnd() * TAU);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * (0.35 + rnd() * 0.3), r * (0.18 + rnd() * 0.14), 0, 0, TAU);
    ctx.fillStyle = colors[(i + Math.floor(rnd() * 3)) % colors.length];
    ctx.fill();
    ctx.restore();
  }
}

function drawWall(ctx, W, H, L) {
  const rnd = rng(9127);
  const { wallH, u, door, windows, bulbs, lamps, spots } = L;
  // tejado de teja
  const roofH = Math.max(8, wallH * 0.13);
  ctx.fillStyle = '#a4442c';
  ctx.fillRect(0, 0, W, roofH + 4);
  const tw = 34 * u;
  for (let x = -tw * 0.4, i = 0; x < W + tw; x += tw, i++) {
    rr(ctx, x, 0, tw - 3 * u, roofH + 5 * u, 8 * u);
    const g = ctx.createLinearGradient(0, 0, 0, roofH + 6 * u);
    g.addColorStop(0, i % 2 ? '#d56b42' : '#c95d38');
    g.addColorStop(1, i % 2 ? '#a84027' : '#9d3b25');
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = '#7a2e1e'; ctx.lineWidth = 2 * u; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x + (tw - 3 * u) / 2, roofH + 4 * u, tw * 0.34, 3.2 * u, 0, 0, Math.PI);
    ctx.strokeStyle = 'rgba(255,210,160,.35)'; ctx.lineWidth = 2 * u; ctx.stroke();
  }
  // muro estucado
  const wallGrad = ctx.createLinearGradient(0, roofH, 0, wallH);
  wallGrad.addColorStop(0, '#d9b984');
  wallGrad.addColorStop(0.16, '#f6deae');
  wallGrad.addColorStop(0.7, '#f2d5a2');
  wallGrad.addColorStop(1, '#e6c08a');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, roofH + 2, W, wallH - roofH);
  // sombra del tejado
  const sh = ctx.createLinearGradient(0, roofH, 0, roofH + 26 * u);
  sh.addColorStop(0, 'rgba(92,45,20,.36)'); sh.addColorStop(1, 'rgba(92,45,20,0)');
  ctx.fillStyle = sh; ctx.fillRect(0, roofH + 2, W, 26 * u);
  // textura de estuco
  ctx.save();
  for (let i = 0; i < 150; i++) {
    const x = rnd() * W, y = roofH + 8 + rnd() * (wallH - roofH - 12);
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,248,225,.3)' : 'rgba(150,100,55,.1)';
    ctx.beginPath(); ctx.ellipse(x, y, 3 + rnd() * 10, 1 + rnd() * 2.5, 0, 0, TAU); ctx.fill();
  }
  ctx.restore();
  // zócalo con azulejos
  const skirtH = Math.max(8, 13 * u);
  ctx.fillStyle = '#8f5539'; ctx.fillRect(0, wallH - skirtH - 2 * u, W, 3 * u);
  ctx.fillStyle = '#e9ddc6'; ctx.fillRect(0, wallH - skirtH, W, skirtH);
  const tileW = 26 * u;
  for (let x = 0, i = 0; x < W; x += tileW, i++) {
    rr(ctx, x + 2, wallH - skirtH + 2, tileW - 4, skirtH - 4, 3 * u);
    if (i % 3 === 0) {
      ctx.fillStyle = '#3b7db0'; ctx.fill();
      ctx.beginPath(); ctx.arc(x + tileW / 2, wallH - skirtH / 2, skirtH * 0.17, 0, TAU); ctx.fillStyle = '#ffe08a'; ctx.fill();
    } else if (i % 3 === 1) {
      ctx.fillStyle = '#f7f0df'; ctx.fill();
      ctx.save(); ctx.translate(x + tileW / 2, wallH - skirtH / 2); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#d99b31'; ctx.fillRect(-skirtH * 0.16, -skirtH * 0.16, skirtH * 0.32, skirtH * 0.32); ctx.restore();
    } else {
      ctx.fillStyle = '#2e6c9d'; ctx.fill();
    }
  }
  ctx.fillStyle = 'rgba(70,35,18,.3)'; ctx.fillRect(0, wallH - 2 * u, W, 2 * u);

  // buganvilla tras la ventana izquierda
  if (L.mobile || !L.short) {
    const bx = Math.max(18, windows[0].x - 38 * u), by = roofH + 20 * u;
    ctx.save();
    for (let i = 0; i < 8; i++) {
      const px = bx + (rnd() - 0.5) * 30 * u + (i % 3) * 7 * u, py = by + i * 9 * u;
      ctx.beginPath(); ctx.ellipse(px, py, 8 * u, 4 * u, rnd() * 2, 0, TAU); ctx.fillStyle = i % 2 ? '#3e7f3f' : '#5b9a4a'; ctx.fill();
    }
    for (let i = 0; i < 16; i++) {
      const px = bx + (rnd() - 0.5) * 42 * u, py = by - 6 * u + rnd() * 70 * u;
      drawFlower(ctx, px, py, (3.2 + rnd() * 2.2) * u, i % 3 === 0 ? '#ff6f9b' : i % 3 === 1 ? '#e83d7e' : '#ff92b4', '#ffe37f');
    }
    ctx.restore();
  }

  // ventanas
  for (const win of windows) {
    drawWindow(ctx, win, L, rnd);
  }

  // puerta
  drawDoor(ctx, door, L);

  // lamparitas de pared
  for (const lamp of lamps) {
    ctx.save();
    ctx.strokeStyle = OUT; ctx.lineWidth = 3 * u; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(lamp.x, lamp.y - 15 * u); ctx.lineTo(lamp.x, lamp.y - 4 * u); ctx.stroke();
    rr(ctx, lamp.x - 8 * u, lamp.y - 10 * u, 16 * u, 5 * u, 2 * u); ctx.fillStyle = '#40332f'; ctx.fill();
    ctx.beginPath();
    ctx.moveTo(lamp.x - 8 * u, lamp.y - 4 * u); ctx.lineTo(lamp.x + 8 * u, lamp.y - 4 * u);
    ctx.lineTo(lamp.x + 5 * u, lamp.y + 9 * u); ctx.lineTo(lamp.x - 5 * u, lamp.y + 9 * u); ctx.closePath();
    const g = ctx.createLinearGradient(0, lamp.y - 4 * u, 0, lamp.y + 9 * u);
    g.addColorStop(0, '#fff3b0'); g.addColorStop(1, '#ffb23e');
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 2.4 * u; ctx.stroke();
    ctx.restore();
  }

  // guirnaldas
  for (const s of [-1, 1]) {
    const x0 = s < 0 ? 4 : W - 4;
    const x1 = W / 2 + s * (door.w / 2 + 42 * u);
    const y0 = Math.max(16, wallH * 0.2);
    const y1 = Math.max(20, wallH * 0.34);
    swag(ctx, x0, y0, x1, y1, 30, 2.2 * u);
  }
  for (const b of bulbs) {
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 1.1, 0, TAU); ctx.fillStyle = OUT; ctx.fill();
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.8, 0, TAU); ctx.fillStyle = b.color; ctx.fill();
    ctx.beginPath(); ctx.arc(b.x - b.r * 0.25, b.y - b.r * 0.3, b.r * 0.24, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fill();
  }

  // canalón a la derecha
  if (W > 620) {
    const px = W - 28 * u;
    rrFill(ctx, px, roofH, 10 * u, wallH - roofH - 4, 3 * u, '#c98556', OUT, 2.4 * u);
    rrFill(ctx, px - 4 * u, roofH + 26 * u, 18 * u, 7 * u, 3 * u, '#d99a68', OUT, 2 * u);
  }

  // marco de la puerta y felpudo
  const matW = door.w * 0.94, matH = Math.max(11, 17 * u), matY = L.wallH - matH * 0.42;
  rrFill(ctx, W / 2 - matW / 2, matY, matW, matH * 0.78, 4 * u, '#b8402d', OUT, 2 * u);
  ctx.save();
  ctx.beginPath(); ctx.rect(W / 2 - matW / 2 + 3, matY + 1, matW - 6, matH * 0.78 - 2); ctx.clip();
  ctx.strokeStyle = 'rgba(255,220,150,.45)'; ctx.lineWidth = 2.5 * u;
  for (let x = W / 2 - matW / 2; x < W / 2 + matW / 2; x += 10 * u) {
    ctx.beginPath(); ctx.moveTo(x, matY); ctx.lineTo(x + 8 * u, matY + matH); ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#ffe9c4';
  ctx.font = `700 ${Math.max(7, 9.5 * u)}px "Lilita One", sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('BIENVENIDOS', W / 2, matY + matH * 0.39);
}

function drawWindow(ctx, win, L, rnd) {
  const { u, wallH } = L;
  const { x, y, w, h } = win;
  // sombra
  ctx.fillStyle = 'rgba(75,40,20,.18)';
  rr(ctx, x + 5 * u, y + 6 * u, w + 10 * u, h + 16 * u, 8 * u); ctx.fill();
  // contraventanas
  const shW = 15 * u;
  for (const s of [-1, 1]) {
    const sx = s < 0 ? x - shW - 4 * u : x + w + 4 * u;
    rrFill(ctx, sx, y - 3 * u, shW, h + 6 * u, 4 * u, '#2f8785', OUT, 2.4 * u);
    ctx.strokeStyle = 'rgba(10,50,58,.5)'; ctx.lineWidth = 1.6 * u;
    for (let yy = y + 4 * u; yy < y + h; yy += 6 * u) {
      ctx.beginPath(); ctx.moveTo(sx + 3 * u, yy); ctx.lineTo(sx + shW - 3 * u, yy); ctx.stroke();
    }
  }
  // marco
  rrFill(ctx, x - 4 * u, y - 4 * u, w + 8 * u, h + 8 * u, 6 * u, '#fff1d4', OUT, 2.8 * u);
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, '#a8e5f0'); g.addColorStop(0.48, '#7cc8dc'); g.addColorStop(1, '#4a95ad');
  rr(ctx, x, y, w, h, 2.5 * u); ctx.fillStyle = g; ctx.fill();
  // reflejo
  ctx.save(); rr(ctx, x, y, w, h, 2.5 * u); ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,.32)';
  ctx.beginPath(); ctx.moveTo(x + w * 0.08, y + h); ctx.lineTo(x + w * 0.38, y); ctx.lineTo(x + w * 0.58, y); ctx.lineTo(x + w * 0.28, y + h); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x + w * 0.68, y + h); ctx.lineTo(x + w * 0.92, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w * 0.8, y + h); ctx.closePath(); ctx.fill();
  // silueta de gato en la ventana derecha
  if (win.side > 0) {
    const cx = x + w * 0.6, cy = y + h * 0.82, s = 11 * u;
    ctx.fillStyle = 'rgba(25,30,45,.82)';
    ctx.beginPath(); ctx.ellipse(cx, cy, s * 0.7, s * 0.95, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy - s * 1.05, s * 0.62, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx - s * 0.58, cy - s * 1.3); ctx.lineTo(cx - s * 0.48, cy - s * 1.86); ctx.lineTo(cx - s * 0.1, cy - s * 1.5); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx + s * 0.58, cy - s * 1.3); ctx.lineTo(cx + s * 0.48, cy - s * 1.86); ctx.lineTo(cx + s * 0.1, cy - s * 1.5); ctx.fill();
    ctx.fillStyle = '#ffd64d';
    ctx.beginPath(); ctx.ellipse(cx - s * 0.22, cy - s * 1.08, s * 0.1, s * 0.15, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + s * 0.22, cy - s * 1.08, s * 0.1, s * 0.15, 0, 0, TAU); ctx.fill();
  }
  ctx.restore();
  // cruceta
  ctx.strokeStyle = '#fff1d4'; ctx.lineWidth = 4 * u; ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + h); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, y + h * 0.48); ctx.lineTo(x + w, y + h * 0.48); ctx.stroke();
  ctx.strokeStyle = OUT; ctx.lineWidth = 1.6 * u;
  ctx.strokeRect(x, y, w, h);
  // alféizar
  rrFill(ctx, x - 8 * u, y + h + 3 * u, w + 16 * u, 7 * u, 3 * u, '#d8b184', OUT, 2.4 * u);
  // jardinera
  const bx = x - 2 * u, by = y + h + 10 * u, bw = w + 4 * u, bh = 14 * u;
  drawLeafCluster(ctx, bx + bw * 0.25, by + 1 * u, 12 * u, rnd);
  drawLeafCluster(ctx, bx + bw * 0.72, by + 1 * u, 12 * u, rnd);
  rrFill(ctx, bx, by + 4 * u, bw, bh, 4 * u, '#b95738', OUT, 2.5 * u);
  ctx.fillStyle = 'rgba(255,205,160,.35)'; ctx.fillRect(bx + 4 * u, by + 6 * u, bw - 8 * u, 2.4 * u);
  const petals = ['#ff5d7e', '#ffd24a', '#ff8c42', '#f055a0', '#fff6e8'];
  for (let i = 0; i < 7; i++) {
    drawFlower(ctx, bx + (0.08 + i * 0.14) * bw + (rnd() - 0.5) * 5 * u, by + (rnd() - 0.5) * 7 * u, (3.3 + rnd() * 1.6) * u, petals[(i + (win.side > 0 ? 1 : 0)) % petals.length]);
  }
}

function drawDoor(ctx, door, L) {
  const { u, wallH } = L;
  const { x, y, w, h } = door;
  const cx = x + w / 2;
  // sombra
  ctx.fillStyle = 'rgba(70,35,18,.22)';
  rr(ctx, x - 2 * u + 7 * u, y - 2 * u + 7 * u, w + 18 * u, h + 14 * u, 24 * u); ctx.fill();
  // marco
  rrFill(ctx, x - 9 * u, y - 9 * u, w + 18 * u, h + 19 * u, 26 * u, '#70452b', OUT, 3.2 * u);
  rrFill(ctx, x - 4 * u, y - 4 * u, w + 8 * u, h + 12 * u, 22 * u, '#f1d9ae', OUT, 2.2 * u);
  // hoja de puerta
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, '#2a9a9a'); g.addColorStop(0.48, '#1f7c85'); g.addColorStop(1, '#125563');
  rr(ctx, x, y, w, h + 6 * u, 20 * u); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 3 * u; ctx.stroke();
  // brillo superior
  ctx.save(); rr(ctx, x, y, w, h + 6 * u, 20 * u); ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,.1)';
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w * 0.62, y); ctx.lineTo(x + w * 0.25, y + h); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
  // paneles
  ctx.strokeStyle = 'rgba(9,45,58,.75)'; ctx.lineWidth = 2.4 * u;
  rr(ctx, x + 10 * u, y + 20 * u, w - 20 * u, h * 0.34, 8 * u); ctx.stroke();
  rr(ctx, x + 10 * u, y + h * 0.58, w - 20 * u, h * 0.30, 8 * u); ctx.stroke();
  ctx.strokeStyle = 'rgba(140,235,230,.26)'; ctx.lineWidth = 2 * u;
  rr(ctx, x + 12 * u, y + 22 * u, w - 24 * u, h * 0.34, 7 * u); ctx.stroke();
  rr(ctx, x + 12 * u, y + h * 0.58 + 2 * u, w - 24 * u, h * 0.30, 7 * u); ctx.stroke();
  // ventanita
  const gx = cx - w * 0.2, gy = y + h * 0.25, gw = w * 0.4, gh = h * 0.12;
  const gg = ctx.createLinearGradient(0, gy, 0, gy + gh);
  gg.addColorStop(0, '#ffe7a6'); gg.addColorStop(1, '#f5b651');
  rrFill(ctx, gx, gy, gw, gh, 4 * u, gg, OUT, 2 * u);
  ctx.fillStyle = 'rgba(255,255,255,.42)'; ctx.fillRect(gx + gw * 0.2, gy + 2 * u, gw * 0.16, gh - 4 * u);
  // número 40
  ctx.fillStyle = '#fff0c6';
  ctx.font = `700 ${Math.max(13, 20 * u)}px "Lilita One", sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('40', cx, y + h * 0.47);
  // tirador
  ctx.beginPath(); ctx.arc(x + w * 0.8, y + h * 0.6, 4.6 * u, 0, TAU); ctx.fillStyle = '#ffd45a'; ctx.fill();
  ctx.strokeStyle = OUT; ctx.lineWidth = 2 * u; ctx.stroke();
  ctx.beginPath(); ctx.arc(x + w * 0.8 - 1.3 * u, y + h * 0.6 - 1.4 * u, 1.4 * u, 0, TAU); ctx.fillStyle = '#fff6ce'; ctx.fill();
  // umbral
  rrFill(ctx, x - 12 * u, wallH - 14 * u, w + 24 * u, 8 * u, 4 * u, '#caa27c', OUT, 2.4 * u);
  ctx.restore();
}

function drawFloor(ctx, W, H, L) {
  const { u, wallH, bounds } = L;
  const rnd = rng(4471);
  const floorTop = wallH;
  ctx.fillStyle = '#a75e3f';
  ctx.fillRect(0, floorTop, W, H - floorTop);
  const tw = 68 * u, th = 60 * u;
  const palette = ['#dda072', '#d79563', '#e3a676', '#d08c5c', '#da9b6b', '#e8ad7e'];
  const rows = Math.ceil((H - floorTop) / th) + 1;
  const cols = Math.ceil(W / tw) + 2;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, floorTop, W, H - floorTop); ctx.clip();
  for (let r = 0; r < rows; r++) {
    const y = floorTop + r * th;
    const off = r % 2 ? -tw / 2 : 0;
    for (let c = 0; c < cols; c++) {
      const x = c * tw + off;
      const tx = x + 1.6 * u, ty = y + 1.6 * u, w = tw - 3.2 * u, h = th - 3.2 * u;
      const isAccent = ((r * 7 + c * 11 + r * c) % 17 === 0) && y > floorTop + th && y < H - 2.2 * th;
      if (isAccent) {
        drawAzulejo(ctx, tx, ty, w, h, 4 * u, u);
      } else {
        const base = palette[Math.floor(rnd() * palette.length)];
        const g = ctx.createLinearGradient(tx, ty, tx + w, ty + h);
        g.addColorStop(0, base);
        g.addColorStop(1, palette[Math.floor(rnd() * palette.length)]);
        rrFill(ctx, tx, ty, w, h, 4 * u, g);
        // luz superior y sombra inferior
        ctx.strokeStyle = 'rgba(255,235,205,.3)'; ctx.lineWidth = 1.4 * u;
        ctx.beginPath(); ctx.moveTo(tx + 5 * u, ty + 2.6 * u); ctx.lineTo(tx + w - 5 * u, ty + 2.6 * u); ctx.stroke();
        ctx.strokeStyle = 'rgba(105,52,28,.24)'; ctx.lineWidth = 1.8 * u;
        ctx.beginPath(); ctx.moveTo(tx + 4 * u, ty + h - 1.2 * u); ctx.lineTo(tx + w - 4 * u, ty + h - 1.2 * u); ctx.stroke();
        // motas
        for (let k = 0; k < 3; k++) {
          ctx.fillStyle = rnd() > 0.5 ? 'rgba(110,56,30,.16)' : 'rgba(255,232,200,.2)';
          ctx.beginPath(); ctx.arc(tx + rnd() * w, ty + rnd() * h, (0.8 + rnd() * 1.5) * u, 0, TAU); ctx.fill();
        }
      }
    }
  }
  // luz del sol y sombras
  const sun = ctx.createLinearGradient(0, floorTop, W * 0.85, H);
  sun.addColorStop(0, 'rgba(255,236,170,.25)');
  sun.addColorStop(0.45, 'rgba(255,220,150,.05)');
  sun.addColorStop(1, 'rgba(70,42,35,.16)');
  ctx.fillStyle = sun; ctx.fillRect(0, floorTop, W, H - floorTop);
  // sombra que proyecta la pared
  const wallShade = ctx.createLinearGradient(0, floorTop, 0, floorTop + 22 * u);
  wallShade.addColorStop(0, 'rgba(65,35,25,.34)'); wallShade.addColorStop(1, 'rgba(65,35,25,0)');
  ctx.fillStyle = wallShade; ctx.fillRect(0, floorTop, W, 22 * u);
  // hierba en el borde inferior (solo pantallas anchas)
  if (!L.mobile && !L.short) {
    const gh = 20;
    const gg = ctx.createLinearGradient(0, H - gh, 0, H);
    gg.addColorStop(0, '#6c9b4a'); gg.addColorStop(1, '#4d7b3c');
    ctx.fillStyle = gg; ctx.fillRect(0, H - gh, W, gh);
    ctx.strokeStyle = 'rgba(30,60,30,.28)'; ctx.lineWidth = 1.5;
    for (let i = 0; i < 70; i++) {
      const bx = rnd() * W, by = H - gh * rnd(), bh = 5 + rnd() * 9;
      ctx.beginPath(); ctx.moveTo(bx, by + bh); ctx.quadraticCurveTo(bx + (rnd() - 0.5) * 6, by + bh * 0.45, bx + (rnd() - 0.5) * 8, by + 2); ctx.stroke();
    }
  }
  // rayuela de tiza
  if (bounds.w > 720) {
    drawHopscotch(ctx, bounds.x + bounds.w * 0.62, bounds.y + bounds.h * 0.61, 58 * u, u);
  }
  // hojas caídas
  for (let i = 0; i < 9; i++) {
    const lx = bounds.x + 20 + rnd() * (bounds.w - 40), ly = bounds.y + 30 + rnd() * (bounds.h - 60);
    ctx.save(); ctx.translate(lx, ly); ctx.rotate(rnd() * TAU);
    ctx.beginPath(); ctx.ellipse(0, 0, 7 * u, 3 * u, 0, 0, TAU);
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(104,150,64,.55)' : 'rgba(226,166,55,.5)'; ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function drawHopscotch(ctx, cx, top, s, u) {
  ctx.save();
  ctx.globalAlpha = 0.42;
  ctx.strokeStyle = '#fff9e8'; ctx.lineWidth = 3.4 * u; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const rows = [[0], [-0.5, 0.5], [0], [-0.5, 0.5], [0]];
  ctx.font = `700 ${24 * u}px "Lilita One", sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff9e8';
  let n = 1;
  rows.forEach((cols, r) => {
    const y = top + r * s;
    for (const c of cols) {
      const x = cx + c * s - s / 2;
      ctx.strokeRect(x, y, s, s);
      ctx.fillText(String(n++), x + s / 2, y + s / 2 + 1);
    }
  });
  ctx.beginPath(); ctx.arc(cx, top - s * 0.45, s * 0.3, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  ctx.restore();
}

function drawSources(ctx, W, H, L) {
  const { u, spots, bounds } = L;
  // grieta en el suelo
  {
    const { x, y } = spots.crack;
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(70,38,24,.88)'; ctx.lineWidth = 3.2 * u;
    ctx.beginPath();
    ctx.moveTo(x - 24 * u, y + 5 * u); ctx.lineTo(x - 12 * u, y + 1 * u); ctx.lineTo(x - 5 * u, y + 7 * u);
    ctx.lineTo(x + 6 * u, y - 3 * u); ctx.lineTo(x + 14 * u, y + 4 * u); ctx.lineTo(x + 28 * u, y - 1 * u);
    ctx.moveTo(x - 1 * u, y + 4 * u); ctx.lineTo(x + 3 * u, y + 13 * u); ctx.lineTo(x - 4 * u, y + 16 * u);
    ctx.moveTo(x + 5 * u, y - 1 * u); ctx.lineTo(x + 10 * u, y - 8 * u);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,225,190,.35)'; ctx.lineWidth = 1.4 * u;
    ctx.beginPath(); ctx.moveTo(x - 22 * u, y + 7 * u); ctx.lineTo(x - 12 * u, y + 3.2 * u); ctx.lineTo(x - 4 * u, y + 9 * u); ctx.stroke();
    ctx.restore();
  }
  // maceta volcada (izquierda)
  {
    const { x, y } = spots.pot;
    const cx = x + 22 * u, cy = y;
    ctx.save();
    // tierra derramada
    ctx.fillStyle = '#54331f';
    for (let i = 0; i < 9; i++) {
      ctx.beginPath();
      ctx.ellipse(x - 10 * u + Math.cos(i * 2.1) * 14 * u, y + 4 * u + Math.sin(i * 1.7) * 8 * u, (3 + (i % 3)) * u, (2 + (i % 2)) * u, i, 0, TAU);
      ctx.fill();
    }
    // hoja caída
    drawLeafCluster(ctx, cx + 13 * u, cy - 17 * u, 16 * u, rng(12), ['#4b8f44', '#3b793a', '#69a953']);
    // cuerpo de la maceta tumbado
    ctx.translate(cx, cy);
    ctx.rotate(-0.32);
    const g = ctx.createLinearGradient(-20 * u, -19 * u, 18 * u, 19 * u);
    g.addColorStop(0, '#e58e59'); g.addColorStop(0.6, '#cc6b3e'); g.addColorStop(1, '#a34a2d');
    rr(ctx, -16 * u, -19 * u, 35 * u, 38 * u, 9 * u); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 3 * u; ctx.stroke();
    rr(ctx, -25 * u, -22 * u, 13 * u, 44 * u, 6 * u); ctx.fillStyle = '#d77a49'; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 3 * u; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(-25 * u, 0, 5 * u, 17 * u, 0, 0, TAU); ctx.fillStyle = '#2a1812'; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 2.4 * u; ctx.stroke();
    ctx.fillStyle = 'rgba(255,230,200,.28)'; rr(ctx, -8 * u, -14 * u, 5 * u, 22 * u, 2 * u); ctx.fill();
    ctx.restore();
  }
  // asador de ladrillo (derecha)
  {
    const { x, y } = spots.grill;
    const cx = x + 22 * u, cy = y;
    const bw = 56 * u, bh = 56 * u;
    ctx.save();
    ctx.fillStyle = 'rgba(60,30,18,.22)';
    rr(ctx, cx - bw / 2 + 7 * u, cy - bh / 2 + 8 * u, bw, bh, 9 * u); ctx.fill();
    // cuerpo de ladrillo
    rr(ctx, cx - bw / 2, cy - bh / 2, bw, bh, 8 * u);
    ctx.fillStyle = '#b65036'; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 3 * u; ctx.stroke();
    ctx.save(); rr(ctx, cx - bw / 2, cy - bh / 2, bw, bh, 8 * u); ctx.clip();
    ctx.strokeStyle = 'rgba(80,28,20,.5)'; ctx.lineWidth = 2 * u;
    for (let r = 0; r < 5; r++) {
      const yy = cy - bh / 2 + r * (bh / 4);
      ctx.beginPath(); ctx.moveTo(cx - bw / 2, yy); ctx.lineTo(cx + bw / 2, yy); ctx.stroke();
      for (let c = 0; c < 3; c++) {
        const xx = cx - bw / 2 + (c + (r % 2 ? 0.5 : 0)) * (bw / 2.6) + bw * 0.08;
        ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx, yy + bh / 4); ctx.stroke();
      }
    }
    ctx.restore();
    // boca oscura a la izquierda
    rr(ctx, cx - bw / 2 - 2 * u, cy - 8 * u, 13 * u, 28 * u, 5 * u);
    ctx.fillStyle = '#26130e'; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 2.5 * u; ctx.stroke();
    // parrilla superior
    ctx.beginPath(); ctx.ellipse(cx, cy - bh / 2 + 1 * u, bw * 0.46, 7 * u, 0, 0, TAU);
    ctx.fillStyle = '#3a2622'; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 2.5 * u; ctx.stroke();
    ctx.strokeStyle = '#9c999e'; ctx.lineWidth = 2 * u;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(cx + i * 8 * u - 5 * u, cy - bh / 2 - 3 * u); ctx.lineTo(cx + i * 8 * u + 5 * u, cy - bh / 2 + 4 * u); ctx.stroke();
    }
    ctx.restore();
  }
  // rejilla de desagüe
  {
    const { x, y } = spots.drain;
    const rx = 27 * u, ry = 16 * u;
    ctx.save();
    ctx.fillStyle = 'rgba(50,30,22,.25)';
    ctx.beginPath(); ctx.ellipse(x + 3 * u, y + 4 * u, rx + 3 * u, ry + 2 * u, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
    ctx.fillStyle = '#676670'; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 3 * u; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x, y, rx * 0.78, ry * 0.7, 0, 0, TAU);
    ctx.fillStyle = '#2b2020'; ctx.fill();
    ctx.strokeStyle = '#8f8b92'; ctx.lineWidth = 2.6 * u; ctx.lineCap = 'round';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(x + i * rx * 0.25, y - ry * 0.58); ctx.lineTo(x + i * rx * 0.25 + 2 * u, y + ry * 0.58); ctx.stroke();
    }
    ctx.restore();
  }
}

export function bakeBackdrop(W, H, L, dpr = 1) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(W * dpr));
  c.height = Math.max(1, Math.round(H * dpr));
  const ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.fillStyle = '#7d9f50';
  ctx.fillRect(0, 0, W, H);
  drawFloor(ctx, W, H, L);
  drawSources(ctx, W, H, L);
  drawWall(ctx, W, H, L);
  // sombra de contacto general bajo el muro
  return c;
}

// ============ AMBIENTE ANIMADO ============
export function drawPatioAmbient(ctx, L, t, opts = {}) {
  const { u, bulbs, smoke, butterflies, lamps, target, wallH, W, H } = L;
  // resplandor de bombillas
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < bulbs.length; i++) {
    const b = bulbs[i];
    const a = 0.2 + 0.1 * Math.sin(t * 2.2 + i * 1.7);
    const rad = 26 * u * (0.9 + 0.1 * Math.sin(t * 3 + i));
    const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, rad);
    g.addColorStop(0, hexA(b.color, 0.42));
    g.addColorStop(0.35, hexA(b.color, a * 1.3));
    g.addColorStop(1, hexA(b.color, 0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(b.x, b.y, rad, 0, TAU); ctx.fill();
  }
  for (const lamp of lamps) {
    const rad = 34 * u;
    const g = ctx.createRadialGradient(lamp.x, lamp.y + 2 * u, 0, lamp.x, lamp.y + 2 * u, rad);
    g.addColorStop(0, 'rgba(255,214,130,.55)'); g.addColorStop(1, 'rgba(255,214,130,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(lamp.x, lamp.y + 2 * u, rad, 0, TAU); ctx.fill();
  }
  ctx.restore();

  // humo del asador
  if (smoke) {
    ctx.save();
    for (let i = 0; i < 5; i++) {
      const phase = ((t * 0.24 + i * 0.2) % 1);
      const px = smoke.x + Math.sin(t * 1.2 + i * 2.1 + phase * 4) * (9 + phase * 14) * u + phase * 12 * u;
      const py = smoke.y - phase * 62 * u;
      const pr = (8 + phase * 17) * u;
      const alpha = Math.sin(phase * Math.PI) * 0.28;
      ctx.fillStyle = `rgba(245,238,226,${alpha.toFixed(3)})`;
      ctx.beginPath(); ctx.arc(px, py, pr, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  // mariposas
  for (const b of butterflies) {
    const x = b.cx + Math.cos(t * 0.55 + b.ph) * b.rx + Math.sin(t * 1.3 + b.ph) * 8 * u;
    const y = b.cy + Math.sin(t * 0.8 + b.ph * 1.3) * b.ry;
    const flap = Math.abs(Math.sin(t * 11 + b.ph));
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = b.color; ctx.strokeStyle = 'rgba(42,28,34,.65)'; ctx.lineWidth = 1.3 * u;
    for (const s of [-1, 1]) {
      ctx.save(); ctx.scale(s * (0.35 + flap * 0.8), 1);
      ctx.beginPath(); ctx.ellipse(5 * u, -2.5 * u, 6 * u, 4 * u, -0.4, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(4 * u, 2.2 * u, 4.2 * u, 3 * u, 0.4, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = '#3c2c30'; ctx.beginPath(); ctx.ellipse(0, 0, 1.5 * u, 4 * u, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }

  // objetivo de la puerta
  if (opts.showTarget) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.2);
    ctx.save();
    ctx.translate(target.x, target.y);
    ctx.strokeStyle = `rgba(255,246,227,${0.42 + pulse * 0.25})`;
    ctx.lineWidth = 3 * u;
    ctx.setLineDash([9 * u, 8 * u]);
    ctx.lineDashOffset = -t * 18 * u;
    ctx.beginPath(); ctx.ellipse(0, 0, target.r * (1 + pulse * 0.07), target.r * 0.62 * (1 + pulse * 0.07), 0, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(239,75,50,.2)';
    ctx.beginPath(); ctx.ellipse(0, 0, target.r * 0.85, target.r * 0.5, 0, 0, TAU); ctx.fill();
    // flechas hacia el umbral
    ctx.fillStyle = '#ffefd0'; ctx.strokeStyle = OUT; ctx.lineWidth = 2 * u;
    for (const s of [-1, 1]) {
      ctx.save(); ctx.translate(s * target.r * 1.28, 0); ctx.rotate(s < 0 ? Math.PI : 0);
      ctx.beginPath(); ctx.moveTo(7 * u, 0); ctx.lineTo(-4 * u, -6 * u); ctx.lineTo(-4 * u, -2.4 * u); ctx.lineTo(-12 * u, -2.4 * u);
      ctx.lineTo(-12 * u, 2.4 * u); ctx.lineTo(-4 * u, 2.4 * u); ctx.lineTo(-4 * u, 6 * u); ctx.closePath();
      ctx.fillStyle = `rgba(255,240,208,${0.72 + pulse * 0.2})`; ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  // destello rojo en la puerta al recibir un golpe
  if (opts.doorFlash > 0) {
    const a = Math.min(1, opts.doorFlash);
    const d = L.door;
    ctx.save();
    const g = ctx.createRadialGradient(d.x + d.w / 2, d.y + d.h * 0.7, 4, d.x + d.w / 2, d.y + d.h * 0.7, d.w * 2.2);
    g.addColorStop(0, `rgba(255,70,40,${0.62 * a})`); g.addColorStop(1, 'rgba(255,70,40,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, wallH + 40 * u);
    // grietas de aviso
    ctx.strokeStyle = `rgba(255,245,220,${0.85 * a})`; ctx.lineWidth = 3 * u; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(d.x + d.w / 2, d.y + d.h * 0.52, d.w * (0.65 + (1 - a) * 0.25), 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();
    ctx.restore();
  }

  // rayos de sol suaves
  ctx.save();
  ctx.globalCompositeOperation = 'soft-light';
  const g = ctx.createLinearGradient(0, wallH, W * 0.7, H);
  g.addColorStop(0, 'rgba(255,226,150,.35)'); g.addColorStop(0.6, 'rgba(255,226,150,0)');
  ctx.fillStyle = g; ctx.fillRect(0, wallH, W, H - wallH);
  ctx.restore();
}

function hexA(hex, a) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return `rgba(${r},${g},${b},${a})`;
}
