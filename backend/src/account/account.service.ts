import { Injectable } from '@nestjs/common';
import { CreateAccountDto } from './dto/create-account.dto';
import { UpdateAccountDto } from './dto/update-account.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Account } from './entities/account.entity';
import { DeleteResult, Repository, UpdateResult } from 'typeorm';

@Injectable()
export class AccountService {

  constructor(
    @InjectRepository(Account) private readonly accountRepository: Repository<Account>
  ) { }

  async create(createAccountDto: CreateAccountDto): Promise<Account> {
    return await this.accountRepository.save(createAccountDto);
  }

  async findAll(): Promise<Account[]> {
    return await this.accountRepository.find();
  }

  async findOneById(id: number): Promise<Account> {
    return await this.accountRepository.findOne({ where: { id: id } });
  }

  async update(id: number, updateAccountDto: UpdateAccountDto): Promise<UpdateResult> {
    return await this.accountRepository.update(id, updateAccountDto);
  }

  async remove(id: number): Promise<DeleteResult> {
    return await this.accountRepository.delete({ id: id });
  }
}
