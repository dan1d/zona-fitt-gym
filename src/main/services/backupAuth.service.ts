import http from 'node:http';
import { URL } from 'node:url';
import { google } from 'googleapis';
import type { OAuth2Client } from 'google-auth-library';
import type { BackupTokenStore } from '../auth/backupTokenStore';

const SCOPES = ['https://www.googleapis.com/auth/drive.file'];
const LOOPBACK_PORT = 43821;
const REDIRECT_URI = `http://localhost:${LOOPBACK_PORT}/callback`;

export interface BackupAuthDeps {
  clientId: string;
  clientSecret: string;
  tokenStore: BackupTokenStore;
}

export function createOAuth2Client(clientId: string, clientSecret: string): OAuth2Client {
  return new google.auth.OAuth2(clientId, clientSecret, REDIRECT_URI);
}

export function getAuthUrl(client: OAuth2Client): string {
  return client.generateAuthUrl({
    access_type: 'offline',
    scope: SCOPES,
    prompt: 'consent',
  });
}

export async function exchangeCodeForTokens(
  client: OAuth2Client,
  code: string,
  tokenStore: BackupTokenStore,
): Promise<string | null> {
  const { tokens } = await client.getToken(code);
  client.setCredentials(tokens);

  tokenStore.setTokens({
    accessToken: tokens.access_token ?? null,
    refreshToken: tokens.refresh_token ?? null,
    expiryDate: tokens.expiry_date ?? null,
  });

  const oauth2 = google.oauth2({ version: 'v2', auth: client });
  const { data } = await oauth2.userinfo.get();
  const email = data.email ?? null;
  tokenStore.setTokens({ email });

  return email;
}

export function restoreClient(
  clientId: string,
  clientSecret: string,
  tokenStore: BackupTokenStore,
): OAuth2Client | null {
  const tokens = tokenStore.getTokens();
  if (!tokens.refreshToken) return null;

  const client = createOAuth2Client(clientId, clientSecret);
  client.setCredentials({
    access_token: tokens.accessToken,
    refresh_token: tokens.refreshToken,
    expiry_date: tokens.expiryDate,
  });

  client.on('tokens', (newTokens) => {
    tokenStore.setTokens({
      accessToken: newTokens.access_token ?? undefined,
      expiryDate: newTokens.expiry_date ?? undefined,
      refreshToken: newTokens.refresh_token ?? tokens.refreshToken,
    });
  });

  return client;
}

export function startLoopbackServer(): Promise<string> {
  return new Promise((resolve, reject) => {
    let resolved = false;

    const server = http.createServer((req, res) => {
      res.on('error', () => {
        /* ignore EPIPE — browser may close before we finish writing */
      });

      const url = new URL(req.url ?? '/', `http://localhost:${LOOPBACK_PORT}`);
      const code = url.searchParams.get('code');

      if (code) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(
          '<html><body><h2>Zona Fitt Backup conectado. Podés cerrar esta ventana.</h2></body></html>',
        );
        server.close();
        if (!resolved) {
          resolved = true;
          resolve(code);
        }
      } else {
        const error = url.searchParams.get('error') ?? 'No authorization code received';
        res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<html><body><h2>Error: ${error}</h2></body></html>`);
        server.close();
        if (!resolved) {
          resolved = true;
          reject(new Error(error));
        }
      }
    });

    server.on('error', (err) => {
      if (!resolved) {
        resolved = true;
        reject(err);
      }
    });
    server.listen(LOOPBACK_PORT, '127.0.0.1');
  });
}

export function disconnect(tokenStore: BackupTokenStore): void {
  tokenStore.clear();
}
