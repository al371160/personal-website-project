import 'react-toastify/dist/ReactToastify.min.css'

import EditPage from 'pages/club/[club]/edit/[[...slug]]'
import { createRoot } from 'react-dom/client'
import { toast } from 'react-toastify'

import { club, options, user } from './data'

const Page = EditPage as any
const params = new URLSearchParams(window.location.search)

// The demo has one page, so links that would leave it say so instead.
const linkNotice = () => toast.info('Links are turned off in this demo.', { toastId: 'links' })
document.addEventListener(
  'click',
  (event) => {
    const link = (event.target as Element).closest?.('a[href]')
    if (!link || link.getAttribute('href')!.startsWith('#')) return
    event.preventDefault()
    event.stopPropagation()
    linkNotice()
  },
  true,
)
window.open = () => {
  linkNotice()
  return null
}

// Images the real server draws, such as the club's QR code, don't exist here.
document.addEventListener(
  'error',
  (event) => {
    if (event.target instanceof HTMLImageElement) event.target.style.visibility = 'hidden'
  },
  true,
)

// Inside another page, scrolling over the demo should keep moving that page. The
// demo only takes the wheel while the site says it is in use (see EmbedFrame.js), and
// gives it back when there is nothing left to scroll.
if (window.parent !== window) {
  let engaged = false
  const canScroll = (from: Element | null, dx: number, dy: number): boolean => {
    for (let el = from; el; el = el.parentElement) {
      const style = getComputedStyle(el)
      if (dy && /auto|scroll/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1) {
        if (dy < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1) return true
      }
      if (dx && Math.abs(dx) > Math.abs(dy) && /auto|scroll/.test(style.overflowX) && el.scrollWidth > el.clientWidth + 1) return true
    }
    return false
  }
  window.addEventListener('message', (event) => {
    if (event.source === window.parent && event.data?.type === 'embed-active') engaged = event.data.active
  })
  document.addEventListener(
    'wheel',
    (event) => {
      if (event.ctrlKey || (engaged && canScroll(event.target as Element, event.deltaX, event.deltaY))) return
      event.preventDefault()
      const unit = event.deltaMode === 1 ? 16 : 1
      window.parent.scrollBy({ top: event.deltaY * unit, behavior: 'instant' as ScrollBehavior })
    },
    { passive: false, capture: true },
  )
}

createRoot(document.getElementById('root')!).render(
  <Page
    {...options}
    clubId={club.code}
    tab={params.get('tab')}
    authenticated
    userInfo={user}
    options={{}}
    permissions={{
      'clubs.manage_club': true,
      [`clubs.manage_club:${club.code}`]: true,
      [`clubs.delete_club:${club.code}`]: true,
    }}
  />,
)

// Tell the site when there is something to look at.
const ready = () => {
  if (!document.querySelector('.admin-canvas .card, .admin-canvas table, .card')) {
    requestAnimationFrame(ready)
    return
  }
  document.fonts.ready.then(() =>
    window.parent.postMessage({ type: 'embed-ready' }, window.location.origin),
  )
}
ready()
