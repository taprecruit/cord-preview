'use strict';

// Enum values are added outside the table transaction. PostgreSQL cannot use a
// newly added enum value in the same transaction that adds it, and older
// servers reject ADD VALUE inside any transaction.
module.exports = {
  up: async (queryInterface) => {
    await queryInterface.sequelize.query(`
      DO $$ BEGIN
        ALTER TYPE cord.org_external_provider_type ADD VALUE 'teams';
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$;
    `);
    await queryInterface.sequelize.query(`
      DO $$ BEGIN
        ALTER TYPE cord.profile_external_provider_type ADD VALUE 'teams';
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$;
    `);
    await queryInterface.sequelize.query(`
      BEGIN;

      ALTER TABLE cord.messages
        ADD COLUMN "importedTeamsChannelID" text,
        ADD COLUMN "importedTeamsMessageID" text,
        ADD COLUMN "importedTeamsRootMessageID" text;

      ALTER TABLE cord.messages
        ADD CONSTRAINT messages_imported_teams_all_or_nothing
        CHECK (num_nulls("importedTeamsChannelID", "importedTeamsMessageID", "importedTeamsRootMessageID") IN (0, 3));

      CREATE UNIQUE INDEX thread_messages_imported_teams ON cord.messages
        USING btree ("orgID", "threadID", "importedTeamsChannelID", "importedTeamsMessageID")
        WHERE "importedTeamsChannelID" IS NOT NULL;

      CREATE TABLE cord.teams_linked_orgs (
        "sourceOrgID" uuid NOT NULL PRIMARY KEY REFERENCES cord.orgs (id) ON DELETE CASCADE,
        "teamsOrgID" uuid NOT NULL REFERENCES cord.orgs (id) ON DELETE CASCADE,
        "mergerUserID" uuid REFERENCES cord.users (id) ON DELETE SET NULL,
        CHECK ("sourceOrgID" <> "teamsOrgID")
      );

      CREATE TABLE cord.teams_user_links (
        "sourceUserID" uuid NOT NULL REFERENCES cord.users (id) ON DELETE CASCADE,
        "sourceOrgID" uuid NOT NULL REFERENCES cord.orgs (id) ON DELETE CASCADE,
        "teamsUserID" uuid NOT NULL REFERENCES cord.users (id) ON DELETE CASCADE,
        "teamsOrgID" uuid NOT NULL REFERENCES cord.orgs (id) ON DELETE CASCADE,
        PRIMARY KEY ("sourceUserID", "sourceOrgID"),
        CHECK ("sourceUserID" <> "teamsUserID")
      );

      CREATE TABLE cord.teams_channels (
        "orgID" uuid NOT NULL REFERENCES cord.orgs (id) ON DELETE CASCADE,
        "teamID" text NOT NULL,
        "channelID" text NOT NULL,
        name text NOT NULL,
        "membershipType" text NOT NULL,
        added boolean NOT NULL DEFAULT false,
        PRIMARY KEY ("orgID", "teamID", "channelID")
      );

      CREATE TABLE cord.teams_messages (
        "teamsOrgID" uuid NOT NULL REFERENCES cord.orgs (id) ON DELETE CASCADE,
        "teamID" text NOT NULL,
        "channelID" text NOT NULL,
        "teamsMessageID" text NOT NULL,
        "messageID" uuid NOT NULL,
        "sharerOrgID" uuid NOT NULL,
        "sharerUserID" uuid NOT NULL,
        timestamp timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY ("channelID", "teamsMessageID")
      );

      CREATE TABLE cord.teams_mirrored_threads (
        "threadID" uuid NOT NULL PRIMARY KEY,
        "threadOrgID" uuid NOT NULL,
        "teamsOrgID" uuid NOT NULL REFERENCES cord.orgs (id) ON DELETE CASCADE,
        "teamID" text NOT NULL,
        "channelID" text NOT NULL,
        "teamsRootMessageID" text NOT NULL,
        "conversationID" text NOT NULL,
        "serviceUrl" text NOT NULL,
        timestamp timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE cord.teams_conversation_references (
        id uuid NOT NULL PRIMARY KEY DEFAULT uuid_generate_v4(),
        "refKey" text NOT NULL UNIQUE,
        "teamsOrgID" uuid REFERENCES cord.orgs (id) ON DELETE CASCADE,
        scope text NOT NULL,
        "teamID" text,
        "channelID" text,
        "userAadID" text,
        "conversationID" text NOT NULL,
        "serviceUrl" text NOT NULL,
        "tenantID" text
      );

      COMMIT;
    `);
  },
  down: async (queryInterface) => {
    await queryInterface.sequelize.query(`
      BEGIN;

      DROP TABLE IF EXISTS cord.teams_conversation_references;
      DROP TABLE IF EXISTS cord.teams_mirrored_threads;
      DROP TABLE IF EXISTS cord.teams_messages;
      DROP TABLE IF EXISTS cord.teams_channels;
      DROP TABLE IF EXISTS cord.teams_user_links;
      DROP TABLE IF EXISTS cord.teams_linked_orgs;

      DROP INDEX IF EXISTS cord.thread_messages_imported_teams;
      ALTER TABLE cord.messages DROP CONSTRAINT IF EXISTS messages_imported_teams_all_or_nothing;
      ALTER TABLE cord.messages
        DROP COLUMN IF EXISTS "importedTeamsChannelID",
        DROP COLUMN IF EXISTS "importedTeamsMessageID",
        DROP COLUMN IF EXISTS "importedTeamsRootMessageID";

      COMMIT;
    `);
    // Enum values are left in place. PostgreSQL cannot drop a single enum
    // value without recreating the type, and Slack/platform rows still use it.
  },
};
