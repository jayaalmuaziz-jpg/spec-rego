// The declarations stage over an explicit body (see ../not.js): the body is a scope of its
// own, so a local it declares shadows an outer name of the same spelling from its declaration
// on (`a = 2; not { a := 1 }` is no redeclaration, and a reference before the `:=` still reads
// the outer `a`). The stage walks an explicit operand body in the outer scope, so when it
// refuses, recheck a copy with each explicit body's declared names renamed apart from their
// declaration on; only a refusal that stands there is OPA's.

import { checkDeclarations } from '../../compiler/declarations.js';
import { onStageError } from '../../core/compile.js';
import { CODES } from '../../core/errors.js';
import { copyOf } from '../../core/respell.js';

let bodyCount = 0;

function patternVars(node, out = []) {
  if (!node || typeof node !== 'object') return out;
  if (node.kind === 'Var') out.push(node);
  else for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach((item) => patternVars(item, out));
    else patternVars(value, out);
  }
  return out;
}

export function reviewNotDeclarations() {
  // Rename, in `body`, each declared name apart from its declaration on. `active` maps a
  // source name declared so far in this body to its renamed form; references before the
  // declaration keep the outer spelling.
  function renameDeclared(body) {
    bodyCount += 1;
    const suffix = `$body${bodyCount}`;
    const active = new Map();
    const renameNode = (node) => {
      if (Array.isArray(node)) {
        node.forEach(renameNode);
        return;
      }
      if (!node || typeof node !== 'object') return;
      if (node.kind === 'Var' && active.has(node.name)) {
        node.name = active.get(node.name);
        delete node.source;
        return;
      }
      Object.values(node).forEach(renameNode);
    };
    const declare = (vars) => {
      for (const v of vars) {
        if (!active.has(v.name)) active.set(v.name, `${v.name}${suffix}`);
        v.name = active.get(v.text ?? v.name) ?? v.name;
        delete v.source;
      }
    };
    for (const lit of body) {
      if (lit.kind === 'Expr' && lit.term.kind === 'Call' && lit.term.infix === ':=') {
        renameNode(lit.term.args[1]);
        renameNode(lit.with);
        declare(patternVars(lit.term.args[0]));
      } else if (lit.kind === 'Some') {
        declare(lit.vars);
        renameNode(lit.with);
      } else if (lit.kind === 'SomeIn') {
        renameNode(lit.domain);
        declare([...patternVars(lit.key), ...patternVars(lit.value)]);
        renameNode(lit.with);
      } else {
        renameNode(lit);
      }
    }
  }

  function renameExplicitBodies(node) {
    if (Array.isArray(node)) {
      node.forEach(renameExplicitBodies);
      return;
    }
    if (!node || typeof node !== 'object') return;
    if (node.kind === 'Not' && Array.isArray(node.body)) renameDeclared(node.body);
    else if (node.kind === 'And' || node.kind === 'Or') {
      if (node.explicitLeft === true && Array.isArray(node.left)) renameDeclared(node.left);
      if (node.explicitRight === true && Array.isArray(node.right)) renameDeclared(node.right);
    }
    Object.values(node).forEach(renameExplicitBodies);
  }

  onStageError((stage, error, program) => {
    if (stage !== 'declarations' || error?.code !== CODES.compile) return false;
    const copy = { modules: copyOf(program.modules), query: copyOf(program.query), tree: program.tree };
    renameExplicitBodies(copy.modules);
    renameExplicitBodies(copy.query);
    try {
      checkDeclarations(copy);
    } catch {
      return false;
    }
    return true;
  });
}
