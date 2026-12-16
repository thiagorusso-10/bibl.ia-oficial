"use client";

import { useEffect, useState } from "react";
import { Smartphone, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "bibliaInstallBannerDismissed";

export function InstallAppBanner() {
    const [deferredPrompt, setDeferredPrompt] =
        useState<BeforeInstallPromptEvent | null>(null);
    const [isIosSafari, setIsIosSafari] = useState(false);
    const [visible, setVisible] = useState(false);

    useEffect(() => {
        try {
            if (localStorage.getItem(DISMISS_KEY) === "1") return;
        } catch {
            // Storage indisponível
        }

        const isStandalone =
            window.matchMedia("(display-mode: standalone)").matches ||
            Boolean(
                (window.navigator as Navigator & { standalone?: boolean })
                    .standalone
            );
        if (isStandalone) return;

        const ua = window.navigator.userAgent;
        const ios = /iPhone|iPad|iPod/i.test(ua);
        if (ios) {
            setIsIosSafari(true);
            setVisible(true);
        }

        const handleBeforeInstallPrompt = (e: Event) => {
            e.preventDefault();
            setDeferredPrompt(e as BeforeInstallPromptEvent);
            setVisible(true);
        };

        window.addEventListener(
            "beforeinstallprompt",
            handleBeforeInstallPrompt
        );
        return () => {
            window.removeEventListener(
                "beforeinstallprompt",
                handleBeforeInstallPrompt
            );
        };
    }, []);

    const handleDismiss = () => {
        setVisible(false);
        try {
            localStorage.setItem(DISMISS_KEY, "1");
        } catch {
            // Storage indisponível
        }
    };

    const handleInstall = async () => {
        if (!deferredPrompt) return;
        try {
            await deferredPrompt.prompt();
            const choice = await deferredPrompt.userChoice;
            if (choice.outcome === "accepted") {
                setVisible(false);
            }
        } catch {
            // Ignora cancelamento
        } finally {
            setDeferredPrompt(null);
        }
    };

    if (!visible) return null;

    return (
        <div className="bg-[#FFFBEB] border-4 border-black p-4 sm:p-5 shadow-[6px_6px_0px_0px_#000] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
                <div className="bg-[#FDE047] border-2 border-black p-2 shrink-0">
                    <Smartphone className="w-5 h-5 text-black" strokeWidth={2.5} />
                </div>
                <div>
                    <h2 className="text-base font-black text-black leading-tight">
                        Instale o BIBL.IA no seu celular
                    </h2>
                    <p className="text-sm font-serif text-zinc-700 mt-0.5">
                        {isIosSafari && !deferredPrompt
                            ? "Toque em Compartilhar no Safari e escolha Adicionar à Tela de Início."
                            : "Abra em tela cheia como um aplicativo para ler seus estudos mais rápido."}
                    </p>
                </div>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                {deferredPrompt && (
                    <button
                        type="button"
                        onClick={handleInstall}
                        className="bg-black text-white hover:bg-[#10B981] hover:text-black border-2 border-black px-4 py-2 text-sm font-black uppercase tracking-wide transition-colors duration-150"
                    >
                        Instalar app
                    </button>
                )}
                <button
                    type="button"
                    onClick={handleDismiss}
                    aria-label="Fechar aviso de instalação"
                    className="p-2 border-2 border-black bg-white hover:bg-zinc-100 transition-colors duration-150"
                >
                    <X className="w-4 h-4 text-black" />
                </button>
            </div>
        </div>
    );
}
