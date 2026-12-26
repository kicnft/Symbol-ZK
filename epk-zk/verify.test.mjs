import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BN254_FR_MODULUS } from '@aztec/bb.js';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { sample, sampleCommitment, publicInputsOf, verify } from './verify.mjs';

const proof = JSON.parse(await readFile(sample, 'utf8'));
const other = '0x' + '01'.repeat(32);

test('コミットメント、epkの32バイト、sessionTagの順で34個の公開入力を作る', () => {
  const inputs = publicInputsOf(proof.commitment, proof.epk, proof.sessionTag);
  assert.equal(inputs.length, 34);
  assert.equal(inputs[0], sampleCommitment);
  assert.deepEqual(inputs.slice(1, 33).map(value => Number(BigInt(value))), Array.from(Buffer.from(proof.epk.slice(2), 'hex')));
  assert.equal(inputs[33], proof.sessionTag);
});

test('同梱Proofが検証者の指定したコミットメントに対して成立する', async () => {
  assert.equal(await verify(proof, sampleCommitment), true);
});

test('検証者の指定と異なるコミットメントを拒否する', async () => {
  assert.equal(await verify(proof, other), false);
});

test('別のコミットメントに元のProofを使っても検証は成立しない', async () => {
  assert.equal(await verify({ ...proof, commitment: other }, other), false);
});

test('別のX25519一時公開鍵に差し替えると検証は成立しない', async () => {
  const { publicKey } = generateKeyPairSync('x25519');
  const epk = '0x' + Buffer.from(publicKey.export({ format: 'jwk' }).x, 'base64url').toString('hex');
  assert.equal(await verify({ ...proof, epk }, sampleCommitment), false);
});

test('sessionTagだけを変えても検証は成立しない', async () => {
  assert.equal(await verify({ ...proof, sessionTag: other }, sampleCommitment), false);
});

test('余分な項目、鍵の長さ違い、範囲外の値、短いProofを拒否する', async () => {
  await assert.rejects(verify({ ...proof, extra: 1 }, sampleCommitment), /公開JSON/);
  await assert.rejects(verify({ ...proof, epk: '0x01' }, sampleCommitment), /epk/);
  await assert.rejects(verify({ ...proof, sessionTag: '0x' + 'ff'.repeat(32) }, sampleCommitment), /範囲外/);
  await assert.rejects(verify({ ...proof, proof: '00' }, sampleCommitment), /Proof本体/);
});

const changedProof = {
  ...proof,
  proof: proof.proof.slice(0, -1) + (proof.proof.endsWith('0') ? '1' : '0'),
};

test('公開入力を保ったままProof本体の末尾1桁を変更すると拒否する', async () => {
  assert.equal(await verify(changedProof, sampleCommitment), false);
});

test('検証者と公開JSONのコミットメントの形式・範囲を確認する', async () => {
  for (const value of ['0x01', '0x' + 'gg'.repeat(32), '0x' + BN254_FR_MODULUS.toString(16)]) {
    await assert.rejects(verify(proof, value), /commitment/);
    await assert.rejects(verify({ ...proof, commitment: value }, other), /commitment/);
  }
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

test('CLIは成功・不成立・形式エラーを終了コードで区別する', async t => {
  const directory = await fs.mkdtemp(fileURLToPath(new URL('.test-', import.meta.url)));
  const path = join(directory, 'input.json');
  t.after(async () => {
    await fs.unlink(path);
    await fs.rmdir(directory);
  });
  const cli = fileURLToPath(new URL('verify.mjs', import.meta.url));
  for (const [input, code] of [
    [proof, 0],
    [changedProof, 1],
    [{ ...proof, proof: '00' }, 2],
  ]) {
    await fs.writeFile(path, JSON.stringify(input));
    const result = spawnSync(process.execPath, [cli, path, sampleCommitment], { encoding: 'utf8' });
    assert.equal(result.status, code, result.stderr);
    if (code !== 2) assert.equal(JSON.parse(result.stdout).verified, code === 0);
  }
});
