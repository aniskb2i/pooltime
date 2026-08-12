import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { StripeModule } from './stripe/stripe.module';
import { LockerModule } from './locker/locker.module';
import { GameSessionModule } from './game-session/game-session.module';
import { LogModule } from './log/log.module';
import { UserModule } from './user/user.module';
import { CardModule } from './card/card.module';
import { APP_GUARD } from '@nestjs/core';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { RolesGuard } from './auth/roles.guard';
import { AuthModule } from './auth/auth.module';
import { CacheModule } from '@nestjs/cache-manager';
import { PaymentMethodModule } from './payment-method/payment-method.module';
import { PaymentModule } from './payment/payment.module';
import { AccountModule } from './account/account.module';
import { ServeStaticModule } from '@nestjs/serve-static';
import { join } from 'path';
import { ImageService } from './image.service';
import { ReportModule } from './report/report.module';
import { ScheduleModule } from '@nestjs/schedule';
import { SystemModule } from './system/system.module';
import { ControllerModule } from './controller/controller.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env'
    }),
    TypeOrmModule.forRootAsync({
      imports: [
        ConfigModule,
        ScheduleModule.forRoot()
      ],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'mysql',
        url: configService.get('DATABASE_URL'),
        synchronize: configService.get<string>('DATABASE_SYNCHRONIZE') === 'true' ? true : false,
        autoLoadEntities: true,
        bigNumberStrings: true,
        logging: false
      }),
      // dataSource receives the configured DataSourceOptions and returns a Promise<DataSource>.
      dataSourceFactory: async (options) => {
        const dataSource = await new DataSource(options).initialize();
        return dataSource;
      },
    }),
    CacheModule.register({
      isGlobal: true,
      ttl: 3600000, // 3 600 000 milliseconds (1 hour)
      max: 100, // maximum number of items in cache 
    }),
    ServeStaticModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        return [
          {
            rootPath: join(__dirname, configService.get<string>('NODE_ENV') === 'development' ? '/..' : '', 'files'),
            serveRoot: '/files',
            exclude: ['/api/(.*)'],
          },
        ];
      }
    }),
    AuthModule,
    AccountModule,
    StripeModule,
    LockerModule,
    GameSessionModule,
    LogModule,
    UserModule,
    CardModule,
    PaymentMethodModule,
    PaymentModule,
    ReportModule,
    SystemModule,
    ControllerModule
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
    ImageService
  ],
})
export class AppModule { }
