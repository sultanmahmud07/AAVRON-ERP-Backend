import { Request, Response } from "express";
import httpStatus from "http-status-codes";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { VariantService } from "./variant.service";

const createVariant = catchAsync(async (req: Request, res: Response) => {
    const result = await VariantService.createVariant(req.body, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.CREATED,
        success: true,
        message: "Variant/Unit created successfully",
        data: result,
    });
});

const getAllVariants = catchAsync(async (req: Request, res: Response) => {
    const result = await VariantService.getAllVariants(
        req.query as Record<string, string>,
        req.tenant
    );
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Variants/Units retrieved successfully",
        data: result.data,
        meta: result.meta,
    });
});

const getSingleVariant = catchAsync(async (req: Request, res: Response) => {
    const result = await VariantService.getSingleVariant(req.params.id, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Variant/Unit retrieved successfully",
        data: result,
    });
});

const updateVariant = catchAsync(async (req: Request, res: Response) => {
    const result = await VariantService.updateVariant(req.params.id, req.body, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Variant/Unit updated successfully",
        data: result,
    });
});

const deleteVariant = catchAsync(async (req: Request, res: Response) => {
    const result = await VariantService.deleteVariant(req.params.id, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Variant/Unit deleted successfully",
        data: result,
    });
});

export const VariantController = {
    createVariant,
    getAllVariants,
    getSingleVariant,
    updateVariant,
    deleteVariant,
};
