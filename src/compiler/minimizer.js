/**
 * PHASE 5b — GLOBAL LOGIC MINIMIZATION (Quine–McCluskey)
 * ---------------------------------------------------------------
 * Input : optimized TAC + list of inputs/outputs
 * Output: for every output, its minimal Sum-of-Products (SOP) form
 *
 * The peephole optimizer (optimizer.js) only looks at one instruction at a
 * time. Quine–McCluskey looks at the WHOLE function of an output:
 *
 *   1. Build the minterm list from the truth table   (rows where out = 1)
 *   2. Repeatedly merge implicants that differ in exactly one bit
 *        0101 + 0111  →  01-1
 *      Implicants that can no longer be merged are PRIME implicants.
 *   3. Pick ESSENTIAL primes (the only prime covering some minterm), then
 *      cover the remaining minterms greedily (largest cover first).
 *
 * Example:  y = (a AND b) OR (a AND NOT b)   →   y = a
 *
 * Limited to MAX_QM_INPUTS inputs because the table has 2^n rows.
 */

const MAX_QM_INPUTS = 10;

// Number of 1 bits in an implicant pattern like "01-1".
const onesIn = (p) => [...p].filter((c) => c === "1").length;

// Merge two patterns that differ in exactly one fixed bit, otherwise null.
function combinePatterns(p, q) {
  let diff = -1;
  for (let i = 0; i < p.length; i++) {
    if (p[i] === q[i]) continue;
    if (p[i] === "-" || q[i] === "-" || diff !== -1) return null;
    diff = i;
  }
  return diff === -1 ? null : p.slice(0, diff) + "-" + p.slice(diff + 1);
}

function primeImplicants(minterms, n) {
  let groups = minterms.map((m) => ({ pattern: m.toString(2).padStart(n, "0"), covers: [m] }));
  const primes = new Map();

  while (groups.length) {
    const used = new Set();
    const next = new Map();
    for (let i = 0; i < groups.length; i++) {
      for (let j = i + 1; j < groups.length; j++) {
        if (Math.abs(onesIn(groups[i].pattern) - onesIn(groups[j].pattern)) !== 1) continue;
        const merged = combinePatterns(groups[i].pattern, groups[j].pattern);
        if (!merged) continue;
        used.add(i); used.add(j);
        if (!next.has(merged)) {
          next.set(merged, { pattern: merged, covers: [...new Set([...groups[i].covers, ...groups[j].covers])].sort((a, b) => a - b) });
        }
      }
    }
    groups.forEach((g, i) => { if (!used.has(i) && !primes.has(g.pattern)) primes.set(g.pattern, g); });
    groups = [...next.values()];
  }
  return [...primes.values()];
}

function selectCover(primes, minterms) {
  const chosen = [];
  const remaining = new Set(minterms);
  const essential = new Set();

  // Essential prime implicants: the only prime that covers some minterm.
  for (const m of minterms) {
    const covering = primes.filter((p) => p.covers.includes(m));
    if (covering.length === 1) essential.add(covering[0]);
  }
  for (const p of essential) { chosen.push(p); p.covers.forEach((m) => remaining.delete(m)); }

  // Greedy cover for what is left (fewest literals breaks ties).
  while (remaining.size) {
    let best = null, bestCount = -1;
    for (const p of primes) {
      if (chosen.includes(p)) continue;
      const count = p.covers.filter((m) => remaining.has(m)).length;
      const better = count > bestCount ||
        (count === bestCount && best && p.pattern.split("-").length > best.pattern.split("-").length);
      if (better) { best = p; bestCount = count; }
    }
    chosen.push(best);
    best.covers.forEach((m) => remaining.delete(m));
  }
  return { chosen, essential: [...essential].map((p) => p.pattern) };
}

function patternToTerm(pattern, inputs) {
  const literals = [];
  [...pattern].forEach((c, i) => {
    if (c === "1") literals.push(inputs[i]);
    if (c === "0") literals.push(`NOT ${inputs[i]}`);
  });
  if (!literals.length) return "1";
  return literals.length === 1 ? literals[0] : literals.join(" AND ");
}

// Minimize one output given its minterms over `inputs`.
function minimizeFunction(minterms, inputs) {
  const n = inputs.length;
  const total = 2 ** n;
  if (minterms.length === 0) return { sop: "0", primes: [], essential: [], terms: [], literals: 0 };
  if (minterms.length === total) return { sop: "1", primes: [], essential: [], terms: ["1"], literals: 0 };

  const primes = primeImplicants(minterms, n);
  const { chosen, essential } = selectCover(primes, minterms);
  const terms = chosen.map((p) => patternToTerm(p.pattern, inputs));
  const sop = terms.map((t) => (chosen.length > 1 && t.includes(" AND ") ? `(${t})` : t)).join(" OR ");
  const literals = chosen.reduce((sum, p) => sum + p.pattern.replace(/-/g, "").length, 0);
  return { sop, primes: primes.map((p) => ({ pattern: p.pattern, covers: p.covers })), essential, terms, literals };
}

function minimizeOutputs(code, inputs, outputs) {
  if (inputs.length > MAX_QM_INPUTS) {
    return { skipped: true, reason: `More than ${MAX_QM_INPUTS} inputs: Quine–McCluskey skipped`, functions: [] };
  }
  const total = 2 ** inputs.length;
  const minterms = Object.fromEntries(outputs.map((o) => [o, []]));
  for (let k = 0; k < total; k++) {
    const values = {};
    inputs.forEach((name, idx) => { values[name] = (k >> (inputs.length - 1 - idx)) & 1; });
    const env = runIR(code, values);
    outputs.forEach((o) => { if (env[o] === 1) minterms[o].push(k); });
  }
  return {
    skipped: false,
    functions: outputs.map((o) => ({ output: o, minterms: minterms[o], ...minimizeFunction(minterms[o], inputs) })),
  };
}
