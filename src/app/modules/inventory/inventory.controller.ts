import { Request, Response } from "express";
import httpStatus from "http-status-codes";
import { JwtPayload } from "jsonwebtoken";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { InventoryService } from "./inventory.service";

const getInventoryList = catchAsync(async (req: Request, res: Response) => {
    const result = await InventoryService.getInventoryList(
        req.query as Record<string, string>,
        req.tenant
    );
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Inventory stock retrieved successfully",
        data: result.data,
        meta: result.meta,
    });
});

const getLowStockAlerts = catchAsync(async (req: Request, res: Response) => {
    const result = await InventoryService.getLowStockAlerts(
        req.query as Record<string, string>,
        req.tenant
    );
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Low stock alerts retrieved successfully",
        data: result.data,
        meta: result.meta,
    });
});

const getInventoryMovements = catchAsync(async (req: Request, res: Response) => {
    const result = await InventoryService.getInventoryMovements(
        req.query as Record<string, string>,
        req.tenant
    );
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Inventory movement history retrieved successfully",
        data: result.data,
        meta: result.meta,
    });
});

const adjustStock = catchAsync(async (req: Request, res: Response) => {
    const decoded = req.user as JwtPayload | undefined;
    const result = await InventoryService.adjustStock(
        req.body,
        {
            userId: decoded?.userId ? String(decoded.userId) : undefined,
            name: decoded?.name || decoded?.email || "Admin",
        },
        req.tenant
    );
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Stock adjusted successfully",
        data: result,
    });
});

const transferStock = catchAsync(async (req: Request, res: Response) => {
    const decoded = req.user as JwtPayload | undefined;
    const result = await InventoryService.transferStock(
        req.body,
        {
            userId: decoded?.userId ? String(decoded.userId) : undefined,
            name: decoded?.name || decoded?.email || "Admin",
        },
        req.tenant
    );
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Stock transferred successfully",
        data: result,
    });
});

export const InventoryController = {
    getInventoryList,
    getLowStockAlerts,
    getInventoryMovements,
    adjustStock,
    transferStock,
};
