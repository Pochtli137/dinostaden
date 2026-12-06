// The farm's minigames and the runner that plays one (docs/minispel.md).
//
//   const run = new MinigameRunner({ scene, camera, origin, heading, full, sound, parent, inputEl, bot });
//   await run.start('baka');
//   run.update(dt)          // every frame, until run.finished
//   run.result              // { game, stars, score, passed, time, detail }
//   run.skip()              // the mission bot: done at once with two stars
//   run.cancel()            // away without a result
//
// The runner owns the input (keys, mouse, touch), the screen (kit Hud) and
// the sounds, keeps the camera's state and gives it back when the game is
// over, and shows the stars before it reports done.

import { MiniInput, Hud, Sfx, ICON } from './kit.js';

// the games' files, loaded when first played (a game not written yet is just missing)
const FILES = import.meta.glob(['./*.js', '!./index.js', '!./kit.js', '!./base.js']);
const file = (id) => () => (FILES[`./${id}.js`] ? FILES[`./${id}.js`]() : Promise.reject(new Error('minigame not built yet: ' + id)));

export const GAMES = {
  baka: { load: file('baka'), name: 'Baka kakor', where: 'köket' },
  agg: { load: file('agg'), name: 'Samla ägg', where: 'ladan' },
  mjolka: { load: file('mjolka'), name: 'Mjölka', where: 'ladan' },
  ploja: { load: file('ploja'), name: 'Plöja', where: 'åkern' },
  valla: { load: file('valla'), name: 'Valla får', where: 'hagen' },
  gris: { load: file('gris'), name: 'Fånga grisen', where: 'gården' },
};

export class MinigameRunner {
  constructor(ctx) {
    this.ctx = ctx;
    this.state = 'idle';
    this.result = null;
    this.game = null;
  }

  get finished() { return this.state === 'done'; }

  async start(name) {
    // a game in GAMES, or any file here (the side quests' games, sido/quests/: no list to edit)
    const entry = GAMES[name] || (FILES[`./${name}.js`] ? { load: file(name) } : null);
    if (!entry) throw new Error('minigame missing: ' + name);
    this.name = name;
    this.state = 'loading';
    const ctx = this.ctx;
    const cam = ctx.camera;
    this._cam = { pos: cam.position.clone(), q: cam.quaternion.clone(), fov: cam.fov, near: cam.near, far: cam.far };
    this.input = ctx.input || new MiniInput(ctx.inputEl || window);
    this.hud = ctx.hud || new Hud(ctx.parent || document.body);
    this.hud.input = this.input;
    this.sfx = ctx.sfx || new Sfx(ctx.sound);
    const mod = await entry.load();
    this.game = new mod.default();
    await this.game.start({ ...ctx, hud: this.hud, sfx: this.sfx });
    this.state = 'play';
    if (ctx.log) ctx.log({ type: 'minigame', name: 'start', game: name });
  }

  update(dt) {
    if (this.state !== 'play' && this.state !== 'result') return;
    const inp = this.ctx.bot ? this.game.botInput(this.ctx.bot, dt) : this.input.frame();
    if (this.ctx.bot) this.input.frame();   // drop what the keys did meanwhile
    if (this.state === 'play') {
      this.game.update(dt, inp);
      if (this.game.done) {
        this.state = 'result';
        this.result = this.game.result();
        this.sfx.great();
        this.hud.result(this.result.stars, this.sfx).then(() => this._close());
        if (this.ctx.log) this.ctx.log({ type: 'minigame', name: 'done', ...this.result });
      }
    } else if (this.game.after) this.game.after(dt);   // the set keeps living under the stars
  }

  _close() {
    if (this.state === 'done') return;
    this.result = this.game.end();
    const c = this._cam, cam = this.ctx.camera;
    cam.position.copy(c.pos); cam.quaternion.copy(c.q); cam.fov = c.fov; cam.near = c.near; cam.far = c.far; cam.updateProjectionMatrix();
    if (!this.ctx.hud) this.hud.dispose();
    if (!this.ctx.input) this.input.dispose();
    if (!this.ctx.sfx) this.sfx.dispose();
    this.state = 'done';
  }

  // away without a result (the mission was retried or left)
  cancel() {
    if (this.state === 'done') return;
    if (this.game) { if (!this.game.done) this.game.finish(0, { cancelled: true }); this._close(); }
    this.result = null;
    this.state = 'done';
  }

  skip(stars = 2) {
    if (this.state === 'done') return;
    if (this.game && !this.game.done) this.game.finish(stars / 3 - 0.01, { skipped: true });
    if (this.game) this._close();
    else this.state = 'done';
    this.result = this.result || { game: this.name, stars, score: stars / 3, passed: true, time: 0, detail: { skipped: true } };
  }
}

export { ICON };
