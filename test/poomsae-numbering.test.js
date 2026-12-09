const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const root = path.join(__dirname, '..');

// Real browser integration without adding a production or test dependency.
// Each assignment owns a distinct port; this suite uses only 3172 and closes it.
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
  window.PoomsaeStudy.mount(host, { tab: 'learn' });
  for (let n = 1; n <= 8; n++) {
    const set = sets.find(item => item.id === 'taegeuk-' + n);
    click('[data-ps-set="' + set.id + '"]');
    const cards = all('[data-ps-card]');
    equal(cards.length, set.cards.length, set.id + ' photo count');
    equal(cards.map(card => card.querySelector('.ps-gallery-label').textContent), set.cards.map(card => card.label), set.id + ' source order/labels');
    equal(cards.map(card => new URL(card.querySelector('img').src).pathname), set.cards.map(card => card.image), set.id + ' untouched source imagery order');
    const numbered = cards.map(card => card.querySelector('.ps-gallery-number')?.textContent || '');
    const expected = ['', '', ...Array.from({ length: counts[n - 1] }, (_, i) => (i + 1) + '번'), '', ''];
    equal(numbered, expected, set.id + ' sequential physical movements');
    check(q('.ps-heading').textContent.includes('사진 안의 원본 번호'), 'Embedded caption explanation');
    check(q('.ps-heading').textContent.includes('사진 한 장마다'), 'Substep explanation');
    check(q('[data-ps-previous]').disabled, 'First photo previous disabled');
    for (let position = 0; position < cards.length; position++) {
      cards[position].click();
      equal(q('.ps-action-label').textContent, set.cards[position].label, set.id + ' detail caption');
      equal(q('.ps-position').textContent, (position + 1) + ' / ' + cards.length, set.id + ' photo navigation count');
      const ordinal = q('.ps-ordinal').textContent;
      check(ordinal.includes('사진 ' + (position + 1) + ' / ' + cards.length), set.id + ' detail photo position');
      if (numbered[position]) check(ordinal.startsWith('동작 ' + numbered[position] + ' / ' + counts[n - 1]), set.id + ' detail movement ordinal');
      else check(!ordinal.includes('번'), set.id + ' no bookend movement ordinal');
    }
    check(q('[data-ps-next]').disabled, 'Final photo next disabled');
    click('[data-ps-previous]');
    equal(q('.ps-action-label').textContent, '바로', set.id + ' previous navigation');
    host.querySelector('.ps-studio').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    check(q('.ps-ordinal').textContent.startsWith('동작 ' + counts[n - 1] + '번'), set.id + ' last numbered immediately before 바로');
    host.querySelector('.ps-studio').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    equal(q('.ps-action-label').textContent, '바로', set.id + ' keyboard next');
    checks.push(set.id + ': ' + counts[n - 1] + ' movements; all photos, details and navigation');
  }
  equal(JSON.stringify(sets), original, 'Real datasets not mutated');

  // Preparation variations must not swallow in-form 보주먹, 딛기 or 바로 지르기.
  const labels = ['차렷', '기본 준비 서기', '겹손 준비 서기', '보주먹 준비', '준비 자세 (나란히 서기)', '아래 막기', '몸통 바로 지르기', '보주먹', '앞 딛기 서기', '뒤로 딛기', '바로', '쉬어'];
  window.PoomsaeStudy.close();
  window.PoomsaePhotoData = { sets: [{ id: 'taegeuk-1', heading: '준비 변형 검증', cards: labels.map((label, i) => ({ label, step: String(i), image: sets[0].cards[0].image })) }] };
  window.PoomsaeStudy.mount(host, { tab: 'learn' });
  equal(all('[data-ps-card]').map(card => card.querySelector('.ps-gallery-number')?.textContent || ''), ['', '', '', '', '', '1번', '2번', '3번', '4번', '5번', '', ''], 'Preparation variations and physical transition movements');
  checks.push('Preparation variations excluded; 보주먹, 바로 지르기 and stepping actions included');

  window.PoomsaeStudy.close();
  window.PoomsaePhotoData = { sets };
  window.PoomsaeStudy.mount(host, { tab: 'basic' });
  const basic = sets.filter(set => set.id.startsWith('basic-')).flatMap(set => set.cards);
  equal(all('.ps-gallery-number').map(node => node.textContent), basic.map(card => sourceNumber(card) + '번'), 'Basic source numbering retained');
  click('[data-ps-tab="required"]');
  equal(all('.ps-gallery-number').map(node => node.textContent), sets.find(set => set.id === 'required').cards.map(card => sourceNumber(card) + '번'), 'Required source numbering retained');
  checks.push('Basic and required source numbering unchanged');

  const realRandom = Math.random;
  const realTimeout = window.setTimeout;
  const realClearTimeout = window.clearTimeout;
  Math.random = () => 0.999999;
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
  for (let n = 1; n <= 8; n++) {
    window.PoomsaeStudy.close();
    window.PoomsaeStudy.mount(host, { tab: 'quiz' });
    click('[data-ps-set="taegeuk-' + n + '"]');
    const sourceActions = sets.find(set => set.id === 'taegeuk-' + n).cards.slice(2, -2);
    equal(q('.ps-question-title').textContent, sourceActions[0].step + '번 동작은?', 'Quiz original first number');
    click('.ps-next-question');
    equal(q('.ps-question-title').textContent, sourceActions[1].step + '번 동작은?', 'Quiz original next number');
    click('[data-ps-tab="listen"]');
    equal(q('.ps-listen-count').textContent, sourceActions.length + '개 동작', 'Listening original pool count');
    spoken = [];
    click('[data-ps-play]');
    sourceActions.forEach((card, index) => {
      equal(q('.ps-listen-step').textContent, card.step + '번 동작', 'Listening original source/substep number ' + n + ':' + index);
      equal(q('.ps-listen-count').textContent, (index + 1) + ' / ' + sourceActions.length, 'Listening sequence count');
      if (index < sourceActions.length - 1) { const next = scheduled; scheduled = null; check(next, 'Next audio cue scheduled'); next(); }
    });
    equal(spoken, sourceActions.map(card => card.label), 'Listening exact original photo sequence');
    const finish = scheduled; finish();
    equal(q('[data-ps-phase]').textContent, '전체 동작을 다 들었어요.', 'Listening completion');
    checks.push('taegeuk-' + n + ': quiz/listen source numbers and full speech sequence unchanged');
  }
  Math.random = realRandom;
  window.setTimeout = realTimeout;
  window.clearTimeout = realClearTimeout;
  window.PoomsaeStudy.close();
  equal(JSON.stringify(sets), original, 'Datasets remain unchanged after all modes');
  return checks;
}

test('learn numbering and source-number regressions on all eight real forms in Chromium (port 3172)', { timeout: 45000 }, async () => {
  const fixture = `<!doctype html><html lang="ko"><meta charset="utf-8"><body><div id="host"></div><script src="/poomsae-data.js"></script><script src="/poomsae-study.js"></script><script>try { const checks = (${browserChecks.toString()})(); document.body.replaceChildren(); const result = document.createElement('pre'); result.id = 'result'; result.textContent = JSON.stringify({ok:true,checks}); document.body.append(result); } catch(error) { document.body.replaceChildren(); const result = document.createElement('pre'); result.id = 'result'; result.textContent = JSON.stringify({ok:false,error:error.stack}); document.body.append(result); }</script></body></html>`;
  const server = http.createServer((req, res) => {
    if (req.url === '/') { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(fixture); return; }
    const file = path.resolve(root, '.' + new URL(req.url, 'http://localhost').pathname);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
    res.setHeader('Content-Type', file.endsWith('.js') ? 'application/javascript' : 'image/webp');
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(3172, '127.0.0.1', resolve); });
  try {
    const { stdout } = await promisify(execFile)(process.env.CHROMIUM_BIN || '/usr/bin/chromium', ['--headless', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--dump-dom', 'http://127.0.0.1:3172/'], { timeout: 35000, maxBuffer: 2 * 1024 * 1024 });
    const match = stdout.match(/<pre id="result">([\s\S]*?)<\/pre>/);
    assert.ok(match, 'Browser fixture returned an assertion result');
    const report = JSON.parse(match[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));
    assert.equal(report.ok, true, report.error);
    assert.equal(report.checks.length, 18);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
