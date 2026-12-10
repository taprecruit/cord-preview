import { Table, Column, Model } from 'sequelize-typescript';
import { DataTypes } from 'sequelize';
import type { UUID } from 'common/types/index.ts';

@Table({
  tableName: 'teams_messages',
  timestamps: false,
})
export class TeamsMessageEntity extends Model {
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
    primaryKey: true,
  })
  channelID!: string;

  @Column({
    type: DataTypes.TEXT,
    primaryKey: true,
  })
  teamsMessageID!: string;

  @Column({
    type: DataTypes.UUID,
  })
  messageID!: UUID;

  @Column({
    type: DataTypes.UUID,
  })
  sharerOrgID!: UUID;

  @Column({
    type: DataTypes.UUID,
  })
  sharerUserID!: UUID;

  @Column({
    type: DataTypes.TIME,
  })
  timestamp!: Date;
}
