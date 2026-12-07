import { TanStackDevtools } from '@tanstack/react-devtools'
import { HeadContent, Scripts, useRouterState } from '@tanstack/react-router'
import { TanStackRouterDevtoolsPanel } from '@tanstack/react-router-devtools'
import { useEffect } from 'react'
import { Header } from '@/components/layout/Header'
import { Sidebar } from '@/components/layout/Sidebar'
import { SidebarProvider } from '@/components/layout/SidebarContext'
import { CommunityDialogProvider } from '@/features/community/CommunityDialogContext'
import { Player } from '@/features/player/components/Player'
import { PlayerProvider } from '@/features/player/PlayerContext'
import { registerServiceWorker } from '@/features/pwa/register-service-worker'
import { useCountries } from '@/hooks/useCountries'

const THEME_INIT_SCRIPT = `(function(){try{var stored=window.localStorage.getItem('theme');var mode=(stored==='light'||stored==='dark'||stored==='auto')?stored:'auto';var prefersDark=window.matchMedia('(prefers-color-scheme: dark)').matches;var resolved=mode==='auto'?(prefersDark?'dark':'light'):mode;var root=document.documentElement;root.classList.remove('light','dark');root.classList.add(resolved);if(mode==='auto'){root.removeAttribute('data-theme')}else{root.setAttribute('data-theme',mode)}root.style.colorScheme=resolved;}catch(e){}})();`

export function RootDocument({ children }: { children: React.ReactNode }) {
  const countries = useCountries()
  const isGlobeRoute = useRouterState({
    select: (state) => state.location.pathname === '/globe',
  })

  useEffect(() => {
    registerServiceWorker()
  }, [])

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <HeadContent />
      </head>
      <body
        className={`flex min-h-dvh flex-col ${
          isGlobeRoute
            ? 'pb-[calc(var(--player-height)+1rem)] lg:h-dvh lg:overflow-hidden lg:pb-0'
            : 'pb-[calc(var(--player-height)+1.5rem)]'
        }`}
      >
        <CommunityDialogProvider>
          <PlayerProvider>
            <SidebarProvider>
              <Header />
              <div className="flex min-h-0 min-w-0 flex-1">
                <Sidebar countries={countries} />
                <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                  {isGlobeRoute ? (
                    children
                  ) : (
                    <div className="mx-auto w-full max-w-6xl px-3 py-5 sm:px-6 sm:py-6">
                      {children}
                    </div>
                  )}
                </div>
              </div>
              <Player />
            </SidebarProvider>
          </PlayerProvider>
        </CommunityDialogProvider>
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
