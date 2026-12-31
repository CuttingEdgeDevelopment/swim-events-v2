import { defineConfig, envField } from 'astro/config'
import { loadEnv } from 'vite'
import { fileURLToPath } from 'url'
import compress from 'astro-compress'
import icon from 'astro-icon'
import sitemap from '@astrojs/sitemap'
import tailwindcss from '@tailwindcss/vite'
import cspInlineHashes from './src/integrations/csp-inline-hashes'
import serviceWorker from './src/integrations/service-worker'
import { eventPath } from './src/lib/event-path'
import { loadBuildEvents } from './src/lib/events-source'
import preact from '@astrojs/preact'

// Pages kept out of search results: they carry a noindex tag (embed.astro, and the noindex prop of
// DefaultLayout), and robots.txt must not block them, or search engines never see the tag
const NOT_IN_SITEMAP = ['/embed', '/account', '/submit', '/404', '/offline']

// The sitemap lists each event page by its full address, /events/<id>/<name>, not the short /events/<id>/ the
// build writes (the page's canonical link names the full one, and the two must agree). The names come from the
// events once per build.
let eventPaths
const eventPathOf = async (pathname) => {
  eventPaths ??= loadBuildEvents().then(
    ({ events }) => new Map(events.map((event) => [String(event.id), eventPath(event)])),
  )
  const id = /^\/events\/(\d+)\/$/.exec(pathname)?.[1]
  return id ? (await eventPaths).get(id) : undefined
}

// Supabase API (events, sign-in, submissions), from .env locally and the Netlify settings on deploy
const { PUBLIC_SUPABASE_URL } = loadEnv(process.env.NODE_ENV ?? 'production', process.cwd(), '')
const SUPABASE_ORIGIN = PUBLIC_SUPABASE_URL ? new URL(PUBLIC_SUPABASE_URL).origin : ''

// Content Security Policy: which sources pages may load scripts, styles, data and frames from.
// Astro puts it in a <meta> tag on every page, with hashes for its bundled scripts; cspInlineHashes()
// adds the is:inline ones.
// A new outside service (a newsletter form, another analytics tool) must be added here, or the
// browser blocks it. frame-ancestors can't go in a <meta> tag: it is set in netlify.toml.
// Netlify's preview toolbar (the Drawer) is a frame from app.netlify.com. It is allowed on deploy
// previews only: Netlify sets CONTEXT during the build, and the live site never shows the toolbar.
const NETLIFY_DRAWER = process.env.CONTEXT === 'deploy-preview' ? ' https://app.netlify.com' : ''

const csp = {
  directives: [
    "default-src 'self'",
    `connect-src 'self' ${SUPABASE_ORIGIN} https://queue.simpleanalyticscdn.com`,
    "img-src 'self' data: https://queue.simpleanalyticscdn.com",
    "font-src 'self'",
    // Cloudflare Turnstile, the sign-in check
    `frame-src https://challenges.cloudflare.com${NETLIFY_DRAWER}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ],
  scriptDirective: {
    resources: ["'self'", 'https://scripts.simpleanalyticscdn.com', 'https://challenges.cloudflare.com'],
  },
  // The add-to-calendar button sets inline styles, which hashes can't cover
  styleDirective: {
    resources: ["'self'", "'unsafe-inline'"],
  },
}

const viteConfig = {
  css: {
    preprocessorOptions: {
      scss: {
        loadPaths: [fileURLToPath(new URL('./src/assets', import.meta.url))],
        logger: {
          warn: () => {},
        },
      },
    },
  },
  plugins: [tailwindcss()],
  resolve: {
    alias: {
      '@components': fileURLToPath(new URL('./src/components', import.meta.url)),
      '@layouts': fileURLToPath(new URL('./src/layouts', import.meta.url)),
      '@assets': fileURLToPath(new URL('./src/assets', import.meta.url)),
      '@content': fileURLToPath(new URL('./src/content', import.meta.url)),
      '@pages': fileURLToPath(new URL('./src/pages', import.meta.url)),
      '@public': fileURLToPath(new URL('./public', import.meta.url)),
      '@post-images': fileURLToPath(new URL('./public/posts', import.meta.url)),
      '@project-images': fileURLToPath(new URL('./public/projects', import.meta.url)),
      '@utils': fileURLToPath(new URL('./src/utils', import.meta.url)),
      '@theme-config': fileURLToPath(new URL('./theme.config.ts', import.meta.url)),
    },
  },
}

export default defineConfig({
  compressHTML: true,
  security: { csp },
  site: 'https://swim-events.com',
  integrations: [
    // Before compress(), which minifies what it writes
    // Inline scripts stay as Astro wrote them: minifying them would break their CSP hashes
    compress(),
    // After compress(), so it hashes the inline scripts as they are finally written
    cspInlineHashes(),
    // After both, so /sw.js lists the files as they are published
    serviceWorker(),
    icon(),
    preact(),
    sitemap({
      filter: (page) => !NOT_IN_SITEMAP.some((path) => new URL(page).pathname.startsWith(path)),
      // Only the home page changes (its events, rebuilt every night): give it the build date.
      // The other pages get none, as Google ignores a date that isn't accurate.
      serialize: async (item) => {
        const { pathname } = new URL(item.url)
        if (pathname === '/') return { ...item, lastmod: new Date().toISOString() }
        const path = await eventPathOf(pathname)
        return path ? { ...item, url: new URL(path, item.url).href } : item
      },
    }),
  ],
  vite: viteConfig,
  env: {
    schema: {
      PUBLIC_SUPABASE_URL: envField.string({ context: 'client', access: 'public', url: true }),
      PUBLIC_SUPABASE_KEY: envField.string({ context: 'client', access: 'public' }),
    },
  },
})
