import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['site/vendor/'] },
  js.configs.recommended,
  { files: ['site/js/**'], languageOptions: { globals: globals.browser } },
  { files: ['scripts/**', 'tests/**'], languageOptions: { globals: globals.node } },
];
