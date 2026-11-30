// An admin can block an account for a while. A blocked user cannot log in.
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`ALTER TYPE "enum_users_status" ADD VALUE 'blocked';`);
  },

  // PostgreSQL cannot remove one value from a type, so we make the old type again.
  // Blocked users become active again.
  async down(queryInterface) {
    await queryInterface.sequelize.query(`
      UPDATE users SET status = 'active' WHERE status = 'blocked';
      ALTER TABLE users ALTER COLUMN status DROP DEFAULT;
      ALTER TYPE "enum_users_status" RENAME TO "enum_users_status_old";
      CREATE TYPE "enum_users_status" AS ENUM ('active', 'pending', 'rejected');
      ALTER TABLE users ALTER COLUMN status TYPE "enum_users_status" USING status::text::"enum_users_status";
      ALTER TABLE users ALTER COLUMN status SET DEFAULT 'active';
      DROP TYPE "enum_users_status_old";
    `);
  },
};
