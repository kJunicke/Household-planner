<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import BrandLogo from '@/components/BrandLogo.vue'
import { useAuthStore } from '@/stores/authStore'
import { useToastStore } from '@/stores/toastStore'
import { MIN_PASSWORD_LENGTH, newPasswordProblem } from '@/lib/passwordReset'

// Ziel des Links aus der Mail „Passwort zurücksetzen“. Der Supabase-Client hat
// die Wiederherstellungssitzung beim Start aus dem Anker gelesen; steht hier
// keine Sitzung, war der Link abgelaufen, schon benutzt oder kaputt.
const authStore = useAuthStore()
const toastStore = useToastStore()
const router = useRouter()

const password = ref('')
const repeat = ref('')
const errorMessage = ref('')
const isLoading = ref(false)

const handleSubmit = async () => {
  const problem = newPasswordProblem(password.value, repeat.value)
  if (problem) {
    errorMessage.value = problem
    return
  }
  errorMessage.value = ''
  isLoading.value = true
  const result = await authStore.updatePassword(password.value)
  isLoading.value = false
  if (!result.success) {
    errorMessage.value = result.error || 'Passwort konnte nicht gesetzt werden'
    return
  }
  toastStore.showToast('Neues Passwort gespeichert', 'success', 3000)
  await router.replace('/')
}
</script>

<template>
  <div class="auth-container">
    <div class="auth-wrapper">
      <div class="auth-card">
        <div class="card-body">
          <BrandLogo size="lg" class="auth-brand" />
          <h1 class="auth-title">Neues Passwort</h1>

          <template v-if="authStore.user">
            <p class="auth-subtitle">Angemeldet als {{ authStore.user.email }}.</p>

            <div v-if="errorMessage" class="alert alert-danger" role="alert">
              {{ errorMessage }}
            </div>

            <form @submit.prevent="handleSubmit" class="auth-form">
              <div class="form-group">
                <label class="form-label">Neues Passwort</label>
                <input
                  type="password"
                  v-model="password"
                  class="form-control"
                  autocomplete="new-password"
                  :minlength="MIN_PASSWORD_LENGTH"
                  required
                  :disabled="isLoading"
                />
              </div>
              <div class="form-group">
                <label class="form-label">Noch einmal</label>
                <input
                  type="password"
                  v-model="repeat"
                  class="form-control"
                  autocomplete="new-password"
                  required
                  :disabled="isLoading"
                />
              </div>
              <button type="submit" class="btn btn-primary w-100" :disabled="isLoading">
                <span v-if="isLoading">Lädt...</span>
                <span v-else>Passwort speichern</span>
              </button>
            </form>
          </template>

          <template v-else>
            <div class="alert alert-danger" role="alert">
              Dieser Link gilt nicht mehr: abgelaufen, schon benutzt oder unvollständig.
            </div>
            <div class="auth-footer">
              <p>
                <router-link to="/login" class="auth-link">
                  Zum Login, dort einen neuen Link anfordern
                </router-link>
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
</style>
