import QRCode from 'qrcode';
import { env } from '../config/env';
import {
  decryptValue,
  encryptValue,
  generateUrlSafeQrToken,
  hashToken,
} from '../utils/crypto';

export interface GeneratedQrCredentials {
  rawToken: string;
  tokenHash: string;
  tokenCiphertext: string;
}

function isLocalhostUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  } catch {
    return /localhost|127\.0\.0\.1/i.test(url);
  }
}

export const qrService = {
  issueQrCredentials(): GeneratedQrCredentials {
    const rawToken = generateUrlSafeQrToken(24);
    return {
      rawToken,
      tokenHash: hashToken(rawToken),
      tokenCiphertext: encryptValue(rawToken),
    };
  },

  decryptStoredToken(ciphertext: string): string {
    return decryptValue(ciphertext);
  },

  buildPublicQrUrl(
    rawToken: string,
    customBaseUrl?: string,
    requestOrigin?: string
  ): string {
    const trimmedCustom = customBaseUrl?.trim();
    const trimmedOrigin = requestOrigin?.trim();
    const hasNonLocalOrigin = Boolean(trimmedOrigin && !isLocalhostUrl(trimmedOrigin));
    const fallbackBase =
      (env.IS_PRODUCTION || hasNonLocalOrigin) && isLocalhostUrl(env.PUBLIC_QR_BASE_URL)
        ? 'https://www.restroonly.co.in'
        : env.PUBLIC_QR_BASE_URL;
    const effectiveBase =
      trimmedCustom && !(isLocalhostUrl(trimmedCustom) && !isLocalhostUrl(fallbackBase))
        ? trimmedCustom
        : fallbackBase;
    const base = effectiveBase.replace(/\/+$/, '');
    return `${base}/qr/${encodeURIComponent(rawToken)}`;
  },

  async renderPngDataUrl(targetUrl: string, darkColor = '#111827'): Promise<string> {
    return QRCode.toDataURL(targetUrl, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 480,
      color: {
        dark: darkColor,
        light: '#FFFFFF',
      },
    });
  },

  async renderPngBuffer(targetUrl: string, darkColor = '#111827'): Promise<Buffer> {
    return QRCode.toBuffer(targetUrl, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 600,
      color: {
        dark: darkColor,
        light: '#FFFFFF',
      },
    });
  },

  async renderSvgString(targetUrl: string, darkColor = '#111827'): Promise<string> {
    return QRCode.toString(targetUrl, {
      type: 'svg',
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 480,
      color: {
        dark: darkColor,
        light: '#FFFFFF',
      },
    });
  },
};
