/* Jobs from the pit wall. stars: three targets, easiest first. A lap job counts any matching lap, whether or not the job was set up first. */
const under = t => `Under ${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`, by = t => `Win by ${t.toFixed(1)} s`;
const balanced = m => m.front >= 0.45 && m.front <= 0.48;
export const JOBS = [
  { id: 'soggy', kind: 'lap', c: 'gp', w: 'rain', name: 'Soggy socks', text: "It's pouring at the Grand Prix circuit and the tyres are slithering about. Find some grip.", stars: [102.1, 101.8, 101.55], goal: under },
  { id: 'hairdryer', kind: 'lap', c: 'speed', w: 'wind', name: 'The giant hairdryer', text: 'A gale is blowing straight into the car on the longest straight of the fast circuit. Slip through it.', stars: [97.6, 97.35, 97.22], goal: under },
  { id: 'duck', kind: 'lap', c: 'gp', w: 'dry', hat: 'duck', fits: p => p.hat === 'duck', name: 'Duck delivery', text: 'A rubber duck needs a lift round the Grand Prix circuit. It spoils the air for the rear wing, so put the balance right again.', stars: [87.7, 87.3, 87], goal: under },
  { id: 'dash', kind: 'race', c: 'gp', w: 'dry', name: 'Battery dash', text: 'Race the ghost round the Grand Prix circuit with the boost button. Spend the battery where it counts.', stars: [0.4, 0.9, 1.3], goal: by },
  { id: 'both', kind: 'numbers', name: 'Best of both', text: 'The boss wants a car that is quick on the straights and still well balanced: between 45% and 48% on the front tyres.', stars: [345, 347, 349], goal: v => `Balanced, and over ${v} km/h`, meets: (m, v) => balanced(m) && m.top > v },
  { id: 'gale', kind: 'lap', c: 'gp', w: 'wind', name: 'Hold on to your hat', text: 'Windy at the Grand Prix circuit: a headwind on the main straight, then a shove from behind.', stars: [85.7, 85.5, 85.32], goal: under },
  { id: 'cone', kind: 'lap', c: 'speed', w: 'dry', hat: 'icecream', fits: p => p.hat === 'icecream', name: 'Before it melts', text: 'Rush an ice cream round the fast circuit before it drips on the paintwork.', stars: [97.7, 97.4, 97.2], goal: under },
  { id: 'puddles', kind: 'race', c: 'speed', w: 'rain', name: 'Puddle racer', text: 'A boost race on a soaking fast circuit. Too much power too soon does nothing but spin the wheels.', stars: [0.5, 1, 1.4], goal: by },
  { id: 'rainfast', kind: 'lap', c: 'speed', w: 'rain', name: 'Windscreen wipers', text: 'Rain on the fast circuit. Long straights want less wing, but wet corners want more.', stars: [110.55, 110.45, 110.35], goal: under },
  { id: 'glue', kind: 'numbers', name: 'Stick like glue', text: 'Build a car that could drive on the ceiling at a low speed, with the balance between 45% and 48%.', stars: [229, 225, 220], goal: v => `Balanced, ceiling speed under ${v} km/h`, meets: (m, v) => balanced(m) && m.ceil < v },
  { id: 'tenths', kind: 'lap', c: 'gp', w: 'dry', name: 'Hunting for tenths', text: 'A dry day at the Grand Prix circuit and nothing to hide behind. Every degree of wing counts.', stars: [84.4, 84.1, 83.95], goal: under },
  { id: 'flatout', kind: 'race', c: 'speed', w: 'dry', name: 'Flat-out friends', text: 'The big one: a boost race on the fast circuit, with straights long enough to empty the battery twice.', stars: [1, 2, 2.8], goal: by },
];
