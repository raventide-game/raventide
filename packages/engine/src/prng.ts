const MASK_64 = (1n << 64n) - 1n;

export type PrngState = readonly [number, number, number, number];

function rotl32(x: number, k: number): number {
  return ((x << k) | (x >>> (32 - k))) >>> 0;
}

class SplitMix64 {
  private state: bigint;

  constructor(seed: bigint) {
    this.state = seed & MASK_64;
  }

  nextU64(): bigint {
    this.state = (this.state + 0x9e3779b97f4a7c15n) & MASK_64;
    let z = this.state;
    z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & MASK_64;
    z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & MASK_64;
    return (z ^ (z >> 31n)) & MASK_64;
  }
}

export class Xoshiro128StarStar {
  private s0: number;
  private s1: number;
  private s2: number;
  private s3: number;

  private constructor(s: PrngState) {
    this.s0 = s[0] >>> 0;
    this.s1 = s[1] >>> 0;
    this.s2 = s[2] >>> 0;
    this.s3 = s[3] >>> 0;
  }

  static fromSeed(seed: number | bigint): Xoshiro128StarStar {
    const seed64 = typeof seed === "bigint" ? seed & MASK_64 : BigInt(seed >>> 0);
    const sm = new SplitMix64(seed64);
    const a = sm.nextU64();
    const b = sm.nextU64();
    let s0 = Number(a & 0xffffffffn) >>> 0;
    const s1 = Number((a >> 32n) & 0xffffffffn) >>> 0;
    const s2 = Number(b & 0xffffffffn) >>> 0;
    const s3 = Number((b >> 32n) & 0xffffffffn) >>> 0;
    if ((s0 | s1 | s2 | s3) === 0) {
      s0 = 0x6d2b79f5;
    }
    return new Xoshiro128StarStar([s0, s1, s2, s3]);
  }

  static fromState(state: PrngState): Xoshiro128StarStar {
    const s0 = state[0] >>> 0;
    const s1 = state[1] >>> 0;
    const s2 = state[2] >>> 0;
    const s3 = state[3] >>> 0;
    if ((s0 | s1 | s2 | s3) === 0) {
      throw new RangeError("Xoshiro128StarStar state cannot be all zeros");
    }
    return new Xoshiro128StarStar([s0, s1, s2, s3]);
  }

  state(): PrngState {
    return [this.s0, this.s1, this.s2, this.s3];
  }

  nextU32(): number {
    const result = Math.imul(rotl32(Math.imul(this.s1, 5) >>> 0, 7), 9) >>> 0;
    const t = (this.s1 << 9) >>> 0;

    this.s2 = (this.s2 ^ this.s0) >>> 0;
    this.s3 = (this.s3 ^ this.s1) >>> 0;
    this.s1 = (this.s1 ^ this.s2) >>> 0;
    this.s0 = (this.s0 ^ this.s3) >>> 0;

    this.s2 = (this.s2 ^ t) >>> 0;
    this.s3 = rotl32(this.s3, 11);

    return result;
  }

  nextInt(maxExclusive: number): number {
    if (!Number.isInteger(maxExclusive) || maxExclusive <= 0 || maxExclusive > 0x100000000) {
      throw new RangeError(`maxExclusive must be an integer in [1, 2^32], got ${maxExclusive}`);
    }
    const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
    let r = this.nextU32();
    while (r >= limit) {
      r = this.nextU32();
    }
    return r % maxExclusive;
  }
}
