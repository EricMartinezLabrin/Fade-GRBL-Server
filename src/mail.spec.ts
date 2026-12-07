import { Config } from './config';
import { ResendMailer } from './mail';

describe('ResendMailer', () => {
  const config = new Config();
  const message = {
    to: 'user@example.test',
    subject: 'Verifica tu cuenta FadeGRBL',
    text: 'Código para verificar correo: test-token',
  };
  const mail = new ResendMailer(config);
  let request: jest.SpiedFunction<typeof fetch>;

  beforeEach(() => {
    jest.replaceProperty(config, 'env', {
      RESEND_API_KEY: 're_test_fake',
      RESEND_FROM: 'FadeGRBL <dev@example.test>',
    });
    request = jest.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('submits queued content with the same idempotency key on retry', async () => {
    request.mockResolvedValue(
      new Response(JSON.stringify({ id: 'email-test' }), { status: 200 }),
    );

    await mail.send('task-test', message);
    request.mockResolvedValue(
      new Response(JSON.stringify({ id: 'email-test' }), { status: 200 }),
    );
    await mail.send('task-test', message);

    const expected = {
      method: 'POST',
      headers: {
        Authorization: 'Bearer re_test_fake',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'mail/task-test',
      },
      body: JSON.stringify({
        from: config.env.RESEND_FROM,
        to: [message.to],
        subject: message.subject,
        text: message.text,
      }),
      signal: expect.any(AbortSignal) as AbortSignal,
    };
    expect(request).toHaveBeenCalledTimes(2);
    expect(request).toHaveBeenNthCalledWith(
      1,
      'https://api.resend.com/emails',
      expected,
    );
    expect(request).toHaveBeenNthCalledWith(
      2,
      'https://api.resend.com/emails',
      expected,
    );
  });

  it('rejects provider failures so the queue can retry without exposing the response', async () => {
    request.mockResolvedValue(
      new Response('sensitive provider response', { status: 429 }),
    );

    await expect(mail.send('task-test', message)).rejects.toThrow(
      'Resend request failed (HTTP 429).',
    );
  });

  it('propagates network failures for retry', async () => {
    request.mockRejectedValue(new Error('Network unavailable.'));

    await expect(mail.send('task-test', message)).rejects.toThrow(
      'Network unavailable.',
    );
  });

  it('rejects a success response without an email receipt', async () => {
    request.mockResolvedValue(new Response('{}', { status: 200 }));

    await expect(mail.send('task-test', message)).rejects.toThrow(
      'Resend returned an invalid email receipt.',
    );
  });

  it('rejects incomplete queued messages before calling Resend', async () => {
    await expect(mail.send('task-test', { to: message.to })).rejects.toThrow(
      'Invalid email task.',
    );
    expect(request).not.toHaveBeenCalled();
  });
});
