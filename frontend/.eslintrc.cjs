// Configuration ESLint de base (web frontend)
// Remarque : installer @typescript-eslint/parser et @typescript-eslint/eslint-plugin
// si vous souhaitez activer l'analyse TypeScript complete via ESLint.
module.exports = {
  root: true,
  env: {
    browser: true,
    es2022: true,
    node: true,
  },
  extends: ['eslint:recommended'],
  ignorePatterns: ['dist', '.test-dist', 'node_modules'],
  rules: {
    'no-console': ['warn', { allow: ['warn', 'error'] }],
    'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
  },
};
