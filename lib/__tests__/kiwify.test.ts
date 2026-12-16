import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
    classifyKiwifyEvent,
    extractKiwifyOrderId,
    matchKiwifyProduct,
    normalizeEmail,
    resolveNextPurchaseStatus,
    verifyKiwifySignature,
} from "../kiwify";

const SAMPLE_PRODUCTS = [
    {
        slug: "ebook-plano-redencao",
        title: "O Plano de Redenção",
        kiwifyLink: "https://pay.kiwify.com.br/0ERy9ql",
    },
    {
        slug: "ebook-visao-vt",
        title: "Visão Geral do VT",
        kiwifyLink: "https://pay.kiwify.com.br/aQ2IJUy",
    },
    {
        slug: "ebook-visao-nt",
        title: "Visão Geral do NT",
        kiwifyLink: "https://pay.kiwify.com.br/vQtIjXv",
    },
    {
        slug: "kids-atividades",
        title: "Kids — Atividades Bíblicas",
        kiwifyLink: "https://pay.kiwify.com.br/JfaTXfn",
    },
    {
        slug: "kids-historias",
        title: "Kids — Histórias Bíblicas",
        kiwifyLink: "https://pay.kiwify.com.br/ZR3B2PY",
    },
    {
        slug: "combo-ebooks",
        title: "🎁 COMBO — Todos os Ebooks",
        kiwifyLink: "https://pay.kiwify.com.br/TdMHOs7",
    },
    {
        slug: "combo-kids",
        title: "🎁 COMBO — Kids Completo",
        kiwifyLink: "https://pay.kiwify.com.br/4ydgUbk",
    },
    {
        slug: "combo-tudo",
        title: "🏆 COMBO TUDO — Acesso Total",
        kiwifyLink: "https://pay.kiwify.com.br/PEPj7iz",
    },
];

test("normalizeEmail removes whitespace and lowercases", () => {
    assert.equal(normalizeEmail("  Cliente@Exemplo.COM  "), "cliente@exemplo.com");
});

test("verifyKiwifySignature accepts valid HMAC-SHA1 over rawBody and JSON.stringify", () => {
    const secret = "test_secret_123";
    const payload = { order_id: "ord_1", order_status: "paid" };
    const rawBodyPretty = JSON.stringify(payload, null, 2);

    const sigRaw = createHmac("sha1", secret).update(rawBodyPretty).digest("hex");
    const sigCompact = createHmac("sha1", secret)
        .update(JSON.stringify(payload))
        .digest("hex");

    assert.equal(
        verifyKiwifySignature({
            rawBody: rawBodyPretty,
            parsedPayload: payload,
            signature: sigRaw,
            secret,
        }),
        true
    );

    assert.equal(
        verifyKiwifySignature({
            rawBody: rawBodyPretty,
            parsedPayload: payload,
            signature: `sha1=${sigCompact.toUpperCase()}`,
            secret,
        }),
        true
    );
});

test("verifyKiwifySignature rejects missing, invalid or empty-secret signatures", () => {
    const payload = { order_id: "ord_1" };
    const rawBody = JSON.stringify(payload);

    assert.equal(
        verifyKiwifySignature({
            rawBody,
            parsedPayload: payload,
            signature: null,
            secret: "secret",
        }),
        false
    );

    assert.equal(
        verifyKiwifySignature({
            rawBody,
            parsedPayload: payload,
            signature: "deadbeef",
            secret: "secret",
        }),
        false
    );

    assert.equal(
        verifyKiwifySignature({
            rawBody,
            parsedPayload: payload,
            signature: createHmac("sha1", "secret").update(rawBody).digest("hex"),
            secret: "",
        }),
        false
    );
});

test("matchKiwifyProduct matches all 8 products from launch plan and DB titles", () => {
    const cases: Array<[string, string]> = [
        ["O Plano de Redenção", "ebook-plano-redencao"],
        ["Ebook Redencao", "ebook-plano-redencao"],
        ["Visão Geral do Antigo Testamento", "ebook-visao-vt"],
        ["Visão Geral do VT", "ebook-visao-vt"],
        ["Visão Geral do Novo Testamento", "ebook-visao-nt"],
        ["Visão Geral do NT", "ebook-visao-nt"],
        ["Atividades Kids Bíblicas", "kids-atividades"],
        ["Kids — Atividades Bíblicas", "kids-atividades"],
        ["Histórias Kids Bíblicas", "kids-historias"],
        ["Kids — Histórias Bíblicas", "kids-historias"],
        ["Combo Ebooks BIBL.IA", "combo-ebooks"],
        ["Combo Kids Completo", "combo-kids"],
        ["Combo Tudo — Acesso Total", "combo-tudo"],
    ];

    for (const [name, expectedSlug] of cases) {
        const matched = matchKiwifyProduct(name, SAMPLE_PRODUCTS);
        assert.equal(
            matched?.slug,
            expectedSlug,
            `Expected "${name}" to match "${expectedSlug}", got "${matched?.slug}"`
        );
    }
});

test("matchKiwifyProduct matches by Kiwify checkout code hint", () => {
    const matched = matchKiwifyProduct(
        "Produto Sem Palavra Chave",
        SAMPLE_PRODUCTS,
        "https://pay.kiwify.com.br/aQ2IJUy"
    );
    assert.equal(matched?.slug, "ebook-visao-vt");
});

test("matchKiwifyProduct returns null for unknown product instead of granting combo-tudo", () => {
    const matched = matchKiwifyProduct("Mentoria Particular VIP", SAMPLE_PRODUCTS);
    assert.equal(matched, null);
});

test("classifyKiwifyEvent handles approved, refunded and ignored events", () => {
    assert.equal(
        classifyKiwifyEvent({ webhook_event_type: "order_approved" }),
        "approved"
    );
    assert.equal(
        classifyKiwifyEvent({ webhook_event_type: "order.approved" }),
        "approved"
    );
    assert.equal(classifyKiwifyEvent({ order_status: "paid" }), "approved");

    assert.equal(
        classifyKiwifyEvent({ webhook_event_type: "order_refunded" }),
        "refunded"
    );
    assert.equal(
        classifyKiwifyEvent({ webhook_event_type: "chargedback" }),
        "refunded"
    );
    assert.equal(
        classifyKiwifyEvent({ order_status: "refunded" }),
        "refunded"
    );

    assert.equal(
        classifyKiwifyEvent({ webhook_event_type: "waiting_payment" }),
        "ignored"
    );
    assert.equal(
        classifyKiwifyEvent({ order_status: "waiting_payment" }),
        "ignored"
    );
});

test("extractKiwifyOrderId accepts string and numeric IDs and rejects missing values", () => {
    assert.equal(extractKiwifyOrderId({ order_id: "  ord_99  " }), "ord_99");
    assert.equal(extractKiwifyOrderId({ order_id: 123456 }), "123456");
    assert.equal(
        extractKiwifyOrderId({ Transaction: { order_id: "tx_77" } }),
        "tx_77"
    );
    assert.equal(extractKiwifyOrderId({ order_id: "   " }), null);
    assert.equal(extractKiwifyOrderId({}), null);
});

test("resolveNextPurchaseStatus never reactivates refunded purchase on approved retry", () => {
    assert.equal(resolveNextPurchaseStatus("refunded", "approved"), "refunded");
    assert.equal(resolveNextPurchaseStatus("approved", "refunded"), "refunded");
    assert.equal(resolveNextPurchaseStatus("approved", "approved"), "approved");
});
