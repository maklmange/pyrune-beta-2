
export class PlayerAnimation {

    constructor() {
        this.state = "idle";
        this.previousState = "idle";

        this.time = 0;
        this.duration = 0;

        this.locked = false;
        this.speed = 1;
    }

    play(state, duration = 0, options = {}) {

        if (!state) return;

        if (this.locked && !options.force) return;

        if (this.state === state && !options.restart) return;

        this.previousState = this.state;
        this.state = state;

        this.time = 0;
        this.duration = Math.max(0, duration);

        this.locked = Boolean(options.lock);
        this.speed = options.speed ?? 1;
    }

    update(dt) {

        this.time += dt * this.speed;

        if (
            this.locked &&
            this.duration > 0 &&
            this.time >= this.duration
        ) {

            this.locked = false;

            if (this.state !== "death") {
                this.state = "idle";
            }

            this.time = 0;
            this.duration = 0;
        }
    }

    getPose() {

        return {
            state: this.state,
            time: this.time,

            progress: this.duration > 0
                ? Math.min(1, this.time / this.duration)
                : 0
        };
    }

    reset() {

        this.state = "idle";
        this.previousState = "idle";

        this.time = 0;
        this.duration = 0;

        this.locked = false;
        this.speed = 1;
    }
}
