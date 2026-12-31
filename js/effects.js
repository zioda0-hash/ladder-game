/* 효과음·배경음악 켜고 끄기, 진동, 꽃가루. 악기와 곡은 music.js에 있다. */
window.LadderFx = (() => {
  'use strict';

  /* ============ 설정 저장 ============ */
  const KEYS = { sound: 'ladderGame.sound', music: 'ladderGame.music', haptics: 'ladderGame.haptics' };

  function readFlag(key) {
    try { return localStorage.getItem(key) !== '0'; } catch (e) { return true; }
  }
  function hasFlag(key) {
    try { return localStorage.getItem(key) !== null; } catch (e) { return false; }
  }
  function writeFlag(key, on) {
    try { localStorage.setItem(key, on ? '1' : '0'); } catch (e) { /* 저장이 막혀도 이번 실행 중에는 동작 */ }
  }

  let soundOn = readFlag(KEYS.sound);
  let musicOn = readFlag(KEYS.music) && (soundOn || hasFlag(KEYS.music)); // 전에 소리를 꺼 둔 사람에게 갑자기 음악이 나오지 않게
  let hapticsOn = readFlag(KEYS.haptics);

  const motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function reducedMotion() { return !!(motionQuery && motionQuery.matches); }

  /* ============ 오디오 준비 ============ */
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  // 소리가 풀리기를 이보다 오래 기다렸다면 이미 늦은 소리이므로 버린다.
  const MAX_UNLOCK_WAIT_MS = 300;

  let audio = null;
  let sfxBus = null;
  let musicBus = null;
  let kit = null;   // 효과음용 악기
  let band = null;  // 배경음악 연주기

  function ensureAudio() {
    if (audio || !AudioCtor) return audio;
    try {
      audio = new AudioCtor();
      const limiter = audio.createDynamicsCompressor();
      limiter.connect(audio.destination);
      sfxBus = audio.createGain();
      sfxBus.gain.value = soundOn ? 0.85 : 0;
      sfxBus.connect(limiter);
      musicBus = audio.createGain();
      musicBus.gain.value = 0;
      musicBus.connect(limiter);
      kit = window.LadderMusic.instruments(audio, sfxBus);
      band = window.LadderMusic.player(audio, musicBus);
      band.setScene(scene);
      applyMusicLevel(0.4);
      if (musicOn) band.start();
    } catch (e) {
      audio = null;
    }
    return audio;
  }

  function resumeAudio() {
    try {
      return Promise.resolve(audio.resume()).catch(() => {});
    } catch (e) {
      return Promise.resolve();
    }
  }

  // 휴대폰 브라우저는 화면을 누른 순간에만 소리를 허용한다. 전화·화면 잠금 뒤 다시
  // 멈춰 있을 수도 있으므로 한 번만이 아니라 누를 때마다 확인한다.
  function unlockOnGesture() {
    if (!(soundOn || musicOn) || !ensureAudio()) return;
    if (audio.state !== 'running') resumeAudio();
  }
  ['pointerup', 'touchend', 'click', 'keydown'].forEach((type) => {
    document.addEventListener(type, unlockOnGesture, { capture: true, passive: true });
  });

  document.addEventListener('visibilitychange', () => {
    if (!audio) return;
    if (document.hidden) {
      try { Promise.resolve(audio.suspend()).catch(() => {}); } catch (e) { /* 무시 */ }
    } else if (soundOn || musicOn) {
      resumeAudio();
    }
  });

  /* ============ 효과음 ============ */
  // 배경음악과 같은 악기·같은 음계(도레미솔라)를 써서 겹쳐 울려도 어울린다.
  const LADDER = [96, 93, 91, 88, 86, 84, 81, 79, 76, 74, 72];
  const pick = (list) => list[Math.floor(Math.random() * list.length)];

  function fanfare(t) {
    [60, 64, 67].forEach((m) => { kit.brass(t, m, 0.13); kit.brass(t + 0.16, m, 0.13); });
    [60, 67, 72, 76].forEach((m) => kit.brass(t + 0.34, m, 0.9, 1.15));
    [72, 76, 79, 84, 88, 91].forEach((m, i) => kit.bell(t + 0.36 + i * 0.055, m, 1.1));
    kit.bass(t + 0.34, 48, 0.7);
    [0, 0.16, 0.34].forEach((d) => kit.kick(t + d));
    kit.hiss(t + 0.34, 1, 0.16, 6000, { type: 'highpass', dry: false });
  }

  const SOUNDS = {
    tap(t) { kit.marimba(t, pick([72, 76, 79]), 0.75); },
    add(t) { kit.marimba(t, 76); kit.marimba(t + 0.08, 84); kit.bell(t + 0.08, 96, 0.5); },
    remove(t) { kit.marimba(t, 72, 0.9); kit.marimba(t + 0.08, 64, 0.8); },
    build(t) {
      [60, 64, 67, 72, 76, 79, 84].forEach((m, i) => {
        kit.marimba(t + i * 0.075, m, 0.9);
        kit.block(t + i * 0.075, 76 + (i % 2) * 5, 0.7);
      });
      kit.bell(t + 0.56, 96);
    },
    go(t) { kit.whistle(t, 72, 91, 0.32); kit.bell(t + 0.3, 91, 0.7); },
    step(t) { kit.block(t, pick([79, 81, 84]), 0.6); },
    turn(t, progress) {
      const m = LADDER[Math.min(LADDER.length - 1, Math.floor(progress * LADDER.length))];
      kit.marimba(t, m, 1.25);
      kit.bell(t, m, 0.6);
    },
    pop(t) {
      kit.whistle(t, 60, 86, 0.12, 1.6);
      [84, 88, 91, 96].forEach((m, i) => kit.bell(t + 0.1 + i * 0.05, m, 0.9));
    },
    beat(t, n) { kit.kick(t, 1.1); kit.drum(t, 1.1); kit.marimba(t, n ? 72 : 67, 1.3); },
    shoot(t) {
      kit.kick(t, 1.2);
      kit.snap(t, 2);
      [72, 76, 79, 84].forEach((m) => kit.marimba(t, m, 0.9));
      kit.brass(t, 72, 0.22, 1.4);
    },
    draw(t) { kit.marimba(t, 76); kit.marimba(t + 0.13, 75); kit.whistle(t + 0.26, 74, 67, 0.34, 0.9); },
    win(t) { [72, 76, 79, 84].forEach((m, i) => kit.marimba(t + i * 0.07, m)); kit.bell(t + 0.28, 96, 0.9); },
    reveal(t) { fanfare(t); },
    revealAll(t, count) {
      const gap = Math.min(0.09, 0.8 / count);
      const up = [60, 64, 67, 72, 76, 79, 84, 88, 91];
      for (let i = 0; i < count; i++) kit.marimba(t + i * gap, up[i % up.length], 0.9);
      fanfare(t + count * gap + 0.05);
    },
  };

  function whenReady(fn) {
    if (!soundOn || !ensureAudio()) return;
    const run = () => { try { fn(); } catch (e) { /* 소리 문제로 게임이 멈추면 안 된다 */ } };
    if (audio.state === 'running') { run(); return; }
    const asked = performance.now();
    resumeAudio().then(() => {
      if (soundOn && audio.state === 'running' && performance.now() - asked < MAX_UNLOCK_WAIT_MS) run();
    });
  }

  function play(name, arg) { whenReady(() => SOUNDS[name](audio.currentTime + 0.005, arg)); }

  // 결과 직전 "두구두구". 도중에 멈출 수 있도록 정지 함수를 돌려준다.
  function drumroll(seconds) {
    let bus = null;
    let stopped = false;
    whenReady(() => {
      if (stopped) return;
      bus = audio.createGain();
      bus.connect(sfxBus);
      const t = audio.currentTime;
      const gap = 0.055;
      const hits = Math.floor(seconds / gap);
      for (let i = 0; i < hits; i++) kit.drum(t + i * gap, (0.35 + 0.75 * (i / hits)) * (i % 2 ? 0.75 : 1), bus);
    });
    return () => {
      stopped = true;
      if (bus) { bus.disconnect(); bus = null; }
    };
  }

  /* ============ 배경음악 ============ */
  const MUSIC_LEVEL = 0.42;
  let scene = 'menu';
  let duck = 1;

  function applyMusicLevel(seconds) {
    if (!musicBus) return;
    const g = musicBus.gain;
    g.cancelScheduledValues(audio.currentTime);
    g.setTargetAtTime(musicOn ? MUSIC_LEVEL * duck : 0, audio.currentTime, seconds);
  }
  function setScene(name) {
    scene = name;
    if (band) band.setScene(name);
  }
  // 두구두구·팡파르가 돋보이도록 음악을 잠깐 줄인다(1 = 원래 크기).
  function setDuck(level) {
    duck = level;
    applyMusicLevel(level < 1 ? 0.05 : 0.4);
  }

  /* ============ 진동 ============ */
  const hapticsSupported = typeof navigator.vibrate === 'function';
  const PATTERNS = { toggle: 30, turn: 12, reveal: [90, 50, 220] };

  function vibrate(name) {
    if (!hapticsOn || !hapticsSupported) return;
    try { navigator.vibrate(PATTERNS[name]); } catch (e) { /* 무시 */ }
  }

  /* ============ 꽃가루 ============ */
  let confettiCanvas = null;
  let confettiFrame = 0;

  function stopConfetti() {
    cancelAnimationFrame(confettiFrame);
    if (confettiCanvas) { confettiCanvas.remove(); confettiCanvas = null; }
  }

  function confetti(colors) {
    stopConfetti();
    if (reducedMotion()) return;

    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const el = document.createElement('canvas');
    el.className = 'confetti';
    el.setAttribute('aria-hidden', 'true');
    el.width = Math.round(w * dpr);
    el.height = Math.round(h * dpr);
    document.body.appendChild(el);
    confettiCanvas = el;
    const c = el.getContext('2d');

    const LIFE = 2.4;
    const pieces = Array.from({ length: 110 }, (_, i) => {
      const angle = Math.random() * Math.PI * 2;
      const speed = 160 + Math.random() * 420;
      return {
        x: w / 2,
        y: h * 0.42,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 260,
        size: 6 + Math.random() * 6,
        spin: Math.random() * Math.PI * 2,
        spinSpeed: (Math.random() - 0.5) * 14,
        round: Math.random() < 0.3,
        color: colors[i % colors.length],
      };
    });

    const begin = performance.now();
    let last = begin;
    function frame(now) {
      const age = (now - begin) / 1000;
      if (age >= LIFE) { stopConfetti(); return; }
      const dt = Math.max(0, Math.min(0.04, (now - last) / 1000));
      last = now;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, w, h);
      c.globalAlpha = Math.min(1, (LIFE - age) / 0.6);
      pieces.forEach((p) => {
        p.vx *= 1 - 1.6 * dt;
        p.vy = p.vy * (1 - 1.6 * dt) + 720 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.spin += p.spinSpeed * dt;
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.spin);
        c.fillStyle = p.color;
        if (p.round) {
          c.beginPath();
          c.arc(0, 0, p.size / 2, 0, Math.PI * 2);
          c.fill();
        } else {
          c.scale(1, Math.cos(p.spin * 1.7)); // 종이가 팔랑이는 느낌
          c.fillRect(-p.size / 2, -p.size / 3, p.size, p.size / 1.5);
        }
        c.restore();
      });
      confettiFrame = requestAnimationFrame(frame);
    }
    confettiFrame = requestAnimationFrame(frame);
  }

  /* ============ 켜고 끄기 ============ */
  function setSound(on) {
    soundOn = on;
    writeFlag(KEYS.sound, on);
    if (sfxBus) sfxBus.gain.value = on ? 0.85 : 0; // 울리던 소리도 바로 끈다
    if (on) play('add');
  }
  function setMusic(on) {
    musicOn = on;
    writeFlag(KEYS.music, on);
    if (on && ensureAudio()) { resumeAudio(); band.start(); }
    applyMusicLevel(0.05);
    if (!on && band) band.stop();
  }
  function setHaptics(on) {
    hapticsOn = on;
    writeFlag(KEYS.haptics, on);
    if (on) vibrate('toggle');
    else if (hapticsSupported) { try { navigator.vibrate(0); } catch (e) { /* 무시 */ } }
  }

  return {
    play,
    drumroll,
    vibrate,
    confetti,
    stopConfetti,
    reducedMotion,
    setSound,
    setMusic,
    setScene,
    setDuck,
    get musicOn() { return musicOn; },
    setHaptics,
    hapticsSupported,
    get soundOn() { return soundOn; },
    get hapticsOn() { return hapticsOn; },
  };
})();
