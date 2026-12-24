import express from "express";
import { checkAuth } from "../../middlewares/checkAuth";
import { optionalAuth } from "../../middlewares/optionalAuth";
import { validateRequest } from "../../middlewares/validateRequest";
import { Role } from "../user/user.interface";
import { BranchController } from "./branch.controller";
import {
    approveBranchZodSchema,
    createBranchZodSchema,
    updateBranchZodSchema,
} from "./branch.validation";

const router = express.Router();

router.get("/", optionalAuth, BranchController.getAllBranches);

router.get("/:id", optionalAuth, BranchController.getSingleBranch);

router.post(
    "/create",
    checkAuth(Role.SUPER_ADMIN, Role.VENDOR, Role.ADMIN),
    validateRequest(createBranchZodSchema),
    BranchController.createBranch
);

router.patch(
    "/:id/approval",
    checkAuth(Role.SUPER_ADMIN),
    validateRequest(approveBranchZodSchema),
    BranchController.approveBranch
);

router.patch(
    "/:id",
    checkAuth(Role.SUPER_ADMIN, Role.VENDOR, Role.ADMIN, Role.BRANCH_MANAGER),
    validateRequest(updateBranchZodSchema),
    BranchController.updateBranch
);

router.delete(
    "/:id",
    checkAuth(Role.SUPER_ADMIN, Role.VENDOR, Role.ADMIN),
    BranchController.deleteBranch
);

export const BranchRoutes = router;
