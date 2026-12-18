import { createFileRoute, Outlet } from "@tanstack/react-router";
import { useAtomValue } from "jotai";
import { Activity, useCallback, useEffect, useState } from "react";
import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import { MenuSearch } from "@/components/layout/menu-search";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { bootstrapSession } from "@/features/auth/auth.guard";
import { reloadIfRestoredWhileLeaving } from "@/features/auth/auth.sso";
import { currentUserAtom, endingSessionAtom } from "@/features/auth/auth.store";
import { AccessDeniedPage, LogoutSpinner } from "@/features/auth/components";
import { homeFor } from "@/features/auth/home-page";
import { cn } from "@/lib/utils";
import { isEditableTarget } from "@/lib/keyboard";

const SIDEBAR_COLLAPSED_KEY = "ticketing.sidebar.collapsed";

export const Route = createFileRoute("/(application)")({
  // Shell terproteksi: gate + bootstrap token (refresh dari cookie) jalan di CLIENT saat hydration.
  // SSR di-skip karena cookie TICKETING-REFRESH-TOKEN (path /api/auth) tak ikut di request halaman → refresh server pasti gagal.
  // Tanpa sesi (refresh 401) → browser pindah ke SSO login ERP; lihat `bootstrapSession`.
  ssr: false,
  beforeLoad: async ({ context, location }) => {
    await bootstrapSession({ store: context.store, queryClient: context.queryClient, returnTo: location.href });
    // The same rule as `AppShellGate`. Child routes read it for the tab title (`pageHead`).
    return { accessDenied: isAccessDenied(context.store.get(currentUserAtom)) };
  },
  component: AppShellGate,
});

function isAccessDenied(user: { permissions: readonly string[]; is_system: boolean } | null): boolean {
    return user !== null && homeFor(user.permissions, user.is_system).kind === "denied";
}

/**
 * A person with a session and no Ticketing key sees Akses Ditolak, without the shell (BR12, AC17).
 * A hint only: the backend answers every guarded route with 403 (S01).
 */
function AppShellGate() {
    const user = useAtomValue(currentUserAtom);
    const endingSession = useAtomValue(endingSessionAtom);
    useEffect(() => {
        window.addEventListener("pageshow", reloadIfRestoredWhileLeaving);
        return () => window.removeEventListener("pageshow", reloadIfRestoredWhileLeaving);
    }, []);
    return (
        <>
            {endingSession && <LogoutSpinner />}
            {/* Preserve unsaved form state if the logout request fails. */}
            <Activity mode={endingSession ? "hidden" : "visible"}>
                {isAccessDenied(user) ? <AccessDeniedPage /> : <AppLayout />}
            </Activity>
        </>
    );
}

function AppLayout() {
    const [mobileOpen, setMobileOpen] = useState(false);
    const [collapsed, setCollapsed] = useState<boolean>(() => {
        try {
            return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1";
        } catch {
            return false;
        }
    });

    const toggleSidebar = useCallback(() => {
        setCollapsed((prev) => {
            const next = !prev;
            try {
                window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
            } catch {
                /* storage unavailable — collapse still works for this session */
            }
            return next;
        });
    }, []);

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "b") return;
            if (isEditableTarget(event.target)) return;
            event.preventDefault();
            toggleSidebar();
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [toggleSidebar]);

    return (
        <MenuSearch onNavigate={() => setMobileOpen(false)}>
            {onSearch => (
                <div className={cn(
                    "flex h-dvh w-full overflow-hidden bg-background [--application-sidebar-width:0px]",
                    collapsed ? "lg:[--application-sidebar-width:4rem]" : "lg:[--application-sidebar-width:16rem]",
                )}>
                    {/* Desktop sidebar — fixed column, collapsible to an icon rail (⌘B / Ctrl+B) */}
                    <aside
                        className={cn(
                            "hidden shrink-0 overflow-hidden transition-[width] duration-200 ease-in-out lg:block",
                            collapsed ? "w-16" : "w-64",
                        )}
                    >
                        <Sidebar collapsed={collapsed} onSearch={onSearch} />
                    </aside>

                    {/* Mobile sidebar — slide-over drawer */}
                    <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
                        <SheetContent
                            side="left"
                            aria-describedby={undefined}
                            className="w-72 border-0 bg-sidebar p-0"
                        >
                            <SheetTitle className="sr-only">Navigasi</SheetTitle>
                            <Sidebar onNavigate={() => setMobileOpen(false)} onSearch={onSearch} />
                        </SheetContent>
                    </Sheet>

                    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                        <Topbar
                            onMenuClick={() => setMobileOpen(true)}
                            onToggleSidebar={toggleSidebar}
                            sidebarCollapsed={collapsed}
                        />
                        {/* Full-width main — no max-width container; pages own their layout */}
                        <main className="flex-1 overflow-auto p-4 md:p-6">
                            <Outlet />
                        </main>
                    </div>
                </div>
            )}
        </MenuSearch>
    );
}
