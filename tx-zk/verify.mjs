import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { UltraHonkVerifierBackend } from '@aztec/bb.js';
import { options, readKey, withBackend } from './runtime.mjs';

export const sample = Object.freeze({
  proof: new URL('proof.json', import.meta.url),
  data: new URL('sample.txt', import.meta.url),
  networkId: 152,
  // 5件の模擬取引から計算したルート。実際のブロックの値は検証者が指定する。
  transactionsHash: '10051A0CA347E296CAC85FD7C79B854306B1AB110ABBADD2375584597BA648BA',
});

function checkHash(value, label) {
  if (typeof value !== 'string' || !/^[0-9A-F]{64}$/.test(value)) {
    throw Error(label + ' は大文字の16進数64桁で指定してください');
  }
}

function publicInputsOf(networkId, transactionsHash, payloadHash) {
  return [networkId, ...Buffer.from(transactionsHash, 'hex'), ...Buffer.from(payloadHash, 'hex')]
    .map(byte => '0x' + byte.toString(16).padStart(64, '0'));
}

export async function verify(payload, data, networkId, transactionsHash) {
  const fields = ['networkId', 'transactionsHash', 'payloadHash', 'proof'];
  if (!payload || typeof payload !== 'object' || Object.keys(payload).length !== fields.length
      || !fields.every(field => Object.hasOwn(payload, field))) {
    throw Error('公開JSONの項目が不正です');
  }
  if (networkId !== 104 && networkId !== 152) throw Error('ネットワークIDは104または152です');
  if (payload.networkId !== 104 && payload.networkId !== 152) throw Error('ProofのネットワークIDが不正です');
  checkHash(transactionsHash, '検証者のtransactionsHash');
  checkHash(payload.transactionsHash, 'ProofのtransactionsHash');
  checkHash(payload.payloadHash, 'ProofのpayloadHash');
  if (typeof payload.proof !== 'string' || payload.proof.length !== 14656 * 2
      || !/^[0-9A-F]+$/.test(payload.proof)) throw Error('Proof本体の形式が不正です');

  const payloadHash = createHash('sha3-256').update(data).digest('hex').toUpperCase();
  if (payload.networkId !== networkId || payload.transactionsHash !== transactionsHash
      || payload.payloadHash !== payloadHash) return false;

  const verificationKey = await readKey();
  return withBackend(async bb => {
    try {
      return await new UltraHonkVerifierBackend(bb).verifyProof({
        verificationKey, publicInputs: publicInputsOf(networkId, transactionsHash, payloadHash),
        proof: Buffer.from(payload.proof, 'hex'),
      }, options);
    } catch (error) {
      if (error.message === 'Deserialized point is not on the curve') return false;
      throw error;
    }
  });
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length !== 0 && args.length !== 4) {
    throw Error('使い方は node verify.mjs [公開JSON 対象ファイル ネットワークID transactionsHash] です');
  }
  const [proofPath, dataPath, network, root] = args.length
    ? args : [sample.proof, sample.data, sample.networkId, sample.transactionsHash];
  const payload = JSON.parse(await readFile(proofPath, 'utf8'));
  if (args.length && network !== '104' && network !== '152') throw Error('ネットワークIDは104または152です');
  const networkId = Number(network);
  const transactionsHash = root.toUpperCase();
  const verified = await verify(payload, await readFile(dataPath), networkId, transactionsHash);
  console.log(JSON.stringify({
    verified, source: args.length ? 'provided' : 'synthetic', networkId, transactionsHash,
  }, null, 2));
  if (verified !== true) process.exitCode = 1;
}

if (import.meta.main) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 2;
  });
}
