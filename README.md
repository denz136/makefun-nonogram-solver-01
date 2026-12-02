# Nonogram solver — make.fun bounty entry

Entry for the make.fun bounty **Build the best nonogram solver, 2 December 2026**
([bounty page](https://make.fun/bounty/nonogram-solver-01-run-20261202)).

[![make.fun](https://img.shields.io/badge/make.fun-bounty-8B5CF6)](https://make.fun)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![node 22](https://img.shields.io/badge/node-22-339933)](https://nodejs.org)

`main.ts` is the entrypoint (Node 22). It drives a native CDCL solver
(Kissat, MIT, shipped xz-compressed in `solver.xz` and extracted at run time)
over the set's ten instances under one wall budget. Each instance is first
attacked with the solver's propagation + full probing (which settles most
draws), then with the SAT backend for the ones that need search.
