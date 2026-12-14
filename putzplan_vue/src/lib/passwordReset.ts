// Passwort zurücksetzen: die Mail von Supabase führt auf `passwort-neu/`.
//
// - Der Pfad ist eine echte Datei im Build (`passwort-neu/index.html`, siehe
//   vite.config.ts): GitHub Pages kennt keinen SPA-Rückfall, und den Link aus
//   der Mail öffnet oft ein Browser ohne Service Worker.
// - Supabase hängt die Wiederherstellungssitzung als Anker an; der Client liest
//   sie beim Start selbst (`detectSessionInUrl`), die Seite findet danach
//   einfach eine angemeldete Sitzung vor.
// - Die Adresse muss in den Redirect URLs der Supabase-Auth stehen, sonst
//   schickt Supabase auf die Site URL statt hierher.

/** Mindestlänge von Supabase (`minimum_password_length` in supabase/config.toml). */
export const MIN_PASSWORD_LENGTH = 6

/** Ziel des Links in der Mail; `base` ist `import.meta.env.BASE_URL`. */
export function passwordResetRedirect(origin: string, base: string): string {
  const root = base.endsWith('/') ? base : `${base}/`
  return `${origin}${root}passwort-neu/`
}

/** Was am neuen Passwort nicht stimmt, oder null. Supabase prüft die Länge noch einmal. */
export function newPasswordProblem(password: string, repeat: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Das Passwort braucht mindestens ${MIN_PASSWORD_LENGTH} Zeichen.`
  }
  if (password !== repeat) return 'Die beiden Passwörter stimmen nicht überein.'
  return null
}
