const express = require('express');
const router = express.Router();
const {
    getMonitoredDevices,
    getDeviceById,
    getDeviceMetrics,
    getAlerts,
    acknowledgeAlert,
    resolveAlert,
    updateAlertStatus,
    bulkUpdateAlerts,
} = require('../controllers/monitoringController');
const { protect } = require('../middleware/authMiddleware');

// All monitoring routes require authentication
router.get('/devices', protect, getMonitoredDevices);
router.get('/devices/:id', protect, getDeviceById);
router.get('/devices/:id/metrics', protect, getDeviceMetrics);
router.get('/alerts', protect, getAlerts);
router.put('/alerts/bulk', protect, bulkUpdateAlerts);
router.put('/alerts/:id/acknowledge', protect, acknowledgeAlert);
router.put('/alerts/:id/resolve', protect, resolveAlert);
router.patch('/alerts/:id', protect, updateAlertStatus);

module.exports = router;
