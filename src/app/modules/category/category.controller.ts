/* eslint-disable @typescript-eslint/no-explicit-any */
import { Request, Response } from "express";
import httpStatus from "http-status-codes";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { ICategory } from "./category.interface";
import { CategoryService } from "./category.service";

const slugify = (value: string) =>
    value
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");

const parseMetaKeywords = (value: unknown): string[] | undefined => {
    if (value === undefined) return undefined;
    if (Array.isArray(value)) {
        return value.map((v) => String(v).trim()).filter(Boolean);
    }
    if (typeof value === "string") {
        const trimmed = value.trim();
        if (!trimmed) return [];
        try {
            const parsed = JSON.parse(trimmed);
            if (Array.isArray(parsed)) {
                return parsed.map((v) => String(v).trim()).filter(Boolean);
            }
        } catch {
            // Fall through to comma-separated parsing
        }
        return trimmed
            .split(",")
            .map((v) => v.trim())
            .filter(Boolean);
    }
    return undefined;
};

const formatCategoryPayload = (body: any, file?: Express.Multer.File): ICategory => {
    let parsedBody = { ...body };

    if (body.data) {
        try {
            const dataObj = typeof body.data === "string" ? JSON.parse(body.data) : body.data;
            parsedBody = { ...dataObj, ...body };
            delete parsedBody.data;
        } catch {
            // Keep original if JSON parsing fails
        }
    }

    const payload: ICategory = {
        ...parsedBody,
        ...(file?.path ? { image: file.path, thumbnail: file.path } : {})
    };

    if (!payload.slug && payload.name) {
        payload.slug = slugify(payload.name);
    } else if (payload.slug) {
        payload.slug = slugify(payload.slug);
    }

    const keywords = parseMetaKeywords(parsedBody.metaKeywords);
    if (keywords !== undefined) {
        payload.metaKeywords = keywords;
    }

    if (parsedBody.featured !== undefined) {
        payload.featured = parsedBody.featured === "true" || parsedBody.featured === true;
    }
    if (payload.startingPrice !== undefined) {
        payload.startingPrice = Number(payload.startingPrice);
    }
    if (payload.itemCount !== undefined) {
        payload.itemCount = Number(payload.itemCount);
    }

    return payload;
};

const createCategory = catchAsync(async (req: Request, res: Response) => {
    const payload = formatCategoryPayload(req.body, req.file);
    const result = await CategoryService.createCategory(payload, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.CREATED,
        success: true,
        message: "Category created successfully",
        data: result,
    });
});

const getAllCategories = catchAsync(async (req: Request, res: Response) => {
    const query = req.query;
    const result = await CategoryService.getAllCategory(
        query as Record<string, string>,
        req.tenant
    );
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Categories retrieved successfully",
        data: result.data,
        meta: result.meta,
    });
});

const getSingleCategory = catchAsync(async (req: Request, res: Response) => {
    const slug = req.params.slug;
    const result = await CategoryService.getSingleCategory(slug, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Category retrieved successfully",
        data: result.data,
    });
});

const updateCategory = catchAsync(async (req: Request, res: Response) => {
    const id = req.params.id;
    const payload = formatCategoryPayload(req.body, req.file);

    const result = await CategoryService.updateCategory(id, payload, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Category updated successfully",
        data: result,
    });
});

const deleteCategory = catchAsync(async (req: Request, res: Response) => {
    const result = await CategoryService.deleteCategory(req.params.id, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Category deleted successfully",
        data: result,
    });
});

export const CategoryController = {
    createCategory,
    getAllCategories,
    getSingleCategory,
    updateCategory,
    deleteCategory,
};
