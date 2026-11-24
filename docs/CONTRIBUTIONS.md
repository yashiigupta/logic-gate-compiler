# Contributions

The project was split by compiler module so that each member owns complete phases end to end.
Each member authored 10 of the 50 commits (20% each).

| Member | Area | Commits |
|---|---|---|
| Yashi Gupta | Front end and tooling | 10 |
| Vaiditya Tanwar | Middle end: IR and optimization | 10 |
| Yash Lunawat | Interactive visualization | 10 |
| Prabhat Kumar | Semantic analysis and testing | 10 |
| Rishabh Gusain | Back end and verification | 10 |

## Yashi Gupta: Front end and tooling

Lexer (`lexer.js`), recursive-descent parser with panic-mode recovery (`parser.js`), the pipeline driver (`pipeline.js`), the `lgc` command-line compiler (`bin/lgc.js`), npm scripts, the language specification and architecture docs, the README, and the report's abstract, introduction and references.

**Commits**

- project setup: readme and gitignore
- lexer: scanner for keywords, identifiers, constants and symbols with line/col errors
- parser: recursive-descent parser with precedence levels and panic-mode recovery
- pipeline: driver that runs all six phases and stops at the first error
- lexer, parser: add XNOR operator at XOR precedence
- add package.json with npm test/start scripts
- report: IEEE skeleton, abstract, introduction, references
- readme: document new phases, targets, UI features, report and team
- cli: lgc command-line compiler with targets, phase dumps and gcc-style errors
- docs: language specification and architecture overview

**Be ready to explain**

- How the scanner groups characters into tokens and tracks line/column
- Why keywords are case-insensitive but identifiers are not
- How each grammar rule becomes one parser function, and how precedence comes from the rule order
- Panic-mode recovery: skip to the next `;`
- Why the driver stops at the first failing phase
- How `lgc` loads the browser files into Node and what its exit codes mean

## Vaiditya Tanwar: Middle end: IR and optimization

Three-address code generation and the IR interpreter (`ir.js`), the peephole optimizer (`optimizer.js`), Quine–McCluskey minimization (`minimizer.js`) and the K-map view, the constant-output warning, NAND technology mapping (`techmap.js`), the viva notes, and the report's methodology section.

**Commits**

- ir: three-address code generator and IR interpreter
- optimizer: constant folding, algebraic laws, CSE and dead-code elimination
- docs: viva notes for each phase
- ir, optimizer, codegen: support XNOR (eval, x XNOR x/0/1 rules, verilog)
- add Quine-McCluskey minimizer for minimal SOP per output
- optimizer: complement law + warn when an output is constant
- ui: K-map / SOP tab showing Quine-McCluskey result per output
- report: methodology, language grammar and per-phase architecture
- docs: viva notes for XNOR, complement law, QM, targets and simulator
- techmap: NAND-only technology mapping with inverter-pair removal and gate-level netlist

**Be ready to explain**

- Why TAC has at most one operator per instruction, and how temporaries are created
- Each optimizer rule and why the passes repeat to a fixed point
- CSE with commutative operand ordering; dead-code elimination as a backward liveness walk
- Quine–McCluskey: minterms → prime implicants → essential primes → cover
- The NAND patterns for each operator and the inverter-pair clean-up
- How `runIR` is reused for truth tables, equivalence, QM and the simulator

## Yash Lunawat: Interactive visualization

The editor and phase renderers (`app.js`), the SVG parse tree and circuit diagram (`diagrams.js`), the target code view with copy/download, the simulator, share links, light/dark themes and the redesign (`style.css`), pipeline navigation, the gate-mix and depth view, and the CSV/JSON/DOT exports.

**Commits**

- ui: editor, phase tabs and renderers for every phase
- ui: SVG parse tree and circuit diagram
- ui: target code tab with Verilog/VHDL/C switcher, copy and download
- ui: interactive simulator tab (toggle inputs, outputs update live)
- ui: share button encodes the program in the URL hash
- ui: dark mode toggle (remembers choice, follows system default)
- ui: redesign - datasheet light theme, PCB dark theme, copper = logic 1
- ui: pipeline trace doubles as navigation, per-phase views and header
- optimizer view: critical-path depth, NAND cost and gate-mix chart
- ui: export truth table as CSV and AST as JSON or Graphviz DOT

**Be ready to explain**

- How the UI calls `compile()` and renders each phase from its result
- How the circuit diagram assigns each gate a column (1 + deepest input)
- How the simulator re-runs the optimized IR when an input is toggled
- How share links encode the program in the URL hash
- How critical-path depth and the gate mix are computed

## Prabhat Kumar: Semantic analysis and testing

The semantic analyser and symbol table (`semantic.js`), Levenshtein did-you-mean diagnostics, the editor gutter and click-to-jump error navigation, the example programs, the test suite (`tests/run_tests.js`, 54 tests), and the report's literature review, contributions and future-scope sections.

**Commits**

- semantic: symbol table and checks for undefined, double and input assignments
- examples: valid circuits and one program per error type
- tests: automated tests for every phase
- ui: line-number gutter with error markers, click a message to jump to it
- examples: majority, XNOR parity, 2-to-4 decoder, 2-bit comparator
- tests: XNOR, complement law, Quine-McCluskey, VHDL and C targets
- report: contributions, future scope, conclusion; build PDF
- semantic: suggest the closest declared name for misspelt signals
- tests: NAND mapping, diagnostics, depth, testbench and CLI (52 tests)
- report: literature review, five-member contributions, NAND/testbench/CLI results; readme and contributions doc

**Be ready to explain**

- Every semantic check and why use-before-assignment also prevents combinational loops
- What goes into the symbol table for each signal
- Errors vs warnings, and why every message carries line and column
- How the did-you-mean hint picks a suggestion (edit distance threshold)
- How the test suite loads the compiler and what each group of tests covers

## Rishabh Gusain: Back end and verification

The Verilog, VHDL and C generators and the truth table/equivalence check (`codegen.js`), the self-checking testbench generator, Icarus Verilog verification (`scripts/verify-hdl.sh`), CI and GitHub Pages, the ripple-carry adder and seven-segment examples, syntax highlighting, and the report's results section.

**Commits**

- codegen: Verilog module, truth table and equivalence check
- codegen: add VHDL target (dataflow architecture, escapes reserved names)
- codegen: add C target that simulates the circuit and prints its truth table
- ci: run tests, compile generated C, deploy demo to GitHub Pages
- report: results, correctness checks, optimization and error tables
- report: align contributions with history, fix table width, rebuild PDF
- codegen: self-checking Verilog testbench generated from the truth table
- ci: simulate every example's Verilog and NAND netlist in Icarus Verilog
- examples: 4-bit ripple-carry adder and BCD to 7-segment decoder
- ui: syntax highlighting for IR, Verilog, VHDL and C views

**Be ready to explain**

- How each target is generated from the same optimized TAC
- Why VHDL needs `\out\` and C keywords get a trailing `_`
- How the truth table proves the optimized circuit equals the original
- What the testbench does for each row and how Icarus Verilog runs it
- What the CI workflow checks on every push
