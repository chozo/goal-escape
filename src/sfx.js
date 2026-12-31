// 効果音・伴奏・歓声。すべて WebAudio で合成（音声ファイルなし）
let noiseBuf = null;
function noise(ctx) {
  if (noiseBuf && noiseBuf.sampleRate === ctx.sampleRate) return noiseBuf;
  var b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return (noiseBuf = b);
}
function tone(ctx, out, type, f0, f1, t, len, vol) {
  var o = ctx.createOscillator(), a = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + len);
  a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(vol, t + 0.008); a.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(a); a.connect(out); o.start(t); o.stop(t + len + 0.02);
}
function hiss(ctx, out, f, q, t, len, vol, type) {
  var s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), a = ctx.createGain(); s.buffer = noise(ctx); s.loop = true; b.type = type || 'bandpass'; b.frequency.setValueAtTime(f, t); b.Q.value = q;
  a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.05, len * 0.2)); a.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(b); b.connect(a); a.connect(out); s.start(t); s.stop(t + len + 0.02);
}
function whistle(ctx, out, t, len) {
  var o = ctx.createOscillator(), m = ctx.createOscillator(), mg = ctx.createGain(), a = ctx.createGain();
  o.type = 'square'; o.frequency.value = 2650; m.frequency.value = 34; mg.gain.value = 190; m.connect(mg); mg.connect(o.frequency);
  a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(0.07, t + 0.02); a.gain.setValueAtTime(0.07, t + len - 0.05); a.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(a); a.connect(out); o.start(t); m.start(t); o.stop(t + len + 0.02); m.stop(t + len + 0.02);
}
function renderSfx(ctx, name, args, t, out) {
  out = out || ctx.destination;
  switch (name) {
    case 'kick': tone(ctx, out, 'sine', 190, 45, t, 0.16, 0.7); hiss(ctx, out, 1800, 1, t, 0.05, 0.25); break;
    case 'net': hiss(ctx, out, 4200, 0.7, t, 0.28, 0.28); break;
    case 'goal': hiss(ctx, out, 900, 0.5, t, 2.6, 0.5); [392, 494, 587, 784].forEach(function (f, i) { tone(ctx, out, 'sawtooth', f, f, t + i * 0.09, 0.5, 0.09); }); break;
    case 'grab': tone(ctx, out, 'sine', 420, 130, t, 0.2, 0.5); tone(ctx, out, 'square', 210, 90, t, 0.12, 0.12); break;
    case 'shed': tone(ctx, out, 'triangle', 260, 1250, t, 0.17, 0.4); hiss(ctx, out, 2400, 1, t, 0.12, 0.25); break;
    case 'dive': hiss(ctx, out, 1300, 1.4, t, 0.24, 0.2); break;
    case 'dodge': tone(ctx, out, 'triangle', 880, 1320, t, 0.09, 0.2); break;
    case 'whistle': whistle(ctx, out, t, 0.18); whistle(ctx, out, t + 0.25, 0.5); break;
    case 'card': [523, 659, 880].forEach(function (f, i) { tone(ctx, out, 'square', f, f, t + 0.7 + i * 0.07, 0.3, 0.1); }); whistle(ctx, out, t, 0.6); break;
    case 'crowd': hiss(ctx, out, 700, 0.4, t, 3.2, 0.65); [0, 0.36, 0.72].forEach(function (d) { tone(ctx, out, 'sawtooth', 330, 660, t + d, 0.32, 0.13); }); break;
    case 'caught': whistle(ctx, out, t, 0.25); whistle(ctx, out, t + 0.32, 0.25); whistle(ctx, out, t + 0.64, 0.9); hiss(ctx, out, 800, 0.5, t, 2.2, 0.45); tone(ctx, out, 'sine', 300, 60, t, 0.4, 0.5); break;
    case 'shift': tone(ctx, out, 'sawtooth', 196, 98, t, 0.9, 0.28); tone(ctx, out, 'sawtooth', 207, 104, t, 0.9, 0.22); tone(ctx, out, 'sine', 90, 38, t, 0.7, 0.7); [0.75, 1.0, 1.25].forEach(function (d) { tone(ctx, out, 'square', 740, 740, t + d, 0.12, 0.12); }); hiss(ctx, out, 500, 0.5, t + 0.2, 1.8, 0.35); break;
    case 'step': hiss(ctx, out, 420, 0.8, t, 0.06, 0.10, 'lowpass'); break;
    case 'tap': tone(ctx, out, 'triangle', 660, 880, t, 0.08, 0.2); break;
  }
}

const hz = n => 440 * Math.pow(2, (n - 69) / 12);
// お祝いの間は明るい長調、転換後は追われる短調。1拍 = 8分音符
const JOY = [72, 0, 76, 79, 84, 0, 79, 0, 77, 0, 81, 84, 81, 0, 77, 0, 74, 0, 79, 83, 86, 0, 83, 0, 84, 79, 76, 79, 72, 0, 84, 0], JB = [48, 55, 48, 55, 53, 60, 53, 60, 55, 62, 55, 62, 48, 55, 48, 55];
const MEL = [76, 0, 75, 76, 79, 0, 76, 0, 74, 0, 73, 74, 77, 0, 74, 0, 72, 0, 71, 72, 76, 0, 72, 0, 71, 74, 71, 68, 69, 0, 81, 0], BAS = [45, 52, 45, 52, 50, 57, 50, 57, 45, 52, 45, 52, 40, 47, 45, 52];
export const Snd = {
  ctx: null, out: null, crowd: null, muted: false, capture: false, queue: [], next: 0, beat: 0, render: renderSfx,
  play(name) { if (this.capture) { this.queue.push({ name, args: [] }); return; } if (!this.ctx || this.muted) return; try { renderSfx(this.ctx, name, [], this.ctx.currentTime + 0.005, this.out); } catch (_) { } },
  init() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; const a = this.ctx = new AC(); this.out = a.createDynamicsCompressor(); this.out.connect(a.destination);
        const s = a.createBufferSource(), f = a.createBiquadFilter(), g = this.crowd = a.createGain(); s.buffer = noise(a); s.loop = true; f.type = 'bandpass'; f.frequency.value = 620; f.Q.value = 0.5; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(this.out); s.start();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
    } catch (_) { this.ctx = null; }
  },
  music(on, lv, title, desp, off) { // lv: 0..3
    const a = this.ctx; if (!a) return; const t = a.currentTime; this.crowd.gain.setTargetAtTime(this.muted || off ? 0 : title ? 0.03 : 0.07 + lv * 0.035, t, 0.3);
    if (!on || this.muted || off) { this.next = 0; return; } if (this.next < t) this.next = t + 0.04;
    while (this.next < t + 0.13) {
      const b = this.beat, m = (desp ? MEL : JOY)[b % 32], bs = (desp ? BAS : JB)[(b >> 1) % 16], up = lv === 3 ? 2 : lv >= 2 ? 1 : 0;
      if (m) tone(a, this.out, desp ? 'square' : 'triangle', hz(m + up), hz(m + up), this.next, 0.12, desp ? 0.045 : 0.10); if (b % 2 === 0) tone(a, this.out, 'triangle', hz(bs + up), hz(bs + up), this.next, 0.15, 0.2); else hiss(a, this.out, 7000, 1, this.next, 0.04, 0.05);
      this.next += desp ? [0.19, 0.182, 0.164, 0.146][lv] : 0.205; this.beat++;
    }
  }
};
