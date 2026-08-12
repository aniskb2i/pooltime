import { Injectable, UnauthorizedException } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { AuthService } from "./auth.service";
import { Strategy } from "passport-local";

@Injectable()
export class LocalStrategy extends PassportStrategy(Strategy) {

    constructor(private authService: AuthService) {
        super();
    }

    async validate(user): Promise<any> {
        const authUser = await this.authService.validateUser(user);
        if (!authUser)
            throw new UnauthorizedException();
        return user;
    }

}