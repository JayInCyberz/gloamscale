import type { ServerEvents } from "./server";

export class Logger {
  history = "";

  constructor(private server: ServerEvents) {}

  write(message: string) {
    message = `[${new Date().toLocaleTimeString()}] ${message}\n`;
    // days of playing must not fill the memory
    this.history = (this.history + message).slice(-200_000);
    this.server.sendEventTo("broadcast", {
      name: "MAIN->CLIENT::log-entry",
      payload: { message },
    });
  }
}
