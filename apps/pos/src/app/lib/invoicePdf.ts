import { jsPDF } from "jspdf";
import { resolveMediaUrl } from "@shopkid/api";
import type { PosSale } from "@shopkid/schemas";
import { formatINRExact } from "@shopkid/state";

export interface InvoiceShopProfile {
  name: string;
  address?: string;
  gstin?: string;
  logoUrl?: string | null;
}

type ImageFormat = "PNG" | "JPEG";

interface LoadedImage {
  dataUrl: string;
  format: ImageFormat;
}

function formatSaleDate(sale: PosSale): string {
  if (sale.saleDate) {
    return new Date(`${sale.saleDate}T00:00:00`).toLocaleDateString("en-IN", {
      dateStyle: "medium",
    });
  }
  return new Date(sale.createdAt).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

async function loadImage(url: string): Promise<LoadedImage | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const blob = await response.blob();
    if (blob.type === "image/png") {
      return { dataUrl: await blobToDataUrl(blob), format: "PNG" };
    }
    if (blob.type === "image/jpeg" || blob.type === "image/jpg") {
      return { dataUrl: await blobToDataUrl(blob), format: "JPEG" };
    }
    // jsPDF does not embed WebP/GIF directly; rasterise to PNG via canvas.
    const png = await rasteriseToPng(blob);
    return png ? { dataUrl: png, format: "PNG" } : null;
  } catch {
    return null;
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function rasteriseToPng(blob: Blob): Promise<string | null> {
  try {
    const objectUrl = URL.createObjectURL(blob);
    try {
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("image load failed"));
        img.src = objectUrl;
      });
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth || image.width;
      canvas.height = image.naturalHeight || image.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.drawImage(image, 0, 0);
      return canvas.toDataURL("image/png");
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return null;
  }
}

function taxLabelFor(sale: PosSale): string {
  const rates = Array.from(
    new Set((sale.lines ?? []).map((line) => Number(line.taxPercent) || 0)),
  );
  if (rates.length === 1 && rates[0] > 0) {
    return `GST (${rates[0]}%)`;
  }
  return "GST";
}

export async function buildInvoicePdf(
  sale: PosSale,
  shop: InvoiceShopProfile | null | undefined,
): Promise<jsPDF> {
  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 14;
  const right = pageWidth - margin;

  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const shopName = shop?.name?.trim() || "ShopKid";

  // ---- Brand header -------------------------------------------------------
  let y = margin;
  const logoUrl = resolveMediaUrl(shop?.logoUrl);
  const logo = logoUrl ? await loadImage(logoUrl) : null;
  if (logo) {
    doc.addImage(logo.dataUrl, logo.format, margin, y, 20, 20);
  }

  const brandX = logo ? margin + 24 : margin;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(31, 36, 48);
  doc.text(shopName, brandX, y + 6);

  let brandY = y + 12;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(110, 118, 135);
  const address = (shop?.address ?? "").trim();
  if (address) {
    const addressLines = doc
      .splitTextToSize(address, logo ? 96 : 118)
      .slice(0, 4);
    doc.text(addressLines, brandX, brandY);
    brandY += addressLines.length * 4;
  }
  const gstin = (shop?.gstin ?? "").trim();
  if (gstin) {
    doc.setFont("helvetica", "bold");
    doc.setTextColor(58, 65, 82);
    doc.text(`GSTIN: ${gstin}`, brandX, brandY);
    brandY += 5;
  }

  // Invoice meta (right aligned)
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(31, 36, 48);
  doc.text(`Invoice ${sale.reference}`, right, y + 6, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(110, 118, 135);
  doc.text(formatSaleDate(sale), right, y + 12, { align: "right" });

  y = Math.max(y + 24, brandY + 2);
  doc.setDrawColor(31, 36, 48);
  doc.setLineWidth(0.6);
  doc.line(margin, y, right, y);
  y += 7;

  // ---- Parties ------------------------------------------------------------
  const customerName = sale.customerName ?? "Walk-in customer";
  doc.setFontSize(8);
  doc.setTextColor(110, 118, 135);
  doc.text("BILLED TO", margin, y);
  doc.text("PAYMENT", right, y, { align: "right" });
  doc.setFontSize(10);
  doc.setTextColor(31, 36, 48);
  doc.setFont("helvetica", "bold");
  doc.text(customerName, margin, y + 5);
  doc.text(sale.paymentMethod, right, y + 5, { align: "right" });
  doc.setFont("helvetica", "normal");
  y += 13;

  // ---- Line items ---------------------------------------------------------
  const colItem = margin;
  const colQty = 118;
  const colPrice = 146;
  const colDisc = 170;
  const colAmount = right;

  const drawTableHeader = () => {
    doc.setFontSize(8);
    doc.setTextColor(110, 118, 135);
    doc.setFont("helvetica", "bold");
    doc.text("ITEM", colItem, y);
    doc.text("QTY", colQty, y, { align: "right" });
    doc.text("PRICE", colPrice, y, { align: "right" });
    doc.text("DISC.", colDisc, y, { align: "right" });
    doc.text("AMOUNT", colAmount, y, { align: "right" });
    doc.setDrawColor(210, 214, 222);
    doc.setLineWidth(0.3);
    doc.line(margin, y + 2, right, y + 2);
    y += 7;
  };

  drawTableHeader();

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - margin - 10) {
      doc.addPage();
      y = margin + 6;
      drawTableHeader();
    }
  };

  doc.setFont("helvetica", "normal");
  for (const line of sale.lines) {
    const itemText = `${line.productName} · ${line.size}`;
    const itemLines = doc.splitTextToSize(itemText, 82);
    const rowHeight = Math.max(6, itemLines.length * 4 + 2);
    ensureSpace(rowHeight);
    doc.setFontSize(9.5);
    doc.setTextColor(31, 36, 48);
    doc.text(itemLines, colItem, y);
    doc.text(String(line.qty), colQty, y, { align: "right" });
    doc.text(formatINRExact(line.unitPrice), colPrice, y, { align: "right" });
    doc.text(
      line.discount > 0 ? `- ${formatINRExact(line.discount)}` : "-",
      colDisc,
      y,
      { align: "right" },
    );
    doc.setFont("helvetica", "bold");
    doc.text(formatINRExact(line.lineTotal), colAmount, y, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setDrawColor(231, 229, 224);
    doc.setLineWidth(0.2);
    doc.line(margin, y + 2.5, right, y + 2.5);
    y += rowHeight + 1;
  }

  // ---- Totals -------------------------------------------------------------
  const gross = sale.lines.reduce(
    (sum, line) => sum + line.unitPrice * line.qty,
    0,
  );
  const lineDiscount = sale.lines.reduce((sum, line) => sum + line.discount, 0);
  const discountLabel =
    sale.discountType === "percentage"
      ? `Discount (${sale.discountValue}%)`
      : "Discount";

  const totals: [string, string, boolean?][] = [
    ["Gross", formatINRExact(gross)],
    ...(lineDiscount > 0
      ? ([["Item discounts", `- ${formatINRExact(lineDiscount)}`]] as [
          string,
          string,
        ][])
      : []),
    ["Subtotal", formatINRExact(sale.subtotal)],
    ...(sale.tagDiscount > 0
      ? ([
          [
            sale.tagDiscounts.length
              ? `Tag offers (${sale.tagDiscounts.map((o) => o.tagName).join(", ")})`
              : "Tag offers",
            `- ${formatINRExact(sale.tagDiscount)}`,
          ],
        ] as [string, string][])
      : []),
    ...(sale.discount > 0
      ? ([
          [discountLabel, `- ${formatINRExact(sale.discount)}`],
        ] as [string, string][])
      : []),
    [taxLabelFor(sale), formatINRExact(sale.tax)],
    ["Total", formatINRExact(sale.total), true],
  ];

  ensureSpace(totals.length * 5 + 6);
  const totalsLabelX = 128;
  for (const [label, value, isTotal] of totals) {
    if (isTotal) {
      doc.setDrawColor(31, 36, 48);
      doc.setLineWidth(0.5);
      doc.line(totalsLabelX - 2, y - 3, right, y - 3);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
    } else {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.5);
    }
    doc.setTextColor(31, 36, 48);
    doc.text(label, totalsLabelX, y);
    doc.text(value, colAmount, y, { align: "right" });
    y += isTotal ? 7 : 4.8;
  }

  // ---- Payments & footer --------------------------------------------------
  ensureSpace(18);
  y += 4;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(110, 118, 135);
  const payments = (
    sale.payments.length
      ? sale.payments
      : [{ method: sale.paymentMethod, amount: sale.total }]
  )
    .map((payment) => `${payment.method} ${formatINRExact(payment.amount)}`)
    .join(", ");
  doc.text(`Paid via: ${payments}`, margin, y);
  y += 6;
  doc.text(`Thank you for shopping with ${shopName}.`, pageWidth / 2, y, {
    align: "center",
  });

  if (gstin) {
    doc.setFontSize(8);
    doc.text(`GSTIN: ${gstin}`, margin, pageHeight - margin);
  }

  return doc;
}

export async function downloadInvoicePdf(
  sale: PosSale,
  shop: InvoiceShopProfile | null | undefined,
): Promise<void> {
  const doc = await buildInvoicePdf(sale, shop);
  doc.save(`Invoice-${sale.reference}.pdf`);
}

export async function shareInvoicePdf(
  sale: PosSale,
  shop: InvoiceShopProfile | null | undefined,
): Promise<"shared" | "downloaded"> {
  const doc = await buildInvoicePdf(sale, shop);
  const filename = `Invoice-${sale.reference}.pdf`;
  const blob = doc.output("blob");
  const file = new File([blob], filename, { type: "application/pdf" });

  const nav = navigator as Navigator & {
    canShare?: (data: ShareData) => boolean;
    share?: (data: ShareData) => Promise<void>;
  };
  if (nav.canShare && nav.share && nav.canShare({ files: [file] })) {
    try {
      await nav.share({
        files: [file],
        title: `Invoice ${sale.reference}`,
        text: `Invoice ${sale.reference} from ${shop?.name ?? "ShopKid"}`,
      });
      return "shared";
    } catch (error) {
      if ((error as Error).name === "AbortError") return "shared";
      // Fall through to download when the native share fails.
    }
  }
  await downloadInvoicePdf(sale, shop);
  return "downloaded";
}
