import { model, Schema } from "mongoose";
import { CUSTOMER_SOURCE, ICustomer } from "./customer.interface";

const customerSchema = new Schema<ICustomer>(
    {
        customerCode: { type: String, required: true, trim: true },
        vendor: { type: Schema.Types.ObjectId, ref: "Vendor", required: true },
        branch: { type: Schema.Types.ObjectId, ref: "Branch" },
        user: { type: Schema.Types.ObjectId, ref: "User" },
        name: { type: String, required: true, trim: true },
        email: { type: String, trim: true, lowercase: true },
        phone: { type: String, trim: true },
        address: { type: String, trim: true },
        city: { type: String, trim: true },
        country: { type: String, default: "Bangladesh", trim: true },
        source: {
            type: String,
            enum: Object.values(CUSTOMER_SOURCE),
            default: CUSTOMER_SOURCE.DASHBOARD_MANUAL,
        },
        totalOrders: { type: Number, default: 0, min: 0 },
        totalSpent: { type: Number, default: 0, min: 0 },
        lastOrderNumber: { type: String, trim: true },
        lastOrderAt: { type: Date },
        status: {
            type: String,
            enum: ["Active", "Inactive"],
            default: "Active",
        },
        notes: { type: String, trim: true },
        isDeleted: { type: Boolean, default: false },
    },
    {
        timestamps: true,
        versionKey: false,
    }
);

customerSchema.index({ vendor: 1, customerCode: 1 }, { unique: true });
customerSchema.index({ vendor: 1, branch: 1, status: 1 });
customerSchema.index({ vendor: 1, email: 1 });
customerSchema.index({ vendor: 1, phone: 1 });
customerSchema.index({ vendor: 1, user: 1 });

export const Customer = model<ICustomer>("Customer", customerSchema);
