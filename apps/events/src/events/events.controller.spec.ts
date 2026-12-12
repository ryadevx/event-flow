import { jest } from '@jest/globals';
import { ForbiddenException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import type { AuthenticatedRequest } from '@event-ticketing/shared';
import type { EventsController as EventsControllerType } from './events.controller';
import { EventsService } from './events.service';

describe('EventsController', () => {
  let controller: EventsControllerType;
  let eventsService: {
    findAll: jest.Mock;
    findOne: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
    remove: jest.Mock;
  };

  beforeEach(async () => {
    const { JwtAuthGuard } = await import('@event-ticketing/shared');
    const { EventsController } = await import('./events.controller');

    eventsService = {
      findAll: jest.fn(),
      findOne: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      remove: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [EventsController],
      providers: [{ provide: EventsService, useValue: eventsService }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get(EventsController);
  });

  function fakeRequest(role: string, sub = 'user-1'): AuthenticatedRequest {
    return {
      user: { sub, email: 'user@example.com', role },
    } as unknown as AuthenticatedRequest;
  }

  it('should reject create when user is a CUSTOMER', () => {
    expect(() =>
      controller.create(
        {
          name: 'Show',
          location: 'NYC',
          startsAt: '2026-12-01T00:00:00Z',
          capacity: 50,
        },
        fakeRequest('CUSTOMER'),
      ),
    ).toThrow(ForbiddenException);
  });

  it('should allow ORGANIZER to create an event', () => {
    const dto = {
      name: 'Show',
      location: 'NYC',
      startsAt: '2026-12-01T00:00:00Z',
      capacity: 50,
    };
    controller.create(dto, fakeRequest('ORGANIZER', 'org-1'));

    expect(eventsService.create).toHaveBeenCalledWith(dto, 'org-1');
  });

  it('should pass isAdmin=true when ADMIN updates an event', () => {
    const dto = { name: 'Updated' };
    controller.update('evt-1', dto, fakeRequest('ADMIN', 'admin-1'));

    expect(eventsService.update).toHaveBeenCalledWith(
      'evt-1',
      dto,
      'admin-1',
      true,
    );
  });

  it('should reject remove when user is a CUSTOMER', () => {
    expect(() => controller.remove('evt-1', fakeRequest('CUSTOMER'))).toThrow(
      ForbiddenException,
    );
  });
});
