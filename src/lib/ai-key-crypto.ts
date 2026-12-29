import crypto from "node:crypto";
import { DEFAULT_DEV_AI_ENCRYPTION_KEY, env } from "@/lib/env";

const ENVELOPE_VERSION = "v1";
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;

export class EncryptionConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EncryptionConfigError";
  }
}

function deriveKey(secret: string): Buffer {
  // Chuỗi bí mật có độ dài tùy ý -> khóa 256-bit cố định, không lưu khóa dẫn xuất.
  return crypto.createHash("sha256").update(secret, "utf8").digest();
}

function validateSecret(secret: string): string {
  if (!secret || secret.length < 32) {
    throw new EncryptionConfigError("AI_CONFIG_ENCRYPTION_KEY chưa được cấu hình hợp lệ.");
  }
  if (process.env.NODE_ENV === "production" && secret === DEFAULT_DEV_AI_ENCRYPTION_KEY) {
    throw new EncryptionConfigError(
      "AI_CONFIG_ENCRYPTION_KEY phải được cấu hình riêng trong production."
    );
  }
  return secret;
}

function resolveSecret(keyVersion?: string | null, secretOverride?: string): string {
  if (secretOverride !== undefined) return validateSecret(secretOverride);
  if (keyVersion === null) {
    // Legacy four-part envelopes did not record a key version. During rotation they
    // were encrypted with the previous active key; before rotation use the current key.
    if (env.AI_CONFIG_ENCRYPTION_KEY_PREVIOUS) {
      return validateSecret(env.AI_CONFIG_ENCRYPTION_KEY_PREVIOUS);
    }
    return validateSecret(env.AI_CONFIG_ENCRYPTION_KEY);
  }
  if (keyVersion === undefined || keyVersion === env.AI_CONFIG_ENCRYPTION_KEY_VERSION) {
    return validateSecret(env.AI_CONFIG_ENCRYPTION_KEY);
  }
  if (
    env.AI_CONFIG_ENCRYPTION_KEY_PREVIOUS &&
    env.AI_CONFIG_ENCRYPTION_KEY_PREVIOUS_VERSION &&
    keyVersion === env.AI_CONFIG_ENCRYPTION_KEY_PREVIOUS_VERSION
  ) {
    return validateSecret(env.AI_CONFIG_ENCRYPTION_KEY_PREVIOUS);
  }
  throw new EncryptionConfigError("Không tìm thấy khóa mã hóa cho phiên bản API key đã lưu.");
}

/** Mã hóa bằng AES-256-GCM, đóng gói `v1:<keyVersion>:<iv>:<authTag>:<ciphertext>` (base64). */
export function encryptSecret(plain: string, secretOverride?: string): string {
  const key = deriveKey(resolveSecret(undefined, secretOverride));
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return [
    ENVELOPE_VERSION,
    env.AI_CONFIG_ENCRYPTION_KEY_VERSION,
    iv.toString("base64"),
    authTag.toString("base64"),
    ciphertext.toString("base64"),
  ].join(":");
}

export function decryptSecret(envelope: string, secretOverride?: string): string {
  const parts = envelope.split(":");
  if ((parts.length !== 4 && parts.length !== 5) || parts[0] !== ENVELOPE_VERSION) {
    throw new Error("INVALID_ENCRYPTION_ENVELOPE");
  }
  const keyVersion = parts.length === 5 ? parts[1] : null;
  const ivPart = parts.length === 5 ? parts[2] : parts[1];
  const authTagPart = parts.length === 5 ? parts[3] : parts[2];
  const ciphertextPart = parts.length === 5 ? parts[4] : parts[3];
  const key = deriveKey(resolveSecret(keyVersion, secretOverride));
  try {
    const iv = Buffer.from(ivPart, "base64");
    const authTag = Buffer.from(authTagPart, "base64");
    const ciphertext = Buffer.from(ciphertextPart, "base64");
    if (iv.length !== IV_LENGTH || authTag.length !== AUTH_TAG_LENGTH) {
      throw new Error("INVALID_ENCRYPTION_ENVELOPE");
    }
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(authTag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  } catch {
    throw new Error("DECRYPTION_FAILED");
  }
}

export function isSecretUsingCurrentKey(envelope: string): boolean {
  const parts = envelope.split(":");
  return (
    parts.length === 5 &&
    parts[0] === ENVELOPE_VERSION &&
    parts[1] === env.AI_CONFIG_ENCRYPTION_KEY_VERSION
  );
}

export function getSecretLast4(plain: string): string {
  const trimmed = plain.trim();
  return trimmed.length >= 4 ? trimmed.slice(-4) : "";
}

export function maskSecret(last4: string | null | undefined): string {
  if (!last4) return "Chưa lưu khóa";
  return `••••••••${last4}`;
}
