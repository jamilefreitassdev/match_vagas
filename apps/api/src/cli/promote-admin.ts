import 'reflect-metadata';
import dataSource from '../database/data-source.js';
import { User, UserRole } from '../modules/users/user.entity.js';

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error('Uso: npm run user:promote -- <email>');
  process.exit(1);
}

await dataSource.initialize();
const result = await dataSource
  .getRepository(User)
  .update({ email }, { role: UserRole.Admin });
await dataSource.destroy();

if (!result.affected) {
  console.error(`Nenhum usuário encontrado com o e-mail ${email}`);
  process.exit(1);
}
console.log(`${email} agora é administrador`);
