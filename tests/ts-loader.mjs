import { existsSync, statSync } from 'node:fs'
import { createRequire, registerHooks } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const projectRequire = createRequire(resolve(projectRoot, 'package.json'))
const nuxtPkgUrl = pathToFileURL(projectRequire.resolve('nuxt/package.json')).href

function tryResolveFile(basePath) {
  const candidates = [
    basePath,
    `${basePath}.ts`,
    `${basePath}.mts`,
    `${basePath}.js`,
    `${basePath}.mjs`,
    resolve(basePath, 'index.ts'),
    resolve(basePath, 'index.js'),
  ]

  for (const candidate of candidates) {
    if (existsSync(candidate) && statSync(candidate).isFile()) {
      return pathToFileURL(candidate).href
    }
  }
  return null
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('#shared/')) {
      const target = resolve(projectRoot, 'shared', specifier.slice('#shared/'.length))
      const resolvedUrl = tryResolveFile(target)
      if (resolvedUrl) {
        return { url: resolvedUrl, shortCircuit: true }
      }
    }

    if (specifier === 'h3') {
      return nextResolve(specifier, { ...context, parentURL: nuxtPkgUrl })
    }

    if (
      (specifier.startsWith('./') || specifier.startsWith('../'))
      && context.parentURL?.startsWith('file:')
    ) {
      const parentPath = fileURLToPath(context.parentURL)
      if (parentPath.startsWith(projectRoot) && !parentPath.includes('node_modules')) {
        const target = resolve(dirname(parentPath), specifier)
        const resolvedUrl = tryResolveFile(target)
        if (resolvedUrl) {
          return { url: resolvedUrl, shortCircuit: true }
        }
      }
    }

    return nextResolve(specifier, context)
  },
})
