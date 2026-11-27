import 'dotenv/config';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('Hello World!');
  });

  it('requires authentication for the request API', () => {
    return request(app.getHttpServer()).get('/requests').expect(401);
  });

  it('rejects invalid login credentials', () => {
    return request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'unknown@example.com', password: 'not-a-real-password' })
      .expect(401);
  });

  afterEach(async () => {
    if (app) {
      await app.close();
    }
  });
});
