const svgNS = 'http://www.w3.org/2000/svg';

function svg(tag, attributes = {}) {
  const element = document.createElementNS(svgNS, tag);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  return element;
}

export function mountBoard(level, tracks, points, command) {
  tracks.replaceChildren();
  points.replaceChildren();
  const rails = level.blocks.map(([a, b]) => {
    const [x1, y1] = level.nodes[a];
    const [x2, y2] = level.nodes[b];
    const line = { x1, y1, x2, y2 };
    const rail = svg('line', { ...line, class: 'rail' });
    tracks.append(rail, svg('line', { ...line, class: 'rail-inset' }));
    return { a, b, rail };
  });
  const terminals = {};
  for (const [id, terminal] of Object.entries({ ...level.entries, ...level.exits })) {
    const [x, y] = level.nodes[id];
    const stop = svg('circle', { cx: x, cy: y, r: 1.6, class: 'terminal' });
    const label = svg('text', { x, y: y < 31 ? y - 3.8 : y + 5.3, class: `diagram-label ${terminal.color ?? ''}` });
    label.textContent = terminal.label.toUpperCase();
    tracks.append(stop, label);
    terminals[id] = stop;
  }
  const switches = {};
  for (const [id, point] of Object.entries(level.switches)) {
    const button = document.createElement('button');
    const key = document.createElement('span');
    key.className = 'point-key';
    key.textContent = point.key;
    key.setAttribute('aria-hidden', 'true');
    button.type = 'button';
    button.className = 'point';
    button.append(id, key);
    button.style.left = `${level.nodes[id][0]}%`;
    button.style.top = `${level.nodes[id][1] / 60 * 100}%`;
    button.setAttribute('aria-keyshortcuts', point.key);
    button.addEventListener('click', () => command('switch', id));
    points.append(button);
    switches[id] = button;
  }
  const cars = level.trains.map(train => {
    const group = svg('g', { class: `train ${level.exits[train.goal].color}`, visibility: 'hidden' });
    const label = svg('text', { x: 0, y: 0 });
    label.textContent = train.id;
    group.append(svg('rect', { x: -3.2, y: -1.65, width: 6.4, height: 3.3, rx: .7 }), label);
    tracks.append(group);
    return group;
  });

  function draw(state, fraction) {
    for (const [index, train] of state.trains.entries()) {
      const car = cars[index];
      car.setAttribute('visibility', train.status === 'moving' ? 'visible' : 'hidden');
      if (train.status !== 'moving') continue;
      const [x1, y1] = level.nodes[train.from];
      const [x2, y2] = level.nodes[train.to];
      const progress = Math.min(1, (state.tick + fraction - train.entered) / (train.arrives - train.entered));
      car.setAttribute('transform', `translate(${x1 + (x2 - x1) * progress} ${y1 + (y2 - y1) * progress})`);
    }
  }

  function update(state, { target, ready, locked }) {
    const fault = state.outcome?.at;
    for (const { a, b, rail } of rails) {
      const node = level.switches[a] ? a : b;
      const other = node === a ? b : a;
      const point = level.switches[node];
      const routes = Object.values(point?.routes ?? {});
      rail.classList.toggle('chosen', routes.some(route => Array.isArray(route) && route[state.switches[node]] === other));
      rail.classList.toggle('shared', Boolean(level.switches[a] && level.switches[b]));
      rail.classList.toggle('fault', Array.isArray(fault) && fault.includes(a) && fault.includes(b));
    }
    for (const [id, terminal] of Object.entries(terminals)) {
      terminal.classList.toggle('fault', fault === id);
      terminal.classList.toggle('ready', ready.has(id));
    }
    for (const [id, button] of Object.entries(switches)) {
      const route = level.switches[id].labels[state.switches[id]];
      button.setAttribute('aria-label', `Switch ${id}: ${route}. Throw switch.`);
      button.setAttribute('aria-disabled', locked);
      button.title = `Switch ${id} · ${route}`;
      button.classList.toggle('coach', target === id);
      button.classList.toggle('fault', fault === id);
    }
  }

  return { draw, update };
}
