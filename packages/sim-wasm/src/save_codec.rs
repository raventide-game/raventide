use std::io::{Read, Write};

use aes_gcm::aead::{Aead, KeyInit, Payload};
use aes_gcm::{Aes256Gcm, Nonce};
use flate2::read::DeflateDecoder;
use flate2::write::DeflateEncoder;
use flate2::Compression;
use hkdf::Hkdf;
use sha2::Sha256;

pub const SAVE_MAGIC: &[u8; 4] = b"RVTD";
pub const SAVE_FORMAT_VERSION: u16 = 1;
pub const SALT_LEN: usize = 16;
pub const NONCE_LEN: usize = 12;
pub const GCM_TAG_LEN: usize = 16;
pub const PREFIX_FIXED_LEN: usize = 4 + 2 + SALT_LEN + NONCE_LEN + 4; // 38 bytes

pub const MAX_HEADER_BYTES: usize = 64 * 1024;
pub const MAX_PAYLOAD_BYTES: usize = 16 * 1024 * 1024;
pub const MAX_SAVE_BYTES: usize = 8 * 1024 * 1024;

/// Compiled build key material combined with per-save random salt & header AAD via HKDF-SHA256.
const BUILD_IKM: &[u8] = b"Raventide::v1::SaveSeal::NordicFjord::793AD::HuginnMuninn";
const HKDF_INFO_PREFIX: &[u8] = b"raventide-save-aes256gcm-v1:";

fn derive_save_key(salt: &[u8; SALT_LEN], header: &[u8]) -> Result<[u8; 32], String> {
    let hk = Hkdf::<Sha256>::new(Some(salt), BUILD_IKM);
    let mut info = Vec::with_capacity(HKDF_INFO_PREFIX.len() + header.len());
    info.extend_from_slice(HKDF_INFO_PREFIX);
    info.extend_from_slice(header);

    let mut key = [0u8; 32];
    hk.expand(&info, &mut key)
        .map_err(|_| "HKDF key derivation failed".to_string())?;
    Ok(key)
}

pub fn encrypt_save(
    header: &[u8],
    payload: &[u8],
    salt: &[u8; SALT_LEN],
    nonce_bytes: &[u8; NONCE_LEN],
) -> Result<Vec<u8>, String> {
    if header.is_empty() || header.len() > MAX_HEADER_BYTES {
        return Err(format!(
            "Invalid save header length {} (must be 1..={})",
            header.len(),
            MAX_HEADER_BYTES
        ));
    }
    if payload.is_empty() || payload.len() > MAX_PAYLOAD_BYTES {
        return Err(format!(
            "Invalid save payload length {} (must be 1..={})",
            payload.len(),
            MAX_PAYLOAD_BYTES
        ));
    }

    // 1. Deflate-compress canonical payload
    let mut encoder = DeflateEncoder::new(Vec::new(), Compression::default());
    encoder
        .write_all(payload)
        .map_err(|e| format!("Save compression failed: {e}"))?;
    let compressed = encoder
        .finish()
        .map_err(|e| format!("Save compression finish failed: {e}"))?;

    // 2. Build authenticated binary prefix (also passed as AES-GCM AAD)
    let aad_len = PREFIX_FIXED_LEN + header.len();
    let mut out = Vec::with_capacity(aad_len + compressed.len() + GCM_TAG_LEN);
    out.extend_from_slice(SAVE_MAGIC);
    out.extend_from_slice(&SAVE_FORMAT_VERSION.to_le_bytes());
    out.extend_from_slice(salt);
    out.extend_from_slice(nonce_bytes);
    out.extend_from_slice(&(header.len() as u32).to_le_bytes());
    out.extend_from_slice(header);

    // 3. Derive 256-bit key via HKDF-SHA256 & encrypt with AES-256-GCM
    let key = derive_save_key(salt, header)?;
    let cipher = Aes256Gcm::new_from_slice(&key)
        .map_err(|_| "AES-256-GCM initialization failed".to_string())?;
    let nonce = Nonce::from_slice(nonce_bytes);

    let ciphertext = cipher
        .encrypt(
            nonce,
            Payload {
                msg: &compressed,
                aad: &out[..aad_len],
            },
        )
        .map_err(|_| "Save encryption failed".to_string())?;

    out.extend_from_slice(&ciphertext);
    if out.len() > MAX_SAVE_BYTES {
        return Err(format!(
            "Encoded save exceeds maximum allowed size ({} > {})",
            out.len(),
            MAX_SAVE_BYTES
        ));
    }
    Ok(out)
}

pub struct DecryptedSave {
    pub header: Vec<u8>,
    pub payload: Vec<u8>,
}

pub fn decrypt_save(save_bytes: &[u8]) -> Result<DecryptedSave, String> {
    if save_bytes.len() < PREFIX_FIXED_LEN + GCM_TAG_LEN + 1 {
        return Err("Save file corrupted or tampered: file too short".to_string());
    }
    if save_bytes.len() > MAX_SAVE_BYTES {
        return Err("Save file corrupted or tampered: file exceeds maximum size".to_string());
    }
    if &save_bytes[0..4] != SAVE_MAGIC {
        return Err("Save file corrupted or tampered: invalid magic header".to_string());
    }

    let version = u16::from_le_bytes([save_bytes[4], save_bytes[5]]);
    if version != SAVE_FORMAT_VERSION {
        return Err(format!(
            "Save file corrupted or tampered: unsupported version {version}"
        ));
    }

    let mut salt = [0u8; SALT_LEN];
    salt.copy_from_slice(&save_bytes[6..22]);
    let mut nonce_bytes = [0u8; NONCE_LEN];
    nonce_bytes.copy_from_slice(&save_bytes[22..34]);

    let header_len =
        u32::from_le_bytes([save_bytes[34], save_bytes[35], save_bytes[36], save_bytes[37]])
            as usize;
    if header_len == 0 || header_len > MAX_HEADER_BYTES {
        return Err("Save file corrupted or tampered: invalid header length".to_string());
    }

    let aad_len = PREFIX_FIXED_LEN
        .checked_add(header_len)
        .ok_or_else(|| "Save file corrupted or tampered: header overflow".to_string())?;
    if save_bytes.len() < aad_len + GCM_TAG_LEN + 1 {
        return Err("Save file corrupted or tampered: truncated payload".to_string());
    }

    let header = &save_bytes[PREFIX_FIXED_LEN..aad_len];
    let ciphertext = &save_bytes[aad_len..];

    let key = derive_save_key(&salt, header)?;
    let cipher = Aes256Gcm::new_from_slice(&key)
        .map_err(|_| "AES-256-GCM initialization failed".to_string())?;
    let nonce = Nonce::from_slice(&nonce_bytes);

    let compressed = cipher
        .decrypt(
            nonce,
            Payload {
                msg: ciphertext,
                aad: &save_bytes[..aad_len],
            },
        )
        .map_err(|_| {
            "Save file corrupted or tampered: authentication check failed".to_string()
        })?;

    // Bounded deflate decompression to guard against decompression bombs
    let decoder = DeflateDecoder::new(compressed.as_slice());
    let mut limited = decoder.take((MAX_PAYLOAD_BYTES as u64) + 1);
    let mut payload = Vec::new();
    limited
        .read_to_end(&mut payload)
        .map_err(|_| "Save file corrupted or tampered: decompression failed".to_string())?;
    if payload.len() > MAX_PAYLOAD_BYTES {
        return Err("Save file corrupted or tampered: decompressed payload exceeds limit".to_string());
    }
    if payload.is_empty() {
        return Err("Save file corrupted or tampered: empty payload".to_string());
    }

    Ok(DecryptedSave {
        header: header.to_vec(),
        payload,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn roundtrip_encrypts_compresses_and_decrypts_identically() {
        let header = br#"{"formatVersion":1,"gameVersion":"0.3.0","turn":7,"stateHash":"abc123","mode":"sp"}"#;
        let payload = br#"{"turn":7,"season":"Autumn","factions":[{"id":"clan-bjorn","silver":350}]}"#
            .repeat(20);
        let salt = [0x11u8; SALT_LEN];
        let nonce = [0x22u8; NONCE_LEN];

        let sealed = encrypt_save(header, &payload, &salt, &nonce).expect("encrypt must succeed");
        assert_eq!(&sealed[0..4], SAVE_MAGIC);
        // Deflate should meaningfully shrink repetitive JSON payload
        assert!(sealed.len() < payload.len());

        let opened = decrypt_save(&sealed).expect("decrypt must succeed");
        assert_eq!(opened.header, header);
        assert_eq!(opened.payload, payload);
    }

    #[test]
    fn different_salt_or_nonce_produces_different_ciphertext() {
        let header = br#"{"formatVersion":1,"turn":1}"#;
        let payload = br#"{"state":"same"}"#;
        let a = encrypt_save(header, payload, &[1u8; SALT_LEN], &[2u8; NONCE_LEN]).unwrap();
        let b = encrypt_save(header, payload, &[3u8; SALT_LEN], &[2u8; NONCE_LEN]).unwrap();
        let c = encrypt_save(header, payload, &[1u8; SALT_LEN], &[4u8; NONCE_LEN]).unwrap();
        assert_ne!(a, b);
        assert_ne!(a, c);
    }

    #[test]
    fn flipping_any_single_byte_in_entire_save_rejects_load() {
        let header = br#"{"formatVersion":1,"gameVersion":"0.3.0","turn":4,"stateHash":"deadbeef","mode":"sp"}"#;
        let payload = br#"{"schemaVersion":1,"turn":4,"silver":500,"karls":220}"#;
        let salt = [0x5Au8; SALT_LEN];
        let nonce = [0xA5u8; NONCE_LEN];

        let sealed = encrypt_save(header, payload, &salt, &nonce).unwrap();
        // Flip every single byte position from magic through final GCM tag byte
        for pos in 0..sealed.len() {
            let mut tampered = sealed.clone();
            tampered[pos] ^= 0x01;
            let err = decrypt_save(&tampered).err().unwrap_or_default();
            assert!(
                err.contains("corrupted or tampered"),
                "Byte flip at index {pos} must fail with tamper error, got: '{err}'"
            );
        }
    }

    #[test]
    fn rejects_truncated_and_empty_inputs() {
        assert!(decrypt_save(&[]).is_err());
        assert!(decrypt_save(b"RVTD\x01\x00short").is_err());
        assert!(encrypt_save(&[], b"{}", &[0; SALT_LEN], &[0; NONCE_LEN]).is_err());
        assert!(encrypt_save(b"{}", &[], &[0; SALT_LEN], &[0; NONCE_LEN]).is_err());
    }

    fn seal_raw_compressed(
        header: &[u8],
        compressed: &[u8],
        salt: &[u8; SALT_LEN],
        nonce_bytes: &[u8; NONCE_LEN],
    ) -> Vec<u8> {
        let aad_len = PREFIX_FIXED_LEN + header.len();
        let mut out = Vec::with_capacity(aad_len + compressed.len() + GCM_TAG_LEN);
        out.extend_from_slice(SAVE_MAGIC);
        out.extend_from_slice(&SAVE_FORMAT_VERSION.to_le_bytes());
        out.extend_from_slice(salt);
        out.extend_from_slice(nonce_bytes);
        out.extend_from_slice(&(header.len() as u32).to_le_bytes());
        out.extend_from_slice(header);

        let key = derive_save_key(salt, header).unwrap();
        let cipher = Aes256Gcm::new_from_slice(&key).unwrap();
        let nonce = Nonce::from_slice(nonce_bytes);
        let ciphertext = cipher
            .encrypt(
                nonce,
                Payload {
                    msg: compressed,
                    aad: &out[..aad_len],
                },
            )
            .unwrap();
        out.extend_from_slice(&ciphertext);
        out
    }

    #[test]
    fn rejects_decompression_bomb_exceeding_max_payload_bytes() {
        let header = br#"{"formatVersion":1,"turn":1}"#;
        let salt = [0x33u8; SALT_LEN];
        let nonce = [0x44u8; NONCE_LEN];

        // Compress (MAX_PAYLOAD_BYTES + 1024) zero bytes into a tiny deflate stream (~16 KiB)
        let mut encoder = DeflateEncoder::new(Vec::new(), Compression::best());
        let chunk = [0u8; 64 * 1024];
        let mut remaining = MAX_PAYLOAD_BYTES + 1024;
        while remaining > 0 {
            let n = remaining.min(chunk.len());
            encoder.write_all(&chunk[..n]).unwrap();
            remaining -= n;
        }
        let compressed = encoder.finish().unwrap();
        assert!(compressed.len() < 128 * 1024);

        let sealed = seal_raw_compressed(header, &compressed, &salt, &nonce);
        let err = decrypt_save(&sealed).err().expect("bomb must be rejected");
        assert!(
            err.contains("decompressed payload exceeds limit"),
            "unexpected error: {err}"
        );
    }

    #[test]
    fn rejects_empty_decompressed_payload() {
        let header = br#"{"formatVersion":1,"turn":1}"#;
        let salt = [0x77u8; SALT_LEN];
        let nonce = [0x88u8; NONCE_LEN];

        let encoder = DeflateEncoder::new(Vec::new(), Compression::default());
        let compressed_empty = encoder.finish().unwrap();
        assert!(!compressed_empty.is_empty());

        let sealed = seal_raw_compressed(header, &compressed_empty, &salt, &nonce);
        let err = decrypt_save(&sealed).err().expect("empty payload must be rejected");
        assert_eq!(err, "Save file corrupted or tampered: empty payload");
    }
}
