'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createFaceStore, profileId } = require('../face-profiles');

const secret = 'f'.repeat(64);
const vector = Array(128).fill(1 / Math.sqrt(128));
const jpeg = Buffer.from([
  0xff, 0xd8,
  0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01, 0x00, 0x01, 0x01, 0x01, 0x11, 0x00,
  0xff, 0xda, 0x00, 0x02, 0x00, 0xff, 0xd9
]).toString('base64');
const snapshot = `data:image/jpeg;base64,${jpeg}`;
function tempStore(t, key = secret) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dojang-face-test-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return { directory, store: createFaceStore({ directory, secret: key }) };
}

test('face store fails closed without a dedicated strong encryption key', t => {
  const { store } = tempStore(t, '1234');
  assert.throws(() => store.list(), error => error.faceStatus === 503);
});

test('face profiles are encrypted at rest, mode-restricted and expose metadata without biometric values', t => {
  const { directory, store } = tempStore(t);
  const created = store.enroll({ studentName: '테스트 학생', vector, snapshot, consent: true, revision: 0 });
  assert.equal(created.id, profileId('테스트 학생'));
  assert.equal(created.registered, true); assert.equal(created.hasPhoto, true);
  assert.equal(Object.hasOwn(created, 'vector'), false); assert.equal(Object.hasOwn(created, 'snapshot'), false);
  const filename = path.join(directory, 'profiles.enc');
  const onDisk = fs.readFileSync(filename, 'utf8');
  assert.doesNotMatch(onDisk, /테스트 학생|data:image\/jpeg|MobileFaceNet/);
  assert.doesNotMatch(onDisk, new RegExp(vector[0].toString()));
  assert.equal(fs.statSync(directory).mode & 0o777, 0o700);
  assert.equal(fs.statSync(filename).mode & 0o777, 0o600);
  const reopened = createFaceStore({ directory, secret });
  assert.deepEqual(reopened.get(created.id).vector, vector);
  assert.equal(reopened.get(created.id).snapshot, snapshot);
});

test('enrollment validates consent, 128-dimension vectors, JPEG signatures and revision conflicts', t => {
  const { store } = tempStore(t);
  assert.throws(() => store.enroll({ studentName: 'A', vector, snapshot, revision: 0 }), error => error.faceStatus === 400);
  assert.throws(() => store.enroll({ studentName: 'A', vector: [1, 2], snapshot, consent: true, revision: 0 }), error => error.faceStatus === 400);
  assert.throws(() => store.enroll({ studentName: 'A', vector, snapshot: 'data:image/jpeg;base64,AAAA', consent: true, revision: 0 }), error => error.faceStatus === 400);
  const first = store.enroll({ studentName: 'A', vector, snapshot, consent: true, revision: 0 });
  assert.throws(() => store.enroll({ studentName: 'A', vector, snapshot, consent: true, revision: 0 }), error => error.faceStatus === 409);
  const second = store.enroll({ studentName: 'A', vector, consent: true, revision: first.revision });
  assert.equal(second.revision, 2); assert.equal(second.hasPhoto, true, 'vector-only legacy update preserves the existing photo');
});

test('deleted profiles stay excluded from enrollment until restored and stale revisions cannot mutate state', t => {
  const { store } = tempStore(t);
  const created = store.enroll({ studentName: 'B', vector, snapshot, consent: true, revision: 0 });
  const deleted = store.change(created.id, created.revision, false);
  assert.ok(deleted.deletedAt); assert.equal(store.get(created.id).deletedAt, deleted.deletedAt);
  assert.throws(() => store.enroll({ studentName: 'B', vector, snapshot, consent: true, revision: deleted.revision }), error => error.faceStatus === 409);
  assert.throws(() => store.change(created.id, created.revision, true), error => error.faceStatus === 409);
  const restored = store.change(created.id, deleted.revision, true);
  assert.equal(restored.deletedAt, ''); assert.equal(restored.revision, deleted.revision + 1);
});
