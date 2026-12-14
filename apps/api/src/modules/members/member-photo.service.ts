import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { and, member_photos, eq } from "@biometric/db";
import { MEMBER_PHOTO_MAX_BYTES } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { imageType, type UploadedImage } from "../../common/utils/image-type";

export type UploadedPhoto = UploadedImage;

/** One small JPEG or PNG per member. The caller has already checked the member is in reach. */
@Injectable()
export class MemberPhotoService {
  constructor(private readonly databaseService: DatabaseService) {}

  private get db() {
    return this.databaseService.db;
  }

  async save(organizationId: string, memberId: string, file: UploadedPhoto | undefined) {
    if (!file?.buffer?.length) throw new BadRequestException("Choose a photo to upload.");
    if (file.size > MEMBER_PHOTO_MAX_BYTES) throw new BadRequestException("The photo is too large (max 1 MB).");
    const type = imageType(file.buffer);
    if (!type) throw new BadRequestException("The photo must be a JPEG or PNG image.");

    const now = new Date();
    await this.db
      .insert(member_photos)
      .values({ member_id: memberId, organization_id: organizationId, content_type: type, data: file.buffer, updated_at: now })
      .onConflictDoUpdate({ target: member_photos.member_id, set: { content_type: type, data: file.buffer, updated_at: now } });
    return { photoUpdatedAt: now };
  }

  async get(organizationId: string, memberId: string) {
    const [row] = await this.db
      .select({ contentType: member_photos.content_type, data: member_photos.data })
      .from(member_photos)
      .where(and(eq(member_photos.organization_id, organizationId), eq(member_photos.member_id, memberId)));
    if (!row) throw new NotFoundException("This member has no photo.");
    return row;
  }

  async remove(organizationId: string, memberId: string) {
    await this.db
      .delete(member_photos)
      .where(and(eq(member_photos.organization_id, organizationId), eq(member_photos.member_id, memberId)));
  }
}
