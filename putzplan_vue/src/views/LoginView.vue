<script setup lang="ts">
import { useAuthStore } from '@/stores/authStore'
import { useHouseholdStore } from '@/stores/householdStore'
import { defineAsyncComponent, ref } from 'vue'
import { useRouter } from 'vue-router'
import BrandLogo from '@/components/BrandLogo.vue'
import type { DevLogin } from '@/lib/devLogins'

// Ein-Tipp-Anmeldung für Testkonten, nur auf dem Dev-Server (docs/testing.md).
// Hinter `import.meta.env.DEV`, damit Knöpfe und Zugangsdaten im
// Produktions-Build gar nicht erst vorkommen.
const DevLoginButtons = import.meta.env.DEV
  ? defineAsyncComponent(() => import('@/components/dev/DevLoginButtons.vue'))
  : null

const authStore = useAuthStore()
const householdStore = useHouseholdStore()
const router = useRouter()
const email = ref('')
const password = ref('')
const errorMessage = ref('')
const isLoading = ref(false)

// „Passwort vergessen?“ ist dasselbe Formular ohne Passwortfeld: die schon
// getippte Adresse bleibt stehen.
const forgotMode = ref(false)
const resetSent = ref(false)

const setForgotMode = (on: boolean) => {
  forgotMode.value = on
  resetSent.value = false
  errorMessage.value = ''
}

const handleLogin = async () => {
  errorMessage.value = ''
  isLoading.value = true

  const result = await authStore.login(email.value, password.value)

  isLoading.value = false

  if (result.success) {
    // Load household after successful login (prevents race condition with router guard)
    await householdStore.loadUserHousehold()
    router.push('/')
  } else {
    errorMessage.value = result.error || 'Login fehlgeschlagen'
  }
}

const handleResetRequest = async () => {
  errorMessage.value = ''
  isLoading.value = true
  const result = await authStore.requestPasswordReset(email.value)
  isLoading.value = false
  if (result.success) {
    resetSent.value = true
  } else {
    errorMessage.value = result.error || 'Mail konnte nicht verschickt werden'
  }
}

const handleSubmit = () => (forgotMode.value ? handleResetRequest() : handleLogin())

const loginAs = (login: DevLogin) => {
  email.value = login.email
  password.value = login.password
  void handleLogin()
}
</script>

<template>
  <div class="auth-container">
    <div class="auth-wrapper">
      <div class="auth-card">
        <div class="card-body">
          <BrandLogo size="lg" class="auth-brand" />
          <h1 class="auth-title">{{ forgotMode ? 'Passwort vergessen' : 'Login' }}</h1>
          <p class="auth-subtitle">
            <template v-if="forgotMode">
              Wir schicken dir einen Link, mit dem du ein neues Passwort setzt.
            </template>
            <template v-else>Willkommen zurück! Melde dich an, um fortzufahren.</template>
          </p>

          <!-- Error Alert -->
          <div v-if="errorMessage" class="alert alert-danger" role="alert">
            {{ errorMessage }}
          </div>

          <div v-if="resetSent" class="alert alert-success" role="status">
            Wenn es zu {{ email }} ein Konto gibt, ist die Mail unterwegs. Der Link darin gilt eine
            Stunde.
          </div>

          <form v-else @submit.prevent="handleSubmit" class="auth-form">
            <div class="form-group">
              <label class="form-label">E-Mail</label>
              <input
                type="email"
                v-model="email"
                class="form-control"
                placeholder="deine@email.de"
                required
                :disabled="isLoading"
              />
            </div>

            <div v-if="!forgotMode" class="form-group">
              <label class="form-label">Passwort</label>
              <input
                type="password"
                v-model="password"
                class="form-control"
                placeholder="••••••••"
                required
                :disabled="isLoading"
              />
            </div>

            <button type="submit" class="btn btn-primary w-100" :disabled="isLoading">
              <span v-if="isLoading">Lädt...</span>
              <span v-else>{{ forgotMode ? 'Link schicken' : 'Anmelden' }}</span>
            </button>
          </form>

          <p class="forgot-link">
            <a href="#" class="auth-link" @click.prevent="setForgotMode(!forgotMode)">
              {{ forgotMode ? 'Zurück zum Login' : 'Passwort vergessen?' }}
            </a>
          </p>

          <template v-if="!forgotMode">
            <DevLoginButtons v-if="DevLoginButtons" :disabled="isLoading" @login="loginAs" />

            <div class="auth-footer">
              <p>
                Noch kein Account?
                <router-link to="/register" class="auth-link"> Hier registrieren </router-link>
              </p>
            </div>
          </template>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.auth-brand {
  justify-content: center;
  margin-bottom: var(--spacing-md);
}

/* Gehört zum Formular darüber: .auth-form hält unten schon viel Abstand, den
   zieht der negative Rand ein Stück zurück. */
.forgot-link {
  text-align: center;
  margin: calc(-1 * var(--spacing-sm)) 0 var(--spacing-lg);
  font-size: 0.9375rem;
}
</style>
