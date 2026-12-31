/* 효과음(Web Audio 합성) · 진동 · 꽃가루. 소리 파일 없이 모두 코드로 만든다. */
window.LadderFx = (() => {
  'use strict';

  /* ============ 설정 저장 ============ */
  const KEYS = { sound: 'ladderGame.sound', haptics: 'ladderGame.haptics' };

  function readFlag(key) {
    try { return localStorage.getItem(key) !== '0'; } catch (e) { return true; }
  }
  function writeFlag(key, on) {
    try { localStorage.setItem(key, on ? '1' : '0'); } catch (e) { /* 저장이 막혀도 이번 실행 중에는 동작 */ }
  }

  let soundOn = readFlag(KEYS.sound);
  let hapticsOn = readFlag(KEYS.haptics);

  const motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function reducedMotion() { return !!(motionQuery && motionQuery.matches); }

  /* ============ 오디오 준비 ============ */
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  // 소리가 풀리기를 이보다 오래 기다렸다면 이미 늦은 소리이므로 버린다.
  const MAX_UNLOCK_WAIT_MS = 300;

  let audio = null;
  let master = null;
  let noiseBuffer = null;

  function ensureAudio() {
    if (audio || !AudioCtor) return audio;
    try {
      audio = new AudioCtor();
      master = audio.createGain();
      master.gain.value = 0.8;
      const limiter = audio.createDynamicsCompressor();
      master.connect(limiter);
      limiter.connect(audio.destination);

      noiseBuffer = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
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
    if (!soundOn || !ensureAudio()) return;
    if (audio.state !== 'running') resumeAudio();
  }
  ['pointerup', 'touchend', 'click', 'keydown'].forEach((type) => {
    document.addEventListener(type, unlockOnGesture, { capture: true, passive: true });
  });

  document.addEventListener('visibilitychange', () => {
    if (!audio) return;
    if (document.hidden) {
      try { Promise.resolve(audio.suspend()).catch(() => {}); } catch (e) { /* 무시 */ }
    } else if (soundOn) {
      resumeAudio();
    }
  });

  /* ============ 합성 도구 ============ */
  function envelope(at, attack, dur, peak, out) {
    const g = audio.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    g.connect(out || master);
    return g;
  }

  function tone({ freq, to, type = 'sine', dur = 0.1, gain = 0.2, delay = 0, attack = 0.005, out }) {
    const at = audio.currentTime + delay;
    const osc = audio.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, at + dur);
    osc.connect(envelope(at, attack, dur, gain, out));
    osc.start(at);
    osc.stop(at + dur + 0.02);
  }

  function noise({ freq, q = 1, filter = 'bandpass', dur = 0.05, gain = 0.2, delay = 0, attack = 0.002, out }) {
    const at = audio.currentTime + delay;
    const src = audio.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;
    const f = audio.createBiquadFilter();
    f.type = filter;
    f.frequency.value = freq;
    f.Q.value = q;
    src.connect(f);
    f.connect(envelope(at, attack, dur, gain, out));
    src.start(at, Math.random() * 0.5);
    src.stop(at + dur + 0.02);
  }

  /* ============ 효과음 ============ */
  // 아래로 내려갈수록 낮아지는 5음계(도·레·미·솔·라)
  const SCALE = [1567.98, 1318.51, 1174.66, 1046.5, 880, 783.99, 659.25, 587.33, 523.25];

  function fanfare(delay) {
    // "짜-잔!"
    tone({ freq: 523.25, type: 'triangle', dur: 0.12, gain: 0.25, delay });
    tone({ freq: 783.99, type: 'triangle', dur: 0.12, gain: 0.2, delay });
    [523.25, 659.25, 783.99, 1046.5].forEach((freq) => {
      tone({ freq, type: 'triangle', dur: 0.9, gain: 0.2, delay: delay + 0.13 });
    });
    tone({ freq: 2093, dur: 0.7, gain: 0.06, delay: delay + 0.13 });
    noise({ freq: 5000, filter: 'highpass', q: 0.5, dur: 0.8, gain: 0.14, delay: delay + 0.13 });
    tone({ freq: 220, to: 70, dur: 0.25, gain: 0.35, delay: delay + 0.13 });
  }

  const SOUNDS = {
    tap() { tone({ freq: 620, to: 880, type: 'triangle', dur: 0.07, gain: 0.16 }); },
    add() {
      tone({ freq: 659.25, type: 'triangle', dur: 0.09, gain: 0.18 });
      tone({ freq: 987.77, type: 'triangle', dur: 0.14, gain: 0.18, delay: 0.07 });
    },
    remove() { tone({ freq: 520, to: 260, type: 'triangle', dur: 0.12, gain: 0.18 }); },
    build() {
      SCALE.slice(2, 8).reverse().forEach((freq, i) => {
        tone({ freq, type: 'triangle', dur: 0.12, gain: 0.16, delay: i * 0.055 });
        noise({ freq: 1800, dur: 0.03, gain: 0.12, delay: i * 0.055 });
      });
    },
    go() { tone({ freq: 392, to: 1046.5, dur: 0.2, gain: 0.2 }); },
    // 한 칸 내려갈 때 "톡"
    step(progress) {
      noise({ freq: 2400 - progress * 1200, q: 3, dur: 0.035, gain: 0.22 });
      tone({ freq: 700 - progress * 300, dur: 0.04, gain: 0.07 });
    },
    // 가로줄에서 꺾일 때 "띵"
    turn(progress) {
      const freq = SCALE[Math.min(SCALE.length - 1, Math.floor(progress * SCALE.length))];
      tone({ freq, type: 'triangle', dur: 0.22, gain: 0.24 });
      tone({ freq: freq * 2, dur: 0.12, gain: 0.07 });
    },
    reveal() { fanfare(0); },
    revealAll(count) {
      const gap = Math.min(0.07, 0.8 / count);
      for (let i = 0; i < count; i++) {
        const freq = SCALE[SCALE.length - 1 - (i % SCALE.length)];
        tone({ freq, type: 'triangle', dur: 0.12, gain: 0.16, delay: i * gap });
      }
      fanfare(count * gap + 0.05);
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

  function play(name, arg) { whenReady(() => SOUNDS[name](arg)); }

  // 결과 직전 "두구두구". 도중에 멈출 수 있도록 정지 함수를 돌려준다.
  function drumroll(seconds) {
    let bus = null;
    let stopped = false;
    whenReady(() => {
      if (stopped) return;
      bus = audio.createGain();
      bus.connect(master);
      const gap = 0.05;
      const hits = Math.floor(seconds / gap);
      for (let i = 0; i < hits; i++) {
        const level = 0.12 + 0.3 * (i / hits);
        noise({ freq: 1100, q: 0.8, dur: 0.05, gain: level, delay: i * gap, out: bus });
        tone({ freq: 190, to: 130, dur: 0.05, gain: level * 0.7, delay: i * gap, out: bus });
      }
    });
    return () => {
      stopped = true;
      if (bus) { bus.disconnect(); bus = null; }
    };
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
    if (master) master.gain.value = on ? 0.8 : 0; // 울리던 소리도 바로 끈다
    if (on) play('add');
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
    setHaptics,
    hapticsSupported,
    get soundOn() { return soundOn; },
    get hapticsOn() { return hapticsOn; },
  };
})();
