/* eslint-disable @typescript-eslint/no-explicit-any */
import httpStatus from "http-status-codes";
import mongoose, { ClientSession, Types } from "mongoose";
import AppError from "../../errorHelpers/AppError";
import {
    assertDocumentTenantAccess,
    buildTenantMongoFilter,
    ITenantScope,
    toObjectId,
} from "../../utils/tenantScope";
import { Branch } from "../branch/branch.model";
import { IProduct } from "../product/product.interface";
import { Product } from "../product/product.model";
import { Warehouse } from "../warehouse/warehouse.model";
import { inventoryMovementSearchableFields } from "./inventory.constant";
import {
    IAdjustStockPayload,
    IInventoryMovement,
    InventoryMovementType,
    InventoryReferenceType,
    ITransferStockPayload,
} from "./inventory.interface";
import { InventoryMovement } from "./inventory.model";

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const generateMovementCode = async (vendorId: Types.ObjectId, offset = 0) => {
    const count = await InventoryMovement.countDocuments({ vendor: vendorId });
    return `#MOV${String(count + 1 + offset).padStart(5, "0")}`;
};

const syncWarehouseUsedCapacity = async (
    warehouseIds: Array<Types.ObjectId | string | undefined | null>,
    session?: ClientSession
) => {
    const uniqueIds = Array.from(
        new Set(
            warehouseIds
                .map((id) => (id ? String(id) : ""))
                .filter((id) => /^[0-9a-fA-F]{24}$/.test(id))
        )
    ).map((id) => new Types.ObjectId(id));

    if (uniqueIds.length === 0) return;

    const aggregateQuery = Product.aggregate([
        { $match: { warehouse: { $in: uniqueIds } } },
        { $group: { _id: "$warehouse", totalUnits: { $sum: { $ifNull: ["$stock", 0] } } } },
    ]);
    if (session) aggregateQuery.session(session);

    const totals = await aggregateQuery;
    const totalMap = new Map<string, number>();
    for (const row of totals) {
        totalMap.set(String(row._id), Number(row.totalUnits) || 0);
    }

    await Promise.all(
        uniqueIds.map((whId) =>
            Warehouse.findByIdAndUpdate(
                whId,
                { used: totalMap.get(String(whId)) || 0 },
                session ? { session } : {}
            )
        )
    );
};

interface IRecordMovementParams {
    product: Partial<IProduct> & { _id: Types.ObjectId; name: string };
    variantOptionName?: string;
    vendor: Types.ObjectId;
    branch?: Types.ObjectId;
    warehouse?: Types.ObjectId | string;
    warehouseName?: string;
    toWarehouse?: Types.ObjectId | string;
    toWarehouseName?: string;
    toBranch?: Types.ObjectId | string;
    type: InventoryMovementType;
    quantityDelta: number;
    previousStock: number;
    newStock: number;
    previousVariantQty?: number;
    newVariantQty?: number;
    unitCost?: number;
    referenceType: InventoryReferenceType;
    referenceId?: string;
    referenceNumber?: string;
    reason?: string;
    notes?: string;
    performedBy?: Types.ObjectId;
    performedByName?: string;
    codeOffset?: number;
}

const recordInventoryMovement = async (
    params: IRecordMovementParams,
    session?: ClientSession
) => {
    const movementCode = await generateMovementCode(params.vendor, params.codeOffset || 0);
    const unitCost = Number(params.unitCost ?? params.product.purchasePrice ?? 0) || 0;
    const totalValue = Math.abs(params.quantityDelta) * unitCost;

    const whId = toObjectId(params.warehouse);
    const toWhId = toObjectId(params.toWarehouse);
    const toBranchObjId = toObjectId(params.toBranch);

    const payload: IInventoryMovement = {
        movementCode,
        product: params.product._id,
        productName: params.product.name,
        sku: params.product.sku || "",
        variantOptionName: params.variantOptionName || "",
        vendor: params.vendor,
        ...(params.branch ? { branch: params.branch } : {}),
        ...(whId ? { warehouse: whId } : {}),
        warehouseName: params.warehouseName || params.product.warehouseName || "",
        ...(toWhId ? { toWarehouse: toWhId } : {}),
        toWarehouseName: params.toWarehouseName || "",
        ...(toBranchObjId ? { toBranch: toBranchObjId } : {}),
        type: params.type,
        quantityDelta: params.quantityDelta,
        previousStock: Math.max(0, params.previousStock),
        newStock: Math.max(0, params.newStock),
        ...(params.previousVariantQty !== undefined
            ? { previousVariantQty: params.previousVariantQty }
            : {}),
        ...(params.newVariantQty !== undefined
            ? { newVariantQty: params.newVariantQty }
            : {}),
        unitCost,
        totalValue,
        referenceType: params.referenceType,
        referenceId: params.referenceId || "",
        referenceNumber: params.referenceNumber || movementCode,
        reason: params.reason || "",
        notes: params.notes || "",
        ...(params.performedBy ? { performedBy: params.performedBy } : {}),
        performedByName: params.performedByName || "System",
    };

    if (session) {
        const [created] = await InventoryMovement.create([payload], { session });
        return created;
    }
    return InventoryMovement.create(payload);
};

const getInventoryList = async (query: Record<string, string>, tenant?: ITenantScope) => {
    const tenantFilter = buildTenantMongoFilter(tenant, {
        allowUnassignedBranchForVendor: true,
    });

    const filter: Record<string, any> = { ...tenantFilter };

    if (query.warehouse && query.warehouse !== "all") {
        const whObjId = toObjectId(query.warehouse);
        if (whObjId) {
            filter.warehouse = whObjId;
        } else {
            filter.warehouseName = query.warehouse;
        }
    }

    if (query.category && query.category !== "all") {
        filter.category = query.category;
    }

    if (query.brand && query.brand !== "all") {
        const brandObjId = toObjectId(query.brand);
        if (brandObjId) {
            filter.brand = brandObjId;
        } else {
            filter.brandName = query.brand;
        }
    }

    if (query.status && query.status !== "all") {
        filter.status = query.status;
    }

    if (query.search?.trim()) {
        const regex = new RegExp(escapeRegex(query.search.trim()), "i");
        filter.$or = [
            { name: regex },
            { sku: regex },
            { barcode: regex },
            { model: regex },
            { category: regex },
            { brandName: regex },
            { warehouseName: regex },
        ];
    }

    if (query.startDate || query.endDate) {
        const createdAtFilter: Record<string, Date> = {};
        if (query.startDate) {
            const parsedStart = new Date(query.startDate);
            if (!Number.isNaN(parsedStart.getTime())) createdAtFilter.$gte = parsedStart;
        }
        if (query.endDate) {
            const parsedEnd = new Date(query.endDate);
            if (!Number.isNaN(parsedEnd.getTime())) {
                parsedEnd.setHours(23, 59, 59, 999);
                createdAtFilter.$lte = parsedEnd;
            }
        }
        if (Object.keys(createdAtFilter).length > 0) {
            filter.createdAt = createdAtFilter;
        }
    }

    // Aggregate summary BEFORE applying stockStatus filter so cards show complete branch picture
    const summaryAgg = await Product.aggregate([
        { $match: filter },
        {
            $project: {
                stock: { $ifNull: ["$stock", 0] },
                alertQuantity: { $ifNull: ["$alertQuantity", 10] },
                purchasePrice: { $ifNull: ["$purchasePrice", 0] },
                price: { $ifNull: ["$price", 0] },
            },
        },
        {
            $group: {
                _id: null,
                totalProducts: { $sum: 1 },
                totalUnits: { $sum: "$stock" },
                inStockCount: {
                    $sum: { $cond: [{ $gt: ["$stock", "$alertQuantity"] }, 1, 0] },
                },
                lowStockCount: {
                    $sum: {
                        $cond: [
                            { $and: [{ $gt: ["$stock", 0] }, { $lte: ["$stock", "$alertQuantity"] }] },
                            1,
                            0,
                        ],
                    },
                },
                outOfStockCount: {
                    $sum: { $cond: [{ $lte: ["$stock", 0] }, 1, 0] },
                },
                totalCostValue: {
                    $sum: { $multiply: ["$stock", "$purchasePrice"] },
                },
                totalRetailValue: {
                    $sum: { $multiply: ["$stock", "$price"] },
                },
            },
        },
    ]);

    const summary = summaryAgg[0] || {
        totalProducts: 0,
        totalUnits: 0,
        inStockCount: 0,
        lowStockCount: 0,
        outOfStockCount: 0,
        totalCostValue: 0,
        totalRetailValue: 0,
    };

    if (query.stockStatus && query.stockStatus !== "all") {
        if (query.stockStatus === "out_of_stock") {
            filter.stock = { $lte: 0 };
        } else if (query.stockStatus === "low_stock") {
            filter.$expr = {
                $and: [
                    { $gt: ["$stock", 0] },
                    { $lte: ["$stock", { $ifNull: ["$alertQuantity", 10] }] },
                ],
            };
        } else if (query.stockStatus === "in_stock") {
            filter.$expr = {
                $gt: ["$stock", { $ifNull: ["$alertQuantity", 10] }],
            };
        }
    }

    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(500, Math.max(1, Number(query.limit) || 20));
    const skip = (page - 1) * limit;

    let sortObj: Record<string, 1 | -1> = { createdAt: -1 };
    switch (query.sort) {
        case "stock-asc":
            sortObj = { stock: 1, name: 1 };
            break;
        case "stock-desc":
            sortObj = { stock: -1, name: 1 };
            break;
        case "name-asc":
            sortObj = { name: 1 };
            break;
        case "name-desc":
            sortObj = { name: -1 };
            break;
        case "updated-desc":
            sortObj = { updatedAt: -1 };
            break;
    }

    const [rawItems, total] = await Promise.all([
        Product.find(filter)
            .populate("vendor", "name slug shortName")
            .populate("branch", "branchName branchCode")
            .populate("brand", "name slug logo")
            .populate("warehouse", "warehouseCode name")
            .sort(sortObj)
            .skip(skip)
            .limit(limit)
            .lean(),
        Product.countDocuments(filter),
    ]);

    const items = rawItems.map((p: any) => {
        const stock = Number(p.stock) || 0;
        const alertQty = Number(p.alertQuantity ?? 10);
        const stockStatus =
            stock <= 0 ? "out_of_stock" : stock <= alertQty ? "low_stock" : "in_stock";
        return {
            ...p,
            stockStatus,
            costValue: stock * (Number(p.purchasePrice) || 0),
            retailValue: stock * (Number(p.price) || 0),
        };
    });

    return {
        data: {
            items,
            summary: {
                totalProducts: summary.totalProducts,
                totalUnits: summary.totalUnits,
                inStockCount: summary.inStockCount,
                lowStockCount: summary.lowStockCount,
                outOfStockCount: summary.outOfStockCount,
                totalCostValue: summary.totalCostValue,
                totalRetailValue: summary.totalRetailValue,
            },
        },
        meta: {
            page,
            limit,
            total,
            totalPage: Math.max(1, Math.ceil(total / limit)),
        },
    };
};

const getLowStockAlerts = async (query: Record<string, string>, tenant?: ITenantScope) => {
    const tenantFilter = buildTenantMongoFilter(tenant, {
        allowUnassignedBranchForVendor: true,
    });

    const filter: Record<string, any> = {
        ...tenantFilter,
        $expr: {
            $lte: [{ $ifNull: ["$stock", 0] }, { $ifNull: ["$alertQuantity", 10] }],
        },
    };

    if (query.warehouse && query.warehouse !== "all") {
        const whObjId = toObjectId(query.warehouse);
        if (whObjId) filter.warehouse = whObjId;
    }

    if (query.category && query.category !== "all") {
        filter.category = query.category;
    }

    if (query.severity === "out_of_stock") {
        filter.stock = { $lte: 0 };
    } else if (query.severity === "low_stock") {
        filter.$expr = {
            $and: [
                { $gt: ["$stock", 0] },
                { $lte: ["$stock", { $ifNull: ["$alertQuantity", 10] }] },
            ],
        };
    }

    if (query.search?.trim()) {
        const regex = new RegExp(escapeRegex(query.search.trim()), "i");
        filter.$or = [
            { name: regex },
            { sku: regex },
            { category: regex },
            { warehouseName: regex },
        ];
    }

    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(200, Math.max(1, Number(query.limit) || 25));
    const skip = (page - 1) * limit;

    const [rawItems, total] = await Promise.all([
        Product.find(filter)
            .populate("vendor", "name slug shortName")
            .populate("branch", "branchName branchCode")
            .populate("brand", "name slug")
            .populate("warehouse", "warehouseCode name")
            .sort({ stock: 1, updatedAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),
        Product.countDocuments(filter),
    ]);

    const items = rawItems.map((p: any) => {
        const stock = Number(p.stock) || 0;
        const alertQty = Number(p.alertQuantity ?? 10);
        return {
            ...p,
            stockStatus: stock <= 0 ? "out_of_stock" : "low_stock",
            deficit: Math.max(0, alertQty - stock),
        };
    });

    return {
        data: items,
        meta: {
            page,
            limit,
            total,
            totalPage: Math.max(1, Math.ceil(total / limit)),
        },
    };
};

const getInventoryMovements = async (query: Record<string, string>, tenant?: ITenantScope) => {
    const tenantFilter = buildTenantMongoFilter(tenant, {
        allowUnassignedBranchForVendor: true,
    });

    const filter: Record<string, any> = { ...tenantFilter };

    if (query.type && query.type !== "all") {
        filter.type = query.type;
    }

    if (query.product && toObjectId(query.product)) {
        filter.product = toObjectId(query.product);
    }

    if (query.warehouse && query.warehouse !== "all" && toObjectId(query.warehouse)) {
        const whId = toObjectId(query.warehouse);
        filter.$or = [{ warehouse: whId }, { toWarehouse: whId }];
    }

    if (query.search?.trim()) {
        const regex = new RegExp(escapeRegex(query.search.trim()), "i");
        filter.$and = [
            ...(filter.$and || []),
            {
                $or: inventoryMovementSearchableFields.map((field) => ({
                    [field]: regex,
                })),
            },
        ];
    }

    if (query.startDate || query.endDate) {
        const createdAtFilter: Record<string, Date> = {};
        if (query.startDate) {
            const parsedStart = new Date(query.startDate);
            if (!Number.isNaN(parsedStart.getTime())) createdAtFilter.$gte = parsedStart;
        }
        if (query.endDate) {
            const parsedEnd = new Date(query.endDate);
            if (!Number.isNaN(parsedEnd.getTime())) {
                parsedEnd.setHours(23, 59, 59, 999);
                createdAtFilter.$lte = parsedEnd;
            }
        }
        if (Object.keys(createdAtFilter).length > 0) {
            filter.createdAt = createdAtFilter;
        }
    }

    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(200, Math.max(1, Number(query.limit) || 20));
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
        InventoryMovement.find(filter)
            .populate("product", "name slug sku images")
            .populate("vendor", "name shortName")
            .populate("branch", "branchName branchCode")
            .populate("toBranch", "branchName branchCode")
            .populate("warehouse", "warehouseCode name")
            .populate("toWarehouse", "warehouseCode name")
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),
        InventoryMovement.countDocuments(filter),
    ]);

    return {
        data: items,
        meta: {
            page,
            limit,
            total,
            totalPage: Math.max(1, Math.ceil(total / limit)),
        },
    };
};

const adjustStock = async (
    payload: IAdjustStockPayload,
    actor: { userId?: string; name?: string },
    tenant?: ITenantScope
) => {
    const productId = toObjectId(payload.productId);
    if (!productId) {
        throw new AppError(httpStatus.BAD_REQUEST, "Valid product ID is required.");
    }

    const qty = Math.trunc(Number(payload.quantity));
    if (Number.isNaN(qty) || qty < 0) {
        throw new AppError(httpStatus.BAD_REQUEST, "Quantity must be zero or positive.");
    }
    if (payload.action !== "set" && qty <= 0) {
        throw new AppError(httpStatus.BAD_REQUEST, "Quantity must be at least 1 for add or deduct.");
    }

    const session = await mongoose.startSession();
    session.startTransaction();

    try {
        const product = await Product.findById(productId).session(session);
        if (!product) {
            throw new AppError(httpStatus.NOT_FOUND, "Product not found.");
        }

        assertDocumentTenantAccess(product, tenant, "Product");
        if (!product.vendor) {
            throw new AppError(httpStatus.BAD_REQUEST, "Product is missing vendor assignment.");
        }

        const previousStock = Number(product.stock) || 0;
        const affectedWarehouseIds: Array<Types.ObjectId | string | undefined> = [
            product.warehouse,
        ];

        if (payload.warehouseId) {
            const whId = toObjectId(payload.warehouseId);
            if (!whId) {
                throw new AppError(httpStatus.BAD_REQUEST, "Invalid warehouse selected.");
            }
            const wh = await Warehouse.findOne({
                _id: whId,
                vendor: product.vendor,
                isDeleted: { $ne: true },
            }).session(session);
            if (!wh) {
                throw new AppError(httpStatus.NOT_FOUND, "Selected warehouse not found for this vendor.");
            }
            product.warehouse = wh._id;
            product.warehouseName = wh.name;
            affectedWarehouseIds.push(wh._id);
        }

        let previousVariantQty: number | undefined;
        let newVariantQty: number | undefined;
        let newStock = previousStock;
        let variantNameUsed = "";

        if (payload.variantOptionName && Array.isArray(product.variants) && product.variants.length > 0) {
            const targetIdx = product.variants.findIndex(
                (v) => v.optionName.toLowerCase() === payload.variantOptionName?.trim().toLowerCase()
            );
            if (targetIdx === -1) {
                throw new AppError(
                    httpStatus.BAD_REQUEST,
                    `Variant "${payload.variantOptionName}" not found on this product.`
                );
            }

            const variant = product.variants[targetIdx];
            variantNameUsed = variant.optionName;
            previousVariantQty = Number(variant.quantity) || 0;

            if (payload.action === "add") {
                newVariantQty = previousVariantQty + qty;
            } else if (payload.action === "deduct") {
                if (previousVariantQty < qty) {
                    throw new AppError(
                        httpStatus.BAD_REQUEST,
                        `Insufficient variant stock for ${variant.optionName} (available: ${previousVariantQty}, requested deduction: ${qty}).`
                    );
                }
                newVariantQty = previousVariantQty - qty;
            } else {
                newVariantQty = qty;
            }

            product.variants[targetIdx].quantity = newVariantQty;
            newStock = product.variants.reduce((sum, v) => sum + Math.max(0, Number(v.quantity) || 0), 0);
        } else {
            if (payload.action === "add") {
                newStock = previousStock + qty;
            } else if (payload.action === "deduct") {
                if (previousStock < qty) {
                    throw new AppError(
                        httpStatus.BAD_REQUEST,
                        `Insufficient stock for ${product.name} (available: ${previousStock}, requested deduction: ${qty}).`
                    );
                }
                newStock = previousStock - qty;
            } else {
                newStock = qty;
            }

            if (Array.isArray(product.variants) && product.variants.length === 1) {
                product.variants[0].quantity = newStock;
            }
        }

        const quantityDelta = newStock - previousStock;
        product.stock = newStock;
        if (payload.unitCost !== undefined && payload.unitCost >= 0) {
            product.purchasePrice = Number(payload.unitCost);
        }

        await product.save({ session });

        let resolvedType: InventoryMovementType = payload.movementType || "ADJUSTMENT_IN";
        if (!payload.movementType) {
            resolvedType = quantityDelta < 0 ? "ADJUSTMENT_OUT" : "ADJUSTMENT_IN";
        } else if (payload.action === "deduct" && resolvedType === "ADJUSTMENT_IN") {
            resolvedType = "ADJUSTMENT_OUT";
        } else if (payload.action === "add" && resolvedType === "ADJUSTMENT_OUT") {
            resolvedType = "ADJUSTMENT_IN";
        }

        const movement = await recordInventoryMovement(
            {
                product: product as any,
                variantOptionName: variantNameUsed,
                vendor: product.vendor,
                branch: product.branch,
                warehouse: product.warehouse,
                warehouseName: product.warehouseName,
                type: resolvedType,
                quantityDelta,
                previousStock,
                newStock,
                previousVariantQty,
                newVariantQty,
                unitCost: Number(payload.unitCost ?? product.purchasePrice ?? 0),
                referenceType: "MANUAL",
                reason: payload.reason || (quantityDelta >= 0 ? "Stock Replenishment" : "Stock Deduction"),
                notes: payload.notes || "",
                performedBy: toObjectId(actor.userId),
                performedByName: actor.name || "Admin",
            },
            session
        );

        await syncWarehouseUsedCapacity(affectedWarehouseIds, session);
        await session.commitTransaction();

        const updatedProduct = await Product.findById(product._id)
            .populate("vendor", "name slug shortName")
            .populate("branch", "branchName branchCode")
            .populate("brand", "name slug logo")
            .populate("warehouse", "warehouseCode name");

        return { product: updatedProduct, movement };
    } catch (error) {
        await session.abortTransaction();
        throw error;
    } finally {
        session.endSession();
    }
};

const transferStock = async (
    payload: ITransferStockPayload,
    actor: { userId?: string; name?: string },
    tenant?: ITenantScope
) => {
    const productId = toObjectId(payload.productId);
    if (!productId) {
        throw new AppError(httpStatus.BAD_REQUEST, "Valid source product ID is required.");
    }

    const session = await mongoose.startSession();
    session.startTransaction();

    try {
        const sourceProduct = await Product.findById(productId).session(session);
        if (!sourceProduct) {
            throw new AppError(httpStatus.NOT_FOUND, "Source product not found.");
        }

        assertDocumentTenantAccess(sourceProduct, tenant, "Product");
        if (!sourceProduct.vendor) {
            throw new AppError(httpStatus.BAD_REQUEST, "Source product is missing vendor reference.");
        }

        const sourceBranchId = sourceProduct.branch;
        const targetBranchId = toObjectId(payload.toBranchId) || sourceBranchId;
        const targetWarehouseId = toObjectId(payload.toWarehouseId);

        let targetWarehouseDoc: any = null;
        if (targetWarehouseId) {
            targetWarehouseDoc = await Warehouse.findOne({
                _id: targetWarehouseId,
                vendor: sourceProduct.vendor,
                isDeleted: { $ne: true },
            }).session(session);
            if (!targetWarehouseDoc) {
                throw new AppError(httpStatus.NOT_FOUND, "Destination warehouse not found.");
            }
        }

        const isSameBranch =
            (!sourceBranchId && !targetBranchId) ||
            (sourceBranchId && targetBranchId && sourceBranchId.equals(targetBranchId));

        const transferRef = `#TRF${Date.now().toString().slice(-6)}`;

        // Mode 1: Warehouse relocation within the same branch
        if (isSameBranch || payload.relocateWarehouseOnly) {
            if (!targetWarehouseDoc) {
                throw new AppError(
                    httpStatus.BAD_REQUEST,
                    "Please choose a destination warehouse (or a different destination branch)."
                );
            }
            if (
                sourceProduct.warehouse &&
                String(sourceProduct.warehouse) === String(targetWarehouseDoc._id)
            ) {
                throw new AppError(
                    httpStatus.BAD_REQUEST,
                    "Source and destination warehouses are already identical."
                );
            }

            const prevWarehouseId = sourceProduct.warehouse;
            const prevWarehouseName = sourceProduct.warehouseName || "Unassigned";
            const movedQty = Number(sourceProduct.stock) || 0;

            sourceProduct.warehouse = targetWarehouseDoc._id;
            sourceProduct.warehouseName = targetWarehouseDoc.name;
            await sourceProduct.save({ session });

            await recordInventoryMovement(
                {
                    product: sourceProduct as any,
                    vendor: sourceProduct.vendor,
                    branch: sourceProduct.branch,
                    warehouse: prevWarehouseId,
                    warehouseName: prevWarehouseName,
                    toWarehouse: targetWarehouseDoc._id,
                    toWarehouseName: targetWarehouseDoc.name,
                    type: "TRANSFER_OUT",
                    quantityDelta: 0,
                    previousStock: movedQty,
                    newStock: movedQty,
                    referenceType: "TRANSFER",
                    referenceNumber: transferRef,
                    reason: `Warehouse Relocation (${prevWarehouseName} -> ${targetWarehouseDoc.name})`,
                    notes: payload.notes || "",
                    performedBy: toObjectId(actor.userId),
                    performedByName: actor.name || "Admin",
                    codeOffset: 0,
                },
                session
            );

            await syncWarehouseUsedCapacity([prevWarehouseId, targetWarehouseDoc._id], session);
            await session.commitTransaction();

            const populated = await Product.findById(sourceProduct._id)
                .populate("vendor", "name slug shortName")
                .populate("branch", "branchName branchCode")
                .populate("warehouse", "warehouseCode name");

            return {
                mode: "WAREHOUSE_RELOCATION",
                referenceNumber: transferRef,
                sourceProduct: populated,
                destinationProduct: populated,
            };
        }

        // Mode 2: Cross-branch transfer within the same vendor
        if (!targetBranchId) {
            throw new AppError(httpStatus.BAD_REQUEST, "Destination branch is required.");
        }

        const destBranch = await Branch.findOne({
            _id: targetBranchId,
            vendor: sourceProduct.vendor,
            isDeleted: { $ne: true },
        }).session(session);
        if (!destBranch) {
            throw new AppError(
                httpStatus.NOT_FOUND,
                "Destination branch not found for this vendor."
            );
        }

        const qty = Math.trunc(Number(payload.quantity || 0));
        if (qty < 1) {
            throw new AppError(httpStatus.BAD_REQUEST, "Transfer quantity must be at least 1.");
        }

        const prevSourceStock = Number(sourceProduct.stock) || 0;
        let variantUsed = "";
        let prevSourceVariantQty: number | undefined;
        let newSourceVariantQty: number | undefined;
        let sourceVariantTemplate: any = null;

        if (payload.variantOptionName && Array.isArray(sourceProduct.variants) && sourceProduct.variants.length > 0) {
            const idx = sourceProduct.variants.findIndex(
                (v) => v.optionName.toLowerCase() === payload.variantOptionName?.trim().toLowerCase()
            );
            if (idx === -1) {
                throw new AppError(
                    httpStatus.BAD_REQUEST,
                    `Variant "${payload.variantOptionName}" not found on source product.`
                );
            }
            const srcVariant = sourceProduct.variants[idx];
            prevSourceVariantQty = Number(srcVariant.quantity) || 0;
            if (prevSourceVariantQty < qty) {
                throw new AppError(
                    httpStatus.BAD_REQUEST,
                    `Insufficient stock in variant ${srcVariant.optionName} (available: ${prevSourceVariantQty}).`
                );
            }
            variantUsed = srcVariant.optionName;
            newSourceVariantQty = prevSourceVariantQty - qty;
            sourceProduct.variants[idx].quantity = newSourceVariantQty;
            sourceVariantTemplate = {
                optionName: srcVariant.optionName,
                sku: srcVariant.sku,
                purchasePrice: srcVariant.purchasePrice,
                salePrice: srcVariant.salePrice,
                quantity: qty,
            };
            sourceProduct.stock = sourceProduct.variants.reduce(
                (sum, v) => sum + Math.max(0, Number(v.quantity) || 0),
                0
            );
        } else {
            if (prevSourceStock < qty) {
                throw new AppError(
                    httpStatus.BAD_REQUEST,
                    `Insufficient source stock (available: ${prevSourceStock}, requested: ${qty}).`
                );
            }
            sourceProduct.stock = prevSourceStock - qty;
            if (Array.isArray(sourceProduct.variants) && sourceProduct.variants.length === 1) {
                sourceProduct.variants[0].quantity = sourceProduct.stock;
            }
        }

        await sourceProduct.save({ session });

        // Find or create corresponding product in destination branch
        let destProduct = await Product.findOne({
            vendor: sourceProduct.vendor,
            branch: destBranch._id,
            slug: sourceProduct.slug,
        }).session(session);

        let prevDestStock = 0;
        let prevDestVariantQty: number | undefined;
        let newDestVariantQty: number | undefined;

        if (destProduct) {
            prevDestStock = Number(destProduct.stock) || 0;
            if (targetWarehouseDoc) {
                destProduct.warehouse = targetWarehouseDoc._id;
                destProduct.warehouseName = targetWarehouseDoc.name;
            }
            if (variantUsed) {
                if (!Array.isArray(destProduct.variants)) destProduct.variants = [];
                const dIdx = destProduct.variants.findIndex(
                    (v) => v.optionName.toLowerCase() === variantUsed.toLowerCase()
                );
                if (dIdx >= 0) {
                    prevDestVariantQty = Number(destProduct.variants[dIdx].quantity) || 0;
                    newDestVariantQty = prevDestVariantQty + qty;
                    destProduct.variants[dIdx].quantity = newDestVariantQty;
                } else {
                    prevDestVariantQty = 0;
                    newDestVariantQty = qty;
                    destProduct.variants.push(sourceVariantTemplate);
                }
                destProduct.stock = destProduct.variants.reduce(
                    (sum, v) => sum + Math.max(0, Number(v.quantity) || 0),
                    0
                );
            } else {
                destProduct.stock = prevDestStock + qty;
                if (Array.isArray(destProduct.variants) && destProduct.variants.length === 1) {
                    destProduct.variants[0].quantity = destProduct.stock;
                }
            }
            await destProduct.save({ session });
        } else {
            const {
                _id: _omitId,
                createdAt: _omitCreated,
                updatedAt: _omitUpdated,
                ...plain
            } = sourceProduct.toObject() as any;

            const newVariants = sourceVariantTemplate
                ? [sourceVariantTemplate]
                : Array.isArray(plain.variants) && plain.variants.length === 1
                ? [{ ...plain.variants[0], quantity: qty }]
                : [];

            const [createdDest] = await Product.create(
                [
                    {
                        ...plain,
                        branch: destBranch._id,
                        warehouse: targetWarehouseDoc ? targetWarehouseDoc._id : undefined,
                        warehouseName: targetWarehouseDoc ? targetWarehouseDoc.name : "",
                        stock: qty,
                        variants: newVariants,
                        rating: 0,
                        reviewCount: 0,
                    },
                ],
                { session }
            );
            destProduct = createdDest;
            prevDestVariantQty = sourceVariantTemplate ? 0 : undefined;
            newDestVariantQty = sourceVariantTemplate ? qty : undefined;
        }

        await recordInventoryMovement(
            {
                product: sourceProduct as any,
                variantOptionName: variantUsed,
                vendor: sourceProduct.vendor,
                branch: sourceProduct.branch,
                warehouse: sourceProduct.warehouse,
                warehouseName: sourceProduct.warehouseName,
                toBranch: destBranch._id,
                toWarehouse: destProduct.warehouse,
                toWarehouseName: destProduct.warehouseName,
                type: "TRANSFER_OUT",
                quantityDelta: -qty,
                previousStock: prevSourceStock,
                newStock: sourceProduct.stock,
                previousVariantQty: prevSourceVariantQty,
                newVariantQty: newSourceVariantQty,
                unitCost: sourceProduct.purchasePrice || 0,
                referenceType: "TRANSFER",
                referenceNumber: transferRef,
                reason: `Branch Transfer to ${destBranch.branchName}`,
                notes: payload.notes || "",
                performedBy: toObjectId(actor.userId),
                performedByName: actor.name || "Admin",
                codeOffset: 0,
            },
            session
        );

        await recordInventoryMovement(
            {
                product: destProduct as any,
                variantOptionName: variantUsed,
                vendor: sourceProduct.vendor,
                branch: destBranch._id,
                warehouse: destProduct.warehouse,
                warehouseName: destProduct.warehouseName,
                type: "TRANSFER_IN",
                quantityDelta: qty,
                previousStock: prevDestStock,
                newStock: destProduct.stock,
                previousVariantQty: prevDestVariantQty,
                newVariantQty: newDestVariantQty,
                unitCost: destProduct.purchasePrice || sourceProduct.purchasePrice || 0,
                referenceType: "TRANSFER",
                referenceNumber: transferRef,
                reason: `Received Transfer into ${destBranch.branchName}`,
                notes: payload.notes || "",
                performedBy: toObjectId(actor.userId),
                performedByName: actor.name || "Admin",
                codeOffset: 1,
            },
            session
        );

        await syncWarehouseUsedCapacity(
            [sourceProduct.warehouse, destProduct.warehouse],
            session
        );

        await session.commitTransaction();

        const [popSource, popDest] = await Promise.all([
            Product.findById(sourceProduct._id)
                .populate("vendor", "name slug shortName")
                .populate("branch", "branchName branchCode")
                .populate("warehouse", "warehouseCode name"),
            Product.findById(destProduct._id)
                .populate("vendor", "name slug shortName")
                .populate("branch", "branchName branchCode")
                .populate("warehouse", "warehouseCode name"),
        ]);

        return {
            mode: "BRANCH_TRANSFER",
            referenceNumber: transferRef,
            sourceProduct: popSource,
            destinationProduct: popDest,
        };
    } catch (error) {
        await session.abortTransaction();
        throw error;
    } finally {
        session.endSession();
    }
};

export const InventoryService = {
    getInventoryList,
    getLowStockAlerts,
    getInventoryMovements,
    adjustStock,
    transferStock,
    recordInventoryMovement,
    syncWarehouseUsedCapacity,
};
