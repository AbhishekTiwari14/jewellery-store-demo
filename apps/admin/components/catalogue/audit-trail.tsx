import type { AdminCatalogueAuditEntry } from "@jewellery/contracts";

export function AuditTrail({ entries }: Readonly<{ entries: readonly AdminCatalogueAuditEntry[] }>) {
  return (
    <section className="catalogue-audit" aria-labelledby="audit-title">
      <div className="catalogue-section-heading"><div><p className="eyebrow">Accountability</p><h2 id="audit-title">Audit history</h2></div></div>
      {entries.length === 0 ? <p className="catalogue-empty">No changes recorded yet.</p> : (
        <ol>{entries.map((entry) => <li key={entry.auditId}><div><strong>{entry.action.replaceAll("_", " ")}</strong><span>by {entry.actorName}</span></div><time dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleString()}</time><p>{entry.changeSummary.join(" ")}</p></li>)}</ol>
      )}
    </section>
  );
}
