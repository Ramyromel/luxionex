import type { Service } from "@/core/interfaces/service";

export class BinanceService implements Service {
  name = "binance";

  async execute(action: string, _payload?: unknown) {
    void _payload;
    return {
      success: false,
      service: this.name,
      action,
      error: "Binance integration is not implemented.",
    };
  }
}

export const binanceService = new BinanceService();
