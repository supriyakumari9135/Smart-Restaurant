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

  buildPublicQrUrl(rawToken: string, customBaseUrl?: string): string {
    const base = (customBaseUrl?.trim() || env.PUBLIC_QR_BASE_URL).replace(/\/+$/, '');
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
