import { Table, Column, Model } from 'sequelize-typescript';
import { DataTypes } from 'sequelize';
import type { UUID } from 'common/types/index.ts';

@Table({
  tableName: 'teams_conversation_references',
  timestamps: false,
})
export class TeamsConversationReferenceEntity extends Model {
  @Column({
    type: DataTypes.UUID,
    primaryKey: true,
    defaultValue: DataTypes.UUIDV4,
  })
  id!: UUID;

  @Column({
    type: DataTypes.TEXT,
    allowNull: false,
    unique: true,
  })
  refKey!: string;

  @Column({
    type: DataTypes.UUID,
  })
  teamsOrgID!: UUID | null;

  @Column({
    type: DataTypes.TEXT,
    allowNull: false,
  })
  scope!: string;

  @Column({
    type: DataTypes.TEXT,
  })
  teamID!: string | null;

  @Column({
    type: DataTypes.TEXT,
  })
  channelID!: string | null;

  @Column({
    type: DataTypes.TEXT,
  })
  userAadID!: string | null;

  @Column({
    type: DataTypes.TEXT,
    allowNull: false,
  })
  conversationID!: string;

  @Column({
    type: DataTypes.TEXT,
    allowNull: false,
  })
  serviceUrl!: string;

  @Column({
    type: DataTypes.TEXT,
  })
  tenantID!: string | null;
}
