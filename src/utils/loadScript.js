const scriptPromises = new Map()

/**
 * Load an external browser script once and share the resulting promise.
 */
export function loadExternalScript(src) {
  if (scriptPromises.has(src)) {
    return scriptPromises.get(src)
  }

  const existing = document.querySelector(`script[src="${src}"]`)
  if (existing && existing.dataset.loaded === 'true') {
    const resolved = Promise.resolve()
    scriptPromises.set(src, resolved)
    return resolved
  }

  const promise = new Promise((resolve, reject) => {
    const script = existing || document.createElement('script')
    script.src = src
    script.async = true

    const onLoad = () => {
      script.dataset.loaded = 'true'
      cleanup()
      resolve()
    }

    const onError = () => {
      cleanup()
      scriptPromises.delete(src)
      reject(new Error(`Failed to load script: ${src}`))
    }

    const cleanup = () => {
      script.removeEventListener('load', onLoad)
      script.removeEventListener('error', onError)
    }

    script.addEventListener('load', onLoad)
    script.addEventListener('error', onError)

    if (!existing) {
      document.head.appendChild(script)
    }
  })

  scriptPromises.set(src, promise)
  return promise
}
