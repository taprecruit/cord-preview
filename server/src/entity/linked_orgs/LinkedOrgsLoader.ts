import { Op } from 'sequelize';
import DataLoader from 'dataloader';
import { unique } from 'radash';
import type { UUID } from 'common/types/index.ts';
import type { Viewer } from 'server/src/auth/index.ts';
import { assertViewerHasOrgs } from 'server/src/auth/index.ts';
import { LinkedOrgsEntity } from 'server/src/entity/linked_orgs/LinkedOrgsEntity.ts';
import { TeamsLinkedOrgEntity } from 'server/src/entity/teams_linked_org/TeamsLinkedOrgEntity.ts';
import { TeamsUserLinkEntity } from 'server/src/entity/teams_user_link/TeamsUserLinkEntity.ts';

export class LinkedOrgsLoader {
  viewer: Viewer;
  linkedSlackOrgIDDataloader: DataLoader<UUID, UUID | null>;
  linkedTeamsOrgIDDataloader: DataLoader<UUID, UUID | null>;
  teamsUserLinkDataloader: DataLoader<string, UUID | null>;
  allConnectedOrgIDsPromise: Promise<UUID[]> | null = null;

  constructor(viewer: Viewer, cache = false) {
    this.viewer = viewer;
    this.linkedTeamsOrgIDDataloader = new DataLoader(
      async (sourceOrgIDs) => {
        const links = await TeamsLinkedOrgEntity.findAll({
          where: { sourceOrgID: unique(sourceOrgIDs) },
        });
        const index = new Map(
          links.map((link) => [link.sourceOrgID, link.teamsOrgID]),
        );
        return sourceOrgIDs.map((id) => index.get(id) ?? null);
      },
      { cache },
    );
    this.teamsUserLinkDataloader = new DataLoader(
      async (keys) => {
        const pairs = keys.map((key) => {
          const [sourceUserID, sourceOrgID] = key.split('/');
          return { sourceUserID, sourceOrgID };
        });
        const links = await TeamsUserLinkEntity.findAll({
          where: { [Op.or]: pairs },
        });
        const index = new Map(
          links.map((link) => [
            `${link.sourceUserID}/${link.sourceOrgID}`,
            link.teamsUserID,
          ]),
        );
        return keys.map((key) => index.get(key) ?? null);
      },
      { cache },
    );
    this.linkedSlackOrgIDDataloader = new DataLoader(
      async (sourceOrgIDs) => {
        const uniqOrgIDs = unique(sourceOrgIDs);
        const linkedOrgs = await LinkedOrgsEntity.findAll({
          where: {
            sourceOrgID: uniqOrgIDs,
          },
        });

        const index = new Map(
          linkedOrgs.map((linkedOrg) => [linkedOrg.sourceOrgID, linkedOrg]),
        );

        return sourceOrgIDs.map(
          (sourceOrgID) => index.get(sourceOrgID)?.linkedOrgID || null,
        );
      },
      { cache },
    );
  }

  async getConnectedSlackOrgID(orgID: UUID) {
    return await this.linkedSlackOrgIDDataloader.load(orgID);
  }

  async getConnectedTeamsOrgID(orgID: UUID) {
    return await this.linkedTeamsOrgIDDataloader.load(orgID);
  }

  async getTeamsLinkedUserID(sourceUserID: UUID, sourceOrgID: UUID) {
    return await this.teamsUserLinkDataloader.load(
      `${sourceUserID}/${sourceOrgID}`,
    );
  }

  private async getAllConnectedOrgIDsImpl(): Promise<UUID[]> {
    const orgIDs = assertViewerHasOrgs(this.viewer);
    const orgLinks = await LinkedOrgsEntity.findAll({
      where: {
        [Op.or]: [{ sourceOrgID: orgIDs }, { linkedOrgID: orgIDs }],
      },
    });

    const orgIDsSet = new Set(orgIDs);
    return orgLinks.map((orgLink) =>
      orgIDsSet.has(orgLink.sourceOrgID)
        ? orgLink.linkedOrgID
        : orgLink.sourceOrgID,
    );
  }

  async getAllConnectedOrgIDs(): Promise<UUID[]> {
    if (this.allConnectedOrgIDsPromise === null) {
      this.allConnectedOrgIDsPromise = this.getAllConnectedOrgIDsImpl();
    }

    return await this.allConnectedOrgIDsPromise;
  }

  async getOrgIDs(): Promise<UUID[]> {
    const orgIDs = assertViewerHasOrgs(this.viewer);
    const connectedOrgIDs = await this.getAllConnectedOrgIDs();
    return [...orgIDs, ...connectedOrgIDs];
  }

  // Input is an orgID (for the fn to make sense it should be a Slack org id),
  // output is an array containing that orgID plus any platform orgs it is linked to
  async getAllConnectedPlatformOrgs(orgID: UUID) {
    const linkedPlatformOrgIDs = (
      await LinkedOrgsEntity.findAll({
        where: {
          linkedOrgID: orgID,
        },
      })
    ).map((o) => o.sourceOrgID);

    return [orgID, ...linkedPlatformOrgIDs];
  }

  clearAll() {
    this.linkedSlackOrgIDDataloader.clearAll();
    this.linkedTeamsOrgIDDataloader.clearAll();
    this.teamsUserLinkDataloader.clearAll();
    this.allConnectedOrgIDsPromise = null;
  }
}
