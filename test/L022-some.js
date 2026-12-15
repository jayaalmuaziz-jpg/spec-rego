// L022-some: `some x, y` declared locals. Expected outcomes are OPA v1.23.0's; the declaration errors are the
// locals stage's (L012-assign), and `some … in` is L024's, read by the parser fallback until it lands.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rego } from '../src/index.js';

test('a declared variable is bound by a later literal', () => {
  assert.equal(
    rego({ query: 'some x; x = 1' }),
    '[{"bindings":{"x":1},"expressions":[{"text":"some x","value":true},{"text":"x = 1","value":true}]}]',
  );
  assert.equal(
    rego({ query: 'some x, y; x = 1; y = 2' }),
    '[{"bindings":{"x":1,"y":2},"expressions":[{"text":"some x, y","value":true},'
      + '{"text":"x = 1","value":true},{"text":"y = 2","value":true}]}]',
  );
});

test('a declared variable is bound by a ref that iterates over it', () => {
  const modules = ['package test\n\np := foo if {\n\tsome foo\n\tfoo == input.foos[foo]\n}\n'];
  assert.equal(
    rego({ modules, query: 'data.test.p = x', input: '{"foos":[2,1,0]}' }),
    '[{"bindings":{"x":1},"expressions":[{"text":"data.test.p = x","value":true}]}]',
  );
  assert.equal(
    rego({ modules, query: 'data.test.p = x', input: '{"foos":["foo"]}' }),
    '[]',
  );
});

test('the declaration shadows an outer binding and a rule of its name', () => {
  const modules = ['package t\nx := 1\np := x if { some x; x = 2 }'];
  assert.equal(
    rego({ modules, query: 'data.t.p' }),
    '[{"expressions":[{"text":"data.t.p","value":2}]}]',
  );
});

test('declaration errors', () => {
  const fails = (args, code, message) => assert.throws(
    () => rego(args),
    (err) => err.code === code && err.message === message,
  );
  fails({ query: 'some x' }, 'rego_compile_error', 'declared var x unused');
  fails({ query: 'some x; some x; x = 1' }, 'rego_compile_error', 'var x declared above');
  fails(
    { query: 'data.t.p', modules: ['package t\np := x if { x := 1; some x }'] },
    'rego_compile_error',
    'var x assigned above',
  );
  fails(
    { query: 'data.t.p', modules: ['package t\nf(x) := x if { some x; x = 1 }\np := f(2)'] },
    'rego_compile_error',
    'arg x redeclared',
  );
  fails({ query: 'some 1; true' }, 'rego_parse_error', 'expected variable');
});

test('some … in still reads through the fallback', () => {
  assert.equal(
    rego({ query: 'some x in [1, 2]; x == 2' }),
    '[{"bindings":{"x":2},"expressions":[{"text":"some x in [1, 2]","value":true},'
      + '{"text":"x == 2","value":true}]}]',
  );
  assert.equal(
    rego({ query: 'some k, v in [10, 20]; v == 20' }),
    '[{"bindings":{"k":1,"v":20},"expressions":[{"text":"some k, v in [10, 20]","value":true},'
      + '{"text":"v == 20","value":true}]}]',
  );
});

test('a wildcard declaration holds and declares nothing', () => {
  assert.equal(
    rego({ query: 'some _; true' }),
    '[{"expressions":[{"text":"some _","value":true},{"text":"true","value":true}]}]',
  );
  assert.equal(
    rego({ query: 'some _, x; x = 1' }),
    '[{"bindings":{"x":1},"expressions":[{"text":"some _, x","value":true},{"text":"x = 1","value":true}]}]',
  );
});
