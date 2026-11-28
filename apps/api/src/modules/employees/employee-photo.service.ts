import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { and, employee_photos, eq } from "@biometric/db";
import { EMPLOYEE_PHOTO_MAX_BYTES } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { imageType, type UploadedImage } from "../../common/utils/image-type";

export type UploadedPhoto = UploadedImage;

/** One small JPEG or PNG per employee. The caller has already checked the employee is in reach. */
@Injectable()
export class EmployeePhotoService {
  constructor(private readonly databaseService: DatabaseService) {}

  private get db() {
    return this.databaseService.db;
  }

  async save(organizationId: string, employeeId: string, file: UploadedPhoto | undefined) {
    if (!file?.buffer?.length) throw new BadRequestException("Choose a photo to upload.");
    if (file.size > EMPLOYEE_PHOTO_MAX_BYTES) throw new BadRequestException("The photo is too large (max 1 MB).");
    const type = imageType(file.buffer);
    if (!type) throw new BadRequestException("The photo must be a JPEG or PNG image.");

    const now = new Date();
    await this.db
      .insert(employee_photos)
      .values({ employee_id: employeeId, organization_id: organizationId, content_type: type, data: file.buffer, updated_at: now })
      .onConflictDoUpdate({ target: employee_photos.employee_id, set: { content_type: type, data: file.buffer, updated_at: now } });
    return { photoUpdatedAt: now };
  }

  async get(organizationId: string, employeeId: string) {
    const [row] = await this.db
      .select({ contentType: employee_photos.content_type, data: employee_photos.data })
      .from(employee_photos)
      .where(and(eq(employee_photos.organization_id, organizationId), eq(employee_photos.employee_id, employeeId)));
    if (!row) throw new NotFoundException("This employee has no photo.");
    return row;
  }

  async remove(organizationId: string, employeeId: string) {
    await this.db
      .delete(employee_photos)
      .where(and(eq(employee_photos.organization_id, organizationId), eq(employee_photos.employee_id, employeeId)));
  }
}
