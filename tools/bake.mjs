// 조종석 내부를 미리 그려 public/cabin/ 에 담는다(baked lighting). 폰은 그림만 띄우므로 가볍다.
// 쓰는 법: npm run bake  (빠른 미리보기: npm run bake -- 390 0,6). 네 번째 값으로 이름이 그 글자로 시작하는 것만 굽는다
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { SHAPES } from '../public/cabin.js';
const { chromium } = createRequire(import.meta.url)('playwright');
const [width = 900, places = '0,1,2,3,4,5,6', out = new URL('../public/cabin/', import.meta.url).pathname, only = ''] = process.argv.slice(2);
// 공항마다 창으로 들어오는 빛의 색
const LIGHT = [[.52, .63, .82], [.95, .56, .42], [.30, .40, .66], [.95, .78, .50], [.44, .52, .58], [.26, .74, .60], [.58, .34, .27]];
const frag = readFileSync(new URL('./cabin.frag', import.meta.url), 'utf8');

// 하늘빛에 대해 색이 선형이라, 하늘빛이 없을 때와 1일 때 두 번만 그려서 공항별 색을 섞는다
async function render({ frag, wide, W, ratio, home, lights }) {
  const H = Math.round(W * ratio), SS = 2, w = W * SS, h = H * SS, TILE = 60;
  const c = document.createElement('canvas'); c.width = w; c.height = TILE; const gl = c.getContext('webgl', { antialias: false });
  const pr = gl.createProgram(), add = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(pr, x); };
  add(gl.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position=vec4(a,0.,1.); }'); add(gl.FRAGMENT_SHADER, frag); gl.linkProgram(pr); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'a'); gl.vertexAttribPointer(gl.getAttribLocation(pr, 'a'), 2, gl.FLOAT, false, 0, 0);
  const at = n => gl.getUniformLocation(pr, n); gl.uniform2f(at('uRes'), w, h); gl.uniform1f(at('uH'), ratio); gl.uniform1f(at('uHome'), home);
  const passes = [0, 1].map(sky => { // 두 배 크기로 그려 줄인다: supersampling
    gl.uniform3f(at('uSky'), sky, sky, sky); const sum = new Float32Array(W * H * 4), buf = new Uint8Array(w * TILE * 4);
    for (let y0 = 0; y0 < h; y0 += TILE) {
      gl.uniform2f(at('uOff'), 0, y0); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, w, TILE, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      for (let y = 0; y < TILE && y0 + y < h; y++) for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4, o = ((H - 1 - ((y0 + y) >> 1)) * W + (x >> 1)) * 4, a = buf[i + 3] / 255;
        for (let k = 0; k < 3; k++) sum[o + k] += (buf[i + k] / 255) ** 2 * 2 * a / 4;
        sum[o + 3] += a / 4;
      }
    }
    return sum;
  });
  const pic = document.createElement('canvas'); pic.width = W; pic.height = H; const pen = pic.getContext('2d');
  return lights.map(l => {
    const im = pen.createImageData(W, H), d = im.data, [p0, p1] = passes;
    for (let i = 0; i < d.length; i += 4) {
      const a = p0[i + 3]; if (a < .004) continue;
      const x = (i / 4 % W) / W * 2 - 1, y = (Math.floor(i / 4 / W) / H * 2 - 1) * ratio, dim = 1 - .16 * (x * x + y * y), grain = (Math.random() - .5) * (wide ? 1 : 3);
      for (let k = 0; k < 3; k++) { const v = (p0[i + k] + (p1[i + k] - p0[i + k]) * l[k]) / a; d[i + k] = (1 - Math.exp(-v * 2.3)) ** .86 * dim * 255 + grain; }
      d[i + 3] = a * 255;
    }
    pen.putImageData(im, 0, 0); return pic.toDataURL('image/webp', wide ? .74 : .86).split(',')[1];
  });
}
const b = await chromium.launch(), list = places.split(',').map(Number);
await Promise.all(Object.entries(SHAPES).filter(([n]) => n.startsWith(only)).map(async ([name, ratio]) => {
  const page = await b.newPage(); page.setDefaultTimeout(0);
  const pics = await page.evaluate(render, { frag, W: Math.round(width * (!name.startsWith('wide') ? 1 : name.includes('home') ? 1.4 : 2)), wide: name.startsWith('wide'), ratio, home: name.includes('home') ? 1 : 0, lights: list.map(i => LIGHT[i]) });
  pics.forEach((p, i) => { const buf = Buffer.from(p, 'base64'); writeFileSync(`${out}/${name}-${list[i]}.webp`, buf); console.log(name, list[i], Math.round(buf.length / 1024) + 'KB'); });
}));
await b.close();
