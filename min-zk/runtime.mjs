import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import { Barretenberg, BackendType } from '@aztec/bb.js';

export const options = { verifierTarget: 'noir-recursive' };
const numPoints = 128;
const proofPoints = 2 ** 17;

async function readArtifact(name, byteLength, sha256) {
  const data = await fs.readFile(new URL('artifacts/' + name, import.meta.url));
  if (data.length !== byteLength || createHash('sha256').update(data).digest('hex') !== sha256) {
    throw Error(name + ' が同梱の基準値と一致しません');
  }
  return data;
}

export async function readKey() {
  return readArtifact('vk.bin', 3680, '4abe0d617b6ec6a165f566f3bc6168d7e217ba18913f82f9a8b4dce32751a5f0');
}

export async function proofParameters() {
  const data = await fs.readFile(new URL('.cache/crs/bn254_g1_compressed.dat', import.meta.url));
  const pointsBuf = data.subarray(0, proofPoints * 32);
  if (pointsBuf.length !== proofPoints * 32 || createHash('sha256').update(pointsBuf).digest('hex')
      !== 'fad8203ae1fd103658d4bb33b2b4cf126a28352b5de4684737cff23cc15fb94b') {
    throw Error('生成用G1のSHA-256が一致しません');
  }
  return { pointsBuf, numPoints: proofPoints };
}

async function verificationParameters() {
  const pointsBuf = await readArtifact('g1.dat', numPoints * 64, '66b1ab677d3606e05f22f00a83383640be4e1503d0aeb6f8f472375f22c15b6b');
  return { pointsBuf, numPoints };
}

export async function withBackend(run, parameters = verificationParameters) {
  const g1 = await parameters();
  const g2Point = await readArtifact('g2.dat', 128, '01797bfc4de5a96f0e516a9ea4537d18786dc30cb991aca4274c95822b69c32f');
  const bb = await Barretenberg.new({ backend: BackendType.Wasm, threads: 1, skipSrsInit: true });
  try {
    await bb.srsInitSrs({ ...g1, g2Point });
    return await run(bb);
  } finally {
    await bb.destroy();
  }
}
