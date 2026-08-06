import { formatInr, moneyPaiseSchema } from "@jewellery/contracts";
import type { BrandConfig } from "@jewellery/config";
import { workspacePackageName } from "@jewellery/config";

const sampleBrandName = "Demo Jewellery" satisfies BrandConfig["name"];
const samplePrice = formatInr(moneyPaiseSchema.parse(129_900));

export default function AdminHome() {
  return (
    <main className="flex min-h-screen items-center justify-center px-6 py-16">
      <section className="w-full max-w-2xl rounded-3xl border border-violet-200 bg-white p-10 shadow-xl shadow-violet-950/10">
        <p className="text-sm font-semibold uppercase tracking-[0.28em] text-violet-700">
          Business workspace
        </p>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight text-slate-950 sm:text-5xl">
          Admin dashboard is healthy.
        </h1>
        <p className="mt-5 max-w-xl text-lg leading-8 text-slate-600">
          The private Next.js application shell is running. Authentication and management tools arrive in later steps.
        </p>
        <dl className="mt-8 grid gap-3 rounded-2xl bg-slate-950 p-5 text-sm text-slate-100 sm:grid-cols-2">
          <div>
            <dt className="text-slate-400">Service</dt>
            <dd className="mt-1 font-medium">admin</dd>
          </div>
          <div>
            <dt className="text-slate-400">Shared package</dt>
            <dd className="mt-1 font-medium">{workspacePackageName}</dd>
          </div>
          <div>
            <dt className="text-slate-400">Typed brand</dt>
            <dd className="mt-1 font-medium">{sampleBrandName}</dd>
          </div>
          <div>
            <dt className="text-slate-400">Sample INR price</dt>
            <dd className="mt-1 font-medium">{samplePrice}</dd>
          </div>
        </dl>
      </section>
    </main>
  );
}
