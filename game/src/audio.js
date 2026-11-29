// Procedural WebAudio sound effects synthesizer.
// Zero external audio assets; all combat hits, guard clangs, whooshes, specials,
// round bells, and K.O. drops are synthesized live with WebAudio oscillators & noise.

export function createAudioEngine() {
  let ctx = null;
  let muted = false;
  let noiseBuffer = null;

  function ensureContext() {
    if (muted) return null;
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) {
      try {
        ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (!noiseBuffer && ctx) {
      const length = Math.floor(ctx.sampleRate * 0.35);
      noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    return ctx;
  }

  function unlock() {
    ensureContext();
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
  }

  function isMuted() {
    return muted;
  }

  function playTone(freqStart, freqEnd, duration, type, volume, delay = 0) {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, freqEnd), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  function playNoiseBurst(duration, filterFreq, q, volume, delay = 0) {
    const ac = ensureContext();
    if (!ac || !noiseBuffer) return;
    const now = ac.currentTime + delay;
    const src = ac.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.setValueAtTime(q, now);
    const gain = ac.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
    src.start(now);
    src.stop(now + duration + 0.01);
  }

  function playAttackWhoosh(moveId) {
    if (moveId === 'special') {
      playTone(220, 680, 0.18, 'sawtooth', 0.1);
      playNoiseBurst(0.18, 1200, 1.4, 0.12);
    } else if (moveId === 'heavy' || moveId === 'low') {
      playNoiseBurst(0.12, 620, 1.2, 0.09);
      playTone(170, 88, 0.11, 'triangle', 0.07);
    } else {
      playNoiseBurst(0.07, 1450, 1.8, 0.06);
    }
  }

  function playHitImpact(moveId, isKo) {
    if (isKo) {
      playTone(150, 34, 0.45, 'sawtooth', 0.2);
      playNoiseBurst(0.32, 420, 0.8, 0.22);
      playTone(520, 120, 0.25, 'square', 0.1, 0.04);
      return;
    }
    if (moveId === 'special') {
      playTone(280, 52, 0.28, 'sawtooth', 0.18);
      playNoiseBurst(0.24, 960, 0.9, 0.18);
      playTone(880, 260, 0.16, 'triangle', 0.1, 0.02);
    } else if (moveId === 'heavy' || moveId === 'low') {
      playTone(190, 48, 0.19, 'sawtooth', 0.15);
      playNoiseBurst(0.16, 720, 1.0, 0.14);
    } else {
      playTone(240, 85, 0.09, 'triangle', 0.12);
      playNoiseBurst(0.08, 1300, 1.4, 0.1);
    }
  }

  function playBlockClang() {
    playTone(940, 620, 0.1, 'square', 0.09);
    playTone(1480, 1120, 0.08, 'triangle', 0.08, 0.01);
    playNoiseBurst(0.07, 2600, 2.2, 0.08);
  }

  function playDash() {
    playNoiseBurst(0.09, 1800, 1.6, 0.07);
    playTone(320, 140, 0.08, 'sine', 0.06);
  }

  function playJump() {
    playTone(180, 420, 0.11, 'sine', 0.06);
  }

  function playRoundBell() {
    playTone(660, 660, 0.28, 'triangle', 0.12);
    playTone(990, 985, 0.34, 'sine', 0.09, 0.02);
  }

  function playUiClick() {
    playTone(540, 780, 0.06, 'triangle', 0.07);
  }

  function handleEvents(events) {
    for (const ev of events) {
      if (ev.type === 'attack_start') playAttackWhoosh(ev.move.id);
      else if (ev.type === 'hit') playHitImpact(ev.move.id, ev.isKo);
      else if (ev.type === 'block') playBlockClang();
      else if (ev.type === 'dash') playDash();
      else if (ev.type === 'jump') playJump();
      else if (ev.type === 'fight_start') playRoundBell();
    }
  }

  return {
    unlock,
    setMuted,
    isMuted,
    playUiClick,
    handleEvents,
  };
}
