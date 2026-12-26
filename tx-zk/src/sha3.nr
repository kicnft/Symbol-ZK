// SHA3-256 (NIST), rate 136 bytes. All inputs in this circuit have fixed lengths.
pub fn sha3_256<let N: u32>(bytes: [u8; N]) -> [u8; 32] {
    let mut state: [u64; 25] = [0; 25];
    for block in 0..(N / 136 + 1) {
        for lane in 0..17 {
            let mut word: u64 = 0;
            for offset in 0..8 {
                let index = block * 136 + lane * 8 + offset;
                let mut byte: u8 = 0;
                if index < N { byte = bytes[index]; }
                if index == N { byte = 0x06; }
                if (block == N / 136) & (lane == 16) & (offset == 7) {
                    byte = byte ^ 0x80;
                }
                word = word | ((byte as u64) << ((offset * 8) as u64));
            }
            state[lane] = state[lane] ^ word;
        }
        state = std::hash::keccakf1600(state);
    }
    let mut digest: [u8; 32] = [0; 32];
    for lane in 0..4 {
        for offset in 0..8 {
            digest[lane * 8 + offset] = ((state[lane] >> ((offset * 8) as u64)) & 255) as u8;
        }
    }
    digest
}
