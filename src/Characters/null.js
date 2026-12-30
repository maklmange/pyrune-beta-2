// ==========================================================================
// NULL Design v3 — The Broken Existence (Modular Canvas 2D Renderer)
// الدوال المستقلة:
//   drawAura · drawHalo · drawBody · drawTentacles
//   drawMask · drawCorruption · drawGlitch
// مراحل الظهور (stage): "observer" | "fragment" | "full"
// حالات الحركة (state): "idle" | "observe" | "attack" | "damage" | "disappear"
// ==========================================================================

import { glow } from "../world/render.js";

const MAGENTA = "#ff1476";
const VIOLET = "#a855f7";
const HOT_PINK = "#ff5ea8";

const PARTICLES = Array.from({ length: 48 }, (_, i) => ({
  a: ((i * 9301 + 49297) % 233280) / 233280,
  b: ((i * 4231 + 19231) % 233280) / 233280,
  c: ((i * 7717 + 8813) % 233280) / 233280,
  mode: i % 3, // 0: يسقط ويختفي | 1: يعود للجسم | 2: يطفو ويتلاشى
}));

const HALO_SHARDS = Array.from({ length: 12 }, (_, i) => ({
  ang: (i / 12) * Math.PI * 2,
  rOff: (i % 2 === 0 ? 1 : -1) * (4 + (i % 4) * 3),
  w: 6 + (i % 4) * 4,
}));

const DISINTEGRATE = Array.from({ length: 6 }, (_, i) => ({
  y: -460 + i * 80,
  h: 84,
  dir: i % 2 === 0 ? 1 : -1,
  spd: 70 + ((i * 53) % 120),
}));

// ثقوب «النسيج المفقود»: مواضعها على شبكة 18px، بعضها يقطع حافة الجسم فيُحدث نتوءات
const HOLES = [
  { x: -144, y: -216, w: 36, h: 36, ph: 0.0 },
  { x: -90,  y: -144, w: 54, h: 36, ph: 1.7 },
  { x: 18,   y: -198, w: 36, h: 54, ph: 3.1 },
  { x: 90,   y: -126, w: 54, h: 36, ph: 4.4 },
  { x: -36,  y: -72,  w: 36, h: 36, ph: 2.3 },
  { x: 108,  y: -234, w: 36, h: 36, ph: 5.2 },
  { x: -208, y: -126, w: 54, h: 54, ph: 0.9 }, // يقطع الحافة اليسرى
  { x: 144,  y: -72,  w: 54, h: 54, ph: 3.8 }, // يقطع الحافة اليمنى
  { x: -72,  y: -8,   w: 54, h: 36, ph: 2.9 }, // عند الذيل
  { x: 54,   y: -36,  w: 36, h: 36, ph: 1.2 },
];

// نقطة ارتكاز موحّدة للقناع والحلقة والهالة حسب المرحلة
export function getAnchor(stage) {
  if (stage === "observer") return { cx: 0, cy: -185 };
  if (stage === "fragment") return { cx: -42, cy: -268 };
  return { cx: -18, cy: -342 };
}

// 1) الهالة الخلفية
export function drawAura(ctx, { t, state, stage }) {
  const { cx, cy } = getAnchor(stage);
  const pulse = 1 + Math.sin(t * (state === "attack" ? 6 : 1.7)) * 0.08;
  const r = stage === "observer" ? 115 : stage === "fragment" ? 190 : 295;
  const a = state === "attack" ? 0.42 : state === "damage" ? 0.54 : 0.28;
  glow(ctx, cx, stage === "observer" ? cy : cy + 95, r * pulse, `rgba(255, 20, 118, ${a})`);
  if (stage !== "observer") {
    glow(ctx, cx - 12, cy + 160, r * 0.72 * pulse, `rgba(168, 85, 247, ${a * 0.78})`);
  }
}

// 2) The Broken Halo — الحلقة الهندسية المكسورة
export function drawHalo(ctx, { t, state, stage }) {
  const { cx, cy } = getAnchor(stage);
  ctx.save();
  ctx.translate(cx, cy);

  const isAttack = state === "attack";
  const isDamage = state === "damage";
  const rotSpeed = isAttack ? -1.45 : isDamage ? 2.8 : 0.28;
  const distort = isDamage ? Math.sin(t * 48) * 14 : 0;
  const split = isAttack ? 24 + Math.sin(t * 10) * 6 : 0;
  const baseR = stage === "observer" ? 62 : stage === "fragment" ? 78 : 96;

  ctx.rotate(t * rotSpeed);

  const prevAlpha = ctx.globalAlpha;
  const arcAlpha = stage === "observer" ? 0.26 : stage === "fragment" ? 0.72 : 1;
  for (let i = 0; i < 4; i++) {
    if (stage === "observer" && i % 2 === 1) continue;
    const start = i * (Math.PI / 2) + 0.16;
    const end = start + (i % 2 === 0 ? 0.9 : 0.7);
    const rr = baseR + split + (i % 2 === 0 ? distort * 0.5 : -distort * 0.5);
    ctx.strokeStyle = i % 2 === 0 ? MAGENTA : VIOLET;
    ctx.globalAlpha = prevAlpha * arcAlpha;
    ctx.lineWidth = isAttack ? 4.4 : 3.1;
    ctx.shadowColor = i % 2 === 0 ? MAGENTA : VIOLET;
    ctx.shadowBlur = isAttack ? 22 : 14;
    ctx.beginPath();
    ctx.arc(0, 0, rr, start, end);
    ctx.stroke();
  }
  ctx.shadowBlur = 0;
  ctx.globalAlpha = prevAlpha;

  if (stage === "full") {
    for (const sh of HALO_SHARDS) {
      const ang = sh.ang + Math.sin(t * 1.6 + sh.ang * 3) * 0.06;
      const rr = baseR + sh.rOff + split * 1.35 + (isDamage ? Math.sin(t * 35 + ang) * 10 : 0);
      ctx.save();
      ctx.translate(Math.cos(ang) * rr, Math.sin(ang) * rr);
      ctx.rotate(ang + t * (isAttack ? 2.2 : 0.4));
      ctx.fillStyle = "#120318";
      ctx.strokeStyle = sh.w > 10 ? HOT_PINK : "rgba(168, 85, 247, 0.72)";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-sh.w * 0.6, -sh.w * 0.35);
      ctx.lineTo(sh.w * 0.7, 0);
      ctx.lineTo(-sh.w * 0.3, sh.w * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();
}

// 3) الجسم: عباءة بقلنسوة وذيل ممزّق، مثقوبة بقطع «مفقودة» تظهر الخلفية من خلالها
function bodyPath(ctx) {
  ctx.beginPath();
  ctx.moveTo(-190, 14);
  ctx.bezierCurveTo(-200, -90, -170, -200, -135, -262);
  ctx.bezierCurveTo(-115, -300, -100, -340, -92, -372);
  ctx.bezierCurveTo(-85, -420, -45, -448, -12, -450);
  ctx.bezierCurveTo(30, -448, 62, -415, 66, -370);
  ctx.bezierCurveTo(70, -335, 85, -300, 108, -262);
  ctx.bezierCurveTo(150, -200, 175, -100, 170, 14);
  // حافة سفلية ممزّقة (كأنها مقصوصة بالمسطرة)
  const hem = [[140, -6], [110, 20], [78, -8], [44, 22], [10, -6], [-26, 24], [-60, -4], [-96, 22], [-130, -6], [-160, 20]];
  for (const [x, y] of hem) ctx.lineTo(x, y);
  ctx.closePath();
}

export function drawBody(ctx, { t, state, stage, flash = 0 }) {
  const breath = Math.sin(t * (state === "attack" ? 4.2 : 1.7)) * 4.5;
  const fragment = stage === "fragment";
  const attack = state === "attack";
  const damage = state === "damage";

  ctx.save();
  ctx.translate(0, breath);
  if (fragment) { ctx.translate(-29, -22); ctx.scale(0.72, 0.72); }

  // (أ) قصّ الشكل ثم طرح الثقوب: الناتج = الجسم ناقص الثقوب
  bodyPath(ctx);
  ctx.save();
  ctx.clip();
  const open = (h) => 0.5 + 0.5 * Math.sin(t * (attack ? 3.2 : damage ? 7 : 0.9) + h.ph);
  const holes = HOLES.map((h) => {
    const k = (fragment ? 0.75 : 0.45) + 0.55 * open(h); // في fragment الثقوب أكبر: لم يكتمل الكيان
    const w = h.w * k, hh = h.h * k;
    return { x: h.x + (h.w - w) / 2, y: h.y + (h.h - hh) / 2, w, h: hh };
  });
  ctx.beginPath();
  ctx.rect(-400, -520, 800, 600);
  for (const q of holes) ctx.rect(q.x, q.y, q.w, q.h);
  ctx.clip("evenodd");

  const g = ctx.createLinearGradient(-200, -450, 120, 20);
  g.addColorStop(0, flash > 0 ? "#4a0c2c" : "#0b0210");
  g.addColorStop(0.6, flash > 0 ? "#66123a" : "#1a0420");
  g.addColorStop(1, fragment ? "rgba(34, 4, 22, 0)" : "#2a0618");
  ctx.fillStyle = g;
  ctx.fillRect(-400, -520, 800, 600);

  // ضوء حافة داخلي يوضّح الحدود فوق الخلفيات الداكنة
  bodyPath(ctx);
  ctx.strokeStyle = damage ? HOT_PINK : `rgba(255, 42, 133, ${attack ? 0.75 : 0.48})`;
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.restore();

  // (ب) حواف الثقوب: خط ماجنتا رفيع + خانات «نسيج مفقود» تومض
  ctx.save();
  bodyPath(ctx);
  ctx.clip();
  holes.forEach((q, i) => {
    ctx.strokeStyle = i % 3 === 0 ? VIOLET : MAGENTA;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(q.x, q.y, q.w, q.h);
    const c = 9; // خانات صغيرة بنمط الشطرنج على زاوية كل ثقب
    ctx.globalAlpha = 0.55 + 0.35 * Math.sin(t * 6 + i * 1.7);
    ctx.fillStyle = MAGENTA;
    ctx.fillRect(q.x, q.y, c, c);
    ctx.fillRect(q.x + c, q.y + c, c, c);
  });
  ctx.restore();
  ctx.restore();
}

// 4) الأذرع: تخرج من الكتفين وتتدلى على الجانبين، والنحيفة منها «مخالب» معلّقة في الهواء
export function drawTentacles(ctx, { t, state, stage }) {
  const fragment = stage === "fragment";
  const count = fragment ? 2 : 6;
  const amp = state === "attack" ? 16 : state === "damage" ? 20 : 6;
  const speed = state === "attack" ? 4.4 : 2.1;

  ctx.save();
  if (fragment) { ctx.translate(-29, -22); ctx.scale(0.72, 0.72); }
  ctx.lineCap = "round";

  for (let i = 0; i < count; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const row = Math.floor(i / 2);
    const isThin = row === 1;
    const wave = Math.sin(t * speed + i * 1.1) * amp;

    const sx = side * (118 + row * 14);
    const sy = -255 + row * 38;
    const c1x = side * (195 + row * 38) + wave * 0.5 * side;
    const c1y = sy - 40 + Math.abs(wave) * 0.4;
    const c2x = side * (250 + row * 55) + wave * side;
    const c2y = isThin ? -170 : -80;
    const ex = side * (isThin ? 270 + row * 30 : 215 + row * 45) + wave * 0.3 * side;
    const ey = isThin ? -130 + Math.sin(t * 3 + i) * 22 : 14;
    const w = isThin ? 8 : 20 - row * 4;

    // جسم الذراع
    ctx.strokeStyle = i % 2 === 0 ? "#1a0412" : "#2c0720";
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.bezierCurveTo(c1x, c1y, c2x, c2y, ex, ey);
    ctx.stroke();

    // ضوء حافة من الجهة العلوية حتى لا تضيع في الظلام
    ctx.strokeStyle = `rgba(255, 60, 140, ${state === "attack" ? 0.7 : 0.38})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(sx, sy - w * 0.4);
    ctx.bezierCurveTo(c1x, c1y - w * 0.4, c2x, c2y - w * 0.4, ex, ey - w * 0.4);
    ctx.stroke();

    // نقطة مضيئة في طرف المخلب النحيف
    if (isThin) {
      ctx.fillStyle = HOT_PINK;
      ctx.fillRect(ex - 3, ey - 3, 6, 6);
    }
  }
  ctx.restore();
}

// 5) القناع الهندسي الناقص + العين المربعة (+ العين الشبحية اللحظية)
export function drawMask(ctx, { t, realT, state, stage, lookX = 1, lookY = 0, detachX = 0, detachY = 0 }) {
  const { cx, cy } = getAnchor(stage);
  const isObserver = stage === "observer";
  const isFragment = stage === "fragment";
  const headTilt = isObserver ? 0 : (state === "observe" ? 0.1 : 0.22) + Math.sin(t * 1.3) * 0.03;

  ctx.save();
  ctx.translate(cx + detachX, cy + detachY);
  ctx.rotate(headTilt);

  const s = isObserver ? 34 : isFragment ? 38 : 44;
  ctx.save();
  ctx.globalAlpha = isObserver ? 0.36 : isFragment ? 0.85 : 1;

  if (!isObserver) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + t * 0.55;
      const rr = (isFragment ? 50 : 60) + Math.sin(t * 2.1 + i) * 7;
      ctx.fillStyle = i % 2 === 0 ? HOT_PINK : VIOLET;
      ctx.fillRect(Math.cos(a) * rr - 2, Math.sin(a) * rr - 2, 4 + (i % 2) * 3, 3);
    }
  }

  ctx.strokeStyle = state === "attack" ? HOT_PINK : MAGENTA;
  ctx.lineWidth = isObserver ? 2.2 : state === "attack" ? 4.8 : 3.8;
  ctx.lineCap = "square";
  ctx.shadowColor = MAGENTA;
  ctx.shadowBlur = state === "attack" ? 24 : 16;

  ctx.beginPath();
  ctx.moveTo(-s, -s); ctx.lineTo(-8, -s);
  if (!isObserver) { ctx.moveTo(16, -s); ctx.lineTo(s, -s); ctx.lineTo(s, -10); }
  ctx.moveTo(s, 20);  ctx.lineTo(s, s);  ctx.lineTo(-s + 18, s);
  ctx.moveTo(-s, s - 16); ctx.lineTo(-s, -s);
  ctx.stroke();

  if (!isObserver) {
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-s, -s + 4); ctx.lineTo(-s - 24, -s - 16); ctx.lineTo(-s - 42, -s - 10);
    ctx.moveTo(-s - 24, -s - 16); ctx.lineTo(-s - 32, -s - 40);
    ctx.moveTo(s, s - 6); ctx.lineTo(s + 24, s - 14); ctx.lineTo(s + 36, -s - 14);
    ctx.stroke();
  }
  ctx.shadowBlur = 0;
  ctx.restore();

  // العين المربعة الأساسية (تتحرك حتى أثناء تجمّد الزمن)
  const ex = Math.max(-14, Math.min(14, lookX * 12 + Math.sin(realT * 2.4) * 2));
  const ey = Math.max(-11, Math.min(11, lookY * 10));
  const splitEye = !isObserver && (state === "attack" || state === "damage" || Math.sin(realT * 3.9) > 0.94);
  const eyeSz = isObserver ? 17 : isFragment ? 14 : 15 + Math.sin(realT * 7) * 1.1;

  if (splitEye) {
    for (let i = -1; i <= 1; i++) {
      const ox = i * 9 + Math.sin(realT * 40 + i) * 2;
      const oy = i === 0 ? -4 : 5;
      glow(ctx, ex + ox, ey + oy, 20, MAGENTA, 0.85);
      ctx.fillStyle = MAGENTA;
      ctx.fillRect(ex + ox - 5, ey + oy - 5, 10, 10);
      ctx.fillStyle = "#ffe6f2";
      ctx.fillRect(ex + ox - 2, ey + oy - 2, 4, 4);
    }
  } else {
    glow(ctx, ex, ey, isObserver ? 44 : 34, "#ff1e6e", 0.95);
    ctx.fillStyle = "#ff1f70";
    ctx.fillRect(ex - eyeSz / 2, ey - eyeSz / 2, eyeSz, eyeSz);
    ctx.fillStyle = "#fff0f7";
    const core = eyeSz * 0.44;
    ctx.fillRect(ex - core / 2, ey - core / 2, core, core);
  }

  // العين الثانية الشبحية (خلل بصري لحظي فقط)
  const ghostBlink = !isObserver && (state === "attack" || state === "damage") && Math.sin(realT * 23) > 0.35;
  if (ghostBlink) {
    ctx.save();
    ctx.globalAlpha = 0.52;
    ctx.strokeStyle = HOT_PINK;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(ex + 18, ey - 14, 11, 7);
    ctx.fillStyle = "#ffe6f2";
    ctx.fillRect(ex + 22, ey - 12, 3, 3);
    ctx.restore();
  }
  ctx.restore();
}

// 6) البكسلات والقطرات (تسقط / تعود للجسم / تطفو وتختفي)
export function drawCorruption(ctx, { t, state }) {
  const speed = state === "attack" ? 1.8 : 1;
  for (let i = 0; i < PARTICLES.length; i++) {
    const p = PARTICLES[i];
    const life = (t * (0.28 + p.c * 0.45) * speed + p.a) % 1;
    const sz = 2.5 + p.c * 4.5;
    let px = -140 + p.a * 250;
    let py = -380 + p.b * 260;
    let alpha = 1;
    if (p.mode === 0) {
      py += life * 115;
      alpha = 1 - life;
    } else if (p.mode === 1) {
      const pull = Math.sin(life * Math.PI);
      px += (p.b - 0.5) * 90 * pull;
      py -= pull * 45;
      alpha = 0.35 + pull * 0.65;
    } else {
      py -= life * 75;
      px += Math.sin(t * 2 + i) * 18;
      alpha = Math.sin(life * Math.PI);
    }
    ctx.fillStyle = p.c > 0.5
      ? `rgba(255, 24, 120, ${alpha * 0.85})`
      : `rgba(168, 85, 247, ${alpha * 0.72})`;
    ctx.fillRect(px, py, sz, sz);
  }
}

// 7) التشوهات البصرية (أسود + ماجنتا + بنفسجي، والسماوي نادر جداً < 5%)
export function drawGlitch(ctx, { realT, state, blinkFlash = 0 }) {
  const active = state === "damage" || state === "disappear" || blinkFlash > 0 || (state === "attack" && Math.sin(realT * 29) > 0.58);
  if (!active) return;

  const slices = state === "disappear" ? 12 : state === "damage" ? 7 : 4;
  for (let i = 0; i < slices; i++) {
    const sy = -420 + ((i * 73 + realT * 210) % 420);
    const sw = 80 + ((i * 41) % 210);
    const ox = Math.sin(realT * 60 + i * 3) * (state === "disappear" ? 55 : 22);
    const rareCyan = Math.sin(realT * 97 + i * 11) > 0.96;
    ctx.fillStyle = rareCyan
      ? "rgba(94, 231, 255, 0.2)"
      : i % 2 === 0
        ? "rgba(255, 20, 118, 0.28)"
        : "rgba(168, 85, 247, 0.24)";
    ctx.fillRect(-130 + ox, sy, sw, 4 + (i % 3) * 3);
  }
}

// ==========================================================================
// الدالة المجمّعة (مع تفكيك الشرائح عند disappear)
// ==========================================================================
export function drawNull(ctx, opts = {}) {
  const {
    x = 0,
    y = 0,
    t = 0,
    realT = t,
    facing = -1,
    scale = 0.5,
    stage = "full",       // "observer" | "fragment" | "full"
    state = "idle",       // "idle" | "observe" | "attack" | "damage" | "disappear"
    flash = 0,
    alpha = 1,
    lookX = 1,
    lookY = 0,
    detachX = 0,
    detachY = 0,
    blinkFlash = 0,
    disappearP = 0,       // 0 → 1 لتفكيك الشرائح
  } = opts;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale * facing, scale);
  ctx.globalAlpha = alpha;

  const drawAll = () => {
    drawAura(ctx, { t, state, stage });
    drawHalo(ctx, { t: realT, state, stage }); // الحلقة تدور حتى أثناء تجمّد الزمن
    if (stage !== "observer") {
      drawBody(ctx, { t, state, stage, flash });
      drawTentacles(ctx, { t, state, stage });
      drawCorruption(ctx, { t, state });
    }
    drawMask(ctx, { t, realT, state, stage, lookX, lookY, detachX, detachY });
    drawGlitch(ctx, { realT, state, blinkFlash });
  };

  if (state === "disappear" && disappearP > 0) {
    const p = Math.min(1, disappearP);
    for (const sl of DISINTEGRATE) {
      const shift = sl.dir * sl.spd * p * p * 2.2;
      ctx.save();
      ctx.beginPath();
      ctx.rect(-340, sl.y, 680, sl.h);
      ctx.clip();
      ctx.globalAlpha = Math.max(0, 1 - p * 1.15);
      ctx.translate(shift, -p * 18);
      drawAll();
      ctx.restore();
    }
  } else {
    drawAll();
  }

  ctx.restore();
}