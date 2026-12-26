/* eslint-disable @typescript-eslint/no-explicit-any */
import { Order } from "../modules/order/order.model";
import { Vendor } from "../modules/vendor/vendor.model";
import { generatePdf, IInvoiceData } from "./invoice";
import { sendEmail } from "./sendEmail";
import { sendSms } from "./sendSms";

export const isValidEmail = (email?: string | null): boolean => {
    if (!email || typeof email !== "string") return false;
    const trimmed = email.trim();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
};

const formatPaymentMethodLabel = (method?: string) => {
    switch ((method || "").toUpperCase()) {
        case "COD":
            return "Cash on Delivery";
        case "SSLCOMMERZ":
            return "Online Payment (SSLCommerz)";
        case "CASH":
            return "Cash";
        case "BKASH":
            return "bKash";
        case "NAGAD":
            return "Nagad";
        case "ROCKET":
            return "Rocket";
        case "BANK_TRANSFER":
            return "Bank Transfer";
        case "CREDIT_CARD":
        case "CARD":
            return "Credit / Debit Card";
        case "MOBILE_PAY":
            return "Mobile Pay";
        default:
            return method || "Cash on Delivery";
    }
};

export const buildOrderInvoiceData = async (
    order: any,
    payment?: any
): Promise<{ invoiceData: IInvoiceData; vendorDoc: any; customerEmail: string }> => {
    let vendorDoc: any = null;
    const vendorRef = order.vendor?._id || order.vendor;
    if (vendorRef) {
        vendorDoc = await Vendor.findById(vendorRef).lean().catch(() => null);
    }

    const rawCustomerEmail = order.shippingAddress?.email || order.user?.email || "";
    const customerEmail = typeof rawCustomerEmail === "string" ? rawCustomerEmail.trim() : "";

    const isCOD =
        (order.paymentMethod || "").toUpperCase() === "COD" ||
        order.paymentMethod === "Cash on Delivery";
    const transactionId = isCOD
        ? undefined
        : payment?.transactionId ||
          (Array.isArray(order.payments) && order.payments[0]?.transactionId) ||
          undefined;

    const orderDate = order.orderDate
        ? new Date(order.orderDate)
        : order.createdAt
          ? new Date(order.createdAt)
          : new Date();

    const shippingLine = [order.shippingAddress?.address, order.shippingAddress?.city]
        .filter(Boolean)
        .join(", ");

    const invoiceData: IInvoiceData = {
        brandName: vendorDoc?.name || "ARVYNO",
        brandSubtitle: vendorDoc?.tagline || "LUXURY ATELIER & ENTERPRISE RETAIL",
        vendorEmail: vendorDoc?.email,
        vendorPhone: vendorDoc?.phone,
        vendorAddress: vendorDoc?.address,
        invoiceNumber: order.invoiceNumber,
        orderNumber: order.orderNumber,
        transactionId,
        paymentMethod: formatPaymentMethodLabel(order.paymentMethod),
        orderDate,
        userName: order.shippingAddress?.name || order.user?.name || "Valued Customer",
        userEmail: isValidEmail(customerEmail) ? customerEmail : "",
        customerPhone: order.shippingAddress?.phone || "",
        shippingAddress: shippingLine || "Counter Sale",
        items: (order.items || []).map((item: any) => ({
            name: item.name,
            quantity: item.quantity,
            price: item.price,
            size: item.size,
            color: item.color,
            variant: item.variant || [item.size, item.color].filter(Boolean).join(" / "),
            discount: item.discount,
            vatAmount: item.vatAmount,
            total: item.total,
        })),
        subtotal: order.subtotal ?? 0,
        shippingCost: order.shippingCost ?? 0,
        discount: order.discount ?? 0,
        tax: order.tax ?? 0,
        totalAmount: order.totalAmount ?? payment?.amount ?? 0,
        paidAmount: order.paidAmount,
        dueAmount: order.dueAmount,
        currencyLabel: order.currencySymbol === "$" ? "USD" : "BDT",
    };

    return { invoiceData, vendorDoc, customerEmail };
};

export const generateOrderInvoicePdf = async (order: any, payment?: any) => {
    const { invoiceData } = await buildOrderInvoiceData(order, payment);
    return generatePdf(invoiceData);
};

export const dispatchOrderEmailToRecipient = async ({
    recipientEmail,
    subject,
    invoiceData,
    order,
    attachments,
}: {
    recipientEmail: string;
    subject: string;
    invoiceData: IInvoiceData;
    order: any;
    attachments?: Array<{ filename: string; content: Buffer | string; contentType: string }>;
}) => {
    const orderDate = invoiceData.orderDate || new Date();
    await sendEmail({
        to: recipientEmail,
        subject,
        templateName: "orderConfirmation",
        templateData: {
            ...invoiceData,
            userEmail: recipientEmail,
            paymentMethod: invoiceData.paymentMethod || "Cash on Delivery",
            items: order.items || [],
            formattedDate: orderDate.toLocaleString("en-US", {
                timeZone: "Asia/Dhaka",
                dateStyle: "medium",
                timeStyle: "short",
            }),
        },
        attachments,
    });
};

export const sendOrderConfirmationSms = async (
    order: any,
    customPhone?: string,
    customMessage?: string,
    brandName?: string
) => {
    const targetPhone = customPhone || order.shippingAddress?.phone || "";
    const effectiveBrand = brandName || "ARVYNO";
    const currency = order.currencySymbol === "$" ? "$" : "BDT ";
    const totalFormatted = `${currency}${(Number(order.totalAmount) || 0).toLocaleString("en-US")}`;

    const message =
        customMessage?.trim() ||
        `[${effectiveBrand}] Order #${order.orderNumber} confirmed! Amount: ${totalFormatted}. Delivery/Status: ${order.status || "PENDING"}. Thank you for shopping with us.`;

    return sendSms({
        to: targetPhone,
        message,
        senderId: effectiveBrand.replace(/[^A-Za-z0-9]/g, "").slice(0, 11) || "ARVYNO",
    });
};

/**
 * Dispatches:
 * 1. Invoice PDF email to Vendor email (if vendor has valid email)
 * 2. Invoice PDF email to Customer email (if customer has valid email)
 * 3. Order Confirmation SMS to Customer phone number
 * Never throws; logs & persists notification statuses on the Order document.
 */
export const sendOrderConfirmationEmail = async (order: any, payment?: any) => {
    let customerSent = false;
    let vendorSent = false;
    let emailError = "";
    let smsResult: Awaited<ReturnType<typeof sendOrderConfirmationSms>> | null = null;

    try {
        const { invoiceData, vendorDoc, customerEmail } = await buildOrderInvoiceData(
            order,
            payment
        );
        const brandLabel = invoiceData.brandName || "ARVYNO";
        const vendorEmail = typeof vendorDoc?.email === "string" ? vendorDoc.email.trim() : "";

        let pdfBuffer: Buffer | null = null;
        try {
            pdfBuffer = await generatePdf(invoiceData);
        } catch (pdfErr: any) {
            // eslint-disable-next-line no-console
            console.error(
                "Failed to generate PDF for order invoice email:",
                pdfErr?.message || pdfErr
            );
        }

        const safeFileBrand = brandLabel.replace(/[^A-Za-z0-9_-]/g, "") || "Invoice";
        const attachments = pdfBuffer
            ? [
                  {
                      filename: `${safeFileBrand}-Invoice-${order.orderNumber}.pdf`,
                      content: pdfBuffer,
                      contentType: "application/pdf",
                  },
              ]
            : undefined;

        // 1. Send Invoice PDF Email to Customer (when customer email exists)
        if (isValidEmail(customerEmail)) {
            try {
                await dispatchOrderEmailToRecipient({
                    recipientEmail: customerEmail,
                    subject: `[${brandLabel}] Order Confirmed #${order.orderNumber}`,
                    invoiceData,
                    order,
                    attachments,
                });
                customerSent = true;
            } catch (err: any) {
                emailError = err?.message || "Customer email failed";
                // eslint-disable-next-line no-console
                console.error(
                    `[Order Notification] Customer email failed for #${order.orderNumber}:`,
                    emailError
                );
            }
        }

        // 2. Send Invoice PDF Email to Vendor (always when vendor has valid email)
        if (isValidEmail(vendorEmail)) {
            try {
                await dispatchOrderEmailToRecipient({
                    recipientEmail: vendorEmail,
                    subject: `[${brandLabel} - Vendor Invoice Copy] Order #${order.orderNumber} (${invoiceData.userName})`,
                    invoiceData: { ...invoiceData, userEmail: customerEmail || vendorEmail },
                    order,
                    attachments,
                });
                vendorSent = true;
            } catch (err: any) {
                const vErr = err?.message || "Vendor email failed";
                emailError = emailError ? `${emailError}; ${vErr}` : vErr;
                // eslint-disable-next-line no-console
                console.error(
                    `[Order Notification] Vendor email failed for #${order.orderNumber}:`,
                    vErr
                );
            }
        }

        // 3. Send SMS confirmation to Customer mobile number
        smsResult = await sendOrderConfirmationSms(order, undefined, undefined, brandLabel);

        // Persist delivery tracking cleanly on the order document
        if (order?._id) {
            await Order.findByIdAndUpdate(order._id, {
                emailNotification: {
                    customerSent,
                    vendorSent,
                    sentAt: new Date(),
                    ...(emailError ? { error: emailError } : {}),
                },
                smsNotification: {
                    sent: Boolean(smsResult?.sent),
                    to: smsResult?.to || order.shippingAddress?.phone || "",
                    provider: smsResult?.provider || "log",
                    ...(smsResult?.messageId ? { messageId: smsResult.messageId } : {}),
                    sentAt: new Date(),
                    ...(smsResult?.reason ? { error: smsResult.reason } : {}),
                },
            }).catch(() => null);
        }
    } catch (error: any) {
        // eslint-disable-next-line no-console
        console.error(
            `[Order Notification] Notification pipeline error for Order #${order?.orderNumber}:`,
            error?.message || error
        );
    }

    return { customerSent, vendorSent, smsResult };
};
