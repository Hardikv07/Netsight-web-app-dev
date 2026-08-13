const express = require('express');
const router = express.Router();
const {
    getUsers,
    createUser,
    updateUser,
    toggleUserStatus,
    deleteUser
} = require('../controllers/userController');
const { protect, admin } = require('../middleware/authMiddleware');

// All user management routes require both protect and admin middleware
router.route('/')
    .get(protect, admin, getUsers)
    .post(protect, admin, createUser);

router.route('/:id')
    .put(protect, admin, updateUser)
    .delete(protect, admin, deleteUser);

router.patch('/:id/status', protect, admin, toggleUserStatus);

module.exports = router;
