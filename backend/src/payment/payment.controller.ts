import { Controller, Get, Post, Body, Param, HttpException, HttpStatus } from '@nestjs/common';
import { PaymentService } from './payment.service';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { GameSessionService } from 'src/game-session/game-session.service';
import { PaymentMethodService } from 'src/payment-method/payment-method.service';
import { CardStatus, LockerStatus, SessionStatus } from 'src/types';
import { CardService } from 'src/card/card.service';
import { Roles } from 'src/auth/roles.decorator';
import { LockerService } from 'src/locker/locker.service';
import { StripeService } from 'src/stripe/stripe.service';
import { calculateAmount } from 'src/utils';
import { UpdateGameSessionDto } from 'src/game-session/dto/update-game-session.dto';
import { SystemService } from 'src/system/system.service';

@Controller('payments')
@Roles(['SUPER_ADMIN', 'ACCOUNT_ADMIN', 'SUPERVISOR'])
export class PaymentController {
  constructor(
    private readonly paymentService: PaymentService,
    private readonly gameSessionService: GameSessionService,
    private readonly systemService: SystemService,
    private readonly paymentMethodService: PaymentMethodService,
    private readonly cardService: CardService,
    private readonly lockerService: LockerService,
    private readonly stripeService: StripeService,
  ) { }

  @Post()
  async create(@Body() paymentData: { gameSessionId: number, payments: any[] }) {
    try {
      console.log("Payments", paymentData.payments);
      const gameSession = await this.gameSessionService.findOne(paymentData.gameSessionId);
      let success = true;
      paymentData.payments.forEach(async (payment: any) => {
        const paymentMethod = await this.paymentMethodService.findOne(payment.paymentMethod.id);
        const createPaymentDto = new CreatePaymentDto();
        createPaymentDto.amount = payment.amount;
        createPaymentDto.amountNet = payment.amount;
        createPaymentDto.gameSession = gameSession;
        createPaymentDto.paymentMethod = paymentMethod;
        createPaymentDto.cashable = paymentMethod.cashable;
        const result = await this.paymentService.create(createPaymentDto);
        if (!result.id) success = false;
      });
      if (success) {
        await this.gameSessionService.update(gameSession.id, { status: SessionStatus.COMPLETED });
        await this.cardService.update(gameSession.card.id, { status: CardStatus.AVAILABLE });
        await this.lockerService.update(gameSession.locker.id, { status: LockerStatus.FREE });
        return ({ success: true, message: 'Payment created successfully.' });
      }
    } catch (error) {
      console.log("Echec d'enregistrement des paiements");
      return ({ error: true, message: error.message });
    }
  }

  @Post('finalize-session')
  async finalizeSession(@Body() data: { sessionId: number, amount: number, action: string }) {
    try {
      console.log("Finalize session with data", data);
      let datetime = new Date();
      const gameSession = await this.gameSessionService.findOne(data.sessionId);
      if (gameSession.endDatetime)
        datetime = gameSession.endDatetime;
      //const accountSettings = await this.settingsService.getSettingsByAccount(gameSession.locker.controller.system.account.id);
      const systemSettings = await this.systemService.getSystemSettingsById(gameSession.locker.controller.system.id);
      const amount = calculateAmount(gameSession.startDatetime, datetime, systemSettings);
      let metadata = {
        gameSessionId: gameSession.id,
        amount: amount.amount,
        duration: amount.duration,
        hours: amount.hours,
        minutes: amount.minutes,
        lockerId: gameSession.locker.id
      };
      let updateGameSessionDto = new UpdateGameSessionDto();
      updateGameSessionDto = {
        closingMode: data.action,
      }
      if (data.action === 'normal') {
        updateGameSessionDto = {
          ...updateGameSessionDto,
          status: SessionStatus.COMPLETED,
        }
      } else if (data.action === 'cancel') {
        if (gameSession.stripePaymentIntentId) {
          const paymentIntent = await this.stripeService.getPaymentIntent(gameSession.locker.controller.system.account.id, gameSession.stripePaymentIntentId);
          console.log("Payment intent status", paymentIntent.status);
          if (paymentIntent.status !== 'canceled' && paymentIntent.status !== 'succeeded') {
            const pi = await this.stripeService.cancelPaymentIntent(gameSession.locker.controller.system.account.id, gameSession.stripePaymentIntentId, 'abandoned');
            if (pi === undefined) return { success: false };
          }
        }
        updateGameSessionDto = {
          ...updateGameSessionDto,
          endDatetime: datetime,
          duration: amount.duration,
          amount: 0,
          status: SessionStatus.CANCELED,
        }
      } else {
        updateGameSessionDto = {
          ...updateGameSessionDto,
          endDatetime: datetime,
          duration: amount.duration,
          status: SessionStatus.COMPLETED,
        }
        let amountToCapture = undefined;
        if (data.action === 'caution_debit') {
          amountToCapture = gameSession.reservedAmount;
          metadata = {
            ...metadata,
            gameSessionId: gameSession.id,
            amount: amountToCapture,
            lockerId: gameSession.locker.id
          };
          console.log("Caution debit amount to capture", amountToCapture);
          const paymentIntent = await this.stripeService.capturePaymentIntent(gameSession.locker.controller.system.account.id, gameSession.stripePaymentIntentId, { mode: 'forced', ...metadata });
          if (paymentIntent === undefined) {
            console.log("payment intent undefined")
            return { success: false };
          }
          updateGameSessionDto.amount = gameSession.reservedAmount;
        } else {
          if (data.action === 'time_played')
            amountToCapture = amount.amount;
          else if (data.action === 'custom_amount')
            amountToCapture = data.amount;
          if (amountToCapture) {
            metadata = {
              ...metadata,
              amount: amountToCapture,
              duration: amount.duration,
              hours: amount.hours,
              minutes: amount.minutes,
            }
            console.log("Meta Data", metadata);
            const paymentIntent = await this.stripeService.capturePaymentIntent(gameSession.locker.controller.system.account.id, gameSession.stripePaymentIntentId, { ...metadata, mode: 'forced' }, amountToCapture);
            if (paymentIntent === undefined) return { success: false };
          } else {
            console.log("Erreur lors de la capture du paiement 2");
            return { success: false };
          }
        }
        updateGameSessionDto.amount = amountToCapture;
        /*const stripePaymentMethod = await this.paymentMethodService.findOne(1);
        createPaymentDto = {
          amount: amountToCapture,
          gameSession: gameSession,
          paymentMethod: stripePaymentMethod,
          cashable: true
        };
        const payment = await this.paymentService.create(createPaymentDto);
        if (!payment) return { success: false };*/
      }
      const updateSessionResult = await this.gameSessionService.update(gameSession.id, updateGameSessionDto);
      const updateLockerResult = await this.lockerService.update(gameSession.locker.id, { status: LockerStatus.FREE });
      if (updateSessionResult.affected === 1 && updateLockerResult.affected === 1)
        return { success: true };
      else
        return { success: false };
    } catch (error) {
      console.log("Erreur lors du paiement", error.message);
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  @Get()
  async findAll() {
    return await this.paymentService.findAll();
  }

  /*@Get('unit-amount')
  async calculateAmount() {
    return this.paymentService.getUnitAmount();
  }*/

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return await this.paymentService.findOne(+id);
  }
}
