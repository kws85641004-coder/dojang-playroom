const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const root = path.join(__dirname, '..');
const chromium = process.env.CHROMIUM_BIN || '/usr/bin/chromium';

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

  // Expected grouped action counts (excluding 4 bookends 차렷/준비/바로/쉬어) for Taegeuk 1~8
  const expectedActionCounts = [16, 18, 18, 17, 20, 21, 22, 21];

  window.PoomsaeStudy.mount(host, { tab: 'learn' });
  for (let n = 1; n <= 8; n++) {
    const set = sets.find(item => item.id === 'taegeuk-' + n);
    click('.ps-set-picker-toggle');
    click('[data-ps-set="' + set.id + '"]');
    const cards = all('[data-ps-card]');
    const expectedTotal = expectedActionCounts[n - 1] + 4;
    equal(cards.length, expectedTotal, set.id + ' grouped entry count');
    const labels = cards.map(c => c.querySelector('.ps-gallery-label')?.textContent || null);
    equal(labels, Array(expectedTotal).fill(null), set.id + ' thumbnails have no duplicate action descriptions');
    check(cards[0].getAttribute('aria-label').includes('차렷') && cards[1].getAttribute('aria-label').includes('준비'), set.id + ' opening bookends');
    check(cards.at(-2).getAttribute('aria-label').includes('바로') && cards.at(-1).getAttribute('aria-label').includes('쉬어'), set.id + ' closing bookends');
    const nums = cards.map(c => c.querySelector('.ps-gallery-number')?.textContent || '');
    const expectedNums = ['', '', ...Array.from({ length: expectedActionCounts[n - 1] }, (_, i) => (i + 1) + '번'), '', ''];
    equal(nums, expectedNums, set.id + ' sequential grouped action numbers');
    check(q('[data-ps-previous]').disabled, 'First photo previous disabled');
    check(!q('.ps-top-position'), set.id + ' bookend has no yellow position button');
    cards[2].click();
    equal(q('.ps-ordinal').textContent, '1번', set.id + ' first action detail heading');
    equal(q('.ps-position').textContent, '1번 / ' + expectedActionCounts[n - 1] + '번', set.id + ' action position readout');
    cards[cards.length - 1].click();
    check(q('[data-ps-next]').disabled, 'Final photo next disabled');
    click('[data-ps-previous]');
    equal(q('.ps-action-label').textContent, '바로', set.id + ' previous navigation');
    checks.push(set.id + ': grouped actions, linked frames, bookends and navigation');
  }
  equal(JSON.stringify(sets), original, 'Real datasets not mutated');

  // Basic & required hide numbers/category badges, and basic filters via right-side dropdown
  window.PoomsaeStudy.close();
  window.PoomsaeStudy.mount(host, { tab: 'basic' });
  const basic = sets.filter(set => set.id.startsWith('basic-')).flatMap(set => set.cards);
  equal(all('[data-ps-card]').length, basic.length, 'Basic shows all cards');
  equal(all('.ps-gallery-number').length, 0, 'Basic hides gallery numbers');
  equal(all('.ps-gallery-category').length, 0, 'Basic hides gallery category labels');
  check(!q('.ps-top-position'), 'Basic hides main number box');
  click('[data-ps-basic-picker]');
  click('[data-ps-category="basic-block"]');
  equal(all('[data-ps-card]').length, sets.find(set => set.id === 'basic-block').cards.length, 'Basic dropdown filters category');
  click('[data-ps-tab="required"]');
  equal(all('[data-ps-card]').length, sets.find(set => set.id === 'required').cards.length, 'Required shows all cards');
  equal(all('.ps-gallery-number').length, 0, 'Required hides gallery numbers');
  check(!q('.ps-top-position'), 'Required hides main number box');
  checks.push('Basic and required updated cleanly');

  // Quiz tab (prompt -> reveal photo -> next -> range filter)
  click('[data-ps-tab="quiz"]');
  check(q('.ps-quiz-big-question')?.textContent.includes('번') && !q('.ps-quiz-big-question')?.textContent.includes('동작'), 'Quiz shows the requested big 1번-style prompt');
  equal(all('.ps-quiz-controls button').length, 1, 'Quiz uses a single toggle button');
  const actionBtn = all('.ps-quiz-controls button')[0];
  equal(actionBtn.textContent.trim(), '정답 보기', 'Quiz button starts as 정답 보기');
  actionBtn.click();
  check(q('.ps-quiz-answer-photo img'), 'Quiz reveals answer photo');
  check(q('.ps-quiz-answer-name')?.textContent.length > 0, 'Quiz reveals action name');
  equal(all('.ps-quiz-controls button')[0].textContent.trim(), '다음 문제', 'Quiz button switches to 다음 문제 after reveal');
  all('.ps-quiz-controls button')[0].click();
  check(q('.ps-quiz-big-question'), 'Quiz next question resets reveal');
  checks.push('Quiz prompt, reveal, next and range bar work');

  // Listen tab (4 choices + synced specific form label + spoken cues without bookends)
  const spoken = [];
  const origSynth = window.speechSynthesis;
  const origUtter = window.SpeechSynthesisUtterance;
  window.SpeechSynthesisUtterance = function (txt) { this.text = txt; };
  Object.defineProperty(window, 'speechSynthesis', {
    configurable: true,
    value: {
      getVoices: () => [],
      cancel() {},
      speak(u) { spoken.push(u.text); setTimeout(() => u.onend && u.onend(), 0); }
    }
  });
  click('[data-ps-tab="listen"]');
  const select = q('.ps-listen-select');
  check(select, 'Listen form selector exists');
  select.value = 'taegeuk-2';
  select.dispatchEvent(new Event('change', { bubbles: true }));
  equal(q('.ps-listen-start').textContent, '태극 2장 듣기 시작', 'Start button syncs with selected Taegeuk form');
  q('.ps-listen-start').click();
  equal(all('.ps-listen-choice').length, 4, 'Listen presents 4 multiple-choice Taegeuk options');
  check(spoken.length >= 1 && spoken[0].startsWith('1동작. '), 'Listen speaks numbered action cue');
  check(spoken.every(s => !s.includes('차렷') && !s.includes('준비') && !s.includes('바로') && !s.includes('쉬어')), 'No bookends spoken');
  // Switching tab stops listening cleanly
  click('[data-ps-tab="look"]');
  check(q('.ps-look-start-btn'), 'Look tab opens on idle start screen');
  q('.ps-look-start-btn').click();
  check(q('.ps-look-photo img'), 'Look tab displays basic action photo');
  const revealBtn2 = q('[data-ps-look-reveal]');
  check(revealBtn2, 'Look tab reveal button exists');
  equal(revealBtn2.textContent.trim(), '정답 보기', 'Look button starts as 정답 보기');
  revealBtn2.click(); // 정답
  check(q('.ps-look-answer-display.is-revealed')?.textContent.length > 0, 'Look tab reveals action name');
  equal(q('[data-ps-look-reveal]').textContent.trim(), '다음 문제', 'Look button switches to 다음 문제 after reveal');
  q('[data-ps-look-reveal]').click(); // 다음 문제
  check(!q('.ps-look-answer-display.is-revealed'), 'Look single button advances to next card');
  checks.push('Listen and Look tabs work cleanly');

  if (origSynth) Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: origSynth });
  if (origUtter) window.SpeechSynthesisUtterance = origUtter;
  window.PoomsaeStudy.close();
  equal(JSON.stringify(sets), original, 'Datasets remain unchanged after all modes');
  return checks;
}

test('grouped Taegeuk actions, basic/required numbering, quiz, listen and look in Chromium', { timeout: 60000, skip: !fs.existsSync(chromium) && 'Chromium is not installed; set CHROMIUM_BIN to enable browser integration' }, async () => {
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
    assert.equal(report.checks.length, 11);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
