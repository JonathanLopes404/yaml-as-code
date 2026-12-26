import babel from '@babel/eslint-parser'
import stylistic from '@stylistic/eslint-plugin'
import switchCase from 'eslint-plugin-switch-case'

// Biome lints and formats. ESLint only adds the line-break rules it lacks.
export default [
  { ignores: ['**/node_modules/**', '**/dist/**'] },
  {
    files: ['**/*.ts'],
    languageOptions: {
      // typescript-eslint does not run on TypeScript 7, and these rules only
      // need the code to be parsed.
      parser: babel,
      parserOptions: {
        requireConfigFile: false,
        babelOptions: {
          babelrc: false,
          configFile: false,
          parserOpts: { plugins: ['typescript'] },
        },
      },
    },
    plugins: { '@stylistic': stylistic, 'switch-case': switchCase },
    rules: {
      '@stylistic/padding-line-between-statements': [
        'error',
        { blankLine: 'always', prev: 'multiline-const', next: '*' },
        { blankLine: 'always', prev: 'multiline-let', next: '*' },
        { blankLine: 'always', prev: 'multiline-expression', next: '*' },
        { blankLine: 'always', prev: 'block-like', next: '*' },
        {
          blankLine: 'always',
          prev: ['if', 'while', 'for', 'do', 'switch', 'try'],
          next: '*',
        },
        {
          blankLine: 'always',
          prev: '*',
          next: ['if', 'while', 'for', 'do', 'switch', 'try'],
        },
        { blankLine: 'always', prev: '*', next: 'return' },
      ],
      // Blank line between class members, except between one-line properties.
      '@stylistic/lines-between-class-members': [
        'error',
        {
          enforce: [
            { blankLine: 'always', prev: 'method', next: '*' },
            { blankLine: 'always', prev: '*', next: 'method' },
            { blankLine: 'always', prev: 'field', next: '*' },
          ],
        },
        { exceptAfterOverload: true, exceptAfterSingleLine: true },
      ],
      'switch-case/newline-between-switch-case': 'error',
    },
  },
]
