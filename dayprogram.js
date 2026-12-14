/* Monday/Tuesday lesson entry points. Other weekdays are owned by app.js.
 * Timing is owned by the shared equipment-room tools, never by this router.
 * 월~목 허브 배너·subbar 렌더는 app.js의 renderWeekdaySection이 맡고,
 * 이 파일은 요일 메타데이터와 화요일 도구 목록을 제공한다.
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

// 화요일 도구 수업 목록. 인터벌은 월요일 활동이라 여기에 넣지 않는다.
const lessonUtilities = [
  ['timer', '타이머', '정한 시간이 끝나면 알려줘요', '◷'],
  ['stopwatch', '스톱워치', '경과 시간과 랩을 기록해요', '◴'],
  ['dice', '주사위', '주사위를 굴려 오늘의 운동 선택', '⚄'],
  ['random', '추첨·조 편성', '한 명 뽑기부터 팀 나누기까지', '✦'],
  ['signal', '반응 도전', '신호와 미션에 맞춰 빠르게 반응해요', '⚡'],
  ['bomb', '폭탄 게임', '실물 도구를 옆 친구에게 전달해요', '💣']
];
window.lessonUtilities = lessonUtilities;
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
  if (chosenDay !== '월요일' && chosenDay !== '화요일') return;
  // 허브 배너와 활동 화면은 app.js가 그린다(월요일 MondayLab, 화요일 공통 도구).
  if (typeof window.renderWeekdaySection === 'function') {
    host.innerHTML = '<div id="activityRoot"></div>';
    window.renderWeekdaySection(chosenDay);
    return;
  }
  if (chosenDay === '월요일') {
    host.innerHTML = '<div id="mondayLab"></div>';
    window.MondayLab.mount(host.querySelector('#mondayLab'));
    return;
  }
  host.innerHTML = `<section class="lesson-equipment" aria-labelledby="lessonEquipmentTitle">
    <header class="lesson-equipment-heading"><div><h2 id="lessonEquipmentTitle">오늘 수업에 필요한 도구</h2><p>같은 도구는 장비실에서 이어서 사용해요.</p></div><span class="lesson-equipment-label">도구 수업</span></header>
    <div class="lesson-tool-grid">${lessonUtilities.map(([kind,title,note,symbol]) => `<button type="button" class="lesson-tool-card" data-lesson-utility="${kind}"><span class="lesson-tool-symbol" aria-hidden="true">${symbol}</span><b>${title}</b><span class="lesson-tool-note">${note}</span><span class="lesson-tool-arrow" aria-hidden="true">↗</span></button>`).join('')}</div>
    <p class="lesson-equipment-note">시간·음성·볼륨과 저장한 목록은 공통 도구의 설정을 그대로 사용해요.</p>
  </section>`;
  host.querySelectorAll('[data-lesson-utility]').forEach(button => {
    button.onclick = () => window.openToolboxUtility?.(button.dataset.lessonUtility);
  });
}
