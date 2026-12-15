// Moving a negated literal after a later literal that binds its variable (see ../not.js).

// Before L031-safety: move a negated literal after a later literal that binds its variable
// (`not a = f(1); a = f(2)`), in the safety check's respelled copy and for evaluation.
export function varNames(node, out = new Set()) {
  if (!node || typeof node !== 'object') return out;
  if (node.kind === 'Var' && !node.name.startsWith('_$')) out.add(node.name);
  for (const [field, value] of Object.entries(node)) {
    if (field === 'target' || field === 'with' || field === 'fn') continue;
    if (Array.isArray(value)) value.forEach((item) => varNames(item, out));
    else varNames(value, out);
  }
  return out;
}

export function reorderBody(body) {
  let moved = false;
  for (let i = 0; i < body.length; i += 1) {
    if (!body[i].negated) continue;
    const used = varNames(body[i]);
    const producer = body.findIndex((lit, j) => j > i && !lit.negated
      && [...varNames(lit)].some((name) => used.has(name)));
    if (producer === -1) continue;
    const [lit] = body.splice(i, 1);
    body.splice(producer, 0, lit);
    moved = true;
    i -= 1;
  }
  return moved;
}

export function reorderBodies(node, includeQuery, isQuery = false) {
  if (!node || typeof node !== 'object') return false;
  let moved = false;
  if (Array.isArray(node)) {
    if (node.length > 0 && node.every((item) => item && typeof item === 'object' && 'negated' in item)) {
      if (includeQuery || !isQuery) moved = reorderBody(node) || moved;
    }
    for (const item of node) moved = reorderBodies(item, includeQuery) || moved;
    return moved;
  }
  for (const [field, value] of Object.entries(node)) {
    if (field === 'target') continue;
    moved = reorderBodies(value, includeQuery) || moved;
  }
  return moved;
}

