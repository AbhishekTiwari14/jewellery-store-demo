"use client";

import type { AdminPermission, AdminSessionView } from "@jewellery/contracts";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";

import {
  getAdminSession,
  logoutAdmin,
  revokeOtherAdminSessions,
  rotateAdminSession,
} from "../lib/admin-api-client";

const SessionContext = createContext<AdminSessionView | undefined>(undefined);

export function useAdminSession(): AdminSessionView {
  const session = useContext(SessionContext);
  if (session === undefined) throw new Error("Admin session context is unavailable.");
  return session;
}

function NavigationItem({
  currentPath,
  href,
  label,
  onNavigate,
  permission,
  session,
}: Readonly<{
  currentPath: string;
  href?: string;
  label: string;
  onNavigate: () => void;
  permission: AdminPermission;
  session: AdminSessionView;
}>) {
  const permitted = session.permissions.includes(permission);
  if (permitted && href !== undefined) {
    return <Link aria-current={currentPath.startsWith(href) ? "page" : undefined} href={href} onClick={onNavigate}><span>{label}</span><small>{session.user.role === "viewer" ? "View" : "Manage"}</small></Link>;
  }
  return (
    <span aria-disabled="true" className="navigation-preview">
      <span>{label}</span>
      <small>{permitted ? "Later step" : "Restricted"}</small>
    </span>
  );
}

function breadcrumbLabel(pathname: string): string {
  if (pathname.includes("/orders/") && pathname.endsWith("/print")) return "Print order document";
  if (pathname.startsWith("/orders/")) return "Order detail";
  if (pathname === "/orders") return "Orders";
  if (pathname.startsWith("/inventory/")) return "Inventory item";
  if (pathname === "/inventory") return "Inventory";
  if (pathname.includes("/catalogue/products/")) return pathname.endsWith("/new") ? "New product" : pathname.endsWith("/preview") ? "Product preview" : "Edit product";
  if (pathname === "/catalogue/products") return "Products";
  if (pathname.includes("/catalogue/collections/")) return pathname.endsWith("/new") ? "New collection" : "Edit collection";
  if (pathname === "/catalogue/collections") return "Collections";
  if (pathname === "/discounts") return "Discounts";
  if (pathname === "/storefront/hero-carousel") return "Hero Carousel";
  if (pathname === "/storefront/announcement-bar") return "Announcement Bar";
  if (pathname === "/storefront/promotional-popup") return "Promotional Popup";
  if (pathname === "/storefront/homepage-layout") return "Homepage Layout";
  if (pathname === "/storefront/featured-content") return "Featured Content";
  if (pathname === "/storefront/floating-contact") return "Floating Contact";
  if (pathname === "/storefront/store-notice") return "Store Notice";
  if (pathname === "/storefront/store-mode") return "Store Mode";
  if (pathname === "/content") return "Storefront content";
  if (pathname === "/settings") return "Business settings";
  if (pathname === "/analytics") return "Analytics";
  if (pathname === "/insights") return "Insight inbox";
  if (pathname.startsWith("/reports/")) return "Report detail";
  if (pathname === "/reports") return "Reports";
  if (pathname === "/demo") return "Demo Control Centre";
  return "Overview";
}

export function ProtectedAdminShell({ children }: Readonly<{ children: ReactNode }>) {
  const router = useRouter();
  const pathname = usePathname();
  const [session, setSession] = useState<AdminSessionView>();
  const [error, setError] = useState<string>();
  const [working, setWorking] = useState(false);
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [notice, setNotice] = useState<string>();

  useEffect(() => {
    let active = true;
    getAdminSession()
      .then((value) => {
        if (active) setSession(value);
      })
      .catch((caught: unknown) => {
        if (!active) return;
        if (
          caught instanceof Error &&
          "statusCode" in caught &&
          caught.statusCode === 401
        ) {
          router.replace("/login");
          return;
        }
        setError(caught instanceof Error ? caught.message : "Session check failed.");
      });
    return () => {
      active = false;
    };
  }, [router]);

  async function logout() {
    setWorking(true);
    try {
      await logoutAdmin();
    } finally {
      router.replace("/login");
      router.refresh();
    }
  }

  async function rotate() {
    setWorking(true);
    setError(undefined);
    setNotice(undefined);
    try {
      setSession(await rotateAdminSession());
      setNotice("Your secure session token was rotated.");
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : "Session rotation failed.");
    } finally {
      setWorking(false);
    }
  }

  async function revokeOthers() {
    setWorking(true);
    setError(undefined);
    try {
      const result = await revokeOtherAdminSessions();
      setNotice(`${result.revokedCount} other session${result.revokedCount === 1 ? "" : "s"} revoked.`);
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : "Sessions could not be revoked.");
    } finally {
      setWorking(false);
    }
  }

  if (error !== undefined && session === undefined) {
    return (
      <main className="state-page">
        <p className="eyebrow">Connection interrupted</p>
        <h1>The admin workspace could not be loaded.</h1>
        <p>{error}</p>
        <button onClick={() => location.reload()} type="button">Try again</button>
      </main>
    );
  }

  if (session === undefined) {
    return <main aria-busy="true" className="state-page">Checking your secure session…</main>;
  }

  const canRevokeSessions = session.permissions.includes("admin.sessions.revoke");

  return (
    <SessionContext.Provider value={session}>
      <div className="admin-layout">
        <aside className={`admin-sidebar${navigationOpen ? " is-open" : ""}`} id="admin-navigation">
          <div className="sidebar-brand">
            <p className="eyebrow">Private workspace</p>
            <p className="brand-name">{session.brand.name}</p>
            <button aria-label="Close navigation" className="sidebar-close" onClick={() => setNavigationOpen(false)} type="button">×</button>
          </div>
          <nav aria-label="Admin navigation">
            <p>Workspace</p>
            <Link aria-current={pathname === "/" ? "page" : undefined} href="/" onClick={() => setNavigationOpen(false)}>
              <span>Overview</span><small>Live</small>
            </Link>
            <p>Operations</p>
            <NavigationItem currentPath={pathname} href="/orders" label="Orders" onNavigate={() => setNavigationOpen(false)} permission="orders.view" session={session} />
            <NavigationItem currentPath={pathname} href="/inventory" label="Inventory" onNavigate={() => setNavigationOpen(false)} permission="inventory.view" session={session} />
            <NavigationItem currentPath={pathname} href="/catalogue/products" label="Products" onNavigate={() => setNavigationOpen(false)} permission="catalogue.manage" session={session} />
            <NavigationItem currentPath={pathname} href="/catalogue/collections" label="Collections" onNavigate={() => setNavigationOpen(false)} permission="catalogue.manage" session={session} />
            <p>Growth</p>
            <NavigationItem currentPath={pathname} href="/analytics" label="Analytics" onNavigate={() => setNavigationOpen(false)} permission="analytics.view" session={session} />
            <NavigationItem currentPath={pathname} href="/insights" label="Insight inbox" onNavigate={() => setNavigationOpen(false)} permission="analytics.view" session={session} />
            <NavigationItem currentPath={pathname} href="/reports" label="Reports" onNavigate={() => setNavigationOpen(false)} permission="reports.view" session={session} />
            <NavigationItem currentPath={pathname} href="/discounts" label="Discounts" onNavigate={() => setNavigationOpen(false)} permission="marketing.manage" session={session} />
            <p>Storefront</p>
            <NavigationItem currentPath={pathname} href="/storefront/hero-carousel" label="Hero Carousel" onNavigate={() => setNavigationOpen(false)} permission="marketing.manage" session={session} />
            <NavigationItem currentPath={pathname} href="/storefront/announcement-bar" label="Announcement Bar" onNavigate={() => setNavigationOpen(false)} permission="marketing.manage" session={session} />
            <NavigationItem currentPath={pathname} href="/storefront/promotional-popup" label="Promotional Popup" onNavigate={() => setNavigationOpen(false)} permission="marketing.manage" session={session} />
            <NavigationItem currentPath={pathname} href="/storefront/homepage-layout" label="Homepage Layout" onNavigate={() => setNavigationOpen(false)} permission="marketing.manage" session={session} />
            <NavigationItem currentPath={pathname} href="/storefront/featured-content" label="Featured Content" onNavigate={() => setNavigationOpen(false)} permission="marketing.manage" session={session} />
            <NavigationItem currentPath={pathname} href="/storefront/floating-contact" label="Floating Contact" onNavigate={() => setNavigationOpen(false)} permission="marketing.manage" session={session} />
            <NavigationItem currentPath={pathname} href="/storefront/store-notice" label="Store Notice" onNavigate={() => setNavigationOpen(false)} permission="marketing.manage" session={session} />
            <NavigationItem currentPath={pathname} href="/storefront/store-mode" label="Store Mode" onNavigate={() => setNavigationOpen(false)} permission="brand.manage" session={session} />
            <NavigationItem currentPath={pathname} href="/content" label="Storefront content" onNavigate={() => setNavigationOpen(false)} permission="marketing.manage" session={session} />
            <p>Business</p>
            <NavigationItem currentPath={pathname} href="/settings" label="Settings" onNavigate={() => setNavigationOpen(false)} permission="brand.manage" session={session} />
            <NavigationItem currentPath={pathname} href="/demo" label="Demo Control Centre" onNavigate={() => setNavigationOpen(false)} permission="demo.manage" session={session} />
          </nav>
          <div className="sidebar-account">
            <span className="account-avatar" aria-hidden="true">{session.user.name.slice(0, 1).toUpperCase()}</span>
            <div><p>{session.user.name}</p><span>{session.user.role}</span></div>
          </div>
        </aside>
        {navigationOpen ? <button aria-label="Close navigation" className="navigation-backdrop" onClick={() => setNavigationOpen(false)} type="button" /> : null}
        <div className="admin-main">
          <header className="admin-header">
            <button aria-controls="admin-navigation" aria-expanded={navigationOpen} aria-label="Open navigation" className="mobile-navigation-trigger" onClick={() => setNavigationOpen(true)} type="button"><span /><span /></button>
            <nav aria-label="Breadcrumb" className="breadcrumbs">
              <span>Admin</span><span aria-hidden="true">/</span><span aria-current="page">{breadcrumbLabel(pathname)}</span>
            </nav>
            <details className="account-menu">
              <summary aria-label="Open account controls">
                <span>{session.user.name}</span><small>{session.user.role}</small><span aria-hidden="true">⌄</span>
              </summary>
              <div className="account-popover">
                <p>{session.user.email}</p>
                <span>Session expires {new Date(session.expiresAt).toLocaleString()}</span>
                <button disabled={working} onClick={rotate} type="button">Rotate secure session</button>
                {canRevokeSessions ? <button disabled={working} onClick={revokeOthers} type="button">Revoke other sessions</button> : null}
                <button disabled={working} onClick={logout} type="button">Sign out</button>
              </div>
            </details>
          </header>
          {error === undefined ? null : <p className="shell-alert" role="alert">{error}</p>}
          {notice === undefined ? null : <p className="shell-notice" aria-live="polite">{notice}</p>}
          {children}
        </div>
      </div>
    </SessionContext.Provider>
  );
}
