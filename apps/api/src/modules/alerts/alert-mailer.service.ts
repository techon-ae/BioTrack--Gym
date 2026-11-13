import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createTransport, type Transporter } from "nodemailer";

export interface AlertEmail {
  to: string[];
  subject: string;
  text: string;
}

/** Sends alert emails over SMTP. Configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM. */
@Injectable()
export class AlertMailerService {
  private transporter: Transporter | null = null;

  constructor(private readonly config: ConfigService) {}

  private getTransporter(): Transporter {
    if (this.transporter) return this.transporter;
    const host = this.config.get<string>("SMTP_HOST");
    if (!host) {
      throw new Error("Email is not configured: set SMTP_HOST (and SMTP_FROM) on the API.");
    }
    const port = Number(this.config.get<string>("SMTP_PORT") ?? 587);
    const user = this.config.get<string>("SMTP_USER");
    const pass = this.config.get<string>("SMTP_PASS");
    this.transporter = createTransport({
      host,
      port,
      secure: port === 465,
      auth: user ? { user, pass } : undefined,
    });
    return this.transporter;
  }

  async send(email: AlertEmail): Promise<void> {
    const from = this.config.get<string>("SMTP_FROM");
    if (!from) throw new Error("Email is not configured: set SMTP_FROM on the API.");
    await this.getTransporter().sendMail({
      from,
      to: email.to,
      subject: email.subject,
      text: email.text,
    });
  }
}
