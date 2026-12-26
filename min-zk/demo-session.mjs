import { randomBytes } from 'node:crypto';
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

export async function demoSession(bb) {
  const secret = randomSecret();
  const inputs = [1001n, secret, 0n, 2n << 64n].map(x => Buffer.from(field(x).slice(2), 'hex'));
  const { outputs } = await bb.poseidon2Permutation({ inputs });
  return { secret: field(secret), commitment: '0x' + Buffer.from(outputs[0]).toString('hex') };
}
