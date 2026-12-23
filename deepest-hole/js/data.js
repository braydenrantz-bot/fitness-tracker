/* Deepest Hole: all the content and tuning numbers.
   Nothing in this file touches the page, so it also loads in Node for tests. */
(function (root) {
  'use strict';
  const DH = (root.DH = root.DH || {});

  /* ---------- World size ---------- */
  DH.W = 61;          // columns
  DH.H = 1000;        // rows, one per metre
  DH.CX = 30;         // the main shaft's column
  DH.LAYER = 100;     // metres per layer
  DH.GEN_VERSION = 2; // bump when generation changes: old saves keep progress, not tunnels

  /* ---------- Cell types ---------- */
  const C = (DH.C = {
    EMPTY: 0, DIRT: 1, HARD: 2, BEDROCK: 3, BOULDER: 4, SPORE: 5, FIREDAMP: 6, LAVA: 7,
    OBSIDIAN: 8, ICE: 9, BRICK: 10, POT: 11, CHEST: 12, GLOW: 13, CRUSHER: 14, STATUE_R: 15,
    STATUE_L: 16, HATCH: 17, LAST: 18, RIB: 19,
    RELIC: 30,  // 30..59, one per relic
    PAGE: 60,   // 60..69, one per layer
    ORE: 100,   // 100..129, three per layer
  });
  DH.isOre = (t) => t >= C.ORE && t < C.ORE + 30;
  DH.isRelic = (t) => t >= C.RELIC && t < C.RELIC + 30;
  DH.isPage = (t) => t >= C.PAGE && t < C.PAGE + 10;

  /* ---------- Layers ----------
     pal: base/dark/light = the soil, back = the wall behind dug tunnels, rim = lit edges,
     hard = tough rock, fog = what the dark looks like, glow = the layer's light source */
  DH.BIOMES = [
    {
      id: 'topsoil', name: 'Topsoil', line: 'Roots, worms and things people dropped.',
      pal: { base: '#8b5336', dark: '#6d3d2b', light: '#a96a41', back: '#452620', back2: '#38201d', rim: '#dc9d5f', hard: '#8e8791', hard2: '#6a6371', fog: '#1d0f18', glow: '#ffe08a' },
      drain: 1, hardT: 0.76, caveT: 0.85, glowName: 'Glow-worms',
    },
    {
      id: 'clay', name: "Potter's Clay", line: 'Loose boulders. Look up before you dig.',
      pal: { base: '#cf6240', dark: '#a84831', light: '#e98458', back: '#5c2429', back2: '#4b1c24', rim: '#ffb27c', hard: '#8f4a4c', hard2: '#6e353d', fog: '#210c17', glow: '#ffb057' },
      drain: 1, hardT: 0.73, caveT: 0.81, glowName: 'Kiln ember',
    },
    {
      id: 'glowcap', name: 'Glowcap Hollow', line: 'Break a glowcap for light. Leave the puffballs alone.',
      pal: { base: '#5d3b8c', dark: '#462a6e', light: '#7c55b0', back: '#26164a', back2: '#1d103b', rim: '#ab86e0', hard: '#4a5a8f', hard2: '#35426f', fog: '#0f0722', glow: '#5ff2d6' },
      drain: 1, hardT: 0.72, caveT: 0.72, glowName: 'Glowcap',
    },
    {
      id: 'boneyard', name: 'The Boneyard', line: 'The ribs overhead are loose. Walk under one and it drops. Keep moving.',
      pal: { base: '#a59b72', dark: '#827a58', light: '#c6bd92', back: '#3a382f', back2: '#2e2c26', rim: '#ebe3bd', hard: '#efe6cd', hard2: '#c2b595', fog: '#15130f', glow: '#ffeaa6' },
      drain: 1, hardT: 0.71, caveT: 0.75, glowName: 'Marrow lamp',
    },
    {
      id: 'frost', name: 'Frostvein', line: 'Blue ice shatters in one go. The cold eats light.',
      pal: { base: '#6cadd3', dark: '#4a86b4', light: '#9ed3ec', back: '#1f3d63', back2: '#183152', rim: '#e2f7ff', hard: '#4a6f9c', hard2: '#365680', fog: '#081527', glow: '#ff9e6b' },
      drain: 1.3, hardT: 0.72, caveT: 0.76, glowName: 'Ember geode',
    },
    {
      id: 'city', name: 'The Sunken City', line: 'The statues are still on duty.',
      pal: { base: '#23847c', dark: '#17635f', light: '#3aa598', back: '#0f383d', back2: '#0b2c31', rim: '#7fe0c8', hard: '#5a6f74', hard2: '#435559', fog: '#04161a', glow: '#ffd76a' },
      drain: 1, hardT: 0.73, caveT: 0.8, glowName: 'Street lamp',
    },
    {
      id: 'furnace', name: 'The Furnace', line: 'Cracked rock is full of gas. Lava runs downhill. A bomb turns it to stone.',
      pal: { base: '#74303a', dark: '#54212e', light: '#9c4540', back: '#2c121d', back2: '#220d17', rim: '#ff8a55', hard: '#3f3545', hard2: '#2c2433', fog: '#160509', glow: '#8fe9ff' },
      drain: 1, hardT: 0.7, caveT: 0.77, glowName: 'Cool spring',
    },
    {
      id: 'clockwork', name: 'The Clockwork', line: 'Presses fall on the beat. Count, then run.',
      pal: { base: '#a8782f', dark: '#7f5723', light: '#cf9d47', back: '#22302f', back2: '#1a2626', rim: '#ffd98a', hard: '#55705f', hard2: '#3e5548', fog: '#0a1210', glow: '#b8ffcf' },
      drain: 1, hardT: 0.7, caveT: 0.82, glowName: 'Spring cell',
    },
    {
      id: 'night', name: 'The Night Below', line: 'There is sky down here. Something drifts in it.',
      pal: { base: '#36429a', dark: '#28317a', light: '#5463c6', back: '#0d0f33', back2: '#0a0b28', rim: '#94a4ff', hard: '#5b4a9e', hard2: '#43367c', fog: '#04041a', glow: '#fff6c2' },
      drain: 1.1, hardT: 0.72, caveT: 0.64, glowName: 'Little star',
    },
    {
      id: 'underside', name: 'The Underside', line: 'Up is down now. Mind the falling rocks. They fall up.',
      pal: { base: '#e593a4', dark: '#c66f90', light: '#ffc0b8', back: '#8fd0de', back2: '#a8dce2', rim: '#fff1d6', hard: '#a876b8', hard2: '#8559a0', fog: '#fbe9ee', glow: '#ffd24a' },
      drain: 1, hardT: 0.72, caveT: 0.75, glowName: 'Sunbeam',
    },
  ];

  /* ---------- Ores: three per layer (common, uncommon, rare) ----------
     shape picks the drawing, so every ore can be told apart without colour */
  const O = (name, shape, c1, c2, c3) => ({ name, shape, c1, c2, c3 });
  DH.ORES = [
    O('Copper', 'nugget', '#f08a4b', '#b5532a', '#ffd0a1'), O('Amber', 'drop', '#ffb52e', '#c97a10', '#ffeaa8'), O('Moss agate', 'round', '#6fbf73', '#3d7d4c', '#d5f5c8'),
    O('Iron', 'cube', '#c3b8c4', '#837688', '#f3ecf4'), O('Carnelian', 'hex', '#ff5a3c', '#a82a26', '#ffb8a0'), O('Fire opal', 'swirl', '#ff9e5e', '#d8436b', '#fff0c2'),
    O('Silver', 'nugget', '#dfe6f0', '#8e9bb5', '#ffffff'), O('Glowpearl', 'round', '#8ff7e0', '#33b5a5', '#ffffff'), O('Amethyst', 'shard', '#c77dff', '#7b3fc4', '#f0d6ff'),
    O('Gold', 'nugget', '#ffd23f', '#c48a12', '#fff3b8'), O('Jet', 'hex', '#4b4358', '#231d2e', '#a79fba'), O('Moonstone', 'moon', '#dfe9ff', '#93a5d6', '#ffffff'),
    O('Cobalt', 'cube', '#3f7bff', '#1f459f', '#b3ccff'), O('Aquamarine', 'drop', '#4fe3e6', '#1f97a8', '#d9ffff'), O('Sapphire', 'hex', '#2c55e8', '#152c8c', '#9db6ff'),
    O('Turquoise', 'round', '#3fd6c1', '#1a8a86', '#c8fff2'), O('Emerald', 'hex', '#2fd06b', '#12804a', '#b7ffcb'), O('Oracle stone', 'eye', '#f7e27a', '#b08a2a', '#ffffff'),
    O('Obsidian', 'shard', '#6b5a80', '#2a2036', '#c9b8e6'), O('Ruby', 'hex', '#ff3355', '#9c1236', '#ffb0bd'), O('Emberheart', 'flame', '#ff8a1f', '#d1301c', '#ffef9a'),
    O('Brassite', 'cog', '#f2c14e', '#a8761f', '#fff0bf'), O('Quicksilver', 'drop', '#d5dee6', '#7f909e', '#ffffff'), O('Chronite', 'hourglass', '#7dffb2', '#2b9a72', '#e5ffef'),
    O('Star iron', 'cube', '#9aa7ff', '#4c55b8', '#e6e9ff'), O('Diamond', 'gem', '#c9f4ff', '#6fb7e8', '#ffffff'), O('Fallen star', 'star', '#fff3a0', '#e8b83a', '#ffffff'),
    O('Dawnstone', 'sun', '#ffc23d', '#e2773a', '#fff4c9'), O('Memory glass', 'pane', '#b9f0ff', '#7c8ff0', '#ffffff'), O('First light', 'star', '#ffffff', '#ff9fc0', '#fffbe0'),
  ];
  const MANY = { 8: 'amethysts', 5: 'fire opals', 7: 'glowpearls', 11: 'moonstones', 13: 'aquamarines', 14: 'sapphires', 16: 'emeralds', 17: 'oracle stones', 19: 'rubies', 20: 'emberhearts', 25: 'diamonds', 26: 'fallen stars', 27: 'dawnstones' };
  DH.oreWord = (i, n) => (n !== 1 && MANY[i]) || DH.ORES[i].name.toLowerCase();
  DH.VALUE = [5, 11, 23, 48, 100, 210, 440, 920, 1950, 4100];
  const RARITY = [1, 2.6, 7];
  DH.oreLayer = (i) => (i / 3) | 0;
  DH.oreValue = (i) => Math.round(DH.VALUE[(i / 3) | 0] * RARITY[i % 3]);

  /* ---------- Upgrades ----------
     at: best depth needed before the shop shows it */
  const DRILLS = ['Rusty hand drill', 'Oiled hand drill', 'Copper auger', 'Iron auger', 'Steel twist', 'Silver corkscrew', 'Gold tooth',
    'Jawbreaker', 'Cold snap', 'Frostbite', 'Brass worm', 'Emerald fang', 'Red hot borer', 'Obsidian lance', 'Clockwork borer', 'Mainspring',
    'Meteor bit', 'Starcutter', 'Dawnbreaker', 'Sunrise', 'The last drill'];
  const NOSE = [0, 4, 5, 6, 7.5, 9, 11, 13, 16];
  DH.UPGRADES = [
    { id: 'drill', name: 'Drill', max: 20, base: 32, grow: 1.52, ramp: 1.25, heat: 3, at: 0, tiers: DRILLS, does: 'Digs faster', val: (l) => Math.pow(1.8, l), show: (l) => 'Power ' + DH.short(Math.pow(1.8, l) * 10) },
    { id: 'lantern', name: 'Lantern', max: 20, base: 26, grow: 1.5, ramp: 1.2, heat: 3, at: 0, does: 'Burns longer, shines further', val: (l) => 38 + 8 * l, show: (l) => Math.round(38 + 8 * l) + ' s of light' },
    { id: 'bag', name: 'Satchel', max: 15, base: 22, grow: 1.66, ramp: 1.2, heat: 3, at: 0, does: 'Carries more ore', val: (l) => 14 + 7 * l, show: (l) => (14 + 7 * l) + ' ore' },
    { id: 'claws', name: 'Claws', max: 10, base: 70, grow: 2.7, heat: 2, at: 30, does: 'Move faster through tunnels', val: (l) => 6.4 * (1 + 0.1 * l), show: (l) => (100 + 10 * l) + '% speed' },
    { id: 'nose', name: 'Nose', max: 8, base: 95, grow: 3.1, heat: 2, at: 40, does: 'Smells ore through the dark, and relics from further off', val: (l) => NOSE[l], show: (l) => (l ? 'Sniffs ' + NOSE[l] + ' m' : 'Blocked') },
    { id: 'hat', name: 'Hard hat', max: 8, base: 180, grow: 3.0, heat: 2, at: 100, does: 'Hazards cost less light', val: (l) => 1 - 0.09 * l, show: (l) => (l ? '-' + 9 * l + '% damage' : 'No padding') },
    { id: 'rush', name: 'Rush coil', max: 8, base: 140, grow: 3.0, heat: 2, at: 60, does: 'Rush lasts longer, charges sooner', val: (l) => 4 + 0.5 * l, show: (l) => (4 + 0.5 * l).toFixed(1) + ' s rush' },
    { id: 'charm', name: 'Lucky charm', max: 8, base: 320, grow: 2.9, heat: 2, at: 120, does: 'Chance of double ore', val: (l) => 0.05 * l, show: (l) => 5 * l + '% double ore' },
    { id: 'belt', name: 'Tool belt', max: 6, base: 180, grow: 3.4, heat: 2, at: 100, does: 'Hold more bombs and jars, bigger blasts', val: (l) => l, show: (l) => (3 + l) + ' bombs, ' + (2 + (l >> 1)) + ' jars' },
    { id: 'tube', name: 'Parcel tube', max: 1, base: 6500, grow: 1, at: 300, does: 'Depots sell your ore for you', val: (l) => l, show: (l) => (l ? 'Installed' : 'Not installed') },
  ];
  DH.UP = {};
  DH.UPGRADES.forEach((u) => { DH.UP[u.id] = u; });
  DH.upCost = (id, l) => {
    const u = DH.UP[id];
    // cheap to start, then prices warm up over the first four levels
    const raw = u.base * Math.pow(u.grow, l) * Math.pow(1 + l, u.ramp || 0) * (1 + (u.heat || 0) * Math.pow(Math.min(1, l / 4), 2));
    const mag = Math.pow(10, Math.max(0, Math.floor(Math.log10(raw)) - 1));
    return Math.round(raw / mag) * mag;
  };
  DH.lightRadius = (l) => 3.7 + 0.24 * l;

  /* Seconds of drilling for plain soil at power 1. Everything else is a multiple. */
  DH.hardness = (y) => 0.5 * Math.pow(2.88, Math.max(0, y) / 100);
  DH.TOUGH = {};
  DH.TOUGH[C.DIRT] = 1; DH.TOUGH[C.HARD] = 2.6; DH.TOUGH[C.BOULDER] = 2.4; DH.TOUGH[C.SPORE] = 1;
  DH.TOUGH[C.FIREDAMP] = 1; DH.TOUGH[C.OBSIDIAN] = 2.2; DH.TOUGH[C.ICE] = 0.55; DH.TOUGH[C.BRICK] = 2;
  DH.TOUGH[C.POT] = 0.5; DH.TOUGH[C.CHEST] = 0.8; DH.TOUGH[C.GLOW] = 0.45; DH.TOUGH[C.CRUSHER] = 4;
  DH.TOUGH[C.STATUE_R] = 3; DH.TOUGH[C.STATUE_L] = 3; DH.TOUGH[C.LAST] = 1; DH.TOUGH[C.RIB] = 1.2;

  /* ---------- Relics: three per layer ---------- */
  const R = (id, name, text) => ({ id, name, text });
  DH.RELICS = [
    R('boot-l', 'Left boot', 'Size: tiny. It fits.'),
    R('whistle', 'Tin whistle', 'Plays one note. Three gardens over, a dog stops barking.'),
    R('marble', 'Marble', 'The swirl inside was going the other way yesterday.'),
    R('teapot', 'Cracked teapot', 'Still warm. That cannot be right.'),
    R('bowl', 'Thumbprint bowl', 'You press your thumb into the print. Perfect match.'),
    R('whale', 'Clay whale', 'Someone was homesick for an ocean.'),
    R('jar', 'Jar of dark', 'Do not open. It is very full.'),
    R('lute', 'Mushroom lute', 'Goes out of tune when it rains, which it does not.'),
    R('umbrella', 'Umbrella', 'Nobody needs one down here. It is wet.'),
    R('tooth', 'Enormous tooth', 'Somebody is still looking for this.'),
    R('wishbone', 'Wishbone', 'Already wished on.'),
    R('saddle', 'Tiny saddle', 'So something down here got ridden. By someone your size.'),
    R('ice-clock', 'Frozen clock', 'Stopped at the exact time you found it.'),
    R('mitten', 'One mitten', 'The other one has been on your doorstep all week.'),
    R('globe', 'Snow globe', 'A small house. A small garden. A small hole.'),
    R('key', 'Door key', 'Fits your front door. You checked twice.'),
    R('postcard', 'Stone postcard', 'It says: wish you were here. It is addressed to here.'),
    R('crown', 'Small crown', 'Fern is going to want this.'),
    R('letter', 'Scorched letter', '"Dear Pip," and after that it is all burn marks.'),
    R('kettle', "Dragon's kettle", 'Boils if you look at it sternly.'),
    R('candle', 'Stubborn candle', 'You have blown it out four times.'),
    R('alarm', 'Alarm clock', 'Set for tomorrow morning.'),
    R('tuesday', 'Spare Tuesday', 'A brass drawer with a whole day folded up inside.'),
    R('toy', 'Wind-up mole', 'It digs down. Turn it over and it still digs down.'),
    R('constellation', 'Bottled constellation', 'Shaped like a mole, if you squint.'),
    R('moon', 'Moon crumb', 'Tastes of chalk. You are not proud of knowing that.'),
    R('nightlight', 'Night light', 'Shaped like your house. One window is lit.'),
    R('boot-r', 'Right boot', 'Size: tiny. Now you have the pair.'),
    R('signatures', 'Page of signatures', 'Somebody practising your name until it looked like yours.'),
    R('doorbell', 'Doorbell', 'It rings upstairs. Upstairs is down.'),
  ];
  /* Finishing a layer's three relics earns a permanent perk */
  DH.SETS = [
    { id: 'val', amt: 0.1, text: 'Ore sells for 10% more' },
    { id: 'pow', amt: 0.1, text: 'Drill power up 10%' },
    { id: 'glow', amt: 0.5, text: 'Glowing things give 50% more light' },
    { id: 'bonk', amt: 1, text: 'Boulders bounce off your hat' },
    { id: 'jar', amt: 0.5, text: 'Jars of light give 50% more' },
    { id: 'orders', amt: 0.5, text: 'Orders pay 50% more' },
    { id: 'fire', amt: 0.5, text: 'Lava and blasts hurt half as much' },
    { id: 'rush', amt: 0.3, text: 'Rush charges 30% faster' },
    { id: 'light', amt: 0.15, text: 'Lantern burns 15% longer' },
    { id: 'val', amt: 0.25, text: 'Ore sells for 25% more' },
  ];

  /* ---------- Journal pages: one per layer, and each one opens the hatch below it.
     The numbers in them are the player's own. ---------- */
  const n = (v) => Number(v).toLocaleString('en-US');
  const times = (v) => (v === 1 ? 'once' : v === 2 ? 'twice' : n(v) + ' times');
  DH.PAGES = [
    { title: 'Page one', where: 'Under the old tea table',
      text: () => ['The knocking is real. I counted. Three knocks, a wait, then three more.', 'I asked the neighbours about it. They asked me to stop digging up the lane.'] },
    { title: 'Page two', where: 'Inside the kiln',
      text: () => ['The clay down here keeps thumbprints. I pressed mine beside one of them and they matched.', 'I have decided this is a coincidence.'] },
    { title: 'Page three', where: 'Beneath the great glowcap',
      text: (s) => ['You have dug ' + n(s.blocks) + ' blocks so far.', 'I know because I counted mine.'] },
    { title: 'Page four', where: 'In the skull',
      text: (s) => [s.blackouts ? 'The dark has sent you home ' + times(s.blackouts) + '. It gets less rude about it.' : 'The dark has not sent you home yet. Not even once. I was proud of that too.', 'The bones are good company. They never ask how far down you are planning to go.'] },
    { title: 'Page five', where: 'Behind the frozen fall',
      text: () => ['Cold slows the knocking down. One. Two. Three.', 'Last night I knocked back. It stopped straight away, the way you stop when somebody finally answers.'] },
    { title: 'Page six', where: 'On the step of the smallest house',
      text: () => ['There are streets here, and a bakery, and a clock shop with the shutters down.', 'The smallest house has my name carved over the door. I did not go in. You are about to.'] },
    { title: 'Page seven', where: 'On the anvil',
      text: (s) => ['Too hot for paper, so I kept this one short.', !s.relics ? 'People keep losing things down here. You have walked past every one of them.' : s.relics === 1 ? 'You have found one thing that used to belong to somebody. Look at it again.' : 'You have found ' + n(s.relics) + ' things that used to belong to somebody. Look at them again.'] },
    { title: 'Page eight', where: 'Under the great clock',
      text: () => ['This is the machine that turns one day into the next. It runs on knocking.', 'My own alarm clock was jammed in the gears, so I wound it. Somebody has to start the morning.'] },
    { title: 'Page nine', where: 'Beside the sleeping moon',
      text: () => ['You know whose writing this is by now, Pip. So here is the only thing I never settled. Somebody has to leave the drill. Nobody ever said it had to be us.', 'Do not be frightened of the last part. I was, and it was a waste of a good sky.'] },
    { title: 'Page ten', where: 'In the upside-down garden',
      text: (s) => ['When you reach the last block, knock three times before you break it. It is only polite.', 'It is also how I knew to start. ' + n(s.trips) + ' trips ago. Remember?'] },
  ];

  /* The same ten pages, the next time round */
  const AGAIN = [
    () => ['Hello again. This time I knew the knocking before I heard it.', 'The neighbours asked me to stop digging. I told them they were about to.'],
    () => ['I pressed my thumb into the clay again. There were two prints waiting.', 'They both matched. I have run out of coincidences.'],
    (s) => ['You have dug ' + n(s.blocks) + ' blocks now, counting the ones from before.', 'I stopped counting mine. You keep better records.'],
    () => ['The bones have shuffled over to make room.', 'I asked whether they had seen me come through already. They were tactful about it.'],
    () => ['I knocked first this time. One. Two. Three.', 'Something under the ice laughed. It was my laugh.'],
    () => ['I did go in. The bed is made and the kettle is on.', 'There are ten pages on the table. I left them where they were. You will want them.'],
    () => ['Still too hot for paper. Still kept it short.', 'Everything you pick up down here was put down by somebody on purpose.'],
    () => ['The machine was already wound when I got here.', 'So it was not me who started the morning. Unless I was late.'],
    () => ['We have both stood on each side of that door now, Pip.', 'Leave the drill or keep it. The sky did not mind either time. I checked.'],
    () => ['You do not need this page. You know about the three knocks.', 'I wrote it anyway. It is nice to be expected.'],
  ];
  DH.pageText = (id, stats, loop) => (loop ? AGAIN[id] : DH.PAGES[id].text)(stats);
  DH.relicText = (id, relics) => (id === 27 && relics && !relics.has(0) ? 'Size: tiny. The other one is a long way up.' : DH.RELICS[id].text);

  /* A new hole can be dug with a twist: harder, and it pays for it */
  DH.TWISTS = [
    { id: 'plain', name: 'Just a hole', text: 'Everything as you know it.' },
    { id: 'dim', name: 'Dim lamps', text: 'Depots do not refill your light. Ore sells for 40% more.', ore: 1.4 },
    { id: 'small', name: 'Small pockets', text: 'Your satchel holds half. Ore sells for double.', ore: 2 },
    { id: 'wild', name: 'Busy ground', text: 'Critters are twice as fast and pay ten times as much.' },
  ];

  /* ---------- Neighbours and their orders ---------- */
  DH.FOLK = [
    { id: 'nana', name: 'Nana Bristle', job: 'Baker', lines: ['My pans have worn through. {n} {ore} would see me right.', 'The oven wants {n} {ore}. Do not ask what for.', 'Bring {n} {ore} and I will save you a crust.', 'The dough will not rise without {n} {ore}. Nor will I.', 'I have a customer who only pays in compliments. {n} {ore} would help.', 'Seed cake for {n} {ore}. That is the going rate.'],
      late: [[500, 'I laid two places for breakfast today. I live alone. {n} {ore}, please.'], [800, 'You came by for bread last night, Pip. At least, I think it was you. {n} {ore}.']] },
    { id: 'otto', name: 'Otto Tock', job: 'Clockmaker', lines: ['Every clock I own runs eleven minutes slow. {n} {ore} might steady them.', '{n} {ore}, if you have the time. I do not.', 'A spring needs {n} {ore}. A good one needs patience as well.', 'The cuckoo has gone on strike. It wants {n} {ore}.', 'I dropped a second somewhere. While you look for it, bring {n} {ore}.', 'Tick is working. Tock needs {n} {ore}.'],
      late: [[600, 'My clocks have started agreeing with each other. I do not like it. {n} {ore}.'], [900, 'It is tomorrow in the back room. Bring {n} {ore} and do not touch anything.']] },
    { id: 'fern', name: 'Fern', job: 'Small, busy', lines: ['Can you get {n} {ore}? It is for a crown. It is not for me. It is for me.', 'I bet you cannot find {n} {ore}. I bet you a button.', 'I need {n} {ore} for a secret. I will tell you the secret if you ask.', 'I am opening a shop. It sells {n} {ore}. I do not have any yet.', 'If you bring {n} {ore} you can be in my club. There is one other member. It is me.', 'I dug a hole too. It is this deep. I need {n} {ore} to go in it.'],
      late: [[400, 'I heard the knocking too! Nobody believes me. {n} {ore}?'], [900, 'Now the knocking is coming from the sky. {n} {ore}, quick!']] },
    { id: 'quill', name: 'Mr. Quill', job: 'Museum keeper', lines: ['The display case has a gap the size of {n} {ore}.', '{n} {ore} for the museum. Labelled, ideally.', 'Visitors keep asking for {ores}. We have one visitor. {n} should do.', 'I have written the label already. Now I need {n} {ore} to go above it.', 'Somebody dusted the empty shelf. It was me. {n} {ore}, please.', 'A museum is a promise. Mine is short of {n} {ore}.'],
      late: [[300, 'I found your handwriting in a book from before you were born. {n} {ore}, when you can.'], [700, 'The oldest thing in my museum is a note. It says "Keep digging." {n} {ore}, please.']] },
    { id: 'dot', name: 'Dot', job: 'Engineer', lines: ['Building something loud. Need {n} {ore}.', '{n} {ore} and I will throw in something that goes bang.', 'The last one exploded. The next one needs {n} {ore}.', 'Good news, it works. Bad news, it runs on {ores}. {n} will do.', 'I need {n} {ore} and nobody to ask me why.', 'Stand back. Actually, come here. Bring {n} {ore}.'],
      late: [[500, 'I measured the hole. It is longer than the ground is deep. {n} {ore}, I need to build a longer ruler.']] },
  ];

  /* ---------- Critters: one crawler design per layer ---------- */
  DH.CRITTERS = [
    { name: 'Beetle', c1: '#3f2a4a', c2: '#7a4f86', dmg: 6, spd: 1.3 }, { name: 'Pot crab', c1: '#7d2f34', c2: '#ffb27c', dmg: 7, spd: 1.5 },
    { name: 'Sporeling', c1: '#c9f0dc', c2: '#e0567f', dmg: 7, spd: 1.6 }, { name: 'Skull crab', c1: '#efe6cd', c2: '#3a382f', dmg: 8, spd: 1.8 },
    { name: 'Ice mite', c1: '#e2f7ff', c2: '#3c78b0', dmg: 9, spd: 2.1 }, { name: 'Brass scarab', c1: '#d9a441', c2: '#0f4a4a', dmg: 9, spd: 2 },
    { name: 'Salamander', c1: '#ff7a2e', c2: '#ffd76a', dmg: 11, spd: 2.5 }, { name: 'Cog bug', c1: '#cf9d47', c2: '#3e5548', dmg: 11, spd: 2.7 },
    { name: 'Gloam', c1: '#0a0a24', c2: '#b9a4ff', dmg: 12, spd: 1.5 }, { name: 'Dawn snail', c1: '#ffe9c9', c2: '#e2773a', dmg: 10, spd: 1.2 },
  ];

  /* ---------- Badges ---------- */
  const B = (id, name, text, test, scarf) => ({ id, name, text, test, scarf });
  DH.BADGES = [
    B('d100', 'Below the roots', 'Reach 100 m', (g) => g.best >= 100, 'moss'),
    B('d300', 'Out of earshot', 'Reach 300 m', (g) => g.best >= 300),
    B('d500', 'Halfway to where?', 'Reach 500 m', (g) => g.best >= 500, 'teal'),
    B('d800', 'Under the night', 'Reach 800 m', (g) => g.best >= 800, 'indigo'),
    B('b1000', 'Warming up', 'Dig 1,000 blocks', (g) => g.stats.blocks >= 1000),
    B('b10000', 'Landscaping', 'Dig 10,000 blocks', (g) => g.stats.blocks >= 10000, 'plum'),
    B('streak12', 'On the vein', 'Get a 12 ore streak', (g) => g.stats.bestStreak >= 12, 'gold'),
    B('streak30', 'Do not stop', 'Get a 30 ore streak', (g) => g.stats.bestStreak >= 30),
    B('rush30', 'Unreasonable speed', 'Break 30 blocks in one rush', (g) => g.stats.bestRush >= 30),
    B('shatter', 'Cold shoulder', 'Shatter 10 ice blocks in one go', (g) => g.stats.bestShatter >= 10, 'sky'),
    B('bonk', 'Bonk', 'Drop a boulder on a critter', (g) => g.stats.bonks >= 1),
    B('pots', 'Sorry about the pots', 'Break 30 pots', (g) => g.stats.pots >= 30),
    B('bombs', 'Loud neighbour', 'Set off 25 bombs', (g) => g.stats.bombs >= 25),
    B('critters', 'Pest control', 'Drill 60 critters', (g) => g.stats.critters >= 60),
    B('dark', 'Lights out', 'Get sent home by the dark', (g) => g.stats.blackouts >= 1),
    B('sack', 'Lost and found', 'Recover a dropped sack', (g) => g.stats.sacks >= 1),
    B('close', 'That was close', 'Get home with under 2 s of light', (g) => g.stats.closeCalls >= 1),
    B('orders10', 'Good neighbour', 'Fill 10 orders', (g) => g.stats.orders >= 10),
    B('orders40', 'Pillar of the lane', 'Fill 40 orders', (g) => g.stats.orders >= 40, 'mint'),
    B('relics10', 'Collector', 'Find 10 relics', (g) => g.relics.size >= 10),
    B('relics30', 'The whole collection', 'Find all 30 relics', (g) => g.relics.size >= 30, 'rose'),
    B('ores', 'Rock solid', 'Bring home every kind of ore', (g) => g.oreKinds() >= 30),
    B('rich', 'Comfortable', 'Earn 1,000,000 coins in total', (g) => g.stats.earned >= 1e6),
    B('bottom', 'The bottom', 'Reach the last block', (g) => g.endings.size >= 1, 'dawn'),
    B('both', 'Both mornings', 'See both endings', (g) => g.endings.size >= 2),
    B('hole2', 'Second helping', 'Dig to 100 m in a second hole', (g) => g.loop >= 1 && g.best >= 100),
    B('hole3', 'A regular', 'Reach 500 m in a third hole', (g) => g.loop >= 2 && g.best >= 500),
    B('hole5', 'Every morning', 'Reach the bottom of a fifth hole', (g) => g.loop >= 4 && g.best >= 1000),
  ];
  DH.SCARVES = [
    { id: 'coral', name: 'Coral', c: '#ff5a4e', d: '#c93a3a' }, { id: 'moss', name: 'Moss', c: '#6dbb5a', d: '#478a42' }, { id: 'teal', name: 'Teal', c: '#25b5a6', d: '#167e79' },
    { id: 'gold', name: 'Gold', c: '#f5b82e', d: '#c2860f' }, { id: 'sky', name: 'Sky', c: '#64b8ff', d: '#3583cc' }, { id: 'plum', name: 'Plum', c: '#9a4fc0', d: '#6d3191' },
    { id: 'indigo', name: 'Indigo', c: '#5b6cff', d: '#3a45c2' }, { id: 'mint', name: 'Mint', c: '#8ff0c4', d: '#4fb98f' }, { id: 'rose', name: 'Rose', c: '#ff8fb8', d: '#d45c8c' },
    { id: 'dawn', name: 'Dawn', c: '#fff1d6', d: '#ffb08a' },
  ];

  /* ---------- Crews: idle income from depots you have reached ---------- */
  DH.CREW_MAX = 5;
  DH.CREW_HOURS = 8;
  DH.crewCost = (k, l) => { const v = DH.VALUE[k - 1] * 46 * Math.pow(1.5, l); const m = Math.pow(10, Math.max(0, Math.floor(Math.log10(v)) - 1)); return Math.round(v / m) * m; };
  DH.crewRate = (k, l) => DH.VALUE[k - 1] * l * 1.1; // coins a minute

  /* ---------- Numbers ---------- */
  DH.short = (v) => {
    v = Math.floor(v + 1e-9);
    if (v < 10000) return v.toLocaleString('en-US');
    const U = ['', 'K', 'M', 'B', 'T', 'Q'];
    let u = 0;
    while (v >= 1000 && u < U.length - 1) { v /= 1000; u++; }
    return (v >= 100 ? Math.floor(v) : v >= 10 ? (Math.floor(v * 10) / 10) : (Math.floor(v * 100) / 100)) + U[u];
  };
  DH.clock = (s) => { s = Math.floor(s); const h = (s / 3600) | 0, m = ((s % 3600) / 60) | 0; return h ? h + ' h ' + m + ' min' : m ? m + ' min' : s + ' s'; };
})(typeof globalThis !== 'undefined' ? globalThis : this);
