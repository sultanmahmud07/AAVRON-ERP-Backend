import { Request, Response } from "express";
import httpStatus from "http-status-codes";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { RoleService } from "./role.service";

const createRole = catchAsync(async (req: Request, res: Response) => {
    const result = await RoleService.createRole(req.body, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.CREATED,
        success: true,
        message: "Role created successfully",
        data: result,
    });
});

const getAllRoles = catchAsync(async (req: Request, res: Response) => {
    const result = await RoleService.getAllRoles(
        req.query as Record<string, string>,
        req.tenant
    );
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Roles retrieved successfully",
        data: result.data,
        meta: result.meta,
    });
});

const getSingleRole = catchAsync(async (req: Request, res: Response) => {
    const result = await RoleService.getSingleRole(req.params.id, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Role retrieved successfully",
        data: result,
    });
});

const updateRole = catchAsync(async (req: Request, res: Response) => {
    const result = await RoleService.updateRole(req.params.id, req.body, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Role updated successfully",
        data: result,
    });
});

const deleteRole = catchAsync(async (req: Request, res: Response) => {
    const result = await RoleService.deleteRole(req.params.id, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Role deleted successfully",
        data: result,
    });
});

export const RoleController = {
    createRole,
    getAllRoles,
    getSingleRole,
    updateRole,
    deleteRole,
};
