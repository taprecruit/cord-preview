import { Table, Column, Model } from 'sequelize-typescript';
import { DataTypes } from 'sequelize';
import type { UUID } from 'common/types/index.ts';

@Table({
  tableName: 'teams_mirrored_threads',
  timestamps: false,
})
export class TeamsMirroredThreadEntity extends Model {
  @Column({
    type: DataTypes.UUID,
    primaryKey: true,
  })
  threadID!: UUID;

  @Column({
    type: DataTypes.UUID,
  })
  threadOrgID!: UUID;

  @Column({
    type: DataTypes.UUID,
  })
  teamsOrgID!: UUID;

  @Column({
    type: DataTypes.TEXT,
  })
  teamID!: string;

  @Column({
    type: DataTypes.TEXT,
  })
  channelID!: string;

  @Column({
    type: DataTypes.TEXT,
  })
  teamsRootMessageID!: string;

  @Column({
    type: DataTypes.TEXT,
  })
  conversationID!: string;

  @Column({
    type: DataTypes.TEXT,
  })
  serviceUrl!: string;

  @Column({
    type: DataTypes.TIME,
  })
  timestamp!: Date;
}
