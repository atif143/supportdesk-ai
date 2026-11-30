// The activity log: one row for every change on a ticket
// (created, status changed, assigned, comment added, AI sorted, ...)
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('ticket_activities', {
      id: {
        type: Sequelize.UUID,
        primaryKey: true,
        defaultValue: Sequelize.literal('gen_random_uuid()'),
      },
      ticket_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'tickets', key: 'id' },
        onDelete: 'CASCADE', // the log goes away with its ticket
      },
      // Who did it. Empty for the AI, or if the user was deleted later.
      user_id: {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: 'users', key: 'id' },
        onDelete: 'SET NULL',
      },
      action: { type: Sequelize.STRING, allowNull: false },
      field: { type: Sequelize.STRING, allowNull: true },
      old_value: { type: Sequelize.STRING, allowNull: true },
      new_value: { type: Sequelize.STRING, allowNull: true },
      // true = only agents and admins see this row (internal notes, AI)
      staff_only: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      created_at: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.addIndex('ticket_activities', ['ticket_id', 'created_at']);

    // Tickets that already exist get their first row: "created"
    await queryInterface.sequelize.query(`
      INSERT INTO ticket_activities (id, ticket_id, user_id, action, staff_only, created_at)
      SELECT gen_random_uuid(), id, requester_id, 'created', false, created_at FROM tickets;
    `);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('ticket_activities');
  },
};
