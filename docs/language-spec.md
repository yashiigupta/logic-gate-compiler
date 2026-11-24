# Language specification

Source files use the `.lg` extension. A program describes one combinational circuit.

## Lexical structure

| Token | Pattern | Notes |
|---|---|---|
| `IDENTIFIER` | `[A-Za-z][A-Za-z0-9_]*` | case-sensitive; must not be a keyword |
| `CONSTANT` | `0` or `1` | any other number is a lexical error |
| keywords | `INPUT OUTPUT NOT AND NAND OR NOR XOR XNOR` | case-insensitive |
| symbols | `=` `;` `,` `(` `)` | |
| comments | `# …` or `// …` to end of line | ignored |

Whitespace (spaces, tabs, newlines) separates tokens and is otherwise ignored.
Statements may span several lines.

## Grammar (EBNF)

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

All binary operators are left-associative. Precedence, highest first:
`NOT`, then `AND`/`NAND`, then `XOR`/`XNOR`, then `OR`/`NOR`.

## Semantics

- Every signal is one bit.
- `INPUT` signals are driven from outside and may not be assigned.
- `OUTPUT` signals must be assigned exactly once.
- Any other assigned name is an internal **wire**, declared by its first assignment.
- A signal must be assigned before it is used. This also forbids combinational loops.
- Names of the form `t<number>` are reserved for compiler temporaries. Keywords of the
  target languages (`module`, `wire`, `assign`, …) are reserved as well.

## Diagnostics

| Phase | Kind | Message (example) |
|---|---|---|
| Lexical | error | `Unexpected character '&' (did you mean AND?)` |
| Lexical | error | `Invalid constant '2' (only 0 and 1 are allowed)` |
| Syntax | error | `Expected ')' but found ';'` |
| Semantic | error | `Undefined signal 'cary_in' (did you mean 'carry_in'?)` |
| Semantic | error | `'out' is assigned twice (first assigned at line 4)` |
| Semantic | error | `Cannot assign to 'a' because it is an INPUT` |
| Semantic | error | `Output 'y' is declared but never assigned` |
| Semantic | warning | `Input 'c' is declared but never used` |
| Optimization | warning | `Output 'y' is always 1: it does not depend on any input` |

Every diagnostic carries a line and column. The lexer and parser recover after an
error, so all errors of a phase are reported in one run.
