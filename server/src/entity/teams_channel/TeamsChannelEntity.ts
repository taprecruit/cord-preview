import { Table, Column, Model } from 'sequelize-typescript';
import { DataTypes } from 'sequelize';
import type { UUID } from 'common/types/index.ts';

@Table({
  tableName: 'teams_channels',
  timestamps: false,
})
export class TeamsChannelEntity extends Model {
  @Column({
    type: DataTypes.UUID,
    primaryKey: true,
  })
  sourceOrgID!: UUID;

  @Column({
    type: DataTypes.TEXT,
    primaryKey: true,
  })
  teamID!: string;

  @Column({
    type: DataTypes.TEXT,
    primaryKey: true,
  })
  channelID!: string;

  @Column({
    type: DataTypes.TEXT,
    allowNull: false,
  })
  name!: string;

  @Column({
    type: DataTypes.TEXT,
    allowNull: false,
  })
  membershipType!: string;

  @Column({
    type: DataTypes.BOOLEAN,
    allowNull: false,
  })
  added!: boolean;
}
