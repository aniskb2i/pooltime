
import { ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { IS_PUBLIC_KEY } from './public.decorator';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {

  constructor(private reflector: Reflector, private configService: ConfigService) {
    super();
  }

  canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      const request = context.switchToHttp().getRequest<Request>();
      const apiKey = request.headers['x-api-key'];
      const validApiKey = this.configService.get<string>('APP_API_KEY') || "mkz9lO6Jme4tNOhVt2IeNmuUBgkiT5V";
      if (apiKey === validApiKey || request.url === "/api/stripe/webhook" /*|| request.url.startsWith("/api/devices/ppass/makePayment")*/) {
        return true;
      }

      throw new UnauthorizedException('Invalid API KEY');
    }
    return super.canActivate(context);
  }
}
