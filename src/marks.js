const symbols = {
  add: 'M12 4v16 M4 12h16',
  check: 'M4 13l5 5L20 6',
  dismiss: 'M5 5l14 14M19 5L5 19',
  back: 'M20 12H4 M11 5l-7 7 7 7',
  next: 'M4 12h16 M13 5l7 7-7 7',
  view: 'M7 17L18 6 M7 6h11v11',
  sort: 'M6 9l6-6 6 6M6 15l6 6 6-6',
  up: 'M6 11l6-6 6 6M12 5v15',
  down: 'M6 13l6 6 6-6M12 19V4',
  print: 'M6 8V3h12v5M6 17H3V8h18v9h-3M6 13h12v8H6z M16 11h2',
  download: 'M12 2v13M6 9l6 6 6-6M4 15v5h16v-5',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0zM15 15l6 6',
  review: 'M5 4h14v17H5z M9 2h6v4H9z M8 13l3 3 5-6',
  file: 'M5 3h10l4 4v14H5z M14 3v5h5 M9 13h6M9 17h4',
  batch: 'M3 7l9-4 9 4-9 4z M3 12l9 4 9-4 M3 17l9 4 9-4',
  log: 'M4 6h1 M9 6h11 M4 12h1 M9 12h11 M4 18h1 M9 18h11',
  refresh: 'M4 10a8 8 0 1 1 1 7 M4 4v6h6',
  time: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 7v5l3 2',
};
export function icon(name, size = 17) {
  return `<svg width="${size}" height="${size}" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${symbols[name]}"/></svg>`;
}

// Original line drawings for the four fictional training models. The
// dimensions and visible components are illustrative, never installation data.
const lines = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join('');

function fan(x, y, scale = 1) {
  return `<g transform="translate(${x} ${y}) scale(${scale})">
    <circle r="37" fill="#f3f8f2"/>
    ${lines(7, (i) => '<path transform="rotate(' + (i * 360) / 7 + ')" d="M0 -3C-4 -9-10 -25 4 -33L17 -26Q9 -22 5 0Z" fill="#a6c3b4" stroke-width=".7"/>')}
    ${lines(7, (i) => '<circle r="' + (10 + i * 4) + '" fill="none" stroke-width=".65"/>')}
    ${lines(4, (i) => '<path d="M-34 0H34" stroke-width=".9" transform="rotate(' + i * 45 + ')"/>')}
    <circle r="7" fill="#e2ece4"/><circle r="2" fill="currentColor"/>
  </g>`;
}

function outdoor(twin) {
  const x = twin ? 26 : 55;
  const w = twin ? 194 : 136;
  return `<g transform="translate(${x} 34)">
    <path d="M9 89V99H32V89M${w - 32} 89V99H${w - 9}V89" fill="#9bb9a8"/>
    <path d="M0 0l24 -12h${w}l-24 12" fill="#eff6f0"/>
    <path d="M${w} 0l24-12v90l-24 12Z" fill="#c6dccf"/>
    <path d="M0 0h${w}v90H0Z" fill="#fffef9"/>
    <path d="M${w - 35} 0v90" fill="none"/>
    <path d="M${w - 29} 8h22v9h-22z" fill="#e1f3a5"/>
    <path d="M${w - 27} 12h14" stroke-width="2"/>
    ${lines(17, (i) => '<path d="M' + (w + 4) + ' ' + (4.5 * i + 2) + 'l16-8" stroke-width=".8"/>')}
    ${lines(10, (i) => '<path d="M' + (w - 27) + ' ' + (48 + i * 3) + 'h19" stroke-width=".8"/>')}
    ${twin ? fan(41, 45, 0.93) + fan(118, 45, 0.93) : fan(50, 45, 1.08)}
  </g>`;
}

function cabinet(tall) {
  return `<g transform="translate(93 25)">
    <path d="M23 0v-12h22V0" fill="#d6e5d7"/>
    <path d="M0 0l17-8h67L67 0Z" fill="#eff6f0"/>
    <path d="M67 0l17-8v98l-17 8Z" fill="#bccfbe"/>
    <path d="M0 0h67v98H0z" fill="#fffef9"/>
    ${
      tall
        ? '<path d="M2 98v7h63v-7 M0 42h67" fill="#b5cabe"/>'
        : lines(5, (i) => '<path d="M' + (10 + i * 11) + ' 98v9h4v-9" fill="#9bb9a8"/>')
    }
    <path d="M7 8h19v6H7Z" fill="#e1f3a5"/>
    <g transform="translate(7 ${tall ? 22 : 67})">
      <rect width="53" height="15" rx="1" fill="#c4d6c6"/>
      <circle cx="8" cy="7.5" r="4" fill="white"/>
      <path d="M18 4h17v7H18z" fill="#eff6f0"/>
      <circle cx="45" cy="7.5" r="4" fill="white"/>
    </g>
    ${lines(5, (i) => '<path d="M71 ' + (i * 4 + 10) + 'l9-4" stroke-width=".8"/>')}
  </g>`;
}

export function deviceArt(model) {
  const drawing = model === 0 || model === 2 ? outdoor(model === 2) : cabinet(model === 3);
  return `<svg viewBox="0 0 270 150" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round" class="device-art" aria-hidden="true">
    <path d="M12 132.5H258 M12 137.5H148 M33 142.5H126" opacity=".3" stroke-width=".8"/>
    <path d="M15 25v-9h9 M246 16h9v9 M15 122v9h9 M246 131h9v-9" opacity=".5" stroke-width="1"/>
    ${drawing}
  </svg>`;
}
