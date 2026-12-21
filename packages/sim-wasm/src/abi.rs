use std::alloc::{alloc, dealloc, Layout};
use std::ptr;

pub const FRAME_HEADER_LEN: usize = 5;
pub const STATUS_OK: u8 = 0;
pub const STATUS_ERR: u8 = 1;

pub fn alloc_bytes(len: usize) -> *mut u8 {
    let actual_len = len.max(1);
    let Some(layout) = Layout::from_size_align(actual_len, 8).ok() else {
        return ptr::null_mut();
    };
    unsafe { alloc(layout) }
}

pub unsafe fn dealloc_bytes(ptr: *mut u8, len: usize) {
    if ptr.is_null() {
        return;
    }
    let actual_len = len.max(1);
    let Some(layout) = Layout::from_size_align(actual_len, 8).ok() else {
        return;
    };
    dealloc(ptr, layout);
}

pub fn alloc_frame(status: u8, payload_len: usize) -> (*mut u8, *mut u8) {
    let Ok(payload_len_u32) = u32::try_from(payload_len) else {
        return (ptr::null_mut(), ptr::null_mut());
    };
    let Some(total) = FRAME_HEADER_LEN.checked_add(payload_len) else {
        return (ptr::null_mut(), ptr::null_mut());
    };
    let buf = alloc_bytes(total);
    if buf.is_null() {
        return (ptr::null_mut(), ptr::null_mut());
    }
    let len_bytes = payload_len_u32.to_le_bytes();
    unsafe {
        *buf = status;
        ptr::copy_nonoverlapping(len_bytes.as_ptr(), buf.add(1), 4);
        (buf, buf.add(FRAME_HEADER_LEN))
    }
}

pub fn alloc_framed_ok(payload_len: usize) -> (*mut u8, *mut u8) {
    alloc_frame(STATUS_OK, payload_len)
}

pub fn pack_frame(status: u8, payload: &[u8]) -> *mut u8 {
    let (buf, payload_ptr) = alloc_frame(status, payload.len());
    if buf.is_null() {
        return ptr::null_mut();
    }
    if !payload.is_empty() {
        unsafe {
            ptr::copy_nonoverlapping(payload.as_ptr(), payload_ptr, payload.len());
        }
    }
    buf
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pack_and_free_frame() {
        let payload = b"ravenswake";
        let ptr = pack_frame(STATUS_OK, payload);
        unsafe {
            assert_eq!(*ptr, STATUS_OK);
            let mut len_bytes = [0u8; 4];
            ptr::copy_nonoverlapping(ptr.add(1), len_bytes.as_mut_ptr(), 4);
            let len = u32::from_le_bytes(len_bytes) as usize;
            assert_eq!(len, payload.len());
            let slice = std::slice::from_raw_parts(ptr.add(FRAME_HEADER_LEN), len);
            assert_eq!(slice, payload);
            dealloc_bytes(ptr, FRAME_HEADER_LEN + len);
        }
    }

    #[test]
    fn alloc_and_dealloc_handle_invalid_layouts_and_null_safely() {
        assert!(alloc_bytes(usize::MAX).is_null());
        assert!(alloc_bytes((isize::MAX as usize) - 6).is_null());
        unsafe {
            dealloc_bytes(ptr::null_mut(), 16);
            dealloc_bytes(8 as *mut u8, usize::MAX);
        }
        let (frame_ptr, payload_ptr) = alloc_framed_ok(usize::MAX);
        assert!(frame_ptr.is_null());
        assert!(payload_ptr.is_null());
    }
}
