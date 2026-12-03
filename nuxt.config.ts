import tailwindcss from "@tailwindcss/vite"; 

export default defineNuxtConfig({
  // SSR en la parte pública (SEO y primera carga rápida).
  // El área de socios es una SPA: ver routeRules '/socios/**'.
  ssr: true,
  
  hooks: {
    // Desactivar completamente el prerender para evitar out of memory en build
    'prerender:routes'({ routes }) {
      routes.clear()
    }
  },
  // Rutas antiguas → nuevas (enlaces guardados)
  routeRules: {
    // Área privada: solo cliente (sesión, formularios, tablas)
    '/socios/**': { ssr: false },
    '/login': { redirect: '/socios/login' },
    '/register': { redirect: '/socios/signup' },
    '/admin': { redirect: '/socios/tesoreria' },
    '/protected': { redirect: '/socios' },
  },

  app: {
    head: {
      htmlAttrs: { lang: 'es' },
      title: 'Asociación Tyto Alba',
      titleTemplate: '%s - Tyto Alba',
    }
  },

  runtimeConfig: {
    // Correo vía Resend (ver server/utils/correo.ts). Variables NUXT_CORREO_*
    correo: {
      resendApiKey: '',
      destino: '',
      remitente: '',
    },
  },

  // <altcha-widget> es un web component, no un componente Vue
  vue: {
    compilerOptions: {
      isCustomElement: tag => tag === 'altcha-widget',
    },
  },

  site: {
    url: 'https://www.tytoalba.org',
    name: 'Asociación Tyto Alba',
    description: 'Asociación cultural y deportiva: rocódromo, salas de ensayo, música y actividades para socios.',
    defaultLocale: 'es',
  },

  robots: {
    // El área de socios y las páginas de error no se indexan
    disallow: ['/socios', '/forbidden'],
    allow: ['/socios/landing', '/socios/solicitud'],
  },

  sitemap: {
    // Ojo: 'include' en sitemap es un FILTRO (deja solo lo que coincide), no añade URLs
    exclude: ['/socios', '/socios/**', '/forbidden', '/login', '/register', '/admin', '/protected'],
    sources: ['/api/__sitemap__/posts'],
  },

  schemaOrg: {
    identity: {
      type: 'Organization',
      name: 'Asociación Tyto Alba',
      url: 'https://www.tytoalba.org',
      logo: '/images/logo-f1.png',
    },
  },

  image: {
    quality: 75,
    format: ['webp'],
  },
  modules: [
    'nuxt-auth-utils',
    "@pinia/nuxt",
    "pinia-plugin-persistedstate/nuxt",
    "@nuxtjs/color-mode",
    "@vee-validate/nuxt",
    "@nuxtjs/fontaine",
    "nuxt-vitalizer",
    "nuxt-security",
    "@nuxt/eslint",
    "@vueuse/nuxt",
    "shadcn-nuxt",
    // Imágenes optimizadas (ipx) solo desde public/. Las subidas (/uploads/*) NO pasan
    // por ipx: comparten carpeta con los justificantes y se sirven con control de acceso.
    "@nuxt/image",
    "@nuxt/fonts",
    // SEO: módulos sueltos en vez de @nuxtjs/seo (evita og-image/link-checker y
    // las versiones que exigen Nuxt >= 4.6)
    "nuxt-site-config",
    "@nuxtjs/robots",
    "@nuxtjs/sitemap",
    "nuxt-schema-org",
    "nuxt-seo-utils",
    "@nuxt/icon",
    "nuxt-svgo",
    '@nuxt/content',
  ],

  // Configuración de Nuxt Content - usar pglite (pure JS) en lugar de better-sqlite3
  content: {
    database: {
      type: 'pglite',
      url: './content.db'
    }
  },

  // Configuración de color-mode para themes light/dark
  colorMode: {
    preference: 'system',
    fallback: 'light',
    hid: 'nuxt-color-mode-script',
    globalName: '__NUXT_COLOR_MODE__',
    componentName: 'ColorScheme',
    classPrefix: '',
    classSuffix: '',
    storage: 'localStorage',
    storageKey: 'nuxt-color-mode'
  },

  fonts: {
    providers: {
      fontsource: false, // Desactiva Fontsource
      google: false      // Desactiva Google Fonts
    }
  },

  shadcn: {
    prefix: '',
    componentDir: '@/components/ui'
  },

  css: [
    "~/assets/css/tailwind.css",
    '@fontsource/inter/400.css',
    '@fontsource/inter/600.css',
  ],

  compatibilityDate: "2025-11-03",

  vite: {
     plugins: [tailwindcss()],
     build: {
       sourcemap: false, // Desactivar sourcemaps para evitar warnings de Tailwind
     },
  },
  
  devtools: { enabled: true },
  
  icon: {
    componentName: 'Icon',
    provider: 'server',
  },
  

  // 1. Desactivar CSP en desarrollo
  security: {
    headers: {
      crossOriginEmbedderPolicy: false,
      contentSecurityPolicy: false,        // ← desactiva CSP completo
    },
  },

  nitro: {
    externals: {
      external: ['@prisma/client', '.prisma/client']
    },
  }, 
})
