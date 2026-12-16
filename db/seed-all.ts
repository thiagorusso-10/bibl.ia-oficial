import { config } from "dotenv";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { eq } from "drizzle-orm";
import * as schema from "./schema";
import { collections, contentItems, products } from "./schema";
import { PRODUCT_META } from "../lib/product-meta";

// Carrega .env.local primeiro, com fallback para .env
config({ path: ".env.local" });
config();

const connectionString = process.env.DATABASE_URL;

if (!connectionString || connectionString.includes("dummy")) {
    console.error(
        "❌ DATABASE_URL não encontrada. Configure a URL do Neon em .env.local antes de rodar o seed."
    );
    process.exit(1);
}

if (connectionString.includes("supabase.com")) {
    console.error(
        "❌ DATABASE_URL ainda está apontando para o Supabase. Atualize .env.local com a URL do Neon (*.neon.tech) antes de rodar o seed."
    );
    process.exit(1);
}

const sql = neon(connectionString);
const db = drizzle(sql, { schema });

async function upsertCollection(data: {
    title: string;
    slug: string;
    description: string;
    type: "COURSE" | "RESOURCE_BANK";
    imageUrl: string;
}) {
    const [row] = await db
        .insert(collections)
        .values(data)
        .onConflictDoUpdate({
            target: collections.slug,
            set: {
                title: data.title,
                description: data.description,
                type: data.type,
                imageUrl: data.imageUrl,
                updatedAt: new Date(),
            },
        })
        .returning();
    return row;
}

async function ensureContentItems(
    collectionId: string,
    items: Array<{
        title: string;
        orderIndex: number;
        contentType: "TEXT_CHAPTER" | "PDF_FILE" | "SLIDE_STORY";
        fileUrl: string;
        categoryTag: string;
    }>
) {
    const existing = await db
        .select({ fileUrl: contentItems.fileUrl })
        .from(contentItems)
        .where(eq(contentItems.collectionId, collectionId));

    const existingUrls = new Set(existing.map((e) => e.fileUrl).filter(Boolean));
    const toInsert = items
        .filter((item) => !existingUrls.has(item.fileUrl))
        .map((item) => ({
            collectionId,
            ...item,
        }));

    if (toInsert.length > 0) {
        await db.insert(contentItems).values(toInsert);
    }

    return {
        inserted: toInsert.length,
        skipped: items.length - toInsert.length,
    };
}

async function seedAll() {
    console.log("🌱 Iniciando seed idempotente no Neon Postgres...\n");

    // 1. Collections (upsert seguro pelo slug)
    const redemptionCourse = await upsertCollection({
        title: "O Plano de Redenção",
        slug: "o-plano-de-redencao",
        description:
            "Um estudo profundo sobre o plano redentor de Deus desde a criação até a consumação. Explore como cada momento da história bíblica aponta para Cristo.",
        type: "COURSE",
        imageUrl: "/images/ebooks/plano-de-redencao-capa.png",
    });

    const vtCourse = await upsertCollection({
        title: "Visão Geral do Velho Testamento",
        slug: "visao-geral-velho-testamento",
        description:
            "Uma panorâmica completa dos 39 livros do Antigo Testamento. Do Pentateuco aos Profetas Menores, descubra o fio condutor da história de Deus com Seu povo.",
        type: "COURSE",
        imageUrl: "/images/ebooks/visao-geral-vt-capa.png",
    });

    const ntCourse = await upsertCollection({
        title: "Visão Geral do Novo Testamento",
        slug: "visao-geral-novo-testamento",
        description:
            "Uma panorâmica completa dos 27 livros do Novo Testamento. Dos Evangelhos ao Apocalipse, descubra a mensagem de cada autor inspirado.",
        type: "COURSE",
        imageUrl: "/images/ebooks/visao-geral-nt-capa.png",
    });

    const kidsBank = await upsertCollection({
        title: "Fun Bible Kids",
        slug: "fun-bible-kids",
        description:
            "Atividades bíblicas divertidas para crianças! Colorir, histórias, matemática bíblica e muito mais. Perfeito para pais e educadores.",
        type: "RESOURCE_BANK",
        imageUrl: "/images/kids-zone.jpg",
    });

    console.log("  ✅ 4 collections sincronizadas");

    // 2. Content Items — Ebooks (3)
    const r1 = await ensureContentItems(redemptionCourse.id, [
        {
            title: "O Plano de Redenção — Ebook Completo",
            orderIndex: 1,
            contentType: "PDF_FILE",
            fileUrl: "/pdfs/ebooks/plano-de-redencao.pdf",
            categoryTag: "Ebook",
        },
    ]);
    const r2 = await ensureContentItems(vtCourse.id, [
        {
            title: "Visão Geral do Velho Testamento — Ebook Completo",
            orderIndex: 1,
            contentType: "PDF_FILE",
            fileUrl: "/pdfs/ebooks/visao-geral-vt.pdf",
            categoryTag: "Ebook",
        },
    ]);
    const r3 = await ensureContentItems(ntCourse.id, [
        {
            title: "Visão Geral do Novo Testamento — Ebook Completo",
            orderIndex: 1,
            contentType: "PDF_FILE",
            fileUrl: "/pdfs/ebooks/visao-geral-nt.pdf",
            categoryTag: "Ebook",
        },
    ]);

    // 3. Content Items — Fun Bible Kids (10 atividades + 10 histórias)
    const rKids = await ensureContentItems(kidsBank.id, [
        {
            title: "Caça Palavras Bíblico",
            orderIndex: 1,
            contentType: "PDF_FILE",
            fileUrl: "/pdfs/kids/caca-palavras.pdf",
            categoryTag: "Caça Palavras",
        },
        {
            title: "Caligrafia Bíblica",
            orderIndex: 2,
            contentType: "PDF_FILE",
            fileUrl: "/pdfs/kids/caligrafia.pdf",
            categoryTag: "Caligrafia",
        },
        {
            title: "Caminhos Bíblicos",
            orderIndex: 3,
            contentType: "PDF_FILE",
            fileUrl: "/pdfs/kids/caminhos-biblicos.pdf",
            categoryTag: "Caminhos",
        },
        {
            title: "Cruzadinha Bíblica",
            orderIndex: 4,
            contentType: "PDF_FILE",
            fileUrl: "/pdfs/kids/cruzadinha.pdf",
            categoryTag: "Cruzadinha",
        },
        {
            title: "Desenhos Bíblicos para Colorir",
            orderIndex: 5,
            contentType: "PDF_FILE",
            fileUrl: "/pdfs/kids/desenhos-biblicos.pdf",
            categoryTag: "Colorir",
        },
        {
            title: "Detetive Bíblico",
            orderIndex: 6,
            contentType: "PDF_FILE",
            fileUrl: "/pdfs/kids/detetive.pdf",
            categoryTag: "Detetive",
        },
        {
            title: "Matemática Bíblica",
            orderIndex: 7,
            contentType: "PDF_FILE",
            fileUrl: "/pdfs/kids/matematica-biblica.pdf",
            categoryTag: "Matemática",
        },
        {
            title: "Pesquisa Bíblica",
            orderIndex: 8,
            contentType: "PDF_FILE",
            fileUrl: "/pdfs/kids/pesquisa.pdf",
            categoryTag: "Pesquisa",
        },
        {
            title: "Quiz Bíblico",
            orderIndex: 9,
            contentType: "PDF_FILE",
            fileUrl: "/pdfs/kids/quiz.pdf",
            categoryTag: "Quiz",
        },
        {
            title: "Ligue as Sombras",
            orderIndex: 10,
            contentType: "PDF_FILE",
            fileUrl: "/pdfs/kids/ligue-as-sombras.pdf",
            categoryTag: "Ligue as Sombras",
        },
        {
            title: "Davi contra Golias",
            orderIndex: 11,
            contentType: "SLIDE_STORY",
            fileUrl: "/pdfs/kids/historias/davi-contra-golias.pdf",
            categoryTag: "História",
        },
        {
            title: "A Pesca Milagrosa",
            orderIndex: 12,
            contentType: "SLIDE_STORY",
            fileUrl: "/pdfs/kids/historias/pesca-milagrosa.pdf",
            categoryTag: "História",
        },
        {
            title: "Ressurreição de Lázaro",
            orderIndex: 13,
            contentType: "SLIDE_STORY",
            fileUrl: "/pdfs/kids/historias/ressurreicao-de-lazaro.pdf",
            categoryTag: "História",
        },
        {
            title: "O Milagre na Estrada de Damasco",
            orderIndex: 14,
            contentType: "SLIDE_STORY",
            fileUrl: "/pdfs/kids/historias/estrada-de-damasco.pdf",
            categoryTag: "História",
        },
        {
            title: "José do Egito",
            orderIndex: 15,
            contentType: "SLIDE_STORY",
            fileUrl: "/pdfs/kids/historias/jose-do-egito.pdf",
            categoryTag: "História",
        },
        {
            title: "O Profeta Elias",
            orderIndex: 16,
            contentType: "SLIDE_STORY",
            fileUrl: "/pdfs/kids/historias/profeta-elias.pdf",
            categoryTag: "História",
        },
        {
            title: "O Profeta Daniel",
            orderIndex: 17,
            contentType: "SLIDE_STORY",
            fileUrl: "/pdfs/kids/historias/profeta-daniel.pdf",
            categoryTag: "História",
        },
        {
            title: "O Milagre em Caná",
            orderIndex: 18,
            contentType: "SLIDE_STORY",
            fileUrl: "/pdfs/kids/historias/milagre-em-cana.pdf",
            categoryTag: "História",
        },
        {
            title: "Sansão",
            orderIndex: 19,
            contentType: "SLIDE_STORY",
            fileUrl: "/pdfs/kids/historias/sansao.pdf",
            categoryTag: "História",
        },
        {
            title: "A Obediência de Ló",
            orderIndex: 20,
            contentType: "SLIDE_STORY",
            fileUrl: "/pdfs/kids/historias/obediencia-de-lo.pdf",
            categoryTag: "História",
        },
    ]);

    const totalInserted = r1.inserted + r2.inserted + r3.inserted + rKids.inserted;
    const totalSkipped = r1.skipped + r2.skipped + r3.skipped + rKids.skipped;
    console.log(
        `  ✅ Content items sincronizados (${totalInserted} inseridos, ${totalSkipped} já existentes)`
    );

    // 4. Products (8 produtos com upsert seguro pelo slug + kiwifyLink)
    const productRows = [
        {
            slug: "ebook-plano-redencao",
            title: "O Plano de Redenção",
            description: "Ebook completo sobre o plano redentor de Deus.",
            priceInCents: 1990,
            collectionSlugs: "o-plano-de-redencao",
        },
        {
            slug: "ebook-visao-vt",
            title: "Visão Geral do VT",
            description: "Ebook panorâmico dos 39 livros do Antigo Testamento.",
            priceInCents: 1990,
            collectionSlugs: "visao-geral-velho-testamento",
        },
        {
            slug: "ebook-visao-nt",
            title: "Visão Geral do NT",
            description: "Ebook panorâmico dos 27 livros do Novo Testamento.",
            priceInCents: 1990,
            collectionSlugs: "visao-geral-novo-testamento",
        },
        {
            slug: "kids-atividades",
            title: "Kids — Atividades Bíblicas",
            description: "10 atividades bíblicas divertidas para imprimir.",
            priceInCents: 2790,
            collectionSlugs: "fun-bible-kids:atividades",
        },
        {
            slug: "kids-historias",
            title: "Kids — Histórias Bíblicas",
            description: "10 histórias bíblicas ilustradas para crianças.",
            priceInCents: 2790,
            collectionSlugs: "fun-bible-kids:historias",
        },
        {
            slug: "combo-ebooks",
            title: "🎁 COMBO — Todos os Ebooks",
            description: "Os 3 ebooks teológicos com desconto especial.",
            priceInCents: 3990,
            collectionSlugs:
                "o-plano-de-redencao,visao-geral-velho-testamento,visao-geral-novo-testamento",
        },
        {
            slug: "combo-kids",
            title: "🎁 COMBO — Kids Completo",
            description: "Atividades + Histórias bíblicas para crianças.",
            priceInCents: 3990,
            collectionSlugs: "fun-bible-kids",
        },
        {
            slug: "combo-tudo",
            title: "🏆 COMBO TUDO — Acesso Total",
            description:
                "Todos os ebooks + todo o conteúdo kids. O melhor custo-benefício!",
            priceInCents: 5990,
            collectionSlugs:
                "o-plano-de-redencao,visao-geral-velho-testamento,visao-geral-novo-testamento,fun-bible-kids",
        },
    ];

    for (const p of productRows) {
        const kiwifyLink = PRODUCT_META[p.slug]?.checkoutLink ?? null;
        await db
            .insert(products)
            .values({
                ...p,
                kiwifyLink,
                isActive: true,
            })
            .onConflictDoUpdate({
                target: products.slug,
                set: {
                    title: p.title,
                    description: p.description,
                    priceInCents: p.priceInCents,
                    collectionSlugs: p.collectionSlugs,
                    kiwifyLink,
                    isActive: true,
                },
            });
    }

    console.log(`  ✅ ${productRows.length} products sincronizados (com links Kiwify)`);
    console.log("\n🎉 Seed concluído com sucesso! Nenhum dado de usuário/compra foi apagado.");
    process.exit(0);
}

seedAll().catch((err) => {
    console.error("❌ Falha ao executar seed:", err);
    process.exit(1);
});
