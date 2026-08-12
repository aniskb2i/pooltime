import { Injectable } from '@nestjs/common';
import { CreatePaymentMethodDto } from './dto/create-payment-method.dto';
import { UpdatePaymentMethodDto } from './dto/update-payment-method.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { DeleteResult, Repository, UpdateResult } from 'typeorm';
import { PaymentMethod } from './entities/payment-method.entity';

@Injectable()
export class PaymentMethodService {

  constructor(
    @InjectRepository(PaymentMethod) private paymentMethodRepository: Repository<PaymentMethod>
  ) { }

  async create(createPaymentMethodDto: CreatePaymentMethodDto): Promise<PaymentMethod> {
    return await this.paymentMethodRepository.save(createPaymentMethodDto);
  }

  async findAll() {
    return await this.paymentMethodRepository.find({ order: { order: 'ASC' } });
  }

  async findAllVisible() {
    return await this.paymentMethodRepository.find({ where: { visible: true }, order: { order: 'ASC' } });
  }

  async findOne(id: number): Promise<PaymentMethod> {
    return await this.paymentMethodRepository.findOne({ where: { id: id } });
  }

  async update(id: number, updatePaymentMethodDto: UpdatePaymentMethodDto): Promise<UpdateResult> {
    return await this.paymentMethodRepository.update(id, updatePaymentMethodDto);
  }

  async remove(id: number): Promise<DeleteResult> {
    return await this.paymentMethodRepository.delete({ id: id });
  }
}
