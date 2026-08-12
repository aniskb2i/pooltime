import { Injectable } from '@nestjs/common';
import { CreateControllerDto } from './dto/create-controller.dto';
import { UpdateControllerDto } from './dto/update-controller.dto';
import { Controller } from './entities/controller.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { DeleteResult, Repository, UpdateResult } from 'typeorm';
import { SystemService } from 'src/system/system.service';

@Injectable()
export class ControllerService {

  constructor(
    @InjectRepository(Controller) private controllerRepository: Repository<Controller>
  ) { }

  async create(createControllerDto: CreateControllerDto): Promise<Controller> {
    return await this.controllerRepository.save(createControllerDto);
  }

  async findAll(): Promise<Controller[]> {
    return await this.controllerRepository.find();
  }

  async findBySystem(systemId: number): Promise<Controller[]> {
    return await this.controllerRepository.find({ where: { system: { id: systemId } } })
  }

  async findOneById(id: number): Promise<Controller> {
    return await this.controllerRepository.findOne({ where: { id: id } });
  }

  async findOneByTopic(topic: string): Promise<Controller> {
    return await this.controllerRepository.findOne({ where: { controllerTopic: topic } });
  }

  async findOneByLockerId(lockerId: number): Promise<Controller> {
    return await this.controllerRepository.findOne({ where: { lockers: { id: lockerId } } });
  }

  async update(id: number, updateControllerDto: UpdateControllerDto): Promise<UpdateResult> {
    return await this.controllerRepository.update(id, updateControllerDto);
  }

  async remove(id: number): Promise<DeleteResult> {
    return await this.controllerRepository.delete({ id: id });
  }
}
