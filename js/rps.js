/* 가위바위보. 휴대폰 하나로 2~4명이 동시에 직접 내거나, 캐릭터가 대신 낸다. */
window.LadderRps = (() => {
  'use strict';

  const fx = window.LadderFx;
  const buddy = window.LadderBuddy;

  const HANDS = ['scissors', 'rock', 'paper'];
  const HAND_NAMES = { scissors: '가위', rock: '바위', paper: '보' };
  const BEATS = { scissors: 'paper', rock: 'scissors', paper: 'rock' };

  const BEAT_MS = 560;        // "가위" "바위" 사이 박자
  const GRACE_MS = 1100;      // "보!" 뒤 이 시간까지 안 내면 진다
  const MAX_DIRECT = 4;

  /* ============ 손 그림 ============ */
  const finger = (x, y, h, rot = 0, px = x + 7) =>
    `<rect x="${x}" y="${y}" width="14" height="${h}" rx="7" transform="rotate(${rot} ${px} 60)"/>`;
  const PALM = '<rect x="22" y="40" width="58" height="42" rx="17"/>';
  const THUMB = '<rect x="22" y="56" width="42" height="15" rx="7.5" transform="rotate(8 43 63)"/>';
  const HAND_SHAPES = {
    rock: { base: PALM + finger(23, 32, 30) + finger(37, 29, 30) + finger(51, 29, 30) + finger(65, 32, 30), top: THUMB, lines: 'M37 38v14M51 36v16M65 38v14' },
    scissors: { base: PALM + finger(29, 4, 58, -13) + finger(47, 4, 58, 13) + finger(65, 36, 26), top: THUMB, lines: 'M65 42v12' },
    paper: { base: PALM + finger(19, 14, 50, -13) + finger(35, 5, 50, -4) + finger(51, 5, 50, 4) + finger(67, 14, 50, 13) + '<rect x="4" y="44" width="36" height="15" rx="7.5" transform="rotate(38 30 58)"/>', top: '', lines: 'M36 68q14 7 30 0' },
  };

  function handSvg(kind, cuff) {
    const h = HAND_SHAPES[kind];
    const two = (shape) => `<g fill="#1F2A5A" stroke="#1F2A5A" stroke-width="8" stroke-linejoin="round">${shape}</g><g fill="#fff">${shape}</g>`;
    return `<svg class="hand" viewBox="-4 -6 108 116" aria-hidden="true">
      <rect x="30" y="80" width="42" height="24" rx="6" fill="${cuff}" stroke="#1F2A5A" stroke-width="4"/>
      ${two(h.base)}
      <path d="${h.lines}" fill="none" stroke="#1F2A5A" stroke-width="3.5" stroke-linecap="round"/>
      ${h.top ? two(h.top) : ''}
    </svg>`;
  }

  /* ============ 승부 판정 ============ */
  // picks: { 참가자번호: 손 또는 null(안 냄) } → 비기면 null
  function judge(active, picks) {
    const late = active.filter((i) => !picks[i]);
    if (late.length === active.length) return null;
    if (late.length) return { winners: active.filter((i) => picks[i]), losers: late };
    const kinds = [...new Set(active.map((i) => picks[i]))];
    if (kinds.length !== 2) return null;
    const best = BEATS[kinds[0]] === kinds[1] ? kinds[0] : kinds[1];
    return {
      winners: active.filter((i) => picks[i] === best),
      losers: active.filter((i) => picks[i] !== best),
    };
  }

  const pickOne = (list) => list[Math.floor(Math.random() * list.length)];

  // 사람이 많으면 거의 매번 비기므로 두 가지 손만 나오게 한다. 누구에게나 확률은 같다.
  function randomPicks(active) {
    let pool = HANDS;
    if (active.length > 4) {
      const skip = pickOne(HANDS);
      pool = HANDS.filter((h) => h !== skip);
    }
    const picks = {};
    active.forEach((i) => { picks[i] = pickOne(pool); });
    return picks;
  }

  /* ============ 경기 ============ */
  let game = null;

  /**
   * players: [{ i: 캐릭터 번호, name }], direct: 직접 내기 여부
   * goal: 'win' 마지막까지 이긴 한 명 / 'lose' 마지막까지 진 한 명
   */
  function start({ stage, players, direct, goal, onStatus, onFinish }) {
    stop();
    const g = { stage, players, direct, goal, onStatus, onFinish, active: players.map((p) => p.i), cells: {}, picks: {}, open: false, timers: [] };
    game = g;
    stage.innerHTML = '';
    stage.className = 'rps-stage ' + (direct ? `direct count-${players.length}` : `auto ${players.length > 9 ? 'crowd' : ''}`);
    players.forEach((p, order) => stage.appendChild(makeCell(g, p, order)));
    onStatus('');
    if (direct) say(g, '준비!');
    later(g, direct ? 1100 : 500, () => round(g));
  }

  function stop() {
    if (!game) return;
    game.timers.forEach(clearTimeout);
    game = null;
  }

  function later(g, ms, fn) { g.timers.push(setTimeout(() => { if (game === g) fn(); }, ms)); }

  function makeCell(g, p, order) {
    const color = buddy.colorOf(p.i);
    const el = document.createElement('div');
    el.className = 'rps-cell';
    el.style.setProperty('--player-color', color);
    // 직접 낼 때 위쪽 자리는 마주 앉은 사람이 보도록 뒤집는다.
    const topSeats = g.players.length === 2 ? 1 : g.players.length - 2;
    if (g.direct && order < topSeats) el.classList.add('flipped');

    const call = document.createElement('p');
    call.className = 'rps-call';
    const show = document.createElement('div');
    show.className = 'rps-show';
    const face = document.createElement('div');
    face.className = 'rps-face';
    const name = document.createElement('span');
    name.className = 'rps-name';
    name.textContent = p.name;
    if (p.count) {
      const badge = document.createElement('b');
      badge.className = 'rps-count';
      badge.textContent = p.count + (g.goal === 'win' ? '승' : '패');
      name.append(' ', badge);
    }
    el.append(call, show, face, name);

    const cell = { el, call, show, face, color, i: p.i };
    if (g.direct) {
      const pad = document.createElement('div');
      pad.className = 'rps-pad';
      HANDS.forEach((hand) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.dataset.sfx = 'none';
        btn.dataset.hand = hand;
        btn.setAttribute('aria-label', `${p.name} ${HAND_NAMES[hand]}`);
        btn.innerHTML = handSvg(hand, color);
        // 여러 명이 동시에 눌러도 모두 받도록 click 대신 pointerdown을 쓴다.
        btn.addEventListener('pointerdown', () => choose(g, p.i, hand));
        btn.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') choose(g, p.i, hand); });
        pad.appendChild(btn);
      });
      el.appendChild(pad);
    }
    g.cells[p.i] = cell;
    setFace(g, cell, 'idle');
    return el;
  }

  function setFace(g, cell, mood) {
    const size = g.direct ? (g.players.length === 2 ? 104 : 62) : g.players.length > 9 ? 52 : 76;
    cell.face.replaceChildren(buddy.avatar(cell.i, size, mood));
  }

  function say(g, text) {
    if (g.direct) g.active.forEach((i) => { g.cells[i].call.textContent = text; });
    else g.onStatus(text);
  }

  function choose(g, i, hand) {
    if (game !== g || !g.open || g.picks[i] || !g.active.includes(i)) return;
    g.picks[i] = hand;
    g.cells[i].el.classList.add('locked'); // 무엇을 냈는지는 공개 전까지 숨긴다
    fx.play('tap');
    fx.vibrate('turn');
    if (g.shot && g.active.every((k) => g.picks[k])) reveal(g);
  }

  function round(g) {
    g.picks = {};
    g.shot = false;
    g.open = true;
    g.active.forEach((i) => {
      const cell = g.cells[i];
      g.stage.classList.remove('impact');
      cell.el.classList.remove('won', 'lost', 'locked', 'shown');
      cell.el.classList.add('shaking');
      cell.show.innerHTML = g.direct ? '' : handSvg('rock', cell.color);
      setFace(g, cell, 'idle');
    });
    ['가위', '바위', '보!'].forEach((word, beat) => {
      later(g, beat * BEAT_MS, () => {
        say(g, word);
        fx.play(beat < 2 ? 'beat' : 'shoot', beat);
        if (beat < 2) return;
        g.shot = true;
        if (!g.direct) {
          g.picks = randomPicks(g.active);
          reveal(g);
        } else if (g.active.every((i) => g.picks[i])) {
          reveal(g);
        } else {
          g.deadline = setTimeout(() => { if (game === g) reveal(g); }, GRACE_MS);
          g.timers.push(g.deadline);
        }
      });
    });
  }

  function reveal(g) {
    if (!g.open) return;
    g.open = false;
    clearTimeout(g.deadline);
    const result = judge(g.active, g.picks);

    g.active.forEach((i) => {
      const cell = g.cells[i];
      const pick = g.picks[i];
      cell.el.classList.remove('shaking', 'locked');
      cell.el.classList.add('shown');
      cell.show.innerHTML = pick ? handSvg(pick, cell.color) : '<b class="rps-late">안 냈다!</b>';
    });
    g.stage.classList.add('impact');
    fx.vibrate('turn');

    later(g, 650, () => {
      if (!result) {
        say(g, '비겼다!');
        fx.play('draw');
        later(g, 950, () => round(g));
        return;
      }
      mark(g, result.winners, 'won', 'happy', '이겼다!');
      mark(g, result.losers, 'lost', 'wow', '졌다!');
      fx.play('win');
      const next = g.goal === 'win' ? result.winners : result.losers;
      const out = g.goal === 'win' ? result.losers : result.winners;
      if (!g.direct) g.onStatus(next.length > 1 ? `${next.length}명 남았어요` : '결정!');

      later(g, next.length > 1 ? 1300 : 1000, () => {
        out.forEach((i) => g.cells[i].el.classList.add('out'));
        g.active = next;
        if (next.length > 1) { later(g, 350, () => round(g)); return; }
        const champ = next[0];
        const box = g.cells[champ].el.getBoundingClientRect();
        game = null;
        g.onFinish(champ, box);
      });
    });
  }

  function mark(g, list, cls, mood, text) {
    list.forEach((i) => {
      const cell = g.cells[i];
      cell.el.classList.add(cls);
      setFace(g, cell, mood);
      if (g.direct) cell.call.textContent = text;
    });
  }

  return { start, stop, judge, randomPicks, handSvg, MAX_DIRECT };
})();
