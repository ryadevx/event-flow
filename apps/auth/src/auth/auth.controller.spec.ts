import { jest } from '@jest/globals';
import { Test, TestingModule } from '@nestjs/testing';
import type { AuthController as AuthControllerType } from './auth.controller';
import { AuthService } from './auth.service';

describe('AuthController', () => {
  let controller: AuthControllerType;
  let authService: { register: jest.Mock; login: jest.Mock };

  beforeEach(async () => {
    const { AuthController } = await import('./auth.controller');

    authService = {
      register: jest.fn(),
      login: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [{ provide: AuthService, useValue: authService }],
    }).compile();

    controller = module.get(AuthController);
  });

  it('should delegate register to AuthService', async () => {
    const dto = { email: 'a@b.com', password: 'password123' };
    const expected = { id: 'u1', email: 'a@b.com', role: 'CUSTOMER' };
    authService.register.mockReturnValue(expected);

    const result = await controller.register(dto);

    expect(result).toEqual(expected);
    expect(authService.register).toHaveBeenCalledWith(dto);
  });

  it('should delegate login to AuthService', async () => {
    const dto = { email: 'a@b.com', password: 'password123' };
    const expected = { accessToken: 'jwt', user: { id: 'u1' } };
    authService.login.mockReturnValue(expected);

    const result = await controller.login(dto);

    expect(result).toEqual(expected);
    expect(authService.login).toHaveBeenCalledWith(dto);
  });
});
