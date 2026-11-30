// A comment can have up to 5 pictures. The pictures are saved on Cloudinary;
// we only keep their web addresses here, in a list.
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('comments', 'image_urls', {
      type: Sequelize.ARRAY(Sequelize.STRING),
      allowNull: false,
      defaultValue: [],
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('comments', 'image_urls');
  },
};
