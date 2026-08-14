import { Controller, Get, Body, Post, Param, Request, Query } from '@nestjs/common';
import { StripeService } from './stripe.service';
import Stripe from 'stripe';
import { Public } from 'src/auth/public.decorator';
import { ImageService } from 'src/image.service';
import { join } from 'path';
import { interpolate } from 'src/utils';
import { Roles } from 'src/auth/roles.decorator';
import { GameSessionService } from 'src/game-session/game-session.service';
import { UpdateGameSessionDto } from 'src/game-session/dto/update-game-session.dto';
import { PaymentService } from 'src/payment/payment.service';
import { UpdatePaymentDto } from 'src/payment/dto/update-payment.dto';
import { SystemService } from 'src/system/system.service';

@Controller('stripe')
export class StripeController {
  constructor(
    private readonly stripeService: StripeService,
    private readonly systemService: SystemService,
    private readonly imageService: ImageService,
    private readonly sessionService: GameSessionService,
    private readonly paymentService: PaymentService
  ) { }

  @Get('transactions')
  async getTransactionsByDate(@Request() req) {
    const gameSessions = await this.sessionService.findByAccount(req.user.accountId);
    if (gameSessions && gameSessions.length > 0) {
      const stripe = await this.stripeService.getStripeInstance(req.user.accountId);
      let response = [];
      for (const gameSession of gameSessions) {
        if (gameSession.stripePaymentIntentId) {
          const pi = await stripe.paymentIntents.retrieve(gameSession.stripePaymentIntentId);
          if (pi && pi.status === "succeeded") {
            const charge: Stripe.Charge = await stripe.charges.retrieve(pi.latest_charge.toString());
            const chargeBalanceTransaction = await stripe.balanceTransactions.retrieve(charge.balance_transaction.toString());
            let paymentUpdate: UpdatePaymentDto = {
              chargeAmount: chargeBalanceTransaction.amount / 100,
              chargeFee: chargeBalanceTransaction.fee / 100,
              chargeNet: chargeBalanceTransaction.net / 100,
              amount: charge.amount_captured / 100,
              refundAmount: (chargeBalanceTransaction.amount - charge.amount_captured) / 100
            } as UpdateGameSessionDto;
            const refunds = await stripe.refunds.list({
              payment_intent: pi.id,
              expand: ['data.balance_transaction']
            });
            if (refunds.data.length > 0) {
              const refundBalanceTransaction = refunds.data[0].balance_transaction as Stripe.BalanceTransaction;
              paymentUpdate.refundFee = Math.abs(refundBalanceTransaction.fee) / 100;
              paymentUpdate.refundNet = Math.abs(refundBalanceTransaction.net) / 100;
              paymentUpdate.amountNet = (charge.amount_captured - chargeBalanceTransaction.fee - refundBalanceTransaction.fee) / 100;
            } else {
              paymentUpdate.refundFee = 0;
              paymentUpdate.refundNet = 0;
              paymentUpdate.amountNet = (charge.amount_captured - chargeBalanceTransaction.fee) / 100;
            }
            await this.sessionService.update(gameSession.id, { amount: paymentUpdate.amount });
            const payments = await this.paymentService.findByGameSession(gameSession.id);
            if (payments && payments.length === 1) {
              this.paymentService.update(payments[0].id, paymentUpdate);
            } else if (payments.length > 1) {
              console.log(`More than one payment for game session n° ${gameSession.id}`);
            }
            response.push(paymentUpdate);
          } else {
            console.log(`Payment intent with id ${pi.id} has status: ${pi.status}, Game session n° ${gameSession.id}`);
          }
        } else {
          console.log(`Payment intent for game session n° ${gameSession.id} not found`);
        }
      }
      return response;
    }
  }

  @Get('events')
  @Roles(['ACCOUNT_ADMIN'])
  async getErrors(@Request() req) {
    const stripe = await this.stripeService.getStripeInstance(req.user.accountId);
    const response = await stripe.events.list({
      limit: 10
    });
    if (response.data)
      return {
        data: response.data,
        hasMore: response.has_more
      }
  }

  @Get('payment-intents')
  @Roles(['ACCOUNT_ADMIN'])
  async getPaymentIntents(@Request() req, @Query('limit') limit: string, @Query('startingAfter') startingAfter?: string) {
    const stripe = await this.stripeService.getStripeInstance(req.user.accountId);
    const response = await stripe.paymentIntents.list({
      limit: limit ? +limit : undefined,
      starting_after: startingAfter || undefined,
      expand: ['data.charges']
    });
    if (response.data)
      return {
        data: response.data,
        hasMore: response.has_more
      }
  }

  @Get('payment-intents/:id')
  @Roles(['ACCOUNT_ADMIN'])
  async getOnePaymentIntent(@Request() req, @Param('id') id: string) {
    const stripe = await this.stripeService.getStripeInstance(req.user.accountId);
    const response = await stripe.paymentIntents.retrieve(id, {
      expand: ['latest_charge']
    });
    if (response)
      return {
        data: response
      }
  }

  @Get('charges')
  @Roles(['ACCOUNT_ADMIN'])
  async getAllCharges(@Request() req) {
    const stripe = await this.stripeService.getStripeInstance(req.user.accountId);
    const response = await stripe.charges.list();
    if (response)
      return {
        data: response
      }
  }

  @Get('charges/:id')
  @Roles(['ACCOUNT_ADMIN'])
  async getCharges(@Request() req, @Param('id') id: string) {
    const stripe = await this.stripeService.getStripeInstance(req.user.accountId);
    const response = await stripe.charges.retrieve(id, {
      expand: ['balance_transaction']
    });
    if (response)
      return {
        data: response
      }
  }

  @Get('refunds')
  @Roles(['ACCOUNT_ADMIN'])
  async getAllRefunds(@Request() req, @Query('chargeId') chargeId?: string) {
    const stripe = await this.stripeService.getStripeInstance(req.user.accountId);
    const response = await stripe.refunds.list({
      charge: chargeId,
      expand: ['data.balance_transaction']
    });
    if (response)
      return {
        data: response
      }
  }

  @Get('balance-transactions')
  @Roles(['ACCOUNT_ADMIN'])
  async getBalanceTransactions(@Request() req, @Param('id') id: string) {
    const stripe = await this.stripeService.getStripeInstance(req.user.accountId);
    const response = await stripe.balanceTransactions.list();
    if (response)
      return {
        data: response
      }
  }

  @Get('balance')
  @Roles(['ACCOUNT_ADMIN'])
  async getBalance(@Request() req) {
    const stripe = await this.stripeService.getStripeInstance(req.user.accountId);
    const response = await stripe.balance.retrieve();
    if (response)
      return {
        data: response
      }
  }

  @Get('payouts')
  @Roles(['ACCOUNT_ADMIN'])
  async getPayouts(@Request() req) {
    const stripe = await this.stripeService.getStripeInstance(req.user.accountId);
    const response = await stripe.payouts.list();
    if (response)
      return {
        data: response
      }
  }

  @Post('cancel-payment-intent')
  @Roles(['ACCOUNT_ADMIN'])
  async cancelPaymentIntent(@Request() req, @Body() data: { id: string }) {
    const stripe = this.stripeService.getStripeInstance(req.user.accountId);
    return (await stripe).paymentIntents.cancel(data.id, { cancellation_reason: "abandoned" });
  }

  @Get('terminal-test')
  @Public()
  async terminalTest() {
    const lockerId = 12;
    const filePath = join(__dirname, '..', '..', 'files', 'screen.jpg');
    const title1 = "Prépaiement accepté";
    const template1 = "Le casier n° {lockerId}  est ouvert. Vous pouvez recupérer les boules et fermer le casier. Passez des bons moments avec nous.";
    const title2 = "Operation terminée";
    const template2 = "Vous avez joué {hours} heure(s) et {minutes} minute(s). Un montant de {amount} € a été débité de votre carte.";
    const message1 = interpolate(template1, { lockerId: 9 });
    const message2 = interpolate(template2, { hours: 1, minutes: 45, amount: 12 });
    const buffer: Buffer = await this.imageService.generateMultilineTextImage(title2, message2, 24, 19, 32, 'success');
    //await writeFile(filePath, Buffer.from(buffer));
    const topic = "topic_PT-BLOIS-LOISIWALLET2";
    this.stripeService.publish(topic, '{ "affiche_img_env": "" }');
    this.stripeService.publish(topic, buffer);
    // Route de test sur un topic écrit en dur: publication brute, sans résolution de protocole
    this.stripeService.publish(topic, JSON.stringify({ ledrvb: [0, 255, 0, 500, 500, 14000] }));
    setTimeout(() => {
      this.stripeService.publish(topic, '{ "affiche_img_nom": "app-logo.jpg" }');
    }, 15000);
  }

  @Post('webhook')
  @Public()
  async handleWebhook(@Body() event: Stripe.Event): Promise<any> {
    switch (event?.type) {
      case "payment_intent.created":
        console.log(`${new Date().toLocaleString()} Payment intent created id: ${event.data.object.id}, amount: ${event.data.object.amount / 100}, status: ${event.data.object.status}`);
        break;
      case 'payment_intent.payment_failed':
        const failedPaymentIntent = event.data.object;
        const error = failedPaymentIntent.last_payment_error;
        this.stripeService.hanldePaymentIntentFailedError(event.data.object.metadata.terminalId, error);
        break;
      case "payment_intent.succeeded":
        console.log(`${new Date().toLocaleString()} Payment intent succeeded id: ${event.data.object.id}, amount: ${event.data.object.amount / 100}, amount received: ${event.data.object.amount_received / 100}, status: ${event.data.object.status}`);
        await this.stripeService.displayPaymentSuccedMessage(event.data.object.metadata.terminalId, event.data.object.metadata.hours, event.data.object.metadata.minutes, event.data.object.metadata.amount);
        this.stripeService.updateSessionAmountsData(event.data.object.metadata.terminalId, event.data.object.id, event.data.object.amount_received, event.data.object.latest_charge.toString());
        break;
      case "charge.succeeded":
        console.log(`${new Date().toLocaleString()} Charge succeeded amount: ${event.data.object.amount / 100}`);
        const succeedCharge = event.data.object as Stripe.Charge;
        const sc_metadata_terminalId = succeedCharge.metadata.terminalId;
        const sc_paymentIntentId = succeedCharge.payment_intent as string;
        const sc_fingerprint = succeedCharge.payment_method_details.card_present.fingerprint;
        setTimeout(async () => {
          await this.stripeService.handleNewGameSession(sc_metadata_terminalId, sc_paymentIntentId, sc_fingerprint);
        }, 1000);
        break;
      case 'terminal.reader.action_succeeded':
        console.log(`${new Date().toLocaleString()}  Terminal.reader.action_succeeded ${event.data.object.action.type}`);
        const system = this.systemService.findOneByTerminalId(event.data.object.id);
        if (event.data.object.action.type === "process_setup_intent") {
          try {
            const paymentMethodId = event.data.object.action.process_setup_intent.generated_card;
            setTimeout(async () => {
              await this.stripeService.retriveFingerprint(system, paymentMethodId);
            }, 2000);
          } catch (error) {
            console.log(`${new Date().toLocaleString()} Erreur setupIntent: ${error}`);
          }
        }
        break;
      case 'terminal.reader.action_failed':
        console.log(`${new Date().toLocaleString()} Action échouée sur terminal: ${event.data.object.action.type}`);
        const system2 = this.systemService.findOneByTerminalId(event.data.object.id);
        if (event.data.object.action.failure_message.startsWith("Card Present")) {
          console.log(`${new Date().toLocaleString()} Tentative de paiement par mobile échouée`);
          this.stripeService.displayMessage(system2, "Veuillez utiliser une carte bacaire svp!");
        } else {
          this.stripeService.displayMessage(system2, "Une erreur est survenue. Réessayer plus tard!");
        }
        break;
      default:
        console.log(`${new Date().toLocaleString()} Autre évènement stripe: ${event.type}`);
    }
    // Return a response to acknowledge receipt of the event
    return { received: true };
  }
}
