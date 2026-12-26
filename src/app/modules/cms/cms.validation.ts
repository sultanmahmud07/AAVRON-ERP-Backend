import { z } from "zod";

const optionalObjectId = z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, "Invalid ID")
    .optional()
    .or(z.literal(""));

const navbarItemSchema = z.object({
    id: z.string().min(1),
    label: z.string().min(1, "Link label is required").max(80),
    href: z.string().min(1, "Link URL is required").max(300),
    order: z.coerce.number().default(0),
    isVisible: z.boolean().default(true),
    isExternal: z.boolean().optional().default(false),
});

const heroBannerSchema = z.object({
    id: z.string().min(1),
    eyebrow: z.string().max(150).optional().default(""),
    headline: z.string().min(1, "Banner headline is required").max(160),
    subtitle: z.string().max(250).optional().default(""),
    ctaLabel: z.string().max(60).optional().default("SHOP NOW"),
    ctaHref: z.string().max(300).optional().default("/products"),
    secondaryLabel: z.string().max(60).optional().default(""),
    secondaryHref: z.string().max(300).optional().default(""),
    image: z.string().min(1, "Banner image is required"),
    imageAlt: z.string().max(200).optional().default(""),
    order: z.coerce.number().default(0),
    isActive: z.boolean().default(true),
});

const promoBannerSchema = z.object({
    isActive: z.boolean().default(true),
    badgeText: z.string().max(80).optional().default(""),
    headline: z.string().max(180).optional().default(""),
    description: z.string().max(400).optional().default(""),
    primaryCtaLabel: z.string().max(60).optional().default(""),
    primaryCtaHref: z.string().max(300).optional().default("/products"),
    secondaryCtaLabel: z.string().max(60).optional().default(""),
    secondaryCtaHref: z.string().max(300).optional().default("/categories"),
    image: z.string().optional().default(""),
    imageAlt: z.string().max(200).optional().default(""),
    pillars: z.array(z.string().max(80)).max(6).optional().default([]),
});

const featuredCategorySchema = z.object({
    id: z.string().min(1),
    categoryId: optionalObjectId,
    name: z.string().min(1).max(120),
    slug: z.string().min(1).max(140),
    image: z.string().optional().default(""),
    tagline: z.string().max(180).optional().default(""),
    badge: z.string().max(50).optional().default(""),
    startingPrice: z.coerce.number().min(0).optional().default(0),
    order: z.coerce.number().default(0),
    isVisible: z.boolean().default(true),
});

const lookbookItemSchema = z.object({
    id: z.string().min(1),
    image: z.string().min(1),
    handle: z.string().max(80).optional().default(""),
    caption: z.string().max(220).optional().default(""),
    href: z.string().max(300).optional().default("/products"),
});

const curatedTabItemSchema = z.object({
    id: z.string().min(1),
    label: z.string().min(1, "Tab title is required").max(60),
    title: z.string().max(160).optional().default(""),
    subtitle: z.string().max(120).optional().default(""),
    sourceType: z
        .enum(["trending", "new_arrivals", "best_sellers", "featured", "category", "custom"])
        .default("trending"),
    categorySlug: z.string().max(140).optional().default(""),
    productIds: z.array(z.string()).optional().default([]),
    limit: z.coerce.number().min(1).max(30).optional().default(8),
    viewAllLabel: z.string().max(80).optional().default("View All"),
    viewAllHref: z.string().max(300).optional().default("/products"),
    order: z.coerce.number().default(0),
});

const runwayPinItemSchema = z.object({
    id: z.string().min(1),
    slotLabel: z.string().min(1, "Piece slot label is required").max(80),
    productId: z.string().max(100).optional().default(""),
    productSlug: z.string().max(160).optional().default(""),
    pinX: z.coerce.number().min(0).max(100).default(48),
    pinY: z.coerce.number().min(0).max(100).default(45),
    tag: z.string().max(40).optional().default(""),
});

const runwayLookSchema = z.object({
    id: z.string().min(1),
    name: z.string().min(1, "Look name is required").max(100),
    modelImage: z.string().min(1, "Model image is required"),
    modelImageAlt: z.string().max(200).optional().default(""),
    bundleDiscountPercent: z.coerce.number().min(0).max(80).optional().default(10),
    items: z.array(runwayPinItemSchema).default([]),
    order: z.coerce.number().default(0),
    isActive: z.boolean().default(true),
});

const homeSectionSchema = z.object({
    id: z.string().min(1),
    type: z.enum([
        "hero",
        "runway_hero",
        "featured_categories",
        "curated_tabs",
        "product_slider",
        "promo_banner",
        "brand_statement",
        "social_gallery",
        "newsletter",
    ]),
    title: z.string().max(160).optional().default(""),
    subtitle: z.string().max(120).optional().default(""),
    description: z.string().max(350).optional().default(""),
    viewAllLabel: z.string().max(80).optional().default("View All"),
    viewAllHref: z.string().max(300).optional().default("/products"),
    sourceType: z
        .enum(["trending", "new_arrivals", "best_sellers", "featured", "category", "custom"])
        .optional()
        .default("trending"),
    categorySlug: z.string().max(140).optional().default(""),
    productIds: z.array(z.string()).optional().default([]),
    limit: z.coerce.number().min(1).max(30).optional().default(8),
    sectionBg: z.enum(["white", "gray"]).optional().default("white"),
    hasBorder: z.boolean().optional().default(false),
    autoPlayInterval: z.coerce.number().min(1500).optional().default(4800),
    socialHandle: z.string().max(80).optional().default(""),
    socialUrl: z.string().max(300).optional().default(""),
    lookbookItems: z.array(lookbookItemSchema).optional().default([]),
    tabs: z.array(curatedTabItemSchema).optional().default([]),
    order: z.coerce.number().default(0),
    isVisible: z.boolean().default(true),
});

export const upsertCmsZodSchema = z.object({
    vendor: optionalObjectId,
    branch: optionalObjectId,
    announcementBar: z
        .object({
            enabled: z.boolean().default(true),
            text: z.string().max(250).optional().default(""),
        })
        .optional(),
    navbar: z
        .object({
            brandName: z.string().max(100).optional().default("ARVYNO"),
            tagline: z.string().max(180).optional().default(""),
            logo: z.string().optional().default(""),
            phone: z.string().max(40).optional().default(""),
            items: z.array(navbarItemSchema).default([]),
        })
        .optional(),
    heroBanners: z.array(heroBannerSchema).optional(),
    promoBanner: promoBannerSchema.optional(),
    featuredCategories: z
        .object({
            sectionEyebrow: z.string().max(80).optional().default("Curated Categories"),
            sectionTitle: z.string().max(120).optional().default("Shop By Collection"),
            showAllActiveCategories: z.boolean().default(false),
            items: z.array(featuredCategorySchema).default([]),
        })
        .optional(),
    runwayHero: z
        .object({
            enabled: z.boolean().default(true),
            title: z.string().max(120).optional().default("Try the Look."),
            subtitle: z.string().max(260).optional().default(""),
            autoplay: z.boolean().default(true),
            autoplaySpeed: z.coerce.number().min(2000).max(15000).optional().default(5000),
            accentColor: z.string().max(30).optional().default("#3b0305"),
            looks: z.array(runwayLookSchema).default([]),
        })
        .optional(),
    homeSections: z.array(homeSectionSchema).optional(),
    seo: z
        .object({
            metaTitle: z.string().max(160).optional().default(""),
            metaDescription: z.string().max(320).optional().default(""),
            ogImage: z.string().optional().default(""),
        })
        .optional(),
    deleteImages: z.array(z.string()).optional(),
});
