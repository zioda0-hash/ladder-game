/* 참가자 캐릭터. 이미지 파일 없이 캔버스에 직접 그린다. */
window.LadderBuddy = (() => {
  'use strict';

  const INK = '#1F2A5A';
  const COLORS = [
    '#FF6B5E', '#FFC93C', '#4CC38A', '#4D9DFF', '#FF8FC0',
    '#A78BFF', '#FF9F43', '#2EC4C6', '#C4D94A', '#C99A78',
  ];

  function colorOf(i) { return COLORS[i % COLORS.length]; }
  // 색이 한 바퀴 돌면 모양을 어긋나게 해서 20명까지 모두 다르게 보이게 한다.
  function kindOf(i) { return (i + Math.floor(i / COLORS.length) * 3) % 10; }

  // 참가자가 사람 얼굴로 꾸몄으면 그 모습, 아니면 null(동물). app.js가 연결한다.
  let lookOf = () => null;
  function setLooks(fn) { lookOf = fn; }

  function shape(c, fill, path) {
    c.beginPath();
    path();
    c.fillStyle = fill;
    c.fill();
    c.stroke();
  }
  function oval(c, x, y, rx, ry, rot = 0) { c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); }

  // 몸 뒤에 그려지는 귀·뿔·볏
  const TOPS = [
    (c, col) => [-1, 1].forEach((s) => { // 곰
      shape(c, col, () => oval(c, s * 0.66, -0.7, 0.32, 0.32));
      c.fillStyle = '#fff8'; c.beginPath(); oval(c, s * 0.66, -0.7, 0.14, 0.14); c.fill();
    }),
    (c, col) => [-1, 1].forEach((s) => shape(c, col, () => { // 고양이
      c.moveTo(s * 0.18, -0.8); c.lineTo(s * 0.8, -1.3); c.lineTo(s * 0.92, -0.35); c.closePath();
    })),
    (c, col) => [-1, 1].forEach((s) => { // 토끼
      shape(c, col, () => oval(c, s * 0.38, -1.25, 0.23, 0.6, s * 0.15));
      c.fillStyle = '#fff8'; c.beginPath(); oval(c, s * 0.38, -1.25, 0.09, 0.38, s * 0.15); c.fill();
    }),
    (c, col) => [-1, 1].forEach((s) => shape(c, col, () => oval(c, s * 0.46, -0.72, 0.36, 0.36))), // 개구리
    (c, col) => [-0.35, 0, 0.35].forEach((a) => shape(c, col, () => oval(c, a * 0.8, -1.1, 0.14, 0.32, a))), // 병아리
    (c, col) => [-1, 1].forEach((s) => { // 생쥐
      shape(c, col, () => oval(c, s * 0.82, -0.68, 0.46, 0.46));
      c.fillStyle = '#fff8'; c.beginPath(); oval(c, s * 0.82, -0.68, 0.24, 0.24); c.fill();
    }),
    (c) => shape(c, '#FFF1B8', () => { // 유니콘
      c.moveTo(-0.24, -0.8); c.lineTo(0.06, -1.65); c.lineTo(0.28, -0.8); c.closePath();
    }),
    (c, col) => [-1, 1].forEach((s) => shape(c, col, () => oval(c, s * 0.98, -0.22, 0.24, 0.55, s * -0.25))), // 강아지
    (c) => shape(c, '#fff', () => { // 꼭지 달린 털모자
      oval(c, 0, -1.12, 0.24, 0.24);
    }),
    (c, col) => [-0.62, 0, 0.62].forEach((a) => shape(c, col, () => { // 공룡
      c.moveTo(a - 0.3, -0.72); c.lineTo(a * 1.25, -1.35); c.lineTo(a + 0.3, -0.72); c.closePath();
    })),
  ];

  /**
   * x,y = 몸 중심, r = 몸 반지름
   * squash > 0 이면 납작, < 0 이면 길쭉. step = 걸음 위상. look = 시선(-1~1)
   * mood: 'idle' | 'ride' | 'wow' | 'happy'
   */
  function draw(c, { x, y, r, i, squash = 0, step = 0, lookX = 0, lookY = 0, tilt = 0, mood = 'idle', blink = false, look = lookOf(i) }) {
    const col = colorOf(i);
    const kind = kindOf(i);
    c.save();
    c.translate(x, y + r);
    c.rotate(tilt);
    c.scale(r * (1 + squash), r * (1 - squash));
    c.translate(0, -1);
    c.lineWidth = 0.15;
    c.strokeStyle = INK;
    c.lineJoin = 'round';
    c.lineCap = 'round';

    // 발
    const swing = Math.sin(step) * 0.2;
    if (look) {
      window.LadderPeople.draw(c, look, { cloth: col, mood, blink, lookX, lookY, swing });
      c.restore();
      return;
    }
    shape(c, col, () => oval(c, -0.42, 0.9 + Math.min(0, swing), 0.27, 0.18));
    shape(c, col, () => oval(c, 0.42, 0.9 - Math.max(0, swing), 0.27, 0.18));

    TOPS[kind](c, col);
    shape(c, col, () => oval(c, 0, 0, 0.98, 0.9));

    // 배와 윤기
    c.fillStyle = 'rgba(255,255,255,.38)';
    c.beginPath(); oval(c, 0, 0.42, 0.55, 0.36); c.fill();
    c.fillStyle = 'rgba(255,255,255,.55)';
    c.beginPath(); oval(c, -0.5, -0.5, 0.2, 0.11, -0.7); c.fill();

    if (kind === 8) { // 털모자 챙
      shape(c, '#fff', () => c.roundRect ? c.roundRect(-0.8, -0.86, 1.6, 0.3, 0.15) : c.rect(-0.8, -0.86, 1.6, 0.3));
    }

    // 눈
    const ex = kind === 3 ? 0.46 : 0.36;
    const ey = kind === 3 ? -0.7 : -0.12;
    [-1, 1].forEach((s) => {
      const px = s * ex + lookX * 0.09;
      const py = ey + lookY * 0.08;
      if (blink) {
        c.lineWidth = 0.12;
        c.beginPath(); c.moveTo(px - 0.15, py + 0.03); c.lineTo(px + 0.15, py + 0.03); c.stroke();
        return;
      }
      if (mood === 'happy') {
        c.lineWidth = 0.13;
        c.beginPath(); c.arc(px, py + 0.08, 0.16, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
        return;
      }
      const size = mood === 'wow' ? 0.24 : 0.17;
      if (mood === 'wow') {
        c.lineWidth = 0.08;
        shape(c, '#fff', () => oval(c, px, py, size, size * 1.1));
        c.fillStyle = INK; c.beginPath(); oval(c, px, py, 0.11, 0.11); c.fill();
      } else {
        c.fillStyle = INK; c.beginPath(); oval(c, px, py, size * 0.85, size); c.fill();
        c.fillStyle = '#fff'; c.beginPath(); oval(c, px + 0.05, py - 0.07, 0.06, 0.06); c.fill();
      }
    });

    // 볼
    c.fillStyle = 'rgba(255,70,90,.35)';
    [-1, 1].forEach((s) => { c.beginPath(); oval(c, s * 0.62, 0.14, 0.15, 0.1); c.fill(); });

    // 입
    c.lineWidth = 0.1;
    if (kind === 4) {
      shape(c, '#FF9F43', () => { c.moveTo(-0.15, 0.08); c.lineTo(0.15, 0.08); c.lineTo(0, mood === 'idle' ? 0.26 : 0.36); c.closePath(); });
    } else if (mood === 'idle') {
      c.beginPath(); c.arc(lookX * 0.05, 0.08, 0.13, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
    } else if (mood === 'happy') {
      shape(c, '#B3263A', () => { c.arc(0, 0.12, 0.22, 0, Math.PI); c.closePath(); });
    } else {
      shape(c, '#B3263A', () => oval(c, lookX * 0.05, 0.22, 0.11, mood === 'wow' ? 0.17 : 0.1));
    }
    c.restore();
  }

  // 목록·버튼에 들어갈 작은 캐릭터 그림
  function avatar(i, size, mood, look) {
    const el = document.createElement('canvas');
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    el.width = Math.round(size * dpr);
    el.height = Math.round(size * dpr);
    el.style.width = size + 'px';
    el.style.height = size + 'px';
    el.className = 'avatar';
    el.setAttribute('aria-hidden', 'true');
    const c = el.getContext('2d');
    c.scale(dpr, dpr);
    const paint = (blink) => {
      c.clearRect(0, 0, size, size);
      c.fillStyle = 'rgba(16,40,60,.18)';
      c.beginPath(); c.ellipse(size / 2, size * 0.945, size * 0.3, size * 0.045, 0, 0, Math.PI * 2); c.fill();
      draw(c, { x: size / 2, y: size * 0.635, r: size * 0.315, i, mood, blink, look });
    };
    paint(false);
    if (mood !== 'happy') {
      el.blink = () => { paint(true); setTimeout(() => paint(false), 130); };
    }
    return el;
  }

  // 기다리는 캐릭터가 가끔 눈을 깜빡인다.
  setInterval(() => {
    if (document.hidden || window.LadderFx.reducedMotion()) return;
    const awake = [...document.querySelectorAll('.avatar')].filter((el) => el.blink && el.offsetParent);
    if (awake.length) awake[Math.floor(Math.random() * awake.length)].blink();
  }, 700);

  return { setLooks, COLORS, INK, colorOf, draw, avatar };
})();
