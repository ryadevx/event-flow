import { jest } from '@jest/globals';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { JwtAuthGuard, type AuthenticatedRequest } from '@event-ticketing/shared';
import { TicketsController } from './tickets.controller';
import { TicketsService } from './tickets.service';

describe('TicketsController', () => {
  let controller: TicketsController;
  let ticketsService: { findMyTickets: jest.Mock; purchase: jest.Mock };

  beforeEach(async () => {
    ticketsService = {
      findMyTickets: jest.fn(),
      purchase: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [TicketsController],
      providers: [{ provide: TicketsService, useValue: ticketsService }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get(TicketsController);
  });

  function fakeRequest(role: string, sub = 'cust-1'): AuthenticatedRequest {
    return {
      user: { sub, email: 'cust@example.com', role },
    } as unknown as AuthenticatedRequest;
  }

  it('should return tickets for CUSTOMER', () => {
    controller.findMyTickets(fakeRequest('CUSTOMER', 'cust-9'));

    expect(ticketsService.findMyTickets).toHaveBeenCalledWith('cust-9');
  });

  it('should reject findMyTickets for ORGANIZER', () => {
    expect(() => controller.findMyTickets(fakeRequest('ORGANIZER'))).toThrow(
      ForbiddenException,
    );
  });

  it('should throw BadRequestException when Idempotency-Key header is missing', () => {
    expect(() =>
      controller.purchase(
        { eventId: 'evt-1', quantity: 2 },
        fakeRequest('CUSTOMER'),
        undefined,
      ),
    ).toThrow(BadRequestException);
  });

  it('should reject purchase for ORGANIZER', () => {
    expect(() =>
      controller.purchase(
        { eventId: 'evt-1', quantity: 2 },
        fakeRequest('ORGANIZER'),
        'key-1',
      ),
    ).toThrow(ForbiddenException);
  });

  it('should forward purchase to TicketsService when valid', () => {
    const dto = { eventId: 'evt-1', quantity: 2 };
    controller.purchase(dto, fakeRequest('CUSTOMER', 'cust-1'), 'key-1');

    expect(ticketsService.purchase).toHaveBeenCalledWith(
      dto,
      'cust-1',
      'key-1',
    );
  });
});
