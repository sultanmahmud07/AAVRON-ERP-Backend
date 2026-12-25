import { Request } from "express";
import multer from "multer";
import { CloudinaryStorage } from "multer-storage-cloudinary";
import { cloudinaryUpload } from "./cloudinary.config";

const CLOUDINARY_ROOT_FOLDER = "erp";

const resolveFolderFromRequest = (req: Request): string => {
    const base = `${req.baseUrl || ""} ${req.originalUrl || ""}`.toLowerCase();

    if (base.includes("/subcategory")) return `${CLOUDINARY_ROOT_FOLDER}/subcategories`;
    if (base.includes("/category")) return `${CLOUDINARY_ROOT_FOLDER}/categories`;
    if (base.includes("/brand")) return `${CLOUDINARY_ROOT_FOLDER}/brands`;
    if (base.includes("/supplier")) return `${CLOUDINARY_ROOT_FOLDER}/suppliers`;
    if (base.includes("/variant") || base.includes("/unit")) {
        return `${CLOUDINARY_ROOT_FOLDER}/variants`;
    }
    if (base.includes("/product")) return `${CLOUDINARY_ROOT_FOLDER}/products`;
    if (base.includes("/cms")) return `${CLOUDINARY_ROOT_FOLDER}/cms`;
    if (base.includes("/vendor")) return `${CLOUDINARY_ROOT_FOLDER}/vendors`;
    if (base.includes("/branch")) return `${CLOUDINARY_ROOT_FOLDER}/branches`;
    if (base.includes("/blog")) return `${CLOUDINARY_ROOT_FOLDER}/blogs`;
    if (base.includes("/review")) return `${CLOUDINARY_ROOT_FOLDER}/reviews`;
    if (base.includes("/user") || base.includes("/customer")) {
        return `${CLOUDINARY_ROOT_FOLDER}/users`;
    }

    return `${CLOUDINARY_ROOT_FOLDER}/general`;
};

const createCloudinaryStorage = (explicitFolder?: string) =>
    new CloudinaryStorage({
        cloudinary: cloudinaryUpload,
        params: async (req, file) => {
            const originalName = file.originalname.toLowerCase();
            const nameWithoutExt =
                originalName.substring(0, originalName.lastIndexOf(".")) || originalName;

            const safeName = nameWithoutExt
                .replace(/\s+/g, "-")
                .replace(/[^a-z0-9-]/g, "");

            const uniqueFileName =
                Math.random().toString(36).substring(2) +
                "-" +
                Date.now() +
                "-" +
                safeName;

            const folder = explicitFolder
                ? `${CLOUDINARY_ROOT_FOLDER}/${explicitFolder}`
                : resolveFolderFromRequest(req as Request);

            return {
                folder,
                public_id: uniqueFileName,
                resource_type: "auto",
            };
        },
    });

export const createMulterUpload = (moduleFolder: string) =>
    multer({ storage: createCloudinaryStorage(moduleFolder) });

export const multerUpload = multer({ storage: createCloudinaryStorage() });
