import { Global, Module, Provider } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule, ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { EventBusService } from './event-bus.service';
import { EventStoreService, REDIS_CLIENT } from './event-store.service';
import { EventMonitoringService } from './event-monitoring.service';
import { DeadLetterQueueService } from './dead-letter-queue.service';
import { EventReplayService } from './event-replay.service';
import { EventsConsumer } from './handlers/events.consumer';

// ioredis 6 negotiates RESP3 by default. Nothing in this app is written or
// tested against RESP3 reply shapes yet (BullMQ queues behind `connection`
// below, the throttler storage scripts and the eval-based distributed lock all
// assume RESP2), so the wire protocol stays pinned until RESP3 gets a dedicated
// verification pass.
const REDIS_OPTIONS = {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
  protocol: 2,
} as const;

function createRedisProvider(configService: ConfigService): Redis {
  const redisUrl = configService.get<string>('REDIS_URL');
  if (redisUrl) {
    return new Redis(redisUrl, REDIS_OPTIONS);
  }
  return new Redis({ host: 'localhost', port: 6379, ...REDIS_OPTIONS });
}

const redisClientProvider: Provider = {
  provide: REDIS_CLIENT,
  useFactory: (configService: ConfigService) => createRedisProvider(configService),
  inject: [ConfigService],
};

@Global()
@Module({
  imports: [
    ConfigModule,
    BullModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => {
        const redisUrl = configService.get<string>('REDIS_URL');
        return {
          connection: redisUrl
            ? { url: redisUrl, protocol: 2 }
            : { host: 'localhost', port: 6379, protocol: 2 },
        };
      },
      inject: [ConfigService],
    }),
    BullModule.registerQueue(
      { name: 'events' },
      { name: 'dead-letter' },
    ),
  ],
  providers: [
    redisClientProvider,
    EventBusService,
    EventStoreService,
    EventMonitoringService,
    DeadLetterQueueService,
    EventReplayService,
    EventsConsumer,
  ],
  exports: [
    REDIS_CLIENT,
    EventBusService,
    EventStoreService,
    EventMonitoringService,
    DeadLetterQueueService,
    EventReplayService,
    EventsConsumer,
  ],
})
export class EventBusModule {}
