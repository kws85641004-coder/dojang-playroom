/* 아이퍼스트 플레이룸 — 금요일 「몸으로 말해요」 게임 모듈 */
(function (global) {
  'use strict';

  const STORAGE_TOPICS_KEY = 'ifirst_charades_topics_v1';
  const STORAGE_PREFS_KEY = 'ifirst_charades_prefs_v1';
  const STORAGE_RECENT_KEY = 'ifirst_charades_recent_v1';
  const NO_REPEAT_ROUNDS = 3;

  const DEFAULT_TOPICS = [
    {
      id: 'taekwondo', name: '태권도', icon: '🥋', builtin: true,
      words: [
        '앞차기', '돌려차기', '옆차기', '뒤차기', '내려차기', '송판 격파', '품새', '겨루기',
        '기합', '차렷 경례', '도복 입기', '띠 묶기', '줄넘기', '팔굽혀펴기', '윗몸일으키기',
        '앞구르기', '호구 쓰기', '사범님', '관장님', '승급심사', '1등 시상식', '발차기 미트',
        '기본자세', '준비자세', '주먹 지르기', '아래막기', '몸통막기', '얼굴막기', '손날막기', '앞굽이', '뒷굽이', '주춤서기', '학다리서기', '한발서기', '무릎 올리기', '발차기 연습', '미트 차기', '미트 잡기', '발차기 피하기', '옆으로 피하기', '뒤로 물러서기', '앞으로 나아가기', '몸통 지르기', '손날 공격', '손날 목치기', '팔굽 돌려막기', '손목 잡기', '손목 빼기', '낙법', '옆차기 연속하기', '앞차기 연속하기', '돌려차기 연습', '발등 차기', '발바닥 밀기', '뛰어 앞차기', '뛰어 돌려차기', '두 발 모아 뛰기', '무릎 꿇고 앉기', '바른 자세로 서기', '허리 숙여 인사하기', '국기에 경례하기', '도장에 들어가기', '도복 정리하기', '띠 색깔 말하기', '띠 매듭 고치기', '보호대 착용하기', '팔 보호대 차기', '발 보호대 차기', '헤드기어 쓰기', '호구 끈 묶기', '겨루기 준비하기', '겨루기 시작하기', '겨루기 멈추기', '점수판 보기', '심판에게 인사하기', '상대와 인사하기', '품새 시작하기', '품새 끝내기', '품새 동작 따라하기', '거울 보고 자세 잡기', '사범님 구령 듣기', '구령에 맞춰 움직이기', '기합 넣고 지르기', '기합 넣고 차기', '무릎 굽혀 앉기', '다리 찢기', '발목 돌리기', '어깨 풀기', '손목 풀기', '목 돌리기', '허리 돌리기', '준비운동 달리기', '제자리 뛰기', '팔 벌려 뛰기', '버피 운동', '플랭크 버티기', '벽에 기대 앉기', '한발로 버티기', '발차기 높이 재기', '발차기 목표 맞히기', '격파 자세 잡기', '격파판 들기', '격파판 차기', '격파 성공하기', '물 마시고 쉬기', '수건으로 땀 닦기', '신발 벗고 도장 들어가기', '줄 맞춰 서기', '차렷 자세 유지하기', '경례하고 돌아서기', '승급심사 기다리기', '심사위원께 인사하기', '띠 승급하기', '새 띠 자랑하기', '메달 받기', '트로피 들기', '단체 사진 찍기', '친구와 겨루기 연습', '발차기 횟수 세기', '구령하며 운동하기', '매트 위에서 구르기', '공중 발차기'
      ]
    },
    {
      id: 'animals', name: '동물', icon: '🐯', builtin: true,
      words: [
        '호랑이', '사자', '코끼리', '기린', '원숭이', '펭귄', '캥거루', '개구리',
        '토끼', '거북이', '악어', '뱀', '고릴라', '곰', '강아지', '고양이',
        '닭', '오리', '독수리', '돌고래', '상어', '문어', '꽃게', '타조',
        '얼룩말', '코뿔소', '하마', '낙타', '여우', '늑대', '다람쥐', '고슴도치', '너구리', '판다', '북극곰', '사슴', '순록', '염소', '양', '돼지', '소', '말', '당나귀', '고라니', '두더지', '박쥐', '고래', '범고래', '바다표범', '물개', '해달', '바다사자', '해마', '가오리', '복어', '금붕어', '잉어', '메기', '참치', '연어', '멸치', '새우', '가재', '랍스터', '오징어', '해파리', '불가사리', '조개', '달팽이', '지렁이', '나비', '벌', '무당벌레', '잠자리', '메뚜기', '귀뚜라미', '개미', '거미', '애벌레', '반딧불이', '꿀벌', '장수풍뎅이', '사슴벌레', '매미', '모기', '파리', '참새', '비둘기', '까치', '까마귀', '부엉이', '올빼미', '앵무새', '공작', '백조', '거위', '두루미', '플라밍고', '갈매기', '펠리컨', '딱따구리', '벌새', '공룡', '티라노사우루스', '트리케라톱스', '브라키오사우루스', '익룡', '매머드', '아기 사자', '새끼 고양이', '아기 오리', '병아리', '강아지 산책', '고양이 세수', '코끼리 코 흔들기', '원숭이 바나나 먹기', '토끼 깡충깡충', '개 꼬리 흔들기', '새 날갯짓', '물고기 헤엄치기', '뱀 기어가기', '곰 겨울잠'
      ]
    },
    {
      id: 'sports', name: '운동·놀이', icon: '🏃', builtin: true,
      words: [
        '축구', '농구', '야구', '수영', '배드민턴', '볼링', '탁구', '줄다리기',
        '피구', '술래잡기', '무궁화 꽃이 피었습니다', '제기차기', '팽이치기', '스키',
        '스케이트', '양궁', '복싱', '씨름', '역도', '골프', '턱걸이', '달리기 경주',
        '배구', '테니스', '탁구 서브', '배드민턴 스매시', '야구 홈런', '야구 투구', '야구 타격', '축구 골 넣기', '축구 드리블', '축구 골키퍼', '농구 슛', '농구 드리블', '자유투 던지기', '수영 자유형', '수영 배영', '평영', '다이빙', '물장구치기', '달리기 출발', '마라톤 달리기', '계주 바통 전달', '허들 넘기', '높이뛰기', '멀리뛰기', '제자리멀리뛰기', '줄넘기 이단뛰기', '훌라후프 돌리기', '공 튀기기', '공 던지기', '공 받기', '공 굴리기', '공 차기', '피구 공 피하기', '피구 공 던지기', '줄다리기 당기기', '씨름 샅바 잡기', '씨름 뒤집기', '태권도 겨루기', '복싱 펀치', '권투 글러브 끼기', '유도 업어치기', '레슬링 경기', '체조 평균대', '기계체조 철봉', '물구나무서기', '옆돌기', '텀블링', '요가 나무 자세', '스트레칭하기', '팔굽혀펴기 대결', '윗몸일으키기 대결', '턱걸이하기', '스쿼트하기', '역기 들기', '아령 들기', '골프공 치기', '골프 퍼팅', '볼링공 굴리기', '볼링 스트라이크', '스키 타기', '스노보드 타기', '스케이트 타기', '피겨스케이팅 회전', '아이스하키 스틱 치기', '썰매 타기', '암벽 등반', '줄 타고 오르기', '양궁 활쏘기', '다트 던지기', '당구 큐대 치기', '탁구 랠리', '배드민턴 셔틀콕 치기', '배구 스파이크', '배구 리시브', '농구 리바운드', '야구 도루', '야구 포수', '야구 심판', '축구 심판 휘슬', '골대 앞 수비', '킥보드 타기', '자전거 경주', '스케이트보드 타기', '줄넘기하며 뛰기', '얼음땡', '숨바꼭질', '보물찾기', '공기놀이', '딱지치기', '구슬치기', '비석치기', '고무줄놀이', '사방치기', '술래 정하기', '가위바위보', '풍선 배구', '물풍선 던지기', '눈싸움', '눈사람 만들기', '모래성 쌓기'
      ]
    },
    {
      id: 'food', name: '음식', icon: '🍔', builtin: true,
      words: [
        '라면', '햄버거', '피자', '치킨', '아이스크림', '수박', '떡볶이', '김밥',
        '스파게티', '솜사탕', '옥수수', '바나나', '핫도그', '만두', '짜장면',
        '탕후루', '붕어빵', '팝콘', '뜨거운 국', '레몬 먹기', '콜라 마시기', '김치',
        '김치찌개', '된장찌개', '미역국', '떡국', '갈비', '불고기', '삼겹살', '비빔밥', '볶음밥', '주먹밥', '유부초밥', '초밥', '우동', '냉면', '칼국수', '수제비', '짬뽕', '짜장밥', '돈가스', '생선구이', '계란말이', '달걀프라이', '삶은 달걀', '계란찜', '감자튀김', '감자전', '고구마', '군고구마', '호떡', '붕어빵 먹기', '호빵', '찐빵', '떡', '송편', '꿀떡', '인절미', '약과', '케이크', '생일 케이크 촛불 끄기', '도넛', '쿠키', '와플', '팬케이크', '토스트', '샌드위치', '핫케이크 뒤집기', '빵 굽기', '잼 바른 빵', '우유 마시기', '주스 마시기', '물 마시기', '요구르트 먹기', '딸기', '사과', '포도', '귤', '오렌지', '복숭아', '배', '감', '참외', '멜론', '딸기 씻기', '사과 깎기', '바나나 껍질 벗기기', '포도 따기', '귤 까먹기', '딸기 케이크', '과일 샐러드', '샐러드 먹기', '당근 씹기', '브로콜리 먹기', '오이 먹기', '옥수수 뜯어먹기', '팥빙수', '빙수 먹기', '아이스크림 핥기', '아이스크림 떨어뜨리기', '초콜릿', '사탕 먹기', '막대사탕', '젤리', '마시멜로', '과자 봉지 열기', '과자 먹기', '컵라면 먹기', '국수 후루룩 먹기', '뜨거운 음식 식히기', '매운 음식 먹기', '신 음식 먹고 찡그리기', '맛있는 음식 냄새 맡기', '배불러서 배 두드리기', '요리 재료 썰기', '반죽 주무르기', '냄비 젓기', '프라이팬 뒤집기', '밥 짓기', '밥 먹기', '숟가락으로 떠먹기', '젓가락질하기', '식탁 차리기'
      ]
    },
    {
      id: 'jobs', name: '직업', icon: '🚒', builtin: true,
      words: [
        '소방관', '경찰관', '의사', '요리사', '선생님', '태권도 사범님', '파일럿', '우주비행사',
        '가수', '마술사', '사진작가', '미용사', '축구선수', '배달원', '버스 기사',
        '치과의사', '화가', '지휘자', '농부', '로봇 과학자',
        '소방차 운전사', '구급대원', '구조대원', '간호사', '수의사', '약사', '치과위생사', '요양보호사', '교장선생님', '유치원 선생님', '체육 선생님', '태권도 코치', '경찰 형사', '교통경찰', '우체부', '택배 기사', '택시 기사', '기차 기관사', '지하철 기관사', '비행기 승무원', '선장', '어부', '잠수부', '정원사', '원예사', '과학자', '우주인', '발명가', '컴퓨터 프로그래머', '만화가', '웹툰 작가', '작가', '기자', '아나운서', '배우', '영화감독', '카메라 감독', '모델', '무용수', '발레리나', '음악가', '피아니스트', '기타리스트', '드러머', '작곡가', '마술 공연자', '광대', '인형극 배우', '요리사 모자 쓰기', '제빵사', '제과사', '바리스타', '식당 종업원', '빵집 주인', '꽃집 주인', '옷 디자이너', '재봉사', '미술가', '조각가', '건축가', '목수', '전기 기사', '배관공', '정비사', '자동차 수리공', '운전기사', '청소원', '환경미화원', '우편배달부', '사서', '도서관 사서', '판사', '변호사', '소방안전교육사', '운동선수', '축구 감독', '야구 선수', '농구 선수', '수영 선수', '체조 선수', '심판', '사진사', '여행 안내원', '박물관 안내원', '고고학자', '탐험가', '등산 안내자', '농장 일꾼', '목장 주인', '동물 조련사', '동물원 사육사', '양봉가', '제빵하기', '머리 자르는 미용사', '손님 머리 감겨 주기', '화분에 물 주는 정원사', '환자 진찰하는 의사', '주사 놓는 간호사'
      ]
    },
    {
      id: 'characters', name: '만화·캐릭터', icon: '🎬', builtin: true,
      words: [
        '해리포터', '뽀로로', '캐치 티니핑', '아기상어', '마리오', '둘리', '스파이더맨',
        '쿵푸팬더', '로빈', '헐크', '미키마우스', '타노스', '도라에몽', '피카츄',
        '펭수', '아이언맨', '엘사', '짱구', '배트맨', '미니언즈', '피노키오', '쿠로미',
        '용감한 기사', '공주', '왕자', '왕', '여왕', '마녀', '마법사', '요정', '해적', '탐정', '비밀요원', '우주 탐험가', '로봇 영웅', '괴물 친구', '용', '유니콘', '인어', '슈퍼히어로', '망토 영웅', '가면 영웅', '만화 주인공', '동화 속 주인공', '동화 속 늑대', '빨간 모자', '신데렐라', '백설공주', '잠자는 숲속의 공주', '피터팬', '후크 선장', '알라딘', '지니', '정글의 왕', '정글 탐험가', '피노키오의 제페토 할아버지', '장화 신은 고양이', '개구리 왕자', '엄지공주', '헨젤과 그레텔', '흥부', '놀부', '혹부리 영감', '도깨비', '산신령', '선녀', '방귀쟁이 며느리', '아기 돼지 삼형제', '양치기 소년', '토끼와 거북이의 토끼', '토끼와 거북이의 거북이', '이상한 나라의 모험가', '우주복 입은 어린이', '용감한 소방 영웅', '친절한 간호사 캐릭터', '말하는 강아지', '춤추는 고양이', '노래하는 곰', '장난꾸러기 원숭이', '꼬마 공룡', '아기 용', '눈사람 친구', '장난감 병정', '종이 인형', '태권도 영웅', '마법의 망토', '투명 망토를 쓴 사람', '하늘을 나는 영웅', '거미줄 쏘는 영웅', '방패 든 영웅', '망치 든 영웅', '번개 영웅', '얼음 마법사', '불꽃 마법사', '바다 왕자', '숲속 요정', '달나라 토끼', '별나라 여행자', '시간 여행자', '보물 찾는 해적', '괴물 흉내 내는 아이', '로봇 춤추기', '마법 주문 외우기', '공주 무도회', '왕의 행차', '탐정 돋보기 보기', '해적 보물 지도 보기', '기사 칼싸움', '요정 날갯짓', '용의 불 뿜기', '유니콘 달리기', '인어 헤엄치기', '마녀 빗자루 타기', '마법사 지팡이 흔들기', '왕관 쓰는 여왕', '슈퍼히어로 착지'
      ]
    },
    {
      id: 'daily', name: '일상 동작', icon: '🏠', builtin: true,
      words: [
        '라면 끓이기', '졸기', '버스 타기', '거울 보기', '자전거 타기', '청소기 돌리기',
        '문 열기', '머리 감기', '재채기', '설거지', '게임하기', '하품',
        '양치질', '샤워하기', '우산 쓰기', '사진 찍기', '전화 받기', '신발 끈 묶기',
        '모기 잡기', '엘리베이터 타기', '책 읽기', '배 아플 때',
        '세수하기', '이 닦기', '머리 빗기', '옷 입기', '양말 신기', '신발 신기', '모자 쓰기', '가방 메기', '학교 가기', '교실에 앉기', '손 들고 발표하기', '칠판에 쓰기', '숙제하기', '책가방 정리하기', '연필 깎기', '그림 그리기', '색칠하기', '종이 접기', '가위로 오리기', '블록 쌓기', '장난감 정리하기', '침대 정리하기', '이불 덮고 자기', '알람 듣고 일어나기', '기지개 켜기', '밥상 차리기', '밥 먹기', '물 따르기', '컵 들고 마시기', '과일 씻기', '요리 돕기', '설거지 헹구기', '빨래 개기', '양말 짝 찾기', '옷걸이에 옷 걸기', '바닥 쓸기', '걸레질하기', '먼지 털기', '쓰레기 버리기', '창문 닦기', '화분에 물 주기', '강아지 밥 주기', '고양이 쓰다듬기', '산책하기', '공원에서 뛰놀기', '그네 타기', '미끄럼틀 타기', '시소 타기', '친구와 손 흔들기', '친구와 악수하기', '친구와 하이파이브', '선물 포장하기', '생일 축하 노래 부르기', '촛불 끄기', '풍선 불기', '풍선 터뜨리기', '전화 걸기', '영상 통화하기', '문자 보내기', '사진 포즈 잡기', '셀카 찍기', '리모컨 찾기', '텔레비전 보기', '음악 듣기', '춤추기', '노래 부르기', '피아노 치기', '기타 연주하기', '게임 조작하기', '퍼즐 맞추기', '카드 섞기', '주사위 던지기', '숨바꼭질하기', '문 두드리기', '초인종 누르기', '열쇠로 문 열기', '신호등 기다리기', '횡단보도 건너기', '버스 손잡이 잡기', '안전벨트 매기', '자전거 헬멧 쓰기', '비 오는 날 장화 신기', '우산 접기', '눈길 걷기', '추워서 떨기', '더워서 부채질하기', '손 씻기', '손 소독하기', '손톱 깎기', '기침 가리기', '체온 재기', '반창고 붙이기', '약 먹기', '안경 쓰기', '모기 물린 곳 긁기', '재채기 참기', '코 풀기', '눈 비비기', '잠꼬대하기', '꿈꾸며 웃기', '바닥에 떨어진 물건 줍기', '무거운 상자 들기', '의자에 앉기', '의자에서 일어나기'
      ]
    }
  ];

  const RECIPES = [
    {
      name: '🔥 인기 만화 + 일상 꿀잼 조합',
      desc: '만화·캐릭터 + 일상 동작 (60초 · 아이들이 가장 신나해요)',
      topics: ['characters', 'daily'],
      duration: 60
    },
    {
      name: '🥋 태권도장 스페셜',
      desc: '태권도 + 운동·놀이 + 일상 동작 (60초)',
      topics: ['taekwondo', 'sports', 'daily'],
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
      const Ctx = global.AudioContext || global.webkitAudioContext;
      if (!Ctx) return null;
      if (!sfxCtx || sfxCtx.state === 'closed') sfxCtx = new Ctx();
      if (sfxCtx.state === 'suspended') sfxCtx.resume().catch(() => {});
      return sfxCtx;
    } catch (_) {
      return null;
    }
  }

  function isSoundEnabled() {
    const btn = document.getElementById('soundToggle');
    return !btn || btn.getAttribute('aria-pressed') !== 'false';
  }

  function effectGainScale() {
    const slider = document.getElementById('effectVolumeInput');
    const pct = slider ? Number(slider.value) : 100;
    const clamped = Number.isFinite(pct) ? Math.max(0, Math.min(300, pct)) : 100;
    return Math.min(1.4, (clamped / 100) * 0.45);
  }

  function playTone(freq, startOffset, duration, type = 'triangle', peak = 0.5, slideTo = null) {
    if (!isSoundEnabled()) return;
    const ctx = getAudioCtx();
    const scale = effectGainScale();
    if (!ctx || scale <= 0) return;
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
      const pool = selectedWordPool();
      const poolCount = pool.length;
      const excluded = excludedWordSet();
      const excludedInPool = pool.filter(item => excluded.has(item.word)).length;
      const totalExcluded = excluded.size;

      root.innerHTML = `
        <div class="ch-setup-wrap">
          <div class="ch-setup-title">
            <span aria-hidden="true">🎭</span>
            <h2>몸으로 말해요</h2>
          </div>

          <section class="ch-card">
            <h3 class="ch-card-label">어떻게 할까요?</h3>
            <div class="ch-mode-grid">
              <button type="button" class="ch-mode-btn" data-ch-mode="screen" aria-pressed="${prefs.mode === 'screen'}">
                <strong>📺 큰 화면 모드</strong>
                <p>맞추는 친구들은 화면을 등지고, 한 명이 멀리서 몸으로 설명해요. 진행자가 넘겨요.</p>
              </button>
              <button type="button" class="ch-mode-btn" data-ch-mode="phone" aria-pressed="${prefs.mode === 'phone'}">
                <strong>📱 폰 머리 모드</strong>
                <p>폰을 이마에 대고 친구들이 몸으로 설명해요. 폰을 아래로 숙이면 정답, 위로 올리면 패스.</p>
              </button>
            </div>
          </section>

          <section class="ch-card">
            <h3 class="ch-card-label">
              <span>주제 (여러 개 골라요)</span>
              <small>${prefs.selected.length}개 주제 · 새 문제 ${Math.max(0, poolCount - excludedInPool)}/${poolCount}개${totalExcluded ? ` (최근 3판 제외 ${totalExcluded}개)` : ''}</small>
            </h3>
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
            <p class="ch-topic-hint">주제를 길게 누르면 바로 수정 팝업이 열려요. 나온 문제는 3판 동안 중복 출제되지 않아요 (리셋 버튼으로 초기화).</p>
          </section>

          <section class="ch-card">
            <h3 class="ch-card-label">한 판 시간</h3>
            <div class="ch-time-row">
              ${[30, 60, 90, 120].map(sec => `
                <button type="button" class="ch-time-btn" data-ch-duration="${sec}" aria-pressed="${prefs.duration === sec}">${sec}초</button>
              `).join('')}
            </div>
          </section>

          <button type="button" class="ch-start-btn" data-ch-action="start" ${poolCount === 0 ? 'disabled' : ''}>시작하기</button>
          <p class="ch-key-hint">큰 화면 모드 조작: <b>Space / Enter / → = 정답</b>, <b>X / ← = 못 맞춤(패스)</b> (발표용 리모컨·게임 패드도 돼요)</p>
        </div>
      `;

      bindSetupEvents();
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
      root.querySelector('[data-ch-action="start"]')?.addEventListener('click', () => beginCountdown());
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
        wordEl.className = `ch-big-word${card.word.length >= 7 ? ' is-long' : ''}`;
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
      if (st.destroyed || st.phase !== 'playing') return;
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
      overlay.querySelector('[data-ch-again]')?.addEventListener('click', beginCountdown);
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
