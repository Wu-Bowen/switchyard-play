export const TICK_MS = 100;
export const MAX_TICK = 36_000;

const blockId = (a, b) => a < b ? `${a}:${b}` : `${b}:${a}`;

export function createSimulation(level) {
  const blocks = new Map(level.blocks.map(([a, b, ticks]) => [blockId(a, b), ticks]));
  const initial = () => ({
    tick: 0,
    switches: Object.fromEntries(Object.entries(level.switches).map(([id, point]) => [id, point.initial])),
    trains: level.trains.map(train => ({ ...train, status: 'waiting' })),
    outcome: null,
  });

  function enter(train, from, to, tick) {
    const block = blockId(from, to);
    return { ...train, status: 'moving', block, from, to, entered: tick, arrives: tick + blocks.get(block) };
  }

  function step(state, commands = []) {
    if (state.outcome) return state;
    const tick = state.tick + 1;
    const switches = { ...state.switches };
    const trains = [...state.trains];
    const ready = trains.filter(train => train.status === 'moving' && train.arrives === tick);
    const occupied = new Map(trains
      .filter(train => train.status === 'moving' && train.arrives > tick)
      .map(train => [train.block, train.id]));
    const nodes = new Map();
    const transfers = new Map();
    const failures = [];

    function claim(claims, resource, train, at) {
      if (claims.has(resource)) {
        failures.push({ kind: 'collision', at, trains: [claims.get(resource), train] });
      } else {
        claims.set(resource, train);
      }
    }

    for (const { type, target } of commands) {
      if (type === 'switch') {
        switches[target] = (switches[target] + 1) % level.switches[target].labels.length;
      } else {
        const index = trains.findIndex(train => train.status === 'waiting' && train.from === target);
        const to = level.entries[target].to;
        if (index !== -1 && !occupied.has(blockId(target, to))) {
          const train = enter({ ...trains[index], departed: tick }, target, to, tick);
          trains[index] = train;
          occupied.set(train.block, train.id);
        }
      }
    }

    // Collect all arrivals before committing any of them, including deliveries.
    for (const train of ready) {
      const { id, from, to } = train;
      claim(nodes, to, id, to);
      if (Object.hasOwn(level.exits, to)) {
        if (to !== train.goal) failures.push({ kind: 'misroute', at: to, trains: [id], goal: train.goal });
        transfers.set(id, { ...train, status: 'delivered' });
      } else {
        const route = level.switches[to].routes[from];
        const next = enter(train, to, Array.isArray(route) ? route[switches[to]] : route, tick);
        claim(occupied, next.block, id, [next.from, next.to]);
        transfers.set(id, next);
      }
    }

    const failure = failures.find(item => item.kind === 'collision') ?? failures[0];
    if (failure) return { tick, switches, trains, outcome: failure };
    const resolved = trains.map(train => transfers.get(train.id) ?? train);
    const outcome = resolved.every(train => train.status === 'delivered') ? { kind: 'win' }
      : tick === MAX_TICK ? { kind: 'limit' } : null;
    return { tick, switches, trains: resolved, outcome };
  }

  return { initial, step };
}
