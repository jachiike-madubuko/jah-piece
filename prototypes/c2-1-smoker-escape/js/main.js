import { startGame } from './game.js';
const canvasHost = document.getElementById('canvas-host');
const hudRoot = document.getElementById('hud');
if (!canvasHost || !hudRoot) console.error('Missing roots');
else startGame({ canvasHost, hudRoot });
