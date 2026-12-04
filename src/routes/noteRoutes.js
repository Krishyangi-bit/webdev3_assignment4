const { Router } = require('express');
const notes = require('../controllers/noteController');
const authenticate = require('../middleware/authenticate');

const router = Router();

// Every notes endpoint is a protected route.
router.use(authenticate);

router.get('/', notes.list);
router.post('/', notes.create);
router.get('/:id', notes.getOne);
router.put('/:id', notes.update);
router.delete('/:id', notes.remove);

module.exports = router;
