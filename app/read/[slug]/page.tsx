import { notFound } from "next/navigation";
import type { Viewport } from "next";
import { EbookReader } from "@/components/ui/ebook-reader";
import { PdfEbookViewerClient } from "@/components/ui/pdf-ebook-viewer-client";
import { getCurrentUser, hasAccessToCollection } from "@/lib/access";

export const dynamic = "force-dynamic";

export const viewport: Viewport = {
    width: "device-width",
    initialScale: 1,
    maximumScale: 5,
    userScalable: true,
    viewportFit: "cover",
};

interface PageProps {
    params: Promise<{
        slug: string;
    }>;
    searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}

type ReadableContent = {
    pdfPath: string;
    title: string;
    kind: "ebook" | "kids-activity" | "kids-story";
    requiredCollection: string;
};

// Allowlist server-side de todos os conteúdos legíveis (autorização nunca depende de query params)
const CONTENT_MAP: Record<string, ReadableContent> = {
    // Ebooks teológicos
    "o-plano-de-redencao": {
        pdfPath: "/pdfs/ebooks/plano-de-redencao.pdf",
        title: "O Plano de Redenção",
        kind: "ebook",
        requiredCollection: "o-plano-de-redencao",
    },
    "plano-de-redencao": {
        pdfPath: "/pdfs/ebooks/plano-de-redencao.pdf",
        title: "O Plano de Redenção",
        kind: "ebook",
        requiredCollection: "o-plano-de-redencao",
    },
    "visao-geral-velho-testamento": {
        pdfPath: "/pdfs/ebooks/visao-geral-vt.pdf",
        title: "Visão Geral do Velho Testamento",
        kind: "ebook",
        requiredCollection: "visao-geral-velho-testamento",
    },
    "visao-geral-novo-testamento": {
        pdfPath: "/pdfs/ebooks/visao-geral-nt.pdf",
        title: "Visão Geral do Novo Testamento",
        kind: "ebook",
        requiredCollection: "visao-geral-novo-testamento",
    },
    // Kids — Atividades (10)
    "caca-palavras": {
        pdfPath: "/pdfs/kids/caca-palavras.pdf",
        title: "Caça Palavras Bíblico",
        kind: "kids-activity",
        requiredCollection: "fun-bible-kids:atividades",
    },
    "caligrafia": {
        pdfPath: "/pdfs/kids/caligrafia.pdf",
        title: "Caligrafia Bíblica",
        kind: "kids-activity",
        requiredCollection: "fun-bible-kids:atividades",
    },
    "caminhos-biblicos": {
        pdfPath: "/pdfs/kids/caminhos-biblicos.pdf",
        title: "Caminhos Bíblicos",
        kind: "kids-activity",
        requiredCollection: "fun-bible-kids:atividades",
    },
    "cruzadinha": {
        pdfPath: "/pdfs/kids/cruzadinha.pdf",
        title: "Cruzadinha Bíblica",
        kind: "kids-activity",
        requiredCollection: "fun-bible-kids:atividades",
    },
    "desenhos-biblicos": {
        pdfPath: "/pdfs/kids/desenhos-biblicos.pdf",
        title: "Desenhos Bíblicos para Colorir",
        kind: "kids-activity",
        requiredCollection: "fun-bible-kids:atividades",
    },
    "detetive": {
        pdfPath: "/pdfs/kids/detetive.pdf",
        title: "Detetive Bíblico",
        kind: "kids-activity",
        requiredCollection: "fun-bible-kids:atividades",
    },
    "matematica-biblica": {
        pdfPath: "/pdfs/kids/matematica-biblica.pdf",
        title: "Matemática Bíblica",
        kind: "kids-activity",
        requiredCollection: "fun-bible-kids:atividades",
    },
    "pesquisa": {
        pdfPath: "/pdfs/kids/pesquisa.pdf",
        title: "Pesquisa Bíblica",
        kind: "kids-activity",
        requiredCollection: "fun-bible-kids:atividades",
    },
    "quiz": {
        pdfPath: "/pdfs/kids/quiz.pdf",
        title: "Quiz Bíblico",
        kind: "kids-activity",
        requiredCollection: "fun-bible-kids:atividades",
    },
    "ligue-as-sombras": {
        pdfPath: "/pdfs/kids/ligue-as-sombras.pdf",
        title: "Ligue as Sombras",
        kind: "kids-activity",
        requiredCollection: "fun-bible-kids:atividades",
    },
    // Kids — Histórias (10)
    "davi-contra-golias": {
        pdfPath: "/pdfs/kids/historias/davi-contra-golias.pdf",
        title: "Davi Contra Golias",
        kind: "kids-story",
        requiredCollection: "fun-bible-kids:historias",
    },
    "pesca-milagrosa": {
        pdfPath: "/pdfs/kids/historias/pesca-milagrosa.pdf",
        title: "A Pesca Milagrosa",
        kind: "kids-story",
        requiredCollection: "fun-bible-kids:historias",
    },
    "ressurreicao-de-lazaro": {
        pdfPath: "/pdfs/kids/historias/ressurreicao-de-lazaro.pdf",
        title: "A Ressurreição de Lázaro",
        kind: "kids-story",
        requiredCollection: "fun-bible-kids:historias",
    },
    "estrada-de-damasco": {
        pdfPath: "/pdfs/kids/historias/estrada-de-damasco.pdf",
        title: "O Milagre na Estrada de Damasco",
        kind: "kids-story",
        requiredCollection: "fun-bible-kids:historias",
    },
    "jose-do-egito": {
        pdfPath: "/pdfs/kids/historias/jose-do-egito.pdf",
        title: "José do Egito",
        kind: "kids-story",
        requiredCollection: "fun-bible-kids:historias",
    },
    "profeta-elias": {
        pdfPath: "/pdfs/kids/historias/profeta-elias.pdf",
        title: "O Profeta Elias",
        kind: "kids-story",
        requiredCollection: "fun-bible-kids:historias",
    },
    "profeta-daniel": {
        pdfPath: "/pdfs/kids/historias/profeta-daniel.pdf",
        title: "O Profeta Daniel",
        kind: "kids-story",
        requiredCollection: "fun-bible-kids:historias",
    },
    "milagre-em-cana": {
        pdfPath: "/pdfs/kids/historias/milagre-em-cana.pdf",
        title: "O Milagre em Caná",
        kind: "kids-story",
        requiredCollection: "fun-bible-kids:historias",
    },
    "sansao": {
        pdfPath: "/pdfs/kids/historias/sansao.pdf",
        title: "Sansão",
        kind: "kids-story",
        requiredCollection: "fun-bible-kids:historias",
    },
    "obediencia-de-lo": {
        pdfPath: "/pdfs/kids/historias/obediencia-de-lo.pdf",
        title: "A Obediência de Ló",
        kind: "kids-story",
        requiredCollection: "fun-bible-kids:historias",
    },
};

export default async function ReadPage({ params, searchParams }: PageProps) {
    const { slug } = await params;
    const resolvedSearchParams = await searchParams;
    const from = resolvedSearchParams?.from;

    if (!Object.hasOwn(CONTENT_MAP, slug)) {
        notFound();
    }
    const content = CONTENT_MAP[slug];

    const isKidsStory = content.kind === "kids-story";
    const isKidsContent =
        content.kind === "kids-story" || content.kind === "kids-activity";

    // Autorização derivada estritamente do conteúdo no servidor (visitantes sem login veem apenas a amostra)
    const user = await getCurrentUser();
    let hasAccess = false;

    if (user) {
        hasAccess = await hasAccessToCollection(
            user.id,
            content.requiredCollection
        );
    }

    const returnUrl =
        from === "home" || !user
            ? "/"
            : from === "kids" || isKidsContent
              ? "/kids"
              : "/learn";
    const returnLabel =
        returnUrl === "/" ? "Voltar ao início" : "Voltar para o App";

    // Amostra: 8 páginas para ebooks longos, 3 páginas para materiais Kids
    const samplePagesCount = content.kind === "ebook" ? 8 : 3;

    return (
        <EbookReader
            title={content.title}
            slug={slug}
            returnUrl={returnUrl}
            returnLabel={returnLabel}
            isSample={!hasAccess}
        >
            <PdfEbookViewerClient
                fileUrl={content.pdfPath}
                slug={slug}
                title={content.title}
                isSample={!hasAccess}
                isLandscape={isKidsStory}
                samplePagesCount={samplePagesCount}
            />
        </EbookReader>
    );
}
