import { Injectable } from '@nestjs/common';
import { CreateControllerDto } from './dto/create-controller.dto';
import { UpdateControllerDto } from './dto/update-controller.dto';
import { Controller } from './entities/controller.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { DeleteResult, Repository, UpdateResult } from 'typeorm';

@Injectable()
export class ControllerService {

  constructor(
    @InjectRepository(Controller) private controllerRepository: Repository<Controller>
  ) { }

  async create(createControllerDto: CreateControllerDto): Promise<Controller> {
    const controller = await this.controllerRepository.save(createControllerDto);
    // Rechargé avec ses relations: l'entité renvoyée par save() n'a pas de tableau lockers,
    // que le cache de SystemService et les handlers MQTT parcourent pourtant en synchrone.
    return await this.controllerRepository.findOne({ where: { id: controller.id }, relations: ['lockers'] });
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
