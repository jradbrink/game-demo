// A puck for every team you have beaten: bronze on easy, silver on medium, gold on hard. Only the best counts, and nothing is ever taken away.
import { TEAMS } from './teams.js';
export const RANK = { easy: 1, medium: 2, hard: 3 }, METAL = ['', 'bronze', 'silver', 'gold'];
const IDS = ['swe', 'fin', 'can', 'cze', 'usa', 'sui', 'ger', 'nor']; // the order in the code below: add to the end, never reorder
export function clean(p) { const out = {}; for (const id of IDS) { const n = p && Object.hasOwn(p, id) ? p[id] : 0; if (n === 1 || n === 2 || n === 3) out[id] = n; } return out; }
export const rivals = me => TEAMS.filter(t => t.id !== me);
// Any seven of the eight will do, so the count never changes with the team you happen to play as.
export const beaten = (p, level) => Math.min(7, TEAMS.filter(t => (p[t.id] || 0) >= RANK[level]).length);
export const rack = p => Array.from({ length: 7 }, (_, i) => Object.values(p).sort((a, b) => b - a)[i] || 0); // your seven best, for the shelf in the menu
export const left = (p, me, level) => rivals(me).filter(t => (p[t.id] || 0) < RANK[level]);
export function win(p, id, level) { const fresh = (p[id] || 0) < RANK[level]; return { fresh, pucks: fresh ? { ...p, [id]: RANK[level] } : p }; }
// The pucks as a few digits in the address, so that they come along when the game is saved to the home screen. No names, nothing about you.
export const pack = p => 'keep-' + IDS.map(id => p[id] || 0).join('');
export const unpack = s => { const m = /^keep-([0-3]{1,12})$/.exec(s); return m ? clean(Object.fromEntries(IDS.map((id, i) => [id, +m[1][i] || 0]))) : null; };
export const merge = (a, b) => clean(Object.fromEntries(IDS.map(id => [id, Math.max(a[id] || 0, b[id] || 0)])));
