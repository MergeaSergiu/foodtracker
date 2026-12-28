const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([expoConfig, { ignores: ['dist/*', '.expo/*', 'supabase/*'] },
  // Regula nu urmărește reexporturile din expo-notifications; TypeScript verifică deja numele importate.
  { rules: { 'import/namespace': 'off' } }]);
