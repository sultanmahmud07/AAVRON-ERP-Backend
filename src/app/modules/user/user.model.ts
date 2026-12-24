import { model, Schema } from "mongoose";
import { IAuthProvider, IsActive, IUser, Role } from "./user.interface";


const authProviderSchema = new Schema<IAuthProvider>({
    provider: { type: String, required: true },
    providerId: { type: String, required: true }
}, {
    versionKey: false,
    _id: false
})

const userSchema = new Schema<IUser>({
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    password: { type: String },
    role: {
        type: String,
        enum: Object.values(Role),
        default: Role.USER
    },
    vendor: {
        type: Schema.Types.ObjectId,
        ref: "Vendor",
    },
    branch: {
        type: Schema.Types.ObjectId,
        ref: "Branch",
    },
    branches: [
        {
            type: Schema.Types.ObjectId,
            ref: "Branch",
        },
    ],
    customRole: {
        type: Schema.Types.ObjectId,
        ref: "VendorRole",
    },
    department: { type: String, trim: true },
    permissions: { type: Schema.Types.Mixed },
    phone: { type: String },
    picture: { type: String },
    address: { type: String },
    isDeleted: { type: Boolean, default: false },
    isActive: {
        type: String,
        enum: Object.values(IsActive),
        default: IsActive.ACTIVE,
    },
    isVerified: { type: Boolean, default: false },
    auths: [authProviderSchema],
}, {
    timestamps: true,
    versionKey: false
})

export const User = model<IUser>("User", userSchema)