import { Router } from "express";
import { AuthRoutes } from "../modules/auth/auth.route";
import { BlogRoutes } from "../modules/blog/blog.route";
import { BrandRoutes } from "../modules/brand/brand.route";
import { BranchRoutes } from "../modules/branch/branch.route";
import { CategoryRoutes } from "../modules/category/category.route";
import { CmsRoutes } from "../modules/cms/cms.route";
import { ContactRoutes } from "../modules/contact/contact.route";
import { CustomerRoutes } from "../modules/customer/customer.route";
import { InventoryRoutes } from "../modules/inventory/inventory.route";
import { NewsletterRoutes } from "../modules/newsletter/newsletter.route";
import { OrderRoutes } from "../modules/order/order.route";
import { OtpRoutes } from "../modules/otp/otp.route";
import { PaymentRoutes } from "../modules/payment/payment.route";
import { ProductRoutes } from "../modules/product/product.route";
import { ReviewRoutes } from "../modules/review/review.route";
import { RoleRoutes } from "../modules/role/role.route";
import { StatsRoutes } from "../modules/stats/stats.route";
import { SubcategoryRoutes } from "../modules/subcategory/subcategory.route";
import { SupplierRoutes } from "../modules/supplier/supplier.route";
import { UserRoutes } from "../modules/user/user.route";
import { VariantRoutes } from "../modules/variant/variant.route";
import { VendorRoutes } from "../modules/vendor/vendor.route";
import { WarehouseRoutes } from "../modules/warehouse/warehouse.route";

export const router = Router();

const moduleRoutes = [
    {
        path: "/user",
        route: UserRoutes,
    },
    {
        path: "/auth",
        route: AuthRoutes,
    },
    {
        path: "/vendor",
        route: VendorRoutes,
    },
    {
        path: "/branch",
        route: BranchRoutes,
    },
    {
        path: "/category",
        route: CategoryRoutes,
    },
    {
        path: "/cms",
        route: CmsRoutes,
    },
    {
        path: "/subcategory",
        route: SubcategoryRoutes,
    },
    {
        path: "/brand",
        route: BrandRoutes,
    },
    {
        path: "/variant",
        route: VariantRoutes,
    },
    {
        path: "/unit",
        route: VariantRoutes,
    },
    {
        path: "/supplier",
        route: SupplierRoutes,
    },
    {
        path: "/warehouse",
        route: WarehouseRoutes,
    },
    {
        path: "/product",
        route: ProductRoutes,
    },
    {
        path: "/inventory",
        route: InventoryRoutes,
    },
    {
        path: "/order",
        route: OrderRoutes,
    },
    {
        path: "/payment",
        route: PaymentRoutes,
    },
    {
        path: "/review",
        route: ReviewRoutes,
    },
    {
        path: "/role",
        route: RoleRoutes,
    },
    {
        path: "/contact",
        route: ContactRoutes,
    },
    {
        path: "/customer",
        route: CustomerRoutes,
    },
    {
        path: "/newsletter",
        route: NewsletterRoutes,
    },
    {
        path: "/blog",
        route: BlogRoutes,
    },
    {
        path: "/otp",
        route: OtpRoutes,
    },
    {
        path: "/stats",
        route: StatsRoutes,
    },
];

moduleRoutes.forEach((route) => {
    router.use(route.path, route.route);
});