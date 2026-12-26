pub mod abi;
pub mod combat;
pub mod prng;
pub mod save_codec;

use std::ptr;

use abi::{alloc_bytes, alloc_framed_ok, dealloc_bytes, pack_frame, STATUS_ERR, STATUS_OK};
use combat::land::simulate_land_battle;
use combat::map::{generate_battle_map, BattleMapSpec};
use combat::naval::simulate_naval_battle;
use combat::types::{LandBattleInput, NavalBattleInput};
use combat::MAX_COMBAT_REQ_BYTES;
use prng::Xoshiro128StarStar;
use save_codec::{
    decrypt_save, encrypt_save, MAX_HEADER_BYTES, MAX_PAYLOAD_BYTES, MAX_SAVE_BYTES, NONCE_LEN,
    SALT_LEN,
};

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

/// Encrypts a save header + canonical payload using Deflate + HKDF-SHA256 + AES-256-GCM.
/// Returns a framed binary `.raventide` buffer owned by the caller.
#[no_mangle]
pub unsafe extern "C" fn rw_save_encrypt(
    header_ptr: *const u8,
    header_len: usize,
    payload_ptr: *const u8,
    payload_len: usize,
    salt_ptr: *const u8,
    nonce_ptr: *const u8,
) -> *mut u8 {
    if header_ptr.is_null() || payload_ptr.is_null() || salt_ptr.is_null() || nonce_ptr.is_null() {
        return pack_frame(STATUS_ERR, b"null pointer passed to rw_save_encrypt");
    }
    if header_len == 0 || header_len > MAX_HEADER_BYTES {
        return pack_frame(STATUS_ERR, b"invalid header length passed to rw_save_encrypt");
    }
    if payload_len == 0 || payload_len > MAX_PAYLOAD_BYTES {
        return pack_frame(STATUS_ERR, b"invalid payload length passed to rw_save_encrypt");
    }
    let header = std::slice::from_raw_parts(header_ptr, header_len);
    let payload = std::slice::from_raw_parts(payload_ptr, payload_len);
    let mut salt = [0u8; SALT_LEN];
    salt.copy_from_slice(std::slice::from_raw_parts(salt_ptr, SALT_LEN));
    let mut nonce = [0u8; NONCE_LEN];
    nonce.copy_from_slice(std::slice::from_raw_parts(nonce_ptr, NONCE_LEN));

    match encrypt_save(header, payload, &salt, &nonce) {
        Ok(sealed) => pack_frame(abi::STATUS_OK, &sealed),
        Err(msg) => pack_frame(STATUS_ERR, msg.as_bytes()),
    }
}

/// Authenticates, decrypts, and decompresses a `.raventide` binary save.
/// On success returns framed payload: `[header_len_le: u32][header_bytes][payload_bytes]`.
#[no_mangle]
pub unsafe extern "C" fn rw_save_decrypt(save_ptr: *const u8, save_len: usize) -> *mut u8 {
    if save_ptr.is_null() {
        return pack_frame(STATUS_ERR, b"null pointer passed to rw_save_decrypt");
    }
    if save_len == 0 || save_len > MAX_SAVE_BYTES {
        return pack_frame(STATUS_ERR, b"Save file corrupted or tampered: invalid save length");
    }
    let save_bytes = std::slice::from_raw_parts(save_ptr, save_len);
    match decrypt_save(save_bytes) {
        Ok(opened) => {
            let header_len_u32 = match u32::try_from(opened.header.len()) {
                Ok(v) => v,
                Err(_) => {
                    return pack_frame(
                        STATUS_ERR,
                        b"Save file corrupted or tampered: header length overflow",
                    );
                }
            };
            let total_len = match 4usize
                .checked_add(opened.header.len())
                .and_then(|v| v.checked_add(opened.payload.len()))
            {
                Some(v) => v,
                None => {
                    return pack_frame(
                        STATUS_ERR,
                        b"Save file corrupted or tampered: decrypted frame length overflow",
                    );
                }
            };
            let (frame_ptr, payload_ptr) = alloc_framed_ok(total_len);
            if frame_ptr.is_null() {
                return ptr::null_mut();
            }
            let h_len_bytes = header_len_u32.to_le_bytes();
            ptr::copy_nonoverlapping(h_len_bytes.as_ptr(), payload_ptr, 4);
            ptr::copy_nonoverlapping(opened.header.as_ptr(), payload_ptr.add(4), opened.header.len());
            ptr::copy_nonoverlapping(
                opened.payload.as_ptr(),
                payload_ptr.add(4 + opened.header.len()),
                opened.payload.len(),
            );
            frame_ptr
        }
        Err(msg) => pack_frame(STATUS_ERR, msg.as_bytes()),
    }
}

/// Generates the deterministic 24x12 tactical battlefield terrain grid from JSON BattleMapSpec.
#[no_mangle]
pub unsafe extern "C" fn rw_combat_generate_map(req_ptr: *const u8, req_len: usize) -> *mut u8 {
    if req_ptr.is_null() {
        return pack_frame(STATUS_ERR, b"null pointer passed to rw_combat_generate_map");
    }
    if req_len == 0 || req_len > MAX_COMBAT_REQ_BYTES {
        return pack_frame(STATUS_ERR, b"invalid battle map request length");
    }
    let raw = std::slice::from_raw_parts(req_ptr, req_len);
    let spec: BattleMapSpec = match serde_json::from_slice(raw) {
        Ok(v) => v,
        Err(e) => return pack_frame(STATUS_ERR, format!("invalid battle map input: {e}").as_bytes()),
    };
    let map = generate_battle_map(&spec);
    match serde_json::to_vec(&map) {
        Ok(bytes) => pack_frame(STATUS_OK, &bytes),
        Err(e) => pack_frame(STATUS_ERR, format!("battle map serialize failed: {e}").as_bytes()),
    }
}

/// Executes a deterministic fixed-point land / siege assault battle from UTF-8 JSON input.
#[no_mangle]
pub unsafe extern "C" fn rw_combat_simulate_land(req_ptr: *const u8, req_len: usize) -> *mut u8 {
    if req_ptr.is_null() {
        return pack_frame(STATUS_ERR, b"null pointer passed to rw_combat_simulate_land");
    }
    if req_len == 0 || req_len > MAX_COMBAT_REQ_BYTES {
        return pack_frame(STATUS_ERR, b"invalid land combat request length");
    }
    let raw = std::slice::from_raw_parts(req_ptr, req_len);
    let input: LandBattleInput = match serde_json::from_slice(raw) {
        Ok(v) => v,
        Err(e) => return pack_frame(STATUS_ERR, format!("invalid land combat input: {e}").as_bytes()),
    };
    match simulate_land_battle(&input) {
        Ok(res) => match serde_json::to_vec(&res) {
            Ok(bytes) => pack_frame(STATUS_OK, &bytes),
            Err(e) => pack_frame(STATUS_ERR, format!("land result serialize failed: {e}").as_bytes()),
        },
        Err(msg) => pack_frame(STATUS_ERR, msg.as_bytes()),
    }
}

/// Executes a deterministic fixed-point naval battle from UTF-8 JSON input.
#[no_mangle]
pub unsafe extern "C" fn rw_combat_simulate_naval(req_ptr: *const u8, req_len: usize) -> *mut u8 {
    if req_ptr.is_null() {
        return pack_frame(STATUS_ERR, b"null pointer passed to rw_combat_simulate_naval");
    }
    if req_len == 0 || req_len > MAX_COMBAT_REQ_BYTES {
        return pack_frame(STATUS_ERR, b"invalid naval combat request length");
    }
    let raw = std::slice::from_raw_parts(req_ptr, req_len);
    let input: NavalBattleInput = match serde_json::from_slice(raw) {
        Ok(v) => v,
        Err(e) => return pack_frame(STATUS_ERR, format!("invalid naval combat input: {e}").as_bytes()),
    };
    match simulate_naval_battle(&input) {
        Ok(res) => match serde_json::to_vec(&res) {
            Ok(bytes) => pack_frame(STATUS_OK, &bytes),
            Err(e) => pack_frame(STATUS_ERR, format!("naval result serialize failed: {e}").as_bytes()),
        },
        Err(msg) => pack_frame(STATUS_ERR, msg.as_bytes()),
    }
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

    #[test]
    fn save_ffi_roundtrip_and_bounds_validation() {
        let header = br#"{"formatVersion":1,"turn":3,"mapId":"twin-fjords"}"#;
        let payload = br#"{"schemaVersion":1,"turn":3,"mapId":"twin-fjords"}"#;
        let salt = [0x12u8; SALT_LEN];
        let nonce = [0x34u8; NONCE_LEN];

        unsafe {
            // Roundtrip encrypt -> decrypt via raw FFI
            let enc_ptr = rw_save_encrypt(
                header.as_ptr(),
                header.len(),
                payload.as_ptr(),
                payload.len(),
                salt.as_ptr(),
                nonce.as_ptr(),
            );
            assert!(!enc_ptr.is_null());
            assert_eq!(*enc_ptr, STATUS_OK);
            let sealed_len = u32::from_le_bytes([
                *enc_ptr.add(1),
                *enc_ptr.add(2),
                *enc_ptr.add(3),
                *enc_ptr.add(4),
            ]) as usize;
            let sealed = std::slice::from_raw_parts(enc_ptr.add(FRAME_HEADER_LEN), sealed_len).to_vec();
            rw_dealloc(enc_ptr, FRAME_HEADER_LEN + sealed_len);

            let dec_ptr = rw_save_decrypt(sealed.as_ptr(), sealed.len());
            assert!(!dec_ptr.is_null());
            assert_eq!(*dec_ptr, STATUS_OK);
            let combined_len = u32::from_le_bytes([
                *dec_ptr.add(1),
                *dec_ptr.add(2),
                *dec_ptr.add(3),
                *dec_ptr.add(4),
            ]) as usize;
            let combined = std::slice::from_raw_parts(dec_ptr.add(FRAME_HEADER_LEN), combined_len);
            let h_len = u32::from_le_bytes([combined[0], combined[1], combined[2], combined[3]]) as usize;
            assert_eq!(&combined[4..4 + h_len], header);
            assert_eq!(&combined[4 + h_len..], payload);
            rw_dealloc(dec_ptr, FRAME_HEADER_LEN + combined_len);

            // Reject null pointers
            let err_null_enc = rw_save_encrypt(
                ptr::null(),
                header.len(),
                payload.as_ptr(),
                payload.len(),
                salt.as_ptr(),
                nonce.as_ptr(),
            );
            assert_eq!(*err_null_enc, STATUS_ERR);
            let l1 = u32::from_le_bytes([
                *err_null_enc.add(1),
                *err_null_enc.add(2),
                *err_null_enc.add(3),
                *err_null_enc.add(4),
            ]) as usize;
            rw_dealloc(err_null_enc, FRAME_HEADER_LEN + l1);

            let err_null_dec = rw_save_decrypt(ptr::null(), 64);
            assert_eq!(*err_null_dec, STATUS_ERR);
            let l2 = u32::from_le_bytes([
                *err_null_dec.add(1),
                *err_null_dec.add(2),
                *err_null_dec.add(3),
                *err_null_dec.add(4),
            ]) as usize;
            rw_dealloc(err_null_dec, FRAME_HEADER_LEN + l2);

            // Reject zero and oversized lengths BEFORE dereferencing slice length
            let err_zero_h = rw_save_encrypt(
                header.as_ptr(),
                0,
                payload.as_ptr(),
                payload.len(),
                salt.as_ptr(),
                nonce.as_ptr(),
            );
            assert_eq!(*err_zero_h, STATUS_ERR);
            let l3 = u32::from_le_bytes([
                *err_zero_h.add(1),
                *err_zero_h.add(2),
                *err_zero_h.add(3),
                *err_zero_h.add(4),
            ]) as usize;
            rw_dealloc(err_zero_h, FRAME_HEADER_LEN + l3);

            let err_big_h = rw_save_encrypt(
                header.as_ptr(),
                save_codec::MAX_HEADER_BYTES + 1,
                payload.as_ptr(),
                payload.len(),
                salt.as_ptr(),
                nonce.as_ptr(),
            );
            assert_eq!(*err_big_h, STATUS_ERR);
            let l4 = u32::from_le_bytes([
                *err_big_h.add(1),
                *err_big_h.add(2),
                *err_big_h.add(3),
                *err_big_h.add(4),
            ]) as usize;
            rw_dealloc(err_big_h, FRAME_HEADER_LEN + l4);

            let err_big_p = rw_save_encrypt(
                header.as_ptr(),
                header.len(),
                payload.as_ptr(),
                save_codec::MAX_PAYLOAD_BYTES + 1,
                salt.as_ptr(),
                nonce.as_ptr(),
            );
            assert_eq!(*err_big_p, STATUS_ERR);
            let l5 = u32::from_le_bytes([
                *err_big_p.add(1),
                *err_big_p.add(2),
                *err_big_p.add(3),
                *err_big_p.add(4),
            ]) as usize;
            rw_dealloc(err_big_p, FRAME_HEADER_LEN + l5);

            let err_zero_dec = rw_save_decrypt(sealed.as_ptr(), 0);
            assert_eq!(*err_zero_dec, STATUS_ERR);
            let l6 = u32::from_le_bytes([
                *err_zero_dec.add(1),
                *err_zero_dec.add(2),
                *err_zero_dec.add(3),
                *err_zero_dec.add(4),
            ]) as usize;
            rw_dealloc(err_zero_dec, FRAME_HEADER_LEN + l6);

            let err_big_dec = rw_save_decrypt(sealed.as_ptr(), save_codec::MAX_SAVE_BYTES + 1);
            assert_eq!(*err_big_dec, STATUS_ERR);
            let l7 = u32::from_le_bytes([
                *err_big_dec.add(1),
                *err_big_dec.add(2),
                *err_big_dec.add(3),
                *err_big_dec.add(4),
            ]) as usize;
            rw_dealloc(err_big_dec, FRAME_HEADER_LEN + l7);
        }
    }
}
