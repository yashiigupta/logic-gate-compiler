/**
 * Loads the browser compiler files into one Node.js sandbox, in the same
 * order as the <script> tags in index.html, and returns its functions.
 * Used by the command-line compiler (bin/lgc.js) and the test suite.
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const COMPILER_FILES = [
  "lexer", "parser", "semantic", "ir", "optimizer", "minimizer", "techmap", "codegen", "pipeline",
].map((f) => `src/compiler/${f}.js`);

function loadCompiler(extraFiles = []) {
  const root = path.join(__dirname, "..", "..");
  const source = [...COMPILER_FILES, ...extraFiles].map((f) => fs.readFileSync(path.join(root, f), "utf8")).join("\n");
  const exportsList = ["compile", "tokenize", "parse", "formatInstruction", "runIR", "PHASES"];
  if (extraFiles.some((f) => f.endsWith("examples.js"))) exportsList.push("EXAMPLES");
  return vm.runInNewContext(`${source}\n;({ ${exportsList.join(", ")} })`, {});
}

module.exports = { loadCompiler, COMPILER_FILES };
