// An in-memory API. Edits last until the page is reloaded and nothing leaves the browser.
import { applicationReply } from './applications'
import { club, collections } from '../data'

const KEYS: Record<string, string> = { members: 'username', membershiprequests: 'username' }

const reply = (data: any, status = 200) =>
  new Response(status === 204 ? null : JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

const readBody = (body: any): any => {
  if (body instanceof FormData) return Object.fromEntries(body.entries())
  try {
    return JSON.parse(body)
  } catch {
    return {}
  }
}

const analytics = () => {
  const days = (scale: number) =>
    Array.from({ length: 14 }, (_, i) => ({
      group: new Date(Date.now() - i * 86400000).toISOString(),
      count: Math.round(scale * (3 + 2 * Math.sin(i))),
    }))
  return { visits: days(6), favorites: days(2), subscriptions: days(1), max: 30 }
}

export default async function fetch(url: string, init: any = {}): Promise<Response> {
  const method = (init.method || 'GET').toUpperCase()
  const [pathname] = String(url).replace(/^.*?\/api\//, '/').split('?')
  const parts = pathname.split('/').filter(Boolean)
  const body = init.body ? readBody(init.body) : {}
  await new Promise((resolve) => setTimeout(resolve, method === 'GET' ? 60 : 250))

  if (pathname.startsWith('/settings/queue')) {
    return reply({ reapproval_queue_open: true, new_approval_queue_open: true, updated_at: '', updated_by: '', new_approval_date_of_next_flip: null, reapproval_date_of_next_flip: null })
  }
  if (pathname.startsWith('/google/sheets')) {
    return reply({ detail: 'Exporting to Google Sheets is turned off in this demo.' }, 400)
  }
  if (parts[0] !== 'clubs' || parts.length < 2 || parts[1] === 'directory') {
    return reply(method === 'GET' ? [] : { success: true })
  }

  const [, , resource, id, action, childId] = parts
  if (!resource) {
    if (method !== 'GET') Object.assign(club, body)
    return reply(club)
  }
  if (resource === 'analytics') return reply(analytics())
  if (resource === 'analytics_pie_charts') {
    return reply({ content: [2027, 2028, 2029, 2030].map((year, i) => ({ person__profile__graduation_year: year, person__profile__school__name: ['College', 'Engineering', 'Wharton', 'Nursing'][i], count: [18, 31, 42, 12][i] })) })
  }
  if (resource === 'upload' || resource === 'upload_file') {
    return reply({ detail: 'Uploaded.', url: body.file instanceof File ? URL.createObjectURL(body.file) : club.image_url })
  }
  if (resource === 'invite') {
    const known = new Set([...collections.members, ...collections.invites].map((item) => item.email))
    const emails = String(body.emails || '').split(/[\s,]+/).filter(Boolean)
    const added = emails.filter((email) => !known.has(email))
    added.forEach((email, i) =>
      collections.invites.unshift({ id: Date.now() + i, email, title: body.title || 'Member', role: body.role ?? 20, updated_at: new Date().toISOString() }),
    )
    return reply({ success: true, sent: added.length, skipped: emails.length - added.length })
  }

  if (resource === 'applications') {
    const [data, status] = applicationReply(method, id, action, childId, body)
    return reply(data, status)
  }

  const list = (collections[resource] ??= [])
  const key = KEYS[resource] || 'id'
  const index = list.findIndex((item) => String(item[key]) === id)

  if (action === 'accept' && index >= 0) {
    const [request] = list.splice(index, 1)
    collections.members.push({ ...request, title: 'Member', role: 20, description: '', active: true, public: true, image: null })
    return reply({ success: true })
  }
  if (action) return reply({ success: true, detail: 'Done.' })

  if (method === 'GET') return id ? reply(list[index] ?? {}, index < 0 ? 404 : 200) : reply(list)
  if (method === 'DELETE') {
    if (index >= 0) list.splice(index, 1)
    return reply(null, 204)
  }
  if (method === 'POST') {
    const created = { id: Date.now(), ...body }
    list.push(created)
    return reply(created, 201)
  }
  if (index < 0) return reply({ success: true })
  list[index] = { ...list[index], ...body }
  return reply(list[index])
}
