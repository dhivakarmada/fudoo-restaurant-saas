import QRCode from "qrcode";
import { CUSTOMER_URL } from "./config";

export interface QrTable { number: string; qrToken: string }
/** One A5 page per table: the table number and its QR code, nothing else. */
export async function tableQrPdf(tables: QrTable[], filename: string) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "mm", format: "a5", orientation: "portrait" }), W = pdf.internal.pageSize.getWidth();
  for (let i = 0; i < tables.length; i++) {
    const t = tables[i]!; if (i > 0) pdf.addPage();
    const png = await QRCode.toDataURL(`${CUSTOMER_URL}/t/${t.qrToken}`, { width: 1000, margin: 1, errorCorrectionLevel: "M" });
    pdf.setFont("helvetica", "bold"); pdf.setFontSize(64); pdf.text(`Table ${t.number}`, W / 2, 40, { align: "center" });
    pdf.addImage(png, "PNG", (W - 110) / 2, 60, 110, 110);
  }
  pdf.save(filename);
}
