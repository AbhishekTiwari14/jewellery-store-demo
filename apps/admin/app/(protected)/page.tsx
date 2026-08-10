"use client";

import { revokeOtherAdminSessions } from "../../lib/admin-api-client";
import { useAdminSession } from "../../components/protected-admin-shell";
import { useState } from "react";

export default function AdminHome() {
  const session = useAdminSession();
  const [notice, setNotice] = useState<string>();
  const canRevoke = session.permissions.includes("admin.sessions.revoke");

  async function revokeOthers() {
    try {
      const result = await revokeOtherAdminSessions();
      setNotice(`${result.revokedCount} other session${result.revokedCount === 1 ? "" : "s"} revoked.`);
    } catch (caught: unknown) {
      setNotice(caught instanceof Error ? caught.message : "Sessions could not be revoked.");
    }
  }

  return (
    <main className="dashboard">
      <p className="eyebrow">Overview</p>
      <h1>Welcome back, {session.user.name.split(" ")[0]}.</h1>
      <p className="dashboard-lead">Your {session.user.role} access is active until {new Date(session.expiresAt).toLocaleString()}.</p>
      <section className="dashboard-grid" aria-label="Access summary">
        <article>
          <span>Role</span>
          <strong>{session.user.role}</strong>
          <p>Permissions are enforced by the API on every protected action.</p>
        </article>
        <article>
          <span>Granted capabilities</span>
          <strong>{session.permissions.length}</strong>
          <p>{session.permissions.join(" · ")}</p>
        </article>
        <article>
          <span>Session security</span>
          <strong>Revocable</strong>
          <p>The browser holds an opaque HttpOnly token; the database holds only its hash.</p>
          {canRevoke ? <button onClick={revokeOthers} type="button">Revoke other sessions</button> : null}
          {notice === undefined ? null : <p aria-live="polite">{notice}</p>}
        </article>
      </section>
    </main>
  );
}
