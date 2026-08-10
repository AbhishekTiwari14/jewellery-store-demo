import { AdminLoginForm } from "../../components/admin-login-form";

export default function AdminLoginPage() {
  return (
    <main className="login-page">
      <section className="login-intro">
        <p className="eyebrow">Jewellery commerce</p>
        <h1>A considered workspace for your brand.</h1>
        <p>Manage the demonstration store through a private, role-aware session.</p>
      </section>
      <section aria-labelledby="login-title" className="login-panel">
        <p className="eyebrow">Authorised team only</p>
        <h2 id="login-title">Sign in to administration</h2>
        <p>Your access and security events are recorded.</p>
        <AdminLoginForm />
      </section>
    </main>
  );
}
