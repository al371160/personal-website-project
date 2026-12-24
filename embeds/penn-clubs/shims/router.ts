import { useSyncExternalStore } from 'react'

// Enough of the Next.js router for the admin tabs. It keeps the address in
// memory, so the site around the iframe never sees a navigation.
const listeners: Record<string, Set<(url: string) => void>> = {}
const subscribers = new Set<() => void>()

const events = {
  on: (name: string, fn: (url: string) => void) => {
    ;(listeners[name] ??= new Set()).add(fn)
  },
  off: (name: string, fn: (url: string) => void) => {
    listeners[name]?.delete(fn)
  },
  emit: (name: string, url: string) => listeners[name]?.forEach((fn) => fn(url)),
}

const parse = (url: string) => {
  const [pathname, search = ''] = url.split('?')
  return { pathname, query: Object.fromEntries(new URLSearchParams(search)) }
}

const go = (url: any, as?: any): Promise<boolean> => {
  const target = String(typeof as === 'string' ? as : typeof url === 'string' ? url : (url?.pathname ?? ''))
  events.emit('routeChangeStart', target)
  router = { ...router, ...parse(target), asPath: target }
  subscribers.forEach((fn) => fn())
  events.emit('routeChangeComplete', target)
  return Promise.resolve(true)
}

let router: any = {
  isReady: true,
  route: '',
  pathname: '/',
  asPath: '/',
  query: {},
  events,
  push: go,
  replace: go,
  prefetch: () => Promise.resolve(),
  back: () => undefined,
  reload: () => undefined,
  beforePopState: () => undefined,
}

const subscribe = (fn: () => void) => {
  subscribers.add(fn)
  return () => {
    subscribers.delete(fn)
  }
}

export const useRouter = () => useSyncExternalStore(subscribe, () => router)
export const usePathname = () => useRouter().pathname
export const useSearchParams = () => new URLSearchParams(useRouter().query)
const Router = { events, push: go, replace: go }
export default Router
