/* eslint-disable @typescript-eslint/no-explicit-any */
import httpStatus from "http-status-codes";
import { ClientSession, Types } from "mongoose";
import AppError from "../../errorHelpers/AppError";
import { QueryBuilder } from "../../utils/QueryBuilder";
import {
    assertDocumentTenantAccess,
    buildTenantMongoFilter,
    ITenantScope,
    toObjectId,
} from "../../utils/tenantScope";
import { Branch } from "../branch/branch.model";
import { Order } from "../order/order.model";
import { customerSearchableFields } from "./customer.constant";
import { CUSTOMER_SOURCE, ICustomer } from "./customer.interface";
import { Customer } from "./customer.model";

const generateCustomerCode = async (vendorId: Types.ObjectId, session?: ClientSession) => {
    const query = Customer.countDocuments({ vendor: vendorId });
    if (session) query.session(session);
    const count = await query;
    const suffix = String(count + 1).padStart(4, "0");
    return `CUS-${suffix}-${Math.floor(100 + Math.random() * 900)}`;
};

export interface ISyncVendorCustomerInput {
    vendorId: Types.ObjectId | string;
    branchId?: Types.ObjectId | string;
    userId?: Types.ObjectId | string;
    name?: string;
    email?: string;
    phone?: string;
    address?: string;
    city?: string;
    country?: string;
    source: CUSTOMER_SOURCE;
    orderAmountDelta?: number;
    orderCountDelta?: number;
    orderNumber?: string;
    session?: ClientSession;
}

/**
 * Creates or updates a vendor-scoped Customer CRM record automatically when a buyer
 * registers, signs in on a storefront, or creates/cancels an order.
 */
const syncVendorCustomer = async (input: ISyncVendorCustomerInput) => {
    const vendorObjectId = toObjectId(input.vendorId);
    if (!vendorObjectId) return null;

    const branchObjectId = toObjectId(input.branchId);
    const userObjectId = toObjectId(input.userId);
    const normalizedEmail = input.email?.trim().toLowerCase() || undefined;
    const normalizedPhone = input.phone?.trim() || undefined;

    if (!userObjectId && !normalizedEmail && !normalizedPhone) {
        return null;
    }

    const matchOr: Record<string, any>[] = [];
    if (userObjectId) matchOr.push({ user: userObjectId });
    if (normalizedEmail) matchOr.push({ email: normalizedEmail });
    if (normalizedPhone) matchOr.push({ phone: normalizedPhone });

    const existingQuery = Customer.findOne({
        vendor: vendorObjectId,
        isDeleted: { $ne: true },
        $or: matchOr,
    });
    if (input.session) existingQuery.session(input.session);
    const existing = await existingQuery;

    if (existing) {
        const updateSet: Record<string, any> = {};
        if (userObjectId && !existing.user) updateSet.user = userObjectId;
        if (branchObjectId && !existing.branch) updateSet.branch = branchObjectId;
        if (input.name?.trim() && (!existing.name || existing.name === "Guest Customer")) {
            updateSet.name = input.name.trim();
        }
        if (normalizedEmail && !existing.email) updateSet.email = normalizedEmail;
        if (normalizedPhone && !existing.phone) updateSet.phone = normalizedPhone;
        if (input.address?.trim()) updateSet.address = input.address.trim();
        if (input.city?.trim()) updateSet.city = input.city.trim();
        if (input.country?.trim()) updateSet.country = input.country.trim();
        if (input.orderNumber) {
            updateSet.lastOrderNumber = input.orderNumber;
            updateSet.lastOrderAt = new Date();
        }

        const nextOrders = Math.max(0, (existing.totalOrders || 0) + (input.orderCountDelta || 0));
        const nextSpent = Math.max(0, (existing.totalSpent || 0) + (input.orderAmountDelta || 0));
        updateSet.totalOrders = nextOrders;
        updateSet.totalSpent = nextSpent;

        return Customer.findByIdAndUpdate(
            existing._id,
            { $set: updateSet },
            { new: true, session: input.session }
        );
    }

    const customerCode = await generateCustomerCode(vendorObjectId, input.session);
    const [created] = await Customer.create(
        [
            {
                customerCode,
                vendor: vendorObjectId,
                ...(branchObjectId ? { branch: branchObjectId } : {}),
                ...(userObjectId ? { user: userObjectId } : {}),
                name: input.name?.trim() || normalizedEmail || normalizedPhone || "Customer",
                ...(normalizedEmail ? { email: normalizedEmail } : {}),
                ...(normalizedPhone ? { phone: normalizedPhone } : {}),
                ...(input.address?.trim() ? { address: input.address.trim() } : {}),
                ...(input.city?.trim() ? { city: input.city.trim() } : {}),
                country: input.country?.trim() || "Bangladesh",
                source: input.source,
                totalOrders: Math.max(0, input.orderCountDelta || 0),
                totalSpent: Math.max(0, input.orderAmountDelta || 0),
                ...(input.orderNumber ? { lastOrderNumber: input.orderNumber, lastOrderAt: new Date() } : {}),
                status: "Active",
            },
        ],
        { session: input.session }
    );

    return created;
};

const createCustomer = async (payload: Partial<ICustomer>, tenant?: ITenantScope) => {
    let vendorId = tenant?.isPlatformAdmin
        ? toObjectId(payload.vendor) || tenant?.vendorId
        : tenant?.vendorId || toObjectId(payload.vendor);
    const branchId = tenant?.branchId || toObjectId(payload.branch);

    if (branchId) {
        const branch = await Branch.findOne({ _id: branchId, isDeleted: { $ne: true } });
        if (!branch) {
            throw new AppError(httpStatus.NOT_FOUND, "Selected branch not found.");
        }
        if (vendorId && !branch.vendor.equals(vendorId)) {
            throw new AppError(
                httpStatus.FORBIDDEN,
                "Selected branch does not belong to this company/vendor."
            );
        }
        vendorId = vendorId || branch.vendor;
    }

    if (!vendorId) {
        throw new AppError(
            httpStatus.BAD_REQUEST,
            "Company/Vendor context is required to create a customer."
        );
    }

    const email = payload.email?.trim().toLowerCase() || undefined;
    const phone = payload.phone?.trim() || undefined;

    if (email || phone) {
        const dupOr: Record<string, any>[] = [];
        if (email) dupOr.push({ email });
        if (phone) dupOr.push({ phone });
        const duplicate = await Customer.findOne({
            vendor: vendorId,
            isDeleted: { $ne: true },
            $or: dupOr,
        });
        if (duplicate) {
            throw new AppError(
                httpStatus.CONFLICT,
                "A customer with this email or phone already exists for this company."
            );
        }
    }

    const customerCode = await generateCustomerCode(vendorId);

    const created = await Customer.create({
        ...payload,
        customerCode,
        vendor: vendorId,
        ...(branchId ? { branch: branchId } : {}),
        ...(email ? { email } : { email: undefined }),
        ...(phone ? { phone } : { phone: undefined }),
        source: payload.source || CUSTOMER_SOURCE.DASHBOARD_MANUAL,
        totalOrders: 0,
        totalSpent: 0,
    });

    return Customer.findById(created._id)
        .populate("vendor", "name slug shortName")
        .populate("branch", "branchName branchCode")
        .populate("user", "name email role");
};

const getAllCustomers = async (query: Record<string, string>, tenant?: ITenantScope) => {
    const tenantFilter = buildTenantMongoFilter(tenant, {
        allowUnassignedBranchForVendor: true,
    });

    const baseFilter: Record<string, any> = {
        isDeleted: { $ne: true },
        ...tenantFilter,
    };

    const cleanQuery = { ...query };
    delete cleanQuery.vendor;
    delete cleanQuery.vendorId;
    delete cleanQuery.branch;
    delete cleanQuery.branchId;

    const queryBuilder = new QueryBuilder(
        Customer.find(baseFilter)
            .populate("vendor", "name slug shortName")
            .populate("branch", "branchName branchCode")
            .populate("user", "name email isActive isVerified"),
        cleanQuery
    );

    const customersQuery = queryBuilder
        .search(customerSearchableFields)
        .filter()
        .sort()
        .fields()
        .paginate();

    const [data, meta] = await Promise.all([
        customersQuery.build(),
        queryBuilder.getMeta(),
    ]);

    return { data, meta };
};

const getSingleCustomer = async (id: string, tenant?: ITenantScope) => {
    const customer = await Customer.findOne({ _id: id, isDeleted: { $ne: true } })
        .populate("vendor", "name slug shortName")
        .populate("branch", "branchName branchCode")
        .populate("user", "name email phone isActive");

    assertDocumentTenantAccess(customer, tenant, "Customer");
    return customer;
};

const getCustomerOrders = async (id: string, tenant?: ITenantScope) => {
    const customer = await Customer.findOne({ _id: id, isDeleted: { $ne: true } });
    assertDocumentTenantAccess(customer, tenant, "Customer");
    if (!customer) {
        throw new AppError(httpStatus.NOT_FOUND, "Customer not found.");
    }

    const customerMatchOr: Record<string, any>[] = [];
    if (customer.user) customerMatchOr.push({ user: customer.user });
    if (customer.email) customerMatchOr.push({ "shippingAddress.email": customer.email });
    if (customer.phone) customerMatchOr.push({ "shippingAddress.phone": customer.phone });

    if (customerMatchOr.length === 0) {
        return [];
    }

    const vendorFilter = {
        $or: [
            { vendor: customer.vendor },
            { vendors: customer.vendor },
            { "items.vendor": customer.vendor },
        ],
    };

    return Order.find({
        $and: [vendorFilter, { $or: customerMatchOr }],
    })
        .sort({ createdAt: -1 })
        .limit(50)
        .populate("payment");
};

const updateCustomer = async (
    id: string,
    payload: Partial<ICustomer>,
    tenant?: ITenantScope
) => {
    const existing = await Customer.findOne({ _id: id, isDeleted: { $ne: true } });
    assertDocumentTenantAccess(existing, tenant, "Customer");
    if (!existing) {
        throw new AppError(httpStatus.NOT_FOUND, "Customer not found.");
    }

    const email = payload.email?.trim().toLowerCase();
    const phone = payload.phone?.trim();

    if (email || phone) {
        const dupOr: Record<string, any>[] = [];
        if (email) dupOr.push({ email });
        if (phone) dupOr.push({ phone });
        const duplicate = await Customer.findOne({
            _id: { $ne: id },
            vendor: existing.vendor,
            isDeleted: { $ne: true },
            $or: dupOr,
        });
        if (duplicate) {
            throw new AppError(
                httpStatus.CONFLICT,
                "Another customer with this email or phone already exists for this company."
            );
        }
    }

    const updated = await Customer.findByIdAndUpdate(
        id,
        {
            ...payload,
            ...(payload.email !== undefined ? { email: email || undefined } : {}),
            ...(payload.phone !== undefined ? { phone: phone || undefined } : {}),
        },
        { new: true, runValidators: true }
    )
        .populate("vendor", "name slug shortName")
        .populate("branch", "branchName branchCode")
        .populate("user", "name email isActive");

    return updated;
};

const deleteCustomer = async (id: string, tenant?: ITenantScope) => {
    const existing = await Customer.findOne({ _id: id, isDeleted: { $ne: true } });
    assertDocumentTenantAccess(existing, tenant, "Customer");
    if (!existing) {
        throw new AppError(httpStatus.NOT_FOUND, "Customer not found.");
    }

    await Customer.findByIdAndUpdate(id, {
        isDeleted: true,
        status: "Inactive",
    });

    return null;
};

export const CustomerService = {
    syncVendorCustomer,
    createCustomer,
    getAllCustomers,
    getSingleCustomer,
    getCustomerOrders,
    updateCustomer,
    deleteCustomer,
};
