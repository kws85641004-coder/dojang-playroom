// Private biometric archive. Never register this module or its data directory as static assets.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const MAX_PHOTO_BYTES = 128 * 1024;
const MAX_BODY_BYTES = 190 * 1024;
const MAX_PROFILES = 2000;
const MAX_STORE_BYTES = 380 * 1024 * 1024;

function faceError(status, message) { return Object.assign(new Error(message), { faceStatus: status }); }
function profileId(name) { return crypto.createHash('sha256').update(name).digest('hex'); }
function validVector(vector) {
  return Array.isArray(vector) && vector.length === 128 && vector.every(value => typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 1)
    && vector.reduce((sum, value) => sum + value * value, 0) > 0.000001;
}
function jpegSnapshot(value) {
  if (typeof value !== 'string' || value.length > Math.ceil(MAX_PHOTO_BYTES / 3) * 4 + 23 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) throw faceError(400, 'JPEG 등록사진 형식을 확인해 주세요.');
  const encoded = value.slice(23);
  const bytes = Buffer.from(encoded, 'base64');
  if (bytes.toString('base64') !== encoded || bytes.length > MAX_PHOTO_BYTES) throw faceError(413, '등록사진은 128KB 이하로 촬영해 주세요.');
  if (bytes.length < 20 || bytes.readUInt16BE(0) !== 0xffd8 || bytes.readUInt16BE(bytes.length - 2) !== 0xffd9) throw faceError(400, '올바른 JPEG 사진이 아니에요.');
  let offset = 2, dimensions = false, scan = false;
  while (offset + 4 <= bytes.length - 2) {
    if (bytes[offset++] !== 0xff) break;
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if ([0xd8, 0xd9, 0x00].includes(marker)) break;
    if (offset + 2 > bytes.length - 2) break;
    const length = bytes.readUInt16BE(offset);
    if (length < 2 || offset + length > bytes.length - 2) break;
    if ([0xc0, 0xc1, 0xc2].includes(marker)) {
      if (length < 8) break;
      const height = bytes.readUInt16BE(offset + 3), width = bytes.readUInt16BE(offset + 5);
      if (!width || !height || width > 640 || height > 640) throw faceError(400, '등록사진은 가로·세로 640px 이하로 촬영해 주세요.');
      dimensions = true;
    }
    if (marker === 0xda) { scan = true; break; }
    offset += length;
  }
  if (!dimensions || !scan) throw faceError(400, '올바른 JPEG 사진이 아니에요.');
  return value;
}
function metadata(profile) {
  return { id: profile.id, studentName: profile.studentName, registered: true, hasPhoto: Boolean(profile.snapshot), deletedAt: profile.deletedAt || '', revision: profile.revision, updatedAt: profile.updatedAt };
}

function createFaceStore({ directory, secret }) {
  let profiles = null, key = null;
  const filename = path.join(directory, 'profiles.enc');
  function load() {
    if (profiles) return profiles;
    if (typeof secret !== 'string' || Buffer.byteLength(secret) < 32) throw faceError(503, '얼굴 보관 암호화 설정을 확인해 주세요.');
    key ||= crypto.scryptSync(secret, 'dojang-face-private-v1', 32);
    try {
      const stat = fs.lstatSync(filename);
      if (!stat.isFile() || stat.isSymbolicLink() || stat.size > MAX_STORE_BYTES) throw new Error('invalid store');
      const envelope = JSON.parse(fs.readFileSync(filename, 'utf8'));
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(envelope.iv, 'base64'));
      decipher.setAuthTag(Buffer.from(envelope.tag, 'base64'));
      const plain = Buffer.concat([decipher.update(Buffer.from(envelope.data, 'base64')), decipher.final()]);
      const records = JSON.parse(plain.toString());
      if (!Array.isArray(records) || records.length > MAX_PROFILES || records.some(record => !record || typeof record.studentName !== 'string' || record.id !== profileId(record.studentName) || !validVector(record.vector))) throw new Error('invalid records');
      profiles = new Map(records.map(record => [record.id, record]));
    } catch (error) {
      if (error.code === 'ENOENT') profiles = new Map();
      else throw faceError(503, '얼굴 보관함을 열지 못했어요. 기존 파일과 암호화 설정을 확인해 주세요.');
    }
    return profiles;
  }
  function persist(next) {
    fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
    if (fs.lstatSync(directory).isSymbolicLink()) throw faceError(503, '얼굴 보관 경로를 확인해 주세요.');
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(JSON.stringify([...next.values()])), cipher.final()]);
    const envelope = JSON.stringify({ version: 1, iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: encrypted.toString('base64') });
    if (Buffer.byteLength(envelope) > MAX_STORE_BYTES) throw faceError(413, '얼굴 보관함 용량을 확인해 주세요.');
    const temporary = path.join(directory, `.profiles-${crypto.randomBytes(8).toString('hex')}.tmp`);
    try {
      fs.writeFileSync(temporary, envelope, { mode: 0o600, flag: 'wx' });
      fs.renameSync(temporary, filename);
      profiles = next;
    } finally { try { fs.unlinkSync(temporary); } catch (_) {} }
  }
  function replace(profile) { const next = new Map(load()); next.set(profile.id, profile); persist(next); return metadata(profile); }
  return {
    list() { return [...load().values()]; },
    get(id) { return load().get(id); },
    enroll(body) {
      if (!body || body.consent !== true) throw faceError(400, '학생·보호자의 얼굴 등록 동의를 확인해 주세요.');
      if (!validVector(body.vector)) throw faceError(400, '얼굴 특징값 형식을 확인해 주세요.');
      const name = body.studentName, id = profileId(name), previous = load().get(id);
      if (previous?.deletedAt) throw faceError(409, '삭제된 얼굴은 먼저 복원해 주세요.');
      if ((previous?.revision || 0) !== body.revision) throw faceError(409, '등록사진이 변경됐어요. 새로고침 후 다시 촬영해 주세요.');
      if (!previous && load().size >= MAX_PROFILES) throw faceError(413, '얼굴 보관함 최대 인원을 확인해 주세요.');
      const snapshot = Object.hasOwn(body, 'snapshot') ? jpegSnapshot(body.snapshot) : previous?.snapshot || '';
      const updatedAt = new Date().toISOString();
      return replace({ id, studentName: name, vector: [...body.vector], snapshot, revision: (previous?.revision || 0) + 1, deletedAt: '', updatedAt, consentAt: updatedAt, model: 'MobileFaceNet-128' });
    },
    change(id, revision, restore) {
      const previous = load().get(id);
      if (!previous) throw faceError(404, '등록된 얼굴을 찾을 수 없어요.');
      if (previous.revision !== revision) throw faceError(409, '등록사진이 변경됐어요. 새로고침 후 다시 시도해 주세요.');
      if (Boolean(previous.deletedAt) !== restore) return metadata(previous);
      const updatedAt = new Date().toISOString();
      return replace({ ...previous, deletedAt: restore ? '' : updatedAt, revision: previous.revision + 1, updatedAt });
    }
  };
}
module.exports = { createFaceStore, profileId, metadata, faceError, MAX_BODY_BYTES };
