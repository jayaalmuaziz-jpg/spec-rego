// L021-not: Negation: `not expr` and the explicit body `not { ... }` (DESIGN.md "Leaves").
//
// Negation holds when the inner side has no successful evaluation under the outer bindings:
// undefined and false both count, and inner bindings never escape. A plain negated expression
// is evaluated by the core's negation (core/negation.js), which lifts what OPA's compiler takes
// out of it; this leaf reads the literal. The explicit body and the group `not (…)` stand only
// where the module enables them (`import future.keywords.not`, `future.keywords`, `rego.v2`):
// there the logic leaf's `not` reads them as a negated explicit operand, so the compile stages
// resolve, check and reorder its body like any other scoped body. Where they are not enabled,
// `not { … }` is a negated set, object or comprehension term, as OPA reads it.

import { CODES } from '../core/errors.js';
import { evalBody, evalLiteral, intercept } from '../core/eval.js';
import { defineNode, defineSyntax, syntaxOf } from '../core/registry.js';
import { ASSIGN, UNIFY } from '../core/syntax.js';
import { makeBuiltinRef, tryCommaIn } from '../parser/expr.js';
import { reviewNotDeclarations } from './not/declarations.js';

function parseExpr(p, start) {
  let term = tryCommaIn(p, p.parseTerm());
  if (p.at('=') || p.at(':=')) {
    const op = p.next();
    const right = p.parseTerm();
    const fnName = op.value === ':=' ? ASSIGN : UNIFY;
    term = {
      kind: 'Call', text: p.text(start), fn: makeBuiltinRef(fnName), args: [term, right], target: null, infix: op.value,
    };
  }
  return { kind: 'Expr', text: p.text(start), term, negated: true, with: [] };
}

function parseNot(p, start) {
  // `not { … }` and `not (…)` are the logic leaf's to read: an explicit body or group where the
  // module enables it, a negated set or parenthesised term where it does not, and either may
  // stand as the first operand of an `and`/`or` chain the module enables.
  if (p.at('{') || p.at('(')) return syntaxOf('logic', 'not')(p, null, start);
  return parseExpr(p, start);
}

// A negated literal neither the core's negation (a plain expression) nor the logic leaf (an
// explicit body or group) answered for: it holds once when its inner side has no solution, a
// builtin error inside leaving that side undefined unless strict-builtin-errors is on.
function* evalNot(literal, env) {
  const inner = Array.isArray(literal.body)
    ? evalBody(literal.body, env)
    : evalLiteral({ ...literal, negated: false }, env);
  const it = inner[Symbol.iterator]();
  let any = false;
  try {
    any = !it.next().done;
  } catch (err) {
    const builtin = err?.code === CODES.evalType || err?.code === CODES.evalBuiltin;
    if (!builtin || env.ctx.strict) throw err;
    env.ctx.builtinErrors.push(err);
  } finally {
    it.return?.();
  }
  if (!any) yield env;
}

defineSyntax('literal', 'not', parseNot);
defineNode('Not', evalNot);
intercept('literal', 'Not', (literal, env) => evalNot(literal, env));

reviewNotDeclarations();
