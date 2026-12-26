/* eslint-disable @typescript-eslint/no-explicit-any */
import PDFDocument from "pdfkit";
import AppError from "../errorHelpers/AppError";

export interface IInvoiceItem {
    name: string;
    quantity: number;
    price: number;
    size?: string;
    color?: string;
    variant?: string;
    discount?: number;
    vatAmount?: number;
    total?: number;
}

export interface IInvoiceData {
    brandName?: string;
    brandSubtitle?: string;
    vendorEmail?: string;
    vendorPhone?: string;
    vendorAddress?: string;
    invoiceNumber?: string;
    transactionId?: string;
    paymentMethod?: string;
    orderNumber: string;
    orderDate: Date;
    userName: string;
    userEmail: string;
    customerPhone?: string;
    shippingAddress: string;
    items: IInvoiceItem[];
    subtotal: number;
    shippingCost: number;
    discount: number;
    tax?: number;
    totalAmount: number;
    paidAmount?: number;
    dueAmount?: number;
    currencyLabel?: string;
}

export const generatePdf = async (invoiceData: IInvoiceData): Promise<Buffer<ArrayBufferLike>> => {
    try {
        return new Promise((resolve, reject) => {
            const doc = new PDFDocument({ size: "A4", margin: 40 });
            const buffer: Uint8Array[] = [];

            doc.on("data", (chunk) => buffer.push(chunk));
            doc.on("end", () => resolve(Buffer.concat(buffer)));
            doc.on("error", (err) => reject(err));

            const brandName = invoiceData.brandName || "ARVYNO";
            const brandSubtitle =
                invoiceData.brandSubtitle || "LUXURY ATELIER & SARTORIAL ESSENTIALS";
            const currency = invoiceData.currencyLabel || "BDT";
            const fmtMoney = (n: number) =>
                `${currency} ${(Number(n) || 0).toLocaleString("en-US", {
                    maximumFractionDigits: 2,
                })}`;

            // Header & Branding
            doc.fillColor("#0a0a0a").fontSize(22).text(brandName, { align: "center" });
            doc.fontSize(10).fillColor("#666666").text(brandSubtitle, { align: "center" });
            doc.moveDown(1.2);

            doc.strokeColor("#d8c5aa")
                .lineWidth(1)
                .moveTo(40, doc.y)
                .lineTo(555, doc.y)
                .stroke();
            doc.moveDown(0.9);

            // Order & Customer Details Grid
            doc.fillColor("#0a0a0a").fontSize(10.5);
            const startY = doc.y;

            const leftLines: string[] = [`Order Number: ${invoiceData.orderNumber}`];
            if (invoiceData.invoiceNumber && invoiceData.invoiceNumber !== invoiceData.orderNumber) {
                leftLines.push(`Invoice Number: ${invoiceData.invoiceNumber}`);
            }
            if (invoiceData.transactionId) {
                leftLines.push(`Transaction ID: ${invoiceData.transactionId}`);
            } else {
                leftLines.push(`Payment Method: ${invoiceData.paymentMethod || "Cash on Delivery"}`);
            }
            leftLines.push(`Order Date: ${new Date(invoiceData.orderDate).toLocaleDateString("en-GB")}`);

            leftLines.forEach((line, i) => {
                doc.text(line, 40, startY + i * 15, { width: 260 });
            });

            doc.text(`Customer: ${invoiceData.userName}`, 320, startY, { width: 235 });
            let rightOffset = 15;
            if (invoiceData.customerPhone) {
                doc.text(`Phone: ${invoiceData.customerPhone}`, 320, startY + rightOffset, { width: 235 });
                rightOffset += 15;
            }
            if (invoiceData.userEmail) {
                doc.text(`Email: ${invoiceData.userEmail}`, 320, startY + rightOffset, { width: 235 });
                rightOffset += 15;
            }
            doc.text(`Address: ${invoiceData.shippingAddress || "—"}`, 320, startY + rightOffset, {
                width: 235,
            });

            doc.y = Math.max(startY + leftLines.length * 15, startY + rightOffset + 24) + 12;

            // Table Header
            doc.strokeColor("#eeeeee").lineWidth(1).moveTo(40, doc.y).lineTo(555, doc.y).stroke();
            doc.moveDown(0.5);

            const tableTop = doc.y;
            doc.fontSize(9.5).fillColor("#333333");
            doc.text("Item / Description", 40, tableTop, { width: 235 });
            doc.text("Variant", 280, tableTop, { width: 95 });
            doc.text("Qty", 380, tableTop, { width: 40, align: "center" });
            doc.text("Price", 425, tableTop, { width: 60, align: "right" });
            doc.text("Total", 490, tableTop, { width: 65, align: "right" });

            doc.moveDown(0.5);
            doc.strokeColor("#dddddd").moveTo(40, doc.y).lineTo(555, doc.y).stroke();
            doc.moveDown(0.5);

            // Items Rows
            invoiceData.items.forEach((item) => {
                if (doc.y > 700) {
                    doc.addPage();
                }
                const rowY = doc.y;
                const variant =
                    item.variant ||
                    [item.size, item.color].filter(Boolean).join(" / ") ||
                    "—";
                const itemTotal =
                    item.total !== undefined ? Number(item.total) : item.price * item.quantity;

                doc.fontSize(9).fillColor("#222222");
                doc.text(item.name, 40, rowY, { width: 235 });
                doc.text(variant, 280, rowY, { width: 95 });
                doc.text(String(item.quantity), 380, rowY, { width: 40, align: "center" });
                doc.text(fmtMoney(item.price), 425, rowY, { width: 60, align: "right" });
                doc.text(fmtMoney(itemTotal), 490, rowY, { width: 65, align: "right" });

                doc.moveDown(0.8);
            });

            doc.moveDown(0.5);
            doc.strokeColor("#eeeeee").moveTo(40, doc.y).lineTo(555, doc.y).stroke();
            doc.moveDown(0.8);

            // Summary lines
            const summaryLines: Array<{ label: string; value: string; bold?: boolean }> = [
                { label: "Subtotal:", value: fmtMoney(invoiceData.subtotal) },
            ];
            if ((invoiceData.tax || 0) > 0) {
                summaryLines.push({ label: "VAT / Tax:", value: fmtMoney(invoiceData.tax || 0) });
            }
            if ((invoiceData.shippingCost || 0) > 0) {
                summaryLines.push({ label: "Shipping Fee:", value: fmtMoney(invoiceData.shippingCost) });
            }
            if ((invoiceData.discount || 0) > 0) {
                summaryLines.push({ label: "Discount:", value: `- ${fmtMoney(invoiceData.discount)}` });
            }

            let curY = doc.y;
            doc.fontSize(10).fillColor("#444444");
            summaryLines.forEach((line) => {
                doc.text(line.label, 360, curY, { width: 110, align: "right" });
                doc.text(line.value, 475, curY, { width: 80, align: "right" });
                curY += 16;
            });

            doc.strokeColor("#0a0a0a").lineWidth(1).moveTo(360, curY).lineTo(555, curY).stroke();
            curY += 8;

            doc.fontSize(11).fillColor("#0a0a0a");
            doc.text("Total Amount:", 360, curY, { width: 110, align: "right" });
            doc.text(fmtMoney(invoiceData.totalAmount), 475, curY, { width: 80, align: "right" });
            curY += 18;

            if (invoiceData.paidAmount !== undefined || invoiceData.dueAmount !== undefined) {
                const paid = Number(invoiceData.paidAmount ?? 0);
                const due = Math.max(0, Number(invoiceData.dueAmount ?? invoiceData.totalAmount - paid));
                doc.fontSize(9.5).fillColor("#166534");
                doc.text("Paid Amount:", 360, curY, { width: 110, align: "right" });
                doc.text(fmtMoney(paid), 475, curY, { width: 80, align: "right" });
                curY += 15;

                if (due > 0) {
                    doc.fillColor("#b91c1c");
                    doc.text("Due Balance:", 360, curY, { width: 110, align: "right" });
                    doc.text(fmtMoney(due), 475, curY, { width: 80, align: "right" });
                    curY += 15;
                }
            }

            doc.y = curY + 24;
            doc.fontSize(9)
                .fillColor("#555555")
                .text(`Thank you for choosing ${brandName}.`, { align: "center" });
            doc.moveDown(0.3);
            const footerAddr =
                invoiceData.vendorAddress ||
                "House-50, Block-F, Road-2, Eastern Housing, Pallabi, Dhaka, Bangladesh, 1216";
            const footerContact = [
                invoiceData.vendorPhone ? `Hotline: ${invoiceData.vendorPhone}` : "Hotline: +880 1886-957897",
                invoiceData.vendorEmail || "www.arvynobd.com",
            ].join(" | ");
            doc.fontSize(8).fillColor("#888888").text(footerAddr, { align: "center" });
            doc.text(footerContact, { align: "center" });

            doc.end();
        });
    } catch (error: any) {
        // eslint-disable-next-line no-console
        console.error("PDF creation error:", error);
        throw new AppError(401, `PDF creation error: ${error.message}`);
    }
};
