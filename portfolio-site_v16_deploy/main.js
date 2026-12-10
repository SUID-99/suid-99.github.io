/* 내용은 content.js에 있다. 이 파일은 화면과 동작만 맡는다 */
let CONTENT = window.SITE_CONTENT;
let EDITING = false;          // editor.js가 켠다
const ASSETS = {};            // 저장 전 새 이미지: 경로 → 임시 주소
let projects = [], research = [];
var ACT = {};   // v16: 지금 고른 다이얼 (생성 중에도 읽을 수 있게 var)
function loadLists() {
  projects = CONTENT.projects.filter(p => !p.hidden);
  research = CONTENT.research.filter(p => !p.hidden);
}
loadLists();
const isLocked = it => !!it?.locked && !EDITING;   // v14: 공개 전 프로젝트 (다이얼에서 잠금, 열리지 않음)

/* ═══ 공통 ═══════════════════════════════════════════════ */
const $ = id => document.getElementById(id);
const pad = n => String(n).padStart(2, '0');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/* ═══ 색과 빛 — CONTENT.theme. 없는 값은 아래 기본값 ═══ */
const PRESETS = {
  'Ice Blue':     { core: '#cfdcf0', mid: '#7187a8', outer: '#24344c', line: '#e8eff9' },
  'Lime → Amber': { core: '#f2ff5a', mid: '#b9c634', outer: '#37400f', line: '#f2ff5a', end: { core: '#ffb056', mid: '#c97a2c', outer: '#46260c', line: '#ffb056' } },
  'Ember':        { core: '#ffd2b0', mid: '#d0623a', outer: '#45160f', line: '#ffe6d6' },
  'Violet':       { core: '#e2d4ff', mid: '#8467c9', outer: '#2b1d52', line: '#efe8ff' },
  'Mono':         { core: '#ffffff', mid: '#8c8c8c', outer: '#2c2c2c', line: '#ffffff' },
};
const THEME0 = {
  bg: '#000000', linked: true, project: PRESETS['Ice Blue'], research: PRESETS['Ice Blue'], disc: true,
  glow: 1, spread: 1,
  focus: { range: 18, blur: 5, fade: 66 },   // 초점: 또렷한 각도, 바깥 흐림(px), 사라지는 각도
  flow: { blur: 14, dim: 0.7, width: 20 },
  thumb: { feather: 0.25, noise: 0.18, grain: 1, move: false, r: 60, at: 615 },
};
function theme() {
  const t = CONTENT.theme || {};
  return { ...THEME0, ...t, focus: { ...THEME0.focus, ...t.focus }, flow: { ...THEME0.flow, ...t.flow }, thumb: { ...THEME0.thumb, ...t.thumb } };
}
let T = theme();
const rgbCache = {};
const rgb = h => rgbCache[h] ||= [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) || 0);
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const css = (c, a = 1) => `rgba(${c.map(Math.round).join()},${a})`;
const TONES = ['core', 'mid', 'outer', 'line'];
/* 다이얼의 한 위치에서의 색. 항목별 색 > 이어지는 색 > 기본 색 */
function colorsAt(type, items, pos) {
  const base = T.linked ? T.project : T[type], n = items.length;
  const of = i => {
    const own = items[i].color, t = base.end && n > 1 ? i / (n - 1) : 0, o = {};
    for (const x of TONES) o[x] = own ? rgb(own[x]) : t ? mix(rgb(base[x]), rgb(base.end[x]), t) : rgb(base[x]);
    return o;
  };
  const p = Math.max(0, Math.min(n - 1, pos)), a = Math.floor(p), b = Math.min(n - 1, a + 1), A = of(a), B = of(b), o = {};
  for (const x of TONES) o[x] = mix(A[x], B[x], p - a);
  return o;
}
function applyTheme() {
  T = theme();
  const st = document.documentElement.style, f = T.flow;
  st.setProperty('--paper', T.bg);
  const fo = T.focus, at = a => 50 * Math.sin(Math.min(90, a) * Math.PI / 180);      // 각도 → 다이얼 높이의 %
  st.setProperty('--fo-blur', fo.blur + 'px');
  st.setProperty('--fo-a', at(fo.range) + '%'); st.setProperty('--fo-b', at((fo.range + fo.fade) / 2) + '%'); st.setProperty('--fo-c', at(fo.fade) + '%');
  st.setProperty('--edge-blur', f.blur + 'px'); st.setProperty('--edge-dim', f.dim); st.setProperty('--edge-w', f.width + 'vw');
}
applyTheme();

/* 필름 입자 무늬 (한 번만 만든다) */
const NOISE = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 160;
  const g = c.getContext('2d'), d = g.createImageData(160, 160);
  for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.random() < 0.5 ? 0 : 255; d.data[i + 3] = Math.random() ** 1.5 * 255; }
  g.putImageData(d, 0, 0);
  return c.toDataURL();
})();

/* ═══ 요소별 서식 — CONTENT.styles[키]. 길이는 화면 높이의 %(vh) ═══ */
const narrow = matchMedia('(max-width:760px)');
const k = key => ` data-k="${esc(key)}"`;
const styleOf = key => CONTENT.styles[key] || {};
const imgURL = src => ASSETS[src] || src;

function applyStyle(el) {
  if (el instanceof SVGElement) return;
  const key = el.dataset.k, s = styleOf(key), st = el.style, m = narrow.matches;   // 좁은 화면은 자동 배치
  const len = v => v == null || m ? '' : v + 'vh';
  st.translate = m || (s.x == null && s.y == null) ? '' : `${s.x || 0}vh ${s.y || 0}vh`;
  st.width = len(s.w); st.maxWidth = s.w != null && !m ? 'none' : '';
  st.fontSize = len(s.fs);
  st.fontWeight = s.fw || ''; st.lineHeight = s.lh || ''; st.color = s.color || ''; st.textAlign = s.align || '';
  st.letterSpacing = s.ls == null ? '' : s.ls + 'em';
  if (el.tagName === 'FIGURE') {
    st.height = len(s.h);
    st.aspectRatio = s.w != null && s.h != null && !m ? 'auto' : '';
    cropFigure(el);
  }
  if (el.classList.contains('dial')) {
    const side = el.parentElement;
    st.width = '';
    side.style.setProperty('--scale', m ? 1 : s.scale || 1);
    side.style.setProperty('--dial-fs', s.dfs ? s.dfs + 'px' : '');
  }
}
function applyStyles(root = document) { root.querySelectorAll('[data-k]').forEach(applyStyle); }
narrow.addEventListener('change', () => { applyStyles(); if (typeof rebuild === 'function') rebuild(); });   // v16: 폰 ↔ PC 배치 다시

/* 이미지가 액자를 채우는 크기를 1로 보고 z배. px·py는 남는 부분을 나누는 비율(0~1) */
function cropBox(im, frameRatio) {
  const ir = im.w / im.h, W = Math.max(1, ir / frameRatio) * (im.z || 1), H = W * frameRatio / ir;
  return { W, H, x: -(W - 1) * (im.px ?? 0.5), y: -(H - 1) * (im.py ?? 0.5) };
}
function imageOf(key) {
  const t = /^home\/thumb-(.+)$/.exec(key), b = /^r\/([^/]+)\/body\/([^/]+)\/f0$/.exec(key);
  if (t) return CONTENT.projects.find(p => p.id === t[1])?.image;
  if (b) return CONTENT.research.find(p => p.id === b[1])?.body.find(x => x.id === b[2])?.img;
  const m = /^p\/([^/]+)\/m\/([^/]+)\/f(\d)$/.exec(key);
  return m && CONTENT.projects.find(p => p.id === m[1])?.media.find(b => b.id === m[2])?.images?.[m[3]];
}
function frameRatio(fig) {
  const s = styleOf(fig.dataset.k), im = imageOf(fig.dataset.k);
  return s.w != null && s.h != null && !narrow.matches ? s.w / s.h : im.w / im.h;
}
function cropFigure(fig) {
  const im = imageOf(fig.dataset.k), el = fig.querySelector('img');
  if (!im || !el) return;
  const wide = fig.classList.contains('still') || fig.classList.contains('cropping') ? 1 : 1.06;   // 시차가 있는 액자는 안쪽이 6% 넓다
  const c = cropBox(im, frameRatio(fig) * wide);
  Object.assign(el.style, { width: c.W * 100 + '%', height: c.H * 100 + '%', left: c.x * 100 + '%', top: c.y * 100 + '%' });
}

/* ═══ 1. 다이얼 렌더링 ═══════════════════════════════════ */
const STEP_DEG = 16;   // 항목 간격(도). 항목 하나에 이름 하나, 반복 없음
const MINOR = 4;       // 항목 사이를 나누는 수(4 = 잔눈금 3개)
const ARC = 540;       // 바깥 호의 반지름 (다이얼 반지름 = 500)

function thumbImage(im, cx, r) {
  const c = cropBox(im, 1), d = 2 * r;
  return `<image href="${esc(imgURL(im.src))}" x="${cx - r + c.x * d}" y="${-r + c.y * d}" width="${c.W * d}" height="${c.H * d}" preserveAspectRatio="none"/>`;
}

function lockThumb(it, cx, r) {
  const s = r / 60;   // 자물쇠: 몸통 + 고리 (가는 선)
  return `<g class="lock" transform="translate(${cx} ${-8 * s}) scale(${s})"><rect x="-11" y="-4" width="22" height="17"/><path d="M-6.5 -4v-6a6.5 6.5 0 0 1 13 0v6"/></g>
    <text class="lock-t" x="${cx}" y="${26 * s}" text-anchor="middle">${esc((it.lockNote || 'Coming soon').toUpperCase())}</text>`;
}

class Dial {
  constructor({ root, type, label, items, side }) {
    Object.assign(this, { root, type, label, items, side });
    this.bottom = narrow.matches;   // v16: 폰 = 아래 반원 (왼쪽 모양을 CSS로 -90° 돌림)
    this.n = items.length;
    this.step = this.bottom ? Math.max(28, 2.8 * Math.max(...items.map(it => (it.dial || it.title).length))) : Math.min(STEP_DEG, 85 / Math.max(1, this.n - 1));   // 많아져도 전부 화면 안에 (폰은 넓게)
    this.lean = this.hint = 0;        // 손대기 전 살짝 기우는 양 / 기울 방향
    this.spin = 0;                    // 온보딩에서 더 돌아가 있는 양(칸)
    this.reveal = 1e3;                // 온보딩에서 켜진 범위(도)
    this.pos = this.target = 0;       // 단위: 항목 칸. 가운데에 걸린 위치
    this.index = -1;
    this.heat = 0.5; this.vel = 0; this.peak = 0; this.peakGoal = 0; this.flare = 0.6;   // 빛: 밝기, 도는 속도, 밝은 쪽, 선택 자리에 맺히는 세기
    this.build();
    this.paint();
  }

  build() {
    const left = this.side === 'left' || this.bottom, s = left ? 1 : -1;
    const angle = n => left ? n * this.step : 180 - n * this.step;   // 둘 다 다음 항목이 아래에 온다
    const flip = left ? '' : 'transform="rotate(180)"';
    const anchor = left ? 'end' : 'start';
    let marks = '';
    const extra = Math.ceil(100 / this.step) * MINOR;                // 항목 바깥으로도 눈금을 잇는다
    for (let m = -extra; m <= (this.n - 1) * MINOR + extra; m++) {
      const at = m / MINOR, item = this.items[at];
      marks += item
        ? `<g class="mark item${isLocked(item) ? ' locked' : ''}" data-n="${at}" transform="rotate(${angle(at)})">${this.bottom ? `<text x="428" y="0" transform="rotate(90 428 0)" text-anchor="middle">` : `<text x="${500 * s}" y=".35em" text-anchor="${anchor}" ${flip}>`}${esc(item.dial || item.title)}</text></g>`
        : `<g class="mark" data-n="${at}" transform="rotate(${angle(at)})"><line x1="${this.bottom ? 482 : 464}" x2="500"/></g>`;
    }
    this.thumbPx = T.thumb.r;
    const thumbs = this.type !== 'project' ? '' : this.items.map((it, i) => {
      const r = T.thumb.r, cx = T.thumb.at * s, o = { ...T.thumb, ...it.thumb }, f = Math.max(0.002, o.feather), id = `th-${i}`;
      const stops = [0, 0.25, 0.5, 0.75, 1].map(x => `<stop offset="${(1 - f + f * x).toFixed(4)}" stop-color="#fff" stop-opacity="${(0.5 + 0.5 * Math.cos(Math.PI * x)).toFixed(3)}"/>`).join('');
      const g = 160 * o.grain * 0.45;
      return `<g class="thumb" data-n="${i}" transform="rotate(${angle(i)})">
        <defs><radialGradient id="${id}-g">${stops}</radialGradient>${isLocked(it) ? `<filter id="${id}-b" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="${(r * 0.02).toFixed(2)}"/></filter>` : ''}
        <mask id="${id}-m" maskUnits="userSpaceOnUse" x="${cx - r}" y="${-r}" width="${2 * r}" height="${2 * r}"><circle cx="${cx}" cy="0" r="${r}" fill="url(#${id}-g)"/></mask>
        <pattern id="${id}-n" class="grain" patternUnits="userSpaceOnUse" width="${g}" height="${g}"><image href="${NOISE}" width="${g}" height="${g}" preserveAspectRatio="none"/></pattern></defs>
        <g ${flip}><g mask="url(#${id}-m)"><circle class="thumb-bg" cx="${cx}" r="${r}"/>${isLocked(it) && it.image ? `<g filter="url(#${id}-b)">${thumbImage(it.image, cx, r)}</g><circle class="soon-dim" cx="${cx}" r="${r}"/><text class="soon-t" x="${cx}" y=".35em" text-anchor="middle">${esc((it.lockNote || 'Coming soon').toUpperCase())}</text>` : isLocked(it) ? lockThumb(it, cx, r) : it.image ? thumbImage(it.image, cx, r) : `<text x="${cx}" y=".35em" text-anchor="middle">${pad(i + 1)}</text>`}
        ${o.noise > 0 ? `<circle cx="${cx}" r="${r}" fill="url(#${id}-n)" opacity="${o.noise}"/>` : ''}</g>
        <circle class="thumb-hit"${k(`home/thumb-${it.id}`)} cx="${cx}" r="${r}"/></g></g>`;
    }).join('');
    this.root.innerHTML = `
      <div class="dial"${k(`home/dial-${this.type}`)} tabindex="0" role="spinbutton" aria-label="${esc(this.label)}" aria-valuemin="1" aria-valuemax="${this.n}">
        <canvas class="glow" width="620" height="620" aria-hidden="true"></canvas>
        <svg viewBox="-500 -500 1000 1000" aria-hidden="true">
          <defs><radialGradient id="disc-${this.type}"><stop offset="0" stop-color="#0d0e10"/><stop offset=".8" stop-color="#08090a"/><stop offset="1" stop-color="#020203"/></radialGradient>
          ${['dim', 'lit'].map(n => `<linearGradient id="${n}-${this.type}" gradientUnits="userSpaceOnUse" x1="0" y1="${-ARC}" x2="0" y2="${ARC}">${this.fadeStops()}</linearGradient>`).join('')}
          <linearGradient id="hot-${this.type}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-opacity="0"/><stop offset=".5"/><stop offset="1" stop-opacity="0"/></linearGradient></defs>
          <g${left ? '' : ' transform="scale(-1 1)"'}><path class="disc" fill="url(#disc-${this.type})"/><path class="arc" stroke="url(#dim-${this.type})"/><path class="arc lit" stroke="url(#lit-${this.type})"/><path class="arc hot" stroke="url(#hot-${this.type})"/></g>
          <g class="ring">${marks}${thumbs}</g></svg>
        <i class="lens" aria-hidden="true"></i><i class="lens far" aria-hidden="true"></i>
      </div>
      <div class="dial-label"${k(`home/label-${this.type}`)}><b>${esc(this.label)}</b><span></span></div>`;
    this.el = this.root.querySelector('.dial');
    this.ring = this.root.querySelector('.ring');
    this.glow = this.root.querySelector('.glow').getContext('2d');
    [this.disc, this.arc, this.arcLit, this.arcHot] = this.root.querySelectorAll('.disc,.arc');
    this.hotStops = [...this.root.querySelectorAll(`#hot-${this.type} stop`)];
    this.dimStops = [...this.root.querySelectorAll(`#dim-${this.type} stop`)]; this.litStops = [...this.root.querySelectorAll(`#lit-${this.type} stop`)];
    this.grains = [...this.root.querySelectorAll('.grain')];
    this.disc.style.display = T.disc ? '' : 'none';
    this.labels = [...this.root.querySelectorAll('.mark.item text')];
    this.marks = [...this.root.querySelectorAll('.mark')].map(el => ({ el, k: +el.dataset.n }));
    this.thumbs = [...this.root.querySelectorAll('.thumb')].map(el => ({ el, k: +el.dataset.n }));
    this.tickEls = [...this.root.querySelectorAll('.mark.item')];
    this.counter = this.root.querySelector('.dial-label span');
  }

  paint() {
    const at = this.pos + this.lean + this.spin;
    this.ring.setAttribute('transform', `rotate(${at * this.step * (this.side === 'left' || this.bottom ? -1 : 1)})`);
    const tone = colorsAt(this.type, this.items, at);
    this.paintLight(at, tone);
    const white = [255, 255, 255], base = `var(--dial-fs,17px)`;
    // 가운데에서 멀수록 어둡게, 빛에 가까울수록 빛의 색으로
    for (const { el, k } of this.marks) {
      const d = Math.abs(k - at) * this.step;
      const name = el.classList.contains('item'), near = Math.max(0, 1 - d / (name ? T.focus.fade + 4 : T.focus.fade));
      const lit = Math.max(0, Math.min(1, (this.reveal - d) / 8));
      el.style.opacity = ((name ? near ** 1.25 : near * near) * lit).toFixed(3);   // 이름은 눈금보다 덜 옅게
      const hot = Math.max(0, 1 - d / 22), t = el.firstElementChild;
      if (t.tagName === 'line') t.style.stroke = css(mix(white, tone.line, Math.min(1, near * 1.2)));
      else t.style.fontSize = hot ? `calc(${base} * ${(1 + 0.22 * hot * hot).toFixed(3)})` : '';
    }
    for (const { el, k } of this.thumbs) {
      const near = Math.max(0, 1 - Math.abs(k - at) / 2.4);
      el.style.opacity = (near * near).toFixed(3);
    }
    const idx = this.clamp(Math.round(this.pos));
    if (idx === this.index) return;
    this.tickEls[this.index]?.classList.remove('on');
    this.tickEls[idx].classList.add('on');
    this.index = idx;
    this.markHint();
    const it = this.items[idx];
    this.counter.textContent = `${pad(idx + 1)} / ${pad(this.n)}`;
    this.root.classList.toggle('on-locked', isLocked(it));
    this.el.setAttribute('aria-valuenow', idx + 1);
    this.el.setAttribute('aria-valuetext', it.title);
    if (this.bottom && ACT.d === this) mSync();   // v16
  }

  /* 가운데 1 → range부터 줄어 fade에서 0 */
  focusAt(deg) { const f = T.focus, x = Math.max(0, Math.min(1, (Math.abs(deg) - f.range) / Math.max(1, f.fade - f.range))); return 1 - x * x * (3 - 2 * x); }
  /* 후광은 선보다 조금 더 멀리까지 남았다가 사라진다 */
  haloAt(deg) { const f = T.focus.fade, a = Math.abs(((deg + 540) % 360) - 180), x = Math.max(0, Math.min(1, (a - f * 0.28) / (f * 0.66))); return 1 - x * x * (3 - 2 * x); }
  fadeStops() {
    let s = '';
    for (let i = 0; i <= 40; i++) { const y = i / 20 - 1; s += `<stop offset="${(i / 40).toFixed(3)}" stop-opacity="${(this.focusAt(Math.asin(y) * 180 / Math.PI) ** 2.2).toFixed(3)}"/>`; }
    return s;
  }
  /* 후광(캔버스)과 원판·호(선). 왼쪽 다이얼 기준으로 그리고 오른쪽은 뒤집는다. 0도가 선택 위치 */
  paintLight(at, tone) {
    const on = Math.max(0, Math.min(1, this.reveal / 70)), I = T.glow * (0.5 + 0.5 * this.heat) * on;
    // 완전한 원호. SVG의 원호 명령이라 각이 지지 않는다
    const pt = a => { const t = a * Math.PI / 180; return `${(ARC * Math.cos(t)).toFixed(2)} ${(ARC * Math.sin(t)).toFixed(2)}`; };
    const path = (from, to) => `M${pt(from)}A${ARC} ${ARC} 0 ${to - from > 180 ? 1 : 0} 1 ${pt(to)}`;
    if (!this.drawn) {
      this.drawn = true;
      this.disc.setAttribute('d', `M${ARC} 0A${ARC} ${ARC} 0 1 1 ${-ARC} 0A${ARC} ${ARC} 0 1 1 ${ARC} 0Z`);
      this.arc.setAttribute('d', path(-110, 110));
      this.arcHot.setAttribute('d', path(-26, 26));
    }
    const from = Math.max(-110, -Math.max(0, at) * this.step);
    this.arcLit.setAttribute('d', from < -0.2 ? path(from, 0) : '');
    const line = css(tone.line);
    const dimC = css(tone.mid); this.dimStops.forEach(s => s.setAttribute('stop-color', dimC)); this.litStops.forEach(s => s.setAttribute('stop-color', line));
    this.arc.style.opacity = (0.6 * on).toFixed(3); this.arcLit.style.opacity = (0.75 * on).toFixed(3);
    this.hotStops.forEach(s => s.setAttribute('stop-color', css(mix(tone.core, [255, 255, 255], 0.35))));
    this.arcHot.style.opacity = on.toFixed(3);

    const g = this.glow, W = g.canvas.width, S = W / 1800;      // 캔버스는 다이얼 지름의 1.8배
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, W);
    if (I < 0.01) return;
    g.setTransform(this.side === 'left' || this.bottom ? S : -S, 0, 0, S, W / 2, W / 2);
    const out = 60 + 250 * T.spread, rad = g.createRadialGradient(0, 0, ARC - 60, 0, 0, ARC + out);
    const k0 = 60 / (60 + out);
    rad.addColorStop(0, css(tone.core, 0));
    rad.addColorStop(k0 * 0.8, css(tone.core, 0.75));
    rad.addColorStop(k0 + (1 - k0) * 0.1, css(tone.mid, 0.6));
    rad.addColorStop(k0 + (1 - k0) * 0.4, css(tone.outer, 0.5));
    rad.addColorStop(k0 + (1 - k0) * 0.7, css(tone.outer, 0.16));
    rad.addColorStop(1, css(tone.outer, 0));
    g.globalAlpha = Math.min(1, I); g.fillStyle = rad; g.fillRect(-900, -900, 1800, 1800);
    // 밝은 쪽(peak)에서 멀수록 어둡게
    g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in';
    const con = g.createConicGradient((this.peak - 180) * Math.PI / 180, 0, 0);
    for (let i = 0; i <= 48; i++) { const a = (i / 48 - 0.5) * 360; con.addColorStop(i / 48, css([0, 0, 0], (0.1 + 0.9 * Math.exp(-(a * a) / (2 * 44 * 44))) * this.haloAt(a + this.peak))); }
    g.fillStyle = con; g.fillRect(-900, -900, 1800, 1800);
    // 휜 자리에 맺히는 빛
    g.globalCompositeOperation = 'lighter';
    const hx = ARC - 4, hr = 90 + 170 * T.spread, hot = g.createRadialGradient(hx, 0, 0, hx, 0, hr);
    const h = Math.min(1, I * (0.55 + 0.45 * this.flare));
    hot.addColorStop(0, css(tone.core, 0.85 * h)); hot.addColorStop(0.16, css(tone.mid, 0.55 * h)); hot.addColorStop(0.5, css(tone.outer, 0.3 * h)); hot.addColorStop(1, css(tone.outer, 0));
    g.fillStyle = hot; g.fillRect(-900, -900, 1800, 1800);
    g.globalCompositeOperation = 'source-over';
  }
  /* 빛의 상태를 한 걸음 옮긴다. 다 가라앉으면 true */
  stepLight(dt) {
    const speed = dt > 0 ? Math.abs(this.pos - (this.last ?? this.pos)) / dt : 0;
    this.last = this.pos;
    const any = Object.values(dials).some(d => d.over), over = this.over || this.drag;
    const heat = over ? 1 : any ? 0.1 : 0.5, flare = 0.6 + (over ? 0.3 : 0) + Math.min(0.6, speed * 130);
    const ease = (a, b, ms) => (calm.matches ? b : a + (b - a) * (1 - Math.exp(-dt / ms)));
    this.heat = ease(this.heat, heat, 260);
    this.flare = ease(this.flare, flare, flare > this.flare ? 70 : 240);
    this.peak = ease(this.peak, over ? this.peakGoal : 0, 180);
    return speed === 0 && Math.abs(heat - this.heat) < 0.004 && Math.abs(flare - this.flare) < 0.003 && Math.abs((over ? this.peakGoal : 0) - this.peak) < 0.05;
  }

  /* 돌리는 동안 썸네일과 설명을 잠깐 보여준다. 커서를 올린 동안은 CSS가 계속 보여준다 */
  peek() {
    this.root.classList.add('peek');
    clearTimeout(this.peekTimer);
    this.peekTimer = setTimeout(() => this.root.classList.remove('peek'), 1600);
  }
}

/* ═══ 2. 다이얼 회전 · 스냅 · 선택 ═══════════════════════ */
const WHEEL_STEP = 100;   // 휠 한 칸(px) = 눈금 한 칸
const SNAP_WAIT = 140;    // 휠이 멈췄다고 보는 시간(ms)
const LEAN = 0.26;         // 올려두면 기우는 양(칸)
const LEAN_PULSE = 0.07;   // 움직이려는 듯 흔들리는 폭(칸)
const HINT_DEAD = 0.06;    // 가운데 위아래 이만큼(반지름 비율)은 반응하지 않는다
const CLICK_SLOP = 4;     // 이보다 적게 움직이면 드래그가 아니라 클릭

Object.assign(Dial.prototype, {
  clamp(v) { return Math.max(0, Math.min(this.n - 1, v)); },
  /* 양 끝을 넘으면 뻑뻑하게 조금만 더 간다 */
  rubber(v) { const c = this.clamp(v), o = v - c; return c + Math.sign(o) * 0.4 * (1 - Math.exp(-Math.abs(o))); },

  /* target을 향해 부드럽게 따라간다. 멈추고 기울 것도 없으면 루프도 멈춘다. */
  run() {
    if (this.raf) return;
    let last = performance.now();
    const loop = now => {
      if (this.dead) return;
      const dt = Math.max(0, now - last); last = now;
      if (!this.drag) {
        const d = this.target - this.pos;
        if (Math.abs(d) < 0.002 || calm.matches) this.pos = this.target;
        else this.pos += d * (1 - Math.exp(-dt / 70));
      }
      const goal = this.leanGoal(now);
      const l = goal - this.lean;
      if (goal === 0 && Math.abs(l) < 0.002) this.lean = 0;
      else this.lean += l * (1 - Math.exp(-dt / 110));
      const calmLight = this.stepLight(dt);
      this.paint();
      this.raf = calmLight && !this.drag && this.pos === this.target && goal === 0 && this.lean === 0 ? 0 : requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  },
  /* 커서가 가운데 아래면 다음, 위면 이전 항목 쪽으로 돌아가려는 듯 기운다 */
  leanGoal(now) {
    if (!this.hint || this.drag || calm.matches || Math.abs(this.target - this.pos) > 0.02) return 0;
    const blocked = this.clamp(this.index + this.hint) === this.index;   // 더 갈 곳이 없으면 거의 안 움직인다
    if (blocked) return this.hint * 0.05;
    return this.hint * (LEAN + LEAN_PULSE * Math.sin((now - this.hintAt) / 190));
  },
  setHint(h) {
    if (h === this.hint) return;
    this.hint = h; this.hintAt = performance.now();
    this.markHint(); this.run();
  },
  markHint() {
    const next = this.hint ? this.tickEls[this.index + this.hint] : null;
    this.tickEls.forEach(t => t.classList.toggle('hint', t === next));
    this.el.dataset.hint = next ? (this.hint > 0 ? 'down' : 'up') : '';
  },
  /* 커서 위치를 다이얼 기준으로. x는 화면 안쪽이 +, 반지름이 1 */
  locate(e) {
    const b = this.el.getBoundingClientRect(), r = b.width / 2;
    if (this.bottom) return { x: -(e.clientY - b.top - r) / r, y: (e.clientX - b.left - r) / r };   // v16: 위 = 안쪽, 오른쪽 = 다음
    const x = (e.clientX - b.left - r) / r * (this.side === 'right' ? -1 : 1);
    return { x, y: (e.clientY - b.top - r) / r };
  },
  /* 입자 움직임: 썸네일이 보이는 동안만, 초당 12번 */
  grainLoop() {
    if (this.grainTimer || !this.grains.length || calm.matches) return;
    if (!this.items.some(it => ({ ...T.thumb, ...it.thumb }).move)) return;
    this.grainTimer = setInterval(() => {
      if (this.dead || !(this.over || this.root.classList.contains('peek'))) { clearInterval(this.grainTimer); this.grainTimer = 0; return; }
      this.grains.forEach((p, i) => { if ({ ...T.thumb, ...this.items[i].thumb }.move) { p.setAttribute('x', Math.random() * 80); p.setAttribute('y', Math.random() * 80); } });
    }, 83);
  },
  denied() {
    this.peek();
    this.root.classList.remove('deny'); void this.root.offsetWidth; this.root.classList.add('deny');
    clearTimeout(this.denyTimer); this.denyTimer = setTimeout(() => this.root.classList.remove('deny'), 700);
  },
  moveTo(t) { this.peek(); this.grainLoop(); this.target = this.clamp(t); this.run(); },
  snap() { this.moveTo(Math.round(this.target)); },
  by(k) { clearTimeout(this.wheelTimer); this.moveTo(Math.round(this.target) + k); },
  select(idx) { clearTimeout(this.wheelTimer); this.moveTo(idx); },
  /* 아직 도는 중이어도 최종 선택될 항목을 연다 */
  open() {
    clearTimeout(this.wheelTimer);
    this.snap();
    if (isLocked(this.items[this.target])) { this.denied(); return; }   // v14: 공개 전
    location.hash = `${this.type}-${pad(this.target + 1)}`;
  },

  bind() {
    const el = this.el;
    this.el.addEventListener('pointerdown', () => setActive(this));
    const wake = v => { this.over = v; document.querySelector('.slogan').classList.toggle('push-' + this.type, v); if (this.type === 'project') this.grainLoop(); for (const d of Object.values(dials)) d.run(); };
    el.addEventListener('pointerenter', () => { setActive(this); wake(true); });
    el.addEventListener('pointerleave', () => { this.setHint(0); wake(false); });
    el.addEventListener('focus', () => setActive(this));

    el.addEventListener('wheel', e => {
      e.preventDefault();
      if (this.drag) return;
      setActive(this);
      const px = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 100 : 1);
      this.target = this.rubber(this.target + Math.max(-1, Math.min(1, px / WHEEL_STEP)));
      this.run();
      clearTimeout(this.wheelTimer);
      this.wheelTimer = setTimeout(() => this.snap(), SNAP_WAIT);
    }, { passive: false });

    el.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      clearTimeout(this.wheelTimer);
      el.setPointerCapture(e.pointerId);
      const r = el.getBoundingClientRect().width / 2;
      this.target = this.pos = this.pos + this.lean; this.lean = 0;   // 돌던 중이면 잡은 자리에서 멈춘다
      const ay = this.bottom ? e.clientX : e.clientY;
      this.drag = { id: e.pointerId, y0: ay, from: this.pos, moved: false, v: 0, y: ay, t: e.timeStamp,
        pxPerStep: r * this.step * Math.PI / 180 };   // 테두리가 손을 따라오는 비율
    });
    el.addEventListener('pointermove', e => {
      if (e.pointerType !== 'touch') {
        const { x, y } = this.locate(e);
        this.peakGoal = Math.max(-30, Math.min(30, Math.atan2(y, Math.max(0.2, x)) * 180 / Math.PI));
        this.run();
        this.setHint(Math.abs(y) < HINT_DEAD ? 0 : Math.sign(y));
      }
      const g = this.drag;
      if (!g || e.pointerId !== g.id) return;
      const ay = this.bottom ? e.clientX : e.clientY, dy = ay - g.y0;
      if (!g.moved && Math.abs(dy) < CLICK_SLOP) return;
      g.moved = true; el.classList.add('dragging');
      const dt = Math.max(1, e.timeStamp - g.t);
      g.v = 0.6 * (-(ay - g.y) / g.pxPerStep / dt) + 0.4 * g.v;   // 칸/ms
      g.y = ay; g.t = e.timeStamp;
      this.pos = this.target = this.rubber(g.from - dy / g.pxPerStep);
      this.run();
    });
    const end = e => {
      const g = this.drag;
      if (!g || e.pointerId !== g.id) return;
      this.drag = null; el.classList.remove('dragging');
      if (g.moved) {
        const fling = e.timeStamp - g.t < 60 ? Math.max(-4, Math.min(4, g.v * 120)) : 0;
        this.moveTo(Math.round(this.target + fling));
      } else if (e.type === 'pointerup') this.clickAt(e);
      else this.snap();
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  },

  /* 가운데에 걸린 눈금이면 열고, 다른 눈금이면 그 항목으로, 빈 곳이면 위아래로 한 칸 */
  clickAt(e) {
    const { x, y } = this.locate(e), now = this.index;
    if (e.target.closest?.('.mark.on')) { this.open(); return; }
    if (Math.hypot(x, y) > 0.6) {
      const i = Math.round(this.pos + Math.atan2(y, x) * 180 / Math.PI / this.step);
      if (i === now) { this.open(); return; }
      if (i >= 0 && i < this.n) { this.select(i); return; }
    }
    this.select(Math.abs(y) < HINT_DEAD ? now : now + Math.sign(y));
  },
});

const dials = {};
function buildDials() {
  for (const d of Object.values(dials)) { d.dead = true; clearInterval(d.grainTimer); clearTimeout(d.wheelTimer); clearTimeout(d.peekTimer); }
  dials.project  = new Dial({ root: $('side-project'),  type: 'project',  label: CONTENT.dials.project.label,  items: projects, side: 'left' });
  dials.research = new Dial({ root: $('side-research'), type: 'research', label: CONTENT.dials.research.label, items: research, side: 'right' });
}
buildDials();
let active;
function setActive(d) {
  active = d; ACT.d = d;
  for (const x of Object.values(dials)) x.root.classList.toggle('active', x === d);
  if (narrow.matches) mSync();   // v16
}
setActive(dials.project);
for (const d of Object.values(dials)) d.bind();

function buildSlogan() {
  document.querySelector('.slogan').innerHTML = CONTENT.slogan.split('\n').map(t => `<span>${esc(t)}</span>`).join('');
}
buildSlogan();
document.querySelector('.slogan').dataset.k = 'home/slogan';

/* 내용이 바뀐 뒤 전체를 다시 그린다 (편집용) */
function rebuild() {
  const at = { project: dials.project.index, research: dials.research.index }, was = active.type, x = flow.el ? flow.x : 0, hadFlow = !!flow.el;
  const scroll = panel.querySelector('.scroll')?.scrollTop || 0;
  loadLists(); applyTheme(); buildSlogan();
  const heat = { project: dials.project.over, research: dials.research.over };
  buildDials();
  for (const d of Object.values(dials)) d.over = heat[d.type];
  for (const d of Object.values(dials)) { d.bind(); d.pos = d.target = d.clamp(at[d.type]); d.paint(); }
  setActive(dials[was]);
  document.querySelector('#main').querySelectorAll('[data-k]').forEach(applyStyle);
  if (!overlay.hidden) {
    route();
    if (hadFlow && flow.el) flowTo(x, true);
    const s = panel.querySelector('.scroll'); if (s) s.scrollTop = scroll;
  }
}

addEventListener('keydown', e => {
  if (!$('overlay').hidden || e.altKey || e.ctrlKey || e.metaKey) return;
  const onControl = e.target.closest?.('a,button');
  if (e.key === 'ArrowDown') active.by(1);
  else if (e.key === 'ArrowUp') active.by(-1);
  else if (e.key === 'ArrowLeft') { setActive(dials.project); dials.project.el.focus({ preventScroll: true }); }
  else if (e.key === 'ArrowRight') { setActive(dials.research); dials.research.el.focus({ preventScroll: true }); }
  else if (e.key === 'Enter' && !onControl && !e.repeat) active.open();
  else return;
  e.preventDefault();
});

/* ═══ 3. 팝업 — 열고 닫기는 모두 URL 해시가 결정한다 ═════ */
const overlay = $('overlay'), panel = $('panel'), main = $('main');
const simple = { about: 'About', contact: 'Contact' };   // v15: Index 없앰
const baseTitle = document.title;
let returnFocus = null;

function parseHash() {
  const h = location.hash.slice(1);
  if (Object.hasOwn(simple, h)) return { type: 'simple', title: simple[h] };
  const m = /^(project|research)-(\d+)$/.exec(h);
  const item = m && dials[m[1]].items[m[2] - 1];
  return item && !isLocked(item) ? { type: m[1], idx: m[2] - 1, item } : null;   // 없는 해시 · 잠긴 항목은 메인
}

function route() {
  const r = parseHash();
  stopBlur(); stopFlow();
  if (!r) {
    if (overlay.hidden) return;
    overlay.hidden = true; main.inert = false; document.title = baseTitle;
    panel.innerHTML = '';
    returnFocus?.focus?.({ preventScroll: true });
    returnFocus = null;
    return;
  }
  if (overlay.hidden) {
    const f = document.activeElement;
    returnFocus = f && f !== document.body ? f : null;
  }
  const title = r.item ? r.item.title : r.title;
  const head = `<button class="close" type="button">닫기</button><h2 id="panel-title">${esc(title)}</h2>`;
  if (r.type === 'simple') {
    panel.innerHTML = head.replace('>닫기<', '>Close<') + simpleHTML(location.hash.slice(1));   // v15: 영어 페이지
  } else {
    setActive(dials[r.type]);
    dials[r.type].select(r.idx);      // 새로고침으로 열려도 다이얼이 같은 항목을 가리킨다
    panel.innerHTML = r.type === 'project' ? (narrow.matches && !EDITING ? feedHTML(r.idx) : projectHTML(r.idx))
      : `${head.replace('<h2 ', `<h2${k(`r/${r.item.id}/title`)} `)}<p class="desc"${k(`r/${r.item.id}/desc`)}>${esc(r.item.desc)}</p><div class="scroll" tabindex="0" aria-label="본문"><div class="body">${r.item.body.map(p => researchCell(r.item, p)).join('')}</div></div>`;
  }
  panel.classList.toggle('research', r.type === 'research');
  panel.classList.toggle('simple', r.type === 'simple');
  panel.classList.toggle('m-feed', !!panel.querySelector('.feed'));
  panel.classList.toggle('project', r.type === 'project');
  overlay.classList.toggle('full', r.type === 'project');
  document.title = `${title} — ${baseTitle}`;
  overlay.hidden = false; main.inert = true; panel.scrollTop = 0;
  if (!EDITING) (panel.querySelector('.scroll, .flow') || panel).focus({ preventScroll: true });
  applyStyles(panel);
  if (r.type === 'research' && !EDITING && !narrow.matches) startBlur();   // v16: 폰은 커서가 없어 흐림 끔
  if (r.type === 'project') { if (panel.querySelector('.feed')) startFeed(r.idx); else startFlow(); }
}

/* v15 · About / Contact */
function simpleHTML(key) {
  const c = CONTENT[key]; if (!c) return '';
  const lede = c.lede ? `<p class="lede">${esc(c.lede)}</p>` : '';
  if (key === 'contact') return `${lede}<dl class="info contact">${c.rows.map(r => `<dt>${esc(r.k)}</dt><dd>${r.href ? `<a href="${esc(r.href)}">${esc(r.v)}</a>` : esc(r.v)}</dd>`).join('')}</dl>`;
  const grp = g => `<section class="grp"><h3>${esc(g.head)}</h3>${g.items ? g.items.map(it => `<div class="it"><b>${esc(it.t)}</b><span class="d">${esc(it.d || '')}</span>${it.s ? `<p>${esc(it.s)}</p>` : ''}</div>`).join('') : ''}${g.list ? `<ul>${g.list.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${g.note ? `<p class="note">${esc(g.note)}</p>` : ''}</section>`;
  return `${lede}<div class="info about">${c.groups.map(grp).join('')}</div>`;
}

function researchCell(it, p) {
  const B = `r/${it.id}/body/${p.id}`;
  if (!p.img) return `<p class="${p.kind === 'head' ? 'rh' : p.kind === 'small' ? 'rs' : ''}" data-block="${esc(B)}"${k(B)}>${esc(p.t)}</p>`;
  return `<div class="rimg${p.full ? ' full' : ''}" data-block="${esc(B)}"${k(B)}><figure class="still"${k(`${B}/f0`)} data-mk="${esc(B)}" style="--r:${(p.img.w / p.img.h).toFixed(4)}"><div class="inner"><img src="${esc(imgURL(p.img.src))}" alt="${esc(p.img.alt || p.cap || it.title)}" draggable="false" decoding="async"></div></figure>${p.cap || EDITING ? `<p class="cap"${k(`${B}/cap`)}>${esc(p.cap)}</p>` : ''}</div>`;
}

function closePanel() {
  try { history.pushState(null, '', location.pathname + location.search); }
  catch { location.hash = ''; }       // 파일로 열었을 때 막히는 브라우저 대비
  route();
}

addEventListener('hashchange', () => { intro.finish(); route(); });
/* 팝업 안에서 글자를 긁다가 바깥에서 손을 떼도 닫히지 않게, 누른 곳도 바깥이어야 닫는다 */
let pressedOutside = false;
overlay.addEventListener('pointerdown', e => { pressedOutside = e.target === overlay; });
overlay.addEventListener('click', e => {
  if ((e.target === overlay && pressedOutside) || e.target.closest('.close')) closePanel();
});
addEventListener('keydown', e => { if (e.key === 'Escape' && !overlay.hidden) closePanel(); });

/* ═══ 4. 리서치 — 커서에서 먼 문단일수록 흐리게 ══════════ */
const MAX_BLUR = 4;        // px
const CLEAR_ZONE = 30;     // 커서에서 이 거리(px)까지는 완전히 선명
const FALLOFF = 0.42;      // 패널 높이의 이 비율만큼 멀어지면 최대 블러
const blur = { on: false, raf: 0, scroll: null, ps: [], now: [] };
let mouse = null;          // 마지막 커서 위치. 화면 밖이면 null

function startBlur() {
  blur.scroll = panel.querySelector('.scroll');
  blur.ps = [...blur.scroll.querySelectorAll('.body > *')];
  blur.weak = blur.ps.map(e => e.matches('.rimg') ? 0.45 : 1);      // 사진은 덜 흐리게
  blur.now = blur.ps.map(() => -1);
  blur.on = true;
  blur.scroll.addEventListener('scroll', queueBlur, { passive: true });
  queueBlur();
}
function stopBlur() { blur.on = false; cancelAnimationFrame(blur.raf); blur.raf = 0; }
function queueBlur() { if (blur.on && !blur.raf) blur.raf = requestAnimationFrame(updateBlur); }

function updateBlur() {
  blur.raf = 0;
  const box = panel.getBoundingClientRect();
  const inside = mouse && mouse.x >= box.left && mouse.x <= box.right && mouse.y >= box.top && mouse.y <= box.bottom;
  const y = inside ? mouse.y : innerHeight / 2;
  const rects = blur.ps.map(p => p.getBoundingClientRect());   // 읽기를 먼저 몰아서
  let moving = false;
  rects.forEach((r, i) => {
    const dist = Math.max(0, r.top - y, y - r.bottom);
    const goal = blur.weak[i] * MAX_BLUR * Math.min(1, Math.max(0, dist - CLEAR_ZONE) / (box.height * FALLOFF));
    let b = blur.now[i];
    if (b < 0 || calm.matches || Math.abs(goal - b) < 0.03) b = goal;
    else { b += (goal - b) * 0.22; moving = true; }
    if (b === blur.now[i]) return;
    blur.now[i] = b;
    blur.ps[i].style.filter = b < 0.05 ? 'none' : `blur(${b.toFixed(2)}px)`;
  });
  if (moving) queueBlur();
}

addEventListener('pointermove', e => {
  mouse = e.pointerType === 'touch' ? null : { x: e.clientX, y: e.clientY };
  queueBlur();
}, { passive: true });
document.documentElement.addEventListener('pointerleave', () => { mouse = null; queueBlur(); });
addEventListener('resize', queueBlur);

/* ═══ 프로젝트 — 휠을 굴리면 가로로 흐른다 ═══════════════ */
const FLOW_EASE = 110;      // 휠을 따라오는 부드러움(ms). 클수록 느긋하다
const TITLE_SHIFT = 0.5;    // 제목이 화면보다 더 빨리 밀리는 비율
const DESC_SHIFT = 0.33;
const RULER_TICKS = 96;     // 아래 진행 눈금 수
const flow = { el: null, x: 0, target: 0, raf: 0, drag: null };

function projectHTML(idx) {
  const it = projects[idx], P = `p/${it.id}`;
  let ni = (idx + 1) % projects.length;
  while (isLocked(projects[ni]) && ni !== idx) ni = (ni + 1) % projects.length;   // v14: 잠긴 프로젝트 건너뜀
  const next = projects[ni];
  const cells = it.media.map(c => {
    const B = `${P}/m/${c.id}`;
    if (c.shape === 'text') return `<div class="cell text" data-block="${esc(B)}"${k(B)}><h3${k(`${B}/head`)}>${esc(c.head)}</h3>${c.ps.map(p => `<p${k(`${B}/ps/${p.id}`)}>${esc(p.t)}</p>`).join('')}</div>`;
    const solo = c.images.length === 1 ? ` data-mk="${esc(B)}"` : '';   // 한 장짜리는 옮길 때 설명까지 함께
    const figs = c.images.map((im, n) => `<figure class="${c.still ? 'still' : ''}"${k(`${B}/f${n}`)}${solo} style="--r:${(im.w / im.h).toFixed(4)}"><div class="inner"><img src="${esc(imgURL(im.src))}" alt="${esc(c.cap || it.title)}" draggable="false" decoding="async"></div></figure>`).join('');
    return `<div class="cell shot ${c.shape}" data-block="${esc(B)}"${k(B)}>${figs}${c.cap || EDITING ? `<p class="cap"${k(`${B}/cap`)}>${esc(c.cap)}</p>` : ''}</div>`;
  }).join('');
  const meta = it.meta.length ? `<dl>${it.meta.map(m => `<dt${k(`${P}/metak/${m.id}`)}>${esc(m.k)}</dt><dd${k(`${P}/metav/${m.id}`)}>${esc(m.v)}</dd>`).join('')}</dl>` : '';
  const fi = it.from ? projects.findIndex(p => p.id === it.from) : -1;
  const from = fi < 0 ? '' : `<a class="from"${k(`${P}/from`)} href="#project-${pad(fi + 1)}">← Where it began: ${esc(projects[fi].title)}</a>`;
  return `<div class="flow" tabindex="0" aria-label="${esc(it.title)}, horizontal scroll"><div class="track" style="gap:${+it.gap || 0}vw">
    <section class="cell lead" data-block="${P}/lead"${k(`${P}/lead`)}>
      <h2 id="panel-title"${k(`${P}/title`)}>${esc(it.title)}</h2>
      <div class="lead-text"><p class="desc"${k(`${P}/desc`)}>${esc(it.desc)}</p>${it.body.map(p => `<p${k(`${P}/body/${p.id}`)}>${esc(p.t)}</p>`).join('')}${meta}${from}</div>
    </section>${cells}
    <a class="cell next"${k(`${P}/next`)} href="#project-${pad(ni + 1)}" draggable="false"><b${k(`${P}/nexttitle`)}>${esc(next.title)}</b><span><em${k(`${P}/nextlabel`)}>${esc(it.nextLabel)}</em> →</span></a>
  </div></div>
  <div class="edge l" aria-hidden="true"><i></i><i></i><i></i></div><div class="edge r" aria-hidden="true"><i></i><i></i><i></i></div>
  <button class="close back" type="button">← Back</button>
  <p class="scroll-cue" aria-hidden="true">Scroll →</p>
  <div class="ruler" aria-hidden="true">${'<i></i>'.repeat(RULER_TICKS)}</div>`;
}

function flowMax() { return Math.max(0, flow.el.scrollWidth - flow.el.clientWidth); }
function flowTo(x, now) {
  if (!flow.el) return;
  flow.target = Math.max(0, Math.min(flowMax(), x));
  if (now || calm.matches) { flow.x = flow.target; applyFlow(); return; }
  if (flow.raf) return;
  let last = performance.now();
  const loop = t => {
    if (!flow.el) return;
    const dt = Math.max(0, t - last); last = t;
    const d = flow.target - flow.x;
    flow.x = Math.abs(d) < 0.4 ? flow.target : flow.x + d * (1 - Math.exp(-dt / FLOW_EASE));
    applyFlow();
    flow.raf = flow.x === flow.target ? 0 : requestAnimationFrame(loop);
  };
  flow.raf = requestAnimationFrame(loop);
}
function applyFlow() { flow.el.scrollLeft = flow.x; paintFlow(); }

function paintFlow() {
  const x = flow.x, w = flow.el.clientWidth, max = flowMax();
  if (!calm.matches) {
    flow.title.style.transform = `translateX(${-x * TITLE_SHIFT}px)`;
    flow.desc.style.transform = `translateX(${-x * DESC_SHIFT}px)`;
    // 액자 안의 그림은 액자보다 조금 느리게 흐른다
    for (const f of flow.frames) {
      const c = (f.left + f.width / 2 - x - w / 2) / w;
      f.inner.style.transform = `translateX(${(-Math.max(-1, Math.min(1, c)) * 3).toFixed(2)}%)`;
    }
  }
  // 왼쪽은 움직이기 시작하면, 오른쪽은 끝의 흰 면이 들어오면 사라진다
  const ew = w * T.flow.width / 100, nx = flow.next.offsetLeft - x;
  flow.edgeL.style.opacity = Math.min(1, x / 260).toFixed(3);
  flow.edgeR.style.opacity = max < 4 ? 0 : Math.max(0, Math.min(1, 1 - (w - nx) / Math.max(1, ew))).toFixed(3);
  flow.cue.style.opacity = Math.max(0, 1 - x / 160);
  const at = (max ? x / max : 0) * (RULER_TICKS - 1);
  flow.ticks.forEach((t, i) => {
    const near = Math.max(0, 1 - Math.abs(i - at) / 7);
    t.style.opacity = (0.22 + 0.78 * near * near).toFixed(3);
    t.style.transform = `scaleY(${(1 + 1.2 * near * near).toFixed(3)})`;
  });
}

function measureFlow() {
  flow.frames = [...flow.el.querySelectorAll('figure:not(.still)')].map(el => ({ left: el.getBoundingClientRect().left + flow.el.scrollLeft, width: el.offsetWidth, inner: el.firstElementChild }));
}

function startFlow() {
  const el = flow.el = panel.querySelector('.flow');
  Object.assign(flow, { x: 0, target: 0, raf: 0, drag: null, ticks: [...panel.querySelectorAll('.ruler i')],
    title: el.querySelector('h2'), edgeL: panel.querySelector('.edge.l'), edgeR: panel.querySelector('.edge.r'), next: el.querySelector('.next'), desc: el.querySelector('.lead-text'), cue: panel.querySelector('.scroll-cue') });
  measureFlow(); paintFlow();

  el.addEventListener('wheel', e => {
    if (e.ctrlKey) return;               // 확대·축소는 그대로
    e.preventDefault();
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    flowTo(flow.target + d * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? el.clientWidth : 1));
  }, { passive: false });
  // 손가락 스크롤이나 Tab 이동처럼 브라우저가 직접 옮긴 경우를 따라간다
  el.addEventListener('scroll', () => {
    if (flow.el !== el || flow.raf || flow.drag || Math.abs(el.scrollLeft - flow.x) < 1) return;
    flow.x = flow.target = el.scrollLeft; paintFlow();
  }, { passive: true });

  // 마우스 드래그
  el.addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    flow.drag = { id: e.pointerId, x0: e.clientX, from: flow.x, moved: false, v: 0, x: e.clientX, t: e.timeStamp };
  });
  el.addEventListener('pointermove', e => {
    const g = flow.drag;
    if (!g || e.pointerId !== g.id) return;
    if (!g.moved) {
      if (Math.abs(e.clientX - g.x0) < 6) return;
      g.moved = true; el.setPointerCapture(g.id); el.classList.add('dragging');
    }
    g.v = 0.6 * (g.x - e.clientX) / Math.max(1, e.timeStamp - g.t) + 0.4 * g.v;
    g.x = e.clientX; g.t = e.timeStamp;
    cancelAnimationFrame(flow.raf); flow.raf = 0;
    flowTo(g.from - (e.clientX - g.x0), true);
  });
  const end = e => {
    const g = flow.drag;
    if (!g || e.pointerId !== g.id) return;
    flow.drag = null; el.classList.remove('dragging');
    if (g.moved) { flow.dragEnd = performance.now(); if (e.timeStamp - g.t < 60) flowTo(flow.x + g.v * 260); }
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);

  // 아래 눈금을 눌러 이동
  const ruler = panel.querySelector('.ruler');
  const seek = e => { const b = ruler.getBoundingClientRect(); flowTo((e.clientX - b.left) / b.width * flowMax()); };
  ruler.addEventListener('pointerdown', e => { ruler.setPointerCapture(e.pointerId); seek(e); });
  ruler.addEventListener('pointermove', e => { if (ruler.hasPointerCapture(e.pointerId)) seek(e); });

  el.addEventListener('click', e => {
    if (performance.now() - (flow.dragEnd || -1e3) < 60) { e.preventDefault(); return; }   // 끌다가 놓은 것
    const a = e.target.closest('.next');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault(); wipeTo(a);
  });
}
function stopFlow() { cancelAnimationFrame(flow.raf); flow.raf = 0; flow.el = flow.drag = null; }

/* 다음 프로젝트의 흰 면이 화면을 덮은 뒤 넘어간다 */
function wipeTo(a) {
  if (document.querySelector('.wipe')) return;
  const hash = a.getAttribute('href').slice(1), from = location.hash;
  if (calm.matches) { location.hash = hash; return; }
  const w = document.createElement('div');
  w.className = 'wipe';
  document.body.append(w);
  w.animate([{ left: a.getBoundingClientRect().left + 'px' }, { left: '0px' }], { duration: 520, easing: 'cubic-bezier(.7,0,.2,1)', fill: 'forwards' })
    .finished.then(() => {
      if (location.hash === from) location.hash = hash;   // 그사이 닫았으면 넘어가지 않는다
      return w.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 520, delay: 80, fill: 'forwards' }).finished;
    }).finally(() => w.remove());
}

addEventListener('keydown', e => {
  if (!flow.el || e.altKey || e.ctrlKey || e.metaKey) return;
  const w = flow.el.clientWidth, key = e.key;
  if (key === ' ' && e.target.closest?.('a,button')) return;
  if (key === 'ArrowRight' || key === 'ArrowDown') flowTo(flow.target + w * 0.25);
  else if (key === 'ArrowLeft' || key === 'ArrowUp') flowTo(flow.target - w * 0.25);
  else if (key === 'PageDown' || key === ' ') flowTo(flow.target + w * 0.8 * (e.shiftKey ? -1 : 1));
  else if (key === 'PageUp') flowTo(flow.target - w * 0.8);
  else if (key === 'Home') flowTo(0);
  else if (key === 'End') flowTo(flowMax());
  else return;
  e.preventDefault();
});
addEventListener('resize', () => { if (flow.el) { measureFlow(); flowTo(flow.target, true); } });

/* ═══ 5. 온보딩 — 슬로건이 선명해지고, 눈금이 켜지며 돌다가 01에 멈춘다 ═══
   탭마다 한 번. 다시 보려면 주소 끝에 ?intro                             */
const INTRO = { dial: 1500, light: 1100, spin: 1500, spinFrom: -3, menu: 2700 };   // ms, spinFrom은 칸
const intro = {
  on: false,
  play() {
    let seen = false;
    try { seen = !!sessionStorage.getItem('intro'); sessionStorage.setItem('intro', '1'); } catch {}
    if (/[?&]intro/.test(location.search)) seen = false;
    if (seen || calm.matches || parseHash()) { this.show(); return; }
    this.on = true;
    for (const d of Object.values(dials)) { d.spin = INTRO.spinFrom; d.reveal = 0; d.paint(); }
    for (const t of ['pointerdown', 'wheel', 'keydown']) addEventListener(t, this.skip, { capture: true, passive: false });
    // 글꼴이 준비된 뒤 시작한다. 오래 걸리면 기다리지 않는다
    const font = document.fonts ? document.fonts.load('700 40px "Josefin Sans"').catch(() => {}) : null;
    Promise.race([font, new Promise(r => setTimeout(r, 1000))]).then(() => {
      if (!this.on) return;
      document.body.classList.add('intro-run');
      const t0 = performance.now();
      const ease = (t, from, len) => { const x = Math.max(0, Math.min(1, (t - from) / len)); return 1 - (1 - x) ** 4; };
      const loop = now => {
        if (!this.on) return;
        const t = now - t0;
        for (const d of Object.values(dials)) {
          d.reveal = 70 * Math.max(0, Math.min(1, (t - INTRO.dial) / INTRO.light));
          d.spin = INTRO.spinFrom * (1 - ease(t, INTRO.dial, INTRO.spin));
          d.paint();
        }
        if (t >= INTRO.menu) this.show();
        if (t >= Math.max(INTRO.menu, INTRO.dial + INTRO.spin)) this.finish();
        else requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    });
  },
  show() { document.body.classList.remove('intro'); },
  finish() {
    if (!this.on) return;
    this.on = false;
    for (const t of ['pointerdown', 'wheel', 'keydown']) removeEventListener(t, this.skip, { capture: true });
    for (const d of Object.values(dials)) { d.spin = 0; d.reveal = 1e3; d.paint(); }
    document.body.classList.remove('intro-run');
    this.show();
  },
  /* 건너뛰기에 쓴 입력은 다이얼까지 전달하지 않는다 */
  skip(e) {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.type !== 'keydown') e.preventDefault();
    e.stopImmediatePropagation();
    intro.finish();
  },
};

route();   // 주소에 해시가 있으면 바로 연다
applyStyles();
intro.play();

/* ═══ v16 · 폰 (작은 화면): 가운데 카드 + 아래 다이얼, 프로젝트는 인스타 피드처럼 ═══ */
function mSync() {
  const d = active, card = $('mCard'); if (!d || !card || d.index < 0) return;
  const it = d.items[d.index], locked = isLocked(it), img = card.querySelector('.m-img');
  document.body.classList.toggle('m-res', d.type === 'research');
  for (const b of document.querySelectorAll('#mTabs button')) b.classList.toggle('on', b.dataset.t === d.type);
  card.querySelector('.m-n').textContent = `${d.type === 'project' ? 'Project' : 'Research'}  ${pad(d.index + 1)} / ${pad(d.n)}`;
  card.querySelector('b').textContent = it.title;
  card.querySelector('p').textContent = it.desc || '';
  card.href = locked ? '#' : `#${d.type}-${pad(d.index + 1)}`;
  card.classList.toggle('locked', locked);
  card.classList.toggle('noimg', !it.image);
  img.style.backgroundImage = it.image ? `url("${imgURL(it.image.src)}")` : '';
  img.dataset.soon = locked ? (it.lockNote || 'Coming soon').toUpperCase() : '';
  // 사진이 없는 항목(리서치)은 본문 첫 문단들을 미리보기로
  img.innerHTML = it.image ? '' : `<div class="m-ex">${(it.body || []).filter(p => !p.img && p.t).slice(0, 4).map(p => `<p class="${p.kind === 'head' ? 'h' : ''}">${esc(p.t)}</p>`).join('')}</div>`;
  card.classList.remove('swap'); void card.offsetWidth; card.classList.add('swap');
}
(() => {
  const card = $('mCard');
  for (const b of document.querySelectorAll('#mTabs button')) b.onclick = () => { setActive(dials[b.dataset.t]); };
  // 카드를 옆으로 밀어도 다음 · 이전
  let sx = null, moved = false;
  card.addEventListener('pointerdown', e => { sx = e.clientX; moved = false; });
  card.addEventListener('pointermove', e => { if (sx != null && Math.abs(e.clientX - sx) > 12) moved = true; });
  card.addEventListener('pointerup', e => { if (sx != null && moved && Math.abs(e.clientX - sx) > 40) active.by(e.clientX < sx ? 1 : -1); sx = null; });
  card.addEventListener('click', e => {
    if (moved) { e.preventDefault(); moved = false; return; }
    const it = active.items[active.index];
    if (isLocked(it)) { e.preventDefault(); active.denied(); card.classList.remove('deny'); void card.offsetWidth; card.classList.add('deny'); }
  });
  if (narrow.matches) mSync();
})();

// 프로젝트 하나 = 게시물 하나: 머리 · 가로로 넘기는 사진 · 점 · 글
function feedHTML(idx) {
  const list = projects.map((p, i) => ({ p, i })).filter(x => !isLocked(x.p));
  const post = ({ p, i }) => {
    const slides = [], texts = [];
    for (const c of p.media) {
      if (c.shape === 'text') { texts.push(`<h3>${esc(c.head)}</h3>${c.ps.map(x => `<p>${esc(x.t)}</p>`).join('')}`); continue; }
      for (const im of c.images) slides.push({ im, cap: c.cap || '' });
    }
    if (!slides.length && p.image) slides.push({ im: p.image, cap: '' });
    const r0 = slides.length ? slides[0].im.w / slides[0].im.h : 1.25, r = Math.max(0.8, Math.min(1.6, r0));
    const fi = p.from ? projects.findIndex(q => q.id === p.from) : -1;
    const meta = p.meta.length ? `<dl>${p.meta.map(m => `<dt>${esc(m.k)}</dt><dd>${esc(m.v)}</dd>`).join('')}</dl>` : '';
    return `<article class="post" id="post-${i}">
      <header class="post-hd"><span class="n">${pad(i + 1)}</span><h2>${esc(p.title)}</h2>${fi >= 0 ? `<span class="from">from ${esc(projects[fi].title)}</span>` : ''}</header>
      <div class="car" style="--r:${r.toFixed(3)}"><div class="car-track">${slides.map((s, n) => `<figure class="slide" data-cap="${esc(s.cap)}"><img src="${esc(imgURL(s.im.src))}" alt="${esc(s.cap || p.title)}" ${n > 1 ? 'loading="lazy" ' : ''}decoding="async" draggable="false"></figure>`).join('')}</div>
        ${slides.length > 1 ? `<span class="car-n">1 / ${slides.length}</span>` : ''}</div>
      ${slides.length > 1 ? `<div class="dots">${slides.map((_, n) => `<i${n ? '' : ' class="on"'}></i>`).join('')}</div>` : ''}
      <p class="car-cap">${esc(slides[0]?.cap || '')}</p>
      <div class="post-body"><p class="desc">${esc(p.desc)}</p>
        <div class="more">${p.body.map(x => `<p>${esc(x.t)}</p>`).join('')}${meta}${texts.join('')}</div>
        ${p.body.length || meta || texts.length ? '<button type="button" class="more-b">more</button>' : ''}</div>
    </article>`;
  };
  return `<header class="m-bar"><button class="close back" type="button">← Back</button><b>Projects</b><span></span></header>
    <div class="feed" tabindex="0" aria-label="Projects">${list.map(post).join('')}<p class="feed-end">${list.length} projects${projects.some(isLocked) ? '  ·  more coming soon' : ''}</p></div>`;
}
function startFeed(idx) {
  const feed = panel.querySelector('.feed');
  const at = panel.querySelector(`#post-${idx}`);
  if (at) feed.scrollTop = at.offsetTop - feed.offsetTop;
  for (const car of panel.querySelectorAll('.car')) {
    const tr = car.querySelector('.car-track'), post = car.closest('.post'), n = car.querySelector('.car-n'), dots = post.querySelectorAll('.dots i'), cap = post.querySelector('.car-cap');
    let last = 0;
    tr.addEventListener('scroll', () => {
      const i = Math.round(tr.scrollLeft / tr.clientWidth);
      if (i === last) return; last = i;
      if (n) n.textContent = `${i + 1} / ${dots.length}`;
      dots.forEach((d, k) => d.classList.toggle('on', k === i));
      cap.textContent = tr.children[i]?.dataset.cap || '';
    }, { passive: true });
  }
  for (const b of panel.querySelectorAll('.more-b')) b.onclick = () => { b.closest('.post-body').classList.add('open'); b.remove(); };
}
