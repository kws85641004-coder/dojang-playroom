'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'charades-game.js'), 'utf8');
const context = { window: {} };
vm.createContext(context);
vm.runInContext(source, context, { filename: 'charades-game.js' });
const topics = context.window.DojangCharades.DEFAULT_TOPICS;

test('all built-in charades topics have at least 100 unique, non-empty prompts', () => {
  assert.deepEqual(
    Array.from(topics, topic => topic.id),
    ['taekwondo', 'animals', 'sports', 'food', 'jobs', 'characters', 'school', 'vehicles', 'nature', 'instruments', 'places']
  );

  for (const topic of topics) {
    assert.equal(topic.words.length, 100, `${topic.id} has ${topic.words.length} prompts, expected exactly 100`);
    const normalized = topic.words.map(word => String(word).trim().replace(/\s+/g, ' '));
    assert.ok(normalized.every(Boolean), `${topic.id} contains an empty prompt`);
    assert.equal(new Set(normalized).size, normalized.length, `${topic.id} contains duplicate prompts`);
  }
});
