// L022-some: `some x, y`: declared locals and their scope (DESIGN.md "Leaves").
//
// The declaration itself always holds. Its work is done by the `locals` stage (L012-assign), which renames the
// declared names apart on a copy of the program and raises OPA's declaration errors (a redeclared argument, an
// unused declared variable, a variable assigned or declared above). The program that runs keeps source names, so
// this leaf's evaluator drops any outer binding of a declared name: from the declaration on, the name is the new
// local, unbound until a later literal binds it.
//
// Syntax: `some` reads a comma-separated list of variables. When the literal is a `some … in` instead, it hands
// over to the `some in` registry entry (L024-some-in) with the parser positioned just after the `some` token, so
// that entry reads the key/value patterns, the `in` and the domain itself. Until L024 lands its stub throws
// not-implemented, and the parser core's fallback reads the simple variable forms of `some … in`.

import { Env } from '../core/env.js';
import { evaluate, intercept } from '../core/eval.js';
import { ready } from '../core/iteration.js';
import { defineNode, defineSyntax, syntaxOf } from '../core/registry.js';

const OPENERS = new Set(['[', '{', '(']);
const CLOSERS = new Set([']', '}', ')']);

// Whether the literal that starts after `some` is a `some … in`: a top-level `in` before the literal ends.
// Brackets nest (a pattern may hold a comprehension or a call), and a newline ends the literal unless it follows
// a comma. The scan only looks ahead; it consumes nothing.
function isSomeIn(p) {
  let depth = 0;
  let prev = null;
  for (let i = 0; ; i++) {
    const tok = p.peek(i);
    if (tok.type === 'eof') return false;
    if (depth === 0) {
      if (tok.value === ';' || tok.value === '}') return false;
      if (tok.nl && prev !== null && prev.value !== ',') return false;
      if (tok.type === 'keyword' && tok.value === 'in') return true;
    }
    if (OPENERS.has(tok.value)) depth += 1;
    else if (CLOSERS.has(tok.value)) depth -= 1;
    prev = tok;
  }
}

function parseVar(p) {
  const tok = p.peek();
  if (tok.type !== 'ident') p.fail('expected variable');
  p.next();
  return { kind: 'Var', name: tok.value, text: tok.text };
}

// `some x, y`, the `some` token already consumed by the parser core and handed in as `start`.
function parseSome(p, start) {
  if (isSomeIn(p)) {
    const parse = syntaxOf('literal', 'some in');
    if (parse === undefined) p.fail('unexpected "in" after "some"');
    return parse(p, start);
  }
  const vars = [parseVar(p)];
  while (p.accept(',')) vars.push(parseVar(p));
  // A wildcard declares nothing OPA checks or binds (`some _` holds, never `declared var _ unused`),
  // so it stands in the text alone, not among the declared variables.
  return { kind: 'Some', text: p.text(start), vars: vars.filter((v) => v.name !== '_'), negated: false, with: [] };
}

// The env with every binding of `names` removed, innermost frame first, so a declared local starts unbound and
// shadows whatever the name meant outside the declaration.
function without(env, names) {
  if (names.size === 0) return env;
  const kept = [];
  for (let frame = env.frame; frame !== null; frame = frame.next) {
    if (!names.has(frame.name)) kept.push(frame);
  }
  let frame = null;
  for (let i = kept.length - 1; i >= 0; i--) {
    frame = { name: kept[i].name, value: kept[i].value, next: frame };
  }
  return new Env(env.ctx, frame);
}

function* evalSome(literal, env) {
  const names = new Set(literal.vars.map((v) => v.name).filter((name) => name !== '_'));
  yield without(env, names);
}

defineSyntax('literal', 'some', parseSome);
defineNode('Some', evalSome);

// The evaluation core answers a `Some` literal itself ([env]) before it looks in the node table, so the shadowing
// above also stands in front of it.
intercept('literal', 'Some', (literal, env) => evalSome(literal, env));

// A declared variable may be bound by a ref that iterates over it in a later literal (`some foo` then
// `foo == input.foos[foo]`): OPA's compiler takes such refs out to run first. core/iteration.js `ready` is that
// step, and the collections leaf already runs it for composite terms; here it runs for a call whose arguments wait
// on a variable one of their refs binds. `=` and `:=` are left to their own leaves, which solve their sides
// themselves. A call is where this stands, not the literal, so a query expression is read the same way.
intercept('node', 'Call', function* readyCall(term, env, next) {
  const special = term.target?.kind === 'builtin'
    && (term.target.name === 'eq' || term.target.name === 'assign');
  if (special) {
    yield* next();
    return;
  }
  // `ready` answers the env itself when no ref has to run first; then the call is the core's as before. Under a
  // readied env the call is evaluated again, and that time `ready` answers the env itself.
  for (const e of ready(term.args, env, evaluate)) {
    if (e === env) yield* next();
    else yield* evaluate(term, e);
  }
});
