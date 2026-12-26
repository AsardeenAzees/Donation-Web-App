export type Profile = {
  id: string
  name: string
  language: string
  alerts: boolean
  suspended: boolean
  role: string
  deleted_at: string | null
}
export type Settings = {
  live: boolean
  publications: boolean
  offers: boolean
  money: boolean
  retention_days: number
}
export type Org = { id: string; name: string; kind: string; active: boolean }
export type Context = {
  userId: string | null
  profile: Profile | null
  role: string | null
  staff: boolean
  admin: boolean
  unread: number
  settings: Settings
  categories: string[]
  locations: { district: string; province: string }[]
  rules: { kind: string; instructions: string; evidence: boolean }[]
}
export type Media = { id: string; purpose: string }
export type Application = {
  id: string
  owner: string
  representative: string
  name: string
  kind: string
  reference: string
  contact: string
  statement: string
  status: string
  reviewer: string
  reason: string
  expires: string
  eligible: boolean
  media: Media[]
  reviews?: { decision: string; notes: string }[]
}
export type Item = {
  id: string
  kind: string
  label: string
  target: number
  remaining: number
  confirmed: number
  pledged: number
  reserved: number
  unit: string
}
export type Need = {
  id: string
  ref: number
  application: string
  title: string
  description: string
  justification: string
  category: string
  district: string
  location: string
  arrangements: string
  priority: string
  deadline: string
  status: string
  reason: string
  revision: number
  demo_image: number
  org: string
  requester: string
  progress: number
  saved: boolean
  items: Item[]
  media: Media[]
  updates: { id: string; body: string; approved: boolean; created: string }[]
  owner: string
  payment: string
  duplicate: boolean
}
export type Offer = {
  id: string
  donor: string
  donor_name: string
  title: string
  label: string
  unit: string
  qty: number
  status: string
  message: string
  schedule: string
  payment: string
  history: { status: string; created: string }[]
}
export type Ticket = {
  id: string
  kind: string
  need: string
  application: string
  contribution: string
  reason: string
  body: string
  status: string
  decision: string
  owner: string
}
export type Admin = {
  accounts: Profile[]
  organizations: Org[]
  audit: { id: number; actor: string; subject: string; operation: string; detail: string; created: string }[]
  categories: { name: string; active: boolean }[]
  settings: Settings
  counts: Record<string, number>
}
export const kinds = ['Goods', 'Services', 'Volunteering', 'Money']
