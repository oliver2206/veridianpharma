'use client';

import { useActionState } from 'react';
import { signOutAction, type AuthActionState } from '@/app/actions';

export function SignOutButton() {
  const [state, formAction, pending] = useActionState(signOutAction, {} satisfies AuthActionState);

  return (
    <div className="sign-out-area">
      {state.error && <p className="form-message form-error" role="alert">{state.error}</p>}
      <form action={formAction}>
        <button className="secondary-button" disabled={pending} type="submit">
          {pending ? 'Signing out…' : 'Sign out'}
        </button>
      </form>
    </div>
  );
}
