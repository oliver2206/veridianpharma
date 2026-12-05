'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getSiteUrl } from '@/lib/supabase/config';

export interface AuthActionState {
  error?: string;
  message?: string;
}

function readField(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === 'string' ? value.trim() : '';
}

function readPassword(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === 'string' ? value : '';
}

function validateCredentials(email: string, password: string): string | null {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return 'Enter a valid email address.';
  }
  if (!password || password.length > 128) {
    return 'Password must be between 1 and 128 characters.';
  }
  return null;
}

function authErrorMessage(error: { name?: string; status?: number; message: string }) {
  if (error.name === 'AuthRetryableFetchError' || error.status === 0) {
    return 'Could not reach Supabase. Check the project URL in next-auth/.env.local, confirm the project is active, and verify your network connection.';
  }
  return error.message;
}

export async function signInAction(
  _previousState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const email = readField(formData, 'email').toLowerCase();
  const password = readPassword(formData, 'password');
  const validationError = validateCredentials(email, password);
  if (validationError) return { error: validationError };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: authErrorMessage(error) };

  revalidatePath('/', 'layout');
  redirect('/dashboard');
}

export async function signUpAction(
  _previousState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const email = readField(formData, 'email').toLowerCase();
  const password = readPassword(formData, 'password');
  const confirmPassword = readPassword(formData, 'confirmPassword');
  const validationError = validateCredentials(email, password);
  if (validationError) return { error: validationError };
  if (password.length < 8) return { error: 'Use a password with at least 8 characters.' };
  if (password !== confirmPassword) return { error: 'The passwords do not match.' };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${getSiteUrl()}/auth/callback`,
    },
  });
  if (error) return { error: authErrorMessage(error) };

  if (data.session) {
    revalidatePath('/', 'layout');
    redirect('/dashboard');
  }

  return {
    message: 'Your account was created. Check your email to confirm your address, then sign in.',
  };
}

export async function signOutAction(
  _previousState: AuthActionState,
  _formData: FormData
): Promise<AuthActionState> {
  void _previousState;
  void _formData;
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();
  if (error) return { error: error.message };

  revalidatePath('/', 'layout');
  redirect('/login?message=You%20have%20signed%20out.');
}
