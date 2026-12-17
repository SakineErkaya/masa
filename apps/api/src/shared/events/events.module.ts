import { Global, Module } from "@nestjs/common";
import { EventBus } from "./event-bus";
import { EventsService } from "./events.service";

// Global like PrismaModule: any module that changes something may need to tell about it
@Global()
@Module({
  providers: [EventBus, EventsService],
  exports: [EventBus, EventsService],
})
export class EventsModule {}
