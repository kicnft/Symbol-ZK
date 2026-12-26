import { readFile, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { Noir } from '@noir-lang/noir_js';
import { UltraHonkBackend } from '@aztec/bb.js';
import { sha3, transfer, transactionHash } from './demo-transfer.mjs';
import { compileCircuit } from './compile.mjs';
import { keyParameters, options, withBackend } from './runtime.mjs';
import { sample, verify } from './verify.mjs';

const hex = bytes => Buffer.from(bytes).toString('hex').toUpperCase();

function merklePath(transactions, index) {
  let layer = transactions.map(transactionHash);
  const path = [];
  while (layer.length > 1) {
    if (layer.length % 2) layer.push(layer.at(-1));
    path.push({ isLeft: index % 2 === 1, hash: layer[index ^ 1] });
    index = Math.floor(index / 2);
    const next = [];
    for (let i = 0; i < layer.length; i += 2) {
      next.push(sha3(Buffer.concat([layer[i], layer[i + 1]])));
    }
    layer = next;
  }
  return { path, root: layer[0] };
}

const data = await readFile(sample.data);
const payloadHash = sha3(data);
const random = randomBytes(32);
const domain = Buffer.from('SYMBOL-ZK-TRANSFER-COMMITMENT-V1');
const target = transfer(hex(sha3(Buffer.concat([domain, payloadHash, random]))));
const transactions = [transfer('demo-1'), transfer('demo-2'), transfer('demo-3'), target, transfer('demo-5')];
const { path, root } = merklePath(transactions, 3);
const input = {
  network_id: 152, transactions_hash: Array.from(root), payload_hash: Array.from(payloadHash),
  tx: Array.from(target), random: Array.from(random), depth: path.length,
  siblings: Array.from({ length: 8 }, (_, i) => Array.from(path[i]?.hash ?? Buffer.alloc(32))),
  sibling_left: Array.from({ length: 8 }, (_, i) => path[i]?.isLeft ?? false),
};
const program = await compileCircuit();
const { witness } = await new Noir(program).execute(input);
const result = await withBackend(async bb => {
  const backend = new UltraHonkBackend(program.bytecode, bb);
  return backend.generateProof(witness, options);
}, keyParameters);
const payload = {
  networkId: 152, transactionsHash: hex(root), payloadHash: hex(payloadHash), proof: hex(result.proof),
};
if (await verify(payload, data, 152, hex(root)) !== true) throw Error('生成したProofの検証に失敗しました');
await writeFile('demo-proof.json', JSON.stringify(payload, null, 2) + '\n', { flag: 'wx' });
console.log('模擬取引のProofを demo-proof.json に保存しました。検証用の取引ルートを控えてください。');
console.log(hex(root));
