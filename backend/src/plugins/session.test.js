import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import fastifyCookie from '@fastify/cookie';
import { sessionPlugin } from './session.js';

const DAY = 24 * 60 * 60 * 1000;
const users = new Map([
  ['user1', { id: 'user1', email: 'me@x.vn', name: 'Mai', role: 'customer', status: 'active', vipUntil: null, createdAt: new Date() }],
  ['user2', { id: 'user2', email: 'other@x.vn', name: 'An', role: 'customer', status: 'active', vipUntil: null, createdAt: new Date() }],
]);
const user = users.get('user1');

function fakePrisma() {
  const sessions = new Map();
  let next = 0;
  const sessionModel = {
    async create({ data }) {
      const row = { id: `sess${String(++next).padStart(20, '0')}`, createdAt: new Date(), ...data };
      sessions.set(row.id, row);
      return row;
    },
    async findFirst({ where }) {
      const row = sessions.get(where.id);
      return row ? { ...row, user: users.get(row.userId) || user } : null;
    },
    async update({ where, data }) { Object.assign(sessions.get(where.id), data); },
    async deleteMany({ where }) {
      for (const [id, row] of sessions.entries()) {
        const matchId = where?.id && row.id === where.id;
        const matchUser = where?.userId && row.userId === where.userId;
        const matchOr = Array.isArray(where?.OR)
          && where.OR.some((c) => (c.id && row.id === c.id) || (c.userId && row.userId === c.userId));
        if (matchId || matchUser || matchOr) sessions.delete(id);
      }
    },
  };
  const prisma = {
    sessions,
    txCount: 0,
    session: sessionModel,
    async $transaction(fn) {
      prisma.txCount += 1;
      return fn({ session: sessionModel });
    },
    $executeRaw: async () => 0,
  };
  return prisma;
}

async function build() {
  const app = Fastify();
  const prisma = fakePrisma();
  app.decorate('prisma', prisma);
  await app.register(fastifyCookie, { secret: 'test-secret' });
  await app.register(sessionPlugin);
  app.post('/login', async (req, reply) => app.setSession(req, reply, req.query.userId || user.id, { client: req.query.client }));
  app.get('/who', async (req) => ({ user: req.user?.id || null }));
  await app.ready();
  return { app, prisma };
}

test('an app sign-in returns a token and sets no cookie', async () => {
  const { app } = await build();
  const res = await app.inject({ method: 'POST', url: '/login?client=app' });
  const body = res.json();
  assert.ok(body.token);
  assert.ok(body.csrfToken);
  assert.equal(res.cookies.length, 0);

  const who = await app.inject({ method: 'GET', url: '/who', headers: { authorization: `Bearer ${body.token}` } });
  assert.equal(who.json().user, user.id);
  assert.equal(who.cookies.length, 0, 'a bearer request is not answered with a cookie');
  await app.close();
});

test('a forged or unsigned token is anonymous', async () => {
  const { app, prisma } = await build();
  const { token } = (await app.inject({ method: 'POST', url: '/login?client=app' })).json();
  const rawId = [...prisma.sessions.keys()][0];
  for (const bad of [rawId, `${token}x`, 'Bearer', '']) {
    const who = await app.inject({ method: 'GET', url: '/who', headers: { authorization: `Bearer ${bad}` } });
    assert.equal(who.json().user, null, bad);
  }
  await app.close();
});

test('tokens and cookies cannot stand in for each other', async () => {
  const { app } = await build();
  const web = await app.inject({ method: 'POST', url: '/login' });
  const cookie = web.cookies.find((c) => c.name === 'session_id');
  assert.ok(cookie, 'the website still gets its cookie');
  assert.equal(web.json().token, undefined);

  // The website's session id, presented as an app token.
  const asBearer = await app.inject({ method: 'GET', url: '/who', headers: { authorization: `Bearer ${cookie.value}` } });
  assert.equal(asBearer.json().user, null);

  // The app's token, presented as the website's cookie.
  const { token } = (await app.inject({ method: 'POST', url: '/login?client=app' })).json();
  const asCookie = await app.inject({ method: 'GET', url: '/who', cookies: { session_id: token } });
  assert.equal(asCookie.json().user, null);
  await app.close();
});

test('a dead cookie left in the app does not hide its token', async () => {
  const { app, prisma } = await build();
  const web = await app.inject({ method: 'POST', url: '/login' });
  const cookie = web.cookies.find((c) => c.name === 'session_id');
  prisma.sessions.clear();
  const { token } = (await app.inject({ method: 'POST', url: '/login?client=app' })).json();

  const who = await app.inject({
    method: 'GET',
    url: '/who',
    cookies: { session_id: cookie.value },
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(who.json().user, user.id);
  assert.ok(who.cookies.some((c) => c.name === 'session_id' && c.value === ''), 'the dead cookie is cleared');
  await app.close();
});

test('an app session outlives the website idle timeout but not its own', async () => {
  const { app, prisma } = await build();
  const { token } = (await app.inject({ method: 'POST', url: '/login?client=app' })).json();
  const row = [...prisma.sessions.values()][0];
  assert.equal(row.data.client, 'app');
  assert.ok(row.expiresAt.getTime() - Date.now() > 170 * DAY);

  row.lastSeenAt = new Date(Date.now() - 2 * DAY);
  const after2Days = await app.inject({ method: 'GET', url: '/who', headers: { authorization: `Bearer ${token}` } });
  assert.equal(after2Days.json().user, user.id);

  row.lastSeenAt = new Date(Date.now() - 61 * DAY);
  const after61Days = await app.inject({ method: 'GET', url: '/who', headers: { authorization: `Bearer ${token}` } });
  assert.equal(after61Days.json().user, null);
  assert.equal(prisma.sessions.size, 0, 'the idle session is deleted');
  await app.close();
});

test('single active session: signing in elsewhere revokes prior web and app sessions atomically', async () => {
  const { app, prisma } = await build();
  const webA = await app.inject({ method: 'POST', url: '/login' });
  const cookieA = webA.cookies.find((c) => c.name === 'session_id');
  assert.equal(prisma.sessions.size, 1);

  // Second web sign-in for same user replaces first web session
  const webB = await app.inject({ method: 'POST', url: '/login' });
  const cookieB = webB.cookies.find((c) => c.name === 'session_id');
  assert.equal(prisma.sessions.size, 1);
  assert.equal(prisma.txCount, 2);

  const whoA = await app.inject({ method: 'GET', url: '/who', cookies: { session_id: cookieA.value } });
  assert.equal(whoA.json().user, null);
  const whoB = await app.inject({ method: 'GET', url: '/who', cookies: { session_id: cookieB.value } });
  assert.equal(whoB.json().user, user.id);

  // Mobile app sign-in for same user replaces second web session
  const { token } = (await app.inject({ method: 'POST', url: '/login?client=app' })).json();
  assert.equal(prisma.sessions.size, 1);

  const whoBAfter = await app.inject({ method: 'GET', url: '/who', cookies: { session_id: cookieB.value } });
  assert.equal(whoBAfter.json().user, null);
  const whoApp = await app.inject({ method: 'GET', url: '/who', headers: { authorization: `Bearer ${token}` } });
  assert.equal(whoApp.json().user, user.id);
  await app.close();
});

test('switching accounts on the same browser revokes the prior account cookie session too', async () => {
  const { app, prisma } = await build();
  const login1 = await app.inject({ method: 'POST', url: '/login?userId=user1' });
  const cookie1 = login1.cookies.find((c) => c.name === 'session_id');
  const login2 = await app.inject({ method: 'POST', url: '/login?userId=user2', cookies: { session_id: cookie1.value } });
  const cookie2 = login2.cookies.find((c) => c.name === 'session_id');

  assert.equal(prisma.sessions.size, 1);
  assert.equal((await app.inject({ method: 'GET', url: '/who', cookies: { session_id: cookie1.value } })).json().user, null);
  assert.equal((await app.inject({ method: 'GET', url: '/who', cookies: { session_id: cookie2.value } })).json().user, 'user2');
  await app.close();
});
