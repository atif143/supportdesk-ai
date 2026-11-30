// Soft delete: an archived ticket is not removed, it only gets the date it was archived.
// Empty = a normal ticket.
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('tickets', 'archived_at', {
      type: Sequelize.DATE,
      allowNull: true,
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('tickets', 'archived_at');
  },
};
