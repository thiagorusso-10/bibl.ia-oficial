import { createHmac, timingSafeEqual } from "node:crypto";

export function normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
}

export function normalizeText(value: string): string {
    return value
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, " ")
        .trim();
}

function safeHexEqual(a: string, b: string): boolean {
    const bufA = Buffer.from(a, "utf8");
    const bufB = Buffer.from(b, "utf8");
    if (bufA.length !== bufB.length) return false;
    return timingSafeEqual(bufA, bufB);
}

/**
 * Valida assinatura HMAC-SHA1 oficial da Kiwify usando timingSafeEqual.
 * Aceita cálculo sobre o rawBody ou sobre JSON.stringify(parsedPayload).
 */
export function verifyKiwifySignature(params: {
    rawBody: string;
    parsedPayload: unknown;
    signature: string | null;
    secret: string;
}): boolean {
    const { rawBody, parsedPayload, signature, secret } = params;
    if (!secret || !signature) return false;

    const cleanedSig = signature
        .trim()
        .replace(/^sha1=/i, "")
        .toLowerCase();

    if (!cleanedSig) return false;

    const hmacRaw = createHmac("sha1", secret)
        .update(rawBody)
        .digest("hex")
        .toLowerCase();

    if (safeHexEqual(cleanedSig, hmacRaw)) {
        return true;
    }

    try {
        const hmacJson = createHmac("sha1", secret)
            .update(JSON.stringify(parsedPayload))
            .digest("hex")
            .toLowerCase();

        return safeHexEqual(cleanedSig, hmacJson);
    } catch {
        return false;
    }
}

export type KiwifyEventKind = "approved" | "refunded" | "ignored";

export function classifyKiwifyEvent(
    payload: Record<string, unknown>
): KiwifyEventKind {
    const eventType = String(payload.webhook_event_type ?? "")
        .trim()
        .toLowerCase();
    const orderStatus = String(payload.order_status ?? "")
        .trim()
        .toLowerCase();

    const refundedEvents = new Set([
        "order_refunded",
        "order.refunded",
        "chargedback",
        "chargeback",
    ]);
    const refundedStatuses = new Set(["refunded", "chargedback", "chargeback"]);

    if (refundedEvents.has(eventType) || refundedStatuses.has(orderStatus)) {
        return "refunded";
    }

    const approvedEvents = new Set(["order_approved", "order.approved"]);
    if (approvedEvents.has(eventType) || orderStatus === "paid") {
        return "approved";
    }

    return "ignored";
}

/**
 * Extrai e normaliza order_id da Kiwify aceitando string ou number.
 * Retorna null se ausente ou vazio (nunca gera timestamp aleatório).
 */
export function extractKiwifyOrderId(
    payload: Record<string, unknown>
): string | null {
    const transaction =
        (payload.Transaction as Record<string, unknown> | undefined) ??
        undefined;
    const candidate =
        payload.order_id ??
        transaction?.order_id ??
        payload.transaction_id ??
        null;

    if (typeof candidate === "string" || typeof candidate === "number") {
        const trimmed = String(candidate).trim();
        return trimmed.length > 0 ? trimmed : null;
    }

    return null;
}

/**
 * Garante que um retry de order_approved nunca reative uma compra já reembolsada.
 */
export function resolveNextPurchaseStatus(
    currentStatus: string,
    incomingEvent: "approved" | "refunded"
): string {
    if (incomingEvent === "refunded") return "refunded";
    if (currentStatus === "refunded") return "refunded";
    return "approved";
}

type MatchRule = {
    slug: string;
    matches: (normalizedName: string) => boolean;
};

// Ordem: combos primeiro para nunca confundir combo com produto individual
const KEYWORD_RULES: MatchRule[] = [
    {
        slug: "combo-tudo",
        matches: (n) =>
            n.includes("combo tudo") ||
            n.includes("acesso total") ||
            n.includes("acesso completo") ||
            n.includes("pacote completo"),
    },
    {
        slug: "combo-ebooks",
        matches: (n) =>
            n.includes("combo ebooks") ||
            n.includes("combo e books") ||
            n.includes("combo ebook") ||
            n.includes("todos os ebooks") ||
            n.includes("todos os e books"),
    },
    {
        slug: "combo-kids",
        matches: (n) =>
            n.includes("combo kids") || n.includes("kids completo"),
    },
    {
        slug: "ebook-plano-redencao",
        matches: (n) => n.includes("redencao"),
    },
    {
        slug: "ebook-visao-vt",
        matches: (n) =>
            n.includes("antigo testamento") ||
            n.includes("velho testamento") ||
            n.includes("visao geral do vt") ||
            n.includes("visao vt"),
    },
    {
        slug: "ebook-visao-nt",
        matches: (n) =>
            n.includes("novo testamento") ||
            n.includes("visao geral do nt") ||
            n.includes("visao nt"),
    },
    {
        slug: "kids-atividades",
        matches: (n) =>
            n.includes("atividades kids") ||
            n.includes("kids atividades") ||
            n.includes("atividades biblicas") ||
            (n.includes("atividades") && n.includes("kids")),
    },
    {
        slug: "kids-historias",
        matches: (n) =>
            n.includes("historias kids") ||
            n.includes("kids historias") ||
            n.includes("historias biblicas") ||
            (n.includes("historias") && n.includes("kids")),
    },
];

function extractKiwifyCode(url?: string | null): string | null {
    if (!url) return null;
    const match = url.match(/pay\.kiwify\.com\.br\/([A-Za-z0-9]+)/i);
    return match ? match[1] : null;
}

/**
 * Faz o match seguro do produto da Kiwify com o catálogo no banco.
 * Nunca faz fallback para "combo-tudo" em caso de nome desconhecido.
 */
export function matchKiwifyProduct<
    T extends { slug: string; title: string; kiwifyLink?: string | null },
>(productName: string, allProducts: T[], checkoutHint?: string): T | null {
    // 1. Match por código do link Kiwify, se disponível no payload
    if (checkoutHint && checkoutHint.trim()) {
        const hint = checkoutHint.trim();
        for (const p of allProducts) {
            const code = extractKiwifyCode(p.kiwifyLink);
            if (code && hint.includes(code)) {
                return p;
            }
        }
    }

    const normalizedName = normalizeText(productName);
    if (!normalizedName) return null;

    // 2. Regras explícitas por palavra-chave (combos primeiro)
    for (const rule of KEYWORD_RULES) {
        if (rule.matches(normalizedName)) {
            const found = allProducts.find((p) => p.slug === rule.slug);
            if (found) return found;
        }
    }

    // 3. Fallback por slug ou título normalizado do banco
    for (const p of allProducts) {
        const normalizedSlug = normalizeText(p.slug);
        const normalizedTitle = normalizeText(p.title);
        if (
            (normalizedSlug && normalizedName.includes(normalizedSlug)) ||
            (normalizedTitle && normalizedName.includes(normalizedTitle))
        ) {
            return p;
        }
    }

    return null;
}
