import nodemailer from 'nodemailer';
import { env } from '../config/env';
import { HTTP_STATUS } from '../constants/httpStatus';
import { AppError } from '../utils/AppError';
import { logger } from '../utils/logger';

export interface EmailPreviewRecord {
  to: string;
  subject: string;
  template: string;
  actionUrl?: string;
  createdAt: string;
}

export interface EmailSendResult {
  delivered: boolean;
  mode: 'smtp' | 'preview';
  preview?: EmailPreviewRecord;
}

const recentDevPreviews: EmailPreviewRecord[] = [];

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildEmailLayout(params: {
  heading: string;
  greeting: string;
  bodyHtml: string;
  ctaLabel?: string;
  ctaUrl?: string;
  footerNote?: string;
}): string {
  const ctaBlock =
    params.ctaLabel && params.ctaUrl
      ? `<p style="margin:24px 0;"><a href="${escapeHtml(
          params.ctaUrl
        )}" style="display:inline-block;background:#2563EB;color:#FFFFFF;font-weight:600;text-decoration:none;padding:12px 24px;border-radius:10px;font-size:14px;">${escapeHtml(
          params.ctaLabel
        )}</a></p>`
      : '';

  return `<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#F8FAFC;font-family:Inter,Arial,sans-serif;color:#111827;">
    <table width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E5E7EB;border-radius:16px;padding:32px;">
      <tr>
        <td>
          <div style="font-size:13px;font-weight:700;color:#2563EB;letter-spacing:0.04em;text-transform:uppercase;">Smart Restaurant OS</div>
          <h1 style="margin:12px 0 8px;font-size:22px;color:#111827;">${escapeHtml(params.heading)}</h1>
          <p style="margin:0 0 16px;font-size:15px;color:#374151;">${escapeHtml(params.greeting)}</p>
          <div style="font-size:14px;line-height:1.6;color:#4B5563;">${params.bodyHtml}</div>
          ${ctaBlock}
          <hr style="border:none;border-top:1px solid #E5E7EB;margin:24px 0;" />
          <p style="margin:0;font-size:12px;color:#64748B;">${escapeHtml(
            params.footerNote ??
              'If you did not request this email, you can safely ignore it.'
          )}</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

async function dispatchEmail(params: {
  to: string;
  subject: string;
  template: string;
  html: string;
  actionUrl?: string;
}): Promise<EmailSendResult> {
  if (env.EMAIL.PROVIDER === 'disabled') {
    throw new AppError(
      'Email provider is disabled and cannot confirm delivery',
      HTTP_STATUS.SERVICE_UNAVAILABLE,
      'EMAIL_DELIVERY_UNAVAILABLE'
    );
  }

  if (env.EMAIL.PROVIDER === 'smtp') {
    if (!env.EMAIL.API_KEY) {
      throw new AppError(
        'SMTP email provider credentials are missing',
        HTTP_STATUS.SERVICE_UNAVAILABLE,
        'EMAIL_PROVIDER_MISCONFIGURED'
      );
    }

    const transporter = nodemailer.createTransport({
      // Supports SMTP URL in EMAIL_API_KEY (e.g., smtp://user:pass@smtp.host:587)
      url: env.EMAIL.API_KEY,
    });

    const info = await transporter.sendMail({
      from: env.EMAIL.FROM,
      to: params.to,
      subject: params.subject,
      html: params.html,
    });

    if (!info.accepted || info.accepted.length === 0) {
      throw new AppError(
        'Email provider did not confirm message acceptance',
        HTTP_STATUS.SERVICE_UNAVAILABLE,
        'EMAIL_DELIVERY_FAILED'
      );
    }

    logger.info('Transactional email delivered via SMTP', {
      template: params.template,
      to: params.to,
    });

    return { delivered: true, mode: 'smtp' };
  }

  // Development/test preview mode only — never expose actionUrl/tokens in production API payloads
  if (env.IS_PRODUCTION) {
    throw new AppError(
      'Email provider must be configured in production',
      HTTP_STATUS.SERVICE_UNAVAILABLE,
      'EMAIL_PROVIDER_REQUIRED'
    );
  }

  const preview: EmailPreviewRecord = {
    to: params.to,
    subject: params.subject,
    template: params.template,
    actionUrl: params.actionUrl,
    createdAt: new Date().toISOString(),
  };

  recentDevPreviews.unshift(preview);
  if (recentDevPreviews.length > 25) {
    recentDevPreviews.pop();
  }

  logger.info('Email rendered in dev preview mode (not sent to external inbox)', {
    template: params.template,
    to: params.to,
    subject: params.subject,
  });

  return {
    delivered: true,
    mode: 'preview',
    preview,
  };
}

export const emailService = {
  getRecentDevPreviews(): EmailPreviewRecord[] {
    if (env.IS_PRODUCTION) {
      return [];
    }
    return [...recentDevPreviews];
  },

  clearDevPreviews(): void {
    recentDevPreviews.length = 0;
  },

  async sendWelcomeEmail(params: { to: string; name: string }): Promise<EmailSendResult> {
    const html = buildEmailLayout({
      heading: 'Welcome to Smart Restaurant OS',
      greeting: `Hi ${params.name},`,
      bodyHtml:
        '<p>Your restaurant workspace account has been verified. Complete your restaurant onboarding to launch QR dining, kitchen display, and team collaboration.</p>',
    });

    return dispatchEmail({
      to: params.to,
      subject: 'Welcome to Smart Restaurant OS',
      template: 'welcome',
      html,
    });
  },

  async sendEmailVerification(params: {
    to: string;
    name: string;
    rawToken: string;
  }): Promise<EmailSendResult> {
    const verifyUrl = `${env.EMAIL.VERIFICATION_URL}?token=${encodeURIComponent(params.rawToken)}`;
    const html = buildEmailLayout({
      heading: 'Verify your email address',
      greeting: `Hi ${params.name},`,
      bodyHtml:
        '<p>Please confirm your email address to activate your Smart Restaurant OS owner account and begin restaurant onboarding.</p><p>This verification link expires in 24 hours.</p>',
      ctaLabel: 'Verify Email Address',
      ctaUrl: verifyUrl,
    });

    return dispatchEmail({
      to: params.to,
      subject: 'Verify your Smart Restaurant OS email',
      template: 'email-verification',
      html,
      actionUrl: verifyUrl,
    });
  },

  async sendPasswordReset(params: {
    to: string;
    name: string;
    rawToken: string;
  }): Promise<EmailSendResult> {
    const resetUrl = `${env.EMAIL.PASSWORD_RESET_URL}?token=${encodeURIComponent(params.rawToken)}`;
    const html = buildEmailLayout({
      heading: 'Reset your password',
      greeting: `Hi ${params.name},`,
      bodyHtml:
        '<p>We received a request to reset your Smart Restaurant OS password. Click below to choose a new password. This link expires in 1 hour.</p>',
      ctaLabel: 'Reset Password',
      ctaUrl: resetUrl,
    });

    return dispatchEmail({
      to: params.to,
      subject: 'Reset your Smart Restaurant OS password',
      template: 'password-reset',
      html,
      actionUrl: resetUrl,
    });
  },

  async sendStaffInvitation(params: {
    to: string;
    staffName?: string;
    restaurantName: string;
    role: string;
    inviterName: string;
    rawToken: string;
    message?: string;
  }): Promise<EmailSendResult> {
    const acceptUrl = `${env.EMAIL.INVITATION_ACCEPT_URL}?token=${encodeURIComponent(
      params.rawToken
    )}`;
    const safeMessage = params.message
      ? `<p style="background:#F8FAFC;border:1px solid #E5E7EB;padding:12px;border-radius:8px;">"${escapeHtml(
          params.message
        )}"</p>`
      : '';

    const html = buildEmailLayout({
      heading: `You're invited to ${params.restaurantName}`,
      greeting: `Hi ${params.staffName || 'there'},`,
      bodyHtml: `<p><strong>${escapeHtml(params.inviterName)}</strong> invited you to join <strong>${escapeHtml(
        params.restaurantName
      )}</strong> as <strong>${escapeHtml(params.role)}</strong>.</p>${safeMessage}<p>This invitation expires in 7 days.</p>`,
      ctaLabel: 'Accept Invitation',
      ctaUrl: acceptUrl,
    });

    return dispatchEmail({
      to: params.to,
      subject: `Invitation to join ${params.restaurantName} on Smart Restaurant OS`,
      template: 'staff-invitation',
      html,
      actionUrl: acceptUrl,
    });
  },

  async sendInvitationAcceptedNotification(params: {
    to: string;
    ownerName: string;
    staffName: string;
    restaurantName: string;
    role: string;
  }): Promise<EmailSendResult> {
    const html = buildEmailLayout({
      heading: 'Team member joined your restaurant',
      greeting: `Hi ${params.ownerName},`,
      bodyHtml: `<p><strong>${escapeHtml(params.staffName)}</strong> has accepted the invitation and joined <strong>${escapeHtml(
        params.restaurantName
      )}</strong> as <strong>${escapeHtml(params.role)}</strong>.</p>`,
    });

    return dispatchEmail({
      to: params.to,
      subject: `${params.staffName} joined ${params.restaurantName}`,
      template: 'invitation-accepted',
      html,
    });
  },

  async sendAccountStatusNotification(params: {
    to: string;
    name: string;
    subject: string;
    statusMessage: string;
  }): Promise<EmailSendResult> {
    const html = buildEmailLayout({
      heading: params.subject,
      greeting: `Hi ${params.name},`,
      bodyHtml: `<p>${escapeHtml(params.statusMessage)}</p>`,
    });

    return dispatchEmail({
      to: params.to,
      subject: params.subject,
      template: 'account-status',
      html,
    });
  },
};
