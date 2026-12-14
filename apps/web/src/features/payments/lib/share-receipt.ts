import { tr } from "@/i18n";
import type { PaymentRow } from "../services/payments.service";

/** A short receipt in words, for an email or a WhatsApp message. */
export function receiptText(p: PaymentRow, currency: string): string {
  const lines = [
    tr("Payment received: {amount}", { amount: `${currency} ${p.amount}` }),
    `${tr("Date")}: ${p.paidOn}`,
    `${tr("Method")}: ${p.method}`,
    p.invoiceNumber && `${tr("Invoice number")}: ${p.invoiceNumber}`,
    p.planName && `${tr("Plan")}: ${p.planName}`,
    tr("Thank you."),
  ];
  return lines.filter(Boolean).join("\n");
}

/**
 * Opens WhatsApp with the receipt typed in; the person presses send themselves. WhatsApp needs
 * the country code, so a number written without one opens the contact picker instead.
 */
export function shareByWhatsApp(p: PaymentRow, currency: string): void {
  const phone = (p.memberPhone ?? "").trim();
  const international = phone.startsWith("+") || phone.startsWith("00");
  const number = international ? phone.replace(/\D/g, "").replace(/^00/, "") : "";
  window.open(`https://wa.me/${number}?text=${encodeURIComponent(receiptText(p, currency))}`, "_blank", "noopener");
}

/** Opens the mail app with the receipt written; the person presses send themselves. */
export function shareByEmail(p: PaymentRow, currency: string): void {
  const subject = tr("Payment receipt {number}", { number: p.invoiceNumber ?? p.paidOn });
  window.location.href = `mailto:${encodeURIComponent(p.memberEmail ?? "")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(receiptText(p, currency))}`;
}
