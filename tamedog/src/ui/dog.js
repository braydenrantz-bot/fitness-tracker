// Tamedog, the ski-patrol St. Bernard. One set of shapes, drawn as SVG on
// screen and as canvas paths on boards and share images.

const C = {
  white: '#fffdf6', shade: '#cbd8ea', rust: '#bd4f22', deep: '#7c2d18', ink: '#17203f', pink: '#e58b86',
  red: '#e8432c', keg: '#c98a45', band: '#5a2f1c', lens: '#ff9d2e', lens2: '#ffd25a', frame: '#17203f', strap: '#1e5fbf',
};

const HEAD = {
  skull: 'M100 20C122 20 141 31 144 58C146 74 151 86 150 101C149 120 134 130 118 127C111 126 105 123 100 119C95 123 89 126 82 127C66 130 51 120 50 101C49 86 54 74 56 58C59 31 78 20 100 20Z',
  patchL: 'M94 20C76 21 58 32 56 58C54 73 50 84 50 97C58 104 71 101 79 93C88 84 91 71 92 56C93 42 95 30 94 20Z',
  patchR: 'M106 20C124 21 142 32 144 58C146 73 150 84 150 97C142 104 129 101 121 93C112 84 109 71 108 56C107 42 105 30 106 20Z',
  earL: 'M61 37C49 35 37 46 33 62C29 79 30 98 38 108C45 115 53 109 56 98C59 86 58 74 62 62Z',
  earR: 'M139 37C151 35 163 46 167 62C171 79 170 98 162 108C155 115 147 109 144 98C141 86 142 74 138 62Z',
  muzzle: 'M100 76C112 76 121 82 127 92C135 104 137 116 128 124C120 131 108 128 100 120C92 128 80 131 72 124C63 116 65 104 73 92C79 82 88 76 100 76Z',
  jowls: 'M128 124C120 131 108 128 100 120C92 128 80 131 72 124C69 121 67 118 66 114C75 123 91 122 100 112C109 122 125 123 134 114C133 118 131 121 128 124Z',
  nose: 'M100 79C108 79 114 81 114 86C114 93 106 98 100 98C94 98 86 93 86 86C86 81 92 79 100 79Z',
  shine: 'M91 84C93 82 98 81 101 82C99 84 94 85 91 84Z',
};

const eye = (x, mood) => {
  const lid = x < 100 ? 1 : -1;
  switch (mood) {
    case 'stoked': return `<path d="M${x - 8} 69Q${x} 59 ${x + 8} 69" fill="none" stroke="${C.ink}" stroke-width="4.2" stroke-linecap="round"/>`;
    case 'asleep': return `<path d="M${x - 8} 67Q${x} 74 ${x + 8} 67" fill="none" stroke="${C.ink}" stroke-width="3.8" stroke-linecap="round"/>`;
    case 'wince': return `<path d="M${x - 7 * lid} 61L${x + 5 * lid} 67L${x - 7 * lid} 73" fill="none" stroke="${C.ink}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`;
    case 'wide': return `<circle cx="${x}" cy="67" r="9" fill="${C.white}"/><circle cx="${x}" cy="67" r="5.6" fill="${C.ink}"/><circle cx="${x + 2}" cy="65" r="1.9" fill="#fff"/>`;
    default: return `<g class="blink"><path d="M${x - 8.6} 67A8.6 8.2 0 0 0 ${x + 8.6} 67Z" fill="${C.white}"/><path d="M${x - 5.4} 67A5.4 5.6 0 0 0 ${x + 5.4} 67Z" fill="${C.ink}"/><path d="M${x - 9.6} ${67 + 1.6 * lid}L${x + 9.6} ${67 - 1.6 * lid}" stroke="${C.ink}" stroke-width="3.6" stroke-linecap="round"/></g>`;
  }
};

const mouth = (mood) => {
  if (mood === 'stoked') return `<path d="M84 110Q100 122 116 110Q114 136 100 137Q86 136 84 110Z" fill="${C.deep}"/><path d="M91 124Q100 117 109 124Q109 137 100 137Q91 137 91 124Z" fill="${C.pink}"/>`;
  if (mood === 'wide') return `<ellipse cx="100" cy="114" rx="6" ry="7" fill="${C.deep}"/>`;
  return `<path d="M100 98V108M100 108C95 114 87 115 82 111M100 108C105 114 113 115 118 111" fill="none" stroke="${C.ink}" stroke-width="2.6" stroke-linecap="round"/>`;
};

const brow = (x, mood) => {
  const y = mood === 'wide' ? 49 : mood === 'wince' ? 57 : 54;
  const d = x < 100 ? 1 : -1;
  const tilt = mood === 'wince' ? 14 : mood === 'still' ? -12 : -4;
  return `<ellipse cx="${x}" cy="${y}" rx="6.2" ry="3.4" transform="rotate(${tilt * d} ${x} ${y})" fill="#f0a868"/>`;
};

let clip = 0;
const goggles = (up) => {
  const y = up ? 36 : 66;
  const id = `dog-skull-${++clip}`;
  return `<g class="goggles"><clipPath id="${id}"><path d="${HEAD.skull}"/></clipPath><path clip-path="url(#${id})" d="M50 ${y + 4}C70 ${y - 10} 130 ${y - 10} 150 ${y + 4}" fill="none" stroke="${C.strap}" stroke-width="9"/>
    <path d="M69 ${y - 9}C80 ${y - 15} 120 ${y - 15} 131 ${y - 9}C137 ${y - 5} 137 ${y + 9} 130 ${y + 14}C121 ${y + 18} 112 ${y + 15} 106 ${y + 9}C103 ${y + 6} 97 ${y + 6} 94 ${y + 9}C88 ${y + 15} 79 ${y + 18} 70 ${y + 14}C63 ${y + 9} 63 ${y - 5} 69 ${y - 9}Z" fill="${C.frame}"/>
    <path d="M73 ${y - 6}C83 ${y - 10} 117 ${y - 10} 127 ${y - 6}C132 ${y - 3} 131 ${y + 7} 126 ${y + 10}C119 ${y + 13} 113 ${y + 10} 108 ${y + 5}C104 ${y + 1} 96 ${y + 1} 92 ${y + 5}C87 ${y + 10} 81 ${y + 13} 74 ${y + 10}C69 ${y + 7} 68 ${y - 3} 73 ${y - 6}Z" fill="${C.lens}"/>
    <path d="M75 ${y - 4}C82 ${y - 7} 92 ${y - 8} 100 ${y - 8}L86 ${y + 8}C82 ${y + 10} 78 ${y + 10} 75 ${y + 8}C71 ${y + 5} 71 ${y - 2} 75 ${y - 4}Z" fill="${C.lens2}"/></g>`;
};

const headSVG = (mood, gog) => `
  <g class="ear l"><path d="${HEAD.earL}" fill="${C.deep}"/></g><g class="ear r"><path d="${HEAD.earR}" fill="${C.deep}"/></g>
  <path d="${HEAD.skull}" fill="${C.white}" stroke="${C.shade}" stroke-width="3"/><path d="${HEAD.patchL}" fill="${C.rust}"/><path d="${HEAD.patchR}" fill="${C.rust}"/>
  ${brow(76, mood)}${brow(124, mood)}${eye(76, mood)}${eye(124, mood)}
  <path d="${HEAD.muzzle}" fill="${C.white}"/><path d="${HEAD.jowls}" fill="${C.shade}"/>
  ${mouth(mood)}
  <g fill="${C.shade}"><circle cx="80" cy="104" r="1.7"/><circle cx="76" cy="110" r="1.7"/><circle cx="84" cy="110" r="1.5"/><circle cx="120" cy="104" r="1.7"/><circle cx="124" cy="110" r="1.7"/><circle cx="116" cy="110" r="1.5"/></g>
  <path d="${HEAD.nose}" fill="${C.ink}"/><path d="${HEAD.shine}" fill="#8f9cc4"/>
  ${gog === false ? '' : goggles(gog !== 'down')}`;

const bodySVG = `
  <g class="tail"><path d="M142 214C166 214 186 199 189 176C190 168 183 165 178 171C171 183 158 188 144 188Z" fill="${C.rust}"/><path d="M189 176C190 168 183 165 178 171C175 176 172 179 168 182C172 189 180 192 184 191C187 186 189 181 189 176Z" fill="${C.white}"/></g>
  <path d="M67 112C49 132 40 168 38 203C37 224 46 234 62 234H138C154 234 163 224 162 203C160 168 151 132 133 112Z" fill="${C.rust}"/>
  <path d="M133 112C151 132 160 168 162 203C163 224 154 234 138 234H128C140 200 140 150 126 116Z" fill="${C.deep}" opacity=".55"/>
  <path d="M74 112C62 146 66 190 78 234H122C134 190 138 146 126 112Z" fill="${C.white}"/>
  <path d="M126 112C138 146 134 190 122 234H112C122 196 124 152 112 112Z" fill="${C.shade}"/>
  <path d="M36 222C32 204 42 188 56 188C70 188 77 202 75 219C74 229 66 234 56 234C46 234 38 231 36 222Z" fill="${C.rust}"/>
  <path d="M164 222C168 204 158 188 144 188C130 188 123 202 125 219C126 229 134 234 144 234C154 234 162 231 164 222Z" fill="${C.deep}"/>
  <path d="M30 236C30 227 38 222 48 222C60 222 67 228 67 235C67 239 63 240 58 240H36C32 240 30 239 30 236Z" fill="${C.white}"/>
  <path d="M170 236C170 227 162 222 152 222C140 222 133 228 133 235C133 239 137 240 142 240H164C168 240 170 239 170 236Z" fill="${C.shade}"/>
  <path d="M73 172C71 194 72 214 70 228C69 236 73 241 82 241H93C98 241 100 238 99 232C97 214 99 194 99 176Z" fill="${C.white}"/>
  <path d="M127 172C129 194 128 214 130 228C131 236 127 241 118 241H107C102 241 100 238 101 232C103 214 101 194 101 176Z" fill="${C.white}"/>
  <path d="M99 180V232C99 238 97 241 93 241H89C94 226 93 200 95 180Z" fill="${C.shade}"/>
  <path d="M127 172C129 194 128 214 130 228C131 236 127 241 118 241H115C122 222 121 196 119 174Z" fill="${C.shade}"/>
  <g stroke="${C.ink}" stroke-width="2" stroke-linecap="round" opacity=".8"><path d="M79 233V239M87 233V239M113 233V239M121 233V239M42 234V238M52 234V238M148 234V238M158 234V238"/></g>`;

const collarSVG = `
  <path d="M64 113C74 130 126 130 136 113L139 124C126 144 74 144 61 124Z" fill="${C.red}"/>
  <path d="M136 113L139 124C133 133 122 138 110 139L109 127C121 126 131 121 136 113Z" fill="#a92c1e"/>
  <g class="keg"><rect x="79" y="131" width="42" height="27" rx="9" fill="${C.keg}"/><path d="M79 149V140C79 135 83 131 88 131H112C117 131 121 135 121 140V141C108 146 92 147 79 149Z" fill="#dda25a"/><rect x="85" y="130" width="5.5" height="29" rx="2" fill="${C.band}"/><rect x="109.500" y="130" width="5.5" height="29" rx="2" fill="${C.band}"/>
  <path d="M95 140H105V146C105 149 103 150.500 100 150.500C97 150.500 95 149 95 146ZM105 141.500H107.500C109 141.500 109 146.500 105 146.500" fill="${C.white}" stroke="${C.white}" stroke-width="1"/></g>`;

const cardSVG = (text) => `<g class="card"><path d="M156 206L172 150" stroke="#8b5a2f" stroke-width="7" stroke-linecap="round"/><rect x="138" y="86" width="84" height="66" rx="7" transform="rotate(8 180 119)" fill="${C.white}" stroke="${C.ink}" stroke-width="4"/>
  <text x="180" y="134" text-anchor="middle" transform="rotate(8 180 119)" font-family="Anybody, sans-serif" font-weight="900" font-size="42" fill="${C.ink}">${text}</text></g>`;

// The light he is standing in: every ink times a colour.
const lit = (svg, by) => (by ? svg.replace(/#[0-9a-f]{6}\b/gi, (c) => `#${by.map((k, i) => Math.round(Math.min(255, parseInt(c.slice(1 + i * 2, 3 + i * 2), 16) * k)).toString(16).padStart(2, '0')).join('')}`) : svg);

/** Full figure. mood: still | wide | stoked | wince | asleep; light: [r, g, b] shares of daylight */
export function dogSVG({ mood = 'still', goggles: gog = 'up', card = '', cls = '', label = 'Tamedog, a St. Bernard in goggles', light = null } = {}) {
  return lit(`<svg class="dog ${cls} mood-${mood}" viewBox="${card ? '20 4 216 242' : '20 4 176 242'}" role="img" aria-label="${label}"><g class="torso">${bodySVG}${collarSVG}</g><g class="head">${headSVG(mood, gog)}</g>${card ? cardSVG(card) : ''}</svg>`, light);
}

/** Head only, for speech bubbles, icons and scoreboards. */
export function dogHeadSVG({ mood = 'still', goggles: gog = 'up', cls = '' } = {}) {
  return `<svg class="dog-head ${cls} mood-${mood}" viewBox="26 10 148 130" aria-hidden="true">${headSVG(mood, gog)}</svg>`;
}

/** One-ink head for boards and stamps: `on` prints, `off` is the bare board. */
export function drawDogHead(ctx, x, y, size, on, off) {
  const k = size / 148;
  ctx.save();
  ctx.translate(x - 100 * k, y - 73 * k);
  ctx.scale(k, k);
  const fill = (d, c) => { ctx.fillStyle = c; ctx.fill(new Path2D(d)); };
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  fill(HEAD.earL, on); fill(HEAD.earR, on); fill(HEAD.skull, on);
  // carve the light parts back out
  fill('M100 26C96 40 96 58 91 72C86 86 72 88 69 100C65 113 72 122 82 121C90 121 96 117 100 111C104 117 110 121 118 121C128 122 135 113 131 100C128 88 114 86 109 72C104 58 104 40 100 26Z', off);
  ctx.strokeStyle = off; ctx.lineWidth = 3;
  ctx.stroke(new Path2D('M61 42C57 60 56 78 52 96M139 42C143 60 144 78 148 96'));
  ctx.strokeStyle = off; ctx.lineWidth = 5;
  ctx.stroke(new Path2D('M65 70L84 67M135 70L116 67'));
  ctx.fillStyle = off;
  for (const e of [75, 125]) { ctx.beginPath(); ctx.arc(e, 70.5, 4.8, 0, Math.PI); ctx.fill(); }
  fill(HEAD.nose, on);
  ctx.strokeStyle = on; ctx.lineWidth = 3.4;
  ctx.stroke(new Path2D('M100 96V106M100 106C95 112 87 113 82 109M100 106C105 112 113 113 118 109'));
  ctx.restore();
}

export const DOG_COLORS = C;
