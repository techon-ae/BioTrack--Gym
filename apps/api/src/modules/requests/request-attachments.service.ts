import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { audit_logs, request_attachments, requests, and, asc, eq, sql } from "@biometric/db";
import {
  MAX_ATTACHMENTS_PER_REQUEST,
  MAX_ATTACHMENT_BYTES,
  attachmentType,
  safeFileName,
  type RequestAttachmentItem,
  type RequestDetail,
} from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { RequestsService } from "./requests.service";
import { can, type RequestActor } from "./request-access";

export interface UploadedAttachment {
  originalname: string;
  buffer: Buffer;
  size: number;
}

const A = request_attachments;

/**
 * Files on a request. Seeing them follows seeing the request (your own, or one in your data access).
 * Adding and removing is possible only while it is pending: what an approver decided on does not change.
 */
@Injectable()
export class RequestAttachmentsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly requestsService: RequestsService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  async list(actor: RequestActor, requestId: string, mine: boolean): Promise<RequestAttachmentItem[]> {
    await this.requestsService.getOne(actor, requestId, mine);
    const rows = await this.db
      .select({
        id: A.id,
        fileName: A.file_name,
        contentType: A.content_type,
        size: A.size,
        uploadedByName: sql<string | null>`(select coalesce(u.email, u.username) from users u where u.id = ${A.uploaded_by_user_id})`,
        createdAt: A.created_at,
      })
      .from(A)
      .where(and(eq(A.organization_id, actor.organizationId), eq(A.request_id, requestId)))
      .orderBy(asc(A.created_at));
    return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
  }

  async add(actor: RequestActor, requestId: string, mine: boolean, file: UploadedAttachment | undefined) {
    if (!file?.buffer.length) throw new BadRequestException("Choose a file.");
    if (file.buffer.length > MAX_ATTACHMENT_BYTES) throw new BadRequestException("The file is larger than 5 MB.");
    const contentType = attachmentType(file.buffer);
    if (!contentType) throw new BadRequestException("Only PDF, JPEG and PNG files can be attached.");
    const request = await this.changeable(actor, requestId, mine);
    const fileName = safeFileName(Buffer.from(file.originalname, "latin1").toString("utf8"));

    await this.db.transaction(async (tx) => {
      // The row lock makes the limit hold when two files arrive at once, and stops a decision slipping in between.
      const [locked] = await tx
        .select({ status: requests.status })
        .from(requests)
        .where(and(eq(requests.id, requestId), eq(requests.organization_id, actor.organizationId)))
        .for("update");
      if (locked?.status !== "PENDING") throw new BadRequestException("Files can only be added while the request is pending.");
      const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(A).where(eq(A.request_id, requestId));
      if (n >= MAX_ATTACHMENTS_PER_REQUEST) throw new BadRequestException(`A request can hold ${MAX_ATTACHMENTS_PER_REQUEST} files.`);
      const [row] = await tx
        .insert(A)
        .values({
          organization_id: actor.organizationId,
          request_id: requestId,
          file_name: fileName,
          content_type: contentType,
          size: file.buffer.length,
          data: file.buffer,
          uploaded_by_user_id: actor.id,
        })
        .returning({ id: A.id });
      await tx.insert(audit_logs).values({
        organization_id: actor.organizationId,
        user_id: actor.id,
        action: "REQUEST_ATTACHMENT_ADDED",
        entity: "request_attachments",
        entity_id: row.id,
        details: { requestId, type: request.type, fileName },
      });
    });
    return this.list(actor, requestId, mine);
  }

  async download(actor: RequestActor, requestId: string, attachmentId: string, mine: boolean) {
    await this.requestsService.getOne(actor, requestId, mine);
    const [row] = await this.db
      .select({ fileName: A.file_name, contentType: A.content_type, data: A.data })
      .from(A)
      .where(and(eq(A.organization_id, actor.organizationId), eq(A.request_id, requestId), eq(A.id, attachmentId)));
    if (!row) throw new NotFoundException("File not found.");
    return row;
  }

  async remove(actor: RequestActor, requestId: string, attachmentId: string, mine: boolean) {
    await this.changeable(actor, requestId, mine);
    await this.db.transaction(async (tx) => {
      const [removed] = await tx
        .delete(A)
        .where(
          and(
            eq(A.organization_id, actor.organizationId),
            eq(A.request_id, requestId),
            eq(A.id, attachmentId),
            // An employee removes only the files they added themselves.
            mine ? eq(A.uploaded_by_user_id, actor.id) : undefined
          )
        )
        .returning({ fileName: A.file_name });
      if (!removed) throw new NotFoundException("File not found.");
      await tx.insert(audit_logs).values({
        organization_id: actor.organizationId,
        user_id: actor.id,
        action: "REQUEST_ATTACHMENT_REMOVED",
        entity: "request_attachments",
        entity_id: attachmentId,
        details: { requestId, fileName: removed.fileName },
      });
    });
    return this.list(actor, requestId, mine);
  }

  /** The request, when this person may change its files now. */
  private async changeable(actor: RequestActor, requestId: string, mine: boolean): Promise<RequestDetail> {
    const request = await this.requestsService.getOne(actor, requestId, mine);
    if (!mine && !can(actor, request.type, "create") && !can(actor, request.type, "update")) {
      throw new ForbiddenException("You do not have permission to perform this action.");
    }
    if (request.status !== "PENDING") throw new BadRequestException("Files can only be changed while the request is pending.");
    return request;
  }
}
