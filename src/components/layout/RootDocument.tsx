import { TanStackDevtools } from '@tanstack/react-devtools'
import { HeadContent, Scripts } from '@tanstack/react-router'
import { TanStackRouterDevtoolsPanel } from '@tanstack/react-router-devtools'
import { useEffect } from 'react'
import Header from '@/components/layout/Header'
import { Sidebar } from '@/components/layout/Sidebar'
import { SidebarProvider } from '@/components/layout/SidebarContext'
import { Player } from '@/features/player/components/Player'
import { PlayerProvider } from '@/features/player/context/PlayerContext'
import { registerServiceWorker } from '@/features/pwa/registerServiceWorker'
import { useCountries } from '@/features/stations/useCountries'

const THEME_INIT_SCRIPT = `(function(){try{var stored=window.localStorage.getItem('theme');var mode=(stored==='light'||stored==='dark'||stored==='auto')?stored:'auto';var prefersDark=window.matchMedia('(prefers-color-scheme: dark)').matches;var resolved=mode==='auto'?(prefersDark?'dark':'light'):mode;var root=document.documentElement;root.classList.remove('light','dark');root.classList.add(resolved);if(mode==='auto'){root.removeAttribute('data-theme')}else{root.setAttribute('data-theme',mode)}root.style.colorScheme=resolved;}catch(e){}})();`

export function RootDocument({ children }: { children: React.ReactNode }) {
  const countries = useCountries()

  useEffect(() => {
    registerServiceWorker()
  }, [])

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <HeadContent />
      </head>
      <body className="flex min-h-screen flex-col pb-28 sm:pb-32">
        <PlayerProvider>
          <SidebarProvider>
            <Header />
            <div className="flex min-w-0 flex-1">
              <Sidebar countries={countries} />
              <div className="min-w-0 flex-1">
                <div className="mx-auto w-full max-w-6xl px-3 py-5 sm:px-6 sm:py-6">{children}</div>
              </div>
            </div>
            <Player />
          </SidebarProvider>
        </PlayerProvider>
        {import.meta.env.DEV && (
          <TanStackDevtools
            config={{
              position: 'bottom-right',
            }}
            plugins={[
              {
                name: 'Tanstack Router',
                render: <TanStackRouterDevtoolsPanel />,
              },
            ]}
          />
        )}
        <Scripts />
      </body>
    </html>
  )
}
