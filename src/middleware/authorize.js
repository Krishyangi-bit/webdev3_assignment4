// Role-based access control. Use after `authenticate`:
//   router.get('/users', authenticate, authorize('admin'), handler)
const HttpError = require('../utils/httpError');

const authorize = (...allowedRoles) => (req, res, next) => {
  if (!req.user) throw new HttpError(403, 'No token provided');
  if (!allowedRoles.includes(req.user.role)) {
    throw new HttpError(403, `Access denied: requires role ${allowedRoles.join(' or ')}`);
  }
  next();
};

module.exports = authorize;
