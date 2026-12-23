import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const TWENTY_PROXY_PREFIX = '/_twenty_proxy';
export const TWENTY_USER_CONFIRMED_HEADER = 'x-twenty-user-confirmed';
export const DEFAULT_TWENTY_API_URL = 'https://api.twenty.com';

const MAX_REDIRECT_HOPS = 3;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const ALLOWED_METHODS = new Set(['GET', 'HEAD', 'POST', 'PATCH']);

const CREDENTIAL_REQUEST_HEADERS = ['authorization', 'cookie', 'x-api-key'] as const;
const METHOD_OVERRIDE_HEADERS = [
  'x-http-method-override',
  'x-http-method',
  'x-method-override',
] as const;
const METHOD_OVERRIDE_QUERY_KEYS = new Set(['_method', 'method']);

const FORWARDED_REQUEST_HEADERS = [
  'accept',
  'accept-language',
  'cache-control',
  'content-type',
  'if-modified-since',
  'if-none-match',
] as const;

const CREDENTIAL_QUERY_KEYS = new Set([
  'access_token',
  'api_key',
  'apikey',
  'auth',
  'key',
  'password',
  'secret',
  'session',
  'token',
]);

const STRIPPED_RESPONSE_HEADERS = new Set([
  'clear-site-data',
  'connection',
  'content-security-policy',
  'content-security-policy-report-only',
  'keep-alive',
  'location',
  'proxy-authenticate',
  'proxy-authorization',
  'set-cookie',
  'set-cookie2',
  'strict-transport-security',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'x-frame-options',
]);

const BLOCKED_METADATA_HOSTS = new Set([
  '0.0.0.0',
  '100.100.100.200',
  '169.254.169.254',
  '169.254.170.2',
  '::',
  '[::]',
  '[::ffff:169.254.169.254]',
  '[::ffff:a9fe:a9fe]',
  '[::ffff:a9fe:aa02]',
  '[fd00:ec2::254]',
  'fd00:ec2::254',
  'instance-data',
  'metadata',
  'metadata.google.internal',
  'twenty.invalid',
]);

const ALLOWED_REST_OBJECTS = new Set([
  'companies',
  'people',
  'opportunities',
  'notes',
  'tasks',
  'noteTargets',
  'taskTargets',
]);

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

function isBlockedHostname(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase();
  if (!normalized) return true;
  if (BLOCKED_METADATA_HOSTS.has(normalized)) return true;
  if (normalized.endsWith('.invalid')) return true;
  if (normalized.startsWith('169.254.')) return true;
  if (
    normalized.startsWith('[fe80:') ||
    normalized.startsWith('fe80:') ||
    normalized.startsWith('[::ffff:a9fe:')
  ) {
    return true;
  }
  return false;
}

async function writeFileAtomic(filePath: string, content: string): Promise<void> {
  const dir = path.dirname(filePath);
  await mkdir(dir, { mode: 0o700, recursive: true });
  const suffix = `${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
  const tempPath = `${filePath}.tmp-${suffix}`;
  try {
    await writeFile(tempPath, content, { encoding: 'utf8', mode: 0o600 });
    await rename(tempPath, filePath);
  } catch (error) {
    await rm(tempPath, { force: true }).catch(() => undefined);
    throw error;
  }
}

export class TwentyProxyValidationError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'TwentyProxyValidationError';
    this.statusCode = statusCode;
  }
}

export interface TwentySecretCipher {
  readonly isAvailable: () => boolean;
  readonly encrypt: (plaintext: string) => string;
  readonly decrypt: (ciphertext: string) => string;
}

export type TwentyReconnectReason =
  | 'legacy-plaintext-purged'
  | 'encryption-unavailable'
  | 'session-only-reconnect';

export interface TwentyReconnectHint {
  readonly serverUrl: string;
  readonly label: string;
  readonly reason: TwentyReconnectReason;
}

export interface TwentyConnectionProfile {
  readonly serverUrl: string;
  readonly serverOrigin: string;
  readonly apiKey: string;
  readonly label: string;
  readonly updatedAt: string;
  readonly sessionOnly: boolean;
}

export interface TwentyPublicConnectionProfile {
  readonly serverUrl: string;
  readonly serverOrigin: string;
  readonly label: string;
  readonly hasApiKey: true;
  readonly updatedAt: string;
  readonly sessionOnly: boolean;
}

export interface TwentyConnectionTestResult {
  readonly ok: boolean;
  readonly statusCode: number;
  readonly serverUrl?: string;
  readonly serverOrigin?: string;
  readonly companyCount?: number;
  readonly error?: string;
}

export interface ParsedTwentyProxyTarget {
  readonly targetOrigin: string;
  readonly targetUrl: URL;
  readonly canonicalPathSegments: readonly string[];
  readonly canonicalPathname: string;
  readonly rawRestPathname: string;
}

export interface TwentyProxyHandlerOptions {
  readonly allowlist: TwentyOriginAllowlist;
  readonly activeServerUrl?: string | null;
  readonly getActiveAuthHeaders?: (origin: string) => Record<string, string> | null;
  readonly getActiveServerBasePath?: (origin: string) => string | null;
  readonly fetchImpl?: typeof fetch;
  readonly rendererOrigin: string;
  readonly signal?: AbortSignal;
  readonly timeoutMs?: number;
}

export function isTwentyProxyPathname(pathname: string): boolean {
  return pathname === TWENTY_PROXY_PREFIX || pathname.startsWith(`${TWENTY_PROXY_PREFIX}/`);
}

export function parseCanonicalPathSegments(rawPathname: string): readonly string[] {
  if (typeof rawPathname !== 'string' || hasControlChars(rawPathname)) {
    throw new TwentyProxyValidationError('Proxy target path contains control characters.', 400);
  }
  if (rawPathname.includes('\\')) {
    throw new TwentyProxyValidationError('Proxy target path contains forbidden characters.', 400);
  }

  const trimmedStart = rawPathname.startsWith('/') ? rawPathname.slice(1) : rawPathname;
  if (trimmedStart === '') return [];

  const rawSegments = trimmedStart.split('/');
  const canonical: string[] = [];
  for (let i = 0; i < rawSegments.length; i += 1) {
    const rawSegment = rawSegments[i] ?? '';
    if (rawSegment === '') {
      if (i === rawSegments.length - 1) continue;
      throw new TwentyProxyValidationError('Proxy target path contains empty segments.', 400);
    }
    if (/%2f|%5c|%00/iu.test(rawSegment)) {
      throw new TwentyProxyValidationError(
        'Proxy target path contains encoded separators or NUL bytes.',
        400,
      );
    }
    let decoded: string;
    try {
      decoded = decodeURIComponent(rawSegment);
    } catch {
      throw new TwentyProxyValidationError('Proxy target path has invalid percent-encoding.', 400);
    }
    if (
      decoded.includes('\0') ||
      hasControlChars(decoded) ||
      decoded.includes('/') ||
      decoded.includes('\\')
    ) {
      throw new TwentyProxyValidationError(
        'Proxy target path segment contains forbidden characters.',
        400,
      );
    }
    if (decoded === '.' || decoded === '..' || /%2f|%5c|%00|%2e/iu.test(decoded)) {
      throw new TwentyProxyValidationError('Proxy target path traversal is forbidden.', 400);
    }
    canonical.push(decoded);
  }
  return canonical;
}

function buildCanonicalPathname(segments: readonly string[]): string {
  if (segments.length === 0) return '/';
  return `/${segments.map((s) => encodeURIComponent(s)).join('/')}`;
}

export function validateTwentyServerOrigin(rawUrl: string): string {
  if (typeof rawUrl !== 'string') {
    throw new TwentyProxyValidationError('Twenty server URL must be a string.');
  }
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048 || hasControlChars(trimmed)) {
    throw new TwentyProxyValidationError('Twenty server URL is empty or invalid.');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new TwentyProxyValidationError(
      'Twenty server URL must be a valid http:// or https:// URL.',
    );
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new TwentyProxyValidationError('Only http:// and https:// Twenty URLs are allowed.');
  }
  if (parsed.username || parsed.password) {
    throw new TwentyProxyValidationError(
      'Server URL must not embed credentials; enter your Bearer API key separately.',
    );
  }
  if (isBlockedHostname(parsed.hostname)) {
    throw new TwentyProxyValidationError(
      `Host "${parsed.hostname}" is blocked by security policy.`,
      403,
    );
  }
  if (isTwentyProxyPathname(parsed.pathname)) {
    throw new TwentyProxyValidationError('Server URL cannot target the local proxy path.');
  }
  return parsed.origin;
}

export function normalizeTwentyServerUrl(rawUrl: string): string {
  const origin = validateTwentyServerOrigin(rawUrl);
  const parsed = new URL(rawUrl.trim());
  if (parsed.search || parsed.hash) {
    throw new TwentyProxyValidationError(
      'Server URL must not contain query parameters or hash fragments.',
    );
  }
  const canonicalSegments = parseCanonicalPathSegments(parsed.pathname);
  const subpath = canonicalSegments.length > 0 ? buildCanonicalPathname(canonicalSegments) : '';
  return `${origin}${subpath}`;
}

export function validateTwentyApiKey(rawKey: unknown): string {
  if (typeof rawKey !== 'string') {
    throw new TwentyProxyValidationError('Twenty Bearer API key is required.');
  }
  const trimmed = rawKey.trim().replace(/^Bearer\s+/iu, '');
  if (!trimmed || trimmed.length > 1024 || hasControlChars(trimmed)) {
    throw new TwentyProxyValidationError(
      'API key must be non-empty and free of control characters.',
    );
  }
  return trimmed;
}

export function toPublicConnectionProfile(
  profile: TwentyConnectionProfile,
): TwentyPublicConnectionProfile {
  return {
    serverUrl: profile.serverUrl,
    serverOrigin: profile.serverOrigin,
    label: profile.label,
    hasApiKey: true,
    updatedAt: profile.updatedAt,
    sessionOnly: profile.sessionOnly,
  };
}

export class TwentyOriginAllowlist {
  private readonly origins = new Set<string>();
  private readonly storageFilePath: string | null;

  constructor(storageFilePath: string | null = null, initialUrls: readonly string[] = []) {
    this.storageFilePath = storageFilePath;
    for (const rawUrl of initialUrls) {
      try {
        this.origins.add(validateTwentyServerOrigin(rawUrl));
      } catch {
        // Ignore invalid entries.
      }
    }
  }

  isAllowed(origin: string): boolean {
    try {
      return this.origins.has(validateTwentyServerOrigin(origin));
    } catch {
      return false;
    }
  }

  list(): readonly string[] {
    return [...this.origins].sort();
  }

  async load(): Promise<void> {
    if (!this.storageFilePath) return;
    try {
      const raw = await readFile(this.storageFilePath, 'utf8');
      const parsed = JSON.parse(raw) as { origins?: unknown };
      this.origins.clear();
      if (Array.isArray(parsed?.origins)) {
        for (const item of parsed.origins) {
          if (typeof item === 'string') {
            try {
              this.origins.add(validateTwentyServerOrigin(item));
            } catch {
              // Ignore invalid entries.
            }
          }
        }
      }
    } catch {
      this.origins.clear();
    }
  }

  async syncOrigins(rawUrls: readonly string[]): Promise<readonly string[]> {
    const next = new Set<string>();
    for (const item of rawUrls) {
      if (typeof item === 'string' && item.trim()) {
        next.add(validateTwentyServerOrigin(item));
      }
    }
    this.origins.clear();
    for (const origin of next) this.origins.add(origin);
    await this.persist();
    return this.list();
  }

  async clear(): Promise<void> {
    this.origins.clear();
    if (this.storageFilePath) {
      await rm(this.storageFilePath, { force: true }).catch(() => undefined);
    }
  }

  private async persist(): Promise<void> {
    if (!this.storageFilePath) return;
    await writeFileAtomic(
      this.storageFilePath,
      `${JSON.stringify({ origins: this.list() }, null, 2)}\n`,
    );
  }
}

interface StoredConnectionFilePayload {
  readonly serverUrl?: unknown;
  readonly serverOrigin?: unknown;
  readonly label?: unknown;
  readonly apiKey?: unknown;
  readonly apiKeyEncrypted?: unknown;
  readonly updatedAt?: unknown;
}

export class TwentyConnectionStore {
  private profile: TwentyConnectionProfile | null = null;
  private reconnectHint: TwentyReconnectHint | null = null;
  private readonly storageFilePath: string | null;
  private readonly allowlist: TwentyOriginAllowlist;
  private readonly cipher?: TwentySecretCipher;

  constructor(
    storageFilePath: string | null,
    allowlist: TwentyOriginAllowlist,
    cipher?: TwentySecretCipher,
  ) {
    this.storageFilePath = storageFilePath;
    this.allowlist = allowlist;
    this.cipher = cipher;
  }

  private async writeDiskPayload(payload: Record<string, unknown>): Promise<void> {
    if (!this.storageFilePath) return;
    await writeFileAtomic(this.storageFilePath, `${JSON.stringify(payload, null, 2)}\n`);
  }

  async load(): Promise<TwentyConnectionProfile | null> {
    if (!this.storageFilePath) {
      await this.allowlist.syncOrigins(this.profile ? [this.profile.serverOrigin] : []);
      return this.profile;
    }

    let raw: string;
    try {
      raw = await readFile(this.storageFilePath, 'utf8');
    } catch {
      this.profile = null;
      this.reconnectHint = null;
      await this.allowlist.syncOrigins([]);
      return null;
    }

    try {
      const parsed = JSON.parse(raw) as StoredConnectionFilePayload | null;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Invalid Twenty connection payload.');
      }
      const serverUrl = normalizeTwentyServerUrl(
        typeof parsed.serverUrl === 'string' ? parsed.serverUrl : '',
      );
      const serverOrigin = new URL(serverUrl).origin;
      const rawLabel = typeof parsed.label === 'string' ? parsed.label.trim() : '';
      const label =
        rawLabel && !hasControlChars(rawLabel) ? rawLabel.slice(0, 80) : new URL(serverUrl).host;
      const updatedAt =
        typeof parsed.updatedAt === 'string' && parsed.updatedAt.trim()
          ? parsed.updatedAt.trim()
          : new Date().toISOString();

      const hasLegacyPlaintext =
        typeof parsed.apiKey === 'string' && parsed.apiKey.trim().length > 0;
      const hasEncryptedField =
        typeof parsed.apiKeyEncrypted === 'string' && parsed.apiKeyEncrypted.trim().length > 0;

      let apiKey: string | null = null;
      if (hasEncryptedField && this.cipher?.isAvailable()) {
        try {
          apiKey = validateTwentyApiKey(
            this.cipher.decrypt((parsed.apiKeyEncrypted as string).trim()),
          );
        } catch {
          apiKey = null;
        }
      }

      if (apiKey) {
        if (hasLegacyPlaintext || 'apiKey' in parsed) {
          await this.writeDiskPayload({
            serverUrl,
            serverOrigin,
            label,
            apiKeyEncrypted: (parsed.apiKeyEncrypted as string).trim(),
            updatedAt,
          });
        }
        this.profile = { serverUrl, serverOrigin, apiKey, label, updatedAt, sessionOnly: false };
        this.reconnectHint = null;
        await this.allowlist.syncOrigins([serverOrigin]);
        return this.profile;
      }

      this.profile = null;
      if (hasLegacyPlaintext || 'apiKey' in parsed) {
        await this.writeDiskPayload({ serverUrl, serverOrigin, label, updatedAt });
        this.reconnectHint = { serverUrl, label, reason: 'legacy-plaintext-purged' };
      } else if (hasEncryptedField) {
        this.reconnectHint = { serverUrl, label, reason: 'encryption-unavailable' };
      } else {
        this.reconnectHint = { serverUrl, label, reason: 'session-only-reconnect' };
      }
      await this.allowlist.syncOrigins([]);
      return null;
    } catch {
      if (raw.includes('apiKey')) {
        await rm(this.storageFilePath, { force: true }).catch(() => undefined);
      }
      this.profile = null;
      this.reconnectHint = null;
      await this.allowlist.syncOrigins([]);
      return null;
    }
  }

  get(): TwentyConnectionProfile | null {
    return this.profile;
  }

  getPublicProfile(): TwentyPublicConnectionProfile | null {
    return this.profile ? toPublicConnectionProfile(this.profile) : null;
  }

  getReconnectHint(): TwentyReconnectHint | null {
    return this.reconnectHint;
  }

  getBasePathnameForOrigin(origin: string): string | null {
    if (!this.profile) return null;
    try {
      if (validateTwentyServerOrigin(origin) !== this.profile.serverOrigin) return null;
      return new URL(this.profile.serverUrl).pathname;
    } catch {
      return null;
    }
  }

  getAuthHeadersForOrigin(origin: string): Record<string, string> | null {
    if (!this.profile) return null;
    try {
      if (validateTwentyServerOrigin(origin) !== this.profile.serverOrigin) return null;
    } catch {
      return null;
    }
    return {
      authorization: `Bearer ${this.profile.apiKey}`,
    };
  }

  async save(input: {
    readonly serverUrl: string;
    readonly apiKey: string;
    readonly label?: string;
  }): Promise<TwentyConnectionProfile> {
    const serverUrl = normalizeTwentyServerUrl(input.serverUrl);
    const serverOrigin = new URL(serverUrl).origin;
    const apiKey = validateTwentyApiKey(input.apiKey);
    const rawLabel = typeof input.label === 'string' ? input.label.trim() : '';
    const label =
      rawLabel && !hasControlChars(rawLabel) ? rawLabel.slice(0, 80) : new URL(serverUrl).host;

    let encryptedKey: string | null = null;
    if (this.cipher?.isAvailable()) {
      try {
        const candidate = this.cipher.encrypt(apiKey);
        if (typeof candidate === 'string' && candidate.trim()) {
          encryptedKey = candidate.trim();
        }
      } catch {
        encryptedKey = null;
      }
    }
    const sessionOnly = encryptedKey === null;

    const next: TwentyConnectionProfile = {
      serverUrl,
      serverOrigin,
      apiKey,
      label,
      updatedAt: new Date().toISOString(),
      sessionOnly,
    };

    this.profile = next;
    this.reconnectHint = null;
    try {
      if (this.storageFilePath) {
        await this.writeDiskPayload({
          serverUrl: next.serverUrl,
          serverOrigin: next.serverOrigin,
          label: next.label,
          ...(encryptedKey ? { apiKeyEncrypted: encryptedKey } : {}),
          updatedAt: next.updatedAt,
        });
      }
      await this.allowlist.syncOrigins([serverOrigin]);
    } catch (error) {
      this.profile = null;
      await this.allowlist.clear().catch(() => undefined);
      throw error;
    }
    return next;
  }

  async clear(): Promise<void> {
    this.profile = null;
    this.reconnectHint = null;
    await this.allowlist.clear();
    if (this.storageFilePath) {
      await rm(this.storageFilePath, { force: true }).catch(() => undefined);
    }
  }
}

export function encodeTwentyProxyBaseUrl(rawServerUrl: string, proxyOrigin: string): string {
  const trimmed = rawServerUrl.trim();
  const normalizedProxyOrigin = new URL(proxyOrigin).origin;
  const existingPrefix = `${normalizedProxyOrigin}${TWENTY_PROXY_PREFIX}/`;
  if (trimmed.startsWith(existingPrefix)) return trimmed.replace(/\/+$/u, '');

  const normalizedServerUrl = normalizeTwentyServerUrl(trimmed);
  const parsed = new URL(normalizedServerUrl);
  const scheme = parsed.protocol === 'https:' ? 'https' : 'http';
  const hostSegment = parsed.hostname.includes(':') ? encodeURIComponent(parsed.host) : parsed.host;
  const cleanSubpath = parsed.pathname.replace(/\/+$/u, '');
  const subpath = cleanSubpath === '/' ? '' : cleanSubpath;
  return `${normalizedProxyOrigin}${TWENTY_PROXY_PREFIX}/${scheme}/${hostSegment}${subpath}`;
}

export function parseTwentyProxyRequestUrl(
  requestUrl: URL,
  activeServerUrl?: string | null,
): ParsedTwentyProxyTarget {
  if (hasControlChars(requestUrl.href)) {
    throw new TwentyProxyValidationError('Proxy request URL contains control characters.');
  }
  const prefixWithSlash = `${TWENTY_PROXY_PREFIX}/`;
  if (!requestUrl.pathname.startsWith(prefixWithSlash)) {
    throw new TwentyProxyValidationError('Invalid Twenty proxy path prefix.');
  }
  const remainder = requestUrl.pathname.slice(prefixWithSlash.length);

  if (remainder.startsWith('rest/')) {
    if (!activeServerUrl) {
      throw new TwentyProxyValidationError('No Twenty server is currently configured.', 403);
    }
    const normalizedBase = normalizeTwentyServerUrl(activeServerUrl);
    const baseParsed = new URL(normalizedBase);
    const baseSegments = parseCanonicalPathSegments(baseParsed.pathname);
    const rawRestPathname = `/${remainder}`;
    const restSegments = parseCanonicalPathSegments(rawRestPathname);
    const canonicalPathSegments = [...baseSegments, ...restSegments];
    const canonicalPathname = buildCanonicalPathname(canonicalPathSegments);
    const targetUrl = new URL(baseParsed.origin);
    targetUrl.pathname = canonicalPathname;
    targetUrl.search = requestUrl.search;
    return {
      targetOrigin: baseParsed.origin,
      targetUrl,
      canonicalPathSegments,
      canonicalPathname,
      rawRestPathname:
        baseSegments.length > 0
          ? `${buildCanonicalPathname(baseSegments)}${rawRestPathname}`
          : rawRestPathname,
    };
  }

  const segments = remainder.split('/');
  const schemeSegment = segments[0] ?? '';
  const rawHostSegment = segments[1] ?? '';
  if (schemeSegment !== 'http' && schemeSegment !== 'https') {
    throw new TwentyProxyValidationError('Proxy scheme segment must be http or https.');
  }
  if (!rawHostSegment) {
    throw new TwentyProxyValidationError('Proxy target host segment is missing.');
  }
  let decodedHost: string;
  try {
    decodedHost = decodeURIComponent(rawHostSegment);
  } catch {
    throw new TwentyProxyValidationError('Proxy host segment has invalid percent-encoding.');
  }
  if (!decodedHost || hasControlChars(decodedHost) || /[\\/?#@\s]/u.test(decodedHost)) {
    throw new TwentyProxyValidationError('Proxy host segment contains forbidden characters.');
  }
  let candidateBase: URL;
  try {
    candidateBase = new URL(`${schemeSegment}://${decodedHost}`);
  } catch {
    throw new TwentyProxyValidationError('Proxy host is not a valid origin.');
  }
  if (
    candidateBase.host.toLowerCase() !== decodedHost.toLowerCase() ||
    candidateBase.pathname !== '/'
  ) {
    throw new TwentyProxyValidationError('Proxy host failed canonical verification.');
  }

  const targetOrigin = validateTwentyServerOrigin(candidateBase.origin);
  const restSegments = segments.slice(2);
  const rawRestPathname = restSegments.length > 0 ? `/${restSegments.join('/')}` : '/';
  const canonicalPathSegments = parseCanonicalPathSegments(rawRestPathname);
  const canonicalPathname = buildCanonicalPathname(canonicalPathSegments);
  const targetUrl = new URL(targetOrigin);
  targetUrl.pathname = canonicalPathname;
  targetUrl.search = requestUrl.search;
  if (targetUrl.origin !== targetOrigin) {
    throw new TwentyProxyValidationError('Resolved target URL escaped target origin.', 403);
  }
  return { targetOrigin, targetUrl, canonicalPathSegments, canonicalPathname, rawRestPathname };
}

function assertNoMethodOverrideSmuggling(headers: Headers, url: URL): void {
  for (const headerName of METHOD_OVERRIDE_HEADERS) {
    if (headers.has(headerName)) {
      throw new TwentyProxyValidationError(
        `HTTP method override header "${headerName}" is forbidden.`,
        403,
      );
    }
  }
  for (const key of url.searchParams.keys()) {
    if (METHOD_OVERRIDE_QUERY_KEYS.has(key.trim().toLowerCase())) {
      throw new TwentyProxyValidationError(
        `HTTP method override query parameter "${key}" is forbidden.`,
        403,
      );
    }
  }
}

export function enforceTwentyApiPolicy(
  method: string,
  rawOrCanonicalPathname: string,
  headers: Headers,
  configuredBasePathname = '/',
): void {
  const normalizedMethod = method.toUpperCase();
  const segments = parseCanonicalPathSegments(rawOrCanonicalPathname);
  const baseSegments = parseCanonicalPathSegments(configuredBasePathname);

  const matchesBase =
    segments.length >= baseSegments.length &&
    baseSegments.every((seg, i) => segments[i] === seg);
  if (!matchesBase) {
    throw new TwentyProxyValidationError(
      'Request path is outside the configured Twenty server base path.',
      403,
    );
  }

  const rel = segments.slice(baseSegments.length);
  const [s0, s1, s2] = rel;

  if (s0 !== 'rest' || !s1 || !ALLOWED_REST_OBJECTS.has(s1)) {
    throw new TwentyProxyValidationError(
      `Only Twenty Core REST object endpoints (/rest/{companies,people,opportunities,notes,tasks,noteTargets,taskTargets}) are permitted; blocked "${buildCanonicalPathname(rel)}".`,
      403,
    );
  }

  if (normalizedMethod === 'GET' || normalizedMethod === 'HEAD') {
    if (rel.length === 2 || (rel.length === 3 && Boolean(s2))) return;
    throw new TwentyProxyValidationError(
      `Twenty GET endpoint "${buildCanonicalPathname(rel)}" is not permitted by companion security policy.`,
      403,
    );
  }

  if (normalizedMethod === 'POST' || normalizedMethod === 'PATCH') {
    const isCreate = normalizedMethod === 'POST' && rel.length === 2;
    const isUpdate = normalizedMethod === 'PATCH' && rel.length === 3 && Boolean(s2);
    if (!isCreate && !isUpdate) {
      throw new TwentyProxyValidationError(
        `Twenty ${normalizedMethod} "${buildCanonicalPathname(rel)}" is not permitted by companion security policy.`,
        403,
      );
    }
    if (headers.get(TWENTY_USER_CONFIRMED_HEADER) !== 'true') {
      throw new TwentyProxyValidationError(
        'Mutating Twenty CRM actions require explicit user confirmation.',
        403,
      );
    }
    return;
  }

  throw new TwentyProxyValidationError(
    `HTTP method ${normalizedMethod} is not permitted by Twenty companion policy.`,
    405,
  );
}

function stripCrossOriginQueryCredentials(
  sourceUrl: URL,
  targetUrl: URL,
  activeSecrets: readonly string[],
): void {
  const keysToDelete = new Set<string>();
  for (const [key, value] of targetUrl.searchParams.entries()) {
    const lower = key.toLowerCase();
    const isKnown = CREDENTIAL_QUERY_KEYS.has(lower);
    const leaksSecret = activeSecrets.some((secret) => secret.length > 0 && value.includes(secret));
    const echoedCredential =
      CREDENTIAL_QUERY_KEYS.has(lower) && sourceUrl.searchParams.getAll(key).includes(value);
    if (isKnown || leaksSecret || echoedCredential) {
      keysToDelete.add(key);
    }
  }
  for (const key of keysToDelete) targetUrl.searchParams.delete(key);
}

export async function handleTwentyProxyRequest(
  request: Request,
  options: TwentyProxyHandlerOptions,
): Promise<Response> {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const secFetchSite = request.headers.get('sec-fetch-site');
  const requestOrigin = request.headers.get('origin');
  if (
    secFetchSite === 'cross-site' ||
    (requestOrigin !== null && requestOrigin !== options.rendererOrigin)
  ) {
    return Response.json(
      { error: 'Cross-origin access to Twenty proxy is forbidden.' },
      { status: 403 },
    );
  }

  const method = request.method.toUpperCase();
  if (method === 'OPTIONS') return new Response(null, { status: 204 });
  if (!ALLOWED_METHODS.has(method)) {
    return Response.json({ error: `Unsupported HTTP method: ${method}` }, { status: 405 });
  }

  const requestUrl = new URL(request.url);
  try {
    assertNoMethodOverrideSmuggling(request.headers, requestUrl);
  } catch (error) {
    const status = error instanceof TwentyProxyValidationError ? error.statusCode : 403;
    return Response.json(
      { error: error instanceof Error ? error.message : 'Forbidden request.' },
      { status },
    );
  }

  let parsedTarget: ParsedTwentyProxyTarget;
  try {
    parsedTarget = parseTwentyProxyRequestUrl(requestUrl, options.activeServerUrl);
  } catch (error) {
    const status = error instanceof TwentyProxyValidationError ? error.statusCode : 400;
    return Response.json(
      { error: error instanceof Error ? error.message : 'Invalid proxy URL.' },
      { status },
    );
  }

  if (!options.allowlist.isAllowed(parsedTarget.targetOrigin)) {
    return Response.json(
      { error: 'Target Twenty host origin is not authorized.' },
      { status: 403 },
    );
  }

  let configuredBasePathname = '/';
  if (options.activeServerUrl !== undefined) {
    if (!options.activeServerUrl) {
      return Response.json({ error: 'No Twenty server is currently connected.' }, { status: 403 });
    }
    const parsedActive = new URL(normalizeTwentyServerUrl(options.activeServerUrl));
    if (parsedActive.origin !== parsedTarget.targetOrigin) {
      return Response.json(
        { error: 'Target origin does not match the active Twenty server.' },
        { status: 403 },
      );
    }
    configuredBasePathname = parsedActive.pathname;
  } else if (options.getActiveServerBasePath) {
    const bp = options.getActiveServerBasePath(parsedTarget.targetOrigin);
    if (bp === null) {
      return Response.json(
        { error: 'Target origin does not match the active Twenty server.' },
        { status: 403 },
      );
    }
    configuredBasePathname = bp;
  }

  const mainProcessAuthHeaders = options.getActiveAuthHeaders?.(parsedTarget.targetOrigin) ?? null;
  if (!mainProcessAuthHeaders) {
    return Response.json(
      { error: 'No active Twenty API credentials available for this origin. Connect first.' },
      { status: 401 },
    );
  }

  try {
    enforceTwentyApiPolicy(
      method,
      parsedTarget.rawRestPathname,
      request.headers,
      configuredBasePathname,
    );
  } catch (error) {
    const status = error instanceof TwentyProxyValidationError ? error.statusCode : 403;
    return Response.json(
      { error: error instanceof Error ? error.message : 'Forbidden Twenty request.' },
      { status },
    );
  }

  const forwardedHeaders = new Headers();
  for (const headerName of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(headerName);
    if (value && !hasControlChars(value)) {
      forwardedHeaders.set(headerName, value);
    }
  }
  forwardedHeaders.set('accept-encoding', 'identity');

  const activeSecrets: string[] = [];
  for (const [key, value] of Object.entries(mainProcessAuthHeaders)) {
    const trimmed = typeof value === 'string' ? value.trim() : '';
    if (trimmed && !hasControlChars(trimmed)) {
      forwardedHeaders.set(key, trimmed);
      activeSecrets.push(trimmed.replace(/^Bearer\s+/iu, ''));
    }
  }

  const hasBody = method !== 'GET' && method !== 'HEAD';
  const bufferedBody = hasBody && request.body ? await request.arrayBuffer() : undefined;

  const signals: AbortSignal[] = [request.signal];
  if (options.signal) signals.push(options.signal);
  if (options.timeoutMs && options.timeoutMs > 0) {
    signals.push(AbortSignal.timeout(options.timeoutMs));
  }
  const combinedSignal = signals.length === 1 ? signals[0] : AbortSignal.any(signals);

  let currentUrl = parsedTarget.targetUrl;
  let currentMethod = method;
  let currentBody = bufferedBody;
  let upstream: Response | undefined;

  try {
    for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop += 1) {
      upstream = await fetchImpl(currentUrl, {
        headers: forwardedHeaders,
        method: currentMethod,
        ...(currentBody !== undefined && currentMethod !== 'GET' && currentMethod !== 'HEAD'
          ? { body: currentBody }
          : {}),
        redirect: 'manual',
        signal: combinedSignal,
      });

      if (!REDIRECT_STATUSES.has(upstream.status)) break;

      const locationHeader = upstream.headers.get('location');
      void upstream.body?.cancel().catch(() => undefined);
      if (!locationHeader || hop === MAX_REDIRECT_HOPS) {
        return Response.json(
          { error: 'Upstream Twenty server returned an invalid or excessive redirect.' },
          { status: 502 },
        );
      }

      let nextUrl: URL;
      let rawNextPathname: string;
      try {
        nextUrl = new URL(locationHeader, currentUrl);
        validateTwentyServerOrigin(nextUrl.origin);
        rawNextPathname = nextUrl.pathname;
        nextUrl.pathname = buildCanonicalPathname(parseCanonicalPathSegments(rawNextPathname));
      } catch (error) {
        const status = error instanceof TwentyProxyValidationError ? error.statusCode : 403;
        return Response.json(
          { error: 'Upstream redirect target was blocked by security policy.' },
          { status },
        );
      }

      if (!options.allowlist.isAllowed(nextUrl.origin)) {
        return Response.json(
          { error: 'Upstream redirect to an unconfigured origin is forbidden.' },
          { status: 403 },
        );
      }

      if (
        upstream.status === 303 ||
        ((upstream.status === 301 || upstream.status === 302) && currentMethod === 'POST')
      ) {
        currentMethod = 'GET';
        currentBody = undefined;
        forwardedHeaders.delete('content-type');
      }

      if (nextUrl.origin !== currentUrl.origin) {
        if (currentBody !== undefined || (currentMethod !== 'GET' && currentMethod !== 'HEAD')) {
          return Response.json(
            { error: 'Cross-origin redirect with request body is forbidden.' },
            { status: 403 },
          );
        }
        for (const headerName of CREDENTIAL_REQUEST_HEADERS) forwardedHeaders.delete(headerName);
        stripCrossOriginQueryCredentials(currentUrl, nextUrl, activeSecrets);
      }

      try {
        assertNoMethodOverrideSmuggling(new Headers(), nextUrl);
        enforceTwentyApiPolicy(
          currentMethod,
          rawNextPathname,
          request.headers,
          nextUrl.origin === parsedTarget.targetOrigin ? configuredBasePathname : '/',
        );
      } catch (error) {
        const status = error instanceof TwentyProxyValidationError ? error.statusCode : 403;
        return Response.json(
          { error: error instanceof Error ? error.message : 'Redirect target blocked by policy.' },
          { status },
        );
      }
      currentUrl = nextUrl;
    }
  } catch (error) {
    if (combinedSignal?.aborted) return new Response(null, { status: 499 });
    return Response.json(
      {
        error:
          error instanceof Error
            ? `Unable to reach Twenty host: ${error.message}`
            : 'Unable to reach Twenty host.',
      },
      { status: 502 },
    );
  }

  if (!upstream) {
    return Response.json({ error: 'No response from Twenty host.' }, { status: 502 });
  }

  const hadContentEncoding = upstream.headers.has('content-encoding');
  const responseHeaders = new Headers();
  upstream.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (STRIPPED_RESPONSE_HEADERS.has(lower) || lower.startsWith('access-control-')) return;
    if (hadContentEncoding && (lower === 'content-encoding' || lower === 'content-length')) return;
    responseHeaders.set(key, value);
  });
  responseHeaders.set('x-content-type-options', 'nosniff');
  responseHeaders.set('content-security-policy', "sandbox; default-src 'none'");

  const statusWithoutBody =
    upstream.status === 204 || upstream.status === 205 || upstream.status === 304;
  return new Response(statusWithoutBody ? null : upstream.body, {
    headers: responseHeaders,
    status: upstream.status,
  });
}

export async function testTwentyConnection(input: {
  readonly serverUrl: string;
  readonly apiKey: string;
  readonly fetchImpl?: typeof fetch;
  readonly timeoutMs?: number;
  readonly signal?: AbortSignal;
}): Promise<TwentyConnectionTestResult> {
  let normalizedServerUrl: string;
  let apiKey: string;
  try {
    normalizedServerUrl = normalizeTwentyServerUrl(input.serverUrl || DEFAULT_TWENTY_API_URL);
    apiKey = validateTwentyApiKey(input.apiKey);
  } catch (error) {
    return {
      ok: false,
      statusCode: error instanceof TwentyProxyValidationError ? error.statusCode : 400,
      error: error instanceof Error ? error.message : 'Invalid Twenty connection settings.',
    };
  }

  const serverOrigin = new URL(normalizedServerUrl).origin;
  const rendererOrigin = 'https://twenty.invalid';
  const tempAllowlist = new TwentyOriginAllowlist(null, [serverOrigin]);
  const proxyBase = encodeTwentyProxyBaseUrl(normalizedServerUrl, rendererOrigin);

  const probeRes = await handleTwentyProxyRequest(
    new Request(`${proxyBase}/rest/companies?limit=1`, {
      method: 'GET',
      headers: {
        accept: 'application/json',
        origin: rendererOrigin,
      },
    }),
    {
      allowlist: tempAllowlist,
      activeServerUrl: normalizedServerUrl,
      getActiveAuthHeaders: (origin) =>
        origin === serverOrigin ? { authorization: `Bearer ${apiKey}` } : null,
      fetchImpl: input.fetchImpl,
      rendererOrigin,
      signal: input.signal,
      timeoutMs: input.timeoutMs ?? 8000,
    },
  );

  if (probeRes.status === 401 || probeRes.status === 403) {
    return {
      ok: false,
      statusCode: probeRes.status,
      error: `Twenty rejected the Bearer API key (HTTP ${probeRes.status}). Check Settings → API & Webhooks.`,
    };
  }

  if (!probeRes.ok) {
    const errPayload = (await probeRes.json().catch(() => null)) as {
      error?: unknown;
      messages?: unknown;
      message?: unknown;
    } | null;
    const msg =
      typeof errPayload?.error === 'string'
        ? errPayload.error
        : typeof errPayload?.message === 'string'
          ? errPayload.message
          : `Unable to reach Twenty GET /rest/companies (HTTP ${probeRes.status}).`;
    return { ok: false, statusCode: probeRes.status, error: msg };
  }

  let parsed: { data?: { companies?: unknown[] }; totalCount?: unknown } | null = null;
  try {
    parsed = (await probeRes.json()) as {
      data?: { companies?: unknown[] };
      totalCount?: unknown;
    };
  } catch {
    return { ok: false, statusCode: 502, error: 'Host responded to /rest/companies without valid JSON.' };
  }

  if (!parsed?.data || !Array.isArray(parsed.data.companies)) {
    return {
      ok: false,
      statusCode: 502,
      error: 'Host /rest/companies response did not match Twenty REST API envelope.',
    };
  }

  return {
    ok: true,
    statusCode: 200,
    serverUrl: normalizedServerUrl,
    serverOrigin,
    companyCount:
      typeof parsed.totalCount === 'number' ? parsed.totalCount : parsed.data.companies.length,
  };
}
