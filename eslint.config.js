import {defineConfig} from 'eslint/config';

export default defineConfig([
  {ignores:['**/dist/**','**/.local/**','**/.worker-build/**','**/.wrangler/**','.pages-preview/**','test-results/**','playwright-report/**']},
  {
    files:['**/*.{js,jsx,mjs}'],
    languageOptions:{ecmaVersion:'latest',sourceType:'module',parserOptions:{ecmaFeatures:{jsx:true}}},
    rules:{
      'no-dupe-args':'error','no-dupe-keys':'error','no-duplicate-case':'error',
      'no-fallthrough':'error','no-unreachable':'error','use-isnan':'error'
    }
  }
]);
