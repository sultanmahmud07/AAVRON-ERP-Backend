import { Types } from "mongoose";

export interface INewsletter {
    email: string;
    vendor?: Types.ObjectId;
    branch?: Types.ObjectId;
    isSubscribed: boolean;
    source?: string;
    subscribedAt?: Date;
    unsubscribedAt?: Date;
    createdAt?: Date;
    updatedAt?: Date;
}
