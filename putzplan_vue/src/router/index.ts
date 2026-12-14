import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '../stores/authStore'
import { useHouseholdStore } from '../stores/householdStore'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'home',
      component: () => import('../views/WallView.vue'),
    },
    {
      path: '/history',
      name: 'history',
      component: () => import('../views/VerlaufView.vue'),
    },
    {
      path: '/kasse',
      name: 'kasse',
      component: () => import('../views/KasseView.vue'),
    },
    {
      // Alter Name des Tabs; Lesezeichen und installierte PWAs zeigen noch hin.
      path: '/uebersicht',
      redirect: '/kasse',
    },
    {
      path: '/stats',
      redirect: { name: 'history', query: { tab: 'punkte' } },
    },
    {
      path: '/listen',
      name: 'listen',
      component: () => import('../views/ListsView.vue'),
    },
    {
      path: '/shopping',
      redirect: '/listen',
    },
    {
      path: '/notes',
      name: 'notes',
      component: () => import('../views/NotesView.vue'),
    },
    {
      path: '/login',
      name: 'login',
      component: () => import('../views/LoginView.vue'),
    },
    {
      path: '/register',
      name: 'register',
      component: () => import('../views/RegisterView.vue'),
    },
    {
      // Ziel der Mail „Passwort zurücksetzen“ (lib/passwordReset.ts); wie
      // `gast/` eine echte Datei im Build.
      path: '/passwort-neu',
      name: 'password-new',
      component: () => import('../views/PasswordNewView.vue'),
    },
    {
      // Gastansicht (CONTEXT.md § Gast). Das Geheimnis steht im Anker
      // (`/gast/#…`, siehe lib/guestLink.ts); `gast/index.html` liegt als
      // echte Datei im Build, damit Pages den Pfad ohne SPA-Rückfall ausliefert.
      path: '/gast',
      name: 'guest',
      component: () => import('../views/GuestView.vue'),
    },
    {
      path: '/household-setup',
      name: 'household-setup',
      component: () => import('../views/HouseholdSetupView.vue'),
    },
  ],
})

// Route Guards - Damit User nur auf Seiten kommen die Sinn machen
router.beforeEach((to) => {
  const authStore = useAuthStore()
  const householdStore = useHouseholdStore()

  // 0. Gäste (Anonymanmeldung) sind keine Mitglieder: nur die Gastansicht,
  //    nie Login, Einrichtung oder eine Haushaltsseite. Die Gastansicht selbst
  //    steht jedem offen — sie meldet anonym an oder weist Mitglieder hin.
  if (authStore.isGuest) {
    return to.name === 'guest' ? true : { name: 'guest' }
  }
  if (to.name === 'guest') return true

  // Neues Passwort: ohne Sitzung zeigt die Seite selbst, dass der Link nicht
  // mehr gilt; mit Sitzung braucht sie keinen Haushalt.
  if (to.name === 'password-new') return true

  // 1. Wenn nicht eingeloggt → zu /login
  if (!authStore.user && to.name !== 'login' && to.name !== 'register') {
    return '/login'
  }

  // 2. Wenn eingeloggt und auf /login → zu /home
  if (authStore.user && to.name === 'login') {
    return '/'
  }

  // 3. Wenn eingeloggt ABER kein Household → zu /household-setup
  // Außer User ist schon auf household-setup (sonst infinite loop)
  if (authStore.user && !householdStore.currentHousehold && to.name !== 'household-setup') {
    return '/household-setup'
  }

  // 4. Wenn Household vorhanden und User will zu /household-setup → zu /home
  if (authStore.user && householdStore.currentHousehold && to.name === 'household-setup') {
    return '/'
  }
})

export default router
