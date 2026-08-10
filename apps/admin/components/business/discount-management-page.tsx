"use client";

import {
  PRODUCT_CATEGORIES,
  adminDiscountInputSchema,
  moneyPaiseSchema,
  type AdminDiscountInput,
  type AdminDiscountList,
  type AdminDiscountView,
} from "@jewellery/contracts";
import { type FormEvent, useCallback, useEffect, useState } from "react";

import {
  archiveAdminDiscount,
  listAdminDiscounts,
  saveAdminDiscount,
} from "../../lib/admin-api-client";

const PAGE_SIZE = 20;
const emptyDiscount: AdminDiscountInput = {
  active: true,
  code: "",
  description: "",
  discountType: "percentage",
  minimumOrderPaise: moneyPaiseSchema.parse(0),
  name: "",
  percentageBps: 1_000,
  restrictions: { categories: [], collectionIds: [], productIds: [] },
};

function commaSeparatedIds(value: FormDataEntryValue | null): string[] {
  return String(value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function optionalNumber(value: FormDataEntryValue | null): number | undefined {
  const text = String(value ?? "").trim();
  return text === "" ? undefined : Number(text);
}

function optionalIso(value: FormDataEntryValue | null): string | undefined {
  const text = String(value ?? "").trim();
  if (text === "") return undefined;
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? text : date.toISOString();
}

function money(paise: number): string {
  return new Intl.NumberFormat("en-IN", {
    currency: "INR",
    style: "currency",
  }).format(paise / 100);
}

export function DiscountManagementPage() {
  const [data, setData] = useState<AdminDiscountList>();
  const [editing, setEditing] = useState<AdminDiscountView>();
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");

  const load = useCallback(async (requestedPage: number, requestedQuery: string) => {
    setData(
      await listAdminDiscounts({
        page: requestedPage,
        pageSize: PAGE_SIZE,
        ...(requestedQuery.trim() === "" ? {} : { q: requestedQuery.trim() }),
      }),
    );
  }, []);

  useEffect(() => {
    listAdminDiscounts({ page: 1, pageSize: PAGE_SIZE })
      .then(setData)
      .catch((caught: unknown) => {
        setError(
          caught instanceof Error
            ? caught.message
            : "Discounts could not be loaded.",
        );
      });
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const discountType = String(values.get("discountType"));
    const parsed = adminDiscountInputSchema.safeParse({
      active: values.get("active") === "on",
      code: values.get("code"),
      description: values.get("description"),
      discountType,
      expiresAt: optionalIso(values.get("expiresAt")),
      fixedAmountPaise:
        discountType === "fixed"
          ? optionalNumber(values.get("fixedAmountPaise"))
          : undefined,
      maximumDiscountPaise:
        discountType === "percentage"
          ? optionalNumber(values.get("maximumDiscountPaise"))
          : undefined,
      minimumOrderPaise: Number(values.get("minimumOrderPaise")),
      name: values.get("name"),
      percentageBps:
        discountType === "percentage"
          ? optionalNumber(values.get("percentageBps"))
          : undefined,
      restrictions: {
        categories: values.getAll("categories"),
        collectionIds: commaSeparatedIds(values.get("collectionIds")),
        productIds: commaSeparatedIds(values.get("productIds")),
      },
      startsAt: optionalIso(values.get("startsAt")),
      usageLimit: optionalNumber(values.get("usageLimit")),
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Discount is invalid.");
      return;
    }

    try {
      await saveAdminDiscount(parsed.data, editing?.discountId);
      setEditing(undefined);
      setNotice("Discount saved.");
      setError(undefined);
      setPage(1);
      await load(1, query);
    } catch (caught: unknown) {
      setError(
        caught instanceof Error ? caught.message : "Discount could not be saved.",
      );
    }
  }

  async function archive(discountId: string) {
    if (!window.confirm("Archive this discount?")) return;
    try {
      await archiveAdminDiscount(discountId);
      setEditing(undefined);
      setNotice("Discount archived.");
      await load(page, query);
    } catch (caught: unknown) {
      setError(
        caught instanceof Error ? caught.message : "Discount could not be archived.",
      );
    }
  }

  async function navigate(targetPage: number) {
    setPage(targetPage);
    await load(targetPage, query);
  }

  const current = editing ?? emptyDiscount;

  return (
    <main className="catalogue-page business-page">
      <header className="catalogue-title">
        <div>
          <p className="eyebrow">Pricing rules</p>
          <h1>Discounts</h1>
          <p>Every code is validated and calculated by the API during checkout.</p>
        </div>
        <button
          className="primary-action"
          onClick={() => setEditing(undefined)}
          type="button"
        >
          New discount
        </button>
      </header>
      {error === undefined ? null : (
        <p className="catalogue-form-error" role="alert">{error}</p>
      )}
      {notice === undefined ? null : (
        <p className="shell-notice business-notice">{notice}</p>
      )}
      <form
        className="catalogue-filters business-search"
        onSubmit={(event) => {
          event.preventDefault();
          setError(undefined);
          setPage(1);
          load(1, query).catch((caught: unknown) => {
            setError(caught instanceof Error ? caught.message : "Search failed.");
          });
        }}
      >
        <label>
          Search
          <input
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Code or name"
            value={query}
          />
        </label>
        <button type="submit">Search</button>
      </form>
      <div className="business-grid">
        <section className="catalogue-table-wrap">
          <table>
            <thead>
              <tr><th>Code</th><th>Rule</th><th>Usage</th><th>Status</th><th /></tr>
            </thead>
            <tbody>
              {data?.items.map((discount) => (
                <tr key={discount.discountId}>
                  <td><strong>{discount.code}</strong><small>{discount.name}</small></td>
                  <td>
                    {discount.discountType === "fixed"
                      ? money(discount.fixedAmountPaise ?? 0)
                      : `${(discount.percentageBps ?? 0) / 100}%`}
                    <small>Minimum {money(discount.minimumOrderPaise)}</small>
                  </td>
                  <td>
                    {discount.redeemedCount} redeemed
                    <small>
                      {discount.claimedCount} claimed
                      {discount.usageLimit === undefined
                        ? ""
                        : ` / ${discount.usageLimit}`}
                    </small>
                  </td>
                  <td>
                    <span className={`status-pill status-${discount.active ? "published" : "archived"}`}>
                      {discount.active ? "active" : "inactive"}
                    </span>
                  </td>
                  <td><button onClick={() => setEditing(discount)} type="button">Edit</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {data === undefined ? <p aria-busy="true">Loading discounts...</p> : null}
          {data?.items.length === 0 ? <p>No discounts found.</p> : null}
          {data !== undefined && data.pagination.totalPages > 1 ? (
            <div className="catalogue-pagination">
              <button disabled={page <= 1} onClick={() => navigate(page - 1)} type="button">Previous</button>
              <span>Page {page} of {data.pagination.totalPages}</span>
              <button disabled={page >= data.pagination.totalPages} onClick={() => navigate(page + 1)} type="button">Next</button>
            </div>
          ) : null}
        </section>
        <form
          className="editor-panel business-form"
          key={editing?.discountId ?? "new"}
          onSubmit={submit}
        >
          <p className="eyebrow">{editing ? "Edit rule" : "New rule"}</p>
          <h2>{editing?.code ?? "Create discount"}</h2>
          <div className="form-grid">
            <label>Name<input defaultValue={current.name} name="name" required /></label>
            <label>Code<input defaultValue={current.code} name="code" required /></label>
            <label className="full-field">Description<textarea defaultValue={current.description} name="description" required /></label>
            <label>Type<select defaultValue={current.discountType} name="discountType"><option value="percentage">Percentage</option><option value="fixed">Fixed amount</option></select></label>
            <label>Percentage basis points<input defaultValue={current.percentageBps} name="percentageBps" type="number" /></label>
            <label>Fixed amount (paise)<input defaultValue={current.fixedAmountPaise} name="fixedAmountPaise" type="number" /></label>
            <label>Maximum discount (paise)<input defaultValue={current.maximumDiscountPaise} name="maximumDiscountPaise" type="number" /></label>
            <label>Minimum order (paise)<input defaultValue={current.minimumOrderPaise} name="minimumOrderPaise" required type="number" /></label>
            <label>Usage limit<input defaultValue={current.usageLimit} name="usageLimit" type="number" /></label>
            <label>Starts at<input defaultValue={current.startsAt?.slice(0, 16)} name="startsAt" type="datetime-local" /></label>
            <label>Expires at<input defaultValue={current.expiresAt?.slice(0, 16)} name="expiresAt" type="datetime-local" /></label>
            <label className="full-field">Product IDs, comma separated<input defaultValue={current.restrictions.productIds.join(", ")} name="productIds" /></label>
            <label className="full-field">Collection IDs, comma separated<input defaultValue={current.restrictions.collectionIds.join(", ")} name="collectionIds" /></label>
            <fieldset className="full-field checkbox-group">
              <legend>Categories</legend>
              {PRODUCT_CATEGORIES.map((category) => (
                <label key={category}>
                  <input defaultChecked={current.restrictions.categories.includes(category)} name="categories" type="checkbox" value={category} />
                  {category}
                </label>
              ))}
            </fieldset>
            <label className="checkbox-label"><input defaultChecked={current.active} name="active" type="checkbox" />Active</label>
          </div>
          <div className="editor-actions">
            <button className="primary-action" type="submit">Save discount</button>
            {editing === undefined ? null : (
              <button className="danger-action" onClick={() => archive(editing.discountId)} type="button">Archive</button>
            )}
          </div>
        </form>
      </div>
    </main>
  );
}
