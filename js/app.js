(() => {
  'use strict';

  /* ============ 상수 ============ */
  const STORAGE_KEY_PARTICIPANTS = 'ladderGame.participants';
  const STORAGE_KEY_DESTINATIONS = 'ladderGame.destinations';
  const MAX_ENTRIES = 20;

  const COL_WIDTH = 56;
  const ROW_HEIGHT = 26;
  const MARGIN_Y = 18;

  const COLORS = [
    '#7C5CEF', '#00C2A8', '#FF7E5F', '#3D8BFF', '#F5A623',
    '#E8555A', '#22B07D', '#9C6ADE', '#2FB2E0', '#D45CC7',
  ];

  /* ============ 상태 ============ */
  let participants = [];
  let destinations = [];

  let ladderRows = 0;
  let rungs = [];          // rungs[row][col] = true -> col과 col+1 사이 가로줄
  let mapping = [];        // mapping[startCol] = endCol
  let pathCache = [];      // pathCache[startCol] = [{x,y}, ...]
  let revealed = [];       // revealed[startCol] = boolean
  let revealedPaths = {};  // { startCol: [{x,y},...] } 확인 완료된 경로(고정 표시용)
  let animating = false;

  /* ============ DOM ============ */
  const $ = (id) => document.getElementById(id);

  const setupScreen = $('setupScreen');
  const gameScreen = $('gameScreen');

  const participantInput = $('participantInput');
  const addParticipantBtn = $('addParticipantBtn');
  const participantList = $('participantList');
  const participantCount = $('participantCount');

  const destinationInput = $('destinationInput');
  const addDestinationBtn = $('addDestinationBtn');
  const destinationList = $('destinationList');
  const destinationCount = $('destinationCount');

  const setupWarning = $('setupWarning');
  const startGameBtn = $('startGameBtn');
  const clearAllBtn = $('clearAllBtn');

  const backToSetupBtn = $('backToSetupBtn');
  const reshuffleBtn = $('reshuffleBtn');
  const revealAllBtn = $('revealAllBtn');

  const namesRow = $('namesRow');
  const destsRow = $('destsRow');
  const canvas = $('ladderCanvas');
  const ctx = canvas.getContext('2d');

  const resultModal = $('resultModal');
  const modalName = $('modalName');
  const modalDest = $('modalDest');
  const modalCloseBtn = $('modalCloseBtn');

  const allResultsModal = $('allResultsModal');
  const allResultsList = $('allResultsList');
  const allResultsCloseBtn = $('allResultsCloseBtn');

  /* ============ 로컬 저장 ============ */
  function loadSaved() {
    try {
      participants = JSON.parse(localStorage.getItem(STORAGE_KEY_PARTICIPANTS) || '[]');
      destinations = JSON.parse(localStorage.getItem(STORAGE_KEY_DESTINATIONS) || '[]');
    } catch (e) {
      participants = [];
      destinations = [];
    }
  }
  function persist() {
    localStorage.setItem(STORAGE_KEY_PARTICIPANTS, JSON.stringify(participants));
    localStorage.setItem(STORAGE_KEY_DESTINATIONS, JSON.stringify(destinations));
  }

  /* ============ 설정 화면 렌더링 ============ */
  function renderChipList(listEl, items, onRemove) {
    listEl.innerHTML = '';
    items.forEach((text, idx) => {
      const li = document.createElement('li');
      li.className = 'chip';
      const span = document.createElement('span');
      span.textContent = text;
      const removeBtn = document.createElement('button');
      removeBtn.className = 'chip-remove';
      removeBtn.type = 'button';
      removeBtn.setAttribute('aria-label', text + ' 삭제');
      removeBtn.textContent = '✕';
      removeBtn.addEventListener('click', () => onRemove(idx));
      li.appendChild(span);
      li.appendChild(removeBtn);
      listEl.appendChild(li);
    });
  }

  function renderSetup() {
    renderChipList(participantList, participants, (idx) => {
      participants.splice(idx, 1);
      persist();
      renderSetup();
    });
    renderChipList(destinationList, destinations, (idx) => {
      destinations.splice(idx, 1);
      persist();
      renderSetup();
    });
    participantCount.textContent = String(participants.length);
    destinationCount.textContent = String(destinations.length);

    const n = participants.length;
    const m = destinations.length;
    let warn = '';
    if (n > 0 && n < 2) warn = '참가자를 2명 이상 등록해주세요.';
    else if (n !== m) warn = `참가자 수(${n})와 결과 수(${m})가 같아야 시작할 수 있어요.`;

    if (warn) {
      setupWarning.textContent = warn;
      setupWarning.hidden = false;
    } else {
      setupWarning.hidden = true;
    }
    startGameBtn.disabled = !(n >= 2 && n === m);
  }

  function addEntry(inputEl, arr) {
    const value = inputEl.value.trim();
    if (!value) return;
    if (arr.length >= MAX_ENTRIES) {
      alert(`최대 ${MAX_ENTRIES}개까지 등록할 수 있어요.`);
      return;
    }
    arr.push(value);
    inputEl.value = '';
    persist();
    renderSetup();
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

  clearAllBtn.addEventListener('click', () => {
    if (!participants.length && !destinations.length) return;
    if (!confirm('참가자와 결과 목록을 모두 지울까요?')) return;
    participants = [];
    destinations = [];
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
        const yTop = MARGIN_Y + row * ROW_HEIGHT;
        const yMid = yTop + ROW_HEIGHT / 2;
        const yBottom = MARGIN_Y + (row + 1) * ROW_HEIGHT;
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
    return col * COL_WIDTH + COL_WIDTH / 2;
  }

  /* ============ 캔버스 그리기 ============ */
  function setupCanvasSize(n) {
    const cssWidth = n * COL_WIDTH;
    const cssHeight = MARGIN_Y * 2 + ladderRows * ROW_HEIGHT;
    const dpr = window.devicePixelRatio || 1;
    canvas.style.width = cssWidth + 'px';
    canvas.style.height = cssHeight + 'px';
    canvas.width = Math.round(cssWidth * dpr);
    canvas.height = Math.round(cssHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { cssWidth, cssHeight };
  }

  function drawBaseLadder(n) {
    const isDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const railColor = isDark ? '#4A4270' : '#D9D2F5';
    const cssHeight = MARGIN_Y * 2 + ladderRows * ROW_HEIGHT;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 세로 레일
    ctx.strokeStyle = railColor;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (let c = 0; c < n; c++) {
      ctx.beginPath();
      ctx.moveTo(colX(c), MARGIN_Y);
      ctx.lineTo(colX(c), cssHeight - MARGIN_Y);
      ctx.stroke();
    }

    // 가로 사다리칸
    for (let row = 0; row < ladderRows; row++) {
      const y = MARGIN_Y + row * ROW_HEIGHT + ROW_HEIGHT / 2;
      for (let c = 0; c < n - 1; c++) {
        if (rungs[row][c]) {
          ctx.beginPath();
          ctx.moveTo(colX(c), y);
          ctx.lineTo(colX(c + 1), y);
          ctx.stroke();
        }
      }
    }
  }

  function strokePolyline(points, color, width) {
    if (points.length < 2) return;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i].x, points[i].y);
    }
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

  function redrawAll(n) {
    drawBaseLadder(n);
    Object.keys(revealedPaths).forEach((startStr) => {
      const start = Number(startStr);
      strokePolyline(revealedPaths[start], COLORS[start % COLORS.length], 4);
    });
  }

  /* ============ 라벨(이름/결과) 렌더링 ============ */
  function renderLabels() {
    namesRow.innerHTML = '';
    destsRow.innerHTML = '';
    participants.forEach((name, i) => {
      const cell = document.createElement('div');
      cell.className = 'label-cell';
      cell.style.width = COL_WIDTH + 'px';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'name-btn';
      btn.style.setProperty('--player-color', COLORS[i % COLORS.length]);
      btn.textContent = name;
      btn.addEventListener('click', () => onNameClick(i));
      cell.appendChild(btn);
      namesRow.appendChild(cell);
    });
    destinations.forEach((text, i) => {
      const cell = document.createElement('div');
      cell.className = 'label-cell';
      cell.style.width = COL_WIDTH + 'px';
      const box = document.createElement('div');
      box.className = 'dest-cell';
      box.id = 'dest-' + i;
      box.textContent = text;
      cell.appendChild(box);
      destsRow.appendChild(cell);
    });
  }

  function updateNameDestVisualState() {
    participants.forEach((_, i) => {
      const btn = namesRow.children[i]?.querySelector('.name-btn');
      if (!btn) return;
      btn.classList.toggle('revealed', !!revealed[i]);
    });
    destinations.forEach((_, destIdx) => {
      const box = $('dest-' + destIdx);
      if (!box) return;
      const startIdx = mapping.findIndex((end, s) => end === destIdx && revealed[s]);
      if (startIdx !== -1) {
        box.classList.add('lit');
        box.style.setProperty('--player-color', COLORS[startIdx % COLORS.length]);
      } else {
        box.classList.remove('lit');
      }
    });
  }

  /* ============ 게임 시작 / 재섞기 ============ */
  function startGame() {
    const n = participants.length;
    const built = generateLadder(n);
    ladderRows = built.rows;
    rungs = built.rungs;
    const result = computeMappingAndPaths(n, ladderRows, rungs);
    mapping = result.map;
    pathCache = result.paths;
    revealed = new Array(n).fill(false);
    revealedPaths = {};

    setupScreen.hidden = true;
    gameScreen.hidden = false;

    renderLabels();
    setupCanvasSize(n);
    redrawAll(n);
    updateNameDestVisualState();
  }

  function reshuffle() {
    const anyRevealed = revealed.some(Boolean);
    if (anyRevealed && !confirm('이미 확인한 결과가 있어요. 새 사다리를 만들까요?')) return;
    startGame();
  }

  backToSetupBtn.addEventListener('click', () => {
    gameScreen.hidden = true;
    setupScreen.hidden = false;
    renderSetup();
  });
  reshuffleBtn.addEventListener('click', reshuffle);
  startGameBtn.addEventListener('click', startGame);

  window.addEventListener('resize', () => {
    if (gameScreen.hidden) return;
    setupCanvasSize(participants.length);
    redrawAll(participants.length);
  });

  /* ============ 이름 클릭 -> 애니메이션 ============ */
  function onNameClick(startIdx) {
    if (animating) return;
    const n = participants.length;
    const points = pathCache[startIdx];
    const color = COLORS[startIdx % COLORS.length];
    animating = true;

    const duration = 700 + points.length * 15;
    const startTime = performance.now();

    function frame(now) {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 2);
      redrawAll(n);
      const partial = partialPolyline(points, eased);
      strokePolyline(partial, color, 5);
      // 진행 중인 위치에 점 표시
      const tip = partial[partial.length - 1];
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 5, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();

      if (t < 1) {
        requestAnimationFrame(frame);
      } else {
        finishReveal(startIdx);
      }
    }
    requestAnimationFrame(frame);
  }

  function finishReveal(startIdx) {
    revealed[startIdx] = true;
    revealedPaths[startIdx] = pathCache[startIdx];
    updateNameDestVisualState();
    animating = false;

    const destIdx = mapping[startIdx];
    modalName.textContent = participants[startIdx];
    modalDest.textContent = destinations[destIdx];
    resultModal.hidden = false;
  }

  modalCloseBtn.addEventListener('click', () => { resultModal.hidden = true; });
  resultModal.addEventListener('click', (e) => { if (e.target === resultModal) resultModal.hidden = true; });

  /* ============ 전체 결과 보기 ============ */
  revealAllBtn.addEventListener('click', () => {
    const n = participants.length;
    for (let i = 0; i < n; i++) {
      revealed[i] = true;
      revealedPaths[i] = pathCache[i];
    }
    redrawAll(n);
    updateNameDestVisualState();

    allResultsList.innerHTML = '';
    participants.forEach((name, i) => {
      const li = document.createElement('li');
      li.innerHTML = `<span>${escapeHtml(name)}</span><b>→ ${escapeHtml(destinations[mapping[i]])}</b>`;
      allResultsList.appendChild(li);
    });
    allResultsModal.hidden = false;
  });
  allResultsCloseBtn.addEventListener('click', () => { allResultsModal.hidden = true; });
  allResultsModal.addEventListener('click', (e) => { if (e.target === allResultsModal) allResultsModal.hidden = true; });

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

  /* ============ 초기화 ============ */
  loadSaved();
  renderSetup();
})();
