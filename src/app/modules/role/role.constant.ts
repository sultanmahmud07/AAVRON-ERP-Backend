import { Role } from "../user/user.interface";
import { IRoleModulePermission } from "./role.interface";

export const ERP_PERMISSION_MODULES = [
    "Dashboard Overview",
    "Product Management",
    "Category Management",
    "Sales & POS Orders",
    "Purchase & Suppliers",
    "Due Management",
    "Finance & Cashflow",
    "Accounting & Ledger",
    "Asset Management",
    "Branch Management",
    "HRM & Payroll",
    "User Administration",
] as const;

export const roleSearchableFields = ["name", "slug", "description", "baseRole"];

export const buildPermissionMatrix = (
    overrides?: Partial<Record<string, Partial<IRoleModulePermission>>>,
    fallback: IRoleModulePermission = {
        view: false,
        create: false,
        edit: false,
        delete: false,
        export: false,
    }
): Record<string, IRoleModulePermission> => {
    const matrix: Record<string, IRoleModulePermission> = {};
    for (const mod of ERP_PERMISSION_MODULES) {
        matrix[mod] = {
            ...fallback,
            ...(overrides?.[mod] || {}),
        };
    }
    return matrix;
};

const ALL_TRUE: IRoleModulePermission = {
    view: true,
    create: true,
    edit: true,
    delete: true,
    export: true,
};

const VIEW_ONLY: IRoleModulePermission = {
    view: true,
    create: false,
    edit: false,
    delete: false,
    export: false,
};

export interface IDefaultRoleTemplate {
    name: string;
    slug: string;
    baseRole: Role;
    description: string;
    status: "Active" | "Inactive";
    isSystem: boolean;
    permissions: Record<string, IRoleModulePermission>;
}

export const DEFAULT_VENDOR_ROLE_TEMPLATES: IDefaultRoleTemplate[] = [
    {
        name: "Vendor Admin",
        slug: "vendor-admin",
        baseRole: Role.ADMIN,
        description:
            "Full company administration across all vendor branches, inventory, sales, finance, and team roles.",
        status: "Active",
        isSystem: true,
        permissions: buildPermissionMatrix({}, ALL_TRUE),
    },
    {
        name: "Branch Manager",
        slug: "branch-manager",
        baseRole: Role.BRANCH_MANAGER,
        description:
            "Manages assigned branch operations including products, sales/POS, staff, and reports.",
        status: "Active",
        isSystem: true,
        permissions: buildPermissionMatrix(
            {
                "Dashboard Overview": { view: true, export: true },
                "Product Management": { view: true, create: true, edit: true, delete: false, export: true },
                "Category Management": { view: true, create: true, edit: true, delete: false, export: true },
                "Sales & POS Orders": { view: true, create: true, edit: true, delete: false, export: true },
                "Purchase & Suppliers": { view: true, create: true, edit: true, delete: false, export: true },
                "Due Management": { view: true, create: true, edit: true, delete: false, export: true },
                "Finance & Cashflow": { view: true, create: true, edit: false, delete: false, export: true },
                "Branch Management": { view: true, create: false, edit: true, delete: false, export: true },
                "HRM & Payroll": { view: true, create: true, edit: true, delete: false, export: false },
                "User Administration": { view: true, create: true, edit: true, delete: false, export: false },
            },
            VIEW_ONLY
        ),
    },
    {
        name: "Accountant",
        slug: "accountant",
        baseRole: Role.STAFF,
        description:
            "Manages financial ledgers, payments, expenses, due balances, and tax/profit reports.",
        status: "Active",
        isSystem: false,
        permissions: buildPermissionMatrix(
            {
                "Dashboard Overview": { view: true, export: true },
                "Finance & Cashflow": ALL_TRUE,
                "Accounting & Ledger": ALL_TRUE,
                "Due Management": { view: true, create: true, edit: true, delete: false, export: true },
                "Sales & POS Orders": { view: true, create: false, edit: false, delete: false, export: true },
                "Purchase & Suppliers": { view: true, create: false, edit: false, delete: false, export: true },
            },
            { view: false, create: false, edit: false, delete: false, export: false }
        ),
    },
    {
        name: "Sales & POS Cashier",
        slug: "sales-pos-cashier",
        baseRole: Role.STAFF,
        description:
            "Handles POS billing, sales orders, customer receipts, and viewing branch stock.",
        status: "Active",
        isSystem: false,
        permissions: buildPermissionMatrix(
            {
                "Dashboard Overview": VIEW_ONLY,
                "Product Management": VIEW_ONLY,
                "Category Management": VIEW_ONLY,
                "Sales & POS Orders": { view: true, create: true, edit: true, delete: false, export: true },
                "Due Management": { view: true, create: true, edit: false, delete: false, export: false },
            },
            { view: false, create: false, edit: false, delete: false, export: false }
        ),
    },
    {
        name: "Inventory Manager",
        slug: "inventory-manager",
        baseRole: Role.STAFF,
        description:
            "Manages catalog products, categories, suppliers, warehouses, and stock adjustments.",
        status: "Active",
        isSystem: false,
        permissions: buildPermissionMatrix(
            {
                "Dashboard Overview": VIEW_ONLY,
                "Product Management": ALL_TRUE,
                "Category Management": ALL_TRUE,
                "Purchase & Suppliers": { view: true, create: true, edit: true, delete: false, export: true },
                "Asset Management": { view: true, create: true, edit: true, delete: false, export: true },
            },
            { view: false, create: false, edit: false, delete: false, export: false }
        ),
    },
];
