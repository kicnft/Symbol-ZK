fn main(secret: Field, commitment: pub Field) {
    // Poseidon2 の2要素入力 [1001, secret]。末尾は入力長 2 × 2^64。
    let state = [1001, secret, 0, 36893488147419103232];
    assert(std::hash::poseidon2_permutation(state)[0] == commitment);
}
