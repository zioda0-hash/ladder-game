/* 악기와 배경음악. 음원 파일 없이 마림바·우쿨렐레·종소리를 합성해 직접 지은 곡을 연주한다. */
window.LadderMusic = (() => {
  'use strict';

  const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

  /* ============ 악기 ============ */
  // out: 마른 소리가 나갈 곳. 울림(잔향)은 안에서 함께 보낸다.
  function instruments(audio, out) {
    const noiseBuffer = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    // 작은 방에서 연주하는 듯한 울림
    const room = audio.createConvolver();
    const len = Math.floor(audio.sampleRate * 1.1);
    const impulse = audio.createBuffer(2, len, audio.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = impulse.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2;
    }
    room.buffer = impulse;
    const wet = audio.createGain();
    wet.gain.value = 0.16;
    room.connect(wet);
    wet.connect(out);

    function env(at, attack, dur, peak, dest, dry) {
      const g = audio.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      g.connect(dest || out);
      if (!dry && !dest) g.connect(room);
      return g;
    }
    function osc(type, freq, at, dur, node, to) {
      const o = audio.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(freq, at);
      if (to) o.frequency.exponentialRampToValueAtTime(to, at + dur);
      o.connect(node);
      o.start(at);
      o.stop(at + dur + 0.03);
      return o;
    }
    function hiss(at, dur, gain, freq, { type = 'bandpass', q = 1, dest, dry = true, attack = 0.002 } = {}) {
      const src = audio.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;
      const f = audio.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      src.connect(f);
      f.connect(env(at, attack, dur, gain, dest, dry));
      src.start(at, Math.random() * 0.5);
      src.stop(at + dur + 0.03);
    }

    return {
      hiss,
      marimba(at, midi, vel = 1) {
        const f = hz(midi);
        osc('sine', f, at, 0.5, env(at, 0.003, 0.5, 0.3 * vel));
        osc('sine', f * 3.93, at, 0.09, env(at, 0.002, 0.09, 0.1 * vel));
        hiss(at, 0.018, 0.09 * vel, 2200);
      },
      bell(at, midi, vel = 1) {
        const f = hz(midi);
        osc('sine', f, at, 0.9, env(at, 0.002, 0.9, 0.13 * vel));
        osc('sine', f * 2.76, at, 0.35, env(at, 0.002, 0.35, 0.045 * vel));
      },
      // 우쿨렐레처럼 줄을 차례로 튕긴다
      strum(at, notes, vel = 1, up = false) {
        (up ? [...notes].reverse() : notes).forEach((midi, k) => {
          const t = at + k * 0.014;
          const lp = audio.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(2800, t);
          lp.frequency.exponentialRampToValueAtTime(700, t + 0.22);
          lp.connect(env(t, 0.004, 0.3, 0.075 * vel));
          osc('sawtooth', hz(midi), t, 0.3, lp);
        });
      },
      bass(at, midi, dur = 0.34, vel = 1) {
        const g = env(at, 0.008, dur, 0.34 * vel, null, true);
        osc('sine', hz(midi), at, dur, g);
        osc('triangle', hz(midi + 12), at, dur * 0.6, env(at, 0.006, dur * 0.6, 0.1 * vel, null, true));
      },
      // 밝은 금관 "빠-밤"
      brass(at, midi, dur, vel = 1) {
        const lp = audio.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(500, at);
        lp.frequency.exponentialRampToValueAtTime(3200, at + 0.06);
        lp.frequency.exponentialRampToValueAtTime(900, at + dur);
        lp.connect(env(at, 0.02, dur, 0.09 * vel));
        [-5, 5].forEach((cents) => { osc('sawtooth', hz(midi), at, dur, lp).detune.value = cents; });
      },
      // 미끄러지는 피리 소리
      whistle(at, from, to, dur, vel = 1) {
        const o = osc('sine', hz(from), at, dur, env(at, 0.02, dur, 0.17 * vel), hz(to));
        const vib = audio.createOscillator();
        const depth = audio.createGain();
        vib.frequency.value = 9;
        depth.gain.value = 14;
        vib.connect(depth);
        depth.connect(o.frequency);
        vib.start(at);
        vib.stop(at + dur);
      },
      kick(at, vel = 1) { osc('sine', 150, at, 0.16, env(at, 0.002, 0.16, 0.42 * vel, null, true), 48); },
      block(at, midi, vel = 1, dest) { // 나무 토막 "톡"
        osc('sine', hz(midi), at, 0.05, env(at, 0.001, 0.05, 0.22 * vel, dest));
        hiss(at, 0.02, 0.12 * vel, 2600, { dest });
      },
      snap(at, vel = 1) { hiss(at, 0.07, 0.2 * vel, 1900, { q: 1.6, dry: false }); },
      shaker(at, vel = 1) { hiss(at, 0.045, 0.06 * vel, 7000, { type: 'highpass', attack: 0.012 }); },
      drum(at, vel = 1, dest) {
        osc('triangle', 210, at, 0.09, env(at, 0.001, 0.09, 0.24 * vel, dest, true), 120);
        hiss(at, 0.06, 0.24 * vel, 1500, { q: 0.6, dest });
      },
    };
  }

  /* ============ 곡 ============ */
  // 한 마디 = 8분음표 8칸, 0은 쉼. 다장조라 효과음과 늘 어울린다.
  const A1 = [
    [79, 0, 76, 79, 0, 81, 79, 0], [76, 0, 72, 76, 0, 74, 72, 0],
    [81, 0, 77, 81, 0, 84, 81, 0], [79, 0, 0, 74, 76, 0, 74, 0],
    [79, 0, 76, 79, 0, 81, 79, 0], [84, 0, 81, 84, 0, 83, 81, 0],
    [77, 0, 81, 0, 79, 0, 74, 0], [72, 0, 0, 67, 72, 0, 0, 0],
  ];
  const A2 = [...A1.slice(0, 6), [77, 79, 81, 0, 83, 0, 79, 0], [84, 0, 0, 79, 84, 0, 0, 0]];
  const B = [
    [0, 81, 0, 81, 84, 0, 81, 0], [0, 79, 0, 79, 83, 0, 79, 0],
    [0, 76, 0, 76, 79, 0, 76, 0], [81, 0, 79, 0, 76, 0, 0, 0],
    [0, 77, 0, 77, 81, 0, 77, 0], [0, 79, 0, 81, 83, 0, 86, 0],
    [84, 0, 79, 76, 79, 0, 84, 0], [0, 0, 0, 0, 79, 81, 83, 0],
  ];
  const CHORDS = {
    C: [48, [60, 64, 67, 72]], Am: [45, [60, 64, 69, 72]], F: [41, [60, 65, 69, 72]],
    G: [43, [59, 62, 67, 71]], Em: [40, [59, 64, 67, 71]],
  };
  const HARM_A = ['C', 'Am', 'F', 'G', 'C', 'Am', ['F', 'G'], 'C'];
  const HARM_B = ['F', 'G', 'Em', 'Am', 'F', 'G', 'C', 'G'];
  const SONG = [...A1, ...A2, ...B, ...A2];
  const HARMONY = [...HARM_A, ...HARM_A, ...HARM_B, ...HARM_A];
  const STEPS = SONG.length * 8;

  // 장면마다 빠르기와 악기 수가 다르다
  const SCENES = {
    menu: { bpm: 108, drums: 0, bell: false, strum: 0.8 },
    ladder: { bpm: 116, drums: 1, bell: true, strum: 1 },
    ride: { bpm: 132, drums: 2, bell: true, strum: 1 },
    rps: { bpm: 122, drums: 1, bell: false, strum: 1 },
  };

  function playStep(kit, step, at, beatLen, scene) {
    const bar = Math.floor(step / 8) % SONG.length;
    const pos = step % 8;
    const harm = HARMONY[bar];
    const [root, chord] = CHORDS[Array.isArray(harm) ? harm[pos < 4 ? 0 : 1] : harm];
    const note = SONG[bar][pos];
    const human = 0.9 + Math.random() * 0.2;

    if (note) {
      kit.marimba(at, note, 0.85 * human);
      if (scene.bell && bar >= 8 && pos % 2 === 0) kit.bell(at, note + 12, 0.55);
    }
    if (pos === 0) kit.bass(at, root, beatLen * 1.3);
    if (pos === 4) kit.bass(at, Array.isArray(harm) ? root : root + 7, beatLen * 1.1, 0.85);
    if (pos === 7 && scene.drums) kit.bass(at, root + 12, beatLen * 0.4, 0.5);

    if (pos === 2 || pos === 6) kit.strum(at, chord, scene.strum);
    if (pos === 3 || pos === 7) kit.strum(at, chord.slice(1), scene.strum * 0.55, true);

    kit.shaker(at, pos % 2 ? 0.6 : 1);
    if (scene.drums) {
      if (pos === 0 || pos === 4 || (scene.drums > 1 && pos === 3)) kit.kick(at, 0.8);
      if (pos === 2 || pos === 6) kit.snap(at, 0.8);
      if (scene.drums > 1) kit.block(at, pos % 2 ? 84 : 79, 0.35);
    }
  }

  /* ============ 연주기 ============ */
  function player(audio, out) {
    const kit = instruments(audio, out);
    let timer = 0;
    let step = 0;
    let nextAt = 0;
    let scene = SCENES.menu;

    // 소리는 미리 예약해 두어야 화면이 바빠도 박자가 흔들리지 않는다.
    function pump() {
      if (audio.state !== 'running') return;
      if (nextAt < audio.currentTime) nextAt = audio.currentTime + 0.06;
      while (nextAt < audio.currentTime + 0.3) {
        const beat = 60 / scene.bpm;
        playStep(kit, step, nextAt, beat, scene);
        nextAt += beat * (step % 2 ? 0.43 : 0.57); // 살짝 흔들리는 스윙
        step = (step + 1) % STEPS;
      }
    }
    return {
      start() { if (!timer) { timer = setInterval(pump, 70); pump(); } },
      stop() { clearInterval(timer); timer = 0; step = 0; },
      setScene(name) { scene = SCENES[name] || SCENES.menu; },
    };
  }

  return { instruments, player, playStep, SCENES, STEPS };
})();
