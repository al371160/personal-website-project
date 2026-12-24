// The part of the in-memory API behind the Recruitment tab: applications and their
// questions, sections and submissions. It follows the rules of the real server that
// the question builder relies on.
import { applicationLists, collections, sampleForm } from '../data'

type Reply = [data: any, status?: number]

const DAY = 86400000
const from = (days: number) => new Date(Date.now() + days * DAY).toISOString()

let lastId = 1000
const newId = () => ++lastId

const NEW_QUESTION = {
  question_type: 1, prompt: '', description: '', required: false, section: null, routes: false,
  committee_routing: false, committee_question: false, committees: [], multiple_choice: [],
  precedence: 0, word_limit: 0,
}
const NEW_SECTION = { title: '', description: '', precedence: 0, next_section: null, ends_application: false }

const listsFor = (id: any) => (applicationLists[id] ??= { questions: [], sections: [], submissions: [] })
const byPrecedence = (list: any[]) => [...list].sort((a, b) => a.precedence - b.precedence)
const nextPrecedence = (list: any[]) => Math.max(0, ...list.map((item) => item.precedence)) + 1

const describe = (application: any) => {
  const { questions, sections } = listsFor(application.id)
  return { ...application, questions: byPrecedence(questions), sections: byPrecedence(sections) }
}

// Options that share a name are one option, and can only lead to this application's sections.
const cleanChoices = (choices: any[], sections: any[]) =>
  [...new Map(choices.map((item) => [item.value, item])).values()].map((item) => ({
    value: item.value,
    go_to_section: sections.some(({ id }) => id === item.go_to_section) ? item.go_to_section : null,
    ends_application: Boolean(item.ends_application),
  }))

// A committee question's options are the committees, which are fixed once it opens.
const committeeError = (application: any, question: any): string | null => {
  const names: string[] = question.multiple_choice.map(({ value }: any) => value.trim())
  if (new Set(names.map((name) => name.toLowerCase())).size !== names.length) return 'Committee names must be unique'
  const current = new Set((application.committees ?? []).map(({ name }: any) => name))
  if (current.size === names.length && names.every((name) => current.has(name))) return null
  if (new Date(application.application_start_time).getTime() < Date.now()) {
    return 'You cannot edit committees once the application is open'
  }
  application.committees = names.map((name) => ({ name }))
  return null
}

const saveQuestion = (application: any, existing: any, changes: any): Reply => {
  const { questions, sections } = listsFor(application.id)
  const saved = { ...(existing ?? { ...NEW_QUESTION, id: newId() }), ...changes }
  saved.multiple_choice = cleanChoices(saved.multiple_choice, sections)
  if (saved.committee_routing) {
    const error = committeeError(application, saved)
    if (error) return [[error], 400]
    questions.forEach((other) => { other.committee_routing = false })
  }
  if (existing) Object.assign(existing, saved)
  else questions.push(saved)
  return [saved, existing ? 200 : 201]
}

const removeSection = (application: any, id: number) => {
  const lists = listsFor(application.id)
  lists.sections = lists.sections.filter((section) => section.id !== id)
  lists.questions = lists.questions.filter((question) => question.section !== id)
  lists.sections.forEach((section) => { if (section.next_section === id) section.next_section = null })
  lists.questions.forEach((question) => { question.multiple_choice = cleanChoices(question.multiple_choice, lists.sections) })
}

// Answers go away with their question, or with the option they picked.
const submissionsFor = (application: any) => {
  const { questions, submissions } = listsFor(application.id)
  return submissions.map((submission) => ({
    ...submission,
    responses: submission.responses.flatMap((response: any) => {
      const question = questions.find(({ id }) => id === response.question.id)
      const picked = response.multiple_choice?.value
      if (!question || (picked != null && !question.multiple_choice.some(({ value }: any) => value === picked))) return []
      return [{ ...response, question, question_type: String(question.question_type) }]
    }),
  }))
}

const duplicate = (application: any) => {
  const copy = {
    ...structuredClone(application), id: newId(), name: `${application.name} (copy)`,
    application_start_time: from(1), application_end_time: from(30), result_release_time: from(40),
  }
  const { questions, sections } = listsFor(application.id)
  const ids = new Map(sections.map(({ id }) => [id, newId()]))
  const moved = (id: any) => ids.get(id) ?? null
  collections.applications.push(copy)
  applicationLists[copy.id] = {
    submissions: [],
    sections: sections.map((section) => ({ ...section, id: moved(section.id), next_section: moved(section.next_section) })),
    questions: structuredClone(questions).map((question) => ({
      ...question, id: newId(), section: moved(question.section),
      multiple_choice: question.multiple_choice.map((item: any) => ({ ...item, go_to_section: moved(item.go_to_section) })),
    })),
  }
}

// Checks the link like the real import, then adds a sample form without contacting Google.
const importForm = (application: any, link: string): Reply => {
  if (/\/forms\/d\/e\/|forms\.gle/.test(link)) {
    return [["That's the link for filling out the form. Open the form for editing and copy the link from your browser's address bar instead."], 400]
  }
  if (!/\/forms\/d\/[\w-]+/.test(link) && !/^[\w-]{20,}$/.test(link.trim())) {
    return [["That doesn't look like a link to a Google Form."], 400]
  }
  const { questions, sections } = listsFor(application.id)
  const { title, description, questions: samples } = sampleForm
  const section = { ...NEW_SECTION, id: newId(), title, description, precedence: nextPrecedence(sections) }
  sections.push(section)
  samples.forEach((sample) =>
    questions.push({ ...NEW_QUESTION, ...structuredClone(sample), id: newId(), section: section.id, precedence: nextPrecedence(questions) }),
  )
  return [{ imported: samples.length, warnings: ["This demo doesn't connect to Google, so it added a sample form instead of yours."] }]
}

export const applicationReply = (method: string, id?: string, action?: string, childId?: string, body: any = {}): Reply => {
  const applications = collections.applications
  if (!id) {
    if (method === 'GET') return [applications.map(describe)]
    const created = {
      description: '', acceptance_email: '', rejection_email: '', external_url: null, committees: [],
      club_image_url: '', active: true, cycle: '', updated_at: from(0), ...body, id: newId(), club: applications[0]?.club,
    }
    applications.push(created)
    return [describe(created), 201]
  }

  const application = applications.find((item) => String(item.id) === id)
  if (!application) return [{ detail: 'Not found.' }, 404]
  const lists = listsFor(id)

  if (!action) {
    if (method === 'DELETE') {
      applications.splice(applications.indexOf(application), 1)
      return [null, 204]
    }
    if (method !== 'GET') Object.assign(application, body)
    return [describe(application)]
  }
  if (action === 'duplicate') {
    duplicate(application)
    return [[]]
  }
  if (action === 'import_google_form') return importForm(application, String(body.link ?? ''))

  if (action === 'submissions') {
    if (childId === 'status') {
      const chosen = new Set((body.submissions || []).map(Number))
      lists.submissions.forEach((item) => chosen.has(item.pk) && (item.status = Number(body.status)))
      return [{ detail: 'Updated.' }]
    }
    if (method !== 'GET') return [{ success: true, detail: 'Done.' }]
    const all = submissionsFor(application)
    return [childId ? all.find((item) => String(item.pk) === childId) ?? {} : all]
  }

  if (action === 'questions') {
    if (childId === 'precedence') {
      body.precedence.forEach((questionId: number, index: number) => {
        const question = lists.questions.find((item) => item.id === questionId)
        if (question) question.precedence = index
      })
      return [[]]
    }
    if (!childId) return method === 'GET' ? [byPrecedence(lists.questions)] : saveQuestion(application, null, body)
    const question = lists.questions.find((item) => String(item.id) === childId)
    if (!question) return [{ detail: 'Not found.' }, 404]
    if (method === 'DELETE') {
      lists.questions = lists.questions.filter((item) => item !== question)
      return [null, 204]
    }
    return method === 'GET' ? [question] : saveQuestion(application, question, body)
  }

  if (action === 'sections') {
    if (!childId) {
      if (method === 'GET') return [byPrecedence(lists.sections)]
      const created = { ...NEW_SECTION, ...body, id: newId() }
      lists.sections.push(created)
      return [created, 201]
    }
    const section = lists.sections.find((item) => String(item.id) === childId)
    if (!section) return [{ detail: 'Not found.' }, 404]
    if (method === 'DELETE') {
      removeSection(application, section.id)
      return [null, 204]
    }
    return [Object.assign(section, body)]
  }
  return [{ success: true, detail: 'Done.' }]
}
