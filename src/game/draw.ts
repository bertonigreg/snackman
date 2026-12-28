import { DIRS, GOAL, type DirName, type Sim } from "./sim";

export type Crumb = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  s: number;
  rot: number;
  vr: number;
  color: string;
};

export type Pop = { x: number; y: number; t: number; text: string };

export type Fx = {
  crumbs: Crumb[];
  pops: Pop[];
  shake: number;
  munch: { x: number; y: number; t: number } | null;
  now: number;
};

export function freshFx(): Fx {
  return { crumbs: [], pops: [], shake: 0, munch: null, now: 0 };
}

export type Art = {
  slim: HTMLImageElement[];
  fat: HTMLImageElement[];
  bit: HTMLImageElement | null;
};

export type View = {
  cell: number;
  pad: number;
  cols: number;
  rows: number;
  w: number;
  h: number;
  dpr: number;
};

const INK = "#121418";
const ASPHALT = "#2c3036";
const CREAM = "#f4f1ea";
const CHEDDAR = "#f0a202";
const NAVY = "#1c2c44";
const BELT = "#8a5a32";
const BUCKLE = "#e6c56a";

let camo: CanvasPattern | null = null;
let noise: CanvasPattern | null = null;

function pattern(ctx: CanvasRenderingContext2D): CanvasPattern {
  if (camo) return camo;
  const c = document.createElement("canvas");
  c.width = 96;
  c.height = 96;
  const g = c.getContext("2d");
  if (!g) return ctx.createPattern(c, "repeat")!;
  g.fillStyle = "#3a4048";
  g.fillRect(0, 0, 96, 96);
  const blobs: [string, number, number, number, number, number][] = [
    ["#f3f4f6", 16, 18, 26, 16, 0.4],
    ["#d5d7db", 62, 14, 22, 14, -0.3],
    ["#6d747c", 40, 36, 28, 18, 0.2],
    ["#1b1e22", 12, 52, 20, 14, 0.5],
    ["#d6323c", 54, 50, 22, 14, -0.4],
    ["#f7f7f8", 74, 68, 16, 12, 0.3],
    ["#8b9298", 24, 78, 24, 12, -0.2],
    ["#c43740", 58, 82, 16, 10, 0.6],
    ["#22262b", 34, 8, 12, 9, 0.1],
  ];
  for (const [color, x, y, rx, ry, rot] of blobs) {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    g.fill();
  }
  camo = ctx.createPattern(c, "repeat");
  return camo!;
}

function grain(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (noise) return noise;
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const g = c.getContext("2d");
  if (!g) return null;
  const img = g.createImageData(128, 128);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 30 + Math.random() * 40;
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = Math.random() > 0.62 ? 36 : 0;
  }
  g.putImageData(img, 0, 0);
  noise = ctx.createPattern(c, "repeat");
  return noise;
}

function lerpWrap(a: number, b: number, t: number, span: number): number {
  let d = b - a;
  if (d > span / 2) d -= span;
  if (d < -span / 2) d += span;
  return a + d * t;
}

export function visualCells(sim: Sim, alpha: number): { x: number; y: number }[] {
  const cur = sim.snake;
  const old = sim.prev;
  const pts: { x: number; y: number }[] = [];
  const headFrom = old[0] ?? cur[0]!;
  const headTo = cur[0]!;
  pts.push({
    x: lerpWrap(headFrom.x, headTo.x, alpha, sim.cols),
    y: lerpWrap(headFrom.y, headTo.y, alpha, sim.rows),
  });
  for (let i = 1; i < cur.length; i++) {
    const from = old[Math.min(i, old.length - 1)] ?? cur[i]!;
    const to = old[i - 1] ?? cur[i]!;
    pts.push({
      x: lerpWrap(from.x, to.x, alpha, sim.cols),
      y: lerpWrap(from.y, to.y, alpha, sim.rows),
    });
  }
  return pts;
}

function trace(ctx: CanvasRenderingContext2D, pts: { x: number; y: number }[]) {
  ctx.beginPath();
  if (pts.length === 0) return;
  ctx.moveTo(pts[0]!.x, pts[0]!.y);
  if (pts.length < 3) {
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i]!.x, pts[i]!.y);
    return;
  }
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    ctx.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2);
  }
  const last = pts[pts.length - 1]!;
  ctx.lineTo(last.x, last.y);
}

const FRAME: Record<DirName, number> = { left: 0, right: 1, down: 2, up: 3 };

export function burst(fx: Fx, x: number, y: number) {
  const colors = ["#f0a202", "#ffbf3c", "#e07a12", "#ffe7a3", "#f6d27a"];
  for (let i = 0; i < 12; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 70 + Math.random() * 180;
    const life = 0.4 + Math.random() * 0.28;
    fx.crumbs.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 50,
      life,
      max: life,
      s: 3 + Math.random() * 5,
      rot: Math.random() * 6,
      vr: Math.random() * 8 - 4,
      color: colors[i % colors.length]!,
    });
  }
}

export function updateFx(fx: Fx, dt: number) {
  fx.now += dt;
  for (const c of fx.crumbs) {
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vy += 520 * dt;
    c.life -= dt;
    c.rot += c.vr * dt;
  }
  fx.crumbs = fx.crumbs.filter((c) => c.life > 0);
  for (const p of fx.pops) p.t += dt;
  fx.pops = fx.pops.filter((p) => p.t < 0.85);
  if (fx.shake > 0) {
    fx.shake *= Math.pow(0.05, dt);
    if (fx.shake < 0.25) fx.shake = 0;
  }
  if (fx.munch) {
    fx.munch.t += dt;
    if (fx.munch.t > 0.2) fx.munch = null;
  }
}

export function draw(
  ctx: CanvasRenderingContext2D,
  sim: Sim | null,
  art: Art,
  fx: Fx,
  alpha: number,
  view: View,
  reduced: boolean,
) {
  const { w, h, cell, pad } = view;
  const fat = sim ? Math.min(1, sim.eaten / GOAL) : 0;
  const mag = reduced ? 0 : fx.shake;
  const sx = mag ? (Math.random() - 0.5) * mag : 0;
  const sy = mag ? (Math.random() - 0.5) * mag : 0;

  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.translate(sx, sy);

  ctx.fillStyle = ASPHALT;
  ctx.fillRect(0, 0, w, h);
  const g = grain(ctx);
  if (g) {
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  ctx.strokeStyle = "rgba(244,241,234,0.055)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  const stall = cell * 3.1;
  for (let x = pad + stall; x < w - pad; x += stall) {
    ctx.moveTo(x, pad);
    ctx.lineTo(x, h * 0.42);
  }
  ctx.moveTo(pad, h * 0.62);
  ctx.lineTo(w - pad, h * 0.62);
  ctx.stroke();

  ctx.strokeStyle = "rgba(244,241,234,0.16)";
  ctx.lineWidth = 3;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  if (!sim) {
    ctx.restore();
    return;
  }

  const raw = visualCells(sim, alpha);
  const d = DIRS[sim.dir];
  const perpX = -d.y;
  const perpY = d.x;
  const pts = raw.map((p, i) => {
    const wob = reduced ? 0 : Math.sin(fx.now * 7 + i * 0.85) * fat * cell * 0.11;
    return {
      x: pad + (p.x + 0.5) * cell + perpX * wob,
      y: pad + (p.y + 0.5) * cell + perpY * wob,
    };
  });

  const width = cell * (0.7 + fat * 0.78);

  if (pts.length > 1) {
    ctx.save();
    ctx.translate(2.5, 5);
    ctx.strokeStyle = "rgba(0,0,0,0.28)";
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    trace(ctx, pts);
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = INK;
    ctx.lineWidth = width + 5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    trace(ctx, pts);
    ctx.stroke();

    ctx.strokeStyle = pattern(ctx);
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    trace(ctx, pts);
    ctx.stroke();
  }

  const tail = pts[pts.length - 1];
  if (tail) {
    const r = width * 0.5;
    ctx.beginPath();
    ctx.fillStyle = NAVY;
    ctx.arc(tail.x, tail.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = Math.max(2, cell * 0.06);
    ctx.strokeStyle = INK;
    ctx.stroke();
    if (pts.length > 1) {
      const prev = pts[pts.length - 2]!;
      const bx = tail.x * 0.42 + prev.x * 0.58;
      const by = tail.y * 0.42 + prev.y * 0.58;
      ctx.beginPath();
      ctx.fillStyle = BELT;
      ctx.arc(bx, by, width * 0.46, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = Math.max(2, cell * 0.05);
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.beginPath();
      ctx.fillStyle = BUCKLE;
      ctx.arc(bx, by, Math.max(2, width * 0.13), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.fillStyle = NAVY;
    ctx.arc(tail.x + perpX * r * 0.9, tail.y + perpY * r * 0.9, r * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(tail.x - perpX * r * 0.9, tail.y - perpY * r * 0.9, r * 0.34, 0, Math.PI * 2);
    ctx.fill();
  }

  const gutAt = pts[Math.min(pts.length - 1, Math.max(1, Math.round((pts.length - 1) * 0.22)))];
  if (gutAt && fat > 0.08) {
    const gr = width * (0.58 + (reduced ? 0 : Math.sin(fx.now * 8) * 0.045 * fat));
    ctx.beginPath();
    ctx.fillStyle = pattern(ctx);
    ctx.arc(gutAt.x, gutAt.y, gr, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = Math.max(2, cell * 0.07);
    ctx.strokeStyle = INK;
    ctx.stroke();
  }

  const bob = reduced ? 0 : Math.sin(fx.now * 4) * cell * 0.06;
  const foodX = pad + (sim.food.x + 0.5) * cell;
  const foodY = pad + (sim.food.y + 0.5) * cell + bob;
  ctx.beginPath();
  ctx.fillStyle = "rgba(240,162,2,0.22)";
  ctx.arc(foodX, foodY, cell * 0.46, 0, Math.PI * 2);
  ctx.fill();
  drawBit(ctx, art.bit, foodX, foodY, cell * 0.82, reduced ? 0 : Math.sin(fx.now * 1.5) * 0.1);

  if (fx.munch) {
    const mx = pad + (fx.munch.x + 0.5) * cell;
    const my = pad + (fx.munch.y + 0.5) * cell;
    const k = 1 - fx.munch.t / 0.2;
    ctx.globalAlpha = Math.max(0, k);
    drawBit(ctx, art.bit, mx, my, cell * 0.82 * (0.35 + k * 0.65), 0.4);
    ctx.globalAlpha = 1;
  }

  const head = pts[0];
  if (head) {
    ctx.beginPath();
    ctx.fillStyle = pattern(ctx);
    ctx.arc(head.x, head.y, width * 0.58, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = Math.max(2, cell * 0.06);
    ctx.strokeStyle = INK;
    ctx.stroke();

    const useFat = fat >= 0.5;
    const frames = useFat ? art.fat : art.slim;
    const img = frames[FRAME[sim.dir]];
    const bulge = useFat ? 1.08 + (fat - 0.5) * 0.62 : 1 + fat * 0.34;
    const size = cell * 2.05 * bulge;
    const anchor =
      sim.dir === "left"
        ? { x: 0.58, y: 0.46 }
        : sim.dir === "right"
          ? { x: 0.42, y: 0.46 }
          : sim.dir === "down"
            ? { x: 0.52, y: 0.42 }
            : { x: 0.48, y: 0.42 };
    const hx = head.x - d.x * cell * 0.08;
    const hy = head.y;
    if (img && img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, hx - anchor.x * size, hy - anchor.y * size, size, size);
    }
  }

  for (const c of fx.crumbs) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.globalAlpha = Math.max(0, c.life / c.max);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.s / 2, -c.s / 2, c.s, c.s);
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  for (const p of fx.pops) {
    ctx.globalAlpha = Math.max(0, 1 - p.t / 0.85);
    ctx.fillStyle = CREAM;
    ctx.font = "700 22px Outfit, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(p.text, p.x, p.y - p.t * 46);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawBit(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  x: number,
  y: number,
  size: number,
  rot: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  if (img && img.complete && img.naturalWidth > 0) {
    ctx.drawImage(img, -size / 2, -size / 2, size, size);
  } else {
    ctx.fillStyle = CHEDDAR;
    ctx.fillRect(-size / 2, -size / 2, size, size);
  }
  ctx.restore();
}
