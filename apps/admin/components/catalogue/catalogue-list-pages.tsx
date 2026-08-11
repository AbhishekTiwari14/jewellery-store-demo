"use client";

import { adminCatalogueListQuerySchema, type ProductCsvDryRunResult, type ProductStatus } from "@jewellery/contracts";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { downloadProductCsv, dryRunProductCsv, importProductCsv, listAdminCollections, listAdminProducts } from "../../lib/admin-api-client";

type ListKind = "collections" | "products";

export function AdminCatalogueListPage({ kind }: Readonly<{ kind: ListKind }>) {
  const router = useRouter();
  const search = useSearchParams();
  const query = useMemo(() => adminCatalogueListQuerySchema.parse({
    page: search.get("page") ?? undefined,
    pageSize: "12",
    q: search.get("q") ?? undefined,
    status: search.get("status") ?? undefined,
  }), [search]);
  const [data, setData] = useState<Awaited<ReturnType<typeof listAdminProducts>> | Awaited<ReturnType<typeof listAdminCollections>>>();
  const [error, setError] = useState<string>();
  const [csv, setCsv] = useState<string>(); const [dryRun, setDryRun] = useState<ProductCsvDryRunResult>(); const [transferNotice, setTransferNotice] = useState<string>(); const [transferError, setTransferError] = useState<string>(); const [working, setWorking] = useState(false);

  useEffect(() => {
    let active = true;
    const loader = kind === "products" ? listAdminProducts(query) : listAdminCollections(query);
    loader.then((value) => { if (active) { setData(value); setError(undefined); } }).catch((caught: unknown) => { if (active) setError(caught instanceof Error ? caught.message : "Catalogue could not be loaded."); });
    return () => { active = false; };
  }, [kind, query]);

  function submit(formData: FormData) {
    const parameters = new URLSearchParams();
    const q = String(formData.get("q") ?? "").trim();
    const status = String(formData.get("status") ?? "");
    if (q !== "") parameters.set("q", q);
    if (status !== "") parameters.set("status", status);
    router.push(`/catalogue/${kind}?${parameters.toString()}`);
  }

  function pageUrl(page: number): string {
    const parameters = new URLSearchParams();
    parameters.set("page", String(page));
    if (query.q !== undefined) parameters.set("q", query.q);
    if (query.status !== undefined) parameters.set("status", query.status);
    return `/catalogue/${kind}?${parameters.toString()}`;
  }

  const singular = kind === "products" ? "product" : "collection";
  return (
    <main className="catalogue-page">
      <header className="catalogue-title"><div><p className="eyebrow">Catalogue management</p><h1>{kind === "products" ? "Products" : "Collections"}</h1><p>Search, review and manage the catalogue lifecycle.</p></div><Link className="primary-action" href={`/catalogue/${kind}/new`}>New {singular}</Link></header>
      {kind === "products" ? <section className="catalogue-transfer"><div><p className="eyebrow">Portable catalogue</p><h2>Product CSV</h2><p>Review every row before importing. Prices remain integer paise and stock quantities are never included.</p></div><button onClick={() => { setWorking(true); setTransferError(undefined); void downloadProductCsv().then((result) => { const url = URL.createObjectURL(result.blob); const anchor = document.createElement("a"); anchor.href = url; anchor.download = result.filename; anchor.click(); URL.revokeObjectURL(url); }).catch((caught: unknown) => setTransferError(caught instanceof Error ? caught.message : "CSV export failed.")).finally(() => setWorking(false)); }} type="button">Export CSV</button><label>Choose CSV<input accept=".csv,text/csv" onChange={(event) => { const file = event.target.files?.[0]; if (file === undefined) return; void file.text().then((text) => { setCsv(text); setDryRun(undefined); setTransferNotice(undefined); setTransferError(undefined); }); }} type="file" /></label><button disabled={working || csv === undefined} onClick={() => { if (csv === undefined) return; setWorking(true); setTransferError(undefined); void dryRunProductCsv(csv).then(setDryRun).catch((caught: unknown) => setTransferError(caught instanceof Error ? caught.message : "CSV review failed.")).finally(() => setWorking(false)); }} type="button">Dry run</button><button disabled={working || csv === undefined || dryRun?.canImport !== true} onClick={() => { if (csv === undefined || dryRun?.canImport !== true) return; setWorking(true); setTransferError(undefined); void importProductCsv(csv, dryRun.dryRunToken).then((result) => { setTransferNotice(`Imported ${result.createdCount} new and ${result.updatedCount} existing products.`); setDryRun(undefined); router.refresh(); }).catch((caught: unknown) => setTransferError(caught instanceof Error ? caught.message : "CSV import failed.")).finally(() => setWorking(false)); }} type="button">Import reviewed CSV</button>{dryRun === undefined ? null : <div className={dryRun.canImport ? "transfer-pass" : "transfer-fail"}><strong>{dryRun.canImport ? "Ready to import" : `${dryRun.issues.length} issue${dryRun.issues.length === 1 ? "" : "s"}`}</strong><span>{dryRun.productCount} products · {dryRun.variantCount} variants</span>{dryRun.issues.length === 0 ? null : <ul>{dryRun.issues.slice(0, 12).map((issue, index) => <li key={`${issue.row}-${index}`}>Row {issue.row}{issue.field === undefined ? "" : ` · ${issue.field}`}: {issue.message}</li>)}</ul>}</div>}{transferNotice === undefined ? null : <p className="shell-notice">{transferNotice}</p>}{transferError === undefined ? null : <p className="catalogue-form-error" role="alert">{transferError}</p>}</section> : null}
      <form action={submit} className="catalogue-filters"><label>Search<input defaultValue={query.q ?? ""} name="q" placeholder={`Search ${kind}`} /></label><label>Status<select defaultValue={query.status ?? ""} name="status"><option value="">All statuses</option>{(["draft", "published", "archived"] satisfies ProductStatus[]).map((status) => <option key={status}>{status}</option>)}</select></label><button type="submit">Apply</button></form>
      {error !== undefined ? <section className="catalogue-error" role="alert"><h2>Unable to load {kind}</h2><p>{error}</p><button onClick={() => location.reload()} type="button">Try again</button></section> : data === undefined ? <div aria-busy="true" className="catalogue-loading">Loading {kind}…</div> : data.items.length === 0 ? <section className="catalogue-empty"><h2>No {kind} found</h2><p>Adjust the search or create the first {singular}.</p></section> : (
        <><div className="catalogue-table-wrap"><table><thead><tr><th>Name</th><th>Status</th><th>{kind === "products" ? "Variants" : "Products"}</th><th>Updated</th><th /></tr></thead><tbody>{data.items.map((item) => {
          const id = "productId" in item ? item.productId : item.collectionId;
          return <tr key={id}><td><strong>{item.name}</strong><small>{item.slug}</small></td><td><span className={`status-pill status-${item.status}`}>{item.status}</span></td><td>{"variantCount" in item ? item.variantCount : item.productCount}</td><td>{new Date(item.updatedAt).toLocaleDateString()}</td><td><Link href={`/catalogue/${kind}/${id}`}>Edit</Link></td></tr>;
        })}</tbody></table></div><nav aria-label="Pagination" className="catalogue-pagination"><button disabled={data.pagination.page <= 1} onClick={() => router.push(pageUrl(data.pagination.page - 1))} type="button">Previous</button><span>Page {data.pagination.page} of {Math.max(1, data.pagination.totalPages)}</span><button disabled={data.pagination.page >= data.pagination.totalPages} onClick={() => router.push(pageUrl(data.pagination.page + 1))} type="button">Next</button></nav></>
      )}
    </main>
  );
}
