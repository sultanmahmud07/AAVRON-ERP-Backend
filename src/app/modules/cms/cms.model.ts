import { model, Schema } from "mongoose";
import {
    ICms,
    ICmsCuratedTabItem,
    ICmsFeaturedCategory,
    ICmsHeroBanner,
    ICmsHomeSection,
    ICmsLookbookItem,
    ICmsNavbarItem,
    ICmsRunwayLook,
    ICmsRunwayPinItem,
} from "./cms.interface";

const cmsNavbarItemSchema = new Schema<ICmsNavbarItem>(
    {
        id: { type: String, required: true, trim: true },
        label: { type: String, required: true, trim: true },
        href: { type: String, required: true, trim: true },
        order: { type: Number, default: 0 },
        isVisible: { type: Boolean, default: true },
        isExternal: { type: Boolean, default: false },
    },
    { _id: false }
);

const cmsHeroBannerSchema = new Schema<ICmsHeroBanner>(
    {
        id: { type: String, required: true, trim: true },
        eyebrow: { type: String, trim: true },
        headline: { type: String, required: true, trim: true },
        subtitle: { type: String, trim: true },
        ctaLabel: { type: String, trim: true },
        ctaHref: { type: String, trim: true },
        secondaryLabel: { type: String, trim: true },
        secondaryHref: { type: String, trim: true },
        image: { type: String, required: true, trim: true },
        imageAlt: { type: String, trim: true },
        order: { type: Number, default: 0 },
        isActive: { type: Boolean, default: true },
    },
    { _id: false }
);

const cmsFeaturedCategorySchema = new Schema<ICmsFeaturedCategory>(
    {
        id: { type: String, required: true, trim: true },
        categoryId: { type: Schema.Types.ObjectId, ref: "Category" },
        name: { type: String, required: true, trim: true },
        slug: { type: String, required: true, trim: true, lowercase: true },
        image: { type: String, trim: true, default: "" },
        tagline: { type: String, trim: true },
        badge: { type: String, trim: true },
        startingPrice: { type: Number, default: 0, min: 0 },
        order: { type: Number, default: 0 },
        isVisible: { type: Boolean, default: true },
    },
    { _id: false }
);

const cmsLookbookItemSchema = new Schema<ICmsLookbookItem>(
    {
        id: { type: String, required: true, trim: true },
        image: { type: String, required: true, trim: true },
        handle: { type: String, trim: true },
        caption: { type: String, trim: true },
        href: { type: String, trim: true },
    },
    { _id: false }
);

const cmsCuratedTabItemSchema = new Schema<ICmsCuratedTabItem>(
    {
        id: { type: String, required: true, trim: true },
        label: { type: String, required: true, trim: true },
        title: { type: String, trim: true },
        subtitle: { type: String, trim: true },
        sourceType: {
            type: String,
            enum: ["trending", "new_arrivals", "best_sellers", "featured", "category", "custom"],
            default: "trending",
        },
        categorySlug: { type: String, trim: true },
        productIds: { type: [String], default: [] },
        limit: { type: Number, default: 8, min: 1, max: 30 },
        viewAllLabel: { type: String, trim: true },
        viewAllHref: { type: String, trim: true },
        order: { type: Number, default: 0 },
    },
    { _id: false }
);

const cmsRunwayPinItemSchema = new Schema<ICmsRunwayPinItem>(
    {
        id: { type: String, required: true, trim: true },
        slotLabel: { type: String, required: true, trim: true },
        productId: { type: String, trim: true },
        productSlug: { type: String, trim: true },
        pinX: { type: Number, default: 48, min: 0, max: 100 },
        pinY: { type: Number, default: 45, min: 0, max: 100 },
        tag: { type: String, trim: true },
    },
    { _id: false }
);

const cmsRunwayLookSchema = new Schema<ICmsRunwayLook>(
    {
        id: { type: String, required: true, trim: true },
        name: { type: String, required: true, trim: true },
        modelImage: { type: String, required: true, trim: true },
        modelImageAlt: { type: String, trim: true },
        bundleDiscountPercent: { type: Number, default: 10, min: 0, max: 80 },
        items: { type: [cmsRunwayPinItemSchema], default: [] },
        order: { type: Number, default: 0 },
        isActive: { type: Boolean, default: true },
    },
    { _id: false }
);

const cmsHomeSectionSchema = new Schema<ICmsHomeSection>(
    {
        id: { type: String, required: true, trim: true },
        type: {
            type: String,
            enum: [
                "hero",
                "runway_hero",
                "featured_categories",
                "curated_tabs",
                "product_slider",
                "promo_banner",
                "brand_statement",
                "social_gallery",
                "newsletter",
            ],
            required: true,
        },
        title: { type: String, trim: true },
        subtitle: { type: String, trim: true },
        description: { type: String, trim: true },
        viewAllLabel: { type: String, trim: true },
        viewAllHref: { type: String, trim: true },
        sourceType: {
            type: String,
            enum: ["trending", "new_arrivals", "best_sellers", "featured", "category", "custom"],
            default: "trending",
        },
        categorySlug: { type: String, trim: true },
        productIds: { type: [String], default: [] },
        limit: { type: Number, default: 8, min: 1, max: 30 },
        sectionBg: { type: String, enum: ["white", "gray"], default: "white" },
        hasBorder: { type: Boolean, default: false },
        autoPlayInterval: { type: Number, default: 4800, min: 1500 },
        socialHandle: { type: String, trim: true },
        socialUrl: { type: String, trim: true },
        lookbookItems: { type: [cmsLookbookItemSchema], default: [] },
        tabs: { type: [cmsCuratedTabItemSchema], default: [] },
        order: { type: Number, default: 0 },
        isVisible: { type: Boolean, default: true },
    },
    { _id: false }
);

const cmsSchema = new Schema<ICms>(
    {
        vendor: { type: Schema.Types.ObjectId, ref: "Vendor", required: true },
        branch: { type: Schema.Types.ObjectId, ref: "Branch" },
        announcementBar: {
            enabled: { type: Boolean, default: true },
            text: { type: String, default: "", trim: true },
        },
        navbar: {
            brandName: { type: String, default: "ARVYNO", trim: true },
            tagline: { type: String, default: "", trim: true },
            logo: { type: String, default: "", trim: true },
            phone: { type: String, default: "", trim: true },
            items: { type: [cmsNavbarItemSchema], default: [] },
        },
        heroBanners: { type: [cmsHeroBannerSchema], default: [] },
        promoBanner: {
            isActive: { type: Boolean, default: true },
            badgeText: { type: String, default: "", trim: true },
            headline: { type: String, default: "", trim: true },
            description: { type: String, default: "", trim: true },
            primaryCtaLabel: { type: String, default: "", trim: true },
            primaryCtaHref: { type: String, default: "/products", trim: true },
            secondaryCtaLabel: { type: String, default: "", trim: true },
            secondaryCtaHref: { type: String, default: "/categories", trim: true },
            image: { type: String, default: "", trim: true },
            imageAlt: { type: String, default: "", trim: true },
            pillars: { type: [String], default: [] },
        },
        featuredCategories: {
            sectionEyebrow: { type: String, default: "Curated Categories", trim: true },
            sectionTitle: { type: String, default: "Shop By Collection", trim: true },
            showAllActiveCategories: { type: Boolean, default: false },
            items: { type: [cmsFeaturedCategorySchema], default: [] },
        },
        runwayHero: {
            enabled: { type: Boolean, default: true },
            title: { type: String, default: "Try the Look.", trim: true },
            subtitle: {
                type: String,
                default: "Styled head to toe. Drag to orbit or tap a pin to shop the piece.",
                trim: true,
            },
            autoplay: { type: Boolean, default: true },
            autoplaySpeed: { type: Number, default: 5000, min: 2000, max: 15000 },
            accentColor: { type: String, default: "#3b0305", trim: true },
            looks: { type: [cmsRunwayLookSchema], default: [] },
        },
        homeSections: { type: [cmsHomeSectionSchema], default: [] },
        seo: {
            metaTitle: { type: String, default: "", trim: true },
            metaDescription: { type: String, default: "", trim: true },
            ogImage: { type: String, default: "", trim: true },
        },
        updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
    },
    {
        timestamps: true,
        versionKey: false,
    }
);

cmsSchema.index({ vendor: 1, branch: 1 }, { unique: true });

export const Cms = model<ICms>("Cms", cmsSchema);
