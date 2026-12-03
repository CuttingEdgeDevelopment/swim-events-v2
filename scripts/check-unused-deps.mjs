// Fails when package.json lists a dependency that no source or config file references.
// Usage: npm run test:deps [projectDir]
// Adapted from the Accessible Astro Starter (packages/qa/scripts/check-unused-deps.mjs, MIT, see LICENSE.accessible-astro-starter).
import { readdir, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

// Used without ever being named in a file. Keep this list as short as possible.
const ALLOWLIST = new Map([
  ['astro', 'CLI behind every npm script'],
  ['sass', 'compiles .scss imports implicitly'],
  ['prettier', 'formatter CLI'],
  ['eslint', 'linter CLI, configured in eslint.config.js'],
  ['circle-flags', 'flag files read from node_modules by scripts/flags.mjs'],
  ['@astrojs/check', 'run by `astro check` in CI'],
  ['typescript', 'peer of @astrojs/check and the ESLint parser, configured in tsconfig.json'],
  ['@astrojs/partytown', 'kept for when a third-party script needs it'],
  ['@eslint/eslintrc', 'peer of the ESLint plugins'],
  ['astro-eslint-parser', 'loaded by eslint-plugin-astro'],
  ['eslint-plugin-jsx-a11y-x', 'loaded by the flat/jsx-a11y-strict config of eslint-plugin-astro'],
])

const IGNORED_DIRS = new Set(['node_modules', 'dist', '.astro', '.git', 'supabase'])
const IGNORED_FILES = new Set(['package.json', 'package-lock.json', 'deno.lock'])
const SCANNED_EXTENSIONS = /\.(astro|[cm]?[jt]s|mdx?|s?css|json|ya?ml)$|^\.[a-z]+rc$/

const projectDir = resolve(process.argv[2] ?? '.')

async function readSources() {
  const entries = await readdir(projectDir, { withFileTypes: true, recursive: true })
  const files = entries.filter((entry) => {
    if (!entry.isFile() || IGNORED_FILES.has(entry.name) || !SCANNED_EXTENSIONS.test(entry.name)) return false
    const relativeDir = entry.parentPath.slice(projectDir.length + 1)
    return !relativeDir.split(/[\\/]/).some((part) => IGNORED_DIRS.has(part))
  })

  return (await Promise.all(files.map((entry) => readFile(join(entry.parentPath, entry.name), 'utf8')))).join('\n')
}

function isReferenced(name, sources) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`['"\`]${escaped}(/[^'"\`]*)?['"\`]`).test(sources)
}

function isUsed(name, sources) {
  if (ALLOWLIST.has(name)) return true
  // @types/foo is used when foo is (@types/scope__pkg maps to @scope/pkg).
  if (name.startsWith('@types/')) {
    const typed = name.slice('@types/'.length)
    return isUsed(typed.includes('__') ? `@${typed.replace('__', '/')}` : typed, sources)
  }
  // @iconify-json/<set> is used through icon names like "lucide:github".
  if (name.startsWith('@iconify-json/')) return new RegExp(`['"]${name.slice('@iconify-json/'.length)}:`).test(sources)
  return isReferenced(name, sources)
}

const packageJson = JSON.parse(await readFile(join(projectDir, 'package.json'), 'utf8'))
const dependencies = Object.keys({ ...packageJson.dependencies, ...packageJson.devDependencies })
const sources = await readSources()
const unused = dependencies.filter((name) => !isUsed(name, sources))

if (unused.length > 0) {
  console.error(`✖ Unused dependencies in ${projectDir}/package.json:\n${unused.map((name) => `  - ${name}`).join('\n')}`)
  process.exitCode = 1
} else {
  console.log(`✔ All ${dependencies.length} dependencies are referenced`)
}
