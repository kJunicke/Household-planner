import type { User, Session } from '@supabase/supabase-js'
import { computed, ref } from 'vue'
import { supabase } from '@/lib/supabase'
import { defineStore } from 'pinia'
import { useToastStore } from './toastStore'
import { endSession } from '@/lib/sessionEnd'
import { passwordResetRedirect } from '@/lib/passwordReset'

export const useAuthStore = defineStore('auth', () => {
  const user = ref<User | null>(null)
  const session = ref<Session | null>(null)

  /**
   * Gast (CONTEXT.md § Gast): eine Anonymanmeldung über einen Gastlink. Nie
   * Haushaltsmitglied; der Router hält ihn in der Gastansicht.
   */
  const isGuest = computed(() => user.value?.is_anonymous === true)

  /**
   * Die Sitzung kam über einen Link „Passwort zurücksetzen“. main.ts schickt
   * dann auf „Neues Passwort“, auch wenn Supabase den Link nicht dorthin,
   * sondern auf die Site URL geleitet hat.
   */
  const passwordRecovery = ref(false)

  /**
   * Setzt `user`/`session` aus einer Supabase-Sitzung (Listener und logout).
   * Wechselt dabei das Konto oder endet es, räumen zuerst alle Stores und
   * Kanäle auf — sonst erbt das nächste Konto im selben Tab Haushalt, Aufgaben
   * und Abos des vorigen. Idempotent: ein zweiter Aufruf mit demselben Konto
   * tut nichts.
   */
  function applySession(newSession: Session | null) {
    const previousUserId = user.value?.id ?? null
    const nextUserId = newSession?.user?.id ?? null
    if (previousUserId !== null && previousUserId !== nextUserId) {
      endSession({ userId: previousUserId })
      // Kein `removeAllChannels()` als Kehrbesen: realtime-js trennt danach
      // bedingungslos den Socket und reißt damit auch die Kanäle ab, die das
      // neue Konto gleich anlegt. Jeder Store mit Kanal meldet ihn in seinem
      // `onSessionEnd` selbst per `removeChannel` ab.
    }
    session.value = newSession
    user.value = newSession?.user ?? null
  }

  async function login(email: string, password: string) {
    const toastStore = useToastStore()
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    })
    if (error) {
      console.error('Fehler beim Login:', error.message)
      toastStore.showToast(`Login fehlgeschlagen: ${error.message}`, 'error')
      return { success: false, error: error.message }
    }
    user.value = data.user
    session.value = data.session
    toastStore.showToast('Erfolgreich angemeldet', 'success', 3000)
    return { success: true }
  }
  async function logout() {
    const toastStore = useToastStore()
    const { error } = await supabase.auth.signOut()

    if (error) {
      console.error('Logout error:', error.message)
      toastStore.showToast(`Logout fehlgeschlagen: ${error.message}`, 'error')
      return
    }

    applySession(null)
    toastStore.showToast('Erfolgreich abgemeldet', 'success', 3000)
  }

  async function register(email: string, password: string) {
    const toastStore = useToastStore()
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
    })
    if (error) {
      console.error('Fehler bei Registration:', error.message)
      toastStore.showToast(`Registrierung fehlgeschlagen: ${error.message}`, 'error')
      return { success: false, error: error.message }
    }
    user.value = data.user
    session.value = data.session
    toastStore.showToast('Erfolgreich registriert', 'success', 3000)
    return { success: true }
  }

  /**
   * Schickt die Mail „Passwort zurücksetzen“. Supabase antwortet auch für eine
   * unbekannte Adresse mit Erfolg, damit sich Konten nicht erfragen lassen.
   */
  async function requestPasswordReset(email: string) {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: passwordResetRedirect(window.location.origin, import.meta.env.BASE_URL),
    })
    if (error) {
      console.error('Fehler beim Anfordern des Zurücksetzens:', error.message)
      return { success: false, error: error.message }
    }
    return { success: true }
  }

  /** Setzt das Passwort des angemeldeten Kontos, auch in der Wiederherstellungssitzung. */
  async function updatePassword(password: string) {
    const { error } = await supabase.auth.updateUser({ password })
    if (error) {
      console.error('Fehler beim Setzen des Passworts:', error.message)
      return { success: false, error: error.message }
    }
    passwordRecovery.value = false
    return { success: true }
  }

  /**
   * Anonym anmelden, um einen Gastlink einzulösen. Wirft den Fehler weiter:
   * die Gastansicht ordnet ihn selbst ein (`guestFailure`) und zeigt eine
   * eigene Meldung statt eines Toasts.
   */
  async function signInAsGuest() {
    const { data, error } = await supabase.auth.signInAnonymously()
    if (error) throw error
    applySession(data.session)
  }

  /** Gastsitzung verlassen, um sich mit Konto anzumelden. */
  async function leaveGuestSession() {
    await supabase.auth.signOut()
    applySession(null)
  }

  // Verhindert doppelte Listener bei mehrfachem initializeAuth()-Aufruf
  let authListenerRegistered = false

  async function initializeAuth() {
    const { data } = await supabase.auth.getSession()
    if (data.session) {
      user.value = data.session.user
      session.value = data.session
    }

    // Supabase erneuert Tokens im Hintergrund und meldet Logouts aus anderen Tabs.
    // Ohne diesen Listener bliebe der Store auf dem Stand vom App-Start stehen.
    if (!authListenerRegistered) {
      authListenerRegistered = true
      supabase.auth.onAuthStateChange((event, newSession) => {
        if (event === 'PASSWORD_RECOVERY') passwordRecovery.value = true
        applySession(newSession)
      })
    }
  }
  return {
    user,
    session,
    isGuest,
    passwordRecovery,
    signInAsGuest,
    leaveGuestSession,
    login,
    logout,
    register,
    requestPasswordReset,
    updatePassword,
    initializeAuth,
  }
})
