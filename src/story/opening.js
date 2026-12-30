import { audio } from "../core/audio.js";
import { assetUrl } from "../core/paths.js";

export const INTRO_DURATION = 10;
export const BREAK_AT = 5.2;

// لا يظهر مصدر الصوت أو هوية من خلف القفل.
export function drawOpening(ctx, t) {
  ctx.save();
  ctx.fillStyle = "#05080c";
  ctx.fillRect(0, 0, 640, 360);
  if (t < 7.2) {
    const broken = t >= BREAK_AT;
    // نبضات متسارعة ثم صمت قبل الانفجار
    const beat = [1.4, 2.4, 3.2, 3.8].reduce((m, b) => Math.max(m, t >= b ? Math.max(0, 1 - (t - b) * 3) : 0), 0);
    const shake = broken ? Math.max(0, 1 - (t - BREAK_AT) / 1.4) * 14 : beat * 5;
    ctx.translate(320 + Math.sin(t * 93) * shake, 180 + Math.cos(t * 71) * shake);
    const z = 1 + Math.min(t, 4.6) * 0.035 + beat * 0.015;
    ctx.scale(z, z);
    ctx.strokeStyle = "#1b262e"; ctx.lineWidth = 3;
    for (let x = -360; x < 360; x += 70) ctx.strokeRect(x, -220, 66, 440);
    // سلاسل ضخمة تمسك القفل، وتنقطع عند الانفجار
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + i * Math.PI / 2;
      for (let k = 0; k < 14; k++) {
        const d = 122 + k * 20 + (broken ? (t - BREAK_AT) * (60 + k * 22) : 0);
        ctx.strokeStyle = "#59636a"; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.ellipse(Math.cos(a) * d, Math.sin(a) * d + (broken ? (t - BREAK_AT) ** 2 * k * 9 : 0), k % 2 ? 13 : 5, 8, a, 0, 7); ctx.stroke();
      }
    }
    const glowR = ctx.createRadialGradient(0, 0, 5, 0, 0, 150);
    glowR.addColorStop(0, "rgba(190,70,160," + (broken ? 0.9 : 0.15 + beat * 0.6) + ")");
    glowR.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = "#090d13"; ctx.beginPath(); ctx.arc(0, 0, 130, 0, 7); ctx.fill();
    ctx.fillStyle = glowR; ctx.fill();
    if (!broken) {
      for (const [r, speed, color] of [[130, 0.05, "#6b737a"], [96, -0.12, "#8a7550"], [58, 0.25, "#b58a50"]]) {
        ctx.strokeStyle = color; ctx.lineWidth = r === 130 ? 18 : 7;
        ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.stroke();
        for (let i = 0; i < 10; i++) {
          const a = i * Math.PI / 5 + t * speed * (1 + beat * 6);
          ctx.fillStyle = "#c9a86a"; ctx.fillRect(Math.cos(a) * r - 3, Math.sin(a) * r - 3, 6, 6);
        }
      }
      // شقوق تنمو مع كل نبضة
      const grow = [1.4, 2.4, 3.2, 3.8].filter((b) => t >= b).length;
      ctx.strokeStyle = "#ffd9f4"; ctx.lineWidth = 2;
      for (let i = 0; i < grow * 2; i++) {
        let a = i * 2.4, x = 0, y = 0;
        ctx.beginPath(); ctx.moveTo(0, 0);
        for (let k = 1; k <= 2 + grow; k++) { a += Math.sin(i * 7 + k * 3) * 0.7; x += Math.cos(a) * 24; y += Math.sin(a) * 24; ctx.lineTo(x, y); }
        ctx.stroke();
      }
    } else {
      const k = t - BREAK_AT;
      for (let i = 0; i < 70; i++) {
        const a = i * 2.399, d = 20 + k * (90 + (i * 37) % 260);
        ctx.save(); ctx.translate(Math.cos(a) * d, Math.sin(a) * d + k * k * 50); ctx.rotate(a + k * 5);
        ctx.fillStyle = i % 4 ? "#6b737a" : "#c565ad"; ctx.fillRect(-7, -4, 6 + i % 14, 4 + i % 8); ctx.restore();
      }
      // موجات الصرخة
      for (let i = 0; i < 4; i++) {
        const r = ((k * 2.2 + i * 0.25) % 1) * 430;
        ctx.strokeStyle = "rgba(230,130,210," + Math.max(0, 0.6 - r / 700) + ")"; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.stroke();
      }
    }
    ctx.setTransform(ctx.getTransform().a / z, 0, 0, ctx.getTransform().d / z, ctx.getTransform().e, ctx.getTransform().f);
    if (broken && t - BREAK_AT < 0.25) { ctx.fillStyle = "rgba(255,240,250," + (1 - (t - BREAK_AT) * 4) + ")"; ctx.fillRect(-640, -360, 1280, 720); }
    ctx.fillStyle = "rgba(0,0,0," + Math.min(1, Math.max(0, (t - 6.4) / 0.8)) + ")";
    ctx.fillRect(-640, -360, 1280, 720);
  } else {
    const k = Math.min(1, (t - 7.6) / 1.5);
    const light = ctx.createRadialGradient(320, 150, 5, 320, 180, 200);
    light.addColorStop(0, "rgba(120,200,220," + Math.max(0, k) * 0.45 + ")"); light.addColorStop(1, "rgba(5,8,12,0)");
    ctx.fillStyle = light; ctx.fillRect(0, 0, 640, 360);
    ctx.globalAlpha = Math.max(0, k);
    ctx.fillStyle = "#1b2a35"; ctx.beginPath(); ctx.roundRect(265, 80, 110, 220, 46); ctx.fill();
    ctx.fillStyle = "#080d13"; ctx.beginPath(); ctx.roundRect(278, 96, 84, 188, 36); ctx.fill();
    if (t > 9) { ctx.fillStyle = "#5ee7ff"; ctx.fillRect(306, 160, 8, 10); ctx.fillRect(326, 160, 8, 10); }
  }
  ctx.restore();
}

// ضع تسجيل الصرخة في public/assets/audio/scream.mp3 (وإلا يعمل الصوت المؤقت).
let screamBuffer = null;
export async function loadScream() {
  if (screamBuffer || !audio.ctx) return;
  try {
    const res = await fetch(assetUrl("audio/scream.mp3"));
    if (res.ok) screamBuffer = await audio.ctx.decodeAudioData(await res.arrayBuffer());
  } catch (e) { console.warn("scream:", e); }
}

function playScream() {
  if (!screamBuffer) return false;
  const c = audio.ctx;
  for (const [rate, vol, delay] of [[0.55, 0.8, 0], [0.75, 0.5, 0.04], [1, 0.3, 0.09]]) {
    const src = c.createBufferSource(), gain = c.createGain();
    src.buffer = screamBuffer;
    src.playbackRate.value = rate;
    gain.gain.value = vol;
    src.connect(gain).connect(audio.sfxBus);
    gain.connect(audio.revIn);
    src.start(c.currentTime + delay);
  }
  return true;
}

export function openingSound(event) {
  if (!audio.ready) return;
  if (event === "break") {
    audio.sfx("slam");
    audio.sfx("glitch");
  } else if (event === "voices") {
    if (playScream()) return;
    const now = audio.ctx.currentTime + 0.03;
    // طبقات صوتية تجريبية مؤقتة، يمكن استبدالها بتسجيلات المؤلف.
    [0, 0.07, 0.15].forEach((d,i) => {
      audio.tone(85+i*29, now+d, 1.25, {type:"sawtooth", gain:0.09, slideTo:50+i*19, cutoff:600, attack:0.08, release:0.55});
      audio.noise(now+d, 0.9, {type:"bandpass",freq:420+i*160, q:0.8, gain:0.06, release:0.4});
    });
  }
}
