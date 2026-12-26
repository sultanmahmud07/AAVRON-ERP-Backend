/* eslint-disable @typescript-eslint/no-explicit-any */
import httpStatus from "http-status-codes";
import { Types } from "mongoose";
import AppError from "../../errorHelpers/AppError";
import { getTransactionId } from "../../utils/getTransactionId";
import {
    buildOrderInvoiceData,
    dispatchOrderEmailToRecipient,
    generateOrderInvoicePdf,
    isValidEmail,
    sendOrderConfirmationEmail,
    sendOrderConfirmationSms,
} from "../../utils/orderEmail";
import { generatePdf } from "../../utils/invoice";
import { QueryBuilder } from "../../utils/QueryBuilder";
import {
    isTenantManagerRole,
    ITenantScope,
    toObjectId,
} from "../../utils/tenantScope";
import { CUSTOMER_SOURCE } from "../customer/customer.interface";
import { Customer } from "../customer/customer.model";
import { CustomerService } from "../customer/customer.service";
import { InventoryService } from "../inventory/inventory.service";
import { PAYMENT_STATUS } from "../payment/payment.interface";
import { Payment } from "../payment/payment.model";
import { Product } from "../product/product.model";
import { ISSLCommerz } from "../sslCommerz/sslCommerz.interface";
import { SSLService } from "../sslCommerz/sslCommerz.service";
import { Role } from "../user/user.interface";
import { orderSearchableFields } from "./order.constant";
import { IShippingAddress, ORDER_STATUS, PAYMENT_METHOD } from "./order.interface";
import { Order } from "./order.model";

const generateWebsiteOrderNumber = (): string => {
    return `ARV-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
};

const generateSequentialCodes = async (vendorId?: Types.ObjectId) => {
    const filter = vendorId ? { vendor: vendorId } : {};
    const count = await Order.countDocuments(filter);
    const seq = String(count + 1).padStart(5, "0");
    return {
        salesOrderNumber: `SO-${seq}-${Math.floor(100 + Math.random() * 900)}`,
        invoiceNumber: `INV-${seq}`,
    };
};

const normalizeShippingAddress = (rawAddress: any): IShippingAddress => {
    return {
        name: rawAddress.name || rawAddress.fullName || "Walk-in Customer",
        phone: rawAddress.phone || rawAddress.phoneNumber || "",
        email: rawAddress.email || "",
        address:
            rawAddress.address ||
            rawAddress.detailedAddress ||
            rawAddress.streetAddress ||
            "Counter Sales",
        city: rawAddress.city || rawAddress.district || "Dhaka",
        postalCode: rawAddress.postalCode || "",
        country: rawAddress.country || "Bangladesh",
        notes: rawAddress.notes || rawAddress.specialInstructions || "",
    };
};

const findMatchingVariantIndex = (
    variants: Array<{ optionName?: string; quantity?: number }> = [],
    size?: string,
    color?: string,
    variantText?: string
): number => {
    if (!Array.isArray(variants) || variants.length === 0) return -1;
    const normVariant = (variantText || "").trim().toLowerCase();
    if (normVariant) {
        const exactVariant = variants.findIndex(
            (v) => (v.optionName || "").trim().toLowerCase() === normVariant
        );
        if (exactVariant !== -1) return exactVariant;
    }

    const normSize = (size || "").trim().toLowerCase();
    const normColor = (color || "").trim().toLowerCase();

    if (normColor && normSize) {
        const bothIdx = variants.findIndex((v) => {
            const opt = (v.optionName || "").toLowerCase();
            return opt.includes(normColor) && (opt.endsWith(`/ ${normSize}`) || opt.includes(normSize));
        });
        if (bothIdx !== -1) return bothIdx;
    }

    if (normSize) {
        const sizeIdx = variants.findIndex((v) => {
            const opt = (v.optionName || "").trim().toLowerCase();
            return (
                opt === normSize ||
                opt.endsWith(`/ ${normSize}`) ||
                opt.endsWith(`/${normSize}`)
            );
        });
        if (sizeIdx !== -1) return sizeIdx;
    }

    return -1;
};

const buildOrderTenantBaseFilter = (tenant?: ITenantScope) => {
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

    return tenantConditions.length > 0 ? { $and: tenantConditions } : {};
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

const restoreOrderInventory = async (
    order: any,
    reason: string,
    type: "ORDER_CANCEL" | "RETURN",
    performedByName: string,
    actorId?: string,
    session?: any
) => {
    const restoredWarehouses: Array<Types.ObjectId | string | undefined> = [];
    for (const item of order.items || []) {
        if (!item.product) continue;
        const prodQuery = Product.findById(item.product);
        if (session) prodQuery.session(session);
        const prod = await prodQuery;
        if (!prod) continue;

        const previousStock = Number(prod.stock) || 0;
        let variantOptionName = "";
        let previousVariantQty: number | undefined;
        let newVariantQty: number | undefined;

        const variantIdx = findMatchingVariantIndex(
            prod.variants,
            item.size,
            item.color,
            item.variant
        );
        const matchedVariant = variantIdx !== -1 ? prod.variants?.[variantIdx] : undefined;
        if (matchedVariant) {
            variantOptionName = matchedVariant.optionName;
            previousVariantQty = Number(matchedVariant.quantity) || 0;
            const restoredVariantQty = previousVariantQty + item.quantity;
            newVariantQty = restoredVariantQty;
            matchedVariant.quantity = restoredVariantQty;
        }

        const newStock = previousStock + item.quantity;
        prod.stock = newStock;
        await prod.save(session ? { session } : {});

        if (prod.vendor) {
            await InventoryService.recordInventoryMovement(
                {
                    product: prod as any,
                    variantOptionName,
                    vendor: prod.vendor,
                    branch: prod.branch,
                    warehouse: prod.warehouse,
                    warehouseName: prod.warehouseName,
                    type,
                    quantityDelta: item.quantity,
                    previousStock,
                    newStock,
                    previousVariantQty,
                    newVariantQty,
                    unitCost: prod.purchasePrice || 0,
                    referenceType: "ORDER",
                    referenceId: String(order._id),
                    referenceNumber: order.orderNumber,
                    reason,
                    performedBy: actorId ? toObjectId(actorId) : undefined,
                    performedByName,
                },
                session
            );
        }
        if (prod.warehouse) restoredWarehouses.push(prod.warehouse);
    }

    if (restoredWarehouses.length > 0) {
        await InventoryService.syncWarehouseUsedCapacity(restoredWarehouses, session);
    }
};

const createOrder = async (payload: any, userId?: string, tenant?: ITenantScope) => {
    const transactionId = getTransactionId();
    const source: "WEBSITE" | "DASHBOARD_SALE" | "POS" = payload.source || "WEBSITE";

    if (!payload.items || payload.items.length === 0) {
        throw new AppError(httpStatus.BAD_REQUEST, "Order must contain at least one item.");
    }

    const explicitVendorId = toObjectId(payload.vendor) || tenant?.vendorId;
    const explicitBranchId = toObjectId(payload.branch) || tenant?.branchId;
    const explicitCustomerId = toObjectId(payload.customer);

    let linkedCustomerDoc: any = null;
    if (explicitCustomerId) {
        linkedCustomerDoc = await Customer.findById(explicitCustomerId).lean().catch(() => null);
    }

    const shippingAddress = normalizeShippingAddress({
        ...(linkedCustomerDoc
            ? {
                  name: linkedCustomerDoc.name,
                  email: linkedCustomerDoc.email,
                  phone: linkedCustomerDoc.phone,
                  address: linkedCustomerDoc.address,
                  city: linkedCustomerDoc.city,
                  country: linkedCustomerDoc.country,
              }
            : {}),
        ...(payload.shippingAddress || {}),
    });

    const deliveryZone = payload.deliveryZone || "inside_dhaka";
    const paymentMethod = (payload.paymentMethod || PAYMENT_METHOD.COD) as PAYMENT_METHOD;

    // Verify and compute amounts
    let calculatedSubtotal = 0;
    let sumItemDiscounts = 0;
    let sumItemVat = 0;
    const validatedItems = [];
    const vendorIdMap = new Map<string, Types.ObjectId>();
    const branchIdMap = new Map<string, Types.ObjectId>();

    for (const item of payload.items) {
        let product = null;
        if (item.product && /^[0-9a-fA-F]{24}$/.test(item.product)) {
            product = await Product.findById(item.product);
        } else if (item.slug) {
            product = await Product.findOne({
                slug: item.slug,
                ...(explicitVendorId ? { vendor: explicitVendorId } : {}),
                ...(explicitBranchId ? { branch: explicitBranchId } : {}),
            });
        } else if (item.name) {
            product = await Product.findOne({
                name: item.name,
                ...(explicitVendorId ? { vendor: explicitVendorId } : {}),
                ...(explicitBranchId ? { branch: explicitBranchId } : {}),
            });
        }

        const price = Number(item.price ?? product?.price ?? 0);
        const quantity = Number(item.quantity) || 1;
        const baseAmount = price * quantity;
        const itemDiscount = Math.min(baseAmount, Math.max(0, Number(item.discount) || 0));
        const vatPercent = Math.max(0, Number(item.vatPercent) || 0);
        const vatAmount = Number(
            item.vatAmount ?? ((Math.max(0, baseAmount - itemDiscount) * vatPercent) / 100)
        );
        const itemTotal = Number(
            item.total ?? Math.max(0, baseAmount - itemDiscount) + vatAmount
        );

        calculatedSubtotal += baseAmount;
        sumItemDiscounts += itemDiscount;
        sumItemVat += vatAmount;

        const itemVendorId = product?.vendor || toObjectId(item.vendor) || explicitVendorId;
        const itemBranchId = product?.branch || toObjectId(item.branch) || explicitBranchId;

        if (itemVendorId) vendorIdMap.set(itemVendorId.toString(), itemVendorId);
        if (itemBranchId) branchIdMap.set(itemBranchId.toString(), itemBranchId);

        validatedItems.push({
            ...(product?._id ? { product: product._id } : {}),
            ...(itemVendorId ? { vendor: itemVendorId } : {}),
            ...(itemBranchId ? { branch: itemBranchId } : {}),
            name: item.name || product?.name || "Apparel Item",
            slug: item.slug || product?.slug,
            sku: item.sku || product?.sku,
            image: item.image || product?.images?.[0],
            price,
            quantity,
            size: item.size,
            color: item.color,
            variant: item.variant || [item.size, item.color].filter(Boolean).join(" / "),
            discount: itemDiscount,
            vatPercent,
            vatAmount,
            total: itemTotal,
        });
    }

    const vendorIds = Array.from(vendorIdMap.values());
    const branchIds = Array.from(branchIdMap.values());
    const orderVendor = explicitVendorId || vendorIds[0];
    const orderBranch = explicitBranchId || branchIds[0];

    const shippingCost = Number(payload.shippingCost ?? payload.deliveryFee ?? 0) || 0;
    const discount =
        payload.discount !== undefined ? Number(payload.discount) || 0 : sumItemDiscounts;
    const tax = payload.tax !== undefined ? Number(payload.tax) || 0 : sumItemVat;

    const computedNet = Math.max(0, calculatedSubtotal - discount + tax + shippingCost);
    const totalAmount =
        source !== "WEBSITE" && payload.totalAmount !== undefined
            ? Number(payload.totalAmount)
            : computedNet;

    const paymentsList = Array.isArray(payload.payments) ? payload.payments : [];
    const sumPayments = paymentsList.reduce(
        (acc: number, p: any) => acc + (Number(p.amount) || 0),
        0
    );
    const paidAmount =
        payload.paidAmount !== undefined ? Number(payload.paidAmount) || 0 : sumPayments;
    const dueAmount =
        payload.dueAmount !== undefined
            ? Math.max(0, Number(payload.dueAmount) || 0)
            : Math.max(0, totalAmount - paidAmount);

    let derivedPaymentStatus: PAYMENT_STATUS = payload.paymentStatus || PAYMENT_STATUS.UNPAID;
    if (!payload.paymentStatus) {
        if (dueAmount <= 0 && totalAmount > 0) {
            derivedPaymentStatus = PAYMENT_STATUS.PAID;
        } else if (paidAmount > 0) {
            derivedPaymentStatus = PAYMENT_STATUS.PARTIAL;
        } else {
            derivedPaymentStatus = PAYMENT_STATUS.UNPAID;
        }
    }

    const defaultStatus =
        source === "DASHBOARD_SALE" || source === "POS"
            ? ORDER_STATUS.DELIVERED
            : ORDER_STATUS.PENDING;
    const derivedStatus: ORDER_STATUS = payload.status || defaultStatus;

    const { salesOrderNumber, invoiceNumber: autoInvNumber } = await generateSequentialCodes(
        orderVendor
    );
    const orderNumber =
        source === "WEBSITE" ? generateWebsiteOrderNumber() : salesOrderNumber;
    const invoiceNumber = payload.invoiceNumber || autoInvNumber;

    const session = await Order.startSession();
    session.startTransaction();

    try {
        const orderData: any = {
            orderNumber,
            invoiceNumber,
            source,
            isGuest: source === "WEBSITE" && !userId,
            deliveryZone,
            orderDate: payload.orderDate ? new Date(payload.orderDate) : new Date(),
            deliveryDate: payload.deliveryDate || payload.orderDate || new Date(),
            items: validatedItems,
            shippingAddress,
            paymentMethod,
            payments: paymentsList,
            subtotal: calculatedSubtotal,
            shippingCost,
            discount,
            tax,
            totalAmount,
            paidAmount,
            dueAmount,
            currencySymbol: payload.currencySymbol || "৳",
            reference: payload.reference || "",
            notes: payload.notes || shippingAddress.notes || "",
            customerCompany: payload.customerCompany || "",
            status: derivedStatus,
            paymentStatus: derivedPaymentStatus,
            ...(explicitCustomerId ? { customer: explicitCustomerId } : {}),
            ...(orderVendor ? { vendor: orderVendor } : {}),
            ...(orderBranch ? { branch: orderBranch } : {}),
            ...(vendorIds.length > 0 ? { vendors: vendorIds } : {}),
            ...(branchIds.length > 0 ? { branches: branchIds } : {}),
        };

        if (userId && source === "WEBSITE") {
            orderData.user = userId;
        }

        const [newOrder] = await Order.create([orderData], { session });

        // Update product & variant stock counts and write inventory ledger
        const touchedWarehouses: Array<Types.ObjectId | string | undefined> = [];
        for (const item of validatedItems) {
            if (!item.product) continue;
            const prod = await Product.findById(item.product).session(session);
            if (!prod) continue;

            const previousStock = Number(prod.stock) || 0;
            if (previousStock < item.quantity) {
                throw new AppError(
                    httpStatus.BAD_REQUEST,
                    `Insufficient stock for "${prod.name}". Only ${previousStock} left in stock.`
                );
            }

            let variantOptionName = "";
            let previousVariantQty: number | undefined;
            let newVariantQty: number | undefined;

            const variantIdx = findMatchingVariantIndex(
                prod.variants,
                item.size,
                item.color,
                item.variant
            );
            const matchedVariant = variantIdx !== -1 ? prod.variants?.[variantIdx] : undefined;
            if (matchedVariant) {
                variantOptionName = matchedVariant.optionName;
                previousVariantQty = Number(matchedVariant.quantity) || 0;
                newVariantQty = Math.max(0, previousVariantQty - item.quantity);
                matchedVariant.quantity = newVariantQty;
            }

            const newStock = Math.max(0, previousStock - item.quantity);
            prod.stock = newStock;
            await prod.save({ session });

            if (prod.vendor) {
                await InventoryService.recordInventoryMovement(
                    {
                        product: prod as any,
                        variantOptionName,
                        vendor: prod.vendor,
                        branch: prod.branch,
                        warehouse: prod.warehouse,
                        warehouseName: prod.warehouseName,
                        type: "SALE",
                        quantityDelta: -item.quantity,
                        previousStock,
                        newStock,
                        previousVariantQty,
                        newVariantQty,
                        unitCost: prod.purchasePrice || 0,
                        referenceType: "ORDER",
                        referenceId: String(newOrder._id),
                        referenceNumber: orderNumber,
                        reason:
                            source === "WEBSITE"
                                ? "Website Order Placed"
                                : "ERP Sales Invoice Created",
                        performedBy: userId ? toObjectId(userId) : undefined,
                        performedByName: shippingAddress.name || "Customer",
                    },
                    session
                );
            }
            if (prod.warehouse) touchedWarehouses.push(prod.warehouse);
        }

        if (touchedWarehouses.length > 0) {
            await InventoryService.syncWarehouseUsedCapacity(touchedWarehouses, session);
        }

        const [payment] = await Payment.create(
            [
                {
                    order: newOrder._id,
                    ...(orderVendor ? { vendor: orderVendor } : {}),
                    ...(orderBranch ? { branch: orderBranch } : {}),
                    transactionId:
                        paymentsList[0]?.transactionId || transactionId,
                    amount: totalAmount,
                    status: derivedPaymentStatus,
                    paymentGatewayData: { paymentMethod, payments: paymentsList },
                },
            ],
            { session }
        );

        const updatedOrder = await Order.findByIdAndUpdate(
            newOrder._id,
            { payment: payment._id },
            { new: true, session }
        )
            .populate("payment")
            .populate("vendor", "name slug shortName email phone address")
            .populate("branch", "branchName branchCode");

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
            const itemSubtotal = Number(item.total ?? item.price * item.quantity);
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
        const crmSource =
            source === "POS"
                ? CUSTOMER_SOURCE.POS
                : source === "DASHBOARD_SALE"
                  ? CUSTOMER_SOURCE.DASHBOARD_MANUAL
                  : userId
                    ? CUSTOMER_SOURCE.WEBSITE_ORDER
                    : CUSTOMER_SOURCE.GUEST_ORDER;

        for (const entry of vendorOrderTotals.values()) {
            await CustomerService.syncVendorCustomer({
                vendorId: entry.vendorId,
                branchId: entry.branchId,
                userId: source === "WEBSITE" ? userId : undefined,
                name: shippingAddress.name,
                email: shippingAddress.email,
                phone: shippingAddress.phone,
                address: shippingAddress.address,
                city: shippingAddress.city,
                country: shippingAddress.country,
                source: crmSource,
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

        // Dispatch PDF invoice emails (Vendor + Customer if customer email exists) & SMS confirmation
        if (paymentMethod !== PAYMENT_METHOD.SSLCOMMERZ && updatedOrder) {
            sendOrderConfirmationEmail(updatedOrder, payment).catch((err: any) => {
                // eslint-disable-next-line no-console
                console.error("Order notification error:", err?.message || err);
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

const getSingleOrder = async (orderIdOrNumber: string, tenant?: ITenantScope) => {
    const cleanRef = decodeURIComponent(orderIdOrNumber).replace(/^#/, "");
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(cleanRef);

    const order = isObjectId
        ? await Order.findById(cleanRef)
              .populate("payment")
              .populate("customer")
              .populate("vendor", "name slug shortName email phone address")
              .populate("branch", "branchName branchCode")
        : await Order.findOne({
              $or: [
                  { orderNumber: cleanRef },
                  { orderNumber: `#${cleanRef}` },
                  { invoiceNumber: cleanRef },
              ],
          })
              .populate("payment")
              .populate("customer")
              .populate("vendor", "name slug shortName email phone address")
              .populate("branch", "branchName branchCode");

    if (!order) {
        throw new AppError(httpStatus.NOT_FOUND, "Order not found");
    }

    assertOrderTenantAccess(order, tenant);

    return order;
};

const getAllOrders = async (query: Record<string, string>, tenant?: ITenantScope) => {
    const tenantBaseFilter = buildOrderTenantBaseFilter(tenant);

    const cleanQuery = { ...query };
    delete cleanQuery.vendor;
    delete cleanQuery.vendorId;
    delete cleanQuery.branch;
    delete cleanQuery.branchId;

    const { startDate, endDate } = cleanQuery;
    delete cleanQuery.startDate;
    delete cleanQuery.endDate;

    const extraConditions: any[] = [];
    if (Object.keys(tenantBaseFilter).length > 0) {
        extraConditions.push(tenantBaseFilter);
    }

    if (startDate || endDate) {
        const createdAtFilter: Record<string, Date> = {};
        if (startDate) {
            const parsedStart = new Date(startDate);
            if (!Number.isNaN(parsedStart.getTime())) createdAtFilter.$gte = parsedStart;
        }
        if (endDate) {
            const parsedEnd = new Date(endDate);
            if (!Number.isNaN(parsedEnd.getTime())) {
                parsedEnd.setHours(23, 59, 59, 999);
                createdAtFilter.$lte = parsedEnd;
            }
        }
        if (Object.keys(createdAtFilter).length > 0) {
            extraConditions.push({ createdAt: createdAtFilter });
        }
    }

    const combinedBaseFilter =
        extraConditions.length === 1
            ? extraConditions[0]
            : extraConditions.length > 1
              ? { $and: extraConditions }
              : {};

    const queryBuilder = new QueryBuilder(
        Order.find(combinedBaseFilter)
            .populate("user", "name email phone address")
            .populate("vendor", "name slug shortName email phone address")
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

const getOrdersSummary = async (query: Record<string, string>, tenant?: ITenantScope) => {
    const baseFilter = buildOrderTenantBaseFilter(tenant);
    const matchFilter: Record<string, any> = { ...baseFilter };

    if (query.status && query.status !== "all") {
        matchFilter.status = query.status;
    }
    if (query.source && query.source !== "all") {
        matchFilter.source = query.source;
    }

    const agg = await Order.aggregate([
        { $match: matchFilter },
        {
            $group: {
                _id: null,
                totalCount: { $sum: 1 },
                totalAmount: { $sum: { $ifNull: ["$totalAmount", 0] } },
                paidCount: {
                    $sum: { $cond: [{ $eq: ["$paymentStatus", PAYMENT_STATUS.PAID] }, 1, 0] },
                },
                paidAmount: {
                    $sum: {
                        $cond: [
                            { $eq: ["$paymentStatus", PAYMENT_STATUS.PAID] },
                            { $ifNull: ["$totalAmount", 0] },
                            0,
                        ],
                    },
                },
                unpaidCount: {
                    $sum: { $cond: [{ $eq: ["$paymentStatus", PAYMENT_STATUS.UNPAID] }, 1, 0] },
                },
                unpaidAmount: {
                    $sum: {
                        $cond: [
                            { $eq: ["$paymentStatus", PAYMENT_STATUS.UNPAID] },
                            { $ifNull: ["$dueAmount", "$totalAmount"] },
                            0,
                        ],
                    },
                },
                partialCount: {
                    $sum: { $cond: [{ $eq: ["$paymentStatus", PAYMENT_STATUS.PARTIAL] }, 1, 0] },
                },
                partialAmount: {
                    $sum: {
                        $cond: [
                            { $eq: ["$paymentStatus", PAYMENT_STATUS.PARTIAL] },
                            { $ifNull: ["$totalAmount", 0] },
                            0,
                        ],
                    },
                },
            },
        },
    ]);

    return (
        agg[0] || {
            totalCount: 0,
            totalAmount: 0,
            paidCount: 0,
            paidAmount: 0,
            unpaidCount: 0,
            unpaidAmount: 0,
            partialCount: 0,
            partialAmount: 0,
        }
    );
};

const updateOrderStatus = async (id: string, status: ORDER_STATUS, tenant?: ITenantScope) => {
    const order = await Order.findById(id);
    if (!order) {
        throw new AppError(httpStatus.NOT_FOUND, "Order not found");
    }

    assertOrderTenantAccess(order, tenant);

    const prevStatus = order.status;
    const isRevertingStock =
        (status === ORDER_STATUS.CANCELLED || status === ORDER_STATUS.RETURNED) &&
        prevStatus !== ORDER_STATUS.CANCELLED &&
        prevStatus !== ORDER_STATUS.RETURNED;

    if (isRevertingStock) {
        await restoreOrderInventory(
            order,
            status === ORDER_STATUS.RETURNED
                ? "Sales Order Returned — Stock Restored"
                : "Order Cancelled — Stock Restored",
            status === ORDER_STATUS.RETURNED ? "RETURN" : "ORDER_CANCEL",
            "Admin",
            tenant?.userId
        );
    }

    const updatedOrder = await Order.findByIdAndUpdate(
        id,
        { status },
        { new: true, runValidators: true }
    )
        .populate("payment")
        .populate("vendor", "name slug shortName email phone address")
        .populate("branch", "branchName branchCode");

    return updatedOrder;
};

const updateOrder = async (id: string, payload: any, tenant?: ITenantScope) => {
    const existing = await Order.findById(id);
    if (!existing) {
        throw new AppError(httpStatus.NOT_FOUND, "Order not found");
    }

    assertOrderTenantAccess(existing, tenant);

    const prevStatus = existing.status;
    const nextStatus = payload.status || prevStatus;
    const isRevertingStock =
        (nextStatus === ORDER_STATUS.CANCELLED || nextStatus === ORDER_STATUS.RETURNED) &&
        prevStatus !== ORDER_STATUS.CANCELLED &&
        prevStatus !== ORDER_STATUS.RETURNED;

    if (isRevertingStock) {
        await restoreOrderInventory(
            existing,
            nextStatus === ORDER_STATUS.RETURNED
                ? "Sales Order Returned — Stock Restored"
                : "Order Cancelled — Stock Restored",
            nextStatus === ORDER_STATUS.RETURNED ? "RETURN" : "ORDER_CANCEL",
            "Admin",
            tenant?.userId
        );
    }

    const updateData: Record<string, any> = {};

    if (payload.shippingAddress) {
        updateData.shippingAddress = {
            ...(existing.shippingAddress as any),
            ...payload.shippingAddress,
        };
    }
    if (payload.customerCompany !== undefined) updateData.customerCompany = payload.customerCompany;
    if (payload.orderDate !== undefined) updateData.orderDate = new Date(payload.orderDate);
    if (payload.deliveryDate !== undefined) updateData.deliveryDate = payload.deliveryDate;
    if (payload.paymentMethod !== undefined) updateData.paymentMethod = payload.paymentMethod;
    if (payload.reference !== undefined) updateData.reference = payload.reference;
    if (payload.notes !== undefined) updateData.notes = payload.notes;
    if (payload.status !== undefined) updateData.status = payload.status;

    const items = Array.isArray(payload.items) ? payload.items : existing.items;
    const subtotal = items.reduce(
        (sum: number, it: any) => sum + Number(it.price || 0) * Number(it.quantity || 1),
        0
    );
    const discount = payload.discount !== undefined ? Number(payload.discount) : existing.discount;
    const tax = payload.tax !== undefined ? Number(payload.tax) : existing.tax || 0;
    const shippingCost =
        payload.shippingCost !== undefined ? Number(payload.shippingCost) : existing.shippingCost;
    const totalAmount = Math.max(0, subtotal - discount + tax + shippingCost);
    const paidAmount =
        payload.paidAmount !== undefined ? Number(payload.paidAmount) : existing.paidAmount || 0;
    const dueAmount = Math.max(0, totalAmount - paidAmount);

    updateData.items = items;
    updateData.subtotal = subtotal;
    updateData.discount = discount;
    updateData.tax = tax;
    updateData.shippingCost = shippingCost;
    updateData.totalAmount = totalAmount;
    updateData.paidAmount = paidAmount;
    updateData.dueAmount = dueAmount;

    if (payload.paymentStatus) {
        updateData.paymentStatus = payload.paymentStatus;
    } else {
        updateData.paymentStatus =
            dueAmount <= 0 && totalAmount > 0
                ? PAYMENT_STATUS.PAID
                : paidAmount > 0
                  ? PAYMENT_STATUS.PARTIAL
                  : PAYMENT_STATUS.UNPAID;
    }

    const updated = await Order.findByIdAndUpdate(id, updateData, {
        new: true,
        runValidators: true,
    })
        .populate("payment")
        .populate("vendor", "name slug shortName email phone address")
        .populate("branch", "branchName branchCode");

    return updated;
};

const deleteOrder = async (id: string, tenant?: ITenantScope) => {
    const order = await Order.findById(id);
    if (!order) {
        throw new AppError(httpStatus.NOT_FOUND, "Order not found");
    }

    assertOrderTenantAccess(order, tenant);

    if (
        order.status !== ORDER_STATUS.CANCELLED &&
        order.status !== ORDER_STATUS.RETURNED
    ) {
        await restoreOrderInventory(
            order,
            "Sales Order Deleted — Stock Restored",
            "ORDER_CANCEL",
            "Admin",
            tenant?.userId
        );
    }

    await Order.findByIdAndDelete(id);
    await Payment.deleteMany({ order: order._id });
    return null;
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

    if (order.status === ORDER_STATUS.CANCELLED) {
        throw new AppError(httpStatus.BAD_REQUEST, "Order is already cancelled.");
    }

    if (order.status === ORDER_STATUS.SHIPPED || order.status === ORDER_STATUS.DELIVERED) {
        throw new AppError(
            httpStatus.BAD_REQUEST,
            `Cannot cancel an order that is already ${order.status.toLowerCase()}`
        );
    }

    await restoreOrderInventory(
        order,
        "Order Cancelled — Stock Restored",
        "ORDER_CANCEL",
        isAdmin ? "Admin" : "Customer",
        tenant?.userId || userId
    );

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

const getOrderInvoicePdf = async (orderIdOrNumber: string, tenant?: ITenantScope) => {
    const order = await getSingleOrder(orderIdOrNumber, tenant);
    const pdfBuffer = await generateOrderInvoicePdf(order, order.payment);
    return {
        orderNumber: order.orderNumber,
        pdfBuffer,
    };
};

const sendOrderInvoiceEmailManual = async (
    orderIdOrNumber: string,
    recipientEmail?: string,
    tenant?: ITenantScope
) => {
    const order = await getSingleOrder(orderIdOrNumber, tenant);

    if (recipientEmail?.trim()) {
        if (!isValidEmail(recipientEmail)) {
            throw new AppError(httpStatus.BAD_REQUEST, "Invalid email address provided.");
        }
        const { invoiceData } = await buildOrderInvoiceData(order, order.payment);
        const pdfBuffer = await generatePdf(invoiceData);
        const safeBrand = (invoiceData.brandName || "Invoice").replace(/[^A-Za-z0-9_-]/g, "");
        await dispatchOrderEmailToRecipient({
            recipientEmail: recipientEmail.trim(),
            subject: `[${invoiceData.brandName || "ARVYNO"}] Invoice #${order.invoiceNumber || order.orderNumber}`,
            invoiceData,
            order,
            attachments: [
                {
                    filename: `${safeBrand}-Invoice-${order.orderNumber}.pdf`,
                    content: pdfBuffer,
                    contentType: "application/pdf",
                },
            ],
        });
        return { sentTo: [recipientEmail.trim()] };
    }

    const res = await sendOrderConfirmationEmail(order, order.payment);
    return res;
};

const sendOrderSmsManual = async (
    orderIdOrNumber: string,
    recipientPhone?: string,
    message?: string,
    tenant?: ITenantScope
) => {
    const order = await getSingleOrder(orderIdOrNumber, tenant);
    const brandName = (order.vendor as any)?.name || "ARVYNO";
    return sendOrderConfirmationSms(order, recipientPhone, message, brandName);
};

export const OrderService = {
    createOrder,
    getUserOrders,
    getSingleOrder,
    getAllOrders,
    getOrdersSummary,
    updateOrderStatus,
    updateOrder,
    deleteOrder,
    cancelOrder,
    getOrderInvoicePdf,
    sendOrderInvoiceEmailManual,
    sendOrderSmsManual,
};
