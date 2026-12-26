import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import { Barretenberg, BackendType } from '@aztec/bb.js';

export const options = { verifierTarget: 'noir-recursive' };
const numPoints = 2048;

async function readArtifact(name, byteLength, sha256) {
  const data = await fs.readFile(new URL('artifacts/' + name, import.meta.url));
  if (data.length !== byteLength || createHash('sha256').update(data).digest('hex') !== sha256) {
    throw Error(name + ' が同梱の基準値と一致しません');
  }
  return data;
}

export async function readKey() {
  return readArtifact('vk.bin', 3680, '7948ddce89f8dd8abb1da24f07c8fcdcd38b6568e34d24c579239f4d38363fe6');
}

export async function withBackend(run) {
  const pointsBuf = await readArtifact('g1.dat', numPoints * 64, '793ad07c223d9f3b2175c1eb745841c11286b9a82c784db43d2ae5e4a2dcd247');
  const g2Point = await readArtifact('g2.dat', 128, '01797bfc4de5a96f0e516a9ea4537d18786dc30cb991aca4274c95822b69c32f');
  const bb = await Barretenberg.new({ backend: BackendType.Wasm, threads: 1, skipSrsInit: true });
  try {
    await bb.srsInitSrs({ pointsBuf, numPoints, g2Point });
    return await run(bb);
  } finally {
    await bb.destroy();
  }
}
