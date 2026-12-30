import neostandard from 'neostandard'
import noSecrets from 'eslint-plugin-no-secrets'
import prettierRecommended from 'eslint-plugin-prettier/recommended'

export default [
  {
    ignores: [
      ...neostandard.resolveIgnoresFromGitignore(),
      'allure-results/',
      'allure-report/',
      'docker/'
    ]
  },
  ...neostandard({ env: ['node'], noJsx: true, noStyle: true }),
  prettierRecommended,
  {
    plugins: { 'no-secrets': noSecrets },
    rules: {
      'no-console': 'error',
      'no-secrets/no-secrets': ['error', { tolerance: 4.5 }]
    }
  }
]
