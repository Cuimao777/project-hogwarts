// The single simulation clock. All world animation must use clock.time / clock.dt.
export class Clock {
  constructor() {
    this.time = 0;       // simulation seconds
    this.dt = 0;         // simulation delta this frame (0 when frozen)
    this.realTime = 0;   // wall-clock seconds (camera, UI only)
    this.realDt = 0;
    this.timeScale = 1;
    this.frozen = false;
    this.frame = 0;
    this.fixedStep = 0;  // >0 => deterministic fixed timestep
    this.maxDt = 0.1;
    this._steps = 0;
    this.stepSize = 1 / 60;
    this.onFreeze = null;
  }
  freeze(f = true) { if (this.frozen !== !!f) { this.frozen = !!f; this.onFreeze?.(this.frozen); } }
  toggle() { this.freeze(!this.frozen); return this.frozen; }
  /** Advance n fixed steps while frozen. */
  step(n = 1, dt = this.stepSize) { this._steps += n; this._stepDt = dt; }
  tick(realDt) {
    this.realDt = this.fixedStep || Math.min(realDt, this.maxDt);
    this.realTime += this.realDt;
    if (this._steps > 0) { this._steps--; this.dt = this._stepDt * this.timeScale; }
    else this.dt = this.frozen ? 0 : this.realDt * this.timeScale;
    this.time += this.dt;
    this.frame++;
    return this.dt;
  }
}
