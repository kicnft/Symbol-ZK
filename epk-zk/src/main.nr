// Poseidon2: 3 field elements per block, with the input length in the capacity lane.
fn poseidon2<let N: u32>(input: [Field; N]) -> Field {
    let mut state: [Field; 4] = [0, 0, 0, (N as Field) * 18446744073709551616];
    for block in 0..((N + 2) / 3) {
        for lane in 0..3 {
            let index = block * 3 + lane;
            if index < N {
                state[lane] += input[index];
            }
        }
        state = std::hash::poseidon2_permutation(state);
    }
    state[0]
}

fn main(secret: Field, commitment: pub Field, epk: pub [u8; 32], session_tag: pub Field) {
    assert(poseidon2([1001, secret]) == commitment);

    let mut input: [Field; 34] = [0; 34];
    input[0] = 1002;
    input[1] = secret;
    for i in 0..32 {
        input[2 + i] = epk[i] as Field;
    }
    assert(poseidon2(input) == session_tag);
}
