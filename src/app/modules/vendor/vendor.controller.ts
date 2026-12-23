/* eslint-disable @typescript-eslint/no-explicit-any */
import { Request, Response } from "express";
import httpStatus from "http-status-codes";
import { JwtPayload } from "jsonwebtoken";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { VendorService } from "./vendor.service";

const formatVendorPayload = (body: any, file?: Express.Multer.File) => {
    let parsedBody = { ...body };
    if (body.data) {
        try {
            const dataObj = typeof body.data === "string" ? JSON.parse(body.data) : body.data;
            parsedBody = { ...dataObj, ...body };
            delete parsedBody.data;
        } catch {
            // Keep original payload
        }
    }

    if (typeof parsedBody.settings === "string") {
        try {
            parsedBody.settings = JSON.parse(parsedBody.settings);
        } catch {
            // Ignore parse errors
        }
    }

    if (file?.path) {
        parsedBody.logo = file.path;
    }

    return parsedBody;
};

const createVendor = catchAsync(async (req: Request, res: Response) => {
    const decoded = req.user as JwtPayload;
    const payload = formatVendorPayload(req.body, req.file);
    const result = await VendorService.createVendor(payload, decoded.userId, decoded.role);

    sendResponse(res, {
        statusCode: httpStatus.CREATED,
        success: true,
        message: "Company/Vendor created successfully",
        data: result,
    });
});

const getAllVendors = catchAsync(async (req: Request, res: Response) => {
    const result = await VendorService.getAllVendors(
        req.query as Record<string, string>,
        req.tenant
    );

    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Companies/Vendors retrieved successfully",
        data: result.data,
        meta: result.meta,
    });
});

const getSingleVendor = catchAsync(async (req: Request, res: Response) => {
    const result = await VendorService.getSingleVendor(req.params.idOrSlug, req.tenant);

    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Company/Vendor retrieved successfully",
        data: result,
    });
});

const getMyVendor = catchAsync(async (req: Request, res: Response) => {
    const decoded = req.user as JwtPayload;
    const result = await VendorService.getMyVendor(decoded.userId);

    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "My company/vendor profile retrieved successfully",
        data: result,
    });
});

const updateVendor = catchAsync(async (req: Request, res: Response) => {
    const payload = formatVendorPayload(req.body, req.file);
    const result = await VendorService.updateVendor(req.params.id, payload, req.tenant);

    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Company/Vendor updated successfully",
        data: result,
    });
});

const updateVendorStatus = catchAsync(async (req: Request, res: Response) => {
    const result = await VendorService.updateVendorStatus(req.params.id, req.body.status);

    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Company/Vendor status updated successfully",
        data: result,
    });
});

const deleteVendor = catchAsync(async (req: Request, res: Response) => {
    const result = await VendorService.deleteVendor(req.params.id);

    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Company/Vendor deleted successfully",
        data: result,
    });
});

export const VendorController = {
    createVendor,
    getAllVendors,
    getSingleVendor,
    getMyVendor,
    updateVendor,
    updateVendorStatus,
    deleteVendor,
};
