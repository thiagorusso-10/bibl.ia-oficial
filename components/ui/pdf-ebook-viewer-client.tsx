"use client";

import dynamic from "next/dynamic";

export interface PdfEbookViewerClientProps {
    fileUrl: string;
    slug?: string;
    title?: string;
    isSample?: boolean;
    isLandscape?: boolean;
    samplePagesCount?: number;
}

const PdfEbookViewerDynamic = dynamic(
    () => import("./pdf-ebook-viewer").then((mod) => mod.PdfEbookViewer),
    {
        ssr: false,
        loading: () => (
            <div className="flex flex-col items-center justify-center py-32 gap-4">
                <div className="w-10 h-10 border-4 border-zinc-400 border-t-[#10B981] rounded-full animate-spin" />
                <p className="text-zinc-600 font-serif text-lg font-bold">
                    Preparando leitor seguro...
                </p>
            </div>
        ),
    }
);

export function PdfEbookViewerClient(props: PdfEbookViewerClientProps) {
    return <PdfEbookViewerDynamic {...props} />;
}
