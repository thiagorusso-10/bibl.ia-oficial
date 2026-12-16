"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import {
    ZoomIn,
    ZoomOut,
    Lock,
    ArrowRight,
    ChevronLeft,
    ChevronRight,
    Share2,
    BookmarkCheck,
    X,
} from "lucide-react";
import Link from "next/link";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";

// Configure pdf.js worker
pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

interface PdfEbookViewerProps {
    fileUrl: string;
    slug?: string;
    title?: string;
    isSample?: boolean;
    isLandscape?: boolean;
    samplePagesCount?: number;
}

function VirtualizedPdfPage({
    pageNumber,
    pageWidth,
    isSample,
    isLandscape,
    isLastSamplePage,
}: {
    pageNumber: number;
    pageWidth: number;
    isSample: boolean;
    isLandscape?: boolean;
    isLastSamplePage: boolean;
}) {
    const wrapperRef = useRef<HTMLDivElement>(null);
    const [isVisible, setIsVisible] = useState(false);
    const [hasRendered, setHasRendered] = useState(false);
    const [aspectRatio, setAspectRatio] = useState<number | null>(null);

    useEffect(() => {
        if (!wrapperRef.current) return;
        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    setIsVisible(true);
                    setHasRendered(true);
                } else {
                    setIsVisible(false);
                }
            },
            { rootMargin: "2500px 0px" }
        );

        observer.observe(wrapperRef.current);
        return () => observer.disconnect();
    }, []);

    const fallbackRatio = isLandscape ? 0.5625 : 1.414;
    const currentHeight = pageWidth * (aspectRatio ?? fallbackRatio);

    return (
        <div
            ref={wrapperRef}
            className="pdf-page-wrapper flex justify-center mb-4 relative shrink-0"
            data-page-number={pageNumber}
            style={{ minHeight: currentHeight, width: pageWidth }}
        >
            {!isVisible && !hasRendered && (
                <div
                    className="bg-zinc-100 flex items-center justify-center rounded-md shadow-sm"
                    style={{ width: pageWidth, height: currentHeight }}
                >
                    <div className="w-8 h-8 border-4 border-zinc-300 border-t-[#60a5fa] rounded-full animate-spin" />
                </div>
            )}

            {(isVisible || hasRendered) && (
                <Page
                    pageNumber={pageNumber}
                    width={pageWidth}
                    className="shadow-2xl rounded-md overflow-hidden relative z-10 animate-in fade-in duration-500"
                    renderTextLayer={true}
                    renderAnnotationLayer={false}
                    loading={null}
                    onLoadSuccess={({ originalHeight, originalWidth }) => {
                        if (originalWidth > 0) {
                            setAspectRatio(originalHeight / originalWidth);
                        }
                    }}
                />
            )}

            {isSample && isLastSamplePage && (
                <div className="absolute bottom-0 left-0 w-full h-[60%] bg-gradient-to-t from-zinc-950 via-zinc-950/80 to-transparent z-20 pointer-events-none rounded-b-md" />
            )}
        </div>
    );
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 2;
const ZOOM_STEP = 0.25;

export function PdfEbookViewer({
    fileUrl,
    slug,
    title = "BIBL.IA",
    isSample = false,
    isLandscape = false,
    samplePagesCount = 3,
}: PdfEbookViewerProps) {
    const [numPages, setNumPages] = useState<number>(0);
    const [currentPage, setCurrentPage] = useState<number>(1);
    const [zoom, setZoom] = useState<number>(1);
    const [resumePage, setResumePage] = useState<number | null>(null);
    const [containerWidth, setContainerWidth] = useState<number>(800);
    const containerRef = useRef<HTMLDivElement>(null);

    const renderPages = isSample ? Math.min(numPages, samplePagesCount) : numPages;

    // Track visible page using IntersectionObserver
    useEffect(() => {
        if (renderPages === 0) return;

        const observer = new IntersectionObserver(
            (entries) => {
                const visibleEntries = entries.filter((entry) => entry.isIntersecting);
                if (visibleEntries.length > 0) {
                    const mostVisible = visibleEntries.reduce((prev, current) =>
                        prev.intersectionRatio > current.intersectionRatio ? prev : current
                    );
                    const pageNum = Number(
                        mostVisible.target.getAttribute("data-page-number")
                    );
                    if (pageNum) setCurrentPage(pageNum);
                }
            },
            { threshold: [0.1, 0.25, 0.5] }
        );

        const scope = containerRef.current ?? document;
        const pageElements = scope.querySelectorAll(".pdf-page-wrapper");
        pageElements.forEach((el) => observer.observe(el));

        return () => observer.disconnect();
    }, [renderPages, zoom]);

    // Salva a página atual no localStorage de forma segura (sem sobrescrever antes da retomada)
    useEffect(() => {
        if (!slug || numPages === 0 || currentPage < 1 || resumePage !== null) return;
        try {
            localStorage.setItem(`readerPage-${slug}`, String(currentPage));
        } catch {
            // Safari privado ou storage indisponível
        }
    }, [slug, numPages, currentPage, resumePage]);

    // Measure container width for responsive rendering
    useEffect(() => {
        let initialWidth = 0;
        function updateWidth() {
            if (window.visualViewport && window.visualViewport.scale !== 1) {
                return;
            }

            if (containerRef.current) {
                const newWidth = containerRef.current.clientWidth;
                if (initialWidth === 0 || Math.abs(initialWidth - newWidth) > 50) {
                    initialWidth = newWidth;
                    setContainerWidth(newWidth);
                }
            }
        }

        const initTimer = setTimeout(updateWidth, 100);

        let timeoutId: ReturnType<typeof setTimeout>;
        const resizeHandler = () => {
            clearTimeout(timeoutId);
            timeoutId = setTimeout(updateWidth, 400);
        };

        const orientationHandler = () => {
            clearTimeout(timeoutId);
            timeoutId = setTimeout(updateWidth, 400);
        };

        window.addEventListener("resize", resizeHandler);
        window.addEventListener("orientationchange", orientationHandler);

        return () => {
            clearTimeout(initTimer);
            clearTimeout(timeoutId);
            window.removeEventListener("resize", resizeHandler);
            window.removeEventListener("orientationchange", orientationHandler);
        };
    }, []);

    const onDocumentLoadSuccess = useCallback(
        ({ numPages: loadedPages }: { numPages: number }) => {
            setNumPages(loadedPages);
            if (!slug) return;
            try {
                const savedRaw = localStorage.getItem(`readerPage-${slug}`);
                const saved = Number(savedRaw);
                const maxAllowed = isSample
                    ? Math.min(loadedPages, samplePagesCount)
                    : loadedPages;
                if (Number.isInteger(saved) && saved > 1 && saved <= maxAllowed) {
                    setResumePage(saved);
                }
            } catch {
                // Storage indisponível
            }
        },
        [slug, isSample, samplePagesCount]
    );

    const goToPage = useCallback(
        (target: number) => {
            if (renderPages === 0) return;
            const clamped = Math.max(1, Math.min(renderPages, target));
            const el = document.querySelector(
                `.pdf-page-wrapper[data-page-number="${clamped}"]`
            );
            if (el) {
                el.scrollIntoView({ behavior: "smooth", block: "start" });
                setCurrentPage(clamped);
            }
        },
        [renderPages]
    );

    const handleShareOrDownload = useCallback(async () => {
        if (isSample) return;
        const fullUrl =
            typeof window !== "undefined"
                ? new URL(fileUrl, window.location.origin).toString()
                : fileUrl;

        try {
            if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
                await navigator.share({
                    title,
                    url: fullUrl,
                });
                return;
            }
        } catch (err) {
            // Usuário cancelou o menu nativo de compartilhamento
            if (err instanceof Error && err.name === "AbortError") {
                return;
            }
        }

        // Fallback para download direto
        const link = document.createElement("a");
        link.href = fileUrl;
        link.download = `${slug || "biblia-material"}.pdf`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }, [fileUrl, isSample, slug, title]);

    const baseWidth = Math.max(280, Math.min(containerWidth - 16, 900));
    const pageWidth = Math.round(baseWidth * zoom);

    return (
        <div ref={containerRef} className="w-full flex flex-col items-center pb-28">
            {isSample && (
                <div className="w-full max-w-2xl px-4 py-2.5 mt-2 mb-4 bg-[#FDE047] text-black text-sm font-bold flex flex-wrap items-center justify-between gap-2 border-2 border-black shadow-[4px_4px_0_#000] z-40">
                    <span>
                        Amostra gratuita ·{" "}
                        {numPages === 0
                            ? "carregando..."
                            : `${renderPages} de ${numPages} páginas`}
                    </span>
                    <Link
                        href="/precos"
                        className="underline decoration-2 underline-offset-4 hover:text-zinc-700 transition-colors duration-200 ease-out"
                    >
                        Liberar acesso completo
                    </Link>
                </div>
            )}

            {resumePage !== null && renderPages > 0 && (
                <div className="w-full max-w-2xl px-4 py-2.5 mb-4 bg-[#10B981] text-black text-sm font-bold flex items-center justify-between gap-3 border-2 border-black shadow-[4px_4px_0_#000] z-40">
                    <button
                        type="button"
                        onClick={() => {
                            goToPage(resumePage);
                            setResumePage(null);
                        }}
                        className="flex items-center gap-2 text-left hover:underline decoration-2 underline-offset-4"
                    >
                        <BookmarkCheck className="w-4 h-4 shrink-0" strokeWidth={2.5} />
                        <span>Continuar da página {resumePage}</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setResumePage(null)}
                        aria-label="Dispensar aviso de página salva"
                        className="p-1 hover:bg-black/10 rounded transition-colors duration-150"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>
            )}

            <div className="w-full overflow-x-auto pb-2">
                <Document
                    file={fileUrl}
                    onLoadSuccess={onDocumentLoadSuccess}
                    loading={
                        <div className="flex flex-col items-center justify-center py-32 gap-4">
                            <div className="w-10 h-10 border-4 border-zinc-600 border-t-[#60a5fa] rounded-full animate-spin" />
                            <p className="text-zinc-600 font-serif text-lg font-bold">
                                Iniciando leitura segura...
                            </p>
                        </div>
                    }
                    error={
                        <div className="flex flex-col items-center justify-center py-32 gap-4 text-center px-4">
                            <p className="text-red-600 font-black text-lg">
                                Não foi possível carregar a visualização agora.
                            </p>
                            {!isSample ? (
                                <a
                                    href={fileUrl}
                                    download
                                    className="text-blue-600 mt-2 underline font-bold"
                                >
                                    Baixar PDF diretamente
                                </a>
                            ) : (
                                <Link
                                    href="/precos"
                                    className="text-current underline decoration-2 underline-offset-4 font-bold"
                                >
                                    Recarregue a página ou veja os planos disponíveis
                                </Link>
                            )}
                        </div>
                    }
                    className={`w-full flex flex-col gap-2 ${
                        zoom > 1 ? "items-start px-2" : "items-center"
                    }`}
                >
                    {renderPages > 0 &&
                        Array.from({ length: renderPages }, (_, index) => (
                            <VirtualizedPdfPage
                                key={`virtual_page_${index + 1}`}
                                pageNumber={index + 1}
                                pageWidth={pageWidth}
                                isSample={isSample}
                                isLastSamplePage={index === renderPages - 1}
                                isLandscape={isLandscape}
                            />
                        ))}
                </Document>
            </div>

            {/* UPSELL PAYWALL (Modo Amostra Fim) */}
            {isSample && renderPages > 0 && (
                <div className="w-full max-w-2xl mt-[-60px] relative z-30 px-4">
                    <div className="bg-[#FDA4AF] border-4 border-black p-8 text-black shadow-[12px_12px_0px_#000] text-center rotate-1">
                        <Lock
                            className="w-12 h-12 mx-auto stroke-black mb-4"
                            strokeWidth={2.5}
                        />
                        <h3 className="text-3xl font-black uppercase tracking-tighter mb-4">
                            Fim da Amostra
                        </h3>
                        <p className="font-serif italic font-bold text-lg mb-8 opacity-80">
                            A leitura completa deste conteúdo está reservada para assinantes do
                            material completo. Destrave todos os capítulos instantaneamente!
                        </p>
                        <Link href="/precos">
                            <button className="bg-black text-white hover:bg-[#10B981] hover:text-black hover:translate-x-1 hover:translate-y-1 hover:shadow-none transition-[transform,background-color,color,box-shadow] duration-200 ease-out px-8 py-5 text-xl font-black uppercase tracking-widest border-2 border-black inline-flex items-center gap-3 shadow-[6px_6px_0px_0px_rgba(0,0,0,0.3)]">
                                Destravar Acesso{" "}
                                <ArrowRight className="w-6 h-6" strokeWidth={3} />
                            </button>
                        </Link>
                    </div>
                </div>
            )}

            {/* Barra flutuante ergonômica inferior (Zoom + Navegação de página + Compartilhar para assinantes) */}
            {renderPages > 0 && (
                <div
                    role="toolbar"
                    aria-label="Controles de leitura"
                    className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 bg-black/95 backdrop-blur-md text-white px-2.5 py-2 rounded-full border-2 border-white/20 shadow-[0_10px_30px_rgba(0,0,0,0.5)] flex items-center gap-1 sm:gap-2 max-w-[95vw]"
                    style={{
                        marginBottom: "env(safe-area-inset-bottom, 0px)",
                    }}
                >
                    <button
                        type="button"
                        onClick={() => goToPage(currentPage - 1)}
                        disabled={currentPage <= 1}
                        aria-label="Página anterior"
                        className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/15 disabled:opacity-35 transition-colors duration-150"
                    >
                        <ChevronLeft className="w-5 h-5" />
                    </button>

                    <span className="text-xs sm:text-sm font-bold tabular-nums px-1.5 whitespace-nowrap">
                        {currentPage} / {renderPages}
                    </span>

                    <button
                        type="button"
                        onClick={() => goToPage(currentPage + 1)}
                        disabled={currentPage >= renderPages}
                        aria-label="Próxima página"
                        className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/15 disabled:opacity-35 transition-colors duration-150"
                    >
                        <ChevronRight className="w-5 h-5" />
                    </button>

                    <div className="w-px h-5 bg-white/20 mx-0.5" aria-hidden="true" />

                    <button
                        type="button"
                        onClick={() =>
                            setZoom((z) => Math.max(MIN_ZOOM, Number((z - ZOOM_STEP).toFixed(2))))
                        }
                        disabled={zoom <= MIN_ZOOM}
                        aria-label="Diminuir zoom"
                        className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/15 disabled:opacity-35 transition-colors duration-150"
                    >
                        <ZoomOut className="w-4 h-4" />
                    </button>

                    <button
                        type="button"
                        onClick={() => setZoom(1)}
                        aria-label="Resetar zoom para 100%"
                        className="text-xs sm:text-sm font-bold tabular-nums px-2 py-1 rounded-full hover:bg-white/15 transition-colors duration-150 whitespace-nowrap"
                    >
                        {Math.round(zoom * 100)}%
                    </button>

                    <button
                        type="button"
                        onClick={() =>
                            setZoom((z) => Math.min(MAX_ZOOM, Number((z + ZOOM_STEP).toFixed(2))))
                        }
                        disabled={zoom >= MAX_ZOOM}
                        aria-label="Aumentar zoom"
                        className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/15 disabled:opacity-35 transition-colors duration-150"
                    >
                        <ZoomIn className="w-4 h-4" />
                    </button>

                    {!isSample && (
                        <>
                            <div
                                className="w-px h-5 bg-white/20 mx-0.5"
                                aria-hidden="true"
                            />
                            <button
                                type="button"
                                onClick={handleShareOrDownload}
                                aria-label="Baixar ou compartilhar PDF"
                                className="w-9 h-9 rounded-full bg-[#10B981] text-black flex items-center justify-center hover:bg-[#FDE047] transition-colors duration-150"
                            >
                                <Share2 className="w-4 h-4" strokeWidth={2.5} />
                            </button>
                        </>
                    )}
                </div>
            )}

            {renderPages > 0 && (
                <p className="text-zinc-500 text-sm mt-12 mb-8 font-sans font-bold">
                    {isSample
                        ? `${renderPages} de ${numPages} páginas (Amostra Gratuita)`
                        : `Bíblia Oficial · ${numPages} páginas`}
                </p>
            )}
        </div>
    );
}
