# 안개 속 활주로

기장과 부기장이 각자 폰으로 접속해, 주사위를 나눠 놓으며 안개 속 섬 공항에 비행기를 내리는 2인 협동 게임. 그림과 문구는 모두 새로 만들었습니다.

- 로그인 없이 방 번호 6자리로 들어갑니다. 연결이 끊겨도 같은 자리로 돌아오고, 다른 폰에서 방 번호를 넣으면 끊긴 자리를 이어받습니다.
- 상대의 남은 주사위 눈은 서버가 보내지 않습니다. 개수만 보냅니다.
- 혼자 해볼 수 있습니다: 따라 하는 연습 세 가지(기본 조작, 브레이크와 착륙, 날개와 부기장)와, 컴퓨터가 옆자리를 맡는 한 판.

## 실행

```sh
npm install
npm run dev      # http://localhost:8787
npm test         # 규칙과 봇 테스트
npm run bot      # 자동 플레이 1,000판: 성공률과 실패 원인
npm run e2e      # 브라우저 2개로 착륙과 재접속까지 (dev 서버를 켠 상태에서)
node test/lesson.mjs  # 연습 세 가지와 컴퓨터와 끝까지 날기
node test/mixed.mjs   # 배포 중 파일이 섞였을 때 복구
node test/sound.mjs   # 소리가 나고 꺼지는지, 효과음마다 크기가 알맞은지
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
| `public/sound.js` | 배경음과 효과음. 실제 녹음에 합성한 소리를 섞는다 |
| `public/sound/` | 녹음 15개(합쳐서 약 630KB). 출처는 아래 '소리 출처' |
| `public/flight.js` | 비행기의 흔들림 (돌풍 + spring-damper). 세기는 `config.js`의 `FLIGHT` |
| `worker.js` | 방 서버 (Durable Object). 2주 동안 쓰지 않은 방은 지움 |
| `public/bot.js` | 자동 플레이 봇. 혼자 날 때 옆자리를 맡는다 |
| `bot/` | 봇끼리 여러 판 돌리기, 깰 수 없는 배치 검사, 보고서 |

## 규칙에서 정해 둔 것

- 공항은 6곳이고 뒤로 갈수록 어렵습니다. 번외로 공포 공항이 하나 있습니다. 배치와 날씨, 비행 길이는 `public/config.js`에서 정합니다.
- 강풍은 기울기를 정할 때 정해진 칸만큼 더 기울게 하고, 번개는 장치 하나를 한 라운드 동안 못 쓰게 합니다. 이번 라운드의 날씨는 작전 회의 때 둘 다 알고, 앞으로 올 날씨는 서버가 보내지 않습니다.
- 폐공항의 가짜 비행기는 한 사람에게만 정체를 알려 줍니다. 상대에게 보내는 상태에는 진짜처럼 섞여 있어, 엿봐도 알 수 없습니다.
- 번개는 첫 라운드와 마지막 라운드를 빼고 장치마다 한 번씩 칩니다.
- 기울기와 엔진은 두 번째 주사위를 놓는 즉시 판정합니다. 마지막 라운드의 제동은 라운드가 끝날 때 봅니다.
- 전진할 때 떠나는 칸과 지나가는 칸에 비행기가 있으면 충돌합니다. 도착한 칸에 있는 것은 괜찮습니다.
- 커피는 1~6 범위 안에서 여러 잔을 한 번에 쓸 수 있습니다. 커피 칸에 놓을 때는 쓸 수 없습니다.
- 커피 없이 놓을 수 있는 주사위가 하나도 없을 때만 주사위를 내려놓을 수 있습니다.

## 조종석 그림

창틀과 천장 스위치판은 `tools/cabin.frag`를 미리 그려 둔 그림(`public/cabin/`)이다. 모양이나 빛을 고치면 `npm run bake`로 다시 만든다.

## 화면 크기

폰 화면(`style.css`)이 기준이다. 태블릿과 컴퓨터용 배치는 `wide.css`에만 두며 폰에서는 켜지지 않는다. 큰 화면으로 검사하려면 `SCREENS=1280x650,820x1106 npm run e2e`.

## 소리 출처

모두 위키미디어 공용(Wikimedia Commons)의 PDsounds.org 모음에서 받았고, 만든 사람이 저작권을 포기한(퍼블릭 도메인) 녹음이다. 필요한 부분만 잘라 크기를 맞췄다.

| 파일 | 원본 | 만든 사람 | 쓰이는 곳 |
|---|---|---|---|
| `cabin` | [Sound in air plane 1.ogg](https://commons.wikimedia.org/wiki/File:Sound_in_air_plane_1.ogg) | ezwa | 비행기 안 배경 |
| `rain` | [Rain against the window.ogg](https://commons.wikimedia.org/wiki/File:Rain_against_the_window.ogg) | Cori Samuel | 폭풍 공항의 비 |
| `thunder1~3` | [Storm thunderbolts.ogg](https://commons.wikimedia.org/wiki/File:Storm_thunderbolts.ogg) | stephan | 천둥 |
| `breath` | [Windy breath.ogg](https://commons.wikimedia.org/wiki/File:Windy_breath.ogg) | stilgar | 공포 공항의 숨소리 |
| `rumble` | [Earthquake.ogg](https://commons.wikimedia.org/wiki/File:Earthquake.ogg) | igel457 | 활주로를 달리는 울림, 추락 |
| `static` | [Radio short wave frequency.ogg](https://commons.wikimedia.org/wiki/File:Radio_short_wave_frequency.ogg) | stephan | 무전 잡음 |
| `motor` | [Hydraulic lift down.ogg](https://commons.wikimedia.org/wiki/File:Hydraulic_lift_down.ogg) | stephan | 바퀴, 날개 플랩 |
| `metal` | [Metal drop thump.ogg](https://commons.wikimedia.org/wiki/File:Metal_drop_thump.ogg) | stephan | 바퀴가 걸리는 소리, 추락 |
| `latch` | [Rusty metal door clasp.ogg](https://commons.wikimedia.org/wiki/File:Rusty_metal_door_clasp.ogg) | stephan | 브레이크, 플랩 걸쇠 |
| `thud` | [Dull thud.ogg](https://commons.wikimedia.org/wiki/File:Dull_thud.ogg) | Gregory Weir | 주사위 |
| `creak1` | [Door handle creaking.ogg](https://commons.wikimedia.org/wiki/File:Door_handle_creaking.ogg) | stephan | 공포 공항의 삐걱임 |
| `creak2` | [Creaky wooden casket.ogg](https://commons.wikimedia.org/wiki/File:Creaky_wooden_casket.ogg) | stephan | 공포 공항의 삐걱임 |
| `clap` | [Applause ii.ogg](https://commons.wikimedia.org/wiki/File:Applause_ii.ogg) | Thore | 착륙 성공 박수 |
