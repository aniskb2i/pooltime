import { Injectable } from '@nestjs/common';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Payment } from './entities/payment.entity';
import { Repository, UpdateResult } from 'typeorm';
import { UpdatePaymentDto } from './dto/update-payment.dto';

@Injectable()
export class PaymentService {

  constructor(
    @InjectRepository(Payment) private readonly paymentRepository: Repository<Payment>
  ) { }

  async create(createPaymentDto: CreatePaymentDto): Promise<Payment> {
    return await this.paymentRepository.save(createPaymentDto);
  }

  async findAll() {
    return await this.paymentRepository.find();
  }

  async findOne(id: number) {
    return await this.paymentRepository.findOne({ where: { id: id } });
  }

  async findByGameSession(id: number) {
    return await this.paymentRepository.find({ where: { gameSession: { id: id }, paymentMethod: { id: 1 } } });
  }

  async update(id: number, updatePaymentDto: UpdatePaymentDto): Promise<UpdateResult> {
    return await this.paymentRepository.update(id, updatePaymentDto);
  }
}
