import '@fontsource/jua/latin-400.css';
import '@fontsource-variable/nunito/wght.css';
import './style.css';
import { Audio } from './audio';
import { HEROES } from './data';
import { Game } from './game';
import { Input } from './input';
import { damp } from './math';
import { loadPlush, PlushFigure } from './plush';
import { loadSave } from './save';
import { rgb } from './math';
import { shared } from './shading';
import { Stage } from './stage';
import { holdPageStill } from './steady';
import { applySettings, Ui } from './ui';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const fpsNode = document.getElementById('fps')!;
const save = loadSave();
const audio = new Audio();
const stage = new Stage(canvas);
const input = new Input(canvas, document.getElementById('touch')!);
holdPageStill(document.getElementById('touch')!, document.getElementById('ui')!);
const ui = new Ui(save, audio, stage);
const coarse = matchMedia('(pointer: coarse)').matches;
if (coarse && save.quality === 'auto') stage.setQuality('medium', true);

const game = new Game(stage, audio, input, save, {
  stageStart: (g) => ui.stageStart(g),
  cleared: () => ui.cleared(),
  chooseCard: (cards, title) => ui.chooseCard(cards, title, game),
  shop: (g) => ui.shop(g),
  ended: (g, victory) => ui.ended(g, victory),
  curtain: (closed) => ui.curtain(closed),
  bossIntro: (id) => ui.bossIntro(id),
  ultimate: (g) => ui.ultimate(g),
  caption: (text, big) => ui.caption(text, big),
});
applySettings(save, audio, stage);
if (coarse) game.fx.density = 0.6;

const lineup: PlushFigure[] = [];
const lineupSize: number[] = HEROES.map(() => 1);
let screen: 'title' | 'select' = 'title';
let chosen = 0;
let slide = (HEROES.length - 1) / 2;
let starting = false;

input.onAny = () => audio.unlock();
input.onPause = () => ui.togglePause(game);

function showLineup() {
  game.leaveRun();
  game.world.build(false, 1, 0, true);
  game.world.cheer(1, 0xffffff, 0);
  lineup.forEach((figure) => { figure.root.visible = true; });
  input.enabled = false;
  audio.play('title', 0);
}

async function begin(index: number) {
  if (starting) return;
  starting = true;
  audio.unlock();
  audio.ui('win');
  await game.startRunWith(index, () => {
    shared.uFogRange.value.set(24, 60);
    lineup.forEach((figure) => { figure.root.visible = false; });
    ui.beginRun(game);
    input.enabled = true;
  });
  starting = false;
}

ui.onPlay = (index) => void begin(index);
ui.onRetry = () => void begin(game.heroIndex);
ui.onSelect = (index) => { chosen = index; };
ui.onScreen = (next) => { screen = next; };
ui.onQuit = () => {
  void ui.curtain(true).then(() => {
    showLineup();
    ui.select();
    return ui.curtain(false);
  });
};
document.addEventListener('visibilitychange', () => { if (document.hidden && ui.screen === 'run') ui.pause(game); });

function animateLineup(dt: number, time: number) {
  const middle = (HEROES.length - 1) / 2;
  slide = damp(slide, screen === 'select' ? chosen : middle, 8, dt);
  const portrait = stage.camera.aspect < 1;
  const wide = screen === 'title';
  lineup.forEach((figure, index) => {
    const picked = screen === 'select' && index === chosen;
    const offset = index - slide;
    const spot = figure.root;
    const phase = time * 3 + index * 0.55;
    const hop = Math.abs(Math.sin(phase)) * (picked ? 0.35 : 0.09);
    const targetZ = wide && portrait ? (index % 2 ? 1.6 : -1) : picked ? 2.7 : -Math.cos(offset * 0.22) * 1.5 + (index % 2) * 0.7;
    const paired = wide && portrait;
    spot.position.x = paired ? (Math.floor(index / 2) - 3) * 1.72 + (index % 2 ? 0.43 : -0.43) : offset * 1.78;
    spot.visible = wide || Math.abs(offset) < 6;
    spot.position.z = damp(spot.position.z, targetZ, 9, dt);
    spot.position.y = hop;
    const squeeze = Math.cos(phase * 2) * 0.03;
    const size = (lineupSize[index] = damp(lineupSize[index], picked ? 1.3 : 1, 9, dt));
    spot.scale.set(size * (1 + squeeze), size * (1 - squeeze), size);
    spot.rotation.set(-0.06, 0, Math.sin(phase * 0.5) * 0.05);
    figure.setPose(picked ? 'happy' : 'idle');
    const glow = picked ? 0.9 : 0.08;
    const [r, g, b] = rgb(HEROES[index].color);
    figure.material.own.uAura.value.set(r * glow, g * glow, b * glow);
    game.world.shadow(spot.position.x, spot.position.z, 0.95, hop * 2);
    if (picked) game.fx.holdLight(spot.position.x, 1, spot.position.z + 0.6, 4, HEROES[index].color, 0.7);
  });
  const spanX = (portrait ? 12.8 : 26) / Math.max(0.5, stage.camera.aspect);
  stage.focus.x = damp(stage.focus.x, wide || portrait ? 0 : 2.5, 5, dt);
  stage.focus.y = damp(stage.focus.y, wide ? 1.7 : portrait ? -0.75 : 1.25, 5, dt);
  stage.focus.z = damp(stage.focus.z, wide ? 0 : 1.4, 5, dt);
  stage.distance = damp(stage.distance, wide ? Math.min(44, 5 + spanX * 1.45) : 12, 4, dt);
  shared.uFogRange.value.set(stage.distance + 6, stage.distance + 42);
  stage.pitch = damp(stage.pitch, wide ? 0.2 : 0.24, 4, dt);
  stage.zoom = damp(stage.zoom, portrait ? 0.92 : 1, 4, dt);
  game.fx.update(dt);
  game.world.update(dt, time);
}

let previous = performance.now();
const frames: number[] = [];
let fpsClock = 0;
export const meter = { cpu: 0 };

function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.max(0.0001, (now - previous) / 1000);
  previous = now;
  const start = performance.now();
  const step = Math.min(dt, 0.05);
  if (!game.paused) shared.uTime.value += step;
  if (game.phase === 'title') animateLineup(step, shared.uTime.value);
  game.update(step);
  ui.update(game, dt);
  stage.updateCamera(step, shared.uTime.value);
  if (!game.paused) game.fx.flush();
  stage.render();
  if (!document.hidden) stage.adapt(dt);
  meter.cpu = meter.cpu * 0.95 + (performance.now() - start) * 0.05;
  if (save.showFps) {
    frames.push(dt);
    fpsClock += dt;
    if (fpsClock > 0.4) {
      fpsNode.textContent = `${Math.round(frames.length / fpsClock)} fps  ${meter.cpu.toFixed(1)} ms  ${stage.quality}`;
      frames.length = 0;
      fpsClock = 0;
    }
  }
}

async function boot() {
  const progress = ui.loading();
  let loaded = 0;
  showLineup();
  stage.focus.set(0, 1.7, 0);
  stage.distance = 30;
  stage.pitch = 0.2;
  requestAnimationFrame(frame);
  const arts = await Promise.all(HEROES.map(async (hero) => {
    const art = await loadPlush(hero.id);
    progress((++loaded / HEROES.length) * 0.5);
    return art;
  }));
  await game.prewarm((ratio) => progress(0.5 + ratio * 0.5));
  for (const art of arts) {
    const figure = new PlushFigure(art);
    lineup.push(figure);
    stage.scene.add(figure.root);
  }
  ui.title();
}

Object.assign(window, { hushfall: { game, ui, stage, audio, meter, begin } });
void boot();
