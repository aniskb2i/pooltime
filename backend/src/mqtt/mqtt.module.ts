import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MqttService } from './mqtt.service';

/**
 * N'importe que `ConfigModule`, et c'est délibéré: le transport ne doit dépendre d'aucun module
 * métier, sous peine de recréer le cycle que cette extraction supprime. Aucun `forwardRef` ici.
 */
@Module({
  imports: [ConfigModule],
  providers: [MqttService],
  exports: [MqttService]
})
export class MqttModule { }
