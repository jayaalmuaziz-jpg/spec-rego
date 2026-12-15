// L043-count: count over arrays, objects, sets and strings (code points). Its row is in DESIGN.md "Leaves".
//
// OPA's count (topdown/builtins.go: builtinCount) answers the length of an array, the number of entries of an
// object, the number of elements of a set, and for a string the number of Unicode code points
// (utf8.RuneCountInString: a combining mark counts apart from its base, an astral character counts once).
// Every other operand is refused in OPA's words: eval_type_error `count: operand 1 must be one of
// {array, object, set, string} but got <type>`; whether that stops the query or leaves the call undefined is
// the evaluator's strict-mode business, so the builtin always throws.
//
// Arrays are JS arrays, objects RegoObject and sets RegoSet (core/value.js), each with its size at hand; a
// string's code points are its iterator's steps. The answer is a RegoNumber of the integer count.

import { SIMPLE_BUILTINS } from '../eval/eval/builtins.js';
import { num } from '../core/number.js';
import { operandTypeError } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { isArray, isObject, isSet, isString } from '../core/value.js';

// Code points of `s`: a surrogate pair is one, however the string was spelled into the program.
function codePoints(s) {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
      const d = s.charCodeAt(i + 1);
      if (d >= 0xdc00 && d <= 0xdfff) i++;
    }
    n++;
  }
  return n;
}

function count([v]) {
  if (isString(v)) return num(codePoints(v));
  if (isArray(v)) return num(v.length);
  if (isObject(v) || isSet(v)) return num(v.size);
  throw operandTypeError('count', 1, v, 'array', 'object', 'set', 'string');
}

// L005-eval answers `count` inside the evaluator (SIMPLE_BUILTINS) as a stopgap until this leaf lands, counting
// a string by UTF-16 units; retire the name there so the builtin-table path calls the function above.
SIMPLE_BUILTINS.delete('count');

defineBuiltin('count', { fn: count });
