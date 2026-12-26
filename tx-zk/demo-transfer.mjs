import { createHash, generateKeyPairSync, sign, verify } from 'node:crypto';

export const sha3 = bytes => createHash('sha3-256').update(bytes).digest();
const networkId = 152;
const seed = Buffer.from('49D6E1CE276A85B70EAFE52349AACCA389302E7A9754BCF1221E79494FC665A4', 'hex');

function addressOf(publicKey) {
  const hash = createHash('ripemd160').update(sha3(publicKey)).digest();
  const body = Buffer.concat([Buffer.from([networkId]), hash]);
  return Buffer.concat([body, sha3(body).subarray(0, 3)]);
}

// デモ専用の単独TransferTransactionV1。モザイクなし、平文メッセージのみ。
export function transfer(message) {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const signer = Buffer.from(publicKey.export({ format: 'jwk' }).x, 'base64url');
  const body = Buffer.from(message, 'ascii');
  const tx = Buffer.alloc(161 + body.length);
  tx.writeUInt32LE(tx.length, 0);
  signer.copy(tx, 72);
  tx[108] = 1;
  tx[109] = networkId;
  tx.writeUInt16LE(0x4154, 110);
  tx.writeBigUInt64LE(100000n, 112);
  tx.writeBigUInt64LE(1234567890n, 120);
  addressOf(signer).copy(tx, 128);
  tx.writeUInt16LE(1 + body.length, 152);
  body.copy(tx, 161);

  const signingData = Buffer.concat([seed, tx.subarray(108)]);
  const signature = sign(null, signingData, privateKey);
  if (!verify(null, signingData, publicKey, signature)) throw Error('模擬取引の署名が不正です');
  signature.copy(tx, 8);
  return tx;
}

export function transactionHash(tx) {
  return sha3(Buffer.concat([tx.subarray(8, 104), seed, tx.subarray(108)]));
}
