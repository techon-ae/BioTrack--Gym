import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { destroyImage, uploadImage, type CloudinaryConfig, type CloudinaryUpload } from "./cloudinary";

/**
 * Where product pictures go. With CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET
 * all set they go to Cloudinary; otherwise they stay in the database (the original behaviour).
 */
@Injectable()
export class ImageStorageService {
  private readonly log = new Logger(ImageStorageService.name);
  private readonly config: CloudinaryConfig | null;

  constructor(env: ConfigService) {
    const cloudName = env.get<string>("CLOUDINARY_CLOUD_NAME")?.trim();
    const apiKey = env.get<string>("CLOUDINARY_API_KEY")?.trim();
    const apiSecret = env.get<string>("CLOUDINARY_API_SECRET")?.trim();
    this.config = cloudName && apiKey && apiSecret ? { cloudName, apiKey, apiSecret } : null;
    if (!this.config && (cloudName || apiKey || apiSecret)) {
      this.log.warn("Cloudinary is only partly set (need CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET): pictures stay in the database.");
    }
  }

  get cloudEnabled(): boolean {
    return this.config !== null;
  }

  upload(bytes: Buffer, contentType: string, publicId: string): Promise<CloudinaryUpload> {
    if (!this.config) throw new Error("Cloudinary is not set up");
    return uploadImage(this.config, bytes, contentType, publicId);
  }

  /** Best effort: a picture left behind in the cloud is only wasted space, so a failure is logged, not raised. */
  async remove(publicId: string): Promise<void> {
    if (!this.config) return;
    try {
      await destroyImage(this.config, publicId);
    } catch (err) {
      this.log.warn(`Could not remove ${publicId} from Cloudinary: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}
