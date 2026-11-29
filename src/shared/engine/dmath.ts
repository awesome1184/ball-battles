// Trig that gives the same bits in every JavaScript engine.
//
// Math.sin, Math.cos and Math.atan2 are allowed to differ in the last bit
// between engines (V8 on the server, JavaScriptCore in the iOS Reddit app).
// The fights are chaotic, so one bit is enough to change a winner. These are
// ports of the fdlibm routines and use nothing but + - * / and Math.sqrt,
// which IEEE 754 pins down exactly.

export const PI = 3.141592653589793;
export const TAU = PI * 2;
const PI_LO = 1.2246467991473532e-16;

// --- sin / cos ------------------------------------------------------------

const S1 = -1.66666666666666324348e-1;
const S2 = 8.33333333332248946124e-3;
const S3 = -1.98412698298579493134e-4;
const S4 = 2.75573137070700676789e-6;
const S5 = -2.50507602534068634195e-8;
const S6 = 1.58969099521155010221e-10;

const C1 = 4.16666666666666019037e-2;
const C2 = -1.38888888888741095749e-3;
const C3 = 2.48015872894767294178e-5;
const C4 = -2.75573143513906633035e-7;
const C5 = 2.08757232129817482790e-9;
const C6 = -1.13596475577881948265e-11;

function kSin(x: number, y: number): number {
  const z = x * x;
  const v = z * x;
  const r = S2 + z * (S3 + z * (S4 + z * (S5 + z * S6)));
  return x - (z * (0.5 * y - v * r) - y - v * S1);
}

function kCos(x: number, y: number): number {
  const z = x * x;
  const w = z * z;
  const r = z * (C1 + z * (C2 + z * C3)) + w * w * (C4 + z * (C5 + z * C6));
  const hz = 0.5 * z;
  const one = 1 - hz;
  return one + (1 - one - hz + (z * r - x * y));
}

const INV_PIO2 = 6.36619772367581382433e-1;
const PIO2_1 = 1.57079632673412561417;
const PIO2_2 = 6.07710050630396597660e-11;
const PIO2_2T = 2.02226624879595063154e-21;

/** Reduces x to y0 + y1 in [-pi/4, pi/4] and returns the quadrant. */
function reduce(x: number, out: [number, number]): number {
  const fn = Math.round(x * INV_PIO2);
  const t = x - fn * PIO2_1;
  let w = fn * PIO2_2;
  let r: number;
  r = t - w;
  w = fn * PIO2_2T - (t - r - w);
  const y0 = r - w;
  out[0] = y0;
  out[1] = r - y0 - w;
  return ((fn % 4) + 4) % 4;
}

const scratch: [number, number] = [0, 0];

export function dsin(x: number): number {
  if (x > -0.7853981633974483 && x < 0.7853981633974483) return x === 0 ? x : kSin(x, 0);
  if (!Number.isFinite(x)) return NaN;
  const n = reduce(x, scratch);
  const [a, b] = scratch;
  switch (n) {
    case 0:
      return kSin(a, b);
    case 1:
      return kCos(a, b);
    case 2:
      return -kSin(a, b);
    default:
      return -kCos(a, b);
  }
}

export function dcos(x: number): number {
  if (x > -0.7853981633974483 && x < 0.7853981633974483) return kCos(x, 0);
  if (!Number.isFinite(x)) return NaN;
  const n = reduce(x, scratch);
  const [a, b] = scratch;
  switch (n) {
    case 0:
      return kCos(a, b);
    case 1:
      return -kSin(a, b);
    case 2:
      return -kCos(a, b);
    default:
      return kSin(a, b);
  }
}

// --- atan / atan2 ---------------------------------------------------------

const ATAN_HI = [4.63647609000806093515e-1, 7.85398163397448278999e-1, 9.82793723247329054082e-1, 1.57079632679489655800];
const ATAN_LO = [2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17, 6.12323399573676603587e-17];
const AT = [
  3.33333333333329318027e-1, -1.99999999998764832476e-1, 1.42857142725034663711e-1, -1.11111104054623557880e-1,
  9.09088713343650656196e-2, -7.69187620504482999495e-2, 6.66107313738753120669e-2, -5.83357013379057348645e-2,
  4.97687799461593236017e-2, -3.65315727442169155270e-2, 1.62858201153657823623e-2
] as const;

export function datan(value: number): number {
  if (value !== value) return NaN;
  const neg = value < 0;
  let x = neg ? -value : value;
  if (x >= 7.378697629483821e19) return neg ? -(ATAN_HI[3]! + ATAN_LO[3]!) : ATAN_HI[3]! + ATAN_LO[3]!;
  let id = -1;
  if (x < 0.4375) {
    if (x < 3.725290298461914e-9) return value;
  } else if (x < 1.1875) {
    if (x < 0.6875) {
      id = 0;
      x = (2 * x - 1) / (2 + x);
    } else {
      id = 1;
      x = (x - 1) / (x + 1);
    }
  } else if (x < 2.4375) {
    id = 2;
    x = (x - 1.5) / (1 + 1.5 * x);
  } else {
    id = 3;
    x = -1 / x;
  }
  const z = x * x;
  const w = z * z;
  const s1 = z * (AT[0] + w * (AT[2] + w * (AT[4] + w * (AT[6] + w * (AT[8] + w * AT[10])))));
  const s2 = w * (AT[1] + w * (AT[3] + w * (AT[5] + w * (AT[7] + w * AT[9]))));
  if (id < 0) {
    const r = x - x * (s1 + s2);
    return neg ? -r : r;
  }
  const r = ATAN_HI[id]! - (x * (s1 + s2) - ATAN_LO[id]! - x);
  return neg ? -r : r;
}

export function datan2(y: number, x: number): number {
  if (x !== x || y !== y) return NaN;
  if (y === 0) {
    if (x > 0 || Object.is(x, 0)) return y;
    return Object.is(y, -0) ? -PI : PI;
  }
  if (x === 0) return y > 0 ? PI / 2 : -PI / 2;
  const z = datan(Math.abs(y / x));
  if (x > 0) return y > 0 ? z : -z;
  return y > 0 ? PI - (z - PI_LO) : z - PI_LO - PI;
}

/** sqrt is correctly rounded everywhere; Math.hypot is not. */
export function dhypot(x: number, y: number): number {
  return Math.sqrt(x * x + y * y);
}
