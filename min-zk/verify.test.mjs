import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BN254_FR_MODULUS } from '@aztec/bb.js';
import { sample, sampleCommitment, verify } from './verify.mjs';

const proof = JSON.parse(await fs.readFile(sample, 'utf8'));
const other = '0x' + '01'.repeat(32);
const changedProof = {
  ...proof,
  proof: proof.proof.slice(0, -1) + (proof.proof.endsWith('0') ? '1' : '0'),
};

test('同梱Proofが検証者の指定したコミットメントに対して成立する', async () => {
  assert.equal(await verify(proof, sampleCommitment), true);
});

test('検証者の指定と異なるコミットメントを拒否する', async () => {
  assert.equal(await verify(proof, other), false);
});

test('別の公開入力に同じProofを使っても検証は成立しない', async () => {
  assert.equal(await verify({ ...proof, commitment: other }, other), false);
});

test('正しいコミットメントのままProof本体の末尾1桁を変えると拒否する', async () => {
  assert.equal(await verify(changedProof, sampleCommitment), false);
});

test('検証者側と公開JSON側の両方でコミットメントの形式と範囲を確認する', async () => {
  const limit = '0x' + BN254_FR_MODULUS.toString(16);
  for (const invalid of ['0x01', '0x' + 'gg'.repeat(32), limit]) {
    await assert.rejects(verify(proof, invalid), /コミットメント/);
    await assert.rejects(verify({ ...proof, commitment: invalid }, sampleCommitment), /コミットメント/);
  }
});

test('余分な項目や不正な形式を拒否する', async () => {
  await assert.rejects(verify({ ...proof, extra: 1 }, sampleCommitment), /公開JSON/);
  await assert.rejects(verify({ ...proof, proof: '00' }, sampleCommitment), /Proof本体/);
  await assert.rejects(verify({ ...proof, proof: '00' }, other), /Proof本体/);
});

for (const name of ['vk.bin', 'g1.dat', 'g2.dat']) {
  test(name + ' の長さが同じでも内容の変更を検知する', async t => {
    const readFile = fs.readFile;
    const artifact = new URL('artifacts/' + name, import.meta.url);
    // 読み出したバッファだけを変更する。実際のファイルは編集しない。
    t.mock.method(fs, 'readFile', async (path, ...args) => {
      const data = await readFile(path, ...args);
      if (String(path) === artifact.href) data[0] ^= 1;
      return data;
    });
    await assert.rejects(verify(proof, sampleCommitment), /同梱の基準値/);
  });
}

test('CLIは成功、不成立、形式エラーを終了コードで区別する', async t => {
  const directory = await fs.mkdtemp(fileURLToPath(new URL('.test-', import.meta.url)));
  const path = join(directory, 'input.json');
  t.after(async () => {
    await fs.rm(path, { force: true });
    await fs.rmdir(directory);
  });
  const cli = fileURLToPath(new URL('verify.mjs', import.meta.url));
  for (const [input, expected, code] of [
    [proof, sampleCommitment, 0],
    [proof, other, 1],
    [changedProof, sampleCommitment, 1],
    [{ ...proof, proof: '00' }, other, 2],
  ]) {
    await fs.writeFile(path, JSON.stringify(input));
    const result = spawnSync(process.execPath, [cli, path, expected], { encoding: 'utf8' });
    assert.equal(result.status, code, result.stderr);
    if (code !== 2) assert.equal(JSON.parse(result.stdout).verified, code === 0);
  }
});
