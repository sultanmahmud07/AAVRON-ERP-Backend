import { Types } from "mongoose";

export type TVariantType = "Attribute" | "Unit" | "Specification" | "FabricCare";

export interface IVariant {
    _id?: Types.ObjectId;
    name: string;
    slug: string;
    type: TVariantType;
    shortName?: string;
    options: string[];
    isFavorite?: boolean;
    vendor: Types.ObjectId;
    branch?: Types.ObjectId;
    status: "Active" | "Inactive";
    isDeleted?: boolean;
    createdAt?: Date;
    updatedAt?: Date;
}
