import { Crs } from '@aztec/bb.js';
import { fileURLToPath } from 'node:url';
import { proofParameters } from './runtime.mjs';

await Crs.new(2 ** 17, fileURLToPath(new URL('.cache/crs/', import.meta.url)));
await proofParameters();
console.log('Proof生成用のG1先頭131,072点を確認しました。');
