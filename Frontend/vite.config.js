import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import tailwindcss from '@tailwindcss/vite'

function criticalResourcePreload() {
  return {
    name: 'critical-resource-preload',
    enforce: 'post',
    generateBundle(_, bundle) {
      const html = bundle['index.html']
      const homePageChunk = Object.values(bundle).find((asset) =>
        asset.type === 'chunk' &&
        asset.facadeModuleId?.replaceAll('\\', '/').endsWith('/src/pages/HomePage.jsx')
      )
      const fontPatterns = [
        /(?:^|\/)dm-sans-latin-wght-normal-[^/]+\.woff2$/,
        /(?:^|\/)lora-latin-wght-normal-[^/]+\.woff2$/,
      ]
      const fontPaths = fontPatterns.map((pattern) => Object.keys(bundle).find((fileName) => pattern.test(fileName)))
      if (fontPaths.some((fontPath) => !fontPath) || !homePageChunk || !html || html.type !== 'asset') {
        throw new Error('Production DM Sans/Lora font assets, homepage chunk, or HTML entry are missing.')
      }
      const homePageModules = new Set([homePageChunk.fileName])
      const collectStaticImports = (chunk) => {
        for (const fileName of chunk.imports) {
          const dependency = bundle[fileName]
          if (dependency?.type !== 'chunk' || homePageModules.has(fileName)) continue
          homePageModules.add(fileName)
          collectStaticImports(dependency)
        }
      }
      collectStaticImports(homePageChunk)
      const preloadLinks = fontPaths
        .map((fontPath) => `<link rel="preload" href="/${fontPath}" as="font" type="font/woff2" crossorigin />`)
        .join('')
      const homePagePreload = `<script>(()=>{if(location.pathname!=='/'&&location.pathname!=='/home')return;for(const src of ${JSON.stringify([...homePageModules])}){const l=document.createElement('link');l.rel='modulepreload';l.href='/'+src;document.head.append(l)}})()</script>`
      const stylesheetLink = /<link\b(?=[^>]*\brel=["']stylesheet["'])[^>]*>/i
      html.source = String(html.source)
        .replace(stylesheetLink, `${homePagePreload}$&`)
        .replace('</head>', `${preloadLinks}</head>`)
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), '')
  const backendTarget = env.VITE_BACKEND_URL || 'http://127.0.0.1:5000'

  try {
    const target = new URL(backendTarget)
    if (!['http:', 'https:'].includes(target.protocol)) {
      throw new Error()
    }
  } catch {
    throw new Error('VITE_BACKEND_URL must be a valid HTTP or HTTPS URL.')
  }

  return {
    plugins: [react(), tailwindcss(), criticalResourcePreload()],
    build: {
      sourcemap: false,
    },
    server: {
      proxy: {
        '/api': {
          target: backendTarget,
          changeOrigin: true,
        },
      },
    },
  }
})
