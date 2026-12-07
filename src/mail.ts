import { Injectable } from '@nestjs/common';
import { Config } from './config';

interface MailPayload {
  to?: string;
  subject?: string;
  text?: string;
}

@Injectable()
export class ResendMailer {
  constructor(private readonly config: Config) {}

  async send(taskId: string, message: MailPayload): Promise<void> {
    if (!message.to || !message.subject || !message.text) {
      throw new Error('Invalid email task.');
    }

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.config.required('RESEND_API_KEY')}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `mail/${taskId}`,
      },
      body: JSON.stringify({
        from: this.config.required('RESEND_FROM'),
        to: [message.to],
        subject: message.subject,
        text: message.text,
      }),
      signal: AbortSignal.timeout(30000),
    });

    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`Resend request failed (HTTP ${response.status}).`);
    }

    const receipt = (await response.json()) as { id?: unknown } | null;
    if (typeof receipt?.id !== 'string' || !receipt.id) {
      throw new Error('Resend returned an invalid email receipt.');
    }
  }
}
