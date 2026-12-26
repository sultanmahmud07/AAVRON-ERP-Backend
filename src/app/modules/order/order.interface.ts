import { Types } from "mongoose";
import { PAYMENT_STATUS } from "../payment/payment.interface";

export enum ORDER_STATUS {
    PENDING = "PENDING",
    PROCESSING = "PROCESSING",
    SHIPPED = "SHIPPED",
    DELIVERED = "DELIVERED",
    RETURNED = "RETURNED",
    CANCELLED = "CANCELLED",
}

export enum PAYMENT_METHOD {
    SSLCOMMERZ = "SSLCOMMERZ",
    COD = "COD",
    CASH = "CASH",
    BKASH = "BKASH",
    NAGAD = "NAGAD",
    ROCKET = "ROCKET",
    BANK_TRANSFER = "BANK_TRANSFER",
    CREDIT_CARD = "CREDIT_CARD",
    CARD = "CARD",
    MOBILE_PAY = "MOBILE_PAY",
}

export type OrderSource = "WEBSITE" | "DASHBOARD_SALE" | "POS";

export interface IOrderItem {
    product?: Types.ObjectId | string;
    vendor?: Types.ObjectId;
    branch?: Types.ObjectId;
    name: string;
    slug?: string;
    sku?: string;
    image?: string;
    price: number;
    quantity: number;
    size?: string;
    color?: string;
    variant?: string;
    discount?: number;
    vatPercent?: number;
    vatAmount?: number;
    total?: number;
}

export interface IShippingAddress {
    name: string;
    fullName?: string;
    email?: string;
    phone: string;
    phoneNumber?: string;
    address: string;
    detailedAddress?: string;
    city: string;
    district?: string;
    postalCode?: string;
    country?: string;
    specialInstructions?: string;
    notes?: string;
}

export interface IOrderPaymentEntry {
    account: string;
    transactionId?: string;
    amount: number;
}

export interface IOrder {
    orderNumber: string;
    invoiceNumber?: string;
    source?: OrderSource;
    user?: Types.ObjectId;
    customer?: Types.ObjectId;
    customerCompany?: string;
    vendor?: Types.ObjectId;
    branch?: Types.ObjectId;
    vendors?: Types.ObjectId[];
    branches?: Types.ObjectId[];
    isGuest?: boolean;
    deliveryZone?: "inside_dhaka" | "outside_dhaka" | string;
    orderDate?: Date;
    deliveryDate?: Date | string;
    items: IOrderItem[];
    shippingAddress: IShippingAddress;
    paymentMethod: PAYMENT_METHOD;
    payments?: IOrderPaymentEntry[];
    payment?: Types.ObjectId;
    subtotal: number;
    shippingCost: number;
    deliveryFee?: number;
    discount: number;
    tax?: number;
    totalAmount: number;
    paidAmount?: number;
    dueAmount?: number;
    currencySymbol?: "৳" | "$";
    reference?: string;
    notes?: string;
    status: ORDER_STATUS;
    paymentStatus: PAYMENT_STATUS;
    emailNotification?: {
        customerSent?: boolean;
        vendorSent?: boolean;
        sentAt?: Date;
        error?: string;
    };
    smsNotification?: {
        sent?: boolean;
        to?: string;
        provider?: string;
        messageId?: string;
        sentAt?: Date;
        error?: string;
    };
    createdAt?: Date;
    updatedAt?: Date;
}
