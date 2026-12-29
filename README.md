# 안개 속 활주로

기장과 부기장이 각자 폰으로 접속해, 주사위를 나눠 놓으며 안개 속 섬 공항에 비행기를 내리는 2인 협동 게임. 그림과 문구는 모두 새로 만들었습니다.

- 로그인 없이 방 번호 6자리로 들어갑니다. 연결이 끊겨도 같은 자리로 돌아오고, 다른 폰에서 방 번호를 넣으면 끊긴 자리를 이어받습니다.
- 상대의 남은 주사위 눈은 서버가 보내지 않습니다. 개수만 보냅니다.
- 혼자 하는 연습 라운드가 있습니다.

## 실행

```sh
npm install
npm run dev      # http://localhost:8787
npm test         # 규칙과 봇 테스트
npm run bot      # 자동 플레이 1,000판: 성공률과 실패 원인
npm run e2e      # 브라우저 2개로 착륙과 재접속까지 (dev 서버를 켠 상태에서)
node test/lesson.mjs  # 연습 라운드
npm run deploy   # Cloudflare Workers에 배포
```

`e2e`와 `lesson`은 Playwright가 설치된 환경에서 돌립니다. GitHub 연동으로 배포하려면 Cloudflare의 Workers & Pages에서 이 저장소를 연결하고, 배포 명령을 `npx wrangler deploy`로 둡니다.

## 구조

| 파일 | 역할 |
|---|---|
| `public/config.js` | 모든 수치, 공항, 비행기 배치, 인물 이름 |
| `public/engine.js` | 규칙 엔진 (서버, 화면, 봇이 함께 사용) |
| `public/app.js`, `style.css` | 화면 |
| `public/art.js` | 계기판 그림 (SVG) |
| `public/sky.js` | 창밖 풍경 (WebGL 셰이더) |
| `public/advice.js` | "왜 여기에 놓지?"에 답하는 짧은 안내 문구 |
| `public/flight.js` | 비행기의 흔들림 (돌풍 + spring-damper). 세기는 `config.js`의 `FLIGHT` |
| `worker.js` | 방 서버 (Durable Object). 2주 동안 쓰지 않은 방은 지움 |
| `bot/` | 자동 플레이 봇, 깰 수 없는 배치 검사, 보고서 |

## 규칙에서 정해 둔 것

- 기울기와 엔진은 두 번째 주사위를 놓는 즉시 판정합니다. 마지막 라운드의 제동은 라운드가 끝날 때 봅니다.
- 전진할 때 떠나는 칸과 지나가는 칸에 비행기가 있으면 충돌합니다. 도착한 칸에 있는 것은 괜찮습니다.
- 커피는 1~6 범위 안에서 여러 잔을 한 번에 쓸 수 있습니다. 커피 칸에 놓을 때는 쓸 수 없습니다.
- 커피 없이 놓을 수 있는 주사위가 하나도 없을 때만 주사위를 내려놓을 수 있습니다.
