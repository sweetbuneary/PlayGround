// Cucarachas y sus manchas: dibujo vectorial animado.

import { TAU, clamp } from './patio.js';

export const OUT = '#24171d';

export const ROACH_TYPES = {
  comun: {
    key: 'comun', len: 35, speed: 78, points: 100, hp: 1, label: 'Común',
    color: '#874821', light: '#c4793e', dark: '#4c2815', shield: '#63351c', leg: '#3a2115',
  },
  veloz: {
    key: 'veloz', len: 29, speed: 110, points: 150, hp: 1, label: 'Veloz',
    color: '#3a2d2f', light: '#7a6460', dark: '#1b1316', shield: '#281d20', leg: '#1f1618',
  },
  gigante: {
    key: 'gigante', len: 46, speed: 58, points: 250, hp: 2, label: 'Cucarachón',
    color: '#742b1d', light: '#bd4f34', dark: '#3d140f', shield: '#541a13', leg: '#32110d',
  },
  dorada: {
    key: 'dorada', len: 33, speed: 104, points: 500, hp: 1, label: 'Dorada',
    color: '#e9ab22', light: '#fff09c', dark: '#8f5e0c', shield: '#c28313', leg: '#a46c12',
  },
};

function easeOutBack(t) {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

export function drawRoach(ctx, r, t, u) {
  const type = ROACH_TYPES[r.type];
  const L = r.len;
  const emerge = clamp(r.emerge, 0, 1);
  const pop = r.emerge < 1 ? Math.max(0.05, easeOutBack(emerge)) : 1;
  const moving = r.stun > 0 ? 0.15 : 1;
  const speedFactor = r.speed / (type.speed * u) * moving;
  const stride = Math.sin(t * 17 * clamp(speedFactor, 0.25, 1.6) + r.seed * 6);

  ctx.save();
  ctx.translate(r.x, r.y);
  ctx.rotate(r.angle);
  const s = (L / type.len) * pop;
  ctx.scale(s, s);

  // sombra en el suelo (coordenadas de pantalla, sin rotación)
  if (emerge > 0.25) {
    ctx.save();
    ctx.rotate(-r.angle);
    ctx.fillStyle = 'rgba(35, 20, 16, .26)';
    ctx.beginPath();
    ctx.ellipse(3 * u, 6 * u, L * 0.47, L * 0.28, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // resplandor dorado
  if (r.type === 'dorada') {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, L * 0.95);
    g.addColorStop(0, 'rgba(255,214,80,.46)');
    g.addColorStop(0.55, 'rgba(255,184,40,.2)');
    g.addColorStop(1, 'rgba(255,184,40,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, L * 0.95, 0, TAU); ctx.fill();
    ctx.restore();
  }

  // patas
  const legBase = [0.2, 0.02, -0.16];
  const legKnee = [0.1, 0.02, -0.07];
  const legFoot = [0.22, 0.03, -0.24];
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const dir = (i === 1 ? 1 : i === 0 ? 0.7 : -1);
      const step = stride * 0.085 * dir;
      const bx = legBase[i] * L, by = side * 0.17 * L;
      const kx = (legBase[i] + legKnee[i]) * L + step * 0.35, ky = side * 0.4 * L;
      const fx = (legBase[i] + legFoot[i]) * L + step, fy = side * 0.47 * L;
      ctx.beginPath();
      ctx.moveTo(bx, by); ctx.lineTo(kx, ky); ctx.lineTo(fx, fy);
      ctx.strokeStyle = type.leg; ctx.lineWidth = L * 0.085; ctx.stroke();
      ctx.strokeStyle = 'rgba(245,220,180,.16)'; ctx.lineWidth = L * 0.025; ctx.stroke();
    }
  }

  // antenas
  const wig = Math.sin(t * 8 + r.seed * 9) * 0.08 * L;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(L * 0.45, side * L * 0.07);
    ctx.quadraticCurveTo(L * 0.72, side * L * (0.1 + 0.14 * Math.sin(t * 5 + r.seed * 4 + side)), L * 0.98, side * L * 0.27 + wig);
    ctx.strokeStyle = type.leg; ctx.lineWidth = L * 0.05; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,235,200,.22)'; ctx.lineWidth = L * 0.018; ctx.stroke();
  }

  // abdomen
  const abX = -L * 0.04, abRx = L * 0.455, abRy = L * 0.28;
  const bodyGrad = ctx.createLinearGradient(-abX, -abRy, abRx * 0.4, abRy);
  bodyGrad.addColorStop(0, type.light);
  bodyGrad.addColorStop(0.45, type.color);
  bodyGrad.addColorStop(1, type.dark);
  ctx.beginPath();
  ctx.ellipse(abX, 0, abRx, abRy, 0, 0, TAU);
  ctx.fillStyle = bodyGrad; ctx.fill();
  ctx.strokeStyle = OUT; ctx.lineWidth = L * 0.075; ctx.stroke();

  // estrías del caparazón
  ctx.save();
  ctx.beginPath(); ctx.ellipse(abX, 0, abRx, abRy, 0, 0, TAU); ctx.clip();
  ctx.strokeStyle = 'rgba(30,16,12,.42)'; ctx.lineWidth = L * 0.04;
  for (const fx of [-0.3, -0.13, 0.06]) {
    ctx.beginPath();
    ctx.moveTo(L * fx, -L * 0.3);
    ctx.quadraticCurveTo(L * (fx + 0.09), 0, L * fx, L * 0.3);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,235,200,.25)'; ctx.lineWidth = L * 0.028;
  for (const fx of [-0.24, -0.07, 0.11]) {
    ctx.beginPath();
    ctx.moveTo(L * fx, -L * 0.3);
    ctx.quadraticCurveTo(L * (fx + 0.09), 0, L * fx, L * 0.3);
    ctx.stroke();
  }
  // línea de alas
  ctx.beginPath(); ctx.moveTo(-L * 0.47, 0); ctx.lineTo(L * 0.17, 0);
  ctx.strokeStyle = 'rgba(25,12,10,.5)'; ctx.lineWidth = L * 0.045; ctx.stroke();
  // brillo
  ctx.fillStyle = 'rgba(255,244,222,.26)';
  ctx.beginPath(); ctx.ellipse(-L * 0.13, -L * 0.13, L * 0.23, L * 0.06, -0.14, 0, TAU); ctx.fill();
  // franja de velocidad
  if (r.type === 'veloz') {
    ctx.strokeStyle = 'rgba(255,198,63,.78)'; ctx.lineWidth = L * 0.045;
    ctx.beginPath(); ctx.moveTo(-L * 0.36, -L * 0.09); ctx.lineTo(-L * 0.12, -L * 0.09); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-L * 0.36, L * 0.09); ctx.lineTo(-L * 0.12, L * 0.09); ctx.stroke();
  }
  ctx.restore();

  // pronoto / escudo
  const thX = L * 0.24, thRx = L * 0.205, thRy = L * 0.24;
  const shieldGrad = ctx.createLinearGradient(thX - thRx, -thRy, thX + thRx, thRy);
  shieldGrad.addColorStop(0, type.light);
  shieldGrad.addColorStop(0.55, type.shield);
  shieldGrad.addColorStop(1, type.dark);
  ctx.beginPath(); ctx.ellipse(thX, 0, thRx, thRy, 0, 0, TAU);
  ctx.fillStyle = shieldGrad; ctx.fill();
  ctx.strokeStyle = OUT; ctx.lineWidth = L * 0.07; ctx.stroke();
  ctx.fillStyle = 'rgba(255,242,218,.3)';
  ctx.beginPath(); ctx.ellipse(thX + L * 0.005, -L * 0.085, L * 0.105, L * 0.04, -0.1, 0, TAU); ctx.fill();

  // cabeza
  const hx = L * 0.445;
  ctx.beginPath(); ctx.arc(hx, 0, L * 0.108, 0, TAU);
  ctx.fillStyle = type.dark; ctx.fill();
  ctx.strokeStyle = OUT; ctx.lineWidth = L * 0.062; ctx.stroke();
  // ojitos
  ctx.fillStyle = r.type === 'dorada' ? '#7a4a08' : '#ffe2a1';
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.arc(hx + L * 0.045, side * L * 0.065, L * 0.026, 0, TAU); ctx.fill();
  }
  // pinzas
  ctx.strokeStyle = type.leg; ctx.lineWidth = L * 0.045; ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(hx + L * 0.06, side * L * 0.06); ctx.lineTo(hx + L * 0.14, side * L * 0.02); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(hx + L * 0.06, side * L * 0.09); ctx.lineTo(hx + L * 0.14, side * L * 0.13); ctx.stroke();
  }

  // daño del cucarachón
  if (r.hp < r.maxHp) {
    ctx.strokeStyle = '#ffe5a8'; ctx.lineWidth = L * 0.05; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-L * 0.28, -L * 0.13); ctx.lineTo(-L * 0.17, -L * 0.01); ctx.lineTo(-L * 0.26, L * 0.04); ctx.lineTo(-L * 0.15, L * 0.14);
    ctx.moveTo(-L * 0.17, -L * 0.01); ctx.lineTo(-L * 0.07, -L * 0.09);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,90,50,.25)';
    ctx.beginPath(); ctx.arc(0, 0, L * 0.5, 0, TAU); ctx.fill();
  }
  ctx.restore();

  // destellos de la dorada (sin rotación)
  if (r.type === 'dorada' && r.emerge > 0.5) {
    ctx.save();
    ctx.translate(r.x, r.y);
    for (let i = 0; i < 3; i++) {
      const a = t * 2.4 + i * 2.1 + r.seed * 3;
      const rr = L * (0.5 + 0.17 * i) + Math.sin(t * 5 + i) * L * 0.07;
      const sx = Math.cos(a) * rr, sy = Math.sin(a * 1.3) * rr * 0.72;
      const tw = 0.55 + 0.45 * Math.sin(t * 9 + i * 2);
      ctx.globalAlpha = tw;
      ctx.fillStyle = '#fff6c0';
      star(ctx, sx, sy, L * 0.1 * (0.6 + tw * 0.5), 4);
      ctx.fill();
    }
    ctx.restore();
  }
}

function star(ctx, x, y, r, n = 4) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const rad = i % 2 ? r * 0.36 : r;
    const a = (i / (n * 2)) * TAU - Math.PI / 2;
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function drawRoachSplat(ctx, s, u, t) {
  const type = ROACH_TYPES[s.type];
  const fade = clamp((s.life - s.age) / 1.1, 0, 1);
  const grow = clamp(s.age / 0.12, 0, 1);
  const L = s.len;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.globalAlpha = fade;
  // mancha verde
  ctx.save();
  ctx.rotate(s.angle);
  ctx.scale(grow, grow);
  ctx.fillStyle = s.type === 'dorada' ? 'rgba(214,166,40,.55)' : 'rgba(109,139,54,.62)';
  const lobes = 7;
  ctx.beginPath();
  for (let i = 0; i <= lobes * 2; i++) {
    const a = (i / (lobes * 2)) * TAU;
    const rr = (i % 2 === 0 ? 0.68 : 0.48) * L * (0.88 + 0.22 * Math.sin(i * 2.3 + s.seed * 4));
    const px = Math.cos(a) * rr + L * 0.04, py = Math.sin(a) * rr * 0.7;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = s.type === 'dorada' ? 'rgba(247,204,70,.55)' : 'rgba(168,177,66,.48)';
  ctx.beginPath(); ctx.ellipse(L * 0.12, -L * 0.04, L * 0.25, L * 0.2, 0.4, 0, TAU); ctx.fill();
  ctx.restore();

  // bicho aplastado
  ctx.save();
  ctx.rotate(s.angle + 0.2);
  ctx.scale(grow, grow);
  // patas abiertas
  ctx.strokeStyle = type.leg; ctx.lineWidth = L * 0.07; ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const bx = (0.16 - i * 0.15) * L, by = side * L * 0.14;
      ctx.beginPath(); ctx.moveTo(bx, by);
      ctx.lineTo(bx + (i - 1) * 0.12 * L, side * L * 0.4);
      ctx.lineTo(bx + (i - 0.4) * 0.2 * L, side * L * 0.5);
      ctx.stroke();
    }
  }
  // cuerpo chafado
  ctx.beginPath(); ctx.ellipse(0, 0, L * 0.44, L * 0.27, 0, 0, TAU);
  ctx.fillStyle = type.color; ctx.fill();
  ctx.strokeStyle = OUT; ctx.lineWidth = L * 0.07; ctx.stroke();
  // escudo
  ctx.beginPath(); ctx.ellipse(L * 0.2, 0, L * 0.17, L * 0.21, 0, 0, TAU);
  ctx.fillStyle = type.shield; ctx.fill(); ctx.stroke();
  // grieta
  ctx.beginPath(); ctx.moveTo(-L * 0.28, -L * 0.12); ctx.lineTo(-L * 0.12, 0); ctx.lineTo(-L * 0.2, L * 0.1); ctx.lineTo(0, L * 0.16);
  ctx.strokeStyle = 'rgba(25,12,10,.65)'; ctx.lineWidth = L * 0.045; ctx.stroke();
  // antenas
  ctx.strokeStyle = type.leg; ctx.lineWidth = L * 0.045;
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(L * 0.35, side * L * 0.08); ctx.quadraticCurveTo(L * 0.54, side * L * 0.2, L * 0.64, side * L * 0.34); ctx.stroke();
  }
  // ojos X
  ctx.strokeStyle = '#fff4dc'; ctx.lineWidth = L * 0.038; ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const ex = L * 0.38, ey = side * L * 0.075, s2 = L * 0.045;
    ctx.beginPath(); ctx.moveTo(ex - s2, ey - s2); ctx.lineTo(ex + s2, ey + s2); ctx.moveTo(ex + s2, ey - s2); ctx.lineTo(ex - s2, ey + s2); ctx.stroke();
  }
  ctx.restore();
  ctx.restore();
}
