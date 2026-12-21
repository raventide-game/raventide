pub mod abi;
pub mod prng;

use std::ptr;

use abi::{alloc_bytes, alloc_framed_ok, dealloc_bytes, pack_frame, STATUS_ERR};
use prng::Xoshiro128StarStar;

pub const ABI_VERSION: u32 = 1;

#[no_mangle]
pub extern "C" fn rw_abi_version() -> u32 {
    ABI_VERSION
}

#[no_mangle]
pub extern "C" fn rw_alloc(len: usize) -> *mut u8 {
    alloc_bytes(len)
}

#[no_mangle]
pub unsafe extern "C" fn rw_dealloc(ptr: *mut u8, len: usize) {
    dealloc_bytes(ptr, len);
}

/// Generates `count` deterministic u32 values (little-endian) from a 64-bit seed
/// split into `(seed_lo, seed_hi)`. Returns a framed buffer owned by the caller.
#[no_mangle]
pub extern "C" fn rw_prng_sample(seed_lo: u32, seed_hi: u32, count: u32) -> *mut u8 {
    if count > 65_536 {
        return pack_frame(STATUS_ERR, b"count exceeds limit 65536");
    }
    let payload_len = (count as usize) * 4;
    let (frame_ptr, payload_ptr) = alloc_framed_ok(payload_len);
    if frame_ptr.is_null() {
        return ptr::null_mut();
    }
    let seed = ((seed_hi as u64) << 32) | (seed_lo as u64);
    let mut rng = Xoshiro128StarStar::from_seed(seed);
    unsafe {
        for i in 0..(count as usize) {
            let bytes = rng.next_u32().to_le_bytes();
            ptr::copy_nonoverlapping(bytes.as_ptr(), payload_ptr.add(i * 4), 4);
        }
    }
    frame_ptr
}

#[cfg(test)]
mod tests {
    use super::*;
    use abi::{FRAME_HEADER_LEN, STATUS_OK};

    #[test]
    fn abi_version_is_one() {
        assert_eq!(rw_abi_version(), 1);
    }

    #[test]
    fn prng_sample_matches_direct_rng() {
        let ptr = rw_prng_sample(12345, 0, 4);
        let mut expected = Xoshiro128StarStar::from_seed(12345);
        unsafe {
            assert_eq!(*ptr, STATUS_OK);
            let len = u32::from_le_bytes([*ptr.add(1), *ptr.add(2), *ptr.add(3), *ptr.add(4)]) as usize;
            assert_eq!(len, 16);
            let bytes = std::slice::from_raw_parts(ptr.add(FRAME_HEADER_LEN), len);
            for i in 0..4 {
                let got = u32::from_le_bytes([
                    bytes[i * 4],
                    bytes[i * 4 + 1],
                    bytes[i * 4 + 2],
                    bytes[i * 4 + 3],
                ]);
                assert_eq!(got, expected.next_u32());
            }
            rw_dealloc(ptr, FRAME_HEADER_LEN + len);
        }
    }

    #[test]
    fn prng_sample_rejects_excessive_count() {
        let ptr = rw_prng_sample(1, 0, 70_000);
        unsafe {
            assert_eq!(*ptr, STATUS_ERR);
            let len = u32::from_le_bytes([*ptr.add(1), *ptr.add(2), *ptr.add(3), *ptr.add(4)]) as usize;
            rw_dealloc(ptr, FRAME_HEADER_LEN + len);
        }
    }

    #[test]
    fn prng_sample_handles_64bit_seed_and_zero_count() {
        let seed_lo = 0xCAFE_BABEu32;
        let seed_hi = 0xDEAD_BEEFu32;
        let ptr = rw_prng_sample(seed_lo, seed_hi, 4);
        let mut expected = Xoshiro128StarStar::from_seed(0xDEAD_BEEF_CAFE_BABE);
        unsafe {
            assert!(!ptr.is_null());
            assert_eq!(*ptr, STATUS_OK);
            let len = u32::from_le_bytes([*ptr.add(1), *ptr.add(2), *ptr.add(3), *ptr.add(4)]) as usize;
            assert_eq!(len, 16);
            let bytes = std::slice::from_raw_parts(ptr.add(FRAME_HEADER_LEN), len);
            for i in 0..4 {
                let got = u32::from_le_bytes([
                    bytes[i * 4],
                    bytes[i * 4 + 1],
                    bytes[i * 4 + 2],
                    bytes[i * 4 + 3],
                ]);
                assert_eq!(got, expected.next_u32());
            }
            rw_dealloc(ptr, FRAME_HEADER_LEN + len);
        }

        let zero_ptr = rw_prng_sample(seed_lo, seed_hi, 0);
        unsafe {
            assert!(!zero_ptr.is_null());
            assert_eq!(*zero_ptr, STATUS_OK);
            let len = u32::from_le_bytes([
                *zero_ptr.add(1),
                *zero_ptr.add(2),
                *zero_ptr.add(3),
                *zero_ptr.add(4),
            ]) as usize;
            assert_eq!(len, 0);
            rw_dealloc(zero_ptr, FRAME_HEADER_LEN);
        }
    }
}
