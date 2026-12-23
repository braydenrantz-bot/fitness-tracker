// Line and sign drawings.

const svg = (body, box = 24, extra = '') => `<svg viewBox="0 0 ${box} ${box}" aria-hidden="true" ${extra}>${body}</svg>`;
const line = (d, w = 2.4) => svg(`<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`);

export const SIGNS = {
  green: svg('<circle cx="12" cy="12" r="9.500"/>', 24, 'class="mark green" fill="currentColor"'),
  blue: svg('<rect x="3" y="3" width="18" height="18"/>', 24, 'class="mark blue" fill="currentColor"'),
  black: svg('<path d="M12 .8 21.600 12 12 23.200 2.400 12Z"/>', 24, 'class="mark black" fill="currentColor"'),
  double: '<svg viewBox="0 0 38 24" aria-hidden="true" class="mark double" fill="currentColor"><path d="M10.500.8 19 12l-8.500 11.200L2 12ZM27.500.8 36 12l-8.500 11.200L19 12Z"/></svg>',
};
export const SIGN_NAMES = { green: 'Green circle', blue: 'Blue square', black: 'Black diamond', double: 'Double black diamond' };

export const ICONS = {
  back: line('M15 4.500 7.500 12l7.500 7.500'),
  next: line('M9 4.500 16.500 12 9 19.500'),
  close: line('M5.500 5.500l13 13M18.500 5.500l-13 13'),
  check: line('M4.500 12.800 10 18 20 6.500', 3),
  share: line('M12 14.500V3.500M7.500 7.500 12 3l4.500 4.500M5 12.500v7h14v-7'),
  more: svg('<circle cx="5" cy="12" r="2.200"/><circle cx="12" cy="12" r="2.200"/><circle cx="19" cy="12" r="2.200"/>', 24, 'fill="currentColor"'),
  dots: svg('<circle cx="12" cy="5" r="2.200"/><circle cx="12" cy="12" r="2.200"/><circle cx="12" cy="19" r="2.200"/>', 24, 'fill="currentColor"'),
  add: svg('<rect x="3.500" y="3.500" width="17" height="17" rx="4" fill="none" stroke="currentColor" stroke-width="2.200"/><path d="M12 8v8M8 12h8" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/>'),
  dials: line('M4 7h9M17.500 7H20M4 17h2.500M11 17h9M15.200 4.700a2.300 2.300 0 1 0 0 4.600 2.300 2.300 0 0 0 0-4.600ZM8.800 14.700a2.300 2.300 0 1 0 0 4.600 2.300 2.300 0 0 0 0-4.600Z', 2.2),
  book: svg('<path d="M3 4.500h18v11H3z" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linejoin="round"/><path d="M7 15.500V21M17 15.500V21" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/><path d="M6.500 8.200h2M6.500 11.800h2M11 8.200h6.500M11 11.800h6.500" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'),
  board: svg('<path d="M7.700 16.300C5.500 18.500 5 20 6 21s2.600.4 4.800-1.800C13 17 14 14.500 16.300 12.200S20.500 8.300 21.600 6c.7-1.600.3-2.700-.2-3.200s-1.700-.9-3.200-.2C15.900 3.700 14.300 5.700 12 8s-4.300 4.400-6 6.200" fill="none" stroke="currentColor" stroke-width="0"/><rect x="8.600" y="1.500" width="6.800" height="21" rx="3.400" transform="rotate(38 12 12)" fill="none" stroke="currentColor" stroke-width="2.200"/><path d="M12.800 7.300l3.200 2.500M8 13.600l3.200 2.500" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/>'),
  ticket: svg('<path d="M6 2.500h12a1.500 1.500 0 0 1 1.500 1.500v17.500H4.500V4A1.500 1.500 0 0 1 6 2.500Z" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linejoin="round"/><circle cx="12" cy="6.300" r="1.400" fill="currentColor"/><path d="M8 11h8M8 14.300h8" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/><path d="M8.500 18v.01M12 18v.01M15.500 18v.01" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"/>'),
  flake: line('M12 2.500v19M3.800 7.250l16.400 9.500M20.200 7.250 3.800 16.750M9.300 3.800 12 6.400l2.700-2.600M9.300 20.200 12 17.600l2.700 2.600M4 10.800l3.600-1-1-3.600M20 13.200l-3.600 1 1 3.600M20 10.800l-3.600-1 1-3.600M4 13.200l3.600 1-1 3.600', 1.9),
  lock: svg('<rect x="5" y="10.500" width="14" height="10" rx="2" fill="currentColor"/><path d="M8 10.500V7.500a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2.400"/>'),
  bed: svg('<path d="M2.500 19v-14M2.500 15.500h19V19M21.500 15.500v-2.500a3 3 0 0 0-3-3H10v5.500" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6.300" cy="11.300" r="2" fill="none" stroke="currentColor" stroke-width="2"/>'),
  low: line('M12 3.500v11M7.800 10.500l4.200 4.200 4.200-4.200M3.500 20h17'),
  clear: svg('<circle cx="12" cy="12" r="9.200" fill="none" stroke="currentColor" stroke-width="2.200"/><circle cx="12" cy="8.700" r="1.900" fill="currentColor"/><path d="M8.700 17v-2.300a3.300 3.300 0 0 1 6.600 0V17M5.600 5.600l12.800 12.800" stroke="currentColor" stroke-width="2.200" fill="none" stroke-linecap="round"/>'),
};
