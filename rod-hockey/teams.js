// style: how they play when the computer has them (see STYLES in sim.js).
// Plain colours only: no crests or official kits. "alt" is worn when two teams look too alike.
export const TEAMS = [
  { id: 'swe', style: 'passers', name: 'Sweden', shirt: '#ffc814', trim: '#0b4ea2', pants: '#0b4ea2', helmet: '#0b4ea2', alt: { shirt: '#0b4ea2', trim: '#ffc814', pants: '#0b4ea2', helmet: '#0b4ea2' } },
  { id: 'fin', style: 'wall', name: 'Finland', shirt: '#f7f7f4', trim: '#0f4c9c', pants: '#0f4c9c', helmet: '#f7f7f4', alt: { shirt: '#12509f', trim: '#f7f7f4', pants: '#12509f', helmet: '#12509f' } },
  { id: 'can', style: 'crashers', name: 'Canada', shirt: '#d3202f', trim: '#f7f7f4', pants: '#16181b', helmet: '#16181b', alt: { shirt: '#f7f7f4', trim: '#d3202f', pants: '#d3202f', helmet: '#f7f7f4' } },
  { id: 'cze', style: 'passers', name: 'Czechia', shirt: '#f7f7f4', trim: '#d3202f', pants: '#173f8a', helmet: '#173f8a', alt: { shirt: '#c81f2e', trim: '#173f8a', pants: '#173f8a', helmet: '#c81f2e' } },
  { id: 'usa', style: 'shooters', name: 'USA', shirt: '#1b2f63', trim: '#d3202f', pants: '#1b2f63', helmet: '#f7f7f4', alt: { shirt: '#f7f7f4', trim: '#1b2f63', pants: '#1b2f63', helmet: '#f7f7f4' } },
  { id: 'sui', style: 'wings', name: 'Switzerland', shirt: '#e0262f', trim: '#f7f7f4', pants: '#e0262f', helmet: '#e0262f', alt: { shirt: '#f7f7f4', trim: '#e0262f', pants: '#e0262f', helmet: '#e0262f' } },
  { id: 'ger', style: 'bombers', name: 'Germany', shirt: '#1d1f22', trim: '#f0b81c', pants: '#1d1f22', helmet: '#1d1f22', alt: { shirt: '#f0b81c', trim: '#1d1f22', pants: '#1d1f22', helmet: '#1d1f22' } },
  { id: 'nor', style: 'wall', name: 'Norway', shirt: '#c5172c', trim: '#14285a', pants: '#14285a', helmet: '#14285a', alt: { shirt: '#14285a', trim: '#c5172c', pants: '#14285a', helmet: '#f7f7f4' } },
];
// What to tell somebody who is about to meet them.
export const SAYS = {
  passers: 'They pass quickly, then shoot at once. Stand in the way', shooters: 'They shoot at every chance. Stay in front of your goal', wall: 'They wait at their own end. Pass across to open them up',
  wings: 'Only their wings shoot. Watch the sides', crashers: 'They rush you, high up. Pass before they reach you', bombers: 'Their defenders shoot from far out. Get in the way',
};
export const team = id => TEAMS.find(t => t.id === id) || TEAMS[0];
const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const apart = (a, b) => { const p = rgb(a), q = rgb(b); return Math.hypot(...p.map((v, i) => v - q[i])); };
export const dark = c => { const [r, g, b] = rgb(c); return r * 0.3 + g * 0.59 + b * 0.11 < 140; };
export const kits = (a, b) => [a, apart(a.shirt, b.shirt) >= apart(a.shirt, b.alt.shirt) || apart(a.shirt, b.shirt) > 190 ? b : { ...b, ...b.alt }];
