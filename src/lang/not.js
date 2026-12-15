// L021-not: Negation: `not expr` and the explicit body `not { ... }` (DESIGN.md "Leaves").
//
// Negation holds when the inner side has no successful evaluation under the outer bindings:
// undefined and false both count, inner bindings never escape, and a builtin error inside is
// undefined unless strict-builtin-errors is on.

import { treeNodeAt } from '../compiler/modules.js';
import { catalogueEntry } from '../core/catalogue.js';
import { afterStages } from '../core/compile.js';
import { CODES, RegoError, regoError } from '../core/errors.js';
import { evalBody, evalLiteral, intercept } from '../core/eval.js';
import { defineNode, defineSyntax, syntaxOf } from '../core/registry.js';
import { copyOf, spelling } from '../core/respell.js';
import { ASSIGN, UNIFY } from '../core/syntax.js';
import { isString } from '../core/value.js';
import { makeBuiltinRef, tryCommaIn } from '../parser/expr.js';
import { reviewNotDeclarations } from './not/declarations.js';
import { reorderBodies, reorderBody, varNames } from './not/reorder.js';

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
  // Where the module imports the keyword, `not { … }` and `not (…)` are the logic leaf's
  // explicit body/group (its `logic` table's `not`); hand those over, and read the body here
  // only where that reading does not apply.
  if (p.at('{') || p.at('(')) {
    const mark = p.mark();
    try {
      const node = syntaxOf('logic', 'not')(p, null, start);
      if (node.kind === 'And' || node.kind === 'Or') return node;
      p.reset(mark);
    } catch (err) {
      if (err?.code !== CODES.parse) throw err;
      p.reset(mark);
    }
  }
  if (p.at('{')) {
    const mark = p.mark();
    try {
      p.next();
      if (p.at('}')) p.fail('unexpected } token after "not {"');
      const body = p.parseBody('}');
      return { kind: 'Not', text: p.text(start), body, negated: true, with: [] };
    } catch (err) {
      if (err?.code !== CODES.parse) throw err;
      p.reset(mark);
    }
  }
  return parseExpr(p, start);
}

const isBuiltinError = (err) => err instanceof RegoError
  && (err.code === CODES.evalType || err.code === CODES.evalBuiltin);

function recordBuiltinError(env, err) {
  const errors = env.ctx.builtinErrors;
  if (errors[errors.length - 1] !== err) errors.push(err);
}

// The compiler does not resolve inside an explicit not-body; resolve a copy once at evaluation time.
const resolvedBodies = new WeakMap();

function moduleOf(literal, program) {
  const contains = (node) => {
    if (!node || typeof node !== 'object') return false;
    if (node === literal) return true;
    return Object.values(node).some((value) => (Array.isArray(value)
      ? value.some(contains)
      : contains(value)));
  };
  return program.modules.find((mod) => mod.rules.some(contains)) ?? null;
}

function declaredNames(body) {
  const names = new Set();
  const collect = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.kind === 'Var') names.add(node.name);
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(collect);
      else collect(value);
    }
  };
  for (const lit of body) {
    if (lit.kind === 'Expr' && lit.term.kind === 'Call' && lit.term.infix === ':=') collect(lit.term.args[0]);
    if (lit.kind === 'Some') lit.vars.forEach(collect);
    if (lit.kind === 'SomeIn' || lit.kind === 'Every') {
      collect(lit.key);
      collect(lit.value);
    }
  }
  return names;
}

function resolveBody(literal, env) {
  const program = env.ctx.program;
  const cached = resolvedBodies.get(literal);
  if (cached?.program === program) return cached.body;

  const mod = moduleOf(literal, program);
  const pkg = mod === null ? [] : mod.package.path.map((seg) => seg.value);
  const ruleNames = new Set((mod?.rules ?? []).map((rule) => rule.ref.head.name));
  const body = copyOf(literal.body);
  const locals = declaredNames(body);

  const pkgRef = (name, path, text) => ({
    kind: 'Ref',
    text,
    head: { kind: 'Var', name: 'data', text: 'data' },
    path: [...pkg, name].map((value) => ({ kind: 'Scalar', value, text: value })).concat(path),
  });
  const dotted = (ref) => {
    if (ref.kind !== 'Ref' || ref.head.kind !== 'Var') return null;
    const parts = [ref.head.name];
    for (const seg of ref.path) {
      if (seg.kind !== 'Scalar' || !isString(seg.value)) return null;
      parts.push(seg.value);
    }
    return parts;
  };

  const resolve = (node, declaring = false) => {
    if (Array.isArray(node)) return node.map((item) => resolve(item, declaring));
    if (!node || typeof node !== 'object' || typeof node.kind !== 'string') return node;
    if (node.kind === 'Var') {
      if (!declaring && ruleNames.has(node.name) && !locals.has(node.name) && env.lookup(node.name) === undefined) {
        return pkgRef(node.name, [], node.text);
      }
      return node;
    }
    if (node.kind === 'Ref') {
      const path = node.path.map((seg) => resolve(seg));
      if (node.head.kind === 'Var' && ruleNames.has(node.head.name) && !locals.has(node.head.name)
        && env.lookup(node.head.name) === undefined) {
        return pkgRef(node.head.name, path, node.text);
      }
      return { ...node, head: resolve(node.head), path };
    }
    if (node.kind === 'Call') {
      const fn = resolve(node.fn);
      const args = node.args.map((arg, i) => resolve(arg, node.infix === ':=' && i === 0));
      let target = node.target;
      if (target === null) {
        const parts = dotted(fn);
        const name = parts?.join('.');
        if (name !== undefined && name !== null && catalogueEntry(name) !== undefined) {
          target = { kind: 'builtin', name };
        } else if (parts?.[0] === 'data') {
          const path = parts.slice(1);
          if (treeNodeAt(program.tree, path)?.rules?.kind === 'function') target = { kind: 'function', path };
        } else if (parts?.length === 1 && ruleNames.has(parts[0])) {
          target = { kind: 'function', path: [...pkg, parts[0]] };
        }
      }
      return { ...node, fn, args, target };
    }
    const out = { ...node };
    for (const [field, value] of Object.entries(node)) {
      if (field === 'target') continue;
      out[field] = Array.isArray(value) ? value.map((item) => resolve(item)) : resolve(value);
    }
    return out;
  };

  const resolved = body.map((lit) => resolve(lit));
  resolvedBodies.set(literal, { program, body: resolved });
  return resolved;
}


function patternNames(term, out = new Set()) {
  if (!term || typeof term !== 'object') return out;
  if (term.kind === 'Var') out.add(term.name);
  if (term.kind === 'ArrayTerm' || term.kind === 'SetTerm') term.items.forEach((item) => patternNames(item, out));
  if (term.kind === 'ObjectTerm') term.entries.forEach(([, value]) => patternNames(value, out));
  return out;
}

// Variables an explicit not-body needs from outside: not declared or bound inside it. The compile
// safety check does not look inside this leaf's kind, so evaluation reports them as OPA would.
function requiredBodyVars(body) {
  const produced = declaredNames(body);
  for (const lit of body) {
    if (lit.negated) continue;
    if (lit.kind === 'SomeIn') {
      patternNames(lit.key, produced);
      patternNames(lit.value, produced);
    } else if (lit.kind === 'Expr' && lit.term.kind === 'Call' && lit.term.infix === ':=') {
      patternNames(lit.term.args[0], produced);
    } else if (lit.kind === 'Expr' && lit.term.kind === 'Call' && lit.term.infix === '=') {
      patternNames(lit.term.args[0], produced);
      patternNames(lit.term.args[1], produced);
    } else if (lit.kind === 'Expr' && lit.term.kind === 'Ref') {
      lit.term.path.forEach((seg) => patternNames(seg, produced));
    }
  }
  return [...varNames(body)].filter((name) => !produced.has(name) && name !== 'data' && name !== 'input');
}

function* evalNot(literal, env) {
  const resolved = literal.kind === 'Not' ? resolveBody(literal, env) : null;
  if (resolved !== null) {
    for (const name of requiredBodyVars(resolved)) {
      if (env.lookup(name) === undefined) throw regoError(CODES.unsafeVar, `var ${name} is unsafe`);
    }
  }
  const inner = resolved !== null
    ? evalBody(resolved, env)
    : evalLiteral({ ...literal, negated: false }, env);
  const it = inner[Symbol.iterator]();
  const errorsBefore = env.ctx.builtinErrors.length;
  let any = false;
  try {
    for (let step = it.next(); !step.done; step = it.next()) {
      // A builtin error on the way to this success makes that path undefined, not a success.
      if (env.ctx.builtinErrors.length === errorsBefore) {
        any = true;
        break;
      }
      if (env.ctx.strict) throw env.ctx.builtinErrors[errorsBefore];
      env.ctx.builtinErrors.length = errorsBefore;
    }
  } catch (err) {
    if (!isBuiltinError(err)) throw err;
    recordBuiltinError(env, err);
    if (env.ctx.strict) throw err;
  } finally {
    it.return?.();
  }
  if (!any && env.ctx.strict && env.ctx.builtinErrors.length > errorsBefore) {
    throw env.ctx.builtinErrors[errorsBefore];
  }
  if (!any) yield env;
}

defineSyntax('literal', 'not', parseNot);
defineNode('Not', evalNot);
intercept('literal', 'Not', (literal, env) => evalNot(literal, env));

spelling((program) => {
  reorderBodies(program.modules, true);
  reorderBodies(program.query, true, true);
});

afterStages((program) => {
  reorderBodies(program.modules, false);
  reorderBody(program.query);
});


reviewNotDeclarations(declaredNames);
