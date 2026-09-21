const asyncHandler = require('express-async-handler');
const Device = require('../models/deviceModel');
const DeviceMetric = require('../models/deviceMetricModel');
const Alert = require('../models/alertModel');
const { logActivity } = require('./auditController');
const socketIO = require('../utils/socket');


// @desc    Get all devices with latest metrics
// @route   GET /api/v1/monitoring/devices
// @access  Private
const getMonitoredDevices = asyncHandler(async (req, res) => {
    const { status, type, search, sortBy, order } = req.query;
    const query = { organization: req.user.organization };

    if (status && status !== 'all') {
        query.status = status;
    }
    if (type && type !== 'all') {
        query.type = type;
    }
    if (search) {
        query.$or = [
            { name: { $regex: search, $options: 'i' } },
            { hostname: { $regex: search, $options: 'i' } },
            { ip: { $regex: search, $options: 'i' } },
            { vendor: { $regex: search, $options: 'i' } },
        ];
    }

    const allowedSortFields = new Set(['status', 'name', 'ip', 'latency', 'cpuUsage', 'memoryUsage', 'lastSeen', 'createdAt']);
    const sortOptions = (sortBy && allowedSortFields.has(sortBy))
        ? { [sortBy]: order === 'desc' ? -1 : 1 }
        : { status: 1, name: 1 };

    const devices = await Device.find(query).sort(sortOptions);

    res.json({
        success: true,
        devices: devices.map(d => ({
            _id: d._id,
            name: d.name || d.hostname || d.ip,
            ip: d.ip,
            mac: d.mac,
            type: d.type,
            vendor: d.vendor,
            status: d.status,
            latency: d.latency,
            packetLoss: d.packetLoss,
            cpuUsage: d.cpuUsage,
            memoryUsage: d.memoryUsage,
            trafficIn: d.trafficIn,
            trafficOut: d.trafficOut,
            uptime: d.uptime,
            lastSeen: d.lastSeen,
            isGateway: d.isGateway,
            openPorts: d.openPorts,
            hostname: d.hostname,
            osInfo: d.osInfo || '',
            osVersion: d.osVersion || '',
            deviceCategory: d.deviceCategory || '',
        }))
    });
});

// Helper to get date based on range
const getFilterFromRange = (range, startDate, endDate) => {
    let since;
    let until = new Date();

    if (startDate && endDate) {
        since = new Date(startDate);
        until = new Date(endDate);
        // Ensure until includes the full end day
        if (endDate.length <= 10) {
            until.setHours(23, 59, 59, 999);
        }
    } else {
        const now = Date.now();
        switch (range) {
            case '24h': since = new Date(now - 86400000); break;
            case '7d': since = new Date(now - 7 * 86400000); break;
            case '30d': since = new Date(now - 30 * 86400000); break;
            case '90d': since = new Date(now - 90 * 86400000); break;
            default: since = new Date(now - 86400000); break;
        }
    }

    return { $gte: since, $lte: until };
};

// @desc    Get single device details
// @route   GET /api/v1/monitoring/devices/:id
// @access  Private
const getDeviceById = asyncHandler(async (req, res) => {
    const device = await Device.findOne({ _id: req.params.id, organization: req.user.organization });

    if (!device) {
        res.status(404);
        throw new Error('Device not found');
    }

    const alerts = await Alert.find({ device: req.params.id, organization: req.user.organization }).sort({ createdAt: -1 }).limit(10);

    res.json({
        success: true,
        device: {
            _id: device._id,
            name: device.name || device.hostname || device.ip,
            ip: device.ip,
            mac: device.mac,
            type: device.type,
            vendor: device.vendor,
            status: device.status,
            latency: device.latency,
            packetLoss: device.packetLoss,
            cpuUsage: device.cpuUsage,
            memoryUsage: device.memoryUsage,
            trafficIn: device.trafficIn,
            trafficOut: device.trafficOut,
            uptime: device.uptime,
            lastSeen: device.lastSeen,
            osVersion: device.osVersion,
            location: device.location,
            openPorts: device.openPorts,
            isGateway: device.isGateway,
            createdAt: device.createdAt
        },
        alerts
    });
});

// @desc    Get device specific metrics
// @route   GET /api/v1/monitoring/devices/:id/metrics
// @access  Private
const getDeviceMetrics = asyncHandler(async (req, res) => {
    const userId = req.user._id;
    const deviceId = req.params.id;
    const since = new Date(Date.now() - 24 * 3600000); // last 24 hours

    const metrics = await DeviceMetric.find({
        organization: req.user.organization,
        device: deviceId,
        timestamp: { $gte: since }
    }).sort({ timestamp: 1 });

    // Map to chart format
    const latencyData = metrics.map(m => ({
        time: new Date(m.timestamp).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }),
        value: m.latency
    }));

    const bandwidthData = metrics.map(m => ({
        time: new Date(m.timestamp).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }),
        in: Math.round(m.trafficIn / 1024), // to KB or MB
        out: Math.round(m.trafficOut / 1024)
    }));

    res.json({
        success: true,
        latencyData,
        bandwidthData
    });
});

module.exports = {
    getMonitoredDevices,
    getDeviceById,
    getDeviceMetrics,
};
