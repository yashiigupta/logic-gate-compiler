# Architecture

```mermaid
flowchart LR
  SRC[source .lg] --> LEX[1 Lexer<br/>lexer.js]
  LEX -- tokens --> PAR[2 Parser<br/>parser.js]
  PAR -- AST --> SEM[3 Semantic<br/>semantic.js]
  SEM -- symbol table --> IR[4 IR generator<br/>ir.js]
  IR -- TAC --> OPT[5 Optimizer<br/>optimizer.js]
  OPT -- optimized TAC --> QM[5b Quine–McCluskey<br/>minimizer.js]
  OPT --> TM[6a NAND mapping<br/>techmap.js]
  OPT --> CG[6 Code generation<br/>codegen.js]
  TM --> CG
  CG --> V[Verilog] & VH[VHDL] & C[C] & N[NAND netlist] & TB[Testbench]
```

## Design decisions

**One intermediate representation.** Every back end reads the same three-address
code: `{ dest, op, args }`. Adding a target means writing one function over that list.

**The IR is executable.** `runIR` in `ir.js` evaluates TAC for one input vector. The
truth table, the optimizer's equivalence proof, Quine–McCluskey, the NAND-mapping check
and the simulator all reuse it, so there is one definition of what a circuit means.

**Phases are pure functions.** Each phase takes the previous phase's output and returns
a new value plus a list of diagnostics. The driver (`pipeline.js`) stops at the first
phase with errors. The browser UI and the CLI only call `compile(source)`.

**No build step.** The compiler is plain JavaScript loaded with `<script>` tags. Node.js
loads the same files into a sandbox (`src/node/loader.js`) for the CLI and the tests,
so the browser and the command line can never disagree.

## Verification layers

| Layer | What it checks | Where |
|---|---|---|
| Unit tests | each phase on hand-written inputs | `tests/run_tests.js` |
| Equivalence proof | optimized IR == original IR on every row | `codegen.js` |
| NAND check | mapped netlist == optimized IR on every row | `codegen.js` |
| HDL simulation | generated Verilog and NAND netlist pass a generated testbench in Icarus Verilog | `scripts/verify-hdl.sh` |
| C build | generated C compiles with `-Wall -Werror` and runs | `scripts/verify-hdl.sh` |

## Complexity

For a program with *n* instructions and *k* inputs: lexing, parsing, semantic analysis
and IR generation are O(*n*). Each optimizer round is O(*n*) with hash maps, for at
most 10 rounds. Truth tables are O(*n* · 2^*k*), which is why they are capped at 1024
rows and Quine–McCluskey at 10 inputs.
