/* eslint-disable @typescript-eslint/no-unused-vars */

import { NextFunction, Request, Response } from "express";
import httpStatus from "http-status-codes";
import { JwtPayload } from "jsonwebtoken";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { UserServices } from "./user.service";

const createUser = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const user = await UserServices.createUser(req.body, req.tenant)

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.CREATED,
        message: "User Created Successfully",
        data: user,
    })
})

const createTeamMember = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const user = await UserServices.createTeamMember(
        req.body,
        req.user as JwtPayload,
        req.tenant
    );

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.CREATED,
        message: "Team member created successfully",
        data: user,
    });
});
const updateUser = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const userId = req.params.id;

    const verifiedToken = req.user;

    const payload = req.body;
    const user = await UserServices.updateUser(userId, payload, verifiedToken as JwtPayload)
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.CREATED,
        message: "User Updated Successfully",
        data: user,
    })
})

const getAllUsers = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const query = req.query;
    const result = await UserServices.getAllUsers(query as Record<string, string>, req.tenant);

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.CREATED,
        message: "All Users for Alive Retrieved Successfully",
        data: result.data,
        meta: result.meta
    })
})
const getMe = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const decodedToken = req.user as JwtPayload
    const result = await UserServices.getMe(decodedToken.userId);

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.CREATED,
        message: "Your profile Retrieved Successfully",
        data: result.data
    })
})
const getSingleUser = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const id = req.params.id;
    const result = await UserServices.getSingleUser(id);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.CREATED,
        message: "User Retrieved Successfully",
        data: result.data
    })
})

const deleteUser = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const result = await UserServices.deleteUser(
        req.params.id,
        req.user as JwtPayload,
        req.tenant
    );
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "User deleted successfully",
        data: result,
    });
});

export const UserControllers = {
    createUser,
    createTeamMember,
    getAllUsers,
    getSingleUser,
    updateUser,
    deleteUser,
    getMe
}
