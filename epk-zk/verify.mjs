import { readFile } from 'node:fs/promises';
import { BN254_FR_MODULUS, UltraHonkVerifierBackend } from '@aztec/bb.js';
import { options, readKey, withBackend } from './runtime.mjs';

export const sample = new URL('proof.json', import.meta.url);
// サンプルの検証対象は、Proofを読み込む前に検証者側で固定する。
export const sampleCommitment = '0x0dcd4cdb623f0e37fabc8f9ce60bd25e06f3c8932775dcc95f2866afd1138c21';

function checkHex32(value, name) {
  if (typeof value !== 'string' || !/^0x[0-9a-f]{64}$/.test(value)) {
    throw Error(name + ' は0xに続く小文字の16進数64桁で指定してください');
  }
}

function checkField(value, name) {
  checkHex32(value, name);
  if (BigInt(value) >= BN254_FR_MODULUS) throw Error(name + ' がフィールドの範囲外です');
}

export function publicInputsOf(commitment, epk, sessionTag) {
  checkField(commitment, 'commitment');
  checkHex32(epk, 'epk');
  checkField(sessionTag, 'sessionTag');
  const bytes = Buffer.from(epk.slice(2), 'hex');
  return [commitment, ...Array.from(bytes, byte => '0x' + byte.toString(16).padStart(64, '0')), sessionTag];
}

export async function verify(payload, expectedCommitment) {
  const fields = ['commitment', 'epk', 'sessionTag', 'proof'];
  if (!payload || typeof payload !== 'object' || Object.keys(payload).length !== fields.length
      || !fields.every(field => Object.hasOwn(payload, field))) {
    throw Error('公開JSONの項目が不正です');
  }
  checkField(expectedCommitment, '検証者のcommitment');
  const publicInputs = publicInputsOf(payload.commitment, payload.epk, payload.sessionTag);
  if (typeof payload.proof !== 'string' || payload.proof.length !== 14656 * 2
      || !/^[0-9a-f]+$/.test(payload.proof)) {
    throw Error('Proof本体の形式が不正です');
  }
  if (payload.commitment !== expectedCommitment) return false;
  const verificationKey = await readKey();
  return withBackend(async bb => {
    try {
      return await new UltraHonkVerifierBackend(bb).verifyProof({
        verificationKey, publicInputs, proof: Buffer.from(payload.proof, 'hex'),
      }, options);
    } catch (error) {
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
  console.log(JSON.stringify({ verified, commitment, epk: payload.epk, sessionTag: payload.sessionTag }, null, 2));
  if (verified !== true) process.exitCode = 1;
}

if (import.meta.main) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 2;
  });
}
