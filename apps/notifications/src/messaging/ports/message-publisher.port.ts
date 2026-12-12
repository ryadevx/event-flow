export const MESSAGE_PUBLISHER = Symbol('MESSAGE_PUBLISHER');

export interface MessagePublisherPort {
  publish(topic: string, message: unknown, key?: string): Promise<void>;
}
