import { z } from "zod";
import { PAYMENT_STATUS } from "../payment/payment.interface";
import { ORDER_STATUS, PAYMENT_METHOD } from "./order.interface";

const orderItemZodSchema = z.object({
    product: z.string().optional(),
    vendor: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid vendor ID").optional(),
    branch: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid branch ID").optional(),
    name: z.string().min(1, "Product name is required"),
    slug: z.string().optional(),
    sku: z.string().optional(),
    image: z.string().optional(),
    price: z.coerce.number().min(0, "Price must be >= 0"),
    quantity: z.coerce.number().min(1, "Quantity must be at least 1"),
    size: z.string().optional(),
    color: z.string().optional(),
    variant: z.string().optional(),
    discount: z.coerce.number().min(0).optional(),
    vatPercent: z.coerce.number().min(0).optional(),
    vatAmount: z.coerce.number().min(0).optional(),
    total: z.coerce.number().min(0).optional(),
});

const shippingAddressBaseSchema = z.object({
    name: z.string().optional(),
    fullName: z.string().optional(),
    email: z.string().optional(),
    phone: z.string().optional(),
    phoneNumber: z.string().optional(),
    address: z.string().optional(),
    detailedAddress: z.string().optional(),
    streetAddress: z.string().optional(),
    city: z.string().optional(),
    district: z.string().optional(),
    postalCode: z.string().optional().or(z.literal("")),
    country: z.string().optional(),
    specialInstructions: z.string().optional(),
    notes: z.string().optional(),
});

const shippingAddressZodSchema = shippingAddressBaseSchema
    .refine((data) => Boolean((data.name || data.fullName || "").trim()), {
        message: "Full name is required",
        path: ["fullName"],
    })
    .refine((data) => Boolean((data.phone || data.phoneNumber || "").trim()), {
        message: "Mobile phone number is required",
        path: ["phoneNumber"],
    });

const paymentEntryZodSchema = z.object({
    account: z.string().min(1),
    transactionId: z.string().optional(),
    amount: z.coerce.number().min(0),
});

export const createOrderZodSchema = z
    .object({
        vendor: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid vendor ID").optional(),
        branch: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid branch ID").optional(),
        customer: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid customer ID").optional(),
        customerCompany: z.string().optional(),
        source: z.enum(["WEBSITE", "DASHBOARD_SALE", "POS"]).default("WEBSITE"),
        invoiceNumber: z.string().optional(),
        orderDate: z.string().optional(),
        deliveryDate: z.string().optional(),
        items: z.array(orderItemZodSchema).min(1, "At least one item is required"),
        shippingAddress: shippingAddressZodSchema,
        deliveryZone: z.string().optional(),
        paymentMethod: z.preprocess(
            (val) => (typeof val === "string" ? val.trim().toUpperCase().replace(/\s+/g, "_") : val),
            z.nativeEnum(PAYMENT_METHOD).default(PAYMENT_METHOD.COD)
        ),
        payments: z.array(paymentEntryZodSchema).optional(),
        subtotal: z.coerce.number().min(0).optional(),
        shippingCost: z.coerce.number().min(0).optional(),
        deliveryFee: z.coerce.number().min(0).optional(),
        discount: z.coerce.number().min(0).optional(),
        tax: z.coerce.number().min(0).optional(),
        totalAmount: z.coerce.number().min(0).optional(),
        paidAmount: z.coerce.number().min(0).optional(),
        dueAmount: z.coerce.number().min(0).optional(),
        currencySymbol: z.enum(["৳", "$"]).optional(),
        reference: z.string().optional(),
        notes: z.string().optional(),
        status: z.nativeEnum(ORDER_STATUS).optional(),
        paymentStatus: z.nativeEnum(PAYMENT_STATUS).optional(),
    })
    .superRefine((data, ctx) => {
        // Website checkout still enforces street address and city/district strictly
        if (data.source === "WEBSITE") {
            const addr = (
                data.shippingAddress.address ||
                data.shippingAddress.detailedAddress ||
                data.shippingAddress.streetAddress ||
                ""
            ).trim();
            const city = (data.shippingAddress.city || data.shippingAddress.district || "").trim();
            if (!addr) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    message: "Detailed street address is required",
                    path: ["shippingAddress", "detailedAddress"],
                });
            }
            if (!city) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    message: "City / District is required",
                    path: ["shippingAddress", "district"],
                });
            }
        }
    });

export const updateOrderZodSchema = z.object({
    shippingAddress: shippingAddressBaseSchema.partial().optional(),
    customerCompany: z.string().optional(),
    orderDate: z.string().optional(),
    deliveryDate: z.string().optional(),
    paymentMethod: z
        .preprocess(
            (val) => (typeof val === "string" ? val.trim().toUpperCase().replace(/\s+/g, "_") : val),
            z.nativeEnum(PAYMENT_METHOD)
        )
        .optional(),
    reference: z.string().optional(),
    notes: z.string().optional(),
    status: z.nativeEnum(ORDER_STATUS).optional(),
    paymentStatus: z.nativeEnum(PAYMENT_STATUS).optional(),
    items: z.array(orderItemZodSchema).min(1).optional(),
    discount: z.coerce.number().min(0).optional(),
    tax: z.coerce.number().min(0).optional(),
    shippingCost: z.coerce.number().min(0).optional(),
    paidAmount: z.coerce.number().min(0).optional(),
});

export const updateOrderStatusZodSchema = z.object({
    status: z.nativeEnum(ORDER_STATUS),
});

export const sendOrderEmailZodSchema = z.object({
    recipientEmail: z.string().email("Please enter a valid email address").optional(),
});

export const sendOrderSmsZodSchema = z.object({
    recipientPhone: z.string().min(6, "Valid phone number is required").optional(),
    message: z.string().max(480).optional(),
});
