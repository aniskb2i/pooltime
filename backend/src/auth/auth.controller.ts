import { Controller, Post, Request, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service';
import { Public } from './public.decorator';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthDto } from './auth.dto';

@Public()
@Controller('auth')
@ApiTags('Auth')
export class AuthController {

  constructor(private authService: AuthService) { };

  @Post('')
  @ApiOperation({ summary: "Authentification" })
  @ApiBody({ type: AuthDto })
  async login(@Request() req) {
    return this.authService.login(req.body);
  }
}
