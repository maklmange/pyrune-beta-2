
export const ECHO_STATES = [
    "idle",
    "float",
    "move",
    "talk",
    "listen",
    "surprise",
    "shock",
    "glitch",
    "faint",
    "sleep"
];

export class Echo {

    constructor(options = {}) {

        this.x = options.x ?? 0;
        this.y = options.y ?? 0;

        this.state = "idle";

        this.time = 0;

        this.alpha = options.alpha ?? 0.88;
        this.scale = options.scale ?? 1;
    }

    play(state) {

        if (!ECHO_STATES.includes(state)) return;

        this.state = state;
        this.time = 0;
    }

    update(dt, target = null) {

        this.time += dt;

        if (target && this.state === "move") {

            this.x += (target.x - this.x) * Math.min(1, dt * 3);

            this.y += (
                target.y - 55 - this.y
            ) * Math.min(1, dt * 3);

        } else {

            this.y += Math.sin(this.time * 2.1) * 0.12;
        }
    }

    draw(ctx, t = this.time) {

        const bob = Math.sin(t * 2.8) * 3;

        const glitch = this.state === "glitch";

        const sleeping = [
            "sleep",
            "faint"
        ].includes(this.state);

        ctx.save();

        ctx.translate(this.x, this.y + bob);
        ctx.scale(this.scale, this.scale);

        ctx.globalAlpha *= this.alpha;

        if (glitch) {

            ctx.save();
            ctx.translate(-4, 0);
            this.drawForm(ctx, t, sleeping);
            ctx.restore();

            ctx.save();
            ctx.translate(4, 0);
            this.drawForm(ctx, t, sleeping);
            ctx.restore();

        } else {

            this.drawForm(ctx, t, sleeping);
        }

        if (["surprise", "shock"].includes(this.state)) {

            ctx.fillStyle = "#e6ffff";
            ctx.font = "bold 12px system-ui";

            ctx.fillText("!", 13, -24);
        }

        if (this.state === "talk") {

            ctx.strokeStyle = "#a5f5ff";

            ctx.beginPath();

            ctx.arc(
                17,
                -17,
                3 + Math.sin(t * 12),
                0,
                Math.PI * 2
            );

            ctx.stroke();
        }

        ctx.restore();
    }

    drawForm(ctx, t, sleeping) {
        const sway = Math.sin(t * 2.2) * 2.2;
        const pulse = 1 + Math.sin(t * 3.1) * 0.025;

        ctx.save();
        ctx.translate(sway, 0);
        ctx.scale(pulse, pulse);

        // هالة مزدوجة: سماوية وبنفسجية، دون تحويل ECHO إلى مصدر هجوم.
        ctx.shadowColor = "#8b7cff";
        ctx.shadowBlur = 22;
        ctx.fillStyle = "rgba(117, 104, 255, .10)";
        ctx.beginPath();
        ctx.ellipse(0, -7, 25, 30, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowColor = "#68eaff";
        ctx.shadowBlur = 15;

        // عباءة صغيرة عائمة بغطاء رأس عميق.
        const robe = ctx.createLinearGradient(-18, -30, 18, 19);
        robe.addColorStop(0, "rgba(115, 105, 210, .78)");
        robe.addColorStop(.48, "rgba(39, 57, 112, .94)");
        robe.addColorStop(1, "rgba(12, 22, 53, .98)");
        ctx.fillStyle = robe;
        ctx.strokeStyle = "rgba(150, 224, 255, .82)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, -34);
        ctx.bezierCurveTo(18, -32, 21, -17, 15, -3);
        ctx.quadraticCurveTo(13, 8, 21, 17);
        ctx.quadraticCurveTo(10, 14, 4, 20);
        ctx.quadraticCurveTo(0, 16, -5, 20);
        ctx.quadraticCurveTo(-12, 14, -21, 17);
        ctx.quadraticCurveTo(-13, 5, -16, -5);
        ctx.bezierCurveTo(-22, -20, -16, -32, 0, -34);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // حافة بنفسجية داخلية توحي بعمق غطاء الرأس.
        ctx.shadowBlur = 0;
        ctx.strokeStyle = "rgba(177, 127, 255, .72)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, -19, 12, Math.PI * .12, Math.PI * .88);
        ctx.stroke();

        // لا فم ولا أنف ولا رموز: عينان مضيئتان فقط.
        if (sleeping) {
            ctx.strokeStyle = "#c9f8ff";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(-8, -14); ctx.lineTo(-3, -12);
            ctx.moveTo(3, -12); ctx.lineTo(8, -14);
            ctx.stroke();
        } else {
            ctx.shadowColor = "#8cefff";
            ctx.shadowBlur = 12;
            ctx.fillStyle = "#d9fbff";
            ctx.beginPath();
            ctx.ellipse(-6, -14, 2.2, 4, -.12, 0, Math.PI * 2);
            ctx.ellipse(6, -14, 2.2, 4, .12, 0, Math.PI * 2);
            ctx.fill();
        }

        // خيطان ضوئيان رفيعان أسفل العباءة؛ زخرفة فقط.
        ctx.shadowBlur = 7;
        ctx.strokeStyle = "rgba(117, 224, 255, .48)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-8, 8); ctx.quadraticCurveTo(-5, 14, -9, 17);
        ctx.moveTo(8, 8); ctx.quadraticCurveTo(5, 14, 9, 17);
        ctx.stroke();
        ctx.restore();
    }
}
