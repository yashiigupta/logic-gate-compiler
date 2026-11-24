/**
 * Automated tests for every compiler phase.
 * Run with:   node tests/run_tests.js
 *
 * The compiler files are plain browser scripts, so we load them into one
 * shared sandbox (the same way the browser does with <script> tags).
 */
const path = require("path");
const { spawnSync } = require("child_process");
const { loadCompiler } = require("../src/node/loader.js");

const C = loadCompiler(["src/ui/examples.js"]);
const root = path.join(__dirname, "..");

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log("  ✔ " + name); }
  catch (e) { failed++; console.log("  ✘ " + name + "\n      " + e.message); }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }
const ir = (code) => code.map(C.formatInstruction);

console.log("\nLexical analysis");
test("tokenizes keywords, identifiers and symbols", () => {
  const types = C.tokenize("out = a AND b;").tokens.map((t) => t.type);
  assert(JSON.stringify(types) === JSON.stringify(["IDENTIFIER", "ASSIGN", "IDENTIFIER", "AND", "IDENTIFIER", "SEMICOLON", "EOF"]), types.join(" "));
});
test("keywords are case-insensitive", () => {
  assert(C.tokenize("a and b").tokens[1].type === "AND", "lowercase 'and' not recognised");
});
test("reports invalid character '&'", () => {
  const r = C.compile("INPUT a,b; OUTPUT o; o = a & b;");
  assert(r.status.lexer === "error" && /&/.test(r.errors[0].message), JSON.stringify(r.errors));
});
test("reports invalid constant 2", () => {
  const r = C.compile("OUTPUT o; o = 2;");
  assert(r.status.lexer === "error" && /constant '2'/.test(r.errors[0].message), JSON.stringify(r.errors));
});

console.log("\nSyntax analysis");
test("respects precedence NOT > AND > XOR > OR", () => {
  const r = C.compile("INPUT a,b,c; OUTPUT o; o = a OR b AND NOT c;");
  const e = r.ast.body[2].expr;
  assert(e.op === "OR" && e.right.op === "AND" && e.right.right.op === "NOT", JSON.stringify(e));
});
test("reports missing ')' and recovers to find a second error", () => {
  const r = C.compile("INPUT a,b; OUTPUT o,y; o = (a AND b; y = a OR ;");
  assert(r.status.parser === "error" && r.errors.length === 2, JSON.stringify(r.errors));
});

console.log("\nSemantic analysis");
test("undefined signal", () => {
  const r = C.compile("INPUT a; OUTPUT o; o = a AND c;");
  assert(r.errors.some((e) => /Undefined signal 'c'/.test(e.message)), JSON.stringify(r.errors));
});
test("output assigned twice", () => {
  const r = C.compile("INPUT a,b; OUTPUT o; o = a; o = b;");
  assert(r.errors.some((e) => /assigned twice/.test(e.message)), JSON.stringify(r.errors));
});
test("assignment to input", () => {
  const r = C.compile("INPUT a; OUTPUT o; a = 1; o = a;");
  assert(r.errors.some((e) => /because it is an INPUT/.test(e.message)), JSON.stringify(r.errors));
});
test("output never assigned", () => {
  const r = C.compile("INPUT a; OUTPUT o, p; o = a;");
  assert(r.errors.some((e) => /'p' is declared but never assigned/.test(e.message)), JSON.stringify(r.errors));
});
test("use before assignment", () => {
  const r = C.compile("INPUT a; OUTPUT o; o = w; w = a;");
  assert(r.errors.some((e) => /Undefined signal 'w'/.test(e.message)), JSON.stringify(r.errors));
});

console.log("\nIR generation");
test("generates three-address code", () => {
  const r = C.compile("INPUT a,b,c; OUTPUT out; out = (a AND b) OR NOT c;");
  assert(JSON.stringify(ir(r.ir)) === JSON.stringify(["t1 = a AND b", "t2 = NOT c", "out = t1 OR t2"]), ir(r.ir).join(" | "));
});

console.log("\nOptimization");
test("double negation + identity: y = NOT NOT a AND 1  →  y = a", () => {
  const r = C.compile("INPUT a; OUTPUT y; y = NOT NOT a AND 1;");
  assert(JSON.stringify(ir(r.optimized)) === JSON.stringify(["y = a"]), ir(r.optimized).join(" | "));
});
test("common sub-expression + dead code", () => {
  const r = C.compile("INPUT a,b; OUTPUT z; z = (a AND b) OR (a AND b) OR 0; u = a XOR b;");
  assert(r.output.stats.gatesAfter === 1, ir(r.optimized).join(" | "));
});
test("constant folding: o = 1 AND 0  →  o = 0", () => {
  const r = C.compile("OUTPUT o; o = 1 AND 0;");
  assert(JSON.stringify(ir(r.optimized)) === JSON.stringify(["o = 0"]), ir(r.optimized).join(" | "));
});

console.log("\nCode generation");
test("half adder truth table is correct", () => {
  const r = C.compile("INPUT a,b; OUTPUT sum,carry; sum = a XOR b; carry = a AND b;");
  const rows = r.output.truthTable.rows.map((x) => x.inputs.join("") + ":" + x.outputs.join(""));
  assert(JSON.stringify(rows) === JSON.stringify(["00:00", "01:10", "10:10", "11:01"]), rows.join(" "));
});
test("generates a Verilog module", () => {
  const r = C.compile("INPUT a,b; OUTPUT o; o = a NAND b;");
  assert(/module circuit\(input a, input b, output o\);/.test(r.output.verilog) && /assign o = ~\(a & b\);/.test(r.output.verilog), r.output.verilog);
});

console.log("\nXNOR operator");
test("lexer recognises XNOR as a keyword", () => {
  const types = C.tokenize("y = a xnor b;").tokens.map((t) => t.type);
  assert(types.includes("XNOR"), types.join(" "));
});
test("XNOR truth table is 1,0,0,1", () => {
  const r = C.compile("INPUT a, b; OUTPUT y; y = a XNOR b;");
  const ys = r.output.truthTable.rows.map((row) => row.outputs[0]).join("");
  assert(ys === "1001", ys);
});
test("x XNOR x folds to 1, x XNOR 1 folds to x", () => {
  const r = C.compile("INPUT a; OUTPUT y, z; y = a XNOR a; z = a XNOR 1;");
  assert(ir(r.optimized).join("|") === "y = 1|z = a", ir(r.optimized).join("|"));
});
test("complement law: a AND NOT a = 0", () => {
  const r = C.compile("INPUT a; OUTPUT y; y = a AND NOT a;");
  assert(ir(r.optimized).join("|") === "y = 0", ir(r.optimized).join("|"));
  assert(r.warnings.some((w) => w.message.includes("always 0")), "expected constant-output warning");
});

console.log("\nQuine–McCluskey minimization");
const sop = (src, out) => C.compile(src).minimized.functions.find((f) => f.output === out).sop;
test("(a AND b) OR (a AND NOT b) minimizes to a", () => {
  const s = sop("INPUT a, b; OUTPUT y; y = (a AND b) OR (a AND NOT b);", "y");
  assert(s === "a", s);
});
test("majority function has 3 two-literal terms", () => {
  const r = C.compile("INPUT a, b, c; OUTPUT m; m = (a AND b AND NOT c) OR (a AND NOT b AND c) OR (NOT a AND b AND c) OR (a AND b AND c);");
  const f = r.minimized.functions[0];
  assert(f.terms.length === 3 && f.literals === 6, f.sop);
  assert(JSON.stringify(f.minterms) === "[3,5,6,7]", JSON.stringify(f.minterms));
});
test("tautology and contradiction minimize to 1 and 0", () => {
  assert(sop("INPUT a; OUTPUT y; y = a OR NOT a;", "y") === "1", "tautology");
  assert(sop("INPUT a, b; OUTPUT y; y = a AND b AND NOT b;", "y") === "0", "contradiction");
});
test("minimized SOP is equivalent to the circuit on every row", () => {
  const src = "INPUT a, b, c, d; OUTPUT y; y = (a XOR b) AND (c OR NOT d);";
  const r = C.compile(src);
  // Re-compile the SOP as its own program and compare truth tables.
  const r2 = C.compile(`INPUT a, b, c, d; OUTPUT y; y = ${r.minimized.functions[0].sop};`);
  const col = (x) => x.output.truthTable.rows.map((row) => row.outputs[0]).join("");
  assert(col(r) === col(r2), col(r) + " vs " + col(r2));
});

console.log("\nMulti-target code generation");
test("VHDL: entity, ports and escaped reserved name 'out'", () => {
  const v = C.compile("INPUT a, b; OUTPUT out; out = a NAND b;").output.vhdl;
  assert(v.includes("entity circuit is"), "no entity");
  assert(v.includes("\\out\\ : out std_logic"), v);
  assert(v.includes("\\out\\ <= a nand b;"), v);
});
test("C: emits a circuit() function and a truth-table main()", () => {
  const c = C.compile("INPUT a, b; OUTPUT y; y = a XNOR b;").output.c;
  assert(c.includes("void circuit(int a, int b, int *y_out)"), c);
  assert(c.includes("int y = !(a ^ b);"), c);
  assert(c.includes("for (int row = 0; row < 4; row++)"), c);
});
test("C: keyword signal names get a trailing underscore", () => {
  const c = C.compile("INPUT int; OUTPUT y; y = NOT int;").output.c;
  assert(c.includes("int y = !int_;"), c);
});

console.log("\nTechnology mapping (NAND-only)");
test("every example maps to NAND gates only and stays equivalent", () => {
  for (const ex of C.EXAMPLES.filter((e) => !e.name.startsWith("❌"))) {
    const n = C.compile(ex.code).output.nand;
    assert(n.code.every((i) => i.op === "NAND" || i.op === "COPY"), ex.name + ": non-NAND gate");
    assert(n.equivalent, ex.name + ": not equivalent");
  }
});
test("NOT a maps to one NAND, AND to two, XOR to four", () => {
  const gates = (expr) => C.compile(`INPUT a, b; OUTPUT y; y = ${expr};`).output.nand.gates;
  assert(gates("NOT a") === 1 && gates("a AND b") === 2 && gates("a XOR b") === 4,
    [gates("NOT a"), gates("a AND b"), gates("a XOR b")].join(","));
});
test("inverter pairs are removed: NOT (a NAND b) via AND then NOT", () => {
  const n = C.compile("INPUT a, b; OUTPUT y; w = a AND b; y = NOT w;").output.nand;
  assert(n.gates === 1, `${n.gates} gates`);
});
test("netlist uses the nand primitive", () => {
  const v = C.compile("INPUT a, b; OUTPUT y; y = a OR b;").output.nand.netlist;
  assert(/nand g1 \(_n\d+, a, a\);/.test(v) && v.includes("module circuit_nand"), v);
});

console.log("\nDiagnostics");
test("misspelt signal gets a did-you-mean hint", () => {
  const r = C.compile("INPUT carry_in; OUTPUT y; y = NOT cary_in;");
  assert(r.errors[0].message.includes("did you mean 'carry_in'"), r.errors[0].message);
});
test("one-letter names get no misleading hint", () => {
  const r = C.compile("INPUT a; OUTPUT y; y = NOT c;");
  assert(!r.errors[0].message.includes("did you mean"), r.errors[0].message);
});

console.log("\nMetrics and testbench");
test("critical path depth of a full adder is 3 gate levels", () => {
  const s = C.compile("INPUT a, b, cin; OUTPUT sum, cout; p = a XOR b; sum = p XOR cin; cout = (a AND b) OR (p AND cin);").output.stats;
  assert(s.depthAfter === 3, String(s.depthAfter));
  assert(s.mixAfter.XOR === 2 && s.mixAfter.AND === 2 && s.mixAfter.OR === 1, JSON.stringify(s.mixAfter));
});
test("testbench checks every truth-table row", () => {
  const tb = C.compile("INPUT a, b; OUTPUT y; y = a AND b;").output.testbench;
  assert((tb.match(/check\(1'b/g) || []).length === 4, tb);
  assert(tb.includes("circuit uut (.a(a), .b(b), .y(y));"), tb);
});

console.log("\nCommand-line compiler");
const lgc = (args, input) => spawnSync("node", [path.join(root, "bin/lgc.js"), ...args], { input, encoding: "utf8" });
test("lgc compiles a file to Verilog", () => {
  const r = lgc([path.join(root, "examples/full_adder.lg")]);
  assert(r.status === 0 && r.stdout.includes("module circuit("), r.stderr);
});
test("lgc reads stdin and dumps a phase", () => {
  const r = lgc(["-", "--emit", "ir"], "INPUT a, b; OUTPUT y; y = a AND b;");
  assert(r.status === 0 && r.stdout.trim() === "y = a AND b", r.stdout);
});
test("lgc reports errors gcc-style and exits with 1", () => {
  const r = lgc(["--no-color", path.join(root, "examples/errors.lg")]);
  assert(r.status === 1, "status " + r.status);
  assert(/errors\.lg:5:5: error \[Semantic\]/.test(r.stderr), r.stderr);
});
test("lgc rejects an unknown target with exit 2", () => {
  assert(lgc(["x.lg", "-t", "pascal"]).status === 2, "expected usage error");
});

console.log("\nAll examples");
for (const ex of C.EXAMPLES) {
  test(ex.name, () => {
    const r = C.compile(ex.code);
    const shouldFail = ex.name.startsWith("❌");
    assert(shouldFail ? r.errors.length > 0 : r.errors.length === 0, JSON.stringify(r.errors));
    if (!shouldFail) assert(r.output.truthTable.equivalent, "optimized circuit is not equivalent!");
  });
}

console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);
