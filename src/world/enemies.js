// أعداء المحطة: آلات صيانة أفسدها الفساد، ومدافع شرر، وجدران متشققة يكسرها السيف.
import { audio } from "../core/audio.js";
import { glow } from "./render.js";

const hit = (a, x, y, w, h) => a && a.x < x + w && a.x + a.w > x && a.y < y + h && a.y + a.h > y;

function struck(e, w, x, y, bw, bh) {
  if (e.swing === w.player.swing || !hit(w.attackBox(), x, y, bw, bh)) return false;
  e.swing = w.player.swing;
  e.flash = 0.15;
  w.hitstop = 0.05;
  audio.sfx("slam");
  w.spawnParts(x + bw / 2, y + bh / 2, 9, "#e9c98d", { speed: 120, life: 0.35 });
  return true;
}

function bot(d, ground) {
  return {
    x: d.x, y: ground, min: d.min, max: d.max, hp: 3, dir: -1, mode: "walk", t: 0, flash: 0,
    update(dt, w) {
      const p = w.player, dx = p.x - this.x, level = Math.abs(p.y - this.y) < 40;
      this.t -= dt; this.flash -= dt;
      if (this.mode === "walk") {
        this.x += this.dir * 32 * dt;
        if (this.x < this.min) this.dir = 1;
        if (this.x > this.max) this.dir = -1;
        if (level && Math.abs(dx) < 90 && this.t <= 0) { this.mode = "warn"; this.t = 0.55; this.dir = Math.sign(dx) || 1; }
      } else if (this.mode === "warn" && this.t <= 0) { this.mode = "charge"; this.t = 0.4; }
      else if (this.mode === "charge") {
        this.x = Math.max(this.min - 40, Math.min(this.max + 40, this.x + this.dir * 190 * dt));
        if (this.t <= 0) { this.mode = "walk"; this.t = 1; }
      } else if (this.mode === "stun" && this.t <= 0) { this.mode = "walk"; this.t = 0.6; }
      if (struck(this, w, this.x - 14, this.y - 26, 28, 26)) {
        this.hp--; this.mode = "stun"; this.t = 0.3; this.x += p.facing * 12;
        if (this.hp <= 0) { this.alive = false; w.spawnParts(this.x, this.y - 14, 22, "#c565ad", { speed: 150, life: 0.6, size: 3 }); }
      } else if (this.mode !== "stun" && Math.abs(dx) < 20 && p.y > this.y - 24 && p.y - 36 < this.y) {
        if (w.hurtPlayer(1, Math.sign(dx) || 1) === "parry") { this.mode = "stun"; this.t = 1.4; this.x -= this.dir * 16; }
        else if (p.blocking) { this.mode = "stun"; this.t = 0.5; this.x -= this.dir * 16; }
      }
    },
    draw(ctx, w) {
      const x = this.x - w.cam.x, y = this.y, shake = this.mode === "warn" ? Math.sin(this.t * 90) * 2 : 0;
      glow(ctx, x, y - 14, 26, "#a3338a", this.mode === "stun" ? 0.15 : 0.35);
      ctx.fillStyle = this.flash > 0 ? "#fff" : "#46555e";
      ctx.beginPath(); ctx.roundRect(x - 15 + shake, y - 25, 30, 19, 8); ctx.fill();
      ctx.strokeStyle = "#2b363d"; ctx.lineWidth = 3;
      for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(x + i * 9, y - 8); ctx.lineTo(x + i * 13 + Math.sin(this.x * 0.3 + i * 2) * 3, y); ctx.stroke(); }
      ctx.fillStyle = this.mode === "warn" ? "#fff" : "#e064c4"; ctx.fillRect(x + this.dir * 7 - 3 + shake, y - 20, 6, 4);
      ctx.fillStyle = "#c59a5d"; ctx.fillRect(x - 12, y - 28, this.hp * 8, 2);
    }
  };
}

function turret(d, ground) {
  return {
    x: d.x, y: ground, face: d.face, hp: 3, t: 1.6, flash: 0, shots: [],
    update(dt, w) {
      const p = w.player;
      this.t -= dt; this.flash -= dt;
      if (this.t <= 0 && Math.abs(p.x - this.x) < 420) { this.t = 2.4; this.shots.push({ x: this.x + this.face * 16, y: this.y - 24, v: this.face * 150 }); audio.sfx("click"); }
      if (struck(this, w, this.x - 14, this.y - 36, 28, 36) && --this.hp <= 0) this.broken();
      for (const s of this.shots) {
        s.x += s.v * dt;
        if (s.back && Math.abs(s.x - this.x) < 14) { s.dead = true; this.broken(); }
        else if (!s.back && Math.abs(s.x - p.x) < 9 && s.y > p.y - 40 && s.y < p.y) {
          if (w.hurtPlayer(1, Math.sign(s.v)) === "parry") { s.v *= -2; s.back = true; }
          else if (p.dashT <= 0) s.dead = true;
        } else if (Math.abs(s.x - this.x) > 600) s.dead = true;
      }
      this.shots = this.shots.filter((s) => !s.dead);
    },
    broken() {
      this.alive = false;
      audio.sfx("slam");
    },
    draw(ctx, w) {
      const x = this.x - w.cam.x, y = this.y;
      ctx.fillStyle = this.flash > 0 ? "#fff" : "#46555e";
      ctx.fillRect(x - 10, y - 18, 20, 18);
      ctx.beginPath(); ctx.arc(x, y - 24, 12, 0, 7); ctx.fill();
      ctx.fillRect(x + (this.face > 0 ? 6 : -20), y - 27, 14, 6);
      if (this.t < 0.6) glow(ctx, x + this.face * 20, y - 24, 14, "#ff7bd9", 0.9);
      for (const s of this.shots) { glow(ctx, s.x - w.cam.x, s.y, 14, s.back ? "#5ee7ff" : "#ff5ec8", 0.9); ctx.fillStyle = "#fff"; ctx.fillRect(s.x - w.cam.x - 3, s.y - 2, 6, 4); }
    }
  };
}

function wall(d, room, world) {
  const flag = "broke_" + d.key;
  if (world.flag(flag)) return null;
  const solid = { x: d.x, y: d.y, w: 22, h: d.h, gate: true, breakable: true };
  room.solids.push(solid);
  return {
    hp: 3, flash: 0,
    update(dt, w) {
      this.flash -= dt;
      if (struck(this, w, d.x - 4, d.y, 30, d.h) && --this.hp <= 0) {
        solid.off = true; this.alive = false; w.setFlag(flag); w.addShake(6, 0.3);
        w.spawnParts(d.x + 11, d.y + d.h / 2, 30, "#6b737a", { speed: 170, life: 0.7, size: 5 });
      }
    },
    draw(ctx, w) {
      const x = d.x - w.cam.x;
      ctx.fillStyle = this.flash > 0 ? "#dfe8ec" : "#3c4a52"; ctx.fillRect(x, d.y, 22, d.h);
      ctx.strokeStyle = "#0b1014"; ctx.lineWidth = 2;
      for (let i = 0; i < 4 - this.hp + 1; i++) { const y = d.y + 20 + i * 36; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 9, y + 12); ctx.lineTo(x + 6, y + 22); ctx.lineTo(x + 22, y + 34); ctx.stroke(); }
    }
  };
}

export function spawnEntities(room, world) {
  return (room.enemies || []).map((d) =>
    d.type === "bot" ? bot(d, room.groundY) : d.type === "turret" ? turret(d, room.groundY) : wall(d, room, world)).filter(Boolean);
}
