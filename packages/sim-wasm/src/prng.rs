/// Deterministic SplitMix64 helper used strictly for expanding a 64-bit seed
/// into a non-zero 128-bit state for Xoshiro128**.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct SplitMix64 {
    state: u64,
}

impl SplitMix64 {
    pub const fn new(seed: u64) -> Self {
        Self { state: seed }
    }

    pub fn next_u64(&mut self) -> u64 {
        self.state = self.state.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.state;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }
}

/// Deterministic Xoshiro128** PRNG using only 32-bit integer arithmetic so that
/// Rust/WASM and TypeScript implementations produce bit-identical sequences.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Xoshiro128StarStar {
    s: [u32; 4],
}

impl Xoshiro128StarStar {
    pub fn from_seed(seed: u64) -> Self {
        let mut sm = SplitMix64::new(seed);
        let a = sm.next_u64();
        let b = sm.next_u64();
        let mut s = [
            (a & 0xFFFF_FFFF) as u32,
            (a >> 32) as u32,
            (b & 0xFFFF_FFFF) as u32,
            (b >> 32) as u32,
        ];
        if s == [0, 0, 0, 0] {
            s[0] = 0x6D2B_79F5;
        }
        Self { s }
    }

    pub const fn from_state(s: [u32; 4]) -> Result<Self, &'static str> {
        if (s[0] | s[1] | s[2] | s[3]) == 0 {
            return Err("Xoshiro128StarStar state cannot be all zeros");
        }
        Ok(Self { s })
    }

    pub const fn state(&self) -> [u32; 4] {
        self.s
    }

    pub fn next_u32(&mut self) -> u32 {
        let result = self.s[1].wrapping_mul(5).rotate_left(7).wrapping_mul(9);
        let t = self.s[1] << 9;

        self.s[2] ^= self.s[0];
        self.s[3] ^= self.s[1];
        self.s[1] ^= self.s[2];
        self.s[0] ^= self.s[3];

        self.s[2] ^= t;
        self.s[3] = self.s[3].rotate_left(11);

        result
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn deterministic_sequence_for_same_seed() {
        let mut a = Xoshiro128StarStar::from_seed(42);
        let mut b = Xoshiro128StarStar::from_seed(42);
        for _ in 0..1000 {
            assert_eq!(a.next_u32(), b.next_u32());
        }
    }

    #[test]
    fn different_seeds_diverge() {
        let mut a = Xoshiro128StarStar::from_seed(1);
        let mut b = Xoshiro128StarStar::from_seed(2);
        let seq_a: Vec<u32> = (0..16).map(|_| a.next_u32()).collect();
        let seq_b: Vec<u32> = (0..16).map(|_| b.next_u32()).collect();
        assert_ne!(seq_a, seq_b);
    }

    #[test]
    fn state_roundtrip_matches() {
        let mut a = Xoshiro128StarStar::from_seed(0xDEAD_BEEF_CAFE_BABE);
        for _ in 0..10 {
            a.next_u32();
        }
        let mut b = Xoshiro128StarStar::from_state(a.state()).expect("non-zero state");
        for _ in 0..50 {
            assert_eq!(a.next_u32(), b.next_u32());
        }
    }

    #[test]
    fn rejects_all_zero_state() {
        assert!(Xoshiro128StarStar::from_state([0, 0, 0, 0]).is_err());
    }
}
