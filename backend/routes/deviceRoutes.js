const express = require('express');
const router = express.Router();
const {
    scanNetwork,
    saveDevices,
    addDevices,
    updateDevice,
    deleteDevice,
    getDevices,
    getInterfaces,
    clearDevices
} = require('../controllers/deviceController');
const { protect } = require('../middleware/authMiddleware');

// All device routes require authentication
router.get('/interfaces', protect, getInterfaces);
router.post('/scan', protect, scanNetwork);
router.post('/setup', protect, saveDevices);
router.post('/add', protect, addDevices);
router.get('/', protect, getDevices);
router.delete('/clear', protect, clearDevices);
router.patch('/:id', protect, updateDevice);
router.delete('/:id', protect, deleteDevice);

module.exports = router;
