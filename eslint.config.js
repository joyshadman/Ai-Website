import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

/*
 * no-raw-colors (spec 0019): class strings must use design tokens (bg-surface, text-text-muted, ...),
 * not Tailwind's raw palette, white/black, or arbitrary hex colors. Checks JSX className and the
 * arguments of cn(), cva(), and clsx(), including arrays, objects, and template literal text.
 */
const RAW_COLOR =
  /(?:^|[\s:])(?:bg|text|border|ring|fill|stroke|from|via|to|divide|outline|shadow|decoration|accent|caret|placeholder)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black)(?:-\d{2,3})?(?:\/\d+)?(?=\s|$)|\[#[0-9a-fA-F]{3,8}\]/g

const CLASS_HELPERS = new Set(['cn', 'cva', 'clsx'])

const noRawColors = {
  meta: {
    type: 'problem',
    docs: { description: 'Use design tokens instead of raw palette colors in class strings (spec 0019)' },
    schema: [],
    messages: { raw: '"{{match}}" is a raw color. Use a design token from src/styles/tokens.css (spec 0019).' },
  },
  create(context) {
    const checkText = (node, text) => {
      for (const m of text.matchAll(RAW_COLOR)) context.report({ node, messageId: 'raw', data: { match: m[0].trim().replace(/^:/, '') } })
    }
    const visit = node => {
      if (!node) return
      switch (node.type) {
        case 'Literal':
          if (typeof node.value === 'string') checkText(node, node.value)
          break
        case 'TemplateLiteral':
          node.quasis.forEach(q => checkText(q, q.value.cooked ?? ''))
          node.expressions.forEach(visit)
          break
        case 'ConditionalExpression':
          visit(node.consequent); visit(node.alternate)
          break
        case 'LogicalExpression':
          visit(node.left); visit(node.right)
          break
        case 'ArrayExpression':
          node.elements.forEach(visit)
          break
        case 'ObjectExpression':
          node.properties.forEach(p => {
            if (p.type !== 'Property') return
            if (p.key.type === 'Literal') visit(p.key)
            visit(p.value)
          })
          break
        case 'JSXExpressionContainer':
          visit(node.expression)
          break
        case 'CallExpression':
          if (node.callee.type === 'Identifier' && CLASS_HELPERS.has(node.callee.name)) node.arguments.forEach(visit)
          break
      }
    }
    return {
      JSXAttribute(node) {
        if (node.name.name === 'className') visit(node.value)
      },
      CallExpression(node) {
        if (node.callee.type === 'Identifier' && CLASS_HELPERS.has(node.callee.name)) node.arguments.forEach(visit)
      },
    }
  },
}

const local = { rules: { 'no-raw-colors': noRawColors } }

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    rules: {
      'no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z_]' }],
    },
  },
  // TypeScript: only the parser and the design token rule for now (spec 0019); a full rule set is its own task.
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { ecmaFeatures: { jsx: true }, sourceType: 'module' },
    },
    linterOptions: { reportUnusedDisableDirectives: 'off' },
    // react-hooks is registered (no rules on) so existing eslint-disable comments naming its rules resolve.
    plugins: { local, 'react-hooks': reactHooks },
    rules: { 'local/no-raw-colors': 'warn' },
  },
  // Build config runs in Node.
  {
    files: ['vite.config.js'],
    languageOptions: { globals: globals.node },
  },
  // New design system code must be clean. Pages move here as features 19 to 26 migrate them.
  {
    files: ['src/components/ui/**/*.{ts,tsx}', 'src/dev/**/*.{ts,tsx}', 'src/styles/**/*.{ts,tsx}'],
    rules: { 'local/no-raw-colors': 'error' },
  },
])
