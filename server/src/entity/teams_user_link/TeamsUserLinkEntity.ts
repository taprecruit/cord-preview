import { Table, Column, Model } from 'sequelize-typescript';
import { DataTypes } from 'sequelize';
import type { UUID } from 'common/types/index.ts';

@Table({
  tableName: 'teams_user_links',
  timestamps: false,
})
export class TeamsUserLinkEntity extends Model {
  @Column({
    type: DataTypes.UUID,
    primaryKey: true,
  })
  sourceUserID!: UUID;

  @Column({
    type: DataTypes.UUID,
    primaryKey: true,
  })
  sourceOrgID!: UUID;

  @Column({
    type: DataTypes.UUID,
    allowNull: false,
  })
  teamsUserID!: UUID;

  @Column({
    type: DataTypes.UUID,
    allowNull: false,
  })
  teamsOrgID!: UUID;
}
