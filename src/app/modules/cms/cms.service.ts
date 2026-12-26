/* eslint-disable @typescript-eslint/no-explicit-any */
import httpStatus from "http-status-codes";
import { Types } from "mongoose";
import { deleteImageFromCLoudinary } from "../../config/cloudinary.config";
import AppError from "../../errorHelpers/AppError";
import { ITenantScope, toObjectId } from "../../utils/tenantScope";
import { Branch } from "../branch/branch.model";
import { Category } from "../category/category.model";
import { Product } from "../product/product.model";
import { Vendor } from "../vendor/vendor.model";
import { ICms, ICmsHomeSection, ICmsRunwayHero } from "./cms.interface";
import { Cms } from "./cms.model";

export const buildDefaultRunwayHero = (): ICmsRunwayHero => ({
    enabled: true,
    title: "Try the Look.",
    subtitle: "Styled head to toe with real catalog pieces. Drag to orbit or tap a pin to shop.",
    autoplay: true,
    autoplaySpeed: 5000,
    accentColor: "#3b0305",
    looks: [],
});

export const buildDefaultHomeSections = (brandName = "ARVYNO"): ICmsHomeSection[] => [
    {
        id: "sec-hero",
        type: "hero",
        title: "Hero Banner Slider",
        subtitle: "Top Carousel",
        order: 0,
        isVisible: true,
    },
    {
        id: "sec-featured-categories",
        type: "featured_categories",
        title: "Shop By Collection",
        subtitle: "Curated Categories",
        order: 1,
        isVisible: true,
    },
    {
        id: "sec-curated-tabs",
        type: "curated_tabs",
        title: "Trending Now",
        subtitle: "Popular Picks",
        tabs: [
            {
                id: "tab-trending",
                label: "Trending",
                title: "Trending Now",
                subtitle: "Popular Picks",
                sourceType: "trending",
                limit: 8,
                viewAllLabel: "View All Trending",
                viewAllHref: "/products?sort=trending",
                order: 0,
            },
            {
                id: "tab-new",
                label: "New Arrivals",
                title: "New Arrivals",
                subtitle: "Latest Drops",
                sourceType: "new_arrivals",
                limit: 8,
                viewAllLabel: "Explore New Arrivals",
                viewAllHref: "/categories/new-arrivals",
                order: 1,
            },
            {
                id: "tab-bestsellers",
                label: "Best Sellers",
                title: "Best Sellers",
                subtitle: "Customer Favorites",
                sourceType: "best_sellers",
                limit: 8,
                viewAllLabel: "View Best Sellers",
                viewAllHref: "/categories/best-sellers",
                order: 2,
            },
        ],
        order: 2,
        isVisible: true,
    },
    {
        id: "sec-trending-slider",
        type: "product_slider",
        subtitle: "Popular Essentials",
        title: "Trending Now",
        description: "Most in-demand silhouettes and customer favorites this season.",
        viewAllHref: "/products?sort=trending",
        viewAllLabel: "Explore All Trending",
        sourceType: "trending",
        limit: 8,
        sectionBg: "white",
        hasBorder: false,
        autoPlayInterval: 4400,
        order: 3,
        isVisible: true,
    },
    {
        id: "sec-promo-banner",
        type: "promo_banner",
        title: "Promotional Capsule Banner",
        subtitle: "Mid-Page Banner",
        order: 4,
        isVisible: true,
    },
    {
        id: "sec-new-arrivals",
        type: "product_slider",
        subtitle: "Latest Drop",
        title: "New Arrivals",
        description: "Fresh arrivals and seasonal essentials crafted for everyday quality.",
        viewAllHref: "/categories/new-arrivals",
        viewAllLabel: "View All New Drops",
        sourceType: "new_arrivals",
        limit: 8,
        sectionBg: "gray",
        hasBorder: true,
        autoPlayInterval: 4900,
        order: 5,
        isVisible: true,
    },
    {
        id: "sec-best-sellers",
        type: "product_slider",
        subtitle: "Customer Favorites",
        title: "Signature Best Sellers",
        description: "Top-rated essentials trusted by our customers nationwide.",
        viewAllHref: "/categories/best-sellers",
        viewAllLabel: "View All Best Sellers",
        sourceType: "best_sellers",
        limit: 8,
        sectionBg: "white",
        hasBorder: false,
        autoPlayInterval: 5400,
        order: 6,
        isVisible: true,
    },
    {
        id: "sec-brand-statement",
        type: "brand_statement",
        title: "Brand Manifesto",
        subtitle: brandName,
        order: 7,
        isVisible: true,
    },
    {
        id: "sec-social-gallery",
        type: "social_gallery",
        subtitle: "Community Lookbook",
        title: "Styled By The Community",
        socialHandle: `@${brandName.toLowerCase().replace(/\s+/g, "_")}`,
        socialUrl: "https://instagram.com",
        lookbookItems: [],
        order: 8,
        isVisible: true,
    },
    {
        id: "sec-newsletter",
        type: "newsletter",
        title: "Newsletter Signup",
        subtitle: "Stay Updated",
        order: 9,
        isVisible: true,
    },
];

const buildDefaultCmsPayload = async (
    vendorId: Types.ObjectId,
    branchId?: Types.ObjectId
): Promise<ICms> => {
    const [vendor, categories, activeProducts] = await Promise.all([
        Vendor.findById(vendorId),
        Category.find({ vendor: vendorId, status: "Active" }).sort({ createdAt: -1 }).limit(8),
        Product.find({ vendor: vendorId, status: "Active" })
            .select("name slug images")
            .sort({ createdAt: -1 })
            .limit(5),
    ]);

    const brandName = vendor?.name || "ARVYNO";
    const defaultSections = buildDefaultHomeSections(brandName);
    const socialSec = defaultSections.find((s) => s.type === "social_gallery");
    if (socialSec && activeProducts.length > 0) {
        socialSec.lookbookItems = activeProducts
            .filter((p) => Array.isArray(p.images) && p.images.length > 0)
            .map((p) => ({
                id: `lb-${p._id}`,
                image: p.images[0],
                handle: `@${brandName.toLowerCase().replace(/\s+/g, "_")}`,
                caption: p.name,
                href: `/products/${p.slug}`,
            }));
    }

    const defaultNavItems = [
        { id: "nav-home", label: "Home", href: "/", order: 0, isVisible: true },
        { id: "nav-all", label: "Shop All", href: "/products", order: 1, isVisible: true },
        ...categories.slice(0, 6).map((cat, idx) => ({
            id: `nav-cat-${cat._id}`,
            label: cat.name,
            href: `/categories/${cat.slug}`,
            order: idx + 2,
            isVisible: true,
        })),
        { id: "nav-categories", label: "Collections", href: "/categories", order: 8, isVisible: true },
        { id: "nav-about", label: "About", href: "/about", order: 9, isVisible: true },
        { id: "nav-contact", label: "Contact", href: "/contact", order: 10, isVisible: true },
    ];

    const defaultFeaturedCategories = categories.slice(0, 4).map((cat, idx) => ({
        id: `feat-${cat._id}`,
        categoryId: cat._id,
        name: cat.name,
        slug: cat.slug,
        image: cat.image || "/images/banners/banner-1.png",
        tagline: cat.tagline || `Explore ${cat.name}`,
        badge: cat.badge || "",
        startingPrice: cat.startingPrice || 599,
        order: idx,
        isVisible: true,
    }));

    return {
        vendor: vendorId,
        ...(branchId ? { branch: branchId } : {}),
        announcementBar: {
            enabled: true,
            text: "FREE EXPRESS DELIVERY ON ORDERS OVER ৳3,000 | CASH ON DELIVERY AVAILABLE NATIONWIDE",
        },
        navbar: {
            brandName,
            tagline: "WEAR YOUR IDENTITY.",
            logo: vendor?.logo || "",
            phone: vendor?.phone || "01327-357894",
            items: defaultNavItems,
        },
        heroBanners: [
            {
                id: "hero-1",
                eyebrow: "WEAR YOUR IDENTITY  •  PREMIUM ESSENTIALS",
                headline: "FEATURED COLLECTION",
                subtitle: "CURATED NEW ARRIVALS & EVERYDAY STAPLES",
                ctaLabel: "SHOP NOW",
                ctaHref: "/products",
                secondaryLabel: "COLLECTIONS",
                secondaryHref: "/categories",
                image: "/images/banners/banner-1.png",
                imageAlt: `${brandName} Hero Banner 1`,
                order: 0,
                isActive: true,
            },
            {
                id: "hero-2",
                eyebrow: "NEW SEASONAL DROP  •  DIRECT QC",
                headline: "SIGNATURE ESSENTIALS",
                subtitle: "BUILT FOR QUALITY, STYLE & EVERYDAY PERFORMANCE",
                ctaLabel: "SHOP NOW",
                ctaHref: "/categories/new-arrivals",
                secondaryLabel: "BEST SELLERS",
                secondaryHref: "/categories/best-sellers",
                image: "/images/banners/banner-2.png",
                imageAlt: `${brandName} Hero Banner 2`,
                order: 1,
                isActive: true,
            },
        ],
        promoBanner: {
            isActive: true,
            badgeText: "Featured Capsule",
            headline: "EVERYDAY ESSENTIALS, ELEVATED.",
            description:
                "Explore our signature seasonal releases, direct factory quality control, and nationwide cash-on-delivery.",
            primaryCtaLabel: "Shop All Products",
            primaryCtaHref: "/products",
            secondaryCtaLabel: "Browse Collections",
            secondaryCtaHref: "/categories",
            image: "/images/banners/secound-banner-design.png",
            imageAlt: `${brandName} Promotional Banner`,
            pillars: [
                "VERIFIED QUALITY",
                "CURATED ESSENTIALS",
                "DIRECT QC CHECKED",
                "NATIONWIDE COD",
            ],
        },
        featuredCategories: {
            sectionEyebrow: "Curated Categories",
            sectionTitle: "Shop By Collection",
            showAllActiveCategories: false,
            items: defaultFeaturedCategories,
        },
        runwayHero: buildDefaultRunwayHero(),
        homeSections: defaultSections,
        seo: {
            metaTitle: `${brandName} — Official Store`,
            metaDescription: `Shop authentic collections from ${brandName} with fast nationwide cash-on-delivery.`,
            ogImage: vendor?.logo || "",
        },
    };
};

const resolveCmsTenant = async (
    payload: { vendor?: string | Types.ObjectId; branch?: string | Types.ObjectId },
    tenant?: ITenantScope
) => {
    let vendorId = tenant?.isPlatformAdmin
        ? toObjectId(payload.vendor) || tenant?.vendorId
        : tenant?.vendorId || toObjectId(payload.vendor);
    const branchId = tenant?.branchId || toObjectId(payload.branch);

    if (branchId) {
        const branch = await Branch.findOne({ _id: branchId, isDeleted: { $ne: true } });
        if (!branch) {
            throw new AppError(httpStatus.NOT_FOUND, "Selected branch not found.");
        }
        if (vendorId && !branch.vendor.equals(vendorId)) {
            throw new AppError(
                httpStatus.FORBIDDEN,
                "Selected branch does not belong to this company/vendor."
            );
        }
        vendorId = vendorId || branch.vendor;
    }

    if (!vendorId) {
        throw new AppError(
            httpStatus.BAD_REQUEST,
            "Company/Vendor context is required to manage Website CMS."
        );
    }

    return { vendorId, branchId };
};

const getCms = async (query: Record<string, string>, tenant?: ITenantScope) => {
    let vendorId = tenant?.vendorId || toObjectId(query.vendor || query.vendorId);
    const branchId = tenant?.branchId || toObjectId(query.branch || query.branchId);

    if (!vendorId && query.vendorSlug) {
        const matchedVendor = await Vendor.findOne({
            slug: query.vendorSlug.trim().toLowerCase(),
            isDeleted: { $ne: true },
        });
        if (matchedVendor) vendorId = matchedVendor._id;
    }

    if (!vendorId && !tenant?.userId) {
        const primaryVendor =
            (await Vendor.findOne({
                isDeleted: { $ne: true },
                status: { $regex: /^active$/i },
            }).sort({ createdAt: 1 })) ||
            (await Vendor.findOne({ isDeleted: { $ne: true } }).sort({ createdAt: 1 }));
        if (primaryVendor) vendorId = primaryVendor._id;
    }

    if (!vendorId) {
        throw new AppError(
            httpStatus.BAD_REQUEST,
            "Company/Vendor context is required to retrieve Website CMS."
        );
    }

    let doc = null;
    if (branchId) {
        doc = await Cms.findOne({ vendor: vendorId, branch: branchId })
            .populate("vendor", "name slug shortName logo phone")
            .populate("branch", "branchName branchCode");
    }

    if (!doc) {
        doc = await Cms.findOne({
            vendor: vendorId,
            $or: [{ branch: { $exists: false } }, { branch: null }],
        })
            .populate("vendor", "name slug shortName logo phone")
            .populate("branch", "branchName branchCode");
    }

    if (!doc && !branchId) {
        const mainBranch = await Branch.findOne({
            vendor: vendorId,
            isMainBranch: true,
            isDeleted: { $ne: true },
        });
        if (mainBranch) {
            doc = await Cms.findOne({ vendor: vendorId, branch: mainBranch._id })
                .populate("vendor", "name slug shortName logo phone")
                .populate("branch", "branchName branchCode");
        }
        if (!doc) {
            doc = await Cms.findOne({ vendor: vendorId })
                .sort({ updatedAt: -1 })
                .populate("vendor", "name slug shortName logo phone")
                .populate("branch", "branchName branchCode");
        }
    }

    if (doc) {
        const docObj = doc.toObject();
        if (!docObj.homeSections || docObj.homeSections.length === 0) {
            docObj.homeSections = buildDefaultHomeSections(docObj.navbar?.brandName || "ARVYNO");
        }
        if (!docObj.runwayHero) {
            docObj.runwayHero = buildDefaultRunwayHero();
        }
        return docObj;
    }

    return buildDefaultCmsPayload(vendorId, branchId);
};

const upsertCms = async (
    payload: Partial<ICms> & { deleteImages?: string[] },
    tenant?: ITenantScope
) => {
    const { vendorId, branchId } = await resolveCmsTenant(
        { vendor: payload.vendor, branch: payload.branch },
        tenant
    );

    const sanitized: Record<string, any> = { ...payload };
    const deleteImages = Array.isArray(sanitized.deleteImages) ? sanitized.deleteImages : [];
    delete sanitized.deleteImages;
    delete sanitized.vendor;
    delete sanitized.branch;

    if (sanitized.featuredCategories?.items) {
        sanitized.featuredCategories.items = sanitized.featuredCategories.items.map(
            (item: any, idx: number) => ({
                ...item,
                order: typeof item.order === "number" ? item.order : idx,
                categoryId:
                    item.categoryId && /^[0-9a-fA-F]{24}$/.test(String(item.categoryId))
                        ? new Types.ObjectId(String(item.categoryId))
                        : undefined,
            })
        );
    }

    if (sanitized.heroBanners) {
        sanitized.heroBanners = sanitized.heroBanners.map((b: any, idx: number) => ({
            ...b,
            order: typeof b.order === "number" ? b.order : idx,
        }));
    }

    if (sanitized.navbar?.items) {
        sanitized.navbar.items = sanitized.navbar.items.map((nav: any, idx: number) => ({
            ...nav,
            order: typeof nav.order === "number" ? nav.order : idx,
        }));
    }

    if (sanitized.homeSections) {
        sanitized.homeSections = sanitized.homeSections.map((sec: any, idx: number) => ({
            ...sec,
            order: typeof sec.order === "number" ? sec.order : idx,
            ...(Array.isArray(sec.tabs)
                ? {
                      tabs: sec.tabs.map((tab: any, tIdx: number) => ({
                          ...tab,
                          order: typeof tab.order === "number" ? tab.order : tIdx,
                      })),
                  }
                : {}),
        }));
    }

    if (sanitized.runwayHero?.looks) {
        sanitized.runwayHero.looks = sanitized.runwayHero.looks.map(
            (look: any, idx: number) => ({
                ...look,
                order: typeof look.order === "number" ? look.order : idx,
            })
        );
    }

    const filter: Record<string, any> = {
        vendor: vendorId,
        ...(branchId ? { branch: branchId } : { branch: { $exists: false } }),
    };

    const updated = await Cms.findOneAndUpdate(
        filter,
        {
            $set: {
                ...sanitized,
                vendor: vendorId,
                ...(branchId ? { branch: branchId } : {}),
                ...(tenant?.userId ? { updatedBy: toObjectId(tenant.userId) } : {}),
            },
        },
        { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    )
        .populate("vendor", "name slug shortName logo phone")
        .populate("branch", "branchName branchCode");

    if (deleteImages.length > 0) {
        await Promise.all(
            deleteImages.map((url: string) => deleteImageFromCLoudinary(url).catch(() => null))
        );
    }

    return updated;
};

export const CmsService = {
    getCms,
    upsertCms,
};
