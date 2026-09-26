const express = require('express');
const path = require('path');
const dotenv = require('dotenv');
const cors = require('cors');
const http = require('http');
const connectDB = require('./config/db');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');
const { requestLogger } = require('./middleware/loggerMiddleware');
const socketIO = require('./utils/socket');
const liveState = require('./utils/liveState');

dotenv.config();

const app = express();
const server = http.createServer(app);

// Initialize Socket.io
socketIO.init(server);

app.use(cors({
    origin: function (origin, callback) {
        if (!origin || origin.includes('localhost') || origin.includes('vercel.app') || origin.includes('netsight.online')) {
            callback(null, true);
        } else {
            callback(new Error('Not allowed by CORS'));
        }
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    credentials: true,
}));

app.use(requestLogger);
app.use(express.json());
app.use('/static', express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => {
    res.send('API is running...');
});

const PORT = process.env.PORT || 5000;

app.use('/api/v1/users', require('./routes/userRoutes'));
app.use('/api/v1/auth', require('./routes/authRoutes'));
app.use('/api/v1/devices', require('./routes/deviceRoutes'));
app.use('/api/v1/monitoring', require('./routes/monitoringRoutes'));
app.use('/api/v1/audit', require('./routes/auditRoutes'));
app.use('/api/v1/settings', require('./routes/settingsRoutes'));

app.use(notFound);
app.use(errorHandler);

async function start() {
    try {
        await connectDB();

        server.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
            liveState.startBatchWriter();
        });
    } catch (error) {
        console.error('[STARTUP] Failed to start:', error.message);
        process.exit(1);
    }
}

start();
