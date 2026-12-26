import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { sample, verify } from './verify.mjs';

const proof = JSON.parse(await readFile(sample.proof, 'utf8'));
const data = await readFile(sample.data);
const { networkId, transactionsHash } = sample;
const otherRoot = '00'.repeat(32);

test('同梱のデータと検証者が指定したルートでProofが成立する', async () => {
  assert.equal(await verify(proof, data, networkId, transactionsHash), true);
});

test('検証者が指定したネットワークまたはルートが異なると拒否する', async () => {
  assert.equal(await verify(proof, data, 104, transactionsHash), false);
  assert.equal(await verify(proof, data, networkId, otherRoot), false);
});

test('対象データが1バイトでも異なると拒否する', async () => {
  const changed = Buffer.concat([data, Buffer.from([0])]);
  assert.equal(await verify(proof, changed, networkId, transactionsHash), false);
});

test('公開JSONと検証者のルートをともに変更しても元のProofは成立しない', async () => {
  const changed = { ...proof, transactionsHash: otherRoot };
  assert.equal(await verify(changed, data, networkId, otherRoot), false);
});

test('別のデータに合わせて公開ハッシュを更新しても元のProofは成立しない', async () => {
  const changed = Buffer.from('another file');
  const payloadHash = createHash('sha3-256').update(changed).digest('hex').toUpperCase();
  assert.equal(await verify({ ...proof, payloadHash }, changed, networkId, transactionsHash), false);
});

test('取引情報などの追加項目や不正形式を拒否する', async () => {
  await assert.rejects(verify({ ...proof, tx: [] }, data, networkId, transactionsHash), /公開JSON/);
  await assert.rejects(verify({ ...proof, proof: '00' }, data, networkId, transactionsHash), /Proof本体/);
});

const changedProof = {
  ...proof,
  proof: proof.proof.slice(0, -1) + (proof.proof.endsWith('0') ? '1' : '0'),
};

test('公開入力を保ったままProof本体の末尾1桁を変更すると拒否する', async () => {
  assert.equal(await verify(changedProof, data, networkId, transactionsHash), false);
});

test('対象が異なる場合も形式検査を先に行う', async () => {
  await assert.rejects(verify({ ...proof, networkId: '152' }, data, networkId, otherRoot), /ネットワークID/);
  await assert.rejects(verify({ ...proof, proof: '00' }, data, networkId, otherRoot), /Proof本体/);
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
    await assert.rejects(verify(proof, data, networkId, transactionsHash), /SHA-256/);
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
    const result = spawnSync(process.execPath, [cli, path, fileURLToPath(sample.data), String(networkId), transactionsHash], { encoding: 'utf8' });
    assert.equal(result.status, code, result.stderr);
    if (code !== 2) assert.equal(JSON.parse(result.stdout).verified, code === 0);
  }
});
