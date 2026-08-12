import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { join } from 'path';

/**
 * Configure Fontconfig for canvas library (fixes "Cannot load default config file" error)
 *
 * Since canvas 2.10+, the library requires explicit Fontconfig configuration
 * on environments without a default system Fontconfig setup.
 *
 * This configuration works on both Windows and Linux by:
 * - Using a cross-platform fonts.conf file
 * - Auto-detecting the correct path based on NODE_ENV
 * - Supporting both development and production modes
 */
const isDevelopment = process.env.NODE_ENV === 'development';
const configPath = isDevelopment ? join(__dirname, '..') : __dirname;
const fontsConfPath = join(configPath, 'fonts.conf');

process.env.FONTCONFIG_PATH = process.env.FONTCONFIG_PATH || configPath;
process.env.FONTCONFIG_FILE = process.env.FONTCONFIG_FILE || fontsConfPath;

console.log(`Fontconfig initialized: ${fontsConfPath}`);

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api');

  //Enable CORS
  app.enableCors({
    origin: "*",
    methods: "GET,HEAD,PUT,PATCH,POST,DELETE"
  })

  //Integration du plugin Swagger--------------------------
  const config = new DocumentBuilder()
    .setTitle('PoolTime REST API')
    .setDescription('REST API for PoolTime server application')
    .setVersion('1.0')
    .addTag('Routes')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api', app, document);
  const port = process.env.PORT || 4242;
  await app.listen(port, () => {
    console.log(`Application is listening on port ${port}.`);
  });
}
bootstrap();
