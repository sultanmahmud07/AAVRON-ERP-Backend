/* eslint-disable @typescript-eslint/no-explicit-any */
import { Request, Response } from "express";
import httpStatus from "http-status-codes";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { ISubcategory } from "./subcategory.interface";
import { SubcategoryService } from "./subcategory.service";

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
            // Comma-separated string
        }
        return trimmed
            .split(",")
            .map((v) => v.trim())
            .filter(Boolean);
    }
    return undefined;
};

const formatSubcategoryPayload = (body: any, file?: Express.Multer.File): ISubcategory => {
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

    const payload: ISubcategory = {
        ...parsedBody,
        ...(file?.path ? { image: file.path } : {}),
    };

    const keywords = parseMetaKeywords(parsedBody.metaKeywords);
    if (keywords !== undefined) {
        payload.metaKeywords = keywords;
    }

    return payload;
};

const createSubcategory = catchAsync(async (req: Request, res: Response) => {
    const payload = formatSubcategoryPayload(req.body, req.file);
    const result = await SubcategoryService.createSubcategory(payload, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.CREATED,
        success: true,
        message: "Subcategory created successfully",
        data: result,
    });
});

const getAllSubcategories = catchAsync(async (req: Request, res: Response) => {
    const result = await SubcategoryService.getAllSubcategories(
        req.query as Record<string, string>,
        req.tenant
    );
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Subcategories retrieved successfully",
        data: result.data,
        meta: result.meta,
    });
});

const getSingleSubcategory = catchAsync(async (req: Request, res: Response) => {
    const result = await SubcategoryService.getSingleSubcategory(req.params.slug, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Subcategory retrieved successfully",
        data: result,
    });
});

const updateSubcategory = catchAsync(async (req: Request, res: Response) => {
    const payload = formatSubcategoryPayload(req.body, req.file);
    const result = await SubcategoryService.updateSubcategory(req.params.id, payload, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Subcategory updated successfully",
        data: result,
    });
});

const deleteSubcategory = catchAsync(async (req: Request, res: Response) => {
    const result = await SubcategoryService.deleteSubcategory(req.params.id, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Subcategory deleted successfully",
        data: result,
    });
});

export const SubcategoryController = {
    createSubcategory,
    getAllSubcategories,
    getSingleSubcategory,
    updateSubcategory,
    deleteSubcategory,
};
