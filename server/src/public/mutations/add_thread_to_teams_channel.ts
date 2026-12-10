import { assertViewerHasUser } from 'server/src/auth/index.ts';
import { MessageEntity } from 'server/src/entity/message/MessageEntity.ts';
import type { Resolvers } from 'server/src/schema/resolverTypes.ts';
import { getRelevantContext } from 'server/src/RequestContext.ts';
import { sendErrors } from 'server/src/public/mutations/util/sendErrors.ts';
import { ApiCallerError } from 'server/src/public/routes/platform/util.ts';
import { teamsCredentialsConfigured } from 'server/src/teams/config.ts';
import { addThreadToSelectedTeamsChannel } from 'server/src/teams/share.ts';

export const addThreadToSelectedTeamsChannelResolver: Resolvers['Mutation']['addThreadToTeamsChannel'] =
  sendErrors(async (_, args, originalContext) => {
    if (!teamsCredentialsConfigured()) {
      throw new ApiCallerError('teams_credentials_missing');
    }
    const { teamID, channelID, threadID } = args;
    const thread =
      await originalContext.loaders.threadLoader.loadThread(threadID);
    if (!thread) {
      throw new ApiCallerError('thread_not_found');
    }
    const context = await getRelevantContext(originalContext, thread.orgID);
    const userID = assertViewerHasUser(context.session.viewer);
    const message = await MessageEntity.findOne({
      where: { threadID: thread.id, orgID: thread.orgID },
      order: [['timestamp', 'ASC']],
    });
    await addThreadToSelectedTeamsChannel({
      thread,
      teamID,
      channelID,
      sharerUserID: userID,
      message,
    });
    return { success: true, failureDetails: null };
  });
