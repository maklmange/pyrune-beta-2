
export class PlayerEffects {

    constructor() {
        this.particles = [];
        this.slashes = [];
    }

    burst(x, y, color = "#8defff", count = 12, power = 90) {

        for (let i = 0; i < count; i++) {

            const angle =
                Math.PI * 2 * i / count +
                Math.random() * 0.25;

            const speed = power * (0.35 + Math.random() * 0.65);

            this.particles.push({

                x,
                y,

                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,

                life: 0.35 + Math.random() * 0.35,
                maxLife: 0.7,

                size: 1.5 + Math.random() * 2.5,
                color
            });
        }
    }

    slash(x, y, color = "#b8f5ff") {

        this.slashes.push({
            x,
            y,
            color,
            life: 0.18,
            maxLife: 0.18
        });

        this.burst(x, y, color, 5, 48);
    }

    update(dt) {

        const d = Math.min(0.05, Math.max(0, dt));

        for (const p of this.particles) {

            p.x += p.vx * d;
            p.y += p.vy * d;

            p.vy += 80 * d;

            p.life -= d;
        }

        this.particles = this.particles.filter(
            p => p.life > 0
        );

        for (const s of this.slashes) {
            s.life -= d;
        }

        this.slashes = this.slashes.filter(
            s => s.life > 0
        );
    }

    draw(ctx) {

        ctx.save();

        for (const p of this.particles) {

            ctx.globalAlpha = Math.max(
                0,
                p.life / p.maxLife
            );

            ctx.fillStyle = p.color;

            ctx.fillRect(
                p.x,
                p.y,
                p.size,
                p.size
            );
        }

        for (const s of this.slashes) {

            const alpha = Math.max(
                0,
                s.life / s.maxLife
            );

            ctx.globalAlpha = alpha;
            ctx.strokeStyle = s.color;
            ctx.lineWidth = 3 * alpha + 0.5;

            ctx.beginPath();

            ctx.arc(
                s.x,
                s.y,
                17 + (1 - alpha) * 25,
                -1.1,
                0.9
            );

            ctx.stroke();
        }

        ctx.restore();
    }

    clear() {
        this.particles.length = 0;
        this.slashes.length = 0;
    }
}
