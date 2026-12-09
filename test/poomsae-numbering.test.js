const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const root = path.join(__dirname, '..');
const chromium = process.env.CHROMIUM_BIN || '/usr/bin/chromium';

// Optional real-browser integration, with no dependency and an OS-assigned port.
function browserChecks() {
  const checks = [];
  function check(ok, message) { if (!ok) throw new Error(message); }
  function equal(actual, expected, message) { check(JSON.stringify(actual) === JSON.stringify(expected), message + ': ' + JSON.stringify(actual)); }
  const host = document.querySelector('#host');
  const sets = window.PoomsaePhotoData.sets;
  const original = JSON.stringify(sets);
  const q = selector => host.querySelector(selector);
  const all = selector => Array.from(host.querySelectorAll(selector));
  const click = selector => { check(q(selector), 'Missing control ' + selector); q(selector).click(); };
  const sourceNumber = card => String(card.step || card.index);
  const counts = [20, 23, 34, 29, 32, 34, 32, 42];
  // These explicit sequences are independent of the production mapping implementation.
  const expected = [
    '1 2 3 4 5a 5b 6 7 8 9 10a 10b 11 12.1 12.2 13 14.1 14.2 15 16',
    '1 2 3 4 5 6 7 8.1 8.2 9 10.1 10.2 11 12 13 14 15 16.1 16.2 17.1 17.2 18.1 18.2',
    '1 2.1 2.2a 2.2b 3 4.1 4.2a 4.2b 5 6 7.1 7.2 8.1 8.2 9 10 11 12.1 12.2a 12.2b 13 14.1 14.2a 14.2b 15a 15b 16a 16b 17.1 17.2a 17.2b 18.1 18.2a 18.2b',
    '1 2 3 4 5 6.1 6.2 7.1 7.3 7.4 8 9.1 9.2 10 11.1 11.2 12 13.1 13.2 14.1 14.2 15.1 15.2 16.1 16.2a 16.2b 17.1 17.2a 17.2b',
    '1 2 3 4 5.1 5.2 6.1 6.2 6.3 7.1 7.2 7.3 8 9 10 11 12 13.1 13.2 14.1 14.2 14.3 15 16.1 16.2 17 18.1 18.2 19.1 19.2 20.1 20.2',
    '1 2.1 2.2 3 4.1 4.2 5 6.1 6.2 7.1 7.2 8.1 8.2 9.1 9.2 10.1 10.2 11.1 11.2 12 13.1 13.2 14 15.1 15.2 16 17.1 17.2 18 19 20.1 20.2 21.1 21.2',
    '1 2.1 2.2 3 4.1 4.2 5 6 7.1 7.2 8.1 8.2 9.1 9.2 10 11 12 13.1 13.2 14 15 16.1 16.2 17 18 19.1 19.2 20 21.2 21.2 22.1 22.2',
    '1.1 1.1 2.1a 2.1b 2.2 2.3a 2.3b 3 4 5a 5b 6.1 6.2 7a 7b 8.1 8.2 9.1 9.2 9.3 10 11.1 11.2 12 13 14.1 14.2 15 16 17.1a 17.1b 17.2a 17.2b 17.2c 18 19.1 19.2 19.3 20 21.1 21.2 21.3'
  ].map(sequence => sequence.split(' '));
  window.PoomsaeStudy.mount(host, { tab: 'learn' });
  for (let n = 1; n <= 8; n++) {
    const set = sets.find(item => item.id === 'taegeuk-' + n);
    const numbers = ['', '', ...expected[n - 1], '', ''];
    equal(expected[n - 1].length, counts[n - 1], set.id + ' action fixture count');
    equal(set.cards.slice(0, 3).map(card => card.step), ['0', '1', n === 8 ? '2.1' : '2'], set.id + ' verified per-form start');
    click('[data-ps-set="' + set.id + '"]');
    const cards = all('[data-ps-card]');
    equal(cards.length, set.cards.length, set.id + ' photo count');
    equal(cards.map(card => card.querySelector('.ps-gallery-label').textContent), set.cards.map(card => card.label), set.id + ' exact source order/labels');
    equal(cards.map(card => new URL(card.querySelector('img').src).pathname), set.cards.map(card => card.image), set.id + ' untouched source image URLs/order');
    equal(cards.map(card => card.querySelector('.ps-gallery-number')?.textContent || ''), numbers.map(number => number ? number + '번' : ''), set.id + ' canonical grouped numbers');
    check(q('.ps-heading').textContent.includes('답안지'), 'Learn is the shared answer key');
    check(q('[data-ps-previous]').disabled, 'First photo previous disabled');
    for (let position = 0; position < cards.length; position++) {
      cards[position].click();
      equal(q('.ps-action-label').textContent, set.cards[position].label, set.id + ' detail caption');
      equal(new URL(q('.ps-detail-photo img').src).pathname, set.cards[position].image, set.id + ' exact detail photo');
      equal(q('.ps-position').textContent, (position + 1) + ' / ' + cards.length, set.id + ' photo navigation');
      equal(q('.ps-ordinal').textContent, (numbers[position] ? '동작 ' + numbers[position] + '번 · ' : '') + '사진 ' + (position + 1) + ' / ' + cards.length, set.id + ' detail grouped number');
    }
    check(q('[data-ps-next]').disabled, 'Final photo next disabled');
    click('[data-ps-previous]');
    equal(q('.ps-action-label').textContent, '바로', set.id + ' previous navigation');
    host.querySelector('.ps-studio').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    check(q('.ps-ordinal').textContent.startsWith('동작 ' + expected[n - 1].at(-1) + '번'), set.id + ' final numbered action');
    checks.push(set.id + ': all learning photos, labels, source suffixes and navigation');
  }
  equal(JSON.stringify(sets), original, 'Real datasets not mutated');

  window.PoomsaeStudy.close();
  window.PoomsaeStudy.mount(host, { tab: 'basic' });
  const basic = sets.filter(set => set.id.startsWith('basic-')).flatMap(set => set.cards);
  equal(all('.ps-gallery-number').map(node => node.textContent), basic.map(card => sourceNumber(card) + '번'), 'Basic source numbering retained');
  click('[data-ps-tab="required"]');
  equal(all('.ps-gallery-number').map(node => node.textContent), sets.find(set => set.id === 'required').cards.map(card => sourceNumber(card) + '번'), 'Required source numbering retained');
  checks.push('Basic and required unchanged');

  const realRandom = Math.random;
  const realTimeout = window.setTimeout;
  const realClearTimeout = window.clearTimeout;
  let scheduled = null;
  window.setTimeout = callback => { scheduled = callback; return 1; };
  window.clearTimeout = () => { scheduled = null; };
  let spoken = [];
  window.sayGame = label => spoken.push(label);
  window.clockAudio = {
    stop() {},
    prepare(_, options) {
      equal(options.gapMs, 3000, 'Listening preparation gap retained');
      options.onStart();
      return () => {};
    }
  };
  const spokenNumber = number => number.replace(/[.-]/g, ' 다시 ').replace(/[abc]/g, letter => ' ' + ({ a: '에이', b: '비', c: '씨' }[letter]));
  for (let n = 1; n <= 8; n++) {
    window.PoomsaeStudy.close();
    Math.random = () => 0.999999;
    window.PoomsaeStudy.mount(host, { tab: 'quiz' });
    const actions = sets.find(set => set.id === 'taegeuk-' + n).cards.slice(2, -2);
    // Select every source card deterministically through the public UI, not test-only APIs.
    actions.forEach((card, target) => {
      let call = 0;
      Math.random = () => actions.length - 1 - call++ === target && target > 0 ? 0 : 0.999999;
      click('[data-ps-set="taegeuk-' + n + '"]');
      equal(q('.ps-question-title').textContent, expected[n - 1][target] + '번 동작은?', 'Quiz shared number ' + n + ':' + target);
      const duplicate = actions.some((other, index) => expected[n - 1][index] === expected[n - 1][target] && other.label !== card.label);
      if (duplicate) {
        check(q('.ps-question-photo img'), 'Conflicting duplicate number requires photo');
        check(!q('.ps-hint-button'), 'Required disambiguation photo cannot be hidden');
      } else click('.ps-hint-button');
      equal(new URL(q('.ps-question-photo img').src).pathname, card.image, 'Quiz exact source photo');
      const answers = all('.ps-answer');
      check(answers.every(answer => actions.some(action => action.label === answer.querySelector('strong').textContent)), 'Quiz excludes all bookends/distractors from outside learn');
      const correct = answers.find(answer => answer.querySelector('strong').textContent === card.label);
      check(correct, 'Exact source label among quiz answers');
      correct.click();
      equal(q('.ps-feedback').textContent, '정답이에요! ' + card.label, 'Quiz correct source label');
    });
    Math.random = () => 0.999999;
    click('[data-ps-tab="listen"]');
    equal(q('.ps-listen-count').textContent, actions.length + '개 동작', 'Listening bank matches learning actions');
    spoken = [];
    click('[data-ps-play]');
    actions.forEach((card, index) => {
      equal(q('.ps-listen-step').textContent, expected[n - 1][index] + '번 동작', 'Listening shared substep ' + n + ':' + index);
      equal(q('.ps-listen-count').textContent, (index + 1) + ' / ' + actions.length, 'Listening sequence count');
      const correct = all('.ps-answer').find(answer => answer.querySelector('strong').textContent === card.label);
      check(correct, 'Exact source label among listening answers');
      correct.click();
      equal(new URL(q('.ps-listen-photo img').src).pathname, card.image, 'Listening exact source photo');
      if (index < actions.length - 1) { const next = scheduled; scheduled = null; check(next, 'Next audio cue scheduled'); next(); }
    });
    equal(spoken, actions.map((card, index) => spokenNumber(expected[n - 1][index]) + '번. ' + card.label), 'Listening exact numbered source sequence; no bookends');
    const finish = scheduled; finish();
    equal(q('[data-ps-phase]').textContent, '전체 동작을 다 들었어요.', 'Listening completion');
    click('[data-ps-set="taegeuk-' + n + '"]');
    equal(q('.ps-listen-count').textContent, actions.length + '개 동작', 'Set switch resets stale listening sequence');
    click('[data-ps-play]');
    const cancelledCue = scheduled;
    const speechCount = spoken.length;
    click('[data-ps-tab="learn"]');
    check(!scheduled, 'Tab switch cancels audio timer');
    cancelledCue();
    equal(spoken.length, speechCount, 'Cancelled sequence cannot speak');
    checks.push('taegeuk-' + n + ': every quiz card and full numbered listening sequence');
  }

  // Alternative first source numbers, index-only fallback, suffixes and preparation labels.
  const labels = ['차렷', '기본 준비 서기', '겹손 준비 서기', '보주먹 준비', '준비 자세 (나란히 서기)', '아래 막기', '몸통 바로 지르기', '보주먹', '앞 딛기 서기', '뒤로 딛기', '바로', '쉬어'];
  const synthetic = [0, 1, 2, 5].map((start, i) => ({ id: 'taegeuk-' + (i + 1), heading: '변형', cards: labels.map((label, position) => ({ label, step: position >= 5 && position <= 9 ? String(start + position - 5) + (position === 6 ? '-1' : position === 7 ? '.2a' : '') : String(position), image: sets[0].cards[0].image })) }));
  synthetic.push({ id: 'taegeuk-5', heading: 'index fallback', cards: [{ label: '준비', index: 9 }, { label: '아래 막기', index: 10 }, { label: '앞 차기', index: '11.1' }, { label: '쉬어', index: 12 }] });
  window.PoomsaeStudy.close();
  window.PoomsaePhotoData = { sets: synthetic };
  window.PoomsaeStudy.mount(host, { tab: 'learn' });
  for (let n = 1; n <= 5; n++) {
    click('[data-ps-set="taegeuk-' + n + '"]');
    equal(all('[data-ps-card]').map(card => card.querySelector('.ps-gallery-number')?.textContent || ''), n === 5 ? ['', '1번', '2.1번', ''] : ['', '', '', '', '', '1번', '2-1번', '3.2a번', '4번', '5번', '', ''], 'Per-form offset and preparation variations ' + n);
    click('[data-ps-tab="listen"]');
    spoken = [];
    click('[data-ps-play]');
    equal(q('.ps-listen-step').textContent, '1번 동작', 'Synthetic first action starts at one');
    for (let index = 1; index < (n === 5 ? 2 : 5); index++) scheduled();
    equal(spoken.length, n === 5 ? 2 : 5, 'All prep variants excluded from speech');
    check(spoken.every(line => !line.includes('준비') && !line.includes('차렷') && !line.includes('쉬어')), 'No bookends spoken');
    click('[data-ps-tab="learn"]');
  }
  checks.push('Offsets 0/1/2/5, index fallback, hyphen/alphabet suffixes and preparation variations');
  Math.random = realRandom;
  window.setTimeout = realTimeout;
  window.clearTimeout = realClearTimeout;
  window.PoomsaeStudy.close();
  window.PoomsaePhotoData = { sets };
  equal(JSON.stringify(sets), original, 'Datasets remain unchanged after all modes');
  return checks;
}

test('canonical shared numbering on all eight real forms in Chromium', { timeout: 60000, skip: !fs.existsSync(chromium) && 'Chromium is not installed; set CHROMIUM_BIN to enable browser integration' }, async () => {
  const fixture = `<!doctype html><html lang="ko"><meta charset="utf-8"><body><div id="host"></div><script src="/poomsae-data.js"></script><script src="/poomsae-study.js"></script><script>try { const checks = (${browserChecks.toString()})(); document.body.replaceChildren(); const result = document.createElement('pre'); result.id = 'result'; result.textContent = JSON.stringify({ok:true,checks}); document.body.append(result); } catch(error) { document.body.replaceChildren(); const result = document.createElement('pre'); result.id = 'result'; result.textContent = JSON.stringify({ok:false,error:error.stack}); document.body.append(result); }</script></body></html>`;
  const server = http.createServer((req, res) => {
    if (req.url === '/') { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(fixture); return; }
    const file = path.resolve(root, '.' + new URL(req.url, 'http://localhost').pathname);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
    res.setHeader('Content-Type', file.endsWith('.js') ? 'application/javascript' : 'image/webp');
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  try {
    const { stdout } = await promisify(execFile)(chromium, ['--headless', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--dump-dom', 'http://127.0.0.1:' + server.address().port + '/'], { timeout: 50000, maxBuffer: 2 * 1024 * 1024 });
    const match = stdout.match(/<pre id="result">([\s\S]*?)<\/pre>/);
    assert.ok(match, 'Browser fixture returned an assertion result');
    const report = JSON.parse(match[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));
    assert.equal(report.ok, true, report.error);
    assert.equal(report.checks.length, 18);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
