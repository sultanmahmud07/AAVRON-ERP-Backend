import { Request, Response } from "express";
import httpStatus from "http-status-codes";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { BranchService } from "./branch.service";

const createBranch = catchAsync(async (req: Request, res: Response) => {
    const result = await BranchService.createBranch(req.body, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.CREATED,
        success: true,
        message: "Branch created successfully",
        data: result,
    });
});

const getAllBranches = catchAsync(async (req: Request, res: Response) => {
    const result = await BranchService.getAllBranches(
        req.query as Record<string, string>,
        req.tenant
    );
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Branches retrieved successfully",
        data: result.data,
        meta: result.meta,
    });
});

const getSingleBranch = catchAsync(async (req: Request, res: Response) => {
    const result = await BranchService.getSingleBranch(req.params.id, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Branch retrieved successfully",
        data: result,
    });
});

const updateBranch = catchAsync(async (req: Request, res: Response) => {
    const result = await BranchService.updateBranch(req.params.id, req.body, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Branch updated successfully",
        data: result,
    });
});

const approveBranch = catchAsync(async (req: Request, res: Response) => {
    const result = await BranchService.approveBranch(req.params.id, req.body, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message:
            req.body.status === "Active"
                ? "Branch approved and activated successfully"
                : "Branch request rejected",
        data: result,
    });
});

const deleteBranch = catchAsync(async (req: Request, res: Response) => {
    const result = await BranchService.deleteBranch(req.params.id, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Branch deleted successfully",
        data: result,
    });
});

export const BranchController = {
    createBranch,
    getAllBranches,
    getSingleBranch,
    updateBranch,
    approveBranch,
    deleteBranch,
};
