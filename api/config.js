// Gives both pages the two names (OWNER_NAME, PARTNER_NAME), so nothing personal is in the code.
const { names } = require('./_lib');

module.exports = (req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60');
  res.status(200).json(names());
};
