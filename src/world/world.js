import { spawnEntities } from "./enemies.js";
import { stationBack, stationMid, stationFront, drawEchoBeing } from "./station.js";
// ==========================================================================
// World: محرك المنصّات (حركة RUNE، تصادم، كاميرا، تفاعل، انتقال بين الغرف).
// منطق الفصل نفسه (ماذا يحدث عند التفاعل) موجود في src/levels/region1.js
// ==========================================================================

import { input } from "../core/input.js";
import { audio } from "../core/audio.js";
import { getFlag, setFlag, patchSave, loadSave } from "../core/saveManager.js";
import { drawRune } from "../player/rune.js";
import { VIEW_W, VIEW_H, buildVisuals, drawGates, drawDarkness } from "./render.js";

const GRAV = 900;
const PW = 14;
const PH = 36;

function makePlayer() {
  return {
    x: 100, y: 300, vx: 0, vy: 0, onGround: false, facing: 1,
    coyote: 0, jumpBuf: 0, dashT: 0, dashCd: 0, atkT: 0, atkCd: 0, hitDone: false,
    invul: 0, shields: 3, maxShields: 3, heat: 0, overheat: 0, sitting: false, dead: false, castT: 0,
  };
}

export class World {
  constructor(game, chapter) {
    this.game = game;
    this.chapter = chapter;
    this.room = null;
    this.vis = null;
    this.cam = { x: 0, y: 0 };
    this.player = makePlayer();
    this.entities = [];
    this.parts = [];
    this.t = 0;
    this.locked = false; // قفل التحكم أثناء المشاهد
    this.busy = false; // تفاعل جارٍ
    this.transitioning = false;
    this.nearId = null;
    this.shake = { t: 0, m: 0 };
    this.echo = { x: 0, y: 0 };
    this.hitstop = 0;
    this.dark = document.createElement("canvas");
    this.dark.width = VIEW_W;
    this.dark.height = VIEW_H;
    this.darkCtx = this.dark.getContext("2d");
    this.flags = {};
    this.refreshFlags();
  }

  // ---------------- الأعلام (worldFlags) ----------------
  refreshFlags() {
    const s = loadSave();
    this.flags = s ? { ...s.worldFlags } : {};
    if (s) {
      this.player.maxShields = s.maxShields || 3;
      this.player.shields = this.player.maxShields;
    }
  }
  flag(name) { return Boolean(this.flags[name]); }
  setFlag(name, v = true) {
    this.flags[name] = v;
    setFlag(name, v);
  }

  get difficulty() { return this.game.difficulty; }

  // ---------------- تحميل الغرف ----------------
  loadRoom(id, spawnKey = "default") {
    const build = this.chapter.rooms[id];
    if (!build) throw new Error("غرفة غير معروفة: " + id);
    const room = build(this);
    room.id = id;
    room.groundY = room.groundY ?? 300;
    room.height = room.height ?? 360;
    room.solids = (room.solids || []).slice();
    if (!room.noGround) room.solids.unshift({ x: -40, y: room.groundY, w: room.width + 80, h: 80 });
    const ex = room.exits || {};
    if (!ex.left) room.solids.push({ x: -30, y: -200, w: 30, h: room.height + 400 });
    if (!ex.right) room.solids.push({ x: room.width, y: -200, w: 30, h: room.height + 400 });
    this.room = room;
    this.vis = buildVisuals(room);
    this.parts = [];
    this.nearId = null;
    this.entities = spawnEntities(room, this);
    const sp = (room.spawns && (room.spawns[spawnKey] || room.spawns.default)) || { x: 100, y: room.groundY };
    const p = this.player;
    p.x = sp.x; p.y = sp.y ?? room.groundY; p.vx = 0; p.vy = 0;
    p.facing = sp.face ?? 1;
    this.entry = { x: p.x, y: p.y };
    p.parryT = 0; p.blocking = false; p.combo = 0; p.comboT = 0;
    p.sitting = false; p.dashT = 0; p.atkT = 0; p.climb = null; p.airJump = true;
    this.cam.y = Math.max(0, Math.min(room.height - VIEW_H, p.y - 230));
    this.echo.x = p.x - 20; this.echo.y = p.y - 50;
    this.cam.x = Math.max(0, Math.min(room.width - VIEW_W, p.x - VIEW_W / 2));
    this.camLock = null;
    if (room.music) audio.playMusic(room.music);
    patchSave({ currentArea: room.area || room.name, roomLast: id, benchRoom: id, benchSpawn: spawnKey });
    this.game.hud.setRoom(room);
    this.chapter.onEnter && this.chapter.onEnter(id, this);
  }

  async goTo(roomId, spawn) {
    if (this.transitioning) return;
    this.transitioning = true;
    this.locked = true;
    await this.game.fade(1, 260);
    this.loadRoom(roomId, spawn);
    await this.game.fade(0, 320);
    this.locked = false;
    this.transitioning = false;
  }

  saveShields() { patchSave({ maxShields: this.player.maxShields }); }

  // ---------------- أدوات ----------------
  solidActive(s) {
    if (s.off) return false;
    if (s.unlessAll && s.unlessAll.every((f) => this.flag(f))) return false;
    if (s.unless && this.flag(s.unless)) return false;
    if (s.when && !s.when(this)) return false;
    return true;
  }
  addShake(m = 4, t = 0.2) { this.shake.m = Math.max(this.shake.m, m); this.shake.t = Math.max(this.shake.t, t); }
  toast(text, ms = 2600) { this.game.hud.toast(text, ms); }
  spawnParts(x, y, n, color, { speed = 120, life = 0.5, size = 2, up = 0 } = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = speed * (0.3 + Math.random() * 0.7);
      this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - up, life: life * (0.6 + Math.random() * 0.6), max: life, color, size });
    }
  }
  lights() {
    const L = [{ x: this.player.x, y: this.player.y - 22, r: 150 }, { x: this.echo.x, y: this.echo.y, r: this.flag("echo_met") ? 90 : 1 }];
    for (const it of this.room.interactables || []) {
      if (it.kind === "terminal" || it.kind === "generator" || it.kind === "door" || it.kind === "echopod") L.push({ x: it.x, y: (it.y ?? this.room.groundY) - 34, r: 90 });
    }
    return L;
  }

  // ---------------- اللاعب ----------------
  hurtPlayer(dmg = 1, dir = 1) {
    const p = this.player;
    if (p.invul > 0 || p.dead || p.dashT > 0) return false;
    if (p.blocking && p.facing === -dir) {
      const parry = p.blockT < 0.22;
      p.invul = 0.4;
      p.vx = dir * (parry ? 0 : 90);
      if (parry) { p.parryT = 0.35; this.hitstop = 0.1; }
      audio.sfx(parry ? "success" : "land");
      this.spawnParts(p.x + p.facing * 16, p.y - 26, parry ? 14 : 6, "#8fe9ff", { speed: 130, life: 0.3 });
      return parry ? "parry" : false;
    }
    p.shields -= dmg;
    p.invul = 1.3;
    p.vx = dir * 170;
    p.vy = -170;
    p.onGround = false;
    p.atkT = 0;
    audio.sfx("hurt");
    this.addShake(5, 0.25);
    this.hitstop = 0.06;
    this.spawnParts(p.x, p.y - 20, 12, "#ff7b9c", { speed: 140, life: 0.5, size: 2.5 });
    if (p.shields <= 0) { p.dead = true; this.locked = true; this.game.onPlayerDown(); }
    return true;
  }

  heal() {
    const p = this.player;
    p.shields = p.maxShields;
    p.heat = 0;
    p.overheat = 0;
    p.dead = false;
  }

  attackBox() {
    const p = this.player;
    if (p.atkT <= 0.1 || p.atkT > 0.22) return null;
    const w = 50, h = 48;
    return { x: p.facing > 0 ? p.x : p.x - w, y: p.y - 46, w, h };
  }

  // ---------------- التحديث ----------------
  update(dtRaw) {
    let dt = Math.min(dtRaw, 0.033);
    if (this.hitstop > 0) { this.hitstop -= dt; dt *= 0.08; }
    this.t += dt;
    const p = this.player;
    const room = this.room;
    if (!room) return;
    const canControl = !this.locked && !this.busy && !p.dead && !this.transitioning;

    // مؤقتات
    p.coyote -= dt; p.jumpBuf -= dt; p.dashCd -= dt; p.atkCd -= dt; p.atkT -= dt; p.dashT -= dt; p.invul -= dt; p.castT -= dt; p.parryT -= dt; p.comboT -= dt;
    if (p.overheat > 0) { p.overheat -= dt; if (p.overheat <= 0) p.heat = 55; }
    else p.heat = Math.max(0, p.heat - 12 * dt);

    if (canControl) {
      const ax = input.axis;
      const wasBlocking = p.blocking;
      p.blocking = this.flag("has_sword") && input.held.block && p.onGround && p.atkT <= 0 && p.dashT <= 0 && !p.climb && !p.stair;
      p.blockT = p.blocking ? (wasBlocking ? p.blockT + dt : 0) : 9;
      if (p.dashT <= 0) {
        const target = p.blocking ? 0 : ax * 130;
        const acc = (p.onGround ? 1300 : 800) * dt;
        if (p.vx < target) p.vx = Math.min(target, p.vx + acc); else if (p.vx > target) p.vx = Math.max(target, p.vx - acc);
        if (ax) p.facing = ax;
      }
      if (input.pressed("jump")) p.jumpBuf = 0.12;
      if (p.jumpBuf > 0 && p.coyote > 0) { p.vy = -420; p.jumpBuf = 0; p.coyote = 0; p.onGround = false; audio.sfx("jump"); }
      else if (p.jumpBuf > 0 && !p.climb && p.airJump && this.flag("ability_doublejump")) { p.vy = -390; p.jumpBuf = 0; p.airJump = false; audio.sfx("jump"); }
      if (!input.held.jump && p.vy < -160) p.vy = -160;
      if (input.pressed("dash") && p.dashCd <= 0 && p.overheat <= 0) {
        p.dashT = 0.17; p.dashCd = 0.65; p.vx = p.facing * 340; p.vy = 0; p.invul = Math.max(p.invul, 0.2);
        p.heat += 14; audio.sfx("dash");
        this.spawnParts(p.x, p.y - 16, 6, "#5ee7ff", { speed: 60, life: 0.3 });
      }
      if (input.pressed("attack") && this.flag("has_sword") && p.atkCd <= 0 && !p.climb && !p.stair) {
        // ثلاث ضربات متتالية: أفقية ثم قطرية ثم صاعدة
        p.combo = p.comboT > 0 ? (p.combo + 1) % 3 : 0;
        p.comboT = 0.75;
        p.atkState = p.onGround ? ["attack", "combo1", "combo2"][p.combo] : "airAttack";
        p.atkT = 0.3; p.atkCd = 0.32; p.swing = (p.swing || 0) + 1; audio.sfx("attack");
      }
      if (input.pressed("interact")) this.tryInteract();
    } else {
      p.vx *= 0.85;
      if (this.locked && !p.dead) input.clearEdges();
    }
    if (p.heat >= 100 && p.overheat <= 0) { p.overheat = 1.8; p.heat = 100; this.toast("حرارة زائدة! انتظر لتبرد", 1400); audio.sfx("fail"); }

    // فيزياء
    const wasGround = p.onGround;
    if (canControl && this.climbStep(p, dt)) {
      p.coyote = p.stair ? 0.1 : 0;
    } else {
      p.climb = null; p.stair = null;
      if (p.dashT > 0) p.vy = 0; else p.vy = Math.min(520, p.vy + GRAV * dt);
      this.moveX(p, p.vx * dt);
      this.moveY(p, p.vy * dt);
    }
    if (p.onGround) p.airJump = true;
    if (p.onGround) { p.coyote = 0.1; if (!wasGround) { audio.sfx("land"); this.spawnParts(p.x, p.y, 4, "#8492b4", { speed: 50, life: 0.3 }); } }
    this.stepSound(dt, canControl);

    // حدود الغرفة والمخارج
    const ex = room.exits || {};
    const canL = ex.left && (!ex.left.when || ex.left.when(this));
    const canR = ex.right && (!ex.right.when || ex.right.when(this));
    if (p.x < 6 && !canL) p.x = 6;
    if (p.x > room.width - 6 && !canR) p.x = room.width - 6;
    if (!this.transitioning && canControl) {
      if (canL && p.x < 2) this.goTo(ex.left.to, ex.left.spawn || "right");
      else if (canR && p.x > room.width - 2) this.goTo(ex.right.to, ex.right.spawn || "left");
    }
    if (p.y > room.height + 60) { // سقوط في حفرة: عودة إلى المدخل
      p.x = this.entry.x; p.y = this.entry.y; p.vx = 0; p.vy = 0;
      p.invul = 0; p.blocking = false; this.hurtPlayer(1, 0);
      p.vx = 0; p.vy = 0;
    }

    // الأعداء/الكيانات
    for (const e of this.entities) e.update(dt, this);
    this.entities = this.entities.filter((e) => e.alive !== false);

    // التفاعل القريب
    this.nearId = null;
    if (canControl) {
      let best = 1e9;
      for (const it of room.interactables || []) {
        if (it.hidden && it.hidden(this)) continue;
        if (it.when && !it.when(this)) continue;
        if (!it.label || Math.abs(p.y - (it.y ?? room.groundY)) > 30) continue;
        const d = Math.abs(p.x - it.x);
        if (d <= (it.range || 44) && d < best) { best = d; this.nearId = it.id; }
      }
    }
    if (this.chapter.onTick) this.chapter.onTick(this, dt);

    // ECHO
    let tx = p.x - p.facing * 16, ty = p.y - 52 + Math.sin(this.t * 2) * 5;
    // إكو يتقدم ليرشد رون إلى السيف
    const goal = this.flag("echo_met") && !this.flag("has_sword") && this.chapter.swordGuide?.[room.id];
    if (goal) { tx = p.x + Math.max(-110, Math.min(110, goal.x - p.x)); ty = (Math.abs(goal.x - p.x) < 120 ? goal.y : p.y) - 66 + Math.sin(this.t * 4) * 5; }
    this.echo.x += (tx - this.echo.x) * Math.min(1, dt * 4);
    this.echo.y += (ty - this.echo.y) * Math.min(1, dt * 4);

    // كاميرا
    const lock = this.camLock;
    const lo = lock ? lock.min : 0, hi = lock ? lock.max : Math.max(0, room.width - VIEW_W);
    const target = Math.max(lo, Math.min(hi, p.x - VIEW_W / 2 + p.facing * 30));
    this.cam.x += (target - this.cam.x) * Math.min(1, dt * 5);
    const ty2 = Math.max(0, Math.min(room.height - VIEW_H, p.y - 230));
    this.cam.y += (ty2 - this.cam.y) * Math.min(1, dt * 5);

    // جسيمات
    for (const q of this.parts) { q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 200 * dt; q.life -= dt; }
    this.parts = this.parts.filter((q) => q.life > 0);
    if (this.shake.t > 0) this.shake.t -= dt; else this.shake.m = 0;

    this.game.hud.update(p);
  }

  stepSound(dt, canControl) {
    const p = this.player;
    this._stepT = (this._stepT || 0) - dt;
    if (canControl && p.onGround && Math.abs(p.vx) > 40 && this._stepT <= 0) { audio.sfx("step"); this._stepT = 0.28; }
  }

  // ---------------- السلالم والدرج ----------------
  climbStep(p, dt) {
    if (this.stairClimb(p, dt)) return true;
    const up = input.held.up, down = input.held.down;
    const l = (this.room.ladders || []).find((l) => Math.abs(p.x - l.x) < 13 &&
      ((up && p.y > l.y1 + 0.5 && p.y <= l.y2 + 1) || (down && p.y >= l.y1 - 1 && p.y < l.y2 - 0.5) || (p.climb === l && !input.axis)));
    if (!l) return false;
    p.climb = l; p.x = l.x; p.vx = 0; p.vy = 0; p.dashT = 0; p.onGround = false; p.airJump = true;
    p.y += ((down ? 1 : 0) - (up ? 1 : 0)) * 95 * dt;
    if (p.y <= l.y1) { p.y = l.y1; p.climb = null; p.onGround = true; p.jumpBuf = 0; }
    if (p.y >= l.y2) { p.y = l.y2; p.climb = null; p.onGround = true; }
    return true;
  }

  // الدرج: يمر RUNE من أمامه، ولا يصعده إلا بـ W (أو ينزله بـ S)
  stairClimb(p, dt) {
    const stairs = this.room.stairs || [];
    const up = input.held.up, down = input.held.down;
    const yAt = (s, x) => s.y1 + (s.y2 - s.y1) * (Math.max(s.x1, Math.min(s.x2, x)) - s.x1) / (s.x2 - s.x1);
    if (p.vy < 0 || p.dashT > 0) { p.stair = null; return false; } // قفز أو اندفاع = ترك الدرج
    if (!stairs.includes(p.stair)) {
      p.stair = stairs.find((s) => p.x >= s.x1 - 10 && p.x <= s.x2 + 10 && Math.abs(p.y - yAt(s, p.x)) < 14 &&
        ((up && p.y > s.y2 + 1) || (down && p.y < s.y1 - 1)));
      if (!p.stair) return false;
    }
    const s = p.stair;
    const upDir = s.y2 < s.y1 ? 1 : -1;
    const dir = input.axis || (up ? upDir : down ? -upDir : 0);
    p.x = Math.max(s.x1, Math.min(s.x2, p.x + dir * 100 * dt));
    p.y = yAt(s, p.x);
    p.vx = dir * 100; p.vy = 0; p.onGround = true; p.airJump = true;
    if (dir) p.facing = dir;
    if ((p.x === s.x1 && dir < 0) || (p.x === s.x2 && dir > 0)) p.stair = null;
    return true;
  }

  // ---------------- التصادم ----------------
  activeSolids() { return this.room.solids.filter((s) => this.solidActive(s)); }

  moveX(p, dx) {
    p.x += dx;
    for (const s of this.activeSolids()) {
      if (p.x + PW / 2 > s.x && p.x - PW / 2 < s.x + s.w && p.y > s.y + 0.5 && p.y - PH < s.y + s.h) {
        if (dx > 0 || p.vx > 0) p.x = s.x - PW / 2;
        else p.x = s.x + s.w + PW / 2;
        p.vx = 0;
        if (p.dashT > 0) p.dashT = 0;
      }
    }
  }

  moveY(p, dy) {
    const prevBottom = p.y;
    p.y += dy;
    p.onGround = false;
    for (const s of this.activeSolids()) {
      if (p.x + PW / 2 > s.x && p.x - PW / 2 < s.x + s.w && p.y > s.y && p.y - PH < s.y + s.h) {
        if (p.vy >= 0 && prevBottom <= s.y + 1) { p.y = s.y; p.vy = 0; p.onGround = true; }
        else if (p.vy < 0) { p.y = s.y + s.h + PH; p.vy = 0; }
      }
    }
    for (const pl of this.room.platforms || []) {
      if (p.vy >= 0 && p.x + PW / 2 > pl.x && p.x - PW / 2 < pl.x + pl.w && prevBottom <= pl.y + 1 && p.y >= pl.y) {
        p.y = pl.y; p.vy = 0; p.onGround = true;
      }
    }
  }

  // ---------------- التفاعل ----------------
  async tryInteract() {
    if (!this.nearId || this.busy) return;
    const id = this.nearId;
    this.busy = true;
    audio.sfx("confirm");
    try {
      await this.chapter.onInteract(id, this);
    } catch (e) {
      console.error("[interact]", id, e);
    } finally {
      this.busy = false;
      input.clearEdges();
    }
  }

  get nearItem() {
    return this.nearId ? (this.room.interactables || []).find((i) => i.id === this.nearId) : null;
  }

  // ---------------- الرسم ----------------
  draw(ctx) {
    const room = this.room;
    if (!room) return;
    const p = this.player;
    const camX = this.cam.x;
    ctx.save();
    if (this.shake.t > 0) ctx.translate((Math.random() - 0.5) * this.shake.m, (Math.random() - 0.5) * this.shake.m);
    stationBack(ctx, this, this.t);
    const camY = this.cam.y;
    ctx.translate(0, -camY);
    stationMid(ctx, this, this.t);
    drawGates(ctx, { ...room, solids: room.solids.filter((s) => !s.breakable && this.solidActive(s)) }, camX, this.t);
    for (const e of this.entities) e.draw(ctx, this);

    // البطل
    if (!p.dead || this.game.showPlayerWhileDead) {
      let st = "idle", progress;
      if (p.parryT > 0) { st = "parry"; progress = 1 - p.parryT / 0.35; }
      else if (p.atkT > 0) { st = p.atkState; progress = 1 - p.atkT / 0.3; }
      else if (p.castT > 0) { st = "interact"; }
      else if (p.invul > 1.0) st = "hurt";
      else if (p.dashT > 0) st = "dash";
      else if (p.blocking) st = "block";
      else if (p.climb) st = "wallClimb";
      else if (!p.onGround) st = p.vy > 60 ? "fall" : p.airJump ? "jump" : "doubleJump";
      else if (Math.abs(p.vx) > 25) st = "run";
      if (!(p.invul > 0.4 && p.invul < 1.0 && Math.floor(this.t * 20) % 2 === 0)) {
        drawRune(ctx, { x: p.x - camX, y: p.y, scale: 0.5, state: st, progress, t: this.t, facing: p.facing, showShadow: p.onGround, groundY: p.y });
      }
    }
    // ECHO
    if (this.flag("echo_met")) {
    drawEchoBeing(ctx, this.echo.x - camX, this.echo.y, this.t, p.facing);
    }

    for (const q of this.parts) {
      ctx.globalAlpha = Math.max(0, q.life / q.max);
      ctx.fillStyle = q.color;
      ctx.fillRect(q.x - camX - q.size / 2, q.y - q.size / 2, q.size, q.size);
    }
    ctx.globalAlpha = 1;

    stationFront(ctx, this, this.t);
    // الظلام قبل تشغيل المولّد
    if (!this.flag("power_on")) {
      ctx.save(); ctx.translate(0, camY);
      drawDarkness(ctx, this, this.dark, this.darkCtx, room.id === "region1_start" && this.flag("woke") ? 0.25 : 0.62);
      ctx.restore();
    }

    // سؤال/مفتاح التفاعل
    const it = this.nearItem;
    if (it) {
      const x = it.x - camX;
      const y = (it.y ?? room.groundY) - (it.kind === "generator" ? 124 : 104);
      const label = `${this.game.isTouch ? "" : "E · "}${it.label}`;
      ctx.font = "bold 13px 'Cairo', system-ui, sans-serif";
      ctx.direction = "rtl";
      ctx.textAlign = "center";
      const w = ctx.measureText(label).width + 20;
      ctx.fillStyle = "rgba(8,12,32,0.82)";
      ctx.beginPath();
      ctx.roundRect(x - w / 2, y - 14, w, 24, 8);
      ctx.fill();
      ctx.strokeStyle = it.color || "#5ee7ff";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = "#f2f7ff";
      ctx.fillText(label, x, y + 3);
      ctx.direction = "inherit";
    }
    ctx.restore();
  }
}
