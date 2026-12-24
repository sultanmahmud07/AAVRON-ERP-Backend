/* eslint-disable @typescript-eslint/no-explicit-any */
import { Request, Response } from "express";
import httpStatus from "http-status-codes";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { ISupplier } from "./supplier.interface";
import { SupplierService } from "./supplier.service";

const formatSupplierPayload = (body: any, file?: Express.Multer.File): Partial<ISupplier> => {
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

const createSupplier = catchAsync(async (req: Request, res: Response) => {
    const payload = formatSupplierPayload(req.body, req.file);
    const result = await SupplierService.createSupplier(payload, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.CREATED,
        success: true,
        message: "Supplier created successfully",
        data: result,
    });
});

const getAllSuppliers = catchAsync(async (req: Request, res: Response) => {
    const result = await SupplierService.getAllSuppliers(
        req.query as Record<string, string>,
        req.tenant
    );
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Suppliers retrieved successfully",
        data: result.data,
        meta: result.meta,
    });
});

const getSingleSupplier = catchAsync(async (req: Request, res: Response) => {
    const result = await SupplierService.getSingleSupplier(req.params.id, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Supplier retrieved successfully",
        data: result,
    });
});

const updateSupplier = catchAsync(async (req: Request, res: Response) => {
    const payload = formatSupplierPayload(req.body, req.file);
    const result = await SupplierService.updateSupplier(req.params.id, payload, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Supplier updated successfully",
        data: result,
    });
});

const deleteSupplier = catchAsync(async (req: Request, res: Response) => {
    const result = await SupplierService.deleteSupplier(req.params.id, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Supplier deleted successfully",
        data: result,
    });
});

export const SupplierController = {
    createSupplier,
    getAllSuppliers,
    getSingleSupplier,
    updateSupplier,
    deleteSupplier,
};
