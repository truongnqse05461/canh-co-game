import js from '@eslint/js';
import globals from 'globals';

// Quy ước đầy đủ: docs/code-convention.md
export default [
  { ignores: ['dist/', 'public/'] },
  js.configs.recommended,
  {
    // __g: cửa vào game cho các script thử, xem exposeForTools trong src/main.js
    languageOptions: { globals: { ...globals.browser, ...globals.node, __g: 'readonly' } },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      'one-var': ['error', 'never'],
      camelcase: ['error', { properties: 'always' }],
      'id-length': [
        'error',
        { min: 2, properties: 'never', exceptions: ['i', 'j', 'k', 'x', 'y', 'z', 't', '_', '$'] },
      ],
      'max-lines': ['error', { max: 400, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 80, skipBlankLines: true, skipComments: true }],
      'no-sequences': 'error',
      'no-unused-expressions': 'error',
      'no-var': 'error',
      'prefer-const': 'error',
      eqeqeq: 'error',
    },
  },
];
