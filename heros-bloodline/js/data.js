/* Hero's Bloodline: everything the game is made of. No page code in here, so it also runs in Node.
   Effects are small lists of numbers that are simply added together. See STAT for what each one does. */
(function (root) {
  'use strict';
  const HB = (root.HB = root.HB || {});
  HB.VERSION = 1; HB.LAST = 50; HB.STEPS = 10;

  /* ---------- Dice faces ---------- */
  HB.FACE = {
    s: { name: 'Sword', many: 'swords', does: 'Hits the enemy you picked. What is left over hits the next one.' },
    b: { name: 'Arrow', many: 'arrows', does: 'Hits the enemy you picked, straight through any guard.' },
    f: { name: 'Flame', many: 'flames', does: 'Sets every enemy alight. Fire hurts each turn, then halves.' },
    d: { name: 'Shield', many: 'shields', does: 'Stops that much damage this turn.' },
    h: { name: 'Heart', many: 'hearts', does: 'Heals you, and washes off rot.' },
    w: { name: 'Crown', many: 'crowns', does: 'Joins whichever symbol you rolled most of (the bigger pile, if two are equal), at half strength if that is flames. Only two can at once.' },
    c: { name: 'Coin', many: 'coins', does: 'Gold, on the spot.' },
    x: { name: 'Blank', many: 'blanks', does: 'Nothing. A good place to carve something better.' },
  };
  HB.MATCH = [0, 1, 1, 1.5, 2, 3, 4, 5]; // how much a symbol is multiplied by when that many match
  const D = (str) => str.split(' ').map((q) => ({ t: q[0], n: +q.slice(1) || 0 }));

  /* Where a bloodline can begin. The first is open from the start */
  HB.ORIGINS = [
    { id: 'baker', name: 'Bakers', text: 'Warm hands and a heavy rolling pin. A bit of everything.', dice: ['s3 s2 d3 d2 h2 x', 's3 s2 d3 b2 c3 x', 's3 b3 d2 f1 h2 x', 's2 d3 d2 b2 w1 x', 's3 d3 f1 h3 c4 x'] },
    { id: 'poacher', name: 'Poachers', text: 'Arrows first, questions later. Thin on shields.', need: 1, dice: ['b3 b3 b2 d2 h2 x', 'b3 b2 s2 d3 c3 x', 'b3 b3 f1 d2 h2 x', 'b2 d3 d2 s2 w1 x', 'b3 b2 d3 h2 c4 x'] },
    { id: 'tinker', name: 'Lamp tinkers', text: 'Everything you own has caught fire at least once.', need: 1, dice: ['f2 f1 d3 d2 h2 x', 'f2 f1 s2 d3 c3 x', 'f2 f1 b2 d2 h2 x', 'f1 d3 d2 s2 w1 x', 'f2 f1 d3 h2 c4 x'] },
    { id: 'nurse', name: 'Midwives', text: 'Hearts and shields. Slow to win, and slower to fall.', need: 2, dice: ['h3 h2 d3 d3 s3 x', 'h3 d3 s3 s2 c3 x', 'h2 d3 b3 f1 s2 x', 'd3 d3 h2 s3 w1 x', 's3 h3 d3 f1 c4 x'] },
    { id: 'jester', name: 'Jesters', text: 'More crowns and more blanks. Luck will decide.', need: 2, dice: ['w2 s4 d4 x x h2', 'w2 s4 b4 x x d3', 'w1 f2 d4 x x s3', 'w1 s4 d4 x x c5', 'w1 b4 h4 x x d3'] },
  ].map((o) => (o.dice = o.dice.map(D), o));
  HB.EXTRA_DICE = [D('s4 d4 b3 h3 w3 f2'), D('s6 d6 b5 h5 w5 f3')];

  /* ---------- What a number in an effect list does ---------- */
  const pc = (v) => (v > 0 ? '+' : '−') + Math.abs(Math.round(v * 100)) + '%', pl = (v) => (v > 0 ? '+' : '−') + Math.abs(Math.round(v));
  HB.STAT = {
    hp: (v) => pc(v) + ' health', all: (v) => pc(v) + ' damage',
    s: (v) => pc(v) + ' from swords', b: (v) => pc(v) + ' from arrows', f: (v) => pc(v) + ' from flames', d: (v) => pc(v) + ' from shields', h: (v) => pc(v) + ' from hearts',
    S: (v) => pl(v) + ' on each sword', B: (v) => pl(v) + ' on each arrow', F: (v) => pl(v) + ' on each flame', D: (v) => pl(v) + ' on each shield', H: (v) => pl(v) + ' on each heart',
    rr: (v) => pl(v) + (Math.abs(v) === 1 ? ' reroll' : ' rerolls') + ' each turn', rr1: (v) => pl(v) + (Math.abs(v) === 1 ? ' reroll' : ' rerolls') + ' on the first turn',
    trip: (v) => 'Three or more alike count ' + Math.round(v * 100) + '% ' + (v > 0 ? 'more' : 'less'), gold: (v) => pc(v) + ' gold', aft: (v) => 'Heal ' + Math.round(v * 100) + '% after each fight',
    sb: (v) => 'Start each fight with a guard worth ' + Math.round(v * 100) + '% of your health', rev: (v) => (v === 1 ? 'Once' : v + ' times') + ' a life, get back up at a third of your health',
    thorn: (v) => 'Enemies that hit you take ' + Math.round(v * 100) + '% back', keep: (v) => 'Keep ' + Math.round(Math.min(1, v) * 100) + '% of your guard for the next turn', over: (v) => Math.round(v * 100) + '% of wasted healing becomes guard',
    low: (v) => pc(v) + ' damage while under half health', full: (v) => pc(v) + ' damage while above 80% health', first: (v) => pc(v) + ' damage on the first turn', big: (v) => pc(v) + ' damage to bosses, champions and grudges',
    exec: (v) => pc(v) + ' damage to enemies under a third of their health', lit: (v) => 'Enemies start each fight on fire (' + Math.round(v) + ')', ash: (v) => 'Fire on enemies fades ' + Math.round(v * 100) + '% slower', cash: (v) => 'Coins also hit for ' + Math.round(v * 100) + '% of their worth',
    leech: (v) => 'Heal ' + Math.round(v * 100) + '% of the damage you deal', dodge: (v) => Math.round(v * 100) + '% chance that a hit misses (50% at most)', blank: (v) => 'Blanks count as shields worth ' + Math.round(v),
    pin: (v) => Math.round(v * 100) + '% of sword damage ignores guard', spare: (v) => pc(v) + ' damage for each reroll you did not use', mix: (v) => pc(v) + ' damage when five or more different symbols show',
    les: (v) => (v === 1 ? 'A lesson' : v + ' lessons') + ' before every road', pay1: (v) => 'The first fight of every road pays ' + (1 + v) + ' times the gold', call: (v) => 'Call on ' + (v === 1 ? 'one more ancestor' : v + ' more ancestors') + ' in every life', last: (v) => 'Whoever falls leaves ' + (v === 1 ? 'one more mark' : v + ' more marks') + ' on the dice', scout: (v) => 'Bosses you have not beaten yet have ' + Math.round(v * 100) + '% less health', up: (v) => 'Things handed down gain ' + pl(v) + ' levels each time', kin: (v) => 'Grudges are ' + Math.round(v * 100) + '% weaker',
    opt: (v) => pl(v) + (v === 1 ? ' choice' : ' choices') + ' in every reward', camp: (v) => 'Campfires heal ' + Math.round(v * 100) + '% more', suit: (v) => pl(v) + (v === 1 ? ' suitor' : ' suitors') + ' at the feast', kid: (v) => pl(v) + (v === 1 ? ' child' : ' children'), mark: (v) => pl(v) + ' on every face you carve',
  };
  HB.say = (fx) => Object.keys(fx).map((k, i) => { const t = HB.STAT[k](fx[k]); return i ? t[0].toLowerCase() + t.slice(1) : t; });

  /* ---------- Traits: carried in the blood. Levels 1 to 3. Two parents with the same trait make it stronger ---------- */
  const T = (id, name, fx, o) => Object.assign({ id, name, fx }, o);
  HB.TRAITS = [
    T('strong', 'Strong arms', { s: 0.14 }), T('eyes', 'Hawk eyes', { b: 0.18 }), T('hot', 'Warm blood', { f: 0.2 }), T('sturdy', 'Thick skin', { d: 0.16 }), T('kind', 'Kind hands', { h: 0.25 }),
    T('hearty', 'Big appetite', { hp: 0.12 }), T('lucky', 'Born on a Sunday', { rr1: 1 }), T('witty', 'Sharp wits', { trip: 0.12 }), T('grim', 'Bad temper', { low: 0.25 }), T('proud', 'Straight back', { full: 0.16 }),
    T('quick', 'Quick feet', { dodge: 0.06 }), T('stub', 'Stubborn', { rev: 1 }, { max: 2 }), T('merry', 'Whistles', { aft: 0.05 }), T('barter', 'Silver tongue', { gold: 0.25 }), T('book', 'Reads in bed', { opt: 1 }, { max: 1, rare: 1 }),
    T('charm', 'Good dimples', { suit: 1, h: 0.08 }, { max: 2 }), T('early', 'Early riser', { first: 0.25 }), T('prick', 'Prickly', { thorn: 0.18 }), T('steady', 'Steady hands', { spare: 0.08 }), T('crown', 'Old name', { all: 0.1 }, { rare: 1 }),
    T('frail', 'Weak chest', { hp: -0.12 }, { bad: 1 }), T('clumsy', 'Two left hands', { s: -0.14 }, { bad: 1 }), T('squint', 'Squints', { b: -0.2 }, { bad: 1 }), T('sleepy', 'Sleeps in', { rr1: -1 }, { bad: 1, max: 1 }),
    T('greedy', 'Sticky fingers', { gold: 0.45, hp: -0.07 }, { bad: 1, both: 1 }), T('rash', 'Never looks', { all: 0.12, d: -0.2 }, { bad: 1, both: 1 }), T('meek', 'Says sorry', { all: -0.1, d: 0.22 }, { bad: 1, both: 1 }), T('cold', 'Cold feet', { first: -0.3, h: 0.2 }, { bad: 1, both: 1 }),
  ];
  HB.TR = {}; HB.TRAITS.forEach((t) => { t.max = t.max || 3; HB.TR[t.id] = t; });

  /* ---------- Lessons: learned on the road, gone with the hero. Taking one again makes it stronger ---------- */
  HB.LESSONS = [
    T('swing', 'Swing from the hip', { s: 0.22 }), T('nock', 'Two on the string', { b: 0.26 }), T('spark', 'Oil and a match', { F: 1, f: 0.28 }), T('brace', 'Plant your feet', { d: 0.24 }), T('mend', 'Needle and thread', { h: 0.35, over: 0.25 }),
    T('eat', 'Eat when you can', { hp: 0.14 }), T('eye', 'An eye for patterns', { trip: 0.2 }), T('fresh', 'Look before you leap', { rr1: 1, first: 0.1 }), T('hide', 'Hedgehog stance', { thorn: 0.3 }), T('hold', 'Shield wall', { keep: 0.35, d: 0.08 }),
    T('corner', 'Fight like you are cornered', { low: 0.4 }), T('calm', 'Breathe out', { spare: 0.12 }), T('open', 'The first blow', { first: 0.4 }), T('finish', 'No loose ends', { exec: 0.4 }), T('song', 'Marching song', { aft: 0.08 }),
    T('pick', 'Find the gap', { pin: 0.35, s: 0.08 }), T('coat', 'Fire that sticks', { ash: 0.2, f: 0.1 }), T('throw', 'Throw your purse', { cash: 2.5, gold: 0.15 }), T('spare', 'Nothing wasted', { blank: 4 }, { scale: 1 }), T('mix', 'Jack of all trades', { mix: 0.45 }),
    T('slip', 'Side step', { dodge: 0.08 }), T('wake', 'Sleep in your boots', { sb: 0.12 }),
    T('red', 'Red work', { leech: 0.05 }, { rare: 1 }), T('again', 'One more try', { rr: 1 }, { rare: 1, max: 2 }), T('giant', 'Bigger they are', { big: 0.3 }, { rare: 1 }), T('up', 'Not today', { rev: 1 }, { rare: 1, max: 2 }), T('all', 'Everything at once', { all: 0.18 }, { rare: 1 }), T('bare', 'Nothing to lose', { all: 0.4, d: -0.3 }, { rare: 1, max: 1 }),
  ];
  HB.LS = {}; HB.LESSONS.forEach((t) => { t.max = t.max || 3; HB.LS[t.id] = t; });

  /* ---------- House virtues: one of three each time the family rises a rank. They never go away ---------- */
  HB.VIRTUES = [
    T('steel', 'We keep our swords sharp', { s: 0.1 }), T('yew', 'We plant yew trees', { b: 0.12 }), T('hearth', 'We never let the fire out', { f: 0.12 }), T('wall', 'We build thick walls', { d: 0.1 }), T('salve', 'We look after our own', { h: 0.15, aft: 0.02 }),
    T('table', 'We eat together', { hp: 0.09 }), T('cards', 'We play cards all winter', { trip: 0.08 }), T('ledger', 'We write it all down', { gold: 0.2 }), T('dance', 'We dance badly', { dodge: 0.03, suit: 1 }, { max: 2 }), T('cradle', 'We have big families', { kid: 1 }, { max: 2 }),
    T('chalk', 'We teach the children', { opt: 1 }, { max: 1, rare: 1 }), T('chisel', 'We carve deep', { mark: 1 }, { max: 3 }), T('memory', 'We never forget', { big: 0.12 }), T('start', 'We get up before dawn', { sb: 0.06 }), T('toss', 'We always check twice', { rr: 1 }, { max: 1, rare: 1 }), T('pride', 'We know our name', { all: 0.07 }),
  ];
  HB.VT = {}; HB.VIRTUES.forEach((t) => { t.max = t.max || 3; HB.VT[t.id] = t; });
  HB.RANKS = ['Nobodies', 'Neighbours', 'Freeholders', 'Millers', 'Wardens', 'Squires', 'Knights', 'Banner knights', 'Barons', 'Viscounts', 'Earls', 'Marquesses', 'Dukes', 'Princes', 'Kings and queens', 'A name in a song'];
  HB.rankAt = (i) => (i <= 0 ? 0 : Math.round(60 * i + 42 * i * i * Math.pow(1.03, i)));

  /* ---------- Things to carry ---------- */
  const G = (slot, id, name, fx, o) => Object.assign({ slot, id, name, fx }, o); // flat numbers (capital letters) grow with the item's level
  HB.GEAR = [
    G('hand', 'pin', 'Rolling pin', { S: 1, aft: 0.03 }), G('hand', 'saw', 'Bread saw', { S: 0.7, leech: 0.03 }), G('hand', 'falch', 'Falchion', { S: 1.25 }), G('hand', 'bow', 'Ash bow', { B: 1.3 }), G('hand', 'xbow', 'Crossbow', { B: 1, first: 0.2 }), G('hand', 'torch', 'Pitch torch', { F: 0.8 }),
    G('hand', 'mace', 'Bell clapper', { S: 0.9, big: 0.15 }), G('hand', 'pike', 'Hay fork', { S: 0.8, pin: 0.3 }), G('hand', 'twin', 'Twin knives', { S: 0.8, trip: 0.12 }), G('hand', 'staff', 'Shepherd’s crook', { H: 1, S: 0.6 }), G('hand', 'cleave', 'Cleaver', { S: 0.9, exec: 0.25 }), G('hand', 'lamp', 'Storm lantern', { F: 0.6, lit: 2 }),
    G('body', 'quilt', 'Quilted coat', { D: 1, hp: 0.06 }), G('body', 'mail', 'Chain shirt', { D: 1.4 }), G('body', 'barrel', 'Barrel', { D: 0.8, thorn: 0.15 }), G('body', 'cloak', 'Patched cloak', { D: 0.7, dodge: 0.05 }), G('body', 'plate', 'Dented plate', { D: 1.1, sb: 0.06 }), G('body', 'apron', 'Baker’s apron', { D: 0.7, aft: 0.04 }), G('body', 'fur', 'Bear fur', { hp: 0.16 }), G('body', 'gown', 'Wedding coat', { D: 0.8, h: 0.2 }),
    G('luck', 'ring', 'Curtain ring', { trip: 0.12 }), G('luck', 'coin', 'Two-headed coin', { rr1: 2 }), G('luck', 'tooth', 'Milk tooth', { all: 0.08 }), G('luck', 'clover', 'Pressed clover', { gold: 0.3, dodge: 0.03 }), G('luck', 'flask', 'Dented flask', { aft: 0.1 }), G('luck', 'spoon', 'Lucky spoon', { H: 1, over: 0.3 }), G('luck', 'candle', 'Candle stub', { F: 0.5, ash: 0.12 }), G('luck', 'feather', 'Goose feather', { B: 0.7, spare: 0.06 }), G('luck', 'horse', 'Horseshoe', { all: 0.05, sb: 0.05 }), G('luck', 'locket', 'Locket', { rev: 1 }, { rare: 1 }), G('luck', 'dice', 'Loaded die', { rr: 1 }, { rare: 1 }), G('luck', 'thimble', 'Thimble', { D: 0.7, keep: 0.2 }),
  ];
  HB.GR = {}; HB.GEAR.forEach((g) => { HB.GR[g.id] = g; });
  HB.SLOT = { hand: 'In hand', body: 'Worn', luck: 'In the pocket' };
  /* A level makes the capital letters bigger, and everything else a little better */
  HB.gearFx = (it) => { const g = HB.GR[it.id], o = {}; for (const k in g.fx) o[k] = 'SBFDH'.includes(k) ? Math.max(1, Math.round(g.fx[k] * (0.7 + Math.min(20, it.lv) * (k === 'S' ? 0.32 : 0.5) + Math.max(0, it.lv - 20) * 0.28))) : k === 'lit' ? Math.round(g.fx[k] * (0.6 + it.lv)) : k === 'rr' || k === 'rr1' || k === 'rev' ? g.fx[k] : Math.round(g.fx[k] * (1 + Math.min(it.lv, 30) * 0.05) * 100) / 100; return o; };

  /* ---------- The house. Gold is only good for this ---------- */
  HB.HALL = [
    { id: 'hearth', name: 'Hearth', max: 10, base: 40, per: { hp: 0.08 } }, { id: 'yard', name: 'Practice yard', max: 10, base: 40, per: { all: 0.07 } }, { id: 'gate', name: 'Gatehouse', max: 10, base: 36, per: { d: 0.08 } },
    { id: 'herbs', name: 'Herb garden', max: 6, base: 60, per: { h: 0.1, aft: 0.015 } }, { id: 'forge', name: 'Smithy', max: 6, base: 90, per: { mark: 1 } }, { id: 'pack', name: 'Pantry', max: 3, base: 160, grow: 3.4, note: 'A free pick before every road', per: {} },
    { id: 'box', name: 'Dice box', max: 2, base: 700, grow: 9, note: 'One more family die', per: {} }, { id: 'desk', name: 'Writing desk', max: 2, base: 250, grow: 7, note: 'Draw a reward again, once more each road', per: {} },
  ];
  HB.HL = {}; HB.HALL.forEach((h) => { HB.HL[h.id] = h; });
  HB.hallCost = (id, l) => Math.round(HB.HL[id].base * Math.pow(HB.HL[id].grow || 1.72, l));

  /* ---------- Places ---------- each with one thing its people do. `look` picks a drawing, see beasts.js */
  const E = (id, name, look, hp, atk, plan, o) => Object.assign({ id, name, look, hp, atk, plan }, o);
  /* Plans: a hit, m three quick hits, w wind up (the next hit is huge), g guard, k guard and hit, e get angrier, l heal, r rot, c freeze a die, y hide a die, u scare (one reroll less) */
  HB.REGIONS = [
    { id: 'green', name: 'Hollow Green', short: 'the Green', line: 'Your own woods, once.', rule: 'Wolves and thieves. Nothing clever.', foes: [E('wolf', 'Wolf', 'wolf', 0.8, 0.95, 'am'), E('boar', 'Boar', 'boar', 1.15, 0.9, 'wa'), E('thug', 'Hedge robber', 'robber', 1, 1, 'aga')], elite: E('dire', 'Toll taker', 'robber2', 1.9, 1.15, 'wak'), boss: E('mother', 'The Grey Mother', 'greywolf', 3.8, 1.15, 'amwe') },
    { id: 'marsh', name: 'Drownlow', short: 'Drownlow', line: 'The church is still down there. Some nights you hear the bell.', rule: 'Rot: hurts every turn, then halves. Hearts wash it off.', foes: [E('toad', 'Bell toad', 'toad', 1.1, 0.8, 'ra'), E('leech', 'Ditch leech', 'leech', 0.85, 0.85, 'ral'), E('snake', 'Reed snake', 'snake', 0.8, 1, 'ar')], elite: E('witch', 'Eel wife', 'witch', 1.8, 1, 'rwa'), boss: E('mud', 'Old Mudjaw', 'mudjaw', 4, 1.05, 'rawag') },
    { id: 'crow', name: 'Crowfell', short: 'Crowfell', line: 'Count your spoons when you leave.', rule: 'Thieves: they hide one of your dice for a turn.', foes: [E('crow', 'Spoon crow', 'crow', 0.75, 1, 'ya'), E('goat', 'Cliff goat', 'goat', 1.1, 1.05, 'wa'), E('cut', 'Cutpurse', 'robber3', 0.95, 1, 'yam')], elite: E('rook', 'The Rook', 'rook', 1.8, 1.1, 'yaw'), boss: E('magpie', 'The Magpie Queen', 'magpie', 3.9, 1.1, 'yamyw') },
    { id: 'iron', name: 'The Iron Road', short: 'the Iron Road', line: 'The miners left. What they built did not.', rule: 'Plated: guards itself every turn. Arrows and fire go through.', foes: [E('beetle', 'Rust beetle', 'beetle', 0.8, 0.9, 'ak', { plate: 0.65 }), E('guard', 'Empty armour', 'knight', 1, 1, 'aka', { plate: 0.8 }), E('cart', 'Ore golem', 'golem', 1.25, 0.95, 'wa', { plate: 0.6 })], elite: E('smith', 'The Night Shift', 'knight2', 1.7, 1.15, 'awk', { plate: 0.9 }), boss: E('foreman', 'The Foreman', 'foreman', 3.6, 1.15, 'wakea', { plate: 0.85 }) },
    { id: 'candle', name: 'Candlewood', short: 'Candlewood', line: 'Somebody lights them every evening.', rule: 'Fading: every other turn, swords do half, but arrows and fire do not care. A scare costs you a reroll.', foes: [E('ghost', 'Cold guest', 'ghost', 0.8, 1, 'au', { fade: 1 }), E('moth', 'Lamp moth', 'moth', 0.66, 0.95, 'ma', { fade: 1 }), E('stump', 'Walking stump', 'tree', 1.3, 0.95, 'gwa')], elite: E('widow', 'The Veiled One', 'widow', 1.5, 1.15, 'uaw', { fade: 1 }), boss: E('lamp', 'The Lamplighter', 'lamplighter', 3.35, 1.15, 'uamaw', { fade: 1 }) },
    { id: 'ember', name: 'Emberdown', short: 'Emberdown', line: 'The ground here is only a lid.', rule: 'They get angrier every few turns. Do not take long.', foes: [E('imp', 'Cinder imp', 'imp', 0.75, 1.05, 'mea'), E('newt', 'Fire newt', 'newt', 1, 1, 'rae'), E('hound', 'Ash hound', 'hound', 0.95, 1.1, 'ame')], elite: E('kiln', 'Kiln keeper', 'golem2', 1.9, 1.1, 'ewa'), boss: E('maw', 'Cindermaw', 'dragon', 4, 1.2, 'ermwa') },
    { id: 'white', name: 'The White Steps', short: 'the White Steps', line: 'Somebody very large used to live upstairs.', rule: 'Frost: a frozen die cannot be rerolled.', foes: [E('hare', 'Snow hare', 'hare', 0.75, 1, 'ca'), E('wisp', 'Frost wisp', 'wisp', 0.85, 1, 'cam'), E('yeti', 'Step yeti', 'yeti', 1.25, 1, 'cwa')], elite: E('maid', 'Ice maid', 'widow2', 1.8, 1.1, 'cwm'), boss: E('stair', 'The Stair King', 'stairking', 4, 1.15, 'cawcme') },
    { id: 'glass', name: 'Mirrormere', short: 'Mirrormere', line: 'Your reflection got here first.', rule: 'Mirrored: the bigger the bite you take, the harder the next blow. Fire and thorns do not count.', foes: [E('shard', 'Shard', 'shard', 0.8, 0.95, 'am', { mir: 1.1 }), E('fish', 'Mirror carp', 'fish', 0.95, 1, 'ag', { mir: 1.1 }), E('twin', 'Somebody like you', 'mirror', 1.1, 1, 'aka', { mir: 1.1, kind: 'lookalike' })], elite: E('glass', 'The Glazier', 'golem3', 1.8, 1.05, 'wka', { mir: 1.1 }), boss: E('other', 'The Other One', 'other', 3.8, 1.1, 'akmwa', { mir: 1.3 }) },
    { id: 'barrow', name: 'The Long Barrow', short: 'the Long Barrow', line: 'Your family has a plot here. It is getting full.', rule: 'Restless: whatever you put down gets up once more.', foes: [E('bones', 'Bones', 'skeleton', 0.8, 1, 'am', { rise: 0.35, kind: 'skeleton' }), E('dog', 'Grave dog', 'bonedog', 0.75, 1.05, 'ma', { rise: 0.35 }), E('kin', 'Forgotten cousin', 'kin', 0.95, 1.05, 'aua', { rise: 0.35 })], elite: E('sexton', 'The Sexton', 'widow3', 1.7, 1.15, 'uwa', { rise: 0.35 }), boss: E('barrowk', 'The First to Fall', 'barrowking', 3.4, 1.2, 'awmue', { rise: 0.4 }) },
    { id: 'last', name: 'The Last Hill', short: 'the Last Hill', line: 'You can see your own front door from here.', rule: 'They have learned from everybody else. The Doorman fights like the place that killed most of you.', foes: [E('page', 'Footman', 'footman', 0.95, 1.05, 'ack'), E('bear', 'Coat bearer', 'yeti2', 1.2, 1, 'rwa'), E('crier', 'Crier', 'ghost2', 0.85, 1.05, 'yum', { fade: 1 })], elite: E('valet', 'The Valet', 'knight3', 1.8, 1.15, 'awyk', { plate: 0.5 }), boss: E('door', 'The Doorman', 'doorman', 4, 1.2, 'awcyme', { plate: 0.35 }) },
  ];
  HB.GUEST = E('guest', 'The Guest', 'guest', 1, 1, 'awmcryue');
  HB.FOE = {}; HB.REGIONS.forEach((r, i) => [...r.foes, r.elite, r.boss].forEach((e) => { e.region = i; HB.FOE[e.id] = e; })); HB.FOE.guest = HB.GUEST; HB.GUEST.region = 10;
  HB.TAG = { plate: ['Plated', 'Guards itself every turn. Arrows and fire go through.'], fade: ['Fading', 'Every other turn, swords do half damage.'], mir: ['Mirrored', 'The more of its health you take in one turn, the harder its next blow. Fire and thorns do not count.'], rise: ['Restless', 'Gets up once more after it falls.'] };
  HB.NEM = ['Grusk', 'Old Marrow', 'Hob the Red', 'Nettle', 'Sallow', 'Gristle', 'One-Ear', 'Mother Ruin', 'Splinter', 'Tarn', 'Crooked Ned', 'Vetch', 'Black Annis', 'Morrow', 'Scab', 'Lady Teeth', 'Rust', 'Bittern', 'The Tall One', 'Wormwood', 'Cob', 'Pike', 'Sorrel', 'Thump'];

  /* ---------- Names and looks ---------- */
  HB.NAMES = 'Ada Alder Anselm Asta Bram Bryn Calla Cass Cedric Clove Corin Dagny Della Dorn Edda Edwin Elke Ember Esme Fenn Fergus Finch Flora Garrick Gilda Greta Gwen Hale Hazel Hollis Ida Ingrid Isolde Ivo Jonas Jory Juno Kester Kit Lark Leif Linnet Lorna Lowen Mabel Maeve Magnus Marlow Merrin Milo Mina Nell Nico Noor Odette Olwen Oren Orla Oswin Pax Perrin Petra Piers Quill Ragna Rhea Robin Rolf Rowan Runa Sable Sage Selma Senna Sigrid Silas Sorrel Stellan Tamsin Teagan Tess Theo Thora Tobin Ulla Una Vera Viggo Wendel Willa Wren Wynn Yara Yorick Zadie Zeno'.split(' ');
  HB.HOUSES = ['Thornwick', 'Applegarth', 'Holloway', 'Fairwether', 'Marlock', 'Oakenfold', 'Pennyroyal', 'Rookwood', 'Tanglewood', 'Underhill', 'Whitlock', 'Yarrow'];
  HB.COLOURS = [['Red', '#cf2f46', '#8d1732'], ['Blue', '#2f6fd6', '#1c4498'], ['Green', '#1f9160', '#0f5f41'], ['Plum', '#93409f', '#5f2470'], ['Orange', '#e0661f', '#9c3c0c'], ['Teal', '#11899a', '#085a68']];
  HB.CRESTS = ['Loaf', 'Hare', 'Oak', 'Key', 'Sun', 'Swan'];
  HB.GENE = { skin: 8, hair: 9, cut: 10, eye: 6, nose: 5, brow: 4, face: 4, mouth: 4, mark: 5, beard: 4 };

  /* ---------- On the road ---------- a: what you can do. Results are run by game.js */
  /* {kin} is somebody from the family wall and {rel} is what they were to this hero. min: from which place on. before: only while the Guest is still outside */
  const V = (id, title, text, ...a) => ({ id, title, text, a: a.map(([label, say, ...fx]) => ({ label, say, fx })) });
  HB.EVENTS = [
    V('well', 'A dry well', 'Something shiny at the bottom. The rope looks older than you are.', ['Climb down', 'The rope holds. Your knees complain.', { gold: 1.4, hp: -0.12 }], ['Shout into it', 'It shouts back your grandmother’s name. You feel braver.', { heal: 0.15 }]),
    V('hen', 'A hen in the road', 'It will not move. It looks at you as if it knows your family.', ['Wait for it', 'It takes until evening. You sleep well.', { heal: 0.25 }], ['Pick it up', 'It pecks. Underneath it, for some reason, a purse.', { gold: 1, hp: -0.06 }]),
    V('smith', 'A smith with no customers', 'The forge is hot and nobody has come for a week.', ['Work the bellows', 'By morning you have carved something new.', { forge: 1 }], ['Pay for the good stuff', 'Money well spent.', { gold: -1.2, forge: 2 }]),
    V('duel', 'An old soldier', 'Too old to fight, not too old to teach. The lesson costs a few bruises.', ['Take the lesson', 'It hurts. That is how you know it worked.', { hp: -0.12, lesson: 1 }], ['Share your supper', 'You both sleep better for it.', { heal: 0.2 }]),
    V('grave', 'A grave with your name', 'The dates are wrong. The spelling is right.', ['Dig', 'A box, and inside the box somebody’s best things.', { gear: 1, hp: -0.08 }], ['Leave a flower', 'You walk on lighter.', { max: 0.06 }]),
    V('twins', 'Two doors in a wall', 'There is no house behind it. One door is warm. One is humming.', ['The warm door', 'A kitchen. Nobody there. Soup on the stove.', { heal: 0.4 }], ['The humming door', 'It is dark, and something in there hums back.', { fight: 'elite' }]),
    V('cards', 'A card game at an inn', 'Three strangers, one empty stool.', ['Sit down', 'It comes down to the last hand.', { luck: [{ gold: 2.2 }, { gold: -0.9 }] }], ['Watch how they cheat', 'You learn a great deal.', { lesson: 1, gold: -0.3 }]),
    V('child', 'A lost child', 'The village is a day back the way you came.', ['Walk them home', 'The whole village comes out. Somebody presses a gift into your hands.', { gear: 1, renown: 12 }], ['Point the way', 'You look back twice.', { gold: 0.4 }]),
    V('mirror', 'A mirror in a tree', 'The person in it is a little stronger than you, and looks sorry about something.', ['Shake hands', 'Cold fingers. Something of theirs comes with you.', { trait: 1, hp: -0.1 }], ['Turn it round', 'Better not to know.', { heal: 0.1 }]),
    V('bell', 'The bell with no rope', 'It rings on its own when somebody from your family walks by.', ['Climb up and look', 'Names are scratched inside. You add yours.', { renown: 20 }], ['Take the clapper', 'It swings nicely.', { gearOf: 'mace' }]),
    V('fever', 'A fever', 'Three days in a barn with a blanket that smells of sheep.', ['Sweat it out', 'You come out thinner and harder.', { hp: -0.15, max: 0.1 }], ['Send for a doctor', 'The bill is worse than the fever.', { gold: -0.8, heal: 0.3 }]),
    V('statue', 'A statue of nobody', 'The plaque is blank. It holds out one stone hand.', ['Put a coin in it', 'The hand closes. You feel watched, kindly.', { gold: -0.6, lesson: 1 }], ['Put your hand in it', 'It squeezes back.', { luck: [{ max: 0.12 }, { hp: -0.15 }] }]),
    V('honey', 'Bees in a trunk', 'A very good trunk. A great many bees.', ['Reach in', 'Honey, regret, and somebody’s good clothes.', { hp: -0.15, gearSlot: 'body' }], ['Ask nicely', 'They let you have the honey.', { heal: 0.25 }]),
    Object.assign(V('letter', 'A letter for your great-grandchild', 'It is addressed in a neat hand to somebody who has not been born.', ['Open it', '“Not yet,” it says. There is a coin inside for the trouble.', { gold: 1 }], ['Carry it home', 'It goes in the drawer with the others.', { renown: 15 }]), { before: 1 }),
    V('bridge', 'A toll bridge', 'The troll wants gold, or a good story about your family.', ['Pay', 'Fair is fair.', { gold: -0.5, heal: 0.15 }], ['Tell the story', 'The troll cries, then asks you to stop.', { renown: 14, hp: -0.04 }]),
    V('cat', 'A cat that will not leave', 'It has been following you since the last village.', ['Feed it', 'It brings you something in the morning. You decide not to ask whose it was.', { gearSlot: 'luck' }], ['Keep walking', 'It follows anyway. It is good company.', { heal: 0.15 }]),
    Object.assign(V('chair', 'A chair in a field', 'Just a chair, facing the road, as if somebody had been waiting for you to go by.', ['Sit in it', 'It is still warm.', { heal: 0.3, chair: 1 }], ['Set it upright and go', 'You could swear it creaks behind you.', { renown: 10, chair: 1 }]), { before: 1 }),
    V('fire', 'Smoke on the hill', 'A farmhouse, burning. People shouting.', ['Run in', 'Everybody out. Your eyebrows will grow back.', { hp: -0.18, renown: 25 }], ['Fetch water', 'You save half the barn and most of the pigs.', { renown: 8, gold: 0.5 }]),
    Object.assign(V('coat', 'An old woman in a good coat', '“{kin} carried me out of a fire,” she says. “Your {rel}. I was four. I have kept the coat.”', ['Take the coat', 'It fits. It smells of smoke and lavender.', { gearSlot: 'body' }], ['Tell her to keep it', 'She tells the whole village who you are.', { renown: 24, heal: 0.15 }]), { kin: 'any' }),
    Object.assign(V('song', 'They are singing about {kin}', 'Most of it is wrong. The tune is good.', ['Correct them', 'They sing it again, properly. You learn something about {kin}.', { lesson: 1, renown: 6 }], ['Join in', 'You sing until your throat hurts and somebody pays for everything.', { heal: 0.35 }]), { kin: 'any' }),
    Object.assign(V('debt', '{kin} owes me money', 'The innkeeper has a slate with your {rel}’s name on it, and a very long memory.', ['Pay it off', 'The slate is wiped. So is a small shame you did not know you had.', { gold: -0.7, renown: 26 }], ['Work it off', 'Three days of dishes. Your arms have never been stronger.', { max: 0.08, hp: -0.05 }]), { kin: 'any' }),
    Object.assign(V('cairn', 'A pile of stones', 'Somebody has written {kin} on the top one. This must be where it happened.', ['Add a stone', 'You stand there for a while. Then you stand up straighter.', { max: 0.1 }], ['Look underneath', 'A thing wrapped in oilcloth. “For whoever comes looking.”', { gear: 1 }]), { kin: 'fell' }),
    Object.assign(V('sword', '{kin}’s last stand', 'The ground is still churned up. Whatever killed your {rel} left tracks, and they are fresh.', ['Follow them', 'It was expecting you.', { fight: 'elite' }], ['Study the ground', 'You see what {kin} did wrong. You will not do it.', { lesson: 1 }]), { kin: 'fell', min: 1 }),
    Object.assign(V('bench', 'A bench with a view', '{kin} built it on the way home, says the plaque, “for tired people”.', ['Sit down', 'Your {rel} knew exactly how high a bench should be.', { heal: 0.45 }], ['Mend the leg', 'You carve while you are at it.', { forge: 1 }]), { kin: 'retired' }),
    Object.assign(V('notes', '{kin}’s notebook', 'It was in a drawer at the inn for years. Half of it is recipes.', ['Read the other half', 'Your {rel} had opinions about everything, and most of them were right.', { lesson: 1, hp: -0.04 }], ['Read the recipes', 'You cook the whole book.', { heal: 0.2, max: 0.04 }]), { kin: 'retired', min: 2 }),
    Object.assign(V('double', 'You look just like {kin}', 'An old man drops his cup when you come in.', ['Say you are', '“I knew it,” he says, and gives back what he borrowed.', { gold: 1.8 }], ['Say who you are', 'He tells you about your {rel} until the fire is out.', { trait: 1 }]), { kin: 'any', min: 3 }),
    Object.assign(V('wind', 'A door in the wind', 'It stands in its frame on an empty moor. Somebody is knocking on the other side.', ['Open it', 'Nobody. But it is warmer after that, all the way.', { max: 0.08, chair: 1 }], ['Knock back', 'A pause. Then, very politely, one more knock.', { heal: 0.25, renown: 10 }]), { min: 3, before: 1 }),
    Object.assign(V('scales', 'A merchant of years', 'She has a set of scales and no prices. “I buy bruises,” she says.', ['Sell her some', 'It hurts to give them up. The gold is real.', { hp: -0.2, gold: 2.4 }], ['Buy one back', 'It is one of {kin}’s. You feel it, and what it taught.', { gold: -1, lesson: 1, max: 0.05 }]), { kin: 'any', min: 4 }),
    Object.assign(V('march', 'An army with no sides', 'They have been marching since before anybody’s grandparents. They would like to stop.', ['March with them', 'You learn to sleep walking. It is more useful than it sounds.', { lesson: 1, heal: 0.1 }], ['Tell them it is over', 'Somebody had to say it. They leave their things in a neat row.', { gear: 1, renown: 10 }]), { min: 5 }),
    Object.assign(V('snowman', 'A snowman that was not there yesterday', 'It has your family’s nose.', ['Give it your scarf', 'In the morning the scarf is on you again, and dry.', { heal: 0.35 }], ['Look behind it', 'Small footprints, going round and round your camp. Something was left for you.', { gearSlot: 'luck', hp: -0.05 }]), { min: 5, before: 1 }),
    Object.assign(V('school', 'A school of one', 'One teacher, one desk, forty years without a pupil.', ['Take the test', 'You do not pass. You do learn.', { hp: -0.14, lesson: 1, forge: 1 }], ['Teach her something', 'She writes your name on the board and does not rub it out.', { renown: 30 }]), { min: 6 }),
    Object.assign(V('stair', 'Steps going down', 'Every step has a name on it. You know the last few.', ['Go down to the first', 'It is a long way. {kin} walked some of it with you, or somebody did.', { max: 0.14, hp: -0.12 }], ['Sit on {kin}’s', 'Your {rel} never did like it quiet. You talk until it is light.', { heal: 0.5 }]), { kin: 'fell', min: 7 }),
  ];
  HB.REL = (n) => ['', 'parent', 'grandparent', 'great-grandparent'][n] || 'ancestor';
  /* Each step of a harder winter also changes a rule. They add up */
  HB.WINTERS = ['Grudges hit harder', 'There may be no fire before the last stop', 'One suitor fewer at the feast', 'Bosses start behind a guard', 'Campfires heal a third less', 'The Guest is angry from the start'];
  /* What an ancestor says when you call on them in a fight */
  HB.CALLS = ['“Mind the left one.”', '“Not like that. Like this.”', '“I have been waiting for you to ask.”', '“Again. With your whole arm.”', '“Is that my coat?”', '“I remember this one.”', '“Stand up straight, love.”', '“Together, then.”', '“Tell them who sent you.”', '“You have my hands.”'];
  HB.CALLS_FELL = ['“Not this time.”', '“This one is for me.”', '“I only made one mistake. Watch.”', '“Do not end up on the wall yet.”'];

  /* ---------- House rules: one of three, every ten generations. For good ---------- */
  HB.RULES = [
    T('lesson', 'Nobody leaves without a lesson', { les: 1 }), T('pay', 'We get paid first', { pay1: 3 }), T('voices', 'We talk to the portraits', { call: 1 }), T('grave', 'The dead get a say', { last: 1 }), T('maps', 'We draw maps', { scout: 0.15 }), T('polish', 'We oil what we own', { up: 1 }),
    T('name', 'We say their names', { kin: 0.25, big: 0.06 }), T('fire', 'We stop when we are tired', { camp: 0.5, aft: 0.04 }), T('pie', 'Everybody gets seconds', { hp: 0.15 }), T('first', 'We hit first', { first: 0.3 }), T('count', 'We count our dice', { trip: 0.15 }), T('door', 'We never lock the pantry', { over: 0.25, h: 0.15 }),
  ];
  HB.RU = {}; HB.RULES.forEach((t) => { t.max = 1; HB.RU[t.id] = t; });
  HB.TENS = { 10: ['Ten portraits', 'The wall is getting crowded. The family sits down and agrees on something.'], 20: ['Twenty portraits', 'There are people in this village who are named after you.'], 30: ['Thirty portraits', 'Nobody alive remembers the first ten. The dice do.'], 40: ['Forty portraits', 'The snow comes earlier every year. The family decides what else it stands for.'] };

  /* ---------- What the ten places teach you ---------- the truth about the founder, one piece at a time */
  HB.TRUTHS = [
    ['The wolf had a collar once.', 'There is a brass plate on it, worn thin. “Property of nobody,” it says. “Please feed.”', 'That winter took everything, the old people say. Then somebody knocked at your family’s door with bread.'],
    ['There is a pew under the water with your name on it.', 'Scratched in the wood beside it: “They came in from the snow and asked for nothing but a chair.”'],
    ['The Queen kept a spoon from your kitchen.', 'She stole it from a table laid for six. Your family has always said there were five of them that winter.'],
    ['The Foreman’s ledger goes back further than the mine.', '“One stove, one winter’s coal, for the house on the hill. Paid in full by a stranger. Asked for in return: a place at the table.”'],
    ['The Lamplighter was hired.', '“Keep the road lit,” said the note. “I will be walking back this way. I do not want to frighten the children.”'],
    ['The dragon was only guarding a letter.', '“I sent bread. I sent coal. In spring I came to sit down, and your founder shut the door and slid the bolt.”'],
    ['The Stair King knew the stranger.', '“Not wicked,” he says, coming apart. “Patient. It does not count your children to frighten you. It counts them because it likes them.”'],
    ['The Other One has your face, and tells you what your family never did.', '“They were not afraid of the stranger. They were ashamed. You cannot look at somebody you owe that much.”'],
    ['The First to Fall is the one who slid the bolt.', '“I bolted the door,” says the founder. “It is such a small thing, a door. Do not make fifty children stand behind it.”'],
    ['The Doorman puts down his keys.', '“It will knock, you know. It always knocks. Nobody has ever asked it in.”'],
  ];
  HB.CHAIR = [
    'There is an empty chair at the long table. Nobody remembers who it was for.', 'Somebody has dusted the empty chair again.', 'The empty chair has been moved a little closer to the fire.', 'The children are told not to sit in it. Nobody says why.',
    'On cold nights there is snow on the seat, and no window open.', 'The dog will not lie under it. The cat will lie nowhere else.', 'Somebody has carved a tally under the seat. It matches the portraits.', 'The chair creaks at supper, the way chairs do when somebody sits down.',
    'It has been set for the last three suppers. Nobody admits to it.', 'There are footprints outside the door, all of them facing in.', 'You can hear breathing on the other side of the door. It is not angry breathing.', 'Tomorrow there will be a knock.',
  ];
  /* Every other generation the hall talks about something else */
  HB.HOMELY = ['Somebody has put a hen in the good chair. Nobody will say who.', 'The roof leaks in one place. The family calls it the pond.', 'There is an argument about whose turn it is to sharpen things.', 'The baby has the family nose. Everybody is very sorry.', 'Your cousin has started a song about you. It has four verses already, and you have not left yet.', 'Someone has written “good luck” in the flour.', 'The dice are on the mantelpiece, where they have always been. They are warm.', 'There is pie. There is always pie on the day somebody leaves.', 'The old sword over the fire has been polished again. It is the wrong sword.', 'It smells of bread, wet dog and boot wax.', 'The children have drawn you with a much bigger sword.', 'Somebody has knitted you a scarf. It is very long.'];
  /* Once the fiftieth has come of age, or the Guest has been dealt with, the chair has other things to say */
  HB.CHAIR_NOW = { last: ['Everybody is home. Nobody has touched supper. Everybody is looking at the door.'], wait: ['It did not let itself in. It is sitting on the step, with its back to the door, waiting for one of you.', 'Somebody left a bowl of soup on the step last night. This morning the bowl was clean, and washed.'],
    chair: ['The chair is taken. It eats very little, and always offers to wash up.', 'It has taught the smallest ones to play cards. It lets them win, every fourth time.', 'It knows the name of everybody on the wall. Some evenings it tells the children what they were like.', 'The dog sleeps on its feet.'], door: ['The chair is still empty. The door is still shut. It is very quiet these days.', 'Somebody left bread on the step. In the morning it was gone.', 'Sometimes, late, there is a small creak outside, like somebody sitting down on a step.'] };
  HB.INTRO = [
    ['The winter the bread ran out, somebody knocked at your family’s door.', 'Your founder looked out, and slid the bolt.'],
    ['“That’s all right,” said the voice outside. “I can wait.”', '“I will count fifty of your children. Then I will let myself in.”'],
    ['You have fifty generations to get ready.', 'Nobody lives that long. That is what children are for.'],
  ];
  HB.WAIT = ['It did not come in.', 'It could have. The door was open, and there was nobody left standing.', 'It sat down on the step instead. It seems it can wait a little longer.'];
  HB.READY = ['The road is safe now, from the front gate to the last hill.', 'You can meet the Guest whenever you like. You do not have to wait for the fiftieth.', 'But if anybody still carries a grudge, settle it first. Nobody opens a door well with a full fist.'];
  HB.ENDS = {
    door: { name: 'The door holds', lines: ['The knocking stops.', 'In the morning there is a coat on the step, very old, neatly folded. There is bread in the pocket. It is still warm.', 'Your family keeps the house, and the name, and the door shut. There is still an empty chair. People still do not say why.'] },
    chair: { name: 'A place at the table', lines: ['You slide back the bolt.', 'It is smaller than you expected. It has snow on its shoulders. It looks at the chair for a long time before it sits down.', '“I counted {n} of you,” it says. “I got to know every one. Through the door.” Somebody passes the bread.'] },
  };

  /* ---------- Songs: things worth singing about ---------- */
  const A = (id, name, text, ok) => ({ id, name, text, ok });
  HB.SONGS = [
    A('first', 'The first of many', 'Finish a life', (s) => s.line.length >= 1), A('wed', 'Rice in the hair', 'Marry somebody', (s) => s.n.wed >= 1), A('ten', 'Ten portraits', 'Reach the tenth generation', (s) => s.gen >= 10), A('half', 'Halfway up the stairs', 'Reach the 25th generation', (s) => s.gen >= 25), A('fifty', 'The fiftieth child', 'Reach the 50th generation', (s) => s.gen >= 50),
    A('home', 'Home for supper', 'Retire five heroes', (s) => s.n.retired >= 5), A('old', 'Slippers', 'Retire twenty heroes', (s) => s.n.retired >= 20), A('rev', 'Give that back', 'Settle a grudge', (s) => s.n.grudge >= 1), A('rev5', 'We never forget', 'Settle eight grudges', (s) => s.n.grudge >= 8),
    A('four', 'Four of a kind', 'Roll four of a symbol', (s) => s.n.best >= 4), A('five', 'Five of a kind', 'Roll five of a symbol', (s) => s.n.best >= 5), A('six', 'Nobody will believe this', 'Roll six of a symbol', (s) => s.n.best >= 6), A('hit', 'A hundred in one go', 'Deal 100 damage in one turn', (s) => s.n.hit >= 100), A('hit2', 'They heard it in the village', 'Deal 1,000 damage in one turn', (s) => s.n.hit >= 1000),
    A('r1', 'The woods are ours', 'Free Hollow Green', (s) => s.freed >= 1), A('r5', 'Lights out', 'Free five places', (s) => s.freed >= 5), A('r10', 'The whole map', 'Free all ten places', (s) => s.freed >= 10), A('blood', 'It runs in the family', 'Have a hero with a level three trait', (s) => s.n.trait3 >= 1), A('pure', 'Good stock', 'Have a hero with four good traits', (s) => s.n.good4 >= 1),
    A('carve', 'No blanks left', 'Carve over every blank on the family dice', (s) => !s.dice.some((d) => d.some((f) => f.t === 'x'))), A('sig', 'Everybody signed', 'Have 20 different ancestors on the dice', (s) => new Set(s.dice.flat().map((f) => f.g).filter(Boolean)).size >= 20), A('heir', 'Older than the house', 'Carry one thing for ten generations', (s) => s.n.carry >= 10), A('close', 'By a whisker', 'Win a fight with one health left', (s) => s.n.whisker >= 1), A('rich', 'Money under the floor', 'Hold 5,000 gold', (s) => s.gold >= 5000),
    A('foes', 'Know them all', 'Beat every kind of enemy once', (s) => Object.keys(s.seen).filter((k) => k !== 'guest').length >= 50), A('door', 'The door holds', 'Send the Guest away', (s) => s.ends.includes('door')), A('chair', 'A place at the table', 'Ask the Guest in', (s) => s.ends.includes('chair')), A('chaired', 'Still warm', 'Find the chair in the field', (s) => s.n.chair >= 1),
  ];
})(typeof globalThis !== 'undefined' ? globalThis : this);
