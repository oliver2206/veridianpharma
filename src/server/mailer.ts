import nodemailer from 'nodemailer';
import { ApiError } from './auth';

function getTransporter() {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT);
  const user = process.env.SMTP_USER;
  const password = process.env.SMTP_PASSWORD;
  const from = process.env.SMTP_FROM;
  if (!host || !Number.isInteger(port) || port < 1 || !user || !password || !from) {
    throw new ApiError(503, 'Email delivery is not configured. Contact the application administrator.');
  }

  return {
    transporter: nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass: password },
    }),
    from,
  };
}

function createActionUrl(action: 'verify' | 'reset', token: string): string {
  const appUrl = process.env.APP_URL;
  if (!appUrl) {
    throw new ApiError(503, 'APP_URL is required to send account emails.');
  }
  let url: URL;
  try {
    url = new URL(appUrl);
  } catch {
    throw new ApiError(503, 'APP_URL must be a valid absolute URL to send account emails.');
  }
  const localHttpHost = url.protocol === 'http:' &&
    (url.hostname === 'localhost' || url.hostname === '127.0.0.1');
  if (url.protocol !== 'https:' && !localHttpHost) {
    throw new ApiError(503, 'APP_URL must use HTTPS to send account emails.');
  }
  url.hash = `${action}=${encodeURIComponent(token)}`;
  return url.toString();
}

export async function assertEmailDeliveryConfigured(): Promise<void> {
  getTransporter();
}

export async function sendVerificationEmail(email: string, token: string): Promise<void> {
  const { transporter, from } = getTransporter();
  const url = createActionUrl('verify', token);
  await transporter.sendMail({
    from,
    to: email,
    subject: 'Verify your Veridian Rx account',
    text: `Verify your email address to access Veridian Rx:\n\n${url}\n\nThis link expires in 24 hours.`,
  });
}

export async function sendPasswordResetEmail(email: string, token: string): Promise<void> {
  const { transporter, from } = getTransporter();
  const url = createActionUrl('reset', token);
  await transporter.sendMail({
    from,
    to: email,
    subject: 'Reset your Veridian Rx password',
    text: `Reset your Veridian Rx password:\n\n${url}\n\nThis link expires in 1 hour. If you did not request a reset, ignore this email.`,
  });
}
