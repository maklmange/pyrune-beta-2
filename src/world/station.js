// رسم المحطة المنسية بثلاث طبقات: خلفية بعيدة، ساحة اللعب، ومقدمة مظلمة.
// لاستبدال طبقة بصورة: أضف في JSON للغرفة  "art": { "back": "rooms/cross/back.png" }
import { VIEW_W, VIEW_H, glow } from "./render.js";
import { assetUrl } from "../core/paths.js";

const cache = new Map();
const images = new Map();

function art(path) {
  if (!path) return null;
  if (!images.has(path)) { const i = new Image(); i.src = assetUrl(path); images.set(path, i); }
  const i = images.get(path);
  return i.complete && i.naturalWidth ? i : null;
}

function rng(s) { return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function gear(c, x, y, r, color) {
  c.strokeStyle = color; c.lineWidth = r * 0.22;
  c.beginPath(); c.arc(x, y, r * 0.75, 0, 7); c.stroke();
  c.lineWidth = r * 0.12;
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * r * 0.75, y + Math.sin(a) * r * 0.75); c.stroke();
    c.fillStyle = color;
    c.fillRect(x + Math.cos(a) * r - 4, y + Math.sin(a) * r - 4, 8, 8);
  }
}

// الخلفية تُرسم مرة واحدة لكل غرفة
function backLayer(room) {
  if (cache.has(room.id)) return cache.get(room.id);
  const r = rng(room.seed || 7);
  const W = Math.ceil(VIEW_W + (room.width - VIEW_W) * 0.4) + 20;
  const H = Math.ceil(VIEW_H + (room.height - VIEW_H) * 0.4) + 20;
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const c = cv.getContext("2d");
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#0b121a"); g.addColorStop(0.6, "#1d3240"); g.addColorStop(1, "#08131b");
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  // أقواس حديدية متتالية تعطي عمقاً
  for (let k = 0; k < 3; k++) {
    const rad = 250 - k * 55;
    c.strokeStyle = `rgba(8,16,24,${0.75 - k * 0.2})`; c.lineWidth = 16 - k * 4;
    for (let x = 160 - k * 40; x < W + 200; x += 420 - k * 60) {
      c.beginPath(); c.arc(x, 250 + k * 15, rad, Math.PI, 0); c.stroke();
      c.lineWidth = 2;
      for (let a = 0; a <= 10; a++) {
        const an = Math.PI + a * Math.PI / 10;
        c.beginPath();
        c.moveTo(x + Math.cos(an) * rad, 250 + k * 15 + Math.sin(an) * rad);
        c.lineTo(x + Math.cos(an) * (rad - 22), 250 + k * 15 + Math.sin(an) * (rad - 22));
        c.stroke();
      }
      c.lineWidth = 16 - k * 4;
      c.fillStyle = c.strokeStyle;
      c.fillRect(x - rad - 6, 250, 12, H); c.fillRect(x + rad - 6, 250, 12, H);
    }
  }
  for (let i = 0; i < W / 170; i++) gear(c, r() * W, 90 + r() * (H - 120), 26 + r() * 44, "rgba(10,19,27,0.85)");
  // جسور بعيدة
  for (let y = 190; y < H; y += 120) {
    const x = r() * W * 0.6, w = 160 + r() * 220;
    c.fillStyle = "#101d28"; c.fillRect(x, y, w, 8);
    for (let p = x; p <= x + w; p += 16) c.fillRect(p, y - 20, 2, 20);
    c.fillRect(x, y - 20, w, 2);
  }
  // جدران قريبة بألواح ومسامير
  for (let x = 0; x < W; x += 300 + r() * 160) {
    const w = 70 + r() * 50;
    c.fillStyle = "#121c25"; c.fillRect(x, 0, w, H);
    c.strokeStyle = "#1f2f3b"; c.lineWidth = 2;
    for (let y = 10; y < H; y += 62) {
      c.strokeRect(x + 6, y, w - 12, 54);
      c.fillStyle = "#31434f";
      for (const [dx, dy] of [[11, 5], [w - 14, 5], [11, 47], [w - 14, 47]]) c.fillRect(x + dx, y + dy, 3, 3);
    }
    c.strokeStyle = "#3a302b"; c.lineWidth = 7;
    c.beginPath(); c.moveTo(x + w, 0); c.lineTo(x + w, 60 + r() * 140); c.lineTo(x + w + 40, 90 + r() * 160); c.stroke();
  }
  cache.set(room.id, cv);
  return cv;
}

export function stationBack(ctx, world, t) {
  const room = world.room, camX = world.cam.x, camY = world.cam.y;
  const img = art(room.art?.back);
  if (img) ctx.drawImage(img, -camX * 0.4, -camY * 0.4);
  else ctx.drawImage(backLayer(room), -camX * 0.4, -camY * 0.4);
  // شعاع ضوء مائل
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const x = 180 - camX * 0.25;
  const g = ctx.createLinearGradient(x, 0, x + 220, 300);
  g.addColorStop(0, "rgba(150,190,200,0.13)"); g.addColorStop(1, "rgba(150,190,200,0)");
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(x - 30, 0); ctx.lineTo(x + 50, 0); ctx.lineTo(x + 320, 360); ctx.lineTo(x + 150, 360); ctx.fill();
  for (let i = 0; i < 30; i++) {
    ctx.fillStyle = `rgba(190,215,220,${0.12 + 0.1 * Math.sin(t + i)})`;
    ctx.fillRect((i * 97 + t * 6) % VIEW_W, (i * 53 + t * 9) % VIEW_H, 1.5, 1.5);
  }
  ctx.restore();
}

function deck(ctx, x, y, w) {
  ctx.fillStyle = "#3b4a52"; ctx.fillRect(x, y, w, 7);
  ctx.fillStyle = "#b28b56"; ctx.fillRect(x, y, w, 2);
  ctx.fillStyle = "#222e36"; ctx.fillRect(x, y + 7, w, 9);
  ctx.fillStyle = "#6b7a80";
  for (let p = x + 8; p < x + w; p += 26) ctx.fillRect(p, y + 10, 3, 3);
  // دعامات مقوسة
  ctx.strokeStyle = "#2b3942"; ctx.lineWidth = 5;
  for (const [sx, dir] of [[x + 6, 1], [x + w - 6, -1]]) {
    ctx.beginPath(); ctx.moveTo(sx, y + 62); ctx.quadraticCurveTo(sx, y + 18, sx + dir * 48, y + 16);
    ctx.moveTo(sx, y + 14); ctx.lineTo(sx, y + 62); ctx.stroke();
  }
  // درابزين
  ctx.fillStyle = "rgba(92,110,120,0.7)";
  for (let p = x + 4; p < x + w; p += 30) ctx.fillRect(p, y - 24, 2, 24);
  ctx.fillRect(x, y - 24, w, 2);
}

const PROMPT = { terminal: 1, generator: 1 };

function item(ctx, world, it, t) {
  const room = world.room, x = it.x - world.cam.x, y = it.y ?? room.groundY;
  if (x < -120 || x > VIEW_W + 120 || (it.gone && world.flag(it.gone))) return;
  const done = it.done && world.flag(it.done);
  switch (it.kind) {
    case "sword": {
      const h = y - 44 + Math.sin(t * 2) * 3;
      ctx.fillStyle = "#2c3941"; ctx.fillRect(x - 22, y - 14, 44, 14);
      glow(ctx, x, h, 60, "#4fb4ff", 0.55);
      ctx.fillStyle = "#1b2556"; ctx.beginPath(); ctx.moveTo(x - 3, h - 16); ctx.lineTo(x + 3, h - 16); ctx.lineTo(x + 2, h + 22); ctx.lineTo(x, h + 30); ctx.lineTo(x - 2, h + 22); ctx.fill();
      ctx.fillStyle = "#4fb4ff"; ctx.fillRect(x - 0.7, h - 12, 1.4, 32); ctx.fillRect(x - 9, h - 18, 18, 3);
      ctx.fillStyle = "#8a7356"; ctx.fillRect(x - 1.5, h - 29, 3, 11);
      ctx.fillStyle = "#bdf2ff"; ctx.fillRect(x - 2.5, h - 33, 5, 5);
      break;
    }
    case "door": {
      if (it.secret) { ctx.fillStyle = "#05090d"; ctx.beginPath(); ctx.moveTo(x - 20, y); ctx.lineTo(x - 16, y - 40); ctx.lineTo(x, y - 52); ctx.lineTo(x + 19, y - 33); ctx.lineTo(x + 17, y); ctx.fill(); break; }
      glow(ctx, x, y - 26, 55, "#d99a4e", 0.3);
      ctx.fillStyle = "#59666c"; ctx.beginPath(); ctx.roundRect(x - 27, y - 70, 54, 70, [26, 26, 0, 0]); ctx.fill();
      ctx.fillStyle = "#14100c"; ctx.beginPath(); ctx.roundRect(x - 20, y - 62, 40, 62, [20, 20, 0, 0]); ctx.fill();
      ctx.strokeStyle = "#8a7356"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.roundRect(x - 23, y - 66, 46, 66, [22, 22, 0, 0]); ctx.stroke();
      ctx.fillStyle = it.need && !world.flag(it.need) ? "#7a3b34" : "#5ee7ff"; ctx.fillRect(x - 3, y - 76, 6, 4);
      break;
    }
    case "greatdoor": {
      ctx.fillStyle = "#4a555c"; ctx.beginPath(); ctx.roundRect(x - 62, y - 130, 124, 130, [62, 62, 0, 0]); ctx.fill();
      ctx.fillStyle = "#1a232a"; ctx.beginPath(); ctx.roundRect(x - 50, y - 118, 100, 118, [50, 50, 0, 0]); ctx.fill();
      ctx.fillStyle = "#4a555c"; ctx.fillRect(x - 2, y - 118, 4, 118);
      for (let i = -1; i <= 1; i++) { ctx.strokeStyle = "#7a5a48"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x + i * 28, y - 66 - (i ? 0 : 24), 9, 0, 7); ctx.stroke(); }
      break;
    }
    case "capsule": {
      ctx.fillStyle = "#4d5b63"; ctx.beginPath(); ctx.roundRect(x - 30, y - 92, 60, 92, 28); ctx.fill();
      ctx.fillStyle = "#0b1319"; ctx.beginPath(); ctx.roundRect(x - 22, y - 84, 44, 74, 20); ctx.fill();
      break;
    }
    case "echopod": {
      const on = world.flag("power_on") && !world.flag("echo_met");
      if (on) glow(ctx, x, y - 46, 90, "#8b6cf0", 0.5 + 0.15 * Math.sin(t * 3));
      ctx.fillStyle = "#4d5b63"; ctx.beginPath(); ctx.roundRect(x - 34, y - 100, 68, 100, 32); ctx.fill();
      ctx.fillStyle = on ? "#1b2f45" : "#0b1319"; ctx.beginPath(); ctx.roundRect(x - 26, y - 92, 52, 82, 24); ctx.fill();
      if (on) { ctx.fillStyle = "#7ff0ff"; ctx.fillRect(x - 8, y - 56, 4, 6); ctx.fillRect(x + 4, y - 56, 4, 6); }
      break;
    }
    case "machine": {
      const k = world.flag("woke") ? Math.sin(t * 3) * 14 : 0;
      ctx.fillStyle = "#2c3941"; ctx.fillRect(x - 26, y - 30, 52, 30);
      gear(ctx, x, y - 46, 18, world.flag("woke") ? "#8a7050" : "#3c4a52");
      ctx.strokeStyle = "#56656d"; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(x + 20, y - 28); ctx.lineTo(x + 44, y - 66 + k); ctx.lineTo(x + 70, y - 46 - k); ctx.stroke();
      break;
    }
    case "sign": {
      ctx.fillStyle = "#3a2f26"; ctx.fillRect(x - 2, y - 36, 4, 36);
      ctx.fillStyle = "#6e5a42"; ctx.fillRect(x - 20, y - 56, 40, 24);
      ctx.fillStyle = "#e9c98d"; for (let i = 0; i < 3; i++) ctx.fillRect(x - 14, y - 51 + i * 6, 28 - i * 5, 2);
      break;
    }
    case "record": {
      glow(ctx, x, y - 14, 30, "#e9c98d", 0.45);
      ctx.fillStyle = "#e9c98d"; ctx.fillRect(x - 6, y - 20 + Math.sin(t * 2) * 3, 12, 14);
      break;
    }
    case "terminal":
    case "generator": {
      const color = done ? "#e9b266" : "#5ee7ff";
      if (it.kind === "generator") {
        ctx.fillStyle = "#303d45"; ctx.beginPath(); ctx.roundRect(x - 56, y - 110, 112, 110, 12); ctx.fill();
        gear(ctx, x - 24, y - 74, 22, done ? "#c59a5d" : "#4a5860");
        gear(ctx, x + 26, y - 82, 16, done ? "#c59a5d" : "#4a5860");
      }
      glow(ctx, x, y - 34, 55, color, 0.35);
      ctx.fillStyle = "#3d4d54"; ctx.fillRect(x - 17, y - 46, 34, 46);
      ctx.fillStyle = color; ctx.fillRect(x - 12, y - 42, 24, 16);
      ctx.fillStyle = "#06222a"; ctx.font = "bold 11px monospace"; ctx.textAlign = "center"; ctx.fillText(done ? "OK" : ">_", x, y - 30);
      break;
    }
  }
}

export function stationMid(ctx, world, t) {
  const room = world.room, camX = world.cam.x, W = room.width;
  const powered = world.flag("power_on");
  for (const l of room.lamps || []) {
    const x = l.x - camX;
    ctx.strokeStyle = "#1a252d"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, l.y - 200); ctx.lineTo(x, l.y); ctx.stroke();
    const lit = powered || (room.id === "region1_start" && world.flag("woke"));
    if (lit) glow(ctx, x, l.y + 8, 75, "#ffb75c", 0.42 + 0.03 * Math.sin(t * 7 + l.x));
    ctx.fillStyle = lit ? "#ffd595" : "#4a4238"; ctx.beginPath(); ctx.roundRect(x - 6, l.y, 12, 17, 5); ctx.fill();
    ctx.fillStyle = "#2a241e"; ctx.fillRect(x - 8, l.y - 3, 16, 4);
  }
  // جدار وحدة الصوت يضيء بعد أول print
  if (room.id === "region1_start" && world.flag("woke")) {
    ctx.strokeStyle = `rgba(94,231,255,${0.55 + 0.2 * Math.sin(t * 2)})`; ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(400 - camX, 250); ctx.lineTo(400 - camX, 190 - i * 22); ctx.lineTo(716 - camX, 190 - i * 22); ctx.stroke(); }
  }
  for (const it of room.interactables) if (it.kind === "greatdoor" || it.kind === "capsule" || it.kind === "generator" || it.kind === "echopod") item(ctx, world, it, t);
  for (const p of room.platforms || []) deck(ctx, p.x - camX, p.y, p.w);
  for (const s of room.stairs || []) {
    const n = Math.round((s.x2 - s.x1) / 16), dx = (s.x2 - s.x1) / n, dy = (s.y2 - s.y1) / n;
    for (let i = 0; i < n; i++) {
      const x = s.x1 + i * dx - camX, y = s.y1 + (i + 0.5) * dy;
      ctx.fillStyle = "#35444c"; ctx.fillRect(x, y, dx + 1, 6);
      ctx.fillStyle = "#b28b56"; ctx.fillRect(x, y, dx + 1, 1.5);
    }
    ctx.strokeStyle = "rgba(92,110,120,0.8)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(s.x1 - camX, s.y1 - 28); ctx.lineTo(s.x2 - camX, s.y2 - 28); ctx.stroke();
  }
  for (const l of room.ladders || []) {
    const x = l.x - camX;
    ctx.fillStyle = "#8a7356";
    ctx.fillRect(x - 9, l.y1 - 16, 3, l.y2 - l.y1 + 16); ctx.fillRect(x + 6, l.y1 - 16, 3, l.y2 - l.y1 + 16);
    for (let y = l.y1 + 6; y < l.y2; y += 12) ctx.fillRect(x - 8, y, 16, 2);
  }
  // أثر الفساد: نادر وصغير
  for (const c of room.corruption || []) {
    const x = c.x - camX;
    glow(ctx, x, c.y, 34, "#a3338a", 0.3);
    ctx.strokeStyle = "#c565ad"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x - 4, c.y - 22); ctx.lineTo(x + 5, c.y - 6); ctx.lineTo(x - 3, c.y + 5); ctx.lineTo(x + 7, c.y + 24); ctx.stroke();
    ctx.fillStyle = "#c565ad";
    for (let i = 0; i < 6; i++) if (Math.sin(t * 7 + i * 5) > 0.3) ctx.fillRect(x + Math.sin(i * 9) * 20, c.y + Math.cos(i * 4) * 22, 3 + (i % 3) * 2, 2);
  }
  // الأرضية (مع الحفر)
  const gy = room.groundY;
  const g = ctx.createLinearGradient(0, gy, 0, gy + 60);
  g.addColorStop(0, "#33424b"); g.addColorStop(1, "#070c11");
  const floors = room.noGround ? room.solids.filter((s) => s.y === gy && !s.gate) : [{ x: -20, w: W + 40 }];
  for (const f of floors) { ctx.fillStyle = g; ctx.fillRect(f.x - camX, gy, f.w, 80); ctx.fillStyle = "#b28b56"; ctx.fillRect(f.x - camX, gy, f.w, 2); }
  ctx.strokeStyle = "#141d24"; ctx.lineWidth = 2;
  for (let x = 0; x < W; x += 46) { if (!floors.some((f) => x - 6 > f.x && x < f.x + f.w)) continue; ctx.beginPath(); ctx.moveTo(x - camX, gy + 3); ctx.lineTo(x - camX - 6, gy + 60); ctx.stroke(); }
  for (const it of room.interactables) if (!["greatdoor", "capsule", "generator", "echopod"].includes(it.kind)) item(ctx, world, it, t);
}

export function stationFront(ctx, world, t) {
  const room = world.room, camX = world.cam.x, camY = world.cam.y;
  const img = art(room.art?.front);
  if (img) { ctx.drawImage(img, -camX, 0); return; }
  const sx = -camX * 1.25, top = camY;
  ctx.strokeStyle = "#04080c"; ctx.fillStyle = "#04080c";
  for (let x = -20; x < room.width * 1.25 + VIEW_W; x += 470) {
    ctx.lineWidth = 16; ctx.beginPath(); ctx.moveTo(x + sx, top); ctx.lineTo(x + sx, top + 42); ctx.lineTo(x + sx + 90, top + 42); ctx.stroke();
    ctx.lineWidth = 3;
    for (let i = 0; i < 2; i++) { ctx.beginPath(); ctx.moveTo(x + sx + 100 + i * 30, top); ctx.quadraticCurveTo(x + sx + 190 + Math.sin(t + i) * 3, top + 110, x + sx + 290 + i * 20, top); ctx.stroke(); }
    ctx.lineWidth = 2.5;
    for (let k = 0; k < 9; k++) { ctx.beginPath(); ctx.ellipse(x + sx + 330, top + 8 + k * 11, k % 2 ? 2 : 5, 8, 0, 0, 7); ctx.stroke(); }
  }
  const v = ctx.createRadialGradient(320, camY + 190, 170, 320, camY + 190, 420);
  v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,0.6)");
  ctx.fillStyle = v; ctx.fillRect(0, camY, VIEW_W, VIEW_H);
}

// إكو: كائن صغير طائر بعباءة، سماوي وبنفسجي، لا يظهر منه إلا العينان
export function drawEchoBeing(ctx, x, y, t, facing) {
  glow(ctx, x, y, 30, "#8b6cf0", 0.55);
  ctx.fillStyle = "#4b3f86";
  ctx.beginPath(); ctx.moveTo(x, y - 13);
  ctx.quadraticCurveTo(x + 12, y - 8, x + 8 - facing * 3, y + 10 + Math.sin(t * 5) * 2);
  ctx.lineTo(x, y + 6);
  ctx.lineTo(x - 8 - facing * 3, y + 10 - Math.sin(t * 5) * 2);
  ctx.quadraticCurveTo(x - 12, y - 8, x, y - 13);
  ctx.fill();
  ctx.fillStyle = "#0b0d1c"; ctx.beginPath(); ctx.ellipse(x + facing, y - 4, 6, 5, 0, 0, 7); ctx.fill();
  ctx.fillStyle = "#7ff0ff"; ctx.fillRect(x + facing - 3.5, y - 6, 2, 3); ctx.fillRect(x + facing + 1.5, y - 6, 2, 3);
}
