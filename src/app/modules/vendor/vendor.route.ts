import express from "express";
import { createMulterUpload } from "../../config/multer.config";
import { checkAuth } from "../../middlewares/checkAuth";
import { optionalAuth } from "../../middlewares/optionalAuth";
import { validateRequest } from "../../middlewares/validateRequest";
import { Role } from "../user/user.interface";
import { VendorController } from "./vendor.controller";
import {
    createVendorZodSchema,
    updateVendorStatusZodSchema,
    updateVendorZodSchema,
} from "./vendor.validation";

const router = express.Router();
const vendorUpload = createMulterUpload("vendors");

router.get("/", optionalAuth, VendorController.getAllVendors);

router.get(
    "/my-vendor",
    checkAuth(...Object.values(Role)),
    VendorController.getMyVendor
);

router.get("/:idOrSlug", optionalAuth, VendorController.getSingleVendor);

router.post(
    "/create",
    checkAuth(Role.SUPER_ADMIN),
    vendorUpload.single("file"),
    validateRequest(createVendorZodSchema),
    VendorController.createVendor
);

router.patch(
    "/:id",
    checkAuth(Role.SUPER_ADMIN, Role.VENDOR),
    vendorUpload.single("file"),
    validateRequest(updateVendorZodSchema),
    VendorController.updateVendor
);

router.patch(
    "/:id/status",
    checkAuth(Role.SUPER_ADMIN),
    validateRequest(updateVendorStatusZodSchema),
    VendorController.updateVendorStatus
);

router.delete(
    "/:id",
    checkAuth(Role.SUPER_ADMIN),
    VendorController.deleteVendor
);

export const VendorRoutes = router;
