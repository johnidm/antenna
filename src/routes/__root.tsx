import { createRootRoute } from '@tanstack/react-router'
import { RootDocument } from '@/components/layout/RootDocument'
import { NotFound } from '@/components/ui/NotFound'
import { DEFAULT_META } from '@/config/meta'

import appCss from '@/styles.css?url'

export const Route = createRootRoute({
  head: () => ({
    meta: DEFAULT_META,
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', type: 'image/svg+xml', href: '/logo/favicon.svg' },
      { rel: 'icon', type: 'image/png', sizes: '96x96', href: '/logo/favicon-96x96.png' },
      { rel: 'apple-touch-icon', sizes: '180x180', href: '/logo/apple-touch-icon.png' },
      { rel: 'manifest', href: '/site.webmanifest' },
    ],
  }),
  shellComponent: RootDocument,
  notFoundComponent: NotFound,
})
