// The declarations stage over an explicit not-body (see ../not.js): the body is a scope of its
// own, so a local it declares shadows an outer name of the same spelling. The stage does not
// know the negation leaf's kind and walks the body in the outer scope, so when it refuses,
// recheck a copy with each not-body's declared names renamed apart; only a refusal that stands
// there is OPA's.

import { checkDeclarations } from '../../compiler/declarations.js';
import { onStageError } from '../../core/compile.js';
import { CODES } from '../../core/errors.js';
import { copyOf } from '../../core/respell.js';

// An explicit not-body is a scope of its own: a local it declares shadows an outer name of the
// same spelling. The declarations stage does not know this leaf's kind and walks the body in the
// outer scope, so when it refuses, recheck a copy with each not-body's declared names renamed
// apart; only a refusal that stands there is OPA's.
let notBodyCount = 0;

export function reviewNotDeclarations(declaredNames) {

function renameNotBodies(node) {
  if (Array.isArray(node)) {
    node.forEach(renameNotBodies);
    return;
  }
  if (!node || typeof node !== 'object') return;
  if (node.kind === 'Not' && Array.isArray(node.body)) {
    notBodyCount += 1;
    const renamed = new Map([...declaredNames(node.body)].map((name) => [name, `${name}$not${notBodyCount}`]));
    const rename = (inner) => {
      if (Array.isArray(inner)) {
        inner.forEach(rename);
        return;
      }
      if (!inner || typeof inner !== 'object') return;
      if (inner.kind === 'Var' && renamed.has(inner.name)) {
        inner.name = renamed.get(inner.name);
        delete inner.source;
      }
      Object.values(inner).forEach(rename);
    };
    rename(node.body);
  }
  Object.values(node).forEach(renameNotBodies);
}

onStageError((stage, error, program) => {
  if (stage !== 'declarations' || error?.code !== CODES.compile) return false;
  const copy = { modules: copyOf(program.modules), query: copyOf(program.query), tree: program.tree };
  renameNotBodies(copy.modules);
  renameNotBodies(copy.query);
  try {
    checkDeclarations(copy);
  } catch {
    return false;
  }
  return true;
});
}
