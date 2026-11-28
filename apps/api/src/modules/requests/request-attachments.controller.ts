import { BadRequestException, Controller, Delete, Get, Param, ParseUUIDPipe, Post, StreamableFile, UploadedFile, UseGuards, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBearerAuth, ApiConsumes, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { MAX_ATTACHMENT_BYTES, type CrudAction } from "@biometric/shared";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission, type PermissionKey } from "../../common/decorators/access.decorator";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { RequestAttachmentsService, type UploadedAttachment } from "./request-attachments.service";
import { toActor } from "./request-access";

const idPipe = new ParseUUIDPipe({ exceptionFactory: () => new BadRequestException("Invalid id.") });
const anyRequest = (...actions: CrudAction[]): PermissionKey[] =>
  (["manual_logs", "leave_requests", "overtime_requests", "training_requests", "shift_change_requests"] as const).flatMap((m) =>
    actions.map((a) => [m, a] as PermissionKey)
  );
const upload = () => UseInterceptors(FileInterceptor("file", { limits: { fileSize: MAX_ATTACHMENT_BYTES, files: 1 } }));
const asDownload = (f: { fileName: string; contentType: string; data: Buffer }) =>
  new StreamableFile(f.data, { type: f.contentType, disposition: `attachment; filename*=UTF-8''${encodeURIComponent(f.fileName)}` });

/** Files on requests: `mine/...` for the signed-in employee's own, the rest for approvers (scope and type checked in the service). */
@ApiTags("Approvals (Area G)")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("requests")
export class RequestAttachmentsController {
  constructor(private readonly attachments: RequestAttachmentsService) {}

  @Get("mine/:id/attachments")
  @ApiOperation({ summary: "Files on one of my requests" })
  listMine(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string) {
    return this.attachments.list(toActor(user), id, true);
  }

  @Post("mine/:id/attachments")
  @upload()
  @ApiConsumes("multipart/form-data")
  @ApiOperation({ summary: "Attach a PDF, JPEG or PNG (5 MB) to my pending request" })
  addMine(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string, @UploadedFile() file?: UploadedAttachment) {
    return this.attachments.add(toActor(user), id, true, file);
  }

  @Get("mine/:id/attachments/:attachmentId")
  @ApiOperation({ summary: "Download a file from my request" })
  async downloadMine(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string, @Param("attachmentId", idPipe) attachmentId: string) {
    return asDownload(await this.attachments.download(toActor(user), id, attachmentId, true));
  }

  @Delete("mine/:id/attachments/:attachmentId")
  @ApiOperation({ summary: "Remove a file I added to my pending request" })
  removeMine(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string, @Param("attachmentId", idPipe) attachmentId: string) {
    return this.attachments.remove(toActor(user), id, attachmentId, true);
  }

  @Get(":id/attachments")
  @RequirePermission(...anyRequest("read"))
  @ApiOperation({ summary: "Files on a request" })
  list(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string) {
    return this.attachments.list(toActor(user), id, false);
  }

  @Post(":id/attachments")
  @RequirePermission(...anyRequest("create", "update"))
  @upload()
  @ApiConsumes("multipart/form-data")
  @ApiOperation({ summary: "Attach a PDF, JPEG or PNG (5 MB) to a pending request" })
  add(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string, @UploadedFile() file?: UploadedAttachment) {
    return this.attachments.add(toActor(user), id, false, file);
  }

  @Get(":id/attachments/:attachmentId")
  @RequirePermission(...anyRequest("read"))
  @ApiOperation({ summary: "Download a file from a request" })
  async download(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string, @Param("attachmentId", idPipe) attachmentId: string) {
    return asDownload(await this.attachments.download(toActor(user), id, attachmentId, false));
  }

  @Delete(":id/attachments/:attachmentId")
  @RequirePermission(...anyRequest("create", "update"))
  @ApiOperation({ summary: "Remove a file from a pending request" })
  remove(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string, @Param("attachmentId", idPipe) attachmentId: string) {
    return this.attachments.remove(toActor(user), id, attachmentId, false);
  }
}
