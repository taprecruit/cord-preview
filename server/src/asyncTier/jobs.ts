import type { AsyncTierJobDefinition } from 'server/src/asyncTier/jobDefinition.ts';
import applicationUsageMetricsJob from 'server/src/asyncTier/jobs/applicationUsageMetrics.ts';
import { default as asyncWorkerHealthCheck } from 'server/src/asyncTier/jobs/asyncWorkerHealthCheck.ts';
import checkAWSCredentials from 'server/src/asyncTier/jobs/checkAWSCredentials.ts';
import databaseTidyUpJob from 'server/src/asyncTier/jobs/databaseTidyUp.ts';
import exampleJob from 'server/src/asyncTier/jobs/example.ts';
import generateAWSCredentialsReport from 'server/src/asyncTier/jobs/generateAWSCredentials.ts';
import resizeProfilePicture from 'server/src/asyncTier/jobs/resizeProfilePicture.ts';
import importTeamsActivity from 'server/src/asyncTier/jobs/importTeamsActivity.ts';
import notifyWebhook from 'server/src/asyncTier/jobs/notifyWebhook.ts';
import rotateAllJiraRefreshTokens from 'server/src/asyncTier/jobs/jiraRefreshTokenRotate.ts';
import sendEmailNotification from 'server/src/asyncTier/jobs/sendEmailNotificationWithDelay.ts';
import sendSlackNotificationWithDelay from 'server/src/asyncTier/jobs/sendSlackNotificationWithDelay.ts';
import sendTeamsNotificationWithDelay from 'server/src/asyncTier/jobs/sendTeamsNotificationWithDelay.ts';
import syncSlackChannelsList from 'server/src/asyncTier/jobs/syncSlackChannelsList.ts';
import syncTeamsChannelsList from 'server/src/asyncTier/jobs/syncTeamsChannelsList.ts';
import syncTeamsDirectoryUsers from 'server/src/asyncTier/jobs/syncTeamsDirectoryUsers.ts';
import syncSlackGreyUsers from 'server/src/asyncTier/jobs/syncSlackGreyUsers.ts';
import wipeTemporaryTokensData from 'server/src/asyncTier/jobs/wipeTemporaryTokensData.ts';
import generateLinkPreviews from 'server/src/asyncTier/jobs/generateLinkPreviews.ts';
import asyncWorkerHealthHeartbeatStaging from 'server/src/asyncTier/jobs/asyncWorkerHealthHeartbeatStaging.ts';
import asyncWorkerHealthHeartbeatProd from 'server/src/asyncTier/jobs/asyncWorkerHealthHeartbeatProd.ts';

// List of async job definitions. Add yours here!
export const asyncJobList = [
  applicationUsageMetricsJob,
  asyncWorkerHealthCheck,
  asyncWorkerHealthHeartbeatStaging,
  asyncWorkerHealthHeartbeatProd,
  checkAWSCredentials,
  databaseTidyUpJob,
  exampleJob,
  generateAWSCredentialsReport,
  generateLinkPreviews,
  importTeamsActivity,
  resizeProfilePicture,
  rotateAllJiraRefreshTokens,
  sendEmailNotification,
  sendSlackNotificationWithDelay,
  sendTeamsNotificationWithDelay,
  syncSlackChannelsList,
  syncTeamsChannelsList,
  syncTeamsDirectoryUsers,
  syncSlackGreyUsers,
  wipeTemporaryTokensData,
  notifyWebhook,
] as const satisfies readonly AsyncTierJobDefinition<string, any>[];

export type AsyncJobDataTypes = {
  [Obj in (typeof asyncJobList)[number] as Obj['name']]: Parameters<
    Obj['func']
  >[0];
};
