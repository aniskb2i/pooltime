import { Injectable } from '@nestjs/common';
import { CreateCardDto } from './dto/create-card.dto';
import { UpdateCardDto } from './dto/update-card.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Card } from './entities/card.entity';
import { DeleteResult, Repository, UpdateResult } from 'typeorm';

@Injectable()
export class CardService {

  constructor(
    @InjectRepository(Card) private cardRepository: Repository<Card>
  ) { }

  async create(createCardDto: CreateCardDto): Promise<Card> {
    return await this.cardRepository.save(createCardDto);
  }

  async findAll(): Promise<Card[]> {
    return await this.cardRepository.find();
  }

  async findBySystem(systemId: number): Promise<Card[]> {
    return await this.cardRepository.find({ where: { system: { id: systemId } } });
  }

  async findOneById(id: number): Promise<Card> {
    return await this.cardRepository.findOneBy({ id: id });
  }

  async findOneByRfidCode(rfidCode: string): Promise<Card> {
    return await this.cardRepository.findOneBy({ code: rfidCode });
  }

  async update(id: number, updateCardDto: UpdateCardDto): Promise<UpdateResult> {
    return await this.cardRepository.update(id, updateCardDto);
  }

  async remove(id: number): Promise<DeleteResult> {
    return await this.cardRepository.delete({ id: id });
  }
}
