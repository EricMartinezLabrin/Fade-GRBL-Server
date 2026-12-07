import { Test } from '@nestjs/testing';
import { APP_GUARD } from '@nestjs/core';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { Db } from './db';
import { AccessGuard, Errors } from './wire';
import { ReleasesController } from './releases';

describe('Release API', () => {
 let app: INestApplication;
 let role: string;
 const release = {id:'stable',version:'1.2.3',downloadUrl:'https://downloads.example.com/setup.exe',sha256:'a'.repeat(64)};
 const db = {
  appRelease: {findUnique:jest.fn(),upsert:jest.fn()},
  session: {findUnique:jest.fn(async () => ({userId:'admin',accessExpiresAt:new Date(Date.now()+60000)}))},
  user: {findUnique:jest.fn(async () => ({id:'admin',role}))},
 };
 beforeAll(async () => {
  const module = await Test.createTestingModule({controllers:[ReleasesController],providers:[{provide:Db,useValue:db},{provide:APP_GUARD,useClass:AccessGuard}]}).compile();
  app = module.createNestApplication();
  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(new ValidationPipe({whitelist:true,forbidNonWhitelisted:true,transform:true}));
  app.useGlobalFilters(new Errors());
  await app.init();
 });
 beforeEach(() => {jest.clearAllMocks();role='admin';db.appRelease.findUnique.mockResolvedValue(release);db.appRelease.upsert.mockResolvedValue(release);});
 afterAll(async () => {await app.close();});

 it('allows anonymous checks and exposes only installer metadata', async () => {
  const response = await request(app.getHttpServer()).get('/api/v1/updates/latest').expect(200);
  expect(response.body).toEqual({release:{version:release.version,downloadUrl:release.downloadUrl,sha256:release.sha256}});
  expect(response.headers['cache-control']).toBe('no-store');
 });
 it('returns a deliberate empty state before the first publication', async () => {
  db.appRelease.findUnique.mockResolvedValue(null);
  await request(app.getHttpServer()).get('/api/v1/updates/latest').expect(200,{release:null});
 });
 it('rejects anonymous and non-admin publication', async () => {
  await request(app.getHttpServer()).put('/api/v1/admin/updates/latest').send({}).expect(401);
  role='moderator';
  await request(app.getHttpServer()).put('/api/v1/admin/updates/latest').set('Authorization','Bearer test').send({}).expect(403);
  expect(db.appRelease.upsert).not.toHaveBeenCalled();
 });
 it('stores all fields together in the stable singleton', async () => {
  const {id: _id,...data}=release;
  await request(app.getHttpServer()).put('/api/v1/admin/updates/latest').set('Authorization','Bearer test').send(data).expect(200);
  expect(db.appRelease.upsert).toHaveBeenCalledWith({where:{id:'stable'},create:{id:'stable',...data},update:data});
 });
 it.each([
  {version:'1.2'}, {version:'1.2.3-beta'}, {version:'1.10000.0'},
  {downloadUrl:'http://downloads.example.com/setup.exe'},
  {downloadUrl:'https://user:password@downloads.example.com/setup.exe'},
  {sha256:'invalid'}, {sha256:undefined}, {extra:true},
 ])('rejects invalid publication %j', async (invalid) => {
  const {id: _id,...data}=release;
  await request(app.getHttpServer()).put('/api/v1/admin/updates/latest').set('Authorization','Bearer test').send({...data,...invalid}).expect(400);
  expect(db.appRelease.upsert).not.toHaveBeenCalled();
 });
});
