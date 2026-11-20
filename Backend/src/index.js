require('dotenv').config();
const app = require('./app');

const PORT = process.env.PORT || 5000;

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Mocca POS API listening on port ${PORT}`);
  });
}

module.exports = app;
