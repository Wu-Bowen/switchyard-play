// Coordinates are for the signal board only. Block lengths are in simulation ticks.
export const levels = [
  {
    id: 'first-light', revision: 1, name: 'First Light', subtitle: 'Learn the panel', tutorial: true,
    briefing: 'Goal: deliver train 01 to Platform 1 and train 02 to Platform 2. Set A for each train’s destination, then depart. Keep A set until the train passes it.',
    nodes: { W: [13, 30], A: [49, 30], P: [86, 13], Q: [86, 47] },
    entries: { W: { to: 'A', label: 'West gate', key: 'q' } },
    exits: { P: { label: 'Platform 1', color: 'mint' }, Q: { label: 'Platform 2', color: 'amber' } },
    switches: { A: { key: '1', initial: 1, labels: ['Platform 1', 'Platform 2'], routes: { W: ['P', 'Q'] } } },
    blocks: [['W', 'A', 25], ['A', 'P', 23], ['A', 'Q', 23]],
    trains: [{ id: '01', from: 'W', goal: 'P' }, { id: '02', from: 'W', goal: 'Q' }],
  },
  {
    id: 'cross-traffic', revision: 1, name: 'Cross Traffic', subtitle: 'Share a junction',
    briefing: 'Both gates feed switch A. Don’t let two trains reach it on the same tick.',
    nodes: { W: [13, 13], S: [13, 47], A: [49, 30], P: [86, 13], Q: [86, 47] },
    entries: { W: { to: 'A', label: 'North gate', key: 'q' }, S: { to: 'A', label: 'South gate', key: 'w' } },
    exits: { P: { label: 'Platform 1', color: 'mint' }, Q: { label: 'Platform 2', color: 'amber' } },
    switches: { A: { key: '1', initial: 0, labels: ['Platform 1', 'Platform 2'], routes: { W: ['P', 'Q'], S: ['P', 'Q'] } } },
    blocks: [['W', 'A', 24], ['S', 'A', 24], ['A', 'P', 28], ['A', 'Q', 28]],
    trains: [{ id: '11', from: 'W', goal: 'P' }, { id: '12', from: 'S', goal: 'Q' }, { id: '13', from: 'W', goal: 'P' }],
  },
  {
    id: 'single-line', revision: 1, name: 'Single Line', subtitle: 'Work both directions',
    briefing: 'One main line, two directions. Set the far switch for each arrival, and time opposing departures to keep the middle clear.',
    nodes: { W: [11, 30], L: [32, 30], R: [68, 30], E: [89, 30], P: [12, 12], Q: [12, 48], U: [88, 12], V: [88, 48] },
    entries: { W: { to: 'L', label: 'West gate', key: 'q' }, E: { to: 'R', label: 'East gate', key: 'w' } },
    exits: { P: { label: 'West 1', color: 'mint' }, Q: { label: 'West 2', color: 'amber' }, U: { label: 'East 1', color: 'mint' }, V: { label: 'East 2', color: 'amber' } },
    switches: {
      L: { key: '1', initial: 0, labels: ['West 1', 'West 2'], routes: { W: 'R', R: ['P', 'Q'] } },
      R: { key: '2', initial: 0, labels: ['East 1', 'East 2'], routes: { E: 'L', L: ['U', 'V'] } },
    },
    blocks: [['W', 'L', 22], ['E', 'R', 22], ['L', 'R', 32], ['L', 'P', 32], ['L', 'Q', 32], ['R', 'U', 32], ['R', 'V', 32]],
    trains: [{ id: '21', from: 'W', goal: 'U' }, { id: '22', from: 'E', goal: 'Q' }, { id: '23', from: 'W', goal: 'V' }, { id: '24', from: 'E', goal: 'P' }],
  },
];
