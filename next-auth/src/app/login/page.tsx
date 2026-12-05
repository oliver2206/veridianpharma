import { AuthForm } from '@/components/auth-form';

interface LoginPageProps {
  searchParams: Promise<{ error?: string; message?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const initialError = params.error === 'confirmation'
    ? 'That confirmation link is invalid or expired. Sign up again or request a new link.'
    : undefined;

  return (
    <AuthForm
      initialError={initialError}
      initialMessage={params.message}
      mode="login"
    />
  );
}
