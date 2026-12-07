/* Monday coach play library. Load monday-activities.css alongside this script.
 * mount(host, { onTimer }) => idempotent cleanup function.
 * onTimer receives { work: seconds, rest: seconds, rounds: integer,
 *                   title: string, exercises: string[] }.
 * This component never starts a clock; the parent's interval tab owns timing.
 * No persistence, audio, network calls, or automatically advancing missions.
 */
(function (global) {
  'use strict';

  const freeze = value => {
    if (value && typeof value === 'object' && !Object.isFrozen(value)) {
      Object.values(value).forEach(freeze);
      Object.freeze(value);
    }
    return value;
  };
  const CATEGORIES = freeze([
    { id: 'running', label: '달리기', icon: 'arrow', color: '#b4a0ff', note: '신호를 듣고, 내 속도로' },
    { id: 'rope', label: '줄넘기', icon: 'timer', color: '#ffc971', note: '낮은 점프와 리듬 놀이' },
    { id: 'gym', label: '체조', icon: 'tools', color: '#79ddbb', note: '매트 위에서 균형과 표현' },
    { id: 'shuttle', label: '셔틀런', icon: 'chevron', color: '#85c6ff', note: '짧은 왕복, 재미있는 임무' },
    { id: 'strength', label: '맨몸·근력', icon: 'tools', color: '#ff9da9', note: '작은 힘으로 함께 해결' },
    { id: 'flexibility', label: '유연성', icon: 'expand', color: '#d4eb83', note: '따뜻하게 풀고, 편안하게' }
  ]);

  const GAMES = freeze([
    {
      id: 'running-traffic-town', category: 'running', title: '신호등 마을',
      effect: '걷기·가벼운 달리기를 신호에 맞춰 바꾸며 주의력과 속도 조절을 익혀요.',
      mission: '초록엔 가볍게 이동! 노랑엔 걷고, 빨강엔 천천히 멈춰요.',
      equipment: '색 카드 3장 또는 사범님 목소리, 낮은 콘',
      setup: '콘으로 넓은 일방통행 길을 만들어요. 서로 팔이 닿지 않는 간격으로 출발해요.',
      rules: ['초록·노랑·빨강 신호를 보고 내 속도로 움직여요.', '앞 친구를 추월하거나 밀지 않아요. 갑자기 멈추지 말고 속도를 줄여요.', '신호를 놓쳐도 탈락 없이 다시 참여해요.'],
      easier: '모든 신호에서 걷기만 해도 좋아요. 제자리 발걸음으로 참여할 수도 있어요.',
      safety: '천천히 걷기로 몸을 풀고 시작해요. 충돌 없는 넓은 길에서 진행해요.',
      steps: ['초록 신호! 앞을 보며 가볍게 이동해요.', '노랑 신호! 걸으며 친구와 간격을 확인해요.', '빨강 신호! 속도를 줄여 멈추고, 옆 친구에게 손을 흔들어요.'],
      interval: { work: 25, rest: 25, rounds: 3 }
    },
    {
      id: 'running-post-office', category: 'running', title: '동물 우체국',
      effect: '동물 그림에 맞는 우편물을 옮기며 공간 찾기와 이동 협응을 연습해요.',
      mission: '동물 편지를 찾아 알맞은 우체통에 한 장씩 배달해요!',
      equipment: '동물 그림 카드, 같은 그림을 붙인 바구니 3개, 콘',
      setup: '동물 바구니를 서로 떨어뜨려 두고, 배달 길과 걸어서 돌아오는 길을 나눠요.',
      rules: ['시작점에서 카드 한 장을 골라 같은 동물 바구니로 이동해요.', '가볍게 달리거나 걸어요. 편지는 던지지 않고 넣어요.', '다 같이 배달을 완성해요. 먼저 끝내기 경쟁은 하지 않아요.'],
      easier: '가까운 바구니 하나만 사용하거나 사범님과 함께 걸어서 배달해요.',
      safety: '출발 인원을 조절하고 바구니 근처에서는 걸어요. 돌아오는 길과 배달 길을 겹치지 않아요.',
      steps: ['편지 한 장을 골라요. 어떤 동물에게 가는 편지일까요?', '같은 그림 우체통으로 가볍게 이동해 편지를 넣어요.', '걸어서 돌아오고, 아직 편지가 필요한 동물을 함께 찾아요.'],
      interval: { work: 30, rest: 30, rounds: 3 }
    },
    {
      id: 'running-guide-train', category: 'running', title: '길잡이 기차',
      effect: '길잡이를 따라 간격을 유지하며 이동 리듬과 협동을 익혀요.',
      mission: '손을 잡지 않는 기차! 앞 친구와 간격을 지키며 역을 찾아요.',
      equipment: '역 이름 카드 3장, 콘',
      setup: '넓은 곡선 길에 역을 표시해요. 3~4명씩 손을 잡지 않고 충분히 떨어져 서요.',
      rules: ['길잡이는 편하게 걷거나 가볍게 달려요. 뒤 친구의 속도를 살펴요.', '역에 오면 모두 걷기로 바꾸고 역 이름을 함께 말해요.', '한 번 돌아오면 길잡이를 바꿔요. 뒤처진 친구를 기다려요.'],
      easier: '걷기 기차로 바꾸거나 사범님이 길잡이를 맡아요. 짧은 길만 사용해요.',
      safety: '몸이나 옷을 붙잡지 않아요. 급회전·추월 없이 넓은 길을 이용해요.',
      steps: ['기차 출발! 손은 자유롭게, 앞 친구와 간격을 유지해요.', '역에 도착! 걸으며 역 이름을 함께 말해요.', '모두 돌아오면 잠깐 쉬고 새 길잡이를 정해요.'],
      interval: { work: 30, rest: 30, rounds: 3 }
    },
    {
      id: 'rope-rhythm-code', category: 'rope', title: '리듬 암호 줄넘기',
      effect: '짧은 리듬을 기억하고 낮게 뛰거나 발걸음으로 표현하며 협응을 익혀요.',
      mission: '“톡·톡·쉼” 암호를 듣고, 내 줄로 낮게 따라 해요!',
      equipment: '개인 줄넘기 또는 줄 없는 개인 자리 표시',
      setup: '줄이 서로 닿지 않는 개인 구역을 마련해요. 먼저 줄 없이 리듬을 연습해요.',
      rules: ['사범님이 박수로 짧은 암호를 알려줘요.', '한 번 넘고 쉬거나 낮은 점프로 리듬을 표현해요. 걸려도 바로 쉬고 다시 해요.', '연속 횟수 경쟁 없이 친구의 리듬을 응원해요.'],
      easier: '줄 없이 발뒤꿈치 들기나 제자리 발걸음으로 암호를 표현해요.',
      safety: '줄 길이와 개인 공간을 확인해요. 높이 뛰지 않고 피곤하면 바로 쉬어요.',
      steps: ['줄을 내려놓고 “톡·톡·쉼” 박수를 함께 쳐요.', '줄로 한 번씩 낮게 넘거나, 줄 없이 발걸음으로 암호를 표현해요.', '새 암호 “톡·쉼·톡”을 듣고 천천히 따라 해요.'],
      interval: { work: 20, rest: 30, rounds: 3 }
    },
    {
      id: 'rope-river-stones', category: 'rope', title: '줄 강 징검다리',
      effect: '바닥 줄의 간격을 살피고 한 걸음씩 건너며 발 위치 조절을 연습해요.',
      mission: '바닥에 놓인 줄 강을 한 걸음씩 건너 안전한 섬에 도착해요!',
      equipment: '줄넘기 3개, 미끄러지지 않는 바닥 표시',
      setup: '줄을 곧게 바닥에 놓고 넓은 징검다리 길을 만들어요. 손잡이는 길 밖으로 빼요.',
      rules: ['줄은 움직이지 않아요. 한 명씩 앞을 보며 줄 사이를 걸어요.', '줄을 밟지 않도록 작은 보폭으로 건너요. 점프는 선택이에요.', '마지막 섬에서 돌아보며 다음 친구에게 길을 알려줘요.'],
      easier: '줄 한 개만 넘어 걷거나 줄 없는 표시 길을 따라가요.',
      safety: '줄을 잡아당기거나 높이 들지 않아요. 사범님이 걸림 위험과 바닥 상태를 확인해요.',
      steps: ['첫 번째 강! 줄 위치를 보고 한 걸음씩 건너요.', '두 번째 강! 안전한 섬에서 잠깐 멈추고 다음 자리를 찾아요.', '마지막 섬 도착! 걸어서 길 밖으로 나와 친구를 응원해요.'],
      interval: { work: 25, rest: 25, rounds: 3 }
    },
    {
      id: 'rope-stop-sculpture', category: 'rope', title: '줄넘기 조각상',
      effect: '짧은 줄넘기와 정지 표현을 번갈아 하며 리듬 전환과 자기 조절을 익혀요.',
      mission: '작게 넘고, “조각상!” 신호엔 줄을 놓고 재미있는 포즈!',
      equipment: '개인 줄넘기, 동물·모양 카드',
      setup: '넉넉한 개인 구역을 정해요. 줄을 내려놓을 자리를 구역 한쪽에 표시해요.',
      rules: ['한 번 넘기와 쉬기를 번갈아 해요. 연속 점프는 필요 없어요.', '신호가 들리면 줄을 멈춰 내려놓고 두 발로 안정적인 포즈를 만들어요.', '친구의 포즈를 알아맞혀요. 틀리거나 줄에 걸려도 탈락하지 않아요.'],
      easier: '줄 없이 발걸음을 하다가 두 발로 포즈를 만들어요. 앉아서 팔로 표현해도 좋아요.',
      safety: '줄을 든 채로 포즈를 만들거나 다른 사람에게 다가가지 않아요.',
      steps: ['내 자리에서 한 번 넘고 쉬어요. 낮고 편안하게 움직여요.', '조각상! 줄을 내려놓고 두 발로 “큰 나무”를 표현해요.', '이번엔 “작은 로봇”! 친구의 모양을 보고 함께 웃으며 쉬어요.'],
      interval: { work: 20, rest: 30, rounds: 3 }
    },
    {
      id: 'gym-shape-museum', category: 'gym', title: '매트 모양 박물관',
      effect: '안정적인 몸 모양을 표현하며 신체 인식과 균형을 연습해요.',
      mission: '매트가 전시장이에요. 별·나무·작은 돌을 내 몸으로 표현해요!',
      equipment: '사범님이 확인한 미끄러지지 않는 매트, 모양 카드',
      setup: '매트마다 충분히 떨어진 개인 자리를 정해요. 사범님 감독 아래 낮은 자세만 사용해요.',
      rules: ['두 발로 서거나 편하게 앉아 카드 모양을 표현해요.', '친구와 몸을 맞대거나 서로 올라타지 않아요.', '어려운 자세 없이 내가 만든 모양을 소개해요.'],
      easier: '매트에 편히 앉아 팔만 사용해 표현해요. 균형 유지 시간은 짧게 해요.',
      safety: '매트와 간격을 사범님이 확인해요. 구르기·물구나무·목에 체중 싣기는 하지 않아요.',
      steps: ['별 전시! 두 발을 편하게 두고 팔로 별 모양을 만들어요.', '나무 전시! 두 발은 바닥에, 팔만 편안한 높이로 뻗어요.', '작은 돌 전시! 편하게 앉아 모양을 소개하고 몸을 풀어요.'],
      interval: { work: 20, rest: 25, rounds: 3 }
    },
    {
      id: 'gym-mirror-gallery', category: 'gym', title: '매트 거울 갤러리',
      effect: '짝의 느린 동작을 관찰하고 따라 하며 좌우 협응과 표현력을 익혀요.',
      mission: '친구가 거울 속 주인공! 느린 팔 동작을 똑같이 따라 해요.',
      equipment: '안전한 매트, 짝 자리 표시',
      setup: '사범님이 매트를 점검해요. 짝이 마주 보되 팔이 닿지 않게 떨어져 서거나 앉아요.',
      rules: ['주인공은 팔 올리기·내리기·작은 옆걸음만 천천히 보여줘요.', '거울 친구는 가능한 범위에서 따라 해요. 두 발은 안정적으로 둬요.', '신호에 맞춰 역할을 바꿔요. 더 어려운 동작 경쟁은 하지 않아요.'],
      easier: '둘 다 앉아서 손과 팔만 따라 해요. 사범님 한 명을 모두 따라 해도 좋아요.',
      safety: '사범님 감독 아래 진행해요. 매트에서 뛰거나 구르지 않고 짝을 잡아당기지 않아요.',
      steps: ['첫 주인공! 팔로 느린 파도를 만들고 거울 친구가 따라 해요.', '역할 바꾸기! 이번 주인공은 작은 로봇 팔을 보여줘요.', '둘이 함께 같은 모양을 만들고 편히 쉬어요.'],
      interval: { work: 25, rest: 25, rounds: 3 }
    },
    {
      id: 'gym-island-balance', category: 'gym', title: '매트 섬 탐험',
      effect: '안전한 낮은 이동과 짧은 균형 표현으로 공간 조절을 연습해요.',
      mission: '내 매트 섬에서 바다를 살펴보고, 두 발 등대가 되어 봐요!',
      equipment: '사범님이 확인한 매트, 섬 이름 카드',
      setup: '섬마다 개인 자리를 만들어요. 매트 사이를 뛰어넘지 않고 자기 섬 안에서만 움직여요.',
      rules: ['섬 안에서 짧게 걷고 사범님 신호에 멈춰요.', '두 발로 안정적인 등대 모양을 만들고 바다 쪽을 가리켜요.', '쉬는 신호에는 편하게 앉아요. 오래 버티는 경쟁은 없어요.'],
      easier: '제자리에서 팔로 방향만 가리키거나 앉아서 등대가 되어 봐요.',
      safety: '사범님 감독과 매트 점검이 필요해요. 매트 경계에서 뛰지 않고 한 발 버티기를 강요하지 않아요.',
      steps: ['내 섬 탐험! 매트 안에서 앞을 보고 짧게 걸어요.', '등대 켜기! 두 발로 서서 팔로 바다 방향을 알려줘요.', '섬 휴식! 편하게 앉아 다음 탐험 방향을 함께 골라요.'],
      interval: { work: 20, rest: 25, rounds: 3 }
    },
    {
      id: 'shuttle-color-delivery', category: 'shuttle', title: '색깔 택배 왕복',
      effect: '짧은 왕복 길에서 색을 구별하고 천천히 방향을 바꾸는 습관을 익혀요.',
      mission: '같은 색 택배를 한 개씩 옮겨요. 돌아올 때는 편하게 걸어요!',
      equipment: '색 주머니 또는 카드, 색 바구니, 콘',
      setup: '개인 또는 소그룹별 3~5m 짧은 길을 만들어요. 끝에 넓은 방향 전환 구역을 두어요.',
      rules: ['색 한 개를 골라 맞는 바구니로 걸어가거나 가볍게 이동해요.', '끝에서는 속도를 줄이고 돌아와요. 한 번에 한 개만 옮겨요.', '모두의 색을 채우는 협력 놀이예요. 비프음·속도 증가·탈락은 없어요.'],
      easier: '왕복 길을 1~2m로 줄이고 걷기만 해요. 제자리에서 카드를 분류해도 좋아요.',
      safety: '공식 셔틀런 체력검사가 아니에요. 급정지 없이 넓게 방향을 바꾸고 출발 간격을 지켜요.',
      steps: ['택배 고르기! 바구니와 같은 색을 한 개 골라요.', '배달하기! 앞을 보며 이동하고 바구니 앞에서는 걸어요.', '돌아오기! 천천히 방향을 바꿔 걸어온 뒤 다음 색을 골라요.'],
      interval: { work: 25, rest: 30, rounds: 3 }
    },
    {
      id: 'shuttle-puzzle-route', category: 'shuttle', title: '퍼즐 조각 여행',
      effect: '퍼즐 조각을 모으는 짧은 왕복과 공동 문제 해결로 이동·인지 협응을 익혀요.',
      mission: '반대편에서 퍼즐 한 조각을 가져와 우리 그림을 완성해요!',
      equipment: '큰 그림 퍼즐 4~6조각, 바구니, 콘',
      setup: '그림판과 조각 바구니 사이에 짧은 왕복 길을 만들어요. 출발은 한 명씩 해요.',
      rules: ['조각 한 개를 가져오고 걸어서 돌아와 그림판에 놓아요.', '다음 친구는 아직 필요한 조각을 찾아요. 모두 함께 그림을 맞춰요.', '완성 시간이나 왕복 횟수로 순위를 매기지 않아요.'],
      easier: '바구니를 가까이 놓거나 이동 대신 그림판에서 퍼즐 맞추는 역할을 맡아요.',
      safety: '공식 비프 테스트가 아니에요. 바구니 앞에서 속도를 줄이고 길을 서로 가로막지 않아요.',
      steps: ['그림 살펴보기! 우리에게 필요한 조각을 함께 찾아요.', '조각 여행! 반대편에서 한 조각을 가져와 걸어서 돌아와요.', '함께 맞추기! 그림판에 조각을 놓고 다음 친구에게 힌트를 줘요.'],
      interval: { work: 30, rest: 30, rounds: 3 }
    },
    {
      id: 'shuttle-weather-station', category: 'shuttle', title: '날씨 관측소',
      effect: '짧게 왕복하며 날씨 신호를 기억하고 이동 후 안정적인 멈춤을 연습해요.',
      mission: '관측소에 다녀와 오늘의 날씨를 몸짓으로 알려줘요!',
      equipment: '해·구름·비 그림 카드, 관측소 콘, 출발 표시',
      setup: '짧은 개인 길 끝에 날씨 카드를 둬요. 다른 길과 겹치지 않게 충분한 간격을 확보해요.',
      rules: ['편안한 속도로 관측소에 가서 카드 하나를 확인해요.', '걸어서 돌아와 두 발로 서거나 앉아 날씨를 팔로 표현해요.', '친구들은 날씨를 알아맞혀요. 빠르게 돌아오기 경쟁은 하지 않아요.'],
      easier: '가까운 관측소까지 걷거나 제자리에서 사범님이 보여주는 카드를 표현해요.',
      safety: '공식 셔틀런 검사가 아닌 놀이예요. 끝에서는 걷고 몸을 급하게 돌리지 않아요.',
      steps: ['관측 출발! 편안한 속도로 내 관측소에 다녀와요.', '날씨 기억! 해·구름·비 중 카드 하나를 보고 걸어서 돌아와요.', '기상 방송! 안정적으로 멈춘 뒤 팔로 날씨를 표현해요.'],
      interval: { work: 25, rest: 30, rounds: 3 }
    },
    {
      id: 'strength-robot-battery', category: 'strength', title: '로봇 배터리 충전',
      effect: '얕게 앉았다 서기와 가벼운 팔 움직임으로 기초 근력 조절을 연습해요.',
      mission: '작은 로봇이 되어 천천히 충전하고, 친구에게 에너지 인사를 보내요!',
      equipment: '개인 자리 표시, 충전 색 카드',
      setup: '서로 팔이 닿지 않는 자리에 서요. 사범님이 작은 움직임을 먼저 보여줘요.',
      rules: ['충전 신호에 무릎을 조금만 굽혔다 편하게 서요. 깊이 앉지 않아도 돼요.', '팔로 작은 로봇 동작을 하고 친구에게 에너지 인사를 보내요.', '더 많이·오래 하는 경쟁 없이 짧은 움직임 뒤에 쉬어요.'],
      easier: '무릎을 굽히지 않고 서서 팔만 움직이거나 앉아서 로봇 인사를 해요.',
      safety: '통증 없는 범위만 사용해요. 숨을 참거나 무릎을 깊이 굽히는 동작을 강요하지 않아요.',
      steps: ['충전 준비! 발을 편하게 두고 작은 로봇 팔을 만들어요.', '배터리 충전! 무릎을 조금 굽혔다 펴는 동작을 천천히 3번 해요.', '에너지 나누기! 팔로 친구에게 인사하고 몸을 편하게 풀어요.'],
      interval: { work: 20, rest: 30, rounds: 3 }
    },
    {
      id: 'strength-wall-rocket', category: 'strength', title: '벽 로켓 발사대',
      effect: '가벼운 벽 밀기와 짧은 휴식을 통해 상체 힘 조절과 자세 인식을 익혀요.',
      mission: '튼튼한 벽 발사대에서 가볍게 밀고, 손을 떼어 로켓 인사!',
      equipment: '사범님이 확인한 튼튼하고 장애물 없는 벽, 개인 자리 표시',
      setup: '유리·문·거울이 아닌 안전한 벽을 사용해요. 사범님이 편안한 개인 거리를 정해줘요.',
      rules: ['사범님 시범에 따라 손바닥으로 벽을 가볍게 밀었다 힘을 풀어요.', '짧게 3번만 해 보고 손을 떼어 작은 로켓 인사를 만들어요.', '친구와 밀기 대결을 하지 않고 힘을 세게 주거나 오래 버티지 않아요.'],
      easier: '벽을 밀지 않고 손바닥만 가볍게 대거나 앉아서 로켓 팔 인사를 해요.',
      safety: '벽과 손목 상태를 사범님이 확인해요. 벽으로 뛰어들지 않고 불편하면 즉시 중단해요.',
      steps: ['발사대 확인! 사범님이 정해준 자리에서 손바닥을 벽에 가볍게 대요.', '로켓 준비! 벽을 가볍게 밀었다 풀기를 천천히 3번 해요.', '발사 인사! 손을 떼고 제자리에서 팔로 작은 로켓을 그린 뒤 쉬어요.'],
      interval: { work: 15, rest: 30, rounds: 3 }
    },
    {
      id: 'strength-toy-crane', category: 'strength', title: '장난감 크레인',
      effect: '가벼운 물건을 편한 높이에서 옮기며 팔과 몸통의 안정적인 협응을 연습해요.',
      mission: '내 팔은 작은 크레인! 가벼운 장난감을 색 바구니로 옮겨요.',
      equipment: '아주 가벼운 주머니·스펀지 공, 안정적인 낮은 받침과 바구니',
      setup: '물건과 바구니를 허리를 깊이 숙이지 않아도 되는 편한 높이에 놓아요. 개인 구역을 정해요.',
      rules: ['가벼운 물건 하나를 두 손으로 들고 같은 색 바구니로 천천히 옮겨요.', '발과 몸을 함께 돌려요. 물건을 던지거나 머리 위로 높이 들지 않아요.', '한 번 옮기면 팔을 내려 쉬어요. 전체 물건을 협력해서 정리해요.'],
      easier: '앉아서 같은 높이의 바구니 사이로 옮기거나 사범님이 물건을 건네줘요.',
      safety: '무거운 물건은 쓰지 않아요. 받침을 고정하고 친구의 몸이나 머리 위로 옮기지 않아요.',
      steps: ['크레인 시작! 내 앞의 가벼운 물건 하나를 두 손으로 잡아요.', '색 찾기! 발과 몸을 함께 돌려 같은 색 바구니에 천천히 놓아요.', '작업 휴식! 팔을 편하게 내리고 남은 색을 친구와 확인해요.'],
      interval: { work: 25, rest: 30, rounds: 3 }
    },
    {
      id: 'flexibility-growing-garden', category: 'flexibility', title: '천천히 자라는 정원',
      effect: '부드러운 준비 움직임과 편안한 뻗기로 몸의 긴장을 알아차리고 풀어요.',
      mission: '씨앗에서 나무로! 몸을 먼저 따뜻하게 하고, 편한 만큼만 자라요.',
      equipment: '개인 자리 표시 또는 안전한 매트',
      setup: '간격을 넓히고 편하게 서거나 앉아요. 먼저 느린 발걸음과 작은 팔 움직임으로 몸을 풀어요.',
      rules: ['몸을 따뜻하게 한 뒤 팔을 편한 높이까지만 올려 나무를 표현해요.', '가볍게 좌우를 바라보며 가지를 흔들어요. 반동을 주거나 깊이 숙이지 않아요.', '누가 더 멀리 뻗는지 비교하지 않아요. 편안한 호흡을 계속해요.'],
      easier: '앉아서 손가락 꽃만 만들거나 팔을 낮게 움직여요. 뻗기 대신 편하게 쉬어도 돼요.',
      safety: '몸이 따뜻해진 뒤 진행해요. 통증이 생기기 전 멈추고 친구가 몸을 눌러주지 않아요.',
      steps: ['정원 데우기! 느린 발걸음이나 작은 팔 움직임으로 몸을 풀어요.', '나무 자라기! 숨을 편하게 쉬며 팔을 내 편한 높이까지만 올려요.', '꽃 피우기! 손가락 꽃을 만들고 팔을 내려 편안하게 쉬어요.'],
      interval: { work: 20, rest: 25, rounds: 2 }
    },
    {
      id: 'flexibility-cloud-painter', category: 'flexibility', title: '구름 그림 화가',
      effect: '작고 부드러운 팔의 움직임으로 가동 범위 인식과 호흡 조절을 익혀요.',
      mission: '공중에 작은 구름을 그려요. 내 몸이 편안한 크기면 충분해요!',
      equipment: '구름 모양 카드, 개인 자리 표시',
      setup: '서거나 앉아 개인 공간을 확보해요. 작은 어깨 움직임과 느린 발걸음으로 먼저 몸을 풀어요.',
      rules: ['손끝으로 눈앞에 작은 구름을 천천히 그려요.', '사범님이 바꿔 주는 둥근 구름·긴 구름을 편한 범위에서 표현해요.', '큰 동작 경쟁은 하지 않아요. 호흡을 멈추지 않고 힘을 풀어요.'],
      easier: '팔을 낮게 두고 손목·손가락만으로 그려요. 앉아서 참여할 수 있어요.',
      safety: '어깨나 목을 끝까지 꺾지 않아요. 몸이 따뜻해진 뒤 통증 없는 범위만 움직여요.',
      steps: ['붓 준비! 작은 팔 움직임으로 몸을 따뜻하게 풀어요.', '둥근 구름! 손끝으로 눈앞에 편안한 크기의 원을 천천히 그려요.', '긴 구름! 손을 작게 좌우로 움직인 뒤 팔을 내려 쉬어요.'],
      interval: { work: 20, rest: 25, rounds: 2 }
    },
    {
      id: 'flexibility-butterfly-postcard', category: 'flexibility', title: '나비 엽서 보내기',
      effect: '편안히 앉은 자세에서 가벼운 팔 표현과 이완으로 몸 상태를 살피는 습관을 익혀요.',
      mission: '편하게 앉아 나비 날개를 만들고, 친구에게 부드러운 인사를 보내요.',
      equipment: '사범님이 확인한 매트, 나비 그림 카드',
      setup: '느린 움직임으로 몸을 먼저 풀어요. 다리는 원하는 편안한 자세로 두고 매트에 앉아요.',
      rules: ['팔을 작은 날개처럼 천천히 움직여요. 다리 모양은 자유로워요.', '친구에게 날개 인사를 보낸 뒤 팔과 어깨의 힘을 풀어요.', '무릎을 누르거나 다리를 억지로 벌리지 않아요. 유연성 순위를 매기지 않아요.'],
      easier: '의자나 매트에 편히 앉아 손만 흔들어요. 불편하면 서서 참여해도 좋아요.',
      safety: '친구가 몸을 밀거나 눌러주지 않아요. 준비 움직임 후 통증 없는 범위에서 진행해요.',
      steps: ['나비 준비! 작은 팔 움직임으로 몸을 풀고 편한 자세로 앉아요.', '날개 펼치기! 팔을 편안한 범위에서 천천히 움직여요. 다리는 자유롭게 둬요.', '엽서 보내기! 친구에게 손을 흔들고 어깨 힘을 풀며 편히 쉬어요.'],
      interval: { work: 20, rest: 25, rounds: 2 }
    }
  ]);

  const mounted = new WeakMap();
  let sequence = 0;
  const escape = text => String(text).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const icon = name => `<svg class="mact-icon" aria-hidden="true" focusable="false" viewBox="0 0 24 24"><use href="stage-icons.svg#${name}"></use></svg>`;
  const findGame = id => GAMES.find(game => game.id === id);

  // Uniform category pick, including the current game. Selection never changes.
  function pickGame(category, random = Math.random) {
    const pool = GAMES.filter(game => game.category === category);
    if (!pool.length) return null;
    const value = Number(random());
    const bounded = Number.isFinite(value) ? Math.max(0, Math.min(value, 1 - Number.EPSILON)) : 0;
    return pool[Math.floor(bounded * pool.length)];
  }
  function timerPreset(game) {
    return { ...game.interval, title: game.title, exercises: [game.mission] };
  }

  function mount(host, { onTimer } = {}) {
    if (!host || !host.ownerDocument || typeof host.replaceChildren !== 'function') {
      throw new TypeError('MondayActivities.mount에는 DOM host가 필요합니다.');
    }
    mounted.get(host)?.();
    const doc = host.ownerDocument;
    const view = doc.defaultView || global;
    const uid = `mact-${++sequence}`;
    const root = doc.createElement('section');
    root.className = 'mact-library';
    root.dataset.category = 'running';
    root.setAttribute('aria-labelledby', `${uid}-title`);
    let alive = true;
    let category = 'running';
    let current = null;
    let sending = false;
    let request = 0;
    const progress = new Map();
    const scores = { a: 0, b: 0 };

    root.innerHTML = `
      <header class="mact-header">
        <div><p class="mact-eyebrow">MONDAY / COACH PLAY LIBRARY</p><h2 id="${uid}-title">오늘은 어떤 놀이?</h2>
          <p class="mact-intro">6개 폴더 · 18개 놀이 · 사범님 신호에 맞춰 함께해요</p></div>
        <span class="mact-badge">속도보다 협력</span>
      </header>
      <nav class="mact-folders" aria-label="놀이 카테고리">
        ${CATEGORIES.map(item => `<button type="button" class="mact-folder" data-mact-category="${item.id}" style="--mact-accent:${item.color}" aria-pressed="${item.id === category}" aria-controls="${uid}-games">
          <span class="mact-folder-top">${icon(item.icon)}<span class="mact-count">${GAMES.filter(game => game.category === item.id).length}개 놀이</span></span>
          <span class="mact-folder-name">${item.label}</span><span class="mact-folder-note">${item.note}</span>
          <span class="mact-folder-selection">${item.id === category ? '선택됨' : '폴더 열기'}</span></button>`).join('')}
      </nav>
      <section class="mact-browser" aria-labelledby="${uid}-category">
        <div class="mact-browser-head"><h3 id="${uid}-category" class="mact-category-title"></h3>
          <button type="button" class="mact-button mact-random" data-mact-action="random">${icon('grid')}<span>이 폴더에서 무작위 뽑기</span></button></div>
        <div id="${uid}-games" class="mact-games"></div>
      </section>
      <section class="mact-detail" aria-label="선택한 놀이 진행"></section>
      <details class="mact-score-panel">
        <summary>협력 별점 · 사범님 수동 기록</summary>
        <p>안전한 참여와 배려에 별을 주세요. 속도·횟수·유연성 경쟁 점수가 아니에요.</p>
        <div class="mact-teams">${['a', 'b'].map(team => `<div class="mact-team" data-mact-team="${team}"><strong>${team.toUpperCase()}팀</strong>
          <button type="button" class="mact-button" data-mact-score="${team}" data-mact-delta="-1" aria-label="${team.toUpperCase()}팀 별 하나 빼기">−</button>
          <output class="mact-score" data-mact-score-value="${team}" aria-live="polite" aria-label="${team.toUpperCase()}팀 별점">0</output>
          <button type="button" class="mact-button" data-mact-score="${team}" data-mact-delta="1" aria-label="${team.toUpperCase()}팀 별 하나 더하기">+ 별</button></div>`).join('')}</div>
        <button type="button" class="mact-button mact-score-reset" data-mact-action="reset-scores">두 팀 별점 초기화</button>
      </details>
      <aside class="mact-safety">${icon('tools')}<p><strong>시작 전 안전 약속</strong> 걷기와 작은 움직임으로 몸을 먼저 풀어요. 대화 가능한 편한 속도, 넉넉한 간격, 쉬고 싶을 땐 바로 휴식. 통증·어지러움이 있으면 멈추고 사범님께 알려요. 모든 놀이는 사범님 감독 아래 진행해요.</p></aside>
      <p class="mact-status" role="status" aria-live="polite" aria-atomic="true"></p>`;

    host.replaceChildren(root);
    const $ = selector => root.querySelector(selector);
    const detail = $('.mact-detail');
    const status = text => { if (alive) $('.mact-status').textContent = text; };
    const state = () => progress.get(current.id);

    function renderCategory() {
      const item = CATEGORIES.find(item => item.id === category);
      root.dataset.category = category;
      root.style.setProperty('--mact-accent', item.color);
      root.querySelectorAll('[data-mact-category]').forEach(button => {
        const selected = button.dataset.mactCategory === category;
        button.setAttribute('aria-pressed', String(selected));
        button.querySelector('.mact-folder-selection').textContent = selected ? '선택됨' : '폴더 열기';
      });
      $('.mact-category-title').textContent = `${item.label} · 3개 놀이`;
      $('.mact-random').setAttribute('aria-label', `${item.label} 폴더에서 무작위 놀이 뽑기`);
      $('.mact-games').innerHTML = GAMES.filter(game => game.category === category).map((game, index) => `
        <button type="button" class="mact-game" data-mact-game="${game.id}" aria-pressed="false" aria-controls="${uid}-mission">
          <span class="mact-game-number">PLAY 0${index + 1}</span><span class="mact-game-title">${game.title}</span>
          <span class="mact-game-effect">${game.effect}</span><span class="mact-game-open">놀이 열기 ${icon('arrow')}</span></button>`).join('');
      detail.innerHTML = `<div class="mact-empty" id="${uid}-mission"><h3>놀이 하나를 골라주세요</h3><p>카드를 열면 큰 미션 화면과 준비물·규칙·쉬운 대안이 나와요.</p></div>`;
      status('');
    }

    function updateScores() {
      for (const team of ['a', 'b']) {
        $(`[data-mact-score-value="${team}"]`).textContent = String(scores[team]);
        $(`[data-mact-score="${team}"][data-mact-delta="-1"]`).disabled = scores[team] === 0;
        $(`[data-mact-score="${team}"][data-mact-delta="1"]`).disabled = scores[team] === 99;
      }
    }

    function updateMission() {
      if (!current) return;
      const { step, round } = state();
      $('.mact-round').textContent = `${round}라운드`;
      $('.mact-step-count').textContent = `미션 ${step + 1} / ${current.steps.length}`;
      $('.mact-step-text').textContent = current.steps[step];
      const last = step === current.steps.length - 1;
      $('[data-mact-action="previous"]').disabled = step === 0 && round === 1;
      $('[data-mact-action="next"]').disabled = last && round === 99;
      $('[data-mact-action="next"] span').textContent = last ? '다음 라운드' : '다음 미션';
      $('.mact-step-guide').textContent = last ? '다음 라운드를 누르면 첫 미션으로 돌아가요. 충분히 쉬고 계속하세요.' : '사범님이 준비 상태를 확인한 뒤 다음 미션을 눌러요. 자동으로 넘어가지 않아요.';
      root.dataset.game = current.id;
      root.dataset.step = String(step + 1);
      root.dataset.round = String(round);
    }

    function openGame(game, focus = true) {
      if (!game || game.category !== category) return;
      current = game;
      sending = false;
      request++;
      if (!progress.has(game.id)) progress.set(game.id, { step: 0, round: 1 });
      root.querySelectorAll('[data-mact-game]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.mactGame === game.id)));
      detail.innerHTML = `
        <header class="mact-detail-head"><div><p class="mact-eyebrow">TODAY'S PLAY</p><h3>${game.title}</h3></div><span class="mact-round"></span></header>
        <p class="mact-big-mission">${game.mission}</p>
        <div class="mact-mission-stage" id="${uid}-mission" tabindex="-1" aria-live="polite" aria-atomic="true"><span class="mact-step-count"></span><p class="mact-step-text"></p></div>
        <div class="mact-coach-controls" role="group" aria-label="사범님 미션 진행">
          <button type="button" class="mact-button mact-previous" data-mact-action="previous">${icon('arrow')}<span>이전 미션</span></button>
          <button type="button" class="mact-button mact-primary" data-mact-action="next"><span>다음 미션</span>${icon('arrow')}</button>
          <button type="button" class="mact-button" data-mact-action="reset">미션·라운드 초기화</button></div>
        <p class="mact-step-guide"></p>
        <div class="mact-instructions">
          <section><h4>준비물</h4><p>${game.equipment}</p><h4>자리 준비</h4><p>${game.setup}</p></section>
          <section><h4>간단한 놀이 규칙</h4><ol>${game.rules.map(rule => `<li>${rule}</li>`).join('')}</ol></section>
        </div>
        <section class="mact-easier"><h4>더 쉽게 · 낮은 강도로</h4><p>${game.easier}</p></section>
        <p class="mact-game-safety"><strong>사범님 확인</strong> ${game.safety}</p>
        <footer class="mact-timer-handoff"><div><h4>별도 인터벌 타이머 연결</h4><p>놀이 ${game.interval.work}초 · 쉬기 ${game.interval.rest}초 · ${game.interval.rounds}라운드</p>
          <p class="mact-timer-help">${typeof onTimer === 'function' ? '설정만 전달해요. 실제 시작과 시간 조절은 타이머 탭에서 해주세요.' : '타이머가 아직 연결되지 않았어요. 사범님 신호만으로도 진행할 수 있어요.'}</p></div>
          <button type="button" class="mact-button" data-mact-action="timer" ${typeof onTimer !== 'function' ? 'disabled' : ''}>${icon('timer')}<span>타이머로 보내기</span></button></footer>`;
      updateMission();
      status(`${game.title} 놀이를 열었어요.`);
      if (focus) $('.mact-mission-stage').focus();
    }

    function move(delta) {
      if (!current) return;
      const value = state();
      if (delta === 1) {
        if (value.step < current.steps.length - 1) value.step++;
        else if (value.round < 99) { value.round++; value.step = 0; }
      } else if (value.step > 0) value.step--;
      else if (value.round > 1) { value.round--; value.step = current.steps.length - 1; }
      updateMission();
      status('');
    }

    function sendTimer() {
      if (!current || sending || typeof onTimer !== 'function') return;
      const token = ++request;
      const title = current.title;
      const button = $('[data-mact-action="timer"]');
      const finish = error => {
        if (!alive || token !== request) return;
        sending = false;
        button.disabled = false;
        button.removeAttribute('aria-busy');
        status(error ? `타이머로 보내지 못했어요. 다시 눌러주세요. ${escapeError(error)}` : `${title} 설정을 타이머로 보냈어요. 시작은 타이머 탭에서 확인해요.`);
      };
      sending = true;
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
      try {
        // Always a new payload and array: parent mutation cannot alter the catalog.
        const result = onTimer(timerPreset(current));
        if (result && typeof result.then === 'function') {
          status('타이머로 설정을 전달하고 있어요.');
          Promise.resolve(result).then(() => finish(null), error => finish(error || true));
        } else finish(null);
      } catch (error) { finish(error || true); }
    }
    function escapeError(error) {
      // Status is assigned with textContent, never interpreted as HTML.
      return error && typeof error.message === 'string' ? error.message.slice(0, 180) : '';
    }

    function handleClick(event) {
      if (!alive) return;
      const button = event.target.closest?.('button');
      if (!button || !root.contains(button) || button.disabled) return;
      const selected = button.dataset.mactCategory;
      if (selected && CATEGORIES.some(item => item.id === selected)) {
        if (selected === category) return;
        category = selected;
        current = null;
        sending = false;
        request++;
        delete root.dataset.game;
        delete root.dataset.step;
        delete root.dataset.round;
        renderCategory();
        return;
      }
      if (button.dataset.mactGame) { openGame(findGame(button.dataset.mactGame)); return; }
      const team = button.dataset.mactScore;
      if (team && Object.prototype.hasOwnProperty.call(scores, team)) {
        const delta = Number(button.dataset.mactDelta);
        if (delta !== 1 && delta !== -1) return;
        scores[team] = Math.max(0, Math.min(99, scores[team] + delta));
        updateScores();
        return;
      }
      switch (button.dataset.mactAction) {
        case 'random': openGame(pickGame(category, () => view.Math.random())); break;
        case 'previous': move(-1); break;
        case 'next': move(1); break;
        case 'reset':
          if (current) { progress.set(current.id, { step: 0, round: 1 }); updateMission(); status('현재 놀이의 미션과 라운드를 초기화했어요. 팀 별점은 그대로예요.'); }
          break;
        case 'reset-scores': scores.a = 0; scores.b = 0; updateScores(); status('두 팀 별점만 초기화했어요. 놀이 진행은 그대로예요.'); break;
        case 'timer': sendTimer(); break;
      }
    }

    function cleanup() {
      if (!alive) return;
      alive = false;
      request++;
      root.removeEventListener('click', handleClick);
      view.removeEventListener?.('pagehide', cleanup);
      progress.clear();
      // Remove only our section, never a parent replacement or newer mount.
      root.remove();
      if (mounted.get(host) === cleanup) mounted.delete(host);
    }
    mounted.set(host, cleanup);
    root.addEventListener('click', handleClick);
    view.addEventListener?.('pagehide', cleanup);
    renderCategory();
    updateScores();
    return cleanup;
  }

  const api = Object.freeze({ mount, CATEGORIES, GAMES, pickGame, timerPreset });
  if (global) global.MondayActivities = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
