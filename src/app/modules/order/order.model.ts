import { model, Schema } from "mongoose";
import { PAYMENT_STATUS } from "../payment/payment.interface";
import {
    IOrder,
    IOrderItem,
    IOrderPaymentEntry,
    IShippingAddress,
    ORDER_STATUS,
    PAYMENT_METHOD,
} from "./order.interface";

const orderItemSchema = new Schema<IOrderItem>(
    {
        product: { type: Schema.Types.ObjectId, ref: "Product" },
        vendor: { type: Schema.Types.ObjectId, ref: "Vendor" },
        branch: { type: Schema.Types.ObjectId, ref: "Branch" },
        name: { type: String, required: true },
        slug: { type: String },
        sku: { type: String },
        image: { type: String },
        price: { type: Number, required: true },
        quantity: { type: Number, required: true, min: 1 },
        size: { type: String },
        color: { type: String },
        variant: { type: String },
        discount: { type: Number, default: 0 },
        vatPercent: { type: Number, default: 0 },
        vatAmount: { type: Number, default: 0 },
        total: { type: Number },
    },
    { _id: false }
);

const shippingAddressSchema = new Schema<IShippingAddress>(
    {
        name: { type: String, required: true },
        email: { type: String },
        phone: { type: String, required: true },
        address: { type: String, default: "Counter Sales" },
        city: { type: String, default: "Dhaka" },
        postalCode: { type: String },
        country: { type: String, default: "Bangladesh" },
        specialInstructions: { type: String },
        notes: { type: String },
    },
    { _id: false }
);

const orderPaymentEntrySchema = new Schema<IOrderPaymentEntry>(
    {
        account: { type: String, required: true },
        transactionId: { type: String },
        amount: { type: Number, required: true, min: 0 },
    },
    { _id: false }
);

const orderSchema = new Schema<IOrder>(
    {
        orderNumber: { type: String, required: true, unique: true },
        invoiceNumber: { type: String, trim: true },
        source: {
            type: String,
            enum: ["WEBSITE", "DASHBOARD_SALE", "POS"],
            default: "WEBSITE",
        },
        user: { type: Schema.Types.ObjectId, ref: "User" },
        customer: { type: Schema.Types.ObjectId, ref: "Customer" },
        customerCompany: { type: String, trim: true },
        vendor: { type: Schema.Types.ObjectId, ref: "Vendor" },
        branch: { type: Schema.Types.ObjectId, ref: "Branch" },
        vendors: [{ type: Schema.Types.ObjectId, ref: "Vendor" }],
        branches: [{ type: Schema.Types.ObjectId, ref: "Branch" }],
        isGuest: { type: Boolean, default: false },
        deliveryZone: { type: String, default: "inside_dhaka" },
        orderDate: { type: Date, default: Date.now },
        deliveryDate: { type: Schema.Types.Mixed },
        items: { type: [orderItemSchema], required: true },
        shippingAddress: { type: shippingAddressSchema, required: true },
        paymentMethod: {
            type: String,
            enum: Object.values(PAYMENT_METHOD),
            default: PAYMENT_METHOD.COD,
        },
        payments: { type: [orderPaymentEntrySchema], default: [] },
        payment: { type: Schema.Types.ObjectId, ref: "Payment" },
        subtotal: { type: Number, required: true },
        shippingCost: { type: Number, default: 0 },
        discount: { type: Number, default: 0 },
        tax: { type: Number, default: 0 },
        totalAmount: { type: Number, required: true },
        paidAmount: { type: Number, default: 0 },
        dueAmount: { type: Number, default: 0 },
        currencySymbol: { type: String, enum: ["৳", "$"], default: "৳" },
        reference: { type: String, trim: true },
        notes: { type: String, trim: true },
        status: {
            type: String,
            enum: Object.values(ORDER_STATUS),
            default: ORDER_STATUS.PENDING,
        },
        paymentStatus: {
            type: String,
            enum: Object.values(PAYMENT_STATUS),
            default: PAYMENT_STATUS.UNPAID,
        },
        emailNotification: {
            customerSent: { type: Boolean, default: false },
            vendorSent: { type: Boolean, default: false },
            sentAt: { type: Date },
            error: { type: String },
        },
        smsNotification: {
            sent: { type: Boolean, default: false },
            to: { type: String },
            provider: { type: String },
            messageId: { type: String },
            sentAt: { type: Date },
            error: { type: String },
        },
    },
    { timestamps: true }
);

orderSchema.index({ user: 1 });
orderSchema.index({ vendor: 1, branch: 1, createdAt: -1 });
orderSchema.index({ status: 1 });
orderSchema.index({ paymentStatus: 1 });
orderSchema.index({ "shippingAddress.phone": 1 });

export const Order = model<IOrder>("Order", orderSchema);
