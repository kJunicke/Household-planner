import { defineConfigWithVueTs, vueTsConfigs } from '@vue/eslint-config-typescript'
import pluginVue from 'eslint-plugin-vue'
import skipFormatting from '@vue/eslint-config-prettier/skip-formatting'

/**
 * ESLint Flat Config für Vue 3 + TypeScript.
 *
 * Formatierung prüft Prettier (`npm run format:check`), deshalb schaltet
 * `skipFormatting` die Stilregeln ab.
 */
export default [
  { ignores: ['**/dist/**', '**/dist-ssr/**', '**/coverage/**'] },

  ...defineConfigWithVueTs(
    pluginVue.configs['flat/essential'],
    vueTsConfigs.recommended,
    skipFormatting,
  ),

  {
    rules: {
      'vue/multi-word-component-names': 'off',
    },
  },
]
