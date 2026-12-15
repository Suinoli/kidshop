import type { PosSale } from "@shopkid/schemas";
import { formatINRExact } from "@shopkid/state";

export function buildInvoiceText(sale: PosSale, shopName = "ShopKid"): string {
  // Prefer the business date (supports back-dated invoices).
  const when = sale.saleDate
    ? new Date(`${sale.saleDate}T00:00:00`)
    : new Date(sale.createdAt);
  const date = Number.isNaN(when.getTime())
    ? (sale.saleDate ?? sale.createdAt)
    : sale.saleDate
      ? when.toLocaleDateString("en-IN", { dateStyle: "medium" })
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
  const tagLabel = sale.tagDiscounts.length
    ? `Tag offers (${sale.tagDiscounts.map((offer) => offer.tagName).join(", ")})`
    : "Tag offers";

  return [
    shopName,
    `Invoice ${sale.reference}`,
    date,
    `Customer: ${sale.customerName ?? "Walk-in"}`,
    "",
    lines,
    "",
    `Subtotal: ${formatINRExact(sale.subtotal)}`,
    ...(sale.tagDiscount > 0
      ? [`${tagLabel}: -${formatINRExact(sale.tagDiscount)}`]
      : []),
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
