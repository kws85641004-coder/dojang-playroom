/* 아이퍼스트 플레이룸 — 금요일 「몸으로 말해요」 게임 모듈 */
(function (global) {
  'use strict';

  const STORAGE_TOPICS_KEY = 'ifirst_charades_topics_v2';
  const STORAGE_PREFS_KEY = 'ifirst_charades_prefs_v1';
  const STORAGE_RECENT_KEY = 'ifirst_charades_recent_v1';
  const NO_REPEAT_ROUNDS = 3;

  const DEFAULT_TOPICS = [
    {
      id: "taekwondo", name: "태권도", icon: "🥋", builtin: true,
      words: ["앞차기", "돌려차기", "옆차기", "뒤차기", "내려차기", "후려차기", "밀어차기", "뛰어앞차기", "뛰어돌려차기", "뛰어옆차기", "두발차기", "연속차기", "몸통지르기", "얼굴지르기", "두번지르기", "아래막기", "몸통막기", "얼굴막기", "손날막기", "바깥막기", "안막기", "헤쳐막기", "가위막기", "손날치기", "등주먹치기", "팔굽치기", "무릎치기", "바탕손막기", "주춤서기", "앞굽이", "뒷굽이", "앞서기", "모아서기", "나란히서기", "학다리서기", "꼬아서기", "차렷", "경례", "준비자세", "기합", "품새", "태극1장", "태극2장", "태극3장", "태극4장", "태극5장", "태극6장", "태극7장", "태극8장", "고려품새", "겨루기", "송판격파", "주먹격파", "발차기격파", "공중격파", "낙법", "앞구르기", "뒤구르기", "옆돌기", "다리찢기", "도복", "흰띠", "노란띠", "초록띠", "파란띠", "빨간띠", "품띠", "검은띠", "띠묶기", "도복입기", "호구", "헤드기어", "팔보호대", "정강이보호대", "발보호대", "미트", "쌍미트", "샌드백", "격파판", "매트", "관장님", "사범님", "교범님", "심판", "선수", "승급심사", "승품심사", "국기원", "시범단", "태권체조", "줄넘기", "팔굽혀펴기", "윗몸일으키기", "제자리뛰기", "버피", "플랭크", "점수판", "금메달", "트로피", "시상식"]
    },
    {
      id: "animals", name: "동물", icon: "🐯", builtin: true,
      words: ["호랑이", "사자", "코끼리", "기린", "원숭이", "고릴라", "침팬지", "오랑우탄", "펭귄", "캥거루", "코알라", "판다", "북극곰", "반달곰", "불곰", "여우", "늑대", "하이에나", "치타", "표범", "재규어", "얼룩말", "코뿔소", "하마", "낙타", "사슴", "순록", "고라니", "멧돼지", "다람쥐", "청설모", "고슴도치", "너구리", "오소리", "수달", "비버", "두더지", "박쥐", "강아지", "고양이", "토끼", "햄스터", "기니피그", "돼지", "소", "말", "당나귀", "양", "염소", "닭", "병아리", "오리", "거위", "칠면조", "타조", "공작", "백조", "플라밍고", "독수리", "매", "부엉이", "올빼미", "앵무새", "참새", "비둘기", "까치", "까마귀", "갈매기", "펠리컨", "딱따구리", "벌새", "제비", "두루미", "황새", "돌고래", "고래", "범고래", "상어", "가오리", "물개", "바다표범", "바다사자", "해달", "해마", "문어", "오징어", "꽃게", "새우", "랍스터", "해파리", "불가사리", "악어", "거북이", "개구리", "두꺼비", "도마뱀", "카멜레온", "뱀", "달팽이", "공룡"]
    },
    {
      id: "sports", name: "운동·놀이", icon: "🏃", builtin: true,
      words: ["축구", "농구", "야구", "배구", "피구", "족구", "수영", "다이빙", "배드민턴", "탁구", "테니스", "볼링", "골프", "양궁", "사격", "펜싱", "복싱", "유도", "씨름", "레슬링", "역도", "체조", "리듬체조", "마라톤", "달리기", "이어달리기", "허들", "높이뛰기", "멀리뛰기", "줄다리기", "스키", "스노보드", "스케이트", "피겨스케이팅", "아이스하키", "컬링", "봅슬레이", "썰매", "자전거", "인라인스케이트", "스케이트보드", "킥보드", "암벽등반", "등산", "조깅", "스트레칭", "요가", "필라테스", "훌라후프", "턱걸이", "스쿼트", "런지", "줄넘기", "이단뛰기", "긴줄넘기", "제기차기", "팽이치기", "딱지치기", "구슬치기", "공기놀이", "비석치기", "사방치기", "고무줄놀이", "투호", "윷놀이", "연날리기", "널뛰기", "강강술래", "술래잡기", "얼음땡", "숨바꼭질", "보물찾기", "꼬리잡기", "수건돌리기", "무궁화꽃이피었습니다", "가위바위보", "참참참", "묵찌빠", "눈싸움", "눈사람", "모래성", "물놀이", "풍선배구", "물총놀이", "그네", "미끄럼틀", "시소", "정글짐", "트램펄린", "철봉", "평균대", "뜀틀", "매트운동", "공던지기", "공받기", "드리블", "슛", "홈런", "스파이크", "스트라이크"]
    },
    {
      id: "food", name: "음식", icon: "🍔", builtin: true,
      words: ["라면", "컵라면", "짜장면", "짬뽕", "우동", "냉면", "칼국수", "잔치국수", "비빔국수", "스파게티", "햄버거", "피자", "치킨", "돈가스", "탕수육", "만두", "군만두", "떡볶이", "순대", "어묵", "김밥", "삼각김밥", "주먹밥", "유부초밥", "초밥", "비빔밥", "볶음밥", "카레라이스", "오므라이스", "덮밥", "김치찌개", "된장찌개", "순두부찌개", "부대찌개", "미역국", "떡국", "갈비탕", "삼계탕", "설렁탕", "국밥", "불고기", "삼겹살", "갈비", "스테이크", "소시지", "핫도그", "계란말이", "달걀프라이", "계란찜", "김치", "감자튀김", "고구마", "군고구마", "옥수수", "붕어빵", "호떡", "호빵", "찐빵", "계란빵", "와플", "팬케이크", "토스트", "샌드위치", "식빵", "크루아상", "도넛", "머핀", "케이크", "쿠키", "마카롱", "아이스크림", "팥빙수", "솜사탕", "탕후루", "팝콘", "초콜릿", "사탕", "막대사탕", "젤리", "마시멜로", "송편", "인절미", "꿀떡", "약과", "사과", "바나나", "딸기", "포도", "수박", "참외", "멜론", "귤", "오렌지", "복숭아", "배", "감", "키위", "레몬", "우유", "주스"]
    },
    {
      id: "jobs", name: "직업", icon: "🚒", builtin: true,
      words: ["소방관", "경찰관", "의사", "간호사", "치과의사", "약사", "수의사", "구급대원", "선생님", "교장선생님", "태권도사범님", "유치원선생님", "요리사", "제빵사", "바리스타", "농부", "어부", "목수", "건축가", "정비사", "전기기사", "배관공", "청소원", "환경미화원", "우체부", "택배기사", "배달원", "버스기사", "택시기사", "기관사", "조종사", "승무원", "선장", "잠수부", "우주비행사", "과학자", "발명가", "로봇공학자", "프로그래머", "게이머", "유튜버", "가수", "배우", "개그맨", "마술사", "아나운서", "기자", "작가", "만화가", "웹툰작가", "화가", "조각가", "사진작가", "영화감독", "카메라감독", "음악가", "지휘자", "피아니스트", "바이올리니스트", "드러머", "무용수", "발레리나", "모델", "디자이너", "미용사", "재봉사", "축구선수", "야구선수", "농구선수", "수영선수", "태권도선수", "체조선수", "감독", "심판", "군인", "해군", "공군", "해경", "경호원", "탐정", "판사", "검사", "변호사", "대통령", "외교관", "은행원", "사서", "안내원", "사육사", "조련사", "정원사", "꽃집주인", "빵집주인", "서점주인", "고고학자", "탐험가", "기상캐스터", "통역사", "성우", "작곡가"]
    },
    {
      id: "characters", name: "만화·캐릭터", icon: "🎬", builtin: true,
      words: ["뽀로로", "크롱", "루피", "에디", "포비", "패티", "해리포터", "도라에몽", "진구", "짱구", "흰둥이", "철수", "유리", "훈이", "맹구", "피카츄", "파이리", "꼬부기", "이상해씨", "잠만보", "이브이", "뮤츠", "마리오", "루이지", "피치공주", "쿠파", "요시", "커비", "소닉", "스티브", "크리퍼", "둘리", "도우너", "또치", "희동이", "고길동", "하츄핑", "로미", "아기상어", "핑크퐁", "펭수", "타요", "로기", "라니", "가니", "폴리", "로이", "엠버", "헬리", "카봇", "또봇", "콩순이", "시크릿쥬쥬", "신비", "금비", "코난", "루피해적", "손오공", "나루토", "탄지로", "아이언맨", "스파이더맨", "헐크", "토르", "캡틴아메리카", "배트맨", "슈퍼맨", "원더우먼", "타노스", "쿵푸팬더", "엘사", "안나", "올라프", "미키마우스", "미니마우스", "도널드덕", "구피", "푸", "티거", "스티치", "버즈", "우디", "심바", "알라딘", "지니", "신데렐라", "백설공주", "인어공주", "라푼젤", "피터팬", "피노키오", "빨간모자", "미니언즈", "헬로키티", "쿠로미", "마이멜로디", "시나모롤", "폼폼푸린", "도깨비", "산타클로스"]
    },
    {
      id: "school", name: "학교·교실", icon: "🏫", builtin: true,
      words: ["교실", "칠판", "분필", "지우개", "책상", "의자", "사물함", "신발장", "교탁", "시간표", "책가방", "필통", "연필", "샤프", "볼펜", "색연필", "크레파스", "사인펜", "형광펜", "연필깎이", "자", "삼각자", "각도기", "컴퍼스", "가위", "풀", "테이프", "스테이플러", "클립", "공책", "교과서", "알림장", "일기장", "스케치북", "도화지", "색종이", "물감", "붓", "팔레트", "찰흙", "리코더", "실로폰", "멜로디언", "탬버린", "캐스터네츠", "트라이앵글", "국어", "수학", "과학", "사회", "영어", "음악", "미술", "체육", "도덕", "실과", "받아쓰기", "구구단", "시험", "숙제", "발표", "손들기", "줄서기", "청소", "빗자루", "쓰레받기", "걸레", "휴지통", "급식실", "식판", "숟가락", "젓가락", "우유급식", "쉬는시간", "점심시간", "방과후", "운동장", "조회대", "체육관", "도서관", "과학실", "음악실", "미술실", "보건실", "교무실", "교장실", "방송실", "컴퓨터실", "현장학습", "운동회", "학예회", "입학식", "졸업식", "방학", "개학", "반장", "짝꿍", "친구", "등교", "하교"]
    },
    {
      id: "vehicles", name: "탈것·교통", icon: "🚗", builtin: true,
      words: ["자동차", "버스", "마을버스", "고속버스", "스쿨버스", "택시", "경찰차", "소방차", "구급차", "트럭", "덤프트럭", "레미콘", "포크레인", "불도저", "크레인", "지게차", "청소차", "견인차", "캠핑카", "스포츠카", "경주용차", "오픈카", "전기차", "오토바이", "스쿠터", "자전거", "세발자전거", "외발자전거", "킥보드", "유모차", "휠체어", "기차", "증기기관차", "지하철", "모노레일", "트램", "케이블카", "곤돌라", "리프트", "에스컬레이터", "엘리베이터", "비행기", "여객기", "전투기", "경비행기", "헬리콥터", "열기구", "비행선", "글라이더", "패러글라이더", "낙하산", "드론", "로켓", "우주선", "우주왕복선", "인공위성", "배", "여객선", "유람선", "화물선", "어선", "요트", "보트", "모터보트", "고무보트", "카누", "카약", "뗏목", "나룻배", "잠수함", "항공모함", "해적선", "범선", "수상스키", "제트스키", "마차", "인력거", "썰매", "개썰매", "탱크", "장갑차", "트랙터", "경운기", "신호등", "횡단보도", "육교", "지하도", "터널", "다리", "고속도로", "주차장", "주유소", "충전소", "버스정류장", "기차역", "지하철역", "공항", "항구", "안전벨트", "헬멧"]
    },
    {
      id: "nature", name: "자연·날씨", icon: "🌈", builtin: true,
      words: ["해", "달", "별", "구름", "하늘", "무지개", "비", "소나기", "장마", "눈", "함박눈", "우박", "진눈깨비", "바람", "태풍", "회오리바람", "번개", "천둥", "안개", "서리", "이슬", "고드름", "얼음", "눈보라", "황사", "미세먼지", "봄", "여름", "가을", "겨울", "새벽", "아침", "낮", "저녁", "밤", "노을", "일출", "일몰", "보름달", "초승달", "별똥별", "은하수", "오로라", "산", "언덕", "계곡", "폭포", "강", "시냇물", "호수", "연못", "바다", "파도", "해변", "모래사장", "섬", "절벽", "동굴", "화산", "용암", "지진", "사막", "오아시스", "초원", "숲", "정글", "빙하", "남극", "북극", "지구", "우주", "태양", "나무", "소나무", "대나무", "야자수", "단풍나무", "은행나무", "벚나무", "잔디", "이끼", "버섯", "선인장", "갈대", "연꽃", "해바라기", "장미", "튤립", "민들레", "개나리", "진달래", "코스모스", "국화", "벚꽃", "나뭇잎", "낙엽", "도토리", "솔방울", "돌", "흙"]
    },
    {
      id: "instruments", name: "악기·음악", icon: "🎸", builtin: true,
      words: ["피아노", "그랜드피아노", "전자피아노", "오르간", "아코디언", "멜로디언", "하모니카", "리코더", "플루트", "클라리넷", "오보에", "바순", "색소폰", "트럼펫", "트롬본", "호른", "튜바", "호루라기", "오카리나", "팬플루트", "바이올린", "비올라", "첼로", "콘트라베이스", "기타", "통기타", "일렉기타", "베이스기타", "우쿨렐레", "하프", "밴조", "만돌린", "드럼", "작은북", "큰북", "팀파니", "심벌즈", "탬버린", "트라이앵글", "캐스터네츠", "마라카스", "봉고", "콩가", "젬베", "카혼", "실로폰", "마림바", "글로켄슈필", "핸드벨", "종", "가야금", "거문고", "해금", "아쟁", "대금", "소금", "단소", "피리", "태평소", "생황", "장구", "북", "소고", "꽹과리", "징", "박", "편종", "편경", "노래", "합창", "독창", "중창", "랩", "비트박스", "휘파람", "박수", "지휘", "지휘봉", "악보", "음표", "쉼표", "높은음자리표", "오선지", "메트로놈", "마이크", "스피커", "헤드폰", "이어폰", "오케스트라", "밴드", "사물놀이", "풍물놀이", "콘서트", "뮤지컬", "오페라", "동요", "자장가", "애국가", "응원가", "생일노래"]
    },
    {
      id: "places", name: "장소·여행", icon: "🎡", builtin: true,
      words: ["집", "아파트", "학교", "태권도장", "학원", "유치원", "어린이집", "놀이터", "공원", "동물원", "식물원", "수족관", "놀이공원", "워터파크", "눈썰매장", "스키장", "스케이트장", "수영장", "축구장", "야구장", "농구장", "체육관", "볼링장", "영화관", "공연장", "박물관", "미술관", "과학관", "도서관", "서점", "문구점", "장난감가게", "편의점", "마트", "백화점", "시장", "전통시장", "빵집", "떡집", "아이스크림가게", "식당", "분식집", "치킨집", "피자가게", "카페", "미용실", "세탁소", "꽃집", "약국", "병원", "치과", "동물병원", "소방서", "경찰서", "우체국", "은행", "주민센터", "시청", "법원", "교회", "성당", "절", "궁궐", "한옥마을", "민속촌", "성", "등대", "전망대", "타워", "다리", "해수욕장", "계곡", "캠핑장", "숲속", "농장", "목장", "과수원", "갯벌", "항구", "공항", "기차역", "버스터미널", "휴게소", "호텔", "리조트", "펜션", "찜질방", "목욕탕", "키즈카페", "방방장", "오락실", "노래방", "사진관", "만화방", "보드게임카페", "제주도", "서울", "부산", "경주", "남산"]
    }
  ];

  const RECIPES = [
    {
      name: '🔥 인기 만화 + 학교 꿀잼 조합',
      desc: '만화·캐릭터 + 학교·교실 (60초 · 아이들이 가장 신나해요)',
      topics: ['characters', 'school'],
      duration: 60
    },
    {
      name: '🥋 태권도장 스페셜',
      desc: '태권도 + 운동·놀이 + 동물 (60초)',
      topics: ['taekwondo', 'sports', 'animals'],
      duration: 60
    },
    {
      name: '🐯 유치부 · 저학년 추천',
      desc: '동물 + 음식 + 만화·캐릭터 (90초 · 쉬운 동작 중심)',
      topics: ['animals', 'food', 'characters'],
      duration: 90
    },
    {
      name: '🎉 올스타 총출동 스피드전',
      desc: '모든 기본 주제 전체 섞기 (90초)',
      topics: DEFAULT_TOPICS.map(t => t.id),
      duration: 90
    }
  ];

  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function shuffle(arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  function loadTopics() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_TOPICS_KEY) || 'null');
      if (Array.isArray(saved) && saved.length) {
        return saved.filter(t => t && t.id && t.name && Array.isArray(t.words) && t.words.length);
      }
    } catch (_) {}
    return DEFAULT_TOPICS.map(t => ({ ...t, words: t.words.slice() }));
  }

  function saveTopics(list) {
    try { localStorage.setItem(STORAGE_TOPICS_KEY, JSON.stringify(list)); } catch (_) {}
  }

  function loadPrefs() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_PREFS_KEY) || 'null');
      if (saved && typeof saved === 'object') {
        return {
          mode: saved.mode === 'phone' ? 'phone' : 'screen',
          selected: Array.isArray(saved.selected) && saved.selected.length ? saved.selected : ['characters', 'daily'],
          duration: [30, 60, 90, 120].includes(Number(saved.duration)) ? Number(saved.duration) : 60
        };
      }
    } catch (_) {}
    return { mode: 'screen', selected: ['characters', 'daily'], duration: 60 };
  }

  function savePrefs(prefs) {
    try { localStorage.setItem(STORAGE_PREFS_KEY, JSON.stringify(prefs)); } catch (_) {}
  }

  function loadRecentRounds() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_RECENT_KEY) || '[]');
      if (Array.isArray(saved)) {
        return saved
          .filter(r => Array.isArray(r) && r.length)
          .map(r => r.map(w => String(w || '').trim()).filter(Boolean))
          .slice(-NO_REPEAT_ROUNDS);
      }
    } catch (_) {}
    return [];
  }

  function saveRecentRounds(rounds) {
    try { localStorage.setItem(STORAGE_RECENT_KEY, JSON.stringify(rounds.slice(-NO_REPEAT_ROUNDS))); } catch (_) {}
  }

  /* =========================================================
     Web Audio 게임 효과음 엔진 (정답 · 패스 · 3-2-1 · 종료)
     ========================================================= */
  let sfxCtx = null;
  function getAudioCtx() {
    try {
      if (typeof global.dojangGetSharedAudioContext === 'function') {
        const shared = global.dojangGetSharedAudioContext();
        if (shared && shared.state !== 'closed') {
          sfxCtx = shared;
          return sfxCtx;
        }
        // Shared context not created yet (no user activation): never create a
        // separate pre-gesture context that would stay suspended.
        return sfxCtx && sfxCtx.state !== 'closed' ? sfxCtx : null;
      }
      const Ctx = global.AudioContext || global.webkitAudioContext;
      if (!Ctx) return null;
      if (!sfxCtx || sfxCtx.state === 'closed') sfxCtx = new Ctx();
      if (sfxCtx.state === 'suspended' || sfxCtx.state === 'interrupted') sfxCtx.resume().catch(() => {});
      return sfxCtx;
    } catch (_) {
      return null;
    }
  }

  function isSoundEnabled() {
    // gamefx owns the sound state; a stale aria-pressed must not keep this
    // game muted after sound is turned back on.
    if (typeof global.dojangAudioSettings?.enabled === 'function') {
      return global.dojangAudioSettings.enabled();
    }
    const btn = document.getElementById('soundToggle');
    return !btn || btn.getAttribute('aria-pressed') !== 'false';
  }

  function effectGainScale() {
    const fromSettings = global.dojangAudioSettings?.get?.().effectVolume;
    const slider = document.getElementById('effectVolumeInput');
    const pct = fromSettings != null ? Number(fromSettings) : slider ? Number(slider.value) : 100;
    const clamped = Number.isFinite(pct) ? Math.max(0, Math.min(300, pct)) : 100;
    return Math.min(1.4, (clamped / 100) * 0.45);
  }

  function scheduleTone(ctx, freq, startOffset, duration, type, peak, slideTo, scale) {
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak * scale, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playTone(freq, startOffset, duration, type = 'triangle', peak = 0.5, slideTo = null) {
    if (!isSoundEnabled()) return;
    const ctx = getAudioCtx();
    const scale = effectGainScale();
    if (!ctx || scale <= 0) return;
    if (ctx.state && ctx.state !== 'running' && typeof ctx.resume === 'function') {
      ctx.resume().then(() => {
        if (!isSoundEnabled()) return;
        scheduleTone(ctx, freq, startOffset, duration, type, peak, slideTo, scale);
      }).catch(() => {});
      return;
    }
    scheduleTone(ctx, freq, startOffset, duration, type, peak, slideTo, scale);
  }

  const sfx = {
    countdown(n) {
      if (n > 0) {
        playTone(n === 1 ? 784 : 587, 0, 0.19, 'triangle', 0.65);
      } else {
        // 출발! 경쾌한 팡파르
        playTone(523.25, 0, 0.14, 'triangle', 0.65);
        playTone(659.25, 0.08, 0.16, 'triangle', 0.7);
        playTone(1046.5, 0.16, 0.34, 'triangle', 0.8);
      }
    },
    correct(streak = 1) {
      const boost = Math.min(streak - 1, 6) * 45;
      playTone(587.33 + boost, 0, 0.11, 'triangle', 0.75);
      playTone(880 + boost, 0.075, 0.16, 'triangle', 0.82);
      playTone(1174.66 + boost, 0.145, 0.24, 'sine', 0.7);
    },
    pass() {
      // 재미있는 만화 패스 "우웅~" 슬라이드 사운드
      playTone(420, 0, 0.18, 'sawtooth', 0.42, 210);
      playTone(250, 0.11, 0.22, 'triangle', 0.5, 145);
    },
    tick() {
      playTone(880, 0, 0.07, 'square', 0.28);
    },
    finish() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, i) => playTone(f, i * 0.09, i === 3 ? 0.45 : 0.15, 'triangle', 0.75));
    }
  };

  function mount(hostEl) {
    if (!hostEl) return () => {};
    let topics = loadTopics();
    let prefs = loadPrefs();
    // Ensure selected topics exist
    prefs.selected = prefs.selected.filter(id => topics.some(t => t.id === id));
    if (!prefs.selected.length && topics.length) prefs.selected = [topics[0].id];

    const st = {
      phase: 'setup', // 'setup' | 'countdown' | 'playing' | 'result'
      countdownNum: 3,
      countdownTimer: null,
      tickTimer: null,
      deadline: 0,
      secondsLeft: prefs.duration,
      deck: [],
      deckIndex: 0,
      roundShownWords: new Set(),
      historyCommitted: false,
      correctWords: [],
      passedWords: [],
      streak: 0,
      bestStreak: 0,
      modal: null, // { type: 'edit'|'new'|'recipe', topicId }
      overlayEl: null,
      modalEl: null,
      tiltLock: false,
      gamepadRaf: 0,
      lastPadButtons: [],
      destroyed: false
    };

    const root = document.createElement('section');
    root.className = 'ch-root';
    root.setAttribute('aria-label', '몸으로 말해요 게임');
    hostEl.replaceChildren(root);

    function overlayHost() {
      return document.getElementById('app') || document.body;
    }

    function clearTimers() {
      clearTimeout(st.countdownTimer);
      clearInterval(st.tickTimer);
      st.countdownTimer = null;
      st.tickTimer = null;
      if (st.gamepadRaf) { cancelAnimationFrame(st.gamepadRaf); st.gamepadRaf = 0; }
      global.removeEventListener('deviceorientation', onTilt);
    }

    function removeOverlay() {
      if (st.overlayEl) { st.overlayEl.remove(); st.overlayEl = null; }
    }

    function removeModal() {
      if (st.modalEl) { st.modalEl.remove(); st.modalEl = null; }
      st.modal = null;
    }

    function selectedWordPool() {
      const pool = [];
      const seen = new Set();
      for (const id of prefs.selected) {
        const topic = topics.find(t => t.id === id);
        if (!topic) continue;
        for (const w of topic.words) {
          const clean = String(w || '').trim();
          if (clean && !seen.has(clean)) {
            seen.add(clean);
            pool.push({ word: clean, topic: `${topic.icon || '🎭'} ${topic.name}` });
          }
        }
      }
      return pool;
    }

    function excludedWordSet() {
      const set = new Set();
      for (const round of loadRecentRounds()) {
        for (const w of round) set.add(w);
      }
      return set;
    }

    function buildNonRepeatingDeck(pool) {
      const excluded = excludedWordSet();
      const fresh = pool.filter(item => !excluded.has(item.word));
      const fallback = pool.filter(item => excluded.has(item.word));
      return [...shuffle(fresh), ...shuffle(fallback)];
    }

    function commitRoundHistory() {
      if (st.historyCommitted || !st.roundShownWords || st.roundShownWords.size === 0) return;
      st.historyCommitted = true;
      const next = [...loadRecentRounds(), Array.from(st.roundShownWords)].slice(-NO_REPEAT_ROUNDS);
      saveRecentRounds(next);
    }

    /* ----- Setup Screen ----- */
    function renderSetup() {
      commitRoundHistory();
      removeOverlay();
      clearTimers();
      st.phase = 'setup';
      st.correctWords = [];
      st.passedWords = [];
      st.streak = 0;
      st.bestStreak = 0;
      st.secondsLeft = prefs.duration;
      const pool = selectedWordPool();
      const poolCount = pool.length;
      const excluded = excludedWordSet();
      const totalExcluded = excluded.size;

      root.innerHTML = `
        <div class="ch-setup-wrap">
          <section class="ch-card">
            <h3 class="ch-card-label">진행 방식</h3>
            <div class="ch-mode-grid">
              <button type="button" class="ch-mode-btn" data-ch-mode="screen" aria-pressed="${prefs.mode === 'screen'}">
                <strong>📺 큰 화면 모드</strong>
              </button>
              <button type="button" class="ch-mode-btn" data-ch-mode="phone" aria-pressed="${prefs.mode === 'phone'}">
                <strong>📱 폰 머리 모드</strong>
              </button>
            </div>
          </section>

          <section class="ch-card">
            <h3 class="ch-card-label">주제 선택</h3>
            <div class="ch-topic-pills" id="chTopicPills">
              ${topics.map(t => `
                <button type="button" class="ch-topic-pill" data-ch-topic="${esc(t.id)}" aria-pressed="${prefs.selected.includes(t.id)}">
                  <span aria-hidden="true">${esc(t.icon || '🎭')}</span>
                  <span>${esc(t.name)}</span>
                </button>
              `).join('')}
            </div>
            <div class="ch-topic-tools">
              <button type="button" class="ch-tool-btn" data-ch-action="new-topic">＋ 새 주제</button>
              <button type="button" class="ch-tool-btn" data-ch-action="recipe">🧪 레시피</button>
              <button type="button" class="ch-tool-btn" data-ch-action="edit-selected">✏️ 선택 주제 수정</button>
              <button type="button" class="ch-tool-btn ch-tool-reset" data-ch-action="reset-history" ${totalExcluded === 0 ? 'disabled' : ''}>🔄 리셋${totalExcluded ? ` (${totalExcluded})` : ''}</button>
            </div>
          </section>

          <section class="ch-card">
            <h3 class="ch-card-label">한 판 시간</h3>
            <div class="ch-time-row">
              ${[30, 60, 90, 120].map(sec => `
                <button type="button" class="ch-time-btn" data-ch-duration="${sec}" aria-pressed="${prefs.duration === sec}">${sec}초</button>
              `).join('')}
            </div>
          </section>

          <button type="button" class="ch-start-btn sf-switch-btn" data-ch-action="open-stage" ${poolCount === 0 ? 'disabled' : ''}>화면 전환</button>
        </div>
      `;

      bindSetupEvents();
    }

    function openStageReady() {
      const pool = selectedWordPool();
      if (!pool.length) return;
      clearTimers();
      st.phase = 'ready';
      st.correctWords = [];
      st.passedWords = [];
      st.streak = 0;
      st.bestStreak = 0;
      st.secondsLeft = prefs.duration;
      const overlay = ensureStageOverlay();
      overlay.classList.remove('fx-correct', 'fx-pass', 'fx-urgent');
      const selectedTopicsText = topics
        .filter(t => prefs.selected.includes(t.id))
        .map(t => `${t.icon || '🎭'} ${t.name}`)
        .join(' · ');

      overlay.innerHTML = `
        <div class="ch-hud">
          <div class="ch-hud-left">${prefs.mode === 'phone' ? '📱 폰 머리 모드' : '📺 큰 화면 모드'}</div>
          <div class="ch-hud-timer">${prefs.duration}초</div>
          <div class="ch-hud-right"><button type="button" class="ch-quit-btn" data-ch-back-setup>설정으로</button></div>
        </div>
        <div class="ch-ready-stage">
          <span class="ch-topic-tag">${esc(selectedTopicsText || '🎭 몸으로 말해요')}</span>
          <h1 class="ch-ready-title">🎭 몸으로 말해요</h1>
        </div>
        <div class="ch-ready-actions">
          <button type="button" class="ch-stage-start-btn" data-ch-action="start">시작</button>
        </div>
      `;
      overlay.querySelector('[data-ch-back-setup]')?.addEventListener('click', renderSetup);
      overlay.querySelector('[data-ch-action="start"]')?.addEventListener('click', beginCountdown);
    }

    function bindSetupEvents() {
      root.querySelectorAll('[data-ch-mode]').forEach(btn => {
        btn.addEventListener('click', () => {
          prefs.mode = btn.dataset.chMode;
          savePrefs(prefs);
          renderSetup();
        });
      });

      root.querySelectorAll('[data-ch-duration]').forEach(btn => {
        btn.addEventListener('click', () => {
          prefs.duration = Number(btn.dataset.chDuration);
          savePrefs(prefs);
          renderSetup();
        });
      });

      // Topic toggle + direct long-press to open edit popup immediately
      root.querySelectorAll('[data-ch-topic]').forEach(btn => {
        let pressTimer = null;
        let startX = 0;
        let startY = 0;
        let longPressed = false;

        btn.addEventListener('pointerdown', e => {
          startX = e.clientX;
          startY = e.clientY;
          longPressed = false;
          pressTimer = setTimeout(() => {
            longPressed = true;
            openTopicModal('edit', btn.dataset.chTopic);
          }, 420);
        });
        btn.addEventListener('pointermove', e => {
          if (!pressTimer) return;
          if (Math.hypot(e.clientX - startX, e.clientY - startY) > 14) {
            clearTimeout(pressTimer);
            pressTimer = null;
          }
        });
        const finishPress = () => {
          clearTimeout(pressTimer);
          pressTimer = null;
        };
        btn.addEventListener('pointerup', finishPress);
        btn.addEventListener('pointercancel', finishPress);
        btn.addEventListener('contextmenu', e => e.preventDefault());

        btn.addEventListener('click', () => {
          if (longPressed) { longPressed = false; return; }
          const id = btn.dataset.chTopic;
          if (prefs.selected.includes(id)) {
            if (prefs.selected.length > 1) prefs.selected = prefs.selected.filter(x => x !== id);
          } else {
            prefs.selected = [...prefs.selected, id];
          }
          savePrefs(prefs);
          renderSetup();
        });
      });

      root.querySelector('[data-ch-action="new-topic"]')?.addEventListener('click', () => openTopicModal('new'));
      root.querySelector('[data-ch-action="recipe"]')?.addEventListener('click', () => openRecipeModal());
      root.querySelector('[data-ch-action="edit-selected"]')?.addEventListener('click', () => {
        const targetId = prefs.selected[prefs.selected.length - 1] || topics[0]?.id;
        if (targetId) openTopicModal('edit', targetId);
      });
      root.querySelector('[data-ch-action="reset-history"]')?.addEventListener('click', () => {
        saveRecentRounds([]);
        window.playGameSound?.('choose');
        renderSetup();
      });
      root.querySelector('[data-ch-action="open-stage"]')?.addEventListener('click', () => openStageReady());
    }

    /* ----- Topic & Recipe Modals ----- */
    function openTopicModal(type, topicId = '') {
      removeModal();
      const existing = type === 'edit' ? topics.find(t => t.id === topicId) : null;
      const modalOverlay = document.createElement('div');
      modalOverlay.className = 'ch-modal-overlay';
      modalOverlay.innerHTML = `
        <div class="ch-modal" role="dialog" aria-modal="true" aria-label="${existing ? '주제 수정' : '새 주제 만들기'}">
          <h3>${existing ? `✏️ 「${esc(existing.name)}」 주제 수정` : '＋ 새 주제 만들기'}</h3>
          <label>주제 이름
            <input type="text" id="chTopicNameInp" maxlength="20" value="${esc(existing?.name || '')}" placeholder="예: 우리 도장 친구들">
          </label>
          <label>아이콘 (선택)
            <input type="text" id="chTopicIconInp" maxlength="4" value="${esc(existing?.icon || '⭐')}" placeholder="예: ⭐">
          </label>
          <label>단어 목록 (쉼표 또는 줄바꿈으로 구분 · 최소 3개)
            <textarea id="chTopicWordsInp" placeholder="예: 앞차기, 돌려차기, 사범님, 송판 격파">${esc(existing ? existing.words.join(', ') : '')}</textarea>
          </label>
          <div class="ch-modal-actions">
            ${existing && !existing.builtin ? '<button type="button" class="ch-modal-danger" data-ch-modal-del>주제 삭제</button>' : ''}
            <button type="button" data-ch-modal-close>취소</button>
            <button type="button" class="ch-modal-primary" data-ch-modal-save>저장</button>
          </div>
        </div>
      `;
      modalOverlay.addEventListener('click', e => {
        if (e.target === modalOverlay || e.target.closest('[data-ch-modal-close]')) removeModal();
      });
      modalOverlay.querySelector('[data-ch-modal-save]')?.addEventListener('click', () => {
        const name = (modalOverlay.querySelector('#chTopicNameInp').value || '').trim();
        const icon = (modalOverlay.querySelector('#chTopicIconInp').value || '🎭').trim().slice(0, 4) || '🎭';
        const words = (modalOverlay.querySelector('#chTopicWordsInp').value || '')
          .split(/[\n,]+/)
          .map(s => s.trim())
          .filter(Boolean);
        if (!name) return alert('주제 이름을 입력해 주세요.');
        if (words.length < 3) return alert('단어를 최소 3개 이상 입력해 주세요.');
        if (existing) {
          existing.name = name;
          existing.icon = icon;
          existing.words = [...new Set(words)];
        } else {
          const newId = 'custom-' + Date.now().toString(36);
          topics.push({ id: newId, name, icon, builtin: false, words: [...new Set(words)] });
          prefs.selected = [...new Set([...prefs.selected, newId])];
          savePrefs(prefs);
        }
        saveTopics(topics);
        removeModal();
        renderSetup();
      });
      modalOverlay.querySelector('[data-ch-modal-del]')?.addEventListener('click', () => {
        if (!existing || existing.builtin) return;
        topics = topics.filter(t => t.id !== existing.id);
        prefs.selected = prefs.selected.filter(id => id !== existing.id);
        if (!prefs.selected.length && topics.length) prefs.selected = [topics[0].id];
        saveTopics(topics);
        savePrefs(prefs);
        removeModal();
        renderSetup();
      });
      overlayHost().appendChild(modalOverlay);
      st.modalEl = modalOverlay;
    }

    function openRecipeModal() {
      removeModal();
      const modalOverlay = document.createElement('div');
      modalOverlay.className = 'ch-modal-overlay';
      modalOverlay.innerHTML = `
        <div class="ch-modal" role="dialog" aria-modal="true" aria-label="추천 주제 레시피">
          <h3>🧪 추천 조합 레시피</h3>
          <div class="ch-recipe-list">
            ${RECIPES.map((r, idx) => `
              <button type="button" class="ch-recipe-btn" data-ch-recipe="${idx}">
                <strong>${esc(r.name)}</strong>
                <span>${esc(r.desc)}</span>
              </button>
            `).join('')}
          </div>
          <div class="ch-modal-actions">
            <button type="button" data-ch-modal-close>닫기</button>
          </div>
        </div>
      `;
      modalOverlay.addEventListener('click', e => {
        if (e.target === modalOverlay || e.target.closest('[data-ch-modal-close]')) removeModal();
      });
      modalOverlay.querySelectorAll('[data-ch-recipe]').forEach(btn => {
        btn.addEventListener('click', () => {
          const recipe = RECIPES[Number(btn.dataset.chRecipe)];
          if (!recipe) return;
          prefs.selected = recipe.topics.filter(id => topics.some(t => t.id === id));
          prefs.duration = recipe.duration;
          savePrefs(prefs);
          removeModal();
          renderSetup();
        });
      });
      overlayHost().appendChild(modalOverlay);
      st.modalEl = modalOverlay;
    }

    /* ----- 3초 카운트다운 ----- */
    function ensureStageOverlay() {
      if (!st.overlayEl) {
        const el = document.createElement('div');
        el.className = 'ch-stage-overlay';
        el.setAttribute('data-suppress-game-speech', '');
        overlayHost().appendChild(el);
        st.overlayEl = el;
      }
      return st.overlayEl;
    }

    async function requestMotionIfNeeded() {
      if (prefs.mode !== 'phone') return;
      try {
        if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
          await DeviceOrientationEvent.requestPermission();
        }
      } catch (_) {}
    }

    function beginCountdown() {
      const pool = selectedWordPool();
      if (!pool.length) return;
      requestMotionIfNeeded();
      clearTimers();
      st.phase = 'countdown';
      st.deck = buildNonRepeatingDeck(pool);
      st.deckIndex = 0;
      st.roundShownWords = new Set();
      st.historyCommitted = false;
      st.correctWords = [];
      st.passedWords = [];
      st.streak = 0;
      st.bestStreak = 0;
      st.secondsLeft = prefs.duration;
      st.countdownNum = 3;

      const overlay = ensureStageOverlay();
      overlay.classList.remove('fx-correct', 'fx-pass', 'fx-urgent');

      const paintStep = step => {
        if (st.destroyed || st.phase !== 'countdown') return;
        const isGo = step === 0;
        sfx.countdown(step);
        overlay.innerHTML = `
          <div class="ch-hud">
            <div class="ch-hud-left">${prefs.mode === 'phone' ? '📱 폰 머리 모드' : '📺 큰 화면 모드'}</div>
            <div class="ch-hud-timer">${prefs.duration}초</div>
            <div class="ch-hud-right"><button type="button" class="ch-quit-btn" data-ch-quit>취소</button></div>
          </div>
          <div class="ch-countdown-view">
            <span class="ch-countdown-kicker">곧 문제가 나와요!</span>
            <div class="ch-countdown-num${isGo ? ' is-go' : ''}" data-ch-countdown="${isGo ? 'go' : step}">${isGo ? '출발!' : step}</div>
            <p class="ch-countdown-sub">${prefs.mode === 'phone' ? '스마트폰을 이마에 대고 준비하세요!' : '맞추는 친구들은 화면을 등지고 준비하세요!'}</p>
          </div>
        `;
        overlay.querySelector('[data-ch-quit]')?.addEventListener('click', renderSetup);
      };

      paintStep(3);
      st.countdownTimer = setTimeout(() => {
        paintStep(2);
        st.countdownTimer = setTimeout(() => {
          paintStep(1);
          st.countdownTimer = setTimeout(() => {
            paintStep(0);
            st.countdownTimer = setTimeout(() => {
              startRound();
            }, 520);
          }, 950);
        }, 950);
      }, 950);
    }

    /* ----- 게임 진행 ----- */
    function currentCard() {
      if (st.deckIndex >= st.deck.length) {
        st.deck = shuffle(selectedWordPool());
        st.deckIndex = 0;
      }
      return st.deck[st.deckIndex];
    }

    function spawnParticles(container, kind) {
      if (!container) return;
      const colors = kind === 'correct'
        ? ['#34d399', '#fbbf24', '#fde047', '#6ee7b7', '#38bdf8', '#f97316']
        : ['#fb923c', '#f97316', '#fde68a', '#fca5a5'];
      const count = kind === 'correct' ? 24 : 12;
      for (let i = 0; i < count; i++) {
        const p = document.createElement('span');
        p.className = 'ch-particle';
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const dist = (kind === 'correct' ? 140 : 90) + Math.random() * 190;
        p.style.left = '50%';
        p.style.top = '48%';
        p.style.background = colors[i % colors.length];
        p.style.setProperty('--dx', `${Math.round(Math.cos(angle) * dist)}px`);
        p.style.setProperty('--dy', `${Math.round(Math.sin(angle) * dist)}px`);
        p.style.setProperty('--rot', `${Math.round((Math.random() - 0.5) * 640)}deg`);
        p.style.setProperty('--dur', `${(0.55 + Math.random() * 0.3).toFixed(2)}s`);
        container.appendChild(p);
        setTimeout(() => p.remove(), 900);
      }
    }

    function triggerActionEffect(kind) {
      const overlay = st.overlayEl;
      if (!overlay) return;
      overlay.classList.remove('fx-correct', 'fx-pass');
      void overlay.offsetWidth;
      overlay.classList.add(kind === 'correct' ? 'fx-correct' : 'fx-pass');

      const wordStage = overlay.querySelector('.ch-word-stage');
      if (wordStage) {
        wordStage.querySelectorAll('.ch-fx-stamp').forEach(n => n.remove());
        const stamp = document.createElement('div');
        stamp.className = `ch-fx-stamp ${kind === 'correct' ? 'is-correct' : 'is-pass'}`;
        stamp.textContent = kind === 'correct'
          ? (st.streak >= 3 ? `🔥 ${st.streak}연속 정답!` : '⭕ 정답! +1')
          : '⏭ 패스!';
        wordStage.appendChild(stamp);
        setTimeout(() => stamp.remove(), 620);
      }
      spawnParticles(overlay.querySelector('.ch-particles'), kind);
    }

    function answerCurrent(kind) {
      if (st.phase !== 'playing') return;
      const card = currentCard();
      if (!card) return;
      if (kind === 'correct') {
        st.correctWords.push(card.word);
        st.streak += 1;
        if (st.streak > st.bestStreak) st.bestStreak = st.streak;
        sfx.correct(st.streak);
      } else {
        st.passedWords.push(card.word);
        st.streak = 0;
        sfx.pass();
      }
      st.deckIndex += 1;
      paintPlayingWord();
      triggerActionEffect(kind);
    }

    function paintPlayingWord() {
      const overlay = st.overlayEl;
      if (!overlay || st.phase !== 'playing') return;
      const card = currentCard();
      if (card?.word) st.roundShownWords.add(card.word);
      const remaining = Math.max(0, st.deck.length - st.deckIndex);

      const hudLeft = overlay.querySelector('#chHudCounts');
      if (hudLeft) {
        hudLeft.innerHTML = `정답 ${st.correctWords.length} · 패스 ${st.passedWords.length}`
          + (st.streak >= 2 ? ` <span class="ch-streak-pill">🔥 ${st.streak}연속</span>` : '');
      }
      const topicTag = overlay.querySelector('#chTopicTag');
      if (topicTag) topicTag.textContent = card.topic;

      const wordEl = overlay.querySelector('#chBigWord');
      if (wordEl) {
        const wLen = card.word.length;
        wordEl.className = `ch-big-word${wLen >= 14 ? ' is-xxlong' : wLen >= 10 ? ' is-xlong' : wLen >= 6 ? ' is-long' : ''}`;
        wordEl.textContent = card.word;
        // Re-trigger entry pop animation cleanly
        wordEl.style.animation = 'none';
        void wordEl.offsetWidth;
        wordEl.style.animation = '';
      }
      const scoreBig = overlay.querySelector('#chScoreBig');
      if (scoreBig) scoreBig.textContent = String(st.correctWords.length);
      const remainEl = overlay.querySelector('#chRemainCount');
      if (remainEl) remainEl.textContent = `남은 문제 ${remaining}`;
    }

    function startRound() {
      if (st.destroyed) return;
      st.phase = 'playing';
      st.deadline = Date.now() + prefs.duration * 1000;
      st.secondsLeft = prefs.duration;
      const overlay = ensureStageOverlay();

      overlay.innerHTML = `
        <div class="ch-top-progress"><i id="chProgressFill" style="width:100%"></i></div>
        <div class="ch-hud">
          <div class="ch-hud-left" id="chHudCounts">정답 0 · 패스 0</div>
          <div class="ch-hud-timer" id="chHudTimer">${prefs.duration}초</div>
          <div class="ch-hud-right"><button type="button" class="ch-quit-btn" data-ch-quit>그만</button></div>
        </div>
        <div class="ch-word-stage">
          <div class="ch-particles" aria-hidden="true"></div>
          <span class="ch-topic-tag" id="chTopicTag"></span>
          <h1 class="ch-big-word" id="chBigWord"></h1>
          ${prefs.mode === 'phone' ? '<p class="ch-phone-guide">📱 아래로 숙이면 정답 · 위로 올리면 패스 (아래 버튼 터치도 가능)</p>' : ''}
        </div>
        <div class="ch-controls">
          <button type="button" class="ch-action-btn ch-btn-pass" data-ch-pass><kbd>X</kbd><span>못 맞춤</span></button>
          <div class="ch-center-score">
            <span>정답</span>
            <strong id="chScoreBig">0</strong>
            <small id="chRemainCount">남은 문제 ${st.deck.length}</small>
          </div>
          <button type="button" class="ch-action-btn ch-btn-correct" data-ch-correct><kbd>Space</kbd><span>정답</span></button>
        </div>
      `;

      overlay.querySelector('[data-ch-pass]')?.addEventListener('click', () => answerCurrent('pass'));
      overlay.querySelector('[data-ch-correct]')?.addEventListener('click', () => answerCurrent('correct'));
      overlay.querySelector('[data-ch-quit]')?.addEventListener('click', finishRound);
      paintPlayingWord();

      if (prefs.mode === 'phone') {
        st.tiltLock = false;
        global.addEventListener('deviceorientation', onTilt);
      }
      pollGamepad();

      st.tickTimer = setInterval(() => {
        if (st.phase !== 'playing') return;
        const leftMs = Math.max(0, st.deadline - Date.now());
        const sec = Math.ceil(leftMs / 1000);
        const fill = overlay.querySelector('#chProgressFill');
        if (fill) fill.style.width = `${Math.max(0, (leftMs / (prefs.duration * 1000)) * 100)}%`;
        if (sec !== st.secondsLeft) {
          st.secondsLeft = sec;
          const timerEl = overlay.querySelector('#chHudTimer');
          if (timerEl) timerEl.textContent = `${sec}초`;
          overlay.classList.toggle('fx-urgent', sec > 0 && sec <= 10);
          if (sec > 0 && sec <= 10) sfx.tick();
          if (sec <= 0) finishRound();
        }
      }, 100);
    }

    function onTilt(e) {
      if (st.phase !== 'playing') return;
      const beta = Number(e.beta);
      const gamma = Number(e.gamma);
      // Forehead landscape/portrait tilt detection
      const tiltVal = Math.abs(gamma) > 25 ? gamma : beta;
      if (!Number.isFinite(tiltVal)) return;
      if (!st.tiltLock) {
        if (beta > 55 && beta < 125) {
          // Neutral upright on forehead
          return;
        }
        if (beta <= 42 || (gamma < -48 && gamma > -85)) {
          st.tiltLock = true;
          answerCurrent('correct');
        } else if (beta >= 135 || (gamma > 48 && gamma < 85)) {
          st.tiltLock = true;
          answerCurrent('pass');
        }
      } else if (beta > 60 && beta < 118 && Math.abs(gamma) < 30) {
        st.tiltLock = false;
      }
    }

    function pollGamepad() {
      if (st.phase !== 'playing' || st.destroyed) return;
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      const pad = pads && pads[0];
      if (pad && pad.buttons) {
        const pressed = pad.buttons.map(b => Boolean(b?.pressed));
        const justPressed = idx => pressed[idx] && !st.lastPadButtons[idx];
        if (justPressed(0) || justPressed(15)) answerCurrent('correct');
        else if (justPressed(1) || justPressed(14)) answerCurrent('pass');
        st.lastPadButtons = pressed;
      }
      st.gamepadRaf = requestAnimationFrame(pollGamepad);
    }

    function onKeyDown(e) {
      if (st.destroyed) return;
      if (st.phase === 'countdown' && e.code === 'Escape') { e.preventDefault(); renderSetup(); return; }
      if (st.phase === 'ready' && e.code === 'Escape') { e.preventDefault(); renderSetup(); return; }
      if (st.phase !== 'playing') return;
      if (['Space', 'Enter', 'ArrowRight', 'PageDown'].includes(e.code)) {
        e.preventDefault();
        answerCurrent('correct');
      } else if (['KeyX', 'ArrowLeft', 'PageUp'].includes(e.code)) {
        e.preventDefault();
        answerCurrent('pass');
      } else if (e.code === 'Escape') {
        e.preventDefault();
        finishRound();
      }
    }
    document.addEventListener('keydown', onKeyDown);

    /* ----- 결과 화면 ----- */
    function rankTitle(count) {
      if (count >= 20) return '👑 전설의 표현왕';
      if (count >= 12) return '🔥 환상의 팀워크';
      if (count >= 6) return '⭐ 몸짓 에이스';
      return '👏 도전 완료!';
    }

    function finishRound() {
      clearTimers();
      commitRoundHistory();
      st.phase = 'result';
      sfx.finish();
      const overlay = ensureStageOverlay();
      overlay.classList.remove('fx-correct', 'fx-pass', 'fx-urgent');

      const correctHtml = st.correctWords.length
        ? st.correctWords.map(w => `<span class="ch-chip-correct">${esc(w)}</span>`).join('')
        : '<span class="ch-result-empty">없어요</span>';
      const passHtml = st.passedWords.length
        ? st.passedWords.map(w => `<span class="ch-chip-pass">${esc(w)}</span>`).join('')
        : '<span class="ch-result-empty">없어요</span>';

      overlay.innerHTML = `
        <div class="ch-particles" id="chResultParticles" aria-hidden="true"></div>
        <div class="ch-result-view">
          <div class="ch-result-inner">
            <div class="ch-result-hero">
              <h2>🎉 ${st.correctWords.length}개 맞췄어요!</h2>
              <span class="ch-result-rank">${rankTitle(st.correctWords.length)}${st.bestStreak >= 3 ? ` · 최대 ${st.bestStreak}연속` : ''}</span>
            </div>

            <section class="ch-result-section">
              <h3>✅ 정답 (${st.correctWords.length})</h3>
              <div class="ch-result-chips">${correctHtml}</div>
            </section>

            <section class="ch-result-section">
              <h3>⏭ 패스 (${st.passedWords.length})</h3>
              <div class="ch-result-chips">${passHtml}</div>
            </section>

            <div class="ch-result-actions">
              <button type="button" class="ch-result-again" data-ch-again>한 번 더</button>
              <button type="button" class="ch-result-back" data-ch-back>설정으로</button>
            </div>
          </div>
        </div>
      `;

      spawnParticles(overlay.querySelector('#chResultParticles'), 'correct');
      overlay.querySelector('[data-ch-again]')?.addEventListener('click', openStageReady);
      overlay.querySelector('[data-ch-back]')?.addEventListener('click', renderSetup);
    }

    renderSetup();

    return () => {
      st.destroyed = true;
      clearTimers();
      removeOverlay();
      removeModal();
      document.removeEventListener('keydown', onKeyDown);
    };
  }

  global.DojangCharades = { mount, DEFAULT_TOPICS, RECIPES };
})(window);
