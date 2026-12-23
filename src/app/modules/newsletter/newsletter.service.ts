/* eslint-disable @typescript-eslint/no-explicit-any */
import httpStatus from "http-status-codes";
import AppError from "../../errorHelpers/AppError";
import { QueryBuilder } from "../../utils/QueryBuilder";
import { sendEmail } from "../../utils/sendEmail";
import {
    buildTenantMongoFilter,
    isPlatformAdminRole,
    ITenantScope,
    toObjectId,
} from "../../utils/tenantScope";
import { newsletterSearchableFields } from "./newsletter.constant";
import { Newsletter } from "./newsletter.model";

const subscribe = async (
    payload: { email: string; source?: string; vendor?: string; branch?: string },
    tenant?: ITenantScope
) => {
    const email = payload.email.toLowerCase().trim();
    const source = payload.source || "website_footer";
    const vendorId = toObjectId(payload.vendor) || tenant?.vendorId;
    const branchId = toObjectId(payload.branch) || tenant?.branchId;

    let subscriber = await Newsletter.findOne({ email });
    let isNewSubscription = false;

    if (subscriber) {
        if (subscriber.isSubscribed) {
            return {
                subscriber,
                isAlreadySubscribed: true,
                message: "You are already subscribed to the ARVYNO Private Club Newsletter.",
            };
        }

        // Re-subscribe previously unsubscribed email
        subscriber.isSubscribed = true;
        subscriber.source = source;
        if (vendorId) subscriber.vendor = vendorId;
        if (branchId) subscriber.branch = branchId;
        subscriber.subscribedAt = new Date();
        subscriber.unsubscribedAt = undefined;
        await subscriber.save();
        isNewSubscription = true;
    } else {
        subscriber = await Newsletter.create({
            email,
            isSubscribed: true,
            source,
            ...(vendorId ? { vendor: vendorId } : {}),
            ...(branchId ? { branch: branchId } : {}),
            subscribedAt: new Date(),
        });
        isNewSubscription = true;
    }

    // Send welcome email to subscriber asynchronously
    if (isNewSubscription) {
        sendEmail({
            to: email,
            subject: "Welcome to the ARVYNO Private Club",
            templateName: "newsletterWelcome",
            templateData: {
                email,
            },
        }).catch((err: any) => {
            // eslint-disable-next-line no-console
            console.error("Failed to send newsletter welcome email:", err.message || err);
        });
    }

    return {
        subscriber,
        isAlreadySubscribed: false,
        message: "Thank you for subscribing to the ARVYNO Private Club Newsletter.",
    };
};

const unsubscribe = async (email: string) => {
    const formattedEmail = email.toLowerCase().trim();
    const subscriber = await Newsletter.findOne({ email: formattedEmail });

    if (!subscriber) {
        throw new AppError(httpStatus.NOT_FOUND, "Email not found in our newsletter list.");
    }

    subscriber.isSubscribed = false;
    subscriber.unsubscribedAt = new Date();
    await subscriber.save();

    return subscriber;
};

const getAllSubscribers = async (query: Record<string, string>, tenant?: ITenantScope) => {
    const baseFilter =
        tenant && (!isPlatformAdminRole(tenant.role) || tenant.vendorId || tenant.branchId)
            ? buildTenantMongoFilter(tenant, { allowUnassignedBranchForVendor: true })
            : {};

    const cleanQuery = { ...query };
    delete cleanQuery.vendor;
    delete cleanQuery.vendorId;
    delete cleanQuery.branch;
    delete cleanQuery.branchId;

    const queryBuilder = new QueryBuilder(Newsletter.find(baseFilter), cleanQuery);

    const subscribersQuery = queryBuilder
        .search(newsletterSearchableFields)
        .filter()
        .sort()
        .fields()
        .paginate();

    const [data, meta] = await Promise.all([
        subscribersQuery.build(),
        queryBuilder.getMeta(),
    ]);

    return { data, meta };
};

const deleteSubscriber = async (id: string) => {
    const subscriber = await Newsletter.findById(id);
    if (!subscriber) {
        throw new AppError(httpStatus.NOT_FOUND, "Subscriber not found.");
    }

    await Newsletter.findByIdAndDelete(id);
    return null;
};

const getNewsletterStats = async () => {
    const [total, active, unsubscribed] = await Promise.all([
        Newsletter.countDocuments(),
        Newsletter.countDocuments({ isSubscribed: true }),
        Newsletter.countDocuments({ isSubscribed: false }),
    ]);

    return {
        total,
        active,
        unsubscribed,
    };
};

export const NewsletterService = {
    subscribe,
    unsubscribe,
    getAllSubscribers,
    deleteSubscriber,
    getNewsletterStats,
};
