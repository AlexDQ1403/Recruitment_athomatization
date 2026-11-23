import { describe, it, expect } from 'vitest';
import express from 'express';
import request from 'supertest';
import rateLimit from 'express-rate-limit';
import { clientIpFromHeader } from './clientIp';

function app() {
  const a = express();
  a.use(clientIpFromHeader);
  a.use(rateLimit({ windowMs: 60_000, max: 1, standardHeaders: true, legacyHeaders: false }));
  a.get('/', (req, res) => res.json({ ip: req.ip }));
  return a;
}

describe('clientIpFromHeader', () => {
  it('usa la IP que reenvía Next (primera de la lista)', async () => {
    const res = await request(app()).get('/').set('x-client-ip', '203.0.113.7, 10.0.0.2');
    expect(res.body.ip).toBe('203.0.113.7');
  });

  it('ignora valores que no son una IP', async () => {
    const res = await request(app()).get('/').set('x-client-ip', 'no-es-ip');
    expect(res.body.ip).not.toBe('no-es-ip');
  });

  it('cada persona tiene su propio límite aunque todas lleguen desde Next', async () => {
    const a = app();
    expect((await request(a).get('/').set('x-client-ip', '203.0.113.1')).status).toBe(200);
    expect((await request(a).get('/').set('x-client-ip', '203.0.113.2')).status).toBe(200);
    expect((await request(a).get('/').set('x-client-ip', '203.0.113.1')).status).toBe(429);
  });
});
