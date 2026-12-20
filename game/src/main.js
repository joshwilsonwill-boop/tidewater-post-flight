// Tidewater Post entry point: game state, the mode machine
// (title, flying, paused, results) and the frame loop.

import { PALETTES, SORTIES, VIEW } from './config.js';
import { buildWorld } from './world.js';
import { dropParcel, newPlane, newSortieState, stepFlight } from './flight.js';
import { renderScene } from './render.js';
import { drawHud, drawPaused, drawResults, drawTitle } from './hud.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
// Crisp on hiDPI screens, same 1280x720 logical frame everywhere.
const dpr = Math.min(window.devicePixelRatio || 1, 2);
canvas.width = VIEW.w * dpr;
canvas.height = VIEW.h * dpr;
ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

const G = {
  mode: 'title',
  sortieIndex: 0,
  world: null,
  plane: null,
  state: null,
  palette: PALETTES.dawn,
  audio: createAudio(),
  muted: false,
  showPlane: true,
  planeScreenX: VIEW.w / 2,
  planeScreenY: 498,
  planeScale: 1,
  shotMode: false,
  cam: null,
  camSmooth: { horizon: null, roll: 0, planeY: 498, scale: 1 },
};

// Fresh world, plane and score for one sortie.
function resetSortie(game, index) {
  game.sortieIndex = index;
  const sortie = SORTIES[index];
  game.world = buildWorld(sortie);
  game.plane = newPlane(sortie);
  game.state = newSortieState(sortie);
  game.palette = PALETTES[sortie.palette];
  game.planeScreenX = VIEW.w / 2;
  game.planeScreenY = 498;
  game.planeScale = 1;
  game.showPlane = true;
}

resetSortie(G, 0);
// Title backdrop: the plane cruises the archipelago on autopilot.
Object.assign(G.plane, { x: -170, y: -780, alt: 208, heading: 0.49, roll: 0.24 });
G.planeScreenX = 902;
G.planeScreenY = 428;
G.planeScale = 0.96;

const input = createInput(canvas);

function startSortie(index) {
  resetSortie(G, index);
  G.mode = 'flying';
  G.audio.unlock();
}

function handleAction(action) {
  if (action === 'gesture') G.audio.unlock();
  if (action === 'mute') {
    G.muted = G.audio.toggleMute();
    return;
  }
  const sortiePick = { sortie1: 0, sortie2: 1, sortie3: 2 }[action];
  if (G.mode === 'title') {
    if (sortiePick !== undefined) {
      const keepPose = { ...G.plane };
      resetSortie(G, sortiePick);
      Object.assign(G.plane, keepPose);
      G.planeScreenX = 902;
      G.planeScreenY = 428;
      G.planeScale = 0.96;
    }
    if (action === 'confirm') startSortie(G.sortieIndex);
    return;
  }
  if (G.mode === 'flying') {
    if (action === 'pause') G.mode = 'paused';
    if (action === 'restart') startSortie(G.sortieIndex);
    if (action === 'drop') dropParcel(G);
    if (sortiePick !== undefined) startSortie(sortiePick);
    return;
  }
  if (G.mode === 'paused') {
    if (action === 'pause' || action === 'confirm') G.mode = 'flying';
    if (action === 'restart') startSortie(G.sortieIndex);
    if (sortiePick !== undefined) startSortie(sortiePick);
    return;
  }
  if (G.mode === 'results') {
    if (action === 'confirm' || action === 'restart') startSortie(G.sortieIndex);
    if (sortiePick !== undefined) startSortie(sortiePick);
  }
}

// Title autopilot: a lazy banked cruise so the backdrop lives.
function stepTitle(dt) {
  G.state.time += dt;
  G.plane.heading += dt * 0.045;
  G.plane.roll = 0.24 + Math.sin(G.state.time * 0.4) * 0.08;
  G.plane.alt = 208 + Math.sin(G.state.time * 0.5) * 9;
  G.plane.x += Math.sin(G.plane.heading) * G.plane.speed * dt;
  G.plane.y += Math.cos(G.plane.heading) * G.plane.speed * dt;
  G.plane.propAngle += dt * 34;
  if (Math.hypot(G.plane.x, G.plane.y - 200) > 1750) {
    Object.assign(G.plane, { x: -170, y: -780, heading: 0.49 });
  }
  for (const cloud of G.world.clouds) cloud.x += cloud.drift * dt;
}

function draw() {
  renderScene(ctx, G);
  if (G.mode === 'title') drawTitle(ctx, G);
  else {
    drawHud(ctx, G);
    if (G.mode === 'paused') drawPaused(ctx, G);
    if (G.mode === 'results') drawResults(ctx, G);
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  for (const action of input.takeActions()) handleAction(action);

  if (G.mode === 'title' || G.mode === 'paused' || G.mode === 'results') {
    // Engine and wind fall silent outside flight, pause included.
    G.audio.update(0, 0, false);
    if (G.mode === 'title') stepTitle(dt);
  } else if (G.mode === 'flying') {
    stepFlight(G, input.flightAsk(), dt);
    for (const cloud of G.world.clouds) cloud.x += cloud.drift * dt;
    // Camera eases toward its targets: no jumps when approach starts,
    // no jitter from raw pitch and roll. Lag is the smoothness.
    const cs = G.camSmooth;
    const k = 1 - Math.exp(-dt * 3.2);
    let targetScale = Math.max(0.9, Math.min(1.04, 0.84 + G.plane.speed / 320));
    const targetY = G.state.phase === 'approach' ? 545 : 498;
    if (G.state.phase === 'approach') targetScale *= 0.92;
    cs.planeY += (targetY - cs.planeY) * k;
    cs.scale += (targetScale - cs.scale) * k;
    G.planeScreenY = cs.planeY;
    G.planeScale = cs.scale;
    G.audio.update(G.plane.throttle, G.plane.speed, true);
    if (G.state.finished) {
      G.mode = 'results';
      G.audio.update(0, 0, false);
    }
  }
  draw();
  requestAnimationFrame(frame);
}

// Screenshot mode: stage, paint one frame synchronously, signal ready.
const params = new URLSearchParams(window.location.search);
const shot = Number(params.get('shot'));
if (shot >= 1 && shot <= 4) {
  applyShot(G, shot, resetSortie);
  if (shot !== 4) {
    G.planeScale = Math.max(0.9, Math.min(1.04, 0.84 + G.plane.speed / 320));
    if (G.state.phase === 'approach') { G.planeScreenY = 545; G.planeScale *= 0.92; }
    G.camSmooth.planeY = G.planeScreenY;
    G.camSmooth.scale = G.planeScale;
  }
  draw();
  window.__shotReady = true;
} else {
  requestAnimationFrame(frame);
}

window.__game = G;
