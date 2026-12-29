// 배포 중에 옛 파일이 섞여도 저절로 다시 불러와 화면이 뜨는지. 서버를 먼저 켜 둔다.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const br = await chromium.launch(), p = await (await br.newContext({ ignoreHTTPSErrors: true })).newPage();
let old = 2;
await p.route('**/advice.js', r => old-- > 0 ? r.fulfill({ contentType: 'text/javascript', body: 'export const WHY = {};' }) : r.continue());
await p.goto(process.env.URL || 'http://localhost:8787');
await p.waitForSelector('[data-do=create]', { timeout: 20000 });
assert.ok(old < 0); assert.equal(await p.evaluate(() => sessionStorage.getItem('retry')), null);
console.log('섞인 버전에서 복구 확인'); await br.close();
