const crypto = require('crypto');

const PREFIX = 'enc:v1:';

function encryptionKey() {
  const material = String(process.env.SRB_SECRET_KEY || process.env.JWT_SECRET || '').trim();
  if (!material) {
    throw new Error('SRB_SECRET_KEY or JWT_SECRET must be configured to encrypt SRB credentials');
  }
  return crypto.createHash('sha256').update(material).digest();
}

function encryptSecret(plain) {
  const value = String(plain ?? '');
  if (!value) return '';
  if (value.startsWith(PREFIX)) return value;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

function decryptSecret(stored) {
  const value = String(stored ?? '');
  if (!value) return '';
  if (!value.startsWith(PREFIX)) return value;
  const key = encryptionKey();
  try {
    const raw = value.slice(PREFIX.length);
    const [ivB64, tagB64, dataB64] = raw.split(':');
    const iv = Buffer.from(ivB64, 'base64');
    const tag = Buffer.from(tagB64, 'base64');
    const data = Buffer.from(dataB64, 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return '';
  }
}

function isEncryptedSecret(stored) {
  return String(stored ?? '').startsWith(PREFIX);
}

module.exports = {
  encryptSecret,
  decryptSecret,
  isEncryptedSecret,
};
