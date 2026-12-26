/* eslint-disable @typescript-eslint/no-explicit-any */
import httpStatus from "http-status-codes";
import { deleteImageFromCLoudinary } from "../../config/cloudinary.config";
import AppError from "../../errorHelpers/AppError";
import { QueryBuilder } from "../../utils/QueryBuilder";
import {
    assertDocumentTenantAccess,
    buildTenantMongoFilter,
    ITenantScope,
    toObjectId,
} from "../../utils/tenantScope";
import { Branch } from "../branch/branch.model";
import { InventoryService } from "../inventory/inventory.service";
import { REVIEW_STATUS } from "../review/review.interface";
import { Review } from "../review/review.model";
import { productSearchableFields } from "./product.constant";
import { IProduct } from "./product.interface";
import { Product } from "./product.model";

const slugify = (value: string) =>
    value
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9\s-]/g, "")
        .replace(/[\s_-]+/g, "-")
        .replace(/^-+|-+$/g, "");

const cleanOptionalObjectIds = (payload: Record<string, any>) => {
    const refKeys = ["brand", "warehouse", "branch", "vendor"] as const;
    for (const key of refKeys) {
        if (payload[key] === "" || payload[key] === null) {
            Reflect.deleteProperty(payload, key);
        }
    }
};

const resolveProductTenant = async (payload: Partial<IProduct>, tenant?: ITenantScope) => {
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
            "Company/Vendor context is required to manage products."
        );
    }

    return { vendorId, branchId };
};

const createProduct = async (payload: IProduct, tenant?: ITenantScope) => {
    const { vendorId, branchId } = await resolveProductTenant(payload, tenant);
    const sanitized: Record<string, any> = { ...payload };
    cleanOptionalObjectIds(sanitized);

    const slug = slugify(sanitized.slug || sanitized.name || "");
    if (!slug) {
        throw new AppError(httpStatus.BAD_REQUEST, "Valid product name or slug is required.");
    }
    sanitized.slug = slug;

    if (sanitized.category && !sanitized.categorySlug) {
        sanitized.categorySlug = slugify(sanitized.category);
    }
    if (sanitized.subcategory && !sanitized.subcategorySlug) {
        sanitized.subcategorySlug = slugify(sanitized.subcategory);
    }
    if (!sanitized.sku) {
        sanitized.sku = Math.floor(100000 + Math.random() * 900000).toString();
    }

    const dupFilter: Record<string, any> = {
        $or: [{ slug }, { name: sanitized.name?.trim() }],
    };
    if (vendorId) dupFilter.vendor = vendorId;
    else dupFilter.vendor = { $exists: false };

    if (branchId) dupFilter.branch = branchId;
    else dupFilter.branch = { $exists: false };

    const existingProduct = await Product.findOne(dupFilter);
    if (existingProduct) {
        throw new AppError(
            httpStatus.BAD_REQUEST,
            "A product with this slug or name already exists in this branch/company."
        );
    }

    sanitized.rating = 0;
    sanitized.reviewCount = 0;

    const created = await Product.create({
        ...sanitized,
        ...(vendorId ? { vendor: vendorId } : {}),
        ...(branchId ? { branch: branchId } : {}),
    });

    if (created.vendor && Number(created.stock) > 0) {
        await InventoryService.recordInventoryMovement({
            product: created as any,
            vendor: created.vendor,
            branch: created.branch,
            warehouse: created.warehouse,
            warehouseName: created.warehouseName,
            type: "OPENING",
            quantityDelta: Number(created.stock),
            previousStock: 0,
            newStock: Number(created.stock),
            unitCost: Number(created.purchasePrice) || 0,
            referenceType: "PRODUCT",
            referenceId: String(created._id),
            reason: "Opening Stock on Product Creation",
            performedBy: tenant?.userId ? toObjectId(tenant.userId) : undefined,
        });
    }

    if (created.warehouse) {
        await InventoryService.syncWarehouseUsedCapacity([created.warehouse]);
    }

    return Product.findById(created._id)
        .populate("vendor", "name slug shortName")
        .populate("branch", "branchName branchCode")
        .populate("brand", "name slug logo")
        .populate("warehouse", "warehouseCode name");
};

const getAllProducts = async (query: Record<string, string>, tenant?: ITenantScope) => {
    const filterQuery: Record<string, any> = { ...query };
    delete filterQuery.vendor;
    delete filterQuery.vendorId;
    delete filterQuery.branch;
    delete filterQuery.branchId;

    const { startDate, endDate } = filterQuery;
    delete filterQuery.startDate;
    delete filterQuery.endDate;

    // Convert boolean query params
    if (filterQuery.isNew !== undefined) {
        filterQuery.isNew = filterQuery.isNew === "true" || filterQuery.isNew === true;
    }
    if (filterQuery.isTrending !== undefined) {
        filterQuery.isTrending = filterQuery.isTrending === "true" || filterQuery.isTrending === true;
    }
    if (filterQuery.isBestSeller !== undefined) {
        filterQuery.isBestSeller =
            filterQuery.isBestSeller === "true" || filterQuery.isBestSeller === true;
    }
    if (filterQuery.isFeatured !== undefined) {
        filterQuery.isFeatured = filterQuery.isFeatured === "true" || filterQuery.isFeatured === true;
    }

    // Handle minPrice and maxPrice
    if (filterQuery.minPrice || filterQuery.maxPrice) {
        filterQuery.price = {};
        if (filterQuery.minPrice) {
            filterQuery.price.$gte = Number(filterQuery.minPrice);
            delete filterQuery.minPrice;
        }
        if (filterQuery.maxPrice) {
            filterQuery.price.$lte = Number(filterQuery.maxPrice);
            delete filterQuery.maxPrice;
        }
    }

    // Handle sizes filter (e.g. sizes=M or sizes=M,L)
    if (filterQuery.sizes) {
        const sizesArray =
            typeof filterQuery.sizes === "string" ? filterQuery.sizes.split(",") : filterQuery.sizes;
        filterQuery.sizes = { $in: sizesArray };
    }

    // Handle tags filter (e.g. tags=Heavyweight or tags=Heavyweight,Monogram)
    if (filterQuery.tags) {
        const tagsArray =
            typeof filterQuery.tags === "string" ? filterQuery.tags.split(",") : filterQuery.tags;
        filterQuery.tags = { $in: tagsArray };
    }

    const tenantFilter: Record<string, any> = buildTenantMongoFilter(tenant, {
        allowUnassignedBranchForVendor: true,
    });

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
            tenantFilter.createdAt = createdAtFilter;
        }
    }

    const queryBuilder = new QueryBuilder(
        Product.find(tenantFilter)
            .populate("vendor", "name slug shortName")
            .populate("branch", "branchName branchCode")
            .populate("brand", "name slug logo")
            .populate("warehouse", "warehouseCode name"),
        filterQuery
    );

    const productQuery = queryBuilder
        .search(productSearchableFields)
        .filter()
        .sort()
        .fields()
        .paginate();

    const [data, meta] = await Promise.all([productQuery.build(), queryBuilder.getMeta()]);

    return {
        data,
        meta,
    };
};

const getSingleProduct = async (slugOrId: string, tenant?: ITenantScope) => {
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(slugOrId);
    const tenantFilter = buildTenantMongoFilter(tenant, {
        allowUnassignedBranchForVendor: true,
    });

    const product = isObjectId
        ? await Product.findOne({ ...tenantFilter, $or: [{ _id: slugOrId }, { slug: slugOrId }] })
            .populate("vendor", "name slug shortName")
            .populate("branch", "branchName branchCode")
            .populate("brand", "name slug logo")
            .populate("warehouse", "warehouseCode name")
        : await Product.findOne({ ...tenantFilter, slug: slugOrId })
            .populate("vendor", "name slug shortName")
            .populate("branch", "branchName branchCode")
            .populate("brand", "name slug logo")
            .populate("warehouse", "warehouseCode name");

    if (!product) {
        throw new AppError(httpStatus.NOT_FOUND, "Product not found");
    }

    assertDocumentTenantAccess(product, tenant, "Product");

    // Fetch approved reviews and calculate rating breakdown
    const [reviews, breakdownData] = await Promise.all([
        Review.find({ product: product._id, status: REVIEW_STATUS.APPROVED }).sort({ createdAt: -1 }),
        Review.aggregate([
            {
                $match: {
                    product: product._id,
                    status: REVIEW_STATUS.APPROVED,
                },
            },
            {
                $group: {
                    _id: "$rating",
                    count: { $sum: 1 },
                },
            },
        ]),
    ]);

    const ratingBreakdown: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    breakdownData.forEach((item) => {
        ratingBreakdown[item._id] = item.count;
    });

    const productObj = product.toObject();

    // Live real reviews calculation
    const liveReviewCount = reviews.length;
    const liveAvgRating =
        liveReviewCount > 0
            ? Math.round((reviews.reduce((acc, r) => acc + r.rating, 0) / liveReviewCount) * 10) / 10
            : 0;

    productObj.rating = liveAvgRating;
    productObj.reviewCount = liveReviewCount;

    return {
        ...productObj,
        reviews,
        ratingBreakdown,
    };
};

const getRelatedProducts = async (slug: string, limit = 4, tenant?: ITenantScope) => {
    const tenantFilter = buildTenantMongoFilter(tenant, {
        allowUnassignedBranchForVendor: true,
    });
    const currentProduct = await Product.findOne({ ...tenantFilter, slug });
    if (!currentProduct) {
        throw new AppError(httpStatus.NOT_FOUND, "Product not found");
    }

    const relatedFilter: Record<string, any> = {
        slug: { $ne: slug },
        status: "Active",
        $or: [
            { categorySlug: currentProduct.categorySlug },
            { category: currentProduct.category },
            { tags: { $in: currentProduct.tags || [] } },
        ],
    };
    if (currentProduct.vendor) {
        relatedFilter.vendor = currentProduct.vendor;
    }

    const relatedProducts = await Product.find(relatedFilter).limit(Number(limit));
    return relatedProducts;
};

const updateProduct = async (id: string, payload: Partial<IProduct>, tenant?: ITenantScope) => {
    const existingProduct = await Product.findById(id);
    if (!existingProduct) {
        throw new AppError(httpStatus.NOT_FOUND, "Product not found.");
    }

    assertDocumentTenantAccess(existingProduct, tenant, "Product");

    const sanitized: Record<string, any> = { ...payload };
    // rating and reviewCount are strictly derived from real reviews
    delete sanitized.rating;
    delete sanitized.reviewCount;

    const unsetFields: Record<string, 1> = {};
    for (const refKey of ["brand", "warehouse", "branch"] as const) {
        if (sanitized[refKey] === "") {
            Reflect.deleteProperty(sanitized, refKey);
            unsetFields[refKey] = 1;
        }
    }

    if (sanitized.slug) {
        sanitized.slug = slugify(sanitized.slug);
    } else if (sanitized.name && !existingProduct.slug) {
        sanitized.slug = slugify(sanitized.name);
    }

    if (sanitized.category && !sanitized.categorySlug) {
        sanitized.categorySlug = slugify(sanitized.category);
    }
    if (sanitized.subcategory && !sanitized.subcategorySlug) {
        sanitized.subcategorySlug = slugify(sanitized.subcategory);
    }

    const effectiveVendor =
        existingProduct.vendor || toObjectId(sanitized.vendor) || tenant?.vendorId;
    const effectiveBranch =
        toObjectId(sanitized.branch) || existingProduct.branch || tenant?.branchId;

    // Handle slug or name collisions within same vendor/branch
    if (sanitized.slug || sanitized.name) {
        const duplicate = await Product.findOne({
            _id: { $ne: id },
            ...(effectiveVendor ? { vendor: effectiveVendor } : { vendor: { $exists: false } }),
            ...(effectiveBranch ? { branch: effectiveBranch } : { branch: { $exists: false } }),
            $or: [
                ...(sanitized.slug ? [{ slug: sanitized.slug }] : []),
                ...(sanitized.name ? [{ name: sanitized.name }] : []),
            ],
        });
        if (duplicate) {
            throw new AppError(
                httpStatus.BAD_REQUEST,
                "Another product with this name or slug already exists."
            );
        }
    }

    const isOrderedImages = Boolean(sanitized._orderedImages);
    delete sanitized._orderedImages;

    let finalImages = existingProduct.images || [];

    if (isOrderedImages) {
        finalImages = Array.from(
            new Set(Array.isArray(sanitized.images) ? sanitized.images : [])
        );
    } else if (sanitized.images && Array.isArray(sanitized.images)) {
        // Add newly uploaded or explicitly kept images without losing existing ones
        const merged = [...finalImages, ...sanitized.images];
        finalImages = Array.from(new Set(merged));
    }

    // Delete requested images
    if (sanitized.deleteImages && sanitized.deleteImages.length > 0) {
        finalImages = finalImages.filter((img) => !sanitized.deleteImages?.includes(img));
        await Promise.all(
            sanitized.deleteImages.map((url: string) =>
                deleteImageFromCLoudinary(url).catch(() => null)
            )
        );
    }
    delete sanitized.deleteImages;
    sanitized.images = finalImages;

    const updateQuery: Record<string, any> = { ...sanitized };
    if (Object.keys(unsetFields).length > 0) {
        updateQuery.$unset = unsetFields;
    }

    const updatedProduct = await Product.findByIdAndUpdate(id, updateQuery, {
        new: true,
        runValidators: true,
    })
        .populate("vendor", "name slug shortName")
        .populate("branch", "branchName branchCode")
        .populate("brand", "name slug logo")
        .populate("warehouse", "warehouseCode name");

    if (updatedProduct?.vendor) {
        const prevStock = Number(existingProduct.stock) || 0;
        const nextStock = Number(updatedProduct.stock) || 0;
        const delta = nextStock - prevStock;
        const updatedWarehouseId =
            (updatedProduct.warehouse as any)?._id || (updatedProduct.warehouse as any);
        if (delta !== 0) {
            await InventoryService.recordInventoryMovement({
                product: updatedProduct as any,
                vendor: existingProduct.vendor || (updatedProduct.vendor as any),
                branch: (updatedProduct.branch as any)?._id || (updatedProduct.branch as any),
                warehouse: updatedWarehouseId,
                warehouseName: updatedProduct.warehouseName,
                type: delta > 0 ? "ADJUSTMENT_IN" : "ADJUSTMENT_OUT",
                quantityDelta: delta,
                previousStock: prevStock,
                newStock: nextStock,
                unitCost: Number(updatedProduct.purchasePrice) || 0,
                referenceType: "PRODUCT",
                referenceId: String(updatedProduct._id),
                reason: "Updated via Product Editor",
                performedBy: tenant?.userId ? toObjectId(tenant.userId) : undefined,
            });
        }
    }

    await InventoryService.syncWarehouseUsedCapacity([
        existingProduct.warehouse,
        (updatedProduct?.warehouse as any)?._id || (updatedProduct?.warehouse as any),
    ]);

    return updatedProduct;
};

const deleteProduct = async (id: string, tenant?: ITenantScope) => {
    const existingProduct = await Product.findById(id);
    if (!existingProduct) {
        throw new AppError(httpStatus.NOT_FOUND, "Product not found.");
    }

    assertDocumentTenantAccess(existingProduct, tenant, "Product");

    if (
        existingProduct.images &&
        Array.isArray(existingProduct.images) &&
        existingProduct.images.length > 0
    ) {
        await Promise.all(
            existingProduct.images.map((url) => deleteImageFromCLoudinary(url).catch(() => null))
        );
    }

    await Product.findByIdAndDelete(id);
    if (existingProduct.warehouse) {
        await InventoryService.syncWarehouseUsedCapacity([existingProduct.warehouse]);
    }
    return null;
};

export const ProductService = {
    createProduct,
    getAllProducts,
    getSingleProduct,
    getRelatedProducts,
    updateProduct,
    deleteProduct,
};
