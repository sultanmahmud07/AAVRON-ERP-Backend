import { Request, Response } from "express";
import httpStatus from "http-status-codes";
import AppError from "../../errorHelpers/AppError";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { CmsService } from "./cms.service";

const getCms = catchAsync(async (req: Request, res: Response) => {
    const result = await CmsService.getCms(
        req.query as Record<string, string>,
        req.tenant
    );
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Website CMS retrieved successfully",
        data: result,
    });
});

const upsertCms = catchAsync(async (req: Request, res: Response) => {
    const result = await CmsService.upsertCms(req.body, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Website CMS saved successfully",
        data: result,
    });
});

const uploadCmsImage = catchAsync(async (req: Request, res: Response) => {
    if (!req.file?.path) {
        throw new AppError(httpStatus.BAD_REQUEST, "Image file is required.");
    }
    sendResponse(res, {
        statusCode: httpStatus.CREATED,
        success: true,
        message: "CMS image uploaded successfully",
        data: {
            url: req.file.path,
            filename: req.file.originalname,
        },
    });
});

export const CmsController = {
    getCms,
    upsertCms,
    uploadCmsImage,
};
