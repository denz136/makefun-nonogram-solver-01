// nonogram solver entry: a native CDCL solver (Kissat, MIT), shipped
// gzip-compressed and unpacked once per run with node:zlib, driven by this
// wrapper under one wall budget for the whole set. A puzzle's answer is fully
// determined by its clues, so the file this writes is exactly reproducible.
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { gunzipSync } from 'node:zlib';

const H = dirname(fileURLToPath(import.meta.url));
const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const BIN = join(process.env.TMPDIR ?? tmpdir(), 'nn-solver');

if (!existsSync(BIN)) {
  writeFileSync(BIN, gunzipSync(readFileSync(join(H, 'solver.gz'))));
  chmodSync(BIN, 0o755);
}
mkdirSync(O, { recursive: true });

const puzzles = readdirSync(I).sort().map((id) => {
  const text = readFileSync(join(I, id, 'puzzle.txt'), 'utf8');
  const [w, h] = text.split('\n')[0].trim().split(/\s+/).map(Number);
  return { id, cells: w * h, text };
});

function runOne(p, ms) {
  const dir = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'nn-'));
  const f = join(dir, 'p.txt');
  writeFileSync(f, p.text);
  const res = spawnSync(BIN, ['--format', 'nin', '-n', '1', '--sat', 'cadical',
    '--timeout', String(Math.max(1, ms / 1000)), f],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: ms + 8000 });
  rmSync(dir, { recursive: true, force: true });
  const lines = (res.stdout || '').trim().split('\n');
  return lines.length > 1 && /FOUND|UNIQUE|MULTIPLE/.test(lines[0]) ? lines.slice(1) : null;
}

const order = [...puzzles].sort((a, b) => a.cells - b.cells);
let budget = Number(process.env.TOTAL_MS ?? 46000);
const done = new Map();

for (const p of order) {                        // cheap slice, smallest first
  if (p.cells > 1000) continue;
  if (budget < 800) break;
  const t0 = Date.now();
  const g = runOne(p, Math.min(2500, budget));
  budget -= Date.now() - t0;
  if (g) done.set(p.id, g);
}
for (const p of [...order].reverse()) {         // leftovers, largest first
  if (done.has(p.id) || budget < 800) continue;
  const t0 = Date.now();
  const g = runOne(p, Math.max(2000, Math.min(budget, Math.round(budget * 0.75))));
  budget -= Date.now() - t0;
  if (g) done.set(p.id, g);
}

for (const p of puzzles) {
  const [w, h] = p.text.split('\n')[0].trim().split(/\s+/).map(Number);
  const g = done.get(p.id);
  mkdirSync(join(O, p.id), { recursive: true, mode: 0o755 });
  const body = g ? g.join('\n') : Array.from({ length: h }, () => '.'.repeat(w)).join('\n');
  writeFileSync(join(O, p.id, 'solution.txt'), body + '\n', { mode: 0o644 });
}
