import { DataTypes } from 'sequelize';
import { sequelize } from '../db';
import { User } from './user';

// One row in the activity log of a ticket.
// action is one of:
//   created        the ticket was created
//   changed        field (status, priority or category) went from oldValue to newValue
//   assigned       the assignee went from oldValue to newValue (names, empty = nobody)
//   commented      a public comment was added (newValue = number of pictures)
//   internal_note  an internal note was added (staff only)
//   ai_sorted      the AI suggested a category and priority (newValue = "billing,high")
//   ai_unsure      the AI could not decide, so the ticket needs review
export const TicketActivity = sequelize.define(
  'TicketActivity',
  {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
    },
    ticketId: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: true, // empty for the AI
    },
    action: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    field: DataTypes.STRING,
    oldValue: DataTypes.STRING,
    newValue: DataTypes.STRING,
    staffOnly: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
  },
  {
    tableName: 'ticket_activities',
    underscored: true,
    updatedAt: false,
  },
);

// Each row has the user who did it (or nobody, for the AI)
TicketActivity.belongsTo(User, { foreignKey: 'userId', as: 'user' });
