import { Game } from './game.js';
import { UI } from './ui.js';
import './style.css';

const ui = new UI(document.getElementById('ui'));
let game;
try { game = new Game(document.getElementById('c'), ui); }
catch (e) {
  console.error(e);
  const t = document.getElementById('loadtxt');
  if (t) t.textContent = /WebGL/i.test(e && e.message) ? 'This game needs WebGL. Turn on hardware acceleration in your browser, or try another browser.' : 'Failed to start: ' + (e && e.message);
  throw e;
}
ui.setGame(game);
window.game = game;
game.init().then(() => { game.audio.setMusic && null; }).catch(e => {
  console.error(e);
  document.getElementById('loadtxt').textContent = 'Failed to load: ' + e.message;
});
// music starts with the first click anywhere (browsers block audio before that)
const first = () => { game.audio.init(); if (game.state === 'title') { game.audio.setMusic('m_title'); game.audio.setAmb('a_birds'); game.applySettings(); } window.removeEventListener('pointerdown', first); window.removeEventListener('keydown', first); };
window.addEventListener('pointerdown', first); window.addEventListener('keydown', first);
