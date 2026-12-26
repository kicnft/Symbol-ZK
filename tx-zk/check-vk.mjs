import { UltraHonkBackend } from '@aztec/bb.js';
import { keyParameters, options, readKey, withBackend } from './runtime.mjs';

import { compileCircuit } from './compile.mjs';

const program = await compileCircuit();
const expected = await readKey();
await withBackend(async bb => {
  const backend = new UltraHonkBackend(program.bytecode, bb);
  const key = await backend.getVerificationKey(options);
  if (!expected.equals(key)) throw Error('回路から再生成した検証鍵が一致しません');
}, keyParameters);
console.log('回路から再生成した検証鍵が同梱の検証鍵と一致しました。');
