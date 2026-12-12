import { http, HttpResponse } from 'msw'
import { expenseDetails, expenseList, INVITE_CODE, invitePreview, me, overview, room, ROOM_ID, summary } from './fixtures'

const ok = <T,>(data: T) => HttpResponse.json({ code: 1, msg: null, errorCode: null, data })
export const fail = (status: number, errorCode: string, msg: string) =>
  HttpResponse.json({ code: 0, msg, errorCode, data: null }, { status })

const base = `*/api/rooms/${ROOM_ID}`

export const handlers = [
  http.post('*/api/auth/login', () => ok({ token: 'test-token', user: { id: me.id, name: me.name, account: me.account } })),
  http.get('*/api/me', () => ok(me)),
  http.get('*/api/invites/:code', ({ params }) =>
    params.code === INVITE_CODE ? ok(invitePreview) : fail(400, 'INVITE_INVALID', 'Invite code is invalid or expired'),
  ),
  http.post('*/api/invites/:code/join', ({ params }) =>
    params.code === INVITE_CODE
      ? ok({ token: 'join-token', user: { id: me.id, name: me.name, account: me.account }, roomId: ROOM_ID })
      : fail(400, 'INVITE_INVALID', 'Invite code is invalid or expired'),
  ),
  http.get(base, () => ok(room)),
  http.get(`${base}/overview`, () => ok(overview)),
  http.get(`${base}/expenses/summary`, () => ok(summary)),
  http.get(`${base}/expenses`, () => ok({ total: expenseList.length, records: expenseList })),
  http.get(`${base}/expenses/:id`, ({ params }) => {
    const found = expenseDetails.find((e) => e.id === Number(params.id))
    return found ? ok(found) : fail(404, 'NOT_FOUND', 'Not found')
  }),
]
