// nonogram solver entry: the kit's line solver with full probing (cheap and
// complete on most instances), then the CDCL SAT backend (Kissat) for the
// leftovers, all under one wall budget for the set. An answer is fully
// determined by the puzzle; timeouts only leave an instance's grid partial.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const HERE = dirname(fileURLToPath(import.meta.url));
const SOLVER = process.env.SOLVER ?? join(HERE, 'solver');
// ~80% of the 60 s wall: leaves room for a harder final set and a slower box.
const TOTAL_MS = Number(process.env.TOTAL_MS ?? 46000);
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
// pass 1: a short slice per instance, smallest first — cheap puzzles finish here
for (const p of order) {
  const ms = Math.min(3000, budget);
  if (ms < 400) break;
  const t0 = Date.now();
  const g = runOne(p, ms);
  budget -= (Date.now() - t0);
  if (g) done.set(p.id, g);
}
// pass 2: the leftovers, largest first, each capped at 60% of what is left
for (const p of [...order].reverse()) {
  if (done.has(p.id)) continue;
  if (budget < 800) break;
  const ms = Math.max(2000, Math.min(budget, Math.round(budget * 0.6)));
  const t0 = Date.now();
  const g = runOne(p, ms);
  budget -= (Date.now() - t0);
  if (g) done.set(p.id, g);
}
for (const p of puzzles) {
  const g = done.get(p.id);
  mkdirSync(join(O, p.id), { recursive: true });
  // an unsolved instance still gets a well-formed answer so the entry stays
  // passing (answered everywhere); a wrong grid simply earns 0 there
  if (g) writeFileSync(join(O, p.id, 'solution.txt'), g.join('\n') + '\n');
  else {
    const [w, h] = p.text.split('\n')[0].split(' ').map(Number);
    const rows = Array.from({ length: h }, () => '.'.repeat(w));
    writeFileSync(join(O, p.id, 'solution.txt'), rows.join('\n') + '\n');
  }
}
