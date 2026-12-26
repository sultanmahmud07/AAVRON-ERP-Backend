import { Router } from "express";
import { checkAuth } from "../../middlewares/checkAuth";
import { checkPermission } from "../../middlewares/checkPermission";
import { optionalAuth } from "../../middlewares/optionalAuth";
import { validateRequest } from "../../middlewares/validateRequest";
import { Role } from "../user/user.interface";
import { OrderController } from "./order.controller";
import {
    createOrderZodSchema,
    sendOrderEmailZodSchema,
    sendOrderSmsZodSchema,
    updateOrderStatusZodSchema,
    updateOrderZodSchema,
} from "./order.validation";

const router = Router();

// Guest Checkout, Website Authenticated Checkout, and Dashboard New Sale
router.post(
    "/create",
    optionalAuth,
    validateRequest(createOrderZodSchema),
    OrderController.createOrder
);

router.get(
    "/my-orders",
    checkAuth(...Object.values(Role)),
    OrderController.getUserOrders
);

router.get(
    "/summary",
    checkAuth(Role.ADMIN, Role.SUPER_ADMIN, Role.VENDOR, Role.BRANCH_MANAGER, Role.STAFF),
    checkPermission("Sales & POS Orders", "view"),
    OrderController.getOrdersSummary
);

router.get(
    "/",
    checkAuth(Role.ADMIN, Role.SUPER_ADMIN, Role.VENDOR, Role.BRANCH_MANAGER, Role.STAFF),
    checkPermission("Sales & POS Orders", "view"),
    OrderController.getAllOrders
);

router.get("/:id/invoice-pdf", optionalAuth, OrderController.downloadInvoicePdf);

router.post(
    "/:id/send-email",
    checkAuth(Role.ADMIN, Role.SUPER_ADMIN, Role.VENDOR, Role.BRANCH_MANAGER, Role.STAFF),
    checkPermission("Sales & POS Orders", "view"),
    validateRequest(sendOrderEmailZodSchema),
    OrderController.sendInvoiceEmail
);

router.post(
    "/:id/send-sms",
    checkAuth(Role.ADMIN, Role.SUPER_ADMIN, Role.VENDOR, Role.BRANCH_MANAGER, Role.STAFF),
    checkPermission("Sales & POS Orders", "view"),
    validateRequest(sendOrderSmsZodSchema),
    OrderController.sendConfirmationSms
);

router.get("/:id", optionalAuth, OrderController.getSingleOrder);

router.patch(
    "/:id/status",
    checkAuth(Role.ADMIN, Role.SUPER_ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    checkPermission("Sales & POS Orders", "edit"),
    validateRequest(updateOrderStatusZodSchema),
    OrderController.updateOrderStatus
);

router.patch(
    "/:id",
    checkAuth(Role.ADMIN, Role.SUPER_ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    checkPermission("Sales & POS Orders", "edit"),
    validateRequest(updateOrderZodSchema),
    OrderController.updateOrder
);

router.patch("/:id/cancel", optionalAuth, OrderController.cancelOrder);

router.delete(
    "/:id",
    checkAuth(Role.ADMIN, Role.SUPER_ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    checkPermission("Sales & POS Orders", "delete"),
    OrderController.deleteOrder
);

export const OrderRoutes = router;
