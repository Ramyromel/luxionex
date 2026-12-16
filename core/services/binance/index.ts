import type { Service } from "@/core/interfaces/service";

export class BinanceService implements Service {
  name = "binance";

  async execute(action: string, payload?: unknown) {
    // This service is currently a stub. Never log caller-controlled payloads.
    return {
      success: true,
      service: this.name,
      action,
      payload,
    };
  }
}

export const binanceService = new BinanceService();
