const express = require('express');
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const Post = require('../models/Post');
const { auth } = require('../middleware/auth');

const router = express.Router();

// @route   GET /api/users/profile/:userId
// @desc    Get user profile by ID
// @access  Public
router.get('/profile/:userId', async (req, res) => {
  try {
    const user = await User.findById(req.params.userId)
      .select('-password -email');

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({ user });
  } catch (error) {
    console.error('Get user profile error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/users/:userId/posts
// @desc    Get all posts by a specific user
// @access  Public
router.get('/:userId/posts', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const posts = await Post.find({ 
      author: req.params.userId, 
      isActive: true 
    })
      .populate('author', 'name profilePicture college branch')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const total = await Post.countDocuments({ 
      author: req.params.userId, 
      isActive: true 
    });

    res.json({
      posts,
      pagination: {
        current: page,
        pages: Math.ceil(total / limit),
        total,
        hasNext: page < Math.ceil(total / limit),
        hasPrev: page > 1
      }
    });
  } catch (error) {
    console.error('Get user posts error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/users/:userId/dashboard
// @desc    Get user dashboard data (own posts, engagement stats)
// @access  Private
router.get('/:userId/dashboard', auth, async (req, res) => {
  try {
    // Check if user is accessing their own dashboard
    if (req.params.userId !== req.user.id) {
      return res.status(403).json({ message: 'Access denied' });
    }

    const user = await User.findById(req.user.id);

    // Get user's posts with engagement stats
    const userPosts = await Post.find({ 
      author: req.user.id, 
      isActive: true 
    })
      .sort({ createdAt: -1 })
      .limit(10)
      .select('title company position createdAt likesCount commentsCount views aiScore isHighlighted');

    // Calculate total engagement
    const totalLikes = userPosts.reduce((sum, post) => sum + post.likesCount, 0);
    const totalComments = userPosts.reduce((sum, post) => sum + post.commentsCount, 0);
    const totalViews = userPosts.reduce((sum, post) => sum + post.views, 0);

    // Get most liked post
    const mostLikedPost = await Post.findOne({ 
      author: req.user.id, 
      isActive: true 
    })
      .sort({ likesCount: -1 })
      .select('title company likesCount');

    // Get recent activity (posts user has liked or commented on)
    const recentActivity = await Post.find({
      $or: [
        { 'likes.user': req.user.id },
        { 'comments.user': req.user.id }
      ],
      isActive: true,
      author: { $ne: req.user.id }
    })
      .populate('author', 'name profilePicture')
      .sort({ createdAt: -1 })
      .limit(5)
      .select('title company author createdAt likesCount commentsCount');

    // Get achievement stats
    const achievements = {
      totalPosts: user.postsCount,
      totalLikesReceived: user.likesReceived,
      totalCommentsReceived: user.commentsCount,
      averagePostScore: userPosts.length > 0 ? 
        (userPosts.reduce((sum, post) => sum + post.aiScore, 0) / userPosts.length).toFixed(1) : 0,
      highlightedPosts: userPosts.filter(post => post.isHighlighted).length
    };

    res.json({
      user: {
        id: user._id,
        name: user.name,
        profilePicture: user.profilePicture,
        bio: user.bio,
        college: user.college,
        branch: user.branch,
        graduationYear: user.graduationYear,
        isVerified: user.isVerified,
        lastActive: user.lastActive
      },
      stats: {
        totalPosts: achievements.totalPosts,
        totalLikesReceived: achievements.totalLikesReceived,
        totalCommentsReceived: achievements.totalCommentsReceived,
        totalLikesGiven: totalLikes,
        totalCommentsGiven: totalComments,
        totalViews: totalViews,
        averagePostScore: achievements.averagePostScore,
        highlightedPosts: achievements.highlightedPosts
      },
      recentPosts: userPosts,
      mostLikedPost,
      recentActivity,
      achievements
    });
  } catch (error) {
    console.error('Get dashboard error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/users/stats/leaderboard
// @desc    Get leaderboard of top users
// @access  Public
router.get('/stats/leaderboard', async (req, res) => {
  try {
    const type = req.query.type || 'posts'; // posts, likes, comments
    const limit = parseInt(req.query.limit) || 10;

    let sortField = 'postsCount';
    if (type === 'likes') sortField = 'likesReceived';
    if (type === 'comments') sortField = 'commentsCount';

    const users = await User.find({ isVerified: true })
      .select('name profilePicture college branch postsCount likesReceived commentsCount')
      .sort({ [sortField]: -1 })
      .limit(limit);

    res.json({
      leaderboard: users,
      type,
      updatedAt: new Date()
    });
  } catch (error) {
    console.error('Get leaderboard error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT /api/users/upload-avatar
// @desc    Update user profile picture
// @access  Private
router.put('/upload-avatar', [
  auth,
  body('profilePicture').isURL().withMessage('Invalid profile picture URL')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        message: 'Validation failed', 
        errors: errors.array() 
      });
    }

    const user = await User.findByIdAndUpdate(
      req.user.id,
      { profilePicture: req.body.profilePicture },
      { new: true }
    ).select('-password');

    res.json({
      message: 'Profile picture updated successfully',
      user
    });
  } catch (error) {
    console.error('Update avatar error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/users/search
// @desc    Search users by name, college, or branch
// @access  Public
router.get('/search', async (req, res) => {
  try {
    const { q, page = 1, limit = 10 } = req.query;
    const skip = (page - 1) * limit;

    if (!q || q.trim().length < 2) {
      return res.status(400).json({ message: 'Search query must be at least 2 characters' });
    }

    const searchRegex = new RegExp(q.trim(), 'i');
    
    const users = await User.find({
      $or: [
        { name: searchRegex },
        { college: searchRegex },
        { branch: searchRegex }
      ]
    })
      .select('name profilePicture college branch postsCount likesReceived')
      .sort({ postsCount: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    const total = await User.countDocuments({
      $or: [
        { name: searchRegex },
        { college: searchRegex },
        { branch: searchRegex }
      ]
    });

    res.json({
      users,
      pagination: {
        current: parseInt(page),
        pages: Math.ceil(total / limit),
        total,
        hasNext: page < Math.ceil(total / limit),
        hasPrev: page > 1
      }
    });
  } catch (error) {
    console.error('Search users error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/users/analytics/trending
// @desc    Get trending topics and companies
// @access  Public
router.get('/analytics/trending', async (req, res) => {
  try {
    const days = parseInt(req.query.days) || 30;
    const since = new Date();
    since.setDate(since.getDate() - days);

    // Trending companies
    const trendingCompanies = await Post.aggregate([
      { $match: { isActive: true, createdAt: { $gte: since } } },
      { $group: { _id: '$company', count: { $sum: 1 }, totalLikes: { $sum: { $size: '$likes' } } } },
      { $sort: { count: -1 } },
      { $limit: 10 }
    ]);

    // Trending positions
    const trendingPositions = await Post.aggregate([
      { $match: { isActive: true, createdAt: { $gte: since } } },
      { $group: { _id: '$position', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 10 }
    ]);

    // Trending tags
    const trendingTags = await Post.aggregate([
      { $match: { isActive: true, createdAt: { $gte: since } } },
      { $unwind: '$tags' },
      { $group: { _id: '$tags', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 15 }
    ]);

    res.json({
      trendingCompanies,
      trendingPositions,
      trendingTags,
      period: `${days} days`,
      updatedAt: new Date()
    });
  } catch (error) {
    console.error('Get trending analytics error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;









