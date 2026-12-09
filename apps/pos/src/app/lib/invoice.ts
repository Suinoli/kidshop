import type { PosSale } from "@shopkid/schemas";
import { formatINRExact } from "@shopkid/state";

export function buildInvoiceText(sale: PosSale, shopName = "ShopKid"): string {
  const when = new Date(sale.createdAt);
  const date = Number.isNaN(when.getTime())
    ? sale.createdAt
    : when.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
  const lines = sale.lines
    .map(
      (line) =>
        `• ${line.productName} (${line.size}) ×${line.qty} — ${formatINRExact(line.lineTotal)}`,
    )
    .join("\n");
  const payments = (
    sale.payments.length
      ? sale.payments
      : [{ method: sale.paymentMethod, amount: sale.total }]
  )
    .map((payment) => `${payment.method} ${formatINRExact(payment.amount)}`)
    .join(", ");
  const discountLabel =
    sale.discountType === "percentage"
      ? `Discount (${sale.discountValue}%)`
      : "Discount";

  return [
    shopName,
    `Invoice ${sale.reference}`,
    date,
    `Customer: ${sale.customerName ?? "Walk-in"}`,
    "",
    lines,
    "",
    `Subtotal: ${formatINRExact(sale.subtotal)}`,
    `${discountLabel}: -${formatINRExact(sale.discount)}`,
    `Tax: ${formatINRExact(sale.tax)}`,
    `Total: ${formatINRExact(sale.total)}`,
    `Paid via: ${payments}`,
  ].join("\n");
}

export const whatsappUrl = (text: string) =>
  `https://wa.me/?text=${encodeURIComponent(text)}`;

export const emailUrl = (text: string, subject: string) =>
  `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;

export const smsUrl = (text: string) => `sms:?body=${encodeURIComponent(text)}`;
