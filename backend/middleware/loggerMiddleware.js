/**
 * Custom Express request logging middleware.
 * Attaches a request timestamp and logs method, path, HTTP status, and duration.
 */
const requestLogger = (req, res, next) => {
    const startTime = Date.now();
    req.requestTime = new Date().toISOString();

    res.on('finish', () => {
        const duration = Date.now() - startTime;
        console.log(`[${req.requestTime}] ${req.method} ${req.originalUrl} ${res.statusCode} - ${duration}ms`);
    });

    next();
};

module.exports = { requestLogger };
