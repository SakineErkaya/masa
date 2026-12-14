import { Global, Module } from "@nestjs/common";
import { PrismaService } from "./prisma.service";

// Global: almost every feature module needs the database
@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
