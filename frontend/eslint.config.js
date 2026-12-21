export default [
  { ignores: ['dist/**'] },
  {
    files: ['**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 'latest',
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { AbortController: 'readonly', URL: 'readonly', URLSearchParams: 'readonly',
        fetch: 'readonly', document: 'readonly', window: 'readonly' },
    },
    rules: { 'no-undef': 'error', 'no-unreachable': 'error', 'no-dupe-keys': 'error',
      'no-fallthrough': 'error', 'no-unused-vars': ['error', {varsIgnorePattern: '^[A-Z]'}],
      eqeqeq: 'error' },
  },
];
