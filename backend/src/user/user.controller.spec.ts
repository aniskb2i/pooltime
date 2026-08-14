import { UserController } from './user.controller';
import { UserRole } from 'src/types';

/**
 * Ce test garde une correction de sécurité: `GET /users/:id` renvoyait le compte client entier,
 * `stripe_secret_key` comprise, parce que `UserService.findOne()` charge la relation `account`
 * sans restriction. Le mot de passe haché sortait de la même façon, sur toutes les routes.
 *
 * Il remplace l'échafaudage `nest g resource`, qui ne vérifiait que `toBeDefined()` et échouait
 * faute de dépendances simulées.
 */
describe('UserController — secrets masqués dans les réponses', () => {

  const compte: any = {
    id: 7,
    companyName: 'Billard du Centre',
    stripeSecretKey: 'sk_live_NE_DOIT_JAMAIS_SORTIR',
    email: 'contact@exemple.fr'
  };

  const utilisateur: any = {
    id: 3,
    username: 'jdupont',
    password: '$2a$10$hachageBcryptQuiNeDoitPasSortir',
    firstName: 'Jean',
    lastName: 'Dupont',
    role: UserRole.ACCOUNT_ADMIN,
    account: compte
  };

  const userService: any = {
    findOne: async () => utilisateur,
    findAll: async () => [utilisateur],
    findByAccount: async () => [utilisateur],
  };

  const controller = new UserController(userService);

  it('GET /users/:id ne renvoie ni le mot de passe ni la clé Stripe', async () => {
    const response: any = await controller.findOne('3');
    expect(response.password).toBeUndefined();
    expect(JSON.stringify(response)).not.toContain('sk_live');
    expect(response.account).toEqual({ id: 7, companyName: 'Billard du Centre' });
  });

  it('conserve les champs utiles', async () => {
    const response: any = await controller.findOne('3');
    expect(response).toMatchObject({
      id: 3,
      username: 'jdupont',
      firstName: 'Jean',
      lastName: 'Dupont',
      role: UserRole.ACCOUNT_ADMIN
    });
  });

  it('masque aussi chaque ligne de la liste', async () => {
    const response: any = await controller.findAll({ user: { role: UserRole.SUPER_ADMIN } });
    expect(response).toHaveLength(1);
    expect(response[0].password).toBeUndefined();
    expect(JSON.stringify(response)).not.toContain('sk_live');
  });

  it('ne casse pas sur un utilisateur introuvable', async () => {
    const controllerVide = new UserController({ findOne: async () => null } as any);
    await expect(controllerVide.findOne('999')).resolves.toBeNull();
  });
});
