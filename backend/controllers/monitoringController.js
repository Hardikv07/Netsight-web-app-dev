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

// @desc    Get recent alerts
// @route   GET /api/v1/monitoring/alerts
// @access  Private
const getAlerts = asyncHandler(async (req, res) => {
    const { status, severity, deviceId, limit = 50, page = 1 } = req.query;
    
    // Build query
    const query = { organization: req.user.organization };
    if (status) {
        const statuses = status.split(',');
        const queryConditions = [{ status: { $in: statuses } }];
        
        // Handling older data missing the 'status' field
        if (statuses.includes('NEW')) {
            queryConditions.push({ status: { $exists: false }, acknowledged: false });
        }
        if (statuses.includes('ACKNOWLEDGED')) {
            queryConditions.push({ status: { $exists: false }, acknowledged: true });
        }
        
        query.$or = queryConditions;
    }
    if (severity) query.severity = severity;
    if (deviceId) query.device = deviceId;

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const alerts = await Alert.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit))
        .populate('acknowledgedBy', 'name email')
        .populate('resolvedBy', 'name email');

    const total = await Alert.countDocuments(query);

    const now = Date.now();
    const formattedAlerts = alerts.map(a => {
        const diff = now - new Date(a.createdAt).getTime();
        let timeAgo;
        if (diff < 60000) timeAgo = 'just now';
        else if (diff < 3600000) timeAgo = `${Math.floor(diff / 60000)} min ago`;
        else if (diff < 86400000) timeAgo = `${Math.floor(diff / 3600000)} hour${Math.floor(diff / 3600000) > 1 ? 's' : ''} ago`;
        else timeAgo = `${Math.floor(diff / 86400000)} day${Math.floor(diff / 86400000) > 1 ? 's' : ''} ago`;

        return {
            _id: a._id,
            device: a.deviceName,
            deviceIp: a.deviceIp,
            metric: a.metric,
            metric_value: a.metric_value,
            message: a.message,
            severity: a.severity,
            status: a.status,
            time: timeAgo,
            acknowledged: a.status === 'ACKNOWLEDGED' || a.status === 'RESOLVED' || a.status === 'CLOSED', // legacy boolean
            duplicate_count: a.duplicate_count || 0,
            acknowledgedBy: a.acknowledgedBy ? a.acknowledgedBy.name : null,
            createdAt: a.createdAt,
            updatedAt: a.updatedAt
        };
    });

    res.json({ success: true, alerts: formattedAlerts, total, page: parseInt(page), pages: Math.ceil(total / limit) });
});

// @desc    Acknowledge an alert
// @route   PUT /api/v1/monitoring/alerts/:id/acknowledge
// @access  Private
const acknowledgeAlert = asyncHandler(async (req, res) => {
    const alert = await Alert.findOneAndUpdate(
        { _id: req.params.id, organization: req.user.organization },
        { 
            status: 'ACKNOWLEDGED', 
            acknowledgedBy: req.user._id,
            // legacy acknowledged update handled by pre-save or directly updated here just in case wrapper avoids pre-save hook
            acknowledged: true 
        },
        { new: true }
    ).populate('acknowledgedBy', 'name');

    if (!alert) {
        res.status(404);
        throw new Error('Alert not found');
    }

    await logActivity({
        req,
        action: 'Acknowledge Alert',
        target: alert.message,
        result: 'Success'
    });

    // Fire real-time event
    const io = socketIO.getIO();
    if (io) {
        io.emit('alert_updated', { action: 'STATUS_CHANGED', data: alert });
    }

    res.json({ success: true, alert });
});

// @desc    Resolve an alert
// @route   PUT /api/v1/monitoring/alerts/:id/resolve
// @access  Private
const resolveAlert = asyncHandler(async (req, res) => {
    const alert = await Alert.findOneAndUpdate(
        { _id: req.params.id, organization: req.user.organization },
        { 
            status: 'RESOLVED', 
            resolvedBy: req.user._id,
            resolvedAt: new Date(),
            acknowledged: true // legacy sync
        },
        { new: true }
    );

    if (!alert) {
        res.status(404);
        throw new Error('Alert not found');
    }

    await logActivity({
        req,
        action: 'Resolve Alert',
        target: alert.message,
        result: 'Success'
    });

    // Fire real-time event
    const io = socketIO.getIO();
    if (io) {
        io.emit('alert_updated', { action: 'STATUS_CHANGED', data: alert });
    }

    res.json({ success: true, alert });
});

// @desc    Partially update an alert status
// @route   PATCH /api/v1/monitoring/alerts/:id
// @access  Private
const updateAlertStatus = asyncHandler(async (req, res) => {
    const { status } = req.body;
    const validStatuses = ['NEW', 'ACKNOWLEDGED', 'RESOLVED', 'CLOSED'];

    if (!status || !validStatuses.includes(status)) {
        res.status(400);
        throw new Error(`Invalid status. Allowed values: ${validStatuses.join(', ')}`);
    }

    const updateFields = {
        status,
        acknowledged: status === 'ACKNOWLEDGED' || status === 'RESOLVED' || status === 'CLOSED',
    };

    if (status === 'ACKNOWLEDGED') {
        updateFields.acknowledgedBy = req.user._id;
    }
    if (status === 'RESOLVED') {
        updateFields.resolvedBy = req.user._id;
        updateFields.resolvedAt = new Date();
    }

    const alert = await Alert.findOneAndUpdate(
        { _id: req.params.id, organization: req.user.organization },
        updateFields,
        { new: true, runValidators: true }
    ).populate('acknowledgedBy', 'name');

    if (!alert) {
        res.status(404);
        throw new Error('Alert not found');
    }

    await logActivity({
        req,
        action: `Alert Status -> ${status}`,
        target: alert.message,
        result: 'Success'
    });

    const io = socketIO.getIO();
    if (io) {
        io.emit('alert_updated', { action: 'STATUS_CHANGED', data: alert });
    }

    res.json({ success: true, alert });
});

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

// @desc    Bulk update alerts
// @route   PUT /api/v1/monitoring/alerts/bulk
// @access  Private
const bulkUpdateAlerts = asyncHandler(async (req, res) => {
    const { ids, status } = req.body;

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
        res.status(400);
        throw new Error('Please provide an array of alert IDs');
    }

    if (!['ACKNOWLEDGED', 'RESOLVED'].includes(status)) {
        res.status(400);
        throw new Error('Invalid status. Use ACKNOWLEDGED or RESOLVED');
    }

    const organization = req.user.organization;
    const updateData = { status };

    if (status === 'ACKNOWLEDGED') {
        updateData.acknowledgedBy = req.user._id;
        updateData.acknowledged = true;
    } else if (status === 'RESOLVED') {
        updateData.resolvedBy = req.user._id;
        updateData.resolvedAt = new Date();
        updateData.acknowledged = true;
    }

    const result = await Alert.updateMany(
        { _id: { $in: ids }, organization },
        { $set: updateData }
    );

    // Fetch updated alerts to emit socket events (or just emit the action)
    const updatedAlerts = await Alert.find({ _id: { $in: ids } }).populate('acknowledgedBy resolvedBy', 'name');

    // Fire real-time events for each alert
    const io = socketIO.getIO();
    if (io) {
        updatedAlerts.forEach(alert => {
            io.emit('alert_updated', { action: 'STATUS_CHANGED', data: alert });
        });
    }

    await logActivity({
        req,
        action: `Bulk ${status.toLowerCase()} Alerts`,
        target: `${ids.length} alerts`,
        result: 'Success'
    });

    res.json({
        success: true,
        count: result.modifiedCount,
        message: `Successfully updated ${result.modifiedCount} alerts`
    });
});

module.exports = {
    getMonitoredDevices,
    getDeviceById,
    getDeviceMetrics,
    getAlerts,
    acknowledgeAlert,
    resolveAlert,
    updateAlertStatus,
    bulkUpdateAlerts,
};
