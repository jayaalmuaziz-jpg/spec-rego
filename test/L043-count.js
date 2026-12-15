// L043-count: count over arrays, objects, sets and strings (DESIGN.md "Leaves"). Expected
// outcomes are OPA v1.23.0's: strings count code points; other types are an operand type error.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rego } from '../src/index.js';

const bound = (query, extra = {}) =>
  JSON.parse(rego({ query, ...extra })).map((row) => row.bindings?.x);

test('arrays, objects and sets count their elements', () => {
  assert.deepEqual(bound('x := count([1, 2, 3])'), [3]);
  assert.deepEqual(bound('x := count([])'), [0]);
  assert.deepEqual(bound('x := count({"a": 1, "b": 2})'), [2]);
  assert.deepEqual(bound('x := count({})'), [0]);
  assert.deepEqual(bound('x := count({1, 2, 2})'), [2]);
  assert.deepEqual(bound('x := count(set())'), [0]);
  assert.deepEqual(bound('x := count([[1], {"a": {2}}])'), [2]);
});

test('strings count Unicode code points, not bytes or graphemes', () => {
  assert.deepEqual(bound('x := count("abcde")'), [5]);
  assert.deepEqual(bound('x := count("")'), [0]);
  assert.deepEqual(bound('x := count("åäö")'), [3]);
  assert.deepEqual(bound('x := count("😀a")'), [2]);
  assert.deepEqual(bound('x := count("日本語")'), [3]);
  assert.deepEqual(bound('x := count(input.s)', { input: '{"s":"e\u0301"}' }), [2]); // combining acute apart
});

test('output argument form', () => {
  assert.deepEqual(bound('count([1, 2], x)'), [2]);
  assert.deepEqual(bound('count("héllo", x)'), [5]);
});

test('other operands: undefined non-strict, eval_type_error strict', () => {
  for (const v of ['null', 'true', '42', '1.5']) {
    assert.equal(rego({ query: 'x := count(input.v)', input: `{"v":${v}}` }), '[]', v);
    assert.throws(() => rego({ modules: ['package test\n\np := count(input.v)'], query: 'data.test.p = x', input: `{"v":${v}}`, strict: true }),
      (err) => err.code === 'eval_type_error'
        && err.message.includes('operand 1 must be one of {array, object, set, string} but got'),
      v);
  }
});

test('undefined operand stays undefined, strict or not', () => {
  assert.equal(rego({ query: 'x := count(input.missing)', input: '{}' }), '[]');
  assert.equal(rego({ query: 'x := count(input.missing)', input: '{}', strict: true }), '[]');
});
