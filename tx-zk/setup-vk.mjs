import { Crs } from '@aztec/bb.js';
import { cacheDir, keyParameters, keyPoints } from './runtime.mjs';

// 検証鍵を再生成するときだけ、公開パラメータを取得する。
await Crs.new(keyPoints, cacheDir);
await keyParameters();
console.log('検証鍵の再生成に必要な公開パラメータを確認しました。');
