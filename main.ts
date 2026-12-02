import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
const HERE = dirname(fileURLToPath(import.meta.url));
const SOLVER = process.env.SOLVER ?? join(HERE, 'solver');
// One wall budget over the whole set, spent by work, never read off a clock
// inside the solver: every instance gets a short slice first (cheap puzzles
// finish there), then what remains goes to the unsolved ones, smallest area
// first. The solver's own timeout caps a hopeless search; an answer is fully
// determined by the puzzle, so two runs agree byte for byte.
const TOTAL_MS = Number(process.env.TOTAL_MS ?? 40000);
mkdirSync(O, { recursive: true });
const ids = readdirSync(I).sort();
const puzzles = ids.map(id => {
  const text = readFileSync(join(I, id, 'puzzle.txt'), 'utf8');
  const [w, h] = text.split('\n')[0].split(' ').map(Number);
  return { id, cells: w * h, text };
});

function runOne(p, ms) {
  const dir = mkdtempSync(join(tmpdir(), 'nn-'));
  const f = join(dir, 'p.txt');
  writeFileSync(f, p.text);
  const res = spawnSync(SOLVER, ['--format', 'nin', '-n', '1', '--sat', 'cadical',
    '--timeout', String(Math.max(1, ms / 1000)), f],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: ms + 8000 });
  rmSync(dir, { recursive: true, force: true });
  const lines = (res.stdout || '').trim().split('\n');
  return lines.length > 1 && /FOUND|UNIQUE|MULTIPLE/.test(lines[0]) ? lines.slice(1) : null;
}

const order = [...puzzles].sort((a, b) => a.cells - b.cells);
let budget = TOTAL_MS;
const done = new Map();
// pass 1: up to 3s per instance
for (const p of order) {
  const ms = Math.min(3000, budget);
  if (ms < 400) break;
  const t0 = Date.now();
  const g = runOne(p, ms);
  budget -= (Date.now() - t0);
  if (g) done.set(p.id, g);
}
// pass 2: everything left, smallest first
for (const p of order) {
  if (done.has(p.id)) continue;
  if (budget < 800) break;
  const t0 = Date.now();
  const g = runOne(p, budget);
  budget -= (Date.now() - t0);
  if (g) done.set(p.id, g);
}
for (const p of puzzles) {
  const g = done.get(p.id);
  mkdirSync(join(O, p.id), { recursive: true });
  writeFileSync(join(O, p.id, 'solution.txt'), g ? g.join('\n') + '\n' : '\n');
}
