import { v4 as uuid } from 'uuid';

import { isInlineDisplayableImage } from '@cord-sdk/react/common/lib/uploads.ts';
import { validateFileForUpload } from 'common/uploads/index.ts';
import type { UUID } from 'common/types/index.ts';
import type { Viewer } from 'server/src/auth/index.ts';
import { FileMutator } from 'server/src/entity/file/FileMutator.ts';
import { getSignedUploadURL } from 'server/src/files/upload.ts';
import type { Logger } from 'server/src/logging/Logger.ts';
import { getNewLoaders } from 'server/src/RequestContextLoaders.ts';
import type { FileAttachmentInput } from 'server/src/schema/resolverTypes.ts';
import { downloadBotContent } from 'server/src/teams/bot.ts';
import type { TeamsActivity } from 'server/src/teams/types.ts';

// File rows require a platform user. Inbound Teams authors are not platform
// users, so the thread sharer owns the uploaded file.
export async function filesFromTeamsActivity({
  activity,
  sharerViewer,
  logger,
}: {
  activity: TeamsActivity;
  sharerViewer: Viewer;
  logger: Logger;
}): Promise<FileAttachmentInput[]> {
  const attachments: FileAttachmentInput[] = [];
  for (const attachment of activity.attachments ?? []) {
    if (!attachment.contentUrl) {
      continue;
    }
    if (
      attachment.contentType === 'application/vnd.microsoft.card.adaptive' ||
      attachment.contentType === 'text/html'
    ) {
      continue;
    }
    try {
      const downloaded = await downloadBotContent(attachment.contentUrl);
      const name = attachment.name || 'teams-file';
      const mimeType = attachment.contentType || downloaded.mimeType;
      const size = downloaded.bytes.length;
      const validation = validateFileForUpload('attachment', {
        name,
        mimeType,
        size,
      });
      if (!validation.valid) {
        logger.warn('Skipping Teams file that failed upload validation', {
          name,
          mimeType,
          size,
        });
        continue;
      }
      const fileID = uuid() as UUID;
      const uploadURL = getSignedUploadURL(fileID, size, mimeType);
      const upload = await fetch(uploadURL, {
        method: 'PUT',
        body: new Uint8Array(downloaded.bytes),
        headers: {
          'Content-Length': `${size}`,
          'Content-Type': mimeType,
        },
      });
      if (!upload.ok) {
        logger.warn('Teams file upload to storage failed', {
          status: upload.status,
          name,
        });
        continue;
      }
      const loaders = await getNewLoaders(sharerViewer);
      await new FileMutator(sharerViewer, loaders).createFileForUpload(
        fileID,
        name,
        mimeType,
        size,
        'uploaded',
      );
      attachments.push({ id: uuid() as UUID, fileID });
    } catch (error) {
      logger.exceptionLogger('Failed to import a Teams file')(error);
    }
  }
  return attachments;
}

export function imageURLsFromFiles(
  files: Array<{ mimeType: string; url: string }>,
): string[] {
  return files
    .filter((file) => isInlineDisplayableImage(file.mimeType))
    .map((file) => file.url);
}
