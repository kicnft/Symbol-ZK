import { readFile } from 'node:fs/promises';
import { BN254_FR_MODULUS, UltraHonkVerifierBackend } from '@aztec/bb.js';
import { options, readKey, withBackend } from './runtime.mjs';

export const sample = new URL('proof.json', import.meta.url);
// 検証者が事前に選んだ値。Proofの申告だけで検証対象を決めない。
export const sampleCommitment = '0x256dc1eebf453fe4d646a8fde99c57476cafe546498fd1908c9c230218b3b0e6';

function checkCommitment(value) {
  if (typeof value !== 'string' || !/^0x[0-9a-f]{64}$/.test(value)
      || BigInt(value) >= BN254_FR_MODULUS) {
    throw Error('コミットメントの形式または範囲が不正です');
  }
}

export async function verify(payload, expectedCommitment) {
  if (!payload || typeof payload !== 'object' || Object.keys(payload).length !== 2
      || !Object.hasOwn(payload, 'commitment') || !Object.hasOwn(payload, 'proof')) {
    throw Error('公開JSONには commitment と proof のみが必要です');
  }
  checkCommitment(expectedCommitment);
  checkCommitment(payload.commitment);
  if (typeof payload.proof !== 'string' || payload.proof.length !== 14656 * 2
      || !/^[0-9a-f]+$/.test(payload.proof)) {
    throw Error('Proof本体の形式が不正です');
  }
  if (payload.commitment !== expectedCommitment) return false;
  const verificationKey = await readKey();
  return withBackend(async bb => {
    const verifier = new UltraHonkVerifierBackend(bb);
    try {
      return await verifier.verifyProof({
        verificationKey,
        publicInputs: [expectedCommitment],
        proof: Buffer.from(payload.proof, 'hex'),
      }, options);
    } catch (error) {
      // bb.js 5.2.0 は曲線上にない点を含むProofを例外で拒否する。
      if (error.message === 'Deserialized point is not on the curve') return false;
      throw error;
    }
  });
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length !== 0 && args.length !== 2) {
    throw Error('使い方は node verify.mjs [公開JSONのパス 検証者が指定するコミットメント] です');
  }
  const [path = sample, commitment = sampleCommitment] = args;
  const payload = JSON.parse(await readFile(path, 'utf8'));
  const verified = await verify(payload, commitment);
  console.log(JSON.stringify({ verified, commitment }, null, 2));
  if (verified !== true) process.exitCode = 1;
}

if (import.meta.main) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 2;
  });
}
