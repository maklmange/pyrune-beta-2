// ==========================================================================
// RUNE & ECHO — رسم البطل والرفيق برمجياً (Canvas 2D)
// نقطة الأصل (0, 0) عند منتصف القدمين، والاتجاه للأعلى سالب.
// التصميم: القلنسوة الأصلية + حرف R على الصدر، مع نظام حركة لكل الحالات.
// ==========================================================================

export const RUNE_STATES = [
  "idle", "run", "jump", "doubleJump", "fall", "land",
  "attack", "combo1", "combo2", "airAttack", "block", "parry", "dash", "wallClimb",
  "hurt", "knockback", "stagger", "death",
  "crouch", "stretch", "faint", "sleep", "sit",
  "talk", "interact", "surprise", "shock", "tired", "glitch", "cast",
];

const COL = {
  cloak: "#1b1f4a",
  cloakLight: "#2d3478",
  cloakBack: "#232a66",
  hood: "#12143a",
  legBack: "#0e1030",
  void: "#04050d",
  glow: "#5ee7ff",
  scarf: "#a4e7a9",
  cast: "#bdf2ff",
  hurt: "#ff7b9c",
  bladeDark: "#0d1230",
  bladeMid: "#1b2556",
  bladeEdge: "#4a62b8",
  wing: "#8defff",
  spark: "#d7fbff",
  echo: "#fbbf24",
  echoBright: "#fef08a",
};

const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const seg = (p, a, b) => clamp((p - a) / (b - a));
const easeOut = (k) => 1 - Math.pow(1 - clamp(k), 3);
const easeIn = (k) => Math.pow(clamp(k), 2.2);
const easeInOut = (k) => {
  k = clamp(k);
  return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
};
const mix2 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
const hash = (n) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

// حالات تُعاد من البداية كل دورة (إن لم يُمرَّر progress نكرّرها للمعاينة)
const AIR = new Set(["jump", "doubleJump", "fall", "airAttack", "knockback"]);

// ---------- السيف: 6 مراحل تطور (القيم مؤقتة وتُضبط بعد تحديد المراحل) ----------
// len: طول النصل | w: عرضه | guard: شكل الحاجز 0..5 | gem: حجم الجوهرة | runes: عدد النقوش | aura: طاقة متطايرة
const SWORD_TIERS = [
  { len: 32, w: 4.4, guard: 0, gem: 0, runes: 2, aura: 0 },
  { len: 35, w: 4.9, guard: 1, gem: 1, runes: 3, aura: 0 },
  { len: 38, w: 5.4, guard: 2, gem: 1, runes: 4, aura: 0.3 },
  { len: 41, w: 6.0, guard: 3, gem: 2, runes: 5, aura: 0.55 },
  { len: 44, w: 6.6, guard: 4, gem: 2, runes: 6, aura: 0.8 },
  { len: 47, w: 7.2, guard: 5, gem: 3, runes: 7, aura: 1 },
];
const tierOf = (lvl) => SWORD_TIERS[clamp(Math.round(lvl) - 1, 0, SWORD_TIERS.length - 1)];

// ألوان أثر السيف حسب مستوى Fusion (0 = بلا دمج، يتبع لون السيف). مؤقتة.
const FUSION_COLORS = ["#5ee7ff", "#4d8dff", "#5dffb0", "#ffd75e", "#ff9a4d", "#ffffff"];

// ---------- IK: مفصل بسيط لذراعين وساقين (الكوع/الركبة تتحرك طبيعياً) ----------
function ik(ax, ay, tx, ty, l1, l2, bend) {
  let dx = tx - ax;
  let dy = ty - ay;
  let d = Math.hypot(dx, dy) || 0.001;
  const reach = l1 + l2 - 0.05;
  if (d > reach) { dx *= reach / d; dy *= reach / d; d = reach; }
  const lo = Math.abs(l1 - l2) + 0.05;
  if (d < lo) { const n = d; dx = (dx / n) * lo; dy = (dy / n) * lo; d = lo; }
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const ux = dx / d;
  const uy = dy / d;
  return {
    ex: ax + ux * a - uy * h * bend,
    ey: ay + uy * a + ux * h * bend,
    hx: ax + dx,
    hy: ay + dy,
  };
}

// ==========================================================================
// الواجهة العامة
// ==========================================================================
export function drawRune(ctx, opts = {}) {
  const {
    x = 0,
    y = 0,
    scale = 1,
    state = "idle",
    t = 0,
    facing = 1,
    showShadow,
    groundY = null,
    accentColor = null,
    swordLevel = 1,
    swordColor = "#4fb4ff",
    showSword = "auto", // "auto": النصل في اليد أثناء الضرب والصد فقط | true: ويكون على الظهر وقت الراحة | false: أبداً
    fusionLevel = 0,
    fusionColor = null,
  } = opts;

  // progress: تقدّم الحركة 0..1 للحركات ذات المدة (يمرّره Player). بدونه نكرّرها للمعاينة.
  const p = clamp(opts.progress ?? (t * 1.1) % 1);
  const P = getPose(state, t, p, swordLevel);

  if (showSword === false) P.blade = 0;

  // لون أثر السيف: بلا Fusion يتبع لون السيف، ومعه يتبع لون المستوى
  const trail = fusionLevel > 0
    ? fusionColor || FUSION_COLORS[clamp(Math.round(fusionLevel), 0, FUSION_COLORS.length - 1)]
    : swordColor;

  const hurtish = state === "hurt" || state === "knockback";
  const glow = P.glow || (hurtish ? COL.hurt : accentColor || COL.glow);
  const o = {
    t, facing, glow, hurt: hurtish, swordLevel, swordColor, p, state, trail,
    back: showSword === true ? 1 - clamp(P.blade) : 0, // السيف على الظهر حين لا يكون في اليد
  };

  // ظل الأرض (مستقل، لا يطير مع البطل إن مُرّر groundY)
  const wantShadow = showShadow ?? !AIR.has(state);
  if (wantShadow || groundY !== null) {
    const sy = groundY !== null ? groundY : y + 1;
    const dist = Math.max(0, sy - y);
    const ss = Math.max(0.45, 1 - dist / 160);
    ctx.save();
    ctx.fillStyle = `rgba(0, 0, 0, ${Math.max(0.1, 0.36 * ss)})`;
    ctx.beginPath();
    ctx.ellipse(x + P.dx * scale * facing * 0.5, sy, 18 * scale * ss * P.shadowW, 4 * scale * ss, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale * (facing < 0 ? -1 : 1), scale);
  if (state === "hurt") ctx.globalAlpha = 0.55 + 0.45 * Math.abs(Math.sin(t * 30));

  if (state === "dash") {
    // صور خلفية تتبع الاندفاع
    for (let i = 2; i >= 1; i--) {
      ctx.save();
      ctx.globalAlpha *= 0.2 / i;
      ctx.translate(-i * 15, 0);
      drawFigure(ctx, P, o);
      ctx.restore();
    }
  }

  if (state === "glitch") {
    drawGlitch(ctx, P, o);
  } else {
    drawFigure(ctx, P, o);
  }

  drawWorldFx(ctx, state, P, o);
  ctx.restore();
}

// ==========================================================================
// وضعيات الحركة
// ==========================================================================
function basePose() {
  return {
    dx: 0, dy: 0, rot: 0, pivot: 0, sx: 1, sy: 1, hipDrop: 0,
    fl: [6, 0], bl: [-6, 0], fa: [14, -31], ba: [-14, -31],
    tilt: 0, hdx: 0, hdy: 0, eyes: "open",
    camp: 1.5, cspeed: 3, flare: 0, trail: 0, hem: -9,
    flow: 0.2, sSpeed: 4, sAmp: 2, sLen: 30,
    blade: 0, bladeAng: -1.25, arc: null, armOut: 0, guard: 0, orbPos: [26, -64],
    wings: 0, orb: false, sparks: 0, shadowW: 1, glow: null,
  };
}

function getPose(state, t, p, lvl) {
  const P = basePose();
  const T = tierOf(lvl); // مواصفات السيف الحالي

  switch (state) {
    case "idle": {
      const b = Math.sin(t * 2);
      P.dy = b * -1.5;
      P.fa = [14 + b * 0.6, -31 + b * 1.2];
      P.ba = [-14 - b * 0.6, -31 + b * 1.2];
      break;
    }

    case "run": {
      const ph = t * 10, s = Math.sin(ph), c = Math.cos(ph);
      P.dy = -Math.abs(s) * 3;
      P.rot = 0.13;
      P.fl = [4 + s * 9, -Math.max(0, c) * 6];
      P.bl = [-4 - s * 9, -Math.max(0, -c) * 6];
      P.fa = [15 - s * 6, -33 + c * 2];
      P.ba = [-15 + s * 6, -33 - c * 2];
      P.camp = 4; P.cspeed = 12; P.trail = 5;
      Object.assign(P, { flow: 1, sSpeed: 12, sAmp: 5, sLen: 40 });
      break;
    }

    case "jump": {
      P.rot = -0.06; P.sy = 1.06;
      P.fl = [8, -9]; P.bl = [-6, -5];
      P.fa = [25, -58]; P.ba = [-25, -56];
      P.camp = 2.5; P.flare = 2; P.hem = -13;
      Object.assign(P, { flow: 0.78, sSpeed: 4, sAmp: 2 });
      break;
    }

    case "doubleJump": {
      // 1) انكماش قصير  2) انفتاح الجناحين مع اندفاع للأعلى  3) تحليق ثم طيّ الجناحين
      const sq = p < 0.2 ? easeOut(seg(p, 0, 0.2)) : 1 - easeOut(seg(p, 0.2, 0.36));
      const burst = Math.sin(seg(p, 0.2, 0.55) * Math.PI);
      const k = easeOut(seg(p, 0.18, 0.5)) * (1 - easeInOut(seg(p, 0.82, 1)));
      P.sy = 1 - 0.18 * sq + 0.1 * burst;
      P.sx = 1 + 0.1 * sq - 0.05 * burst;
      P.hipDrop = 5 * sq;
      P.dy = -3 * burst;
      P.rot = -0.07 * burst;
      P.fl = mix2([8, -9], [9, -4], sq);
      P.bl = mix2([-6, -5], [-8, -3], sq);
      P.wings = k * (1 + 0.08 * Math.sin(seg(p, 0.18, 0.6) * Math.PI));
      P.flare = 5 * burst; P.hem = -13 - 2 * burst; P.eyes = "bright";
      Object.assign(P, { flow: 1.2, sSpeed: 12, sAmp: 4 });
      break;
    }

    case "fall": {
      const w = Math.sin(t * 14) * 3;
      P.rot = 0.05; P.sy = 0.98; P.eyes = "wide";
      P.fl = [7, -5]; P.bl = [-6, -3];
      P.fa = [23, -64 + w]; P.ba = [-23, -62 - w];
      P.camp = 3; P.cspeed = 14; P.flare = 3; P.hem = -16;
      Object.assign(P, { flow: 1.25, sSpeed: 14, sAmp: 4 });
      break;
    }

    case "land": {
      const k = Math.sin(p * Math.PI);
      P.sy = 1 - 0.2 * k; P.sx = 1 + 0.12 * k; P.hipDrop = 5 * k;
      P.fl = [10, 0]; P.bl = [-9, 0];
      P.fa = [21, -33]; P.ba = [-21, -33];
      P.flare = 4 * k; P.eyes = k > 0.4 ? "half" : "open";
      P.shadowW = 1 + 0.3 * k;
      break;
    }

    case "attack": {
      // تجهيز ← ضربة أفقية من الخلف للأمام ← استعادة (متزامنة تماماً مع meleePose)
      const wEnd = 0.28, sEnd = 0.55;
      const wind = seg(p, 0, wEnd), strike = seg(p, wEnd, sEnd), rec = seg(p, sEnd, 1);
      let ang;
      if (p < wEnd) ang = lerp(-0.4, -2.45, easeOut(wind));
      else if (p < sEnd) ang = lerp(-2.45, 0.7, easeIn(strike));
      else ang = lerp(0.7, -0.4, easeInOut(rec));
      meleePose(P, ang, p, T, -2.45, 0.7, { windEnd: wEnd, strikeEnd: sEnd });
      P.rot = lerp(-0.05, 0.22, easeOut(strike)) * (1 - easeInOut(rec));
      P.dx = 4 * easeOut(strike) * (1 - easeInOut(rec));
      P.fl = [lerp(6, 12, easeOut(strike)), 0]; P.bl = [-8, 0];
      P.ba = [-12, -30]; P.trail = 4; P.flare = 2;
      break;
    }

    case "combo1": {
      // ضربة قطرية من أعلى إلى أسفل مع خطوة للأمام
      const wEnd = 0.26, sEnd = 0.52;
      const wind = seg(p, 0, wEnd), strike = seg(p, wEnd, sEnd), rec = seg(p, sEnd, 1);
      let ang;
      if (p < wEnd) ang = lerp(-0.4, -1.75, easeOut(wind));
      else if (p < sEnd) ang = lerp(-1.75, 1.0, easeIn(strike));
      else ang = lerp(1.0, -0.4, easeInOut(rec));
      meleePose(P, ang, p, T, -1.75, 1.0, { windEnd: wEnd, strikeEnd: sEnd });
      P.rot = lerp(0, 0.3, easeOut(strike)) * (1 - easeInOut(rec));
      P.hipDrop = 3 * easeOut(strike) * (1 - rec);
      P.dx = 6 * easeOut(strike) * (1 - easeInOut(rec));
      P.fl = [lerp(6, 15, easeOut(strike)), 0]; P.bl = [-9, 0];
      P.ba = [-14, -34]; P.trail = 5; P.flare = 3;
      break;
    }

    case "combo2": {
      // ضربة صاعدة من الأسفل مع قفزة صغيرة ودوران خفيف
      const wEnd = 0.26, sEnd = 0.54;
      const wind = seg(p, 0, wEnd), strike = seg(p, wEnd, sEnd), rec = seg(p, sEnd, 1);
      let ang;
      if (p < wEnd) ang = lerp(-0.4, 2.3, easeOut(wind));
      else if (p < sEnd) ang = lerp(2.3, -1.05, easeIn(strike));
      else ang = lerp(-1.05, -0.4, easeInOut(rec));
      meleePose(P, ang, p, T, 2.3, -1.05, { windEnd: wEnd, strikeEnd: sEnd });
      P.rot = lerp(-0.12, 0.14, easeOut(strike)) * (1 - easeInOut(rec));
      P.dy = -5 * Math.sin(strike * Math.PI) * (1 - rec);
      P.dx = 5 * easeOut(strike) * (1 - easeInOut(rec));
      P.fl = [10, -Math.sin(strike * Math.PI) * 5]; P.bl = [-7, -Math.sin(strike * Math.PI) * 3];
      P.ba = [-13, -38]; P.trail = 6; P.flare = 6;
      break;
    }

    case "airAttack": {
      // دوران النصل دورة كاملة أثناء الهواء
      const k = easeInOut(seg(p, 0.05, 0.85));
      const ang = -1.0 + k * TAU;
      meleePose(P, ang, p, T, ang - 2.3, ang, { full: true });
      P.rot = 0.12; P.fl = [8, -10]; P.bl = [-5, -8]; P.ba = [-14, -38];
      P.flare = 4; P.hem = -13;
      Object.assign(P, { flow: 0.9, sSpeed: 9, sAmp: 4 });
      break;
    }

    case "block": {
      // وقفة صدّ متماسكة: الكوع للأسفل مدعوم أسفل الساعد، والنصل عمودي قليلاً للأمام خلف الدرع
      const b = Math.sin(t * 2.8);
      P.armOut = 1; P.blade = 1; P.guard = 1;
      P.elbowBend = -1;
      P.fa = [22 + b * 0.4, -41 + b * 0.7];
      P.bladeAng = -1.38 + b * 0.022;
      P.rot = 0.08; P.hipDrop = 2.5; P.dy = b * 0.35;
      P.fl = [11, 0]; P.bl = [-9, 0]; P.eyes = "squint";
      P.camp = 2; P.flare = 2;
      break;
    }

    case "parry": {
      // تبدأ من وقفة الصدّ ← خفض وتجميع ← ردّ سريع للأعلى بامتداد الذراع ولسعة الرسغ ← عودة للوقفة
      const wEnd = 0.2, sEnd = 0.42;
      const wind = seg(p, 0, wEnd), flick = seg(p, wEnd, sEnd), rec = seg(p, sEnd, 1);
      const aGuard = -1.38, aLoad = 0.42, aSnap = -1.85;
      let armAng, R0, wristOffset;
      if (p < wEnd) {
        const w = easeOut(wind);
        armAng = lerp(0.65, 0.95, w);
        R0 = lerp(15, 13.5, w);
        wristOffset = lerp(-0.18, 0.42, w);
      } else if (p < sEnd) {
        const s = easeOut(flick);
        armAng = lerp(0.95, -0.52, easeIn(flick));
        R0 = lerp(13.5, 21.5, s);
        wristOffset = lerp(0.42, -0.34, s);
      } else {
        const r = easeInOut(rec);
        armAng = lerp(-0.52, 0.65, r);
        R0 = lerp(21.5, 15, r);
        wristOffset = lerp(-0.34, -0.18, r);
      }
      const bladeRaw = p < wEnd
        ? lerp(aGuard, aLoad, easeOut(wind))
        : p < sEnd
          ? lerp(aLoad, aSnap, easeIn(flick))
          : lerp(aSnap, aGuard, easeInOut(rec));
      P.armOut = 1;
      P.blade = 1;
      P.elbowBend = p >= wEnd && p < sEnd + 0.12 ? -1 : -1;
      P.fa = [10 + Math.cos(armAng) * R0, -50 + Math.sin(armAng) * R0];
      P.bladeAng = bladeRaw + wristOffset * 0.28;
      P.guard = p < wEnd ? 0.5 : p < sEnd + 0.1 ? 1 : 0.75 * (1 - rec * 0.4);
      P.rot = lerp(0.06, 0.17, easeOut(flick)) * (1 - easeInOut(rec));
      P.dx = 3.5 * easeOut(flick) * (1 - easeInOut(rec));
      P.fl = [11.5, 0]; P.bl = [-9.5, 0]; P.hipDrop = lerp(2.5, 1.5, easeOut(flick)) + 1 * rec;
      P.eyes = p >= wEnd && p < 0.75 ? "wide" : "squint";
      if (p > wEnd + 0.02 && p < 0.72) {
        const inFlick = p < sEnd;
        const tipAng = inFlick ? Math.min(aLoad, P.bladeAng) : aSnap;
        const r = R0 + 6 + T.len;
        if (Math.abs(tipAng - aLoad) > 0.05) {
          P.arc = {
            cx: 10, cy: -50, r, a0: aLoad, a1: tipAng,
            alpha: inFlick ? 0.92 : 0.92 * (1 - seg(p, sEnd, 0.72)),
          };
        }
      }
      break;
    }

    case "dash": {
      P.rot = 0.5; P.sx = 1.2; P.sy = 0.88;
      P.fl = [-11, -14]; P.bl = [-20, -10];
      P.fa = [-12, -44]; P.ba = [-20, -48];
      P.trail = 16; P.camp = 3; P.cspeed = 18;
      Object.assign(P, { flow: 1, sSpeed: 16, sAmp: 4, sLen: 46 });
      break;
    }

    case "wallClimb": {
      const ph = t * 7, s = Math.sin(ph);
      P.rot = 0.07; P.tilt = -0.12; P.dx = 3;
      P.fa = [19, -58 + s * 9]; P.ba = [16, -58 - s * 9];
      P.fl = [13, -12 - s * 6]; P.bl = [12, -9 + s * 6];
      P.camp = 2; P.cspeed = 5; P.trail = -2;
      break;
    }

    case "hurt": {
      const r = 1 - easeOut(seg(p, 0, 0.65));
      P.rot = -0.28 * r; P.dx = -3 * r; P.tilt = -0.22 * r;
      P.sx = 1 - 0.08 * r; P.sy = 1 + 0.05 * r;
      P.fa = mix2([14, -31], [23, -54], r); P.ba = mix2([-14, -31], [-20, -48], r);
      P.eyes = r > 0.15 ? "squint" : "open";
      P.camp = 3; P.flare = 3 * r;
      break;
    }

    case "knockback": {
      P.pivot = -34; P.rot = -0.55 + Math.sin(t * 9) * 0.04;
      P.fl = [17, -13]; P.bl = [11, -9];
      P.fa = [24, -60]; P.ba = [-2, -62];
      P.eyes = "squint"; P.trail = -9; P.hem = -14; P.flare = 3;
      Object.assign(P, { flow: 0.4, sSpeed: 12, sAmp: 4 });
      break;
    }

    case "stagger": {
      const s = Math.sin(t * 5);
      P.rot = s * 0.14; P.dx = Math.sin(t * 2.5) * 4;
      P.tilt = Math.sin(t * 5 + 1) * 0.18; P.hdy = 2; P.eyes = "swirl";
      P.fa = [24, -40 + s * 5]; P.ba = [-24, -40 - s * 5];
      P.fl = [6 + s * 3, -Math.max(0, s) * 3]; P.bl = [-6 + s * 3, -Math.max(0, -s) * 3];
      P.camp = 3; P.cspeed = 5;
      break;
    }

    case "death": {
      // تعتمد على progress (0..1 خلال ~0.9 ثانية). تسقط للخلف ثم تنطفئ العينان.
      const k = easeOut(seg(p, 0, 0.7));
      const bounce = Math.sin(seg(p, 0.55, 1) * Math.PI) * 2 * (1 - seg(p, 0.55, 1));
      P.rot = -1.5 * k; P.dx = 38 * k * k; P.dy = -19 * k * k - bounce;
      P.fl = [10, -4]; P.bl = [4, -2];
      P.fa = [20, -40]; P.ba = [-12, -44];
      P.eyes = p < 0.35 ? "wide" : p < 0.6 ? "half" : "dark";
      P.sy = 1 - 0.08 * seg(p, 0.7, 1);
      P.shadowW = 1 + 1.4 * k; P.hem = -12; P.camp = 0.5;
      Object.assign(P, { flow: 0.1, sSpeed: 2, sAmp: 1 });
      break;
    }

    case "crouch": {
      const b = Math.sin(t * 2) * 0.4;
      P.sy = 0.84; P.hipDrop = 6; P.dy = b; P.rot = 0.14; P.tilt = 0.15; P.eyes = "half";
      P.fl = [11, 0]; P.bl = [-9, 0];
      P.fa = [19, -29]; P.ba = [-15, -31];
      P.flare = 4; P.hem = -9;
      break;
    }

    case "stretch": {
      const k = 0.65 + 0.35 * Math.sin(t * 1.6);
      P.dy = -2; P.sy = 1.04; P.tilt = -0.18; P.eyes = "closed";
      P.fl = [4, -3]; P.bl = [-4, -3];
      P.fa = [20 + k * 3, -64 - k * 6]; P.ba = [-20 - k * 3, -62 - k * 6];
      P.hem = -8;
      break;
    }

    case "faint": {
      P.rot = -1.5; P.dx = 38; P.dy = -19 + Math.sin(t * 1.6) * 0.6;
      P.fl = [10, -4]; P.bl = [4, -2];
      P.fa = [20, -40]; P.ba = [-12, -44];
      P.eyes = "closed"; P.shadowW = 2.4; P.hem = -12; P.camp = 0.6;
      Object.assign(P, { flow: 0.1, sSpeed: 2, sAmp: 1 });
      break;
    }

    case "sleep": {
      const b = Math.sin(t * 1.2);
      P.dy = 10 + b * 0.6; P.hipDrop = 0; P.tilt = 0.45 + b * 0.04; P.hdy = 2; P.eyes = "closed";
      P.fl = [30, -10]; P.bl = [22, -9];
      P.fa = [9, -24]; P.ba = [-4, -26];
      P.hem = -14; P.shadowW = 1.3;
      Object.assign(P, { flow: 0.12, sSpeed: 2, sAmp: 1 });
      break;
    }

    case "sit": {
      const b = Math.sin(t * 1.6);
      P.dy = 10 + b * 0.5;
      P.fl = [30, -10]; P.bl = [22, -9];
      P.fa = [13, -24]; P.ba = [-2, -26];
      P.hem = -14; P.shadowW = 1.3;
      Object.assign(P, { flow: 0.15, sSpeed: 3, sAmp: 1.5 });
      break;
    }

    case "talk": {
      const b = Math.sin(t * 2);
      const env = 0.5 + 0.5 * Math.sin(t * 2.2);
      const beat = Math.abs(Math.sin(t * 4.5));
      P.dy = b * -1.2 + Math.sin(t * 9) * 0.6 * env;
      P.tilt = Math.sin(t * 2.2) * 0.05;
      P.fa = [20, -36 - 9 * beat * env];
      P.ba = [-14, -31];
      break;
    }

    case "interact": {
      const reach = easeOut(seg(p, 0, 0.35)) - easeIn(seg(p, 0.75, 1));
      P.rot = 0.1 * reach;
      P.fa = [31, -46];
      P.armOut = clamp(reach);
      P.sparks = clamp(reach) > 0.5 ? 1 : 0;
      P.eyes = "bright"; P.camp = 2;
      break;
    }

    case "surprise": {
      const hop = Math.sin(clamp(p / 0.35) * Math.PI) * 7;
      P.dy = -hop; P.rot = -0.12; P.eyes = "wide";
      P.fa = [16, -46]; P.ba = [-16, -46];
      P.fl = [6, -hop * 0.6]; P.bl = [-6, -hop * 0.6];
      P.flare = 4; P.camp = 3;
      Object.assign(P, { flow: 0.9, sSpeed: 8, sAmp: 3 });
      break;
    }

    case "shock": {
      P.dx = Math.sin(t * 70) * 1.2; P.dy = Math.cos(t * 83) * 0.8;
      P.eyes = "dot"; P.fa = [24, -44]; P.ba = [-24, -44];
      P.flare = 5; P.camp = 3; P.cspeed = 20;
      Object.assign(P, { flow: 1.1, sSpeed: 18, sAmp: 4 });
      break;
    }

    case "tired": {
      const b = Math.sin(t * 1.5);
      P.rot = 0.2; P.tilt = 0.2; P.hdy = 4; P.dy = 2 + b * 1.6; P.hipDrop = 2; P.eyes = "half";
      P.fa = [12, -20]; P.ba = [-12, -20];
      P.fl = [7, -1]; P.bl = [-6, -1];
      P.camp = 1; Object.assign(P, { flow: 0.1, sSpeed: 2, sAmp: 1 });
      break;
    }

    case "glitch": {
      const b = Math.sin(t * 2);
      P.dy = b * -1.5;
      P.fa = [14, -31]; P.ba = [-14, -31];
      break;
    }

    case "cast": {
      P.orb = true; P.orbPos = [27, -62 + Math.sin(t * 4) * 2]; P.camp = 2; P.cspeed = 8; P.eyes = "bright";
      Object.assign(P, { flow: 0.55, sSpeed: 8, sAmp: 3.5 });
      break;
    }

    default:
      break;
  }
  return P;
}

// وضعية الضرب المطوّرة: متزامنة مع حدود المراحل + بدون قفزة في الرسغ أو ارتداد في قوس الأثر
function meleePose(P, ang, p, T, a0, a1, opts = {}) {
  const { full = false, windEnd = 0.28, strikeEnd = 0.55 } = typeof opts === "boolean" ? { full: opts } : opts;
  const dir = a1 >= a0 ? 1 : -1;

  let R0;
  let wristOffset;
  if (full) {
    R0 = 21;
    wristOffset = 0.22 * dir;
  } else if (p < windEnd) {
    const w = easeOut(seg(p, 0, windEnd));
    R0 = lerp(13, 14, w);
    wristOffset = lerp(0, -0.48 * dir, w);
  } else if (p < strikeEnd) {
    const s = easeOut(seg(p, windEnd, strikeEnd));
    R0 = lerp(14, 22.5, s);
    wristOffset = lerp(-0.48 * dir, 0.32 * dir, s); // انتقال مستمر بدون قفزة
  } else {
    const r = easeInOut(seg(p, strikeEnd, 1));
    R0 = lerp(22.5, 15, r);
    wristOffset = lerp(0.32 * dir, 0, r);
  }

  P.fa = [10 + Math.cos(ang) * R0, -50 + Math.sin(ang) * R0];
  P.bladeAng = ang + wristOffset;
  // كوع طبيعي حسب ارتفاع الذراع واتجاه الضربة
  P.elbowBend = Math.sin(ang) > 0.2 ? -dir : dir;

  P.armOut = easeOut(seg(p, 0, 0.09)) * (1 - easeIn(seg(p, 0.88, 1)));
  P.blade = easeOut(seg(p, 0.02, 0.1)) * (1 - easeIn(seg(p, 0.9, 1)));

  const r = R0 + 7 + T.len;
  if (full) {
    P.arc = { cx: 10, cy: -50, r, a0: P.bladeAng - 2.4, a1: P.bladeAng, alpha: 0.9 * (1 - seg(p, 0.8, 1)) * seg(p, 0.1, 0.25) };
  } else if (p > windEnd && p < 0.88) {
    const inStrike = p < strikeEnd;
    const rawTip = inStrike ? P.bladeAng : a1;
    // منع الهلال من الارتداد خلف زاوية التجهيز a0 في لحظة بداية الضربة
    const tipAng = dir >= 0 ? Math.max(a0, rawTip) : Math.min(a0, rawTip);
    if (Math.abs(tipAng - a0) > 0.04) {
      P.arc = { cx: 10, cy: -50, r, a0, a1: tipAng, alpha: inStrike ? 0.95 : 0.95 * (1 - seg(p, strikeEnd, 0.88)) };
    }
  }
}

// ==========================================================================
// رسم الشخصية
// ==========================================================================
function drawFigure(ctx, P, o) {
  const { t } = o;
  ctx.save();
  ctx.translate(P.dx, P.dy);
  ctx.translate(0, P.pivot);
  ctx.rotate(P.rot);
  ctx.translate(0, -P.pivot);
  ctx.scale(P.sx, P.sy);

  // الذراع مخفية داخل العباءة دائماً، وتظهر فقط حين تكون armOut > 0 (ضرب، صد، باري، تفاعل)
  const arm = P.armOut > 0.01 ? armPose(P) : null;

  if (P.wings > 0.01) drawWings(ctx, t, P.wings, o);
  if (o.back > 0.01) drawSword(ctx, -20, -56, 1.2, o.back, o, t);
  drawScarf(ctx, t, P);
  drawLegs(ctx, P);
  drawCloak(ctx, t, P, o.glow);
  if (P.arc) drawTrail(ctx, P.arc, o);
  if (arm && P.blade > 0.01) drawSword(ctx, arm.hx, arm.hy, P.bladeAng, P.blade, o, t);
  if (arm) drawSleeveArm(ctx, arm, o);
  drawChestRune(ctx, t, o.facing, o.glow);
  if (P.guard) drawGuardField(ctx, t, o, P.guard);
  if (P.orb) drawOrb(ctx, t, P.orbPos, o.glow);
  if (P.sparks && arm) drawSparks(ctx, t, arm);
  drawHood(ctx, t, P, o);
  ctx.restore();
}

// موضع الكوع واليد: تنزلق اليد من داخل العباءة إلى هدفها
function armPose(P) {
  const k = easeOut(clamp(P.armOut));
  const hx = lerp(9, P.fa[0], k);
  const hy = lerp(-40, P.fa[1], k);
  return { ...ik(10, -50, hx, hy, 12, 12, P.elbowBend ?? 1), k };
}

// كُمّ يتسع عند الكتف ويضيق عند المعصم، وفي نهايته قفاز مغلق (يمسك المقبض)
function drawSleeveArm(ctx, a, o) {
  ctx.save();
  ctx.globalAlpha *= clamp(a.k * 2.5);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  ctx.strokeStyle = "#080a22";
  ctx.lineWidth = 9.4;
  ctx.beginPath();
  ctx.moveTo(10, -50); ctx.lineTo(a.ex, a.ey); ctx.lineTo(a.hx, a.hy);
  ctx.stroke();

  ctx.strokeStyle = COL.cloakLight;
  ctx.lineWidth = 7.2;
  ctx.beginPath(); ctx.moveTo(10, -50); ctx.lineTo(a.ex, a.ey); ctx.stroke();
  ctx.lineWidth = 5.6;
  ctx.beginPath(); ctx.moveTo(a.ex, a.ey); ctx.lineTo(a.hx, a.hy); ctx.stroke();

  // سوار متوهج قرب المعصم
  const ang = Math.atan2(a.hy - a.ey, a.hx - a.ex);
  const bx = lerp(a.ex, a.hx, 0.72), by = lerp(a.ey, a.hy, 0.72);
  ctx.save();
  ctx.translate(bx, by);
  ctx.rotate(ang);
  ctx.strokeStyle = o.glow;
  ctx.globalAlpha *= 0.85;
  ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.moveTo(0, -3.4); ctx.lineTo(0, 3.4); ctx.stroke();
  ctx.restore();

  // القفاز
  ctx.fillStyle = COL.hood;
  ctx.beginPath(); ctx.arc(a.hx, a.hy, 3.7, 0, TAU); ctx.fill();
  ctx.strokeStyle = "rgba(94, 231, 255, 0.55)";
  ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.arc(a.hx, a.hy, 3.7, 0, TAU); ctx.stroke();
  ctx.restore();
}

function drawLegs(ctx, P) {
  const hy = -17 + P.hipDrop;
  const legs = [
    { hx: -4.5, foot: P.bl, color: COL.legBack },
    { hx: 4.5, foot: P.fl, color: COL.hood },
  ];
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const L of legs) {
    const e = ik(L.hx, hy, L.foot[0], L.foot[1], 9.5, 9.5, -1);
    ctx.strokeStyle = L.color;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(L.hx, hy);
    ctx.lineTo(e.ex, e.ey);
    ctx.lineTo(e.hx, e.hy);
    ctx.stroke();
    ctx.fillStyle = L.color;
    ctx.beginPath();
    ctx.ellipse(e.hx + 2, e.hy - 0.5, 5, 2.8, 0, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawCloak(ctx, t, P, glow) {
  const w = Math.sin(t * P.cspeed) * P.camp;
  const fl = P.flare, tr = P.trail, hem = P.hem;
  const g = ctx.createLinearGradient(0, -56, 0, -12);
  g.addColorStop(0, COL.cloakLight);
  g.addColorStop(1, COL.cloak);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-12, -54);
  ctx.quadraticCurveTo(-22 - fl * 0.5 - tr * 0.3, -34, -20 + w - fl - tr, hem - 3);
  ctx.lineTo(-10 - tr * 0.8, hem - w * 0.4);
  ctx.lineTo(0 - tr * 0.5, hem - 3 + w * 0.3);
  ctx.lineTo(10 - tr * 0.3, hem + w * 0.4);
  ctx.lineTo(20 - w + fl - tr * 0.6, hem - 3);
  ctx.quadraticCurveTo(22 + fl * 0.5 - tr * 0.3, -34, 12, -54);
  ctx.closePath();
  ctx.fill();

  ctx.save();
  ctx.strokeStyle = glow;
  ctx.globalAlpha = ctx.globalAlpha * 0.28;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();
}

// حرف R على الصدر: لا ينعكس أبداً مهما كان اتجاه الشخصية
function drawChestRune(ctx, t, facing, glow) {
  const pulse = 0.6 + 0.4 * Math.sin(t * 3);
  ctx.save();
  if (facing < 0) ctx.scale(-1, 1);
  ctx.strokeStyle = glow;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const a = ctx.globalAlpha;
  ctx.globalAlpha = a * 0.24 * pulse;
  ctx.lineWidth = 5;
  strokeRPath(ctx);
  ctx.globalAlpha = a * (0.72 + 0.28 * pulse);
  ctx.lineWidth = 2;
  strokeRPath(ctx);
  ctx.restore();
}

function strokeRPath(ctx) {
  ctx.beginPath();
  ctx.moveTo(-3.5, -44);
  ctx.lineTo(-3.5, -28);
  ctx.moveTo(-3.5, -44);
  ctx.lineTo(4.5, -39);
  ctx.lineTo(-3.5, -34);
  ctx.lineTo(5.5, -28);
  ctx.stroke();
}

function drawHood(ctx, t, P, o) {
  ctx.save();
  ctx.translate(P.hdx, P.hdy);
  ctx.translate(0, -52);
  ctx.rotate(P.tilt);
  ctx.translate(0, 52);

  ctx.fillStyle = COL.hood;
  ctx.beginPath();
  ctx.moveTo(-15, -52);
  ctx.quadraticCurveTo(-18, -78, 0, -80);
  ctx.quadraticCurveTo(18, -78, 15, -52);
  ctx.quadraticCurveTo(0, -46, -15, -52);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = "rgba(167, 139, 250, 0.35)";
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // فتحة الوجه
  ctx.fillStyle = COL.void;
  ctx.beginPath();
  ctx.ellipse(3, -62, 9, 9, 0, 0, TAU);
  ctx.fill();

  drawEyes(ctx, t, P.eyes, o);
  ctx.restore();
}

function drawEyes(ctx, t, mode, o) {
  const blink = Math.sin(t * 0.9) > 0.985 ? 0.2 : 1;
  const col = o.hurt ? COL.hurt : o.glow;
  ctx.save();
  ctx.fillStyle = col;
  ctx.strokeStyle = col;
  ctx.lineCap = "round";
  ctx.shadowColor = col;
  ctx.shadowBlur = 7;
  switch (mode) {
    case "wide":
      ctx.beginPath();
      ctx.roundRect(0.6, -65.4, 4.2, 7.4, 2);
      ctx.roundRect(7.6, -65.4, 4.2, 7.4, 2);
      ctx.fill();
      break;
    case "half":
      ctx.beginPath();
      ctx.roundRect(1, -62.4, 3.4, 2.4, 1.1);
      ctx.roundRect(8, -62.4, 3.4, 2.4, 1.1);
      ctx.fill();
      break;
    case "closed":
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0.8, -61.8); ctx.lineTo(4.6, -61.8);
      ctx.moveTo(7.8, -61.8); ctx.lineTo(11.6, -61.8);
      ctx.stroke();
      break;
    case "dot":
      ctx.beginPath();
      ctx.arc(2.6, -61.5, 1.2, 0, TAU);
      ctx.arc(9.6, -61.5, 1.2, 0, TAU);
      ctx.fill();
      break;
    case "squint":
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(0.6, -65); ctx.lineTo(4.4, -62.4); ctx.lineTo(0.6, -59.8);
      ctx.moveTo(11.8, -65); ctx.lineTo(8, -62.4); ctx.lineTo(11.8, -59.8);
      ctx.stroke();
      break;
    case "swirl": {
      ctx.lineWidth = 1.4;
      const a = t * 8;
      ctx.beginPath();
      ctx.arc(2.6, -62, 2.6, a, a + 4.7);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(9.6, -62, 2.6, -a, -a + 4.7);
      ctx.stroke();
      break;
    }
    case "dark":
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#1b2a47";
      ctx.beginPath();
      ctx.roundRect(1, -63, 3.2, 3, 1.2);
      ctx.roundRect(8, -63, 3.2, 3, 1.2);
      ctx.fill();
      break;
    case "bright":
      ctx.globalAlpha = 0.25;
      ctx.beginPath();
      ctx.arc(2.6, -61.5, 5.5, 0, TAU);
      ctx.arc(9.6, -61.5, 5.5, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.roundRect(1, -64.4, 3.4, 5.6, 1.6);
      ctx.roundRect(8, -64.4, 3.4, 5.6, 1.6);
      ctx.fill();
      break;
    default:
      ctx.beginPath();
      ctx.roundRect(1, -64, 3.2, 5 * blink, 1.5);
      ctx.roundRect(8, -64, 3.2, 5 * blink, 1.5);
      ctx.fill();
  }
  ctx.restore();
}

function drawScarf(ctx, t, P) {
  const { flow, sSpeed: speed, sAmp: amp, sLen: len } = P;
  const bx = -9, by = -50;
  const dx = -(0.45 + 0.55 * flow);
  const dy = (1 - flow) * 0.9 + 0.08;
  const dl = Math.hypot(dx, dy);
  const nx = -dy / dl, ny = dx / dl;
  const n = 10;
  const top = [], bottom = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const wave = Math.sin(t * speed - u * 4) * amp * u;
    const cx = bx + (dx / dl) * len * u + nx * wave;
    const cy = by + (dy / dl) * len * u + ny * wave;
    const w = 6.5 * (1 - u) + 1.8;
    top.push([cx + nx * w, cy + ny * w]);
    bottom.push([cx - nx * w, cy - ny * w]);
  }
  ctx.save();
  ctx.fillStyle = COL.scarf;
  ctx.beginPath();
  ctx.moveTo(top[0][0], top[0][1]);
  for (let i = 1; i <= n; i++) ctx.lineTo(top[i][0], top[i][1]);
  for (let i = n; i >= 0; i--) ctx.lineTo(bottom[i][0], bottom[i][1]);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(226, 248, 255, 0.5)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const mx = (top[i][0] + bottom[i][0]) / 2;
    const my = (top[i][1] + bottom[i][1]) / 2;
    if (i === 0) ctx.moveTo(mx, my);
    else ctx.lineTo(mx, my);
  }
  ctx.stroke();
  ctx.restore();
}

// السيف: نصل طويل مستقيم من معدن داكن، نقوش زرقاء متوهجة، حاجز وجوهرة ومقبض.
// نقطة الأصل عند اليد، والنصل يمتد على المحور +x. شكله يتغير مع مرحلة التطور.
function drawSword(ctx, x, y, ang, vis, o, t) {
  const T = tierOf(o.swordLevel);
  const col = o.swordColor;
  const L = T.len, bw = T.w;
  const bx = 7; // بداية النصل
  const pulse = 0.65 + 0.35 * Math.sin(t * 3);

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.globalAlpha *= clamp(vis);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // وهج النصل
  ctx.save();
  ctx.shadowColor = col;
  ctx.shadowBlur = 8 + T.aura * 8;
  ctx.fillStyle = COL.bladeDark;
  bladePath(ctx, bx, L, bw);
  ctx.fill();
  ctx.restore();

  // جسم النصل بتدرّج معدني (الحافة العلوية أفتح)
  const g = ctx.createLinearGradient(0, -bw / 2, 0, bw / 2);
  g.addColorStop(0, COL.bladeEdge);
  g.addColorStop(0.35, COL.bladeMid);
  g.addColorStop(1, COL.bladeDark);
  ctx.fillStyle = g;
  bladePath(ctx, bx, L, bw);
  ctx.fill();
  ctx.strokeStyle = col;
  ctx.globalAlpha *= 0.55;
  ctx.lineWidth = 0.8;
  bladePath(ctx, bx, L, bw);
  ctx.stroke();
  ctx.globalAlpha /= 0.55;

  // قناة وسطية داكنة (fuller)
  ctx.strokeStyle = "rgba(3, 5, 18, 0.85)";
  ctx.lineWidth = bw * 0.3;
  ctx.beginPath(); ctx.moveTo(bx + 3, 0); ctx.lineTo(bx + L * 0.86, 0); ctx.stroke();

  // نقوش مضيئة: موجة وهج تمر على النقوش من الحاجز نحو رأس النصل
  ctx.save();
  ctx.strokeStyle = col;
  ctx.shadowColor = col;
  ctx.shadowBlur = 5;
  ctx.lineWidth = 1;
  const gh = bw * 0.3;
  for (let i = 0; i < T.runes; i++) {
    const u = (i + 0.6) / (T.runes + 0.3);
    const gx = bx + 4 + (L * 0.8) * u;
    ctx.globalAlpha = (0.45 + 0.55 * Math.max(0, Math.sin(t * 3.2 - i * 0.9))) * clamp(vis);
    runeGlyph(ctx, gx, gh, i);
  }
  ctx.restore();

  // طاقة متطايرة من النصل في المراحل العليا
  if (T.aura > 0) {
    ctx.fillStyle = col;
    const n = Math.round(T.aura * 6);
    for (let i = 0; i < n; i++) {
      const k = (t * 0.9 + hash(i + 2)) % 1;
      ctx.globalAlpha = Math.sin(k * Math.PI) * 0.8 * clamp(vis);
      ctx.fillRect(bx + 3 + hash(i + 7) * L * 0.9, (hash(i + 5) < 0.5 ? -1 : 1) * (bw * 0.6 + k * 7), 1.6, 1.6);
    }
    ctx.globalAlpha = clamp(vis);
  }

  // المقبض (ملفوف) والجوهرة والحاجز
  ctx.fillStyle = "#0a0d24";
  ctx.beginPath(); ctx.roundRect(-8, -1.7, 12.5, 3.4, 1.2); ctx.fill();
  ctx.strokeStyle = col;
  ctx.globalAlpha *= 0.45;
  ctx.lineWidth = 0.7;
  for (let gx = -6; gx <= 2; gx += 3) { ctx.beginPath(); ctx.moveTo(gx, -1.7); ctx.lineTo(gx + 1.4, 1.7); ctx.stroke(); }
  ctx.globalAlpha /= 0.45;

  drawGuard(ctx, T, col, pulse);
  drawPommel(ctx, T, col, t, pulse);
  ctx.restore();
}

function bladePath(ctx, bx, L, bw) {
  ctx.beginPath();
  ctx.moveTo(bx, -bw / 2);
  ctx.lineTo(bx + L * 0.84, -bw * 0.46);
  ctx.lineTo(bx + L, 0);
  ctx.lineTo(bx + L * 0.84, bw * 0.46);
  ctx.lineTo(bx, bw / 2);
  ctx.closePath();
}

function runeGlyph(ctx, x, h, kind) {
  ctx.beginPath();
  switch (kind % 4) {
    case 0: ctx.moveTo(x, -h); ctx.lineTo(x, h); ctx.moveTo(x, -h * 0.2); ctx.lineTo(x + h * 0.9, -h); break;
    case 1: ctx.moveTo(x - h * 0.5, -h); ctx.lineTo(x + h * 0.5, 0); ctx.lineTo(x - h * 0.5, h); break;
    case 2: ctx.moveTo(x - h * 0.6, -h); ctx.lineTo(x + h * 0.6, -h); ctx.lineTo(x - h * 0.6, h); ctx.lineTo(x + h * 0.6, h); break;
    default: ctx.moveTo(x, -h); ctx.lineTo(x + h * 0.8, 0); ctx.lineTo(x, h); ctx.moveTo(x - h * 0.7, 0); ctx.lineTo(x + h * 0.2, 0); break;
  }
  ctx.stroke();
}

// الحاجز: يتعقّد ويكبر مع المراحل (قضيب ← قرون هلالية ← قرون مسننة)
function drawGuard(ctx, T, col, pulse) {
  const h = 5 + T.guard * 1.4;
  ctx.fillStyle = "#12183a";
  ctx.strokeStyle = col;
  ctx.lineWidth = 0.9;
  for (const m of [1, -1]) {
    ctx.save();
    ctx.scale(1, m);
    ctx.beginPath();
    ctx.moveTo(4, -1.4);
    if (T.guard === 0) {
      ctx.lineTo(3.6, -h);
      ctx.lineTo(6, -h);
    } else {
      ctx.quadraticCurveTo(3.2, -h * 0.75, 5 + T.guard * 0.45, -h);          // الحافة الخلفية
      ctx.quadraticCurveTo(5.2 + T.guard * 0.3, -h * 0.55, 9 + T.guard * 0.5, -h * 0.5); // طرف القرن نحو النصل
      if (T.guard >= 3) ctx.lineTo(7.4, -h * 0.34); // سنّ إضافي
    }
    ctx.lineTo(6.8, -1.4);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha *= 0.8;
    ctx.stroke();
    ctx.globalAlpha /= 0.8;
    ctx.restore();
  }
  if (T.gem > 0) { // جوهرة وسط الحاجز
    ctx.save();
    ctx.shadowColor = col;
    ctx.shadowBlur = 6;
    ctx.fillStyle = col;
    ctx.globalAlpha *= 0.65 + 0.35 * pulse;
    ctx.beginPath(); ctx.arc(5.4, 0, 1.2 + T.gem * 0.5, 0, TAU); ctx.fill();
    ctx.restore();
  }
}

// الرأس: كرة داكنة في البداية، ثم بلّورة متوهجة، ثم بلّورة بأشواك طاقة في المرحلة الأخيرة
function drawPommel(ctx, T, col, t, pulse) {
  if (T.gem === 0) {
    ctx.fillStyle = "#12183a";
    ctx.beginPath(); ctx.arc(-10.5, 0, 2.6, 0, TAU); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 0.7; ctx.globalAlpha *= 0.6; ctx.stroke(); ctx.globalAlpha /= 0.6;
    return;
  }
  const s = 2.6 + T.gem * 0.9;
  ctx.save();
  ctx.translate(-10 - s, 0);
  ctx.shadowColor = col;
  ctx.shadowBlur = 8;
  ctx.fillStyle = col;
  ctx.globalAlpha *= 0.55 + 0.45 * pulse;
  ctx.beginPath();
  ctx.moveTo(s, 0); ctx.lineTo(0, -s * 0.85); ctx.lineTo(-s, 0); ctx.lineTo(0, s * 0.85);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#eafcff";
  ctx.fillRect(-0.8, -0.8, 1.6, 1.6);
  if (T.gem >= 3) { // أشواك طاقة تتحرك
    ctx.strokeStyle = col;
    ctx.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      const a = Math.PI + (i - 2) * 0.55 + Math.sin(t * 5 + i) * 0.12;
      const l = 5 + 3 * Math.sin(t * 7 + i * 2);
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * s * 0.9, Math.sin(a) * s * 0.9);
      ctx.lineTo(Math.cos(a) * (s + l), Math.sin(a) * (s + l));
      ctx.stroke();
    }
  }
  ctx.restore();
}

// حقل الصدّ: درع طاقة متمركز أمام السيف والذراع
function drawGuardField(ctx, t, o, strength = 1) {
  const s = clamp(strength);
  if (s <= 0.01) return;
  ctx.save();
  ctx.strokeStyle = o.swordColor;
  ctx.shadowColor = o.swordColor;
  ctx.shadowBlur = 8;
  ctx.lineCap = "round";
  ctx.lineWidth = 2.4;
  ctx.globalAlpha *= s * (0.5 + 0.2 * Math.sin(t * 6));
  ctx.beginPath(); ctx.arc(10, -45, 30, -0.98, 0.98); ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 1.1;
  ctx.globalAlpha *= 0.65;
  ctx.beginPath(); ctx.arc(10, -45, 35, -0.84, 0.84); ctx.stroke();
  ctx.restore();
}

// أثر السيف: هلال طاقة حاد يزداد سُمكاً نحو رأس النصل، بخط أبيض ساخن على حافته وشرر متناثر
function drawTrail(ctx, a, o) {
  if (a.alpha <= 0.01) return;
  const col = o.trail;
  const n = 20;
  const outer = [], inner = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n; // 0 = ذيل الأثر، 1 = رأس النصل الآن
    const ang = lerp(a.a0, a.a1, u);
    const th = 1 + 11 * Math.pow(u, 1.7);
    outer.push([a.cx + Math.cos(ang) * a.r, a.cy + Math.sin(ang) * a.r]);
    inner.push([a.cx + Math.cos(ang) * (a.r - th), a.cy + Math.sin(ang) * (a.r - th)]);
  }
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // الهلال
  ctx.shadowColor = col;
  ctx.shadowBlur = 12;
  ctx.fillStyle = col;
  ctx.globalAlpha = a.alpha * 0.32;
  ctx.beginPath();
  ctx.moveTo(outer[0][0], outer[0][1]);
  for (let i = 1; i <= n; i++) ctx.lineTo(outer[i][0], outer[i][1]);
  for (let i = n; i >= 0; i--) ctx.lineTo(inner[i][0], inner[i][1]);
  ctx.closePath();
  ctx.fill();

  // حافة الطاقة الحادة
  ctx.globalAlpha = a.alpha * 0.9;
  ctx.strokeStyle = col;
  ctx.lineWidth = 3;
  ctx.beginPath();
  outer.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  outer.slice(4).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();

  // جزيئات متناثرة تبتعد عن الأثر كلما قدم
  ctx.fillStyle = col;
  for (let i = 0; i < 12; i++) {
    const u = 0.1 + hash(i * 3.1 + 1) * 0.88;
    const ang = lerp(a.a0, a.a1, u);
    const age = 1 - u;
    const rr = a.r + 2 + age * (8 + hash(i + 9) * 12);
    const sz = 1.1 + hash(i + 4) * 1.8;
    ctx.globalAlpha = a.alpha * (1 - age * 0.75);
    ctx.fillRect(a.cx + Math.cos(ang) * rr - sz / 2, a.cy + Math.sin(ang) * rr - sz / 2, sz, sz);
  }
  ctx.restore();
}

function drawOrb(ctx, t, pos, glow) {
  const ox = pos[0], oy = pos[1];
  const r = 5 + Math.sin(t * 8);
  ctx.save();
  ctx.fillStyle = COL.cast;
  ctx.globalAlpha = 0.28;
  ctx.beginPath(); ctx.arc(ox, oy, r * 2.2, 0, TAU); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.beginPath(); ctx.arc(ox, oy, r, 0, TAU); ctx.fill();
  ctx.fillStyle = "#e2f8ff";
  for (let i = 0; i < 4; i++) {
    const a = t * 3 + (i * Math.PI) / 2;
    ctx.fillRect(ox + Math.cos(a) * 14 - 1.5, oy + Math.sin(a) * 14 - 1.5, 3, 3);
  }
  ctx.restore();
}

function drawSparks(ctx, t, arm) {
  ctx.save();
  ctx.fillStyle = COL.spark;
  for (let i = 0; i < 5; i++) {
    const a = t * 4 + (i * TAU) / 5;
    const r = 6 + 3 * Math.sin(t * 6 + i);
    ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 9 + i * 2);
    ctx.fillRect(arm.hx + 3 + Math.cos(a) * r - 1, arm.hy + Math.sin(a) * r - 1, 2.2, 2.2);
  }
  ctx.restore();
}

// أجنحة الكود عند القفزة المزدوجة (أرقام 0 و1 لا تنعكس مع الاتجاه)
// جناحا تنين رقمي: عظمة ذراع بكوع، 4 أصابع تنفرد للخارج، غشاء مقوّس الحافة، وأرقام 0/1 تومض على الغشاء
function drawWings(ctx, t, k, o) {
  const open = clamp(k);
  const flip = o.facing < 0 ? -1 : 1;
  const ANG = [-0.4, 0.15, 0.7, 1.22]; // اتجاه الأصابع (للأسفل موجب)
  const LEN = [30, 33, 28, 21];

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.globalAlpha *= clamp(k * 1.6);

  for (const side of [-1, 1]) {
    const P = (x, y) => [side * x, y];
    const R = P(5, -46);
    const E = P(5 + 15 * open, -46 - 8 * open);
    const W = P(5 + 28 * open, -46 - 26 * open);
    const flap = Math.sin(t * 18 + (side > 0 ? 0 : 1)) * 0.05;
    const tips = ANG.map((a, i) => {
      const aa = a + flap * (i + 1) + (1 - open) * 0.8;
      return [W[0] + side * Math.cos(aa) * LEN[i] * open, W[1] + Math.sin(aa) * LEN[i] * open];
    });

    // الغشاء
    ctx.beginPath();
    ctx.moveTo(R[0], R[1]);
    ctx.lineTo(E[0], E[1]);
    ctx.lineTo(W[0], W[1]);
    ctx.lineTo(tips[0][0], tips[0][1]);
    for (let i = 0; i < 3; i++) {
      const mx = (tips[i][0] + tips[i + 1][0]) / 2, my = (tips[i][1] + tips[i + 1][1]) / 2;
      ctx.quadraticCurveTo(W[0] + (mx - W[0]) * 0.72, W[1] + (my - W[1]) * 0.72, tips[i + 1][0], tips[i + 1][1]);
    }
    ctx.quadraticCurveTo((tips[3][0] + R[0]) / 2 - side * 2, (tips[3][1] + R[1]) / 2 + 2, R[0], R[1]);
    ctx.closePath();
    const g = ctx.createLinearGradient(R[0], R[1], tips[1][0], tips[1][1]);
    g.addColorStop(0, "rgba(40, 150, 225, 0.45)");
    g.addColorStop(1, "rgba(80, 215, 250, 0.16)");
    ctx.fillStyle = g;
    ctx.fill();
    ctx.shadowColor = COL.wing;
    ctx.shadowBlur = 8;
    ctx.strokeStyle = COL.wing;
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // عظمة الذراع والأصابع
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(R[0], R[1]); ctx.lineTo(E[0], E[1]); ctx.lineTo(W[0], W[1]); ctx.stroke();
    ctx.lineWidth = 1.3;
    for (const tip of tips) { ctx.beginPath(); ctx.moveTo(W[0], W[1]); ctx.lineTo(tip[0], tip[1]); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(W[0], W[1]); ctx.lineTo(W[0] + side * 2, W[1] - 6 * open); ctx.stroke(); // مخلب المعصم

    // أرقام 0/1 على الغشاء (لا تنعكس مع الاتجاه)
    if (open > 0.55) {
      ctx.fillStyle = "#e2fdff";
      ctx.font = "6px monospace";
      ctx.textAlign = "center";
      for (let i = 0; i < 3; i++) {
        const mx = (tips[i][0] + tips[i + 1][0]) / 2, my = (tips[i][1] + tips[i + 1][1]) / 2;
        [0.5, 0.78].forEach((f, j) => {
          const bit = (i + j + (side > 0 ? 1 : 0) + Math.floor(t * 6)) % 2 ? "1" : "0";
          ctx.save();
          ctx.translate(lerp(W[0], mx, f), lerp(W[1], my, f) + 2);
          ctx.scale(flip, 1);
          ctx.fillText(bit, 0, 0);
          ctx.restore();
        });
      }
    }
  }
  ctx.restore();
}

// خلل بصري: نسختان مزاحتان + شرائح أفقية تقفز + مربعات بيضاء
function drawGlitch(ctx, P, o) {
  const k = Math.floor(o.t * 14);
  const h1 = hash(k), h2 = hash(k + 11), h3 = hash(k + 23);
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = 0.3;
  ctx.translate(-3 - h1 * 3, 0);
  drawFigure(ctx, P, o);
  ctx.translate(6 + h2 * 6, 0);
  drawFigure(ctx, P, o);
  ctx.restore();

  ctx.save();
  if (hash(k + 7) > 0.9) ctx.globalAlpha = 0.55;
  drawFigure(ctx, P, o);
  ctx.restore();

  for (const [h, off] of [[h1, 7], [h2, -6]]) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(-32, -82 + h * 74, 64, 6 + h3 * 4);
    ctx.clip();
    ctx.translate(off * (0.6 + h3), 0);
    drawFigure(ctx, P, o);
    ctx.restore();
  }
  ctx.fillStyle = "#e9fdff";
  ctx.fillRect(-22 + h2 * 8, -48 + h1 * 30, 9, 2);
  ctx.fillRect(10 + h3 * 8, -20 + h2 * 20, 12, 2);
}

// ==========================================================================
// مؤثرات خارج الجسم (لا تدور ولا تنضغط مع الجسم)
// ==========================================================================
function bang(ctx, x, y, s, col = COL.spark) {
  ctx.save();
  ctx.strokeStyle = col;
  ctx.fillStyle = col;
  ctx.lineCap = "round";
  ctx.lineWidth = 2.4 * s;
  ctx.beginPath();
  ctx.moveTo(x, y - 9 * s);
  ctx.lineTo(x, y - 2.5 * s);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y + 1.6 * s, 1.5 * s, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function star4(ctx, cx, cy, r) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const rr = i % 2 ? r * 0.38 : r;
    const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr;
    i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

function drawWorldFx(ctx, state, P, o) {
  const { t, p } = o;
  const top = -84 + P.dy;
  ctx.save();
  switch (state) {
    case "land": {
      const k = easeOut(p);
      ctx.fillStyle = "#9fb3d9";
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          ctx.globalAlpha = (1 - k) * 0.5 * seg(p, 0, 0.12);
          ctx.beginPath();
          ctx.arc(side * (8 + k * (14 + i * 7)), -2 - i * k * 3, 1.8 + k * 3.2, 0, TAU);
          ctx.fill();
        }
      }
      break;
    }
    case "dash": {
      ctx.strokeStyle = "#7cecff";
      ctx.lineWidth = 1.6;
      ctx.lineCap = "round";
      for (let i = 0; i < 3; i++) {
        ctx.globalAlpha = 0.5 - i * 0.12;
        const yy = -22 - i * 16, x0 = -40 - ((t * 140 + i * 17) % 18);
        ctx.beginPath(); ctx.moveTo(x0, yy); ctx.lineTo(x0 - 18 - i * 4, yy); ctx.stroke();
      }
      break;
    }
    case "doubleJump": {
      // انتشار أصفار وآحاد حول الجناحين بعد الاندفاع
      if (p < 0.2) break;
      ctx.fillStyle = "#b9faff";
      ctx.font = "7px monospace";
      ctx.textAlign = "center";
      const flip = o.facing < 0 ? -1 : 1;
      for (let i = 0; i < 24; i++) {
        const born = 0.2 + hash(i * 1.7) * 0.42;
        const k = seg(p, born, born + 0.5);
        if (k <= 0 || k >= 1) continue;
        const side = i % 2 ? 1 : -1;
        const x = side * (10 + hash(i + 3) * 20) + side * k * (10 + hash(i + 11) * 22);
        const y = -50 - hash(i + 7) * 20 - k * (12 + hash(i + 13) * 28) + k * k * 14;
        ctx.globalAlpha = Math.sin(k * Math.PI) * 0.95;
        ctx.save();
        ctx.translate(x, y + P.dy);
        ctx.scale(flip, 1);
        ctx.fillText((i + Math.floor(k * 9)) % 2 ? "1" : "0", 0, 0);
        ctx.restore();
      }
      break;
    }
    case "parry": {
      // حلقة وشرر عند لحظة الاصطدام
      const k = seg(p, 0.35, 0.78);
      if (k <= 0 || k >= 1) break;
      const cx = 34, cy = -58;
      ctx.strokeStyle = o.trail;
      ctx.lineCap = "round";
      ctx.globalAlpha = (1 - k) * 0.9;
      ctx.lineWidth = 2 * (1 - k) + 0.6;
      ctx.beginPath(); ctx.arc(cx, cy, 4 + k * 20, 0, TAU); ctx.stroke();
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + 0.3;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * (6 + k * 14), cy + Math.sin(a) * (6 + k * 14));
        ctx.lineTo(cx + Math.cos(a) * (11 + k * 24), cy + Math.sin(a) * (11 + k * 24));
        ctx.stroke();
      }
      break;
    }
    case "surprise": {
      const k = 0.85 + 0.15 * Math.sin(t * 14);
      bang(ctx, 18, top + 2, 1.3 * k);
      break;
    }
    case "shock": {
      ctx.strokeStyle = "#baf8ff";
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 2; i++) {
        const k = (t * 1.6 + i * 0.5) % 1;
        ctx.globalAlpha = 0.55 * (1 - k);
        ctx.beginPath();
        ctx.arc(0, -42 + P.dy, 32 + k * 26, 0, TAU);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.9;
      ctx.lineCap = "round";
      for (let i = 0; i < 4; i++) {
        const a = -2.6 + i * 0.55 + Math.sin(t * 30 + i) * 0.08;
        const r = 26 + (i % 2) * 4;
        const cx = Math.cos(a) * r, cy = -64 + P.dy + Math.sin(a) * r;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * 4 + 2, cy + Math.sin(a) * 4 - 2);
        ctx.lineTo(cx + Math.cos(a) * 8 - 2, cy + Math.sin(a) * 8 + 1);
        ctx.stroke();
      }
      bang(ctx, 20, top + 4, 1.2);
      break;
    }
    case "stagger": {
      ctx.fillStyle = COL.spark;
      for (let i = 0; i < 3; i++) {
        const a = t * 3 + (i * TAU) / 3;
        ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 6 + i);
        star4(ctx, 3 + Math.cos(a) * 15, top - 2 + Math.sin(a) * 4 + P.dy * 0, 2.6);
      }
      break;
    }
    case "hurt": {
      const k = easeOut(seg(p, 0, 0.5));
      ctx.strokeStyle = COL.hurt;
      ctx.lineWidth = 1.8;
      ctx.lineCap = "round";
      ctx.globalAlpha = 1 - k;
      for (let i = 0; i < 4; i++) {
        const a = -0.9 + i * 0.6;
        ctx.beginPath();
        ctx.moveTo(15 + Math.cos(a) * (5 + k * 4), -40 + Math.sin(a) * (5 + k * 4));
        ctx.lineTo(15 + Math.cos(a) * (12 + k * 10), -40 + Math.sin(a) * (12 + k * 10));
        ctx.stroke();
      }
      break;
    }
    case "knockback": {
      ctx.strokeStyle = "#baf8ff";
      ctx.lineWidth = 1.6;
      ctx.lineCap = "round";
      for (let i = 0; i < 3; i++) {
        ctx.globalAlpha = 0.45 - i * 0.1;
        const yy = -58 + i * 14, x0 = 28 + ((t * 120 + i * 13) % 14);
        ctx.beginPath(); ctx.moveTo(x0, yy); ctx.lineTo(x0 + 16, yy); ctx.stroke();
      }
      break;
    }
    case "tired": {
      const k = (t * 0.7) % 1;
      ctx.fillStyle = "#8fe7ff";
      ctx.globalAlpha = 1 - k * 0.8;
      const dx = 15, dy = -66 + k * 26 + P.dy;
      ctx.beginPath();
      ctx.moveTo(dx, dy - 4);
      ctx.quadraticCurveTo(dx + 3.4, dy, dx, dy + 2.6);
      ctx.quadraticCurveTo(dx - 3.4, dy, dx, dy - 4);
      ctx.fill();
      break;
    }
    case "sleep": {
      ctx.strokeStyle = "#c5d1ea";
      ctx.lineWidth = 1.4;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (let i = 0; i < 3; i++) {
        const k = (t * 0.45 + i / 3) % 1;
        const s = 2.4 + k * 3;
        const zx = 16 + k * 10 + i * 2, zy = -66 - k * 22 + P.dy;
        ctx.globalAlpha = Math.sin(k * Math.PI);
        ctx.beginPath();
        ctx.moveTo(zx - s, zy - s); ctx.lineTo(zx + s, zy - s); ctx.lineTo(zx - s, zy + s); ctx.lineTo(zx + s, zy + s);
        ctx.stroke();
      }
      break;
    }
    case "death": {
      if (p < 0.5) break;
      ctx.fillStyle = "#9bb8ff";
      ctx.font = "7px monospace";
      ctx.textAlign = "center";
      const flip = o.facing < 0 ? -1 : 1;
      for (let i = 0; i < 6; i++) {
        const k = seg(p, 0.5 + i * 0.02, 1);
        const x = -40 + i * 7 + hash(i) * 6, y = -24 - k * 34;
        ctx.globalAlpha = Math.sin(k * Math.PI) * 0.9;
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(flip, 1);
        ctx.fillText(i % 2 ? "1" : "0", 0, 0);
        ctx.restore();
      }
      break;
    }
    default:
      break;
  }
  ctx.restore();
}

/** رسم الرفيق الذهبي ECHO يدور حول RUNE (للقائمة والعالم) */
export function drawEcho(ctx, { x, y, t = 0, state = "idle", scale = 1 }) {
  const isCast = state === "cast";
  const isHurt = state === "hurt";
  const speed = isCast ? 4.4 : 1.9;
  const radius = (isCast ? 36 : 30) * scale;
  const ex = x + Math.cos(t * speed) * radius;
  const ey = y - 34 * scale + Math.sin(t * speed * 1.35) * 9 * scale;

  ctx.save();
  const base = isHurt ? COL.hurt : COL.echo;
  const core = isHurt ? "#fecaca" : COL.echoBright;

  ctx.fillStyle = base;
  ctx.globalAlpha = 0.26;
  ctx.beginPath();
  ctx.arc(ex, ey, 11 * scale, 0, TAU);
  ctx.fill();

  ctx.globalAlpha = 1;
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(ex, ey, 4.5 * scale, 0, TAU);
  ctx.fill();
  ctx.restore();
}