/**
 * Sample programs shown in the "Examples" dropdown.
 * Valid programs first, then one example for each kind of error.
 */
const EXAMPLES = [
  {
    name: "Basic: (a AND b) OR NOT c",
    code: `# The example from the project brief
INPUT a, b, c;
OUTPUT out;

out = (a AND b) OR NOT c;`,
  },
  {
    name: "Half adder",
    code: `# Adds two bits
INPUT a, b;
OUTPUT sum, carry;

sum   = a XOR b;
carry = a AND b;`,
  },
  {
    name: "Full adder (uses a wire)",
    code: `# Adds three bits. 'p' is an internal wire.
INPUT a, b, cin;
OUTPUT sum, cout;

p    = a XOR b;
sum  = p XOR cin;
cout = (a AND b) OR (p AND cin);`,
  },
  {
    name: "2-to-1 multiplexer",
    code: `# y = d0 when s = 0, y = d1 when s = 1
INPUT s, d0, d1;
OUTPUT y;

y = (NOT s AND d0) OR (s AND d1);`,
  },
  {
    name: "Optimization demo",
    code: `# Watch the Optimization tab
INPUT a, b;
OUTPUT y, z;

y = NOT NOT a AND 1;   # double negation
z = (a AND b) OR (a AND b) OR 0;
unused = a XOR b;      # dead code`,
  },
  {
    name: "3-input majority (see K-Map tab)",
    code: `# Output is 1 when at least two inputs are 1
INPUT a, b, c;
OUTPUT m;

m = (a AND b AND NOT c) OR (a AND NOT b AND c)
  OR (NOT a AND b AND c) OR (a AND b AND c);`,
  },
  {
    name: "4-bit even parity (XNOR)",
    code: `# p = 1 when an even number of inputs are 1
INPUT d0, d1, d2, d3;
OUTPUT p;

p = (d0 XOR d1) XNOR (d2 XOR d3);`,
  },
  {
    name: "2-to-4 decoder",
    code: `# Exactly one output is 1 when enable is 1
INPUT en, s1, s0;
OUTPUT y0, y1, y2, y3;

y0 = en AND NOT s1 AND NOT s0;
y1 = en AND NOT s1 AND s0;
y2 = en AND s1 AND NOT s0;
y3 = en AND s1 AND s0;`,
  },
  {
    name: "2-bit comparator",
    code: `# Compares A = a1a0 with B = b1b0
INPUT a1, a0, b1, b0;
OUTPUT eq, gt, lt;

e1 = a1 XNOR b1;
e0 = a0 XNOR b0;
eq = e1 AND e0;
gt = (a1 AND NOT b1) OR (e1 AND a0 AND NOT b0);
lt = NOT eq AND NOT gt;`,
  },
  {
    name: "4-bit ripple-carry adder (9 inputs)",
    code: `# 4-bit ripple-carry adder: S = A + B + cin
INPUT a3, a2, a1, a0, b3, b2, b1, b0, cin;
OUTPUT s3, s2, s1, s0, cout;

p0 = a0 XOR b0;  s0 = p0 XOR cin;  c1 = (a0 AND b0) OR (p0 AND cin);
p1 = a1 XOR b1;  s1 = p1 XOR c1;   c2 = (a1 AND b1) OR (p1 AND c1);
p2 = a2 XOR b2;  s2 = p2 XOR c2;   c3 = (a2 AND b2) OR (p2 AND c2);
p3 = a3 XOR b3;  s3 = p3 XOR c3;   cout = (a3 AND b3) OR (p3 AND c3);`,
  },
  {
    name: "BCD to 7-segment decoder",
    code: `# BCD to seven-segment decoder (digits 0-9), b3 is the most significant bit
INPUT b3, b2, b1, b0;
OUTPUT sa, sb, sc, sd, se, sf, sg;

sa = b3 OR b1 OR (b2 AND b0) OR (NOT b2 AND NOT b0);
sb = NOT b2 OR (NOT b1 AND NOT b0) OR (b1 AND b0);
sc = b2 OR NOT b1 OR b0;
sd = b3 OR (NOT b2 AND NOT b0) OR (b1 AND NOT b0) OR (b2 AND NOT b1 AND b0) OR (NOT b2 AND b1);
se = (NOT b2 AND NOT b0) OR (b1 AND NOT b0);
sf = b3 OR (NOT b1 AND NOT b0) OR (b2 AND NOT b1) OR (b2 AND NOT b0);
sg = b3 OR (b2 AND NOT b1) OR (NOT b2 AND b1) OR (b1 AND NOT b0);`,
  },
  {
    name: "❌ Lexical error",
    code: `INPUT a, b;
OUTPUT out;

out = a & b;   # '&' is not a valid symbol
x = 2;         # only 0 and 1 are constants`,
  },
  {
    name: "❌ Syntax error",
    code: `INPUT a, b;
OUTPUT out, y;

out = (a AND b;   # missing ')'
y = a OR ;        # missing operand`,
  },
  {
    name: "❌ Semantic errors",
    code: `INPUT a, b;
OUTPUT out, never;

out = a AND c;    # 'c' is not defined
out = a OR b;     # 'out' assigned twice
a = 1;            # cannot assign to an INPUT
# 'never' is declared but never assigned`,
  },
];
