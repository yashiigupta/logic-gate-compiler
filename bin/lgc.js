#!/usr/bin/env node
/**
 * lgc: command-line Logic Gate Compiler.
 *
 *   lgc adder.lg                      # Verilog to stdout
 *   lgc adder.lg -t vhdl -o adder.vhd # VHDL to a file
 *   lgc adder.lg --emit ir            # dump an intermediate phase
 *   echo "INPUT a; OUTPUT y; y = NOT a;" | lgc -
 *
 * Exit status: 0 on success, 1 on compile errors, 2 on bad usage.
 */
const fs = require("fs");
const path = require("path");
const { loadCompiler } = require(path.join(__dirname, "..", "src", "node", "loader.js"));

const TARGETS = ["verilog", "vhdl", "c", "nand", "testbench"];
const EMITS = ["tokens", "ast", "symbols", "ir", "opt", "sop", "truth", "stats"];

const USAGE = `Usage: lgc <file.lg | -> [options]

Options:
  -t, --target <name>   ${TARGETS.join(" | ")}   (default: verilog)
  -e, --emit <phase>    ${EMITS.join(" | ")}
  -o, --output <file>   write the result to a file instead of stdout
      --no-color        plain error messages
  -h, --help            show this help`;

function parseArgs(argv) {
  const opts = { target: "verilog", emit: null, output: null, file: null, color: process.stderr.isTTY };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => { if (i + 1 >= argv.length) fail(`missing value for ${a}`); return argv[++i]; };
    if (a === "-h" || a === "--help") { console.log(USAGE); process.exit(0); }
    else if (a === "-t" || a === "--target") opts.target = next();
    else if (a === "-e" || a === "--emit") opts.emit = next();
    else if (a === "-o" || a === "--output") opts.output = next();
    else if (a === "--no-color") opts.color = false;
    else if (a.startsWith("-") && a !== "-") fail(`unknown option ${a}`);
    else if (opts.file) fail("only one input file is supported");
    else opts.file = a;
  }
  if (!opts.file) fail("no input file");
  if (!TARGETS.includes(opts.target)) fail(`unknown target '${opts.target}'`);
  if (opts.emit && !EMITS.includes(opts.emit)) fail(`unknown phase '${opts.emit}'`);
  return opts;
}

function fail(message) {
  console.error(`lgc: ${message}\n\n${USAGE}`);
  process.exit(2);
}

function emitPhase(C, r, phase) {
  const pad = (s, n) => String(s).padEnd(n);
  switch (phase) {
    case "tokens": return r.tokens.map((t) => `${pad(`${t.line}:${t.col}`, 8)}${pad(t.type, 12)}${t.value}`).join("\n");
    case "ast": return JSON.stringify(r.ast, null, 2);
    case "symbols": return r.symbols.map((s) => `${pad(s.name, 12)}${pad(s.kind, 8)}declared ${s.declaredAt}, used at ${s.usedAt.join(", ") || "-"}`).join("\n");
    case "ir": return r.ir.map(C.formatInstruction).join("\n");
    case "opt": return [...r.optimized.map(C.formatInstruction), "", ...r.optimizationLog.map((l) => `# ${l.pass}: ${l.message}`)].join("\n");
    case "sop": return r.minimized.skipped ? r.minimized.reason : r.minimized.functions.map((f) => `${f.output} = ${f.sop}`).join("\n");
    case "truth": {
      const t = r.output.truthTable;
      return [[...t.inputs, "|", ...t.outputs].join(" "), ...t.rows.map((row) => [...row.inputs, "|", ...row.outputs].join(" "))].join("\n");
    }
    case "stats": return JSON.stringify({ ...r.output.stats, nandGates: r.output.nand.gates, equivalent: r.output.truthTable.equivalent }, null, 2);
  }
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const source = opts.file === "-" ? fs.readFileSync(0, "utf8") : readFile(opts.file);
  const C = loadCompiler();
  const r = C.compile(source);
  const name = opts.file === "-" ? "<stdin>" : opts.file;
  const red = (s) => (opts.color ? `\x1b[31m${s}\x1b[0m` : s);
  const yellow = (s) => (opts.color ? `\x1b[33m${s}\x1b[0m` : s);

  for (const w of r.warnings) console.error(`${name}:${w.line}:${w.col}: ${yellow("warning")} [${w.phase}] ${w.message}`);
  if (r.errors.length) {
    for (const e of r.errors) console.error(`${name}:${e.line}:${e.col}: ${red("error")} [${e.phase}] ${e.message}`);
    console.error(`${r.errors.length} error(s); compilation stopped at ${C.PHASES.find((p) => r.status[p.id] === "error").name}.`);
    process.exit(1);
  }

  const out = opts.emit ? emitPhase(C, r, opts.emit)
    : opts.target === "nand" ? r.output.nand.netlist : r.output[opts.target];
  if (opts.output) fs.writeFileSync(opts.output, out + "\n");
  else process.stdout.write(out + "\n");
}

function readFile(file) {
  try { return fs.readFileSync(file, "utf8"); }
  catch { console.error(`lgc: cannot read '${file}'`); process.exit(2); }
}

main();
