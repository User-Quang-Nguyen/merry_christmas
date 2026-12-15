/**
 * Pure Web Audio API Music Box Synthesizer & Gift Chime SFX
 * Exposes window.MusicBox
 */
(function (global) {
  'use strict';

  const AudioCtx = global.AudioContext || global.webkitAudioContext;

  // Note frequencies (Hz) - C4 to G6
  const NOTE_FREQ = {
    C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.00, A3: 220.00, B3: 246.94,
    C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.00, A4: 440.00, B4: 493.88,
    C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.00, B5: 987.77,
    C6: 1046.50, D6: 1174.66, E6: 1318.51, G6: 1567.98
  };

  // Tempo: 116 BPM -> 1 beat (quarter note) ≈ 0.5172s
  const BEAT_SEC = 60 / 116;

  /**
   * "Jingle Bells" arrangement in C major (Chorus + Verse) for seamless looping.
   * Each step: [beatDuration, melodyNoteOrNull, harmonyNotesArray]
   */
  const SONG_STEPS = [
    // === CHORUS ===
    // Bar 1 (C): "Jin-gle bells"
    [1.0, 'E5', ['C4', 'G4']],
    [1.0, 'E5', []],
    [2.0, 'E5', ['E4', 'G4']],

    // Bar 2 (C): "jin-gle bells"
    [1.0, 'E5', ['C4', 'G4']],
    [1.0, 'E5', []],
    [2.0, 'E5', ['E4', 'G4']],

    // Bar 3 (C): "jin-gle all the"
    [1.0, 'E5', ['C4', 'G4']],
    [1.0, 'G5', []],
    [1.5, 'C5', ['E4', 'G4']],
    [0.5, 'D5', []],

    // Bar 4 (C): "way!"
    [4.0, 'E5', ['C4', 'G4']],

    // Bar 5 (F): "Oh what fun it"
    [1.0, 'F5', ['F4', 'A4']],
    [1.0, 'F5', []],
    [1.5, 'F5', ['C4', 'A4']],
    [0.5, 'F5', []],

    // Bar 6 (C): "is to ride in a"
    [1.0, 'F5', ['C4', 'G4']],
    [1.0, 'E5', []],
    [1.0, 'E5', ['E4', 'G4']],
    [0.5, 'E5', []],
    [0.5, 'E5', []],

    // Bar 7 (D7/G): "one-horse o-pen"
    [1.0, 'E5', ['D4', 'A4']],
    [1.0, 'D5', []],
    [1.0, 'D5', ['G3', 'D4']],
    [1.0, 'E5', []],

    // Bar 8 (G7): "sleigh, hey!"
    [2.0, 'D5', ['G3', 'B3', 'F4']],
    [2.0, 'G5', ['G3', 'D4']],

    // Bar 9 (C): "Jin-gle bells"
    [1.0, 'E5', ['C4', 'G4']],
    [1.0, 'E5', []],
    [2.0, 'E5', ['E4', 'G4']],

    // Bar 10 (C): "jin-gle bells"
    [1.0, 'E5', ['C4', 'G4']],
    [1.0, 'E5', []],
    [2.0, 'E5', ['E4', 'G4']],

    // Bar 11 (C): "jin-gle all the"
    [1.0, 'E5', ['C4', 'G4']],
    [1.0, 'G5', []],
    [1.5, 'C5', ['E4', 'G4']],
    [0.5, 'D5', []],

    // Bar 12 (C): "way!"
    [4.0, 'E5', ['C4', 'G4']],

    // Bar 13 (F): "Oh what fun it"
    [1.0, 'F5', ['F4', 'A4']],
    [1.0, 'F5', []],
    [1.5, 'F5', ['C4', 'A4']],
    [0.5, 'F5', []],

    // Bar 14 (C): "is to ride in a"
    [1.0, 'F5', ['C4', 'G4']],
    [1.0, 'E5', []],
    [1.0, 'E5', ['E4', 'G4']],
    [0.5, 'E5', []],
    [0.5, 'E5', []],

    // Bar 15 (G7): "one-horse o-pen"
    [1.0, 'G5', ['G3', 'D4', 'F4']],
    [1.0, 'G5', []],
    [1.0, 'F5', ['G3', 'B3']],
    [1.0, 'D5', []],

    // Bar 16 (C): "sleigh!"
    [4.0, 'C5', ['C4', 'E4', 'G4']],

    // === VERSE ===
    // Bar 17 (C): "Dash-ing through the"
    [1.0, 'G4', ['C4', 'E4']],
    [1.0, 'E5', []],
    [1.0, 'D5', ['G3', 'E4']],
    [1.0, 'C5', []],

    // Bar 18 (C): "snow, in a"
    [3.0, 'G4', ['C4', 'E4']],
    [0.5, 'G4', []],
    [0.5, 'G4', []],

    // Bar 19 (C): "one-horse o-pen"
    [1.0, 'G4', ['C4', 'E4']],
    [1.0, 'E5', []],
    [1.0, 'D5', ['G3', 'E4']],
    [1.0, 'C5', []],

    // Bar 20 (F): "sleigh,"
    [4.0, 'A4', ['F3', 'C4', 'F4']],

    // Bar 21 (Dm/G7): "O'er the fields we"
    [1.0, 'A4', ['D4', 'F4']],
    [1.0, 'F5', []],
    [1.0, 'E5', ['G3', 'D4']],
    [1.0, 'D5', []],

    // Bar 22 (G7): "go,"
    [4.0, 'B4', ['G3', 'D4', 'F4']],

    // Bar 23 (G7): "laugh-ing all the"
    [1.0, 'G5', ['G3', 'D4']],
    [1.0, 'G5', []],
    [1.0, 'F5', ['G3', 'B3']],
    [1.0, 'D5', []],

    // Bar 24 (C): "way!"
    [4.0, 'E5', ['C4', 'E4', 'G4']],

    // Bar 25 (C): "Bells on bob-tail"
    [1.0, 'G4', ['C4', 'E4']],
    [1.0, 'E5', []],
    [1.0, 'D5', ['G3', 'E4']],
    [1.0, 'C5', []],

    // Bar 26 (C): "ring,"
    [4.0, 'G4', ['C4', 'E4', 'G4']],

    // Bar 27 (C): "mak-ing spir-its"
    [1.0, 'G4', ['C4', 'E4']],
    [1.0, 'E5', []],
    [1.0, 'D5', ['G3', 'E4']],
    [1.0, 'C5', []],

    // Bar 28 (F): "bright, What"
    [3.0, 'A4', ['F3', 'C4', 'F4']],
    [1.0, 'A4', []],

    // Bar 29 (Dm/G7): "fun it is to"
    [1.0, 'A4', ['D4', 'F4']],
    [1.0, 'F5', []],
    [1.0, 'E5', ['G3', 'D4']],
    [1.0, 'D5', []],

    // Bar 30 (C/G7): "ride and sing a"
    [1.0, 'G5', ['C4', 'E4']],
    [1.0, 'G5', []],
    [1.0, 'G5', ['G3', 'D4']],
    [1.0, 'G5', []],

    // Bar 31 (F/G7): "sleigh-ing song to-"
    [1.0, 'A5', ['F4', 'C5']],
    [1.0, 'G5', []],
    [1.0, 'F5', ['G3', 'D4']],
    [1.0, 'D5', []],

    // Bar 32 (C): "night!" -> loops smoothly back to Chorus
    [4.0, 'C5', ['C4', 'E4', 'G4']]
  ];

  // Internal audio state
  let ctx = null;
  let masterCompressor = null;
  let musicGain = null;
  let sfxGain = null;
  let delayNodeL = null;
  let delayNodeR = null;

  let playing = false;
  let schedulerTimer = null;
  let currentStepIndex = 0;
  let nextNoteTime = 0;

  /**
   * Initialize AudioContext and warm stereo/delay routing once.
   */
  function ensureAudioGraph() {
    if (!AudioCtx) {
      return null;
    }
    if (ctx) {
      return ctx;
    }

    ctx = new AudioCtx();

    // Gentle compressor to prevent clipping when chimes overlap
    masterCompressor = ctx.createDynamicsCompressor();
    masterCompressor.threshold.value = -16;
    masterCompressor.knee.value = 18;
    masterCompressor.ratio.value = 3;
    masterCompressor.attack.value = 0.005;
    masterCompressor.release.value = 0.15;
    masterCompressor.connect(ctx.destination);

    // Separate buses for background music and gift SFX
    musicGain = ctx.createGain();
    musicGain.gain.value = 0.85;

    sfxGain = ctx.createGain();
    sfxGain.gain.value = 0.95;

    // Subtle stereo delay / warmth network
    const dryGain = ctx.createGain();
    dryGain.gain.value = 0.88;

    const wetFilter = ctx.createBiquadFilter();
    wetFilter.type = 'lowpass';
    wetFilter.frequency.value = 2600;

    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.22;

    delayNodeL = ctx.createDelay(1.0);
    delayNodeL.delayTime.value = 0.16;

    delayNodeR = ctx.createDelay(1.0);
    delayNodeR.delayTime.value = 0.24;

    const feedbackL = ctx.createGain();
    feedbackL.gain.value = 0.22;

    const feedbackR = ctx.createGain();
    feedbackR.gain.value = 0.18;

    // Connect dry paths
    musicGain.connect(dryGain);
    sfxGain.connect(dryGain);
    dryGain.connect(masterCompressor);

    // Connect wet stereo delay paths
    musicGain.connect(wetFilter);
    sfxGain.connect(wetFilter);

    wetFilter.connect(delayNodeL);
    wetFilter.connect(delayNodeR);

    delayNodeL.connect(feedbackL);
    feedbackL.connect(delayNodeR);

    delayNodeR.connect(feedbackR);
    feedbackR.connect(delayNodeL);

    if (typeof ctx.createStereoPanner === 'function') {
      const panL = ctx.createStereoPanner();
      panL.pan.value = -0.35;
      const panR = ctx.createStereoPanner();
      panR.pan.value = 0.35;

      delayNodeL.connect(panL);
      delayNodeR.connect(panR);
      panL.connect(wetGain);
      panR.connect(wetGain);
    } else {
      delayNodeL.connect(wetGain);
      delayNodeR.connect(wetGain);
    }

    wetGain.connect(masterCompressor);

    return ctx;
  }

  /**
   * Synthesize a single warm music-box chime note.
   * Sine fundamental + subtle triangle octave + delicate bell overtone.
   */
  function playMusicBoxTone(freq, startTime, durationSec, volume, panValue, targetBus) {
    if (!ctx || !targetBus) return;

    const safeStart = Math.max(startTime, ctx.currentTime);
    const noteGain = ctx.createGain();

    // Optional stereo placement
    let outputNode = noteGain;
    if (typeof ctx.createStereoPanner === 'function' && panValue !== 0) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.6, Math.min(0.6, panValue));
      noteGain.connect(panner);
      panner.connect(targetBus);
      outputNode = panner;
    } else {
      noteGain.connect(targetBus);
    }

    // Fast percussive attack + gentle exponential decay
    const decayTime = Math.max(0.45, durationSec);
    noteGain.gain.setValueAtTime(0.0001, safeStart);
    noteGain.gain.linearRampToValueAtTime(volume, safeStart + 0.006);
    noteGain.gain.exponentialRampToValueAtTime(volume * 0.35, safeStart + 0.14);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, safeStart + decayTime);

    // 1. Warm sine fundamental
    const oscFund = ctx.createOscillator();
    oscFund.type = 'sine';
    oscFund.frequency.setValueAtTime(freq, safeStart);
    oscFund.connect(noteGain);

    // 2. Subtle triangle octave overtone for music-box tine character
    const oscOct = ctx.createOscillator();
    const octGain = ctx.createGain();
    oscOct.type = 'triangle';
    oscOct.frequency.setValueAtTime(freq * 2, safeStart);
    octGain.gain.setValueAtTime(0.18, safeStart);
    octGain.gain.exponentialRampToValueAtTime(0.001, safeStart + Math.min(0.45, decayTime * 0.6));
    oscOct.connect(octGain);
    octGain.connect(noteGain);

    // 3. Delicate high harmonic sparkle on attack
    const oscSparkle = ctx.createOscillator();
    const sparkleGain = ctx.createGain();
    oscSparkle.type = 'sine';
    oscSparkle.frequency.setValueAtTime(freq * 3, safeStart);
    sparkleGain.gain.setValueAtTime(0.06, safeStart);
    sparkleGain.gain.exponentialRampToValueAtTime(0.0001, safeStart + 0.12);
    oscSparkle.connect(sparkleGain);
    sparkleGain.connect(noteGain);

    const stopTime = safeStart + decayTime + 0.04;
    oscFund.start(safeStart);
    oscOct.start(safeStart);
    oscSparkle.start(safeStart);

    oscFund.stop(stopTime);
    oscOct.stop(stopTime);
    oscSparkle.stop(stopTime);

    oscFund.onended = function () {
      try {
        noteGain.disconnect();
        if (outputNode !== noteGain) outputNode.disconnect();
      } catch (e) {
        // Ignore cleanup errors
      }
    };
  }

  /**
   * Schedule a single step from SONG_STEPS.
   */
  function scheduleStep(step, time) {
    const beats = step[0];
    const melodyNote = step[1];
    const harmonyNotes = step[2] || [];
    const sustainSec = Math.max(0.7, beats * BEAT_SEC * 1.15);

    if (melodyNote && NOTE_FREQ[melodyNote]) {
      const freq = NOTE_FREQ[melodyNote];
      // Subtle pitch-based stereo spread
      const pan = ((freq - 523) / 400) * 0.22;
      playMusicBoxTone(freq, time, sustainSec, 0.22, pan, musicGain);
    }

    for (let i = 0; i < harmonyNotes.length; i++) {
      const hNote = harmonyNotes[i];
      if (NOTE_FREQ[hNote]) {
        const pan = i % 2 === 0 ? -0.25 : 0.25;
        // Slight arpeggiated offset for natural music-box cylinder feel
        playMusicBoxTone(
          NOTE_FREQ[hNote],
          time + i * 0.015,
          Math.max(0.85, beats * BEAT_SEC),
          0.085,
          pan,
          musicGain
        );
      }
    }
  }

  /**
   * Lookahead scheduler loop for jitter-free seamless playback.
   */
  function scheduler() {
    if (!playing || !ctx) return;

    const scheduleAheadTime = 0.18;
    while (nextNoteTime < ctx.currentTime + scheduleAheadTime) {
      const step = SONG_STEPS[currentStepIndex];
      scheduleStep(step, nextNoteTime);
      nextNoteTime += step[0] * BEAT_SEC;
      currentStepIndex = (currentStepIndex + 1) % SONG_STEPS.length;
    }

    schedulerTimer = global.setTimeout(scheduler, 30);
  }

  function startScheduler() {
    if (schedulerTimer !== null) {
      global.clearTimeout(schedulerTimer);
      schedulerTimer = null;
    }
    if (!ctx) return;

    const now = ctx.currentTime;
    musicGain.gain.cancelScheduledValues(now);
    musicGain.gain.setValueAtTime(Math.max(0.0001, musicGain.gain.value), now);
    musicGain.gain.linearRampToValueAtTime(0.85, now + 0.06);

    nextNoteTime = now + 0.05;
    playing = true;
    scheduler();
  }

  /**
   * Shared helper to resume AudioContext (with optional timeout) and start playback.
   */
  async function resumeAndStart(timeoutMs) {
    const audioCtx = ensureAudioGraph();
    if (!audioCtx) return false;

    try {
      if (audioCtx.state !== 'running') {
        if (timeoutMs > 0) {
          let timerId = null;
          const timeoutPromise = new Promise(function (resolve) {
            timerId = global.setTimeout(resolve, timeoutMs);
          });
          await Promise.race([
            audioCtx.resume().finally(function () {
              if (timerId !== null) global.clearTimeout(timerId);
            }),
            timeoutPromise
          ]);
        } else {
          await audioCtx.resume();
        }
      }
    } catch (e) {
      playing = false;
      return false;
    }

    if (audioCtx.state === 'running') {
      if (!playing) {
        startScheduler();
      }
      return true;
    }

    playing = false;
    return false;
  }

  /**
   * Attempts to create/resume AudioContext and start playing.
   * Races resume() against a 150ms timeout so blocked autoplay resolves promptly.
   * Resolves true if ctx.state === 'running', false if blocked by autoplay policy.
   */
  function tryAutoplay() {
    return resumeAndStart(150);
  }

  /**
   * Starts or resumes the Jingle Bells music box loop (safe to call on user gesture).
   */
  function start() {
    return resumeAndStart(600);
  }

  /**
   * Pauses playback cleanly without glitches.
   */
  function pause() {
    playing = false;
    if (schedulerTimer !== null) {
      global.clearTimeout(schedulerTimer);
      schedulerTimer = null;
    }

    if (ctx && musicGain) {
      const now = ctx.currentTime;
      musicGain.gain.cancelScheduledValues(now);
      musicGain.gain.setValueAtTime(Math.max(0.0001, musicGain.gain.value), now);
      musicGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    }
  }

  /**
   * Toggles play/pause and returns the new boolean isPlaying state.
   */
  function toggle() {
    if (playing) {
      pause();
      return false;
    }

    const audioCtx = ensureAudioGraph();
    if (!audioCtx) return false;

    start();
    return true;
  }

  /**
   * Unlocks the Web Audio graph on a user gesture without starting BGM playback.
   */
  function unlockAudio() {
    const audioCtx = ensureAudioGraph();
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(function () {});
    }
  }

  /**
   * Returns current playback state.
   */
  function isPlaying() {
    return Boolean(playing);
  }

  /**
   * Plays a short magical ascending bell arpeggio when a gift box is opened.
   */
  function playGiftOpenChime() {
    const audioCtx = ensureAudioGraph();
    if (!audioCtx) return;

    const triggerChime = function () {
      const now = audioCtx.currentTime + 0.01;
      const arpeggio = ['C5', 'E5', 'G5', 'B5', 'C6', 'E6', 'G6'];
      for (let i = 0; i < arpeggio.length; i++) {
        const note = arpeggio[i];
        const freq = NOTE_FREQ[note];
        if (!freq) continue;
        const pan = -0.3 + (i / (arpeggio.length - 1)) * 0.6;
        const isTop = i === arpeggio.length - 1;
        playMusicBoxTone(
          freq,
          now + i * 0.065,
          isTop ? 1.5 : 0.85,
          isTop ? 0.24 : 0.16,
          pan,
          sfxGain
        );
      }
    };

    if (audioCtx.state === 'suspended') {
      audioCtx.resume().then(triggerChime).catch(function () {});
    } else {
      triggerChime();
    }
  }

  let lastHoverTineTime = 0;

  /**
   * Plays a whisper-soft single high music-box harmonic ping on parcel hover
   * (independent of BGM playback, only when AudioContext is already running).
   */
  function playHoverTine(boxIndex) {
    const audioCtx = ensureAudioGraph();
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(function () {});
      return;
    }
    if (audioCtx.state !== 'running') return;
    const nowMs = Date.now();
    if (nowMs - lastHoverTineTime < 140) return;
    lastHoverTineTime = nowMs;

    const hoverScale = ['G5', 'A5', 'C6', 'D6', 'E6', 'G6'];
    const idx = Math.abs((Number(boxIndex) || 1) - 1) % hoverScale.length;
    const freq = NOTE_FREQ[hoverScale[idx]] || NOTE_FREQ.E6;
    const pan = -0.25 + (idx / 5) * 0.5;
    playMusicBoxTone(freq, audioCtx.currentTime + 0.005, 0.55, 0.055, pan, sfxGain);
  }

  /**
   * Plays a gentle two-note celesta pickup sparkle when Santa lifts a parcel.
   */
  function playPickupSparkle() {
    withSfxReady(function (audioCtx) {
      const now = audioCtx.currentTime + 0.01;
      const notes = ['E5', 'B5'];
      for (let i = 0; i < notes.length; i++) {
        const freq = NOTE_FREQ[notes[i]];
        if (!freq) continue;
        playMusicBoxTone(freq, now + i * 0.075, 0.72, 0.095, i === 0 ? -0.15 : 0.15, sfxGain);
      }
    });
  }

  /**
   * Plays a warm, tranquil ascending chord when all gifts have been delivered.
   */
  function playFinaleSparkle() {
    withSfxReady(function (audioCtx) {
      const now = audioCtx.currentTime + 0.02;
      const notes = ['G4', 'C5', 'E5', 'G5', 'B5', 'D6', 'G6'];
      for (let i = 0; i < notes.length; i++) {
        const freq = NOTE_FREQ[notes[i]];
        if (!freq) continue;
        const pan = -0.35 + (i / (notes.length - 1)) * 0.7;
        playMusicBoxTone(freq, now + i * 0.095, 1.85, 0.14, pan, sfxGain);
      }
    });
  }

  /**
   * Plays a playful short bell trill when tapping a surprise decoy card on the snow.
   */
  function playSurpriseBoop() {
    withSfxReady(function (audioCtx) {
      const now = audioCtx.currentTime + 0.01;
      const notes = ['D6', 'B5', 'E6'];
      for (let i = 0; i < notes.length; i++) {
        const freq = NOTE_FREQ[notes[i]];
        if (!freq) continue;
        playMusicBoxTone(freq, now + i * 0.055, 0.38, 0.085, (i - 1) * 0.2, sfxGain);
      }
    });
  }

  /**
   * Plays a warm two-tone chime when hanging a custom Chibi card onto the tree.
   */
  function playHangOrnament() {
    withSfxReady(function (audioCtx) {
      const now = audioCtx.currentTime + 0.01;
      const notes = ['G5', 'C6', 'E6'];
      for (let i = 0; i < notes.length; i++) {
        const freq = NOTE_FREQ[notes[i]];
        if (!freq) continue;
        playMusicBoxTone(freq, now + i * 0.065, 0.75, 0.1, (i - 1) * 0.18, sfxGain);
      }
    });
  }

  function withSfxReady(fn) {
    const audioCtx = ensureAudioGraph();
    if (!audioCtx || typeof fn !== 'function') return;
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().then(function () { fn(audioCtx); }).catch(function () {});
    } else {
      fn(audioCtx);
    }
  }

  /**
   * Plays a shimmering descending-then-ascending celesta wave when clicking the Bethlehem Star.
   */
  function playStarWaveChime() {
    withSfxReady(function (audioCtx) {
      const now = audioCtx.currentTime + 0.01;
      const notes = ['G6', 'E6', 'C6', 'B5', 'G5', 'E5', 'G5', 'C6', 'E6', 'G6'];
      for (let i = 0; i < notes.length; i++) {
        const freq = NOTE_FREQ[notes[i]];
        if (!freq) continue;
        const pan = ((i / (notes.length - 1)) - 0.5) * 0.55;
        playMusicBoxTone(freq, now + i * 0.068, i === notes.length - 1 ? 1.5 : 0.9, i % 3 === 0 ? 0.16 : 0.12, pan, sfxGain);
      }
    });
  }

  /**
   * Plays bright metallic filtered sleigh bell jingles + crisp high sparkles when clicking the moon.
   */
  function playSleighBells() {
    withSfxReady(function (audioCtx) {
      const now = audioCtx.currentTime + 0.01;
      const jingleOffsets = [0.0, 0.11, 0.22, 0.38, 0.50, 0.66];
      for (let i = 0; i < jingleOffsets.length; i++) {
        const t = now + jingleOffsets[i];
        const dur = 0.095;
        const len = Math.max(64, Math.floor(audioCtx.sampleRate * dur));
        const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
        const ch = buf.getChannelData(0);
        for (let s = 0; s < len; s++) {
          const env = Math.pow(1 - s / len, 2.2);
          ch[s] = (Math.random() * 2 - 1) * env;
        }
        const src = audioCtx.createBufferSource();
        src.buffer = buf;

        const bp = audioCtx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 3400 + (i % 3) * 650;
        bp.Q.value = 5.5;

        const g = audioCtx.createGain();
        g.gain.value = 0.14;
        src.connect(bp);
        bp.connect(g);
        g.connect(sfxGain);
        src.start(t);

        const bellFreq = NOTE_FREQ[i % 2 === 0 ? 'E6' : 'G6'];
        playMusicBoxTone(bellFreq, t, 0.42, 0.09, -0.35 + i * 0.14, sfxGain);
      }
    });
  }

  /**
   * Plays a rising celestial arpeggio when launching a wish from the North Pole Postbox.
   */
  function playWishLaunchChime() {
    withSfxReady(function (audioCtx) {
      const now = audioCtx.currentTime + 0.01;
      const notes = ['C5', 'D5', 'E5', 'G5', 'A5', 'C6', 'E6', 'G6'];
      for (let i = 0; i < notes.length; i++) {
        const freq = NOTE_FREQ[notes[i]];
        if (!freq) continue;
        const pan = -0.3 + (i / (notes.length - 1)) * 0.6;
        playMusicBoxTone(freq, now + i * 0.072, i === notes.length - 1 ? 1.65 : 0.95, i === notes.length - 1 ? 0.2 : 0.14, pan, sfxGain);
      }
    });
  }

  /**
   * Plays a cheerful playful three-note celesta hop when tapping the Snowman.
   */
  function playSnowmanChime() {
    withSfxReady(function (audioCtx) {
      const now = audioCtx.currentTime + 0.01;
      const notes = ['G5', 'B5', 'D6'];
      for (let i = 0; i < notes.length; i++) {
        const freq = NOTE_FREQ[notes[i]];
        if (!freq) continue;
        playMusicBoxTone(freq, now + i * 0.07, 0.65, 0.12, -0.25 + i * 0.12, sfxGain);
      }
    });
  }

  /**
   * Gentle Web Audio synthesized fireplace ambience (soft warm hearth air + delicate wood crackles).
   * Fades in quietly while peeking through Santa's cabin window and fades out when stepping back.
   */
  let hearthRunning = false;
  let hearthMasterGain = null;
  let hearthNoiseSource = null;
  let hearthCrackleTimer = null;

  function scheduleNextCrackle() {
    if (!hearthRunning || !ctx || !hearthMasterGain) return;
    const delayMs = 180 + Math.random() * 680;
    hearthCrackleTimer = global.setTimeout(function () {
      if (!hearthRunning || !ctx || !hearthMasterGain || ctx.state !== 'running') {
        scheduleNextCrackle();
        return;
      }
      // Subtle 1-3 micro-pop wood ember cluster
      const pops = Math.random() < 0.28 ? 2 : 1;
      for (let p = 0; p < pops; p++) {
        const offset = p * (0.018 + Math.random() * 0.035);
        const dur = 0.008 + Math.random() * 0.016;
        const len = Math.max(32, Math.floor(ctx.sampleRate * dur));
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          const env = Math.pow(1 - i / len, 2.4);
          data[i] = (Math.random() * 2 - 1) * env;
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;

        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 950 + Math.random() * 1650;
        bp.Q.value = 1.4 + Math.random() * 1.8;

        const g = ctx.createGain();
        g.gain.value = 0.05 + Math.random() * 0.075;

        src.connect(bp);
        bp.connect(g);
        g.connect(hearthMasterGain);
        src.start(ctx.currentTime + 0.005 + offset);
      }
      scheduleNextCrackle();
    }, delayMs);
  }

  function startHearthAmbience() {
    const audioCtx = ensureAudioGraph();
    if (!audioCtx || hearthRunning) return;
    hearthRunning = true;

    const begin = function () {
      if (!hearthRunning) return;
      const now = audioCtx.currentTime;
      hearthMasterGain = audioCtx.createGain();
      hearthMasterGain.gain.setValueAtTime(0.0001, now);
      hearthMasterGain.gain.linearRampToValueAtTime(0.28, now + 1.1);
      hearthMasterGain.connect(masterCompressor || audioCtx.destination);

      // Soft warm low-passed hearth draft
      const seconds = 2.5;
      const len = Math.floor(audioCtx.sampleRate * seconds);
      const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const ch = buf.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.03 * white) / 1.03;
        ch[i] = lastOut * 2.2;
      }

      hearthNoiseSource = audioCtx.createBufferSource();
      hearthNoiseSource.buffer = buf;
      hearthNoiseSource.loop = true;

      const lp = audioCtx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 185;

      const rumbleGain = audioCtx.createGain();
      rumbleGain.gain.value = 0.14;

      hearthNoiseSource.connect(lp);
      lp.connect(rumbleGain);
      rumbleGain.connect(hearthMasterGain);
      hearthNoiseSource.start(now);

      scheduleNextCrackle();
    };

    if (audioCtx.state === 'suspended') {
      audioCtx.resume().then(begin).catch(function () {});
    } else {
      begin();
    }
  }

  function stopHearthAmbience() {
    if (!hearthRunning) return;
    hearthRunning = false;
    if (hearthCrackleTimer) {
      global.clearTimeout(hearthCrackleTimer);
      hearthCrackleTimer = null;
    }
    const g = hearthMasterGain;
    const src = hearthNoiseSource;
    hearthMasterGain = null;
    hearthNoiseSource = null;

    if (ctx && g) {
      const now = ctx.currentTime;
      try {
        g.gain.cancelScheduledValues(now);
        g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
        g.gain.linearRampToValueAtTime(0.0001, now + 0.65);
      } catch (_) {}
      global.setTimeout(function () {
        try {
          if (src) src.stop();
          if (src) src.disconnect();
          g.disconnect();
        } catch (_) {}
      }, 720);
    }
  }

  /**
   * Plays a warm Christmas handbell + music-box chime for a choir elf hover.
   * Discards delayed notes if AudioContext cannot resume within 120ms.
   */
  function playChoirBell(noteName, index, total) {
    const audioCtx = ensureAudioGraph();
    if (!audioCtx) return;
    const freq = NOTE_FREQ[noteName];
    if (!freq) return;

    const idx = Number(index) || 0;
    const count = Math.max(1, (Number(total) || 11) - 1);
    const pan = -0.45 + (idx / count) * 0.9;

    const trigger = function () {
      if (audioCtx.state !== 'running') return;
      const now = audioCtx.currentTime + 0.005;

      // Layer 1: warm music-box chime body
      playMusicBoxTone(freq, now, 0.95, 0.19, pan, sfxGain);

      // Layer 2: brass handbell shimmer + subtle clapper transient
      let outNode = sfxGain;
      let panner = null;
      if (typeof audioCtx.createStereoPanner === 'function') {
        panner = audioCtx.createStereoPanner();
        panner.pan.value = Math.max(-0.6, Math.min(0.6, pan));
        panner.connect(sfxGain);
        outNode = panner;
      }

      const g2 = audioCtx.createGain();
      g2.gain.setValueAtTime(0.0001, now);
      g2.gain.linearRampToValueAtTime(0.065, now + 0.004);
      g2.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      g2.connect(outNode);

      const osc2 = audioCtx.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 2.0, now);
      osc2.connect(g2);

      const g3 = audioCtx.createGain();
      g3.gain.setValueAtTime(0.0001, now);
      g3.gain.linearRampToValueAtTime(0.028, now + 0.003);
      g3.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      g3.connect(outNode);

      const osc3 = audioCtx.createOscillator();
      osc3.type = 'sine';
      osc3.frequency.setValueAtTime(freq * 3.01, now);
      osc3.connect(g3);

      // Clapper transient (16ms bandpass-filtered white noise burst)
      const noiseDur = 0.016;
      const noiseLen = Math.max(32, Math.floor(audioCtx.sampleRate * noiseDur));
      const noiseBuf = audioCtx.createBuffer(1, noiseLen, audioCtx.sampleRate);
      const ch = noiseBuf.getChannelData(0);
      for (let s = 0; s < noiseLen; s++) {
        ch[s] = (Math.random() * 2 - 1) * Math.pow(1 - s / noiseLen, 2.0);
      }
      const noiseSrc = audioCtx.createBufferSource();
      noiseSrc.buffer = noiseBuf;

      const bp = audioCtx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 3800 + idx * 140;
      bp.Q.value = 4.5;

      const ng = audioCtx.createGain();
      ng.gain.value = 0.028;

      noiseSrc.connect(bp);
      bp.connect(ng);
      ng.connect(outNode);

      osc2.start(now);
      osc3.start(now);
      noiseSrc.start(now);
      osc2.stop(now + 0.45);
      osc3.stop(now + 0.21);

      osc2.onended = function () {
        try {
          osc2.disconnect();
          osc3.disconnect();
          g2.disconnect();
          g3.disconnect();
          noiseSrc.disconnect();
          bp.disconnect();
          ng.disconnect();
          if (panner) panner.disconnect();
        } catch (_) {}
      };
    };

    if (audioCtx.state === 'running') {
      trigger();
      return;
    }

    if (audioCtx.state === 'suspended') {
      let expired = false;
      const tid = global.setTimeout(function () {
        expired = true;
      }, 120);
      audioCtx.resume().then(function () {
        global.clearTimeout(tid);
        if (!expired) trigger();
      }).catch(function () {
        global.clearTimeout(tid);
      });
    }
  }

  /**
   * Plays a celebratory C-major closing cadence chord + sleigh-bell sparkles
   * when all 11 choir Santas are swept left-to-right.
   */
  function playChoirFinaleChord() {
    withSfxReady(function (audioCtx) {
      const now = audioCtx.currentTime + 0.015;
      const notes = ['C4', 'G4', 'C5', 'E5', 'G5', 'B5', 'C6', 'E6'];
      for (let i = 0; i < notes.length; i++) {
        const freq = NOTE_FREQ[notes[i]];
        if (!freq) continue;
        const pan = -0.45 + (i / (notes.length - 1)) * 0.9;
        const isTop = i >= notes.length - 2;
        playMusicBoxTone(freq, now + i * 0.055, isTop ? 1.7 : 1.15, isTop ? 0.16 : 0.125, pan, sfxGain);
      }

      // Three soft metallic sleigh-bell sparkles
      const sparkleNotes = ['E6', 'G6', 'C6'];
      for (let i = 0; i < sparkleNotes.length; i++) {
        const t = now + 0.18 + i * 0.11;
        const bellFreq = NOTE_FREQ[sparkleNotes[i]];
        if (bellFreq) {
          playMusicBoxTone(bellFreq, t, 0.55, 0.075, -0.3 + i * 0.3, sfxGain);
        }
        const dur = 0.075;
        const len = Math.max(48, Math.floor(audioCtx.sampleRate * dur));
        const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
        const ch = buf.getChannelData(0);
        for (let s = 0; s < len; s++) {
          ch[s] = (Math.random() * 2 - 1) * Math.pow(1 - s / len, 2.4);
        }
        const src = audioCtx.createBufferSource();
        src.buffer = buf;

        const bp = audioCtx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 3900 + i * 520;
        bp.Q.value = 5.2;

        const g = audioCtx.createGain();
        g.gain.value = 0.07;

        src.connect(bp);
        bp.connect(g);
        g.connect(sfxGain);
        src.start(t);
        src.onended = function () {
          try {
            src.disconnect();
            bp.disconnect();
            g.disconnect();
          } catch (_) {}
        };
      }
    });
  }

  /**
   * Plays two soft powdery snow-pat compression sounds when the snowman shapes a snowball.
   */
  function playSnowballPack() {
    withSfxReady(function (audioCtx) {
      const now = audioCtx.currentTime + 0.01;
      const pats = [0.0, 0.23];
      for (let i = 0; i < pats.length; i++) {
        const t = now + pats[i];
        const dur = 0.11;
        const len = Math.max(64, Math.floor(audioCtx.sampleRate * dur));
        const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
        const ch = buf.getChannelData(0);
        for (let s = 0; s < len; s++) {
          const phase = s / len;
          const env = Math.sin(Math.PI * phase) * Math.pow(1 - phase, 0.7);
          ch[s] = (Math.random() * 2 - 1) * env;
        }

        const src = audioCtx.createBufferSource();
        src.buffer = buf;

        const bp = audioCtx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1450 + i * 200;
        bp.Q.value = 1.5;

        const g = audioCtx.createGain();
        g.gain.value = 0.065;

        // Whisper-soft icy crystal shimmer layer
        const shimmerBp = audioCtx.createBiquadFilter();
        shimmerBp.type = 'bandpass';
        shimmerBp.frequency.value = 4500;
        shimmerBp.Q.value = 3.0;

        const sg = audioCtx.createGain();
        sg.gain.value = 0.02;

        src.connect(bp);
        bp.connect(g);
        g.connect(sfxGain);

        src.connect(shimmerBp);
        shimmerBp.connect(sg);
        sg.connect(sfxGain);

        src.start(t);
        src.onended = function () {
          try {
            src.disconnect();
            bp.disconnect();
            g.disconnect();
            shimmerBp.disconnect();
            sg.disconnect();
          } catch (_) {}
        };
      }
    });
  }

  /**
   * Plays a gentle airy whoosh + delicate rising celesta grace interval when throwing the snowball.
   */
  function playSnowballWhoosh() {
    withSfxReady(function (audioCtx) {
      const now = audioCtx.currentTime + 0.01;
      const dur = 0.38;
      const len = Math.max(128, Math.floor(audioCtx.sampleRate * dur));
      const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let s = 0; s < len; s++) {
        ch[s] = Math.random() * 2 - 1;
      }

      const src = audioCtx.createBufferSource();
      src.buffer = buf;

      const bp = audioCtx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 2.2;
      bp.frequency.setValueAtTime(360, now);
      bp.frequency.exponentialRampToValueAtTime(1180, now + 0.16);
      bp.frequency.exponentialRampToValueAtTime(480, now + dur);

      const g = audioCtx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.075, now + 0.14);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      src.connect(bp);
      bp.connect(g);
      g.connect(sfxGain);
      src.start(now);
      src.onended = function () {
        try {
          src.disconnect();
          bp.disconnect();
          g.disconnect();
        } catch (_) {}
      };

      // Delicate rising celesta grace interval
      playMusicBoxTone(NOTE_FREQ.G5, now + 0.03, 0.42, 0.045, -0.18, sfxGain);
      playMusicBoxTone(NOTE_FREQ.C6, now + 0.10, 0.48, 0.045, -0.04, sfxGain);
    });
  }

  /**
   * Plays a delicate Christmas bell arpeggio + icy crystal shimmer when the snowball bursts.
   */
  function playSnowmanBurstBell() {
    withSfxReady(function (audioCtx) {
      const now = audioCtx.currentTime + 0.01;
      const notes = ['G5', 'B5', 'D6', 'G6'];
      for (let i = 0; i < notes.length; i++) {
        const freq = NOTE_FREQ[notes[i]];
        if (!freq) continue;
        const pan = -0.22 + (i / (notes.length - 1)) * 0.44;
        playMusicBoxTone(
          freq,
          now + i * 0.048,
          0.85 + i * 0.2,
          i === notes.length - 1 ? 0.145 : 0.11,
          pan,
          sfxGain
        );
      }

      // Soft metallic bell overtone shimmer on top bells (D6, G6)
      const overtones = [
        { freq: NOTE_FREQ.D6 * 2, delay: 0.096, gain: 0.022, pan: 0.06 },
        { freq: NOTE_FREQ.G6 * 2, delay: 0.144, gain: 0.026, pan: 0.20 },
      ];
      for (let i = 0; i < overtones.length; i++) {
        const ot = overtones[i];
        const t = now + ot.delay;
        let outNode = sfxGain;
        let panner = null;
        if (typeof audioCtx.createStereoPanner === 'function') {
          panner = audioCtx.createStereoPanner();
          panner.pan.value = ot.pan;
          panner.connect(sfxGain);
          outNode = panner;
        }
        const og = audioCtx.createGain();
        og.gain.setValueAtTime(0.0001, t);
        og.gain.linearRampToValueAtTime(ot.gain, t + 0.005);
        og.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
        og.connect(outNode);

        const osc = audioCtx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(ot.freq, t);
        osc.connect(og);
        osc.start(t);
        osc.stop(t + 0.58);
        osc.onended = function () {
          try {
            osc.disconnect();
            og.disconnect();
            if (panner) panner.disconnect();
          } catch (_) {}
        };
      }

      // Delicate icy micro-sparkle burst
      const dur = 0.06;
      const len = Math.max(48, Math.floor(audioCtx.sampleRate * dur));
      const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let s = 0; s < len; s++) {
        ch[s] = (Math.random() * 2 - 1) * Math.pow(1 - s / len, 2.2);
      }
      const nSrc = audioCtx.createBufferSource();
      nSrc.buffer = buf;

      const bp = audioCtx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 5200;
      bp.Q.value = 4.2;

      const ng = audioCtx.createGain();
      ng.gain.value = 0.035;

      nSrc.connect(bp);
      bp.connect(ng);
      ng.connect(sfxGain);
      nSrc.start(now + 0.02);
      nSrc.onended = function () {
        try {
          nSrc.disconnect();
          bp.disconnect();
          ng.disconnect();
        } catch (_) {}
      };
    });
  }

  /**
   * Plays a delicate distant sky-firework bell twinkle with stereo panning.
   */
  function playFireworkTwinkle(panValue, pitchIndex) {
    withSfxReady(function (audioCtx) {
      const now = audioCtx.currentTime + 0.01;
      const pan = Math.max(-0.55, Math.min(0.55, Number(panValue) || 0));
      const pairs = [
        ['E6', 'G6'],
        ['D6', 'G6'],
        ['C6', 'E6'],
        ['B5', 'E6'],
      ];
      const idx = Math.abs(Number(pitchIndex) || 0) % pairs.length;
      const notes = pairs[idx];

      for (let i = 0; i < notes.length; i++) {
        const freq = NOTE_FREQ[notes[i]];
        if (!freq) continue;
        playMusicBoxTone(freq, now + i * 0.055, 0.72 + i * 0.2, i === 0 ? 0.048 : 0.064, pan, sfxGain);
      }

      // Whisper-soft frost shimmer
      const dur = 0.045;
      const len = Math.max(36, Math.floor(audioCtx.sampleRate * dur));
      const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let s = 0; s < len; s++) {
        ch[s] = (Math.random() * 2 - 1) * Math.pow(1 - s / len, 2.5);
      }
      const nSrc = audioCtx.createBufferSource();
      nSrc.buffer = buf;

      const bp = audioCtx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 5400 + idx * 240;
      bp.Q.value = 4.6;

      const ng = audioCtx.createGain();
      ng.gain.value = 0.018;

      let outNode = sfxGain;
      let panner = null;
      if (typeof audioCtx.createStereoPanner === 'function') {
        panner = audioCtx.createStereoPanner();
        panner.pan.value = pan;
        panner.connect(sfxGain);
        outNode = panner;
      }

      nSrc.connect(bp);
      bp.connect(ng);
      ng.connect(outNode);
      nSrc.start(now + 0.015);
      nSrc.onended = function () {
        try {
          nSrc.disconnect();
          bp.disconnect();
          ng.disconnect();
          if (panner) panner.disconnect();
        } catch (_) {}
      };
    });
  }

  /**
   * Plays a warm shimmering celestial chord when entering Star Gazing Mode.
   */
  function playStarGazingEnter() {
    withSfxReady(function (audioCtx) {
      const now = audioCtx.currentTime + 0.015;
      const notes = ['C5', 'E5', 'G5', 'B5', 'D6', 'G6'];
      for (let i = 0; i < notes.length; i++) {
        const freq = NOTE_FREQ[notes[i]];
        if (!freq) continue;
        const pan = -0.35 + (i / (notes.length - 1)) * 0.7;
        const isTop = i >= notes.length - 2;
        playMusicBoxTone(
          freq,
          now + i * 0.07,
          isTop ? 1.9 : 1.35,
          isTop ? 0.145 : 0.115,
          pan,
          sfxGain
        );
      }

      // Delicate starlight sparkle shimmer
      const dur = 0.07;
      const len = Math.max(48, Math.floor(audioCtx.sampleRate * dur));
      const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let s = 0; s < len; s++) {
        ch[s] = (Math.random() * 2 - 1) * Math.pow(1 - s / len, 2.3);
      }
      const nSrc = audioCtx.createBufferSource();
      nSrc.buffer = buf;
      const bp = audioCtx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 5100;
      bp.Q.value = 4.4;
      const ng = audioCtx.createGain();
      ng.gain.value = 0.025;
      nSrc.connect(bp);
      bp.connect(ng);
      ng.connect(sfxGain);
      nSrc.start(now + 0.12);
      nSrc.onended = function () {
        try {
          nSrc.disconnect();
          bp.disconnect();
          ng.disconnect();
        } catch (_) {}
      };
    });
  }

  /**
   * Plays a quiet, gentle descending celesta sigh when leaving Star Gazing Mode.
   */
  function playStarGazingExit() {
    withSfxReady(function (audioCtx) {
      const now = audioCtx.currentTime + 0.01;
      const notes = ['G6', 'D6', 'B5', 'G5'];
      for (let i = 0; i < notes.length; i++) {
        const freq = NOTE_FREQ[notes[i]];
        if (!freq) continue;
        const pan = 0.25 - (i / (notes.length - 1)) * 0.5;
        playMusicBoxTone(freq, now + i * 0.06, 0.85, i === 0 ? 0.085 : 0.105, pan, sfxGain);
      }
    });
  }

  global.MusicBox = {
    tryAutoplay: tryAutoplay,
    start: start,
    pause: pause,
    toggle: toggle,
    unlockAudio: unlockAudio,
    isPlaying: isPlaying,
    playGiftOpenChime: playGiftOpenChime,
    playHoverTine: playHoverTine,
    playPickupSparkle: playPickupSparkle,
    playFinaleSparkle: playFinaleSparkle,
    playSurpriseBoop: playSurpriseBoop,
    playHangOrnament: playHangOrnament,
    playStarWaveChime: playStarWaveChime,
    playStarGazingEnter: playStarGazingEnter,
    playStarGazingExit: playStarGazingExit,
    playSleighBells: playSleighBells,
    playWishLaunchChime: playWishLaunchChime,
    playSnowmanChime: playSnowmanChime,
    playSnowballPack: playSnowballPack,
    playSnowballWhoosh: playSnowballWhoosh,
    playSnowmanBurstBell: playSnowmanBurstBell,
    playFireworkTwinkle: playFireworkTwinkle,
    playChoirBell: playChoirBell,
    playChoirFinaleChord: playChoirFinaleChord,
    startHearthAmbience: startHearthAmbience,
    stopHearthAmbience: stopHearthAmbience
  };
})(window);
