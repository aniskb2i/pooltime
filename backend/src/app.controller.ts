import { Body, Controller, Get, HttpException, HttpStatus, Param, Patch, Post, Request } from '@nestjs/common';
import { AppService } from './app.service';
import { StripeService } from './stripe/stripe.service';
import { Public } from './auth/public.decorator';
import { getCurrentDatetime, interpolate } from './utils';
import { ImageService } from './image.service';
import { Roles } from './auth/roles.decorator';
import { SystemService } from './system/system.service';
import { LockerService } from './locker/locker.service';
import { LockerStatus, UserRole } from './types';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly stripeService: StripeService,
    private readonly imageService: ImageService,
    private readonly systemService: SystemService,
    private readonly lockerService: LockerService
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

  /**
   * Change l'état d'exploitation d'un casier: activation et mise hors service.
   *
   * Exposée ici et non sur `/lockers` parce qu'elle doit **réémettre les LEDs** juste après, ce qui
   * demande `StripeService` — `LockerModule` ne peut pas l'injecter sans créer un cycle de modules.
   * Même raison que `open-locker/:id` ci-dessous.
   */
  @Patch('lockers/:id/state')
  @Roles(['SUPER_ADMIN', 'ACCOUNT_ADMIN', 'SUPERVISOR'])
  async updateLockerState(@Request() req, @Param('id') id: string, @Body() body: { enabled?: boolean, status?: LockerStatus }) {
    const lockerId = +id;
    const locker = this.systemService.findLockerByLockerId(lockerId);
    if (!locker)
      throw new HttpException(`Casier introuvable (id: ${id})`, HttpStatus.NOT_FOUND);

    // La mise hors service est une décision d'exploitation, réservée au SUPER_ADMIN. Le contrôle
    // est ici et pas seulement dans le menu de la console: rien n'empêche un appel direct.
    if (body.status !== undefined && req.user.role !== UserRole.SUPER_ADMIN)
      throw new HttpException("Seul un SUPER_ADMIN peut changer le statut d'un casier.", HttpStatus.FORBIDDEN);
    // Un casier réservé porte une partie en cours: le retirer couperait le client de son plateau.
    if (locker.status === LockerStatus.RESERVED && (body.status === LockerStatus.DAMAGED || body.enabled === false))
      throw new HttpException({
        error: true,
        code: 'LOCKER_RESERVED',
        message: `Le casier n° ${locker.code} porte une partie en cours: attendez sa fin avant de le retirer de l'exploitation.`
      }, HttpStatus.CONFLICT);

    try {
      const changes: any = {};
      if (body.enabled !== undefined) changes.enabled = body.enabled;
      if (body.status !== undefined) changes.status = body.status;
      await this.lockerService.update(lockerId, changes);
      // La LED doit suivre immédiatement: éteinte si le casier sort de l'exploitation.
      this.stripeService.refreshLedsForLocker(lockerId);
      console.log(getCurrentDatetime(), `Casier n° ${locker.code} (id: ${lockerId}) mis à jour: ${JSON.stringify(changes)}`);
      return { success: true };
    } catch (error) {
      throw new HttpException(`Echec de mise à jour du casier n° ${locker.code}: ${error.message}`, HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  @Post('open-locker/:id')
  @Roles(['SUPER_ADMIN', 'ACCOUNT_ADMIN', 'SUPERVISOR'])
  async openLocker(@Param('id') id: string) {
    // Aucun ValidationPipe global: un paramètre de route arrive toujours en chaîne, quel que soit
    // le type déclaré. La convertir ici évite de propager une chaîne là où un nombre est attendu.
    const lockerId = +id;
    const system = this.systemService.findOneByLockerId(lockerId);
    if (system && !this.systemService.isOperational(system))
      throw new HttpException(`Meuble ${system.code} hors exploitation: ouverture du casier impossible.`, HttpStatus.CONFLICT);
    try {
      const locker = this.systemService.findLockerByLockerId(lockerId);
      console.log(getCurrentDatetime(), `Ouverture manuelle du casier n° ${locker.code} (id: ${lockerId})`);
      await this.stripeService.forceOpenLocker(lockerId);
    } catch (error) {
      throw new HttpException(error.message, HttpStatus.REQUEST_TIMEOUT);
    }

  }

}
