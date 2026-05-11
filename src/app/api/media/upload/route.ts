import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { connectMongoose } from '@/lib/mongoose';
import { jsonError } from '@/lib/http';
import { mediaScopeSchema } from '@/lib/schemas';
import { getAuth, requirePermission } from '@/lib/auth';
import { assertImageMime, createFileRecord, createImageRecord } from '@/media/services/mediaService';
import { saveImageVariants, uploadBufferToGridFS } from '@/lib/gridfs';
import UserModel from '@/models/User';

const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // 20MB

export const runtime = 'nodejs';

export async function POST(req: NextRequest): Promise<NextResponse> {
  await connectMongoose();
  await requirePermission(req, 'media:write');

  const auth = getAuth(req);
  const ownerUserId = auth && Types.ObjectId.isValid(auth.sub) ? new Types.ObjectId(auth.sub) : undefined;

  const searchScope = req.nextUrl.searchParams.get('scope');
  const formData = await req.formData();
  const formScopeValue = formData.get('scope');
  const scopeInput = (searchScope ?? (typeof formScopeValue === 'string' ? formScopeValue : undefined) ?? 'gallery').toString();
  const parsedScope = mediaScopeSchema.safeParse(scopeInput);
  if (!parsedScope.success) {
    return jsonError(400, 'Invalid media scope');
  }
  const scope = parsedScope.data;

  if (scope === 'avatar' && !ownerUserId) {
    return jsonError(401, 'Authentication required for avatar uploads');
  }

  const filePart = formData.get('file');
  if (!(filePart instanceof File)) {
    return jsonError(400, 'File is required');
  }

  if (filePart.size === 0) {
    return jsonError(400, 'Uploaded file is empty');
  }

  if (filePart.size > MAX_UPLOAD_BYTES) {
    return jsonError(413, 'Uploaded file exceeds size limit');
  }

  const arrayBuffer = await filePart.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const filename = filePart.name || 'upload';
  const contentType = filePart.type || 'application/octet-stream';

  let mediaResponse: unknown;

  try {
    if (contentType.startsWith('image/')) {
      assertImageMime(contentType);
      const variants = await saveImageVariants(buffer, filename, contentType, scope, ownerUserId);
      const mediaDoc = await createImageRecord({
        filename,
        contentType,
        variants,
        scope,
        ownerUserId,
      });
      mediaResponse = mediaDoc.toJSON();

      if (scope === 'avatar' && ownerUserId) {
        await UserModel.findByIdAndUpdate(ownerUserId, {
          avatar: {
            originalId: variants.originalId,
            mobileId: variants.mobileId,
            thumbId: variants.thumbId,
            groupId: variants.groupId,
          },
        }).exec();
      }
    } else {
      const groupId = new Types.ObjectId();
      const fileId = await uploadBufferToGridFS(buffer, filename, contentType, {
        kind: 'original',
        scope,
        mediaKind: 'file',
        groupId,
        ownerUserId,
      });
      const mediaDoc = await createFileRecord({
        filename,
        contentType,
        fileId,
        scope,
        ownerUserId,
        groupId,
      });
      mediaResponse = mediaDoc.toJSON();
    }
  } catch (err) {
    console.error('Upload failed', err);
    if (err instanceof Error) {
      return jsonError(400, err.message);
    }
    return jsonError(500, 'Unexpected error while processing upload');
  }

  return NextResponse.json({ media: mediaResponse });
}
