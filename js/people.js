/* 가족 얼굴 캐릭터. 머리·안경·수염 같은 부품을 골라 닮게 만든다. */
window.LadderPeople = (() => {
  'use strict';

  const INK = '#1F2A5A';
  const SKINS = ['#FFE3CC', '#FFD2AE', '#EDB489', '#C98A5E'];
  const HAIR_COLORS = ['#2B2B3A', '#4A332B', '#8A5534', '#E0A548', '#A9AEBE', '#F4F4F6', '#D9573F'];

  // 꾸미기 화면에 나오는 순서대로. 값은 목록에서의 자리(0부터)
  const PARTS = {
    face: { label: '얼굴형', count: 4 },       // 둥근, 갸름한, 네모난, 통통한
    skin: { label: '피부', count: SKINS.length },
    hair: { label: '머리', count: 12 },
    hairColor: { label: '머리색', count: HAIR_COLORS.length },
    eyes: { label: '눈', count: 5 },           // 동그란, 작은, 웃는, 속눈썹, 처진
    brows: { label: '눈썹', count: 4 },        // 없음, 보통, 짙은, 처진
    glasses: { label: '안경', count: 5 },      // 없음, 동그란, 네모난, 굵은 테, 선글라스
    beard: { label: '수염', count: 5 },        // 없음, 콧수염, 턱수염, 덥수룩, 까끌까끌
    extra: { label: '장식', count: 11 },       // 없음, 리본, 야구모자, 왕관, 머리띠, 점, 주근깨, 하얀 털모자, 귀덮개 모자, 후드, 검은 모자
  };

  const BASE = { face: 0, skin: 0, hair: 0, hairColor: 0, eyes: 0, brows: 1, glasses: 0, beard: 0, extra: 0 };
  const PRESETS = {
    아빠: { face: 1, skin: 1, hair: 1, eyes: 1, brows: 2, glasses: 2, extra: 9 },
    엄마: { hair: 5, hairColor: 1, eyes: 2, extra: 7 },
    첫째: { face: 1, hair: 6, glasses: 1, extra: 8 },
    둘째: { hair: 9, eyes: 0, extra: 10 },
    아들: { hair: 0, brows: 1 },
    딸: { hair: 8, hairColor: 1, eyes: 3, extra: 1 },
    할아버지: { skin: 1, hair: 10, hairColor: 4, eyes: 2, brows: 3, beard: 1, glasses: 1 },
    큰이모: { hair: 3, hairColor: 2, eyes: 3 },
    작은이모: { face: 1, hair: 5, hairColor: 2, extra: 4 },
    사촌언니: { hair: 7, hairColor: 1, eyes: 3 },
    사촌오빠: { face: 2, hair: 0, brows: 2, extra: 2 },
  };
  const ALIASES = { 아버지: '아빠', 어머니: '엄마', 첫째딸: '첫째', 큰딸: '첫째', 둘째딸: '둘째', 작은딸: '둘째', 이모: '큰이모', '사촌 언니': '사촌언니', '사촌 오빠': '사촌오빠', '큰 이모': '큰이모', '작은 이모': '작은이모' };

  function preset(name) {
    const p = PRESETS[ALIASES[name] || name];
    return p ? { ...BASE, ...p } : null;
  }

  // 저장된 값이 잘못돼 있어도 그림이 깨지지 않게 다듬는다.
  function clean(look) {
    if (!look || typeof look !== 'object') return null;
    const out = {};
    Object.keys(PARTS).forEach((k) => {
      const v = look[k];
      out[k] = Number.isInteger(v) && v >= 0 && v < PARTS[k].count ? v : BASE[k];
    });
    return out;
  }

  const TAU = Math.PI * 2;

  /* 좌표는 몸 전체가 대략 -1~1 안에 들어오는 단위. 선 굵기·색은 밖에서 정해져 온다. */
  function draw(c, look, { cloth, mood, blink, lookX, lookY, swing }) {
    const skin = SKINS[look.skin];
    const hair = HAIR_COLORS[look.hairColor];
    const cy = -0.22;
    const [rx, ry] = [[0.86, 0.79], [0.75, 0.84], [0.84, 0.79], [0.97, 0.79]][look.face];
    const line = 0.13;

    const oval = (x, y, a, b, rot = 0) => { c.beginPath(); c.ellipse(x, y, a, b, rot, 0, TAU); };
    const box = (x, y, w, h, r) => { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); };
    const ink = (fill) => { c.fillStyle = fill; c.fill(); c.stroke(); };
    const flat = (fill) => { c.fillStyle = fill; c.fill(); };
    const headPath = (g = 0) => {
      if (look.face === 2) box(-rx - g, cy - ry - g, (rx + g) * 2, (ry + g) * 2, 0.52);
      else oval(0, cy, rx + g, ry + g);
    };
    c.lineWidth = line;

    /* --- 머리 뒤쪽 --- */
    if (look.hair === 5) { box(-rx - 0.16, cy - 0.55, (rx + 0.16) * 2, 1.2, 0.36); ink(hair); }        // 단발
    if (look.hair === 6 || look.hair === 7) { box(-rx - 0.17, cy - 0.5, (rx + 0.17) * 2, 1.62, 0.34); ink(hair); } // 긴 머리
    if (look.hair === 8) [-1, 1].forEach((s) => { oval(s * (rx + 0.2), cy + 0.3, 0.24, 0.46, s * -0.3); ink(hair); }); // 양갈래
    if (look.hair === 9) { c.beginPath(); c.moveTo(0.5, cy - 0.75); c.quadraticCurveTo(1.5, cy - 0.95, 1.22, cy + 0.42); c.quadraticCurveTo(0.95, cy + 0.1, 0.72, cy - 0.3); c.closePath(); ink(hair); } // 묶은 머리
    if (look.hair === 11) { oval(0, cy - ry - 0.2, 0.34, 0.3); ink(hair); }                             // 올림머리
    if (look.hair === 3 || look.hair === 4) {                                                           // 곱슬
      const big = look.hair === 4 ? 0.36 : 0.27;
      const pts = [];
      for (let k = 0; k <= 8; k++) { const a = Math.PI * (0.94 + (k / 8) * 1.12); pts.push([Math.cos(a) * (rx + 0.02), cy + Math.sin(a) * (ry + 0.02)]); }
      pts.forEach(([x, y]) => { oval(x, y, big, big); c.stroke(); });
      pts.forEach(([x, y]) => { oval(x, y, big, big); flat(hair); });
    }

    /* --- 몸과 발 --- */
    oval(-0.3, 0.92 + Math.min(0, swing), 0.24, 0.15); ink(INK);
    oval(0.3, 0.92 - Math.max(0, swing), 0.24, 0.15); ink(INK);
    box(-0.52, 0.36, 1.04, 0.54, 0.24); ink(cloth);

    /* --- 귀와 얼굴 --- */
    [-1, 1].forEach((s) => { oval(s * (rx + 0.02), cy + 0.08, 0.14, 0.18); ink(skin); });
    headPath(); ink(skin);

    /* --- 수염(입보다 먼저) --- */
    if (look.beard >= 2) {
      c.save();
      headPath(-line / 2); c.clip();
      c.beginPath(); c.rect(-1.2, cy + 0.2, 2.4, 1.2); c.clip(); // 눈가로 올라오지 않게
      c.beginPath();
      if (look.beard === 2) c.ellipse(0, cy + ry, 0.34, 0.3, 0, 0, TAU);
      else { c.rect(-1.2, cy + 0.2, 2.4, 1); c.ellipse(0, cy + 0.12, rx * 0.72, 0.3, 0, 0, TAU, true); }
      c.fillStyle = look.beard === 4 ? 'rgba(60,70,110,.24)' : hair;
      c.fill('evenodd');
      c.restore();
    }

    /* --- 앞머리 --- */
    const top = (fringe) => { // 정수리 곡선을 따라간 뒤 앞머리 선으로 돌아온다
      const y0 = cy - 0.12;
      c.beginPath();
      const gx = rx + 0.05;
      const gy = ry + 0.07;
      if (look.face === 2) {
        c.moveTo(-gx, y0); c.lineTo(-gx, cy - gy + 0.5); c.quadraticCurveTo(-gx, cy - gy, -gx + 0.5, cy - gy);
        c.lineTo(gx - 0.5, cy - gy); c.quadraticCurveTo(gx, cy - gy, gx, cy - gy + 0.5); c.lineTo(gx, y0);
      } else {
        const a = Math.asin(0.12 / gy);
        c.ellipse(0, cy, gx, gy, 0, Math.PI + a, TAU - a);
      }
      fringe(gx, y0);
      c.closePath();
      ink(hair);
    };
    const curve = (...p) => c.quadraticCurveTo(...p);
    switch (look.hair) {
      case 0: // 짧은 앞머리
        top((x) => { c.lineTo(x * 0.78, cy - 0.38); c.lineTo(x * 0.48, cy - 0.3); c.lineTo(x * 0.24, cy - 0.44); c.lineTo(-x * 0.06, cy - 0.28); c.lineTo(-x * 0.34, cy - 0.44); c.lineTo(-x * 0.7, cy - 0.3); });
        break;
      case 1: // 가르마
        top((x) => { curve(x * 0.92, cy - 0.42, x * 0.5, cy - 0.5); curve(-x * 0.2, cy - 0.42, -x * 0.42, cy - 0.66); curve(-x * 0.72, cy - 0.46, -x * 0.9, cy - 0.2); });
        break;
      case 2: // 스포츠머리
        top((x) => { c.lineTo(x * 0.8, cy - 0.46); curve(0, cy - 0.62, -x * 0.8, cy - 0.46); });
        break;
      case 3: case 4: { // 곱슬
        [-0.5, -0.17, 0.17, 0.5].forEach((k) => { oval(k * rx * 1.2, cy - ry * 0.74, 0.22, 0.19); flat(hair); });
        break;
      }
      case 5: case 7: // 일자 앞머리
        top((x) => { c.lineTo(x * 0.82, cy - 0.3); curve(0, cy - 0.38, -x * 0.82, cy - 0.3); });
        break;
      case 6: case 8: case 9: case 11: // 이마가 보이게 가운데로 넘긴 머리
        top((x) => { curve(x * 0.86, cy - 0.4, x * 0.08, cy - 0.68); curve(-x * 0.86, cy - 0.4, -x, cy - 0.12); });
        break;
      case 10: // 옆머리만
        [-1, 1].forEach((s) => { oval(s * (rx - 0.02), cy - 0.16, 0.16, 0.27); ink(hair); });
        c.lineWidth = 0.05; c.strokeStyle = hair;
        [-0.12, 0.06].forEach((k) => { c.beginPath(); c.moveTo(k, cy - ry); c.quadraticCurveTo(k + 0.1, cy - ry - 0.22, k + 0.24, cy - ry - 0.12); c.stroke(); });
        c.strokeStyle = INK;
        break;
      default:
    }

    /* --- 볼, 주근깨, 점 --- */
    [-1, 1].forEach((s) => { oval(s * rx * 0.66, cy + 0.27, 0.15, 0.095); flat('rgba(255,90,90,.32)'); });
    if (look.extra === 6) [-1, 1].forEach((s) => [[0.42, 0.2], [0.54, 0.26], [0.46, 0.32]].forEach(([x, y]) => { oval(s * x, cy + y, 0.028, 0.028); flat('#B8693F'); }));
    if (look.extra === 5) { oval(0.33, cy + 0.42, 0.045, 0.045); flat(INK); }

    /* --- 눈썹과 눈 --- */
    const ex = look.face === 1 ? 0.31 : 0.35;
    const ey = cy + 0.03;
    [-1, 1].forEach((s) => {
      const x = s * ex + lookX * 0.07;
      const y = ey + lookY * 0.06;
      if (look.brows) {
        c.strokeStyle = look.hairColor > 3 ? '#8C90A3' : hair;
        c.lineWidth = look.brows === 2 ? 0.115 : 0.07;
        const lift = mood === 'wow' ? 0.36 : 0.27;
        const slope = look.brows === 3 ? 0.07 : -0.02;
        c.beginPath(); c.moveTo(x - s * 0.13, y - lift); c.quadraticCurveTo(x, y - lift - 0.06, x + s * 0.15, y - lift + slope); c.stroke();
        c.strokeStyle = INK;
      }
      if (blink) { c.lineWidth = 0.09; c.beginPath(); c.moveTo(x - 0.12, y + 0.02); c.lineTo(x + 0.12, y + 0.02); c.stroke(); return; }
      if (mood === 'wow') {
        c.lineWidth = 0.07;
        oval(x, y, 0.19, 0.21); ink('#fff');
        oval(x, y, 0.08, 0.08); flat(INK);
        return;
      }
      if (mood === 'happy' || look.eyes === 2) {
        c.lineWidth = 0.095;
        c.beginPath(); c.arc(x, y + 0.07, 0.13, Math.PI * 1.12, Math.PI * 1.88); c.stroke();
      } else {
        const size = look.eyes === 1 ? 0.075 : 0.125;
        oval(x, y, size * 0.86, size); flat(INK);
        if (size > 0.1) { oval(x + 0.035, y - 0.05, 0.042, 0.042); flat('#fff'); }
        if (look.eyes === 4) { c.lineWidth = 0.07; c.beginPath(); c.moveTo(x - s * 0.1, y - 0.14); c.lineTo(x + s * 0.17, y - 0.03); c.stroke(); }
      }
      if (look.eyes === 3) {
        c.lineWidth = 0.055;
        [[0.1, -0.06, 0.2, -0.13], [0.12, 0, 0.23, -0.03]].forEach(([a, b, d, e]) => { c.beginPath(); c.moveTo(x + s * a, y + b); c.lineTo(x + s * d, y + e); c.stroke(); });
      }
    });

    /* --- 코, 입, 콧수염 --- */
    c.lineWidth = 0.06;
    c.strokeStyle = 'rgba(150,75,45,.75)';
    c.beginPath(); c.arc(0, cy + 0.18, 0.055, 0.1 * Math.PI, 0.9 * Math.PI); c.stroke();
    c.strokeStyle = INK;
    const my = cy + (look.beard === 1 || look.beard === 3 ? 0.44 : 0.37);
    c.lineWidth = 0.075;
    if (mood === 'idle') { c.beginPath(); c.arc(0, my - 0.06, 0.15, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke(); }
    else if (mood === 'happy') { c.beginPath(); c.arc(0, my - 0.04, 0.2, 0, Math.PI); c.closePath(); ink('#B3263A'); }
    else { oval(0, my + 0.03, 0.09, mood === 'wow' ? 0.13 : 0.08); ink('#B3263A'); }
    if (look.beard === 1 || look.beard === 3) {
      c.beginPath();
      c.moveTo(0, cy + 0.25);
      c.quadraticCurveTo(0.2, cy + 0.2, 0.36, cy + 0.37); c.quadraticCurveTo(0.14, cy + 0.4, 0, cy + 0.33);
      c.quadraticCurveTo(-0.14, cy + 0.4, -0.36, cy + 0.37); c.quadraticCurveTo(-0.2, cy + 0.2, 0, cy + 0.25);
      flat(hair);
    }

    /* --- 안경 --- */
    if (look.glasses) {
      const dark = look.glasses === 4;
      c.lineWidth = look.glasses === 3 ? 0.11 : 0.065;
      [-1, 1].forEach((s) => {
        if (look.glasses === 1) oval(s * ex, ey, 0.225, 0.225);
        else box(s * ex - 0.24, ey - 0.17, 0.48, 0.36, dark ? 0.15 : 0.09);
        c.fillStyle = dark ? INK : 'rgba(255,255,255,.3)';
        c.fill(); c.stroke();
        if (dark) { c.beginPath(); c.moveTo(s * ex - 0.1, ey + 0.05); c.lineTo(s * ex + 0.03, ey - 0.09); c.strokeStyle = '#8FA0DA'; c.stroke(); c.strokeStyle = INK; }
        c.beginPath(); c.moveTo(s * (ex + 0.23), ey - 0.03); c.lineTo(s * rx, ey - 0.06); c.stroke();
      });
      c.beginPath(); c.moveTo(-ex + 0.23, ey - 0.02); c.quadraticCurveTo(0, ey - 0.08, ex - 0.23, ey - 0.02); c.stroke();
    }

    /* --- 장식 --- */
    c.lineWidth = 0.09;
    const crown = cy - ry;
    if (look.extra === 1) { // 리본
      [-1, 1].forEach((s) => { c.beginPath(); c.moveTo(0.46, crown + 0.14); c.lineTo(0.46 + s * 0.32, crown - 0.08); c.lineTo(0.46 + s * 0.32, crown + 0.34); c.closePath(); ink('#FF5F8F'); });
      oval(0.46, crown + 0.14, 0.09, 0.1); ink('#FF9BBB');
    } else if (look.extra === 2) { // 야구모자
      c.beginPath(); c.ellipse(0, cy - 0.34, rx + 0.07, ry * 0.78, 0, Math.PI, TAU); c.closePath(); ink(cloth);
      box(-0.1, cy - 0.44, rx + 0.42, 0.17, 0.085); ink('#fff');
      oval(0, cy - 0.34 - ry * 0.78, 0.09, 0.07); ink('#fff');
    } else if (look.extra === 3) { // 왕관
      c.beginPath(); c.moveTo(-0.45, crown + 0.16); c.lineTo(-0.54, crown - 0.36); c.lineTo(-0.23, crown - 0.12); c.lineTo(0, crown - 0.46); c.lineTo(0.23, crown - 0.12); c.lineTo(0.54, crown - 0.36); c.lineTo(0.45, crown + 0.16); c.closePath(); ink('#FFD34F');
      oval(0, crown, 0.07, 0.07); flat('#F2543D');
    } else if (look.extra === 4) { // 머리띠
      c.beginPath(); c.ellipse(0, cy, rx + 0.02, ry + 0.02, 0, Math.PI * 1.16, Math.PI * 1.84);
      c.lineWidth = 0.27; c.stroke(); c.strokeStyle = '#FF7BA8'; c.lineWidth = 0.12; c.stroke(); c.strokeStyle = INK;
    } else if (look.extra >= 7) {
      const by = cy - 0.42; // 모자 챙 높이
      const dome = (fill) => { c.beginPath(); c.ellipse(0, by, rx + 0.09, ry * 0.76, 0, Math.PI, TAU); c.closePath(); ink(fill); };
      // 복슬복슬한 털: 동그라미를 이어 붙여 바깥선만 남긴다
      const fur = (pts, size, fill) => {
        pts.forEach(([x, y]) => { oval(x, y, size, size); c.stroke(); });
        pts.forEach(([x, y]) => { oval(x, y, size, size); flat(fill); });
      };
      const brim = [-1, -0.67, -0.33, 0, 0.33, 0.67, 1].map((k) => [k * (rx + 0.02), by + 0.05 * k * k]);
      if (look.extra === 7) { // 하얀 털모자
        dome('#EFE3D3');
        fur(brim, 0.19, '#FFFAF1');
      } else if (look.extra === 8) { // 귀덮개 모자
        dome('#C2452F');
        c.lineWidth = 0.05; c.strokeStyle = '#7E2A22';
        [-0.3, 0.3].forEach((x) => { c.beginPath(); c.moveTo(x, by); c.lineTo(x * 0.9, by - ry * 0.7); c.stroke(); });
        c.beginPath(); c.moveTo(-rx * 0.8, by - ry * 0.42); c.lineTo(rx * 0.8, by - ry * 0.42); c.stroke();
        c.lineWidth = 0.09; c.strokeStyle = INK;
        fur([...[-1, 1].flatMap((s) => [0.2, 0.42, 0.62].map((d) => [s * (rx + 0.07), by + d])), ...brim], 0.17, '#8A5A3C');
      } else if (look.extra === 9) { // 후드
        c.beginPath();
        c.ellipse(0, cy + 0.02, rx + 0.21, ry + 0.2, 0, 0, TAU);
        c.moveTo(rx * 0.9, cy + 0.09);
        c.ellipse(0, cy + 0.09, rx * 0.9, ry * 0.88, 0, 0, TAU, true);
        c.fillStyle = '#4C7785'; c.fill('evenodd'); c.stroke();
        box(-0.5, 0.64, 1, 0.27, 0.13); ink(cloth); // 후드 아래로 옷 색이 보이게
      } else { // 검은 모자
        dome('#3B4057');
        oval(0, by - ry * 0.76, 0.09, 0.06); ink('#3B4057');
        c.beginPath(); c.ellipse(0, by + 0.03, rx * 0.86, 0.17, 0, 0, TAU); ink('#535A78');
      }
    }
  }

  return { PARTS, PRESETS: Object.keys(PRESETS), SKINS, HAIR_COLORS, BASE, preset, clean, draw };
})();
