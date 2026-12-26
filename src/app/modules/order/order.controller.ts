import { Request, Response } from "express";
import httpStatus from "http-status-codes";
import { JwtPayload } from "jsonwebtoken";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { Role } from "../user/user.interface";
import { ORDER_STATUS } from "./order.interface";
import { OrderService } from "./order.service";

const createOrder = catchAsync(async (req: Request, res: Response) => {
    const decodeToken = req.user as JwtPayload | undefined;
    const result = await OrderService.createOrder(req.body, decodeToken?.userId, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.CREATED,
        success: true,
        message: "Order placed successfully",
        data: result,
    });
});

const getUserOrders = catchAsync(async (req: Request, res: Response) => {
    const decodeToken = req.user as JwtPayload;
    const result = await OrderService.getUserOrders(
        decodeToken.userId,
        req.query as Record<string, string>
    );
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Orders retrieved successfully",
        data: result.data,
        meta: result.meta,
    });
});

const getSingleOrder = catchAsync(async (req: Request, res: Response) => {
    const { id } = req.params;
    const result = await OrderService.getSingleOrder(id, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Order retrieved successfully",
        data: result,
    });
});

const getAllOrders = catchAsync(async (req: Request, res: Response) => {
    const result = await OrderService.getAllOrders(
        req.query as Record<string, string>,
        req.tenant
    );
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "All orders retrieved successfully",
        data: result.data,
        meta: result.meta,
    });
});

const getOrdersSummary = catchAsync(async (req: Request, res: Response) => {
    const result = await OrderService.getOrdersSummary(
        req.query as Record<string, string>,
        req.tenant
    );
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Orders summary retrieved successfully",
        data: result,
    });
});

const updateOrderStatus = catchAsync(async (req: Request, res: Response) => {
    const { id } = req.params;
    const { status } = req.body;
    const result = await OrderService.updateOrderStatus(
        id,
        status as ORDER_STATUS,
        req.tenant
    );
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Order status updated successfully",
        data: result,
    });
});

const updateOrder = catchAsync(async (req: Request, res: Response) => {
    const { id } = req.params;
    const result = await OrderService.updateOrder(id, req.body, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Sales order updated successfully",
        data: result,
    });
});

const deleteOrder = catchAsync(async (req: Request, res: Response) => {
    const { id } = req.params;
    await OrderService.deleteOrder(id, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Sales order deleted successfully",
        data: null,
    });
});

const cancelOrder = catchAsync(async (req: Request, res: Response) => {
    const { id } = req.params;
    const decodeToken = req.user as JwtPayload | undefined;
    const isAdmin =
        decodeToken?.role === Role.ADMIN ||
        decodeToken?.role === Role.SUPER_ADMIN ||
        decodeToken?.role === Role.VENDOR ||
        decodeToken?.role === Role.BRANCH_MANAGER;

    const result = await OrderService.cancelOrder(
        id,
        decodeToken?.userId,
        isAdmin,
        req.tenant
    );
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Order cancelled successfully",
        data: result,
    });
});

const downloadInvoicePdf = catchAsync(async (req: Request, res: Response) => {
    const { id } = req.params;
    const { orderNumber, pdfBuffer } = await OrderService.getOrderInvoicePdf(id, req.tenant);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
        "Content-Disposition",
        `attachment; filename="Invoice-${orderNumber}.pdf"`
    );
    res.send(pdfBuffer);
});

const sendInvoiceEmail = catchAsync(async (req: Request, res: Response) => {
    const { id } = req.params;
    const result = await OrderService.sendOrderInvoiceEmailManual(
        id,
        req.body?.recipientEmail,
        req.tenant
    );
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Invoice email dispatched successfully",
        data: result,
    });
});

const sendConfirmationSms = catchAsync(async (req: Request, res: Response) => {
    const { id } = req.params;
    const result = await OrderService.sendOrderSmsManual(
        id,
        req.body?.recipientPhone,
        req.body?.message,
        req.tenant
    );
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: result.sent
            ? "SMS confirmation sent successfully"
            : result.reason || "SMS logged (gateway key not configured)",
        data: result,
    });
});

export const OrderController = {
    createOrder,
    getUserOrders,
    getSingleOrder,
    getAllOrders,
    getOrdersSummary,
    updateOrderStatus,
    updateOrder,
    deleteOrder,
    cancelOrder,
    downloadInvoicePdf,
    sendInvoiceEmail,
    sendConfirmationSms,
};
