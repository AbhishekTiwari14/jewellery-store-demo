"use client";

import type { AdminSessionView } from "@jewellery/contracts";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
  rotateAdminSession,
} from "../lib/admin-api-client";

const SessionContext = createContext<AdminSessionView | undefined>(undefined);

export function useAdminSession(): AdminSessionView {
  const session = useContext(SessionContext);
  if (session === undefined) throw new Error("Admin session context is unavailable.");
  return session;
}

export function ProtectedAdminShell({ children }: Readonly<{ children: ReactNode }>) {
  const router = useRouter();
  const [session, setSession] = useState<AdminSessionView>();
  const [error, setError] = useState<string>();
  const [working, setWorking] = useState(false);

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
    try {
      setSession(await rotateAdminSession());
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : "Session rotation failed.");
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

  return (
    <SessionContext.Provider value={session}>
      <div className="admin-layout">
        <aside className="admin-sidebar">
          <div>
            <p className="eyebrow">Private workspace</p>
            <p className="brand-name">{session.brand.name}</p>
          </div>
          <nav aria-label="Admin navigation">
            <Link aria-current="page" href="/">Overview</Link>
          </nav>
          <div className="sidebar-account">
            <p>{session.user.name}</p>
            <span>{session.user.role}</span>
            <button disabled={working} onClick={rotate} type="button">Rotate session</button>
            <button disabled={working} onClick={logout} type="button">Sign out</button>
          </div>
        </aside>
        <div className="admin-main">
          <header className="admin-header">
            <span>Secure administration</span>
            <span>{session.user.email}</span>
          </header>
          {error === undefined ? null : <p className="shell-alert" role="alert">{error}</p>}
          {children}
        </div>
      </div>
    </SessionContext.Provider>
  );
}
