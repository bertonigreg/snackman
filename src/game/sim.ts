export type Cell = { x: number; y: number };
export type DirName = "up" | "down" | "left" | "right";

export const DIRS: Record<DirName, Cell> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

export const GOAL = 16;

const GUT = ["Peckish", "Snacking", "Husky", "Stuffed", "Unit", "Champion"] as const;

export function gutIndex(eaten: number): number {
  if (eaten >= GOAL) return 5;
  const t = eaten / GOAL;
  if (t >= 0.75) return 4;
  if (t >= 0.55) return 3;
  if (t >= 0.35) return 2;
  if (t >= 0.15) return 1;
  return 0;
}

export function gutName(eaten: number): string {
  return GUT[gutIndex(eaten)];
}

export function stepMs(eaten: number): number {
  const fat = Math.min(1, eaten / GOAL);
  const fast = 280 - eaten * 9;
  const waddle = fat > 0.55 ? (fat - 0.55) * 100 : 0;
  return Math.max(100, Math.min(280, fast + waddle));
}

export type Cause = "wall" | "self";

export type Sim = {
  cols: number;
  rows: number;
  snake: Cell[];
  prev: Cell[];
  dir: DirName;
  queue: DirName[];
  grow: number;
  eaten: number;
  food: Cell;
  wrap: boolean;
  champion: boolean;
  cause: Cause | null;
  tick: number;
};

export type StepResult =
  | { kind: "move" }
  | { kind: "eat"; eaten: number; win: boolean; tier: boolean }
  | { kind: "dead"; cause: Cause };

function keyOf(c: Cell): string {
  return `${c.x},${c.y}`;
}

function spawnFood(sim: Sim, minDist: number): Cell {
  const taken = new Set(sim.snake.map(keyOf));
  const open: Cell[] = [];
  for (let y = 0; y < sim.rows; y++) {
    for (let x = 0; x < sim.cols; x++) {
      if (!taken.has(`${x},${y}`)) open.push({ x, y });
    }
  }
  if (open.length === 0) return { x: 0, y: 0 };
  const head = sim.snake[0];
  let pool = open;
  if (minDist > 0) {
    const far = open.filter(
      (c) => Math.abs(c.x - head.x) + Math.abs(c.y - head.y) >= minDist,
    );
    if (far.length > 0) pool = far;
  }
  return pool[Math.floor(Math.random() * pool.length)]!;
}

export function createSim(cols: number, rows: number, wrap: boolean, dir: DirName = "right"): Sim {
  const d = DIRS[dir];
  const cx = Math.floor(cols / 2);
  const cy = Math.floor(rows / 2);
  const head =
    dir === "right"
      ? { x: 3, y: cy }
      : dir === "left"
        ? { x: cols - 4, y: cy }
        : dir === "down"
          ? { x: cx, y: 3 }
          : { x: cx, y: rows - 4 };
  const snake: Cell[] = [];
  for (let i = 0; i < 4; i++) {
    snake.push({ x: head.x - d.x * i, y: head.y - d.y * i });
  }
  const sim: Sim = {
    cols,
    rows,
    snake,
    prev: snake.map((c) => ({ ...c })),
    dir,
    queue: [],
    grow: 0,
    eaten: 0,
    food: { x: 0, y: 0 },
    wrap,
    champion: false,
    cause: null,
    tick: 0,
  };
  sim.food = spawnFood(sim, 4);
  return sim;
}

export function queueDir(sim: Sim, dir: DirName): void {
  const last = sim.queue.length > 0 ? sim.queue[sim.queue.length - 1]! : sim.dir;
  if (dir === last) return;
  const a = DIRS[dir];
  const b = DIRS[last];
  if (a.x === -b.x && a.y === -b.y) return;
  if (sim.queue.length >= 2) sim.queue[1] = dir;
  else sim.queue.push(dir);
}

export function step(sim: Sim): StepResult {
  if (sim.queue.length > 0) {
    const next = sim.queue.shift()!;
    const cur = DIRS[sim.dir];
    const n = DIRS[next];
    if (n.x !== -cur.x || n.y !== -cur.y) sim.dir = next;
  }
  const d = DIRS[sim.dir];
  const head = sim.snake[0]!;
  let nx = head.x + d.x;
  let ny = head.y + d.y;
  if (sim.wrap) {
    nx = (nx + sim.cols) % sim.cols;
    ny = (ny + sim.rows) % sim.rows;
  } else if (nx < 0 || ny < 0 || nx >= sim.cols || ny >= sim.rows) {
    sim.cause = "wall";
    return { kind: "dead", cause: "wall" };
  }

  const eating = nx === sim.food.x && ny === sim.food.y;
  if (eating) sim.grow += 1;
  const growing = sim.grow > 0;

  for (let i = 0; i < sim.snake.length; i++) {
    if (!growing && i === sim.snake.length - 1) continue;
    const part = sim.snake[i]!;
    if (part.x === nx && part.y === ny) {
      sim.cause = "self";
      if (eating) sim.grow -= 1;
      return { kind: "dead", cause: "self" };
    }
  }

  sim.prev = sim.snake.map((c) => ({ ...c }));
  sim.snake.unshift({ x: nx, y: ny });
  if (growing) sim.grow -= 1;
  else sim.snake.pop();
  sim.tick += 1;

  if (eating) {
    const before = gutIndex(sim.eaten);
    sim.eaten += 1;
    const tier = gutIndex(sim.eaten) !== before;
    const win = !sim.champion && sim.eaten >= GOAL;
    if (win) sim.champion = true;
    sim.food = spawnFood(sim, 0);
    return { kind: "eat", eaten: sim.eaten, win, tier };
  }
  return { kind: "move" };
}
