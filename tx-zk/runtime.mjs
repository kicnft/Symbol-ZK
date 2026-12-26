import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Barretenberg, BackendType } from '@aztec/bb.js';

export const options = { verifierTarget: 'noir-recursive' };
export const keyPoints = 2 ** 18;
export const cacheDir = fileURLToPath(new URL('.cache/crs/', import.meta.url));

async function readChecked(path, bytes, hash) {
  const data = await fs.readFile(new URL(path, import.meta.url));
  if (data.length !== bytes || createHash('sha256').update(data).digest('hex') !== hash) {
    throw Error(path + ' の長さまたはSHA-256が一致しません');
  }
  return data;
}

export function readKey() {
  return readChecked('artifacts/vk.bin', 3680, 'd9aeb1995414750d8637f8528ecba5b77e5f6660661a0938c46c9f74899922d6');
}

export async function keyParameters() {
  const pointsBuf = await readChecked('.cache/crs/bn254_g1_compressed.dat', keyPoints * 32,
    '5107a7926d504236331b4872b7218a1ca18921b5358d894822576e1aeb684934');
  return { pointsBuf, numPoints: keyPoints };
}

async function verificationParameters() {
  const numPoints = 128;
  const pointsBuf = await readChecked('artifacts/g1.dat', numPoints * 64,
    '66b1ab677d3606e05f22f00a83383640be4e1503d0aeb6f8f472375f22c15b6b');
  return { pointsBuf, numPoints };
}

export async function withBackend(run, parameters = verificationParameters) {
  const g2Point = await readChecked('artifacts/g2.dat', 128,
    '01797bfc4de5a96f0e516a9ea4537d18786dc30cb991aca4274c95822b69c32f');
  const g1 = await parameters();
  const bb = await Barretenberg.new({ backend: BackendType.Wasm, threads: 1, skipSrsInit: true });
  try {
    await bb.srsInitSrs({ ...g1, g2Point });
    return await run(bb);
  } finally {
    await bb.destroy();
  }
}
