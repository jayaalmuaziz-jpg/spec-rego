// L021-not: negation holds when the inner side is undefined or false, and inner bindings do not escape.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rego } from '../src/index.js';

const run = (modules, query, extra = {}) => rego({ modules, query, ...extra });
const holds = (text) => `[{"expressions":[{"text":${JSON.stringify(text)},"value":true}]}]`;

test('undefined and false make negation hold; a holding inner side does not', () => {
  assert.equal(run([], 'not false'), holds('not false'));
  assert.equal(run([], 'not true'), '[]');
  assert.equal(run([], 'not input.x'), holds('not input.x'));
  assert.equal(run([], 'not 1 == 2'), holds('not 1 == 2'));
  assert.equal(run([], 'not 1 == 1'), '[]');
  assert.equal(run([], 'not {1, 2}'), '[]');
  assert.equal(run([], 'not {"a": 1}'), '[]');
});

test('rules, bound variables, and safety reordering', () => {
  const modules = ['package test\np := y if { y := "v0"; not data.test.q[y] }\nq contains x if { data.b[x] = v }'];
  assert.equal(
    run(modules, 'data.test.p = x', { data: '{"b":{"v1":"hello"}}' }),
    '[{"bindings":{"x":"v0"},"expressions":[{"text":"data.test.p = x","value":true}]}]',
  );
  const rearranged = ['package negation\np := a if { not a = f(1); a = f(2) }\nf(x) := x'];
  assert.equal(
    run(rearranged, 'data.negation.p = x'),
    '[{"bindings":{"x":2},"expressions":[{"text":"data.negation.p = x","value":true}]}]',
  );
  assert.throws(
    () => run(['package test\np if { not x == 1 }'], 'data.test.p'),
    (err) => err.code === 'rego_unsafe_var_error' && err.message === 'var x is unsafe',
  );
});

test('builtin errors are undefined unless strict', () => {
  // The call is lifted out of the negation, so its error leaves the query undefined.
  assert.equal(run([], 'not 1 / 0 == 1'), '[]');
  assert.throws(
    () => run([], 'not 1 / 0 == 1', { strict: true }),
    (err) => err.code === 'eval_builtin_error' && err.message === 'div: divide by zero',
  );
});

test('with modifiers apply to the negated literal', () => {
  assert.equal(run([], 'not input.x with input as {"x": true}'), '[]');
  assert.equal(
    run([], 'not input.x with input as {"x": false}'),
    holds('not input.x with input as {"x": false}'),
  );
});

test('explicit not-body, scoped locals, and package-local names', () => {
  const body = ['package test\nimport future.keywords.not\np if { not { input.a; input.b } }'];
  assert.equal(run(body, 'data.test.p', { input: '{"a":true}' }), holds('data.test.p'));
  assert.equal(run(body, 'data.test.p', { input: '{"a":true,"b":true}' }), '[]');
  const scoped = ['package test\nimport future.keywords.not\np if { a = 2; not { a := 1; a == 3 }; a == 2 }'];
  assert.equal(run(scoped, 'data.test.p'), holds('data.test.p'));
  const local = ['package test\nimport future.keywords.not\nf(x) := x + 1\nq := false\n'
    + 'p if { not { f(1) == 3 }; not { q } }'];
  assert.equal(run(local, 'data.test.p'), holds('data.test.p'));
  // A variable the body reads may be bound after it; safety reordering moves the body.
  const later = ['package test\nimport future.keywords.not\np if { not { a == 3 }; a = 2 }'];
  assert.equal(run(later, 'data.test.p'), holds('data.test.p'));
  assert.throws(
    () => run(['package test\nimport future.keywords.not\np if { not { a == 3 } }'], 'data.test.p'),
    (err) => err.code === 'rego_unsafe_var_error' && err.message === 'var a is unsafe',
  );
});

test('without the keyword import, not { … } is a negated set term', () => {
  assert.equal(run([], 'not {false}'), '[]');
  assert.equal(run([], 'not {input.missing}'), '[]');
  assert.equal(run(['package test\np if { not {false} }'], 'data.test.p'), '[]');
  const grouped = ['package test\nimport future.keywords.not\np if { not {false} }'];
  assert.equal(run(grouped, 'data.test.p'), holds('data.test.p'));
});

test('a negated literal keeps its place among bound variables', () => {
  assert.equal(
    run([], 'x = 1; not x == 2; y = x'),
    '[{"bindings":{"x":1,"y":1},"expressions":[{"text":"x = 1","value":true},'
      + '{"text":"not x == 2","value":true},{"text":"y = x","value":true}]}]',
  );
});

test('a wildcard declaration in an explicit body holds', () => {
  const wildcard = ['package test\nimport future.keywords.not\np if { not { some _; input.a } }'];
  assert.equal(run(wildcard, 'data.test.p', { input: '{"a":true}' }), '[]');
});
