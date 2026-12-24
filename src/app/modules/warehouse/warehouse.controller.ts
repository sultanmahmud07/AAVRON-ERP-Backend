import { Request, Response } from "express";
import httpStatus from "http-status-codes";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { WarehouseService } from "./warehouse.service";

const createWarehouse = catchAsync(async (req: Request, res: Response) => {
    const result = await WarehouseService.createWarehouse(req.body, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.CREATED,
        success: true,
        message: "Warehouse created successfully",
        data: result,
    });
});

const getAllWarehouses = catchAsync(async (req: Request, res: Response) => {
    const result = await WarehouseService.getAllWarehouses(
        req.query as Record<string, string>,
        req.tenant
    );
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Warehouses retrieved successfully",
        data: result.data,
        meta: result.meta,
    });
});

const getSingleWarehouse = catchAsync(async (req: Request, res: Response) => {
    const result = await WarehouseService.getSingleWarehouse(req.params.id, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Warehouse retrieved successfully",
        data: result,
    });
});

const updateWarehouse = catchAsync(async (req: Request, res: Response) => {
    const result = await WarehouseService.updateWarehouse(req.params.id, req.body, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Warehouse updated successfully",
        data: result,
    });
});

const deleteWarehouse = catchAsync(async (req: Request, res: Response) => {
    const result = await WarehouseService.deleteWarehouse(req.params.id, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Warehouse deleted successfully",
        data: result,
    });
});

export const WarehouseController = {
    createWarehouse,
    getAllWarehouses,
    getSingleWarehouse,
    updateWarehouse,
    deleteWarehouse,
};
