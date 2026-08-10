import { createHash } from "node:crypto";

import type { Logger } from "pino";
import { z } from "zod";

import type { EmailProviderName } from "../repositories/email-delivery-repository.js";

export type EmailMessage = Readonly<{
  attachments?: readonly Readonly<{
    contentBase64: string;
    contentType: string;
    filename: string;
  }>[];
  html: string;
  idempotencyKey: string;
  subject: string;
  text: string;
  to: string;
}>;

export type EmailSendResult = Readonly<{ messageId: string }>;

export interface EmailProvider {
  readonly name: EmailProviderName;
  send(message: EmailMessage): Promise<EmailSendResult>;
}

function maskedRecipient(email: string): string {
  return createHash("sha256").update(email.toLowerCase()).digest("hex").slice(0, 12);
}

export class ConsoleEmailProvider implements EmailProvider {
  public readonly name = "console" as const;

  public constructor(private readonly logger: Logger) {}

  public async send(message: EmailMessage): Promise<EmailSendResult> {
    const messageId = `console-${createHash("sha256")
      .update(message.idempotencyKey)
      .digest("hex")
      .slice(0, 24)}`;

    this.logger.info(
      {
        emailDelivery: {
          idempotencyKey: message.idempotencyKey,
          messageId,
          recipientHash: maskedRecipient(message.to),
          subject: message.subject,
          attachments: message.attachments?.map((attachment) => ({
            contentType: attachment.contentType,
            filename: attachment.filename,
          })) ?? [],
        },
      },
      "Email delivery captured by console provider",
    );

    return { messageId };
  }
}

const resendResponseSchema = z.object({ id: z.string().min(1) }).passthrough();

type ResendEmailProviderOptions = Readonly<{
  apiKey: string;
  fetchImplementation?: typeof fetch;
  fromEmail: string;
}>;

export class ResendEmailProvider implements EmailProvider {
  public readonly name = "resend" as const;
  private readonly apiKey: string;
  private readonly fetchImplementation: typeof fetch;
  private readonly fromEmail: string;

  public constructor(options: ResendEmailProviderOptions) {
    this.apiKey = options.apiKey;
    this.fetchImplementation = options.fetchImplementation ?? fetch;
    this.fromEmail = options.fromEmail;
  }

  public async send(message: EmailMessage): Promise<EmailSendResult> {
    const response = await this.fetchImplementation("https://api.resend.com/emails", {
      body: JSON.stringify({
        ...(message.attachments === undefined ? {} : {
          attachments: message.attachments.map((attachment) => ({
            content: attachment.contentBase64,
            filename: attachment.filename,
          })),
        }),
        from: this.fromEmail,
        html: message.html,
        subject: message.subject,
        text: message.text,
        to: [message.to],
      }),
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": message.idempotencyKey,
      },
      method: "POST",
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      throw new Error(`Resend rejected email delivery with HTTP ${response.status}.`);
    }

    const payload: unknown = await response.json();
    const parsed = resendResponseSchema.safeParse(payload);

    if (!parsed.success) {
      throw new Error("Resend returned an invalid email delivery response.");
    }

    return { messageId: parsed.data.id };
  }
}
