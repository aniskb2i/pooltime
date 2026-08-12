import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { UserService } from 'src/user/user.service';
import { User } from 'src/user/entities/user.entity';

@Injectable()
export class AuthService {

    constructor(private userService: UserService, private jwtService: JwtService, private configService: ConfigService) { };

    async validateUser(user): Promise<User> {
        const authUser = await this.userService.findOneByUsername(user.username);
        if (authUser) {
            const isMatch = await bcrypt.compare(user.password, authUser.password);
            if (isMatch)
                return authUser;
        }
        return null;
    }
    async login(user: any) {
        try {
            const authUser = await this.validateUser(user);
            if (!authUser)
                return new HttpException("Echec d'authentification! Verifiez vos identifiants.", HttpStatus.UNAUTHORIZED);
            console.log(`AuthUser: id: ${authUser.id}, full name: ${authUser.fullName}, role:${authUser.role}`);
            return {
                accessToken: this.jwtService.sign(
                    {
                        username: authUser.username,
                        sub: authUser.id,
                        role: authUser.role,
                        systemId: authUser.system?.id || null,
                        accountId: authUser.account.id
                    },
                    {
                        secret: this.configService.get('JWT_SECRET_KEY'),
                        expiresIn: this.configService.get('JWT_EXPIRATION')
                    }
                ),
                firstName: authUser.firstName,
                lastName: authUser.lastName,
                fullName: authUser.fullName,
                username: authUser.username,
                role: authUser.role,
                systemId: authUser.system?.id || null,
                accountId: authUser.account.id
            };
        } catch (error) {
            console.log(error);
        }
    }
    /*async refreshTokens(userId: number, refreshToken: string) {
        const user = await this.usersService.findOneById(userId);
        if (!user || !user.refreshToken)
          throw new ForbiddenException('Access Denied');
        const refreshTokenMatches = await argon2.verify(
          user.refreshToken,
          refreshToken,
        );
        if (!refreshTokenMatches) throw new ForbiddenException('Access Denied');
        const tokens = await this.getTokens(user.id, user.username);
        await this.updateRefreshToken(user.id, tokens.refreshToken);
        return tokens;
      }*/

}
