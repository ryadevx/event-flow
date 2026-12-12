import {
  ConflictException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { KafkaTopics } from '@event-ticketing/shared';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import {
  OUTBOX_WRITER,
  type OutboxWriterPort,
} from './ports/outbox-writer.port';
import {
  PASSWORD_HASHER,
  type PasswordHasherPort,
} from './ports/password-hasher.port';
import { TOKEN_SIGNER, type TokenSignerPort } from './ports/token-signer.port';
import {
  TRANSACTION_MANAGER,
  type TransactionManager,
} from './ports/transaction-manager.port';
import {
  USER_REPOSITORY,
  type UserRepositoryPort,
} from './ports/user-repository.port';

@Injectable()
export class AuthService {
  constructor(
    @Inject(TRANSACTION_MANAGER)
    private readonly transactionManager: TransactionManager,
    @Inject(USER_REPOSITORY)
    private readonly userRepository: UserRepositoryPort,
    @Inject(PASSWORD_HASHER)
    private readonly passwordHasher: PasswordHasherPort,
    @Inject(TOKEN_SIGNER)
    private readonly tokenSigner: TokenSignerPort,
    @Inject(OUTBOX_WRITER)
    private readonly outboxWriter: OutboxWriterPort,
  ) {}

  async register(dto: RegisterDto) {
    const passwordHash = await this.passwordHasher.hash(dto.password);

    return this.transactionManager.runInTransaction(async (tx) => {
      const user = await this.userRepository.createIfEmailAvailable(tx, {
        email: dto.email,
        passwordHash,
        role: 'CUSTOMER',
      });

      if (!user) {
        throw new ConflictException('Email already registered');
      }

      await this.outboxWriter.record(tx, KafkaTopics.USER_REGISTERED, user.id, {
        userId: user.id,
        email: user.email,
        role: user.role,
      });

      return user;
    });
  }

  async validateUser(dto: LoginDto) {
    const user = await this.userRepository.findByEmail(dto.email);

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const validPassword = await this.passwordHasher.verify(
      user.passwordHash,
      dto.password,
    );

    if (!validPassword) {
      throw new UnauthorizedException('Invalid credentials');
    }

    return {
      id: user.id,
      email: user.email,
      role: user.role,
    };
  }

  async login(dto: LoginDto) {
    const user = await this.validateUser(dto);

    const accessToken = await this.tokenSigner.sign({
      sub: user.id,
      email: user.email,
      role: user.role,
    });

    return {
      accessToken,
      user,
    };
  }
}
