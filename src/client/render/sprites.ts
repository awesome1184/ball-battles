// Hand-drawn weapon sprites. Each is a 36 x 24 pixel grid, grip on the left at
// x = 2, pointing right along row 12. One character per pixel:
//   k outline   1-4 steel (light to dark)   w W v wood   g G h gold
//   r R red     b B blue    f F feather/string   p P green   . empty

import type { WeaponId } from '../../shared/engine/weapons.ts';

const GW = 36;
const GH = 24;

export type Sprite = { rows: string[]; palette: Record<string, string> };

export const PALETTE: Record<string, string> = {
  "k": '#1b1a17',
  "1": '#f2f5f8',
  "2": '#c2cad4',
  "3": '#8893a2',
  "4": '#5d6776',
  "w": '#d39a5c',
  "W": '#9b6232',
  "v": '#64391a',
  "g": '#ffe27a',
  "G": '#e0a326',
  "h": '#9c6a10',
  "r": '#c9463d',
  "R": '#8e2a24',
  "b": '#5aa8e6',
  "B": '#2f6fae',
  "f": '#f6f1e7',
  "F": '#cfc6b4',
  "p": '#a6d96a',
  "P": '#5e9a2e'
};

export function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number): number => Math.max(0, Math.min(255, v + amount));
  return `#${((1 << 24) | (c(n >> 16) << 16) | (c((n >> 8) & 255) << 8) | c(n & 255)).toString(16).slice(1)}`;
}

const GRIDS: Partial<Record<WeaponId, string[]>> = {
  sword: [
    '....................................',
    '....................................',
    '....................................',
    '....................................',
    '....................................',
    '....................................',
    '...........kkk......................',
    '...........kgk......................',
    '...........kGk......................',
    '..kkk......kGkkkkkkkkkkkkkkkkkkkkk..',
    '.kgGhkkkkkkkGk1111111111111111111kk.',
    '.kGhhkrRrRrkhk222222222222222222222k',
    '.kGhhkRrRrRkhk3333333333333333333kk.',
    '..khhkkkkkkkhkkkkkkkkkkkkkkkkkkkkk..',
    '...kkk.....kGk......................',
    '...........kGk......................',
    '...........khk......................',
    '...........kkk......................'
  ],
  dagger: [
    '....................................',
    '....................................',
    '....................................',
    '....................................',
    '....................................',
    '....................................',
    '....................................',
    '....................................',
    '...............kk...................',
    '..kkk.........kgk...................',
    '.kGgkkkkkkkkkkkGkkkkkkkkkkkkk.......',
    '.kGhkbBbBbBbBkkGk111111111111kkk....',
    '.kGhkBbBbBbBbkkhk22222222222223333kk',
    '.khhkkkkkkkkkkkhk3333333333334kkk...',
    '..kkk.........khk.kkkkkkkkkkkk......',
    '...............kk...................'
  ],
  spear: [
    '....................................',
    '....................................',
    '....................................',
    '....................................',
    '....................................',
    '......................kkkk..........',
    '.....................k1122kk........',
    '....................k11222333kk.....',
    '...................k112223333344kk..',
    '..................kk2233333344444kk.',
    '.kk.kkkkkkkkkkkkkkkkk3333344444444kk',
    'kWWkwwwwwwwwwwwwwwkGgk2333344444kk..',
    'kWvkWWWWWWWWWWWWWWkGhk2233344kk.....',
    '.kk.kkkkkkkkkkkkkkkkkk223344kk......',
    '....................kk2234kk........',
    '.....................kk3kk..........',
    '......................kk............'
  ],
  axe: [
    '....................................',
    '....................................',
    '......................kkkkkkk.......',
    '.....................k11112222kk....',
    '....................k1112222223kk...',
    '....................k11222223333k...',
    '....................k12222233333k...',
    '.....................k1222233334k...',
    '......................kk2223334k....',
    '.kkk...................k22334k......',
    '.kWWkkkkkkkkkkkkkkkkkkkk3344k.......',
    '.kWvkwwwwwwwwwwwwwwwwwkkGgkk........',
    '.kvvkWWWWWWWWWWWWWWWWWkkGhkk........',
    '.kkk..kkkkkkkkkkkkkkkkk2234k........',
    '......................k22334k.......',
    '.....................k1222333kk.....',
    '....................k11222333k......',
    '....................k112222334k.....',
    '....................k12222333kk.....',
    '.....................kk22233k.......',
    '.......................kkkk.........'
  ],
  hammer: [
    '....................................',
    '....................................',
    '....................................',
    '....................................',
    '..........................kkkkkkkk..',
    '.........................k12222233k.',
    '.........................k12222334k.',
    '.........................k12223334k.',
    '.kkk.....................k1kkkkk34k.',
    '.kWWkkkkkkkkkkkkkkkkkkkkkk1k333k34k.',
    '.kWvkwwwwwwwwwwwwwwwwwwwwk1k334k44k.',
    '.kvvkWWWWWWWWWWWWWWWWWWWWk2k344k44k.',
    '.kkk.kkkkkkkkkkkkkkkkkkkkk2kkkkk44k.',
    '.........................k22233344k.',
    '.........................k23333444k.',
    '.........................k33344444k.',
    '..........................kkkkkkkk..'
  ],
  scythe: [
    '....................................',
    '................kkkkkkkkkk..........',
    '............kkkk1111122222kk........',
    '..........kk11112222222233333kk.....',
    '.........k1122kkkkkkkkkk333344kk....',
    '........k12kk..........kkk34444k....',
    '.......k2kk...............kk44kk....',
    '.......kk..................k44k.....',
    '............................kGk.....',
    '............................kGk.....',
    '.kk.kkkkkkkkkkkkkkkkkkkkkkkkkGkkk...',
    'kWWkwwwwwwwwwwwwwwwwwwwwwwwkhkwwk...',
    'kWvkWWWWWWWWWWWWWWWWWWWWWWWkhkWWk...',
    '.kk.kkkkkkkkkkkkkkkkkkkkkkkkkkkkk...'
  ],
  chakram: [
    '....................................',
    '....................................',
    '....................................',
    '..........................kkkkk.....',
    '........................kk12223kk...',
    '.......................k1122222334k.',
    '......................k122kkkkk2334k',
    '.....................k12kk.....kk34k',
    '.....................k2k.........k4k',
    'kkk................k12k.........k44k',
    'kWWkkkkkkkkkkkkkkkkkk2k.........k34k',
    'kWvkwwwwwwwwwwwwwwwkGgk.........k34k',
    'kvvkWWWWWWWWWWWWWWWkGhk.........k44k',
    'kkk.kkkkkkkkkkkkkkkkk3k.........k4k.',
    '....................k3k.........k4k.',
    '....................k33kk.....kk44k.',
    '.....................k334kkkkk444k..',
    '......................k333444444k...',
    '.......................kk34444kk....',
    '.........................kkkkk......'
  ],
  trident: [
    '....................................',
    '....................................',
    '....................................',
    '....................................',
    '............................kk......',
    '........................kkkkk1kk....',
    '........................kGgk1122kk..',
    '........................kGhkkkkk....',
    '........................kGhk........',
    '........................kGhk....kk..',
    '.kkk.kkkkkkkkkkkkkkkkkkkkGhkkkkk1kk.',
    '.kWWkwwwwwwwwwwwwwwwwwkGgGgggggg11kk',
    '.kvvkWWWWWWWWWWWWWWWWWkhGhhhhhhh22kk',
    '.kkk.kkkkkkkkkkkkkkkkkkkkGhkkkkk2kk.',
    '........................kGhk....kk..',
    '........................kGhk........',
    '........................kGhkkkkk....',
    '........................kGgk2233kk..',
    '........................kkkkk3kk....',
    '............................kk......'
  ],
  bow: [
    '....................kkk.............',
    '...................kwWk.............',
    '...................kWvkk............',
    '....................kWvk............',
    '....................kWWvk...........',
    '.....................kWWvkk.........',
    '.....................kfkWWvk........',
    '......................kFkWWvk.......',
    '......................kFk.kWWk......',
    '.kkk..................kFk..kWvk.....',
    '.kWWkkkkkkkkkkkkkkkkkkkFk..kWvk.....',
    '.kWvkwwwwwwwwwwwwwwwwwkrRk..kWvk....',
    '.kvvkWWWWWWWWWWWWWWWWWkRrk..kWvk....',
    '.kkk.kkkkkkkkkkkkkkkkkkFkk..kWvk....',
    '......................kFk..kWvk.....',
    '......................kFk.kWWk......',
    '......................kFkWWvk.......',
    '.....................kfkWWvk........',
    '.....................kWWvkk.........',
    '....................kWWvk...........',
    '....................kWvk............',
    '...................kWvkk............',
    '...................kwWk.............',
    '....................kkk.............'
  ],
  lance: [
    '....................................',
    '....................................',
    '....................................',
    '....................................',
    '....................................',
    '....................................',
    '..............kkkk..................',
    '.............kGggkkk................',
    '............kGgg111kkkk.............',
    '.kkk.......kGgg11122222kkkk.........',
    '.kWWkkkkkkkhGgk1122222222223kkkk....',
    '.kWvkrrrrrrkhGk12222222222222233kkk.',
    '.kvvkRRRRRRkhGk2333333333333334444kk',
    '.kkk.kkkkkkkhGk3333333333333444kk...',
    '............khhk3344444444444kk.....',
    '.............khhk444444kkkkk........',
    '..............kkkkkkkkk.............'
  ]
};

export const SPRITES: Partial<Record<WeaponId, Sprite>> = Object.fromEntries(
  Object.entries(GRIDS).map(([id, rows]) => [id, { rows: [...rows, ...Array<string>(GH - rows.length).fill('.'.repeat(GW))], palette: PALETTE }])
);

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
