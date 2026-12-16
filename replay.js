import { createSimulation, MAX_TICK } from './simulation.js';

const VERSION = 1;
const MAX_FILE_CHARS = 72 * 1024 * 1024;
// Keyboard repeat is ignored; the cap also bounds work for imported logs.
const MAX_INPUTS_PER_TICK = 32;

export function readReplay(text, levels) {
  if (text.length > MAX_FILE_CHARS) throw new Error('Replay file is too large.');
  const data = JSON.parse(text);
  if (!data || data.version !== VERSION) throw new Error('Unsupported replay version.');
  const level = levels.find(item => item.id === data.level && item.revision === data.revision);
  if (!level) throw new Error('This yard or revision isn’t available.');
  if (!Number.isInteger(data.end) || data.end < 0 || data.end > MAX_TICK || !Array.isArray(data.inputs)) {
    throw new Error('Invalid replay timeline.');
  }
  let last = 0;
  let count = 0;
  const inputs = data.inputs.map(input => {
    if (!input || !Number.isInteger(input.tick) || input.tick < Math.max(last, 1) || input.tick > data.end) {
      throw new Error('Replay inputs must be in tick order.');
    }
    count = input.tick === last ? count + 1 : 1;
    last = input.tick;
    if (count > MAX_INPUTS_PER_TICK || !validCommand(level, input.type, input.target)) {
      throw new Error('Replay contains an invalid command.');
    }
    return { tick: input.tick, type: input.type, target: input.target };
  });
  return { level, end: data.end, inputs };
}

function validCommand(level, type, target) {
  const targets = type === 'switch' ? level.switches : type === 'depart' ? level.entries : null;
  return targets && typeof target === 'string' && Object.hasOwn(targets, target);
}

export function createRun(level, replay = null) {
  const simulation = createSimulation(level);
  let state = simulation.initial();
  let inputs = replay?.inputs.slice() ?? [];
  let cursor = 0;
  let pending = [];
  let end = replay?.end ?? null;

  function step() {
    if (!hasWork()) return state;
    for (const input of pending) inputs.push({ tick: state.tick + 1, ...input });
    pending = [];
    const start = cursor;
    while (inputs[cursor]?.tick === state.tick + 1) cursor++;
    state = simulation.step(state, inputs.slice(start, cursor));
    return state;
  }

  function hasWork() {
    return !state.outcome && (end !== null ? state.tick < end
      : pending.length > 0 || state.trains.some(train => train.status === 'moving'));
  }

  function rewind(target = Math.max(0, state.tick - 30)) {
    const tick = Math.max(0, Math.min(target, state.tick));
    pending = [];
    inputs = inputs.slice(0, cursor).filter(input => input.tick <= tick);
    cursor = 0;
    state = simulation.initial();
    end = tick;
    while (hasWork()) step();
    end = null;
    return state;
  }

  return {
    get state() { return state; },
    get playback() { return end !== null; },
    hasWork,
    step,
    queue(type, target) {
      if (end === null && !state.outcome && pending.length < MAX_INPUTS_PER_TICK && validCommand(level, type, target)) {
        pending.push({ type, target });
      }
    },
    rewindFailure() {
      const departures = state.trains.filter(item => state.outcome?.trains?.includes(item.id)).map(item => item.departed);
      return rewind(departures.length ? Math.max(...departures) - 1 : state.tick - 30);
    },
    rewind,
    export() {
      return JSON.stringify({ version: VERSION, level: level.id, revision: level.revision, end: state.tick, inputs: inputs.slice(0, cursor) });
    },
  };
}
