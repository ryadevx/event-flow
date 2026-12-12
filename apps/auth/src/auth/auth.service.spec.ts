import { jest } from '@jest/globals';
import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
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
  type TransactionContext,
  type TransactionManager,
} from './ports/transaction-manager.port';
import {
  USER_REPOSITORY,
  type UserRepositoryPort,
} from './ports/user-repository.port';

describe('AuthService', () => {
  let service: AuthService;
  let userRepository: jest.Mocked<UserRepositoryPort>;
  let passwordHasher: jest.Mocked<PasswordHasherPort>;
  let tokenSigner: jest.Mocked<TokenSignerPort>;
  let outboxWriter: jest.Mocked<OutboxWriterPort>;

  const mockTx: TransactionContext = {};

  beforeEach(async () => {
    const transactionManager: TransactionManager = {
      runInTransaction: jest.fn((work) => work(mockTx)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: TRANSACTION_MANAGER, useValue: transactionManager },
        {
          provide: USER_REPOSITORY,
          useValue: {
            createIfEmailAvailable: jest.fn(),
            findByEmail: jest.fn(),
          },
        },
        {
          provide: PASSWORD_HASHER,
          useValue: {
            hash: jest.fn().mockResolvedValue('hashed-password'),
            verify: jest.fn(),
          },
        },
        {
          provide: TOKEN_SIGNER,
          useValue: {
            sign: jest.fn().mockResolvedValue('mock-jwt-token'),
          },
        },
        {
          provide: OUTBOX_WRITER,
          useValue: {
            record: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get(AuthService);
    userRepository = module.get(USER_REPOSITORY);
    passwordHasher = module.get(PASSWORD_HASHER);
    tokenSigner = module.get(TOKEN_SIGNER);
    outboxWriter = module.get(OUTBOX_WRITER);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('register', () => {
    it('should register a new user successfully', async () => {
      const dto: RegisterDto = {
        email: 'test@example.com',
        password: 'password123',
      };

      const mockUser = {
        id: 'user-123',
        email: 'test@example.com',
        role: 'CUSTOMER',
        createdAt: new Date(),
      };

      userRepository.createIfEmailAvailable.mockResolvedValue(mockUser);

      const result = await service.register(dto);

      expect(result).toEqual(mockUser);
      expect(passwordHasher.hash).toHaveBeenCalledWith(dto.password);
      expect(outboxWriter.record).toHaveBeenCalledWith(
        mockTx,
        'user.registered',
        mockUser.id,
        {
          userId: mockUser.id,
          email: mockUser.email,
          role: mockUser.role,
        },
      );
    });

    it('should return ConflictException for duplicate email', async () => {
      const dto: RegisterDto = {
        email: 'test@example.com',
        password: 'password123',
      };

      userRepository.createIfEmailAvailable.mockResolvedValue(null);

      await expect(service.register(dto)).rejects.toThrow(
        'Email already registered',
      );
    });
  });

  describe('login', () => {
    it('should login successfully with valid credentials', async () => {
      const dto: LoginDto = {
        email: 'test@example.com',
        password: 'password123',
      };

      const mockUser = {
        id: 'user-123',
        email: 'test@example.com',
        role: 'CUSTOMER',
        passwordHash: 'hashed-password',
      };

      userRepository.findByEmail.mockResolvedValue(mockUser);
      passwordHasher.verify.mockResolvedValue(true);

      const result = await service.login(dto);

      expect(result.accessToken).toBe('mock-jwt-token');
      expect(result.user).toEqual({
        id: 'user-123',
        email: 'test@example.com',
        role: 'CUSTOMER',
      });
      expect(tokenSigner.sign).toHaveBeenCalled();
    });

    it('should reject login with invalid email', async () => {
      const dto: LoginDto = {
        email: 'nonexistent@example.com',
        password: 'password123',
      };

      userRepository.findByEmail.mockResolvedValue(null);

      await expect(service.login(dto)).rejects.toThrow('Invalid credentials');
    });

    it('should reject login with invalid password', async () => {
      const dto: LoginDto = {
        email: 'test@example.com',
        password: 'wrong-password',
      };

      userRepository.findByEmail.mockResolvedValue({
        id: 'user-123',
        email: 'test@example.com',
        role: 'CUSTOMER',
        passwordHash: 'hashed-password',
      });
      passwordHasher.verify.mockResolvedValue(false);

      await expect(service.login(dto)).rejects.toThrow('Invalid credentials');
    });
  });
});
