import { Controller, Get, Post, Body, Patch, Param, Delete, Request } from '@nestjs/common';
import { PaymentMethodService } from './payment-method.service';
import { CreatePaymentMethodDto } from './dto/create-payment-method.dto';
import { UpdatePaymentMethodDto } from './dto/update-payment-method.dto';
import { Roles } from 'src/auth/roles.decorator';
import { DeleteResult, UpdateResult } from 'typeorm';
import { PaymentMethod } from './entities/payment-method.entity';

@Controller('payment-methods')
export class PaymentMethodController {
  constructor(private readonly paymentMethodService: PaymentMethodService) { }

  @Post()
  @Roles(['SUPER_ADMIN'])
  async create(@Body() createPaymentMethodDto: CreatePaymentMethodDto): Promise<PaymentMethod> {
    try {
      return await this.paymentMethodService.create(createPaymentMethodDto);
    } catch (error) {
      const message = `Echec de création du paymentMethod: ${error.message}`;
      console.log(message);
      throw new Error(message);
    }
  }

  @Get()
  @Roles(['SUPER_ADMIN', 'ACCOUNT_ADMIN', 'SYSTEM_ADMIN', 'SUPERVISOR'])
  async findAll(@Request() req): Promise<PaymentMethod[]> {
    try {
      return await this.paymentMethodService.findAll();
    } catch (error) {
      const message = `Echec de recupération de la liste des systèmes: ${error.message}`;
      console.log(message);
      throw new Error(message);
    }
  }

  @Get('visible')
  @Roles(['SUPER_ADMIN', 'ACCOUNT_ADMIN', 'SYSTEM_ADMIN', 'SUPERVISOR'])
  async findVisiblePaymentMethods(): Promise<PaymentMethod[]> {
    try {
      return await this.paymentMethodService.findAllVisible();
    } catch (error) {
      const message = `Echec de recupération des méthodes de paiement visibles: ${error.message}`;
      console.log(message);
      throw new Error(message);
    }
  }

  @Get(':id')
  @Roles(['SUPER_ADMIN', 'ACCOUNT_ADMIN', 'SYSTEM_ADMIN', 'SUPERVISOR'])
  async findOne(@Param('id') id: string): Promise<PaymentMethod> {
    try {
      return await this.paymentMethodService.findOne(+id);
    } catch (error) {
      const message = `Echec de recupération du paymentMethod avec id ${id}: ${error.message}`;
      console.log(message);
      throw new Error(message);
    }
  }

  @Patch(':id')
  @Roles(['SUPER_ADMIN'])
  async update(@Param('id') id: string, @Body() updatePaymentMethodDto: UpdatePaymentMethodDto): Promise<UpdateResult> {
    try {
      return await this.paymentMethodService.update(+id, updatePaymentMethodDto);
    } catch (error) {
      const message = `Echec de mise à jour du paymentMethod avec id ${id}: ${error.message}`;
      console.log(message);
      throw new Error(message);
    }
  }

  @Delete(':id')
  @Roles(['SUPER_ADMIN'])
  async remove(@Param('id') id: string): Promise<DeleteResult> {
    try {
      return await this.paymentMethodService.remove(+id);
    } catch (error) {
      const message = `Echec de supression du paymentMethod avec id ${id}: ${error.message}`;
      console.log(message);
      throw new Error(message);
    }
  }
}
