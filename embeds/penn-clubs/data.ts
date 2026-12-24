// Placeholder content. The club and its people come from the seed data Penn Clubs
// uses for local development, so nothing here is a real student.
const DAY = 24 * 60 * 60 * 1000

const at = (days: number, hour: number): string => {
  const date = new Date(Date.now() + days * DAY)
  date.setHours(hour, 0, 0, 0)
  return date.toISOString()
}

const named = (...names: string[]) => names.map((name, i) => ({ id: i + 1, name }))

export const tags = named('Undergraduate', 'Graduate', 'Social', 'Humor', 'Media', 'Professional', 'Community Service')
export const categories = named('Academic', 'Arts and Media', 'Community Service', 'Cultural', 'Social')
export const classifications = named('Undergraduate Open', 'Graduate Open', 'Undergraduate and Graduate').map(
  (item) => ({ ...item, symbol: item.name[0] }),
)
const activities = [
  'Physical activities (e.g., sports, fitness events)',
  'Medical/health-related services (e.g., blood drives, doula support)',
  'Working with minors or vulnerable populations',
  'Off-campus travel (local or distant)',
  'Handling of food or beverages',
  'Use of specialized equipment or technology',
  'Host large-scale events or activities with 500 or more attendees',
  'None of the above',
].map((text, i) => ({ id: i + 1, text, is_active: true, order: i + 1 }))

export const options = {
  tags,
  categories,
  classifications,
  schools: named('Engineering', 'Wharton', 'College', 'Nursing').map((s) => ({ ...s, is_graduate: false })),
  majors: named('Computer Science', 'Economics', 'Digital Media Design', 'History'),
  years: named('Freshman', 'Sophomore', 'Junior', 'Senior').map((y, i) => ({ ...y, year: 2030 - i })),
  studentTypes: named('Transfer', 'Exchange', 'International'),
  eligibilities: named('SAC Funded'),
  types: named('Student Group').map((t) => ({ ...t, symbol: 'S' })),
  statuses: named('Full', 'Provisional'),
  groupActivityOptions: activities,
}

export const user = {
  username: 'bfranklin',
  name: 'Benjamin Franklin',
  email: 'bfranklin@example.com',
  graduation_year: 2028,
  has_been_prompted: true,
  image_url: '',
  is_superuser: false,
  major: [],
  school: [],
  share_bookmarks: false,
  show_profile: true,
  is_owner_or_officer_of_active_club: true,
}

const CODE = 'penn-memes'

export const club: any = {
  code: CODE,
  name: 'Penn Memes Club',
  subtitle: 'Serious research into unserious pictures',
  description:
    '<p>Penn Memes Club collects, makes and critiques the memes that get campus through midterms. We meet weekly to workshop drafts, run a print zine each semester, and host an open gallery night every spring.</p><p>No design experience needed. Bring one meme you love and one you regret.</p>',
  active: true,
  approved: true,
  accepting_members: true,
  application_required: 4,
  recruiting_cycle: 4,
  size: 2,
  founded: '2019-01-01',
  category: categories[1],
  classification: classifications[2],
  tags: [tags[0], tags[2], tags[3]],
  terms: 'memes,comics,zine',
  email: 'memes@example.com',
  email_public: true,
  address: 'Houston Hall, 3417 Spruce St',
  website: 'https://memes.example.com',
  instagram: 'https://instagram.com/example',
  facebook: '', twitter: '', linkedin: '', github: '', youtube: '', listserv: '',
  how_to_get_involved: '<p>Come to any Wednesday workshop, or apply in the first two weeks of the semester.</p>',
  signature_events: '<p>Gallery Night, the Finals Meme Drop, and the zine launch party.</p>',
  image_url: './static/img/peoplelogo.png',
  constitution_url: 'constitution.pdf',
  visible_to_public: true,
  group_activity_assessment: [activities[4]],
  advisor_set: [], affiliations: [], badges: [], events: [], fairs: [], files: [], members: [],
  eligibility: [], student_types: [], target_majors: [], target_schools: [], target_years: [], testimonials: [],
  enables_subscription: true,
  is_wharton: false,
  is_member: 0,
  membership_count: 14,
}

const person = (name: string, title: string, role: number, description = '') => {
  const username = name.toLowerCase().replace(/[^a-z]+/g, '')
  return {
    username, name, title, role, description,
    email: `${username}@example.com`,
    active: true, public: true, image: null,
  }
}

export const members = [
  person('Benjamin Franklin', 'President', 0, 'Runs the Wednesday workshop'),
  person('Abigail Adams', 'Vice President', 0, 'Edits every caption twice'),
  person('Alexander Hamilton', 'Treasurer', 10, 'Keeps the print budget alive'),
  person('Phillis Wheatley', 'Zine Editor', 10, 'Zine layout and copy'),
  person('Thomas Jefferson', 'Events', 10, 'Books rooms and snacks'),
  person('Betsy Ross', 'Design', 20, 'Stickers, posters, tote bags'),
  person('George Washington', 'Archive', 20, 'Tags the back catalog'),
  person('John Adams', 'Archive', 20),
  person('James Madison', 'Zine', 20, 'Long-form meme essays'),
  person('Dolley Madison', 'Events', 20, 'Gallery Night lead'),
  person('Paul Revere', 'Outreach', 20, 'Announces everything, loudly'),
  person('James Monroe', 'Zine', 20),
  person('John Quincy Adams', 'Design', 20, 'Reaction image specialist'),
  person('Andrew Jackson', 'Outreach', 20),
]

export const invites = [
  { id: 1, email: 'sacagawea@example.com', title: 'Outreach', role: 20, updated_at: at(-3, 14) },
  { id: 2, email: 'thomaspaine@example.com', title: 'Zine', role: 20, updated_at: at(-5, 11) },
  { id: 3, email: 'marthawashington@example.com', title: 'Events', role: 10, updated_at: at(-9, 16) },
]

export const membershiprequests = [
  { username: 'crispusattucks', name: 'Crispus Attucks', email: 'crispusattucks@example.com', graduation_year: 2029, major: [{ name: 'History' }], school: [{ name: 'College' }], created_at: at(-2, 9) },
  { username: 'mercyotiswarren', name: 'Mercy Otis Warren', email: 'mercyotiswarren@example.com', graduation_year: 2028, major: [{ name: 'English' }], school: [{ name: 'College' }], created_at: at(-4, 9) },
]

const event = (id: number, name: string, type: number, day: number, hour: number, location: string) => {
  const showing = {
    id, start_time: at(day, hour), end_time: at(day, hour + 1), location,
    location_visible_to_public: true, ticketed: false, ticket_order_limit: 1, ticket_drop_time: null,
  }
  return {
    id, name, type, club: CODE, club_name: club.name,
    description: '<p>Open to everyone. Bring a friend and a draft.</p>',
    image_url: null, large_image_url: null, is_ics_event: false, ticketed: false, pinned: false,
    url: null, affiliations: [], showings: [showing],
    earliest_start_time: showing.start_time, latest_start_time: showing.start_time,
    earliest_end_time: showing.end_time, latest_end_time: showing.end_time,
  }
}

export const events = [
  event(1, 'Wednesday Workshop', 2, 1, 18, 'Houston Hall 223'),
  event(2, 'Caption Contest', 5, 3, 19, 'Williams Café'),
  event(3, 'Info Session', 1, 5, 17, 'Huntsman G06'),
  event(4, 'Zine Layout Night', 2, 8, 18, 'Fisher Fine Arts Library'),
  event(5, 'Guest Talk: A History of the Reaction Image', 3, 12, 17, 'Annenberg 110'),
  event(6, 'Gallery Night', 5, 20, 20, 'Platt Performing Arts House'),
  event(7, 'Finals Meme Drop', 5, -6, 12, 'Locust Walk'),
]

export const applications = [
  {
    id: 1, name: 'Spring Zine Staff', description: '<p>Join the zine for the spring issue.</p>',
    application_start_time: at(-6, 9), application_end_time: at(8, 23), result_release_time: at(15, 12),
    acceptance_email: '<p>Congratulations {{ name }}! You\'ve been accepted to {{ committee }}.</p>',
    rejection_email: '<p>Hi {{ name }}, thank you for applying. We can\'t offer you a spot this time.</p>',
    updated_at: at(-1, 9), external_url: null, committees: [{ name: 'Layout' }, { name: 'Writing' }],
    club: CODE, club_image_url: '', active: true, cycle: 'Spring',
  },
  {
    // not open yet, so everything in the question builder can still be changed
    id: 2, name: 'Zine Editorial Board', description: '<p>Help run the zine next year.</p>',
    application_start_time: at(7, 9), application_end_time: at(21, 23), result_release_time: at(28, 12),
    acceptance_email: '<p>Congratulations {{ name }}! You\'ve been accepted to {{ committee }}.</p>',
    rejection_email: '<p>Hi {{ name }}, thank you for applying. We can\'t offer you a spot this time.</p>',
    updated_at: at(-1, 9), external_url: null, committees: [{ name: 'Writing' }, { name: 'Layout' }],
    club: CODE, club_image_url: '', active: true, cycle: 'Spring',
  },
]

const choice = (value: string, section: number | null = null) => ({
  value, go_to_section: section, ends_application: false,
})

const question = (id: number, type: number, prompt: string, choices: any[] = [], extra = {}) => ({
  id, question_type: type, prompt, description: '', required: false, section: null, routes: false,
  committee_routing: false, precedence: id, word_limit: type === 1 ? 100 : 0, committees: [],
  multiple_choice: choices.map((item) => (typeof item === 'string' ? choice(item) : item)),
  committee_question: false, ...extra,
})

const questions = [
  question(1, 3, 'What meme format is due for a comeback?'),
  question(2, 2, 'How many hours a week can you give?', ['1 to 2', '3 to 4', '5 or more']),
  question(3, 1, 'Tell us about something you made that made someone laugh.'),
]

const submission = (pk: number, first: string, last: string, status: number, committee: string, answers: string[]) => ({
  pk, application: 1, committee: { name: committee }, created_at: at(-pk, 15), first_name: first, last_name: last,
  email: `${first}${last}@example.com`.toLowerCase(), status, club: CODE, code: CODE, graduation_year: '2029',
  notified: false, reason: '', application_link: '',
  responses: questions.map((q, i) => ({
    id: pk * 10 + i, question: q, question_type: String(q.question_type),
    text: q.question_type === 2 ? null : answers[i],
    multiple_choice: q.question_type === 2 ? { value: answers[i] } : null,
  })),
})

const submissions = [
  submission(1, 'Nathan', 'Hale', 1, 'Writing', ['Advice animals', '3 to 4', 'A fake syllabus for a class on naps.']),
  submission(2, 'Deborah', 'Sampson', 4, 'Layout', ['Rage comics', '5 or more', 'A flip book of my roommate losing his keys.']),
  submission(3, 'John', 'Hancock', 1, 'Writing', ['Demotivational posters', '1 to 2', 'My signature on a group card.']),
  submission(4, 'Esther', 'Reed', 4, 'Layout', ['Advice animals', '3 to 4', 'Posters for a lost umbrella, from the umbrella.']),
]

const section = (id: number, title: string, description: string, extra = {}) => ({
  id, title, description, precedence: id, next_section: null, ends_application: false, ...extra,
})

// Writers go to one section and designers to the other, then both finish in the last.
const boardSections = [
  section(1, 'Writing', 'For anyone who wants to write or edit.', { next_section: 3 }),
  section(2, 'Layout', 'For anyone who wants to design pages.'),
  section(3, 'Before you go', '', { ends_application: true }),
]

const boardQuestions = [
  question(11, 3, 'What should we call you?', [], { required: true }),
  question(12, 2, 'Which team are you applying to?', [choice('Writing', 1), choice('Layout', 2)], {
    description: 'Your answer decides which questions come next.', required: true, routes: true, committee_routing: true,
  }),
  question(13, 1, 'Pitch us a piece for the next issue.', [], { section: 1, required: true, word_limit: 150 }),
  question(14, 5, 'Which tools have you used?', ['Figma', 'InDesign', 'Photoshop', 'Scissors and glue'], { section: 2 }),
  question(15, 3, 'Link to something you designed', [], { section: 2, description: 'Class projects and posters count.' }),
  question(16, 2, 'Can you make Wednesday meetings?', ['Yes', 'Most weeks', 'No'], { section: 3, required: true }),
]

// What belongs to each application, by its id.
export const applicationLists: Record<string, Record<string, any[]>> = {
  1: { questions, sections: [], submissions },
  2: { questions: boardQuestions, sections: boardSections, submissions: [] },
}

// What the demo adds when someone tries importing a Google Form.
export const sampleForm = {
  title: 'Imported section',
  description: 'These questions came from a sample form.',
  questions: [
    { question_type: 3, prompt: 'Where did you hear about us?', multiple_choice: [] },
    { question_type: 5, prompt: 'Which events have you been to?', multiple_choice: ['Wednesday Workshop', 'Caption Contest', 'Gallery Night'].map((value) => choice(value)) },
    { question_type: 1, prompt: 'Anything else we should know?', word_limit: 100, multiple_choice: [] },
  ],
}

// What the API returns for each list, by the last part of its path.
export const collections: Record<string, any[]> = {
  members, invites, membershiprequests, events, applications, questions: [],
}
