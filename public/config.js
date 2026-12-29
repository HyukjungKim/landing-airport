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
