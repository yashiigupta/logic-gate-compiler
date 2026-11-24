#!/usr/bin/env bash
# Compiles every example to Verilog, a NAND netlist and a self-checking
# testbench, then simulates both with Icarus Verilog. Also builds and runs
# the generated C. Fails if any row of any truth table disagrees.
set -euo pipefail
cd "$(dirname "$0")/.."
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT

node -e '
  const fs = require("fs");
  const { loadCompiler } = require("./src/node/loader.js");
  const C = loadCompiler(["src/ui/examples.js"]);
  C.EXAMPLES.forEach((e, i) => {
    const r = C.compile(e.code);
    if (!r.output) return;
    fs.writeFileSync(`${process.argv[1]}/ex${i}.v`, r.output.verilog);
    fs.writeFileSync(`${process.argv[1]}/ex${i}_nand.v`, r.output.nand.netlist.replace("module circuit_nand", "module circuit"));
    fs.writeFileSync(`${process.argv[1]}/ex${i}_tb.v`, r.output.testbench);
    fs.writeFileSync(`${process.argv[1]}/ex${i}.c`, r.output.c);
  });' "$out"

status=0
for v in "$out"/ex*_tb.v; do
  base=${v%_tb.v}
  for impl in "$base.v" "${base}_nand.v"; do
    iverilog -o "$out/sim" "$impl" "$v"
    result=$(vvp -n "$out/sim")
    echo "$(basename "$impl"): $(echo "$result" | grep -E "^(PASS|FAIL|[0-9]+ row)" | tail -1)"
    echo "$result" | grep -q '^PASS' || status=1
  done
  gcc -Wall -Werror -o "$out/c_sim" "$base.c"
  "$out/c_sim" > /dev/null
done
exit $status
