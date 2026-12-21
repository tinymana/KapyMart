// Code-drawn SVG art kit in the faceted, purple-outlined style of the Capy Mart logo:
// every product on the shelves, bills and coins, the card, the barcode and the PLU sticker.

import type { ProductId } from '../shared/catalog';

const O = '#3b1747';
const sw = `stroke="${O}" stroke-width="3" stroke-linejoin="round"`;
const sw2 = `stroke="${O}" stroke-width="2.2" stroke-linejoin="round"`;

function svg(body: string, size: number, cls = 'prod-svg'): string {
  return `<svg class="${cls}" viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true">${body}</svg>`;
}

const leaf = (x: number, y: number, r = 0) =>
  `<path d="M${x} ${y} q6 -10 14 -8 q-4 9 -14 8z" fill="#4cc552" ${sw2} transform="rotate(${r} ${x} ${y})"/>`;

function carton(top: string, body: string, label: string, mark: string): string {
  return `
    <polygon points="16,20 32,8 48,20" fill="${top}" ${sw}/>
    <rect x="28" y="4" width="8" height="6" fill="#fff" ${sw2}/>
    <polygon points="16,20 48,20 48,58 16,58" fill="${body}" ${sw}/>
    <polygon points="16,20 30,20 30,58 16,58" fill="#fff" opacity=".22"/>
    <rect x="20" y="30" width="24" height="18" rx="4" fill="#fff" ${sw2}/>
    ${mark}
    <text x="32" y="56" text-anchor="middle" font-size="6" font-family="Lilita One, sans-serif" fill="${O}">${label}</text>`;
}

function box(color: string, dark: string, mark: string): string {
  return `
    <polygon points="14,12 44,6 50,10 50,58 20,60 14,56" fill="${dark}" ${sw}/>
    <polygon points="14,12 44,8 44,58 14,58" fill="${color}" ${sw}/>
    <polygon points="14,12 26,10 26,58 14,58" fill="#fff" opacity=".18"/>
    ${mark}`;
}

const ART: Record<ProductId, string> = {
  bananas: `
    <path d="M10 18 C14 40 34 54 56 44 L55 37 C38 45 22 36 18 16 Z" fill="#ffe14d" ${sw}/>
    <path d="M14 14 C20 34 36 44 54 34 L52 29 C38 36 24 30 22 12 Z" fill="#ffd23f" ${sw}/>
    <path d="M18 20 C24 36 38 42 54 37 L53 41 C36 46 22 38 15 22 Z" fill="#f5b800" opacity=".7"/>
    <polygon points="10,14 20,10 24,15 13,19" fill="#7a4b1e" ${sw2}/>`,
  apples: `
    <path d="M32 18 C22 10 8 16 10 32 C12 48 22 58 32 54 C42 58 52 48 54 32 C56 16 42 10 32 18 Z" fill="#ff4d4d" ${sw}/>
    <path d="M32 18 C22 10 10 16 12 30 C18 24 26 22 32 24 Z" fill="#ff8a6a"/>
    <polygon points="14,34 22,48 30,52 22,40" fill="#ffd23f" opacity=".55"/>
    <path d="M32 18 L34 8" stroke="${O}" stroke-width="3"/>${leaf(34, 10, -20)}`,
  grapes: `
    <g fill="#9b3fd1" ${sw2}>
      <circle cx="22" cy="20" r="7"/><circle cx="34" cy="18" r="7"/><circle cx="46" cy="20" r="7"/>
      <circle cx="28" cy="31" r="7"/><circle cx="40" cy="31" r="7"/><circle cx="22" cy="32" r="6"/>
      <circle cx="34" cy="42" r="7"/><circle cx="44" cy="42" r="6"/><circle cx="34" cy="53" r="6"/>
    </g>
    <g fill="#d18bff"><circle cx="20" cy="18" r="2"/><circle cx="32" cy="16" r="2"/><circle cx="26" cy="29" r="2"/><circle cx="32" cy="40" r="2"/></g>
    <path d="M34 11 L36 4" stroke="${O}" stroke-width="3"/>${leaf(36, 6, 10)}`,
  tomatoes: `
    <polygon points="8,34 14,18 32,12 50,18 56,34 48,50 32,56 16,50" fill="#ff3b30" ${sw}/>
    <polygon points="8,34 14,18 32,12 24,32" fill="#ff7a5c"/>
    <polygon points="56,34 48,50 32,56 40,36" fill="#d92218"/>
    <polygon points="32,16 22,10 28,16 20,20 32,19 44,20 36,16 42,10" fill="#3fbf5a" ${sw2}/>`,
  carrots: `
    <polygon points="20,16 44,16 34,60 30,60" fill="#ff8a1f" ${sw}/>
    <polygon points="20,16 32,16 31,60 30,60" fill="#ffad5c"/>
    <path d="M24 26 L30 26 M34 36 L40 36 M26 44 L31 44" stroke="#c65a00" stroke-width="2.4"/>
    <polygon points="32,16 22,2 30,10 32,0 34,10 42,2" fill="#3fbf5a" ${sw2}/>`,
  orange: `
    <polygon points="10,32 16,16 32,10 48,16 54,32 48,48 32,54 16,48" fill="#ff9f1a" ${sw}/>
    <polygon points="10,32 16,16 32,10 26,30" fill="#ffc04d"/>
    <polygon points="54,32 48,48 32,54 38,36" fill="#f07a00"/>
    <g fill="#e67300"><circle cx="40" cy="24" r="1.4"/><circle cx="24" cy="42" r="1.4"/><circle cx="42" cy="40" r="1.4"/></g>
    ${leaf(32, 12, -30)}`,
  lemon: `
    <path d="M6 34 L14 22 C22 12 42 12 50 22 L58 34 L50 44 C42 54 22 54 14 44 Z" fill="#ffe94d" ${sw}/>
    <path d="M14 22 C22 12 42 12 50 22 L32 28 Z" fill="#fff27a"/>
    <path d="M14 44 C22 54 42 54 50 44 L32 38 Z" fill="#f2cf1a"/>`,
  lime: `
    <path d="M8 34 L16 22 C24 14 40 14 48 22 L56 34 L48 44 C40 52 24 52 16 44 Z" fill="#6ad13d" ${sw}/>
    <path d="M16 22 C24 14 40 14 48 22 L32 28 Z" fill="#9be86a"/>
    <path d="M16 44 C24 52 40 52 48 44 L32 38 Z" fill="#3fa62a"/>`,
  avocado: `
    <path d="M32 6 C22 6 20 18 16 30 C10 46 18 60 32 60 C46 60 54 46 48 30 C44 18 42 6 32 6 Z" fill="#3d6b2a" ${sw}/>
    <path d="M32 14 C26 14 25 24 22 33 C18 45 23 54 32 54 C41 54 46 45 42 33 C39 24 38 14 32 14 Z" fill="#c9e86a"/>
    <circle cx="32" cy="40" r="8" fill="#8a5a33" ${sw2}/><circle cx="30" cy="38" r="2.5" fill="#b07a4a"/>`,
  pineapple: `
    <polygon points="32,26 18,4 28,14 32,0 36,14 46,4" fill="#3fbf5a" ${sw2}/>
    <polygon points="18,32 24,22 40,22 46,32 46,50 38,60 26,60 18,50" fill="#ffc62e" ${sw}/>
    <polygon points="18,32 24,22 32,22 26,44 18,50" fill="#ffdb5c"/>
    <g stroke="#d98a00" stroke-width="2" fill="none"><path d="M20 28 L44 54"/><path d="M28 22 L46 40"/><path d="M18 40 L34 58"/><path d="M44 28 L20 54"/><path d="M36 22 L18 40"/><path d="M46 40 L30 58"/></g>`,
  mango: `
    <path d="M14 40 C8 24 20 8 36 10 C52 12 60 28 52 42 C46 54 22 58 14 40 Z" fill="#ffb21f" ${sw}/>
    <path d="M14 40 C8 24 20 8 36 10 C28 18 22 30 30 44 Z" fill="#ff5a3c" opacity=".85"/>
    <path d="M52 42 C46 54 30 56 24 50 C36 50 46 44 52 34 Z" fill="#7ac943" opacity=".8"/>
    <path d="M36 10 L38 4" stroke="${O}" stroke-width="3"/>`,
  watermelon: `
    <ellipse cx="32" cy="34" rx="27" ry="22" fill="#3fa64a" ${sw}/>
    <g fill="#1f7a2e"><path d="M14 18 C10 30 12 44 18 52 L22 50 C16 42 15 30 18 19Z"/><path d="M28 12 C25 26 25 42 28 56 L32 56 C29 42 29 26 32 12Z"/><path d="M44 14 C48 26 48 42 44 54 L48 52 C52 42 52 28 48 17Z"/></g>
    <ellipse cx="22" cy="24" rx="6" ry="3" fill="#a8e86a" opacity=".55" transform="rotate(-30 22 24)"/>`,
  dragonfruit: `
    <path d="M32 6 C16 10 10 26 12 40 C14 52 24 58 32 58 C40 58 50 52 52 40 C54 26 48 10 32 6 Z" fill="#ff3d8b" ${sw}/>
    <g fill="#7ad14a" ${sw2}><polygon points="14,26 4,22 14,32"/><polygon points="50,26 60,22 50,32"/><polygon points="22,46 14,54 26,52"/><polygon points="42,46 50,54 38,52"/><polygon points="26,10 22,2 32,8"/><polygon points="38,10 44,2 34,8"/></g>
    <polygon points="20,18 32,10 30,30 18,36" fill="#ff7ab0"/>`,
  coconut: `
    <polygon points="8,32 14,16 32,8 50,16 56,32 50,48 32,56 14,48" fill="#8a5a33" ${sw}/>
    <polygon points="8,32 14,16 32,8 26,28" fill="#a8744a"/>
    <g stroke="#5a3418" stroke-width="2"><path d="M16 22 l6 4 M40 14 l2 6 M46 40 l6 2 M20 44 l4 -4 M34 46 l2 6"/></g>
    <g fill="#3b2410"><circle cx="26" cy="26" r="3"/><circle cx="36" cy="26" r="3"/><circle cx="31" cy="34" r="3"/></g>`,
  kiwi: `
    <ellipse cx="32" cy="32" rx="24" ry="20" fill="#9a6b3a" ${sw}/>
    <ellipse cx="32" cy="32" rx="16" ry="13" fill="#7ac943" ${sw2}/>
    <ellipse cx="32" cy="32" rx="5" ry="4" fill="#f4f7c8"/>
    <g fill="${O}"><circle cx="24" cy="30" r="1.3"/><circle cx="40" cy="30" r="1.3"/><circle cx="28" cy="24" r="1.3"/><circle cx="36" cy="24" r="1.3"/><circle cx="28" cy="40" r="1.3"/><circle cx="36" cy="40" r="1.3"/></g>`,
  corn: `
    <path d="M32 4 C22 10 20 30 22 46 L32 60 L42 46 C44 30 42 10 32 4 Z" fill="#ffd23f" ${sw}/>
    <g fill="#ffe98a"><circle cx="28" cy="16" r="2.4"/><circle cx="36" cy="16" r="2.4"/><circle cx="27" cy="25" r="2.4"/><circle cx="34" cy="25" r="2.4"/><circle cx="28" cy="34" r="2.4"/><circle cx="36" cy="34" r="2.4"/></g>
    <path d="M32 60 C20 54 12 40 14 26 C20 38 26 46 32 50 Z" fill="#4cc552" ${sw2}/>
    <path d="M32 60 C44 54 52 40 50 26 C44 38 38 46 32 50 Z" fill="#3fa64a" ${sw2}/>`,
  milk: carton('#4aa8ff', '#e9f6ff', 'MILK', `<path d="M26 44 C26 36 32 32 32 32 C32 32 38 36 38 44 Z" fill="#4aa8ff"/>`),
  juice: carton('#ff9f1a', '#ffd35c', 'JUICE', `<circle cx="32" cy="39" r="7" fill="#ff9f1a" ${sw2}/><path d="M32 32 L32 46 M25 39 L39 39" stroke="#fff" stroke-width="1.6"/>`),
  strawberries: `
    <polygon points="8,26 56,26 52,56 12,56" fill="#dff6ff" ${sw}/>
    <g ${sw2}><path d="M20 30 L14 40 L20 50 L26 40 Z" fill="#ff3d5a"/><path d="M34 28 L28 38 L34 48 L40 38 Z" fill="#ff3d5a"/><path d="M46 32 L40 42 L46 52 L52 42 Z" fill="#ff3d5a"/></g>
    <polygon points="6,22 58,22 56,28 8,28" fill="#bfeaff" ${sw2}/>
    <rect x="20" y="10" width="24" height="10" rx="3" fill="#ff4f7a" ${sw2}/>`,
  rolls: `
    <path d="M10 26 C10 14 54 14 54 26 L52 54 L12 54 Z" fill="#f6fbff" opacity=".8" ${sw}/>
    <g ${sw2}><ellipse cx="24" cy="40" rx="10" ry="8" fill="#e0a052"/><ellipse cx="40" cy="40" rx="10" ry="8" fill="#e0a052"/><ellipse cx="32" cy="30" rx="10" ry="8" fill="#eab36a"/></g>
    <path d="M24 12 L32 18 L40 12" fill="#ff3d5a" ${sw2}/>`,
  eggs: `
    <polygon points="6,30 58,30 54,52 10,52" fill="#c9a77a" ${sw}/>
    <g fill="#fffaf0" ${sw2}><ellipse cx="17" cy="28" rx="6" ry="7"/><ellipse cx="29" cy="27" rx="6" ry="7"/><ellipse cx="41" cy="27" rx="6" ry="7"/><ellipse cx="52" cy="28" rx="5" ry="6"/></g>
    <path d="M10 40 L54 40" stroke="#a07a4a" stroke-width="2"/>`,
  cereal: box('#ff6f3c', '#d94f1f', `<circle cx="29" cy="30" r="9" fill="#ffd23f" ${sw2}/><text x="29" y="50" text-anchor="middle" font-size="7" font-family="Lilita One, sans-serif" fill="#fff">CAPY</text>`),
  cheese: `
    <polygon points="6,44 58,30 58,50 6,56" fill="#ffc62e" ${sw}/>
    <polygon points="6,44 40,14 58,30" fill="#ffe066" ${sw}/>
    <g fill="#f0a800"><circle cx="20" cy="50" r="3"/><circle cx="40" cy="44" r="2.5"/><circle cx="34" cy="28" r="2.5"/></g>`,
  yogurt: `
    <polygon points="14,18 50,18 46,56 18,56" fill="#fff6e5" ${sw}/>
    <rect x="12" y="12" width="40" height="7" rx="2" fill="#ffb21f" ${sw2}/>
    <path d="M22 32 C26 26 38 26 42 32 C42 40 22 40 22 32 Z" fill="#ffb21f" ${sw2}/>`,
  cookies: box('#7a4bd1', '#5a30a8', `<g ${sw2}><circle cx="24" cy="26" r="7" fill="#c98a4b"/><circle cx="34" cy="40" r="7" fill="#c98a4b"/></g><g fill="#5a3412"><circle cx="22" cy="24" r="1.5"/><circle cx="26" cy="28" r="1.5"/><circle cx="33" cy="38" r="1.5"/><circle cx="36" cy="42" r="1.5"/></g>`),
  chips: `
    <path d="M12 8 L52 8 L48 34 L52 58 L12 58 L16 34 Z" fill="#ffd23f" ${sw}/>
    <path d="M12 8 L52 8 L50 14 L14 14 Z" fill="#ff6f3c"/><path d="M12 58 L52 58 L50 52 L14 52 Z" fill="#ff6f3c"/>
    <path d="M20 30 C26 22 40 22 44 30 C40 42 26 42 20 30 Z" fill="#fff27a" ${sw2}/>`,
  icecream: `
    <polygon points="12,20 52,20 48,58 16,58" fill="#e8fbff" ${sw}/>
    <rect x="10" y="12" width="44" height="9" rx="3" fill="#4ad1c8" ${sw2}/>
    <circle cx="32" cy="38" r="9" fill="#fffaf0" ${sw2}/><circle cx="30" cy="36" r="2.5" fill="#8a5a33"/>`,
  soup: `
    <rect x="14" y="10" width="36" height="46" rx="4" fill="#ff3b30" ${sw}/>
    <rect x="14" y="26" width="36" height="16" fill="#fff6e5" ${sw2}/>
    <ellipse cx="32" cy="10" rx="18" ry="4" fill="#d9d9e6" ${sw2}/>
    <circle cx="32" cy="34" r="5" fill="#ff3b30"/>`,
  honey: `
    <path d="M16 22 L48 22 L50 54 C50 58 14 58 14 54 Z" fill="#ffb21f" ${sw}/>
    <rect x="18" y="12" width="28" height="10" rx="3" fill="#c98a4b" ${sw2}/>
    <polygon points="32,30 40,34 40,44 32,48 24,44 24,34" fill="#fff27a" ${sw2}/>`,
  water: `
    <path d="M24 4 L40 4 L40 12 C48 16 48 22 48 26 L48 56 C48 60 16 60 16 56 L16 26 C16 22 16 16 24 12 Z" fill="#bfeaff" ${sw}/>
    <rect x="16" y="30" width="32" height="14" fill="#2f7bff" ${sw2}/>
    <path d="M30 34 C28 38 32 40 34 38" stroke="#fff" stroke-width="2" fill="none"/>
    <rect x="25" y="2" width="14" height="5" fill="#2f7bff" ${sw2}/>`,
};

export function productArt(id: ProductId, size = 56): string {
  return svg(ART[id], size);
}

/** A little cluster of the same item (for "How many?" and belt tiles with more than one). */
export function cluster(id: ProductId, count: number, size = 56): string {
  if (count <= 1) return productArt(id, size);
  const spots: [number, number][] = [
    [0, 0],
    [0.5, 0],
    [0.25, 0.42],
    [0.75, 0.42],
  ];
  const s = size * 0.56;
  return `<span class="cluster" style="width:${size}px;height:${size}px">${spots
    .slice(0, Math.min(count, 4))
    .map(([x, y]) => `<span style="left:${x * (size - s) * 1.3}px;top:${y * (size - s) * 1.6}px">${productArt(id, s)}</span>`)
    .join('')}</span>`;
}

/** Bigger spread for counting on the scale: one picture per piece. */
export function countRow(id: ProductId, count: number, size = 52): string {
  return Array.from({ length: count }, () => productArt(id, size)).join('');
}

export function barcode(upc: string, width = 64): string {
  const digits = upc.replace(/\D/g, '');
  let x = 2;
  const bars: string[] = [];
  for (let i = 0; x < 59; i++) {
    const d = Number(digits[i % digits.length] ?? 3);
    const w = 0.7 + ((d * 7 + i * 3) % 4) * 0.55;
    if (i % 2 === 0) bars.push(`<rect x="${x.toFixed(1)}" y="2" width="${w.toFixed(1)}" height="16"/>`);
    x += w + 0.6 + ((d + i) % 2) * 0.5;
  }
  return `<svg class="barcode" viewBox="0 0 62 20" width="${width}" height="${(width * 20) / 62}" aria-hidden="true"><rect width="62" height="20" fill="#fff"/><g fill="#111">${bars.join('')}</g></svg>`;
}

const BILL_COLORS: Record<number, [string, string]> = {
  10000: ['#9be8c0', '#2f8a5e'],
  5000: ['#ffd6a8', '#b0642a'],
  2000: ['#b9f0a8', '#3a8a2e'],
  1000: ['#ffe3a0', '#b08a1a'],
  500: ['#c9d8ff', '#3f5fb0'],
  100: ['#d7f5c4', '#4f8a3a'],
};

export function billArt(cents: number, width = 76): string {
  const [bg, ink] = BILL_COLORS[cents] ?? BILL_COLORS[100];
  const n = cents / 100;
  return `<svg class="money-svg" viewBox="0 0 100 48" width="${width}" height="${(width * 48) / 100}" aria-hidden="true">
    <rect x="2" y="2" width="96" height="44" rx="5" fill="${bg}" stroke="${ink}" stroke-width="3"/>
    <rect x="9" y="8" width="82" height="32" rx="3" fill="none" stroke="${ink}" stroke-width="1.4" opacity=".6"/>
    <ellipse cx="50" cy="24" rx="13" ry="13" fill="#fff" opacity=".6" stroke="${ink}" stroke-width="1.4"/>
    <text x="50" y="30" text-anchor="middle" font-size="16" font-family="Lilita One, sans-serif" fill="${ink}">${n}</text>
    <text x="16" y="20" font-size="10" font-family="Lilita One, sans-serif" fill="${ink}">${n}</text>
    <text x="84" y="40" text-anchor="end" font-size="10" font-family="Lilita One, sans-serif" fill="${ink}">${n}</text>
  </svg>`;
}

const COINS: Record<number, { r: number; fill: string; ink: string; label: string }> = {
  25: { r: 23, fill: '#dfe4ea', ink: '#6b7480', label: '25¢' },
  10: { r: 17, fill: '#e6eaef', ink: '#6b7480', label: '10¢' },
  5: { r: 20, fill: '#cfd6dd', ink: '#5d6670', label: '5¢' },
  1: { r: 18, fill: '#d98b4a', ink: '#8a4a1a', label: '1¢' },
};

export function coinArt(cents: number, size = 48): string {
  const c = COINS[cents] ?? COINS[1];
  const scale = size / 48;
  return `<svg class="money-svg coin" viewBox="0 0 48 48" width="${size * (c.r / 23)}" height="${size * (c.r / 23)}" style="--s:${scale}" aria-hidden="true">
    <g transform="translate(24 24) scale(${(23 / c.r).toFixed(3)})">
      <circle r="${c.r}" fill="${c.fill}" stroke="${c.ink}" stroke-width="2.6"/>
      <circle r="${c.r - 4}" fill="none" stroke="${c.ink}" stroke-width="1.2" opacity=".6"/>
      <text y="${c.r * 0.26}" text-anchor="middle" font-size="${c.r * 0.72}" font-family="Lilita One, sans-serif" fill="${c.ink}">${c.label}</text>
    </g>
  </svg>`;
}

export function moneyArt(cents: number, size = 76): string {
  return cents >= 100 ? billArt(cents, size) : coinArt(cents, Math.round(size * 0.62));
}

export function cardArt(width = 110): string {
  return `<svg class="card-svg" viewBox="0 0 86 54" width="${width}" height="${(width * 54) / 86}" aria-hidden="true">
    <rect x="2" y="2" width="82" height="50" rx="7" fill="#2f7bff" stroke="${O}" stroke-width="3"/>
    <path d="M2 30 C30 20 56 40 84 26 L84 45 C84 49 81 52 77 52 L9 52 C5 52 2 49 2 45 Z" fill="#9a5cff" opacity=".7"/>
    <rect x="10" y="14" width="14" height="11" rx="2" fill="#ffd23f" stroke="${O}" stroke-width="1.6"/>
    <text x="10" y="44" font-size="7" font-family="Lilita One, sans-serif" fill="#fff">CAPY BANK</text>
    <text x="76" y="20" text-anchor="end" font-size="6" font-family="Lilita One, sans-serif" fill="#fff">DEBIT</text>
  </svg>`;
}

export function receiptArt(width = 120): string {
  return `<svg class="receipt-svg" viewBox="0 0 60 80" width="${width}" height="${(width * 80) / 60}" aria-hidden="true">
    <path d="M6 2 L54 2 L54 74 L50 78 L46 74 L42 78 L38 74 L34 78 L30 74 L26 78 L22 74 L18 78 L14 74 L10 78 L6 74 Z" fill="#fff" stroke="${O}" stroke-width="2.4" stroke-linejoin="round"/>
    <text x="30" y="13" text-anchor="middle" font-size="7" font-family="Lilita One, sans-serif" fill="${O}">CAPY MART</text>
    <g stroke="#b9a8c4" stroke-width="2"><path d="M12 22 H40"/><path d="M12 30 H36"/><path d="M12 38 H42"/><path d="M12 46 H34"/></g>
    <g stroke="#b9a8c4" stroke-width="2"><path d="M44 22 H48"/><path d="M42 30 H48"/><path d="M44 38 H48"/><path d="M42 46 H48"/></g>
    <path d="M12 56 H48" stroke="${O}" stroke-width="2"/>
    <text x="12" y="66" font-size="6.5" font-family="Lilita One, sans-serif" fill="${O}">THANK YOU!</text>
  </svg>`;
}

/** Cart icon used in buttons (matches the logo's cart). */
export function cartIcon(size = 30): string {
  return `<svg viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4 H7 L10 20 H26 L29 9 H9"/><circle cx="12" cy="26" r="2.4" fill="currentColor"/><circle cx="24" cy="26" r="2.4" fill="currentColor"/></svg>`;
}

export function peopleIcon(size = 30): string {
  return `<svg viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true" fill="currentColor"><circle cx="11" cy="10" r="5"/><circle cx="23" cy="10" r="5"/><path d="M1 28 C1 20 6 17 11 17 C16 17 21 20 21 28 Z"/><path d="M19 17.6 C20.5 17.2 21.8 17 23 17 C28 17 31 20 31 28 H23 C23 23 21.6 19.6 19 17.6 Z"/></svg>`;
}

export function gearIcon(size = 30): string {
  return `<svg viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true" fill="currentColor"><path d="M13.5 2 h5 l.8 4 a10 10 0 0 1 2.7 1.6 l3.9-1.3 2.5 4.3-3.1 2.7 a10 10 0 0 1 0 3.2 l3.1 2.7-2.5 4.3-3.9-1.3 a10 10 0 0 1-2.7 1.6 l-.8 4 h-5 l-.8-4 a10 10 0 0 1-2.7-1.6 l-3.9 1.3-2.5-4.3 3.1-2.7 a10 10 0 0 1 0-3.2 L3.6 10.6 6.1 6.3 10 7.6 a10 10 0 0 1 2.7-1.6 Z M16 11 a5 5 0 1 0 0 10 a5 5 0 1 0 0-10 Z" fill-rule="evenodd"/></svg>`;
}
