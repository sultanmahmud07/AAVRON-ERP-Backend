import express from "express";
import { checkAuth } from "../../middlewares/checkAuth";
import { checkPermission } from "../../middlewares/checkPermission";
import { validateRequest } from "../../middlewares/validateRequest";
import { Role } from "../user/user.interface";
import { CustomerController } from "./customer.controller";
import { createCustomerZodSchema, updateCustomerZodSchema } from "./customer.validation";

const router = express.Router();

router.get(
    "/",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN, Role.VENDOR, Role.BRANCH_MANAGER, Role.STAFF),
    checkPermission("Sales & POS Orders", "view"),
    CustomerController.getAllCustomers
);

router.get(
    "/:id",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN, Role.VENDOR, Role.BRANCH_MANAGER, Role.STAFF),
    checkPermission("Sales & POS Orders", "view"),
    CustomerController.getSingleCustomer
);

router.get(
    "/:id/orders",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN, Role.VENDOR, Role.BRANCH_MANAGER, Role.STAFF),
    checkPermission("Sales & POS Orders", "view"),
    CustomerController.getCustomerOrders
);

router.post(
    "/create",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN, Role.VENDOR, Role.BRANCH_MANAGER, Role.STAFF),
    checkPermission("Sales & POS Orders", "create"),
    validateRequest(createCustomerZodSchema),
    CustomerController.createCustomer
);

router.patch(
    "/:id",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN, Role.VENDOR, Role.BRANCH_MANAGER, Role.STAFF),
    checkPermission("Sales & POS Orders", "edit"),
    validateRequest(updateCustomerZodSchema),
    CustomerController.updateCustomer
);

router.delete(
    "/:id",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    checkPermission("Sales & POS Orders", "delete"),
    CustomerController.deleteCustomer
);

export const CustomerRoutes = router;
