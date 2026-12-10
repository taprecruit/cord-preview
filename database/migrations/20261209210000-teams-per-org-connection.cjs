'use strict';

// Moves the state of a Teams connection from the shared tenant org
// (orgs."externalAuthData") onto the platform org's own link row, and keys the
// synced channel list by platform org. Two platform orgs that link the same
// tenant then no longer overwrite each other's grant or see each other's
// channels. The tenant org and its directory users stay shared.
module.exports = {
  up: async (queryInterface) => {
    await queryInterface.sequelize.query(`
      BEGIN;

      ALTER TABLE cord.teams_linked_orgs
        ADD COLUMN "refreshToken" text,
        ADD COLUMN scopes text,
        ADD COLUMN "needsReauth" boolean NOT NULL DEFAULT false,
        ADD COLUMN "connectedAt" timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP;

      -- Every platform org linked to a tenant starts with a copy of the
      -- tenant's current grant.
      UPDATE cord.teams_linked_orgs AS link
      SET "refreshToken" = org."externalAuthData" ->> 'refresh_token',
          scopes = org."externalAuthData" ->> 'scopes',
          "needsReauth" = COALESCE((org."externalAuthData" ->> 'needs_reauth')::boolean, false)
      FROM cord.orgs AS org
      WHERE org.id = link."teamsOrgID";

      UPDATE cord.orgs
      SET "externalAuthData" = "externalAuthData" - 'refresh_token' - 'scopes' - 'needs_reauth'
      WHERE "externalProvider" = 'teams' AND "externalAuthData" IS NOT NULL;

      -- teams_channels."orgID" used to hold the tenant org. It now holds the
      -- platform org, so each linked platform org gets its own copy of the
      -- tenant's rows. The daily sync refreshes them from that org's own grant.
      CREATE TEMPORARY TABLE teams_channels_old ON COMMIT DROP AS
        SELECT * FROM cord.teams_channels;
      DROP TABLE cord.teams_channels;
      CREATE TABLE cord.teams_channels (
        "sourceOrgID" uuid NOT NULL REFERENCES cord.orgs (id) ON DELETE CASCADE,
        "teamID" text NOT NULL,
        "channelID" text NOT NULL,
        name text NOT NULL,
        "membershipType" text NOT NULL,
        added boolean NOT NULL DEFAULT false,
        PRIMARY KEY ("sourceOrgID", "teamID", "channelID")
      );
      INSERT INTO cord.teams_channels ("sourceOrgID", "teamID", "channelID", name, "membershipType", added)
        SELECT link."sourceOrgID", old."teamID", old."channelID", old.name, old."membershipType", old.added
        FROM teams_channels_old AS old
        JOIN cord.teams_linked_orgs AS link ON link."teamsOrgID" = old."orgID";

      COMMIT;
    `);
  },
  down: async (queryInterface) => {
    await queryInterface.sequelize.query(`
      BEGIN;

      -- Put the grant of the most recently connected platform org back on the
      -- tenant org, and key channels by tenant org again.
      UPDATE cord.orgs AS org
      SET "externalAuthData" = COALESCE(org."externalAuthData", '{}'::jsonb)
        || jsonb_strip_nulls(jsonb_build_object(
          'refresh_token', latest."refreshToken",
          'scopes', latest.scopes,
          'needs_reauth', latest."needsReauth"
        ))
      FROM (
        SELECT DISTINCT ON ("teamsOrgID") "teamsOrgID", "refreshToken", scopes, "needsReauth"
        FROM cord.teams_linked_orgs
        ORDER BY "teamsOrgID", "connectedAt" DESC
      ) AS latest
      WHERE org.id = latest."teamsOrgID";

      CREATE TEMPORARY TABLE teams_channels_new ON COMMIT DROP AS
        SELECT DISTINCT ON (link."teamsOrgID", channel."teamID", channel."channelID")
          link."teamsOrgID" AS "orgID", channel."teamID", channel."channelID",
          channel.name, channel."membershipType", channel.added
        FROM cord.teams_channels AS channel
        JOIN cord.teams_linked_orgs AS link ON link."sourceOrgID" = channel."sourceOrgID";
      DROP TABLE cord.teams_channels;
      CREATE TABLE cord.teams_channels (
        "orgID" uuid NOT NULL REFERENCES cord.orgs (id) ON DELETE CASCADE,
        "teamID" text NOT NULL,
        "channelID" text NOT NULL,
        name text NOT NULL,
        "membershipType" text NOT NULL,
        added boolean NOT NULL DEFAULT false,
        PRIMARY KEY ("orgID", "teamID", "channelID")
      );
      INSERT INTO cord.teams_channels SELECT * FROM teams_channels_new;

      ALTER TABLE cord.teams_linked_orgs
        DROP COLUMN "refreshToken",
        DROP COLUMN scopes,
        DROP COLUMN "needsReauth",
        DROP COLUMN "connectedAt";

      COMMIT;
    `);
  },
};
