// A new ticket can have up to 5 pictures. The pictures are saved on Cloudinary;
// we only keep their web addresses here, in a list.
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('tickets', 'image_urls', {
      type: Sequelize.ARRAY(Sequelize.STRING),
      allowNull: false,
      defaultValue: [],
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('tickets', 'image_urls');
  },
};
