// Hand-placed pixel weapons. Each sprite is drawn on a 36 x 24 grid with the
// grip at x = 2, y = 12, pointing right, in four colours at most: outline,
// base, shadow and highlight.

import { weapon, type WeaponId } from '../../shared/engine/weapons.ts';

const GW = 36;
const GH = 24;

export type Sprite = { rows: string[]; palette: Record<string, string> };

export function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number): number => Math.max(0, Math.min(255, v + amount));
  const r = c(n >> 16);
  const g = c((n >> 8) & 255);
  const b = c(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

type Pt = [number, number];

function canvasGrid() {
  const px: string[][] = Array.from({ length: GH }, () => Array<string>(GW).fill('.'));
  const put = (x: number, y: number, c: string): void => {
    if (x >= 0 && x < GW && y >= 0 && y < GH) px[y]![x] = c;
  };
  const rect = (x1: number, y1: number, x2: number, y2: number, c: string): void => {
    for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) put(x, y, c);
  };
  const line = (x1: number, y1: number, x2: number, y2: number, c: string, width = 1): void => {
    const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), 1);
    const radius = (width - 1) / 2;
    for (let i = 0; i <= steps; i++) {
      const cx = x1 + ((x2 - x1) * i) / steps;
      const cy = y1 + ((y2 - y1) * i) / steps;
      for (let y = Math.floor(cy - radius); y <= Math.ceil(cy + radius); y++) {
        for (let x = Math.floor(cx - radius); x <= Math.ceil(cx + radius); x++) {
          if ((x - cx) ** 2 + (y - cy) ** 2 <= (radius + 0.65) ** 2) put(x, y, c);
        }
      }
    }
  };
  const poly = (pts: Pt[], c: string): void => {
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const minX = Math.max(0, Math.floor(Math.min(...xs)));
    const maxX = Math.min(GW - 1, Math.ceil(Math.max(...xs)));
    const minY = Math.max(0, Math.floor(Math.min(...ys)));
    const maxY = Math.min(GH - 1, Math.ceil(Math.max(...ys)));
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        let inside = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const [xi, yi] = pts[i]!;
          const [xj, yj] = pts[j]!;
          if (yi > y + 0.5 !== yj > y + 0.5 && x + 0.5 < ((xj - xi) * (y + 0.5 - yi)) / (yj - yi) + xi) inside = !inside;
        }
        if (inside) put(x, y, c);
      }
    }
  };
  const circle = (cx: number, cy: number, r: number, c: string, inner = 0): void => {
    for (let y = Math.max(0, cy - r); y <= Math.min(GH - 1, cy + r); y++) {
      for (let x = Math.max(0, cx - r); x <= Math.min(GW - 1, cx + r); x++) {
        const d = (x - cx) ** 2 + (y - cy) ** 2;
        if (d <= r * r && d >= inner * inner) put(x, y, c);
      }
    }
  };
  const haft = (end = 25): void => {
    line(2, 12, end, 12, 'i', 5);
    line(4, 11, end - 2, 11, 'f', 2);
    line(5, 10, end - 4, 10, 'h', 1);
    line(5, 14, end - 4, 14, 's', 1);
    circle(3, 12, 3, 'i');
    circle(3, 12, 1, 'h');
  };
  const wrap = (x: number): void => rect(x, 10, x + 1, 14, 's');
  return { put, rect, line, poly, circle, haft, wrap, rows: () => px.map((r) => r.join('')) };
}

type G = ReturnType<typeof canvasGrid>;

function sprite(id: WeaponId, draw: (g: G) => void): Sprite {
  const g = canvasGrid();
  draw(g);
  const base = weapon(id).color;
  return { rows: g.rows(), palette: { i: '#1b1a17', f: base, s: shade(base, -52), h: shade(base, 58) } };
}

export const SPRITES: Partial<Record<WeaponId, Sprite>> = {
  sword: sprite('sword', (g) => {
    g.haft(24);
    g.wrap(10);
    g.wrap(15);
    g.poly([[19, 8], [30, 8], [35, 12], [30, 16], [19, 16]], 'i');
    g.poly([[20, 9], [29, 9], [33, 12], [29, 15], [20, 15]], 'f');
    g.line(22, 10, 30, 10, 'h');
    g.line(21, 14, 30, 14, 's');
    g.line(19, 6, 19, 18, 'i', 4);
    g.line(19, 7, 19, 17, 'f', 2);
    g.circle(19, 12, 2, 'i');
    g.circle(19, 12, 1, 'h');
  }),
  dagger: sprite('dagger', (g) => {
    g.haft(22);
    g.wrap(11);
    g.wrap(16);
    g.poly([[20, 9], [29, 10], [35, 12], [29, 14], [20, 15], [18, 12]], 'i');
    g.poly([[21, 10], [29, 11], [33, 12], [29, 13], [21, 14], [19, 12]], 'f');
    g.line(21, 10, 31, 11, 'h');
    g.line(21, 14, 30, 13, 's');
    g.line(19, 8, 19, 16, 'i', 3);
    g.line(19, 9, 19, 15, 'f');
    g.circle(19, 12, 2, 'i');
    g.circle(19, 12, 1, 'h');
  }),
  spear: sprite('spear', (g) => {
    g.haft(30);
    g.wrap(9);
    g.wrap(15);
    g.wrap(21);
    g.poly([[26, 10], [30, 6], [33, 7], [35, 12], [33, 17], [30, 18], [26, 14]], 'i');
    g.poly([[27, 10], [30, 8], [32, 8], [34, 12], [32, 16], [30, 16], [27, 14]], 'f');
    g.line(29, 9, 33, 12, 'h');
    g.line(29, 15, 33, 12, 's');
    g.rect(24, 9, 26, 15, 'i');
    g.rect(25, 10, 26, 14, 'h');
  }),
  axe: sprite('axe', (g) => {
    g.haft(27);
    g.wrap(9);
    g.wrap(15);
    g.wrap(21);
    g.poly([[24, 3], [30, 3], [34, 6], [35, 10], [33, 12], [35, 14], [34, 18], [30, 21], [24, 21], [22, 17], [25, 12], [22, 7]], 'i');
    g.poly([[25, 5], [30, 5], [33, 7], [34, 10], [31, 12], [34, 14], [33, 17], [30, 19], [25, 19], [24, 16], [27, 12], [24, 8]], 'f');
    g.poly([[26, 6], [30, 6], [33, 8], [31, 10], [27, 11]], 'h');
    g.poly([[27, 14], [31, 14], [33, 16], [30, 18], [26, 18]], 's');
    g.line(24, 9, 24, 15, 'i', 3);
  }),
  hammer: sprite('hammer', (g) => {
    g.haft(27);
    g.wrap(9);
    g.wrap(15);
    g.wrap(21);
    g.poly([[23, 4], [32, 4], [35, 7], [35, 17], [32, 20], [23, 20], [21, 17], [21, 7]], 'i');
    g.poly([[24, 6], [31, 6], [33, 8], [33, 16], [31, 18], [24, 18], [23, 16], [23, 8]], 'f');
    g.rect(25, 6, 31, 7, 'h');
    g.rect(25, 17, 31, 18, 's');
    g.line(24, 8, 24, 16, 'h');
  }),
  scythe: sprite('scythe', (g) => {
    g.haft(24);
    g.wrap(9);
    g.wrap(15);
    g.poly([[18, 12], [21, 7], [25, 4], [30, 2], [34, 3], [35, 6], [31, 6], [28, 7], [25, 10], [23, 14], [21, 18], [17, 21], [14, 19], [17, 16]], 'i');
    g.poly([[19, 12], [22, 8], [26, 5], [31, 4], [33, 5], [30, 6], [27, 9], [24, 13], [21, 17], [18, 19], [16, 18], [19, 15]], 'f');
    g.poly([[22, 12], [25, 9], [29, 7], [32, 6], [28, 8], [25, 11], [22, 15], [19, 17]], '.');
    g.line(22, 8, 28, 5, 'h');
    g.line(17, 19, 20, 16, 's');
  }),
  chakram: sprite('chakram', (g) => {
    g.haft(25);
    g.wrap(9);
    g.wrap(15);
    g.wrap(20);
    g.circle(30, 12, 9, 'i');
    g.circle(30, 12, 7, 'f');
    g.circle(30, 12, 5, '.');
    g.circle(30, 12, 3, 's', 2);
    g.line(27, 5, 30, 4, 'h');
    g.line(34, 9, 35, 12, 'h');
    g.rect(23, 9, 25, 15, 'i');
    g.rect(24, 10, 25, 14, 'f');
  }),
  trident: sprite('trident', (g) => {
    g.haft(29);
    g.wrap(8);
    g.wrap(14);
    g.wrap(20);
    g.line(29, 4, 29, 20, 'i', 4);
    g.line(29, 5, 29, 19, 'f', 2);
    g.line(28, 5, 35, 5, 'i', 3);
    g.line(29, 5, 34, 5, 'h');
    g.line(29, 12, 35, 12, 'i', 3);
    g.line(30, 12, 34, 12, 'f');
    g.line(28, 19, 35, 19, 'i', 3);
    g.line(29, 19, 34, 19, 's');
    g.poly([[33, 2], [35, 5], [33, 8], [32, 5]], 'i');
    g.poly([[34, 4], [35, 5], [34, 6]], 'h');
    g.poly([[33, 16], [35, 19], [33, 22], [32, 19]], 'i');
    g.poly([[34, 18], [35, 19], [34, 20]], 'h');
  }),
  bow: sprite('bow', (g) => {
    g.haft(22);
    g.wrap(10);
    g.wrap(16);
    const arc: Pt[] = [[22, 2], [26, 3], [30, 6], [33, 9], [35, 12], [33, 15], [30, 18], [26, 21], [22, 22]];
    for (let i = 0; i < arc.length - 1; i++) g.line(arc[i]![0], arc[i]![1], arc[i + 1]![0], arc[i + 1]![1], 'i', 5);
    for (let i = 0; i < arc.length - 1; i++) g.line(arc[i]![0], arc[i]![1], arc[i + 1]![0], arc[i + 1]![1], 'f', 2);
    g.line(22, 3, 22, 21, 'i');
    g.line(23, 4, 23, 20, 'h');
    g.line(24, 12, 34, 12, 's');
    g.poly([[34, 10], [36, 12], [34, 14]], 'i');
    g.poly([[34, 11], [35, 12], [34, 13]], 'h');
  }),
  lance: sprite('lance', (g) => {
    g.haft(31);
    g.wrap(8);
    g.wrap(14);
    g.wrap(20);
    g.poly([[27, 10], [32, 9], [36, 12], [32, 15], [27, 14], [24, 12]], 'i');
    g.poly([[28, 11], [32, 10], [34, 12], [32, 14], [28, 13], [25, 12]], 'f');
    g.line(29, 11, 34, 12, 'h');
    g.rect(24, 9, 26, 15, 'i');
    g.rect(25, 10, 26, 14, 's');
    g.line(24, 8, 24, 16, 'i', 2);
  })
};

// Pre-render each sprite to a tiny canvas once; drawImage beats 800 fillRects.
const cache = new Map<WeaponId, HTMLCanvasElement>();

export function spriteCanvas(id: WeaponId): HTMLCanvasElement | null {
  const s = SPRITES[id];
  if (!s) return null;
  let c = cache.get(id);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = GW;
  c.height = GH;
  const g = c.getContext('2d')!;
  s.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const color = s.palette[row[x]!];
      if (color) {
        g.fillStyle = color;
        g.fillRect(x, y, 1, 1);
      }
    }
  });
  cache.set(id, c);
  return c;
}

export const SPRITE_W = GW;
export const SPRITE_H = GH;
