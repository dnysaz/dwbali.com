// Penyimpanan objek S3-compatible (Neon Object Storage) dengan tanda tangan AWS SigV4.
import { envValue } from './env';

const BUCKET = 'uploads';

const endpoint = new URL(envValue('AWS_ENDPOINT_URL_S3') || 'https://invalid.local');
const region = envValue('AWS_REGION');
const accessKey = envValue('AWS_ACCESS_KEY_ID');
const secretKey = envValue('AWS_SECRET_ACCESS_KEY');

const encoder = new TextEncoder();

function toHex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function sha256Hex(data: string | Uint8Array): Promise<string> {
  const bytes = typeof data === 'string' ? encoder.encode(data) : Uint8Array.from(data);
  return toHex(await crypto.subtle.digest('SHA-256', bytes));
}

async function hmac(key: ArrayBuffer | Uint8Array, data: string): Promise<ArrayBuffer> {
  const keyBytes = key instanceof Uint8Array ? Uint8Array.from(key) : new Uint8Array(key);
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(data));
}

function encodePath(key: string): string {
  return key.split('/').map((part) => encodeURIComponent(part).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)).join('/');
}

async function signedFetch(method: string, key: string, body?: Uint8Array, contentType?: string): Promise<Response> {
  const path = `/${BUCKET}/${encodePath(key)}`;
  const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, '');
  const date = amzDate.slice(0, 8);
  const payloadHash = await sha256Hex(body ?? new Uint8Array());

  const headers: Record<string, string> = {
    host: endpoint.host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };
  if (contentType) headers['content-type'] = contentType;

  const keys = Object.keys(headers).sort();
  const canonicalHeaders = keys.map((k) => `${k}:${headers[k].trim()}\n`).join('');
  const signedHeaders = keys.join(';');
  const canonicalRequest = `${method}\n${path}\n\n${canonicalHeaders}\n${signedHeaders}\n${payloadHash}`;
  const scope = `${date}/${region}/s3/aws4_request`;
  const stringToSign = `AWS4-HMAC-SHA256\n${amzDate}\n${scope}\n${await sha256Hex(canonicalRequest)}`;

  let signingKey = await hmac(encoder.encode(`AWS4${secretKey}`), date);
  signingKey = await hmac(signingKey, region);
  signingKey = await hmac(signingKey, 's3');
  signingKey = await hmac(signingKey, 'aws4_request');
  const signature = toHex(await hmac(signingKey, stringToSign));
  const authorization = `AWS4-HMAC-SHA256 Credential=${accessKey}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return fetch(endpoint.origin + path, {
    method,
    headers: { ...headers, authorization },
    body: body ? (body as BodyInit) : undefined,
    signal: AbortSignal.timeout(8000),
  });
}

export async function putObject(key: string, bytes: Uint8Array, contentType: string): Promise<void> {
  const res = await signedFetch('PUT', key, bytes, contentType);
  if (!res.ok) {
    throw new Error(`Upload gagal (${res.status})`);
  }
}

export async function getObject(key: string): Promise<Response> {
  return signedFetch('GET', key);
}

export async function deleteObject(key: string): Promise<void> {
  const res = await signedFetch('DELETE', key);
  if (!res.ok && res.status !== 404) {
    throw new Error(`Hapus objek gagal (${res.status})`);
  }
}
