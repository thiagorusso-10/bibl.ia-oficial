"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserButton } from "@clerk/nextjs";
import { Cross, BookOpen, Baby, Home } from "lucide-react";

const NAV_ITEMS = [
    { href: "/dashboard", label: "Início", icon: Home },
    { href: "/learn", label: "Estudos", icon: BookOpen },
    { href: "/kids", label: "Kids", icon: Baby },
];

export function Navbar() {
    const pathname = usePathname();

    const isActive = (href: string) =>
        pathname === href || pathname.startsWith(`${href}/`);

    return (
        <>
            <nav className="neo-border border-t-0 border-x-0 bg-white sticky top-0 z-50">
                <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between">
                    {/* Logo */}
                    <Link
                        href="/dashboard"
                        className="flex items-center gap-2 relative"
                    >
                        <Cross className="w-6 h-6" strokeWidth={2.5} />
                        <span className="text-xl font-black tracking-tight">
                            BIBL.IA
                        </span>
                    </Link>

                    {/* Desktop Menu */}
                    <div className="hidden md:flex items-center gap-4">
                        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
                            const active = isActive(href);
                            return (
                                <Link
                                    key={href}
                                    href={href}
                                    aria-current={active ? "page" : undefined}
                                    className={`flex items-center gap-2 text-sm font-bold uppercase tracking-wide px-3 py-1.5 transition-colors duration-150 ${
                                        active
                                            ? "bg-[#FDE047] border-2 border-black shadow-[2px_2px_0px_#000]"
                                            : "hover:bg-zinc-100 border-2 border-transparent"
                                    }`}
                                >
                                    <Icon className="w-4 h-4" strokeWidth={2.25} />
                                    {label}
                                </Link>
                            );
                        })}
                        <div className="pl-2">
                            <UserButton
                                appearance={{
                                    elements: {
                                        avatarBox: "neo-border w-9 h-9",
                                    },
                                }}
                            />
                        </div>
                    </div>

                    {/* Mobile User Profile direto na barra superior */}
                    <div className="flex md:hidden items-center">
                        <UserButton
                            appearance={{
                                elements: {
                                    avatarBox: "neo-border w-9 h-9",
                                    userButtonPopoverCard: "neo-border",
                                },
                            }}
                        />
                    </div>
                </div>
            </nav>

            {/* Barra de navegação inferior fixa no mobile (estilo app nativo) */}
            <nav
                aria-label="Navegação principal mobile"
                className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-white border-t-4 border-black shadow-[0_-4px_12px_rgba(0,0,0,0.08)]"
                style={{
                    paddingBottom: "env(safe-area-inset-bottom, 0px)",
                }}
            >
                <div className="grid grid-cols-3">
                    {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
                        const active = isActive(href);
                        return (
                            <Link
                                key={href}
                                href={href}
                                aria-current={active ? "page" : undefined}
                                className={`flex flex-col items-center justify-center gap-1 py-2.5 text-xs font-black uppercase tracking-wide transition-colors duration-150 ${
                                    active
                                        ? "bg-[#FDE047] text-black"
                                        : "text-zinc-600 hover:text-black"
                                }`}
                            >
                                <Icon className="w-5 h-5" strokeWidth={active ? 2.75 : 2} />
                                <span>{label}</span>
                            </Link>
                        );
                    })}
                </div>
            </nav>
        </>
    );
}
