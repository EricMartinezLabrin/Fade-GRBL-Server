import { Body, Controller, Get, Header, Put } from '@nestjs/common';
import { IsString, IsUrl, Matches, MaxLength } from 'class-validator';
import { Db } from './db';
import { Public, Roles } from './wire';

export class ReleaseDto {
 @IsString() @Matches(/^(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})(\.(0|[1-9]\d{0,3}))?$/)
 version!: string;
 @IsString() @MaxLength(4096)
 @IsUrl({protocols:['https'],require_protocol:true,require_tld:false,disallow_auth:true})
 @Matches(/^https:\/\/[^\s#]+$/)
 downloadUrl!: string;
 @IsString() @Matches(/^[a-f0-9]{64}$/)
 sha256!: string;
}

@Controller()
export class ReleasesController {
 constructor(private readonly db: Db) {}

 @Public() @Get('updates/latest') @Header('Cache-Control', 'no-store')
 async latest() {
  const release = await this.db.appRelease.findUnique({where:{id:'stable'}});
  return {release: release ? {version:release.version,downloadUrl:release.downloadUrl,sha256:release.sha256} : null};
 }

 @Roles('admin') @Put('admin/updates/latest')
 async publish(@Body() dto: ReleaseDto) {
  const data = {version:dto.version,downloadUrl:dto.downloadUrl,sha256:dto.sha256};
  const release = await this.db.appRelease.upsert({where:{id:'stable'},create:{id:'stable',...data},update:data});
  return {release:{version:release.version,downloadUrl:release.downloadUrl,sha256:release.sha256}};
 }
}
