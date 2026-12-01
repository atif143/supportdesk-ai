import { DataTypes } from 'sequelize';
import { sequelize } from '../db';

export const Ticket = sequelize.define(
  'Ticket',
  {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
    },
    // The number people see: #1001, #1002 ... The database fills it in by itself
    // (a sequence), so we never set it in the code.
    number: {
      type: DataTypes.INTEGER,
      unique: true,
    },
    title: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM('open', 'in_progress', 'waiting_on_customer', 'resolved', 'closed'),
      defaultValue: 'open',
    },
    // No default: a new ticket has no priority and no category until an agent sets them
    priority: {
      type: DataTypes.ENUM('low', 'medium', 'high', 'urgent'),
      allowNull: true,
    },
    category: {
      type: DataTypes.ENUM('billing', 'bug', 'feature_request', 'account', 'other'),
      allowNull: true,
    },
    requesterId: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    assigneeId: {
      type: DataTypes.UUID,
    },
    imageUrls: {
      type: DataTypes.ARRAY(DataTypes.STRING), // pictures on Cloudinary (0 to 5)
      allowNull: false,
      defaultValue: [],
    },
    // What the AI suggested when the ticket was created
    aiCategory: {
      type: DataTypes.STRING,
    },
    aiPriority: {
      type: DataTypes.STRING,
    },
    aiReason: {
      type: DataTypes.TEXT,
    },
    needsReview: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
  },
  {
    tableName: 'tickets',
    underscored: true,
    // Soft delete ("archive"): ticket.destroy() only fills archived_at, and normal
    // searches skip archived tickets. ticket.restore() empties archived_at again.
    paranoid: true,
    deletedAt: 'archivedAt',
  },
);
