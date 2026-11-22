# ⚡ Logic Gate Compiler

A compiler for a small **boolean logic language**. You write a circuit as equations
(`out = (a AND b) OR NOT c;`). The compiler runs all six classic compiler phases and
shows the output of each one live in the browser: tokens, parse tree, symbol table,
three-address code, optimized code, a **K-map** with the Quine–McCluskey minimal form,
target code in **Verilog, VHDL and C**, a **truth table**, a **circuit diagram** and a
live **simulator**.

📄 IEEE report: [`report/main.pdf`](report/main.pdf) (LaTeX source in `report/`).

---

## 🚀 Quick start

No installation or build step is needed. The app is plain HTML + JavaScript.

```bash
git clone <this-repo-url>
cd logic-gate-compiler
# Option 1: open index.html in any modern browser (double-click it)
# Option 2: serve it locally
python3 -m http.server 8000      # then open http://localhost:8000
```

**Run the automated tests** (requires Node.js 16+):

```bash
npm test            # or: node tests/run_tests.js
```

**Build the report** (needs [Tectonic](https://tectonic-typesetting.github.io)):

```bash
npm run build:report
```

**Deploy:** the CI workflow (`.github/workflows/ci.yml`) runs the tests, compiles the generated C
with gcc, and deploys the app to GitHub Pages on every push to `main` (set *Settings → Pages →
Source* to *GitHub Actions* once).
The compiler will be live at `https://<username>.github.io/<repo-name>/`.

---

## ✍️ The language

```text
# Full adder
INPUT a, b, cin;            # declare inputs
OUTPUT sum, cout;           # declare outputs

p    = a XOR b;             # internal wire (auto-declared on assignment)
sum  = p XOR cin;
cout = (a AND b) OR (p AND cin);
```

| Feature | Syntax |
|---|---|
| Operators | `NOT`, `AND`, `NAND`, `XOR`, `XNOR`, `OR`, `NOR` (case-insensitive) |
| Precedence (high → low) | `NOT` → `AND`/`NAND` → `XOR`/`XNOR` → `OR`/`NOR` |
| Constants | `0`, `1` |
| Grouping | `( ... )` |
| Comments | `# ...` or `// ...` |

### Grammar (EBNF)

```
program      → ( declaration | assignment )* EOF
declaration  → ( INPUT | OUTPUT ) IDENTIFIER ( "," IDENTIFIER )* ";"
assignment   → IDENTIFIER "=" or_expr ";"
or_expr      → xor_expr ( ( OR | NOR ) xor_expr )*
xor_expr     → and_expr ( ( XOR | XNOR ) and_expr )*
and_expr     → not_expr ( ( AND | NAND ) not_expr )*
not_expr     → NOT not_expr | primary
primary      → IDENTIFIER | CONSTANT | "(" or_expr ")"
```

---

## 🏗️ Architecture: the compiler pipeline

```
 source code
     │
     ▼
 ┌──────────────────────┐   tokens
 │ 1. Lexical Analysis  │───────────────►  Tokens table
 └──────────────────────┘
     ▼
 ┌──────────────────────┐   AST
 │ 2. Syntax Analysis   │───────────────►  Parse tree diagram
 └──────────────────────┘
     ▼
 ┌──────────────────────┐   symbol table
 │ 3. Semantic Analysis │───────────────►  Symbol table
 └──────────────────────┘
     ▼
 ┌──────────────────────┐   three-address code
 │ 4. IR Generation     │───────────────►  TAC listing
 └──────────────────────┘
     ▼
 ┌──────────────────────┐   optimized TAC
 │ 5. Optimization      │───────────────►  Before/after + change log
 └──────────────────────┘
     ▼
 ┌──────────────────────┐
 │ 6. Code Generation   │───────────────►  Verilog · Truth table · Circuit
 └──────────────────────┘
```

If a phase finds errors, compilation **stops at that phase**. The later phases are
marked *skipped*, just like in a real compiler.

| # | Phase | File | Input → Output | Key idea |
|---|---|---|---|---|
| 1 | Lexical | `src/compiler/lexer.js` | text → tokens | Character-by-character scanner |
| 2 | Syntax | `src/compiler/parser.js` | tokens → AST | Recursive-descent parser, panic-mode error recovery |
| 3 | Semantic | `src/compiler/semantic.js` | AST → symbol table | Scope/definition and assignment checks |
| 4 | IR | `src/compiler/ir.js` | AST → TAC | Post-order tree walk, temporaries `t1, t2…` |
| 5 | Optimization | `src/compiler/optimizer.js` | TAC → smaller TAC | Folding, algebraic laws, CSE, dead-code elimination |
| 5b | Minimization | `src/compiler/minimizer.js` | TAC → minimal SOP | Quine–McCluskey, essential primes, K-map |
| 6 | Code gen | `src/compiler/codegen.js` | TAC → Verilog, VHDL, C + truth table | IR interpreter proves optimized == original |
| – | Driver | `src/compiler/pipeline.js` | runs phases 1–6 | Stops at the first failing phase |

---

## 🛡️ Error handling (edge cases)

| Phase | Error | Example |
|---|---|---|
| Lexical | Unknown character (with a hint) | `a & b` → *Unexpected character '&' (did you mean AND?)* |
| Lexical | Invalid constant | `x = 2;` |
| Syntax | Missing bracket / operand / semicolon | `out = (a AND b;` · `y = a OR ;` |
| Syntax | Reports **all** errors (panic-mode recovery) | two broken lines → two errors |
| Semantic | Undefined signal | `out = a AND c;` (c never declared) |
| Semantic | Used before assignment | `o = w; w = a;` |
| Semantic | Output assigned twice | `out = a; out = b;` |
| Semantic | Assignment to an input | `a = 1;` |
| Semantic | Output never assigned | `OUTPUT y;` with no `y = ...` |
| Semantic | Duplicate declaration, reserved names (`t1`, `module`…) | `INPUT a, a;` |
| Semantic (warning) | Unused input / unused wire | `unused = a XOR b;` |
| Optimization (warning) | Output is constant | `y = a OR NOT a;` → always 1 |

Every message includes the **line and column** of the error.

---

## ✂️ Optimizations

| Rule | Before | After |
|---|---|---|
| Constant folding | `t1 = 1 AND 0` | `t1 = 0` |
| Identity law | `x AND 1`, `x OR 0`, `x XOR 0` | `x` |
| Annihilator law | `x AND 0` / `x OR 1` | `0` / `1` |
| Idempotent law | `x AND x`, `x OR x` | `x` |
| Self-XOR / XNOR | `x XOR x` / `x XNOR x` | `0` / `1` |
| Complement law | `x AND NOT x`, `x OR NOT x` | `0`, `1` |
| Double negation | `NOT NOT x` | `x` |
| Copy propagation | `t1 = a; y = t1 AND b` | `y = a AND b` |
| Common sub-expression elimination | `t1 = a AND b; t2 = b AND a` | reuse `t1` |
| Dead code elimination | results that never reach an output | removed |

The passes repeat until nothing changes. After that, **Quine–McCluskey** finds the minimal
sum-of-products of every output (up to 10 inputs) and the UI draws its Karnaugh map. **Correctness check:** the truth table is
computed from both the original and the optimized IR, and the UI confirms that they are
identical on every row.

---

## 📁 Project structure

```
logic-gate-compiler/
├── index.html              # Entry point: open this in a browser
├── README.md
├── src/
│   ├── compiler/           # The compiler (no UI code in here)
│   │   ├── lexer.js        # Phase 1: Lexical analysis
│   │   ├── parser.js       # Phase 2: Syntax analysis (AST)
│   │   ├── semantic.js     # Phase 3: Semantic analysis (symbol table)
│   │   ├── ir.js           # Phase 4: Three-address code + IR interpreter
│   │   ├── optimizer.js    # Phase 5: Optimization passes
│   │   ├── minimizer.js    # Phase 5b: Quine–McCluskey minimization
│   │   ├── codegen.js      # Phase 6: Verilog, VHDL, C, truth table, gate count
│   │   └── pipeline.js     # Runs all phases in order
│   └── ui/                 # The interactive visualizer
│       ├── app.js          # Wires the editor to the compiler, renders tabs
│       ├── diagrams.js     # SVG parse tree + circuit diagram
│       ├── examples.js     # Sample programs (valid + error cases)
│       └── style.css
├── tests/
│   └── run_tests.js        # 40 automated tests covering every phase
├── report/                 # IEEE-format report (LaTeX + PDF)
├── docs/
│   └── viva-notes.md       # Quick explanation of each phase for the viva
├── package.json            # npm test / start / build:report
└── .github/workflows/ci.yml
```

---

## ✨ Features

- Live compilation as you type (or press **Ctrl/Cmd + Enter**)
- Pipeline trace showing passed / failed / not reached for each of the six phases; click a phase to see its output
- Editor with line numbers, error markers and click-to-jump error messages
- 12 built-in examples: adders, multiplexer, majority, parity, decoder, comparator, an optimization demo and one example for each error type
- Optimizer change log, plus Quine–McCluskey minimal SOP with a Karnaugh map
- Target code in Verilog, VHDL and C, with copy and download
- Interactive simulator: toggle inputs and watch outputs and internal signals
- Automatic proof that the optimized circuit is equivalent to the original
- Share a program as a link, light and dark themes

## 🔭 Future scope

- Multi-bit buses (`INPUT [3:0] a`) and sequential logic (flip-flops, clocks)
- Espresso-style heuristic minimization for more than 10 inputs; NAND-only technology mapping
- More targets: gate-level netlist, BLIF, SystemVerilog testbenches generated from the truth table
- Modules and instantiation (build a ripple-carry adder from full adders)

## 👥 Team & contributions

| Member | Modules implemented |
|---|---|
| Yashi Gupta (lead) | Initial compiler pipeline and visualizer, XNOR in lexer/parser, VHDL and C targets, dark theme, examples, report methodology, README |
| Vaiditya Tanwar | XNOR in IR/optimizer/codegen, Quine–McCluskey minimizer, complement law + constant-output warning, K-map view, CI/Pages, report abstract/introduction, viva notes |
| Yash Lunawat | Target-code view (copy/download), simulator, share links, UI redesign, report results |
| pk15sk30 | Editor gutter and error navigation, extended test suite, npm scripts, pipeline navigation, report contributions/future scope |
