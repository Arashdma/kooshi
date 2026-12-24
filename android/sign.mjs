// Signs an APK with «APK Signature Scheme v2», which every Android since 7 checks.
// Usage: node android/sign.mjs unsigned.apk signed.apk folder-with-key.pem-and-cert.pem
// The key never has to leave the computer of whoever makes the release.
import { createHash, createPrivateKey, createPublicKey, sign, X509Certificate } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [input, output, keys] = process.argv.slice(2);
const ECDSA_WITH_SHA256 = 0x0201;
const V2_BLOCK = 0x7109871a;
const CHUNK = 1024 * 1024;

const u32 = (n) => {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n);
  return b;
};
const u64 = (n) => {
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(BigInt(n));
  return b;
};
const sized = (...parts) => {
  const data = Buffer.concat(parts);
  return Buffer.concat([u32(data.length), data]);
};
const sha256 = (...parts) => {
  const hash = createHash('sha256');
  for (const part of parts) hash.update(part);
  return hash.digest();
};

const apk = readFileSync(input);
const end = apk.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
if (end < 0) throw new Error('not a zip file');
const directory = apk.readUInt32LE(end + 16);
if (apk.subarray(directory - 16, directory).toString() === 'APK Sig Block 42')
  throw new Error('already signed');

// The digest covers everything but the signature, which goes right before the zip directory. The
// offset of the directory is hashed as if the signature were not there.
const sections = [apk.subarray(0, directory), apk.subarray(directory, end), apk.subarray(end)];
const chunks = sections.flatMap((section) =>
  Array.from({ length: Math.ceil(section.length / CHUNK) }, (_, i) => {
    const chunk = section.subarray(i * CHUNK, (i + 1) * CHUNK);
    return sha256(Buffer.from([0xa5]), u32(chunk.length), chunk);
  }),
);
const digest = sha256(Buffer.from([0x5a]), u32(chunks.length), ...chunks);

const key = createPrivateKey(readFileSync(join(keys, 'key.pem')));
const certificate = new X509Certificate(readFileSync(join(keys, 'cert.pem')));
if (!certificate.checkPrivateKey(key)) throw new Error('the key and the certificate do not match');
// Some versions of openssl write out the whole curve instead of its name, and Android refuses that.
const P256 = Buffer.from('06082a8648ce3d030107', 'hex');
if (
  !certificate.publicKey.export({ type: 'spki', format: 'der' }).includes(P256) ||
  !certificate.raw.includes(P256)
)
  throw new Error(
    'the key must name its curve: openssl ecparam -name prime256v1 -param_enc named_curve -genkey',
  );
const signedData = Buffer.concat([
  sized(sized(u32(ECDSA_WITH_SHA256), sized(digest))),
  sized(sized(certificate.raw)),
  sized(),
]);
const signature = sign('sha256', signedData, key);
const publicKey = createPublicKey(key).export({ type: 'spki', format: 'der' });
const signer = sized(
  sized(signedData),
  sized(sized(u32(ECDSA_WITH_SHA256), sized(signature))),
  sized(publicKey),
);
const value = Buffer.concat([u32(V2_BLOCK), sized(signer)]);
const pair = Buffer.concat([u64(value.length), value]);
const size = u64(pair.length + 8 + 16);
const block = Buffer.concat([size, pair, size, Buffer.from('APK Sig Block 42')]);

const tail = Buffer.from(sections[2]);
tail.writeUInt32LE(directory + block.length, 16);
writeFileSync(output, Buffer.concat([sections[0], block, sections[1], tail]));
console.log(`${output} signed by ${certificate.fingerprint256}`);
