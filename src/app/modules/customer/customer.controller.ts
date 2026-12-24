import { Request, Response } from "express";
import httpStatus from "http-status-codes";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { CustomerService } from "./customer.service";

const createCustomer = catchAsync(async (req: Request, res: Response) => {
    const result = await CustomerService.createCustomer(req.body, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.CREATED,
        success: true,
        message: "Customer created successfully",
        data: result,
    });
});

const getAllCustomers = catchAsync(async (req: Request, res: Response) => {
    const result = await CustomerService.getAllCustomers(
        req.query as Record<string, string>,
        req.tenant
    );
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Customers retrieved successfully",
        data: result.data,
        meta: result.meta,
    });
});

const getSingleCustomer = catchAsync(async (req: Request, res: Response) => {
    const result = await CustomerService.getSingleCustomer(req.params.id, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Customer retrieved successfully",
        data: result,
    });
});

const getCustomerOrders = catchAsync(async (req: Request, res: Response) => {
    const result = await CustomerService.getCustomerOrders(req.params.id, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Customer orders retrieved successfully",
        data: result,
    });
});

const updateCustomer = catchAsync(async (req: Request, res: Response) => {
    const result = await CustomerService.updateCustomer(req.params.id, req.body, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Customer updated successfully",
        data: result,
    });
});

const deleteCustomer = catchAsync(async (req: Request, res: Response) => {
    const result = await CustomerService.deleteCustomer(req.params.id, req.tenant);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Customer deleted successfully",
        data: result,
    });
});

export const CustomerController = {
    createCustomer,
    getAllCustomers,
    getSingleCustomer,
    getCustomerOrders,
    updateCustomer,
    deleteCustomer,
};
