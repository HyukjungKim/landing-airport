// 게임의 모든 수치는 이 파일에만 둔다.
export const CONFIG = {
  rounds: 7,
  dice: 4, // 한 사람이 라운드마다 굴리는 개수
  runway: 6, // 출발 칸(0)에서 활주로까지의 칸 수
  tiltCrash: 3, // 이만큼 기울면 추락
  engine: { low: 4, high: 8 }, // 합이 low 이하면 0칸, high 이하면 1칸, 넘으면 2칸
  gears: [[1, 2], [3, 4], [5, 6]], // 하나 내릴 때마다 low +1
  flaps: [[1, 2], [2, 3], [4, 5], [5, 6]], // 순서대로. 하나 펼 때마다 high +1
  brakes: [2, 4, 6], // 순서대로. 마지막으로 채운 숫자가 제동력
  radios: [1, 2], // 기장, 부기장의 무전 칸 수
  coffeeMax: 3,
};

export const PEOPLE = [
  { role: '기장', name: '누룽지', sub: '누룽지가', of: '누룽지의' },
  { role: '부기장', name: '솜사탕', sub: '솜사탕이', of: '솜사탕의' },
];

// layouts: 칸별 비행기 수. 0번이 출발 칸, 6번이 활주로. 판마다 하나를 고른다.
export const AIRPORTS = [
  { id: 'cat', name: '고양이섬 활주로', level: '쉬움', open: true, layouts: [[0, 0, 1, 2, 1, 1, 1], [0, 0, 2, 1, 0, 2, 1], [0, 1, 1, 2, 0, 1, 1], [0, 1, 2, 0, 1, 2, 0], [0, 0, 1, 2, 0, 2, 1]] },
  { id: 'market', name: '구름시장 공항', level: '보통', open: false, layouts: [] },
  { id: 'lighthouse', name: '한밤중 등대섬', level: '어려움', open: false, layouts: [] },
];

// 비행기의 흔들림. 보기에만 영향을 주고 규칙에는 쓰지 않는다. 회전은 라디안, 나머지는 화면 비율.
export const FLIGHT = {
  tilt: .13, // 기울기 1칸의 각도
  // hz: 흔들리는 빠르기, damping: 작을수록 오래 출렁인다 (1이면 출렁임 없음)
  spring: {
    roll: { hz: .38, damping: .3 }, pitch: { hz: .5, damping: .32 }, yaw: { hz: .32, damping: .45 }, heave: { hz: .42, damping: .3 },
  },
  gust: { slow: .55, fast: 2.6, roll: .02, pitch: .016, yaw: .014, heave: .05 },
  nudge: {
    forward: { pitch: -.05, heave: .1 }, gear: { pitch: -.06, heave: -.16, yaw: .02 }, flap: { pitch: .055, heave: .14 },
    touchdown: { pitch: -.12, heave: -.3, roll: .05 }, crash: { pitch: -.2, heave: -.4, roll: .3, yaw: .12 },
  },
  danger: 1.5, // 추락 직전까지 기울었을 때 돌풍이 세지는 배수
  ground: .12, // 착륙한 뒤 남는 흔들림
};

// 창밖에 보이는 다른 비행기의 자리. 보기에만 쓴다. 어떤 배치에서도 서로 겹치지 않게 계산해서 정했다.
export const TRAFFIC = {
  near: 4, step: 7, wing: .62, // 같은 칸까지의 거리, 한 칸마다 멀어지는 거리, 날개 반 길이
  // 칸마다 [첫째, 둘째] 비행기의 [가로, 높이]
  lanes: [
    [[-.263, .077], [-.005, .011]], [[.085, .105], [-.407, .019]], [[.218, .005], [-.138, .105]], [[-.42, .005], [-.12, .105]],
    [[.012, .005], [.219, .014]], [[-.215, .005], [.29, .105]], [[-.346, .105], [-.273, .095]],
  ],
};
