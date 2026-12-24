import { Router } from "express";
import { createMulterUpload } from "../../config/multer.config";
import { checkAuth } from "../../middlewares/checkAuth";
import { checkPermission } from "../../middlewares/checkPermission";
import { validateRequest } from "../../middlewares/validateRequest";
import { Role } from "../user/user.interface";
import { SupplierController } from "./supplier.controller";
import { createSupplierZodSchema, updateSupplierZodSchema } from "./supplier.validation";

const router = Router();
const supplierUpload = createMulterUpload("suppliers");

router.get(
    "/",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN, Role.VENDOR, Role.BRANCH_MANAGER, Role.STAFF),
    checkPermission("Purchase & Suppliers", "view"),
    SupplierController.getAllSuppliers
);

router.get(
    "/:id",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN, Role.VENDOR, Role.BRANCH_MANAGER, Role.STAFF),
    checkPermission("Purchase & Suppliers", "view"),
    SupplierController.getSingleSupplier
);

router.post(
    "/create",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    checkPermission("Purchase & Suppliers", "create"),
    supplierUpload.single("file"),
    validateRequest(createSupplierZodSchema),
    SupplierController.createSupplier
);

router.patch(
    "/:id",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    checkPermission("Purchase & Suppliers", "edit"),
    supplierUpload.single("file"),
    validateRequest(updateSupplierZodSchema),
    SupplierController.updateSupplier
);

router.delete(
    "/:id",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    checkPermission("Purchase & Suppliers", "delete"),
    SupplierController.deleteSupplier
);

export const SupplierRoutes = router;
