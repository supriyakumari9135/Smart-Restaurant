import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';

describe('Backend Foundation Health & Error Handling', () => {
  const app = createApp();

  it('GET /api/v1/health returns 200 with expected API metadata', async () => {
    const response = await request(app).get('/api/v1/health');

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.message).toBe('Smart Restaurant OS API is running');
    expect(response.body.environment).toBeDefined();
    expect(response.body.database).toBeDefined();
    expect(response.headers['x-content-type-options']).toBe('nosniff');
  });

  it('returns standardized 404 JSON for unknown routes', async () => {
    const response = await request(app).get('/api/v1/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      message: 'Route not found: GET /api/v1/does-not-exist',
      error: {
        code: 'ROUTE_NOT_FOUND',
      },
    });
  });

  it('returns standardized 400 JSON for malformed JSON payloads', async () => {
    const response = await request(app)
      .post('/api/v1/health')
      .set('Content-Type', 'application/json')
      .send('{"invalid":');

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
    expect(response.body.error?.code).toBe('INVALID_JSON');
  });
});
