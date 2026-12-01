export class ClockInstrument {
  constructor(state, onTick) {
    this.state = state;
    this.onTick = onTick;
    this.timer = null;
  }
  setFrequency(hz) {
    const value = Number(hz);
    if (!Number.isFinite(value) || value < 0.5 || value > 20) throw new Error('Clock frequency must be between 0.5 Hz and 20 Hz.');
    this.state.clock.hz = value;
    if (this.state.clock.running) this.start();
  }
  step() {
    this.state.clock.level = this.state.clock.level ? 0 : 1;
    this.onTick();
  }
  start() {
    this.stop();
    this.state.clock.running = true;
    const interval = Math.max(25, 500 / this.state.clock.hz);
    this.timer = window.setInterval(() => this.step(), interval);
    this.onTick();
  }
  stop() {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    this.state.clock.running = false;
    this.onTick();
  }
  toggle() {
    if (this.state.clock.running) this.stop();
    else this.start();
  }
  dispose() {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    this.state.clock.running = false;
  }
}
