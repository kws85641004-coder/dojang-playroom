/* Monday/Tuesday lesson entry points. Other weekdays are owned by app.js.
 * Timing is owned by the shared equipment-room tools, never by this router.
 */
const weekdayLessons = {
  '월요일': {tag:'체조 · 민첩성 · 체력', intro:'시간과 횟수를 또렷하게. 사범님이 정하는 오늘의 체력 수업.'},
  '화요일': {tag:'도구 수업', intro:'수업에 필요한 도구를 골라 바로 시작해요.'},
  '수요일': {tag:'기본 동작 · 품새'},
  '목요일': {tag:'겨루기 · 점수 시스템 · 타격 챌린지'},
  '금요일': {tag:'레크리에이션'}
};
let chosenDay = new Intl.DateTimeFormat('ko-KR', {weekday:'long'}).format(new Date());
if (!weekdayLessons[chosenDay]) chosenDay = '월요일';
// Kept for app.js's existing Thursday navigation contract.
let thursdaySection = 'menu';

// Public compatibility hooks: all measurement lifecycle now belongs to its mount.
function pauseDayClocks(quiet = false) { if (!quiet) window.clockAudio?.stop?.(); }
window.pauseDayClocks = pauseDayClocks;
window.cleanupDayClocks = () => {};

const lessonUtilities = [
  ['timer', '타이머', '정한 시간이 끝나면 알려줘요', '◷'],
  ['stopwatch', '스톱워치', '경과 시간과 랩을 기록해요', '◴'],
  ['dice', '주사위', '주사위를 굴려 오늘의 운동 선택', '⚄'],
  ['random', '추첨·조 편성', '한 명 뽑기부터 팀 나누기까지', '✦'],
  ['interval', '인터벌', '운동과 휴식을 번갈아 진행해요', '↻']
];
function renderWeek() {
  pauseDayClocks();
  window.MondayLab?.close?.();
  const shell = document.querySelector('#app');
  if (shell) shell.dataset.stage = String(stageDays.indexOf(chosenDay) + 1);
  // The app shell provides the single back/day selector. Do not duplicate it here.
  main.innerHTML = '<div class="activity-view weekday-room lessons-room"><div id="weekdayBody"></div></div>';
  renderDay();
}
function renderDay() {
  const host = document.querySelector('#weekdayBody');
  if (!host) return;
  if (chosenDay === '월요일') {
    host.innerHTML = '<div id="mondayLab"></div>';
    window.MondayLab.mount(host.querySelector('#mondayLab'));
    return;
  }
  if (chosenDay !== '화요일') return;
  host.innerHTML = `<section class="lesson-equipment" aria-labelledby="lessonEquipmentTitle">
    <header class="lesson-equipment-heading"><div><h2 id="lessonEquipmentTitle">오늘 수업에 필요한 도구</h2><p>같은 도구는 장비실에서 이어서 사용해요.</p></div><span class="lesson-equipment-label">도구 수업</span></header>
    <div class="lesson-tool-grid">${lessonUtilities.map(([kind,title,note,symbol]) => `<button type="button" class="lesson-tool-card" data-lesson-utility="${kind}"><span class="lesson-tool-symbol" aria-hidden="true">${symbol}</span><b>${title}</b><span class="lesson-tool-note">${note}</span><span class="lesson-tool-arrow" aria-hidden="true">↗</span></button>`).join('')}</div>
    <p class="lesson-equipment-note">시간·음성·볼륨과 저장한 목록은 공통 도구의 설정을 그대로 사용해요.</p>
  </section>`;
  host.querySelectorAll('[data-lesson-utility]').forEach(button => {
    button.onclick = () => window.openToolboxUtility?.(button.dataset.lessonUtility);
  });
}
