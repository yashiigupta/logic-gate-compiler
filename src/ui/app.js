/**
 * User interface: connects the editor to the compiler pipeline and
 * renders the output of every phase in its own tab.
 */

const $ = (id) => document.getElementById(id);
let lastResult = null;
let activeTab = "tokens";
let activeTarget = "verilog";
let simInputs = {};   // simulator switch positions, kept between compiles

const TARGETS = {
  verilog: { label: "Verilog", file: "circuit.v",   note: "Synthesizable Verilog module (continuous assignments)." },
  vhdl:    { label: "VHDL",    file: "circuit.vhd", note: "IEEE std_logic_1164 entity with a dataflow architecture." },
  c:       { label: "C",       file: "circuit.c",   note: "C simulator: compile with  cc circuit.c && ./a.out  to print the truth table." },
  testbench: { label: "Testbench", file: "circuit_tb.v", note: "Self-checking Verilog testbench: simulate with the Verilog module, e.g.  iverilog circuit.v circuit_tb.v && vvp a.out." },
  nand:    { label: "NAND netlist", file: "circuit_nand.v", note: "Technology-mapped gate-level Verilog using only 2-input NAND primitives." },
};

// Views available for each phase (first one opens when the phase pad is clicked).
const PHASE_VIEWS = {
  lexer:     [["tokens", "Tokens"]],
  parser:    [["ast", "Parse tree"]],
  semantic:  [["symbols", "Symbol table"]],
  ir:        [["ir", "Three-address code"]],
  optimizer: [["optimized", "Peephole passes"], ["kmap", "K-map and SOP"]],
  codegen:   [["target", "Target code"], ["truth", "Truth table"], ["circuit", "Circuit"], ["simulate", "Simulator"]],
};
const PHASE_INFO = {
  lexer:     "Characters grouped into tokens, with line and column.",
  parser:    "Recursive-descent parse into an abstract syntax tree.",
  semantic:  "Every signal checked and recorded in the symbol table.",
  ir:        "One operator per instruction; t1, t2 … are temporaries.",
  optimizer: "Boolean algebra to a fixed point, then Quine–McCluskey.",
  codegen:   "Verilog, VHDL, C, a NAND-only netlist and a testbench from one IR, with a proof of equivalence.",
};
const PHASE_TAB = Object.fromEntries(Object.entries(PHASE_VIEWS).map(([p, v]) => [p, v[0][0]]));
const TAB_PHASE = { tokens: "lexer", ast: "parser", symbols: "semantic", ir: "ir", optimized: "optimizer", kmap: "optimizer", target: "codegen", truth: "codegen", circuit: "codegen", simulate: "codegen" };

/* ---------------- setup ---------------- */

function init() {
  EXAMPLES.forEach((ex, i) => $("examples").add(new Option(ex.name, i)));
  $("examples").onchange = () => { $("source").value = EXAMPLES[$("examples").value].code; run(); };
  $("compileBtn").onclick = run;

  let timer;
  $("source").oninput = () => { renderGutter(); clearTimeout(timer); timer = setTimeout(run, 400); };
  $("source").onscroll = () => ($("gutter").scrollTop = $("source").scrollTop);
  $("source").onkeydown = (e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") run(); };


  $("shareBtn").onclick = shareLink;
  $("themeBtn").onclick = () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("lgc-theme", next);
    themeLabel();
  };
  themeLabel();
  $("source").value = loadFromHash() ?? EXAMPLES[0].code;
  run();
}

function themeLabel() {
  $("themeBtn").textContent = document.documentElement.dataset.theme === "dark" ? "Light mode" : "Dark mode";
}

/* ---------------- share links ---------------- */

// The program is stored in the URL hash as base64 (UTF-8 safe), e.g.  index.html#code=SU5QVVQ...
function encodeSource(src) { return btoa(unescape(encodeURIComponent(src))); }
function decodeSource(b64) { return decodeURIComponent(escape(atob(b64))); }

function loadFromHash() {
  const m = location.hash.match(/^#code=(.+)$/);
  if (!m) return null;
  try { return decodeSource(decodeURIComponent(m[1])); } catch { return null; }
}

async function shareLink() {
  const url = `${location.href.split("#")[0]}#code=${encodeURIComponent(encodeSource($("source").value))}`;
  history.replaceState(null, "", url);
  try { await navigator.clipboard.writeText(url); $("shareBtn").textContent = "✔ Link copied"; }
  catch { $("shareBtn").textContent = "✔ Link in address bar"; }
  setTimeout(() => ($("shareBtn").textContent = "🔗 Share"), 1800);
}

function run() {
  lastResult = compile($("source").value);
  renderGutter();
  renderPipeline(lastResult);
  renderMessages(lastResult);
  showTab(activeTab);
}

/* ---------------- pipeline + messages ---------------- */

function renderPipeline(r) {
  const STATE = { ok: "passed", error: "failed", skipped: "not reached" };
  let lastOk = -1;
  PHASES.forEach((p, i) => { if (r.status[p.id] === "ok") lastOk = i; });
  const fill = lastOk <= 0 ? 0 : (lastOk / (PHASES.length - 1)) * 100;
  $("pipeline").innerHTML =
    `<div class="trace-fill" style="width: calc((100% - 56px) * ${fill / 100} * 10 / 12)"></div>` +
    PHASES.map((p, i) => {
      const s = r.status[p.id] || "skipped";
      return `<button class="pad ${s}" data-phase="${p.id}" title="${p.name}: ${STATE[s]}">` +
        `<span class="dot">${s === "error" ? "✕" : i + 1}</span><span class="name">${p.name}</span>` +
        `<span class="state">${STATE[s]}</span></button>`;
    }).join("");
  $("pipeline").querySelectorAll(".pad").forEach((c) => (c.onclick = () => showTab(PHASE_TAB[c.dataset.phase])));
}

/* ---------------- editor gutter ---------------- */

// Line numbers next to the editor; lines with errors/warnings are marked.
function renderGutter() {
  const count = $("source").value.split("\n").length;
  const marks = {};
  if (lastResult) {
    lastResult.warnings.forEach((w) => (marks[w.line] = "warn"));
    lastResult.errors.forEach((e) => (marks[e.line] = "err"));
  }
  $("gutter").innerHTML = Array.from({ length: count }, (_, i) =>
    `<span class="${marks[i + 1] || ""}">${i + 1}</span>`).join("\n");
  $("gutter").scrollTop = $("source").scrollTop;
}

// Put the cursor at (line, col) in the editor.
function jumpTo(line, col) {
  const lines = $("source").value.split("\n");
  let offset = 0;
  for (let i = 0; i < line - 1 && i < lines.length; i++) offset += lines[i].length + 1;
  offset += Math.max(0, col - 1);
  const ta = $("source");
  ta.focus();
  ta.setSelectionRange(offset, offset + 1);
  ta.scrollTop = Math.max(0, (line - 4) * 21);
}

function renderMessages(r) {
  const item = (m, cls) =>
    `<div class="msg ${cls}" data-line="${m.line}" data-col="${m.col}" title="Click to jump to this location">` +
    `<span class="badge">${m.phase}</span> Line ${m.line}, Col ${m.col}: ${esc(m.message)}</div>`;
  let html = r.errors.map((e) => item(e, "error")).join("") + r.warnings.map((w) => item(w, "warning")).join("");
  if (!r.errors.length) {
    const s = r.output.stats;
    html = `<div class="msg success">✔ Compiled successfully: ${s.gatesBefore} gate(s) → ${s.gatesAfter} gate(s) after optimization</div>` + html;
  }
  $("messages").innerHTML = html;
  $("messages").querySelectorAll("[data-line]").forEach((el) =>
    (el.onclick = () => jumpTo(Number(el.dataset.line), Number(el.dataset.col))));
}

/* ---------------- gate mix ---------------- */

// Horizontal bars comparing how many gates of each type exist before and after optimization.
function gateMix(before, after) {
  const ops = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  if (!ops.length) return `<p class="note">No gates: every output is a constant or a direct copy of an input.</p>`;
  const max = Math.max(...ops.map((o) => Math.max(before[o] || 0, after[o] || 0)));
  const bar = (n, cls) => `<span class="bar ${cls}" style="width:${(n / max) * 100}%"></span><em>${n}</em>`;
  return `<div class="mix">${ops.map((o) =>
    `<div class="mix-row"><code>${o}</code><div class="mix-bars"><div>${bar(before[o] || 0, "before")}</div>` +
    `<div>${bar(after[o] || 0, "after")}</div></div></div>`).join("")}` +
    `<p class="note"><span class="key before"></span> before <span class="key after"></span> after optimization</p></div>`;
}

/* ---------------- K-map ---------------- */

const GRAY = { 1: ["0", "1"], 2: ["00", "01", "11", "10"] };

// Karnaugh map for 2 to 4 inputs: rows use the first half of the inputs, columns the rest (Gray code order).
function renderKMap(f, inputs) {
  const n = inputs.length;
  if (n < 2 || n > 4) return `<p class="note">K-map shown for 2–4 inputs (this circuit has ${n}).</p>`;
  const rowBits = Math.floor(n / 2), colBits = n - rowBits;
  const rows = GRAY[rowBits], cols = GRAY[colBits];
  const ones = new Set(f.minterms);
  const head = `<th class="kcorner">${inputs.slice(0, rowBits).join("")} \\ ${inputs.slice(rowBits).join("")}</th>` +
    cols.map((c) => `<th>${c}</th>`).join("");
  const body = rows.map((rb) => `<tr><th>${rb}</th>` + cols.map((cb) => {
    const idx = parseInt(rb + cb, 2);
    return `<td class="kcell v${ones.has(idx) ? 1 : 0}" title="m${idx}">${ones.has(idx) ? 1 : 0}<sub>${idx}</sub></td>`;
  }).join("") + `</tr>`).join("");
  return `<table class="kmap"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

/* ---------------- tabs ---------------- */

function showTab(tab) {
  activeTab = tab;
  const r = lastResult;
  const phase = TAB_PHASE[tab];
  const phaseIndex = PHASES.findIndex((p) => p.id === phase);

  document.querySelectorAll(".pad").forEach((b) => b.classList.toggle("current", b.dataset.phase === phase));
  $("phaseTitle").textContent = `${phaseIndex + 1}. ${PHASES[phaseIndex].name}`;
  $("phaseInfo").textContent = PHASE_INFO[phase];
  const views = PHASE_VIEWS[phase];
  $("tabs").innerHTML = views.length < 2 ? "" : views.map(([id, label]) =>
    `<button role="tab" data-tab="${id}" class="${id === tab ? "active" : ""}" aria-selected="${id === tab}">${label}</button>`).join("");
  $("tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => showTab(b.dataset.tab)));

  if (r.status[phase] === "skipped" || (r.status[phase] === undefined && tab !== "tokens")) {
    const failed = PHASES.find((p) => r.status[p.id] === "error");
    $("panel").innerHTML = `<p class="empty">Compilation stopped at <b>${failed.name}</b>, so this phase did not run. Fix the errors on the left and it will appear here.</p>`;
    return;
  }
  $("panel").innerHTML = RENDERERS[tab](r);
  if (tab === "target") bindTargetBar(r);
  if (tab === "simulate") bindSimulator();
  document.querySelectorAll("[data-export]").forEach((b) => (b.onclick = () => exportData(b.dataset.export, r)));
}

function bindSimulator() {
  document.querySelectorAll("[data-sim]").forEach((b) => (b.onclick = () => {
    simInputs[b.dataset.sim] = simInputs[b.dataset.sim] ? 0 : 1;
    showTab("simulate");
  }));
}

/* ---------------- exports ---------------- */

function download(name, text, type = "text/plain") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

// AST as a Graphviz digraph: render with  dot -Tpng ast.dot -o ast.png
function astToDot(ast) {
  const lines = ["digraph AST {", '  node [shape=box, style=rounded, fontname="Helvetica"];'];
  let id = 0;
  const label = (n) => {
    switch (n.kind) {
      case "Declaration": return `${n.role.toUpperCase()} ${n.names.map((x) => x.name).join(", ")}`;
      case "Assignment": return `${n.target.name} =`;
      case "BinaryOp": case "UnaryOp": return n.op;
      case "Identifier": return n.name;
      case "Constant": return String(n.value);
      default: return n.kind;
    }
  };
  const children = (n) => n.kind === "Program" ? n.body : n.kind === "Assignment" ? [n.expr]
    : n.kind === "BinaryOp" ? [n.left, n.right] : n.kind === "UnaryOp" ? [n.operand] : [];
  (function walk(n) {
    const me = `n${id++}`;
    lines.push(`  ${me} [label="${label(n).replace(/"/g, '\\"')}"];`);
    for (const c of children(n)) lines.push(`  ${me} -> ${walk(c)};`);
    return me;
  })(ast);
  lines.push("}");
  return lines.join("\n");
}

function exportData(kind, r) {
  if (kind === "ast") download("ast.json", JSON.stringify(r.ast, null, 2), "application/json");
  if (kind === "dot") download("ast.dot", astToDot(r.ast));
  if (kind === "truth") {
    const t = r.output.truthTable;
    const rows = [[...t.inputs, ...t.outputs].join(","), ...t.rows.map((row) => [...row.inputs, ...row.outputs].join(","))];
    download("truth_table.csv", rows.join("\n") + "\n", "text/csv");
  }
}

function targetSource(r) {
  return activeTarget === "nand" ? r.output.nand.netlist : r.output[activeTarget];
}

function bindTargetBar(r) {
  document.querySelectorAll("[data-target]").forEach((b) => (b.onclick = () => { activeTarget = b.dataset.target; showTab("target"); }));
  const code = targetSource(r);
  $("copyCode").onclick = async () => {
    try { await navigator.clipboard.writeText(code); $("copyCode").textContent = "Copied ✔"; }
    catch { $("copyCode").textContent = "Copy failed"; }
  };
  $("downloadCode").onclick = () => download(TARGETS[activeTarget].file, code);
}

const table = (headers, rows) =>
  `<table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead>` +
  `<tbody>${rows.map((row) => `<tr>${row.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;

/* ---------------- syntax highlighting ---------------- */

const KEYWORDS_BY_LANG = {
  tac:       ["AND", "OR", "NOT", "XOR", "XNOR", "NAND", "NOR"],
  verilog:   ["module", "endmodule", "input", "output", "wire", "reg", "assign", "nand", "integer", "task", "endtask",
              "begin", "end", "initial", "if", "else"],
  vhdl:      ["library", "use", "all", "entity", "is", "port", "in", "out", "end", "architecture", "of", "signal", "begin",
              "and", "or", "not", "xor", "xnor", "nand", "nor", "std_logic"],
  c:         ["include", "void", "int", "for", "return", "printf"],
};
KEYWORDS_BY_LANG.testbench = KEYWORDS_BY_LANG.verilog;
KEYWORDS_BY_LANG.nand = KEYWORDS_BY_LANG.verilog;

// Tokenizes one line into comment / string / number / keyword / temporary spans.
function highlight(line, lang) {
  const kw = new Set(KEYWORDS_BY_LANG[lang] || []);
  const comment = lang === "vhdl" ? "--" : lang === "tac" ? "#" : "//";
  const re = /(\/\*.*?\*\/|"(?:[^"\\]|\\.)*"|\d+'b[01]+|'[01]'|\b\d+\b|`\w+|\$\w+|[A-Za-z_][A-Za-z0-9_]*)/g;
  const cut = line.indexOf(comment);
  const code = cut >= 0 && !(lang === "c" && line.trimStart().startsWith("#")) ? line.slice(0, cut) : line;
  const rest = code.length < line.length ? line.slice(code.length) : "";
  let out = "", last = 0;
  for (const m of code.matchAll(re)) {
    out += esc(code.slice(last, m.index));
    const t = m[0];
    const cls = t.startsWith("/*") ? "cm" : t.startsWith('"') ? "st" : /^(\d|')/.test(t) ? "nu"
      : t.startsWith("$") || t.startsWith("`") ? "sy" : kw.has(t) ? "kw" : /^(t\d+|_n\d+)$/.test(t) ? "tmp" : null;
    out += cls ? `<span class="${cls}">${esc(t)}</span>` : esc(t);
    last = m.index + t.length;
  }
  out += esc(code.slice(last));
  if (rest) out += `<span class="cm">${esc(rest)}</span>`;
  return out;
}

const codeBlock = (lines, lang = "tac") =>
  `<pre class="code">${lines.map((l, i) => `<span class="ln">${i + 1}</span>${highlight(l, lang)}`).join("\n") || "(empty)"}</pre>`;

const RENDERERS = {
  tokens: (r) =>
    `<h3>Phase 1 · Lexical Analysis: ${r.tokens.length} tokens</h3>` +
    table(["#", "Token type", "Lexeme", "Line", "Col"],
      r.tokens.map((t, i) => [i + 1, `<span class="tok ${t.type}">${t.type}</span>`, esc(t.value), t.line, t.col])),

  ast: (r) =>
    `<div class="target-bar"><span class="spacer"></span><button class="ghost" data-export="ast">Export AST (JSON)</button>` +
    `<button class="ghost" data-export="dot">Export AST (Graphviz DOT)</button></div>` +
    `<h3>Phase 2 · Syntax Analysis: Abstract Syntax Tree</h3>` +
    `<p class="note">Operators deeper in the tree are evaluated first (precedence: NOT &gt; AND &gt; XOR &gt; OR).</p>` +
    `<div class="scroll">${renderAST(r.ast)}</div>`,

  symbols: (r) =>
    `<h3>Phase 3 · Semantic Analysis: Symbol Table</h3>` +
    table(["Name", "Kind", "Type", "Declared (line)", "Assigned (line)", "Used at (lines)"],
      r.symbols.map((s) => [`<b>${esc(s.name)}</b>`, `<span class="kind ${s.kind}">${s.kind}</span>`, "1-bit",
        s.declaredAt, s.assignedAt ?? (s.kind === "input" ? "external" : "—"), s.usedAt.join(", ") || "—"])) +
    `<p class="note">✔ All signals defined · ✔ No double assignment · ✔ No assignment to inputs · ✔ Every output assigned</p>`,

  ir: (r) =>
    `<h3>Phase 4 · Intermediate Code: Three-Address Code</h3>` +
    `<p class="note">Each line has at most one operator. t1, t2, … are compiler-generated temporaries.</p>` +
    codeBlock(r.ir.map(formatInstruction)),

  optimized: (r) => {
    const s = r.output.stats;
    const log = r.optimizationLog.length
      ? `<ol class="log">${r.optimizationLog.map((l) => `<li><span class="badge">${l.pass}</span> ${esc(l.message)}</li>`).join("")}</ol>`
      : `<p class="note">Already optimal: no changes.</p>`;
    return `<h3>Phase 5 · Optimization</h3>` +
      `<div class="stats"><div><b>${s.instructionsBefore} → ${s.instructionsAfter}</b><span>instructions</span></div>` +
      `<div><b>${s.gatesBefore} → ${s.gatesAfter}</b><span>logic gates</span></div>` +
      `<div><b>${s.depthBefore} → ${s.depthAfter}</b><span>critical path (gate levels)</span></div>` +
      `<div><b>${r.output.nand.gates}</b><span>NAND gates after mapping, depth ${s.nandDepth}</span></div></div>` +
      `<h4>Gate mix</h4>${gateMix(s.mixBefore, s.mixAfter)}` +
      `<div class="two-col"><div><h4>Before</h4>${codeBlock(r.ir.map(formatInstruction))}</div>` +
      `<div><h4>After</h4>${codeBlock(r.optimized.map(formatInstruction))}</div></div>` +
      `<h4>What changed</h4>${log}`;
  },

  simulate: (r) => {
    const { inputs, outputs } = r.output;
    const values = Object.fromEntries(inputs.map((n) => [n, simInputs[n] ?? 0]));
    const env = runIR(r.optimized, values);
    const internal = r.optimized.map((i) => i.dest).filter((d) => !outputs.includes(d));
    const sw = (n) => `<button class="switch v${values[n]}" data-sim="${esc(n)}"><span>${esc(n)}</span><b>${values[n]}</b></button>`;
    const led = (n) => `<div class="led v${env[n]}"><span>${esc(n)}</span><b>${env[n]}</b></div>`;
    return `<h3>Simulator: run the optimized IR live</h3>` +
      `<p class="note">Click an input to toggle it. The compiled three-address code is executed by the IR interpreter.</p>` +
      `<h4>Inputs</h4><div class="sim-row">${inputs.map(sw).join("") || "<i>no inputs</i>"}</div>` +
      `<h4>Outputs</h4><div class="sim-row">${outputs.map(led).join("")}</div>` +
      (internal.length ? `<h4>Internal signals</h4><div class="sim-row small">${internal.map(led).join("")}</div>` : "");
  },

  kmap: (r) => {
    const m = r.minimized;
    let html = `<h3>Phase 5b · Global Minimization (Quine–McCluskey)</h3>` +
      `<p class="note">The peephole optimizer works one instruction at a time. Quine–McCluskey finds the minimal ` +
      `sum-of-products for each output from its whole truth table.</p>`;
    if (m.skipped) return html + `<p class="empty">${esc(m.reason)}</p>`;
    for (const f of m.functions) {
      html += `<div class="qm-card"><h4>${esc(f.output)} = <code>${esc(f.sop)}</code></h4>` +
        `<p class="note">Minterms: Σm(${f.minterms.join(", ") || "—"}) · ${f.literals} literal(s) · ` +
        `${f.primes.length} prime implicant(s), essential: ${f.essential.map((e) => `<code>${e}</code>`).join(" ") || "—"}</p>` +
        renderKMap(f, r.output.inputs) + `</div>`;
    }
    return html;
  },

  target: (r) => {
    const t = TARGETS[activeTarget];
    const buttons = Object.entries(TARGETS).map(([id, x]) =>
      `<button class="seg ${id === activeTarget ? "active" : ""}" data-target="${id}">${x.label}</button>`).join("");
    return `<h3>Phase 6 · Code Generation: ${t.label} (target code)</h3>` +
      `<div class="target-bar"><div class="segmented">${buttons}</div>` +
      `<span class="spacer"></span><button class="ghost" id="copyCode">Copy</button>` +
      `<button class="ghost" id="downloadCode">Download ${t.file}</button></div>` +
      `<p class="note">${t.note} Generated from the optimized IR.</p>` +
      (activeTarget === "nand"
        ? `<p class="${r.output.nand.equivalent ? "ok-badge" : "err-badge"}">${r.output.nand.gates} NAND gates · ` +
          `${r.output.nand.equivalent ? "✔ equivalent to the optimized circuit on every row" : "✘ not equivalent"}</p>`
        : "") +
      codeBlock(targetSource(r).split("\n"), activeTarget);
  },

  truth: (r) => {
    const t = r.output.truthTable;
    const badge = t.equivalent
      ? `<span class="ok-badge">✔ Optimized circuit is equivalent to the original on all ${t.rows.length} rows</span>`
      : `<span class="err-badge">✘ Optimized circuit differs from the original</span>`;
    return `<h3>Output · Truth Table</h3><div class="target-bar">${badge}<span class="spacer"></span>` +
      `<button class="ghost" data-export="truth">Export CSV</button></div>` +
      (t.truncated ? `<p class="note">Showing first ${t.rows.length} of ${t.totalRows} rows.</p>` : "") +
      table([...t.inputs, ...t.outputs.map((o) => `<span class="outcol">${o}</span>`)],
        t.rows.map((row) => [...row.inputs, ...row.outputs.map((v) => `<b class="v${v}">${v}</b>`)]));
  },

  circuit: (r) =>
    `<h3>Output · Circuit Diagram (from optimized IR)</h3>` +
    `<p class="note"><span class="legend input">input</span> <span class="legend gate">gate</span> <span class="legend output">output</span></p>` +
    `<div class="scroll">${renderCircuit(r.optimized, r.output.inputs, r.output.outputs)}</div>`,
};

init();
