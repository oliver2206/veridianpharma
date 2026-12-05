export async function authRequest<T>(
  path: string,
  payload: Record<string, string>
): Promise<T> {
  const response = await fetch(`/api/auth${path}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('application/json')) {
    throw new Error(
      'The authentication service is unavailable at this address. Use the app server and configure MongoDB and email delivery.'
    );
  }

  let result: T & { error?: string };
  try {
    result = (await response.json()) as T & { error?: string };
  } catch {
    throw new Error('The authentication service returned an invalid response. Please try again.');
  }
  if (!response.ok) throw new Error(result.error || 'Unable to complete authentication.');
  return result;
}
