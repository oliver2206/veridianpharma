'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import {
  signInAction,
  signUpAction,
  type AuthActionState,
} from '@/app/actions';

interface AuthFormProps {
  mode: 'login' | 'signup';
  initialError?: string;
  initialMessage?: string;
}

const initialState: AuthActionState = {};

export function AuthForm({ mode, initialError, initialMessage }: AuthFormProps) {
  const action = mode === 'login' ? signInAction : signUpAction;
  const [state, formAction, pending] = useActionState(action, initialState);
  const isSignup = mode === 'signup';

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="auth-title">
        <Link className="brand" href="/" aria-label="Veridian Rx home">
          <span className="brand-mark" aria-hidden="true">+</span>
          <span>Veridian <strong>Rx</strong></span>
        </Link>

        <div className="auth-heading">
          <h1 id="auth-title">{isSignup ? 'Create your account' : 'Sign in to your account'}</h1>
          <p className="auth-subtitle">
            {isSignup
              ? 'Your account is securely managed by Supabase Auth.'
              : 'Use your email and password to continue.'}
          </p>
        </div>

        {(state.error || initialError) && (
          <p className="form-message form-error" role="alert">
            {state.error || initialError}
          </p>
        )}
        {state.message && (
          <p className="form-message form-success" role="status">{state.message}</p>
        )}
        {!state.error && !state.message && initialMessage && (
          <p className="form-message form-success" role="status">{initialMessage}</p>
        )}

        <form action={formAction} className="auth-form">
          <label htmlFor="email">Email address</label>
          <input
            autoComplete="email"
            autoFocus
            id="email"
            name="email"
            placeholder="you@example.com"
            required
            type="email"
          />

          <label htmlFor="password">Password</label>
          <input
            autoComplete={isSignup ? 'new-password' : 'current-password'}
            id="password"
            maxLength={128}
            minLength={isSignup ? 8 : 1}
            name="password"
            placeholder={isSignup ? 'At least 8 characters' : 'Enter your password'}
            required
            type="password"
          />

          {isSignup && (
            <>
              <label htmlFor="confirmPassword">Confirm password</label>
              <input
                autoComplete="new-password"
                id="confirmPassword"
                maxLength={128}
                minLength={8}
                name="confirmPassword"
                placeholder="Re-enter your password"
                required
                type="password"
              />
            </>
          )}

          <button className="primary-button" disabled={pending} type="submit">
            {pending
              ? (isSignup ? 'Creating account…' : 'Signing in…')
              : (isSignup ? 'Create account' : 'Sign in')}
          </button>
        </form>

        <p className="auth-switch">
          {isSignup ? 'Already have an account?' : 'New to Veridian Rx?'}{' '}
          <Link href={isSignup ? '/login' : '/signup'}>
            {isSignup ? 'Sign in' : 'Create an account'}
          </Link>
        </p>
        <p className="auth-security">Passwords are securely handled by Supabase Auth.</p>
      </section>
      <aside className="auth-aside" aria-label="Veridian Rx">
        <div className="aside-copy">
          <h2>Secure sign-in for Veridian Rx.</h2>
          <p>Use your email and password to continue.</p>
        </div>
        <div className="aside-decoration" aria-hidden="true">
          <span className="pill pill-one" />
          <span className="pill pill-two" />
          <span className="plus-symbol">+</span>
        </div>
      </aside>
    </main>
  );
}
