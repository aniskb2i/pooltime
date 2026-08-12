import { Controller, Get, HttpException, HttpStatus, Param, Post } from '@nestjs/common';
import { AppService } from './app.service';
import { StripeService } from './stripe/stripe.service';
import { Public } from './auth/public.decorator';
import { getCurrentDatetime, interpolate } from './utils';
import { ImageService } from './image.service';
import { Roles } from './auth/roles.decorator';
import { SystemService } from './system/system.service';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly stripeService: StripeService,
    private readonly imageService: ImageService,
    private readonly systemService: SystemService
  ) { }

  @Get('test-device-image')
  @Public()
  async testDeviceImage() {
    const template = `Une caution de {caution} € sera bloquée. À la fin de la partie, vous paierez uniquement la durée jouée ({unitAmountValue} €/h). Minimum facturable: {minAmount} €`;
    const message = interpolate(template, { caution: 50, unitAmountValue: 15, minAmount: '8.00' });
    const title = "A l'étape suivante";
    const buffer: Buffer = await this.imageService.generateMultilineTextImageWithButtons(title, message, 18, 35, 'confirm', 'cancel', 'info');
    this.stripeService.publish('nextvd/PZ1DEV001', '{ "affiche_img_env": "" }');
    this.stripeService.publish('nextvd/PZ1DEV001', buffer);
  }

  @Post('open-locker/:id')
  @Roles(['SUPER_ADMIN', 'ACCOUNT_ADMIN', 'SUPERVISOR'])
  async openLocker(@Param('id') id: number) {
    const system = this.systemService.findOneByLockerId(id);
    if (system && !this.systemService.isOperational(system))
      throw new HttpException(`Meuble ${system.code} hors exploitation: ouverture du casier impossible.`, HttpStatus.CONFLICT);
    try {
      const locker = this.systemService.findLockerByLockerId(id);
      console.log(getCurrentDatetime(), `Ouverture manuelle du casier n° ${locker.code} (id: ${id})`);
      await this.stripeService.forceOpenLocker(id);
    } catch (error) {
      throw new HttpException(error.message, HttpStatus.REQUEST_TIMEOUT);
    }

  }

}
