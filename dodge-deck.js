/*
 * 어린이 능력 피구 덱 — 브라우저에서 dodgeplus.js보다 먼저 로드하세요.
 * 각 문장의 선택권은 카드당 한 라운드에 1회입니다. 미션은 선택 사항입니다.
 * 사범님의 확인, 기존 시간 제한, 안전 간격, 아웃 규칙이 항상 우선합니다.
 * 위치·차례·공 개수 변경은 다음 판 또는 사범님이 정한 재개 전에만 합니다.
 * 개인전에서는 공을 잡으면 그 자리에 서며, 가까이 다가가서 맞히지 않습니다.
 * 준비 연습/휴식 때문에 경기 중인 아이들을 갑자기 멈추지 않습니다.
 * 추가 장비 없이 기존 공과 말로 진행하며, 선택지는 사범님이 안전하게 정합니다.
 *
 * API: settings(mode) => {cards, weights}; read/save/reset/defaults => cards.
 * 카드: {id, name, description, family, rarity}; 등급: common/rare/epic/legendary.
 * defaultWeights() => {common:50, rare:30, epic:20, legendary:10} 복사본.
 * save(mode, cards, weights)는 두 설정을 한 번에 기록합니다. 이전 두 인수 호출은
 * 기존 가중치를 유지하며, 등급이 없는 이전 카드는 ID로 결정한 등급을 받습니다.
 * validateSettings(cards, weights) => 검증한 {cards, weights} 복사본 또는 한국어 오류.
 * 가중치는 각 등급의 정수 0..100이며, 양수 등급에 고유 카드가 최소 3장 필요합니다.
 * odds(cards, weights) => 첫 칸의 등급별 실제 백분율 (비대상 등급은 0, 반올림 없음).
 * draw(cards, weights) => 등급 가중치로 먼저 선택한 뒤 그 등급 안에서 균등 선택한 3장.
 * 매 칸마다 소진/0 가중치 등급을 제외해 재정규화합니다. 카드 중복은 없습니다.
 * draw의 가중치 생략은 이전 호출용 기본값이며, UI는 설정의 가중치를 전달해야 합니다.
 * 새 행에는 고유한 id, guard/tactic/magic 중 family와 올바른 rarity를 지정합니다.
 * 모든 반환값은 복사본입니다. 저장 불가/손상은 오류(code/operation/mode)를 던집니다.
 * reset은 현재 모드의 새 키에 기본 덱을 저장해 레거시 덱이 되살아나지 않습니다.
 * 레거시 dodge-powers-team/individual 키는 읽기만 하며 삭제/변경하지 않습니다.
 */
(function (root) {
  'use strict';

  const VERSION = 2;
  const PREFIX = 'dojang-dodge-deck-v2-';
  const FAMILIES = ['guard', 'tactic', 'magic'];
  const RARITIES = ['common', 'rare', 'epic', 'legendary'];
  // 이름, 표시 순서, 모드와 무관한 고정 등급. 기본 분포: 12 / 9 / 6 / 3.
  const DEFAULT_RARITIES = Object.freeze({
    'guard-breath': 'common', 'guard-map': 'common', 'guard-buddy': 'rare',
    'guard-swap': 'epic', 'guard-rehearsal': 'common', 'guard-coach': 'rare',
    'guard-demo': 'common', 'guard-signal': 'rare', 'guard-huddle': 'common',
    'guard-role': 'common',
    'tactic-captain': 'rare', 'tactic-pass': 'rare', 'tactic-order': 'epic',
    'tactic-launch': 'common', 'tactic-court': 'common', 'tactic-ball': 'common',
    'tactic-clock': 'rare', 'tactic-count': 'epic', 'tactic-vote': 'rare',
    'tactic-pair': 'common',
    'magic-redraw': 'legendary', 'magic-trade': 'legendary', 'magic-family': 'legendary',
    'magic-shelf': 'epic', 'magic-helper': 'epic', 'magic-cooperate': 'rare',
    'magic-space': 'rare', 'magic-cheer': 'common', 'magic-quest': 'common',
    'magic-finale': 'epic'
  });
  // id는 문구나 표시 순서가 바뀌어도 유지합니다.
  const DEFINITIONS = [
    {
      id: 'guard-breath', name: '거북이 방패', family: 'guard',
      team: '상대가 던지기 전에 선언해요. 상대의 다음 공 1번은 나 아닌 다른 곳으로 던져요. 날아오는 공이나 이미 맞은 건 취소하지 않아요.',
      individual: '상대가 던지기 전에 선언해요. 다음 공 1번은 나 아닌 곳으로! 둘만 남으면 사범님께 공을 넘겨 재개해요. 날아오는 공·이미 맞은 건 취소하지 않아요.'
    },
    {
      id: 'guard-map', name: '구름 장화', family: 'guard',
      team: '다음 재개 때, 공 없이 내 활동 구역의 빈 자리 2곳 중 출발 자리를 골라요. 사범님이 안전 간격을 확인해요. 뒤쪽 친구는 뒤쪽에 남아요.',
      individual: '다음 재개 때, 사범님이 고른 멀리 떨어진 빈 자리 2곳 중 내 출발 자리를 골라요. 공 없이 옮기고, 공을 받은 뒤에는 제자리에 서요.'
    },
    {
      id: 'guard-buddy', name: '별빛 우산', family: 'guard',
      team: '상대가 던지기 전에 팀 친구 1명을 불러요. 상대의 다음 공 1번은 그 친구 아닌 곳으로 던져요. 날아오는 공·이미 맞은 건 그대로예요.',
      individual: '던지기 전에 다른 친구 1명을 불러요. 그 친구의 다음 공 1번은 나 아닌 곳으로 던져요. 둘만 남으면 사범님께 넘겨 재개해요. 날아오는 공·이미 맞은 건 그대로예요.'
    },
    {
      id: 'guard-swap', name: '쌍둥이 포털', family: 'guard',
      team: '다음 재개 때, 동의한 팀 친구와 공 없이 두 출발 자리를 바꿔요. 둘은 같은 활동 구역 안에 있어야 해요. 뒤쪽과 안쪽은 바꾸지 않아요.',
      individual: '다음 재개 때, 동의한 경기 중인 친구와 공 없이 두 출발 자리를 바꿔요. 같은 활동 구역 안에서만! 사범님이 안전 간격을 확인해요.'
    },
    {
      id: 'guard-rehearsal', name: '안개 숲', family: 'guard',
      team: '상대가 던지기 전에 선언해요. 상대 팀의 다음 공격 1번은 던질 친구가 목표 이름을 먼저 말해요. 다른 친구는 평소처럼 움직여요.',
      individual: '친구가 던지기 전에 선언해요. 나를 향한 다음 공격 1번은 던질 친구가 내 이름을 먼저 말해요. 나는 공 없이 평소처럼 피할 수 있어요.'
    },
    {
      id: 'guard-coach', name: '달 토끼', family: 'guard',
      team: '상대가 던지기 전에 선언해요. 상대 팀의 다음 공 1번은 팔을 아래에서 올려 부드럽게 던져요. 맞았을 때 아웃 규칙은 그대로예요.',
      individual: '공 가진 친구가 던지기 전에 선언해요. 그 친구의 다음 공 1번은 제자리에서 아래로 팔을 내려 부드럽게 올려 던져요. 아웃 규칙은 그대로예요.'
    },
    {
      id: 'guard-demo', name: '물방울 벽', family: 'guard',
      team: '다음 재개 전 선언해요. 상대 팀 첫 공 1번은 사람 아닌 빈 바닥을 향해 굴려요. 그 뒤에는 평소 경기! 공이 닿았을 때 판정은 그대로예요.',
      individual: '다음 재개 전 선언해요. 첫 공 받은 친구는 첫 공 1번을 사람 아닌 빈 바닥으로 굴려요. 잡은 자리에서 굴리고, 닿았을 때 판정은 그대로예요.'
    },
    {
      id: 'guard-signal', name: '고슴도치 성', family: 'guard',
      team: '다음 재개 전, 상대 첫 공 받을 친구의 출발 자리를 안전한 빈 자리 2곳 중 골라요. 사범님이 그 친구의 원래 활동 구역 안에서 정해요.',
      individual: '다음 재개 때 다른 친구가 첫 공을 받는다면, 그 친구의 출발 자리를 나와 먼 빈 자리 2곳 중 골라요. 사범님이 같은 활동 구역 안에서 자리 잡은 뒤 공을 줘요.'
    },
    {
      id: 'guard-huddle', name: '도토리 망루', family: 'guard',
      team: '다음 재개 때, 동의한 팀 친구 1명의 출발 자리를 그 친구 활동 구역의 빈 곳으로 골라요. 공 없이 옮겨요. 뒤쪽 친구는 뒤쪽에 남아요.',
      individual: '다음 재개 때, 동의한 경기 중인 친구 1명의 출발 자리를 빈 곳으로 골라요. 같은 활동 구역 안에서 공 없이 옮겨요. 안전 간격은 사범님이 정해요.'
    },
    {
      id: 'guard-role', name: '거미줄 고리', family: 'guard',
      team: '다음 재개 전, 상대 친구 1명을 골라요. 상대 팀 첫 공은 그 친구 아닌 다른 상대가 받아요. 받을 상대가 없으면 사범님이 평소처럼 재개해요.',
      individual: '다음 재개 전, 경기 중인 다른 친구 1명을 골라요. 첫 공은 그 친구 아닌 사람이 받아요. 둘만 남으면 내가 제자리에서 받아요.'
    },
    {
      id: 'tactic-captain', name: '왕관 깃털', family: 'tactic',
      team: '다음 재개 때 우리 팀 차례라면, 첫 공을 나 또는 팀 친구 중 누구에게 줄지 골라요. 사범님이 그 친구의 원래 활동 구역에서 줘요.',
      individual: '다음 재개 때, 첫 공을 나 또는 경기 중인 친구 중 누구에게 줄지 골라요. 사범님이 공을 줘요. 받은 친구는 제자리에 서요.'
    },
    {
      id: 'tactic-pass', name: '뒤뜰 배달부', family: 'tactic',
      team: '다음 재개 때 우리 팀 차례라면, 첫 공 받을 준비된 팀 친구를 골라요. 우리 구역의 안쪽·팀 뒤쪽 모두 가능! 사범님이 원래 활동 구역에서 공을 줘요.',
      individual: '공을 잡았을 때, 던지기 대신 사범님께 넘겨 경기 중인 친구 1명에게 배달해요. 그 친구 자리에서 재개해요. 나는 공을 넘길 때까지 제자리에 서요.'
    },
    {
      id: 'tactic-order', name: '두 갈래 번개', family: 'tactic',
      team: '다음 판 전, 팀 친구 2명을 순서대로 골라요. 우리 팀 차례인 다음 재개 2번에 한 명씩 첫 공을 받아요. 아웃되어 못 받으면 평소처럼 재개해요.',
      individual: '다음 판 전, 경기 중인 친구 2명을 순서대로 골라요. 다음 정해진 재개 2번에 한 명씩 제자리에서 첫 공을 받아요. 아웃이면 평소처럼 재개해요.'
    },
    {
      id: 'tactic-launch', name: '씨앗 대포', family: 'tactic',
      team: '다음 재개 전, 우리 팀 첫 공을 우리 구역 빈 바닥에 놓을지 내 손에 줄지 골라요. 사범님이 놓고 시작해요. 바닥의 공도 평소 규칙으로 잡아요.',
      individual: '다음 재개 전, 첫 공을 내 앞 빈 바닥에 놓을지 내 손에 줄지 골라요. 사범님 신호 뒤 시작해요. 공을 잡으면 이동하지 않아요.'
    },
    {
      id: 'tactic-court', name: '해님 나침반', family: 'tactic',
      team: '다음 판 전, 우리 팀이 쓸 코트 쪽을 양쪽 중 골라요. 사범님이 안쪽·팀 뒤쪽을 모두 제자리에 배치해요. 경기 중에는 구역을 바꾸지 않아요.',
      individual: '다음 판 전, 모두의 출발 모양을 둥글게와 흩어지게 중 골라요. 사범님이 같은 활동 구역 안에서 서로 멀리 배치해요. 공 없이 자리 잡아요.'
    },
    {
      id: 'tactic-ball', name: '젤리 보석', family: 'tactic',
      team: '다음 판 전, 사범님이 허락한 기존 공 2개 중 경기 공을 골라요. 공이 1개뿐이면 우리 팀 첫 공 받을 친구를 골라요. 추가 공은 가져오지 않아요.',
      individual: '다음 판 전, 사범님이 허락한 기존 공 2개 중 경기 공을 골라요. 공이 1개뿐이면 내가 첫 공을 제자리에서 받아요. 추가 공은 가져오지 않아요.'
    },
    {
      id: 'tactic-clock', name: '모래 용', family: 'tactic',
      team: '다음 판 전, 사범님이 허락한 짧은 시간·보통 시간 중 팀전 시간을 골라요. 타이머에 맞춰 시작하고, 경기 중 시간을 늘리거나 멈추지 않아요.',
      individual: '다음 판 전, 사범님이 허락한 짧은 시간·보통 시간 중 개인전 시간을 골라요. 타이머에 맞춰 시작하고, 경기 중 시간을 늘리거나 멈추지 않아요.'
    },
    {
      id: 'tactic-count', name: '별똥별 둥지', family: 'tactic',
      team: '다음 판 전, 사범님이 허락한 기존 공 개수 2가지 중 골라요. 공이 1개뿐이면 우리 팀 첫 공을 안쪽과 팀 뒤쪽 중 어디에 줄지 골라요.',
      individual: '다음 판 전, 사범님이 허락한 기존 공 개수 2가지 중 골라요. 공이 1개뿐이면 첫 공을 받을 경기 중인 친구를 골라요. 공을 받으면 제자리에 서요.'
    },
    {
      id: 'tactic-vote', name: '화살표 요정', family: 'tactic',
      team: '다음 재개 때 상대 팀 차례라면, 첫 공을 받을 상대 친구를 내가 골라요. 팀 뒤쪽도 가능해요. 사범님이 그 친구의 원래 활동 구역에서 줘요.',
      individual: '다음 재개 때, 나 아닌 경기 중인 친구 1명을 골라 첫 공을 줘요. 사범님이 그 친구의 서 있는 자리에서 주고, 그 친구는 공을 들고 이동하지 않아요.'
    },
    {
      id: 'tactic-pair', name: '개미 기차', family: 'tactic',
      team: '다음 재개 전, 같은 활동 구역의 준비된 팀 친구 2명을 골라요. 우리 팀 첫 공은 둘 사이 짧은 패스 1번 뒤 공격해요. 사범님이 안전 간격을 정해요.',
      individual: '다음 재개 전, 경기 중인 친구 1명을 골라요. 내가 받은 첫 공은 공격 대신 사범님께 넘겨 그 친구에게 줘요. 친구가 제자리에서 받고 경기해요.'
    },
    {
      id: 'magic-redraw', name: '불사조 알', family: 'magic',
      team: '경기 전 이 능력 대신 새 능력을 골라요. “다음 카드팩 열기”로 3장을 새로 뽑아 1장 확정! 팀전 새 능력만 1회 쓰고, 이 알은 다시 쓰지 않아요.',
      individual: '경기 전 이 능력 대신 새 능력을 골라요. “다음 카드팩 열기”로 3장을 새로 뽑아 1장 확정! 개인전 새 능력만 1회 쓰고, 이 알은 다시 쓰지 않아요.'
    },
    {
      id: 'magic-trade', name: '여우 바꿔치기', family: 'magic',
      team: '다음 재개 때 상대 팀 차례라면, 첫 공 1개를 우리 팀이 받아요. 사범님이 내 원래 활동 구역에서 내게 줘요. 날아오는 공은 빼앗지 않아요.',
      individual: '다음 재개 때 다른 친구 차례라면, 첫 공 1개를 내가 받아요. 사범님이 내 자리에서 줘요. 날아오는 공은 빼앗지 않고, 받으면 제자리에 서요.'
    },
    {
      id: 'magic-family', name: '무지개 복사경', family: 'magic',
      team: '경기 전, 도감의 수호 카드 1장을 골라 팀전 효과와 사용 때를 그대로 1회 따라 해요. 사범님께 이름을 알려요. 복사만 하고 카드는 바꾸지 않아요.',
      individual: '경기 전, 도감의 수호 카드 1장을 골라 개인전 효과와 사용 때를 그대로 1회 따라 해요. 사범님께 이름을 알려요. 복사만 하고 카드는 바꾸지 않아요.'
    },
    {
      id: 'magic-shelf', name: '자석 장갑', family: 'magic',
      team: '공이 나가기 전에 선언해요. 코트 밖으로 나간 다음 공 1개는 사범님이 회수해 내 활동 구역에서 내게 주고 재개해요. 직접 밖으로 뛰어가지 않아요.',
      individual: '공이 나가기 전에 선언해요. 코트 밖으로 나간 다음 공 1개는 사범님이 회수해 내 자리에서 내게 주고 재개해요. 직접 회수하지 않고, 받으면 제자리에 서요.'
    },
    {
      id: 'magic-helper', name: '용 꼬리', family: 'magic',
      team: '내가 던지기 전에 선언해요. 이 공이 아무도 맞히지 않고 코트 밖으로 나가면 사범님이 회수해 내 활동 구역에서 내게 주고 재개해요. 맞았다면 평소 규칙이에요.',
      individual: '내가 제자리에서 던지기 전에 선언해요. 이 공이 아무도 맞히지 않고 코트 밖으로 나가면 사범님이 내 자리에서 돌려주고 재개해요. 맞았다면 평소 규칙이에요.'
    },
    {
      id: 'magic-cooperate', name: '비둘기 깃털', family: 'magic',
      team: '상대가 던지기 전에 선언해요. 상대의 다음 공 1번은 공격 대신 같은 활동 구역의 준비된 팀 친구에게 짧게 패스해요. 친구가 없으면 사범님께 줘서 재개해요.',
      individual: '친구가 던지기 전에 선언해요. 그 친구의 다음 공 1번은 공격 대신 사범님께 줘요. 사범님이 다른 경기 중인 친구에게 줘서 재개해요. 둘만 남으면 내게 줘요.'
    },
    {
      id: 'magic-space', name: '풍선 탑', family: 'magic',
      team: '다음 재개 때, 나와 동의한 팀 친구 1명이 서로 멀리 떨어진 빈 자리에서 출발해요. 각자 원래 활동 구역 안에서 공 없이 옮겨요. 사범님이 자리를 정해요.',
      individual: '다음 재개 때, 나와 동의한 경기 중인 친구 1명이 서로 멀리 떨어진 빈 자리에서 출발해요. 같은 활동 구역 안에서 공 없이 옮겨요. 사범님이 자리를 정해요.'
    },
    {
      id: 'magic-cheer', name: '도깨비 손', family: 'magic',
      team: '상대가 던지기 전에 선언해요. 상대 팀의 다음 공 1번은 두 손으로 잡고 가슴 앞에서 부드럽게 밀어 던져요. 안전 거리와 아웃 규칙은 그대로예요.',
      individual: '공 가진 친구가 던지기 전에 선언해요. 그 친구의 다음 공 1번은 제자리에서 두 손으로 가슴 앞에서 부드럽게 밀어 던져요. 안전 거리와 아웃 규칙은 그대로예요.'
    },
    {
      id: 'magic-quest', name: '얼음 시계', family: 'magic',
      team: '다음 재개 전 선언해요. 상대 첫 공은 사범님이 “하나 둘 셋”을 센 뒤 던져요. 다른 친구는 평소처럼 움직여요. 기존 던지기 제한 시간은 늘리지 않아요.',
      individual: '다음 재개 전 선언해요. 첫 공 받은 친구는 제자리에서 사범님이 “하나 둘 셋”을 센 뒤 던져요. 공 없는 친구는 움직여요. 기존 제한 시간은 늘리지 않아요.'
    },
    {
      id: 'magic-finale', name: '혜성 바구니', family: 'magic',
      team: '평소 규칙대로 날아오는 공을 잡았을 때 선언해요. 우리 팀 차례인 다음 재개 첫 공을 받을 팀 친구를 골라요. 잡기·아웃 판정과 뒤쪽 활동 구역은 그대로예요.',
      individual: '평소 규칙대로 날아오는 공을 잡았을 때 선언해요. 다음 정해진 재개의 첫 공을 내가 제자리에서 받아요. 잡기·아웃 판정은 그대로이며, 재개를 따로 요구하지 않아요.'
    }
  ];

  // HEAD:dodgeplus.js의 최초 30개. 마이그레이션용 비교 자료이며 기본 덱으로 사용하지 않습니다.
  const LEGACY_DEFAULTS = {
    team: [
      ['수호자', '이번 판에 내 이름표를 한 번 보호 표시할 수 있어요. 맞으면 아웃 규칙은 그대로 지켜요.'],
      ['정찰대장', '상대 팀 뒤쪽 구역을 살펴보고 친구에게 방향을 알려줘요.'],
      ['응원대장', '팀 친구 이름을 불러 응원하면 팀 응원 점수 1점을 얻어요.'],
      ['작전가', '우리 팀이 이번 라운드 작전을 함께 정해요.'],
      ['패스 신호', '던지기 전에 팀 신호를 정해 협력해요.'],
      ['집중 호흡', '시작 전에 팀 모두 준비 호흡을 세 번 해요.'],
      ['안전 확인', '시작 전 구역과 바닥을 한 번 더 확인해요.'],
      ['작전 변경', '작전 타임 때 팀 전략을 한 번 바꿔요.'],
      ['응원 파도', '팀 전체가 차례로 응원 구호를 외쳐요.'],
      ['빠른 교대', '아웃 구역에 간 친구와 응원 역할을 교대해요.'],
      ['전략 회의', '팀 작전 타임을 한 번 요청해요.'],
      ['공 개수 확인', '사용 중인 공 개수를 함께 세어봐요.'],
      ['라인 지킴이', '우리 팀 경계선을 지키는 역할을 맡아요.'],
      ['구역 안내', '새로 온 친구에게 자기 팀 구역을 알려줘요.'],
      ['차례 신호', '우리 팀이 던질 차례 신호를 정해요.'],
      ['팀 구호', '우리 팀 구호를 만들어 경기 전에 외쳐요.'],
      ['두 눈 정찰', '공 위치를 보고 팀원에게 소리로 알려줘요.'],
      ['격려 한마디', '아웃된 친구에게 응원 한마디를 전해요.'],
      ['준비 자세', '시작 전 모두 안전한 준비 자세를 확인해요.'],
      ['작전 보드', '작전 타임에 손짓으로 전략을 공유해요.'],
      ['협동 패스', '팀 안에서 공을 안전하게 패스할 기회를 만들어요.'],
      ['공 회수 도우미', '공이 멈추면 사범님 허락을 받고 함께 정리해요.'],
      ['점수 기록원', '라운드가 끝나면 아웃된 인원을 함께 세어요.'],
      ['시간 알림', '남은 시간을 팀원에게 알려줘요.'],
      ['규칙 박사', '팀이 지켜야 할 안전 규칙을 한 가지 말해요.'],
      ['침착 대장', '급하게 던지지 않고 준비 후 시작 신호를 기다려요.'],
      ['친구 격려', '이번 라운드에 친구 한 명을 정해 응원해요.'],
      ['전략 카드', '작전 타임에 사용할 계획을 하나 고릅니다.'],
      ['페어 응원', '짝과 함께 파이팅 구호를 외쳐요.'],
      ['팀워크 별', '서로 양보하고 도운 장면을 찾아 팀 별을 얻어요.']
    ],
    individual: [
      ['집중 탐정', '공의 위치를 눈으로 확인하고 주변 공간도 살펴요.'],
      ['침착 챔피언', '공을 잡으면 멈춘 자리에서 주변을 확인해요.'],
      ['안전 수호자', '경기 중 모두 안전 규칙을 지키는지 서로 알려요.'],
      ['빠른 관찰', '공이 어디에 있는지 말로 알려요.'],
      ['방향 예측', '공의 방향을 예상해 안전한 빈 공간으로 이동해요.'],
      ['균형 달인', '두 발로 균형을 잡고 준비 자세를 보여줘요.'],
      ['작전 생각', '공을 잡았을 때 먼저 주변을 살펴요.'],
      ['준비 신호', '공을 잡으면 멈춰 서는 약속을 기억해요.'],
      ['친절한 응원', '다른 친구의 좋은 움직임을 칭찬해요.'],
      ['공 위치 안내', '공이 멈춘 곳을 모두에게 알려요.'],
      ['차분한 손', '공을 꼬집지 않고 손바닥으로 부드럽게 잡아요.'],
      ['고개 들기', '이동할 때 고개를 들어 주변을 확인해요.'],
      ['안전 간격', '친구와 부딪치지 않도록 간격을 살펴요.'],
      ['빈 곳 찾기', '사람이 없는 방향을 눈으로 찾아요.'],
      ['멈춤 기억', '다리나 무릎을 바닥에 대지 않는 약속을 기억해요.'],
      ['규칙 설명가', '공을 잡은 뒤 멈추는 규칙을 친구에게 설명해요.'],
      ['친구 이름 부르기', '던지기 전에 친구가 준비됐는지 말로 확인해요.'],
      ['천천히 준비', '공을 잡은 뒤 서두르지 말고 안전하게 준비해요.'],
      ['부드러운 던지기', '꼬집어 던지지 않고 부드러운 던지기를 기억해요.'],
      ['공 찾기', '공이 가까운지 먼지 보고 움직여요.'],
      ['눈맞춤 리더', '친구에게 말로 신호하고 차례를 확인해요.'],
      ['균형 체크', '경기 중 바닥에 넘어지지 않도록 균형을 살펴요.'],
      ['주변 스캔', '던지기 전에 옆과 앞을 살펴요.'],
      ['한 걸음 작전', '움직일 때 안전한 방향으로 한 걸음씩 이동해요.'],
      ['준비 완료', '공을 잡으면 멈춰 선 자리에서 준비해요.'],
      ['페어 플레이', '친구가 안전하게 참여하도록 배려해요.'],
      ['침착 리셋', '잠깐 멈춰 숨을 고르고 다시 참여해요.'],
      ['응원 포인트', '친구를 응원하며 함께 즐겨요.'],
      ['공 전달 안내', '경기 전 공을 안전하게 전달하는 방법을 알려요.'],
      ['모두 안전', '바닥과 주변을 확인하고 안전한 간격을 지켜요.']
    ]
  };

  function assertMode(mode) {
    if (mode !== 'team' && mode !== 'individual') {
      const error = new TypeError('피구 모드는 team 또는 individual이어야 합니다.');
      error.code = 'DODGE_INVALID_MODE';
      throw error;
    }
    return mode;
  }

  function defaults(mode) {
    return DEFINITIONS.map(card => ({
      id: card.id, name: card.name, description: card[mode], family: card.family,
      rarity: DEFAULT_RARITIES[card.id]
    }));
  }

  function defaultWeights() {
    return { common: 50, rare: 30, epic: 20, legendary: 10 };
  }

  function legacyRarity(id) {
    if (Object.prototype.hasOwnProperty.call(DEFAULT_RARITIES, id)) return DEFAULT_RARITIES[id];
    // 사용자 ID에도 순서/덱 크기에 의존하지 않는 등급을 부여합니다. RNG는 쓰지 않습니다.
    let hash = 2166136261;
    for (let index = 0; index < id.length; index += 1) {
      hash = Math.imul(hash ^ id.charCodeAt(index), 16777619) >>> 0;
    }
    const bucket = hash % 10;
    return bucket < 4 ? 'common' : bucket < 7 ? 'rare' : bucket < 9 ? 'epic' : 'legendary';
  }

  function invalidCards(message) {
    const error = new TypeError(message);
    error.code = 'DODGE_INVALID_CARDS';
    return error;
  }

  function copyCards(cards, allowLegacy) {
    if (!Array.isArray(cards) || cards.length < 3) {
      throw invalidCards('능력 카드는 최소 3장이어야 합니다.');
    }
    const ids = new Set();
    const result = [];
    // for-of는 희소 배열의 빈 칸도 검사합니다.
    for (const card of cards) {
      if (!card || typeof card !== 'object' || Array.isArray(card) ||
          typeof card.id !== 'string' || !card.id.trim() ||
          typeof card.name !== 'string' || !card.name.trim() ||
          typeof card.description !== 'string' || !card.description.trim() ||
          !FAMILIES.includes(card.family)) {
        throw invalidCards('각 카드에 고유한 id, 이름, 효과와 올바른 종류가 필요합니다.');
      }
      if (ids.has(card.id)) throw invalidCards('카드 id가 겹칩니다: ' + card.id);
      ids.add(card.id);
      const rarity = allowLegacy && !Object.prototype.hasOwnProperty.call(card, 'rarity')
        ? legacyRarity(card.id) : card.rarity;
      if (!RARITIES.includes(rarity)) {
        throw invalidCards('각 카드의 등급은 common, rare, epic 또는 legendary여야 합니다.');
      }
      result.push({
        id: card.id, name: card.name, description: card.description, family: card.family, rarity: rarity
      });
    }
    return result;
  }

  function copyWeights(weights) {
    const result = {};
    for (const rarity of RARITIES) {
      if (!weights || typeof weights !== 'object' || Array.isArray(weights) ||
          !Object.prototype.hasOwnProperty.call(weights, rarity) ||
          !Number.isInteger(weights[rarity]) || weights[rarity] < 0 || weights[rarity] > 100) {
        const error = new TypeError('모든 등급의 가중치를 빈칸 없이 0부터 100까지의 정수로 입력해 주세요.');
        error.code = 'DODGE_INVALID_WEIGHTS';
        throw error;
      }
      result[rarity] = weights[rarity];
    }
    return result;
  }

  function validateSettings(cards, weights) {
    const result = { cards: copyCards(cards), weights: copyWeights(weights) };
    if (result.cards.filter(card => result.weights[card.rarity] > 0).length < 3) {
      const error = new TypeError('가중치가 0보다 큰 등급에 서로 다른 카드가 최소 3장 있어야 합니다.');
      error.code = 'DODGE_INSUFFICIENT_ELIGIBLE';
      throw error;
    }
    return result;
  }

  function storageError(operation, mode, cause) {
    const error = new Error(operation === 'data'
      ? '저장된 피구 덱을 읽을 수 없습니다. 원본은 그대로 보존했습니다.'
      : '피구 덱 저장소에 접근하지 못했습니다. 저장 공간과 브라우저 설정을 확인해 주세요.');
    error.name = 'DodgeDeckError';
    error.code = 'DODGE_STORAGE_' + operation.toUpperCase();
    error.operation = operation;
    error.mode = mode;
    error.cause = cause;
    return error;
  }

  function storageGet(key, mode) {
    try { return root.localStorage.getItem(key); }
    catch (cause) { throw storageError('read', mode, cause); }
  }

  function persist(mode, config) {
    try {
      root.localStorage.setItem(PREFIX + mode, JSON.stringify({
        version: VERSION, cards: config.cards, weights: config.weights
      }));
    } catch (cause) { throw storageError('write', mode, cause); }
    return validateSettings(config.cards, config.weights);
  }

  function parseCurrent(raw, mode) {
    try {
      const data = JSON.parse(raw);
      if (!data || data.version !== VERSION) throw new Error('덱 버전이 맞지 않습니다.');
      const legacy = !Object.prototype.hasOwnProperty.call(data, 'weights');
      return {
        config: validateSettings(copyCards(data.cards, legacy), legacy ? defaultWeights() : data.weights),
        legacy: legacy
      };
    } catch (cause) { throw storageError('data', mode, cause); }
  }

  function migrateLegacy(raw, mode) {
    let rows;
    try {
      const input = JSON.parse(raw);
      if (!Array.isArray(input) || input.length < 3) throw invalidCards('기존 덱에도 최소 3장이 필요합니다.');
      rows = [];
      for (const row of input) {
        // 기존 앱과 같은 문자열 변환. 이상한 행을 몰래 삭제하지 않습니다.
        if (!Array.isArray(row) || row.length < 2 || row[0] === null || row[1] === null ||
            row[0] === undefined || row[1] === undefined ||
            (typeof row[0] !== 'string' && typeof row[0] !== 'number' && typeof row[0] !== 'boolean') ||
            (typeof row[1] !== 'string' && typeof row[1] !== 'number' && typeof row[1] !== 'boolean')) {
          throw invalidCards('기존 덱에 읽을 수 없는 행이 있습니다.');
        }
        const name = String(row[0]);
        const description = String(row[1]);
        if (!name.trim() || !description.trim()) throw invalidCards('기존 덱에 빈 이름 또는 효과가 있습니다.');
        rows.push([name, description]);
      }
    } catch (cause) { throw storageError('data', mode, cause); }

    const original = LEGACY_DEFAULTS[mode];
    let anchored = false;
    let reordered = false;
    if (rows.length === original.length) {
      rows.forEach((row, index) => {
        for (let field = 0; field < 2; field += 1) {
          if (row[field] === original[index][field]) anchored = true;
        }
        // 다른 행의 이름만 빌려 쓴 것은 편집입니다. 온전한 행이 이동했을 때만 재정렬로 판단합니다.
        if (original.some((old, oldIndex) => oldIndex !== index &&
            old[0] === row[0] && old[1] === row[1])) reordered = true;
      });
    }
    if (rows.length === original.length && anchored && !reordered) {
      // 원래 순서가 확인될 때만, 사용자가 바꾼 필드만 그대로 유지합니다.
      // 이름만 바꾼 행은 새 효과를, 효과만 바꾼 행은 새 이름을 받습니다.
      return defaults(mode).map((card, index) => ({
        ...card,
        name: rows[index][0] === original[index][0] ? card.name : rows[index][0],
        description: rows[index][1] === original[index][1] ? card.description : rows[index][1]
      }));
    }
    // 완전한 사용자 덱·가변 크기·재정렬 덱은 내용을 추측해서 대체하지 않습니다.
    return rows.map((row, index) => ({
      id: 'legacy-' + mode + '-' + String(index + 1).padStart(3, '0'),
      name: row[0], description: row[1], family: FAMILIES[index % FAMILIES.length],
      rarity: legacyRarity('legacy-' + mode + '-' + String(index + 1).padStart(3, '0'))
    }));
  }

  function settings(mode) {
    assertMode(mode);
    const current = storageGet(PREFIX + mode, mode);
    if (current !== null) {
      const parsed = parseCurrent(current, mode);
      // 무등급 v2 덱도 원래 ID/문구를 보존한 채 한 번만 원자적으로 업그레이드합니다.
      return parsed.legacy ? persist(mode, parsed.config) : parsed.config;
    }
    const legacy = storageGet('dodge-powers-' + mode, mode);
    if (legacy === null) return { cards: defaults(mode), weights: defaultWeights() };
    // 먼저 검증하고 새 키에 단 한 번 기록합니다. 실패 시 레거시는 그대로입니다.
    return persist(mode, validateSettings(migrateLegacy(legacy, mode), defaultWeights()));
  }

  function read(mode) {
    return settings(mode).cards;
  }

  function save(mode, cards, weights) {
    assertMode(mode);
    let config;
    if (arguments.length >= 3) {
      // 새 설정이 잘못되면 저장소에 접근하거나 기존 값을 보정하지 않습니다.
      config = validateSettings(cards, weights);
    } else {
      const copied = copyCards(cards, true);
      let current;
      try { current = storageGet(PREFIX + mode, mode); }
      catch (error) {
        // 이전 save는 쓰기만 가능한 저장소에서도 동작합니다. 읽을 수 없을 때만 기본값 사용.
        if (error.code !== 'DODGE_STORAGE_READ') throw error;
        current = null;
      }
      // 읽을 수 있는 손상된 새 설정을 기본 가중치로 몰래 덮어쓰지는 않습니다.
      const retained = current === null ? defaultWeights() : parseCurrent(current, mode).config.weights;
      config = validateSettings(copied, retained);
    }
    return persist(mode, config).cards;
  }

  function reset(mode) {
    assertMode(mode);
    return persist(mode, { cards: defaults(mode), weights: defaultWeights() }).cards;
  }

  function tierPools(cards) {
    const pools = { common: [], rare: [], epic: [], legendary: [] };
    for (const card of cards) pools[card.rarity].push(card);
    return pools;
  }

  function eligibleTiers(pools, weights) {
    return RARITIES.filter(rarity => pools[rarity].length > 0 && weights[rarity] > 0);
  }

  function odds(cards, weights) {
    const config = validateSettings(cards, weights);
    const eligible = eligibleTiers(tierPools(config.cards), config.weights);
    const total = eligible.reduce((sum, rarity) => sum + config.weights[rarity], 0);
    const result = { common: 0, rare: 0, epic: 0, legendary: 0 };
    for (const rarity of eligible) result[rarity] = config.weights[rarity] / total * 100;
    return result;
  }

  function randomValue() {
    const random = Math.random();
    if (!Number.isFinite(random) || random < 0 || random >= 1) {
      throw new RangeError('무작위 값은 0 이상 1 미만이어야 합니다.');
    }
    return random;
  }

  function draw(cards, weights) {
    const config = validateSettings(cards, arguments.length < 2 ? defaultWeights() : weights);
    const pools = tierPools(config.cards);
    const result = [];
    for (let index = 0; index < 3; index += 1) {
      const eligible = eligibleTiers(pools, config.weights);
      const total = eligible.reduce((sum, rarity) => sum + config.weights[rarity], 0);
      const target = randomValue() * total;
      let cumulative = 0;
      let selected = eligible[eligible.length - 1];
      for (const rarity of eligible) {
        cumulative += config.weights[rarity];
        if (target < cumulative) {
          selected = rarity;
          break;
        }
      }
      const pool = pools[selected];
      const cardIndex = Math.min(pool.length - 1, Math.floor(randomValue() * pool.length));
      result.push(pool.splice(cardIndex, 1)[0]);
    }
    return result;
  }

  root.DodgeDeck = Object.freeze({
    settings: settings, read: read, save: save, reset: reset, draw: draw, odds: odds,
    validateSettings: validateSettings, defaultWeights: defaultWeights,
    version: VERSION,
    defaults: function (mode) { return defaults(assertMode(mode)); },
    storageKey: function (mode) { return PREFIX + assertMode(mode); }
  });
})(typeof window !== 'undefined' ? window : globalThis);
