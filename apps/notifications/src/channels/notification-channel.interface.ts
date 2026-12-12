export const NOTIFICATION_CHANNELS = Symbol('NOTIFICATION_CHANNELS');

export interface NotificationPayload {
  ticketId: string;
  eventId: string;
  userId: string;
  quantity: number;
  message: string;
}

export interface NotificationChannel {
  send(payload: NotificationPayload): Promise<void>;
}
