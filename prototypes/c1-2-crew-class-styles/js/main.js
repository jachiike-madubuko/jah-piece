import { startGame } from './game.js';

const canvasHost = document.getElementById('canvas-host');
const hudRoot = document.getElementById('hud');

if (!canvasHost || !hudRoot) {
  console.error('Missing #canvas-host or #hud');
} else {
  startGame({ canvasHost, hudRoot });
  console.info('[C1-2] Prototype ready');
}
