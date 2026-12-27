import { EventEmitter } from "node:events";

export const events = new EventEmitter();
export function emit(type: string, actor?: string, target?: string) {
  events.emit("activity", { type, actor, target, time: new Date() });
}
