import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { FaceMeasure } from "@biometric/shared";

const TIMEOUT_MS = 20_000;
const UNAVAILABLE = "The face check is not available right now. Try again in a minute, or ask HR.";

/** Talks to the face service (apps/face), which only measures pictures. */
@Injectable()
export class FaceEngineClient {
  private readonly logger = new Logger(FaceEngineClient.name);
  private readonly url: string;

  constructor(config: ConfigService) {
    this.url = (config.get<string>("FACE_URL") ?? "").trim().replace(/\/+$/, "");
  }

  get available(): boolean {
    return this.url !== "";
  }

  async measure(pictures: { reference: Buffer; selfie: Buffer; turned: Buffer }): Promise<FaceMeasure> {
    if (!this.available) throw new ServiceUnavailableException(UNAVAILABLE);
    let response: Response;
    try {
      response = await fetch(`${this.url}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reference: pictures.reference.toString("base64"),
          selfie: pictures.selfie.toString("base64"),
          turned: pictures.turned.toString("base64"),
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      this.logger.error(`Face service unreachable: ${error instanceof Error ? error.message : String(error)}`);
      throw new ServiceUnavailableException(UNAVAILABLE);
    }
    if (response.status === 400) throw new BadRequestException("A picture could not be read. Take the pictures again.");
    if (!response.ok) {
      this.logger.error(`Face service answered ${response.status}`);
      throw new ServiceUnavailableException(UNAVAILABLE);
    }
    return (await response.json()) as FaceMeasure;
  }
}
