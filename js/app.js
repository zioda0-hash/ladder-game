(() => {
  'use strict';

  /* ============ 상수 ============ */
  const STORAGE_KEY_PARTICIPANTS = 'ladderGame.participants';
  const STORAGE_KEY_DESTINATIONS = 'ladderGame.destinations';
  const STORAGE_KEY_MODE = 'ladderGame.mode';
  const STORAGE_KEY_RPS = 'ladderGame.rps';
  const STORAGE_KEY_LOOKS = 'ladderGame.looks'; // 얼굴 꾸미기는 이 기기에만 저장된다
  const MAX_ENTRIES = 20;
  const FAMILY = ['아빠', '엄마', '첫째', '둘째']; // 처음 열었을 때 들어 있는 사람
  const RELATIVES = ['할아버지', '큰이모', '작은이모', '사촌언니', '사촌오빠']; // 눌러서 추가

  const FAST_FORWARD = 3.5;     // 타는 중에 화면을 누르면 빨라지는 배수
  const FILL_TEXT = '통과';

  const COL_MIN = 58;
  const COL_MAX = 104;
  const ROW_MIN = 16;
  const ROW_MAX = 46;
  const MARGIN_Y = 24;
  const BUDDY_R = 14;

  const SUSPENSE_MS = 900;      // 도착 직전 "두구두구" 시간
  const OPEN_MS = 380;          // 상자 뚜껑이 열리는 시간
  const INTRO_MS = 850;         // 사다리가 조립되는 시간
  const RIDE_CRUISE = 0.6;      // 전체 시간 중 일정한 속도로 내려가는 비율(이후 감속)

  const { COLORS, INK, colorOf } = window.LadderBuddy;

  /* ============ 상태 ============ */
  let participants = [];
  let destinations = [];

  let mode = 'ladder';     // 'ladder' | 'rps'
  let rpsOptions = { play: 'direct', goal: 'win' };
  let looks = {};          // looks[이름] = 얼굴 부품, 'animal' = 동물 캐릭터
  let resting = [];        // resting[참가자] = true -> 가위바위보에서 쉼

  let colW = COL_MIN;      // 화면 크기에 맞춰 정해지는 사다리 간격
  let rowH = 26;
  let ladderLayer = null;  // 나무 사다리 그림(매 프레임 다시 그리지 않도록 보관)

  let ladderRows = 0;
  let rungs = [];          // rungs[row][col] = true -> col과 col+1 사이 가로줄
  let mapping = [];        // mapping[startCol] = endCol
  let pathCache = [];      // pathCache[startCol] = [{x,y}, ...]
  let revealed = [];       // revealed[startCol] = boolean
  let animating = false;
  let ride = null;         // 진행 중인 사다리 타기 { frameId, stopRoll, destBox }
  let scrollBeforeRide = null;
  let introFrame = 0;      // 0이 아니면 사다리 조립 장면이 진행 중
  let puffs = [];          // 착지 먼지
  let rpsTally = {};       // 가위바위보에서 뽑힌 횟수(처음 화면으로 나가면 초기화)

  /* ============ DOM ============ */
  const $ = (id) => document.getElementById(id);
  const fx = window.LadderFx;

  const app = $('app');
  const hint = $('hint');
  const setupScreen = $('setupScreen');
  const gameScreen = $('gameScreen');
  const rpsScreen = $('rpsScreen');
  const modeTabs = $('modeTabs');

  const participantInput = $('participantInput');
  const addParticipantBtn = $('addParticipantBtn');
  const participantList = $('participantList');
  const participantCount = $('participantCount');

  const destinationInput = $('destinationInput');
  const addDestinationBtn = $('addDestinationBtn');
  const destinationList = $('destinationList');
  const destinationCount = $('destinationCount');

  const fillBtn = $('fillBtn');
  const setupWarning = $('setupWarning');
  const startGameBtn = $('startGameBtn');
  const clearAllBtn = $('clearAllBtn');

  const backToSetupBtn = $('backToSetupBtn');
  const reshuffleBtn = $('reshuffleBtn');
  const revealAllBtn = $('revealAllBtn');

  const soundToggle = $('soundToggle');
  const musicToggle = $('musicToggle');
  const hapticsToggle = $('hapticsToggle');

  const ladderScroll = $('ladderScroll');
  const namesRow = $('namesRow');
  const destsRow = $('destsRow');
  const canvas = $('ladderCanvas');
  const ctx = canvas.getContext('2d');

  const resultModal = $('resultModal');
  const modalBuddy = $('modalBuddy');
  const modalName = $('modalName');
  const modalDest = $('modalDest');
  const modalCloseBtn = $('modalCloseBtn');
  const modalSecondBtn = $('modalSecondBtn');

  const allResultsModal = $('allResultsModal');
  const allResultsList = $('allResultsList');
  const allResultsCloseBtn = $('allResultsCloseBtn');
  const playAgainBtn = $('playAgainBtn');

  /* ============ 확인 질문 창 ============ */
  const askModal = $('askModal');
  const askText = $('askText');
  const askYesBtn = $('askYesBtn');
  let answerAsk = null;

  function ask(text, yesLabel) {
    askText.textContent = text;
    askYesBtn.textContent = yesLabel;
    askModal.hidden = false;
    askYesBtn.focus();
    return new Promise((resolve) => { answerAsk = resolve; });
  }
  function closeAsk(answer) {
    if (askModal.hidden) return;
    askModal.hidden = true;
    answerAsk(answer);
  }
  askYesBtn.addEventListener('click', () => closeAsk(true));
  $('askNoBtn').addEventListener('click', () => closeAsk(false));
  askModal.addEventListener('click', (e) => { if (e.target === askModal) closeAsk(false); });

  /* ============ 로컬 저장 ============ */
  function loadSaved() {
    try {
      participants = JSON.parse(localStorage.getItem(STORAGE_KEY_PARTICIPANTS)) || [...FAMILY];
      destinations = JSON.parse(localStorage.getItem(STORAGE_KEY_DESTINATIONS) || '[]');
    } catch (e) {
      participants = [];
      destinations = [];
    }
  }
  function loadChoices() {
    try {
      const savedLooks = JSON.parse(localStorage.getItem(STORAGE_KEY_LOOKS) || '{}');
      if (savedLooks && typeof savedLooks === 'object') looks = savedLooks;
    } catch (e) { /* 기본 얼굴 사용 */ }
    try {
      if (localStorage.getItem(STORAGE_KEY_MODE) === 'rps') mode = 'rps';
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY_RPS) || '{}');
      if (saved.play === 'auto') rpsOptions.play = 'auto';
      if (saved.goal === 'lose') rpsOptions.goal = 'lose';
    } catch (e) { /* 기본값 사용 */ }
  }
  // 직접 꾸민 얼굴 → '아빠'처럼 아는 호칭의 기본 얼굴 → 동물 순서로 정한다.
  function lookFor(name) {
    const saved = Object.hasOwn(looks, name) ? looks[name] : undefined;
    if (saved === 'animal') return null;
    return window.LadderPeople.clean(saved) || window.LadderPeople.preset(name);
  }
  window.LadderBuddy.setLooks((i) => lookFor(participants[i]));

  function persistChoices() {
    localStorage.setItem(STORAGE_KEY_MODE, mode);
    localStorage.setItem(STORAGE_KEY_RPS, JSON.stringify(rpsOptions));
  }
  function persist() {
    localStorage.setItem(STORAGE_KEY_PARTICIPANTS, JSON.stringify(participants));
    localStorage.setItem(STORAGE_KEY_DESTINATIONS, JSON.stringify(destinations));
  }

  /* ============ 소리·진동 버튼 ============ */
  function renderFxToggles() {
    soundToggle.setAttribute('aria-checked', String(fx.soundOn));
    musicToggle.setAttribute('aria-checked', String(fx.musicOn));
    hapticsToggle.setAttribute('aria-checked', String(fx.hapticsOn));
    hapticsToggle.hidden = !fx.hapticsSupported;
  }
  musicToggle.addEventListener('click', () => { fx.setMusic(!fx.musicOn); renderFxToggles(); });
  soundToggle.addEventListener('click', () => { fx.setSound(!fx.soundOn); renderFxToggles(); });
  hapticsToggle.addEventListener('click', () => { fx.setHaptics(!fx.hapticsOn); renderFxToggles(); });

  // 전용 소리가 없는 버튼(data-sfx 없음)은 공통 "톡" 소리를 낸다.
  // 누르는 순간 화면에서 사라지는 버튼도 있어 캡처 단계에서 처리한다.
  document.addEventListener('click', (e) => {
    const btn = e.target.closest && e.target.closest('button');
    if (btn && !btn.disabled && !btn.dataset.sfx) fx.play('tap');
  }, true);

  /* ============ 설정 화면 렌더링 ============ */
  function makeRemoveBtn(text, onRemove) {
    const btn = document.createElement('button');
    btn.className = 'chip-remove';
    btn.type = 'button';
    btn.dataset.sfx = 'none';
    btn.setAttribute('aria-label', text + ' 삭제');
    btn.textContent = '✕';
    btn.addEventListener('click', () => { fx.play('remove'); onRemove(); });
    return btn;
  }

  function renderList(listEl, items, makeItem, onRemoved) {
    listEl.innerHTML = '';
    items.forEach((text, idx) => {
      const li = makeItem(text, idx);
      const span = document.createElement('span');
      span.textContent = text;
      li.appendChild(span);
      li.appendChild(makeRemoveBtn(text, () => {
        items.splice(idx, 1);
        if (onRemoved) onRemoved(idx);
        persist();
        renderSetup();
      }));
      listEl.appendChild(li);
    });
  }

  const LOGOS = {
    ladder: { label: '사다리 타기', parts: ['사다리', '타기'] },
    rps: { label: '가위바위보', parts: ['가위', '바위', '보'] },
  };

  function renderMode() {
    const logo = $('logo');
    if (logo.dataset.mode !== mode) {
      logo.dataset.mode = mode;
      logo.setAttribute('aria-label', LOGOS[mode].label);
      logo.innerHTML = LOGOS[mode].parts
        .map((word, w) => [...word].map((ch) => `<span class="${w % 2 ? 'alt' : ''}" aria-hidden="true">${ch}</span>`).join(''))
        .join(mode === 'ladder' ? '<i></i>' : '');
    }
    modeTabs.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.mode === mode)));
    $('whoTitle').textContent = mode === 'rps' ? '누가 할까요?' : '누가 탈까요?';
    $('ladderOptions').hidden = mode !== 'ladder';
    $('rpsOptions').hidden = mode !== 'rps';
    $('restHint').hidden = participants.length < 3;
    renderQuickAdd();
    $('dressHint').hidden = mode !== 'ladder' || !participants.length;
    document.querySelectorAll('.choice').forEach((group) => {
      group.querySelectorAll('button').forEach((b) => {
        b.setAttribute('aria-checked', String(b.dataset.value === rpsOptions[group.dataset.option]));
      });
    });
    startGameBtn.textContent = mode === 'rps' ? '가위바위보 시작' : '사다리 만들기';
  }

  modeTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    mode = btn.dataset.mode;
    persistChoices();
    renderSetup();
  });
  document.querySelectorAll('.choice').forEach((group) => group.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    rpsOptions[group.dataset.option] = btn.dataset.value;
    persistChoices();
    renderSetup();
  }));

  const rpsPlayers = () => participants.map((name, i) => ({ name, i })).filter((p) => !resting[p.i]);

  function renderSetup() {
    renderMode();
    renderList(participantList, participants, (name, idx) => {
      const li = document.createElement('li');
      li.className = 'buddy-item';
      const face = window.LadderBuddy.avatar(idx, 62);
      if (mode !== 'rps') {
        const dress = document.createElement('button');
        dress.type = 'button';
        dress.className = 'rest-btn';
        dress.setAttribute('aria-label', name + ' 꾸미기');
        dress.appendChild(face);
        dress.addEventListener('click', () => openDress(idx));
        li.appendChild(dress);
        return li;
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rest-btn';
      btn.setAttribute('aria-pressed', String(!resting[idx]));
      btn.setAttribute('aria-label', name + (resting[idx] ? ' 쉬는 중' : ' 참가'));
      btn.appendChild(face);
      btn.addEventListener('click', () => { resting[idx] = !resting[idx]; renderSetup(); });
      li.classList.toggle('resting', !!resting[idx]);
      li.appendChild(btn);
      return li;
    }, (idx) => resting.splice(idx, 1));
    renderList(destinationList, destinations, (_, idx) => {
      const li = document.createElement('li');
      li.className = 'chip';
      li.innerHTML = GIFT_SVG;
      wrapGift(li, idx);
      return li;
    });
    participantCount.textContent = String(participants.length);
    destinationCount.textContent = String(destinations.length);

    const n = participants.length;
    const m = destinations.length;
    const missing = n - m;
    clearAllBtn.hidden = !n && !m;

    if (mode === 'rps') {
      const count = rpsPlayers().length;
      const tooMany = rpsOptions.play === 'direct' && count > window.LadderRps.MAX_DIRECT;
      participantCount.textContent = String(count);
      showSetupWarning(tooMany ? '직접 내기는 4명까지예요. 쉴 사람을 누르거나 ‘캐릭터가 대신’을 골라 주세요'
        : count < 2 && n ? '2명 이상 있어야 할 수 있어요' : '');
      startGameBtn.disabled = count < 2 || tooMany;
      return;
    }

    let warn = '';
    if (n < 2) warn = n || m ? '2명 이상 있어야 탈 수 있어요' : '';
    else if (missing > 0) warn = `결과가 ${missing}개 모자라요`;
    else if (missing < 0) warn = `결과가 ${-missing}개 남아요. 사람을 더하거나 결과를 지워 주세요`;
    showSetupWarning(warn);

    fillBtn.hidden = !(n >= 2 && missing > 0);
    fillBtn.textContent = `남은 ${missing}개를 ‘${FILL_TEXT}’로 채우기`;
    startGameBtn.disabled = !(n >= 2 && n === m);
  }

  function showSetupWarning(text) {
    setupWarning.textContent = text;
    setupWarning.hidden = !text;
  }

  /* ============ 얼굴 꾸미기 ============ */
  const People = window.LadderPeople;
  const dressModal = $('dressModal');
  let dress = null; // { idx, look(null = 동물), tab }

  function openDress(idx) {
    dress = { idx, look: lookFor(participants[idx]), tab: 'preset' };
    $('dressTitle').textContent = `${participants[idx]} 꾸미기`;
    dressModal.hidden = false;
    renderDress();
  }
  function renderDress() {
    const { idx, look } = dress;
    $('dressPreview').replaceChildren(window.LadderBuddy.avatar(idx, 150, 'idle', look));

    // 동물일 때는 부품을 고를 수 없으므로 첫 묶음만 보여 준다.
    const tabs = [['preset', '기본'], ...(look ? Object.entries(People.PARTS).map(([k, p]) => [k, p.label]) : [])];
    const tabBox = $('dressTabs');
    const scrolled = tabBox.scrollLeft;
    tabBox.replaceChildren(...tabs.map(([key, label]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(key === dress.tab));
      b.textContent = label;
      b.addEventListener('click', () => { dress.tab = key; renderDress(); });
      return b;
    }));
    tabBox.scrollLeft = scrolled;

    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const options = dress.tab === 'preset'
      ? [{ label: '동물', look: null }, ...People.PRESETS.map((name) => ({ label: name, look: People.preset(name) }))]
      : Array.from({ length: People.PARTS[dress.tab].count }, (_, v) => ({ look: { ...look, [dress.tab]: v } }));
    $('dressOptions').replaceChildren(...options.map((o, n) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'dress-option';
      b.setAttribute('aria-pressed', String(same(o.look, look)));
      b.setAttribute('aria-label', o.label || `${People.PARTS[dress.tab].label} ${n + 1}번`);
      b.appendChild(window.LadderBuddy.avatar(idx, 62, 'idle', o.look));
      if (o.label) b.append(o.label);
      b.addEventListener('click', () => { dress.look = o.look; renderDress(); });
      return b;
    }));
  }
  function closeDress(save) {
    dressModal.hidden = true;
    if (!save) return;
    looks[participants[dress.idx]] = dress.look || 'animal';
    localStorage.setItem(STORAGE_KEY_LOOKS, JSON.stringify(looks));
    fx.play('add');
    renderSetup();
  }
  $('dressDoneBtn').addEventListener('click', () => closeDress(true));
  $('dressCancelBtn').addEventListener('click', () => closeDress(false));

  fillBtn.addEventListener('click', () => {
    while (destinations.length < participants.length) destinations.push(FILL_TEXT);
    fx.play('add');
    persist();
    renderSetup();
  });

  // 아직 목록에 없는 가족을 눌러서 바로 넣는다. 이름을 바꿔 적었어도 같은 얼굴이면 있는 것으로 본다.
  function renderQuickAdd() {
    const box = $('quickAdd');
    const faces = participants.map((p) => JSON.stringify(lookFor(p)));
    const rest = [...FAMILY, ...RELATIVES].filter((name) =>
      !participants.includes(name) && !faces.includes(JSON.stringify(window.LadderPeople.preset(name))));
    box.hidden = !rest.length || participants.length >= MAX_ENTRIES;
    box.replaceChildren(...rest.map((name) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.sfx = 'none';
      b.setAttribute('aria-label', name + ' 추가');
      b.append(window.LadderBuddy.avatar(participants.length, 34, 'idle', window.LadderPeople.preset(name)), name);
      b.addEventListener('click', () => {
        participants.push(name);
        fx.play('add');
        persist();
        renderSetup();
        participantList.lastElementChild.classList.add('fresh');
      });
      return b;
    }));
  }

  function addEntry(inputEl, arr) {
    const value = inputEl.value.trim();
    if (!value) return;
    if (arr.length >= MAX_ENTRIES) {
      showSetupWarning(`${MAX_ENTRIES}개까지만 넣을 수 있어요`);
      return;
    }
    arr.push(value);
    fx.play('add');
    inputEl.value = '';
    persist();
    renderSetup();
    if (arr === participants) participantList.lastElementChild.classList.add('fresh');
    inputEl.focus();
  }

  addParticipantBtn.addEventListener('click', () => addEntry(participantInput, participants));
  addDestinationBtn.addEventListener('click', () => addEntry(destinationInput, destinations));
  participantInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); addEntry(participantInput, participants); }
  });
  destinationInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); addEntry(destinationInput, destinations); }
  });

  clearAllBtn.addEventListener('click', async () => {
    if (!participants.length && !destinations.length) return;
    if (!await ask('참가자와 결과를 모두 지울까요?', '모두 지우기')) return;
    participants = [];
    destinations = [];
    resting = [];
    persist();
    renderSetup();
  });

  /* ============ 사다리 생성 ============ */
  function generateLadder(n) {
    const rows = Math.min(24, Math.max(10, n * 3));
    const r = Array.from({ length: rows }, () => new Array(Math.max(0, n - 1)).fill(false));
    for (let row = 0; row < rows; row++) {
      let col = Math.random() < 0.5 ? 0 : 1;
      while (col < n - 1) {
        if (Math.random() < 0.45) {
          r[row][col] = true;
          col += 2;
        } else {
          col += 1;
        }
      }
    }
    return { rows, rungs: r };
  }

  function computeMappingAndPaths(n, rows, r) {
    const map = new Array(n).fill(0);
    const paths = new Array(n);
    for (let start = 0; start < n; start++) {
      let col = start;
      const pts = [{ x: colX(start), y: MARGIN_Y }];
      for (let row = 0; row < rows; row++) {
        const yTop = MARGIN_Y + row * rowH;
        const yMid = yTop + rowH / 2;
        const yBottom = MARGIN_Y + (row + 1) * rowH;
        pts.push({ x: colX(col), y: yMid });
        if (col < n - 1 && r[row][col]) {
          col += 1;
          pts.push({ x: colX(col), y: yMid });
        } else if (col > 0 && r[row][col - 1]) {
          col -= 1;
          pts.push({ x: colX(col), y: yMid });
        }
        pts.push({ x: colX(col), y: yBottom });
      }
      map[start] = col;
      paths[start] = pts;
    }
    return { map, paths };
  }

  function colX(col) {
    return (col + 0.5) * colW;
  }

  /* ============ 캔버스 그리기 ============ */
  const isDark = () => !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  const canvasHeight = () => MARGIN_Y * 2 + ladderRows * rowH;

  // 사다리가 화면 한 장에 들어오도록 간격을 정하고 경로를 다시 계산한다(추첨 결과는 그대로).
  function layoutLadder() {
    const n = participants.length;
    const pad = 28;
    const freeW = ladderScroll.clientWidth - pad;
    const freeH = ladderScroll.clientHeight - namesRow.offsetHeight - destsRow.offsetHeight;
    colW = Math.floor(Math.max(COL_MIN, Math.min(COL_MAX, freeW / n)));
    rowH = Math.max(ROW_MIN, Math.min(ROW_MAX, (freeH - MARGIN_Y * 2) / ladderRows));
    ladderScroll.style.setProperty('--col-w', colW + 'px');

    const built = computeMappingAndPaths(n, ladderRows, rungs);
    mapping = built.map;
    pathCache = built.paths;

    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const w = n * colW;
    const h = canvasHeight();
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ladderLayer = document.createElement('canvas');
    ladderLayer.width = canvas.width;
    ladderLayer.height = canvas.height;
    const c = ladderLayer.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintLadder(c, n);
  }

  function plank(c, x, y, w, h, wood) {
    c.beginPath();
    if (c.roundRect) c.roundRect(x, y, w, h, 3); else c.rect(x, y, w, h);
    c.fillStyle = wood.base;
    c.fill();
    c.stroke();
  }

  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const backOut = (p) => 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2;

  // build: 조립 정도(0~1). 기둥이 먼저 내려오고 가로줄이 위에서부터 끼워진다.
  function paintLadder(c, n, build = 1) {
    const rungAt = (row) => clamp01((build - 0.3 - (row / ladderRows) * 0.5) / 0.2);
    const railH = (canvasHeight() - 6) * clamp01(build / 0.4);
    const wood = isDark()
      ? { base: '#A8713F', light: '#C99158', line: '#10163A' }
      : { base: '#DE9A54', light: '#F6C283', line: '#6B3A17' };
    c.strokeStyle = wood.line;
    c.lineWidth = 2;

    const thick = Math.min(8, rowH * 0.42);
    for (let row = 0; row < ladderRows; row++) {
      const y = MARGIN_Y + (row + 0.5) * rowH;
      const p = rungAt(row);
      if (!p) continue;
      for (let col = 0; col < n - 1; col++) {
        if (!rungs[row][col]) continue;
        if (p < 1) {
          const w = colW * backOut(p);
          plank(c, colX(col) + (colW - w) / 2, y - thick / 2, w, thick, wood);
          continue;
        }
        plank(c, colX(col), y - thick / 2, colW, thick, wood);
        c.fillStyle = wood.light;
        c.fillRect(colX(col) + 7, y - thick / 2 + 1.5, colW - 14, 1.6);
      }
    }
    for (let col = 0; col < n; col++) {
      const x = colX(col);
      plank(c, x - 5, 3, 10, railH, wood);
      c.fillStyle = wood.light;
      c.fillRect(x - 3, 7, 2, Math.max(0, railH - 8));
    }
    // 못
    c.fillStyle = wood.line;
    for (let row = 0; row < ladderRows; row++) {
      if (rungAt(row) < 1) continue;
      for (let col = 0; col < n - 1; col++) {
        if (!rungs[row][col]) continue;
        [col, col + 1].forEach((k) => {
          c.beginPath();
          c.arc(colX(k), MARGIN_Y + (row + 0.5) * rowH, 1.5, 0, Math.PI * 2);
          c.fill();
        });
      }
    }
  }

  function playIntro() {
    if (fx.reducedMotion()) return;
    const begin = performance.now();
    const n = participants.length;
    gameScreen.classList.add('intro');
    const step = (now) => {
      const t = clamp01((now - begin) / INTRO_MS);
      if (t === 1) { stopIntro(); redrawAll(); return; }
      ctx.clearRect(0, 0, colW * n, canvasHeight());
      paintLadder(ctx, n, t);
      introFrame = requestAnimationFrame(step);
    };
    introFrame = requestAnimationFrame(step);
  }
  function stopIntro() {
    cancelAnimationFrame(introFrame);
    introFrame = 0;
    gameScreen.classList.remove('intro');
  }

  /* 착지 먼지 */
  function addPuffs(x, y, count) {
    if (fx.reducedMotion()) return;
    for (let i = 0; i < count; i++) {
      const dir = i % 2 ? 1 : -1;
      puffs.push({ x, y: y + BUDDY_R, vx: dir * (30 + Math.random() * 70), vy: -Math.random() * 50, r: 2.5 + Math.random() * 3.5, age: 0 });
    }
  }
  function drawPuffs(dt) {
    puffs = puffs.filter((p) => (p.age += dt) < 0.4);
    puffs.forEach((p) => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      ctx.globalAlpha = 1 - p.age / 0.4;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (1 + p.age * 2), 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  function strokePolyline(points, color, width) {
    if (points.length < 2) return;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
    ctx.strokeStyle = INK;
    ctx.lineWidth = width + 4;
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function partialPolyline(points, fraction) {
    const totalLen = polylineLength(points);
    const targetLen = totalLen * fraction;
    let acc = 0;
    const out = [points[0]];
    for (let i = 1; i < points.length; i++) {
      const segLen = dist(points[i - 1], points[i]);
      if (acc + segLen >= targetLen) {
        const remain = targetLen - acc;
        const t = segLen === 0 ? 0 : remain / segLen;
        out.push({
          x: points[i - 1].x + (points[i].x - points[i - 1].x) * t,
          y: points[i - 1].y + (points[i].y - points[i - 1].y) * t,
          t,
          across: Math.sign(points[i].x - points[i - 1].x), // 가로줄이면 -1 또는 1
        });
        return out;
      }
      out.push(points[i]);
      acc += segLen;
    }
    return points;
  }

  function polylineLength(points) {
    let len = 0;
    for (let i = 1; i < points.length; i++) len += dist(points[i - 1], points[i]);
    return len;
  }
  function dist(a, b) { return Math.hypot(b.x - a.x, b.y - a.y); }

  // skip = 지금 타고 있는 사람(따로 그린다)
  function redrawAll(skip = -1) {
    ctx.clearRect(0, 0, colW * participants.length, canvasHeight());
    ctx.drawImage(ladderLayer, 0, 0, colW * participants.length, canvasHeight());
    const done = revealed.map((_, i) => i).filter((i) => revealed[i] && i !== skip);
    ctx.globalAlpha = skip >= 0 ? 0.35 : 1; // 타는 중에는 지난 길을 흐리게
    done.forEach((i) => strokePolyline(pathCache[i], colorOf(i), 4));
    ctx.globalAlpha = 1;
    done.forEach((i) => {
      const end = pathCache[i][pathCache[i].length - 1];
      window.LadderBuddy.draw(ctx, { x: end.x, y: end.y, r: BUDDY_R, i, mood: 'happy' });
    });
  }

  /* ============ 라벨(이름/결과) 렌더링 ============ */
  const GIFT_SVG = `<svg class="gift" viewBox="0 0 52 58" aria-hidden="true">
    <rect class="gift-body" x="6" y="25" width="40" height="30" rx="3"/>
    <rect class="gift-ribbon" x="21" y="25" width="10" height="30"/>
    <path class="gift-shade" d="M7.5 26.5h37v6h-37z"/>
    <g class="gift-top">
      <path class="gift-ribbon" d="M26 15C20 2 7 4 11 11c2 4 9 5 15 4 6 1 13 0 15-4 4-7-9-9-15 4Z"/>
      <rect class="gift-lid" x="3" y="15" width="46" height="11" rx="3"/>
      <rect class="gift-ribbon" x="20" y="15" width="12" height="11"/>
    </g>
  </svg>`;

  // 상자마다 포장지 색을 달리한다(자리 순서일 뿐 결과와는 관계없다).
  const WRAPS = [
    ['#FFF6DD', '#F2543D'], ['#9BE0F7', '#FFFFFF'], ['#FFC2DC', '#8F6BFF'], ['#C5EDA0', '#FF9F43'], ['#D9CCFF', '#FFC93C'],
  ];
  function wrapGift(el, i) {
    const [box, ribbon] = WRAPS[i % WRAPS.length];
    el.style.setProperty('--box', box);
    el.style.setProperty('--box-lid', `color-mix(in srgb, ${box} 55%, #fff)`);
    el.style.setProperty('--ribbon', ribbon);
  }

  function renderLabels() {
    namesRow.innerHTML = '';
    destsRow.innerHTML = '';
    participants.forEach((name, i) => {
      const cell = document.createElement('div');
      cell.className = 'label-cell';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'name-btn';
      btn.dataset.sfx = 'none';
      btn.style.setProperty('--player-color', colorOf(i));
      btn.appendChild(window.LadderBuddy.avatar(i, 54));
      const label = document.createElement('span');
      label.textContent = name;
      btn.appendChild(label);
      btn.addEventListener('click', () => onNameClick(i));
      cell.appendChild(btn);
      namesRow.appendChild(cell);
    });
    destinations.forEach((text, i) => {
      const cell = document.createElement('div');
      cell.className = 'label-cell';
      const box = document.createElement('div');
      box.className = 'dest-cell';
      box.id = 'dest-' + i;
      box.innerHTML = GIFT_SVG;
      wrapGift(box, i);
      const label = document.createElement('span');
      label.className = 'dest-text';
      label.textContent = text;
      box.appendChild(label);
      cell.appendChild(box);
      destsRow.appendChild(cell);
    });
  }

  function updateNameDestVisualState() {
    participants.forEach((_, i) => {
      namesRow.children[i].firstElementChild.classList.toggle('revealed', !!revealed[i]);
      if (!revealed[i]) return;
      const box = $('dest-' + mapping[i]);
      box.classList.add('lit');
      box.style.setProperty('--player-color', colorOf(i));
    });
    const left = revealed.filter((v) => !v).length;
    if (left === revealed.length) hint.textContent = '누구부터 탈까?';
    else hint.textContent = left ? `${left}명 남았어요` : '모두 도착했어요!';
  }

  /* ============ 게임 시작 / 재섞기 ============ */
  function showScreen(name) {
    const playing = name !== 'setup';
    fx.setScene(playing ? name : 'menu');
    fx.setDuck(name === 'rps' ? 0.6 : 1);
    app.classList.toggle('playing', playing);
    setupScreen.hidden = playing;
    gameScreen.hidden = name !== 'ladder';
    rpsScreen.hidden = name !== 'rps';
    modeTabs.hidden = playing;
    backToSetupBtn.hidden = !playing;
    hint.hidden = name !== 'ladder';
    window.scrollTo(0, 0);
  }

  function startGame() {
    cancelRide();
    fx.play('build');
    const n = participants.length;
    const built = generateLadder(n);
    ladderRows = built.rows;
    rungs = built.rungs;
    revealed = new Array(n).fill(false);

    showScreen('ladder');
    renderLabels();
    layoutLadder();
    ladderScroll.scrollTo(0, 0);
    redrawAll();
    updateNameDestVisualState();
    playIntro();
  }

  async function reshuffle() {
    const unfinished = revealed.some(Boolean) && !revealed.every(Boolean);
    if (unfinished && !await ask('아직 안 탄 사람이 있어요. 새 사다리로 바꿀까요?', '새 사다리')) return;
    startGame();
  }

  backToSetupBtn.addEventListener('click', () => {
    goSetup();
  });
  function goSetup() {
    cancelRide();
    window.LadderRps.stop();
    rpsTally = {};
    showScreen('setup');
    renderSetup();
  }
  reshuffleBtn.addEventListener('click', reshuffle);
  startGameBtn.addEventListener('click', () => (mode === 'rps' ? startRps() : startGame()));

  /* ============ 가위바위보 ============ */
  function startRps() {
    fx.play('build');
    showScreen('rps');
    window.LadderRps.start({
      stage: $('rpsStage'),
      players: rpsPlayers().map((p) => ({ ...p, count: rpsTally[p.i] || 0 })),
      direct: rpsOptions.play === 'direct',
      goal: rpsOptions.goal,
      onStatus: (text) => { $('rpsStatus').textContent = text; },
      onFinish: (i, box) => {
        rpsTally[i] = (rpsTally[i] || 0) + 1;
        const count = rpsTally[i];
        const won = rpsOptions.goal === 'win';
        showReveal({
        i,
        box,
        name: participants[i],
        text: (won ? '이겼다!' : '졌다!') + (count > 1 ? ` ${count}번째` : ''),
        mood: won ? 'happy' : 'wow',
        button: '한 판 더',
        onClose: startRps,
        second: '처음 화면으로',
        onSecond: goSetup,
        });
      },
    });
  }

  window.addEventListener('resize', () => {
    if (gameScreen.hidden) return;
    layoutLadder();
    if (!ride) { stopIntro(); redrawAll(); }
  });

  /* ============ 이름 클릭 -> 애니메이션 ============ */
  // 경로를 따라가며 소리·진동을 낼 지점. at = 전체 길이에 대한 비율(0~1)
  function buildRideEvents(points) {
    const events = [];
    let acc = 0;
    let i = 1; // 한 줄은 [가운데, (꺾인 뒤), 아래] 순서로 들어 있다
    while (i < points.length) {
      acc += dist(points[i - 1], points[i]);
      const turns = points[i + 1].y === points[i].y;
      events.push({ at: acc, type: turns ? 'turn' : 'step' });
      if (turns) {
        acc += dist(points[i], points[i + 1]);
        i += 1;
      }
      acc += dist(points[i], points[i + 1]);
      i += 2;
    }
    return events.map((e) => ({ ...e, at: e.at / acc }));
  }

  // 일정한 속도로 내려가다 끝에서 부드럽게 느려진다.
  function rideProgress(t) {
    const v = 2 / (1 + RIDE_CRUISE);
    if (t <= RIDE_CRUISE) return v * t;
    const rest = 1 - RIDE_CRUISE;
    const u = (t - RIDE_CRUISE) / rest;
    return v * RIDE_CRUISE + v * rest * (u - u * u / 2);
  }

  // 사다리가 화면보다 크면 내려가는 캐릭터가 보이도록 따라간다.
  function keepTipVisible(tip) {
    const el = ladderScroll;
    const left = el.scrollLeft;
    if (tip.x + colW > left + el.clientWidth) el.scrollLeft = tip.x + colW - el.clientWidth;
    else if (tip.x - colW < left) el.scrollLeft = tip.x - colW;

    const overflow = canvas.getBoundingClientRect().top + tip.y + 90 - el.getBoundingClientRect().bottom;
    if (overflow > 0) el.scrollTop += overflow;
  }

  // 세로로는 매달려 내려오고, 가로줄에서는 통통 뛰어 건너간다.
  function drawRider(i, points, tip, elapsed, waiting) {
    const pose = { x: tip.x, y: tip.y, r: BUDDY_R + 2, i, mood: 'ride' };
    if (waiting) {
      pose.mood = 'wow';
      pose.x += Math.sin(elapsed / 22) * 1.6;
      pose.squash = 0.08 + Math.sin(elapsed / 70) * 0.05;
      pose.lookY = 1;
    } else if (tip.across) {
      pose.y -= Math.sin(tip.t * Math.PI) * Math.min(14, colW * 0.18);
      pose.squash = -0.12 * Math.sin(tip.t * Math.PI);
      pose.lookX = tip.across;
      pose.tilt = tip.across * 0.16;
      pose.step = elapsed / 35;
    } else {
      pose.tilt = Math.sin(elapsed / 60) * 0.1;
      pose.step = elapsed / 45;
      pose.squash = -0.06;
      pose.lookY = 1;
    }
    window.LadderBuddy.draw(ctx, pose);
  }

  // 진행 중인 사다리 타기를 정리한다(끝났을 때와 중간에 그만둘 때 모두 사용).
  function cancelRide() {
    if (ride) { fx.setScene('ladder'); fx.setDuck(1); }
    stopIntro();
    puffs = [];
    if (!ride) return;
    cancelAnimationFrame(ride.frameId);
    if (ride.stopRoll) ride.stopRoll();
    if (ride.destBox) ride.destBox.classList.remove('suspense', 'opening');
    namesRow.children[ride.startIdx]?.firstElementChild.classList.remove('away');
    ride = null;
    animating = false;
    redrawAll();
  }

  function onNameClick(startIdx) {
    if (animating) return;
    stopIntro();
    const color = colorOf(startIdx);
    const calm = fx.reducedMotion();
    const events = calm ? [] : buildRideEvents(pathCache[startIdx]);
    const duration = calm ? 0 : Math.min(3800, 1300 + pathCache[startIdx].length * 45);
    let last = performance.now();
    let elapsed = 0;
    let nextEvent = 0;

    animating = true;
    ride = { startIdx, speed: 1, frameId: 0, stopRoll: null, destBox: null };
    scrollBeforeRide = ladderScroll.scrollTop;
    namesRow.children[startIdx].firstElementChild.classList.add('away');
    hint.textContent = '누르면 빨라져요';
    fx.play('go');
    fx.setScene('ride');

    function fireEvents(progress, tip) {
      let passed = null;
      while (nextEvent < events.length && events[nextEvent].at <= progress) {
        // 화면이 잠깐 멈춰 여러 지점을 한꺼번에 지나면 하나만 낸다(꺾임 우선).
        if (!passed || events[nextEvent].type === 'turn') passed = events[nextEvent];
        nextEvent += 1;
      }
      if (!passed) return;
      fx.play(passed.type, passed.at);
      if (passed.type !== 'turn') return;
      fx.vibrate('turn');
      addPuffs(tip.x, tip.y, 4);
    }

    function beginSuspense() {
      fx.setDuck(0.08);
      ride.stopRoll = fx.drumroll(SUSPENSE_MS / 1000);
      ride.destBox = $('dest-' + mapping[startIdx]);
      hint.textContent = '두구두구…';
      ride.destBox.classList.add('suspense');
    }

    function frame(now) {
      // 도착 직전 두구두구는 누르고 있어도 제 속도로 보여 준다.
      const dt = Math.max(0, now - last);
      elapsed += dt * (elapsed < duration ? ride.speed : 1);
      last = Math.max(last, now);
      const t = duration ? Math.min(1, elapsed / duration) : 1;
      const progress = rideProgress(t);
      const points = pathCache[startIdx]; // 화면 크기가 바뀌면 경로도 바뀐다
      const partial = t < 1 ? partialPolyline(points, progress) : points;
      const tip = partial[partial.length - 1];
      redrawAll(startIdx);
      strokePolyline(partial, color, 6);
      fireEvents(progress, tip);
      keepTipVisible(tip);

      drawPuffs(Math.min(dt, 50) / 1000);

      if (t === 1 && !ride.destBox) {
        beginSuspense();
        addPuffs(tip.x, tip.y, 12);
      }
      const waited = elapsed - duration;
      drawRider(startIdx, points, tip, calm ? 0 : elapsed, t === 1);

      if (waited >= SUSPENSE_MS && !calm && !ride.opened) {
        ride.opened = true;
        ride.destBox.classList.replace('suspense', 'opening');
        fx.play('pop');
      }
      if (waited < SUSPENSE_MS + (calm ? 0 : OPEN_MS)) {
        ride.frameId = requestAnimationFrame(frame);
      } else {
        finishReveal(startIdx);
      }
    }
    ride.frameId = requestAnimationFrame(frame);
  }

  // 기다리는 캐릭터가 가끔 폴짝 뛰어 누를 수 있다는 걸 알려 준다.
  setInterval(() => {
    if (gameScreen.hidden || document.hidden || animating || !resultModal.hidden || fx.reducedMotion()) return;
    const waiting = [...namesRow.querySelectorAll('.name-btn:not(.revealed)')];
    if (!waiting.length) return;
    const btn = waiting[Math.floor(Math.random() * waiting.length)];
    btn.classList.add('hop');
    setTimeout(() => btn.classList.remove('hop'), 600);
  }, 1800);

  ladderScroll.addEventListener('pointerdown', () => { if (ride) ride.speed = FAST_FORWARD; });

  function finishReveal(startIdx) {
    const box = $('dest-' + mapping[startIdx]).getBoundingClientRect();
    revealed[startIdx] = true;
    cancelRide();
    updateNameDestVisualState();

    const all = revealed.every(Boolean);
    showReveal({
      i: startIdx,
      box,
      name: participants[startIdx],
      text: destinations[mapping[startIdx]],
      mood: 'wow',
      button: all ? '전체 결과 보기' : '다음 사람',
      onClose() {
        // 따라 내려간 화면을 되돌려 다음 사람이 바로 이름을 누를 수 있게 한다.
        if (scrollBeforeRide !== null) ladderScroll.scrollTop = scrollBeforeRide;
        scrollBeforeRide = null;
        if (all) openAllResults();
      },
    });
  }

  /* ============ 결과 공개 화면(두 게임 공용) ============ */
  let reveal = null;

  function showReveal(opts) {
    reveal = opts;
    modalName.textContent = opts.name;
    modalDest.textContent = opts.text;
    modalBuddy.replaceChildren(window.LadderBuddy.avatar(opts.i, 190, opts.mood));
    modalCloseBtn.textContent = opts.button;
    modalSecondBtn.hidden = !opts.second;
    modalSecondBtn.textContent = opts.second || '';
    resultModal.style.setProperty('--player-color', colorOf(opts.i));
    resultModal.style.setProperty('--ox', opts.box.left + opts.box.width / 2 + 'px');
    resultModal.style.setProperty('--oy', opts.box.top + opts.box.height / 2 + 'px');
    resultModal.hidden = false;
    modalCloseBtn.focus({ preventScroll: true });

    fx.setDuck(0.15);
    fx.play('reveal');
    fx.vibrate('reveal');
    fx.confetti(['#FFFFFF', ...COLORS]);
  }

  function closeReveal(next) {
    fx.setDuck(1);
    resultModal.hidden = true;
    fx.stopConfetti();
    if (next) next();
  }
  modalCloseBtn.addEventListener('click', () => closeReveal(reveal.onClose));
  modalSecondBtn.addEventListener('click', () => closeReveal(reveal.onSecond));

  /* ============ 전체 결과 보기 ============ */
  function openAllResults() {
    allResultsList.innerHTML = '';
    participants.forEach((name, i) => {
      const li = document.createElement('li');
      li.style.setProperty('--i', i);
      li.style.setProperty('--player-color', colorOf(i));
      li.innerHTML = `<span>${escapeHtml(name)}</span><b>${escapeHtml(destinations[mapping[i]])}</b>`;
      li.prepend(window.LadderBuddy.avatar(i, 44, 'happy'));
      allResultsList.appendChild(li);
    });
    allResultsModal.hidden = false;
    playAgainBtn.focus({ preventScroll: true });

    fx.play('revealAll', participants.length);
    fx.vibrate('reveal');
    fx.confetti(COLORS);
  }

  revealAllBtn.addEventListener('click', async () => {
    const left = revealed.filter((v) => !v).length;
    if (left && !await ask(`아직 안 연 상자 ${left}개를 한꺼번에 열까요?`, '모두 열기')) return;
    revealed.fill(true);
    cancelRide();
    redrawAll();
    updateNameDestVisualState();
    openAllResults();
  });
  function closeAllResults() {
    allResultsModal.hidden = true;
    fx.stopConfetti();
  }
  playAgainBtn.addEventListener('click', () => { closeAllResults(); startGame(); });
  allResultsCloseBtn.addEventListener('click', closeAllResults);
  allResultsModal.addEventListener('click', (e) => { if (e.target === allResultsModal) closeAllResults(); });

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[ch]));
  }

  /* ============ PWA: 서비스워커 & 설치 안내 ============ */
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    });
  }

  const installToast = $('installToast');
  const installToastText = $('installToastText');
  const installToastAction = $('installToastAction');
  const installToastClose = $('installToastClose');

  let deferredPrompt = null;
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const dismissedKey = 'ladderGame.installDismissed';

  function showToast(text, showAction) {
    if (localStorage.getItem(dismissedKey) === '1') return;
    installToastText.textContent = text;
    installToastAction.hidden = !showAction;
    installToast.hidden = false;
  }
  installToastClose.addEventListener('click', () => {
    installToast.hidden = true;
    localStorage.setItem(dismissedKey, '1');
  });

  if (!isStandalone) {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      showToast('휴대폰에 앱처럼 설치할 수 있어요', true);
    });
    installToastAction.addEventListener('click', async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      deferredPrompt = null;
      installToast.hidden = true;
    });
    if (isIOS) {
      showToast('공유 버튼(⬆️) → "홈 화면에 추가"로 설치할 수 있어요', false);
    }
  }

  /* ============ 키보드: Esc로 창 닫기 ============ */
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!askModal.hidden) closeAsk(false);
    else if (!dressModal.hidden) closeDress(false);
    else if (!resultModal.hidden) closeReveal(reveal.onSecond || reveal.onClose);
    else if (!allResultsModal.hidden) closeAllResults();
  });

  /* ============ 초기화 ============ */
  loadSaved();
  loadChoices();
  renderFxToggles();
  renderSetup();
})();
