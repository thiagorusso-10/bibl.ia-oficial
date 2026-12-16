import { getActiveProducts } from "@/lib/access";
import { PrecosClient } from "./precos-client";
import {
    FALLBACK_PRODUCTS,
    PRODUCT_META,
    type ProductCard,
} from "@/lib/product-meta";

export const revalidate = 3600;

export default async function PrecosPage() {
    let products: ProductCard[] = FALLBACK_PRODUCTS;

    try {
        const raw = await getActiveProducts();
        if (raw.length > 0) {
            products = raw.map((p) => {
                const meta = PRODUCT_META[p.slug] ?? {
                    color: "bg-white",
                    features: [],
                };
                return {
                    slug: p.slug,
                    title: p.title,
                    description: p.description ?? "",
                    priceInCents: p.priceInCents,
                    color: meta.color,
                    highlight: meta.highlight,
                    features: meta.features,
                    checkoutLink: p.kiwifyLink || meta.checkoutLink || "",
                };
            });
        }
    } catch (error) {
        console.error("Erro ao carregar produtos (usando fallback):", error);
    }

    return <PrecosClient products={products} />;
}
