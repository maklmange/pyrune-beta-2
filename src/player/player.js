import { PlayerAnimation } from "./player-animation.js";
import { PlayerEffects } from "./player-effects.js";
import { drawRune } from "./rune.js";

export class Player {

    constructor(options = {}) {

        this.x = options.x ?? 160;
        this.y = options.y ?? 260;

        this.vx = 0;
        this.vy = 0;

        this.speed = 190;
        this.jumpForce = 430;
        this.gravity = 1100;

        this.groundY = options.groundY ?? 300;

        this.facing = 1;

        this.health = 5;
        this.maxHealth = 5;

        this.grounded = false;
        this.jumpCount = 0;

        this.isDead = false;

        this.invulnerable = 0;
        this.attackCooldown = 0;

        // Combo chain: attack -> combo1 -> combo2
        this.comboStep = 0;
        this.comboTimer = 0;

        // Input lock while staggering from a hit
        this.stunTime = 0;

        this.floorY = this.groundY;

        this.dashTime = 0;
        this.dashCooldown = 0;

        // Sword development
        this.swordLevel = 1;
        this.swordColor = "#4fb4ff";

        // Fusion development
        this.fusionLevel = 0;
        this.fusionColor = "#74f5d2";

        // Skills
        this.skills = new Set();

        this.animation = new PlayerAnimation();
        this.effects = new PlayerEffects();

        this.pendingCore = null;

        this.keys = {};

        this.onSkillUnlocked =
            options.onSkillUnlocked ?? (() => {});

        this.onDeath =
            options.onDeath ?? (() => {});
    }

    setInput(input = {}) {
        this.keys = { ...this.keys, ...input };
    }

    unlockSkill(id) {

        if (!id || this.skills.has(id)) {
            return false;
        }

        this.skills.add(id);

        this.onSkillUnlocked(id);

        return true;
    }

    jump() {

        if (this.isDead) return false;

        if (this.grounded) {

            this.vy = -this.jumpForce;

            this.grounded = false;
            this.jumpCount = 1;

            this.animation.play("jump", 0, {
                force: true
            });

            return true;
        }

        if (
            this.skills.has("doubleJump") &&
            this.jumpCount < 2
        ) {

            this.vy = -this.jumpForce * 0.88;

            this.jumpCount = 2;

            this.animation.play("doubleJump", 0.45, {
                force: true
            });

            this.effects.burst(
                this.x,
                this.y - 30,
                "#83eaff",
                14,
                95
            );

            return true;
        }

        return false;
    }

    dash(direction = this.facing) {

        if (
            this.isDead ||
            !this.skills.has("dash") ||
            this.dashCooldown > 0
        ) {
            return false;
        }

        this.facing = direction < 0 ? -1 : 1;

        this.dashTime = 0.19;
        this.dashCooldown = 0.65;

        this.vx = this.facing * 560;
        this.vy *= 0.15;

        this.animation.play("dash", 0.2, {
            force: true,
            lock: true
        });

        this.effects.burst(
            this.x,
            this.y - 20,
            "#8defff",
            8,
            70
        );

        return true;
    }

    attack() {

        if (
            this.isDead ||
            this.attackCooldown > 0
        ) {
            return false;
        }

        this.attackCooldown = 0.3;

        let state = "airAttack";

        if (this.grounded) {

            const chain = ["attack", "combo1", "combo2"];

            this.comboStep = this.comboTimer > 0
                ? (this.comboStep + 1) % chain.length
                : 0;

            state = chain[this.comboStep];

            // Window to press attack again and continue the combo
            this.comboTimer = 0.75;

        } else {

            this.comboStep = 0;
        }

        this.animation.play(state, 0.3, {
            force: true,
            lock: true,
            restart: true
        });

        return true;
    }

    takeDamage(amount = 1) {

        if (
            this.isDead ||
            this.invulnerable > 0
        ) {
            return false;
        }

        this.health = Math.max(
            0,
            this.health - amount
        );

        this.invulnerable = 0.8;

        this.vx = -this.facing * 220;
        this.vy = -150;

        this.stunTime = 0.28;

        this.animation.play(
            this.grounded ? "hurt" : "knockback",
            0.34,
            {
                force: true,
                lock: true
            }
        );

        this.effects.burst(
            this.x,
            this.y - 30,
            "#ff8297",
            12,
            100
        );

        if (this.health <= 0) {
            this.die();
        }

        return true;
    }

    die() {

        if (this.isDead) return;

        this.isDead = true;

        this.vx = 0;
        this.vy = 0;

        this.animation.play("death", 0.9, {
            force: true
        });

        this.effects.burst(
            this.x,
            this.y - 25,
            "#9bb8ff",
            24,
            120
        );

        this.onDeath();
    }

    upgradeSword(level = this.swordLevel + 1, color = this.swordColor) {

        this.swordLevel = Math.max(
            1,
            Math.min(6, level)
        );

        this.swordColor = color;
    }

    setFusionLevel(level, color = this.fusionColor) {

        this.fusionLevel = Math.max(0, level);
        this.fusionColor = color;
    }

    fuseCore(core = {}) {

        this.pendingCore = core;

        this.animation.play("interact", 0.5, {
            force: true,
            lock: true
        });

        this.effects.burst(
            this.x,
            this.y - 35,
            core.color ?? "#a8f4ff",
            20,
            80
        );
    }

    finishFusion() {

        if (!this.pendingCore) return;

        if (this.pendingCore.skillId) {
            this.unlockSkill(this.pendingCore.skillId);
        }

        if (Number.isFinite(this.pendingCore.fusionLevel)) {

            this.setFusionLevel(
                this.pendingCore.fusionLevel,
                this.pendingCore.color ?? this.fusionColor
            );
        }

        this.pendingCore = null;
    }

    update(dt, world = {}) {

        const d = Math.min(0.05, Math.max(0, dt));
        this.floorY = world.groundY ?? this.groundY;

        this.effects.update(d);

        this.attackCooldown = Math.max(
            0,
            this.attackCooldown - d
        );

        this.invulnerable = Math.max(
            0,
            this.invulnerable - d
        );

        this.dashCooldown = Math.max(
            0,
            this.dashCooldown - d
        );

        this.comboTimer = Math.max(
            0,
            this.comboTimer - d
        );

        if (this.isDead) {

            // Keep the death animation running and let the body fall to the floor
            this.animation.update(d);

            this.vy += this.gravity * d;
            this.y = Math.min(this.floorY, this.y + this.vy * d);

            if (this.y >= this.floorY) this.vy = 0;

            return;
        }

        this.animation.update(d);

        if (
            !this.animation.locked &&
            this.pendingCore
        ) {
            this.finishFusion();
        }

        const stunned = this.stunTime > 0;

        this.stunTime = Math.max(
            0,
            this.stunTime - d
        );

        const left = !stunned && Boolean(this.keys.left);
        const right = !stunned && Boolean(this.keys.right);

        if (!stunned && this.keys.jumpPressed) this.jump();

        if (!stunned && this.keys.attackPressed) this.attack();

        if (!stunned && this.keys.dashPressed) {
            this.dash(
                left && !right ? -1 :
                right && !left ? 1 :
                this.facing
            );
        }

        if (this.dashTime > 0) {

            this.dashTime = Math.max(
                0,
                this.dashTime - d
            );

            this.x += this.vx * d;

        } else {

            const axis =
                (right ? 1 : 0) -
                (left ? 1 : 0);

            if (axis) {

                this.vx = axis * this.speed;
                this.facing = axis;

            } else {

                this.vx *= Math.pow(0.001, d);
            }

            this.x += this.vx * d;
        }

        // Gravity
        this.vy += this.gravity * d;
        this.y += this.vy * d;

        // Temporary floor collision
        const floor = world.groundY ?? this.groundY;

        if (this.y >= floor) {

            if (!this.grounded && this.vy > 180) {

                this.animation.play("land", 0.18, {
                    force: true,
                    lock: true
                });
            }

            this.y = floor;
            this.vy = 0;

            this.grounded = true;
            this.jumpCount = 0;

        } else {

            this.grounded = false;
        }

        // World boundaries
        this.x = Math.max(
            world.minX ?? 20,
            Math.min(world.maxX ?? 880, this.x)
        );

        if (this.animation.locked) return;

        // Movement animation
        if (!this.grounded) {

            if (this.vy > 60) {
                this.animation.play("fall", 0, { force: true });
            } else if (this.animation.state !== "doubleJump") {
                this.animation.play("jump", 0, { force: true });
            }

        } else if (left || right) {

            this.animation.play("run", 0, { force: true });

        } else {

            this.animation.play("idle", 0, { force: true });
        }
    }

    draw(ctx, t = 0) {
        const pose = this.animation.getPose();

        drawRune(ctx, {

            x: this.x,
            y: this.y,

            scale: 1,

            state: pose.state,
            t,
            progress: pose.progress,
            groundY: this.floorY,

            facing: this.facing,

            swordLevel: this.swordLevel,
            swordColor: this.swordColor,

            fusionLevel: this.fusionLevel,
            fusionColor: this.fusionColor
        });

        this.effects.draw(ctx);
    }
}