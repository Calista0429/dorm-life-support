import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { expenseDetails, expenseList, me, overview, room, ROOM_ID, summary } from './fixtures'

const ok = <T,>(data: T) => HttpResponse.json({ code: 1, msg: null, errorCode: null, data })
export const fail = (status: number, errorCode: string, msg: string) =>
  HttpResponse.json({ code: 0, msg, errorCode, data: null }, { status })

const base = `*/api/rooms/${ROOM_ID}`

export const handlers = [
  http.post('*/api/auth/login', () => ok({ token: 'test-token', user: { id: me.id, name: me.name, account: me.account } })),
  http.get('*/api/me', () => ok(me)),
  http.get(base, () => ok(room)),
  http.get(`${base}/overview`, () => ok(overview)),
  http.get(`${base}/expenses/summary`, () => ok(summary)),
  http.get(`${base}/expenses`, () => ok({ total: expenseList.length, records: expenseList })),
  http.get(`${base}/expenses/:id`, ({ params }) => {
    const found = expenseDetails.find((e) => e.id === Number(params.id))
    return found ? ok(found) : fail(404, 'NOT_FOUND', 'Not found')
  }),
]

export const server = setupServer(...handlers)
