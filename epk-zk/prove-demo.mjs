import { writeFile } from 'node:fs/promises';
import { Noir } from '@noir-lang/noir_js';
import { UltraHonkBackend } from '@aztec/bb.js';
import { compileCircuit } from './compile.mjs';
import { options, withBackend } from './runtime.mjs';
import { verify } from './verify.mjs';
import { demoSession } from './demo-session.mjs';

const program = await compileCircuit();
const payload = await withBackend(async bb => {
  const { secret, commitment, epk, sessionTag } = await demoSession(bb);
  const input = { secret, commitment, epk: Array.from(epk), session_tag: sessionTag };
  const { witness } = await new Noir(program).execute(input);
  const backend = new UltraHonkBackend(program.bytecode, bb);
  const result = await backend.generateProof(witness, options);
  return { commitment, epk: '0x' + epk.toString('hex'), sessionTag, proof: Buffer.from(result.proof).toString('hex') };
});

if (await verify(payload, payload.commitment) !== true) throw Error('生成したProofの検証に失敗しました');
await writeFile('demo-proof.json', JSON.stringify(payload, null, 2) + '\n', { flag: 'wx' });
console.log('demo-proof.json を保存しました。検証用のコミットメントを控えてください。');
console.log(payload.commitment);
