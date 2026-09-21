const express = require('express');
const router = express.Router();
const {
    getMonitoredDevices,
    getDeviceById,
    getDeviceMetrics,
} = require('../controllers/monitoringController');
const { protect } = require('../middleware/authMiddleware');

// All monitoring routes require authentication
router.get('/devices', protect, getMonitoredDevices);
router.get('/devices/:id', protect, getDeviceById);
router.get('/devices/:id/metrics', protect, getDeviceMetrics);

module.exports = router;
