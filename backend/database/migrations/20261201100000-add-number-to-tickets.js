// Every ticket gets a short number in order, like ClickUp: #1001, #1002, #1003 ...
// The database counts by itself with a "sequence", so two tickets can never get the same number.
// (The real id stays the long random UUID. The number is for people to read and search.)
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      CREATE SEQUENCE ticket_number_seq START 1001;
      ALTER TABLE tickets ADD COLUMN number INTEGER;

      -- Tickets that already exist get numbers in the order they were created
      UPDATE tickets SET number = numbered.n
      FROM (SELECT id, 1000 + ROW_NUMBER() OVER (ORDER BY created_at, id) AS n FROM tickets) AS numbered
      WHERE tickets.id = numbered.id;

      -- The next new ticket continues after the last number
      SELECT setval('ticket_number_seq', (SELECT COALESCE(MAX(number), 1000) FROM tickets));

      ALTER TABLE tickets ALTER COLUMN number SET DEFAULT nextval('ticket_number_seq');
      ALTER TABLE tickets ALTER COLUMN number SET NOT NULL;
      ALTER TABLE tickets ADD CONSTRAINT tickets_number_unique UNIQUE (number);
      ALTER SEQUENCE ticket_number_seq OWNED BY tickets.number;
    `);
  },

  async down(queryInterface) {
    // Dropping the column also drops the sequence (it is "owned by" the column)
    await queryInterface.removeColumn('tickets', 'number');
  },
};
