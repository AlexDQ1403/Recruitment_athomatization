import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import express from 'express';

vi.mock('../config', () => ({
  config: {
    SUPABASE_URL: 'https://test.supabase.co',
    SUPABASE_ANON_KEY: 'test-anon-key',
    SUPABASE_SERVICE_ROLE_KEY: 'test-service-key',
    NODE_ENV: 'test' as const,
    LOG_LEVEL: 'error' as const,
  },
}));

vi.mock('../utils/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

const eqCalls: [string, unknown][] = [];
let result: { data: unknown; error: unknown } = { data: null, error: null };

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: () => {
      const chain = {
        select: () => chain,
        eq: (col: string, val: unknown) => {
          eqCalls.push([col, val]);
          return chain;
        },
        maybeSingle: () => Promise.resolve(result),
      };
      return chain;
    },
  }),
}));

import publicVacanciesRouter from './public-vacancies';

const app = () => {
  const a = express();
  a.use('/api/public/vacancies', publicVacanciesRouter);
  return a;
};
const ID = '0b7e4f0e-3c55-4e2b-9a57-6f3a0c1d2e3f';

describe('GET /api/public/vacancies/:id', () => {
  beforeEach(() => {
    eqCalls.length = 0;
    result = { data: null, error: null };
  });

  it('devuelve la vacante activa sin pedir sesión', async () => {
    result = { data: { id: ID, title: 'Contador', company: { name: 'Acme' } }, error: null };
    const res = await request(app()).get(`/api/public/vacancies/${ID}`);
    expect(res.status).toBe(200);
    expect(res.body.vacancy.title).toBe('Contador');
    expect(eqCalls).toContainEqual(['status', 'active']);
  });

  it('404 si la vacante no existe o no está activa', async () => {
    const res = await request(app()).get(`/api/public/vacancies/${ID}`);
    expect(res.status).toBe(404);
  });

  it('404 con un id que no es UUID, sin consultar la base', async () => {
    const res = await request(app()).get('/api/public/vacancies/abc');
    expect(res.status).toBe(404);
    expect(eqCalls).toHaveLength(0);
  });
});
