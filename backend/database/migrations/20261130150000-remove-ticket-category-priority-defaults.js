// A new ticket starts with no category and no priority.
// An agent (or the AI suggestion, when an agent accepts it) sets them later.
// Tickets that already exist keep their values.
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      ALTER TABLE tickets ALTER COLUMN priority DROP DEFAULT;
      ALTER TABLE tickets ALTER COLUMN priority DROP NOT NULL;
      ALTER TABLE tickets ALTER COLUMN category DROP DEFAULT;
      ALTER TABLE tickets ALTER COLUMN category DROP NOT NULL;
    `);
  },

  // Going back: empty values get the old defaults again
  async down(queryInterface) {
    await queryInterface.sequelize.query(`
      UPDATE tickets SET priority = 'medium' WHERE priority IS NULL;
      UPDATE tickets SET category = 'other' WHERE category IS NULL;
      ALTER TABLE tickets ALTER COLUMN priority SET DEFAULT 'medium';
      ALTER TABLE tickets ALTER COLUMN priority SET NOT NULL;
      ALTER TABLE tickets ALTER COLUMN category SET DEFAULT 'other';
      ALTER TABLE tickets ALTER COLUMN category SET NOT NULL;
    `);
  },
};
