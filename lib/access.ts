import { db } from "@/db";
import { purchases, products, users } from "@/db/schema";
import { eq, and, isNull, sql } from "drizzle-orm";
import { auth, currentUser } from "@clerk/nextjs/server";
import { normalizeEmail } from "@/lib/kiwify";

/**
 * Vincula compras pendentes (feitas antes do cadastro) ao usuário pelo e-mail normalizado.
 */
export async function reconcilePendingPurchases(
    userId: string,
    email: string
): Promise<number> {
    const normalized = normalizeEmail(email);
    if (!normalized || !normalized.includes("@")) return 0;

    const updated = await db
        .update(purchases)
        .set({ userId })
        .where(
            and(
                isNull(purchases.userId),
                sql`lower(${purchases.kiwifyEmail}) = ${normalized}`
            )
        )
        .returning({ id: purchases.id });

    return updated.length;
}

/**
 * Verifica se há compras pendentes (userId IS NULL) para um e-mail normalizado.
 */
async function hasPendingPurchasesForEmail(email: string): Promise<boolean> {
    const normalized = normalizeEmail(email);
    if (!normalized || !normalized.includes("@")) return false;

    const [pending] = await db
        .select({ id: purchases.id })
        .from(purchases)
        .where(
            and(
                isNull(purchases.userId),
                sql`lower(${purchases.kiwifyEmail}) = ${normalized}`
            )
        )
        .limit(1);

    return Boolean(pending);
}

/**
 * Get the internal user ID from the Clerk session.
 * Performs just-in-time sync if the Clerk webhook hasn't synced the user yet,
 * and reconciles pending pre-signup Kiwify purchases ONLY for Clerk-verified emails.
 */
export async function getCurrentUser() {
    const { userId: clerkId } = await auth();
    if (!clerkId) return null;

    try {
        let [user] = await db
            .select()
            .from(users)
            .where(eq(users.clerkId, clerkId))
            .limit(1);

        let verifiedEmails: string[] | null = null;

        const loadVerifiedClerkInfo = async () => {
            const clerkUser = await currentUser();
            if (!clerkUser) return null;

            const verified = (clerkUser.emailAddresses ?? [])
                .filter((e) => e.verification?.status === "verified")
                .map((e) => normalizeEmail(e.emailAddress))
                .filter((e) => e.includes("@"));

            const primaryObj = clerkUser.primaryEmailAddress ?? clerkUser.emailAddresses?.[0];
            const primaryEmail = primaryObj?.emailAddress
                ? normalizeEmail(primaryObj.emailAddress)
                : "";
            const fullName = [clerkUser.firstName, clerkUser.lastName]
                .filter(Boolean)
                .join(" ")
                .trim();

            return { verified, primaryEmail, fullName };
        };

        if (!user) {
            const info = await loadVerifiedClerkInfo();
            if (info && info.primaryEmail && info.primaryEmail.includes("@")) {
                const [synced] = await db
                    .insert(users)
                    .values({
                        clerkId,
                        email: info.primaryEmail,
                        name: info.fullName || null,
                    })
                    .onConflictDoUpdate({
                        target: users.clerkId,
                        set: {
                            email: info.primaryEmail,
                            name: info.fullName || null,
                            updatedAt: new Date(),
                        },
                    })
                    .returning();

                user = synced;
                verifiedEmails = info.verified;
            }
        }

        if (user?.email) {
            try {
                // Só busca no Clerk e reconcilia se existir compra pendente para o e-mail
                const hasPending = await hasPendingPurchasesForEmail(user.email);
                if (hasPending) {
                    if (verifiedEmails === null) {
                        const info = await loadVerifiedClerkInfo();
                        verifiedEmails = info?.verified ?? [];
                    }
                    const normalizedUserEmail = normalizeEmail(user.email);
                    if (verifiedEmails.includes(normalizedUserEmail)) {
                        await reconcilePendingPurchases(
                            user.id,
                            normalizedUserEmail
                        );
                    }
                }
            } catch (reconcileError) {
                console.error(
                    "[Access] Falha ao reconciliar compras pendentes:",
                    reconcileError
                );
            }
        }

        return user ?? null;
    } catch {
        // Silently fails and falls back to unauthenticated features if DB is disconnected
        return null;
    }
}

/**
 * Check if a user has purchased a product that unlocks
 * a specific collection slug.
 */
export async function hasAccessToCollection(
    userId: string,
    collectionSlug: string
): Promise<boolean> {
    // Get all user purchases with product details
    const userPurchases = await db
        .select({
            collectionSlugs: products.collectionSlugs,
        })
        .from(purchases)
        .innerJoin(products, eq(purchases.productId, products.id))
        .where(
            and(
                eq(purchases.userId, userId),
                eq(purchases.status, "approved")
            )
        );

    const normalizeSlug = (value: string) => {
        const trimmed = value.trim();
        return trimmed === "plano-de-redencao" ? "o-plano-de-redencao" : trimmed;
    };

    const normalizedSlug = normalizeSlug(collectionSlug);
    if (!normalizedSlug) return false;

    // Check if any purchased product unlocks this collection
    return userPurchases.some((p) => {
        if (!p.collectionSlugs) return false;
        const slugs = p.collectionSlugs
            .split(",")
            .map(normalizeSlug)
            .filter(Boolean);
        return slugs.some(
            (s) =>
                s === normalizedSlug ||
                normalizedSlug.startsWith(`${s}:`) ||
                s.startsWith(`${normalizedSlug}:`)
        );
    });
}

/**
 * Get all collection slugs the user has access to.
 */
export async function getUserAccessibleSlugs(
    userId: string
): Promise<string[]> {
    const userPurchases = await db
        .select({
            collectionSlugs: products.collectionSlugs,
        })
        .from(purchases)
        .innerJoin(products, eq(purchases.productId, products.id))
        .where(
            and(
                eq(purchases.userId, userId),
                eq(purchases.status, "approved")
            )
        );

    const slugs = new Set<string>();
    for (const p of userPurchases) {
        if (p.collectionSlugs) {
            p.collectionSlugs
                .split(",")
                .map((s) => s.trim())
                .forEach((s) => slugs.add(s));
        }
    }
    return [...slugs];
}

/**
 * Get all active products for the pricing page.
 */
export async function getActiveProducts() {
    return db
        .select()
        .from(products)
        .where(eq(products.isActive, true))
        .orderBy(products.priceInCents);
}
