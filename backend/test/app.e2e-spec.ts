import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';

// Runs without PostHog keys: the flag falls back to the "control" variant.
describe('Signup API (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    delete process.env.POSTHOG_PROJECT_API_KEY;
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('GET /health', () =>
    request(app.getHttpServer())
      .get('/health')
      .expect(200)
      .expect({ status: 'ok', posthog: false }));

  it('GET /signup/flow requires a distinctId', () =>
    request(app.getHttpServer()).get('/signup/flow').expect(400));

  it('GET /signup/flow returns the fallback variant', async () => {
    const res = await request(app.getHttpServer())
      .get('/signup/flow?distinctId=e2e-user')
      .expect(200);
    expect(res.body).toMatchObject({
      flagKey: 'reichstag-signup-flow',
      variant: 'control',
      source: 'fallback',
    });
    expect(res.body.steps).toHaveLength(4);
  });

  it('POST /signup/registrations validates and stores a registration', async () => {
    const res = await request(app.getHttpServer())
      .post('/signup/registrations')
      .send({
        distinctId: 'e2e-user',
        variant: 'minimal',
        answers: {
          fullName: 'Ada Lovelace',
          email: 'ada@example.com',
          visitDate: '2099-06-01',
          dateOfBirth: '1990-12-10',
          privacyConsent: true,
        },
      })
      .expect(201);
    expect(res.body).toMatchObject({ variant: 'minimal' });

    await request(app.getHttpServer())
      .get(`/signup/registrations/${res.body.id}`)
      .expect(200);
  });

  it('POST /signup/registrations rejects invalid answers', () =>
    request(app.getHttpServer())
      .post('/signup/registrations')
      .send({
        distinctId: 'e2e-user',
        variant: 'minimal',
        answers: { email: 'not-an-email' },
      })
      .expect(400));
});
