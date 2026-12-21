// Keep the account and its cookies inside the RomM WebView.
(async () => {
  const response = await fetch('/api/users/me', {
    credentials: 'same-origin', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(6500),
  });
  if (response.status === 401 || response.status === 403) return 'sign-in';
  if (!response.ok) return 'unavailable';
  const user = await response.json();
  if (user === null) return 'sign-in';
  return Number.isSafeInteger(user.id) ? 'connected' : 'unavailable';
})()
