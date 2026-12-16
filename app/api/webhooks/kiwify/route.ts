import { db } from "@/db";
import { purchases, products, users } from "@/db/schema";
import { and, eq, sql } from "drizzle-orm";
import {
    classifyKiwifyEvent,
    extractKiwifyOrderId,
    matchKiwifyProduct,
    normalizeEmail,
    resolveNextPurchaseStatus,
    verifyKiwifySignature,
} from "@/lib/kiwify";

export async function POST(req: Request) {
    try {
        const secret = process.env.KIWIFY_WEBHOOK_SECRET;
        if (!secret) {
            console.error("[Kiwify Webhook] KIWIFY_WEBHOOK_SECRET is not configured");
            return new Response("Webhook secret not configured", { status: 500 });
        }

        const rawBody = await req.text();
        let payload: Record<string, unknown>;
        try {
            const parsed = JSON.parse(rawBody);
            if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
                return new Response("Invalid JSON payload", { status: 400 });
            }
            payload = parsed as Record<string, unknown>;
        } catch {
            return new Response("Invalid JSON", { status: 400 });
        }

        const url = new URL(req.url);
        const signature =
            url.searchParams.get("signature") ??
            req.headers.get("x-kiwify-signature") ??
            (typeof payload.signature === "string" ? payload.signature : null);

        const isValid = verifyKiwifySignature({
            rawBody,
            parsedPayload: payload,
            signature,
            secret,
        });

        if (!isValid) {
            console.warn("[Kiwify Webhook] Rejected request with invalid signature");
            return new Response("Invalid signature", { status: 401 });
        }

        const eventKind = classifyKiwifyEvent(payload);

        if (eventKind === "ignored") {
            console.log(
                `[Kiwify Webhook] Ignored event: ${String(payload.webhook_event_type ?? payload.order_status ?? "unknown")}`
            );
            return new Response("Event ignored", { status: 200 });
        }

        const orderId = extractKiwifyOrderId(payload);
        if (!orderId) {
            console.error("[Kiwify Webhook] Missing valid order_id in payload");
            return new Response("Missing order_id", { status: 400 });
        }

        if (eventKind === "refunded") {
            await db
                .update(purchases)
                .set({ status: "refunded" })
                .where(eq(purchases.kiwifyOrderId, orderId));
            console.log(
                `[Kiwify Webhook] Refund applied for order ${orderId}`
            );
            return new Response("Purchase refunded", { status: 200 });
        }

        // eventKind === "approved"
        const customerObj =
            (payload.Customer as Record<string, unknown> | undefined) ??
            (payload.customer as Record<string, unknown> | undefined) ??
            (payload.buyer as Record<string, unknown> | undefined);

        const rawEmail =
            typeof customerObj?.email === "string" ? customerObj.email : null;

        if (!rawEmail || !rawEmail.includes("@")) {
            console.error("[Kiwify Webhook] No valid buyer email found in payload");
            return new Response("Missing buyer email", { status: 400 });
        }

        const buyerEmail = normalizeEmail(rawEmail);

        const productObj =
            (payload.Product as Record<string, unknown> | undefined) ??
            (payload.product as Record<string, unknown> | undefined);
        const subscriptionObj = payload.Subscription as
            | { plan?: { name?: string } }
            | undefined;

        const productName = String(
            productObj?.product_name ??
                productObj?.name ??
                subscriptionObj?.plan?.name ??
                ""
        );

        const checkoutHint = String(
            productObj?.product_id ??
                payload.checkout_link ??
                productObj?.checkout_link ??
                ""
        );

        const allProducts = await db.select().from(products);
        const matchedProduct = matchKiwifyProduct(
            productName,
            allProducts,
            checkoutHint
        );

        if (!matchedProduct) {
            console.error(
                `[Kiwify Webhook] UNMATCHED_PRODUCT: "${productName}" (order=${orderId})`
            );
            return new Response("Product not matched", { status: 422 });
        }

        // Busca usuário já cadastrado pelo e-mail normalizado (pode ser null se comprou antes de criar conta)
        const [user] = await db
            .select()
            .from(users)
            .where(sql`lower(${users.email}) = ${buyerEmail}`)
            .limit(1);

        // Inserção atômica com proteção contra race condition via UNIQUE(kiwify_order_id, product_id)
        const [inserted] = await db
            .insert(purchases)
            .values({
                userId: user?.id ?? null,
                productId: matchedProduct.id,
                kiwifyOrderId: orderId,
                kiwifyEmail: buyerEmail,
                status: "approved",
            })
            .onConflictDoNothing({
                target: [purchases.kiwifyOrderId, purchases.productId],
            })
            .returning();

        if (!inserted) {
            const [existingPurchase] = await db
                .select()
                .from(purchases)
                .where(
                    and(
                        eq(purchases.kiwifyOrderId, orderId),
                        eq(purchases.productId, matchedProduct.id)
                    )
                )
                .limit(1);

            if (existingPurchase) {
                const nextStatus = resolveNextPurchaseStatus(
                    existingPurchase.status,
                    "approved"
                );
                await db
                    .update(purchases)
                    .set({
                        status: nextStatus,
                        userId: existingPurchase.userId ?? user?.id ?? null,
                        kiwifyEmail: buyerEmail,
                    })
                    .where(eq(purchases.id, existingPurchase.id));

                console.log(
                    `[Kiwify Webhook] Purchase already recorded (idempotent, status=${nextStatus}): ${orderId} -> ${matchedProduct.slug}`
                );
            }
            return new Response("Purchase already recorded", { status: 200 });
        }

        if (user) {
            console.log(
                `[Kiwify Webhook] ✅ Purchase recorded for existing user: ${buyerEmail} -> ${matchedProduct.slug} (${orderId})`
            );
            return new Response("Purchase recorded", { status: 200 });
        }

        console.log(
            `[Kiwify Webhook] 🕒 Pending purchase recorded (pre-signup): ${buyerEmail} -> ${matchedProduct.slug} (${orderId})`
        );
        return new Response(
            "Pending purchase recorded — will unlock on sign-up",
            { status: 200 }
        );
    } catch (err) {
        console.error("[Kiwify Webhook] Error:", err);
        return new Response("Internal error", { status: 500 });
    }
}
