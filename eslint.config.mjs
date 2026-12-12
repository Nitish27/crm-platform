import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import hooks from 'eslint-plugin-react-hooks';
import refresh from 'eslint-plugin-react-refresh';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

export default [
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      '**/generated/**',
      '**/coverage/**',
      '**/.turbo/**',
      '**/playwright-report/**',
      '**/test-results/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{js,mjs,cjs,ts,tsx}'],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    files: ['apps/web/**/*.{js,ts,tsx}', 'packages/ui/src/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': hooks, 'react-refresh': refresh },
    rules: {
      ...hooks.configs.recommended.rules,
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true },
      ],
    },
  },
  {
    files: ['apps/web/src/**/*.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'JSXOpeningElement[name.name=/^(select|textarea|table|thead|tbody|tr|th|td)$/]',
          message:
            'Use the shared fields and tables from @crm/ui. Add a missing one there first.',
        },
        {
          selector:
            'JSXOpeningElement[name.name=/^(input|Input|TextField|AuthField)$/] > JSXAttribute[name.name="type"][value.value=/^(checkbox|date|datetime-local)$/]',
          message: 'Use CheckboxField, Checkbox or DateField from @crm/ui.',
        },
      ],
    },
  },
  {
    files: ['apps/api/**/*.spec.ts'],
    languageOptions: { globals: globals.jest },
  },
  prettier,
];
