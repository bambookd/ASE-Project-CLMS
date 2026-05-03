const express = require('express');
const authMiddleware = require('../middleware/AuthMiddleware');
const { getBoundaryByChildId, upsertBoundaryByChildId, deleteBoundaryByChildId, deleteSafeZoneById } = require('../controllers/BoundaryController');

const router = express.Router();

router.use(authMiddleware);

router.get('/:childId', getBoundaryByChildId);
router.post('/:childId', upsertBoundaryByChildId);
router.delete('/:childId', deleteBoundaryByChildId); // Deletes all
router.delete('/:childId/:zoneId', deleteSafeZoneById); // Deletes specific

module.exports = router;
