import * as client from 'openid-client';
import type { OidcConfig } from './config.js';
import type { Claims } from './allowlist.js';

export interface LoginParams {
  state: string;
  nonce: string;
  codeChallenge: string;
}

export interface OidcProvider {
  authorizationUrl(params: LoginParams): Promise<string>;
  exchange(
    callbackUrl: URL,
    checks: { state: string; nonce: string; codeVerifier: string }
  ): Promise<Claims>;
  endSessionUrl(): Promise<string | undefined>;
}

export function redirectUri(cfg: OidcConfig): string {
  return `${cfg.publicUrl}/auth/callback`;
}

export function createOpenIdProvider(cfg: OidcConfig): OidcProvider {
  let discovered: Promise<client.Configuration> | undefined;
  const getConfig = () => {
    if (!discovered) {
      discovered = client
        .discovery(new URL(cfg.issuerUrl), cfg.clientId, cfg.clientSecret, undefined, {
          execute: cfg.issuerUrl.startsWith('http:') ? [client.allowInsecureRequests] : [],
        })
        .catch((err) => {
          discovered = undefined; // retry next time
          throw err;
        });
    }
    return discovered;
  };

  return {
    async authorizationUrl(p) {
      const config = await getConfig();
      return client.buildAuthorizationUrl(config, {
        redirect_uri: redirectUri(cfg),
        scope: cfg.scopes,
        state: p.state,
        nonce: p.nonce,
        code_challenge: p.codeChallenge,
        code_challenge_method: 'S256',
      }).href;
    },
    async exchange(callbackUrl, checks) {
      const config = await getConfig();
      const tokens = await client.authorizationCodeGrant(config, callbackUrl, {
        pkceCodeVerifier: checks.codeVerifier,
        expectedState: checks.state,
        expectedNonce: checks.nonce,
        idTokenExpected: true,
      });
      const claims = tokens.claims();
      if (!claims) throw new Error('No ID token claims returned');
      return claims as Claims;
    },
    async endSessionUrl() {
      const config = await getConfig();
      if (!config.serverMetadata().end_session_endpoint) return undefined;
      return client.buildEndSessionUrl(config, {
        post_logout_redirect_uri: `${cfg.publicUrl}/auth/logged-out`,
        client_id: cfg.clientId,
      }).href;
    },
  };
}

export { client };
export const randomPKCECodeVerifier = client.randomPKCECodeVerifier;
export const calculatePKCECodeChallenge = client.calculatePKCECodeChallenge;
export const randomState = client.randomState;
export const randomNonce = client.randomNonce;
