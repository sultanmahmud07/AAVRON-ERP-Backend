/* eslint-disable @typescript-eslint/no-explicit-any */
import httpStatus from "http-status-codes";
import { Types } from "mongoose";
import AppError from "../../errorHelpers/AppError";
import { getTransactionId } from "../../utils/getTransactionId";
import { sendOrderConfirmationEmail } from "../../utils/orderEmail";
import { QueryBuilder } from "../../utils/QueryBuilder";
import {
    isTenantManagerRole,
    ITenantScope,
    toObjectId,
} from "../../utils/tenantScope";
import { PAYMENT_STATUS } from "../payment/payment.interface";
import { Payment } from "../payment/payment.model";
import { Product } from "../product/product.model";
import { CUSTOMER_SOURCE } from "../customer/customer.interface";
import { CustomerService } from "../customer/customer.service";
import { ISSLCommerz } from "../sslCommerz/sslCommerz.interface";
import { SSLService } from "../sslCommerz/sslCommerz.service";
import { Role } from "../user/user.interface";
import { orderSearchableFields } from "./order.constant";
import { IShippingAddress, ORDER_STATUS, PAYMENT_METHOD } from "./order.interface";
import { Order } from "./order.model";

const generateOrderNumber = (): string => {
    return `ARV-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
};

const normalizeShippingAddress = (rawAddress: any): IShippingAddress => {
    return {
        name: rawAddress.name || rawAddress.fullName || "Guest Customer",
        phone: rawAddress.phone || rawAddress.phoneNumber || "",
        email: rawAddress.email || "",
        address: rawAddress.address || rawAddress.detailedAddress || rawAddress.streetAddress || "",
        city: rawAddress.city || rawAddress.district || "Dhaka",
        postalCode: rawAddress.postalCode || "",
        country: rawAddress.country || "Bangladesh",
        notes: rawAddress.notes || rawAddress.specialInstructions || "",
    };
};

const createOrder = async (payload: any, userId?: string, tenant?: ITenantScope) => {
    const transactionId = getTransactionId();
    const orderNumber = generateOrderNumber();

    if (!payload.items || payload.items.length === 0) {
        throw new AppError(httpStatus.BAD_REQUEST, "Order must contain at least one item.");
    }

    const shippingAddress = normalizeShippingAddress(payload.shippingAddress || {});
    const deliveryZone = payload.deliveryZone || "inside_dhaka";
    const paymentMethod = payload.paymentMethod || PAYMENT_METHOD.COD;

    const explicitVendorId = toObjectId(payload.vendor) || tenant?.vendorId;
    const explicitBranchId = toObjectId(payload.branch) || tenant?.branchId;

    // Verify and compute amounts
    let calculatedSubtotal = 0;
    const validatedItems = [];
    const vendorIdMap = new Map<string, Types.ObjectId>();
    const branchIdMap = new Map<string, Types.ObjectId>();

    for (const item of payload.items) {
        let product = null;
        if (item.product && /^[0-9a-fA-F]{24}$/.test(item.product)) {
            product = await Product.findById(item.product);
        } else if (item.slug) {
            product = await Product.findOne({ slug: item.slug });
        } else {
            product = await Product.findOne({ name: item.name });
        }

        const price = item.price ?? product?.price ?? 0;
        const quantity = Number(item.quantity) || 1;
        calculatedSubtotal += price * quantity;

        const itemVendorId = product?.vendor || toObjectId(item.vendor) || explicitVendorId;
        const itemBranchId = product?.branch || toObjectId(item.branch) || explicitBranchId;

        if (itemVendorId) vendorIdMap.set(itemVendorId.toString(), itemVendorId);
        if (itemBranchId) branchIdMap.set(itemBranchId.toString(), itemBranchId);

        validatedItems.push({
            product: product?._id,
            ...(itemVendorId ? { vendor: itemVendorId } : {}),
            ...(itemBranchId ? { branch: itemBranchId } : {}),
            name: item.name || product?.name || "Apparel Item",
            slug: item.slug || product?.slug,
            image: item.image || product?.images?.[0],
            price,
            quantity,
            size: item.size,
            color: item.color,
        });
    }

    const vendorIds = Array.from(vendorIdMap.values());
    const branchIds = Array.from(branchIdMap.values());
    const orderVendor = explicitVendorId || (vendorIds.length === 1 ? vendorIds[0] : vendorIds[0]);
    const orderBranch = explicitBranchId || (branchIds.length === 1 ? branchIds[0] : branchIds[0]);

    const shippingCost = payload.shippingCost ?? payload.deliveryFee ?? 0;
    const discount = payload.discount ?? 0;
    const totalAmount = calculatedSubtotal + shippingCost - discount;

    const session = await Order.startSession();
    session.startTransaction();

    try {
        const orderData: any = {
            orderNumber,
            isGuest: !userId,
            deliveryZone,
            items: validatedItems,
            shippingAddress,
            paymentMethod,
            subtotal: calculatedSubtotal,
            shippingCost,
            discount,
            totalAmount,
            status: ORDER_STATUS.PENDING,
            paymentStatus: PAYMENT_STATUS.UNPAID,
            ...(orderVendor ? { vendor: orderVendor } : {}),
            ...(orderBranch ? { branch: orderBranch } : {}),
            ...(vendorIds.length > 0 ? { vendors: vendorIds } : {}),
            ...(branchIds.length > 0 ? { branches: branchIds } : {}),
        };

        if (userId) {
            orderData.user = userId;
        }

        const [newOrder] = await Order.create([orderData], { session });

        // Update product stock counts if product ID exists
        for (const item of validatedItems) {
            if (item.product) {
                await Product.findByIdAndUpdate(
                    item.product,
                    { $inc: { stock: -item.quantity } },
                    { session }
                );
            }
        }

        const [payment] = await Payment.create(
            [
                {
                    order: newOrder._id,
                    ...(orderVendor ? { vendor: orderVendor } : {}),
                    ...(orderBranch ? { branch: orderBranch } : {}),
                    transactionId,
                    amount: totalAmount,
                    status: PAYMENT_STATUS.UNPAID,
                    paymentGatewayData: { paymentMethod },
                },
            ],
            { session }
        );

        const updatedOrder = await Order.findByIdAndUpdate(
            newOrder._id,
            { payment: payment._id },
            { new: true, session }
        ).populate("payment");

        // Sync Customer CRM record per vendor in this order
        const vendorOrderTotals = new Map<
            string,
            { vendorId: Types.ObjectId; branchId?: Types.ObjectId; amount: number }
        >();
        for (const item of validatedItems) {
            const vId = (item as any).vendor || orderVendor;
            if (!vId) continue;
            const key = vId.toString();
            const existingEntry = vendorOrderTotals.get(key);
            const itemSubtotal = Number(item.price || 0) * Number(item.quantity || 1);
            if (existingEntry) {
                existingEntry.amount += itemSubtotal;
            } else {
                vendorOrderTotals.set(key, {
                    vendorId: vId,
                    branchId: (item as any).branch || orderBranch,
                    amount: itemSubtotal,
                });
            }
        }
        const isSingleVendorOrder = vendorOrderTotals.size === 1;
        for (const entry of vendorOrderTotals.values()) {
            await CustomerService.syncVendorCustomer({
                vendorId: entry.vendorId,
                branchId: entry.branchId,
                userId,
                name: shippingAddress.name,
                email: shippingAddress.email,
                phone: shippingAddress.phone,
                address: shippingAddress.address,
                city: shippingAddress.city,
                country: shippingAddress.country,
                source: userId ? CUSTOMER_SOURCE.WEBSITE_ORDER : CUSTOMER_SOURCE.GUEST_ORDER,
                orderCountDelta: 1,
                orderAmountDelta: isSingleVendorOrder ? totalAmount : entry.amount,
                orderNumber,
                session,
            });
        }

        let paymentUrl: string | null = null;

        if (paymentMethod === PAYMENT_METHOD.SSLCOMMERZ) {
            const sslPayload: ISSLCommerz = {
                address: shippingAddress.address,
                email: shippingAddress.email || "guest@arvyno.com",
                phoneNumber: shippingAddress.phone,
                name: shippingAddress.name,
                amount: totalAmount,
                transactionId,
            };

            const sslResponse = await SSLService.sslPaymentInit(sslPayload);
            paymentUrl = sslResponse.GatewayPageURL;
        }

        await session.commitTransaction();
        session.endSession();

        // For Cash on Delivery orders, send order confirmation email if valid email exists
        if (paymentMethod === PAYMENT_METHOD.COD && updatedOrder) {
            sendOrderConfirmationEmail(updatedOrder, payment).catch((err: any) => {
                // eslint-disable-next-line no-console
                console.error("Order confirmation email sending error:", err.message || err);
            });
        }

        return {
            order: updatedOrder,
            paymentUrl,
        };
    } catch (error) {
        await session.abortTransaction();
        session.endSession();
        throw error;
    }
};

const getUserOrders = async (userId: string, query: Record<string, string>) => {
    const queryBuilder = new QueryBuilder(
        Order.find({ user: userId }).populate("payment"),
        query
    );

    const ordersQuery = queryBuilder
        .search(orderSearchableFields)
        .filter()
        .sort()
        .fields()
        .paginate();

    const [data, meta] = await Promise.all([
        ordersQuery.build(),
        queryBuilder.getMeta(),
    ]);

    return { data, meta };
};

const assertOrderTenantAccess = (order: any, tenant?: ITenantScope) => {
    if (!tenant || tenant.isPlatformAdmin) return;
    if (!isTenantManagerRole(tenant.role)) return;

    const vendorMatches =
        tenant.vendorId &&
        (order.vendor?.equals?.(tenant.vendorId) ||
            order.vendor?.toString() === tenant.vendorId.toString() ||
            (Array.isArray(order.vendors) &&
                order.vendors.some((v: any) => v.toString() === tenant.vendorId?.toString())) ||
            (Array.isArray(order.items) &&
                order.items.some((it: any) => it.vendor?.toString() === tenant.vendorId?.toString())));

    if (!vendorMatches) {
        throw new AppError(
            httpStatus.FORBIDDEN,
            "You do not have permission to access this order from another vendor."
        );
    }

    if (tenant.role === Role.BRANCH_MANAGER || tenant.role === Role.STAFF) {
        const allowed = tenant.allowedBranchIds || (tenant.branchId ? [tenant.branchId] : []);
        const allowedSet = new Set(allowed.map((b) => b.toString()));
        const branchMatches =
            (order.branch && allowedSet.has(order.branch.toString())) ||
            (Array.isArray(order.branches) &&
                order.branches.some((b: any) => allowedSet.has(b.toString()))) ||
            (Array.isArray(order.items) &&
                order.items.some((it: any) => it.branch && allowedSet.has(it.branch.toString())));

        if (!branchMatches) {
            throw new AppError(
                httpStatus.FORBIDDEN,
                "You do not have permission to access this order from another branch."
            );
        }
    }
};

const getSingleOrder = async (orderIdOrNumber: string, tenant?: ITenantScope) => {
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(orderIdOrNumber);
    const order = isObjectId
        ? await Order.findById(orderIdOrNumber)
            .populate("payment")
            .populate("vendor", "name slug shortName")
            .populate("branch", "branchName branchCode")
        : await Order.findOne({ orderNumber: orderIdOrNumber })
            .populate("payment")
            .populate("vendor", "name slug shortName")
            .populate("branch", "branchName branchCode");

    if (!order) {
        throw new AppError(httpStatus.NOT_FOUND, "Order not found");
    }

    assertOrderTenantAccess(order, tenant);

    return order;
};

const getAllOrders = async (query: Record<string, string>, tenant?: ITenantScope) => {
    const tenantConditions: any[] = [];

    if (tenant?.vendorId) {
        tenantConditions.push({
            $or: [
                { vendor: tenant.vendorId },
                { vendors: tenant.vendorId },
                { "items.vendor": tenant.vendorId },
            ],
        });
    }

    if (tenant?.branchId) {
        tenantConditions.push({
            $or: [
                { branch: tenant.branchId },
                { branches: tenant.branchId },
                { "items.branch": tenant.branchId },
            ],
        });
    } else if (
        tenant &&
        !tenant.isPlatformAdmin &&
        (tenant.role === Role.BRANCH_MANAGER || tenant.role === Role.STAFF) &&
        tenant.allowedBranchIds?.length
    ) {
        tenantConditions.push({
            $or: [
                { branch: { $in: tenant.allowedBranchIds } },
                { branches: { $in: tenant.allowedBranchIds } },
                { "items.branch": { $in: tenant.allowedBranchIds } },
            ],
        });
    }

    const baseFilter = tenantConditions.length > 0 ? { $and: tenantConditions } : {};

    const cleanQuery = { ...query };
    delete cleanQuery.vendor;
    delete cleanQuery.vendorId;
    delete cleanQuery.branch;
    delete cleanQuery.branchId;

    const queryBuilder = new QueryBuilder(
        Order.find(baseFilter)
            .populate("user", "name email phone address")
            .populate("vendor", "name slug shortName")
            .populate("branch", "branchName branchCode")
            .populate("payment"),
        cleanQuery
    );

    const ordersQuery = queryBuilder
        .search(orderSearchableFields)
        .filter()
        .sort()
        .fields()
        .paginate();

    const [data, meta] = await Promise.all([
        ordersQuery.build(),
        queryBuilder.getMeta(),
    ]);

    return { data, meta };
};

const updateOrderStatus = async (id: string, status: ORDER_STATUS, tenant?: ITenantScope) => {
    const order = await Order.findById(id);
    if (!order) {
        throw new AppError(httpStatus.NOT_FOUND, "Order not found");
    }

    assertOrderTenantAccess(order, tenant);

    const updatedOrder = await Order.findByIdAndUpdate(
        id,
        { status },
        { new: true, runValidators: true }
    ).populate("payment");

    return updatedOrder;
};

const cancelOrder = async (
    id: string,
    userId?: string,
    isAdmin = false,
    tenant?: ITenantScope
) => {
    const filter: Record<string, any> = { _id: id };
    if (!isAdmin && userId) {
        filter.user = userId;
    }

    const order = await Order.findOne(filter);
    if (!order) {
        throw new AppError(httpStatus.NOT_FOUND, "Order not found");
    }

    if (isTenantManagerRole(tenant?.role)) {
        assertOrderTenantAccess(order, tenant);
    }

    if (order.status === ORDER_STATUS.SHIPPED || order.status === ORDER_STATUS.DELIVERED) {
        throw new AppError(httpStatus.BAD_REQUEST, `Cannot cancel an order that is already ${order.status.toLowerCase()}`);
    }

    // Restore inventory
    for (const item of order.items) {
        if (item.product) {
            await Product.findByIdAndUpdate(item.product, {
                $inc: { stock: item.quantity },
            });
        }
    }

    order.status = ORDER_STATUS.CANCELLED;
    await order.save();

    // Reverse customer order metrics cleanly when an order is cancelled
    if (order.vendor) {
        try {
            await CustomerService.syncVendorCustomer({
                vendorId: order.vendor,
                branchId: order.branch,
                userId: order.user,
                email: order.shippingAddress?.email,
                phone: order.shippingAddress?.phone,
                source: order.user ? CUSTOMER_SOURCE.WEBSITE_ORDER : CUSTOMER_SOURCE.GUEST_ORDER,
                orderCountDelta: -1,
                orderAmountDelta: -(order.totalAmount || 0),
            });
        } catch {
            // Non-blocking customer stat rollback
        }
    }

    return order;
};

export const OrderService = {
    createOrder,
    getUserOrders,
    getSingleOrder,
    getAllOrders,
    updateOrderStatus,
    cancelOrder,
};
