import { mountBoard } from './board.js';
import { levels } from './levels.js';
import { createRun, readReplay } from './replay.js';
import { TICK_MS } from './simulation.js';

const byId = id => document.getElementById(id);
const make = (tag, text, className) => {
  const element = document.createElement(tag);
  element.textContent = text;
  if (className) element.className = className;
  return element;
};
const controls = Object.fromEntries(['pause', 'rewind', 'restart', 'recover', 'load', 'save'].map(id => [id, byId(id)]));

let index, level, run, board, gateViews, paused, lastFrame, elapsed;
const yardButtons = levels.map((yard, i) => {
  const button = make('button', '');
  button.type = 'button';
  button.append(make('span', `0${i + 1} ${yard.name}`, 'yard-long'), make('span', `0${i + 1}`, 'yard-short'));
  button.setAttribute('aria-label', `Yard ${i + 1}: ${yard.name}`);
  button.addEventListener('click', () => openYard(i));
  byId('yards').append(button);
  return button;
});

function notice(text = '') {
  byId('notice').textContent = text;
  byId('notice').hidden = !text;
}

function openYard(i, replay = null) {
  index = i;
  level = levels[i];
  run = createRun(level, replay);
  paused = false;
  elapsed = 0;
  lastFrame = undefined;
  notice();
  yardButtons.forEach((button, n) => button.setAttribute('aria-pressed', n === i));
  byId('yard-number').textContent = `YARD 0${i + 1} / 0${levels.length} · ${level.subtitle.toUpperCase()}`;
  byId('yard-name').textContent = level.name;
  byId('briefing').textContent = level.briefing ?? 'Get each train to its assigned platform.';
  board = mountBoard(level, byId('tracks'), byId('points'), command);
  byId('gates').replaceChildren();
  gateViews = Object.fromEntries(Object.entries(level.entries).map(([id, entry]) => {
    const card = make('div', '', 'gate');
    const top = make('div', '', 'gate-top');
    const signal = make('span', '');
    signal.append(make('i', '', 'signal'));
    const signalText = document.createTextNode('');
    signal.append(signalText);
    top.append(make('span', entry.label), signal);
    const train = make('p', '', 'gate-train');
    const button = make('button', '', 'gate-button');
    const action = make('span', `Depart ${entry.label.split(' ')[0]}`);
    button.type = 'button';
    button.append(action, make('kbd', entry.key.toUpperCase()));
    button.setAttribute('aria-keyshortcuts', entry.key);
    button.addEventListener('click', () => command('depart', id));
    card.append(top, train, button);
    byId('gates').append(card);
    return [id, { card, train, button, signalText }];
  }));
  refresh();
}

function locked() {
  return paused || run.playback || Boolean(run.state.outcome);
}

function command(type, target) {
  if (locked() || (type === 'depart' && gateViews[target].button.getAttribute('aria-disabled') === 'true')) return;
  run.queue(type, target);
}

function coaching(state, ready) {
  const outcome = state.outcome;
  if (outcome?.kind === 'win') return { kind: 'win', title: 'Yard clear', text: 'Every train reached its platform.' };
  if (outcome?.kind === 'collision') {
    const at = Array.isArray(outcome.at) ? 'on the block between switches' : `at ${level.exits[outcome.at]?.label ?? `switch ${outcome.at}`}`;
    return { kind: 'fault', title: `Collision ${at}`, text: `Trains ${outcome.trains.join(' and ')} met. Rewind and stagger departures.` };
  }
  if (outcome?.kind === 'misroute') {
    return { kind: 'fault', title: `Wrong platform for train ${outcome.trains[0]}`, text: `It needed ${level.exits[outcome.goal].label}. Rewind and set the route.` };
  }
  if (outcome?.kind === 'limit') return { kind: 'fault', title: 'Shift ended', text: 'Rewind or restart the yard.' };
  if (run.playback) return run.hasWork()
    ? { title: 'Playing replay', text: 'Recorded commands run on their original ticks.' }
    : { title: 'End of replay', text: 'Take over from here or rewind to try another route.' };
  if (paused) return { title: 'Yard paused', text: 'Resume to keep dispatching.' };
  if (!level.tutorial) return { title: 'Dispatch when ready', text: 'Check the destination on each train’s card before clearing its gate.' };

  const train = state.trains.find(item => item.status !== 'delivered');
  const second = train.id === '02';
  const goal = level.exits[train.goal].label;
  if (train.status === 'moving' && train.to !== 'A') {
    return { title: 'Route set', text: 'Watch the train roll into its platform.' };
  }
  if (level.switches.A.routes.W[state.switches.A] !== train.goal) {
    return { target: 'A', title: second ? 'Now route train 02' : 'Throw switch A', text: `Tap A or press 1 to set the green track toward ${goal}.` };
  }
  if (train.status === 'waiting' && ready.has('W')) {
    return { target: 'W', title: `Depart train ${train.id}`, text: `Tap Depart West or press Q. The route to ${goal} is set.` };
  }
  return { title: 'Train on approach', text: `Leave A set for ${goal} until the train passes it.` };
}

function refresh() {
  const state = run.state;
  const ready = new Set();
  const isLocked = locked();
  for (const [id, view] of Object.entries(gateViews)) {
    const queue = state.trains.filter(train => train.status === 'waiting' && train.from === id);
    const entry = level.entries[id];
    const blocked = state.trains.some(train => train.status === 'moving'
      && ((train.from === id && train.to === entry.to) || (train.to === id && train.from === entry.to)));
    if (queue.length && !blocked) ready.add(id);
    const signal = queue.length ? blocked ? 'hold' : 'ready' : 'clear';
    view.card.dataset.signal = signal;
    view.signalText.data = signal === 'clear' ? 'EMPTY' : signal.toUpperCase();
    const train = queue[0];
    view.train.textContent = train ? `${train.id} → ${level.exits[train.goal].label}${queue.length > 1 ? ` · +${queue.length - 1}` : ''}` : 'No trains waiting';
    view.train.dataset.color = train ? level.exits[train.goal].color : '';
    view.button.setAttribute('aria-disabled', isLocked || !ready.has(id));
  }
  const { target, kind, title, text } = coaching(state, ready);
  board.update(state, { target, ready, locked: isLocked });
  for (const [id, view] of Object.entries(gateViews)) view.button.classList.toggle('coach', target === id);
  const cue = byId('cue');
  if (cue.dataset.message !== `${title}|${text}`) {
    cue.dataset.message = `${title}|${text}`;
    cue.dataset.kind = kind ?? '';
    cue.replaceChildren(make('strong', title), document.createTextNode(text));
  }
  const delivered = state.trains.filter(train => train.status === 'delivered').length;
  byId('score').textContent = `${delivered}/${state.trains.length} IN`;
  const seconds = state.tick * TICK_MS / 1000;
  byId('clock').textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${(seconds % 60).toFixed(1).padStart(4, '0')}`;
  controls.pause.textContent = paused ? 'Resume' : 'Pause';
  controls.pause.setAttribute('aria-disabled', Boolean(state.outcome) || (run.playback && !run.hasWork()));
  controls.rewind.setAttribute('aria-disabled', state.tick === 0);
  controls.save.setAttribute('aria-disabled', state.tick === 0);
  const recovery = kind === 'fault' ? 'Rewind before trouble'
    : kind === 'win' && index + 1 < levels.length ? 'Next yard'
      : run.playback && !run.hasWork() && !state.outcome ? 'Take over' : '';
  controls.recover.textContent = recovery;
  controls.recover.hidden = !recovery;
  board.draw(state, 0);
}

function frame(now) {
  if (!paused && run.hasWork() && !document.hidden) {
    // Drop long stalls rather than sending a burst of movements through an unattended yard.
    elapsed += lastFrame === undefined ? 0 : Math.min(now - lastFrame, 5 * TICK_MS);
    while (elapsed >= TICK_MS && run.hasWork()) {
      elapsed -= TICK_MS;
      run.step();
      refresh();
    }
    if (!run.hasWork()) elapsed = 0;
    board.draw(run.state, elapsed / TICK_MS);
  } else if (!paused) {
    elapsed = 0;
  }
  lastFrame = now;
  requestAnimationFrame(frame);
}

function rewind() {
  if (run.state.tick === 0) return;
  if (run.state.outcome && run.state.outcome.kind !== 'win') run.rewindFailure();
  else run.rewind();
  afterSeek();
}

function afterSeek() {
  paused = false;
  lastFrame = undefined;
  elapsed = 0;
  refresh();
}

controls.pause.addEventListener('click', () => {
  if (controls.pause.getAttribute('aria-disabled') === 'true') return;
  paused = !paused;
  lastFrame = undefined;
  refresh();
});
controls.rewind.addEventListener('click', rewind);
controls.restart.addEventListener('click', () => openYard(index));
controls.recover.addEventListener('click', () => {
  if (run.state.outcome?.kind === 'win') {
    openYard(index + 1);
    yardButtons[index].focus();
  } else {
    if (run.state.outcome) rewind();
    else {
      run.rewind(run.state.tick);
      afterSeek();
    }
    (document.querySelector('.coach') ?? controls.rewind).focus();
  }
});
controls.save.addEventListener('click', () => {
  if (!run.state.tick) return;
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([run.export()], { type: 'application/json' }));
  link.download = `${level.id}-replay.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  notice('Replay exported.');
});
const fileInput = byId('replay-file');
controls.load.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', async () => {
  const file = fileInput.files[0];
  fileInput.value = '';
  if (!file) return;
  try {
    const replay = readReplay(await file.text(), levels);
    openYard(levels.indexOf(replay.level), replay);
    notice('Replay loaded.');
  } catch (error) {
    notice(`Could not load replay. ${error instanceof SyntaxError ? 'The file is not valid JSON.' : error.message}`);
  }
});
document.addEventListener('keydown', event => {
  if (event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
    || event.target.matches('input, textarea, select, [contenteditable]')) return;
  const key = event.key.toLowerCase();
  const point = Object.entries(level.switches).find(([, item]) => item.key === key);
  const gate = Object.entries(level.entries).find(([, item]) => item.key === key);
  if (point) command('switch', point[0]);
  else if (gate) command('depart', gate[0]);
  else if (key === 'r') rewind();
  else return;
  event.preventDefault();
});
document.addEventListener('visibilitychange', () => { lastFrame = undefined; });

openYard(0);
requestAnimationFrame(frame);
