// Prints layers of a generated world as text: node test/peek.js [layer] [seed]
require('../js/data.js'); require('../js/world.js');
const D = globalThis.DH, C = D.C, L = +(process.argv[2] || 0), w = new D.World(+(process.argv[3] || 7));
const ch = (t) => D.isOre(t) ? '123'[(t - C.ORE) % 3] : D.isRelic(t) ? 'R' : D.isPage(t) ? 'P' : ' .#XO%!~=i+u$*vSShL'[t];
for (let y = L * 100; y < L * 100 + 100; y++) { let s = ''; for (let x = 0; x < D.W; x++) s += ch(w.get(x, y)); console.log(String(y).padStart(4), s); }
