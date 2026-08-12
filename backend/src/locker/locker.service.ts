import { Injectable } from '@nestjs/common';
import { CreateLockerDto } from './dto/create-locker.dto';
import { UpdateLockerDto } from './dto/update-locker.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Locker } from './entities/locker.entity';
import { Repository, UpdateResult } from 'typeorm';
import moment from 'moment';
import { SystemService } from 'src/system/system.service';
import { Controller } from 'src/controller/entities/controller.entity';

@Injectable()
export class LockerService {

  constructor(
    @InjectRepository(Locker) private lockerRepository: Repository<Locker>,
    private readonly systemService: SystemService
  ) { }

  async findAll(): Promise<Locker[]> {
    return await this.lockerRepository.find({ relations: ['controller'], select: { controller: { id: true, controllerTopic: true } } });
  }

  async findOneById(id: number): Promise<Locker> {
    return await this.lockerRepository.findOne({ where: { id: id }, relations: ['controller'], select: { controller: { id: true, controllerTopic: true } } });
  }

  findOneByCodeAndControllerTopic(code: number, controllerTopic: string) {
    const system = this.systemService.findOneByControllerTopic(controllerTopic);
    for (const controller of system.controllers) {
      if (controller.controllerTopic === controllerTopic) {
        const locker = controller.lockers.find(locker => locker.code === code);
        if (locker) return locker;
      }
    }
    return null; // Si aucun casier correspondant n'est trouvé
  }

  async create(createLockerDto: CreateLockerDto): Promise<Locker> {
    const locker = await this.lockerRepository.save(createLockerDto);
    this.systemService.addLocker(createLockerDto.controllerId, locker);
    return locker;
  }

  async update(id: number, updateLockerDto: UpdateLockerDto): Promise<UpdateResult> {
    this.systemService.updateLocker({ ...updateLockerDto, id: id });
    const updateResult = await this.lockerRepository.update(id, updateLockerDto);
    return updateResult;
  }

  async updateStates(states: Record<string, { scale_raw: number, state: string }>, controller: Controller) {
    try {
      // Préparer les mises à jour
      const updates: any[] = [];
      for (const locker of controller.lockers) {
        if (states[locker.code] !== undefined) {
          const newState = states[locker.code]?.state === 'full';
          if (locker.full === !newState) {
            // Ajouter au tableau des mises à jour si l'état a changé
            locker.full = newState;
            updates.push({ locker: locker, scaleRaw: states[locker.code].scale_raw });
          }
        }
      }
      // Effectuer une mise à jour groupée
      if (updates.length > 0) {
        //console.log("Updates", updates.map((update: any) => { return { id: update.locker.id, scaleRaw: update.scaleRaw, full: update.locker.full, time: moment(new Date()).format('HH:mm:ss') } }));
        updates.forEach(async (update) => {
          await this.update(update.locker.id, {
            full: update.locker.full
          });
        });
      }
    } catch (error) {
      const message = `Echec de mise à jour des états des casiers full/empty: ${error.message}`;
      console.error(message);
    }
  }
}
