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
  ): Promise<{ claims: Claims; idToken?: string }>;
  /** Where to end the provider's session, or undefined if it has no such endpoint. */
  endSessionUrl(idToken?: string): Promise<string | undefined>;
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
      return { claims: claims as Claims, idToken: tokens.id_token };
    },
    async endSessionUrl(idToken) {
      const config = await getConfig();
      if (!config.serverMetadata().end_session_endpoint) return undefined;
      // Authentik 2026.5+ rejects post_logout_redirect_uri without id_token_hint, so without
      // a token, leave the user on the provider's own logout page instead of an error.
      return client.buildEndSessionUrl(config, {
        client_id: cfg.clientId,
        ...(idToken && {
          id_token_hint: idToken,
          post_logout_redirect_uri: `${cfg.publicUrl}/auth/logged-out`,
        }),
      }).href;
    },
  };
}

export { client };
export const randomPKCECodeVerifier = client.randomPKCECodeVerifier;
export const calculatePKCECodeChallenge = client.calculatePKCECodeChallenge;
export const randomState = client.randomState;
export const randomNonce = client.randomNonce;
