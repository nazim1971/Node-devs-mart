import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

export interface OrderConfirmationMailParams {
  to: string;
  customerName: string;
  orderNumber: number;
  orderTotal: number;
  currency: string;
  paidAt: string;
}

/**
 * Thin wrapper around nodemailer.
 *
 * In production, point MAIL_HOST at SES, SendGrid SMTP, Postmark, etc.
 * For local development, Mailtrap (MAIL_HOST=sandbox.smtp.mailtrap.io) works
 * with zero configuration — emails are captured in the Mailtrap inbox.
 */
@Injectable()
export class MailService {
  private readonly transporter: Transporter;
  private readonly from: string;
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly config: ConfigService) {
    this.from = config.get<string>('MAIL_FROM', '"Mart Platform" <noreply@mart.dev>');

    this.transporter = nodemailer.createTransport({
      host: config.get<string>('MAIL_HOST', 'localhost'),
      port: config.get<number>('MAIL_PORT', 587),
      secure: false, // STARTTLS
      auth:
        config.get<string>('MAIL_USER') && config.get<string>('MAIL_PASSWORD')
          ? {
              user: config.get<string>('MAIL_USER')!,
              pass: config.get<string>('MAIL_PASSWORD')!,
            }
          : undefined,
      // Fail fast — don't queue indefinitely in case SMTP is down
      connectionTimeout: 10_000,
      socketTimeout: 15_000,
    });
  }

  async sendOrderConfirmation(params: OrderConfirmationMailParams): Promise<void> {
    const formattedTotal = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: params.currency,
    }).format(params.orderTotal);

    const html = buildOrderConfirmationHtml({
      ...params,
      formattedTotal,
    });

    try {
      const info = await this.transporter.sendMail({
        from: this.from,
        to: params.to,
        subject: `Order #${params.orderNumber} confirmed — ${formattedTotal}`,
        html,
      });
      this.logger.log(`Order confirmation sent to ${params.to} (messageId: ${info.messageId})`);
    } catch (err) {
      // Log but don't rethrow — a failed email must not undo the payment
      this.logger.error(
        `Failed to send order confirmation to ${params.to}: ${(err as Error).message}`,
        (err as Error).stack,
      );
    }
  }
}

// ── HTML email template ───────────────────────────────────────────────────────

function buildOrderConfirmationHtml(params: {
  customerName: string;
  orderNumber: number;
  formattedTotal: string;
  paidAt: string;
}): string {
  const date = new Date(params.paidAt).toLocaleString('en-US', {
    dateStyle: 'long',
    timeStyle: 'short',
  });

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Order Confirmed</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
           background: #f5f5f5; margin: 0; padding: 40px 0; }
    .container { max-width: 600px; margin: 0 auto; background: #fff;
                 border-radius: 8px; overflow: hidden; }
    .header { background: #1a1a1a; padding: 32px; text-align: center; }
    .header h1 { color: #fff; margin: 0; font-size: 24px; }
    .body { padding: 40px 32px; }
    .body p { color: #444; line-height: 1.6; margin: 0 0 16px; }
    .order-box { background: #f9f9f9; border: 1px solid #e5e5e5;
                 border-radius: 6px; padding: 24px; margin: 24px 0; }
    .order-box .label { font-size: 12px; color: #888; text-transform: uppercase;
                        letter-spacing: 0.05em; margin-bottom: 4px; }
    .order-box .value { font-size: 20px; font-weight: 700; color: #111; }
    .footer { background: #f9f9f9; padding: 24px 32px; text-align: center;
              color: #888; font-size: 13px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>Order Confirmed ✓</h1>
    </div>
    <div class="body">
      <p>Hi ${escapeHtml(params.customerName)},</p>
      <p>Your payment was successful and your order is being processed. 
         You'll receive a shipping notification once your order is on its way.</p>
      <div class="order-box">
        <div class="label">Order Number</div>
        <div class="value">#${params.orderNumber}</div>
        <br/>
        <div class="label">Amount Charged</div>
        <div class="value">${escapeHtml(params.formattedTotal)}</div>
        <br/>
        <div class="label">Date</div>
        <div class="value" style="font-size:16px">${escapeHtml(date)}</div>
      </div>
      <p>Thank you for your purchase!</p>
    </div>
    <div class="footer">
      If you have any questions, reply to this email or contact our support team.
    </div>
  </div>
</body>
</html>`;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
