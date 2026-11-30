// Agent accounts must be approved by an admin before they can log in.
// active   = can log in (all existing users, and every new customer)
// pending  = a new agent, waiting for an admin
// rejected = an admin said no
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('users', 'status', {
      type: Sequelize.ENUM('active', 'pending', 'rejected'),
      allowNull: false,
      defaultValue: 'active',
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('users', 'status');
    await queryInterface.sequelize.query('DROP TYPE "enum_users_status";');
  },
};
