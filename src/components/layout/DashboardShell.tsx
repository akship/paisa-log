"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, usePathname } from "next/navigation";
import { LayoutDashboard, PieChart, LogOut, Plus, Briefcase, Users, Calculator, ShieldCheck, Lock } from "lucide-react";
import { useAuth } from "@/lib/firebase/auth";
import { useAuth as useSharedAuth } from "@/context/AuthContext";
import { DataProvider } from "@/lib/DataContext";
import { PortfolioProvider } from "@/lib/PortfolioContext";
import { ModalProvider, useModal } from "@/lib/ModalContext";

function OptionalModalAccess({
  requirePersonalAuth,
  children,
}: {
  requirePersonalAuth: boolean;
  children: (modals: { openAddTransaction: () => void; openAddPortfolio: () => void }) => React.ReactNode;
}) {
  if (!requirePersonalAuth) {
    return <>{children({ openAddTransaction: () => {}, openAddPortfolio: () => {} })}</>;
  }
  return <PersonalModalBridge>{children}</PersonalModalBridge>;
}

function PersonalModalBridge({
  children,
}: {
  children: (modals: { openAddTransaction: () => void; openAddPortfolio: () => void }) => React.ReactNode;
}) {
  const { openAddTransaction, openAddPortfolio } = useModal();
  return <>{children({ openAddTransaction, openAddPortfolio })}</>;
}

function DashboardShellContent({
  children,
  requirePersonalAuth = true,
}: {
  children: React.ReactNode;
  requirePersonalAuth?: boolean;
}) {
  const { user, preferences, loading, logout } = useAuth();
  const { linkWithGoogle } = useSharedAuth();
  const router = useRouter();
  const _pathname = usePathname();
  const pathname = _pathname?.endsWith("/") && _pathname !== "/" ? _pathname.slice(0, -1) : _pathname;
  const [upgrading, setUpgrading] = useState(false);

  useEffect(() => {
    if (requirePersonalAuth && !loading && !user) {
      router.push("/login");
    }
  }, [requirePersonalAuth, user, loading, router]);

  const privateNavItems = [
    { name: "Overview", href: "/", icon: LayoutDashboard },
    { name: "Portfolio", href: "/portfolio", icon: Briefcase },
    { name: "Analytics", href: "/analytics", icon: PieChart },
  ];

  const openNavItems = [
    { name: "Groups", href: "/groups", icon: Users, matchPrefix: "/g" },
    { name: "Calculator", href: "/sip-calculator", icon: Calculator },
  ];

  const navItems = [...privateNavItems, ...openNavItems];
  const isPrivateLocked = !user || user.isAnonymous;

  const isNavActive = (item: { href: string; matchPrefix?: string }) =>
    pathname === item.href || (item.matchPrefix ? pathname?.startsWith(item.matchPrefix) : false);

  const displayName = preferences?.customDisplayName || user?.displayName || (user?.isAnonymous ? "Guest" : "User");

  const handleUpgrade = async () => {
    setUpgrading(true);
    try {
      await linkWithGoogle();
    } catch (e) {
      console.error("Failed to upgrade account:", e);
    } finally {
      setUpgrading(false);
    }
  };

  return (
    <div className="flex h-screen w-full bg-background text-on-surface overflow-hidden relative font-sans selection:bg-primary/30 selection:text-white">
      {/* Background Ornaments */}
      <div className="bg-ornament bg-blob-primary opacity-20 blur-[120px]" />
      <div className="bg-ornament bg-blob-secondary opacity-10 blur-[150px] -top-20" />
      <div className="bg-ornament bg-blob-tertiary opacity-10 blur-[180px] -bottom-40" />

          {/* Desktop Sidebar */}
          <aside className="hidden w-72 flex-col m-5 mr-0 rounded-[2.5rem] glass-card backdrop-blur-[60px] border-white/5 md:flex z-50 bg-white/[0.01] shadow-2xl">
            <Link href="/" className="flex h-24 items-center gap-4 px-10 hover:opacity-80 transition-opacity">
              <div className="p-1 rounded-2xl bg-white/5 border border-white/10 shadow-glow-primary overflow-hidden">
                <Image src="/logo.png" alt="Paisa.Log" width={40} height={40} className="object-cover" priority unoptimized />
              </div>
              <span className="text-2xl font-black font-display tracking-tighter text-shadow-glow">
                Paisa<span className="text-primary italic font-serif">.Log</span>
              </span>
            </Link>

            <nav className="flex-1 space-y-6 px-5 py-8 overflow-y-auto no-scrollbar">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between px-4 pb-1">
                  <span className="text-[9px] font-black uppercase tracking-[0.25em] text-white/30">
                    Private Vault
                  </span>
                  {isPrivateLocked && (
                    <Lock className="h-3 w-3 text-white/30" aria-label="Sign-in required" />
                  )}
                </div>
                {privateNavItems.map((item) => {
                  const isActive = isNavActive(item);
                  return (
                    <Link
                      key={item.name}
                      href={item.href}
                      className={`flex items-center gap-4 rounded-2xl px-6 py-3.5 text-[11px] font-black uppercase tracking-[0.2em] transition-all duration-700 group/nav ${isActive
                        ? "bg-primary/10 text-primary shadow-glow-primary border border-primary/20 translate-x-1"
                        : "text-on-surface-variant/40 hover:bg-white/[0.03] hover:text-on-surface border border-transparent hover:translate-x-1"
                      }`}
                    >
                      <item.icon className={`h-5 w-5 transition-all duration-500 ${isActive ? 'drop-shadow-[0_0_12px_rgba(132,173,255,0.8)] scale-110' : 'group-hover/nav:scale-110 group-hover/nav:text-on-surface'}`} />
                      <span className="flex-1">{item.name}</span>
                      {isPrivateLocked && <Lock className="h-3 w-3 opacity-40" />}
                    </Link>
                  );
                })}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between px-4 pb-1">
                  <span className="text-[9px] font-black uppercase tracking-[0.25em] text-emerald-400/60">
                    Open Tools
                  </span>
                </div>
                {openNavItems.map((item) => {
                  const isActive = isNavActive(item);
                  return (
                    <Link
                      key={item.name}
                      href={item.href}
                      className={`flex items-center gap-4 rounded-2xl px-6 py-3.5 text-[11px] font-black uppercase tracking-[0.2em] transition-all duration-700 group/nav ${isActive
                        ? "bg-primary/10 text-primary shadow-glow-primary border border-primary/20 translate-x-1"
                        : "text-on-surface-variant/40 hover:bg-white/[0.03] hover:text-on-surface border border-transparent hover:translate-x-1"
                      }`}
                    >
                      <item.icon className={`h-5 w-5 transition-all duration-500 ${isActive ? 'drop-shadow-[0_0_12px_rgba(132,173,255,0.8)] scale-110' : 'group-hover/nav:scale-110 group-hover/nav:text-on-surface'}`} />
                      {item.name}
                    </Link>
                  );
                })}
              </div>
            </nav>

            <div className="p-8 mt-auto border-t border-white/5 bg-white/[0.01]">
              {user ? (
                <button
                  onClick={logout}
                  className="flex w-full items-center justify-center gap-3 rounded-2xl px-6 py-4 text-[10px] font-black uppercase tracking-[0.3em] text-tertiary/60 bg-tertiary/5 border border-tertiary/10 hover:bg-tertiary/15 hover:text-tertiary transition-all duration-500 active:scale-95 cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </button>
              ) : (
                <Link
                  href="/login"
                  className="flex w-full items-center justify-center gap-3 rounded-2xl px-6 py-4 text-[10px] font-black uppercase tracking-[0.3em] text-primary bg-primary/10 border border-primary/20 hover:bg-primary/20 transition-all duration-500 active:scale-95"
                >
                  Sign In
                </Link>
              )}
            </div>
          </aside>

          {/* Main Content Area */}
          <main className="flex-1 flex flex-col relative min-w-0 overflow-y-auto no-scrollbar pb-32 md:pb-0 z-0">
            {/* Desktop Profile Header */}
            <div className="hidden md:flex items-center justify-end px-12 lg:px-16 pt-10 pb-2 z-50">
              {(!loading && user) ? (
                <Link href={user.isAnonymous ? "/groups" : "/settings"} className="flex items-center hover:scale-[1.02] transition-all active:scale-95 group/profile">
                  <div className="flex items-center gap-4 px-6 py-2.5 rounded-[2rem] glass-card backdrop-blur-2xl border-white/10 bg-white/[0.02] shadow-2xl relative overflow-hidden">
                    <div className="absolute inset-0 bg-gradient-to-tr from-primary/5 via-transparent to-transparent opacity-0 group-hover/profile:opacity-100 transition-opacity duration-1000" />
                    <div className="flex flex-col items-end min-w-0 relative z-10">
                      <span className="text-sm font-black truncate text-white tracking-tight">{displayName}</span>
                      <span className="text-[8px] uppercase tracking-[0.2em] text-white/30 font-black">
                        {user.isAnonymous ? "Temporary" : "Profile"}
                      </span>
                    </div>
                    <div className="relative group/avatar flex-shrink-0">
                      <div className="absolute inset-0 rounded-2xl bg-primary/20 blur-md opacity-0 group-hover/profile:opacity-100 transition-opacity duration-700" />
                      <img 
                        src={user.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(displayName)}&background=6366f1&color=fff`} 
                        alt="User" 
                        className="h-11 w-11 rounded-2xl ring-1 ring-white/10 object-cover relative z-20 shadow-2xl grayscale-[0.2] transition-all duration-700 group-hover/profile:grayscale-0 group-hover/profile:scale-105" 
                      />
                      <div className={`absolute -bottom-1 -right-1 h-3.5 w-3.5 rounded-full border-[3px] border-surface z-30 shadow-black/50 ${user.isAnonymous ? "bg-amber-400" : "bg-secondary shadow-glow-secondary"}`} />
                    </div>
                  </div>
                </Link>
              ) : (!loading && !requirePersonalAuth) ? (
                <Link href="/login" className="px-5 py-2.5 rounded-full glass-card border-white/10 text-xs font-black uppercase tracking-[0.2em] text-primary hover:bg-white/10 transition-all">
                  Sign In
                </Link>
              ) : null}
            </div>

            {/* Mobile Header */}
            <header className="flex h-24 shrink-0 items-center justify-between glass px-6 md:hidden sticky top-0 z-40 border-b border-white/5">
              <Link href="/" className="flex items-center gap-4">
                <div className="p-1 rounded-xl bg-white/5 border border-white/10 shadow-glow-primary overflow-hidden">
                  <Image src="/logo.png" alt="Paisa.Log" width={32} height={32} className="object-cover" priority unoptimized />
                </div>
                <span className="text-xl font-black font-display tracking-tight text-shadow-glow">Paisa<span className="text-primary font-serif italic">.Log</span></span>
              </Link>
              {(!loading && user) ? (
                <Link href={user.isAnonymous ? "/groups" : "/settings"} className="relative hover:scale-110 transition-transform active:scale-90 group/avatar">
                  <img 
                    src={user.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(displayName)}&background=6366f1&color=fff`} 
                    alt="User" 
                    className="h-11 w-11 rounded-full ring-2 ring-primary/30 object-cover relative z-20" 
                  />
                  <div className="absolute inset-0 rounded-full bg-primary/20 blur opacity-0 group-hover/avatar:opacity-100 transition-opacity duration-500 z-10" />
                </Link>
              ) : (!loading && !requirePersonalAuth) ? (
                <Link href="/login" className="px-4 py-2 rounded-full glass-card border-white/10 text-[10px] font-black uppercase tracking-[0.2em] text-primary hover:bg-white/10 transition-all">
                  Sign In
                </Link>
              ) : null}
            </header>

            {/* Dynamic Page Content */}
            <div className="flex-1 px-4 pt-4 md:px-12 md:pt-2 lg:px-16 lg:pt-2 animate-in fade-in slide-in-from-bottom-2 duration-1000 relative">
              {requirePersonalAuth && user?.isAnonymous ? (
                <div className="flex min-h-[70vh] items-center justify-center">
                  <div className="glass-card max-w-md w-full p-8 text-center space-y-5">
                    <div className="mx-auto w-14 h-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center">
                      <ShieldCheck className="w-7 h-7 text-primary" />
                    </div>
                    <h2 className="text-xl font-black font-display text-white">Upgrade to Google Account</h2>
                    <p className="text-sm text-white/60 leading-relaxed">
                      Personal Finance is end-to-end encrypted and requires a permanent Google account. Upgrade now without losing any of your shared groups.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-3 pt-2">
                      <button
                        onClick={handleUpgrade}
                        disabled={upgrading}
                        className="flex-1 px-5 py-3 rounded-2xl bg-primary text-slate-950 font-bold text-xs uppercase tracking-wider hover:opacity-90 transition-opacity cursor-pointer"
                      >
                        {upgrading ? "Upgrading..." : "Upgrade with Google"}
                      </button>
                      <Link
                        href="/groups"
                        className="flex-1 px-5 py-3 rounded-2xl bg-white/5 border border-white/10 text-white/80 font-bold text-xs uppercase tracking-wider hover:bg-white/10 transition-colors text-center"
                      >
                        Back to Groups
                      </Link>
                    </div>
                  </div>
                </div>
              ) : (
                children
              )}

              {/* Client-side Auth Overlay */}
              {requirePersonalAuth && (loading || !user) && (
                <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-background/60 backdrop-blur-xl">
                  <div className="h-10 w-10 animate-spin rounded-full border-b-2 border-primary shadow-glow-primary"></div>
                  <p className="mt-4 text-[10px] font-black uppercase tracking-[0.3em] text-on-surface-variant/40 animate-pulse">
                    Authenticating
                  </p>
                </div>
              )}
            </div>
          </main>

          {/* Mobile Bottom Navigation */}
          <div className="fixed bottom-4 left-4 right-4 z-50 md:hidden">
            <nav className="flex h-16 items-center justify-around glass-pill px-3 shadow-[0_20px_50px_rgba(0,0,0,0.5)] border-white/10 bg-white/[0.02] backdrop-blur-[50px] relative overflow-hidden">
              <div className="absolute inset-0 bg-gradient-to-t from-primary/5 to-transparent pointer-events-none" />
              {navItems.map((item) => {
                const isActive = isNavActive(item);
                return (
                  <Link
                    key={item.name}
                    href={item.href}
                    className={`flex flex-col items-center justify-center gap-1 p-2 min-w-[52px] transition-all duration-700 relative ${isActive ? "text-primary scale-105 translate-y-[-2px]" : "text-on-surface-variant/40 opacity-60"
                      }`}
                  >
                    <item.icon className={`h-5 w-5 transition-all duration-500 ${isActive ? 'drop-shadow-[0_0_15px_rgba(132,173,255,0.7)] stroke-[2.5]' : ''}`} />
                    {isActive && (
                      <>
                        <span className="text-[7px] font-black uppercase tracking-[0.2em] animate-in fade-in slide-in-from-bottom-1 duration-700">{item.name}</span>
                        <div className="absolute -bottom-1.5 h-1 w-5 bg-primary rounded-full shadow-glow-primary" />
                      </>
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Global FAB Controller */}
          <OptionalModalAccess requirePersonalAuth={requirePersonalAuth}>
            {({ openAddTransaction, openAddPortfolio }) =>
              requirePersonalAuth && (pathname === "/" || pathname === "/portfolio") ? (
                <button
                  onClick={() => {
                    if (pathname === "/") {
                      openAddTransaction();
                    } else {
                      openAddPortfolio();
                    }
                  }}
                  className="fixed bottom-28 md:bottom-12 right-6 md:right-12 z-[60] flex items-center gap-3 h-14 md:h-16 px-6 md:px-8 rounded-full prism-orb border border-white/10 group cursor-pointer overflow-hidden backdrop-blur-3xl transition-all duration-500 hover:scale-[1.05] shadow-2xl animate-in fade-in slide-in-from-bottom-5 duration-1000"
                  aria-label={pathname === "/" ? "Log new transaction record" : "Add new portfolio asset"}
                >
                  <div className="absolute inset-0 bg-gradient-to-tr from-primary/10 via-transparent to-primary/5 pointer-events-none group-hover:bg-primary/20 transition-all duration-700" />
                  <div className="absolute inset-0 pointer-events-none overflow-hidden">
                    <div className="absolute top-[-100%] left-[-100%] w-[300%] h-[300%] bg-gradient-to-tr from-transparent via-white/10 to-transparent animate-shimmer opacity-40 group-hover:opacity-100 transition-opacity duration-700" />
                  </div>
                  <Plus className="relative z-10 h-6 w-6 md:h-7 md:w-7 text-primary group-hover:rotate-90 transition-all duration-500 stroke-[3]" />
                  <span className="relative z-10 text-[10px] md:text-[11px] font-black uppercase tracking-[0.25em] text-on-surface group-hover:text-primary transition-colors duration-500 whitespace-nowrap">
                    New <span className="text-primary italic">{pathname === "/" ? "Record" : "Asset"}</span>
                  </span>
                  <div className="absolute inset-1 rounded-full border border-white/5 pointer-events-none" />
                  <div className="absolute inset-[3px] rounded-full border border-primary/5 pointer-events-none opacity-20" />
                  <div className="absolute inset-4 rounded-full bg-primary/5 blur-xl group-hover:bg-primary/15 animate-pulse transition-all duration-1000" />
                </button>
              ) : null
            }
          </OptionalModalAccess>
        </div>
  );
}

export default function DashboardShell({
  children,
  requirePersonalAuth = true,
}: {
  children: React.ReactNode;
  requirePersonalAuth?: boolean;
}) {
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  if (!isMounted) {
    return (
      <div className="flex h-screen w-full bg-background text-on-surface overflow-hidden relative font-sans">
        <div className="hidden w-72 flex-col m-5 mr-0 rounded-[2.5rem] glass-card border-white/5 md:flex z-50 bg-white/[0.01]" />
        <main className="flex-1 flex flex-col relative min-w-0 bg-background/50 animate-pulse">
           <div className="flex-1 px-4 pt-4 md:px-12 md:pt-2 lg:px-16 lg:pt-2">
             {children}
           </div>
        </main>
      </div>
    );
  }

  if (!requirePersonalAuth) {
    return <DashboardShellContent requirePersonalAuth={false}>{children}</DashboardShellContent>;
  }

  return (
    <DataProvider>
      <PortfolioProvider>
        <ModalProvider>
          <DashboardShellContent requirePersonalAuth={true}>{children}</DashboardShellContent>
        </ModalProvider>
      </PortfolioProvider>
    </DataProvider>
  );
}

