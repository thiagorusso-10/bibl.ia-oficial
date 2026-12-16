import Link from "next/link";
import type { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import {
    ArrowRight,
    CheckCircle2,
    Cross,
    MailCheck,
    MessageCircle,
    BookOpen,
} from "lucide-react";

export const metadata: Metadata = {
    title: "Obrigado pela compra",
    description:
        "Veja como acessar imediatamente seus ebooks e materiais Fun Bible Kids no BIBL.IA.",
    robots: {
        index: false,
        follow: false,
    },
};

export const dynamic = "force-dynamic";

export default async function ObrigadoPage() {
    let isSignedIn = false;
    try {
        const { userId } = await auth();
        isSignedIn = Boolean(userId);
    } catch {
        isSignedIn = false;
    }

    const supportWhatsapp =
        process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP?.replace(/\D/g, "") ?? "";
    const whatsappHref = supportWhatsapp
        ? `https://wa.me/${supportWhatsapp}?text=${encodeURIComponent(
              "Olá! Fiz uma compra no BIBL.IA e preciso de ajuda com meu acesso."
          )}`
        : "";

    const steps = [
        {
            number: "1",
            title: "Aprovação automática",
            description:
                "Assim que o Pix ou cartão é aprovado na Kiwify, seus materiais ficam vinculados automaticamente ao e-mail usado na compra.",
            icon: CheckCircle2,
            accent: "bg-[#10B981]",
        },
        {
            number: "2",
            title: "Use o mesmo e-mail da compra",
            description:
                "Crie sua conta (ou faça login) usando exatamente o mesmo e-mail informado no checkout da Kiwify e confirme o código recebido por e-mail.",
            icon: MailCheck,
            accent: "bg-[#FDE047]",
        },
        {
            number: "3",
            title: "Comece a ler e imprimir",
            description:
                "Ao entrar no painel, todos os ebooks e materiais Kids que você adquiriu já aparecerão liberados — no celular ou no computador.",
            icon: BookOpen,
            accent: "bg-[#A855F7] text-white",
        },
    ];

    return (
        <div className="min-h-screen bg-[#FFFBEB] text-black font-sans antialiased selection:bg-[#FDE047] selection:text-black flex flex-col">
            {/* Header compacto */}
            <header className="border-b-4 border-black bg-[#FFFBEB] px-6 md:px-12 py-4">
                <div className="max-w-4xl mx-auto flex items-center justify-between">
                    <Link href="/" className="flex items-center gap-2 group">
                        <div className="bg-black text-white p-1 group-hover:bg-[#FDE047] group-hover:text-black transition-colors duration-200 ease-out">
                            <Cross className="w-5 h-5" strokeWidth={3} aria-hidden="true" />
                        </div>
                        <span className="text-xl font-black tracking-tighter uppercase">
                            BIBL.IA
                        </span>
                    </Link>

                    <Link
                        href={isSignedIn ? "/dashboard" : "/sign-in"}
                        className="text-sm font-black uppercase tracking-wide underline decoration-2 underline-offset-4 hover:text-[#10B981] transition-colors duration-200 ease-out"
                    >
                        {isSignedIn ? "Ir ao painel" : "Entrar"}
                    </Link>
                </div>
            </header>

            {/* Conteúdo principal */}
            <main className="flex-1 px-6 md:px-12 py-12 md:py-16">
                <div className="max-w-3xl mx-auto">
                    <h1 className="text-4xl sm:text-5xl md:text-6xl font-black uppercase tracking-tight leading-[0.95] text-black mb-4">
                        Compra recebida! Falta só 1 passo para acessar.
                    </h1>
                    <p className="text-lg md:text-xl font-serif text-zinc-700 leading-relaxed mb-10 max-w-2xl">
                        Siga os 3 passos abaixo no celular ou computador para abrir seus materiais agora.
                    </p>

                    {/* Card dos 3 passos */}
                    <section className="bg-white border-4 border-black shadow-[10px_10px_0px_0px_#000] p-6 sm:p-8 md:p-10 mb-8">
                        <ol className="space-y-6">
                            {steps.map((step) => {
                                const Icon = step.icon;
                                return (
                                    <li
                                        key={step.number}
                                        className="flex items-start gap-4 pb-6 border-b-2 border-dashed border-zinc-200 last:border-b-0 last:pb-0"
                                    >
                                        <div
                                            className={`${step.accent} border-2 border-black w-11 h-11 shrink-0 flex items-center justify-center font-black text-lg shadow-[3px_3px_0px_0px_#000]`}
                                        >
                                            {step.number}
                                        </div>
                                        <div className="min-w-0">
                                            <h2 className="text-lg sm:text-xl font-black tracking-tight text-black flex items-center gap-2 mb-1">
                                                <span>{step.title}</span>
                                                <Icon
                                                    className="w-5 h-5 shrink-0 text-black"
                                                    strokeWidth={2.5}
                                                    aria-hidden="true"
                                                />
                                            </h2>
                                            <p className="text-base font-serif text-zinc-700 leading-relaxed">
                                                {step.description}
                                            </p>
                                        </div>
                                    </li>
                                );
                            })}
                        </ol>

                        {/* CTA principal único */}
                        <div className="mt-8 pt-6 border-t-4 border-black flex flex-col sm:flex-row sm:items-center gap-4">
                            {isSignedIn ? (
                                <Link
                                    href="/dashboard"
                                    className="w-full sm:w-auto inline-flex items-center justify-center gap-3 bg-[#10B981] text-black hover:bg-black hover:text-[#10B981] border-4 border-black px-8 py-4 text-lg font-black uppercase tracking-wide shadow-[6px_6px_0px_0px_#000] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[4px_4px_0px_0px_#000] transition-[transform,background-color,color,box-shadow] duration-200 ease-out"
                                >
                                    Ir para meus materiais agora
                                    <ArrowRight className="w-5 h-5 shrink-0" strokeWidth={3} aria-hidden="true" />
                                </Link>
                            ) : (
                                <>
                                    <Link
                                        href="/sign-up"
                                        className="w-full sm:w-auto inline-flex items-center justify-center gap-3 bg-[#FDE047] text-black hover:bg-[#10B981] border-4 border-black px-8 py-4 text-lg font-black uppercase tracking-wide shadow-[6px_6px_0px_0px_#000] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[4px_4px_0px_0px_#000] transition-[transform,background-color,color,box-shadow] duration-200 ease-out"
                                    >
                                        Criar conta com meu e-mail
                                        <ArrowRight className="w-5 h-5 shrink-0" strokeWidth={3} aria-hidden="true" />
                                    </Link>
                                    <Link
                                        href="/sign-in"
                                        className="text-sm font-bold text-black underline decoration-2 underline-offset-4 hover:text-[#10B981] text-center sm:text-left transition-colors duration-200 ease-out"
                                    >
                                        Já tem conta no BIBL.IA? Entrar agora
                                    </Link>
                                </>
                            )}
                        </div>
                    </section>

                    {/* Ajuda rápida */}
                    <section className="pt-6 border-t-2 border-black/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="max-w-xl">
                            <h2 className="text-base font-black text-black mb-1">
                                Comprou com outro e-mail ou precisa de ajuda?
                            </h2>
                            <p className="text-sm font-serif text-zinc-700 leading-relaxed">
                                Pagamentos via boleto podem levar até 1 dia útil para compensar. Se você digitou um e-mail diferente na Kiwify, guarde o comprovante e fale com nosso suporte.
                            </p>
                        </div>

                        {whatsappHref ? (
                            <a
                                href={whatsappHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center justify-center gap-2 bg-white text-black hover:bg-[#10B981] border-2 border-black px-5 py-3 text-sm font-black uppercase tracking-wide shadow-[4px_4px_0px_0px_#000] transition-colors duration-200 ease-out shrink-0"
                            >
                                <MessageCircle className="w-4 h-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                                Suporte no WhatsApp
                            </a>
                        ) : (
                            <Link
                                href="/"
                                className="text-sm font-bold text-black underline decoration-2 underline-offset-4 hover:text-[#10B981] shrink-0 transition-colors duration-200 ease-out"
                            >
                                Voltar para o início
                            </Link>
                        )}
                    </section>
                </div>
            </main>
        </div>
    );
}
