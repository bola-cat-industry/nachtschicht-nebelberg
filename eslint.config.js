// Minimal lint: only catches names that do not exist (a typo or a missing
// import builds fine but crashes the game in the browser).
import globals from 'globals';

export default [
  { ignores: ['dist/', 'node_modules/'] },
  {
    files: ['client/**/*.js'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: globals.browser },
    rules: { 'no-undef': 'error' },
  },
  {
    files: ['server/**/*.js', 'shared/**/*.js', 'scripts/**/*.js', 'tests/**/*.js', '.github/scripts/**/*.mjs', '*.config.js'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: globals.node },
    rules: { 'no-undef': 'error' },
  },
];
