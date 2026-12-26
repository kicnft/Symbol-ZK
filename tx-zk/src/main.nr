mod sha3;
use sha3::sha3_256;

global MAX_DEPTH: u32 = 8;
global MAINNET_SEED: [u8; 32] = [
    0x57, 0xF7, 0xDA, 0x20, 0x50, 0x08, 0x02, 0x6C, 0x77, 0x6C, 0xB6, 0xAE, 0xD8, 0x43, 0x39, 0x3F,
    0x04, 0xCD, 0x45, 0x8E, 0x0A, 0xA2, 0xD9, 0xF1, 0xD5, 0xF3, 0x1A, 0x40, 0x20, 0x72, 0xB2, 0xD6,
];
global TESTNET_SEED: [u8; 32] = [
    0x49, 0xD6, 0xE1, 0xCE, 0x27, 0x6A, 0x85, 0xB7, 0x0E, 0xAF, 0xE5, 0x23, 0x49, 0xAA, 0xCC, 0xA3,
    0x89, 0x30, 0x2E, 0x7A, 0x97, 0x54, 0xBC, 0xF1, 0x22, 0x1E, 0x79, 0x49, 0x4F, 0xC6, 0x65, 0xA4,
];

fn commitment(payload_hash: [u8; 32], random: [u8; 32]) -> [u8; 32] {
    let domain = "SYMBOL-ZK-TRANSFER-COMMITMENT-V1".as_bytes();
    let mut bytes: [u8; 96] = [0; 96];
    for i in 0..32 {
        bytes[i] = domain[i];
        bytes[32 + i] = payload_hash[i];
        bytes[64 + i] = random[i];
    }
    sha3_256(bytes)
}

fn hex_digit(nibble: u8) -> u8 {
    if nibble < 10 { 48 + nibble } else { 55 + nibble }
}

fn transfer_hash(tx: [u8; 225], network: u8, digest: [u8; 32]) -> [u8; 32] {
    // Standalone TransferTransactionV1, no mosaics, plain message with 64 uppercase hex digits.
    assert(tx[0] == 225);
    for i in 1..8 { assert(tx[i] == 0); }
    for i in 104..108 { assert(tx[i] == 0); }
    assert(tx[108] == 1);
    assert(tx[109] == network);
    assert(tx[110] == 0x54);
    assert(tx[111] == 0x41);
    assert(tx[152] == 65);
    for i in 153..161 { assert(tx[i] == 0); }
    for i in 0..32 {
        assert(tx[161 + 2 * i] == hex_digit(digest[i] >> 4));
        assert(tx[162 + 2 * i] == hex_digit(digest[i] & 15));
    }
    // Symbol transaction hash: signature || signer public key || generation hash seed || body.
    let seed = if network == 0x68 { MAINNET_SEED } else { TESTNET_SEED };
    let mut preimage: [u8; 245] = [0; 245];
    for i in 0..96 { preimage[i] = tx[8 + i]; }
    for i in 0..32 { preimage[96 + i] = seed[i]; }
    for i in 0..117 { preimage[128 + i] = tx[108 + i]; }
    sha3_256(preimage)
}

fn merkle_root(leaf: [u8; 32], depth: u8, siblings: [[u8; 32]; MAX_DEPTH], sibling_left: [bool; MAX_DEPTH]) -> [u8; 32] {
    assert(depth as u32 <= MAX_DEPTH);
    let mut current = leaf;
    for level in 0..MAX_DEPTH {
        let mut pair: [u8; 64] = [0; 64];
        for i in 0..32 {
            let sibling = siblings[level][i];
            pair[i] = if sibling_left[level] { sibling } else { current[i] };
            pair[32 + i] = if sibling_left[level] { current[i] } else { sibling };
        }
        let parent = sha3_256(pair);
        if level < depth as u32 {
            current = parent;
        } else {
            assert(!sibling_left[level]);
            for i in 0..32 { assert(siblings[level][i] == 0); }
        }
    }
    current
}

fn main(
    network_id: pub u8,
    transactions_hash: pub [u8; 32],
    payload_hash: pub [u8; 32],
    tx: [u8; 225],
    random: [u8; 32],
    depth: u8,
    siblings: [[u8; 32]; MAX_DEPTH],
    sibling_left: [bool; MAX_DEPTH],
) {
    assert((network_id == 0x68) | (network_id == 0x98));
    let leaf = transfer_hash(tx, network_id, commitment(payload_hash, random));
    assert(merkle_root(leaf, depth, siblings, sibling_left) == transactions_hash);
}
