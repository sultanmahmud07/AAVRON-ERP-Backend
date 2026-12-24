/* eslint-disable @typescript-eslint/no-explicit-any */
import { Request, Response } from "express";
import httpStatus from "http-status-codes";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { IBrand } from "./brand.interface";
import { BrandService } from "./brand.service";

const formatBrandPayload = (body: any, file?: Express.Multer.File): IBrand => {
    let parsedBody = { ...body };

    if (body.data) {
        try {
            const dataObj = typeof body.data === "string" ? JSON.parse(body.data) : body.data;
            parsedBody = { ...dataObj, ...body };
            delete parsedBody.data;
        } catch {
            // Keep original
        }
    }

    return {
        ...parsedBody,
        ...(file?.path ? { logo: file.path } : {}),
    };
};

const createBrand = catchAsync(async (req: Request, res: Response) => {
    const payload = formatBrandPayload(req.body, req.file);
    const result = await BrandService.createBrand(payload, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.CREATED,
        success: true,
        message: "Brand created successfully",
        data: result,
    });
});

const getAllBrands = catchAsync(async (req: Request, res: Response) => {
    const result = await BrandService.getAllBrands(
        req.query as Record<string, string>,
        req.tenant
    );
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Brands retrieved successfully",
        data: result.data,
        meta: result.meta,
    });
});

const getSingleBrand = catchAsync(async (req: Request, res: Response) => {
    const result = await BrandService.getSingleBrand(req.params.slug, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Brand retrieved successfully",
        data: result,
    });
});

const updateBrand = catchAsync(async (req: Request, res: Response) => {
    const payload = formatBrandPayload(req.body, req.file);
    const result = await BrandService.updateBrand(req.params.id, payload, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Brand updated successfully",
        data: result,
    });
});

const deleteBrand = catchAsync(async (req: Request, res: Response) => {
    const result = await BrandService.deleteBrand(req.params.id, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Brand deleted successfully",
        data: result,
    });
});

export const BrandController = {
    createBrand,
    getAllBrands,
    getSingleBrand,
    updateBrand,
    deleteBrand,
};
