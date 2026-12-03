import { Table, Column, Model } from 'sequelize-typescript';
import { DataTypes } from 'sequelize';
import type { UUID } from 'common/types/index.ts';

@Table({
  tableName: 'teams_linked_orgs',
  timestamps: false,
})
export class TeamsLinkedOrgEntity extends Model {
  @Column({
    type: DataTypes.UUID,
    primaryKey: true,
  })
  sourceOrgID!: UUID;

  @Column({
    type: DataTypes.UUID,
    allowNull: false,
  })
  teamsOrgID!: UUID;

  @Column({
    type: DataTypes.UUID,
  })
  mergerUserID!: UUID | null;
}
