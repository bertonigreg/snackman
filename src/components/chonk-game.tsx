import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Pause,
  Volume2,
  VolumeX,
} from "lucide-react";
import bitUrl from "@/assets/game/cheezit.png";
import slim0 from "@/assets/game/head-slim-0.png";
import slim1 from "@/assets/game/head-slim-1.png";
import slim2 from "@/assets/game/head-slim-2.png";
import slim3 from "@/assets/game/head-slim-3.png";
import fat0 from "@/assets/game/head-fat-0.png";
import fat1 from "@/assets/game/head-fat-1.png";
import fat2 from "@/assets/game/head-fat-2.png";
import fat3 from "@/assets/game/head-fat-3.png";
import winUrl from "@/assets/game/win.jpg";
import {
  resumeAudio,
  setMuted,
  sfxDie,
  sfxEat,
  sfxTick,
  sfxTier,
  sfxWin,
  unlockAudio,
} from "@/game/audio";
import { burst, draw, freshFx, updateFx, type Art, type Fx, type View } from "@/game/draw";
import {
  GOAL,
  createSim,
  gutName,
  queueDir,
  step,
  stepMs,
  type Cause,
  type DirName,
  type Sim,
  type StepResult,
} from "@/game/sim";

type Phase = "title" | "play" | "pause" | "dead" | "win";

type Stats = {
  eaten: number;
  best: number;
  name: string;
  cause: Cause | null;
  champion: boolean;
};

type Save = { best: number; wrap: boolean; muted: boolean };

const KEY = "chonk-v1";
const SLIM_SRC = [slim0, slim1, slim2, slim3];
const FAT_SRC = [fat0, fat1, fat2, fat3];

declare global {
  interface Window {
    __chonk?: {
      start: (dir?: DirName) => void;
      turn: (dir: DirName) => void;
      get: () => {
        dir: DirName;
        head: { x: number; y: number };
        eaten: number;
        phase: Phase;
        len: number;
        wrap: boolean;
      } | null;
    };
  }
}

function loadSave(): Save {
  const blank: Save = { best: 0, wrap: false, muted: false };
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return blank;
    const p = JSON.parse(raw) as Partial<Save>;
    return {
      best: typeof p.best === "number" && p.best > 0 ? Math.floor(p.best) : 0,
      wrap: Boolean(p.wrap),
      muted: Boolean(p.muted),
    };
  } catch {
    return blank;
  }
}

function writeSave(save: Save) {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    /* private mode */
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(src));
    img.src = src;
  });
}

export function ChonkGame() {
  const shellRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const phaseRef = useRef<Phase>("title");
  const simRef = useRef<Sim | null>(null);
  const viewRef = useRef<View | null>(null);
  const fxRef = useRef<Fx>(freshFx());
  const artRef = useRef<Art>({ slim: [], fat: [], bit: null });
  const accRef = useRef(0);
  const wrapRef = useRef(false);
  const bestRef = useRef(0);
  const mutedRef = useRef(false);
  const reducedRef = useRef(false);
  const apiRef = useRef({
    begin: (_dir: DirName) => {},
    onDir: (_dir: DirName) => {},
    onResult: (_result: StepResult) => {},
  });

  const [phase, setPhase] = useState<Phase>("title");
  const [wrap, setWrap] = useState(false);
  const [muted, setMutedState] = useState(false);
  const [stats, setStats] = useState<Stats>({
    eaten: 0,
    best: 0,
    name: "Peckish",
    cause: null,
    champion: false,
  });

  const swipe = useRef<{ id: number; x: number; y: number; t: number } | null>(null);

  function persist(next?: Partial<Save>) {
    writeSave({
      best: next?.best ?? bestRef.current,
      wrap: next?.wrap ?? wrapRef.current,
      muted: next?.muted ?? mutedRef.current,
    });
  }

  function commitPhase(next: Phase) {
    phaseRef.current = next;
    setPhase(next);
  }

  function begin(dir: DirName) {
    unlockAudio();
    const view = viewRef.current;
    if (!view) return;
    simRef.current = createSim(view.cols, view.rows, wrapRef.current, dir);
    fxRef.current = freshFx();
    accRef.current = 0;
    commitPhase("play");
    setStats((s) => ({
      ...s,
      eaten: 0,
      name: gutName(0),
      cause: null,
      champion: false,
    }));
  }

  function onDir(dir: DirName) {
    unlockAudio();
    if (phaseRef.current === "title" || phaseRef.current === "dead") {
      begin(dir);
      return;
    }
    if (phaseRef.current !== "play") return;
    const sim = simRef.current;
    if (sim) queueDir(sim, dir);
  }

  function onResult(result: StepResult) {
    const sim = simRef.current;
    const view = viewRef.current;
    if (!sim || !view) return;
    if (result.kind === "move") {
      if (!mutedRef.current) sfxTick(Math.min(1, sim.eaten / GOAL));
      return;
    }
    if (result.kind === "eat") {
      if (!mutedRef.current) sfxEat(sim.eaten);
      navigator.vibrate?.(12);
      const head = sim.snake[0]!;
      const x = view.pad + (head.x + 0.5) * view.cell;
      const y = view.pad + (head.y + 0.5) * view.cell;
      burst(fxRef.current, x, y);
      fxRef.current.munch = { x: head.x, y: head.y, t: 0 };
      if (result.tier) {
        fxRef.current.shake = 10;
        fxRef.current.pops.push({ x: view.w / 2, y: view.h * 0.28, t: 0, text: gutName(sim.eaten) });
        if (!mutedRef.current) sfxTier();
      }
      const best = Math.max(bestRef.current, sim.eaten);
      bestRef.current = best;
      persist({ best });
      setStats({
        eaten: sim.eaten,
        best,
        name: gutName(sim.eaten),
        cause: null,
        champion: sim.champion,
      });
      if (result.win) {
        fxRef.current.shake = 14;
        if (!mutedRef.current) sfxWin();
        navigator.vibrate?.([16, 30, 16, 30, 40]);
        commitPhase("win");
      }
      return;
    }
    fxRef.current.shake = 16;
    if (!mutedRef.current) sfxDie();
    navigator.vibrate?.([24, 40, 36]);
    setStats((s) => ({
      ...s,
      eaten: sim.eaten,
      name: gutName(sim.eaten),
      cause: result.cause,
      champion: sim.champion,
    }));
    commitPhase("dead");
  }

  apiRef.current.begin = begin;
  apiRef.current.onDir = onDir;
  apiRef.current.onResult = onResult;

  useEffect(() => {
    const save = loadSave();
    bestRef.current = save.best;
    wrapRef.current = save.wrap;
    mutedRef.current = save.muted;
    setMuted(save.muted);
    setWrap(save.wrap);
    setMutedState(save.muted);
    setStats((s) => ({ ...s, best: save.best }));
    if (simRef.current && phaseRef.current === "title") simRef.current.wrap = save.wrap;
  }, []);

  useEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;
    const block = (e: TouchEvent) => e.preventDefault();
    shell.addEventListener("touchmove", block, { passive: false });
    return () => shell.removeEventListener("touchmove", block);
  }, []);

  useEffect(() => {
    reducedRef.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let cancelled = false;
    Promise.all([...SLIM_SRC, ...FAT_SRC, bitUrl].map((src) => loadImage(src)))
      .then((imgs) => {
        if (cancelled) return;
        artRef.current = {
          slim: imgs.slice(0, 4),
          fat: imgs.slice(4, 8),
          bit: imgs[8] ?? null,
        };
      })
      .catch(() => {});

    const board = boardRef.current;
    const canvas = canvasRef.current;
    if (!board || !canvas) return;

    const fit = () => {
      const bw = board.clientWidth;
      const bh = board.clientHeight;
      if (bw < 40 || bh < 40) return;
      const locked =
        phaseRef.current === "play" ||
        phaseRef.current === "pause" ||
        phaseRef.current === "dead" ||
        phaseRef.current === "win";
      if (locked && viewRef.current) {
        const { w, h } = viewRef.current;
        const scale = Math.min(bw / w, bh / h);
        canvas.style.width = `${Math.floor(w * scale)}px`;
        canvas.style.height = `${Math.floor(h * scale)}px`;
        return;
      }
      const cols = 13;
      let cell = Math.max(16, Math.floor(Math.min(bw / (cols + 1.7), bh / (13 + 1.7))));
      let rows = Math.max(12, Math.min(18, Math.floor((bh - cell * 1.7) / cell)));
      cell = Math.max(16, Math.floor(Math.min(bw / (cols + 1.7), bh / (rows + 1.7))));
      const pad = Math.round(cell * 0.85);
      const w = cols * cell + pad * 2;
      const h = rows * cell + pad * 2;
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      viewRef.current = { cell, pad, cols, rows, w, h, dpr };
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      const scale = Math.min(1, bw / w, bh / h);
      canvas.style.width = `${Math.floor(w * scale)}px`;
      canvas.style.height = `${Math.floor(h * scale)}px`;
      if (!simRef.current || simRef.current.cols !== cols || simRef.current.rows !== rows) {
        simRef.current = createSim(cols, rows, wrapRef.current, "right");
      }
    };

    fit();
    const ro = new ResizeObserver(() => fit());
    ro.observe(board);

    let last = performance.now();
    let raf = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const view = viewRef.current;
      const ctx = canvas.getContext("2d");
      if (view && ctx) {
        const sim = simRef.current;
        if (phaseRef.current === "play" && sim) {
          accRef.current += dt;
          const interval = stepMs(sim.eaten) / 1000;
          if (accRef.current >= interval) {
            accRef.current = 0;
            const result = step(sim);
            apiRef.current.onResult(result);
          }
        }
        updateFx(fxRef.current, dt);
        const interval = stepMs(sim?.eaten ?? 0) / 1000;
        const alpha =
          phaseRef.current === "play" ? Math.min(1, accRef.current / interval) : 1;
        draw(ctx, simRef.current, artRef.current, fxRef.current, alpha, view, reducedRef.current);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const onKey = (e: KeyboardEvent) => {
      const map: Record<string, DirName> = {
        ArrowUp: "up",
        KeyW: "up",
        ArrowDown: "down",
        KeyS: "down",
        ArrowLeft: "left",
        KeyA: "left",
        ArrowRight: "right",
        KeyD: "right",
      };
      const dir = map[e.code];
      if (dir) {
        e.preventDefault();
        apiRef.current.onDir(dir);
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        if (phaseRef.current === "play") commitPhase("pause");
        else if (phaseRef.current === "pause") {
          unlockAudio();
          commitPhase("play");
        }
        return;
      }
      if (e.code === "Enter" && (phaseRef.current === "title" || phaseRef.current === "dead")) {
        e.preventDefault();
        apiRef.current.begin("right");
      }
    };
    const onVis = () => {
      if (document.hidden && phaseRef.current === "play") commitPhase("pause");
      else resumeAudio();
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("visibilitychange", onVis);

    window.__chonk = {
      start: (dir) => apiRef.current.begin(dir ?? "right"),
      turn: (dir) => apiRef.current.onDir(dir),
      get: () => {
        const sim = simRef.current;
        const head = sim?.snake[0];
        if (!sim || !head) return null;
        return {
          dir: sim.dir,
          head: { x: head.x, y: head.y },
          eaten: sim.eaten,
          phase: phaseRef.current,
          len: sim.snake.length,
          wrap: sim.wrap,
        };
      },
    };

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("visibilitychange", onVis);
      if (window.__chonk) delete window.__chonk;
    };
  }, []);

  function onPointerDown(e: React.PointerEvent) {
    const target = e.target as HTMLElement;
    if (target.closest("button")) return;
    swipe.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
  }

  function onPointerUp(e: React.PointerEvent) {
    const s = swipe.current;
    if (!s || s.id !== e.pointerId) return;
    swipe.current = null;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.hypot(dx, dy) < 24) return;
    if (performance.now() - s.t > 800) return;
    const dir: DirName =
      Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
    onDir(dir);
  }

  function toggleMute() {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    setMutedState(next);
    if (!next) unlockAudio();
    persist({ muted: next });
  }

  function toggleWrap(next: boolean) {
    wrapRef.current = next;
    setWrap(next);
    if (simRef.current && phaseRef.current === "title") simRef.current.wrap = next;
    persist({ wrap: next });
  }

  const status =
    phase === "win"
      ? "He won the invitational."
      : phase === "dead"
        ? stats.cause === "self"
          ? "He ran into his own stomach."
          : "The curb got him."
        : phase === "pause"
          ? "Paused."
          : "";

  const face = stats.eaten / GOAL >= 0.5 ? fat2 : slim2;

  return (
    <div
      className="shell"
      ref={shellRef}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        swipe.current = null;
      }}
    >
      <p className="sr" aria-live="polite">
        {status}
      </p>
      <header className="hud">
        <div className="hud-top">
          <p className="brand">Snackman</p>
          <div className="hud-actions">
            {phase === "play" && (
              <button type="button" className="icon-btn" aria-label="Pause" onClick={() => commitPhase("pause")}>
                <Pause />
              </button>
            )}
            <button
              type="button"
              className="icon-btn"
              aria-label={muted ? "Unmute" : "Mute"}
              onClick={toggleMute}
            >
              {muted ? <VolumeX /> : <Volume2 />}
            </button>
          </div>
        </div>
        <div className="hud-row">
          <div className="score">
            <img src={bitUrl} alt="" />
            <span>
              {stats.eaten}
              {stats.champion ? "" : `/${GOAL}`}
            </span>
          </div>
          <div
            className="meter"
            style={{ ["--fill" as string]: String(Math.min(1, stats.eaten / GOAL)) }}
            aria-hidden="true"
          >
            <span />
          </div>
          <p className="gut">{stats.name}</p>
        </div>
        <p className="best">
          Best {stats.best}
          {wrap ? " · Wrap" : " · Curbs"}
        </p>
      </header>

      <div className="board" ref={boardRef}>
        <canvas ref={canvasRef} aria-hidden="true" />
      </div>

      <div className="pad">
        <button type="button" className="pad-btn pad-up" aria-label="Up" onPointerDown={(e) => { e.stopPropagation(); onDir("up"); }}>
          <ChevronUp />
        </button>
        <button type="button" className="pad-btn pad-left" aria-label="Left" onPointerDown={(e) => { e.stopPropagation(); onDir("left"); }}>
          <ChevronLeft />
        </button>
        <button type="button" className="pad-btn pad-down" aria-label="Down" onPointerDown={(e) => { e.stopPropagation(); onDir("down"); }}>
          <ChevronDown />
        </button>
        <button type="button" className="pad-btn pad-right" aria-label="Right" onPointerDown={(e) => { e.stopPropagation(); onDir("right"); }}>
          <ChevronRight />
        </button>
      </div>

      {phase !== "play" && (
        <div className={phase === "win" ? "overlay win" : "overlay"}>
          <div className="overlay-bar">
            <button
              type="button"
              className="icon-btn"
              aria-label={muted ? "Unmute" : "Mute"}
              onClick={toggleMute}
            >
              {muted ? <VolumeX /> : <Volume2 />}
            </button>
          </div>
          {phase === "title" && (
            <div className="card">
              <img className="hero" src={slim2} alt="" />
              <p className="kicker">Cape Cod</p>
              <h1>Snackman</h1>
              <p className="lede">
                Swipe the lot. Eat the Cheez-Its. He gets fatter every bite. Sixteen wins the invitational.
              </p>
              <div className="seg" role="group" aria-label="Board edges">
                <button type="button" aria-pressed={!wrap} onClick={() => toggleWrap(false)}>
                  Curbs
                </button>
                <button type="button" aria-pressed={wrap} onClick={() => toggleWrap(true)}>
                  Wrap
                </button>
              </div>
              <button type="button" className="go" onClick={() => begin("right")}>
                Play
              </button>
              <p className="hint">Best {stats.best} · swipe, the pad, or arrows</p>
            </div>
          )}

          {phase === "pause" && (
            <div className="card">
              <p className="kicker">Holding the cart</p>
              <h2 className="h-win">Paused</h2>
              <p className="sub">
                {stats.eaten} Cheez-Its. {stats.name}.
              </p>
              <button
                type="button"
                className="go"
                onClick={() => {
                  unlockAudio();
                  commitPhase("play");
                }}
              >
                Resume
              </button>
            </div>
          )}

          {phase === "dead" && (
            <div className="card">
              <img className="face" src={face} alt="" />
              <h2 className="h-win">
                {stats.champion
                  ? "The champ is down."
                  : stats.cause === "self"
                    ? "He ran into his own stomach."
                    : "The curb got him."}
              </h2>
              <p className="sub">
                {stats.eaten} Cheez-Its. {stats.name}.
              </p>
              <button type="button" className="go" onClick={() => begin("right")}>
                Again
              </button>
            </div>
          )}

          {phase === "win" && (
            <>
              <p className="kicker">Cape Cod Invitational</p>
              <h2 className="h-win">He won.</h2>
              <div className="plaque">
                <img
                  src={winUrl}
                  alt="Fist in the air, trophy in the other hand, celebrating in the parking lot."
                />
              </div>
              <p className="sub">{stats.eaten} Cheez-Its. Fully stuffed.</p>
              <div className="actions">
                <button type="button" className="go" onClick={() => begin("right")}>
                  Run it back
                </button>
                <button
                  type="button"
                  className="ghost"
                  onClick={() => {
                    unlockAudio();
                    commitPhase("play");
                  }}
                >
                  Keep eating
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
