import { randomBytes, generateKeyPairSync } from 'node:crypto';
import { BN254_FR_MODULUS } from '@aztec/bb.js';

function randomSecret() {
  while (true) {
    const bytes = randomBytes(32);
    bytes[0] &= 0x3f;
    const value = BigInt('0x' + bytes.toString('hex'));
    if (value > 0n && value < BN254_FR_MODULUS) return value;
  }
}

const field = value => '0x' + value.toString(16).padStart(64, '0');

async function hash(bb, input) {
  let state = [0n, 0n, 0n, BigInt(input.length) << 64n];
  for (let i = 0; i < input.length; i += 3) {
    for (let j = 0; j < 3 && i + j < input.length; j++) {
      state[j] = (state[j] + input[i + j]) % BN254_FR_MODULUS;
    }
    const inputs = state.map(x => Buffer.from(field(x).slice(2), 'hex'));
    const { outputs } = await bb.poseidon2Permutation({ inputs });
    state = outputs.map(bytes => BigInt('0x' + Buffer.from(bytes).toString('hex')));
  }
  return state[0];
}

export async function demoSession(bb) {
  const secret = randomSecret();
  const commitment = field(await hash(bb, [1001n, secret]));
  const { publicKey } = generateKeyPairSync('x25519');
  const epk = Buffer.from(publicKey.export({ format: 'jwk' }).x, 'base64url');
  const tag = await hash(bb, [1002n, secret, ...Array.from(epk, BigInt)]);
  return { secret: field(secret), commitment, epk, sessionTag: field(tag) };
}
