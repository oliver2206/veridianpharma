import { redirect } from 'next/navigation';
import { SignOutButton } from '@/components/sign-out-button';
import { createClient } from '@/lib/supabase/server';

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();

  if (error || !user) redirect('/login');

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <a className="brand" href="/dashboard">
          <span className="brand-mark" aria-hidden="true">+</span>
          <span>Veridian <strong>Rx</strong></span>
        </a>
        <SignOutButton />
      </header>
      <section className="dashboard-card">
        <h1>You’re signed in.</h1>
        <p className="dashboard-intro">
          This protected page is only available to authenticated users.
        </p>
        <div className="account-row">
          <span className="account-avatar" aria-hidden="true">
            {(user.email?.[0] || 'U').toUpperCase()}
          </span>
          <div>
            <span className="account-label">Signed in as</span>
            <p className="account-email">{user.email}</p>
          </div>
        </div>
        <p className="storage-note">
          Your account is stored and managed securely in Supabase Auth.
        </p>
      </section>
    </main>
  );
}
