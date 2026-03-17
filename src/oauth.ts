/**
 * OAuth credential management for LLM providers.
 * TypeScript port of llm_lib/oauth.py
 *
 * Loads credentials from Claude Code's ~/.claude/.credentials.json
 */

import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

// Claude Code stores credentials here
export const OAUTH_STORAGE_PATH = path.join(
  os.homedir(),
  '.claude',
  '.credentials.json',
);

export interface OAuthCredentials {
  accessToken: string; // Access token (sk-ant-oat...)
  refreshToken: string; // Refresh token (sk-ant-ort...)
  expiresAt: number; // Expiry timestamp (Unix milliseconds)
  scopes?: string[];
  subscriptionType?: string;
  rateLimitTier?: string;
}

/**
 * Load all OAuth credentials from storage.
 */
export function loadOAuthStorage(): Record<string, any> {
  if (!fs.existsSync(OAUTH_STORAGE_PATH)) {
    return {};
  }

  try {
    const data = fs.readFileSync(OAUTH_STORAGE_PATH, 'utf-8');
    return JSON.parse(data);
  } catch {
    return {};
  }
}

/**
 * Load OAuth credentials for a specific provider.
 *
 * For Anthropic, looks for 'claudeAiOauth' key in ~/.claude/.credentials.json
 */
export function loadOAuthCredentials(
  provider: string,
): OAuthCredentials | null {
  const storage = loadOAuthStorage();

  // Map provider to credential key
  const keyMap: Record<string, string> = {
    anthropic: 'claudeAiOauth',
  };

  const credsKey = keyMap[provider];
  if (!credsKey) {
    return null;
  }

  const creds = storage[credsKey];
  if (!creds) {
    return null;
  }

  return {
    accessToken: creds.accessToken ?? '',
    refreshToken: creds.refreshToken ?? '',
    expiresAt: creds.expiresAt ?? 0,
    scopes: creds.scopes ?? [],
    subscriptionType: creds.subscriptionType,
    rateLimitTier: creds.rateLimitTier,
  };
}

/**
 * Check if OAuth credentials exist for a provider.
 */
export function hasOAuthCredentials(provider: string): boolean {
  const creds = loadOAuthCredentials(provider);
  return creds !== null && !!creds.accessToken;
}

/**
 * Check if token is expired (with 5 minute buffer).
 */
export function isTokenExpired(credentials: OAuthCredentials): boolean {
  if (!credentials.expiresAt) {
    return true;
  }
  // expiresAt is in milliseconds, 5 minute buffer = 300000 ms
  return Date.now() > credentials.expiresAt - 300_000;
}

/**
 * Map model provider to OAuth provider.
 */
export function getOAuthProviderForModelProvider(
  modelProvider: string,
): string | null {
  const mapping: Record<string, string> = {
    anthropic: 'anthropic',
    'github-copilot': 'github-copilot',
    'google-gemini-cli': 'google-gemini-cli',
    'google-antigravity': 'google-antigravity',
  };
  return mapping[modelProvider] ?? null;
}

/**
 * Get OAuth API key for a provider with auto-refresh.
 *
 * Returns the access token if available and valid, null otherwise.
 */
export async function getOAuthApiKey(
  provider: string,
): Promise<string | null> {
  const credentials = loadOAuthCredentials(provider);
  if (!credentials) {
    return null;
  }

  if (isTokenExpired(credentials)) {
    // TODO: Implement token refresh
    // Token expired and can't refresh
    return null;
  }

  return credentials.accessToken;
}

/**
 * Synchronous version - gets OAuth token without refresh.
 *
 * Returns null if token is expired (caller should handle refresh or re-login).
 */
export function getOAuthApiKeySync(provider: string): string | null {
  const credentials = loadOAuthCredentials(provider);
  if (!credentials) {
    return null;
  }

  if (isTokenExpired(credentials)) {
    return null;
  }

  return credentials.accessToken;
}
