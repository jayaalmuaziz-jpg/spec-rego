// L054-types: is_array, is_boolean, is_null, is_number, is_object, is_set, is_string, type_name
// (DESIGN.md "Leaves"). Expected outcomes are OPA v1.23.0's: every is_* answers for every value and
// never errors; type_name names the type.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rego } from '../src/index.js';

const bound = (query) => JSON.parse(rego({ query })).map((row) => row.bindings?.x);

const VALUES = [
  ['null', 'null'],
  ['true', 'boolean'],
  ['false', 'boolean'],
  ['0', 'number'],
  ['-42.0', 'number'],
  ['1e10', 'number'],
  ['"hello"', 'string'],
  ['""', 'string'],
  ['[1, 2]', 'array'],
  ['[]', 'array'],
  ['{"a": 1}', 'object'],
  ['{}', 'object'],
  ['{1, 2}', 'set'],
  ['set()', 'set'],
];

test('type_name names every type', () => {
  for (const [value, name] of VALUES) {
    assert.deepEqual(bound(`x := type_name(${value})`), [name], value);
  }
});

test('each is_* holds exactly for its own type', () => {
  const predicates = {
    array: 'is_array', boolean: 'is_boolean', null: 'is_null', number: 'is_number',
    object: 'is_object', set: 'is_set', string: 'is_string',
  };
  for (const [value, name] of VALUES) {
    for (const [type, fn] of Object.entries(predicates)) {
      assert.deepEqual(bound(`x := ${fn}(${value})`), [type === name], `${fn}(${value})`);
    }
  }
});

test('output argument form binds the answer, false included', () => {
  assert.deepEqual(bound('is_number(1, x)'), [true]);
  assert.deepEqual(bound('is_number("a", x)'), [false]);
  assert.deepEqual(bound('type_name({1}, x)'), ['set']);
});

test('as a bare expression the boolean is the expression value', () => {
  assert.equal(rego({ query: 'is_string("a")' }),
    '[{"expressions":[{"text":"is_string(\\"a\\")","value":true}]}]');
  assert.equal(rego({ query: 'is_string(1)' }),
    '[{"expressions":[{"text":"is_string(1)","value":false}]}]');
});

test('undefined operand stays undefined, strict or not', () => {
  assert.equal(rego({ query: 'x := is_array(input.missing)', input: '{}' }), '[]');
  assert.equal(rego({ query: 'x := type_name(input.missing)', input: '{}', strict: true }), '[]');
});
